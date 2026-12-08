/**
 * AKB48 Manager / AKB Producer
 * engine/fanbaseEngine.js
 *
 * 粉絲市場與信任引擎。
 *
 * 目標：
 * 1. 將 fanTrust / goodwill / wallet / segment reaction 收口到同一個共享市場
 * 2. 讓 single / goods / live / crisis 都食同一份 fanbase，而不是各自持有假數據
 * 3. 提供每週自然回復、消耗、成員拉新能力、飯群流失與 mood 更新
 *
 * 設計原則：
 * - 粉絲不是一條總數，而是多個 segment
 * - 花得越多，短期越爽；但 wallet / trust / retention 會開始反咬
 * - 不同成員吸引不同 segment，不應只用 popularity 一條數處理
 */

import { listMembers } from '../state/gameState.js';

export const FANBASE_ENGINE_VERSION = '0.1.0';

export const FAN_SEGMENT_KEYS = Object.freeze([
  'veteran',
  'newFans',
  'theater',
  'sns',
  'kamiOshi',
  'dd',
  'overseas',
  'female',
]);

export const MARKET_MOOD = Object.freeze({
  booming: 'booming',
  warm: 'warm',
  stable: 'stable',
  tense: 'tense',
  cynical: 'cynical',
});

/**
 * 對外主入口：供 tickEngine fanbase phase 調用。
 */
export function runFanbasePhase(gameState, context, report) {
  ensureFanbaseState(gameState);

  const weeklyPressure = collectWeeklyMarketPressure(gameState);
  const memberPull = evaluateMemberFanPull(gameState);
  const segmentChanges = applyWeeklySegmentChanges(gameState, weeklyPressure, memberPull);
  const globalChanges = applyGlobalFanbaseSettlement(gameState, segmentChanges, weeklyPressure, memberPull);
  const mood = evaluateMarketMood(gameState, weeklyPressure, segmentChanges);

  gameState.fanbase.mood = mood.value;
  gameState.fanbase.trend = mood.trend;
  gameState.fanbase.lastWeeklyPressure = weeklyPressure;
  gameState.fanbase.lastMemberPullSummary = memberPull.summary;

  const delta = {
    fanTrustChange: globalChanges.fanTrustChange,
    goodwillChange: globalChanges.goodwillChange,
    walletIndexChange: globalChanges.walletIndexChange,
    reputationChange: globalChanges.reputationChange,
    boardTrustChange: globalChanges.boardTrustChange,
  };

  report.stats = {
    ...(report.stats || {}),
    totalFanSize: segmentChanges.totalFanSize,
    avgWallet: round2(segmentChanges.avgWallet),
    avgTrust: round2(segmentChanges.avgTrust),
    avgRetention: round2(segmentChanges.avgRetention),
    marketMood: mood.value,
    marketTrend: mood.trend,
  };

  if (weeklyPressure.extractionPressure >= 65) {
    report.warnings.push('Fan wallet extraction pressure is too high.');
  }
  if (weeklyPressure.trustDamage >= 18) {
    report.warnings.push('Recent actions are damaging fan trust.');
  }
  if (segmentChanges.churnRiskSegments.length > 0) {
    report.warnings.push(`Churn risk rising in ${segmentChanges.churnRiskSegments.join(', ')}.`);
  }

  return {
    weeklyPressure,
    memberPull,
    segmentChanges,
    globalChanges,
    mood,
    delta,
  };
}

/**
 * 收口 fanbase schema。
 */
export function ensureFanbaseState(gameState) {
  if (!gameState.fanbase) {
    gameState.fanbase = {
      segments: {},
      mood: MARKET_MOOD.stable,
      trend: 'flat',
    };
  }

  if (!gameState.fanbase.segments) {
    gameState.fanbase.segments = {};
  }

  FAN_SEGMENT_KEYS.forEach((key) => {
    if (!gameState.fanbase.segments[key]) {
      gameState.fanbase.segments[key] = createFallbackSegment(key);
    }
  });

  return gameState.fanbase;
}

/**
 * 收集本週市場壓力。
 *
 * 來源：
 * - singles.currentProject
 * - goods.activeProjects
 * - schedules.upcomingLives / pendingJobs
 * - global campaign saturation
 */
