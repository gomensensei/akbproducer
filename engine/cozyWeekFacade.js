/**
 * AKB Producer - Cozy V2 weekly slice adapter.
 *
 * This facade intentionally does not call runWeeklyTick().  It gives the new,
 * progressively-disclosed UI one small playable loop while the existing
 * 13-phase engine remains available to the legacy/debug UI.  The adapter uses
 * the canonical GameState/member schema, commits through runtime.setState(),
 * and emits domain events that a later full V2 engine can consume.
 */

import {
  applyProducerSetup,
  cloneGameState,
  getMember,
  listMembers,
  resolveProducerBackground,
} from '../state/gameState.js';
import {
  advanceWorldDate,
  createSeededRng,
  incrementWorldTick,
  normalizeGlobalState,
} from './tickEngine.js';

export const COZY_WEEK_FACADE_VERSION = '0.1.0';

export const COZY_WEEK_ACTIVITY = Object.freeze({
  THEATER: 'theater',
  PROMOTION: 'promotion',
  TRAINING: 'training',
});

export const COZY_WEEK_SUPPORT = Object.freeze({
  REST: 'rest',
  PRACTICE: 'practice',
  PUBLICITY: 'publicity',
});

export const COZY_PRODUCER_PLAYSTYLE = Object.freeze({
  STORYTELLER: 'storyteller',
  STAGE: 'stage',
  TALENT: 'talent',
});

export const COZY_WEEK_ACTIVITIES = Object.freeze([
  Object.freeze({
    id: COZY_WEEK_ACTIVITY.THEATER,
    label: '劇場公演',
    description: '用一場近距離演出，慢慢累積口碑與信任。',
    effectHint: '收入、飯信任、體力消耗',
  }),
  Object.freeze({
    id: COZY_WEEK_ACTIVITY.PROMOTION,
    label: '宣傳企劃',
    description: '安排一次清晰曝光，讓更多人認識成員。',
    effectHint: '新飯、知名度、宣傳費',
  }),
  Object.freeze({
    id: COZY_WEEK_ACTIVITY.TRAINING,
    label: '培育時間',
    description: '放慢節奏，集中處理一位成員的成長。',
    effectHint: '狀態、信心、小量支出',
  }),
]);

export const COZY_WEEK_SUPPORT_ACTIONS = Object.freeze([
  Object.freeze({
    id: COZY_WEEK_SUPPORT.REST,
    label: '留白休息',
    description: '降低負擔，讓成員保留精神。',
  }),
  Object.freeze({
    id: COZY_WEEK_SUPPORT.PRACTICE,
    label: '加開練習',
    description: '提高完成度，但會再消耗體力。',
  }),
  Object.freeze({
    id: COZY_WEEK_SUPPORT.PUBLICITY,
    label: '追加宣傳',
    description: '用電話與媒體素材延伸本週話題。',
  }),
]);

export const COZY_PRODUCER_PLAYSTYLES = Object.freeze({
  [COZY_PRODUCER_PLAYSTYLE.STORYTELLER]: Object.freeze({
    id: COZY_PRODUCER_PLAYSTYLE.STORYTELLER,
    label: '故事企劃型',
    backgroundId: 'broadcast_writer',
  }),
  [COZY_PRODUCER_PLAYSTYLE.STAGE]: Object.freeze({
    id: COZY_PRODUCER_PLAYSTYLE.STAGE,
    label: '劇場現場型',
    backgroundId: 'theater_manager',
  }),
  [COZY_PRODUCER_PLAYSTYLE.TALENT]: Object.freeze({
    id: COZY_PRODUCER_PLAYSTYLE.TALENT,
    label: '原石發掘型',
    backgroundId: 'idol_otaku',
  }),
});

export const COZY_PRODUCER_PLAYSTYLE_ALIASES = Object.freeze({
  member_first: COZY_PRODUCER_PLAYSTYLE.TALENT,
  stage_first: COZY_PRODUCER_PLAYSTYLE.STAGE,
  growth_first: COZY_PRODUCER_PLAYSTYLE.STORYTELLER,
});

const ACTIVITY_CONFIG = Object.freeze({
  [COZY_WEEK_ACTIVITY.THEATER]: Object.freeze({
    funds: 350000,
    fans: 180,
    trust: 1.2,
    energy: -18,
    fitKeys: Object.freeze(['stage_presence', 'live_adaptability', 'expression']),
    fanSegment: 'theater',
    propCue: 'oshi-towel',
  }),
  [COZY_WEEK_ACTIVITY.PROMOTION]: Object.freeze({
    funds: -480000,
    fans: 420,
    trust: 0.5,
    energy: -12,
    fitKeys: Object.freeze(['sns_skill', 'talk', 'commercial_value', 'fan_service']),
    fanSegment: 'sns',
    propCue: 'newspaper',
  }),
  [COZY_WEEK_ACTIVITY.TRAINING]: Object.freeze({
    funds: -160000,
    fans: 35,
    trust: 0.2,
    energy: -14,
    fitKeys: Object.freeze(['potential', 'professionalism', 'ambition']),
    fanSegment: 'dd',
    propCue: 'practice-tshirt',
  }),
});

