import {
  getMember,
  listMembers,
  normalizeProducerProfile,
  touchGameState,
} from '../state/gameState.js';
import {
  createFinanceEntry,
  ensureFinanceState,
  FINANCE_DIRECTION,
  FINANCE_ENTRY_STATUS,
  FINANCE_STREAM,
  MAX_FINANCE_LEDGER_ENTRIES,
  refreshFinanceSummary,
} from './financeEngine.js';
import { applyFanEventImpact } from './fanbaseEngine.js';
import {
  ensureScheduleState,
  rebuildScheduleIndexes,
  SCHEDULE_KIND,
  SCHEDULE_STATUS,
  SCHEDULE_SUBTYPE,
  upsertScheduleEntry,
} from '../resolver/scheduleResolver.js';

export const PROMOTION_ROOM_ENGINE_VERSION = '0.1.0';
export const PROMOTION_LEDGER_LIMIT = 220;

export const PROMOTION_INVESTMENT_TIER = Object.freeze({
  lean: Object.freeze({
    key: 'lean',
    label: '試探 Pitch',
    costMultiplier: 0.72,
    successBonus: -5,
    exposureMultiplier: 0.78,
    note: '低成本試水溫，失敗傷害細，但成功後曝光也較薄。',
  }),
  standard: Object.freeze({
    key: 'standard',
    label: '標準提案',
    costMultiplier: 1,
    successBonus: 0,
    exposureMultiplier: 1,
    note: '正規營業部打法，成功率與回報最穩。',
  }),
  premium: Object.freeze({
    key: 'premium',
    label: '豪華資料包',
    costMultiplier: 1.62,
    successBonus: 8,
    exposureMultiplier: 1.36,
    note: '燒錢換桌面能見度，成功會大幅放大通告價值。',
  }),
});

export const PROMOTION_TARGET = Object.freeze({
  fashionMagazine: Object.freeze({
    key: 'fashionMagazine',
    label: '時尚雜誌',
    shortLabel: '雜誌',
    pitchTo: '月刊 Fashion Desk',
    description: '主攻女性粉、新規與 SNS 擴散，適合 visual、表現力與商業價值高的成員。',
    baseCost: 720000,
    baseSuccess: 43,
    minChance: 10,
    maxChance: 91,
    subtype: SCHEDULE_SUBTYPE.magazine,
    formatKey: 'magazine',
    expectationTag: 'magazine',
    venue: 'Tokyo Fashion Studio',
    dateOffset: 8,
    visibility: 58,
    mediaExposure: 1.8,
    workload: 1.45,
    priority: 60,
    fee: 420000,
    memberWeights: Object.freeze({
      visual: 0.28,
      expression: 0.18,
      commercial: 0.18,
      professionalism: 0.12,
      popularity: 0.12,
      fanService: 0.12,
    }),
    rewards: Object.freeze({
      fame: 4.6,
      mediaHeat: 9.2,
      formatExp: 1.25,
      fanImpact: Object.freeze({
        trust: 0.35,
        goodwill: 0.65,
        reputation: 1.15,
        boardTrust: 0.25,
        saturation: 1.2,
        segmentSize: Object.freeze({ female: 92, newFans: 72, sns: 46 }),
        segmentTrust: Object.freeze({ female: 0.8, newFans: 0.35 }),
        segmentRetention: Object.freeze({ female: 0.55, newFans: 0.25 }),
      }),
    }),
  }),
  mainstreamTv: Object.freeze({
    key: 'mainstreamTv',
    label: '主流電視',
    shortLabel: 'TV',
    pitchTo: 'Prime Variety Booking',
    description: '最高曝光亦最高難度，要求 talk、綜藝感、人氣同臨場穩定度。',
    baseCost: 1480000,
    baseSuccess: 34,
    minChance: 7,
    maxChance: 86,
    subtype: SCHEDULE_SUBTYPE.tv,
    formatKey: 'tvVariety',
    expectationTag: 'tv',
    venue: 'Network TV Studio',
    dateOffset: 12,
    visibility: 82,
    mediaExposure: 2.8,
    workload: 2.65,
    priority: 76,
    fee: 1280000,
    memberWeights: Object.freeze({
      talk: 0.24,
      variety: 0.22,
      popularity: 0.16,
      professionalism: 0.12,
      mediaHeat: 0.1,
      fame: 0.1,
      pressure: 0.06,
    }),
    rewards: Object.freeze({
      fame: 8.4,
      mediaHeat: 16.8,
      formatExp: 1.75,
      fanImpact: Object.freeze({
        trust: 0.45,
        goodwill: 0.9,
        reputation: 2.15,
        boardTrust: 0.9,
        saturation: 2.6,
        segmentSize: Object.freeze({ newFans: 168, sns: 92, female: 48, dd: 38 }),
        segmentTrust: Object.freeze({ newFans: 0.45, sns: 0.35 }),
        segmentRetention: Object.freeze({ newFans: 0.28, sns: 0.18 }),
      }),
    }),
  }),
  localGovernment: Object.freeze({
    key: 'localGovernment',
    label: '地方政府',
    shortLabel: '地方',
    pitchTo: '觀光課 / 地方創生窗口',
    description: '回報較穩，能提升董事會信任與溫和路人緣，適合親和力、穩定度與專業度高的成員。',
    baseCost: 980000,
    baseSuccess: 48,
    minChance: 12,
    maxChance: 92,
    subtype: SCHEDULE_SUBTYPE.brand,
    formatKey: 'brand',
    expectationTag: 'brand',
    venue: 'Local Government Hall',
    dateOffset: 15,
    visibility: 64,
    mediaExposure: 1.9,
    workload: 2.05,
    priority: 66,
    fee: 940000,
    memberWeights: Object.freeze({
      fanService: 0.2,
      consistency: 0.18,
      professionalism: 0.18,
      talk: 0.14,
      commercial: 0.12,
      stamina: 0.1,
      popularity: 0.08,
    }),
    rewards: Object.freeze({
      fame: 5.6,
      mediaHeat: 8.6,
      formatExp: 1.45,
      fanImpact: Object.freeze({
        trust: 0.75,
        goodwill: 1.25,
        reputation: 1.35,
        boardTrust: 1.8,
        saturation: 1.4,
        segmentSize: Object.freeze({ female: 58, newFans: 82, veteran: 36, overseas: 28 }),
        segmentTrust: Object.freeze({ veteran: 0.65, female: 0.65, newFans: 0.35 }),
        segmentRetention: Object.freeze({ veteran: 0.45, female: 0.45 }),
      }),
    }),
  }),
});

