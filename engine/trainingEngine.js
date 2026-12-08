import { growthContext, developmentGain } from './memberGrowth.js';
import { getFmAttributes } from '../data/memberAttributeModel.js';

/**
 * AKB48 Manager / AKB Producer
 * engine/trainingEngine.js
 *
 * 訓練引擎。
 *
 * 目標：
 * 1. 把訓練由單純「加 exp」改成完整的成長 / 疲勞 / 傷病 / 士氣系統
 * 2. 支援不同訓練強度與 focus（technical / mental / social / physical）
 * 3. 支援 staff / coach style 對結果的放大或副作用
 * 4. 對接 tickEngine 的 training phase
 *
 * 設計原則：
 * - 成長有遞減：越接近 PA，升得越慢
 * - 高強度有代價：hiddenFatigue / soreness / morale 下降 / injury risk 上升
 * - 無訓練不等於零效果：仍有恢復、但會失去追趕速度
 */

import { getMember, getStaff, listMembers } from '../state/gameState.js';
import {
  getMedicalRecoveryPlan,
  isMedicalRecoveryTrainingItem,
} from './medicalSupport.js';
import {
  getMedicalFacilityInjuryMitigation,
  getTrainingFacilityExpMultiplier,
} from './facilitiesManagerEngine.js';
import { resolveStyleMomentumExpMultiplier } from './styleTrendEngine.js';

export const TRAINING_ENGINE_VERSION = '0.1.0';

export const TRAINING_INTENSITY = Object.freeze({
  light: {
    key: 'light',
    expMultiplier: 0.55,
    fatigueMultiplier: 0.45,
    sorenessMultiplier: 0.35,
    moraleImpact: 1,
    injuryMultiplier: 0.45,
  },
  normal: {
    key: 'normal',
    expMultiplier: 1,
    fatigueMultiplier: 1,
    sorenessMultiplier: 1,
    moraleImpact: 0,
    injuryMultiplier: 1,
  },
  hard: {
    key: 'hard',
    expMultiplier: 1.28,
    fatigueMultiplier: 1.55,
    sorenessMultiplier: 1.45,
    moraleImpact: -2,
    injuryMultiplier: 1.55,
  },
  brutal: {
    key: 'brutal',
    expMultiplier: 1.52,
    fatigueMultiplier: 2.1,
    sorenessMultiplier: 1.95,
    moraleImpact: -5,
    injuryMultiplier: 2.2,
  },
});

export const TRAINING_FOCUS = Object.freeze({
  technical: {
    key: 'technical',
    primary: ['dance', 'vocal', 'expression', 'stage_presence'],
    secondary: ['consistency', 'professionalism'],
    label: '技術',
  },
  mental: {
    key: 'mental',
    primary: ['pressure', 'consistency', 'professionalism', 'confidence_proxy'],
    secondary: ['teamwork', 'leadership'],
    label: '心理',
  },
  social: {
    key: 'social',
    primary: ['fan_service', 'talk', 'variety_sense', 'sns_skill'],
    secondary: ['commercial_value', 'teamwork'],
    label: '社交',
  },
  physical: {
    key: 'physical',
    primary: ['stamina', 'availability', 'recovery', 'dance'],
    secondary: ['work_rate', 'adaptability'],
    label: '體能',
  },
});

export const COACH_STYLE = Object.freeze({
  neutral: {
    key: 'neutral',
    expBoost: 1,
    fatigueBoost: 1,
    sorenessBoost: 1,
    moraleBonus: 0,
    injuryMitigation: 0,
  },
  hardliner: {
    key: 'hardliner',
    expBoost: 1.18,
    fatigueBoost: 1.3,
    sorenessBoost: 1.25,
    moraleBonus: -2,
    injuryMitigation: -0.08,
  },
  technician: {
    key: 'technician',
    expBoost: 1.1,
    fatigueBoost: 1,
    sorenessBoost: 0.95,
    moraleBonus: 0,
    injuryMitigation: 0.05,
  },
  nurturer: {
    key: 'nurturer',
    expBoost: 0.92,
    fatigueBoost: 0.8,
    sorenessBoost: 0.72,
    moraleBonus: 2,
    injuryMitigation: 0.12,
  },
  showbiz: {
    key: 'showbiz',
    expBoost: 1.04,
    fatigueBoost: 0.95,
    sorenessBoost: 0.9,
    moraleBonus: 1,
    injuryMitigation: 0.03,
  },
  disciplinarian: {
    key: 'disciplinarian',
    expBoost: 1.08,
    fatigueBoost: 1.15,
    sorenessBoost: 1.08,
    moraleBonus: -1,
    injuryMitigation: -0.02,
  },
});

/**
 * 對外主入口：供 tickEngine 調用。
 *
 * options.handlers.training 會傳入 gameState + context；
 * 這裡直接讀取 schedules.staffTasks / member queues / default policy。
 */
