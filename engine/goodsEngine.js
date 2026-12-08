import { getMember, getStaff, listMembers } from '../state/gameState.js';
import { applyFanEventImpact, FAN_SEGMENT_KEYS } from './fanbaseEngine.js';
import { listStaff } from '../state/gameState.js';
import { getWarehouseStorageCostMultiplier } from './facilitiesManagerEngine.js';
import { ensureFinanceState, queueGoodsFinanceSettlement } from './financeEngine.js';

export const GOODS_ENGINE_VERSION = '0.2.0';

export const GOODS_PHASE = Object.freeze({
  concept: 'concept',
  design: 'design',
  production: 'production',
  preorder: 'preorder',
  onSite: 'onSite',
  online: 'online',
  settlement: 'settlement',
  completed: 'completed',
  cancelled: 'cancelled',
});

export const GOODS_PRICE_TIER = Object.freeze({
  budget: { key: 'budget', order: 1, priceMultiplier: 0.82, walletPressure: 0.72, marginRate: 0.26 },
  standard: { key: 'standard', order: 2, priceMultiplier: 1, walletPressure: 1, marginRate: 0.3 },
  premium: { key: 'premium', order: 3, priceMultiplier: 1.28, walletPressure: 1.24, marginRate: 0.34 },
  collector: { key: 'collector', order: 4, priceMultiplier: 1.62, walletPressure: 1.56, marginRate: 0.38 },
  luxury: { key: 'luxury', order: 5, priceMultiplier: 2.08, walletPressure: 1.9, marginRate: 0.42 },
});

const GOODS_TYPE_PROFILE = Object.freeze({
  generic: {
    baseDemand: 0.05,
    basePrice: 1800,
    storageRisk: 1,
    segmentAffinity: baseSegmentAffinity(1),
  },
  photo_set: {
    baseDemand: 0.07,
    basePrice: 1400,
    storageRisk: 0.78,
    segmentAffinity: {
      ...baseSegmentAffinity(1),
      veteran: 1.08,
      theater: 1.06,
      kamiOshi: 1.18,
      overseas: 0.82,
    },
  },
  acrylic: {
    baseDemand: 0.06,
    basePrice: 2200,
    storageRisk: 0.82,
    segmentAffinity: {
      ...baseSegmentAffinity(1),
      sns: 1.08,
      female: 1.06,
      kamiOshi: 1.16,
    },
  },
  apparel: {
    baseDemand: 0.036,
    basePrice: 4200,
    storageRisk: 1.22,
    segmentAffinity: {
      ...baseSegmentAffinity(0.92),
      female: 1.14,
      overseas: 1.06,
      newFans: 0.84,
    },
  },
  premium_box: {
    baseDemand: 0.022,
    basePrice: 7800,
    storageRisk: 1.28,
    segmentAffinity: {
      ...baseSegmentAffinity(0.88),
      veteran: 1.12,
      theater: 1.04,
      kamiOshi: 1.24,
      newFans: 0.62,
    },
  },
});

export function runGoodsPhase(gameState, context = {}, report = {}) {
  ensureGoodsState(gameState);
  ensureFinanceState(gameState);
  if (!Array.isArray(report.warnings)) report.warnings = [];
  if (!report.stats || typeof report.stats !== 'object') report.stats = {};

  const delta = createGoodsDelta();
  const ingested = ingestScheduledGoodsProjects(gameState);
  const carry = settleCarryInventory(gameState, context);
  mergeDelta(delta, carry.delta);

  const outcomes = [];
  const nextProjects = [];

  gameState.goods.activeProjects.forEach((entry) => {
    const project = normalizeGoodsProject(entry, gameState);
    const outcome = advanceGoodsProject(gameState, project, context);
    outcomes.push(outcome);
    mergeDelta(delta, outcome.delta);

    if (project.phase !== GOODS_PHASE.completed && project.phase !== GOODS_PHASE.cancelled) {
      nextProjects.push(project);
    }

    if (Array.isArray(report.warnings)) {
      outcome.warnings.forEach((warning) => {
        if (!report.warnings.includes(warning)) report.warnings.push(warning);
      });
    }
  });

  gameState.goods.activeProjects = nextProjects;
  pruneGoodsState(gameState);

  report.stats = {
    ...(report.stats || {}),
    ingestedProjects: ingested.length,
    processedProjects: outcomes.length,
    completedProjects: delta.goodsProjectsCompleted,
    soldUnits: outcomes.reduce((sum, item) => sum + num(item.soldUnits), 0) + num(carry.clearedUnits),
    revenueBooked: round2(outcomes.reduce((sum, item) => sum + num(item.revenueBooked), 0) + num(carry.revenueBooked)),
    costsBooked: round2(outcomes.reduce((sum, item) => sum + num(item.costsBooked), 0) + num(carry.costsBooked)),
    financeEntriesQueued: outcomes.reduce((sum, item) => sum + num(item.financeEntriesQueued), 0) + num(carry.financeEntriesQueued),
    inventoryEntries: gameState.goods.inventory.length,
    pendingFinanceEntries: Array.isArray(gameState.finance?.pending) ? gameState.finance.pending.length : 0,
    avgDesignQuality: round2(average(outcomes.map((item) => num(item.designQuality, 0)))),
    qualitySamples: outcomes.filter((item) => item && item.designQuality != null).length,
  };

  return { ingested, carry, outcomes, delta };
}

export function ensureGoodsState(gameState) {
  if (!gameState.goods) gameState.goods = {};
  if (!Array.isArray(gameState.goods.activeProjects)) gameState.goods.activeProjects = [];
  if (!Array.isArray(gameState.goods.inventory)) gameState.goods.inventory = [];
  if (!Array.isArray(gameState.goods.salesLogs)) gameState.goods.salesLogs = [];
  if (!gameState.schedules) gameState.schedules = {};
  if (!Array.isArray(gameState.schedules.goodsProjects)) gameState.schedules.goodsProjects = [];
  return gameState.goods;
}

export function ingestScheduledGoodsProjects(gameState) {
  const ingested = [];
  const remaining = [];

  gameState.schedules.goodsProjects.forEach((project) => {
    if (!project || project.active === false || project.cancelled) return;

    if (project.status === 'queued' || project.status == null) {
      const normalized = normalizeGoodsProject(project, gameState);
      normalized.status = 'active';
      normalized.active = true;
      normalized.cancelled = false;
      gameState.goods.activeProjects.push(normalized);
      ingested.push(normalized);
      return;
    }

    remaining.push(project);
  });

  gameState.schedules.goodsProjects = remaining;
  return ingested;
}

