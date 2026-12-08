/**
 * AKB48 Manager / AKB Producer
 * engine/handshakeTycoon.js
 *
 * Handshake Tycoon:
 * - Ops choices add real release-week backstage consequences.
 * - Choices affect costs, member wear, internal jealousy, and fan trust.
 */

import { getMember } from '../state/gameState.js';

export const HANDSHAKE_TYCOON_VERSION = '0.1.0';
export const HIGH_INTENSITY_HANDSHAKE_THRESHOLD = 70;

export const HANDSHAKE_SECURITY_COST = Object.freeze({
  basic: 0,
  elite: 2000000,
});

export const HANDSHAKE_MOBILITY_COST = Object.freeze({
  walk: 0,
  scooter: 500000,
});

export const HANDSHAKE_CATERING_COST = Object.freeze({
  basic: Object.freeze({
    all: 0,
    front: 0,
    center: 0,
  }),
  premium: Object.freeze({
    all: 1500000,
    front: 900000,
    center: 450000,
  }),
});

export const HANDSHAKE_LANE_GUIDANCE_COST = Object.freeze({
  none: 0,
  balanced: 800000,
});

export function createHandshakePlan(rawConfig = {}, options = {}) {
  const config = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
  const handshakeIntensity = clamp(num(options.handshakeIntensity, 0), 0, 100);

  const plan = {
    version: HANDSHAKE_TYCOON_VERSION,
    required: handshakeIntensity >= HIGH_INTENSITY_HANDSHAKE_THRESHOLD,
    configured: options.configured === true,
    configSource: options.configured === true ? 'payload' : 'default',
    securityLevel: normalizeEnum(
      config.securityLevel ?? config.security ?? config.securityTier,
      ['basic', 'elite'],
      'basic'
    ),
    mobility: normalizeEnum(
      config.mobility ?? config.mobilityMode ?? config.transport,
      ['walk', 'scooter'],
      'walk'
    ),
    cateringTier: normalizeEnum(
      config.cateringTier ?? config.catering ?? config.restArea,
      ['basic', 'premium'],
      'basic'
    ),
    cateringCoverage: normalizeEnum(
      config.cateringCoverage ?? config.coverage ?? config.priorityCoverage,
      ['all', 'front', 'center'],
      'all'
    ),
    laneGuidance: normalizeEnum(
      config.laneGuidance ?? config.laneManagement ?? config.staffGuidance,
      ['none', 'balanced'],
      'none'
    ),
  };

  plan.estimatedCost = estimateHandshakePlanCost(plan);
  return plan;
}

export function estimateHandshakePlanCost(plan = {}) {
  const securityLevel = normalizeEnum(plan.securityLevel, ['basic', 'elite'], 'basic');
  const mobility = normalizeEnum(plan.mobility, ['walk', 'scooter'], 'walk');
  const cateringTier = normalizeEnum(plan.cateringTier, ['basic', 'premium'], 'basic');
  const cateringCoverage = normalizeEnum(plan.cateringCoverage, ['all', 'front', 'center'], 'all');
  const laneGuidance = normalizeEnum(plan.laneGuidance, ['none', 'balanced'], 'none');

  return round2(
    num(HANDSHAKE_SECURITY_COST[securityLevel]) +
      num(HANDSHAKE_MOBILITY_COST[mobility]) +
      num(HANDSHAKE_CATERING_COST[cateringTier]?.[cateringCoverage]) +
      num(HANDSHAKE_LANE_GUIDANCE_COST[laneGuidance])
  );
}