export function collectWeeklyMarketPressure(gameState) {
  const goodsProjects = Array.isArray(gameState?.goods?.activeProjects) ? gameState.goods.activeProjects : [];
  const currentSingle = gameState?.singles?.currentProject || null;
  const lives = Array.isArray(gameState?.schedules?.upcomingLives) ? gameState.schedules.upcomingLives : [];
  const jobs = Array.isArray(gameState?.schedules?.pendingJobs) ? gameState.schedules.pendingJobs : [];
  const campaignSaturation = num(gameState?.global?.campaignSaturation, 0);

  const goodsPressure = sumProjectPressure(goodsProjects, 'goods');
  const singlePressure = currentSingle ? estimateSinglePressure(currentSingle) : 0;
  const livePressure = estimateLivePressure(lives);
  const mediaPressure = estimateJobPressure(jobs);

  // extractionPressure 代表飯包承受壓力
  const extractionPressure = round2(
    goodsPressure * 0.42 +
      singlePressure * 0.28 +
      livePressure * 0.18 +
      mediaPressure * 0.12 +
      campaignSaturation * 0.24
  );

  // trustDamage 代表「飯會唔會覺得營運太貪／太亂／太煩」
  const trustDamage = round2(
    estimateLowQualityPenalty(goodsProjects) +
      estimateSingleFairnessPenalty(currentSingle) +
      estimateEventOverloadPenalty(lives, jobs) +
      clamp(campaignSaturation - 50, 0, 100) * 0.12
  );

  return {
    goodsPressure,
    singlePressure,
    livePressure,
    mediaPressure,
    extractionPressure: clamp(extractionPressure, 0, 100),
    trustDamage: clamp(trustDamage, 0, 100),
  };
}

/**
 * 評估全隊對不同 segment 的拉新 / 留存影響。
 */
export function evaluateMemberFanPull(gameState) {
  const members = listMembers(gameState);
  const bySegment = createZeroedSegmentMap();
  const topPullers = [];

  members.forEach((member) => {
    const pull = calculateMemberPullProfile(member);

    FAN_SEGMENT_KEYS.forEach((key) => {
      bySegment[key] += pull.bySegment[key];
    });

    topPullers.push({
      memberId: member.id,
      memberName: member.profile?.name_ja || '',
      totalPull: pull.totalPull,
      bySegment: pull.bySegment,
    });
  });

  const sortedTop = topPullers.sort((a, b) => b.totalPull - a.totalPull).slice(0, 8);

  return {
    bySegment: normalizePullMap(bySegment),
    topPullers: sortedTop,
    summary: {
      strongestSegment: findMaxKey(bySegment),
      weakestSegment: findMinKey(bySegment),
      avgPull: round2(average(Object.values(bySegment))),
    },
  };
}

/**
 * 單一成員的 fan pull。
 *
 * 這裡 deliberately 分 segment：
 * - veteran / theater 看 consistency / theatre utility / professionalism
 * - sns / newFans 看 popularity / sns skill / visual / fan service
 * - kamiOshi 看 fan service / talk / retention 向
 * - overseas 看 visual / sns / mediaHeat
 */