export function normalizeGoodsProject(raw = {}, gameState = null) {
  const project = {
    id: String(raw.id || createId('goods')),
    title: String(raw.title || raw.name || 'Untitled Goods Project').trim(),
    status: normalizeGoodsProjectStatus(raw.status),
    active: raw.active !== false,
    cancelled: Boolean(raw.cancelled),
    type: normalizeGoodsType(raw.type),
    phase: normalizeGoodsPhase(raw.phase),
    featuredMemberIds: normalizeIds(raw.featuredMemberIds || raw.memberIds || raw.members),
    ownerStaffId: raw.ownerStaffId || raw.staffId || null,
    designQuality: clamp(num(raw.designQuality, 0), 0, 100),
    priceTier: normalizePriceTier(raw.priceTier),
    skuCount: clamp(Math.round(num(raw.skuCount, 3)), 1, 12),
    targetBreadth: clamp(Math.round(num(raw.targetBreadth, 2)), 1, 5),
    hype: clamp(num(raw.hype, 50), 0, 100),
    deliveryRisk: clamp(num(raw.deliveryRisk, 12), 0, 100),
    queueRisk: clamp(num(raw.queueRisk, 10), 0, 100),
    onlineRisk: clamp(num(raw.onlineRisk, raw.onlineFulfillmentRisk, 8), 0, 100),
    scandalRisk: clamp(num(raw.scandalRisk, 6), 0, 100),
    channels: {
      preorder: raw.channels?.preorder !== false,
      onSite: raw.channels?.onSite !== false,
      online: raw.channels?.online !== false,
    },
    inventory: {
      plannedUnits: Math.max(0, Math.round(num(raw.inventory?.plannedUnits, raw.plannedUnits, 0))),
      producedUnits: Math.max(0, Math.round(num(raw.inventory?.producedUnits, raw.producedUnits, 0))),
      soldUnits: Math.max(0, Math.round(num(raw.inventory?.soldUnits, raw.soldUnits, 0))),
      remainingUnits: Math.max(0, Math.round(num(raw.inventory?.remainingUnits, raw.remainingUnits, 0))),
      unitCost: roundMoney(num(raw.inventory?.unitCost, raw.unitCost, 0)),
    },
    metrics: {
      totalRevenue: round2(num(raw.metrics?.totalRevenue, raw.totalRevenue, 0)),
      totalCost: round2(num(raw.metrics?.totalCost, raw.totalCost, 0)),
      totalSoldUnits: Math.max(0, Math.round(num(raw.metrics?.totalSoldUnits, raw.totalSoldUnits, 0))),
    },
    finance: {
      bookedCost: round2(num(raw.finance?.bookedCost, 0)),
      bookedRevenue: round2(num(raw.finance?.bookedRevenue, 0)),
      netBooked: round2(num(raw.finance?.netBooked, raw.finance?.netChange, 0)),
      pendingEntryIds: normalizeIds(raw.finance?.pendingEntryIds),
      bookedPhases: normalizeIds(raw.finance?.bookedPhases),
      lastQueuedTick: raw.finance?.lastQueuedTick ?? null,
    },
    phaseHistory: Array.isArray(raw.phaseHistory) ? raw.phaseHistory.map(clonePlainObject) : [],
    weeksActive: Math.max(0, Math.round(num(raw.weeksActive, 0))),
    phaseWeeks: Math.max(0, Math.round(num(raw.phaseWeeks, 0))),
    createdAt: raw.createdAt || new Date().toISOString(),
  };

  if (project.designQuality <= 0 && gameState) {
    project.designQuality = calculateGoodsDesignQuality(project, gameState);
  }

  return project;
}

export function advanceGoodsProject(gameState, project, context = {}) {
  const phaseBefore = project.phase;
  let outcome = emptyOutcome(project.phase);

  switch (project.phase) {
    case GOODS_PHASE.concept:
      outcome = runConceptWeek(gameState, project);
      break;
    case GOODS_PHASE.design:
      outcome = runDesignWeek(gameState, project, context);
      break;
    case GOODS_PHASE.production:
      outcome = runProductionWeek(gameState, project);
      break;
    case GOODS_PHASE.preorder:
      outcome = runSalesWeek(gameState, project, context, 'preorder');
      break;
    case GOODS_PHASE.onSite:
      outcome = runSalesWeek(gameState, project, context, 'onSite');
      break;
    case GOODS_PHASE.online:
      outcome = runSalesWeek(gameState, project, context, 'online');
      break;
    case GOODS_PHASE.settlement:
      outcome = runSettlementWeek(gameState, project);
      break;
    default:
      break;
  }

  const delta = applyOutcome(gameState, project, phaseBefore, outcome, context);
  project.phaseHistory.push({ phase: phaseBefore, completedAt: new Date().toISOString() });
  project.phase = outcome.nextPhase;
  project.phaseWeeks = 0;
  project.weeksActive += 1;
  project.status = deriveGoodsProjectStatus(project.phase);
  project.active = project.status === 'active';
  project.cancelled = project.status === 'cancelled';

  return {
    projectId: project.id,
    title: project.title,
    phaseBefore,
    phaseAfter: project.phase,
    designQuality: round2(project.designQuality),
    soldUnits: outcome.soldUnits,
    revenueBooked: outcome.finance.revenueBooked,
    costsBooked: outcome.finance.costBooked,
    financeEntriesQueued: num(delta.financeEntriesQueued),
    warnings: outcome.warnings,
    delta,
  };
}

export function calculateGoodsDesignQuality(project, gameState) {
  const members = getFeaturedMembers(gameState, project);
  const owner = project.ownerStaffId ? getStaff(gameState, project.ownerStaffId) : null;
  const sample = members.length > 0 ? members : listMembers(gameState).slice(0, 8);

  const memberScore = average(sample.map((member) => {
    const attrs = member.attributes || {};
    return average([
      num(attrs.commercial_value || attrs.commercialValue, 10),
      num(attrs.visual_marketability || attrs.visualMarketability, 10),
      num(attrs.popularity, 10),
      num(attrs.fan_service || attrs.fanService, 10),
      num(member.market?.merchPower, 0) / 4,
    ]);
  }));

  const staffScore = owner
    ? average([num(owner.stats?.efficiency, 10), num(owner.stats?.brandingBoost, 0) + 10])
    : 10;
  const supportTeamScore = calculateGoodsSupportTeamScore(gameState, owner?.id);

  return round2(clamp(
    38 +
    memberScore * 2.2 +
    staffScore * 1.18 +
    supportTeamScore * 0.82 +
    num(project.hype, 50) * 0.08 -
    Math.max(0, num(project.skuCount, 3) - 5) * 2.2 -
    Math.max(0, num(project.targetBreadth, 2) - 3) * 2.4,
    20,
    99
  ));
}