export function runTrainingPhase(gameState, context, report) {
  const plan = resolveTrainingPlan(gameState, context);
  const outcomes = [];
  const delta = {
    trainingSessions: 0,
    injuredMembers: [],
    moraleDrops: [],
  };

  plan.sessions.forEach((session) => {
    const outcome = executeTrainingSession(gameState, session, context);
    outcomes.push(outcome);

    delta.trainingSessions += 1;
    if (outcome.injuryTriggered) delta.injuredMembers.push(session.memberId);
    if (outcome.moraleChange < 0) delta.moraleDrops.push(session.memberId);
  });

  const totalProgressPoints = round2(sum(outcomes.map((outcome) => outcome.progressPoints)));
  const rookieProgressPoints = round2(sum(outcomes.map((outcome) => outcome.rookieProgressPoints)));

  report.stats = {
    ...(report.stats || {}),
    plannedSessions: plan.sessions.length,
    completedSessions: outcomes.length,
    skippedMembers: plan.skippedMemberIds.length,
    recoverySessions: outcomes.filter((outcome) => outcome.isRecoverySession).length,
    rehearsalSessions: outcomes.filter((outcome) => String(outcome.source || '').includes('rehearsal')).length,
    injuryTriggered: outcomes.filter((o) => o.injuryTriggered).length,
    avgExpGain: round1(average(outcomes.map((o) => o.totalExpGain))),
    totalProgressPoints,
    rookieProgressPoints,
    awakeningSessions: outcomes.filter((o) => num(o.awakeningExpMultiplier, 1) > 1).length,
    styleMomentumSessions: outcomes.filter((o) => num(o.styleMomentumExpMultiplier, 1) > 1).length,
    facilityExpMultiplier: getTrainingFacilityExpMultiplier(gameState),
    facilityInjuryMitigation: getMedicalFacilityInjuryMitigation(gameState),
  };

  if (plan.skippedMemberIds.length > 0) {
    report.warnings.push(`${plan.skippedMemberIds.length} members skipped training due to lock / injury / no plan.`);
  }

  return {
    plan,
    outcomes,
    delta: {
      ...delta,
      totalProgressPoints,
      rookieProgressPoints,
    },
  };
}

/**
 * 解析本週訓練計劃。
 * 優先順序：
 * 1. member.queues.scheduledTraining
 * 2. schedules.staffTasks 中 role=training
 * 3. fallback default policy
 */
export function resolveTrainingPlan(gameState, context) {
  const members = listMembers(gameState);
  const sessions = [];
  const skippedMemberIds = [];
  const staffTaskPlans = buildStaffTaskTrainingPlanMap(gameState, context);

  members.forEach((member) => {
    if (!member?.status) return;
    const explicitPlan = extractMemberTrainingPlan(member);
    const recoveryPlan = getMedicalRecoveryPlan(member);

    if (member.status.availabilityLock) {
      skippedMemberIds.push(member.id);
      return;
    }
    if (member.status.injuryDays > 0 && !recoveryPlan) {
      skippedMemberIds.push(member.id);
      return;
    }

    const staffTaskPlan = explicitPlan ? null : staffTaskPlans.get(String(member.id)) ?? null;
    const fallbackPlan = explicitPlan || staffTaskPlan ? null : createFallbackTrainingPlan(member, gameState);
    const selectedPlan = explicitPlan || staffTaskPlan || fallbackPlan;

    if (!selectedPlan) {
      skippedMemberIds.push(member.id);
      return;
    }

    sessions.push({
      memberId: member.id,
      intensity: selectedPlan.intensity,
      focus: selectedPlan.focus,
      isolatedSkill: selectedPlan.isolatedSkill,
      coachId: selectedPlan.coachId || null,
      source: selectedPlan.source,
      medicalRecovery: selectedPlan.medicalRecovery === true,
    });
  });

  return {
    sessions,
    skippedMemberIds,
  };
}

export function extractMemberTrainingPlan(member) {
  const queue = Array.isArray(member?.queues?.scheduledTraining)
    ? member.queues.scheduledTraining
    : [];

  const active = queue.find((item) => item && item.active !== false);
  if (!active) return null;

  return {
    intensity: normalizeIntensity(active.intensity),
    focus: normalizeFocus(active.focus),
    isolatedSkill: active.isolatedSkill,
    coachId: active.soloPractice ? null : active.coachId || null,
    source: active.source || 'member_queue',
    medicalRecovery: isMedicalRecoveryTrainingItem(active),
  };
}

export function buildStaffTaskTrainingPlanMap(gameState, context = {}) {
  const referenceDate = normalizeDateKey(context?.referenceDate ?? gameState?.meta?.date);
  const windowEnd = addDaysToDateKey(referenceDate, 6);
  const tasks = Array.isArray(gameState?.schedules?.staffTasks) ? gameState.schedules.staffTasks : [];
  const map = new Map();

  tasks
    .filter((task) => isScopedTrainingTask(task, referenceDate, windowEnd))
    .sort(compareScopedTrainingTasks)
    .forEach((task) => {
      const plan = extractStaffTaskTrainingPlan(task);
      if (!plan) return;

      normalizeIdArray(task.memberIds ?? task.assignedMemberIds ?? task.metadata?.memberIds).forEach((memberId) => {
        if (!memberId || map.has(memberId)) return;
        map.set(memberId, plan);
      });
    });

  return map;
}

export function extractStaffTaskTrainingPlan(task = {}) {
  const role = clean(task.role).toLowerCase();
  const taskType = clean(task.taskType || task.metadata?.taskType).toLowerCase();
  if (!['training', 'rehearsal'].includes(role) && taskType !== 'rehearsal') return null;

  return {
    intensity: normalizeIntensity(task.intensity),
    focus: normalizeFocus(task.focus || (taskType === 'rehearsal' ? 'technical' : 'technical')),
    coachId: clean(task.coachId) || null,
    source: taskType === 'rehearsal' || role === 'rehearsal' ? 'staff_task_rehearsal' : 'staff_task_training',
    medicalRecovery: false,
    rehearsal: taskType === 'rehearsal' || role === 'rehearsal',
    taskId: clean(task.id),
    linkedEntryId: clean(task.linkedEntryId || task.metadata?.linkedEntryId),
  };
}

/**
 * Fallback policy：
 * 讓世界在未有 UI 指派前都能自然運作。
 */
