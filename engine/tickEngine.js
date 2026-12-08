/**
 * AKB48 Manager / AKB Producer
 * engine/tickEngine.js
 *
 * 世界時間推進與週期結算核心。
 *
 * 職責：
 * 1. 將「Continue」轉化為可預測的 weekly tick
 * 2. 依固定次序執行各 subsystem（training / live / goods / single / fanbase / finance / crisis）
 * 3. 統一處理日期推進、meta.tick、日誌、錯誤保護與 hooks
 *
 * 設計原則：
 * - 本檔本身不實作全部業務細節，只定義結算順序與上下文
 * - 各 engine 只要提供對應 handler，便可插入本 tick pipeline
 * - 即使部分 engine 未完成，tick 仍可安全運作
 */

import {
  cloneGameState,
  touchGameState,
} from '../state/gameState.js';
import {
  getMedicalRecoveryPlan,
  isMedicalHiatus,
} from './medicalSupport.js';
import { runHardcoreAdjudicator } from './hardcoreEngine.js';
import {
  finalizeStoryModeRunState,
  runStoryModeSetup,
} from './storyModeEngine.js';
import { runMessageDeskPass } from './messageDeskEngine.js';
import { reconcileAchievementTiming, runAchievementPass } from './achievementEngine.js';
import { isEntryActive, runScheduleResolutionPhase } from '../resolver/scheduleResolver.js';

export const TICK_ENGINE_VERSION = '0.1.0';
export const DEFAULT_TICK_DAYS = 7;

/**
 * 標準 weekly tick phase。
 * 順序很重要：
 * - 先整理行程與狀態
 * - 再執行工作與訓練
 * - 再做市場 / 財務 / 危機結算
 */
export const TICK_PHASES = Object.freeze([
  'preTick',
  'schedule',
  'training',
  'live',
  'jobs',
  'single',
  'goods',
  'fatigue',
  'conflict',
  'fanbase',
  'finance',
  'crisis',
  'postTick',
]);

/**
 * 建立 tick context。
 * context 只服務本次 tick，不應直接被序列化進 save。
 */
export function createTickContext(gameState, options = {}) {
  return {
    version: TICK_ENGINE_VERSION,
    tickDays: normalizeTickDays(options.tickDays),
    startedAt: new Date().toISOString(),
    warnings: [],
    errors: [],
    reports: [],
    newAchievements: [],
    rng: createSeededRng(gameState?.meta?.seed ?? Date.now(), gameState?.meta?.tick ?? 0),
    delta: createEmptyDelta(),
    hooks: options.hooks ?? {},
    handlers: {
      schedule: runScheduleResolutionPhase,
      ...(options.handlers ?? {}),
    },
    flags: {
      skipCrisis: Boolean(options.skipCrisis),
      dryRun: Boolean(options.dryRun),
      verbose: Boolean(options.verbose),
    },
  };
}

/**
 * 對外主入口。
 *
 * @param {Object} gameState
 * @param {Object} options
 * @returns {{ gameState: Object, context: Object }}
 */
export function runWeeklyTick(gameState, options = {}) {
  const safeState = options.mutateOriginal ? gameState : cloneGameState(gameState);
  const context = createTickContext(safeState, options);

  ensureWorldLog(safeState);
  emitHook(context, 'beforeAll', safeState, context);

  if (safeState?.flags?.runState?.locked) {
    const lockedReport = {
      phase: 'runState',
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      warnings: [
        `Run is locked: ${safeState.flags.runState.message || safeState.flags.runState.endingKey || 'resolved'}.`,
      ],
      errors: [],
      stats: {
        locked: true,
        outcome: safeState.flags.runState.outcome,
        endingKey: safeState.flags.runState.endingKey,
        resolvedAtTick: safeState.flags.runState.resolvedAtTick,
        resolvedAtDate: safeState.flags.runState.resolvedAtDate,
      },
    };
    context.reports.push(lockedReport);
    context.warnings.push(...lockedReport.warnings);
    emitHook(context, 'afterAll', safeState, context);
    return {
      gameState: safeState,
      context,
    };
  }

  reconcileAchievementTiming(safeState);
  for (const phase of TICK_PHASES) {
    runPhase(phase, safeState, context);
  }

  advanceWorldDate(safeState, context.tickDays);
  incrementWorldTick(safeState);
  normalizeGlobalState(safeState);
  normalizeMemberStates(safeState, context);
  const hardcoreReport = runHardcoreAdjudicator(safeState, context);
  if (hardcoreReport) {
    context.reports.push(hardcoreReport);
  }
  finalizeStoryModeRunState(safeState);
  const weekLog = finalizeTickLog(safeState, context);
  const postTick = context.reports.find(report => report.phase === 'postTick');
  const awards = runAchievementPass(safeState, context, postTick);
  context.newAchievements = awards.unlocked;
  // The log must already exist for log-based conditions. Keep its report in
  // sync with the completed pass, including when no awards were earned.
  Object.assign(weekLog.phaseReports.find(report => report.phase === 'postTick').stats, postTick.stats);
  touchGameState(safeState);

  emitHook(context, 'afterAll', safeState, context);

  return {
    gameState: safeState,
    context,
  };
}

/**
 * 單一 phase 執行器。
 */