const ATTR_ALIASES = Object.freeze({
  visual: ['visual_marketability', 'visualMarketability', 'visual'],
  expression: ['expression', 'expressiveness', 'acting'],
  commercial: ['commercial_value', 'commercialValue', 'commercial'],
  fanService: ['fan_service', 'fanService'],
  popularity: ['popularity'],
  professionalism: ['professionalism'],
  talk: ['talk'],
  variety: ['variety_sense', 'varietySense', 'variety'],
  consistency: ['consistency'],
  pressure: ['pressure_resilience', 'pressure'],
  stamina: ['stamina'],
  fame: ['fame'],
  mediaHeat: ['mediaHeat'],
});

export function ensurePromotionRoomState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensurePromotionRoomState() requires a valid gameState.');
  }
  if (!gameState.promotionRoom || typeof gameState.promotionRoom !== 'object') {
    gameState.promotionRoom = {
      version: PROMOTION_ROOM_ENGINE_VERSION,
      lastPitchTick: null,
      lastPitchDate: '',
      totalBudgetSpent: 0,
      successCount: 0,
      failureCount: 0,
    };
  }
  gameState.promotionRoom.version = PROMOTION_ROOM_ENGINE_VERSION;
  gameState.promotionRoom.totalBudgetSpent = roundMoney(num(gameState.promotionRoom.totalBudgetSpent, 0));
  gameState.promotionRoom.successCount = Math.max(0, Math.round(num(gameState.promotionRoom.successCount, 0)));
  gameState.promotionRoom.failureCount = Math.max(0, Math.round(num(gameState.promotionRoom.failureCount, 0)));

  if (!gameState.records || typeof gameState.records !== 'object') gameState.records = {};
  if (!Array.isArray(gameState.records.promotionRoomLedger)) gameState.records.promotionRoomLedger = [];
  ensureFinanceState(gameState);
  ensureScheduleState(gameState);
  return gameState.promotionRoom;
}