export function createFallbackTrainingPlan(member, gameState) {
  const status = member.status || {};
  const attrs = member.attributes || {};
  const pendingLiveLoad = calculatePendingLiveLoad(member);

  // 傷未好 / 極低體力：休息週
  if (num(status.stamina) <= 22 || num(status.hiddenFatigue) >= 76 || pendingLiveLoad.count >= 3 || pendingLiveLoad.load >= 7) {
    return {
      intensity: 'light',
      focus: 'physical',
      coachId: guessRecoveryCoachId(gameState),
      source: pendingLiveLoad.count > 0 ? 'fallback_live_recovery' : 'fallback_recovery',
      medicalRecovery: true,
    };
  }

  if (pendingLiveLoad.count >= 2 || pendingLiveLoad.load >= 4.5) {
    return {
      intensity: 'light',
      focus: 'physical',
      coachId: guessRecoveryCoachId(gameState),
      source: 'fallback_load_pacing',
      medicalRecovery: false,
    };
  }

  // 高 spotlight 飢渴：向 social / mental 走
  if (num(status.spotlightHunger) >= 55) {
    return {
      intensity: 'normal',
      focus: num(attrs.talk) < num(attrs.fan_service) ? 'social' : 'mental',
      coachId: guessShowbizCoachId(gameState),
      source: 'fallback_spotlight',
    };
  }

  // 高 PA、CA 未追上：優先技術
  const pa = num(attrs.potential_ability || attrs.potentialAbility || attrs.PA);
  const ca = num(attrs.current_ability || attrs.currentAbility || attrs.CA);
  if (pa - ca >= 18) {
    return {
      intensity: 'normal',
      focus: 'technical',
      coachId: guessTechnicalCoachId(gameState),
      source: 'fallback_growth',
    };
  }

  // 預設維持型
  return {
    intensity: 'normal',
    focus: 'technical',
    coachId: guessTechnicalCoachId(gameState),
    source: 'fallback_maintain',
  };
}

/**
 * 單次訓練執行。
 */
function calculatePendingLiveLoad(member) {
  const events = Array.isArray(member?.queues?.pendingEvents)
    ? member.queues.pendingEvents
    : [];
  const liveEvents = events.filter((event) =>
    String(event?.kind || '').toLowerCase() === 'live' &&
    event?.blocked !== true
  );

  return {
    count: liveEvents.length,
    load: round2(liveEvents.reduce((sum, event) => sum + num(event?.workload, 0), 0)),
  };
}

export function executeTrainingSession(gameState, session, context) {
  const member = getMember(gameState, session.memberId);
  if (!member) {
    return createEmptyTrainingOutcome(session.memberId, 'member_not_found');
  }

  if (session.medicalRecovery) {
    return executeMedicalRecoverySession(gameState, session, context);
  }

  const coach = session.coachId ? getStaff(gameState, session.coachId) : null;
  const intensity = TRAINING_INTENSITY[normalizeIntensity(session.intensity)];
  const group = TRAINING_FOCUS[normalizeFocus(session.focus)];
  const focus = group.primary.includes(session.isolatedSkill)
    ? { ...group, primary:[session.isolatedSkill], secondary:[] } : group;
  const coachStyle = resolveCoachStyle(coach);
  const awakeningExpMultiplier = resolveLiveAwakeningExpMultiplier(member, gameState);
  const styleMomentumExpMultiplier = resolveStyleMomentumExpMultiplier(member, gameState);
  const totalBonusExpMultiplier = round2(awakeningExpMultiplier * styleMomentumExpMultiplier);
  const facilityExpMultiplier = getTrainingFacilityExpMultiplier(gameState);
  const facilityInjuryMitigation = getMedicalFacilityInjuryMitigation(gameState);

  const trainingPower = calculateTrainingPower(member, coach, focus, intensity, coachStyle);
  const growth = calculateGrowthResult(
    member,
    focus,
    intensity,
    coachStyle,
    trainingPower,
    totalBonusExpMultiplier,
    facilityExpMultiplier,
    growthContext(gameState, session.id ?? session.source ?? focus.key)
  );
  const fatigue = calculateTrainingFatigue(member, intensity, coachStyle, trainingPower);
  const injury = calculateTrainingInjuryRisk(member, intensity, coachStyle, fatigue, facilityInjuryMitigation);
  const morale = calculateTrainingMoraleImpact(member, intensity, coachStyle, growth);

  applyGrowthToMember(member, growth, focus);
  applyTrainingCostToMember(member, fatigue, morale, injury, intensity);
  applyTrainingCostToCoach(coach, intensity, growth);

  return {
    memberId: member.id,
    memberName: member.profile?.name_ja || '',
    source: session.source,
    intensity: intensity.key,
    focus: focus.key,
    coachId: coach?.id || null,
    coachStyle: coachStyle.key,
    trainingPower,
    totalExpGain: growth.totalExpGain,
    primaryGains: growth.primaryGains,
    secondaryGains: growth.secondaryGains,
    fatigueGain: fatigue.fatigueGain,
    hiddenFatigueGain: fatigue.hiddenFatigueGain,
    sorenessGain: fatigue.sorenessGain,
    moraleChange: morale.moraleChange,
    injuryRiskScore: injury.riskScore,
    injuryTriggered: injury.triggered,
    injuryDays: injury.injuryDays,
    awakeningExpMultiplier,
    styleMomentumExpMultiplier,
    facilityExpMultiplier,
    facilityInjuryMitigation,
    currentAbilityGain: growth.currentAbilityGain,
    progressPoints: growth.progressPoints,
    rookieProgressPoints: isRookieCandidate(member) ? growth.progressPoints : 0,
    notes: growth.notes.concat(fatigue.notes, morale.notes, injury.notes),
  };
}