export function runPhase(phase, gameState, context) {
  const report = {
    phase,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    warnings: [],
    errors: [],
    stats: {},
  };

  context.reports.push(report);
  emitHook(context, `before:${phase}`, gameState, context, report);

  try {
    switch (phase) {
      case 'preTick':
        handlePreTick(gameState, context, report);
        break;
      case 'schedule':
        callHandler('schedule', gameState, context, report);
        break;
      case 'training':
        callHandler('training', gameState, context, report);
        break;
      case 'live':
        callHandler('live', gameState, context, report);
        break;
      case 'jobs':
        callHandler('jobs', gameState, context, report);
        break;
      case 'single':
        callHandler('single', gameState, context, report);
        break;
      case 'goods':
        callHandler('goods', gameState, context, report);
        break;
      case 'fatigue':
        handleFatigueSettlement(gameState, context, report);
        break;
      case 'conflict':
        callHandler('conflict', gameState, context, report);
        break;
      case 'fanbase':
        callHandler('fanbase', gameState, context, report);
        break;
      case 'finance':
        callHandler('finance', gameState, context, report);
        break;
      case 'crisis':
        handleCrisisPhase(gameState, context, report);
        break;
      case 'postTick':
        handlePostTick(gameState, context, report);
        break;
      default:
        report.warnings.push(`Unknown phase: ${phase}`);
        context.warnings.push(`Unknown phase: ${phase}`);
        break;
    }
  } catch (error) {
    const message = formatError(error, phase);
    report.errors.push(message);
    context.errors.push(message);
  }

  report.finishedAt = new Date().toISOString();
  emitHook(context, `after:${phase}`, gameState, context, report);
  return report;
}

/**
 * 預先整理：
 * - 清理上一輪殘留 queue
 * - 初始化本輪 delta 計數
 */
export function handlePreTick(gameState, context, report) {
  context.delta = createEmptyDelta();

  const storySetup = runStoryModeSetup(gameState, context, report);
  if (storySetup?.delta) {
    mergeDelta(context.delta, storySetup.delta);
  }

  const inboxCount = Array.isArray(gameState?.schedules?.inbox)
    ? gameState.schedules.inbox.length
    : 0;

  report.stats.inboxCount = inboxCount;
  report.stats.memberCount = gameState?.members?.allIds?.length ?? 0;
  report.stats.staffCount = gameState?.staff?.allIds?.length ?? 0;
}

/**
 * 顯性 / 隱性疲勞的基礎週結算。
 * 這裡先做保底規則，即使 trainingEngine 未完成，世界仍會慢慢恢復 / 惡化。
 */
export function handleFatigueSettlement(gameState, context, report) {
  const memberIds = gameState?.members?.allIds ?? [];
  let recoveredCount = 0;
  let overworkedCount = 0;
  let recoveryManagedCount = 0;
  let medicalHiatusCount = 0;
  const medicalRoomLevel = Math.max(1, Number(gameState?.facilities?.medicalRoom ?? 1) || 1);
  const recoveryBlocksByMember = buildWeeklyRecoveryBlockMap(gameState, context.tickDays);
  const plannedRestBlockCount = [...recoveryBlocksByMember.values()].reduce((sum, items) => sum + items.length, 0);
  let plannedRestMemberCount = 0;

  memberIds.forEach((memberId) => {
    const member = gameState.members.byId[memberId];
    if (!member?.status) return;

    const recentWorkload = Number(member.seasonal?.recentWorkload ?? 0);
    const appearances = Number(member.seasonal?.recentAppearances ?? 0);
    const onMedicalHiatus = isMedicalHiatus(member);
    const recoveryPlan = getMedicalRecoveryPlan(member);
    const onRecoveryPlan = Boolean(recoveryPlan);
    const restBlocks = recoveryBlocksByMember.get(String(memberId)) || [];
    const plannedRestUnits = restBlocks.length;
    if (plannedRestUnits > 0) plannedRestMemberCount += 1;

    const baseRecovery = appearances <= 1 ? 10 : appearances <= 3 ? 6 : 2;
    const hiddenRecovery = appearances <= 1 ? 6 : 3;
    const sorenessRecovery = appearances <= 2 ? 8 : 4;

    // 重工週的自動懲罰
    if (onMedicalHiatus) {
      member.status.fatigue = clamp100(member.status.fatigue - (baseRecovery + 8 + medicalRoomLevel * 2));
      member.status.hiddenFatigue = clamp100(member.status.hiddenFatigue - (hiddenRecovery + 8 + medicalRoomLevel * 2.4));
      member.status.soreness = clamp100(member.status.soreness - (sorenessRecovery + 9 + medicalRoomLevel * 1.8));
      member.status.stamina = clamp100(member.status.stamina + 12 + medicalRoomLevel * 2.2);
      member.status.morale = clamp100(member.status.morale + 2.4);
      member.status.fanPressure = clamp100(member.status.fanPressure - (4 + medicalRoomLevel));
      recoveredCount += 1;
      recoveryManagedCount += 1;
      medicalHiatusCount += 1;
    } else if (recentWorkload >= 8) {
      const overworkPenaltyFactor = onRecoveryPlan ? 0.55 : 1;
      member.status.hiddenFatigue = clamp100(member.status.hiddenFatigue + 8 * overworkPenaltyFactor);
      member.status.soreness = clamp100(member.status.soreness + 6 * overworkPenaltyFactor);
      member.status.stamina = clamp100(member.status.stamina - 6 * overworkPenaltyFactor);
      member.status.morale = clamp100(member.status.morale - 3 * overworkPenaltyFactor);
      if (onRecoveryPlan) {
        member.status.fatigue = clamp100(member.status.fatigue - 2.5);
        recoveryManagedCount += 1;
      }
      overworkedCount += 1;
    } else {
      const fatigueRecovery = baseRecovery + (onRecoveryPlan ? 4 + medicalRoomLevel : 0);
      const hiddenFatigueRecovery = hiddenRecovery + (onRecoveryPlan ? 4 + medicalRoomLevel * 1.2 : 0);
      const sorenessRelief = sorenessRecovery + (onRecoveryPlan ? 5 + medicalRoomLevel : 0);
      const staminaGain = 8 + (onRecoveryPlan ? 4 + medicalRoomLevel : 0);
      member.status.fatigue = clamp100(member.status.fatigue - fatigueRecovery);
      member.status.hiddenFatigue = clamp100(member.status.hiddenFatigue - hiddenFatigueRecovery);
      member.status.soreness = clamp100(member.status.soreness - sorenessRelief);
      member.status.stamina = clamp100(member.status.stamina + staminaGain);
      if (onRecoveryPlan) {
        member.status.morale = clamp100(member.status.morale + 1.2);
        recoveryManagedCount += 1;
      }
      recoveredCount += 1;
    }

    if (plannedRestUnits > 0) {
      member.status.fatigue = clamp100(member.status.fatigue - plannedRestUnits * (3 + medicalRoomLevel * 0.4));
      member.status.hiddenFatigue = clamp100(member.status.hiddenFatigue - plannedRestUnits * (4 + medicalRoomLevel * 0.55));
      member.status.soreness = clamp100(member.status.soreness - plannedRestUnits * (3 + medicalRoomLevel * 0.45));
      // An uninterrupted AM/PM recovery day adds a small stamina bonus once per week.
      const staminaRecovery = plannedRestUnits * (4 + medicalRoomLevel * 0.5) +
        (restBlocks.some(block => block.fullDay && block.slot === 'am' &&
          restBlocks.some(other => other.fullDay && other.slot === 'pm' && other.dateKey === block.dateKey)) ? 4 : 0);
      member.status.stamina = clamp100(member.status.stamina + staminaRecovery);
      member.status.morale = clamp100(member.status.morale + plannedRestUnits * 0.8);
      member.status.fanPressure = clamp100(member.status.fanPressure - plannedRestUnits * 0.8);
      recoveryManagedCount += 1;
    }

    // 低體力額外影響信心與狀態標籤
    if (member.status.stamina <= 25) {
      member.status.confidence = clamp100(member.status.confidence - 2);
      member.status.currentCondition = 'exhausted';
    } else if (member.status.injuryDays > 0) {
      member.status.currentCondition = 'injured';
    } else if (member.status.fatigue >= 60 || member.status.hiddenFatigue >= 60) {
      member.status.currentCondition = 'heavy';
    } else {
      member.status.currentCondition = 'fit';
    }

    // injury countdown
    if (member.status.injuryDays > 0) {
      const injuryRecoveryDays = context.tickDays +
        (onMedicalHiatus ? 4 + medicalRoomLevel : onRecoveryPlan ? 2 + Math.floor(medicalRoomLevel / 2) : 0) +
        (plannedRestUnits >= 2 ? 1 : 0);
      member.status.injuryDays = Math.max(0, member.status.injuryDays - injuryRecoveryDays);
      if (member.status.injuryDays === 0) {
        member.status.currentCondition = 'fit';
        member.status.morale = clamp100(member.status.morale + 4);
      }
    }
  });

  report.stats.recoveredCount = recoveredCount;
  report.stats.overworkedCount = overworkedCount;
  report.stats.recoveryManagedCount = recoveryManagedCount;
  report.stats.medicalHiatusCount = medicalHiatusCount;
  report.stats.plannedRestBlockCount = plannedRestBlockCount;
  report.stats.plannedRestMemberCount = plannedRestMemberCount;
}