export function calculateMemberPullProfile(member) {
  const a = member.attributes || {};
  const market = member.market || {};
  const fame = num(market.fame, 0);
  const mediaHeat = num(market.mediaHeat, 0);
  const morale = num(member?.status?.morale, 80);

  const popularity = num(a.popularity, 10);
  const fanService = num(a.fan_service || a.fanService, 10);
  const snsSkill = num(a.sns_skill || a.snsSkill, 10);
  const talk = num(a.talk, 10);
  const varietySense = num(a.variety_sense || a.varietySense, 10);
  const commercialValue = num(a.commercial_value || a.commercialValue, 10);
  const visual = num(a.visual_marketability || a.visualMarketability, 10);
  const consistency = num(a.consistency, 10);
  const professionalism = num(a.professionalism, 10);
  const theatreUtility = num(a.theatre_utility || a.theatreUtility, 10);
  const stagePresence = num(a.stage_presence || a.stagePresence, 10);

  const moraleMod = 0.82 + morale / 200;

  const bySegment = {
    veteran: round2((consistency * 0.34 + professionalism * 0.3 + theatreUtility * 0.2 + talk * 0.1) * moraleMod),
    newFans: round2((popularity * 0.28 + visual * 0.22 + fanService * 0.18 + fame * 0.12 + snsSkill * 0.1) * moraleMod),
    theater: round2((theatreUtility * 0.4 + consistency * 0.24 + stagePresence * 0.18 + professionalism * 0.1) * moraleMod),
    sns: round2((snsSkill * 0.34 + popularity * 0.24 + visual * 0.18 + fanService * 0.12 + mediaHeat * 0.08) * moraleMod),
    kamiOshi: round2((fanService * 0.34 + talk * 0.22 + consistency * 0.14 + stagePresence * 0.12 + popularity * 0.08) * moraleMod),
    dd: round2((popularity * 0.24 + varietySense * 0.18 + fanService * 0.18 + stagePresence * 0.12 + visual * 0.12) * moraleMod),
    overseas: round2((snsSkill * 0.22 + visual * 0.22 + commercialValue * 0.18 + fame * 0.14 + mediaHeat * 0.08) * moraleMod),
    female: round2((visual * 0.24 + talk * 0.18 + stagePresence * 0.16 + consistency * 0.14 + fanService * 0.12) * moraleMod),
  };

  const totalPull = round2(average(Object.values(bySegment)));

  return {
    bySegment,
    totalPull,
  };
}

/**
 * 依本週壓力與成員拉力，改變各 segment。
 */
export function applyWeeklySegmentChanges(gameState, weeklyPressure, memberPull) {
  const segments = gameState.fanbase.segments;
  const churnRiskSegments = [];

  FAN_SEGMENT_KEYS.forEach((key) => {
    const segment = segments[key];
    const pull = num(memberPull.bySegment[key], 0);

    const walletRecovery = getSegmentWalletRecovery(key, segment, gameState);
    const walletSpend = getSegmentWalletSpend(key, weeklyPressure, segment);
    const trustShift = getSegmentTrustShift(key, weeklyPressure, pull, segment, gameState);
    const retentionShift = getSegmentRetentionShift(key, weeklyPressure, pull, segment);
    const sizeShift = getSegmentSizeShift(key, weeklyPressure, pull, segment);

    segment.wallet = clamp(segment.wallet + walletRecovery - walletSpend, 0, 200);
    segment.trust = clamp(segment.trust + trustShift, 0, 100);
    segment.retention = clamp(segment.retention + retentionShift, 0, 100);
    segment.size = Math.max(0, Math.round(segment.size + sizeShift));

    if (segment.retention <= 45 || segment.trust <= 45 || segment.wallet <= 18) {
      churnRiskSegments.push(key);
    }
  });

  const values = FAN_SEGMENT_KEYS.map((key) => segments[key]);

  return {
    totalFanSize: values.reduce((sum, segment) => sum + num(segment.size), 0),
    avgWallet: average(values.map((segment) => num(segment.wallet))),
    avgTrust: average(values.map((segment) => num(segment.trust))),
    avgRetention: average(values.map((segment) => num(segment.retention))),
    churnRiskSegments,
  };
}

/**
 * 全域 fanbase settlement。
 */