function calculateGoodsSupportTeamScore(gameState, ownerStaffId = '') {
  const staff = listStaff(gameState).filter((member) => clean(member?.id) !== clean(ownerStaffId));
  if (!staff.length) return 0;

  const scored = staff
    .map((member) => {
      const role = `${clean(member?.profile?.role)} ${clean(member?.profile?.specialty)}`.toLowerCase();
      const efficiency = num(member?.stats?.efficiency, 10);
      const brandingBoost = num(member?.stats?.brandingBoost, 0);
      const costControl = num(member?.stats?.costControl, 0);

      if (
        role.includes('creative') ||
        role.includes('photo') ||
        role.includes('brand') ||
        role.includes('pr') ||
        role.includes('media')
      ) {
        return efficiency * 0.78 + brandingBoost * 0.96 + costControl * 0.12;
      }
      return efficiency * 0.16 + brandingBoost * 0.18;
    })
    .sort((left, right) => right - left)
    .slice(0, 3);

  return round2(average(scored));
}

export function calculateGoodsDemand(project, gameState, channel = 'all') {
  const type = GOODS_TYPE_PROFILE[project.type] || GOODS_TYPE_PROFILE.generic;
  const priceTier = GOODS_PRICE_TIER[project.priceTier] || GOODS_PRICE_TIER.standard;
  const memberFit = calculateGoodsMemberFit(project, gameState);
  const sameTypeFatigue = calculateSameTypeFatigue(project, gameState);

  const fanTrust = clamp(num(gameState?.global?.fanTrust, 60), 0, 100);
  const walletIndex = clamp(num(gameState?.global?.fanWalletIndex, 100), 0, 200);
  const channelMultiplier =
    channel === 'preorder' ? 0.34 :
    channel === 'onSite' ? ((gameState?.schedules?.upcomingLives?.length || 0) > 0 ? 0.4 : 0.22) :
    channel === 'online' ? 0.3 :
    0.98;

  const designFactor = 0.52 + clamp(num(project.designQuality, 60), 0, 100) / 100 * 0.92;
  const trustFactor = 0.55 + fanTrust / 100 * 0.8;
  const walletFactor = 0.48 + walletIndex / 200 * 0.96;
  const hypeFactor = 0.68 + clamp(num(project.hype, 50), 0, 100) / 100 * 0.82;
  const breadthFactor = 0.72 + clamp(num(project.targetBreadth, 2), 1, 5) * 0.14;
  const skuFactor = 0.88 + Math.min(5, num(project.skuCount, 3)) * 0.08;
  const pricePenalty = Math.max(0.42, 1 - (priceTier.walletPressure - 1) * 0.16);
  const fatiguePenalty = Math.max(0.35, 1 - sameTypeFatigue / 100);
  const cannibalization = Math.max(0, num(project.skuCount, 3) - 5) * 0.08;

  let totalDemandUnits = 0;
  FAN_SEGMENT_KEYS.forEach((key) => {
    const segment = gameState?.fanbase?.segments?.[key];
    if (!segment) return;

    const affinity = num(type.segmentAffinity[key], 1);
    const segmentWallet = 0.42 + clamp(num(segment.wallet, 80), 0, 200) / 200 * 1.04;
    const segmentTrust = 0.45 + clamp(num(segment.trust, 60), 0, 100) / 100 * 0.78;
    const retention = 0.52 + clamp(num(segment.retention, 60), 0, 100) / 100 * 0.64;

    const rawDemand =
      num(segment.size, 0) *
      type.baseDemand *
      affinity *
      designFactor *
      trustFactor *
      walletFactor *
      segmentWallet *
      segmentTrust *
      retention *
      memberFit *
      hypeFactor *
      breadthFactor *
      skuFactor *
      channelMultiplier *
      pricePenalty *
      fatiguePenalty;

    totalDemandUnits += Math.max(0, Math.round(rawDemand - rawDemand * cannibalization));
  });

  return {
    totalDemandUnits: Math.max(0, Math.round(totalDemandUnits)),
    extractionScore: round2(clamp(
      num(project.skuCount, 3) * 7 +
      num(project.targetBreadth, 2) * 8 +
      priceTier.walletPressure * 24 +
      sameTypeFatigue * 0.4,
      0,
      100
    )),
    backlashScore: round2(clamp(
      Math.max(0, 58 - num(project.designQuality, 60)) * 0.7 +
      Math.max(0, priceTier.order - 2) * 10 +
      Math.max(0, num(project.skuCount, 3) - 5) * 5 +
      sameTypeFatigue * 0.25,
      0,
      100
    )),
  };
}

export function calculateGoodsMemberFit(project, gameState) {
  const members = getFeaturedMembers(gameState, project);
  if (members.length === 0) return 0.88;

  const score = average(members.map((member) => {
    const attrs = member.attributes || {};
    return average([
      num(attrs.popularity, 10),
      num(attrs.commercial_value || attrs.commercialValue, 10),
      num(attrs.fan_service || attrs.fanService, 10),
      num(attrs.visual_marketability || attrs.visualMarketability, 10),
      num(member.market?.merchPower, 0) / 4,
      num(member.market?.fame, 0) / 5,
    ]);
  }));

  const diversityBonus = members.length >= 6 ? 0.08 : members.length >= 3 ? 0.04 : 0;
  return round2(clamp(0.7 + score / 28 + diversityBonus, 0.7, 1.35));
}

export function calculateSameTypeFatigue(project, gameState) {
  const activeSameType = (gameState?.goods?.activeProjects || []).filter((entry) => {
    return entry && entry.id !== project.id && normalizeGoodsType(entry.type) === project.type;
  }).length;

  const recentSameType = (gameState?.goods?.salesLogs || []).filter((log) => {
    return log && normalizeGoodsType(log.type || log.goodsType) === project.type &&
      num(gameState?.meta?.tick) - num(log.tick) <= 6;
  }).length;

  const staleInventory = (gameState?.goods?.inventory || []).filter((entry) => {
    return entry && normalizeGoodsType(entry.type) === project.type && num(entry.remainingUnits) > 0;
  }).length;

  return round2(activeSameType * 8 + recentSameType * 5 + staleInventory * 3 + Math.max(0, project.skuCount - 5) * 2);
}