export function buildPromotionRoomOverview(gameState, options = {}) {
  ensurePromotionRoomState(gameState);

  const tier = resolveInvestmentTier(options.tierKey);
  const activeMembers = listMembers(gameState).filter((member) => isActiveMember(member));
  const selectedMember =
    getMember(gameState, clean(options.memberId)) ||
    activeMembers[0] ||
    null;
  const target = resolvePromotionTarget(options.targetKey);
  const producer = normalizeProducerProfile(gameState?.producer);
  const ledger = gameState.records.promotionRoomLedger;
  const currentTickValue = currentTick(gameState);
  const lastFourWeeks = ledger.filter((entry) => currentTickValue - num(entry.tick, currentTickValue) <= 3);
  const targetCards = Object.values(PROMOTION_TARGET).map((item) => {
    const evaluation = selectedMember
      ? evaluatePitchPlan(gameState, {
          member: selectedMember,
          targetKey: item.key,
          tierKey: tier.key,
        })
      : null;
    return {
      ...publicTargetSnapshot(item),
      cost: computePitchCost(item, tier),
      chance: evaluation?.chance ?? item.baseSuccess,
      fitScore: evaluation?.memberFit ?? 0,
      affordable: num(gameState?.global?.funds, 0) >= computePitchCost(item, tier),
    };
  });
  const memberCards = activeMembers.map((member) => normalizePromotionMemberCard(gameState, member, {
    targetKey: target.key,
    tierKey: tier.key,
  }));
  const recommendations = buildRecommendations(gameState, activeMembers, tier);
  const selectedEvaluation = selectedMember
    ? evaluatePitchPlan(gameState, { member: selectedMember, targetKey: target.key, tierKey: tier.key })
    : null;

  return {
    version: PROMOTION_ROOM_ENGINE_VERSION,
    funds: roundMoney(num(gameState?.global?.funds, 0)),
    producerPr: Math.round(num(producer?.stats?.businessPr, 0)),
    producerPrScore: normalizeProducerStat(producer?.stats?.businessPr),
    target: publicTargetSnapshot(target),
    tier: { ...tier },
    selectedMember: selectedMember ? normalizePromotionMemberCard(gameState, selectedMember, {
      targetKey: target.key,
      tierKey: tier.key,
    }) : null,
    selectedEvaluation,
    targetCards,
    memberCards,
    investmentTiers: Object.values(PROMOTION_INVESTMENT_TIER).map((item) => ({
      ...item,
      cost: computePitchCost(target, item),
      affordable: num(gameState?.global?.funds, 0) >= computePitchCost(target, item),
    })),
    recommendations,
    pitchCount: ledger.length,
    successCount: gameState.promotionRoom.successCount,
    failureCount: gameState.promotionRoom.failureCount,
    lastPitch: ledger[ledger.length - 1] ?? null,
    recentPitches: ledger.slice(-10).reverse().map((entry) => ({ ...entry })),
    budgetSpentThisWeek: roundMoney(
      ledger
        .filter((entry) => num(entry.tick, -1) === currentTickValue)
        .reduce((sum, entry) => sum + Math.abs(num(entry.fundsDelta, 0)), 0)
    ),
    budgetSpentLastFourWeeks: roundMoney(
      lastFourWeeks.reduce((sum, entry) => sum + Math.abs(num(entry.fundsDelta, 0)), 0)
    ),
    scheduledPromotionJobs: countPromotionJobs(gameState),
  };
}