export function applyGlobalFanbaseSettlement(gameState, segmentChanges, weeklyPressure, memberPull) {
  const avgWallet = segmentChanges.avgWallet;
  const avgTrust = segmentChanges.avgTrust;
  const avgRetention = segmentChanges.avgRetention;
  const strongestSegment = memberPull.summary.strongestSegment;

  const fanTrustChange = round2(
    (avgTrust - num(gameState.global.fanTrust, 50)) * 0.08 - weeklyPressure.trustDamage * 0.04
  );

  const goodwillChange = round2(
    (avgRetention - 60) * 0.06 + (memberPull.summary.avgPull - 10) * 0.18 - weeklyPressure.trustDamage * 0.03
  );

  const walletIndexChange = round2(
    (avgWallet - num(gameState.global.fanWalletIndex, 100)) * 0.06
  );

  const reputationChange = round2(
    (memberPull.summary.avgPull - 10) * 0.16 + (avgTrust - 60) * 0.05 - weeklyPressure.trustDamage * 0.04
  );

  const boardTrustChange = round2(
    reputationChange * 0.45 + fanTrustChange * 0.35 + (segmentChanges.totalFanSize >= 10000 ? 1.2 : 0)
  );

  gameState.global.fanTrust = clamp(gameState.global.fanTrust + fanTrustChange, 0, resolveFanTrustCap(gameState));
  gameState.global.goodwill = clamp(gameState.global.goodwill + goodwillChange, 0, 100);
  gameState.global.fanWalletIndex = clamp(gameState.global.fanWalletIndex + walletIndexChange, 0, 200);
  gameState.global.reputation = clamp(gameState.global.reputation + reputationChange, 0, 100);
  gameState.global.boardTrust = clamp(gameState.global.boardTrust + boardTrustChange, 0, 100);

  // 市場偏熱 / 偏冷後的自然回落
  if (weeklyPressure.extractionPressure >= 62) {
    gameState.global.campaignSaturation = clamp(gameState.global.campaignSaturation + 5, 0, 100);
  } else {
    gameState.global.campaignSaturation = clamp(gameState.global.campaignSaturation - 3, 0, 100);
  }

  gameState.fanbase.lastStrongestSegment = strongestSegment;

  return {
    fanTrustChange,
    goodwillChange,
    walletIndexChange,
    reputationChange,
    boardTrustChange,
  };
}

/**
 * 市場 mood。
 */
export function evaluateMarketMood(gameState, weeklyPressure, segmentChanges) {
  const trust = num(gameState?.global?.fanTrust, 50);
  const goodwill = num(gameState?.global?.goodwill, 50);
  const saturation = num(gameState?.global?.campaignSaturation, 0);
  const avgWallet = num(segmentChanges?.avgWallet, 100);

  const value = trust * 0.34 + goodwill * 0.24 + avgWallet * 0.16 - saturation * 0.18 - weeklyPressure.trustDamage * 0.1;

  if (value >= 72) return { value: MARKET_MOOD.booming, trend: 'up' };
  if (value >= 60) return { value: MARKET_MOOD.warm, trend: 'up' };
  if (value >= 45) return { value: MARKET_MOOD.stable, trend: 'flat' };
  if (value >= 32) return { value: MARKET_MOOD.tense, trend: 'down' };
  return { value: MARKET_MOOD.cynical, trend: 'down' };
}

/**
 * 事件驅動 API：single / goods / live / crisis 完成後可以直接調。
 */
export function applyFanEventImpact(gameState, payload = {}) {
  ensureFanbaseState(gameState);

  const {
    trust = 0,
    goodwill = 0,
    wallet = 0,
    saturation = 0,
    reputation = 0,
    boardTrust = 0,
    segmentTrust = {},
    segmentWallet = {},
    segmentRetention = {},
    segmentSize = {},
  } = payload;

  gameState.global.fanTrust = clamp(num(gameState.global.fanTrust) + num(trust), 0, resolveFanTrustCap(gameState));
  gameState.global.goodwill = clamp(num(gameState.global.goodwill) + num(goodwill), 0, 100);
  gameState.global.fanWalletIndex = clamp(num(gameState.global.fanWalletIndex) + num(wallet), 0, 200);
  gameState.global.campaignSaturation = clamp(num(gameState.global.campaignSaturation) + num(saturation), 0, 100);
  gameState.global.reputation = clamp(num(gameState.global.reputation) + num(reputation), 0, 100);
  gameState.global.boardTrust = clamp(num(gameState.global.boardTrust) + num(boardTrust), 0, 100);

  FAN_SEGMENT_KEYS.forEach((key) => {
    const segment = gameState.fanbase.segments[key];
    if (!segment) return;

    segment.trust = clamp(num(segment.trust) + num(segmentTrust[key]), 0, 100);
    segment.wallet = clamp(num(segment.wallet) + num(segmentWallet[key]), 0, 200);
    segment.retention = clamp(num(segment.retention) + num(segmentRetention[key]), 0, 100);
    segment.size = Math.max(0, Math.round(num(segment.size) + num(segmentSize[key])));
  });

  return gameState;
}

/**
 * Segment helpers
 */