/**
 * 危機 phase。
 * 若 skipCrisis = true，會直接跳過。
 */
export function handleCrisisPhase(gameState, context, report) {
  if (context.flags.skipCrisis) {
    report.warnings.push('Crisis phase skipped by option flag.');
    return;
  }
  callHandler('crisis', gameState, context, report);
}

/**
 * 後處理：
 * - 將 seasonal 的部份值緩慢衰減
 * - 整理本輪 global delta
 */
export function handlePostTick(gameState, context, report) {
  const memberIds = gameState?.members?.allIds ?? [];

  memberIds.forEach((memberId) => {
    const member = gameState.members.byId[memberId];
    if (!member?.seasonal) return;

    const liveAppearancesThisTick = Number(member.seasonal.liveAppearancesThisTick ?? 0);
    member.seasonal.consecutiveLiveWeeks = liveAppearancesThisTick > 0
      ? Math.max(1, Number(member.seasonal.consecutiveLiveWeeks ?? 0) + 1)
      : 0;
    member.seasonal.liveAppearancesThisTick = 0;

    member.seasonal.recentWorkload = decayNumber(member.seasonal.recentWorkload, 2);
    member.seasonal.recentAppearances = decayNumber(member.seasonal.recentAppearances, 1);
    member.seasonal.recentGoodsUsage = decayNumber(member.seasonal.recentGoodsUsage, 1);
    member.seasonal.recentSingleExposure = decayNumber(member.seasonal.recentSingleExposure, 1);
    member.seasonal.recentMediaExposure = decayNumber(member.seasonal.recentMediaExposure, 1);
  });

  const deskPass = runMessageDeskPass(gameState, context, report);
  if (deskPass?.delta) {
    mergeDelta(context.delta, deskPass.delta);
  }

  report.stats.intelMessagesQueued = deskPass?.queuedCount ?? 0;
  report.stats.delta = { ...context.delta };
}

/**
 * handler 呼叫器。
 * 若 subsystem 未完成，不報錯，只留 warning。
 */
export function callHandler(handlerKey, gameState, context, report) {
  const fn = context.handlers?.[handlerKey];

  if (typeof fn !== 'function') {
    report.warnings.push(`Handler not registered: ${handlerKey}`);
    return null;
  }

  const result = fn(gameState, context, report);
  if (result && typeof result === 'object') {
    mergeDelta(context.delta, result.delta);
  }
  return result;
}

/**
 * 日期推進。
 */
export function advanceWorldDate(gameState, tickDays = DEFAULT_TICK_DAYS) {
  if (!gameState?.meta?.date) return gameState;

  const date = new Date(`${gameState.meta.date}T00:00:00`);
  if (Number.isNaN(date.getTime())) return gameState;

  date.setDate(date.getDate() + tickDays);
  gameState.meta.date = toIsoDate(date);
  return gameState;
}

export function incrementWorldTick(gameState) {
  if (!gameState?.meta) return gameState;
  gameState.meta.tick = Number(gameState.meta.tick ?? 0) + 1;
  return gameState;
}

/**
 * 全域數值收口。
 */