export function evaluatePitchPlan(gameState, options = {}) {
  ensurePromotionRoomState(gameState);
  const member = options.member || getMember(gameState, options.memberId);
  const target = resolvePromotionTarget(options.targetKey);
  const tier = resolveInvestmentTier(options.tierKey);
  if (!member) {
    return {
      ok: false,
      reason: 'member-not-found',
      target: publicTargetSnapshot(target),
      tier: { ...tier },
      cost: computePitchCost(target, tier),
      chance: target.baseSuccess,
    };
  }

  const producer = normalizeProducerProfile(gameState?.producer);
  const memberFit = weightedMemberMetricScore(member, target.memberWeights, target.formatKey);
  const producerPrScore = normalizeProducerStat(producer?.stats?.businessPr);
  const reputation = clamp(num(gameState?.global?.reputation, 60), 0, 100);
  const recentPenalty = calculateRecentPitchPenalty(gameState, member.id, target.key);
  const fatiguePenalty =
    num(member?.status?.hiddenFatigue, 0) * 0.08 +
    num(member?.status?.fatigue, 0) * 0.05 +
    num(member?.status?.graduationRisk, 0) * 0.08 +
    num(member?.status?.injuryDays, 0) * 1.4 +
    (member?.status?.availabilityLock ? 12 : 0);
  const chance = clamp(
    round2(
      target.baseSuccess +
        (memberFit - 50) * 0.43 +
        (producerPrScore - 50) * 0.26 +
        (reputation - 55) * 0.08 +
        tier.successBonus -
        recentPenalty -
        fatiguePenalty
    ),
    target.minChance,
    target.maxChance
  );
  const cost = computePitchCost(target, tier);

  return {
    ok: true,
    memberId: member.id,
    memberName: resolveMemberName(member),
    target: publicTargetSnapshot(target),
    tier: { ...tier },
    cost,
    chance,
    memberFit: round2(memberFit),
    producerPrScore: round2(producerPrScore),
    reputation,
    recentPenalty: round2(recentPenalty),
    fatiguePenalty: round2(fatiguePenalty),
    expectedExposure: round2(target.visibility * tier.exposureMultiplier * chance / 100),
    affordable: num(gameState?.global?.funds, 0) >= cost,
  };
}

export function pitchPromotion(gameState, options = {}) {
  ensurePromotionRoomState(gameState);
  const member = getMember(gameState, options.memberId);
  if (!member || !isActiveMember(member)) {
    return { ok: false, reason: 'member-not-found' };
  }

  const target = resolvePromotionTarget(options.targetKey);
  const tier = resolveInvestmentTier(options.tierKey);
  const evaluation = evaluatePitchPlan(gameState, {
    member,
    targetKey: target.key,
    tierKey: tier.key,
  });
  const funds = roundMoney(num(gameState?.global?.funds, 0));
  if (funds < evaluation.cost) {
    return {
      ok: false,
      reason: 'insufficient-funds',
      availableFunds: funds,
      requiredFunds: evaluation.cost,
      evaluation,
    };
  }

  const rng = createDeterministicRng([
    gameState?.meta?.seed,
    currentTick(gameState),
    gameState.records.promotionRoomLedger.length,
    member.id,
    target.key,
    tier.key,
    clean(options.seedSalt),
  ].join(':'));
  const roll = Math.floor(rng() * 100) + 1;
  const success = roll <= evaluation.chance;
  const criticalSuccess = success && roll <= Math.max(5, Math.round(evaluation.chance * 0.16));
  const pitchId = `promo_pitch_${currentTick(gameState)}_${gameState.records.promotionRoomLedger.length + 1}`;

  gameState.global.funds = roundMoney(funds - evaluation.cost);
  gameState.promotionRoom.lastPitchTick = currentTick(gameState);
  gameState.promotionRoom.lastPitchDate = currentDate(gameState);
  gameState.promotionRoom.totalBudgetSpent = roundMoney(num(gameState.promotionRoom.totalBudgetSpent, 0) + evaluation.cost);
  if (success) gameState.promotionRoom.successCount += 1;
  else gameState.promotionRoom.failureCount += 1;

  const financeEntry = appendImmediatePromotionFinanceEntry(gameState, {
    direction: FINANCE_DIRECTION.outflow,
    amount: evaluation.cost,
    description: `Promotion pitch: ${target.label} / ${resolveMemberName(member)}`,
    sourceType: 'promotionPitch',
    sourceId: pitchId,
    sourceLabel: `${target.label} Pitch`,
    metadata: {
      memberId: member.id,
      memberName: resolveMemberName(member),
      targetKey: target.key,
      tierKey: tier.key,
      roll,
      chance: evaluation.chance,
      success,
      criticalSuccess,
    },
  });

  let scheduleEntry = null;
  let reward = null;
  if (success) {
    reward = applyPromotionSuccessReward(gameState, member, target, tier, {
      pitchId,
      criticalSuccess,
    });
    scheduleEntry = createPromotionScheduleEntry(gameState, member, target, tier, {
      pitchId,
      criticalSuccess,
      evaluation,
    });
    upsertScheduleEntry(gameState, scheduleEntry, { referenceDate: gameState?.meta?.date });
    rebuildScheduleIndexes(gameState, { referenceDate: gameState?.meta?.date });
  } else {
    reward = applyPromotionFailureImpact(gameState, member, target, tier, {
      nearMiss: roll <= evaluation.chance + 8,
    });
  }

  const ledgerEntry = recordPromotionAction(gameState, {
    id: pitchId,
    action: success ? 'pitch-success' : 'pitch-failure',
    memberId: member.id,
    memberName: resolveMemberName(member),
    targetKey: target.key,
    targetLabel: target.label,
    tierKey: tier.key,
    tierLabel: tier.label,
    fundsDelta: -evaluation.cost,
    roll,
    chance: evaluation.chance,
    success,
    criticalSuccess,
    scheduledEntryId: scheduleEntry?.id || '',
    message: success
      ? `${resolveMemberName(member)} won a ${target.label} booking.`
      : `${resolveMemberName(member)} pitch to ${target.label} failed.`,
    metadata: {
      evaluation,
      reward,
      scheduleEntry,
    },
  });

  refreshFinanceSummary(gameState);
  touchGameState(gameState);

  return {
    ok: true,
    success,
    criticalSuccess,
    roll,
    chance: evaluation.chance,
    memberId: member.id,
    memberName: resolveMemberName(member),
    target: publicTargetSnapshot(target),
    tier: { ...tier },
    cost: evaluation.cost,
    fundsDelta: -evaluation.cost,
    scheduleEntry,
    reward,
    financeEntry,
    ledgerEntry,
  };
}