export function getSegmentWalletRecovery(key, segment, gameState) {
  const base = {
    veteran: 6,
    newFans: 8,
    theater: 6,
    sns: 9,
    kamiOshi: 5,
    dd: 7,
    overseas: 6,
    female: 7,
  }[key] ?? 6;

  const globalGoodwill = num(gameState?.global?.goodwill, 60);
  return round2(base + (globalGoodwill - 50) * 0.03 + num(segment.growthBias, 1) * 0.5);
}

export function getSegmentWalletSpend(key, weeklyPressure, segment) {
  const affinity = {
    veteran: 0.95,
    newFans: 0.7,
    theater: 0.9,
    sns: 0.78,
    kamiOshi: 1.15,
    dd: 0.88,
    overseas: 0.98,
    female: 0.8,
  }[key] ?? 1;

  const base = weeklyPressure.extractionPressure * 0.16 * affinity;
  const lowWalletPenalty = num(segment.wallet) <= 25 ? 0.72 : 1;
  return round2(base * lowWalletPenalty);
}

export function getSegmentTrustShift(key, weeklyPressure, pull, segment, gameState) {
  const tolerance = {
    veteran: 1.15,
    newFans: 0.78,
    theater: 1.08,
    sns: 0.72,
    kamiOshi: 1.12,
    dd: 0.82,
    overseas: 0.76,
    female: 0.85,
  }[key] ?? 1;

  const trustBase = (pull - 10) * 0.05;
  const pressurePenalty = weeklyPressure.trustDamage * 0.07 / tolerance;
  const walletAnger = num(segment.wallet) <= 18 ? 1.6 : 0;
  const goodwillSupport = (num(gameState?.global?.goodwill, 60) - 50) * 0.01;

  return round2(trustBase - pressurePenalty - walletAnger + goodwillSupport);
}

export function getSegmentRetentionShift(key, weeklyPressure, pull, segment) {
  const retentionBias = {
    veteran: 0.12,
    newFans: 0.04,
    theater: 0.11,
    sns: 0.02,
    kamiOshi: 0.14,
    dd: 0.05,
    overseas: 0.07,
    female: 0.08,
  }[key] ?? 0.06;

  const support = (pull - 10) * retentionBias;
  const pressurePenalty = weeklyPressure.extractionPressure >= 60 ? 1.8 : weeklyPressure.extractionPressure >= 45 ? 0.8 : 0;
  const lowTrustPenalty = num(segment.trust) <= 45 ? 1.2 : 0;

  return round2(support - pressurePenalty - lowTrustPenalty);
}

export function getSegmentSizeShift(key, weeklyPressure, pull, segment) {
  const growthBias = num(segment.growthBias, 1);
  const trust = num(segment.trust, 50);
  const retention = num(segment.retention, 50);

  let shift = 0;
  shift += (pull - 10) * 2.8 * growthBias;
  shift += (trust - 50) * 0.8;
  shift += (retention - 50) * 0.55;
  shift -= weeklyPressure.trustDamage * 0.75;

  if (weeklyPressure.extractionPressure >= 70) shift -= 10 * growthBias;
  if (num(segment.wallet) <= 15) shift -= 12;

  return round2(shift);
}

/**
 * Project pressure estimators
 */
export function sumProjectPressure(projects = [], kind = 'goods') {
  return round2(projects.reduce((sum, project) => {
    const p = kind === 'goods'
      ? estimateGoodsProjectPressure(project)
      : estimateGenericProjectPressure(project);
    return sum + p;
  }, 0));
}

export function estimateGoodsProjectPressure(project = {}) {
  const skuCount = num(project.skuCount, 1);
  const priceTier = num(project.priceTier, 1);
  const quality = num(project.quality, 50);
  const targetBreadth = num(project.targetBreadth, 1);

  // 質素低的 goods 更傷 trust，但 extraction pressure 還是高
  return round2(skuCount * 4 + priceTier * 3 + targetBreadth * 2 + clamp(60 - quality, 0, 60) * 0.08);
}

export function estimateGenericProjectPressure(project = {}) {
  const scale = num(project.scale, 1);
  const urgency = num(project.urgency, 1);
  return round2(scale * 4 + urgency * 3);
}