export function normalizeGlobalState(gameState) {
  if (!gameState?.global) return gameState;

  gameState.global.funds = Math.max(0, Math.round(Number(gameState.global.funds ?? 0)));
  gameState.global.fanTrust = clamp100(gameState.global.fanTrust);
  gameState.global.reputation = clamp100(gameState.global.reputation);
  gameState.global.boardTrust = clamp100(gameState.global.boardTrust);
  gameState.global.goodwill = clamp100(gameState.global.goodwill);
  gameState.global.campaignSaturation = clamp100(gameState.global.campaignSaturation);
  gameState.global.fanWalletIndex = clampRange(gameState.global.fanWalletIndex, 0, 200);
  gameState.global.industryHeat = clamp100(gameState.global.industryHeat);

  return gameState;
}

/**
 * 成員狀態收口。
 */
export function normalizeMemberStates(gameState, context) {
  const memberIds = gameState?.members?.allIds ?? [];
  let injuryCount = 0;
  let lowMoraleCount = 0;

  memberIds.forEach((memberId) => {
    const member = gameState.members.byId[memberId];
    if (!member?.status) return;

    member.status.stamina = clamp100(member.status.stamina);
    member.status.fatigue = clamp100(member.status.fatigue);
    member.status.hiddenFatigue = clamp100(member.status.hiddenFatigue);
    member.status.soreness = clamp100(member.status.soreness);
    member.status.morale = clamp100(member.status.morale);
    member.status.confidence = clamp100(member.status.confidence);
    member.status.loyalty = clamp100(member.status.loyalty);
    member.status.graduationRisk = clamp100(member.status.graduationRisk);
    member.status.spotlightHunger = clamp100(member.status.spotlightHunger);
    member.status.fanPressure = clamp100(member.status.fanPressure);
    member.status.injuryDays = Math.max(0, Math.round(Number(member.status.injuryDays ?? 0)));

    if (member.status.injuryDays > 0) injuryCount += 1;
    if (member.status.morale <= 35) lowMoraleCount += 1;
  });

  context.delta.injuryCount = injuryCount;
  context.delta.lowMoraleCount = lowMoraleCount;
  return gameState;
}

/**
 * 世界週報。
 */
export function finalizeTickLog(gameState, context) {
  ensureWorldLog(gameState);

  const consequenceSummary = buildWeeklyConsequenceSummary(gameState, context);
  context.consequenceSummary = consequenceSummary;

  const logEntry = {
    tick: gameState.meta.tick,
    date: gameState.meta.date,
    createdAt: new Date().toISOString(),
    delta: { ...context.delta },
    consequenceSummary,
    warnings: [...context.warnings],
    errors: [...context.errors],
    phaseReports: context.reports.map((report) => ({
      phase: report.phase,
      warnings: [...report.warnings],
      errors: [...report.errors],
      stats: { ...report.stats },
    })),
  };

  gameState.records.tickLogs.push(logEntry);

  // 保守起見，只保留最近 120 週 log，避免前端 save 無限膨脹
  if (gameState.records.tickLogs.length > 120) {
    gameState.records.tickLogs = gameState.records.tickLogs.slice(-120);
  }

  return logEntry;
}