const SUPPORT_CONFIG = Object.freeze({
  [COZY_WEEK_SUPPORT.REST]: Object.freeze({
    funds: -40000,
    fans: 0,
    trust: 0.4,
    energy: 11,
    score: -2,
  }),
  [COZY_WEEK_SUPPORT.PRACTICE]: Object.freeze({
    funds: -120000,
    fans: 20,
    trust: 0.3,
    energy: -7,
    score: 7,
  }),
  [COZY_WEEK_SUPPORT.PUBLICITY]: Object.freeze({
    funds: -240000,
    fans: 170,
    trust: 0,
    energy: -3,
    score: 4,
  }),
});

const OUTCOME_CONFIG = Object.freeze({
  excellent: Object.freeze({
    fansMultiplier: 1.35,
    positiveFundsMultiplier: 1.2,
    trust: 1,
    energy: -1,
    morale: 3,
    confidence: 3,
    reaction: 'celebrate',
  }),
  steady: Object.freeze({
    fansMultiplier: 1,
    positiveFundsMultiplier: 1,
    trust: 0,
    energy: 0,
    morale: 1,
    confidence: 1,
    reaction: 'pleased',
  }),
  rough: Object.freeze({
    fansMultiplier: 0.45,
    positiveFundsMultiplier: 0.65,
    trust: -1.5,
    energy: -3,
    morale: -2,
    confidence: -2,
    reaction: 'worried',
  }),
});

const INCIDENTS = Object.freeze({
  [COZY_WEEK_ACTIVITY.THEATER]: Object.freeze({
    excellent: Object.freeze([
      Object.freeze({ headline: '安可聲一路追到後台', detail: '最後一曲完結後，觀眾仍然整齊叫著成員的名字。' }),
      Object.freeze({ headline: '推巾在客席連成一片', detail: '熟悉的顏色填滿劇場，成員一眼就看到了。' }),
    ]),
    steady: Object.freeze([
      Object.freeze({ headline: '劇場燈亮得剛剛好', detail: '沒有誇張事故，台上與客席都留下舒服的餘韻。' }),
      Object.freeze({ headline: '一個眼神接住了全場', detail: '成員在關鍵位置穩穩完成了自己的部分。' }),
    ]),
    rough: Object.freeze([
      Object.freeze({ headline: '換位一刻有點亂', detail: '小失誤沒有擴大，散場前總算重新找回節奏。' }),
      Object.freeze({ headline: '麥克風遲了一拍', detail: '現場有點狼狽，但成員仍然把最後一段唱完。' }),
    ]),
  }),
  [COZY_WEEK_ACTIVITY.PROMOTION]: Object.freeze({
    excellent: Object.freeze([
      Object.freeze({ headline: '一句說話登上報紙標題', detail: '訪問中的自然回答，意外成為大家轉發的焦點。' }),
      Object.freeze({ headline: '手機通知整晚沒有停', detail: '短片被新觀眾接力分享，名字開始出現在更多時間線。' }),
    ]),
    steady: Object.freeze([
      Object.freeze({ headline: '新觀眾記住了她的名字', detail: '曝光不算轟動，但留下了清楚而友善的第一印象。' }),
      Object.freeze({ headline: '訪問留下了一張好照片', detail: '簡單的宣傳素材，成為本週最耐看的畫面。' }),
    ]),
    rough: Object.freeze([
      Object.freeze({ headline: '宣傳重點被剪短了', detail: '成員的魅力沒有完全傳出去，仍有少量新觀眾留下。' }),
      Object.freeze({ headline: '話題來得比預期安靜', detail: '宣傳沒有爆發，但團隊找到了下次要調整的位置。' }),
    ]),
  }),
  [COZY_WEEK_ACTIVITY.TRAINING]: Object.freeze({
    excellent: Object.freeze([
      Object.freeze({ headline: '練習室傳來第一次完整掌聲', detail: '那個一直卡住的部分，終於由頭到尾順利完成。' }),
      Object.freeze({ headline: '筆記本多了一個大大的圈', detail: '成員自己找到了突破口，還主動留下明天的目標。' }),
    ]),
    steady: Object.freeze([
      Object.freeze({ headline: '鏡前動作慢慢對齊了', detail: '進步不喧鬧，但每次重來都比上一次更穩。' }),
      Object.freeze({ headline: '今天比昨天多做到一步', detail: '一個小技巧被掌握，成員的表情也放鬆下來。' }),
    ]),
    rough: Object.freeze([
      Object.freeze({ headline: '練習室需要提早熄燈', detail: '精神開始跟不上，團隊決定把未完成的留到下次。' }),
      Object.freeze({ headline: '同一段又再重來一次', detail: '成果未如預期，但問題已經變得清楚可見。' }),
    ]),
  }),
});

const MAX_FUNDS = 999999999;
const MAX_FANS = 999999999;
const COZY_WEEK_LOG_LIMIT = 104;
const INVALID_MEMBER_STATUSES = new Set(['graduated', 'inactive', 'retired', 'suspended']);

export class CozyWeekPlanError extends Error {
  constructor(validation) {
    super(validation?.errors?.[0] || 'The cozy week plan is invalid.');
    this.name = 'CozyWeekPlanError';
    this.validation = validation;
  }
}

export class CozyProducerSetupError extends Error {
  constructor(message, field = '') {
    super(message);
    this.name = 'CozyProducerSetupError';
    this.field = field;
  }
}