function normalizePromotionMemberCard(gameState, member, options = {}) {
  const evaluation = evaluatePitchPlan(gameState, {
    member,
    targetKey: options.targetKey,
    tierKey: options.tierKey,
  });
  const targetScores = Object.values(PROMOTION_TARGET)
    .map((target) => evaluatePitchPlan(gameState, {
      member,
      targetKey: target.key,
      tierKey: options.tierKey,
    }))
    .sort((left, right) => right.chance - left.chance);

  return {
    id: clean(member?.id),
    name: resolveMemberName(member),
    generation: clean(member?.profile?.generation || member?.profile?.role),
    fame: round2(num(member?.market?.fame, 0)),
    mediaHeat: round2(num(member?.market?.mediaHeat, 0)),
    fatigue: round2(Math.max(num(member?.status?.hiddenFatigue, 0), num(member?.status?.fatigue, 0))),
    morale: round2(num(member?.status?.morale, 80)),
    selectedChance: evaluation.chance,
    selectedFit: evaluation.memberFit,
    affordable: evaluation.affordable,
    bestTargetKey: targetScores[0]?.target?.key || '',
    bestTargetLabel: targetScores[0]?.target?.label || '',
    bestChance: targetScores[0]?.chance || 0,
    warning: buildMemberWarning(member),
  };
}

function buildRecommendations(gameState, members, tier) {
  const rows = [];
  members.forEach((member) => {
    Object.values(PROMOTION_TARGET).forEach((target) => {
      const evaluation = evaluatePitchPlan(gameState, {
        member,
        targetKey: target.key,
        tierKey: tier.key,
      });
      rows.push({
        memberId: member.id,
        memberName: resolveMemberName(member),
        targetKey: target.key,
        targetLabel: target.label,
        tierKey: tier.key,
        cost: evaluation.cost,
        chance: evaluation.chance,
        expectedExposure: evaluation.expectedExposure,
        score: round2(evaluation.chance * 0.72 + evaluation.expectedExposure * 0.28),
        affordable: evaluation.affordable,
      });
    });
  });
  return rows
    .sort((left, right) => Number(right.affordable) - Number(left.affordable) || right.score - left.score)
    .slice(0, 6);
}