export function executeMedicalRecoverySession(gameState, session, context) {
  const member = getMember(gameState, session.memberId);
  if (!member) {
    return createEmptyTrainingOutcome(session.memberId, 'member_not_found');
  }

  const coach = session.coachId ? getStaff(gameState, session.coachId) : null;
  const coachStyle = resolveCoachStyle(coach);
  const recoveryPlan = getMedicalRecoveryPlan(member);
  const effect = calculateMedicalRecoveryEffect(member, coach, gameState, recoveryPlan);

  applyMedicalRecoveryToMember(member, effect);
  applyRecoveryCostToCoach(coach);

  return {
    memberId: member.id,
    memberName: member.profile?.name_ja || '',
    source: session.source,
    intensity: 'light',
    focus: 'physical',
    coachId: coach?.id || null,
    coachStyle: coachStyle.key,
    trainingPower: effect.recoveryPower,
    totalExpGain: 0,
    primaryGains: {},
    secondaryGains: {},
    fatigueGain: round2(-effect.fatigueDrop),
    hiddenFatigueGain: round2(-effect.hiddenFatigueDrop),
    sorenessGain: round2(-effect.sorenessDrop),
    moraleChange: effect.moraleGain,
    injuryTriggered: false,
    injuryDays: roundInt(effect.injuryDaysDrop),
    currentAbilityGain: 0,
    progressPoints: 0,
    rookieProgressPoints: 0,
    isRecoverySession: true,
    recoveryPlanId: recoveryPlan?.id || null,
    notes: [...effect.notes],
  };
}

/**
 * 訓練力。
 *
 * 來源：
 * - member growth speed / work rate / adaptability
 * - coach efficiency / style
 * - focus match
 * - morale / stamina / hiddenFatigue
 */
export function calculateTrainingPower(member, coach, focus, intensity, coachStyle) {
  const attrs = member.attributes || {};
  const status = member.status || {};
  const growthSpeed = num(attrs.growth_speed || attrs.growthSpeed, 10);
  const workRate = num(attrs.work_rate || attrs.workRate, 10);
  const adaptability = num(attrs.adaptability, 10);
  const professionalism = num(attrs.professionalism, 10);
  const morale = num(status.morale, 80);
  const stamina = num(status.stamina, 100);
  const hiddenFatigue = num(status.hiddenFatigue, 0);

  const coachEfficiency = num(coach?.stats?.efficiency, 10);
  const focusMatch = estimateFocusMatch(member, focus);

  let power = 0;
  power += growthSpeed * 0.28;
  power += workRate * 0.2;
  power += adaptability * 0.16;
  power += professionalism * 0.12;
  power += coachEfficiency * 0.12;
  power += focusMatch * 0.12;

  // 狀態修正
  power *= 0.75 + morale / 200;
  power *= 0.7 + stamina / 170;
  power *= 1 - clamp(hiddenFatigue / 180, 0, 0.42);
  power *= intensity.expMultiplier;
  power *= coachStyle.expBoost;

  return round2(power);
}

/**
 * 成長公式。
 *
 * 核心：越接近 PA，遞減越大。
 */
export function calculateGrowthResult(member, focus, intensity, coachStyle, trainingPower, bonusExpMultiplier = 1, facilityExpMultiplier = 1, context = growthContext({}, focus.key)) {
  const attrs = getFmAttributes(member.attributes || {});
  const pa = num(attrs.potential_ability || attrs.potentialAbility || attrs.PA, 120);
  const ca = num(attrs.current_ability || attrs.currentAbility || attrs.CA, 80);
  const gap = Math.max(1, pa - ca);
  const diminishing = clamp(gap / 80, 0.18, 1.15);
  const facilityMultiplier = Math.max(1, num(facilityExpMultiplier, 1));

  const baseExp = trainingPower * 0.65 * diminishing * Math.max(1, num(bonusExpMultiplier, 1)) * facilityMultiplier;
  const totalExpGain = round2(baseExp);

  const primaryGains = {};
  const secondaryGains = {};
  const notes = [];

  focus.primary.forEach((key) => {
    const current = num(attrs[key], 10);
    const increment = calcAttributeIncrement(current, totalExpGain, 1);
    primaryGains[key] = developmentGain(member, key, current, increment, context);
  });

  focus.secondary.forEach((key) => {
    const current = num(attrs[key], 10);
    const increment = calcAttributeIncrement(current, totalExpGain, 0.45);
    secondaryGains[key] = developmentGain(member, key, current, increment, context);
  });

  if (gap <= 10) notes.push('Growth is slowing down near potential ceiling.');
  if (intensity.key === 'brutal') notes.push('Brutal training boosted gains with high strain.');
  if (coachStyle.key === 'nurturer') notes.push('Gentle coaching improved stability over raw speed.');
  if (bonusExpMultiplier > 1) notes.push(`Momentum effects boosted training gains x${round2(bonusExpMultiplier)}.`);
  if (facilityMultiplier > 1) notes.push(`Rehearsal room infrastructure boosted training gains x${round2(facilityMultiplier)}.`);

  const currentAbilityGain = round2(calcCurrentAbilityGain({ primaryGains, secondaryGains }));
  const progressPoints = round2(sumObjectValues(primaryGains) + sumObjectValues(secondaryGains) + currentAbilityGain);

  return {
    totalExpGain,
    primaryGains,
    secondaryGains,
    currentAbilityGain,
    progressPoints,
    notes,
  };
}