export function estimateSinglePressure(single = {}) {
  const handshakeIntensity = num(single.handshakeIntensity, 0);
  const promoIntensity = num(single.promoIntensity, 0);
  const versionCount = num(single.versionCount, 1);
  const fairnessRisk = num(single.fairnessRisk, 0);

  return round2(handshakeIntensity * 0.42 + promoIntensity * 0.28 + versionCount * 4 + fairnessRisk * 0.22);
}

export function estimateLivePressure(lives = []) {
  return round2(lives.reduce((sum, live) => {
    return sum + num(live.scale, 1) * 3 + num(live.ticketPush, 0) * 0.12;
  }, 0));
}

export function estimateJobPressure(jobs = []) {
  return round2(jobs.reduce((sum, job) => {
    return sum + num(job.visibility, 0) * 0.08 + num(job.castSize, 1) * 1.2;
  }, 0));
}

export function estimateLowQualityPenalty(goodsProjects = []) {
  return round2(goodsProjects.reduce((sum, project) => {
    const quality = num(project.quality, 60);
    const deliveryRisk = num(project.deliveryRisk, 0);
    const queueRisk = num(project.queueRisk, 0);
    return sum + clamp(60 - quality, 0, 60) * 0.05 + deliveryRisk * 0.1 + queueRisk * 0.08;
  }, 0));
}

export function estimateSingleFairnessPenalty(single = null) {
  if (!single) return 0;
  return round2(num(single.fairnessRisk, 0) * 0.22 + num(single.centerControversy, 0) * 0.15);
}

export function estimateEventOverloadPenalty(lives = [], jobs = []) {
  const totalCount = lives.length + jobs.length;
  if (totalCount <= 2) return 0;
  return round2((totalCount - 2) * 1.8);
}

/**
 * 工具函數
 */
export function createFallbackSegment(key) {
  return {
    key,
    label: key,
    size: 1000,
    wallet: 80,
    trust: 60,
    retention: 60,
    growthBias: 1,
  };
}

export function createZeroedSegmentMap() {
  return {
    veteran: 0,
    newFans: 0,
    theater: 0,
    sns: 0,
    kamiOshi: 0,
    dd: 0,
    overseas: 0,
    female: 0,
  };
}

export function normalizePullMap(map) {
  const result = {};
  FAN_SEGMENT_KEYS.forEach((key) => {
    result[key] = round2(num(map[key], 0));
  });
  return result;
}

export function findMaxKey(map = {}) {
  return Object.entries(map).reduce((best, current) => current[1] > best[1] ? current : best, ['unknown', -Infinity])[0];
}

export function findMinKey(map = {}) {
  return Object.entries(map).reduce((best, current) => current[1] < best[1] ? current : best, ['unknown', Infinity])[0];
}

function average(list = []) {
  const valid = list.filter((v) => Number.isFinite(Number(v)));
  if (valid.length === 0) return 0;
  return valid.reduce((sum, value) => sum + Number(value), 0) / valid.length;
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value)));
}

function resolveFanTrustCap(gameState) {
  const penalty = clamp(num(gameState?.flags?.recruitGraduation?.permanentFanTrustPenalty, 0), 0, 45);
  return Math.max(0, 100 - penalty);
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

export default {
  FANBASE_ENGINE_VERSION,
  FAN_SEGMENT_KEYS,
  MARKET_MOOD,
  runFanbasePhase,
  ensureFanbaseState,
  collectWeeklyMarketPressure,
  evaluateMemberFanPull,
  calculateMemberPullProfile,
  applyWeeklySegmentChanges,
  applyGlobalFanbaseSettlement,
  evaluateMarketMood,
  applyFanEventImpact,
  getSegmentWalletRecovery,
  getSegmentWalletSpend,
  getSegmentTrustShift,
  getSegmentRetentionShift,
  getSegmentSizeShift,
  sumProjectPressure,
  estimateGoodsProjectPressure,
  estimateGenericProjectPressure,
  estimateSinglePressure,
  estimateLivePressure,
  estimateJobPressure,
  estimateLowQualityPenalty,
  estimateSingleFairnessPenalty,
  estimateEventOverloadPenalty,
  createFallbackSegment,
  createZeroedSegmentMap,
  normalizePullMap,
  findMaxKey,
  findMinKey,
};