/**
 * Create the isolated V2 facade around an existing app runtime.
 *
 * Canonical plan shape:
 *   { activity: 'theater'|'promotion'|'training', memberId, support: 'rest'|'practice'|'publicity' }
 */
export function createCozyWeekFacade(runtime, options = {}) {
  assertRuntime(runtime);
  const seedOverride = options.seed;

  return Object.freeze({
    version: COZY_WEEK_FACADE_VERSION,

    isProducerReady() {
      return isCozyProducerReady(readRuntimeState(runtime));
    },

    setupProducer(payload = {}) {
      const name = clean(payload.name);
      const requestedPlaystyle = clean(payload.playstyle).toLowerCase();
      const playstyle = COZY_PRODUCER_PLAYSTYLE_ALIASES[requestedPlaystyle] ?? requestedPlaystyle;
      const preset = COZY_PRODUCER_PLAYSTYLES[playstyle];

      if (!name) {
        throw new CozyProducerSetupError('請先輸入製作人名稱。', 'name');
      }
      if (name.length > 40) {
        throw new CozyProducerSetupError('製作人名稱不可多於 40 個字。', 'name');
      }
      if (!preset) {
        throw new CozyProducerSetupError('請選擇有效的製作風格。', 'playstyle');
      }

      const background = resolveProducerBackground(preset.backgroundId);
      if (!background) {
        throw new CozyProducerSetupError('找不到對應的製作人背景。', 'playstyle');
      }

      const nextState = cloneGameState(readRuntimeState(runtime));
      applyProducerSetup(nextState, {
        name,
        backgroundId: background.id,
        baseStats: { ...background.baseStats },
        stats: { ...background.baseStats },
        freePoints: background.freePoints,
        completed: true,
      });

      const committedState = commitRuntimeState(runtime, nextState);
      return {
        ready: isCozyProducerReady(committedState),
        playstyle,
        producer: cloneGameState(committedState.producer),
      };
    },

    getBriefing() {
      return buildCozyWeekBriefing(readRuntimeState(runtime));
    },

    previewPlan(plan = {}) {
      const state = readRuntimeState(runtime);
      const validation = validateCozyWeekPlan(state, plan);

      if (!validation.valid) {
        return createInvalidPreview(validation);
      }

      const simulation = simulateCozyWeek(state, validation.plan, seedOverride, validation.warnings);
      return buildValidPreview(simulation.result);
    },

    resolveWeek(plan = {}) {
      const state = readRuntimeState(runtime);
      const validation = validateCozyWeekPlan(state, plan);

      if (!validation.valid) {
        throw new CozyWeekPlanError(validation);
      }

      const simulation = simulateCozyWeek(state, validation.plan, seedOverride, validation.warnings);
      commitRuntimeState(runtime, simulation.nextState);
      return simulation.result;
    },
  });
}

/**
 * Accept the canonical keys plus temporary aliases used by the V2 UI while it
 * is being assembled.  Returned plans always use the canonical three keys.
 */
export function normalizeCozyWeekPlan(plan = {}) {
  const source = plan && typeof plan === 'object' ? plan : {};
  return {
    activity: clean(source.activity ?? source.activityId ?? source.headlineActivityId).toLowerCase(),
    memberId: clean(source.memberId ?? source.focusMemberId),
    support: clean(source.support ?? source.supportActionId).toLowerCase(),
  };
}

export function validateCozyWeekPlan(gameState, plan = {}, options = {}) {
  const normalized = normalizeCozyWeekPlan(plan);
  const issues = [];
  const warnings = [];
  const requireProducer = options.requireProducer !== false;

  if (requireProducer && !isCozyProducerReady(gameState)) {
    issues.push(issue('PRODUCER_NOT_READY', 'producer', '請先完成製作人建檔。'));
  }
  if (!ACTIVITY_CONFIG[normalized.activity]) {
    issues.push(issue('INVALID_ACTIVITY', 'activity', '請選擇本週主要活動。'));
  }
  if (!normalized.memberId) {
    issues.push(issue('MEMBER_REQUIRED', 'memberId', '請選擇一位焦點成員。'));
  }
  if (!SUPPORT_CONFIG[normalized.support]) {
    issues.push(issue('INVALID_SUPPORT', 'support', '請選擇一項支援行動。'));
  }

  const member = normalized.memberId ? getMember(gameState, normalized.memberId) : null;
  if (normalized.memberId && !member) {
    issues.push(issue('MEMBER_NOT_FOUND', 'memberId', '找不到所選成員。'));
  } else if (member) {
    const status = clean(member.profile?.status).toLowerCase();
    if (INVALID_MEMBER_STATUSES.has(status) || member.status?.availabilityLock === true) {
      issues.push(issue('MEMBER_UNAVAILABLE', 'memberId', '這位成員本週不能參與活動。'));
    }
    if (number(member.status?.injuryDays, 0) > 0) {
      warnings.push('成員仍在休養，本週效果會較保守。');
    }
    if (number(member.status?.stamina, 100) < 30) {
      warnings.push('成員體力偏低，建議考慮留白休息。');
    }
  }

  if (normalized.activity === COZY_WEEK_ACTIVITY.TRAINING && normalized.support === COZY_WEEK_SUPPORT.PUBLICITY) {
    warnings.push('培育週再加宣傳會分散注意力。');
  }
  if (normalized.activity === COZY_WEEK_ACTIVITY.PROMOTION && normalized.support === COZY_WEEK_SUPPORT.PRACTICE) {
    warnings.push('宣傳日加練會令成員較疲累。');
  }

  return {
    valid: issues.length === 0,
    plan: normalized,
    errors: issues.map((item) => item.message),
    issues,
    warnings: uniqueStrings(warnings),
  };
}