export function buildWeeklyConsequenceSummary(gameState, context = {}) {
  const reports = Array.isArray(context?.reports) ? context.reports : [];
  const pain = [];
  const warnings = reports.flatMap((report) =>
    (Array.isArray(report?.warnings) ? report.warnings : []).map((warning) => ({
      phase: String(report?.phase || ''),
      warning: String(warning || ''),
    }))
  );

  const schedule = getPhaseReport(reports, 'schedule');
  const training = getPhaseReport(reports, 'training');
  const live = getPhaseReport(reports, 'live');
  const jobs = getPhaseReport(reports, 'jobs');
  const single = getPhaseReport(reports, 'single');
  const goods = getPhaseReport(reports, 'goods');
  const fatigue = getPhaseReport(reports, 'fatigue');
  const conflict = getPhaseReport(reports, 'conflict');
  const fanbase = getPhaseReport(reports, 'fanbase');
  const finance = getPhaseReport(reports, 'finance');
  const crisis = getPhaseReport(reports, 'crisis');

  const memberCount = Array.isArray(gameState?.members?.allIds)
    ? gameState.members.allIds.length
    : 0;
  const injuryCount = Math.round(toNumber(context?.delta?.injuryCount, countMembersByStatus(gameState, 'injured')));
  const lowMoraleCount = Math.round(toNumber(context?.delta?.lowMoraleCount, countLowMoraleMembers(gameState)));
  const heavyCount = countMembersByCondition(gameState, ['heavy', 'exhausted', 'injured']);
  const fundsAfter = toNumber(gameState?.global?.funds, 0);
  const fanTrust = toNumber(gameState?.global?.fanTrust, 0);
  const boardTrust = toNumber(gameState?.global?.boardTrust, 0);
  const walletIndex = toNumber(gameState?.global?.fanWalletIndex, 0);
  const netCashflow = toNumber(finance?.stats?.netCashflow, 0);
  const fanTrustChange = toNumber(context?.delta?.fanTrustChange, 0);
  const singlesAdvanced = toNumber(context?.delta?.singlesAdvanced, 0);

  addPainIf(pain, toNumber(schedule?.stats?.blockedAssignments, 0) > 0, {
    id: 'schedule-blocked-assignments',
    phase: 'schedule',
    severity: scoreByCount(toNumber(schedule?.stats?.blockedAssignments, 0), 12, 40, 100),
    label: 'Schedule assignments were blocked',
    detail: `${Math.round(toNumber(schedule?.stats?.blockedAssignments, 0))} member assignments could not be resolved before the week ran.`,
    metric: {
      key: 'blockedAssignments',
      value: Math.round(toNumber(schedule?.stats?.blockedAssignments, 0)),
    },
  });

  addPainIf(pain, toNumber(schedule?.stats?.conflictedAssignments, 0) > 0, {
    id: 'schedule-conflicts',
    phase: 'schedule',
    severity: scoreByCount(toNumber(schedule?.stats?.conflictedAssignments, 0), 4, 12, 36),
    label: 'Schedule conflicts leaked into the week',
    detail: `${Math.round(toNumber(schedule?.stats?.conflictedAssignments, 0))} assignments landed in conflict.`,
    metric: {
      key: 'conflictedAssignments',
      value: Math.round(toNumber(schedule?.stats?.conflictedAssignments, 0)),
    },
  });

  addPainIf(pain, toNumber(training?.stats?.skippedMembers, 0) > 0, {
    id: 'training-skips',
    phase: 'training',
    severity: scoreByCount(toNumber(training?.stats?.skippedMembers, 0), 5, 18, 60),
    label: 'Training could not reach the whole team',
    detail: `${Math.round(toNumber(training?.stats?.skippedMembers, 0))} members skipped training because of injury, lock, recovery, or missing plans.`,
    metric: {
      key: 'skippedMembers',
      value: Math.round(toNumber(training?.stats?.skippedMembers, 0)),
    },
  });

  const liveIncidentCount = toNumber(live?.stats?.incidents, 0);
  const liveIncidentsRecoverable =
    liveIncidentCount > 0 &&
    toNumber(live?.stats?.cancelledLives, 0) <= 0 &&
    toNumber(context?.delta?.injuryCount, 0) <= 0;
  addPainIf(pain, liveIncidentCount > 0, {
    id: 'live-incidents',
    phase: 'live',
    severity: liveIncidentsRecoverable
      ? scoreByCount(liveIncidentCount, 3, 8, 18)
      : scoreByCount(liveIncidentCount, 2, 6, 30),
    label: liveIncidentsRecoverable
      ? 'Live operations had rough edges but finished'
      : 'Live operations produced visible damage',
    detail: liveIncidentsRecoverable
      ? `${Math.round(liveIncidentCount)} live rough spots were contained without injuries or cancellations.`
      : `${Math.round(liveIncidentCount)} live incidents hit performance, attendance, or member condition.`,
    metric: {
      key: 'incidents',
      value: Math.round(liveIncidentCount),
    },
  });

  addPainIf(pain, toNumber(live?.stats?.cancelledLives, 0) > 0, {
    id: 'live-cancellations',
    phase: 'live',
    severity: scoreByCount(toNumber(live?.stats?.cancelledLives, 0), 1, 3, 55),
    label: 'Shows were cancelled',
    detail: `${Math.round(toNumber(live?.stats?.cancelledLives, 0))} live events collapsed before settlement.`,
    metric: {
      key: 'cancelledLives',
      value: Math.round(toNumber(live?.stats?.cancelledLives, 0)),
    },
  });

  addPainIf(pain, toNumber(jobs?.stats?.cancelledJobs, 0) > 0 || toNumber(jobs?.stats?.partialJobs, 0) > 0, {
    id: 'job-delivery-risk',
    phase: 'jobs',
    severity: scoreByCount(
      toNumber(jobs?.stats?.cancelledJobs, 0) * 2 + toNumber(jobs?.stats?.partialJobs, 0),
      1,
      4,
      36
    ),
    label: 'External work quality was compromised',
    detail: `${Math.round(toNumber(jobs?.stats?.cancelledJobs, 0))} jobs cancelled and ${Math.round(toNumber(jobs?.stats?.partialJobs, 0))} ran partial.`,
    metric: {
      key: 'jobProblems',
      value: Math.round(toNumber(jobs?.stats?.cancelledJobs, 0) + toNumber(jobs?.stats?.partialJobs, 0)),
    },
  });

  addPainIf(pain, toNumber(single?.stats?.handshakeIncidentCount, 0) > 0, {
    id: 'single-handshake-incidents',
    phase: 'single',
    severity: scoreByCount(toNumber(single?.stats?.handshakeIncidentCount, 0), 1, 3, 48),
    label: 'Handshake risk became real',
    detail: `${Math.round(toNumber(single?.stats?.handshakeIncidentCount, 0))} handshake incidents were reported for the active single.`,
    metric: {
      key: 'handshakeIncidentCount',
      value: Math.round(toNumber(single?.stats?.handshakeIncidentCount, 0)),
    },
  });

  addPainIf(pain, toNumber(single?.stats?.centerPressure, 0) >= 55, {
    id: 'single-center-pressure',
    phase: 'single',
    severity: scoreByThreshold(toNumber(single?.stats?.centerPressure, 0), 55, 85, 42),
    label: 'The center is under dangerous pressure',
    detail: `Center pressure reached ${round2(toNumber(single?.stats?.centerPressure, 0))}.`,
    metric: {
      key: 'centerPressure',
      value: round2(toNumber(single?.stats?.centerPressure, 0)),
    },
  });

  addPainIf(pain, toNumber(single?.stats?.fairnessRisk, 0) >= 45, {
    id: 'single-fairness-risk',
    phase: 'single',
    severity: scoreByThreshold(toNumber(single?.stats?.fairnessRisk, 0), 45, 80, 40),
    label: 'Selection fairness is becoming a backlash source',
    detail: `Single fairness risk reached ${round2(toNumber(single?.stats?.fairnessRisk, 0))}.`,
    metric: {
      key: 'fairnessRisk',
      value: round2(toNumber(single?.stats?.fairnessRisk, 0)),
    },
  });

  addPainIf(pain, toNumber(goods?.stats?.pendingFinanceEntries, 0) > 0, {
    id: 'goods-cash-timing',
    phase: 'goods',
    severity: scoreByCount(toNumber(goods?.stats?.pendingFinanceEntries, 0), 2, 8, 24),
    label: 'Goods cash timing still needs attention',
    detail: `${Math.round(toNumber(goods?.stats?.pendingFinanceEntries, 0))} goods finance entries remain pending.`,
    metric: {
      key: 'pendingFinanceEntries',
      value: Math.round(toNumber(goods?.stats?.pendingFinanceEntries, 0)),
    },
  });

  addPainIf(pain, toNumber(fatigue?.stats?.overworkedCount, 0) > 0, {
    id: 'overwork-debt',
    phase: 'fatigue',
    severity: scoreByCount(toNumber(fatigue?.stats?.overworkedCount, 0), 3, 12, 48),
    label: 'Overwork debt increased',
    detail: `${Math.round(toNumber(fatigue?.stats?.overworkedCount, 0))} members were pushed hard enough to carry extra hidden fatigue.`,
    metric: {
      key: 'overworkedCount',
      value: Math.round(toNumber(fatigue?.stats?.overworkedCount, 0)),
    },
  });

  addPainIf(pain, injuryCount > 0, {
    id: 'injury-load',
    phase: 'fatigue',
    severity: scoreByCount(injuryCount, 2, 10, 60),
    label: 'Injuries are shaping the roster',
    detail: `${injuryCount} members are carrying injury days after settlement.`,
    metric: {
      key: 'injuryCount',
      value: injuryCount,
    },
  });

  addPainIf(pain, lowMoraleCount > 0, {
    id: 'low-morale-load',
    phase: 'fatigue',
    severity: scoreByCount(lowMoraleCount, 3, 16, 45),
    label: 'Low morale is no longer isolated',
    detail: `${lowMoraleCount} members ended the week at low morale.`,
    metric: {
      key: 'lowMoraleCount',
      value: lowMoraleCount,
    },
  });

  addPainIf(pain, toNumber(conflict?.stats?.burnoutHighRisk, 0) > 0, {
    id: 'burnout-redline',
    phase: 'conflict',
    severity: scoreByCount(toNumber(conflict?.stats?.burnoutHighRisk, 0), 3, 12, 52),
    label: 'Burnout redlines are spreading',
    detail: `${Math.round(toNumber(conflict?.stats?.burnoutHighRisk, 0))} members are in high burnout danger and need recovery before injuries start.`,
    metric: {
      key: 'burnoutHighRisk',
      value: Math.round(toNumber(conflict?.stats?.burnoutHighRisk, 0)),
    },
  });

  addPainIf(pain, toNumber(conflict?.stats?.careerTriggered, 0) > 0, {
    id: 'career-frustration',
    phase: 'conflict',
    severity: scoreByCount(toNumber(conflict?.stats?.careerTriggered, 0), 3, 12, 42),
    label: 'Career frustration is becoming visible',
    detail: `${Math.round(toNumber(conflict?.stats?.careerTriggered, 0))} members entered career frustration from role, exposure, or momentum gaps.`,
    metric: {
      key: 'careerTriggered',
      value: Math.round(toNumber(conflict?.stats?.careerTriggered, 0)),
    },
  });

  addPainIf(pain, toNumber(conflict?.stats?.pressureTriggered, 0) > 0, {
    id: 'spotlight-pressure',
    phase: 'conflict',
    severity: scoreByCount(toNumber(conflict?.stats?.pressureTriggered, 0), 2, 8, 36),
    label: 'Spotlight pressure is cracking members',
    detail: `${Math.round(toNumber(conflict?.stats?.pressureTriggered, 0))} members hit pressure events this week.`,
    metric: {
      key: 'pressureTriggered',
      value: Math.round(toNumber(conflict?.stats?.pressureTriggered, 0)),
    },
  });

  addPainIf(pain, fanTrustChange <= -2 || fanTrust <= 35, {
    id: 'fan-trust-damage',
    phase: 'fanbase',
    severity: Math.max(
      scoreByThreshold(Math.abs(Math.min(0, fanTrustChange)), 2, 10, 30),
      scoreByThreshold(50 - fanTrust, 15, 45, 45)
    ),
    label: 'Fan trust took damage',
    detail: `Fan trust is ${round2(fanTrust)} after a weekly change of ${signed(round2(fanTrustChange))}.`,
    metric: {
      key: 'fanTrust',
      value: round2(fanTrust),
      change: round2(fanTrustChange),
    },
  });

  addPainIf(pain, String(fanbase?.stats?.marketMood || '') === 'tense' || String(fanbase?.stats?.marketMood || '') === 'cynical', {
    id: 'market-mood-risk',
    phase: 'fanbase',
    severity: String(fanbase?.stats?.marketMood || '') === 'cynical' ? 62 : 38,
    label: 'Market mood is turning against operations',
    detail: `Fanbase mood ended as ${String(fanbase?.stats?.marketMood || '')}.`,
    metric: {
      key: 'marketMood',
      value: String(fanbase?.stats?.marketMood || ''),
    },
  });

  addPainIf(pain, netCashflow < 0, {
    id: 'negative-cashflow',
    phase: 'finance',
    severity: scoreByThreshold(Math.abs(netCashflow), 500000, 4000000, 35),
    label: 'This week burned cash',
    detail: `Net cashflow was ${formatMoney(netCashflow)}; funds ended at ${formatMoney(fundsAfter)}.`,
    metric: {
      key: 'netCashflow',
      value: Math.round(netCashflow),
    },
  });

  addPainIf(pain, toNumber(finance?.stats?.blockedEntries, 0) > 0, {
    id: 'finance-blocked-entries',
    phase: 'finance',
    severity: scoreByCount(toNumber(finance?.stats?.blockedEntries, 0), 1, 4, 65),
    label: 'Cash constraints blocked settlement',
    detail: `${Math.round(toNumber(finance?.stats?.blockedEntries, 0))} finance entries could not be paid.`,
    metric: {
      key: 'blockedEntries',
      value: Math.round(toNumber(finance?.stats?.blockedEntries, 0)),
    },
  });

  addPainIf(pain, toNumber(crisis?.stats?.queuedCount, 0) > 0, {
    id: 'crisis-queued',
    phase: 'crisis',
    severity: 58,
    label: 'A crisis entered the inbox',
    detail: `${Math.round(toNumber(crisis?.stats?.queuedCount, 0))} crisis item was queued and now demands a decision.`,
    metric: {
      key: 'queuedCount',
      value: Math.round(toNumber(crisis?.stats?.queuedCount, 0)),
    },
  });

  warnings.slice(0, 3).forEach((item, index) => {
    pain.push({
      id: `warning-${index + 1}`,
      phase: item.phase,
      severity: 18,
      label: 'Notable warning',
      detail: item.warning,
      metric: null,
    });
  });

  const topPain = pain
    .filter((item) => item && item.detail)
    .sort((left, right) => toNumber(right.severity, 0) - toNumber(left.severity, 0))
    .slice(0, 6);

  const storySeeds = topPain.slice(0, 4).map((item) => ({
    phase: item.phase,
    prompt: item.detail,
  }));

  return {
    week: Math.max(0, Math.round(toNumber(gameState?.meta?.tick, 0))),
    date: String(gameState?.meta?.date || ''),
    severity: resolveConsequenceSeverity(topPain),
    headline: buildConsequenceHeadline(topPain, {
      memberCount,
      singlesAdvanced,
      netCashflow,
      fanTrust,
    }),
    topPain,
    storySeeds,
    metrics: {
      memberCount,
      heavyCount,
      injuryCount,
      lowMoraleCount,
      fundsAfter: Math.round(fundsAfter),
      netCashflow: Math.round(netCashflow),
      fanTrust: round2(fanTrust),
      boardTrust: round2(boardTrust),
      walletIndex: round2(walletIndex),
      fanTrustChange: round2(fanTrustChange),
      warningCount: warnings.length,
      errorCount: Array.isArray(context?.errors) ? context.errors.length : 0,
    },
  };
}