export function estimateGoodsConceptCost(project) {
  return roundMoney(36000 + project.skuCount * 12000 + project.targetBreadth * 8000);
}

export function estimateGoodsDesignCost(project) {
  return roundMoney(62000 + project.skuCount * 22000 + project.targetBreadth * 14000);
}

function runConceptWeek(gameState, project) {
  const costBooked = estimateGoodsConceptCost(project);
  const budgetStress = estimateBudgetStress(gameState, costBooked);

  project.designQuality = clamp(project.designQuality || calculateGoodsDesignQuality(project, gameState) + budgetStress.qualityPenalty, 20, 99);
  project.hype = clamp(project.hype + 4 + Math.max(0, project.targetBreadth - 2), 0, 100);

  return {
    nextPhase: GOODS_PHASE.design,
    soldUnits: 0,
    warnings: budgetStress.shortfallRate > 0 ? ['Concept budget is under pressure. Finance settlement may block later.'] : [],
    issueFlags: budgetStress.shortfallRate > 0 ? ['budget_pressure'] : [],
    fanImpact: null,
    memberImpact: null,
    finance: {
      costBooked,
      revenueBooked: 0,
      netChange: -costBooked,
      metadata: {
        title: project.title,
        phase: GOODS_PHASE.concept,
        budgetStress: round2(budgetStress.shortfallRate),
      },
    },
  };
}

function runDesignWeek(gameState, project, context) {
  const costBooked = estimateGoodsDesignCost(project);
  const budgetStress = estimateBudgetStress(gameState, costBooked);
  project.designQuality = clamp(calculateGoodsDesignQuality(project, gameState) + budgetStress.qualityPenalty, 15, 99);

  const warnings = [];
  const issueFlags = [];
  let fanImpact = null;

  const scandalChance = clamp(project.scandalRisk / 100, 0, 1) * 0.16 + clamp((52 - project.designQuality) / 100, 0, 0.32);
  if (rollIssue(context, project, scandalChance, 'design_scandal')) {
    warnings.push('Design controversy triggered backlash.');
    issueFlags.push('photoshop_scandal');
    fanImpact = {
      trust: -2.8,
      goodwill: -1.6,
      reputation: -3.4,
      boardTrust: -1.2,
      segmentTrust: { veteran: -2.2, sns: -3.4, female: -2.6 },
      segmentRetention: { sns: -1.2 },
    };
  }
  if (budgetStress.shortfallRate > 0) {
    warnings.push('Design budget is under pressure. Quality ceiling dropped.');
    issueFlags.push('budget_pressure');
  }

  return {
    nextPhase: GOODS_PHASE.production,
    soldUnits: 0,
    warnings,
    issueFlags,
    fanImpact,
    memberImpact: null,
    finance: {
      costBooked,
      revenueBooked: 0,
      netChange: -costBooked,
      metadata: {
        title: project.title,
        phase: GOODS_PHASE.design,
        budgetStress: round2(budgetStress.shortfallRate),
      },
    },
  };
}

export function estimateGoodsProduction(gameState, project) {
  const projection = calculateGoodsDemand(project, gameState, 'all');
  const plannedUnits = Math.max(80, Math.round(projection.totalDemandUnits * (project.channels.preorder && project.channels.onSite && project.channels.online ? 1.14 : 1.06)));
  const unitPrice = calculateUnitPrice(project);
  const unitCost = roundMoney(unitPrice * ((GOODS_PRICE_TIER[project.priceTier] || GOODS_PRICE_TIER.standard).marginRate + 0.04));
  const costBooked = roundMoney(plannedUnits * unitCost + 46000 + project.skuCount * 16000);
  return { plannedUnits, unitCost, costBooked };
}

function runProductionWeek(gameState, project) {
  const { plannedUnits, unitCost, costBooked } = estimateGoodsProduction(gameState, project);
  const budgetStress = estimateBudgetStress(gameState, costBooked);
  const producedUnits = Math.max(0, Math.round(plannedUnits * Math.max(0.35, 1 - budgetStress.shortfallRate * 0.65)));

  project.inventory.plannedUnits = plannedUnits;
  project.inventory.producedUnits += producedUnits;
  project.inventory.remainingUnits += producedUnits;
  project.inventory.unitCost = unitCost;

  return {
    nextPhase: project.channels.preorder ? GOODS_PHASE.preorder : project.channels.onSite ? GOODS_PHASE.onSite : project.channels.online ? GOODS_PHASE.online : GOODS_PHASE.settlement,
    soldUnits: 0,
    warnings: budgetStress.shortfallRate > 0 ? ['Production volume is exposed to cash pressure.'] : [],
    issueFlags: budgetStress.shortfallRate > 0 ? ['budget_pressure'] : [],
    fanImpact: null,
    memberImpact: null,
    finance: {
      costBooked,
      revenueBooked: 0,
      netChange: -costBooked,
      metadata: {
        title: project.title,
        phase: GOODS_PHASE.production,
        plannedUnits,
        producedUnits,
        unitCost,
      },
    },
  };
}