export function isCozyProducerReady(gameState) {
  return Boolean(
    clean(gameState?.producer?.name) &&
    clean(gameState?.producer?.backgroundId) &&
    gameState?.producer?.setup?.completed === true
  );
}

export function buildCozyWeekBriefing(gameState) {
  const week = Math.max(1, Math.round(number(gameState?.meta?.tick, 0)) + 1);
  const members = listMembers(gameState)
    .filter(isSelectableMember)
    .map(toFocusMember);
  const producerReady = isCozyProducerReady(gameState);
  const playstyle = resolvePlaystyleFromBackground(gameState?.producer?.backgroundId);
  const resources = {
    funds: clamp(Math.round(number(gameState?.global?.funds, 0)), 0, MAX_FUNDS),
    fans: totalFans(gameState),
    trust: round1(clamp(number(gameState?.global?.fanTrust, 0), 0, 100)),
  };
  const objective = buildBriefingObjective(gameState, week, resources);

  return {
    version: COZY_WEEK_FACADE_VERSION,
    week,
    weekLabel: `第 ${week} 週`,
    date: clean(gameState?.meta?.date),
    producerReady,
    producer: {
      name: clean(gameState?.producer?.name),
      playstyle,
      backgroundId: clean(gameState?.producer?.backgroundId),
      backgroundLabel: clean(gameState?.producer?.backgroundShortLabel ?? gameState?.producer?.backgroundLabel),
    },
    objective,
    objectiveText: objective.title,
    resources,
    activities: COZY_WEEK_ACTIVITIES.map((item) => ({ ...item })),
    focusMembers: members,
    supportActions: COZY_WEEK_SUPPORT_ACTIONS.map((item) => ({ ...item })),
    defaults: {
      activity: COZY_WEEK_ACTIVITY.THEATER,
      memberId: members[0]?.id ?? '',
      support: COZY_WEEK_SUPPORT.REST,
    },
  };
}

function simulateCozyWeek(sourceState, plan, seedOverride, validationWarnings = []) {
  const nextState = cloneGameState(sourceState);
  const member = getMember(nextState, plan.memberId);
  const week = Math.max(1, Math.round(number(nextState.meta?.tick, 0)) + 1);
  const activity = ACTIVITY_CONFIG[plan.activity];
  const support = SUPPORT_CONFIG[plan.support];
  const before = resourceSnapshot(nextState, member);
  const rng = createPlanRng(nextState, plan, seedOverride);
  const outcome = resolveOutcome(nextState, member, plan, activity, support, rng);
  const incident = rng.pick(INCIDENTS[plan.activity][outcome.tier]);
  const requested = calculateRequestedChanges(activity, support, outcome);
  const warnings = [...validationWarnings];

  applyFundsAndTrust(nextState, requested);
  applyFanDelta(nextState, requested.fans, activity.fanSegment);
  applyMemberChanges(member, plan, outcome, requested.energy);
  normalizeGlobalState(nextState);

  advanceWorldDate(nextState, 7);
  incrementWorldTick(nextState);
  setDeterministicUpdatedAt(nextState);

  const after = resourceSnapshot(nextState, member);
  const resourceChanges = {
    funds: after.funds - before.funds,
    fans: after.fans - before.fans,
    trust: round1(after.trust - before.trust),
    energy: round1(after.energy - before.energy),
    before,
    after,
  };

  if (requested.funds < 0 && resourceChanges.funds > requested.funds) {
    warnings.push('資金不足，支出已在零元位置停止。');
  }
  if (after.energy <= 25) {
    warnings.push('焦點成員體力已偏低，下週宜安排休息。');
  }

  const memberName = displayMemberName(member);
  const unlocks = buildUnlocks(nextState, plan, memberName, outcome.tier);
  const memberMoment = buildMemberMoment(member, memberName, outcome, before, after, plan, rng);
  const headline = incident.headline;
  const summary = buildResultSummary(plan, memberName, outcome, resourceChanges);
  const propCue = resolvePropCue(plan, activity);
  const sceneCue = {
    sceneKey: `cozy-${plan.activity}-${outcome.tier}`,
    headline,
    eyebrow: `第 ${week} 週・${activityLabel(plan.activity)}`,
    propCue,
    actor: {
      memberId: member.id,
      name: memberName,
      imageUrl: memberImageUrl(member),
      reaction: memberMoment.reaction,
    },
    // Transitional aliases understood by the current scene renderer.
    sceneId: `cozy-${plan.activity}-${outcome.tier}`,
    actorId: member.id,
    expression: memberMoment.reaction,
    propIds: [propCue],
    dialogueKey: '',
  };
  const result = {
    version: COZY_WEEK_FACADE_VERSION,
    week,
    date: clean(nextState.meta?.date),
    plan: { ...plan },
    outcome: outcome.tier,
    headline,
    headlineDetail: incident.detail,
    summary,
    resourceChanges,
    memberMoment,
    unlocks,
    warnings: uniqueStrings(warnings),
    domainEvents: buildDomainEvents({
      week,
      date: clean(nextState.meta?.date),
      plan,
      headline,
      headlineDetail: incident.detail,
      resourceChanges,
      memberMoment,
      unlocks,
      sceneCue,
    }),
    sceneCue,
    cue: sceneCue,
  };

  persistCozySliceState(nextState, result);
  return { nextState, result };
}