export function resolveLiveAwakeningExpMultiplier(member, gameState) {
  const awakening = member?.gameplay?.liveAwakening;
  if (!awakening || typeof awakening !== 'object') return 1;

  const currentTick = Number(gameState?.meta?.tick ?? 0);
  const activeUntilTick = Number(awakening.activeUntilTick);
  if (!Number.isFinite(activeUntilTick) || activeUntilTick < currentTick) {
    return 1;
  }

  return Math.max(1, num(awakening.expMultiplier, 1));
}

/**
 * 疲勞 / 痠痛 / hiddenFatigue。
 */
export function calculateTrainingFatigue(member, intensity, coachStyle, trainingPower) {
  const status = member.status || {};
  const attrs = member.attributes || {};
  const stamina = num(status.stamina, 100);
  const fragility = hasAnyTrait(member, ['Fragile Talent', 'Injury Prone', 'Fragile']) ? 1.18 : 1;
  const recovery = num(attrs.recovery, 10);

  let fatigueGain = 7 * intensity.fatigueMultiplier * coachStyle.fatigueBoost;
  let hiddenFatigueGain = 4.5 * intensity.fatigueMultiplier * coachStyle.fatigueBoost;
  let sorenessGain = 4 * intensity.sorenessMultiplier * coachStyle.sorenessBoost;

  fatigueGain *= fragility;
  hiddenFatigueGain *= fragility;
  sorenessGain *= fragility;

  // 體力低的人同等訓練更傷
  const staminaPenalty = stamina <= 40 ? 1.25 : stamina <= 60 ? 1.1 : 1;
  fatigueGain *= staminaPenalty;
  hiddenFatigueGain *= staminaPenalty;
  sorenessGain *= staminaPenalty;

  // recovery 屬性可略為降低代價
  const recoveryMitigation = clamp(1 - recovery / 120, 0.78, 1);
  fatigueGain *= recoveryMitigation;
  hiddenFatigueGain *= recoveryMitigation;
  sorenessGain *= recoveryMitigation;

  // 訓練力極高的人，通常做得更多，反而會累
  if (trainingPower >= 14) {
    fatigueGain += 1.4;
    hiddenFatigueGain += 1;
  }

  return {
    fatigueGain: round2(fatigueGain),
    hiddenFatigueGain: round2(hiddenFatigueGain),
    sorenessGain: round2(sorenessGain),
    notes: intensity.key === 'brutal' ? ['Hidden fatigue rose sharply.'] : [],
  };
}

/**
 * 傷病機率。
 *
 * 先用 deterministic 公式產生 riskScore；
 * 再用 context.rng 決定是否真的觸發。
 */
export function calculateTrainingInjuryRisk(member, intensity, coachStyle, fatigue, facilityInjuryMitigation = 0) {
  const status = member.status || {};
  const stamina = num(status.stamina, 100);
  const hiddenFatigue = num(status.hiddenFatigue, 0);
  const soreness = num(status.soreness, 0);
  const consecutiveTrainingWeeks = num(member?.seasonal?.consecutiveTrainingWeeks, 0);
  const fragile = hasAnyTrait(member, ['Fragile Talent', 'Injury Prone', 'Fragile']) ? 1 : 0;

  let riskScore = 0;
  riskScore += (100 - stamina) * 0.08;
  riskScore += hiddenFatigue * 0.05;
  riskScore += soreness * 0.04;
  riskScore += fatigue.hiddenFatigueGain * 0.7;
  // Chronic strain plateaus after eight weeks. Current fatigue and workload still vary each week.
  riskScore += Math.min(consecutiveTrainingWeeks, 8) * 1.25;
  riskScore += fragile * 8;
  riskScore *= intensity.injuryMultiplier;
  riskScore *= 1 - coachStyle.injuryMitigation;
  riskScore *= 1 - clamp(num(facilityInjuryMitigation, 0), 0, 0.65);

  const threshold = riskScore >= 18 ? 0.28 : riskScore >= 12 ? 0.12 : riskScore >= 8 ? 0.05 : 0.01;

  // 這裡先用 deterministic fallback，真正隨機在 tickEngine 的 rng 接入後可覆蓋
  const triggered = riskScore >= 20 || (riskScore >= 14 && intensity.key === 'brutal' && fragile === 1);

  return {
    riskScore: round2(riskScore),
    threshold: round2(threshold),
    triggered,
    injuryDays: triggered ? deriveTrainingInjuryDays(member, intensity) : 0,
    notes: triggered ? ['Training injury triggered.'] : [],
  };
}

/**
 * 士氣改變。
 */
export function calculateTrainingMoraleImpact(member, intensity, coachStyle, growth) {
  const status = member.status || {};
  const attrs = member.attributes || {};
  const ambition = num(attrs.ambition, 10);
  const morale = num(status.morale, 80);
  const spotlightHunger = num(status.spotlightHunger, 0);

  let moraleChange = intensity.moraleImpact + coachStyle.moraleBonus;

  if (growth.totalExpGain >= 6.5) moraleChange += 1;
  if (growth.totalExpGain <= 2.5) moraleChange -= 1;
  if (ambition >= 15 && intensity.key === 'light') moraleChange -= 1;
  if (spotlightHunger >= 60 && intensity.key === 'social') moraleChange += 1;
  if (morale <= 35 && intensity.key === 'brutal') moraleChange -= 2;

  return {
    moraleChange: round2(moraleChange),
    notes: moraleChange < 0 ? ['Training morale dipped.'] : moraleChange > 0 ? ['Training morale improved.'] : [],
  };
}

/**
 * 實際把成長寫回 member attributes。
 */