function applyPromotionSuccessReward(gameState, member, target, tier, context = {}) {
  ensureMemberMarketState(member);
  const criticalBoost = context.criticalSuccess ? 1.22 : 1;
  const exposureScale = tier.exposureMultiplier * criticalBoost;
  const fameGain = round2(target.rewards.fame * exposureScale);
  const heatGain = round2(target.rewards.mediaHeat * exposureScale);
  const formatExpGain = round2(target.rewards.formatExp * exposureScale);
  const confidenceGain = context.criticalSuccess ? 4 : 2;
  const moraleGain = context.criticalSuccess ? 2 : 1;

  member.market.fame = clamp(num(member.market.fame, 0) + fameGain, 0, 200);
  member.market.mediaHeat = clamp(num(member.market.mediaHeat, 0) + heatGain, 0, 200);
  member.market.formatExp[target.formatKey] = round2(num(member.market.formatExp[target.formatKey], 0) + formatExpGain);
  if (!member.seasonal || typeof member.seasonal !== 'object') member.seasonal = {};
  member.seasonal.recentMediaExposure = round2(num(member.seasonal.recentMediaExposure, 0) + target.mediaExposure * exposureScale);
  if (!member.status || typeof member.status !== 'object') member.status = {};
  member.status.confidence = clamp(num(member.status.confidence, 70) + confidenceGain, 0, 100);
  member.status.morale = clamp(num(member.status.morale, 80) + moraleGain, 0, 100);

  const fanImpact = scaleFanImpact(target.rewards.fanImpact, exposureScale);
  applyFanEventImpact(gameState, fanImpact);

  return {
    fameGain,
    mediaHeatGain: heatGain,
    formatExpGain,
    confidenceGain,
    moraleGain,
    fanImpact,
  };
}

function applyPromotionFailureImpact(gameState, member, target, tier, context = {}) {
  const moraleLoss = context.nearMiss ? 0 : 1;
  const saturation = round2(0.35 * tier.costMultiplier);
  if (!member.status || typeof member.status !== 'object') member.status = {};
  member.status.morale = clamp(num(member.status.morale, 80) - moraleLoss, 0, 100);
  applyFanEventImpact(gameState, {
    goodwill: context.nearMiss ? 0 : -0.12,
    reputation: context.nearMiss ? 0 : -0.08,
    saturation,
  });
  return {
    moraleLoss,
    nearMiss: Boolean(context.nearMiss),
    fanImpact: {
      goodwill: context.nearMiss ? 0 : -0.12,
      reputation: context.nearMiss ? 0 : -0.08,
      saturation,
    },
  };
}

function createPromotionScheduleEntry(gameState, member, target, tier, context = {}) {
  const scale = tier.exposureMultiplier * (context.criticalSuccess ? 1.18 : 1);
  const pitchId = clean(context.pitchId) || `promo_pitch_${currentTick(gameState)}`;
  const memberName = resolveMemberName(member);
  return {
    id: `promotion_job_${target.key}_${member.id}_${currentTick(gameState)}_${gameState.records.promotionRoomLedger.length + 1}`,
    source: 'promotionRoom:pitch',
    kind: SCHEDULE_KIND.job,
    subtype: target.subtype,
    status: SCHEDULE_STATUS.scheduled,
    title: `${target.label} Booking: ${memberName}`,
    venue: target.venue,
    dateKey: addDaysToDateKey(currentDate(gameState), target.dateOffset + (context.criticalSuccess ? -2 : 0)),
    memberIds: [member.id],
    castSize: 1,
    visibility: round2(target.visibility * scale),
    workload: round2(target.workload),
    mediaExposure: round2(target.mediaExposure * scale),
    priority: Math.round(clamp(target.priority + tier.successBonus * 0.7 + (context.criticalSuccess ? 6 : 0), 0, 100)),
    tags: ['promotionRoom', 'pitch', target.key, tier.key],
    notes: [
      `Won via promotion room pitch. Roll ${context.evaluation?.chance ?? ''}% / ${context.criticalSuccess ? 'critical success' : 'success'}.`,
    ],
    metadata: {
      promotionPitchId: pitchId,
      inviteOrigin: 'promotionRoom',
      supportType: 'activePitch',
      sourceLabel: target.pitchTo,
      externalFormat: target.formatKey,
      expectationTag: target.expectationTag,
      fee: roundMoney(target.fee * scale),
      productionCost: 0,
      rewardRate: 0,
      sponsorValue: target.key === 'localGovernment' ? roundMoney(180000 * scale) : 0,
      pitchChance: context.evaluation?.chance,
      pitchTier: tier.key,
      criticalSuccess: Boolean(context.criticalSuccess),
    },
  };
}

function computePitchCost(target, tier) {
  return roundMoney(target.baseCost * tier.costMultiplier);
}