function resolveOutcome(gameState, member, plan, activity, support, rng) {
  const fit = average(activity.fitKeys.map((key) => memberAttribute(member, key)));
  const energy = clamp(number(member?.status?.stamina, 100), 0, 100);
  const morale = clamp(number(member?.status?.morale, 80), 0, 100);
  const producerBonus = producerActivityBonus(gameState, plan.activity);
  const synergyBonus = supportSynergyBonus(plan.activity, plan.support);
  const injuryPenalty = number(member?.status?.injuryDays, 0) > 0 ? 12 : 0;
  const roll = rng.nextInt(-9, 9);
  const score = clamp(Math.round(
    50 +
    (fit - 10) * 2 +
    (energy - 50) * 0.12 +
    (morale - 50) * 0.07 +
    producerBonus +
    synergyBonus +
    support.score +
    roll -
    injuryPenalty
  ), 20, 95);
  const tier = score >= 75 ? 'excellent' : score >= 52 ? 'steady' : 'rough';

  return {
    tier,
    score,
    fit: round1(fit),
    roll,
    ...OUTCOME_CONFIG[tier],
  };
}

function calculateRequestedChanges(activity, support, outcome) {
  const rawFunds = activity.funds + support.funds;
  const funds = rawFunds > 0
    ? Math.round(rawFunds * outcome.positiveFundsMultiplier)
    : Math.round(rawFunds);

  return {
    funds,
    fans: Math.max(0, Math.round((activity.fans + support.fans) * outcome.fansMultiplier)),
    trust: round1(activity.trust + support.trust + outcome.trust),
    energy: round1(activity.energy + support.energy + outcome.energy),
  };
}

function applyFundsAndTrust(gameState, requested) {
  gameState.global = gameState.global && typeof gameState.global === 'object'
    ? gameState.global
    : {};
  gameState.global.funds = clamp(
    Math.round(number(gameState.global.funds, 0) + requested.funds),
    0,
    MAX_FUNDS
  );
  gameState.global.fanTrust = round1(clamp(
    number(gameState.global.fanTrust, 0) + requested.trust,
    0,
    100
  ));
}

function applyFanDelta(gameState, delta, preferredSegmentKey) {
  const segments = gameState?.fanbase?.segments;
  if (!segments || typeof segments !== 'object') return 0;

  const before = totalFans(gameState);
  const target = clamp(before + Math.round(number(delta, 0)), 0, MAX_FANS);
  let remaining = target - before;
  const entries = Object.entries(segments);
  const preferred = segments[preferredSegmentKey]
    ? [[preferredSegmentKey, segments[preferredSegmentKey]]]
    : [];
  const ordered = [
    ...preferred,
    ...entries.filter(([key]) => key !== preferredSegmentKey),
  ];

  for (const [, segment] of ordered) {
    if (!remaining) break;
    const current = Math.max(0, Math.round(number(segment?.size, 0)));
    if (remaining > 0) {
      segment.size = current + remaining;
      remaining = 0;
    } else {
      const removal = Math.min(current, Math.abs(remaining));
      segment.size = current - removal;
      remaining += removal;
    }
  }

  return totalFans(gameState) - before;
}

function applyMemberChanges(member, plan, outcome, requestedEnergy) {
  member.status = member.status && typeof member.status === 'object' ? member.status : {};
  member.seasonal = member.seasonal && typeof member.seasonal === 'object' ? member.seasonal : {};
  member.market = member.market && typeof member.market === 'object' ? member.market : {};
  member.history = member.history && typeof member.history === 'object' ? member.history : {};

  const beforeEnergy = clamp(number(member.status.stamina, 100), 0, 100);
  const afterEnergy = round1(clamp(beforeEnergy + requestedEnergy, 0, 100));
  const actualEnergyDelta = afterEnergy - beforeEnergy;
  const fatigueShift = actualEnergyDelta < 0
    ? Math.abs(actualEnergyDelta) * 0.72
    : -Math.abs(actualEnergyDelta) * 0.9;
  const moraleBonus = outcome.morale + (plan.support === COZY_WEEK_SUPPORT.REST ? 1 : 0);
  const confidenceBonus = outcome.confidence + (plan.support === COZY_WEEK_SUPPORT.PRACTICE ? 1 : 0);

  member.status.stamina = afterEnergy;
  member.status.fatigue = round1(clamp(number(member.status.fatigue, 0) + fatigueShift, 0, 100));
  member.status.hiddenFatigue = round1(clamp(
    number(member.status.hiddenFatigue, 0) + (actualEnergyDelta < -18 ? 2 : -1),
    0,
    100
  ));
  member.status.morale = round1(clamp(number(member.status.morale, 80) + moraleBonus, 0, 100));
  member.status.confidence = round1(clamp(number(member.status.confidence, 70) + confidenceBonus, 0, 100));
  member.seasonal.recentWorkload = round1(clamp(
    number(member.seasonal.recentWorkload, 0) + Math.max(0, -actualEnergyDelta),
    0,
    100
  ));
  member.seasonal.recentAppearances = Math.max(
    0,
    Math.round(number(member.seasonal.recentAppearances, 0)) + (plan.activity === COZY_WEEK_ACTIVITY.TRAINING ? 0 : 1)
  );
  member.market.fame = round1(clamp(
    number(member.market.fame, 0) +
      (plan.activity === COZY_WEEK_ACTIVITY.PROMOTION ? 2 : plan.activity === COZY_WEEK_ACTIVITY.THEATER ? 1 : 0.3) +
      (outcome.tier === 'excellent' ? 1 : 0),
    0,
    200
  ));
}