export function settleHandshakeTycoon(gameState, project, context = {}) {
  const plan = project?.handshakePlan
    ? { ...project.handshakePlan }
    : createHandshakePlan(
        {},
        {
          handshakeIntensity: num(project?.handshakeIntensity, 0),
          configured: false,
        }
      );

  const result = createEmptyHandshakeSettlement(plan, project, gameState);
  const memberIds = uniqueStrings(project?.lineup?.senbatsuIds);
  const members = memberIds.map((memberId) => getMember(gameState, memberId)).filter(Boolean);

  if (members.length === 0 || num(project?.handshakeIntensity, 0) <= 0) {
    result.notes.push('No handshake lineup was available for ops settlement.');
    result.summary = finalizeHandshakeSummary(result);
    return result;
  }

  const laneProfiles = buildLaneProfiles(project, members, plan);
  const coveredIds = resolveCateringCoverageIds(project, laneProfiles, plan);
  const unequalCoverage = plan.cateringTier === 'premium' && coveredIds.size < laneProfiles.length;
  let deadEyesCount = 0;
  let humiliationCount = 0;
  let differentialTreatmentCount = 0;

  if (plan.required && !plan.configured) {
    result.warnings.push('High-intensity handshake used default unsafe welfare settings.');
    result.fanImpact.trust -= 1.1;
    result.fanImpact.goodwill -= 1.2;
    result.fanImpact.boardTrust -= 0.8;
  }

  laneProfiles.forEach((lane) => {
    const member = lane.member;
    const isCovered = coveredIds.has(member.id);
    const overload = lane.lanePressure >= 1.45;
    const underused = lane.lanePressure <= 0.68;
    const baseStaminaLoss = lane.burden * (plan.mobility === 'scooter' ? 0.34 : 0.62);
    const baseHiddenFatigue = lane.burden * (plan.mobility === 'scooter' ? 0.22 : 0.4);
    const baseFatigue = lane.burden * (plan.mobility === 'scooter' ? 0.14 : 0.26);
    const fanPressureGain = 2.2 + lane.lanePressure * 2.4 + num(project?.handshakeIntensity, 0) * 0.04;

    member.seasonal.recentWorkload = round2(num(member.seasonal.recentWorkload) + lane.burden / 4);
    member.seasonal.recentAppearances = round2(num(member.seasonal.recentAppearances) + 1);
    member.seasonal.recentSingleExposure = round2(num(member.seasonal.recentSingleExposure) + 1.6);

    member.status.stamina = clamp100(num(member.status.stamina) - baseStaminaLoss);
    member.status.fatigue = clamp100(num(member.status.fatigue) + baseFatigue);
    member.status.hiddenFatigue = clamp100(num(member.status.hiddenFatigue) + baseHiddenFatigue);
    member.status.fanPressure = clamp100(num(member.status.fanPressure) + fanPressureGain);

    if (plan.mobility === 'scooter') {
      member.status.morale = clamp100(num(member.status.morale) + 0.6);
      member.status.hiddenFatigue = clamp100(num(member.status.hiddenFatigue) - 1.2);
    }

    if (plan.cateringTier === 'premium' && isCovered) {
      member.status.morale = clamp100(num(member.status.morale) + (overload ? 2.4 : 1.4));
      member.status.confidence = clamp100(num(member.status.confidence) + 1.2);
      member.status.hiddenFatigue = clamp100(num(member.status.hiddenFatigue) - 1.5);
    } else if (overload) {
      member.status.morale = clamp100(num(member.status.morale) - 2.8);
      member.status.confidence = clamp100(num(member.status.confidence) - 1.6);
      deadEyesCount += 1;
      result.delta.moraleDrops.push(member.id);
      result.deadEyesMemberIds.push(member.id);
      result.fanImpact.segmentTrust.kamiOshi -= 0.35;
      result.fanImpact.segmentTrust.veteran -= 0.24;
      result.fanImpact.segmentRetention.kamiOshi -= 0.18;
      result.fanImpact.segmentRetention.veteran -= 0.12;
    }

    if (plan.laneGuidance === 'none' && overload) {
      member.status.hiddenFatigue = clamp100(num(member.status.hiddenFatigue) + 3.6);
      member.status.morale = clamp100(num(member.status.morale) - 1.8);
      member.status.fanPressure = clamp100(num(member.status.fanPressure) + 4.5);
      result.overloadedMemberIds.push(member.id);
      if (!result.delta.moraleDrops.includes(member.id)) {
        result.delta.moraleDrops.push(member.id);
      }
    }

    if (plan.laneGuidance === 'none' && underused) {
      const ambition = num(member?.attributes?.ambition, 10);
      const spotlightHunger = num(member?.status?.spotlightHunger, 0);
      if (ambition >= 10 || spotlightHunger >= 35) {
        member.status.morale = clamp100(num(member.status.morale) - 3.5);
        member.status.loyalty = clamp100(num(member.status.loyalty) - 1.8);
        member.status.spotlightHunger = clamp100(num(member.status.spotlightHunger) + 5);
        humiliationCount += 1;
        result.humiliatedMemberIds.push(member.id);
        result.delta.moraleDrops.push(member.id);
        result.delta.loyaltyDrops.push(member.id);
      }
    }

    if (unequalCoverage && !isCovered) {
      member.status.morale = clamp100(num(member.status.morale) - 2.2);
      member.status.loyalty = clamp100(num(member.status.loyalty) - 1.2);
      member.status.spotlightHunger = clamp100(num(member.status.spotlightHunger) + 4);
      differentialTreatmentCount += 1;
      result.differentialTreatmentMemberIds.push(member.id);
      if (!result.delta.moraleDrops.includes(member.id)) {
        result.delta.moraleDrops.push(member.id);
      }
      if (!result.delta.loyaltyDrops.includes(member.id)) {
        result.delta.loyaltyDrops.push(member.id);
      }
    }

    if (member.status.stamina <= 24) {
      member.status.currentCondition = 'exhausted';
    } else if (member.status.hiddenFatigue >= 62 || member.status.fatigue >= 58) {
      member.status.currentCondition = 'heavy';
    }
  });

  const securityIncidents = resolveSecurityIncidents(project, plan, laneProfiles, context);
  securityIncidents.forEach((incident) => {
    const member = incident.member;
    member.status.morale = clamp100(num(member.status.morale) - 6);
    member.status.confidence = clamp100(num(member.status.confidence) - 4);
    member.status.fanPressure = clamp100(num(member.status.fanPressure) + 8);
    member.status.graduationRisk = clamp100(num(member.status.graduationRisk) + 3);
    member.queues.pendingEvents = ensureQueue(member.queues?.pendingEvents);
    member.queues.pendingEvents.push({
      type: 'handshake_security_incident',
      tick: positiveInteger(gameState?.meta?.tick, 0),
      projectId: asCleanString(project?.id),
      reason: incident.reason,
    });
    result.delta.crisisTriggered.push(`handshake:nuisance:${member.id}`);
    if (!result.delta.moraleDrops.includes(member.id)) {
      result.delta.moraleDrops.push(member.id);
    }
    result.securityIncidentMemberIds.push(member.id);
  });

  result.opsCost = round2(estimateHandshakePlanCost(plan));
  result.fanImpact = mergeFanImpact(result.fanImpact, {
    trust: round2(
      (plan.securityLevel === 'elite' && plan.required ? 0.35 : 0) +
        (plan.mobility === 'scooter' ? 0.18 : -0.08) +
        (plan.cateringTier === 'premium' && plan.cateringCoverage === 'all' ? 0.95 : 0) -
        deadEyesCount * 0.22 -
        humiliationCount * 0.12 -
        differentialTreatmentCount * 0.08 -
        securityIncidents.length * 0.9 -
        (plan.laneGuidance === 'none' ? Math.max(0, (laneProfiles[0]?.lanePressure ?? 1) - 1.2) * 0.55 : -0.18)
    ),
    goodwill: round2(
      (plan.cateringTier === 'premium' && plan.cateringCoverage === 'all' ? 1.1 : 0) +
        (plan.laneGuidance === 'balanced' ? 0.45 : -0.2) -
        deadEyesCount * 0.18 -
        humiliationCount * 0.1 -
        differentialTreatmentCount * 0.05 -
        securityIncidents.length * 0.6
    ),
    boardTrust: round2(
      (plan.securityLevel === 'elite' ? 0.28 : -0.12) +
        (plan.laneGuidance === 'balanced' ? 0.22 : -0.18) -
        securityIncidents.length * 0.35 -
        (plan.required && !plan.configured ? 0.45 : 0)
    ),
    wallet: round2(-(result.opsCost / 1500000) * 0.08),
  });

  if (plan.laneGuidance === 'balanced') {
    result.notes.push('接待人員按電子券核對成員同部次，協助繁忙列分段入場。');
  } else if ((laneProfiles[0]?.lanePressure ?? 1) >= 1.45) {
    result.warnings.push('Handshake lanes polarized badly and overloaded top members.');
  }

  if (plan.cateringTier === 'premium' && plan.cateringCoverage !== 'all') {
    result.warnings.push('Selective catering triggered differential treatment stress inside senbatsu.');
  }
  if (deadEyesCount > 0) {
    result.warnings.push(`${deadEyesCount} members hit dead-eyes territory late in the event.`);
  }
  if (securityIncidents.length > 0) {
    result.warnings.push(`${securityIncidents.length} nuisance-fan incidents hit the handshake event.`);
  }

  result.notes.push(
    `Handshake ops settled with ${plan.securityLevel}/${plan.mobility}/${plan.cateringTier}:${plan.cateringCoverage}/${plan.laneGuidance}.`
  );
  result.summary = finalizeHandshakeSummary(result, {
    incidentCount: securityIncidents.length,
    deadEyesCount,
    humiliationCount,
    differentialTreatmentCount,
    lineupSize: laneProfiles.length,
    lanePolarization: round2(laneProfiles[0]?.lanePressure ?? 1),
  });
  return result;
}