function resolvePromotionTarget(key) {
  return PROMOTION_TARGET[clean(key)] || PROMOTION_TARGET.fashionMagazine;
}

function resolveInvestmentTier(key) {
  return PROMOTION_INVESTMENT_TIER[clean(key)] || PROMOTION_INVESTMENT_TIER.standard;
}

function publicTargetSnapshot(target) {
  return {
    key: target.key,
    label: target.label,
    shortLabel: target.shortLabel,
    pitchTo: target.pitchTo,
    description: target.description,
    baseCost: target.baseCost,
    baseSuccess: target.baseSuccess,
    subtype: target.subtype,
    formatKey: target.formatKey,
    visibility: target.visibility,
    mediaExposure: target.mediaExposure,
    fee: target.fee,
    memberWeights: { ...target.memberWeights },
  };
}

function weightedMemberMetricScore(member, weights = {}, formatKey = 'generic') {
  const entries = Object.entries(weights);
  const totalWeight = entries.reduce((sum, [, weight]) => sum + num(weight, 0), 0);
  if (totalWeight <= 0) return 0;
  return entries.reduce((sum, [metric, weight]) => {
    return sum + resolveMemberMetric(member, metric, formatKey) * num(weight, 0);
  }, 0) / totalWeight;
}

function resolveMemberMetric(member, metric, formatKey = 'generic') {
  const attrs = member?.attributes ?? {};
  const status = member?.status ?? {};
  const market = member?.market ?? {};

  if (metric === 'stamina') return clamp(num(status.stamina, 100), 0, 100);
  if (metric === 'morale') return clamp(num(status.morale, 80), 0, 100);
  if (metric === 'fame') return clamp(num(market.fame, 0), 0, 100);
  if (metric === 'mediaHeat') return clamp(num(market.mediaHeat, 0), 0, 100);
  if (metric === 'formatExp') return clamp(num(market.formatExp?.[formatKey], 0) * 12, 0, 100);

  const aliases = ATTR_ALIASES[metric] || [metric];
  for (const alias of aliases) {
    if (attrs[alias] != null) return statToPct(attrs[alias]);
  }
  return 50;
}

function normalizeProducerStat(value) {
  return clamp(num(value, 0) * 5, 0, 100);
}

function statToPct(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) continue;
    if (parsed <= 20) return clamp(parsed * 5, 0, 100);
    return clamp(parsed, 0, 100);
  }
  return 50;
}

function calculateRecentPitchPenalty(gameState, memberId, targetKey) {
  const tick = currentTick(gameState);
  const recent = (gameState.records?.promotionRoomLedger || []).filter((entry) => {
    if (tick - num(entry.tick, tick) > 3) return false;
    return clean(entry.memberId) === clean(memberId) || clean(entry.targetKey) === clean(targetKey);
  });
  return Math.min(14, recent.length * 2.8);
}

function countPromotionJobs(gameState) {
  const lists = [
    gameState?.schedules?.calendar,
    gameState?.schedules?.pendingJobs,
  ].filter(Array.isArray);
  const ids = new Set();
  lists.forEach((items) => {
    items.forEach((entry) => {
      if (clean(entry?.metadata?.inviteOrigin) === 'promotionRoom' && clean(entry?.status) !== 'completed' && clean(entry?.status) !== 'cancelled') {
        ids.add(clean(entry.id));
      }
    });
  });
  return ids.size;
}

function appendImmediatePromotionFinanceEntry(gameState, payload = {}) {
  const finance = ensureFinanceState(gameState);
  const entry = createFinanceEntry({
    stream: FINANCE_STREAM.misc,
    category: 'promotion_pitch_cost',
    settleImmediately: true,
    ...payload,
  }, {
    gameState,
    phase: 'promotion-room',
    bookedBy: 'promotionRoomUI',
  });
  if (!entry) return null;

  entry.status = FINANCE_ENTRY_STATUS.settled;
  entry.settledAtTick = currentTick(gameState);
  entry.settledAtDate = currentDate(gameState);
  entry.settledBy = 'promotionRoomUI';
  entry.settlementId = `promotion_room_${currentTick(gameState)}`;
  finance.ledger.push(entry);
  if (finance.ledger.length > MAX_FINANCE_LEDGER_ENTRIES) {
    finance.ledger.splice(0, finance.ledger.length - MAX_FINANCE_LEDGER_ENTRIES);
  }
  return entry;
}