function buildMemberMoment(member, name, outcome, before, after, plan, rng) {
  const quotes = {
    excellent: [
      '今日嗰一下，我真係感覺到大家有望住我。',
      '原來慢慢做好一件事，都可以咁開心。',
    ],
    steady: [
      '我記住咗今日做到嘅部分，下次想再行前一步。',
      '多謝你有留意我嘅節奏，我會再試一次。',
    ],
    rough: [
      '今日未算做好，不過我知道問題喺邊。',
      '俾我抖一抖，下次我想自己完成返。',
    ],
  };
  const reaction = outcome.tier === 'rough' && plan.support === COZY_WEEK_SUPPORT.REST
    ? 'tired'
    : outcome.reaction;
  const quote = rng.pick(quotes[outcome.tier]);

  return {
    memberId: member.id,
    name,
    imageUrl: memberImageUrl(member),
    reaction,
    quote,
    text: quote,
    message: quote,
    avatar: reactionAvatar(reaction),
    energy: {
      before: before.energy,
      delta: round1(after.energy - before.energy),
      after: after.energy,
    },
    morale: round1(number(member.status?.morale, 80)),
    confidence: round1(number(member.status?.confidence, 70)),
  };
}

function reactionAvatar(reaction) {
  if (reaction === 'celebrate') return '✨';
  if (reaction === 'pleased') return '😊';
  if (reaction === 'tired') return '☕';
  return '🌱';
}

function buildUnlocks(gameState, plan, memberName, tier) {
  const existing = new Set(array(gameState?.flags?.cozyV2?.unlockedIds).map(clean));
  const catalog = {
    [COZY_WEEK_ACTIVITY.THEATER]: {
      type: 'goods',
      label: `${memberName} 劇場推巾`,
      assetHint: 'oshi-towel',
    },
    [COZY_WEEK_ACTIVITY.PROMOTION]: {
      type: 'press',
      label: `${memberName} 剪報`,
      assetHint: 'newspaper',
    },
    [COZY_WEEK_ACTIVITY.TRAINING]: {
      type: 'memory',
      label: `${memberName} 練習照片`,
      assetHint: 'practice-photo',
    },
  };
  const id = `cozy-${plan.activity}-${plan.memberId}`;
  if (existing.has(id)) return [];

  return [{
    id,
    ...catalog[plan.activity],
    rarity: tier === 'excellent' ? 'shiny' : 'standard',
  }];
}

function buildDomainEvents(payload) {
  const key = `${payload.week}:${payload.plan.activity}:${payload.plan.memberId}:${payload.plan.support}`;
  const events = [
    {
      id: `cozy-week:${key}`,
      type: 'cozy.week.resolved',
      week: payload.week,
      payload: {
        date: payload.date,
        plan: { ...payload.plan },
      },
    },
    {
      id: `cozy-headline:${key}`,
      type: 'cozy.headline.created',
      week: payload.week,
      payload: {
        headline: payload.headline,
        detail: payload.headlineDetail,
        sceneCue: payload.sceneCue,
      },
    },
    {
      id: `cozy-resources:${key}`,
      type: 'cozy.resources.changed',
      week: payload.week,
      payload: payload.resourceChanges,
    },
    {
      id: `cozy-member:${key}`,
      type: 'cozy.member.moment',
      week: payload.week,
      payload: payload.memberMoment,
    },
  ];

  payload.unlocks.forEach((unlock) => {
    events.push({
      id: `cozy-unlock:${key}:${unlock.id}`,
      type: 'cozy.unlock.granted',
      week: payload.week,
      payload: unlock,
    });
  });

  return events;
}

function persistCozySliceState(gameState, result) {
  gameState.flags = gameState.flags && typeof gameState.flags === 'object' ? gameState.flags : {};
  gameState.records = gameState.records && typeof gameState.records === 'object' ? gameState.records : {};
  const previous = gameState.flags.cozyV2 && typeof gameState.flags.cozyV2 === 'object'
    ? gameState.flags.cozyV2
    : {};
  const unlockedIds = uniqueStrings([
    ...array(previous.unlockedIds),
    ...result.unlocks.map((item) => item.id),
  ]);

  gameState.flags.cozyV2 = {
    ...previous,
    adapterVersion: COZY_WEEK_FACADE_VERSION,
    lastResolvedWeek: result.week,
    lastPlan: { ...result.plan },
    unlockedIds,
  };

  const log = array(gameState.records.cozyWeekLog);
  log.push({
    week: result.week,
    date: result.date,
    plan: { ...result.plan },
    outcome: result.outcome,
    headline: result.headline,
    resourceChanges: {
      funds: result.resourceChanges.funds,
      fans: result.resourceChanges.fans,
      trust: result.resourceChanges.trust,
      energy: result.resourceChanges.energy,
    },
    memberId: result.memberMoment.memberId,
    reaction: result.memberMoment.reaction,
    unlockIds: result.unlocks.map((item) => item.id),
  });
  gameState.records.cozyWeekLog = log.slice(-COZY_WEEK_LOG_LIMIT);
}