/**
 * 初始化 records.tickLogs。
 */
export function ensureWorldLog(gameState) {
  if (!gameState.records) gameState.records = {};
  if (!Array.isArray(gameState.records.tickLogs)) {
    gameState.records.tickLogs = [];
  }
  return gameState.records.tickLogs;
}

/**
 * Empty delta。
 */
export function createEmptyDelta() {
  return {
    fundChange: 0,
    fanTrustChange: 0,
    reputationChange: 0,
    boardTrustChange: 0,
    goodwillChange: 0,
    walletIndexChange: 0,
    injuredMembers: [],
    moraleDrops: [],
    loyaltyDrops: [],
    crisisTriggered: [],
    goodsProjectsCompleted: 0,
    singlesAdvanced: 0,
    jobsCompleted: 0,
    livesCompleted: 0,
    trainingSessions: 0,
    injuryCount: 0,
    lowMoraleCount: 0,
  };
}

/**
 * 合併 subsystem 回傳 delta。
 */
export function mergeDelta(baseDelta, incomingDelta = {}) {
  if (!incomingDelta || typeof incomingDelta !== 'object') return baseDelta;

  Object.entries(incomingDelta).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      if (!Array.isArray(baseDelta[key])) baseDelta[key] = [];
      baseDelta[key].push(...value);
      return;
    }

    if (typeof value === 'number') {
      baseDelta[key] = Number(baseDelta[key] ?? 0) + value;
      return;
    }

    baseDelta[key] = value;
  });

  return baseDelta;
}