function runSalesWeek(gameState, project, context, channel) {
  const demand = calculateGoodsDemand(project, gameState, channel);
  const availableUnits = Math.max(0, Math.round(project.inventory.remainingUnits));
  const soldUnits = Math.min(availableUnits, Math.round(demand.totalDemandUnits));
  const price = calculateUnitPrice(project) * (channel === 'preorder' ? 0.94 : channel === 'online' ? 0.92 : 1);
  const revenueBooked = roundMoney(soldUnits * price);
  const costBooked = roundMoney((channel === 'onSite' ? 26000 : channel === 'online' ? 22000 : 18000) + soldUnits * (project.inventory.unitCost || roundMoney(price * 0.28)) * 0.12);

  project.inventory.soldUnits += soldUnits;
  project.inventory.remainingUnits = Math.max(0, project.inventory.remainingUnits - soldUnits);
  project.metrics.totalRevenue = round2(project.metrics.totalRevenue + revenueBooked);
  project.metrics.totalCost = round2(project.metrics.totalCost + costBooked);
  project.metrics.totalSoldUnits += soldUnits;

  const issue = evaluateSalesIssue(project, context, channel, soldUnits);
  const fanImpact = buildSalesFanImpact(project, demand, soldUnits, issue, channel);
  const memberImpact = buildSalesMemberImpact(project, demand, soldUnits, issue, channel);

  writeSalesLog(gameState, {
    logId: createId('goodslog'),
    type: project.type,
    goodsType: project.type,
    projectId: project.id,
    title: project.title,
    channel,
    soldUnits,
    demandUnits: demand.totalDemandUnits,
    revenueBooked,
    costsBooked: costBooked,
    unitPrice: roundMoney(price),
    remainingUnits: project.inventory.remainingUnits,
    issueFlags: issue.flags,
    tick: num(gameState?.meta?.tick),
    date: gameState?.meta?.date || '',
    createdAt: new Date().toISOString(),
  });

  syncInventory(gameState, project, project.inventory.remainingUnits > 0 ? 'active' : 'soldOut');

  return {
    nextPhase: channel === 'preorder'
      ? (project.channels.onSite ? GOODS_PHASE.onSite : project.channels.online ? GOODS_PHASE.online : GOODS_PHASE.settlement)
      : channel === 'onSite'
        ? (project.channels.online ? GOODS_PHASE.online : GOODS_PHASE.settlement)
        : GOODS_PHASE.settlement,
    soldUnits,
    warnings: [
      ...issue.warnings,
      ...(demand.backlashScore >= 62 ? ['This goods wave is extracting too hard from the fan wallet.'] : []),
      ...(soldUnits >= availableUnits && project.designQuality >= 80 ? ['Goods sold out cleanly with strong quality response.'] : []),
    ],
    issueFlags: issue.flags,
    fanImpact,
    memberImpact,
    finance: {
      costBooked,
      revenueBooked,
      netChange: round2(revenueBooked - costBooked),
      metadata: {
        title: project.title,
        phase: channel,
        soldUnits,
        demandUnits: demand.totalDemandUnits,
        priceTier: project.priceTier,
      },
    },
  };
}

function runSettlementWeek(gameState, project) {
  const remainingUnits = Math.max(0, Math.round(project.inventory.remainingUnits));
  const leftoverRatio = remainingUnits / Math.max(1, project.inventory.producedUnits);
  syncInventory(gameState, project, remainingUnits > 0 ? 'carry' : 'soldOut');

  return {
    nextPhase: GOODS_PHASE.completed,
    soldUnits: 0,
    warnings: remainingUnits > 0 ? [`Settlement left ${remainingUnits} units in inventory.`] : [],
    issueFlags: leftoverRatio >= 0.45 ? ['stale_inventory'] : [],
    fanImpact: remainingUnits === 0
      ? {
          goodwill: project.designQuality >= 74 ? 0.8 : 0.3,
          reputation: project.designQuality >= 74 ? 1 : 0.4,
          boardTrust: project.metrics.totalRevenue > project.metrics.totalCost ? 1 : 0.2,
          segmentTrust: { kamiOshi: 0.8, veteran: 0.5 },
        }
      : {
          goodwill: leftoverRatio >= 0.45 ? -1.2 : -0.3,
          reputation: leftoverRatio >= 0.45 ? -1.4 : -0.4,
          boardTrust: leftoverRatio >= 0.45 ? -2 : -0.5,
          segmentTrust: leftoverRatio >= 0.45 ? { veteran: -1, theater: -0.8 } : {},
        },
    memberImpact: {
      moraleChange: remainingUnits === 0 ? 0.6 : (leftoverRatio >= 0.45 ? -0.8 : 0),
      confidenceChange: remainingUnits === 0 ? 0.4 : 0,
      loyaltyChange: leftoverRatio >= 0.45 ? -0.6 : 0,
      workloadGain: 0.2,
      goodsUsageGain: 0,
      fanPressureGain: leftoverRatio >= 0.45 ? 1.2 : 0.2,
      merchPowerGain: remainingUnits === 0 ? 0.3 : 0,
      salesMomentumGain: remainingUnits === 0 ? 0.4 : -0.3,
    },
    finance: {
      costBooked: 0,
      revenueBooked: 0,
      netChange: 0,
      metadata: {
        title: project.title,
        phase: GOODS_PHASE.settlement,
        remainingUnits,
      },
    },
  };
}

function settleCarryInventory(gameState, context = {}) {
  const delta = createGoodsDelta();
  let costsBooked = 0;
  let revenueBooked = 0;
  let clearedUnits = 0;
  let financeEntriesQueued = 0;
  const warehouseStorageMultiplier = getWarehouseStorageCostMultiplier(gameState);

  gameState.goods.inventory.forEach((entry) => {
    if (!entry || num(entry.remainingUnits) <= 0) return;

    entry.weeksInInventory = num(entry.weeksInInventory) + 1;
    const storageCost = roundMoney(
      num(entry.remainingUnits) * 4.2 * clamp(num(entry.storageRisk, 1), 0.6, 1.6) * warehouseStorageMultiplier
    );
    costsBooked += storageCost;

    const clearanceRate = entry.weeksInInventory >= 12 ? 0.03 : entry.weeksInInventory >= 8 ? 0.05 : entry.weeksInInventory >= 4 ? 0.08 : 0.12;
    const discount = entry.weeksInInventory >= 12 ? 0.62 : entry.weeksInInventory >= 8 ? 0.72 : entry.weeksInInventory >= 4 ? 0.82 : 0.9;
    const soldUnits = Math.min(Math.round(num(entry.remainingUnits)), Math.round(num(entry.remainingUnits) * clearanceRate));

    if (soldUnits > 0) {
      const clearanceRevenue = roundMoney(soldUnits * num(entry.unitPrice) * discount);
      revenueBooked += clearanceRevenue;
      clearedUnits += soldUnits;
      entry.remainingUnits = Math.max(0, num(entry.remainingUnits) - soldUnits);
      entry.soldUnits = num(entry.soldUnits) + soldUnits;

      writeSalesLog(gameState, {
        logId: createId('goodslog'),
        type: entry.type,
        goodsType: entry.type,
        projectId: entry.projectId,
        title: entry.title,
        channel: 'clearance',
        soldUnits,
        demandUnits: soldUnits,
        revenueBooked: clearanceRevenue,
        costsBooked: 0,
        unitPrice: roundMoney(num(entry.unitPrice) * discount),
        remainingUnits: entry.remainingUnits,
        issueFlags: entry.weeksInInventory >= 8 ? ['markdown_clearance'] : [],
        tick: num(gameState?.meta?.tick),
        date: gameState?.meta?.date || '',
        createdAt: new Date().toISOString(),
      });
    }

    const queued = queueGoodsFinanceSettlement(
      gameState,
      { id: entry.projectId, title: entry.title, phase: `carry_t${num(gameState?.meta?.tick)}` },
      {
        phase: `carry_t${num(gameState?.meta?.tick)}`,
        costBooked: storageCost,
        revenueBooked: soldUnits > 0 ? roundMoney(soldUnits * num(entry.unitPrice) * discount) : 0,
        metadata: {
          source: 'carryInventory',
          projectId: entry.projectId,
          weeksInInventory: entry.weeksInInventory,
          soldUnits,
          warehouseStorageMultiplier,
        },
      },
      {
        context,
        phase: `carry_t${num(gameState?.meta?.tick)}`,
        bookedBy: 'goodsEngine',
        dedupeBase: `goods:carry:${entry.projectId}:tick:${num(gameState?.meta?.tick)}`,
      }
    );

    financeEntriesQueued += queued.length;

    if (entry.weeksInInventory >= 10 && num(entry.remainingUnits) > 0) {
      applyFanEventImpact(gameState, { goodwill: -0.12, boardTrust: -0.18 });
      delta.goodwillChange -= 0.12;
      delta.boardTrustChange -= 0.18;
    }
  });

  delta.revenueBooked += round2(revenueBooked);
  delta.costsBooked += round2(costsBooked);
  delta.financeEntriesQueued += financeEntriesQueued;

  return { costsBooked, revenueBooked, clearedUnits, financeEntriesQueued, delta };
}