function createInvalidPreview(validation) {
  return {
    valid: false,
    errors: [...validation.errors],
    issues: validation.issues.map((item) => ({ ...item })),
    warnings: [...validation.warnings],
    plan: { ...validation.plan },
    headline: '',
    summary: validation.errors[0] || '請先完成本週計劃。',
    resourceChanges: null,
    memberMoment: null,
    unlocks: [],
    domainEvents: [],
    sceneCue: null,
    cue: null,
  };
}

function buildValidPreview(result) {
  const activity = activityLabel(result.plan.activity);
  const support = COZY_WEEK_SUPPORT_ACTIONS.find((item) => item.id === result.plan.support)?.label ?? result.plan.support;
  const memberName = result.memberMoment.name;
  const propCue = result.sceneCue.propCue;
  const sceneCue = {
    sceneKey: 'cozy-plan-preview',
    headline: `${activity}安排已整理`,
    eyebrow: `第 ${result.week} 週・計劃確認`,
    propCue,
    actor: {
      memberId: result.memberMoment.memberId,
      name: memberName,
      imageUrl: result.memberMoment.imageUrl,
      reaction: 'neutral',
    },
    sceneId: 'cozy-plan-preview',
    actorId: result.memberMoment.memberId,
    expression: 'neutral',
    propIds: [propCue],
    dialogueKey: '',
  };

  return {
    valid: true,
    errors: [],
    issues: [],
    warnings: [...result.warnings],
    plan: { ...result.plan },
    headline: `${activity}安排已整理`,
    summary: `${memberName} 會負責本週焦點，並以「${support}」作支援。`,
    resourceChanges: result.resourceChanges,
    estimatedResourceChanges: result.resourceChanges,
    memberMoment: null,
    unlocks: [],
    domainEvents: [],
    sceneCue,
    cue: sceneCue,
  };
}

function buildBriefingObjective(gameState, week, resources) {
  if (!isCozyProducerReady(gameState)) {
    return {
      id: 'complete-producer-setup',
      title: '先完成你的製作人建檔',
      detail: '選一種做事風格，之後才開始第一週。',
    };
  }
  if (week === 1) {
    return {
      id: 'first-member-moment',
      title: '同一位成員完成第一次合作',
      detail: '只揀一個活動、一位成員同一項支援。',
    };
  }
  if (resources.trust < 45) {
    return {
      id: 'restore-trust',
      title: '用一個舒服的安排回復信任',
      detail: '避免再堆太多工作，讓粉絲看見營運的照顧。',
    };
  }
  if (resources.funds < 1000000) {
    return {
      id: 'protect-funds',
      title: '本週先穩住營運資金',
      detail: '劇場公演較容易帶來收入。',
    };
  }

  const objectives = [
    { id: 'member-focus', title: '讓一位成員被好好看見', detail: '今週只需要做好一個焦點。' },
    { id: 'gentle-growth', title: '為團隊累積一點向前的感覺', detail: '不用追求最大數字，保持節奏就可以。' },
    { id: 'make-a-memory', title: '留下今週的一件小回憶', detail: '活動完成後會收藏一件相關物品。' },
  ];
  return { ...objectives[(week - 2) % objectives.length] };
}

function buildResultSummary(plan, memberName, outcome, changes) {
  const tone = outcome.tier === 'excellent'
    ? '比預期更順利'
    : outcome.tier === 'steady'
      ? '安穩完成'
      : '有點不順，但平安完成';
  return `${memberName} 的${activityLabel(plan.activity)}${tone}；飯增加 ${changes.fans}，體力變化 ${formatSigned(changes.energy)}。`;
}

function resourceSnapshot(gameState, member) {
  return {
    funds: clamp(Math.round(number(gameState?.global?.funds, 0)), 0, MAX_FUNDS),
    fans: totalFans(gameState),
    trust: round1(clamp(number(gameState?.global?.fanTrust, 0), 0, 100)),
    energy: round1(clamp(number(member?.status?.stamina, 100), 0, 100)),
  };
}

function totalFans(gameState) {
  return clamp(
    Object.values(gameState?.fanbase?.segments ?? {}).reduce(
      (sum, segment) => sum + Math.max(0, Math.round(number(segment?.size, 0))),
      0
    ),
    0,
    MAX_FANS
  );
}

function memberAttribute(member, key) {
  return clamp(number(member?.attributes?.[key], 10), 1, 20);
}

function producerActivityBonus(gameState, activity) {
  const backgroundId = clean(gameState?.producer?.backgroundId);
  if (activity === COZY_WEEK_ACTIVITY.THEATER && backgroundId === 'theater_manager') return 6;
  if (activity === COZY_WEEK_ACTIVITY.PROMOTION && backgroundId === 'broadcast_writer') return 6;
  if (activity === COZY_WEEK_ACTIVITY.TRAINING && backgroundId === 'idol_otaku') return 6;
  return 0;
}