/**
 * hook 執行器。
 */
function getPhaseReport(reports = [], phase) {
  return reports.find((report) => String(report?.phase || '') === phase) || null;
}

function addPainIf(pain, condition, item) {
  if (!condition) return;
  pain.push({
    ...item,
    severity: round2(clampRange(item?.severity ?? 0, 0, 100)),
  });
}

function scoreByCount(value, soft, hard, maxScore = 60) {
  const count = toNumber(value, 0);
  if (count <= 0) return 0;
  if (count <= soft) return Math.max(12, (count / Math.max(soft, 1)) * maxScore * 0.45);
  if (count >= hard) return maxScore;
  return maxScore * (0.45 + ((count - soft) / Math.max(hard - soft, 1)) * 0.55);
}

function scoreByThreshold(value, soft, hard, maxScore = 60) {
  const amount = toNumber(value, 0);
  if (amount <= 0) return 0;
  if (amount <= soft) return Math.max(10, (amount / Math.max(soft, 1)) * maxScore * 0.35);
  if (amount >= hard) return maxScore;
  return maxScore * (0.35 + ((amount - soft) / Math.max(hard - soft, 1)) * 0.65);
}

function countMembersByCondition(gameState, conditions = []) {
  const conditionSet = new Set(conditions.map((item) => String(item || '')));
  return getStateMembers(gameState)
    .filter((member) => conditionSet.has(String(member?.status?.currentCondition || '')))
    .length;
}

function countMembersByStatus(gameState, condition) {
  return getStateMembers(gameState)
    .filter((member) => String(member?.status?.currentCondition || '') === condition)
    .length;
}

function countLowMoraleMembers(gameState) {
  return getStateMembers(gameState)
    .filter((member) => toNumber(member?.status?.morale, 80) <= 35)
    .length;
}

function getStateMembers(gameState) {
  const ids = Array.isArray(gameState?.members?.allIds) ? gameState.members.allIds : [];
  return ids.map((id) => gameState?.members?.byId?.[id]).filter(Boolean);
}

function resolveConsequenceSeverity(topPain = []) {
  const highest = toNumber(topPain?.[0]?.severity, 0);
  if (highest >= 70) return 'critical';
  if (highest >= 48) return 'damage';
  if (highest >= 28) return 'pressure';
  if (topPain.length > 0) return 'watch';
  return 'stable';
}