function applyOutcome(gameState, project, phaseBefore, outcome, context = {}) {
  const delta = createGoodsDelta();

  if (outcome.fanImpact) {
    applyFanEventImpact(gameState, outcome.fanImpact);
    delta.fanTrustChange += num(outcome.fanImpact.trust);
    delta.goodwillChange += num(outcome.fanImpact.goodwill);
    delta.walletIndexChange += num(outcome.fanImpact.wallet);
    delta.reputationChange += num(outcome.fanImpact.reputation);
    delta.boardTrustChange += num(outcome.fanImpact.boardTrust);
  }

  if (outcome.memberImpact) {
    const memberDelta = applyMemberImpact(gameState, project, outcome.memberImpact);
    delta.moraleDrops.push(...memberDelta.moraleDrops);
    delta.loyaltyDrops.push(...memberDelta.loyaltyDrops);
  }

  const queuedEntries = queueGoodsProjectFinanceEntries(gameState, project, phaseBefore, outcome.finance, context);
  delta.revenueBooked += round2(num(outcome.finance?.revenueBooked));
  delta.costsBooked += round2(num(outcome.finance?.costBooked));
  delta.financeEntriesQueued += queuedEntries.length;

  if (outcome.issueFlags?.length) {
    delta.crisisTriggered.push(...outcome.issueFlags.map((flag) => `goods:${project.id}:${flag}`));
  }
  if (outcome.nextPhase === GOODS_PHASE.completed) {
    delta.goodsProjectsCompleted += 1;
  }

  return delta;
}

function queueGoodsProjectFinanceEntries(gameState, project, phaseBefore, financePayload = {}, context = {}) {
  if (!project || !financePayload) return [];
  if (Array.isArray(project.finance?.bookedPhases) && project.finance.bookedPhases.includes(phaseBefore)) {
    return [];
  }

  const queuedEntries = queueGoodsFinanceSettlement(
    gameState,
    project,
    {
      phase: phaseBefore,
      costBooked: round2(financePayload.costBooked),
      revenueBooked: round2(financePayload.revenueBooked),
      netChange: round2(financePayload.netChange),
      metadata: {
        goodsId: project.id,
        title: project.title,
        phase: phaseBefore,
        queuedAtTick: Number(gameState?.meta?.tick ?? 0),
        ...(financePayload.metadata ?? {}),
      },
    },
    {
      context,
      phase: phaseBefore,
      bookedBy: 'goodsEngine',
      dedupeBase: `goods:${project.id}:${phaseBefore}`,
    }
  );

  if (queuedEntries.length > 0) {
    project.finance.bookedCost = round2(project.finance.bookedCost + num(financePayload.costBooked));
    project.finance.bookedRevenue = round2(project.finance.bookedRevenue + num(financePayload.revenueBooked));
    project.finance.netBooked = round2(project.finance.netBooked + num(financePayload.netChange));
    project.finance.pendingEntryIds = uniqueStrings([
      ...project.finance.pendingEntryIds,
      ...queuedEntries.map((entry) => entry.id),
    ]);
    project.finance.bookedPhases = uniqueStrings([
      ...project.finance.bookedPhases,
      phaseBefore,
    ]);
    project.finance.lastQueuedTick = Number(gameState?.meta?.tick ?? 0);
  }

  return queuedEntries;
}

function applyMemberImpact(gameState, project, impact) {
  const moraleDrops = [];
  const loyaltyDrops = [];

  getFeaturedMembers(gameState, project).forEach((member) => {
    member.seasonal.recentGoodsUsage = num(member.seasonal.recentGoodsUsage) + num(impact.goodsUsageGain);
    member.seasonal.recentWorkload = num(member.seasonal.recentWorkload) + num(impact.workloadGain);
    member.status.fanPressure = clamp(num(member.status.fanPressure) + num(impact.fanPressureGain), 0, 100);
    member.status.stamina = clamp(num(member.status.stamina) - num(impact.workloadGain) * 1.2, 0, 100);
    member.status.fatigue = clamp(num(member.status.fatigue) + num(impact.workloadGain) * 0.8, 0, 100);
    member.market.merchPower = round2(num(member.market.merchPower) + num(impact.merchPowerGain));
    member.market.salesMomentum = round2(num(member.market.salesMomentum) + num(impact.salesMomentumGain));

    if (num(impact.moraleChange)) {
      member.status.morale = clamp(num(member.status.morale) + num(impact.moraleChange), 0, 100);
      if (num(impact.moraleChange) < 0) moraleDrops.push(member.id);
    }
    if (num(impact.confidenceChange)) {
      member.status.confidence = clamp(num(member.status.confidence) + num(impact.confidenceChange), 0, 100);
    }
    if (num(impact.loyaltyChange)) {
      member.status.loyalty = clamp(num(member.status.loyalty) + num(impact.loyaltyChange), 0, 100);
      if (num(impact.loyaltyChange) < 0) loyaltyDrops.push(member.id);
    }
  });

  return { moraleDrops, loyaltyDrops };
}