function createEmptyHandshakeSettlement(plan, project, gameState) {
  return {
    version: HANDSHAKE_TYCOON_VERSION,
    plan,
    opsCost: 0,
    notes: [],
    warnings: [],
    fanImpact: {
      trust: 0,
      goodwill: 0,
      wallet: 0,
      saturation: 0,
      reputation: 0,
      boardTrust: 0,
      segmentTrust: createSegmentDeltaMap(),
      segmentWallet: createSegmentDeltaMap(),
      segmentRetention: createSegmentDeltaMap(),
      segmentSize: createSegmentDeltaMap(),
    },
    delta: {
      moraleDrops: [],
      loyaltyDrops: [],
      crisisTriggered: [],
    },
    overloadedMemberIds: [],
    humiliatedMemberIds: [],
    differentialTreatmentMemberIds: [],
    securityIncidentMemberIds: [],
    deadEyesMemberIds: [],
    summary: {
      resolvedAtTick: positiveInteger(gameState?.meta?.tick, 0),
      projectId: asCleanString(project?.id),
      title: asCleanString(project?.title),
      intensity: clamp(num(project?.handshakeIntensity, 0), 0, 100),
      required: Boolean(plan?.required),
      configured: Boolean(plan?.configured),
      securityLevel: asCleanString(plan?.securityLevel),
      mobility: asCleanString(plan?.mobility),
      cateringTier: asCleanString(plan?.cateringTier),
      cateringCoverage: asCleanString(plan?.cateringCoverage),
      laneGuidance: asCleanString(plan?.laneGuidance),
      opsCost: 0,
      incidentCount: 0,
      deadEyesCount: 0,
      humiliationCount: 0,
      differentialTreatmentCount: 0,
      lineupSize: 0,
      lanePolarization: 1,
      overloadedMemberIds: [],
      humiliatedMemberIds: [],
      differentialTreatmentMemberIds: [],
      securityIncidentMemberIds: [],
      deadEyesMemberIds: [],
      warnings: [],
      notes: [],
    },
  };
}