function buildConsequenceHeadline(topPain = [], metrics = {}) {
  if (topPain.length === 0) {
    return 'Week closed without a major visible consequence.';
  }

  const primary = topPain[0];
  const secondary = topPain.find((item) => item.phase !== primary.phase);
  if (secondary) {
    return `${primary.label}; ${secondary.label}.`;
  }

  if (toNumber(metrics.singlesAdvanced, 0) > 0) {
    return `${primary.label} while the single project advanced.`;
  }

  if (toNumber(metrics.netCashflow, 0) < 0) {
    return `${primary.label} and cashflow stayed negative.`;
  }

  if (toNumber(metrics.fanTrust, 100) <= 35) {
    return `${primary.label} with fan trust in danger.`;
  }

  return `${primary.label}.`;
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function round2(value) {
  return Math.round(toNumber(value, 0) * 100) / 100;
}

function signed(value) {
  const number = round2(value);
  return number > 0 ? `+${number}` : String(number);
}

function formatMoney(value) {
  const number = Math.round(toNumber(value, 0));
  const prefix = number < 0 ? '-' : '';
  return `${prefix}JPY ${Math.abs(number).toLocaleString('en-US')}`;
}

export function emitHook(context, hookKey, gameState, tickContext, report = null) {
  const hook = context?.hooks?.[hookKey];
  if (typeof hook !== 'function') return;

  try {
    hook(gameState, tickContext, report);
  } catch (error) {
    context.errors.push(formatError(error, `hook:${hookKey}`));
  }
}

/**
 * 工具：標準日字串。
 */
export function toIsoDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function normalizeTickDays(value) {
  const days = Number(value);
  if (!Number.isFinite(days) || days <= 0) return DEFAULT_TICK_DAYS;
  return Math.max(1, Math.round(days));
}

export function clamp100(value) {
  return clampRange(value, 0, 100);
}

export function clampRange(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

export function decayNumber(value, amount = 1) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, num - amount);
}

export function formatError(error, scope = 'unknown') {
  if (error instanceof Error) {
    return `[${scope}] ${error.message}`;
  }
  return `[${scope}] ${String(error)}`;
}

function buildWeeklyRecoveryBlockMap(gameState, tickDays = DEFAULT_TICK_DAYS) {
  const referenceDate = normalizeCalendarDateKey(gameState?.meta?.date);
  if (!referenceDate) return new Map();

  const endDate = addDaysToCalendarDateKey(referenceDate, Math.max(0, normalizeTickDays(tickDays) - 1));
  const result = new Map();
  const calendar = Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [];

  const recalled = new Set();
  for (const show of calendar) {
    if (show.dateKey < referenceDate || show.dateKey > endDate) continue;
    for (const call of show.liveSettlement?.emergencyCalls ?? []) {
      if (call.recall) recalled.add(`${show.dateKey}/${call.memberId}`);
    }
  }

  calendar.forEach((entry) => {
    if (!isWeeklyRecoveryBlockEntry(entry) || !isEntryActive(entry)) return;
    const dateKey = normalizeCalendarDateKey(entry?.dateKey);
    if (!dateKey || dateKey < referenceDate || dateKey > endDate) return;

    const memberIds = uniqueCalendarStrings([
      ...(Array.isArray(entry?.memberIds) ? entry.memberIds : []),
      ...(Array.isArray(entry?.requestedMemberIds) ? entry.requestedMemberIds : []),
    ]);

    memberIds.forEach((memberId) => {
      if (recalled.has(`${dateKey}/${memberId}`)) return;
      if (!result.has(memberId)) result.set(memberId, []);
      result.get(memberId).push({
        id: String(entry.id || ''),
        fullDay: entry.metadata?.fullDay === true && !entry.conflictedMemberIds?.includes(memberId),
        slot: entry.metadata?.calendarSlot,
        dateKey,
      });
    });
  });

  return result;
}

function isWeeklyRecoveryBlockEntry(entry = {}) {
  return cleanCalendarText(entry?.subtype).toLowerCase() === 'recoveryblock' ||
    cleanCalendarText(entry?.metadata?.calendarMode) === 'recovery';
}

function normalizeCalendarDateKey(value) {
  const raw = cleanCalendarText(value);
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) return raw.slice(0, 10);
  return '';
}

function addDaysToCalendarDateKey(dateKey, deltaDays) {
  const normalized = normalizeCalendarDateKey(dateKey);
  if (!normalized) return '';
  const date = new Date(`${normalized}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Math.round(Number(deltaDays) || 0));
  return date.toISOString().slice(0, 10);
}

function uniqueCalendarStrings(values = []) {
  return [...new Set(values.map((value) => cleanCalendarText(value)).filter(Boolean))];
}

function cleanCalendarText(value) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';
}

/**
 * 簡單 seeded RNG。
 * 足夠應付事件權重與 weekly roll；之後可替換成更穩定 PRNG。
 */
export function createSeededRng(seed, tick = 0) {
  let state = ((Number(seed) || 1) + (Number(tick) || 0) * 1013904223) >>> 0;

  return {
    next() {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return ((state >>> 0) % 1000000) / 1000000;
    },
    nextInt(min, max) {
      const low = Math.ceil(min);
      const high = Math.floor(max);
      return Math.floor(this.next() * (high - low + 1)) + low;
    },
    pick(list = []) {
      if (!Array.isArray(list) || list.length === 0) return null;
      return list[this.nextInt(0, list.length - 1)];
    },
    chance(probability) {
      const p = Math.max(0, Math.min(1, Number(probability) || 0));
      return this.next() < p;
    },
  };
}

export default {
  TICK_ENGINE_VERSION,
  DEFAULT_TICK_DAYS,
  TICK_PHASES,
  createTickContext,
  runWeeklyTick,
  runPhase,
  handlePreTick,
  handleFatigueSettlement,
  handleCrisisPhase,
  handlePostTick,
  callHandler,
  advanceWorldDate,
  incrementWorldTick,
  normalizeGlobalState,
  normalizeMemberStates,
  finalizeTickLog,
  buildWeeklyConsequenceSummary,
  ensureWorldLog,
  createEmptyDelta,
  mergeDelta,
  emitHook,
  toIsoDate,
  normalizeTickDays,
  clamp100,
  clampRange,
  decayNumber,
  formatError,
  createSeededRng,
};