function buildSalesFanImpact(project, demand, soldUnits, issue, channel) {
  const tier = GOODS_PRICE_TIER[project.priceTier] || GOODS_PRICE_TIER.standard;
  const sellThrough = soldUnits / Math.max(1, demand.totalDemandUnits);
  const overExtraction = clamp((demand.extractionScore - 45) / 55, 0, 1);
  const lowQuality = clamp((62 - project.designQuality) / 40, 0, 1);
  const issuePenalty = num(issue.backlashBonus, 0);

  const trust = round2(
    (sellThrough >= 0.88 && project.designQuality >= 70 ? 0.4 : 0) +
    (soldUnits > 0 && project.designQuality >= 80 && sellThrough >= 1 ? 1.1 : 0) -
    overExtraction * 1.8 -
    lowQuality * 2.2 -
    issuePenalty * 0.45
  );

  const goodwill = round2((sellThrough >= 0.75 ? 0.6 : -0.1) - overExtraction * 1.4 - lowQuality * 1.6 - issuePenalty * 0.3);
  const reputation = round2((project.designQuality >= 78 && sellThrough >= 0.9 ? 1.4 : 0.2) - lowQuality * 1.9 - issuePenalty * 0.55);
  const boardTrust = round2((sellThrough >= 0.7 ? 0.5 : -0.4) - issuePenalty * 0.32);
  const wallet = round2(-(tier.walletPressure * 1.1 + project.skuCount * 0.22 + project.targetBreadth * 0.18 + soldUnits / 400));

  return {
    trust,
    goodwill,
    wallet,
    reputation,
    boardTrust,
    segmentWallet: {
      veteran: wallet * 0.72,
      newFans: wallet * 0.48,
      theater: channel === 'onSite' ? wallet * 0.84 : wallet * 0.58,
      sns: channel === 'online' ? wallet * 0.78 : wallet * 0.54,
      kamiOshi: wallet * 1.04,
      dd: wallet * 0.66,
      overseas: channel === 'online' ? wallet * 0.82 : wallet * 0.4,
      female: wallet * 0.62,
    },
    segmentTrust: {
      veteran: round2(trust * 0.8 - lowQuality * 0.7 - (channel === 'onSite' ? issuePenalty * 0.4 : 0)),
      sns: round2(trust * 0.62 - (channel !== 'onSite' ? issuePenalty * 0.48 : 0)),
      theater: round2(trust * 0.74 - (channel === 'onSite' ? issuePenalty * 0.52 : 0)),
      kamiOshi: round2(trust * 0.88 - overExtraction * 0.4),
    },
    segmentRetention: {
      veteran: round2(goodwill * 0.56 - overExtraction * 0.44),
      theater: round2(goodwill * 0.54 - (channel === 'onSite' ? issuePenalty * 0.28 : 0)),
      kamiOshi: round2(goodwill * 0.62 - overExtraction * 0.32),
      sns: round2(goodwill * 0.38 - lowQuality * 0.22),
    },
  };
}

function buildSalesMemberImpact(project, demand, soldUnits, issue, channel) {
  const successScore = soldUnits > 0 ? soldUnits / Math.max(1, demand.totalDemandUnits) : 0;
  const backlashScore = demand.backlashScore + num(issue.backlashBonus);

  return {
    workloadGain: channel === 'onSite' ? 2.2 : channel === 'preorder' ? 1.2 : 0.9,
    goodsUsageGain: channel === 'onSite' ? 2 : 1,
    fanPressureGain: round2(1.2 + soldUnits / 220 + demand.extractionScore * 0.04 + backlashScore * 0.02),
    moraleChange: round2(successScore >= 0.9 ? 1.2 : backlashScore >= 58 ? -2.2 : demand.extractionScore >= 62 ? -1.2 : 0),
    confidenceChange: round2(successScore >= 0.95 ? 1 : backlashScore >= 68 ? -1.4 : 0),
    loyaltyChange: round2(demand.extractionScore >= 68 || backlashScore >= 62 ? -1.4 : successScore >= 0.92 ? 0.3 : 0),
    merchPowerGain: round2(successScore * 0.6),
    salesMomentumGain: round2(soldUnits / 120),
  };
}

function evaluateSalesIssue(project, context, channel, soldUnits) {
  const flags = [];
  const warnings = [];
  let backlashBonus = 0;

  const deliveryChance = clamp(project.deliveryRisk / 100, 0, 1) * 0.22;
  const queueChance = clamp(project.queueRisk / 100, 0, 1) * 0.28 + clamp(soldUnits / 800, 0, 0.18);
  const onlineChance = clamp(project.onlineRisk / 100, 0, 1) * 0.24;

  if (channel === 'preorder' && rollIssue(context, project, deliveryChance, 'delivery_delay')) {
    flags.push('delivery_delay');
    warnings.push('Preorder delivery slipped and fans noticed.');
    backlashBonus += 7;
  }
  if (channel === 'onSite' && rollIssue(context, project, queueChance, 'queue_disaster')) {
    flags.push('queue_disaster');
    warnings.push('On-site queue management collapsed.');
    backlashBonus += 10;
  }
  if (channel === 'online' && rollIssue(context, project, onlineChance, 'fulfillment_failure')) {
    flags.push('fulfillment_failure');
    warnings.push('Online fulfillment issues damaged customer trust.');
    backlashBonus += 8;
  }

  return { flags, warnings, backlashBonus };
}

function estimateBudgetStress(gameState, requestedCost) {
  ensureFinanceState(gameState);
  const pendingNet = (gameState.finance?.pending || []).reduce((sum, entry) => {
    const amount = Math.abs(num(entry?.amount, 0));
    return sum + (entry?.direction === 'outflow' ? -amount : amount);
  }, 0);
  const liquidity = Math.max(0, num(gameState?.global?.funds, 0) + pendingNet);
  const shortfall = Math.max(0, requestedCost - liquidity);
  const shortfallRate = requestedCost > 0 ? shortfall / requestedCost : 0;

  return {
    liquidity: roundMoney(liquidity),
    shortfall: roundMoney(shortfall),
    shortfallRate: round2(shortfallRate),
    qualityPenalty: round2(-shortfallRate * 8),
  };
}