function finalizeHandshakeSummary(result, overrides = {}) {
  return {
    ...result.summary,
    ...overrides,
    opsCost: round2(result.opsCost),
    overloadedMemberIds: uniqueStrings(result.overloadedMemberIds),
    humiliatedMemberIds: uniqueStrings(result.humiliatedMemberIds),
    differentialTreatmentMemberIds: uniqueStrings(result.differentialTreatmentMemberIds),
    securityIncidentMemberIds: uniqueStrings(result.securityIncidentMemberIds),
    deadEyesMemberIds: uniqueStrings(result.deadEyesMemberIds),
    warnings: [...result.warnings],
    notes: [...result.notes],
  };
}

function buildLaneProfiles(project, members, plan) {
  const totalDemand = members.reduce((sum, member) => sum + calculateMemberHandshakeDemand(member, project), 0);
  const equalShare = members.length > 0 ? 1 / members.length : 0;
  const baseBurden = 7 + num(project?.handshakeIntensity, 0) * 0.15 + num(project?.versionCount, 0) * 0.8;

  return members
    .map((member) => {
      const rawShare = totalDemand > 0
        ? calculateMemberHandshakeDemand(member, project) / totalDemand
        : equalShare;
      // Reception staff check the booked member and time slot. Extra staff
      // can ease congestion without moving bookings to a different member.
      const demandRatio = equalShare > 0 ? rawShare / equalShare : 1;
      const lanePressure = demandRatio > 1 && plan.laneGuidance === 'balanced'
        ? 1 + (demandRatio - 1) * 0.72 : demandRatio;

      return {
        member,
        memberId: member.id,
        share: round2(rawShare),
        adjustedShare: round2(rawShare),
        lanePressure: round2(lanePressure),
        burden: round2(baseBurden * (0.88 + lanePressure * 0.58)),
      };
    })
    .sort((left, right) => right.lanePressure - left.lanePressure);
}

function calculateMemberHandshakeDemand(member, project) {
  const attributes = member?.attributes ?? {};
  const market = member?.market ?? {};
  const popularity = num(attributes.popularity, 10);
  const fanService = num(attributes.fan_service ?? attributes.fanService, 10);
  const talk = num(attributes.talk, 10);
  const handshakePower = num(market.handshakePower, 0);
  const fame = num(market.fame, 0);
  const centerBonus = asCleanString(project?.lineup?.centerId) === member?.id ? 6 : 0;
  const frontBonus = uniqueStrings(project?.lineup?.frontIds).includes(member?.id) ? 2.5 : 0;

  return round2(
    popularity * 0.42 +
      fanService * 0.24 +
      talk * 0.14 +
      handshakePower * 0.18 +
      fame * 0.06 +
      centerBonus +
      frontBonus
  );
}