export function applyGrowthToMember(member, growth, focus) {
  const attrs = member.attributes || (member.attributes = {});

  const before = getFmAttributes(attrs);
  Object.entries(growth.primaryGains).forEach(([key, increment]) => {
    attrs[key] = clampAttribute(num(before[key], 10) + increment);
  });

  Object.entries(growth.secondaryGains).forEach(([key, increment]) => {
    if (key === 'confidence_proxy') return;
    attrs[key] = clampAttribute(num(before[key], 10) + increment);
  });

  if ('pressure' in growth.primaryGains) attrs.pressure_resilience = attrs.pressure;
  if ('availability' in growth.primaryGains) attrs.attendance_rate = attrs.availability;

  // confidence_proxy 不屬硬屬性，轉成 status bonus
  if (growth.primaryGains.confidence_proxy) {
    member.status.confidence = clamp100(member.status.confidence + growth.primaryGains.confidence_proxy * 2.5);
  }

  const caKey = detectCurrentAbilityKey(attrs);
  if (caKey) {
    const potential = Number(attrs.potential_ability ?? attrs.potentialAbility ?? attrs.PA);
    const ceiling = potential > 0 && potential <= 20 ? 20 : 200;
    attrs[caKey] = clamp(num(attrs[caKey]) + calcCurrentAbilityGain(growth), 1, ceiling);
  }
}

export function applyTrainingCostToMember(member, fatigue, morale, injury, intensity) {
  const status = member.status;
  const seasonal = member.seasonal;

  status.stamina = clamp100(status.stamina - (fatigue.fatigueGain * 1.25 + fatigue.sorenessGain * 0.55));
  status.fatigue = clamp100(status.fatigue + fatigue.fatigueGain);
  status.hiddenFatigue = clamp100(status.hiddenFatigue + fatigue.hiddenFatigueGain);
  status.soreness = clamp100(status.soreness + fatigue.sorenessGain);
  status.morale = clamp100(status.morale + morale.moraleChange);

  if (injury.triggered) {
    status.injuryDays = Math.max(num(status.injuryDays), injury.injuryDays);
    status.currentCondition = 'injured';
    status.morale = clamp100(status.morale - 4);
    status.confidence = clamp100(status.confidence - 3);
  } else {
    status.currentCondition = resolveTrainingConditionTag(status);
  }

  seasonal.recentWorkload = num(seasonal.recentWorkload) + intensityLoadValue(intensity.key);
  seasonal.consecutiveTrainingWeeks = num(seasonal.consecutiveTrainingWeeks) + 1;

  // brutal 訓練會拉高 spotlight hunger，因為成員會覺得咁辛苦但未必即時有回報
  if (intensity.key === 'brutal') {
    status.spotlightHunger = clamp100(status.spotlightHunger + 2);
  }
}

export function calculateMedicalRecoveryEffect(member, coach, gameState, recoveryPlan = null) {
  const status = member.status || {};
  const roomLevel = num(gameState?.facilities?.medicalRoom, 1);
  const efficiency = num(coach?.stats?.efficiency, 10);
  const recoveryBoost = num(coach?.stats?.recoveryBoost, 0);
  const injuryMitigation = num(coach?.stats?.injuryMitigation, 0);
  const recoveryPower = round2(
    8 +
    roomLevel * 2.2 +
    efficiency * 0.18 +
    recoveryBoost * 0.72 +
    injuryMitigation * 0.58 +
    Math.max(0, 100 - num(status.stamina, 100)) * 0.05 +
    num(status.hiddenFatigue, 0) * 0.06 +
    num(status.soreness, 0) * 0.04
  );
  const injuryDays = num(status.injuryDays, 0);

  return {
    recoveryPower,
    staminaGain: round2(6 + recoveryPower * 0.38),
    fatigueDrop: round2(6 + recoveryPower * 0.24),
    hiddenFatigueDrop: round2(8 + recoveryPower * 0.28),
    sorenessDrop: round2(7 + recoveryPower * 0.22),
    injuryDaysDrop: Math.min(injuryDays, roundInt(1 + roomLevel * 0.7 + injuryMitigation * 0.12 + recoveryBoost * 0.08)),
    moraleGain: round2(1.4 + roomLevel * 0.35 + recoveryBoost * 0.05),
    confidenceGain: round2(1 + efficiency * 0.03 + injuryMitigation * 0.04),
    notes: [
      recoveryPlan?.coachId ? `Recovery plan executed with coach ${recoveryPlan.coachId}.` : 'Recovery plan executed.',
      injuryDays > 0 ? 'Rehab work reduced injury downtime.' : 'Recovery work prioritized stamina and fatigue reset.',
    ],
  };
}

export function applyMedicalRecoveryToMember(member, effect = {}) {
  const status = member.status || (member.status = {});
  const seasonal = member.seasonal || (member.seasonal = {});

  status.stamina = clamp100(num(status.stamina) + num(effect.staminaGain));
  status.fatigue = clamp100(num(status.fatigue) - num(effect.fatigueDrop));
  status.hiddenFatigue = clamp100(num(status.hiddenFatigue) - num(effect.hiddenFatigueDrop));
  status.soreness = clamp100(num(status.soreness) - num(effect.sorenessDrop));
  status.injuryDays = Math.max(0, num(status.injuryDays) - roundInt(effect.injuryDaysDrop));
  status.morale = clamp100(num(status.morale) + num(effect.moraleGain));
  status.confidence = clamp100(num(status.confidence) + num(effect.confidenceGain));
  status.currentCondition = resolveTrainingConditionTag(status);

  seasonal.recentWorkload = Math.max(0, num(seasonal.recentWorkload) - 1.5);
  seasonal.consecutiveTrainingWeeks = 0;
}