function recordPromotionAction(gameState, payload = {}) {
  const ledger = gameState.records.promotionRoomLedger;
  const entry = {
    id: clean(payload.id) || `promo_pitch_${currentTick(gameState)}_${ledger.length + 1}`,
    tick: currentTick(gameState),
    date: currentDate(gameState),
    action: clean(payload.action),
    message: clean(payload.message),
    memberId: clean(payload.memberId),
    memberName: clean(payload.memberName),
    targetKey: clean(payload.targetKey),
    targetLabel: clean(payload.targetLabel),
    tierKey: clean(payload.tierKey),
    tierLabel: clean(payload.tierLabel),
    fundsDelta: roundMoney(num(payload.fundsDelta, 0)),
    roll: Math.round(num(payload.roll, 0)),
    chance: round2(num(payload.chance, 0)),
    success: payload.success === true,
    criticalSuccess: payload.criticalSuccess === true,
    scheduledEntryId: clean(payload.scheduledEntryId),
    metadata: clonePlain(payload.metadata),
  };
  ledger.push(entry);
  if (ledger.length > PROMOTION_LEDGER_LIMIT) {
    ledger.splice(0, ledger.length - PROMOTION_LEDGER_LIMIT);
  }
  return entry;
}

function scaleFanImpact(payload = {}, scale = 1) {
  const scaled = {};
  ['trust', 'goodwill', 'wallet', 'saturation', 'reputation', 'boardTrust'].forEach((key) => {
    scaled[key] = round2(num(payload[key], 0) * scale);
  });
  ['segmentTrust', 'segmentWallet', 'segmentRetention', 'segmentSize'].forEach((key) => {
    scaled[key] = {};
    Object.entries(payload[key] || {}).forEach(([segmentKey, value]) => {
      scaled[key][segmentKey] = round2(num(value, 0) * scale);
    });
  });
  return scaled;
}

function ensureMemberMarketState(member) {
  if (!member.market || typeof member.market !== 'object') member.market = {};
  if (!member.market.formatExp || typeof member.market.formatExp !== 'object') member.market.formatExp = {};
  if (!member.market.segmentAffinity || typeof member.market.segmentAffinity !== 'object') member.market.segmentAffinity = {};
}

function isActiveMember(member) {
  return Boolean(member && clean(member?.profile?.status || 'active') === 'active');
}

function buildMemberWarning(member) {
  if (num(member?.status?.injuryDays, 0) > 0) return '傷病中';
  if (member?.status?.availabilityLock) return '不可出勤';
  if (num(member?.status?.hiddenFatigue, 0) >= 60 || num(member?.status?.fatigue, 0) >= 70) return '疲勞高';
  if (num(member?.status?.graduationRisk, 0) >= 55) return '畢業風險';
  return '';
}

function resolveMemberName(member) {
  return clean(
    member?.profile?.name_zh_hk ||
      member?.profile?.name_ja ||
      member?.profile?.name_en ||
      member?.profile?.nickname ||
      member?.id
  ) || '未命名成員';
}

function addDaysToDateKey(dateKey, days) {
  const base = clean(dateKey) || new Date().toISOString().slice(0, 10);
  const date = new Date(`${base}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Math.round(num(days, 0)));
  return date.toISOString().slice(0, 10);
}

function currentTick(gameState) {
  return Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
}

function currentDate(gameState) {
  return clean(gameState?.meta?.date) || new Date().toISOString().slice(0, 10);
}

function createDeterministicRng(seedText) {
  let state = 2166136261;
  const text = clean(seedText);
  for (let index = 0; index < text.length; index += 1) {
    state ^= text.charCodeAt(index);
    state = Math.imul(state, 16777619);
  }
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    state ^= state >>> 16;
    return (state >>> 0) / 4294967296;
  };
}

function roundMoney(value) {
  return Math.round(num(value, 0));
}

function round2(value) {
  return Math.round(num(value, 0) * 100) / 100;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value, min)));
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clonePlain(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export default {
  PROMOTION_ROOM_ENGINE_VERSION,
  PROMOTION_INVESTMENT_TIER,
  PROMOTION_TARGET,
  ensurePromotionRoomState,
  buildPromotionRoomOverview,
  evaluatePitchPlan,
  pitchPromotion,
};