function resolveSecurityIncidents(project, plan, laneProfiles, context = {}) {
  if (plan.securityLevel === 'elite' || laneProfiles.length === 0) return [];

  const rng = context?.rng;
  const roll = typeof rng?.next === 'function' ? rng.next() : Math.random();
  const pressurePeak = laneProfiles[0]?.lanePressure ?? 1;
  const incidentRisk = clamp(
    ((num(project?.handshakeIntensity, 0) - 54) / 56) * 0.72 +
      Math.max(0, pressurePeak - 1.1) * 0.18 +
      (plan.laneGuidance === 'none' ? 0.08 : -0.04),
    0,
    0.92
  );

  if (roll >= incidentRisk) return [];

  const extraRoll = typeof rng?.next === 'function' ? rng.next() : Math.random();
  const count = extraRoll < incidentRisk * 0.35 ? 2 : 1;

  return laneProfiles.slice(0, count).map((lane) => ({
    member: lane.member,
    reason: 'nuisance_fan',
  }));
}

function resolveCateringCoverageIds(project, laneProfiles, plan) {
  if (plan.cateringTier !== 'premium') {
    return new Set();
  }

  if (plan.cateringCoverage === 'all') {
    return new Set(laneProfiles.map((lane) => lane.memberId));
  }

  if (plan.cateringCoverage === 'center') {
    return new Set(uniqueStrings([project?.lineup?.centerId]));
  }

  if (plan.cateringCoverage === 'front') {
    return new Set(uniqueStrings(project?.lineup?.frontIds));
  }

  return new Set();
}

function mergeFanImpact(base = {}, patch = {}) {
  const result = {
    trust: round2(num(base.trust) + num(patch.trust)),
    goodwill: round2(num(base.goodwill) + num(patch.goodwill)),
    wallet: round2(num(base.wallet) + num(patch.wallet)),
    saturation: round2(num(base.saturation) + num(patch.saturation)),
    reputation: round2(num(base.reputation) + num(patch.reputation)),
    boardTrust: round2(num(base.boardTrust) + num(patch.boardTrust)),
    segmentTrust: createSegmentDeltaMap(base.segmentTrust),
    segmentWallet: createSegmentDeltaMap(base.segmentWallet),
    segmentRetention: createSegmentDeltaMap(base.segmentRetention),
    segmentSize: createSegmentDeltaMap(base.segmentSize),
  };

  ['segmentTrust', 'segmentWallet', 'segmentRetention', 'segmentSize'].forEach((key) => {
    Object.keys(result[key]).forEach((segmentKey) => {
      result[key][segmentKey] = round2(
        num(base?.[key]?.[segmentKey]) + num(patch?.[key]?.[segmentKey])
      );
    });
  });

  return result;
}

function createSegmentDeltaMap(seed = {}) {
  return {
    veteran: round2(num(seed?.veteran)),
    newFans: round2(num(seed?.newFans)),
    theater: round2(num(seed?.theater)),
    sns: round2(num(seed?.sns)),
    kamiOshi: round2(num(seed?.kamiOshi)),
    dd: round2(num(seed?.dd)),
    overseas: round2(num(seed?.overseas)),
    female: round2(num(seed?.female)),
  };
}

function ensureQueue(queue = []) {
  return Array.isArray(queue) ? queue : [];
}

function uniqueStrings(values = []) {
  return [...new Set((Array.isArray(values) ? values : [values]).map((value) => asCleanString(value)).filter(Boolean))];
}

function normalizeEnum(value, allowed = [], fallback = '') {
  const normalized = asCleanString(value).toLowerCase();
  return allowed.includes(normalized) ? normalized : fallback;
}

function asCleanString(value) {
  return value == null ? '' : String(value).trim();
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

function positiveInteger(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : fallback;
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

export default {
  HANDSHAKE_TYCOON_VERSION,
  HIGH_INTENSITY_HANDSHAKE_THRESHOLD,
  HANDSHAKE_SECURITY_COST,
  HANDSHAKE_MOBILITY_COST,
  HANDSHAKE_CATERING_COST,
  HANDSHAKE_LANE_GUIDANCE_COST,
  createHandshakePlan,
  estimateHandshakePlanCost,
  settleHandshakeTycoon,
};