function rollIssue(context, project, probability, salt) {
  const p = clamp(probability, 0, 1);
  if (p <= 0) return false;
  if (context?.rng?.chance) return context.rng.chance(p);

  const seed = `${project.id}:${salt}:${project.weeksActive}:${project.phaseWeeks}`;
  const hash = Array.from(seed).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 1000;
  return hash / 1000 < p;
}

function syncInventory(gameState, project, status) {
  const existing = gameState.goods.inventory.find((entry) => entry.projectId === project.id);
  const nextEntry = {
    inventoryId: existing?.inventoryId || createId('inventory'),
    projectId: project.id,
    title: project.title,
    type: project.type,
    remainingUnits: Math.max(0, Math.round(project.inventory.remainingUnits)),
    soldUnits: Math.max(0, Math.round(project.inventory.soldUnits)),
    totalProduced: Math.max(0, Math.round(project.inventory.producedUnits)),
    unitPrice: calculateUnitPrice(project),
    designQuality: project.designQuality,
    storageRisk: (GOODS_TYPE_PROFILE[project.type] || GOODS_TYPE_PROFILE.generic).storageRisk,
    weeksInInventory: existing?.weeksInInventory || 0,
    status,
  };

  if (existing) {
    Object.assign(existing, nextEntry);
  } else {
    gameState.goods.inventory.push(nextEntry);
  }
}

function writeSalesLog(gameState, log) {
  gameState.goods.salesLogs.push(log);
}

function calculateUnitPrice(project) {
  const type = GOODS_TYPE_PROFILE[project.type] || GOODS_TYPE_PROFILE.generic;
  const tier = GOODS_PRICE_TIER[project.priceTier] || GOODS_PRICE_TIER.standard;
  return roundMoney(type.basePrice * tier.priceMultiplier);
}

function pruneGoodsState(gameState) {
  if (gameState.goods.salesLogs.length > 240) {
    gameState.goods.salesLogs = gameState.goods.salesLogs.slice(-240);
  }
  gameState.goods.inventory = gameState.goods.inventory.filter((entry) => entry && (num(entry.remainingUnits) > 0 || num(entry.weeksInInventory) <= 2));
}

function getFeaturedMembers(gameState, project) {
  return normalizeIds(project.featuredMemberIds).map((id) => getMember(gameState, id)).filter(Boolean);
}

function createGoodsDelta() {
  return {
    fanTrustChange: 0,
    reputationChange: 0,
    boardTrustChange: 0,
    goodwillChange: 0,
    walletIndexChange: 0,
    revenueBooked: 0,
    costsBooked: 0,
    financeEntriesQueued: 0,
    moraleDrops: [],
    loyaltyDrops: [],
    crisisTriggered: [],
    goodsProjectsCompleted: 0,
  };
}

function mergeDelta(base, incoming = {}) {
  Object.entries(incoming).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      if (!Array.isArray(base[key])) base[key] = [];
      base[key].push(...value);
      return;
    }
    if (typeof value === 'number') {
      base[key] = round2(num(base[key]) + num(value));
      return;
    }
    base[key] = value;
  });
  return base;
}

function emptyOutcome(phase) {
  return {
    nextPhase: phase,
    soldUnits: 0,
    warnings: [],
    issueFlags: [],
    fanImpact: null,
    memberImpact: null,
    finance: {
      costBooked: 0,
      revenueBooked: 0,
      netChange: 0,
      metadata: {},
    },
  };
}

function normalizeGoodsProjectStatus(value) {
  const key = String(value || '').trim().toLowerCase();
  if (key === 'queued' || key === 'active' || key === 'completed' || key === 'cancelled') {
    return key;
  }
  return 'queued';
}

function deriveGoodsProjectStatus(phase) {
  if (phase === GOODS_PHASE.completed) return 'completed';
  if (phase === GOODS_PHASE.cancelled) return 'cancelled';
  return 'active';
}

function normalizeGoodsType(value) {
  const key = String(value || 'generic').trim().toLowerCase();
  if (key in GOODS_TYPE_PROFILE) return key;
  if (key.includes('photo')) return 'photo_set';
  if (key.includes('acrylic')) return 'acrylic';
  if (key.includes('apparel') || key.includes('shirt') || key.includes('hoodie')) return 'apparel';
  if (key.includes('box') || key.includes('bundle')) return 'premium_box';
  return 'generic';
}

function normalizeGoodsPhase(value) {
  const key = String(value || GOODS_PHASE.concept);
  return Object.values(GOODS_PHASE).includes(key) ? key : GOODS_PHASE.concept;
}

function normalizePriceTier(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value <= 1) return 'budget';
    if (value === 2) return 'standard';
    if (value === 3) return 'premium';
    if (value === 4) return 'collector';
    return 'luxury';
  }
  const key = String(value || 'standard').trim().toLowerCase();
  if (key in GOODS_PRICE_TIER) return key;
  if (key.includes('budget') || key.includes('low')) return 'budget';
  if (key.includes('premium')) return 'premium';
  if (key.includes('collector')) return 'collector';
  if (key.includes('luxury') || key.includes('ultra')) return 'luxury';
  return 'standard';
}

function normalizeIds(list) {
  if (!Array.isArray(list)) return [];
  return Array.from(new Set(list.map((item) => String(item)).filter(Boolean)));
}

function clean(value) {
  return String(value ?? '').trim();
}

function uniqueStrings(list = []) {
  return Array.from(new Set(list.map((item) => String(item ?? '').trim()).filter(Boolean)));
}

function baseSegmentAffinity(value) {
  return {
    veteran: value,
    newFans: value,
    theater: value,
    sns: value,
    kamiOshi: value,
    dd: value,
    overseas: value,
    female: value,
  };
}

function createId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

function clonePlainObject(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function num(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value)));
}

function average(list = []) {
  const valid = list.filter((value) => Number.isFinite(Number(value)));
  if (valid.length === 0) return 0;
  return valid.reduce((sum, value) => sum + Number(value), 0) / valid.length;
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

function roundMoney(value) {
  return Math.round(num(value));
}

export default {
  GOODS_ENGINE_VERSION,
  GOODS_PHASE,
  GOODS_PRICE_TIER,
  runGoodsPhase,
  ensureGoodsState,
  ingestScheduledGoodsProjects,
  normalizeGoodsProject,
  advanceGoodsProject,
  calculateGoodsDesignQuality,
  calculateGoodsDemand,
  calculateGoodsMemberFit,
  calculateSameTypeFatigue,
};