export function applyRecoveryCostToCoach(coach) {
  if (!coach?.status) return;
  coach.status.fatigue = clamp100(num(coach.status.fatigue) + 1.2);
  coach.status.morale = clamp100(num(coach.status.morale) + 0.4);
}

export function applyTrainingCostToCoach(coach, intensity, growth) {
  if (!coach?.status) return;

  coach.status.fatigue = clamp100(num(coach.status.fatigue) + intensityLoadValue(intensity.key) * 1.15);
  coach.status.morale = clamp100(num(coach.status.morale) + (growth.totalExpGain >= 6 ? 1 : 0) - (intensity.key === 'brutal' ? 1 : 0));
}

/**
 * 工具函數
 */
export function resolveCoachStyle(coach) {
  const styleKey = String(coach?.profile?.style || 'neutral').toLowerCase();
  return COACH_STYLE[styleKey] || COACH_STYLE.neutral;
}

export function normalizeIntensity(value) {
  const key = String(value || 'normal').toLowerCase();
  return TRAINING_INTENSITY[key] ? key : 'normal';
}

export function normalizeFocus(value) {
  const key = String(value || 'technical').toLowerCase();
  return TRAINING_FOCUS[key] ? key : 'technical';
}

export function estimateFocusMatch(member, focus) {
  const attrs = member.attributes || {};
  const primaryAvg = average(focus.primary.map((key) => {
    if (key === 'confidence_proxy') return num(member?.status?.confidence, 70) / 5;
    return num(attrs[key], 10);
  }));

  const secondaryAvg = average(focus.secondary.map((key) => num(attrs[key], 10)));
  return round2(primaryAvg * 0.7 + secondaryAvg * 0.3);
}

export function calcAttributeIncrement(current, totalExpGain, weight) {
  const softCapFactor = current >= 18 ? 0.18 : current >= 16 ? 0.35 : current >= 14 ? 0.55 : 0.85;
  const raw = totalExpGain * weight * 0.08 * softCapFactor;
  return round2(raw);
}

export function calcCurrentAbilityGain(growth) {
  const sumPrimary = sumObjectValues(growth.primaryGains);
  const sumSecondary = sumObjectValues(growth.secondaryGains);
  return round2(sumPrimary * 0.32 + sumSecondary * 0.16);
}

export function isRookieCandidate(member) {
  const generationSort = num(member?.profile?.generationSort, 99);
  const fame = num(member?.market?.fame, 0);
  const popularity = num(member?.attributes?.popularity, 10);
  return generationSort >= 17 || (fame <= 18 && popularity <= 12);
}

export function detectCurrentAbilityKey(attrs) {
  if ('current_ability' in attrs) return 'current_ability';
  if ('currentAbility' in attrs) return 'currentAbility';
  if ('CA' in attrs) return 'CA';
  return null;
}

export function deriveTrainingInjuryDays(member, intensity) {
  const fragileBonus = hasAnyTrait(member, ['Fragile Talent', 'Injury Prone', 'Fragile']) ? 5 : 0;
  switch (intensity.key) {
    case 'brutal':
      return 8 + fragileBonus;
    case 'hard':
      return 4 + fragileBonus;
    default:
      return 2 + fragileBonus;
  }
}

export function resolveTrainingConditionTag(status = {}) {
  if (num(status?.injuryDays, 0) > 0) return 'injured';
  if (num(status?.stamina, 100) <= 22) return 'exhausted';
  if (num(status?.fatigue, 0) >= 60 || num(status?.hiddenFatigue, 0) >= 60) return 'heavy';
  return 'fit';
}

export function guessTechnicalCoachId(gameState) {
  return findFirstStaffByRole(gameState, ['Choreographer', 'Dance Coach', 'Technical Coach']);
}

export function guessRecoveryCoachId(gameState) {
  return findFirstStaffByRole(gameState, ['Doctor', 'Physio', 'Medical']);
}

export function guessShowbizCoachId(gameState) {
  return findFirstStaffByRole(gameState, ['PR', 'Showbiz Coach', 'MC Coach', 'Media Coach']);
}

export function findFirstStaffByRole(gameState, roleNames = []) {
  const staffIds = gameState?.staff?.allIds || [];
  const lowered = roleNames.map((name) => String(name).toLowerCase());
  let bestMatchId = null;
  let bestScore = -Infinity;

  for (const staffId of staffIds) {
    const staff = getStaff(gameState, staffId);
    const role = `${String(staff?.profile?.role || '')} ${String(staff?.profile?.specialty || '')}`.toLowerCase();
    if (lowered.some((name) => role.includes(name.toLowerCase()))) {
      const score = scoreStaffRoleFit(staff, lowered);
      if (score > bestScore) {
        bestScore = score;
        bestMatchId = staffId;
      }
    }
  }
  return bestMatchId;
}

function scoreStaffRoleFit(staff = {}, loweredRoleNames = []) {
  const efficiency = num(staff?.stats?.efficiency, 10);
  const level = num(staff?.stats?.level, 1);
  const recoveryBoost = num(staff?.stats?.recoveryBoost, 0);
  const moraleImpact = num(staff?.stats?.moraleImpact, 0);
  const injuryMitigation = num(staff?.stats?.injuryMitigation, 0);
  const brandingBoost = num(staff?.stats?.brandingBoost, 0);
  const roleHints = loweredRoleNames.join(' ');

  let score = efficiency * 1.25 + level * 0.45 + moraleImpact * 0.15;

  if (roleHints.includes('doctor') || roleHints.includes('physio') || roleHints.includes('medical')) {
    score += recoveryBoost * 1.05 + injuryMitigation * 0.85;
  } else if (roleHints.includes('pr') || roleHints.includes('showbiz') || roleHints.includes('media')) {
    score += brandingBoost * 1.1 + moraleImpact * 0.55;
  } else {
    score += efficiency * 0.4 + injuryMitigation * 0.25;
  }

  return round2(score);
}