function supportSynergyBonus(activity, support) {
  if (activity === COZY_WEEK_ACTIVITY.THEATER && support === COZY_WEEK_SUPPORT.PRACTICE) return 3;
  if (activity === COZY_WEEK_ACTIVITY.PROMOTION && support === COZY_WEEK_SUPPORT.PUBLICITY) return 4;
  if (activity === COZY_WEEK_ACTIVITY.TRAINING && support === COZY_WEEK_SUPPORT.PRACTICE) return 3;
  if (support === COZY_WEEK_SUPPORT.REST) return 1;
  return 0;
}

function resolvePropCue(plan, activity) {
  if (plan.support === COZY_WEEK_SUPPORT.PUBLICITY) return 'smartphone';
  if (plan.support === COZY_WEEK_SUPPORT.REST) return 'tea-and-sofa';
  return activity.propCue;
}

function activityLabel(activityId) {
  return COZY_WEEK_ACTIVITIES.find((item) => item.id === activityId)?.label ?? activityId;
}

function resolvePlaystyleFromBackground(backgroundId) {
  return Object.values(COZY_PRODUCER_PLAYSTYLES)
    .find((item) => item.backgroundId === clean(backgroundId))?.id ?? '';
}

function toFocusMember(member) {
  return {
    id: member.id,
    name: displayMemberName(member),
    imageUrl: memberImageUrl(member),
    generation: clean(member.profile?.generation),
    energy: round1(clamp(number(member.status?.stamina, 100), 0, 100)),
    morale: round1(clamp(number(member.status?.morale, 80), 0, 100)),
    confidence: round1(clamp(number(member.status?.confidence, 70), 0, 100)),
    fame: round1(clamp(number(member.market?.fame, 0), 0, 200)),
  };
}

function isSelectableMember(member) {
  if (!member?.id) return false;
  const status = clean(member.profile?.status).toLowerCase();
  return !INVALID_MEMBER_STATUSES.has(status) && member.status?.availabilityLock !== true;
}

function displayMemberName(member) {
  return clean(
    member?.profile?.name_zh_hk ||
    member?.profile?.name_ja ||
    member?.profile?.nickname ||
    member?.profile?.name_en ||
    member?.id
  );
}

function memberImageUrl(member) {
  return clean(
    member?.media?.portraitUrl ||
    member?.media?.avatarUrl ||
    member?.profile?.image
  );
}

function createPlanRng(gameState, plan, seedOverride) {
  const baseSeed = seedOverride ?? gameState?.meta?.seed ?? 1;
  const planHash = hashString(`${plan.activity}|${plan.memberId}|${plan.support}`);
  const numericSeed = (seedToUint32(baseSeed) ^ planHash) >>> 0;
  return createSeededRng(numericSeed || 1, number(gameState?.meta?.tick, 0));
}

function seedToUint32(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? (Math.trunc(parsed) >>> 0) : hashString(clean(value));
}

function hashString(value) {
  let hash = 2166136261;
  const text = String(value ?? '');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function setDeterministicUpdatedAt(gameState) {
  if (!gameState?.meta) return;
  const date = clean(gameState.meta.date);
  gameState.meta.updatedAt = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? `${date}T00:00:00.000Z`
    : gameState.meta.updatedAt;
}

function assertRuntime(runtime) {
  if (!runtime || typeof runtime !== 'object') {
    throw new TypeError('createCozyWeekFacade(runtime) requires an app runtime.');
  }
  readRuntimeState(runtime);
  if (typeof runtime.setState !== 'function') {
    throw new TypeError('Cozy week facade requires runtime.setState(nextState).');
  }
}

function readRuntimeState(runtime) {
  const state = typeof runtime?.getState === 'function'
    ? runtime.getState()
    : runtime?.gameState;
  if (!state || typeof state !== 'object') {
    throw new TypeError('Cozy week facade requires a valid runtime GameState.');
  }
  return state;
}

function commitRuntimeState(runtime, nextState) {
  const result = runtime.setState(nextState);
  if (result && typeof result === 'object') return result;
  return readRuntimeState(runtime);
}

function issue(code, field, message) {
  return { code, field, message };
}

function uniqueStrings(values) {
  return [...new Set(array(values).map(clean).filter(Boolean))];
}

function formatSigned(value) {
  const amount = round1(number(value, 0));
  return amount > 0 ? `+${amount}` : String(amount);
}

function average(values) {
  const valid = array(values).map((value) => number(value, 0));
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : 0;
}

function array(value) {
  return Array.isArray(value) ? value : [];
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, number(value, min)));
}

function round1(value) {
  return Math.round(number(value, 0) * 10) / 10;
}

export default {
  COZY_WEEK_FACADE_VERSION,
  COZY_WEEK_ACTIVITY,
  COZY_WEEK_SUPPORT,
  COZY_PRODUCER_PLAYSTYLE,
  COZY_WEEK_ACTIVITIES,
  COZY_WEEK_SUPPORT_ACTIONS,
  COZY_PRODUCER_PLAYSTYLES,
  COZY_PRODUCER_PLAYSTYLE_ALIASES,
  CozyWeekPlanError,
  CozyProducerSetupError,
  createCozyWeekFacade,
  normalizeCozyWeekPlan,
  validateCozyWeekPlan,
  isCozyProducerReady,
  buildCozyWeekBriefing,
};