export function intensityLoadValue(intensityKey) {
  switch (intensityKey) {
    case 'light': return 1;
    case 'normal': return 2;
    case 'hard': return 3;
    case 'brutal': return 4;
    default: return 2;
  }
}

export function createEmptyTrainingOutcome(memberId, reason = 'unknown') {
  return {
    memberId,
    source: 'none',
    intensity: 'none',
    focus: 'none',
    coachId: null,
    coachStyle: 'none',
    trainingPower: 0,
    totalExpGain: 0,
    primaryGains: {},
    secondaryGains: {},
    fatigueGain: 0,
    hiddenFatigueGain: 0,
    sorenessGain: 0,
    moraleChange: 0,
    injuryTriggered: false,
    injuryDays: 0,
    currentAbilityGain: 0,
    progressPoints: 0,
    rookieProgressPoints: 0,
    isRecoverySession: false,
    recoveryPlanId: null,
    notes: [reason],
  };
}

function hasAnyTrait(member, candidateTraits = []) {
  const traits = [
    ...(Array.isArray(member?.traits) ? member.traits : []),
    ...(Array.isArray(member?.tags) ? member.tags : []),
  ].map((item) => String(item).toLowerCase());

  return candidateTraits.some((trait) => traits.includes(String(trait).toLowerCase()));
}

function sumObjectValues(obj = {}) {
  return Object.values(obj).reduce((sum, value) => sum + num(value), 0);
}

function average(list = []) {
  const valid = list.filter((v) => Number.isFinite(Number(v)));
  if (valid.length === 0) return 0;
  return valid.reduce((sum, value) => sum + Number(value), 0) / valid.length;
}

function isScopedTrainingTask(task = {}, referenceDate = '', windowEnd = '') {
  if (!task || task.active === false) return false;
  const memberIds = normalizeIdArray(task.memberIds ?? task.assignedMemberIds ?? task.metadata?.memberIds);
  if (memberIds.length === 0) return false;

  const role = clean(task.role).toLowerCase();
  const taskType = clean(task.taskType || task.metadata?.taskType).toLowerCase();
  if (!['training', 'rehearsal'].includes(role) && taskType !== 'rehearsal') return false;

  const dateKey = normalizeDateKey(task.dateKey ?? task.plannedDate ?? task.metadata?.dateKey);
  if (!dateKey || !referenceDate || !windowEnd) return true;
  return dateKey >= referenceDate && dateKey <= windowEnd;
}

function compareScopedTrainingTasks(left, right) {
  return normalizeDateKey(left?.dateKey ?? left?.plannedDate ?? left?.metadata?.dateKey).localeCompare(
    normalizeDateKey(right?.dateKey ?? right?.plannedDate ?? right?.metadata?.dateKey)
  ) ||
    num(right?.priority, 0) - num(left?.priority, 0) ||
    clean(left?.id).localeCompare(clean(right?.id));
}

function normalizeIdArray(values = []) {
  return uniqueStrings(Array.isArray(values) ? values : [values]);
}

function normalizeDateKey(value) {
  const raw = clean(value);
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (/^\d{8}$/.test(raw)) return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) return raw.slice(0, 10);
  return '';
}

function addDaysToDateKey(dateKey, days) {
  if (!dateKey) return '';
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Math.round(num(days, 0)));
  return date.toISOString().slice(0, 10);
}

function uniqueStrings(values = []) {
  return [...new Set((Array.isArray(values) ? values : [values]).map((value) => clean(value)).filter(Boolean))];
}

function clean(value) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';
}

function sum(list = []) {
  return (Array.isArray(list) ? list : []).reduce((total, value) => total + num(value), 0);
}

function round1(value) {
  return Math.round(num(value) * 10) / 10;
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

function roundInt(value) {
  return Math.round(num(value));
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value)));
}

function clamp100(value) {
  return clamp(value, 0, 100);
}

function clampAttribute(value) {
  return clamp(value, 1, 20);
}

export default {
  TRAINING_ENGINE_VERSION,
  TRAINING_INTENSITY,
  TRAINING_FOCUS,
  COACH_STYLE,
  runTrainingPhase,
  resolveTrainingPlan,
  extractMemberTrainingPlan,
  buildStaffTaskTrainingPlanMap,
  extractStaffTaskTrainingPlan,
  createFallbackTrainingPlan,
  executeTrainingSession,
  executeMedicalRecoverySession,
  calculateTrainingPower,
  calculateGrowthResult,
  resolveLiveAwakeningExpMultiplier,
  calculateTrainingFatigue,
  calculateTrainingInjuryRisk,
  calculateTrainingMoraleImpact,
  applyGrowthToMember,
  applyTrainingCostToMember,
  calculateMedicalRecoveryEffect,
  applyMedicalRecoveryToMember,
  applyRecoveryCostToCoach,
  applyTrainingCostToCoach,
  resolveCoachStyle,
  normalizeIntensity,
  normalizeFocus,
  estimateFocusMatch,
  calcAttributeIncrement,
  calcCurrentAbilityGain,
  detectCurrentAbilityKey,
  deriveTrainingInjuryDays,
  resolveTrainingConditionTag,
  guessTechnicalCoachId,
  guessRecoveryCoachId,
  guessShowbizCoachId,
  findFirstStaffByRole,
  intensityLoadValue,
  createEmptyTrainingOutcome,
};
