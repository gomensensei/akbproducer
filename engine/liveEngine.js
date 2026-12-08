import { growthContext, developFromAppearance } from './memberGrowth.js';
﻿/**
 * AKB48 Manager / AKB Producer
 * engine/liveEngine.js
 *
 * 職責：
 * 1. 處理劇場、公演、活動、握手等 live 類型的週結算
 * 2. 將出演限制、負荷、口碑、事故風險寫回 shared GameState
 * 3. 將 live 現金流排入 finance ledger，等待 finance phase 結算
 *
 * 規則：
 * - 不碰 DOM
 * - 不持有 fake live state
 * - 不直接修改 gameState.global.funds
 */

import { getMember, listStaff } from '../state/gameState.js';
import { getMedicalRecoveryPlan } from './medicalSupport.js';
import { applyFanEventImpact } from './fanbaseEngine.js';
import { getContractPerformanceMultiplier } from './contractNegotiationEngine.js';
import { getMedicalFacilityInjuryMitigation } from './facilitiesManagerEngine.js';
import { ensureFinanceState, queueLiveFinanceSettlement } from './financeEngine.js';
import {
  evaluateCastStyleFit,
  grantStyleMomentum,
  resolveStyleDemand,
} from './styleTrendEngine.js';

export const LIVE_ENGINE_VERSION = '0.2.0';

export const LIVE_SETTLEMENT_STATUS = Object.freeze({
  held: 'held',
  partial: 'partial',
  cancelled: 'cancelled',
});

export const LIVE_TYPE_PROFILE = Object.freeze({
  theater: Object.freeze({
    label: 'Theater',
    minCast: 8,
    baseCapacity: 250,
    ticketPrice: 4200,
    attendanceBias: 0.86,
    costBase: 240000,
    costPerCast: 14000,
    fatigueWeight: 1,
    trustBase: 1.7,
    goodwillBase: 1.4,
    reputationBase: 1.2,
    walletBase: -0.65,
    fameGain: 1.8,
    saturation: 0.9,
  }),
  concert: Object.freeze({
    label: 'Concert',
    minCast: 12,
    baseCapacity: 1800,
    ticketPrice: 9800,
    attendanceBias: 0.82,
    costBase: 1650000,
    costPerCast: 42000,
    fatigueWeight: 1.45,
    trustBase: 2.8,
    goodwillBase: 2.2,
    reputationBase: 2.7,
    walletBase: -1.45,
    fameGain: 3.4,
    saturation: 2.4,
  }),
  fanEvent: Object.freeze({
    label: 'Fan Event',
    minCast: 4,
    baseCapacity: 450,
    ticketPrice: 5200,
    attendanceBias: 0.84,
    costBase: 360000,
    costPerCast: 18000,
    fatigueWeight: 0.92,
    trustBase: 2.2,
    goodwillBase: 2,
    reputationBase: 1.4,
    walletBase: -0.82,
    fameGain: 2.2,
    saturation: 1.3,
  }),
  handshake: Object.freeze({
    label: 'Handshake',
    minCast: 3,
    baseCapacity: 900,
    ticketPrice: 3400,
    attendanceBias: 0.91,
    costBase: 280000,
    costPerCast: 16000,
    fatigueWeight: 1.08,
    trustBase: 1.2,
    goodwillBase: 1.1,
    reputationBase: 0.7,
    walletBase: -1.12,
    fameGain: 1.1,
    saturation: 1.45,
  }),
  generic: Object.freeze({
    label: 'Live',
    minCast: 5,
    baseCapacity: 350,
    ticketPrice: 4600,
    attendanceBias: 0.84,
    costBase: 320000,
    costPerCast: 17000,
    fatigueWeight: 1,
    trustBase: 1.5,
    goodwillBase: 1.4,
    reputationBase: 1.1,
    walletBase: -0.78,
    fameGain: 1.5,
    saturation: 1.1,
  }),
});

const STAFF_ROLE_HINTS = Object.freeze({
  live: ['live', 'stage', 'concert', 'theater', 'event', 'production', 'manager'],
  medical: ['medical', 'doctor', 'physio', 'trainer', 'recovery'],
  branding: ['brand', 'pr', 'publicity', 'marketing', 'media'],
});

export function runLivePhase(gameState, context = {}, report = {}) {
  ensureLiveRuntimeState(gameState);
  ensureFinanceState(gameState);
  ensureReportShape(report);

  const dueLives = collectDueLiveEntries(gameState, context);
  const outcomes = [];
  const delta = createLiveDelta();

  dueLives.forEach((entry) => {
    const outcome = settleLiveEntry(gameState, entry, context);
    outcomes.push(outcome);
    applyLiveOutcome(gameState, entry, outcome, delta, context);

    if (outcome.summary.warning) {
      pushUnique(report.warnings, outcome.summary.warning);
    }
    outcome.incidents.forEach((incident) => {
      pushUnique(report.warnings, incident.message);
    });
  });

  refreshUpcomingLivesView(gameState);

  report.stats = {
    ...(report.stats || {}),
    dueLives: dueLives.length,
    processedLives: outcomes.length,
    heldLives: outcomes.filter((item) => item.summary.status === LIVE_SETTLEMENT_STATUS.held).length,
    partialLives: outcomes.filter((item) => item.summary.status === LIVE_SETTLEMENT_STATUS.partial).length,
    cancelledLives: outcomes.filter((item) => item.summary.status === LIVE_SETTLEMENT_STATUS.cancelled).length,
    queuedFinanceEntries: delta.financeEntriesQueued,
    projectedRevenue: round2(delta.revenueBooked),
    projectedCosts: round2(delta.costsBooked),
    totalAttendance: delta.totalAttendance,
    incidents: delta.incidentCount,
  };

  return {
    dueLives,
    outcomes,
    delta,
  };
}

export function ensureLiveRuntimeState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureLiveRuntimeState() requires a valid gameState.');
  }

  if (!gameState.records) gameState.records = {};
  if (!Array.isArray(gameState.records.liveHistory)) gameState.records.liveHistory = [];
  if (!Array.isArray(gameState.records.liveIncidents)) gameState.records.liveIncidents = [];
  if (!Array.isArray(gameState.records.liveAttendance)) gameState.records.liveAttendance = [];

  if (!gameState.schedules) gameState.schedules = {};
  if (!Array.isArray(gameState.schedules.calendar)) gameState.schedules.calendar = [];
  if (!Array.isArray(gameState.schedules.upcomingLives)) gameState.schedules.upcomingLives = [];

  return gameState;
}

export function collectDueLiveEntries(gameState, context = {}) {
  const referenceDate = normalizeDateKey(context.referenceDate ?? gameState?.meta?.date);
  const windowEnd = addDaysToDateKey(referenceDate, normalizeTickDays(context.tickDays));
  const seen = new Set();

  return gameState.schedules.calendar
    .filter((entry) => isLiveScheduleEntry(entry))
    .filter((entry) => isLiveEntryDue(entry, referenceDate, windowEnd))
    .filter((entry) => {
      const key = String(entry.id || '');
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort(compareLiveEntries);
}

export function settleLiveEntry(gameState, entry = {}, context = {}) {
  const profile = resolveLiveTypeProfile(entry.subtype);
  const participants = resolveLiveParticipants(gameState, entry, profile);
  const staffSupport = evaluateLiveStaffSupport(gameState, entry, participants);
  const viability = evaluateLiveViability(entry, participants, profile, staffSupport);
  if (participants.minimum && viability.status === LIVE_SETTLEMENT_STATUS.cancelled) {
    participants.performers = [];
    participants.performerIds = [];
  }
  const styleDemand = resolveStyleDemand(gameState, {
    domain: 'live',
    subtype: entry.subtype,
    demand: entry?.metadata?.styleDemand,
  });
  const styleEvaluation = evaluateCastStyleFit(gameState, participants.performerIds, styleDemand, {
    centerId: clean(entry.centerId || entry.metadata?.centerId),
    frontIds: uniqueStrings(entry.frontIds || entry.metadata?.frontIds || []),
  });
  const basePerformance = calculateLivePerformance(gameState, entry, participants, profile, staffSupport, viability, styleEvaluation);
  const incidents = evaluateLiveIncidents(
    entry,
    participants,
    profile,
    staffSupport,
    viability,
    basePerformance,
    { ...context, gameState }
  );
  const performance = finalizeLivePerformance(basePerformance, incidents);
  const attendance = calculateLiveAttendance(entry, profile, viability, performance, incidents);
  const finance = calculateLiveFinance(entry, profile, attendance, participants, incidents, staffSupport);
  const fanImpact = calculateLiveFanImpact(entry, profile, viability, performance, attendance, incidents, styleEvaluation);
  const memberImpact = calculateLiveMemberImpact(entry, profile, participants, incidents, performance, styleEvaluation);

  return {
    profile,
    participants,
    staffSupport,
    viability,
    styleDemand,
    styleEvaluation,
    performance,
    incidents,
    attendance,
    finance,
    fanImpact,
    memberImpact,
    summary: {
      status: viability.status,
      warning: viability.warning,
      attendance,
      performerCount: participants.performerIds.length,
      blockedCount: participants.blockedMembers.length,
    },
  };
}

export function applyLiveOutcome(gameState, entry, outcome, delta, context = {}) {
  if (outcome.fanImpact) {
    applyFanEventImpact(gameState, outcome.fanImpact);
    delta.fanTrustChange += round2(num(outcome.fanImpact.trust));
    delta.goodwillChange += round2(num(outcome.fanImpact.goodwill));
    delta.walletIndexChange += round2(num(outcome.fanImpact.wallet));
    delta.reputationChange += round2(num(outcome.fanImpact.reputation));
    delta.boardTrustChange += round2(num(outcome.fanImpact.boardTrust));
  }

  const memberDelta = applyLiveMemberImpact(gameState, entry, outcome.memberImpact, context, outcome.attendance);
  delta.moraleDrops.push(...memberDelta.moraleDrops);
  delta.loyaltyDrops.push(...memberDelta.loyaltyDrops);
  delta.injuredMembers.push(...memberDelta.injuredMembers);
  delta.incidentCount += outcome.incidents.length;
  delta.totalAttendance += outcome.attendance.actualAttendance;

  const financeEntries = queueLiveSettlementEntries(gameState, entry, outcome.finance, context);
  delta.financeEntriesQueued += financeEntries.length;
  delta.revenueBooked += round2(num(outcome.finance.revenueBooked));
  delta.costsBooked += round2(num(outcome.finance.costBooked));

  if (outcome.summary.status !== LIVE_SETTLEMENT_STATUS.cancelled) {
    delta.livesCompleted += 1;
  }

  grantStyleMomentum(gameState, outcome.participants?.performerIds || [], outcome.styleEvaluation, {
    sourceType: 'live',
    eventId: entry?.id,
  });

  persistLiveOutcome(gameState, entry, outcome, financeEntries);
}
export function resolveLiveParticipants(gameState, entry = {}, profile = LIVE_TYPE_PROFILE.generic) {
  if (entry.subtype === 'theater') return resolveTheaterCast(gameState, entry, profile);
  const uniqueMemberIds = uniqueStrings(
    entry.availableMemberIds?.length > 0
      ? entry.availableMemberIds
      : entry.memberIds
  );

  const availableMembers = [];
  const blockedMembers = [];

  uniqueMemberIds.forEach((memberId) => {
    const member = getMember(gameState, memberId);
    if (!member) return;

    const availability = evaluateLiveMemberAvailability(member, entry, profile);
    if (availability.available) {
      availableMembers.push({ member, availability });
    } else {
      blockedMembers.push({
        memberId: member.id,
        name: member.profile?.name_ja || '',
        reasons: availability.reasons,
      });
    }
  });

  return {
    requestedMemberIds: uniqueMemberIds,
    performerIds: availableMembers.map((item) => item.member.id),
    performers: availableMembers,
    blockedMembers,
  };
}

// Each published bill is settled independently. A spare name in an older save
// records a preference, not an agreed change of cast.
function resolveTheaterCast(state, entry, profile) {
  const requested = uniqueStrings(entry.requestedMemberIds ?? entry.memberIds ?? []);
  const declared = Number(entry.metadata?.theaterSize ?? entry.castSize ?? requested.length);
  const billSize = declared <= 8 ? 8 : 16;
  const otherBookings = (state.schedules?.calendar ?? []).filter(other =>
    other.id !== entry.id && other.dateKey === entry.dateKey && !['cancelled','rejected'].includes(other.status));
  const performers = [];
  const blockedMembers = [];
  for (const id of requested) {
    const member = getMember(state, id);
    const availability = evaluateLiveMemberAvailability(member, entry, profile);
    const reasons = new Set(availability.reasons);
    if (otherBookings.some(other => other.memberIds?.includes(id))) reasons.add('sameDayConflict');
    if (entry.metadata?.releasedMemberIds?.includes(id)) reasons.add('released');
    if (reasons.size) blockedMembers.push({memberId:id, name:member?.profile?.name_ja, reasons:[...reasons]});
    else performers.push({member, availability});
  }
  return {billSize, minimum:billSize - 1, requestedMemberIds:requested, performers,
    performerIds:performers.map(row => row.member.id), blockedMembers};
}

export function evaluateLiveMemberAvailability(member, entry = {}, profile = LIVE_TYPE_PROFILE.generic) {
  const reasons = [];
  const fatigue = num(member?.status?.fatigue, 0);
  const hiddenFatigue = num(member?.status?.hiddenFatigue, 0);
  const stamina = num(member?.status?.stamina, 100);
  const recoveryPlan = getMedicalRecoveryPlan(member);

  if (!member) reasons.push('missing');
  if (num(member?.status?.injuryDays, 0) > 0) reasons.push('injured');
  if (member?.status?.availabilityLock === true) reasons.push('locked');
  if (member?.profile?.status && member.profile.status !== 'active') reasons.push('inactive');
  if (stamina <= 14) reasons.push('staminaTooLow');
  if (fatigue >= 92) reasons.push('fatigueTooHigh');
  if (hiddenFatigue >= 96 && profile.fatigueWeight >= 1.3) reasons.push('hiddenFatigueTooHigh');
  if (recoveryPlan && isRecoveryPlanLiveRestricted(member, entry, profile)) reasons.push('medicalRecovery');
  if (hasSameDayEventCollision(member, entry)) reasons.push('sameDayConflict');

  return {
    available: reasons.length === 0,
    reasons,
  };
}

export function evaluateLiveStaffSupport(gameState, entry = {}, participants = {}) {
  const staff = listStaff(gameState);
  const support = {
    totalQuality: 42,
    liveQuality: 32,
    medicalQuality: 22,
    brandingQuality: 16,
    availableStaffCount: 4,
  };

  staff.forEach((staffMember) => {
    if (!staffMember?.profile) return;
    const role = `${staffMember.profile.role || ''} ${staffMember.profile.style || ''}`.toLowerCase();
    const efficiency = num(staffMember?.stats?.efficiency, 10);
    const brandingBoost = num(staffMember?.stats?.brandingBoost, 0);
    const injuryMitigation = num(staffMember?.stats?.injuryMitigation, 0);
    const moraleImpact = num(staffMember?.stats?.moraleImpact, 0);

    support.availableStaffCount += 1;
    support.totalQuality += efficiency * 0.5 + brandingBoost * 0.18 + injuryMitigation * 0.18 + moraleImpact * 0.14;

    if (matchesRoleHint(role, STAFF_ROLE_HINTS.live)) {
      support.liveQuality += efficiency * 0.8 + moraleImpact * 0.2;
    }
    if (matchesRoleHint(role, STAFF_ROLE_HINTS.medical)) {
      support.medicalQuality += efficiency * 0.45 + injuryMitigation * 0.55;
    }
    if (matchesRoleHint(role, STAFF_ROLE_HINTS.branding)) {
      support.brandingQuality += efficiency * 0.45 + brandingBoost * 0.55;
    }
  });

  const performerCount = participants.performerIds.length;
  const supportLoad = performerCount > 0 ? performerCount / Math.max(1, support.availableStaffCount) : 0;

  return {
    ...support,
    supportLoad: round2(supportLoad),
    normalizedLiveQuality: round2(support.liveQuality / Math.max(1, support.availableStaffCount)),
    normalizedMedicalQuality: round2(support.medicalQuality / Math.max(1, support.availableStaffCount)),
    normalizedBrandingQuality: round2(support.brandingQuality / Math.max(1, support.availableStaffCount)),
  };
}

export function evaluateLiveViability(entry = {}, participants = {}, profile = LIVE_TYPE_PROFILE.generic, staffSupport = {}) {
  const requestedCount = Math.max(participants.billSize ?? 0, num(entry.castSize, 0), participants.requestedMemberIds.length);
  const minimumCast = participants.minimum ?? resolveMinimumCast(profile, requestedCount);
  const performerCount = participants.performerIds.length;
  const blockedCount = participants.blockedMembers.length;
  const supportPenalty = Math.max(0, 1.4 - num(staffSupport.normalizedLiveQuality, 0) * 0.03);

  if (performerCount <= 0) {
    return {
      status: LIVE_SETTLEMENT_STATUS.cancelled,
      castRatio: 0,
      warning: `${entry.title || 'Live event'} cancelled: no available performers.`,
      supportPenalty,
    };
  }

  const castRatio = performerCount / Math.max(1, requestedCount || minimumCast);
  if (performerCount < minimumCast) {
    return {
      status: participants.minimum ? LIVE_SETTLEMENT_STATUS.cancelled : LIVE_SETTLEMENT_STATUS.partial,
      castRatio: round2(castRatio),
      warning: participants.minimum ? `公演取消：可出演 ${performerCount} 人，最低需要 ${minimumCast} 人。` : `${entry.title || 'Live event'} is understaffed and will run in a reduced state.`,
      supportPenalty,
    };
  }

  if (participants.billSize ? performerCount < requestedCount : blockedCount > 0) {
    return {
      status: LIVE_SETTLEMENT_STATUS.partial,
      castRatio: round2(castRatio),
      warning: participants.billSize ? `按修訂名單以 ${performerCount} 人演出。` : `${entry.title || 'Live event'} lost some cast due to availability limits.`,
      supportPenalty,
    };
  }

  return {
    status: LIVE_SETTLEMENT_STATUS.held,
    castRatio: round2(castRatio),
    warning: '',
    supportPenalty,
  };
}

export function calculateLivePerformance(gameState, entry = {}, participants = {}, profile = LIVE_TYPE_PROFILE.generic, staffSupport = {}, viability = {}, styleEvaluation = null) {
  const performers = participants.performers.map((item) => item.member);
  const averages = averageLiveAbilities(performers);
  const fatiguePenalty = averageValue(performers.map((member) =>
    num(member?.status?.fatigue, 0) * 0.28 +
    num(member?.status?.hiddenFatigue, 0) * 0.16 +
    Math.max(0, 55 - num(member?.status?.stamina, 100)) * 0.36
  ));
  const contractPerformanceMultiplier = averageValue(performers.map((member) =>
    getContractPerformanceMultiplier(member, gameState)
  )) || 1;

  const subtypeBias = {
    theater: averages.stagePresence * 0.44 + averages.professionalism * 0.18,
    concert: averages.stagePresence * 0.32 + averages.dance * 0.18 + averages.vocal * 0.14,
    fanEvent: averages.fanService * 0.28 + averages.talk * 0.26 + averages.stagePresence * 0.12,
    handshake: averages.fanService * 0.3 + averages.talk * 0.28 + averages.professionalism * 0.1,
    generic: averages.stagePresence * 0.24 + averages.professionalism * 0.12,
  }[entry.subtype] ?? averages.stagePresence * 0.2;

  const rawScore =
    averages.dance * 0.16 +
    averages.vocal * 0.14 +
    averages.stagePresence * 0.2 +
    averages.professionalism * 0.16 +
    averages.teamwork * 0.1 +
    averages.stamina * 0.08 +
    subtypeBias +
    num(entry.visibility, 0) * 0.05 +
    num(entry.scale, 1) * 2.6 +
    num(staffSupport.normalizedLiveQuality, 0) * 1.8 +
    num(staffSupport.normalizedBrandingQuality, 0) * 0.65 -
    fatiguePenalty * profile.fatigueWeight * 0.24;
  const styleFit = num(styleEvaluation?.score, 60);

  const viabilityPenalty =
    viability.status === LIVE_SETTLEMENT_STATUS.cancelled
      ? 45
      : viability.status === LIVE_SETTLEMENT_STATUS.partial
        ? 11
        : 0;

  const baseQuality = clamp((num(rawScore) + styleFit * 0.22) * contractPerformanceMultiplier - viabilityPenalty, 12, 100);

  return {
    averages,
    fatiguePenalty: round2(fatiguePenalty),
    contractPerformanceMultiplier: round2(contractPerformanceMultiplier),
    styleTrendFit: round2(styleFit),
    styleDemandKey: clean(styleEvaluation?.demandKey),
    styleDemandLabel: clean(styleEvaluation?.demandLabel),
    styleDominantQuadrant: clean(styleEvaluation?.dominantQuadrant),
    baseQuality: round2(baseQuality),
    quality: round2(baseQuality),
  };
}

export function evaluateLiveIncidents(entry = {}, participants = {}, profile = LIVE_TYPE_PROFILE.generic, staffSupport = {}, viability = {}, performance = {}, context = {}) {
  if (viability.status === LIVE_SETTLEMENT_STATUS.cancelled) {
    return [];
  }

  const performers = participants.performers.map((item) => item.member).filter(Boolean);
  if (performers.length === 0) return [];

  const pressure = createLiveIncidentPressure(entry, participants, staffSupport, viability, performance);
  const rng = createLiveIncidentRng(entry, context);
  const leadPerformer = resolveLeadPerformer(entry, performers);
  const medicalFacilityMitigation = getMedicalFacilityInjuryMitigation(context?.gameState);
  const incidents = [];

  pushIncident(incidents, maybeCreateWardrobeIncident(entry, performers, leadPerformer, pressure, performance, rng));
  pushIncident(incidents, maybeCreateHardwareIncident(entry, performers, leadPerformer, pressure, performance, staffSupport, rng));
  pushIncident(incidents, maybeCreateStaminaCollapseIncident(entry, performers, leadPerformer, pressure, performance, rng, medicalFacilityMitigation));
  pushIncident(incidents, maybeCreateMcIncident(entry, performers, pressure, performance, rng));
  pushIncident(incidents, maybeCreateUnderstudyMiracle(entry, participants, performers, performance, rng));
  pushIncident(incidents, maybeCreateAwakeningIncident(entry, performers, leadPerformer, performance, rng, context));

  return incidents;
}

export function finalizeLivePerformance(performance = {}, incidents = []) {
  const incidentSummary = summarizeLiveIncidents(incidents);
  const baseQuality = round2(num(performance.baseQuality, performance.quality, 0));
  const quality = clampRange(baseQuality + num(incidentSummary.qualityDelta, 0), 0, 150);

  return {
    ...performance,
    baseQuality,
    quality: round2(quality),
    incidentSummary,
    qualityBand:
      quality >= 130
        ? 'legendary'
        : quality >= 100
          ? 'breakout'
          : quality >= 82
            ? 'strong'
            : quality >= 60
              ? 'stable'
              : 'rough',
  };
}

function createLiveIncidentPressure(entry = {}, participants = {}, staffSupport = {}, viability = {}, performance = {}) {
  const averageFatigue = averageValue(
    participants.performers.map((item) => num(item.member?.status?.fatigue, 0) + num(item.member?.status?.hiddenFatigue, 0) * 0.55)
  );
  const scaleRisk = num(entry.scale, 1) * 2.8 + num(entry.visibility, 0) * 0.12 + num(entry.ticketPush, 0) * 0.08;
  const staffingRisk = Math.max(0, 26 - num(staffSupport.normalizedMedicalQuality, 0) - num(staffSupport.normalizedLiveQuality, 0) * 0.55);
  const performanceShield = Math.max(0, 22 - num(performance.quality, 0) * 0.18);
  const workloadRisk = num(entry.workload, 0) * 3.6 + averageFatigue * 0.18;
  const partialPenalty = viability.status === LIVE_SETTLEMENT_STATUS.partial ? 7 : 0;

  return {
    averageFatigue: round2(averageFatigue),
    scaleRisk: round2(scaleRisk),
    staffingRisk: round2(staffingRisk),
    performanceShield: round2(performanceShield),
    workloadRisk: round2(workloadRisk),
    partialPenalty,
    totalRisk: clamp(scaleRisk + staffingRisk + workloadRisk + performanceShield + partialPenalty, 0, 100),
  };
}

function createLiveIncidentRng(entry = {}, context = {}) {
  const baseSeed = [
    String(entry.id || ''),
    String(entry.dateKey || entry.startsAt || ''),
    String(context.referenceDate || ''),
    String(context.tick ?? ''),
  ].join('|');

  return {
    roll(tag = '') {
      return seededUnitInterval(`${baseSeed}|${tag}`);
    },
  };
}

function maybeCreateWardrobeIncident(entry, performers, leadPerformer, pressure, performance, rng) {
  const triggerChance = clamp(
    0.015 +
      num(entry.scale, 1) * 0.012 +
      num(entry.visibility, 0) * 0.00045 +
      num(pressure.totalRisk, 0) / 420 +
      (entry.subtype === 'concert' ? 0.04 : 0.006),
    0.015,
    0.34
  );

  if (rng.roll('wardrobe:trigger') > triggerChance) return null;

  const target = leadPerformer ?? performers[0];
  if (!target) return null;

  const saveScore =
    Math.max(
      abilityOf(target, ['professionalism', 'consistency'], 56),
      abilityOf(target, ['stage_presence', 'stagePresence', 'appeal'], 58)
    ) +
    rng.roll('wardrobe:save') * 18;

  const targetName = target.profile?.name_ja || target.id;

  if (saveScore >= 69) {
    return createLiveIncident(entry, {
      type: 'wardrobe_malfunction',
      outcome: 'played_through',
      severity: 'minor',
      risk: round2(pressure.totalRisk),
      targetMemberId: target.id,
      targetMemberName: targetName,
      message: `${targetName} turned a wardrobe accident into a crowd-winning save.`,
      modifiers: {
        qualityDelta: 5,
        attendanceBonus: 0.04,
        trustBonus: 2,
        goodwillBonus: 1.4,
        reputationBonus: 1.2,
        memberEffects: {
          [target.id]: {
            moraleChange: 1.4,
            confidenceChange: 2.4,
            notes: ['Played through a wardrobe accident and won the room.'],
          },
        },
      },
    });
  }

  return createLiveIncident(entry, {
    type: 'wardrobe_malfunction',
    outcome: 'panic_stop',
    severity: saveScore < 58 ? 'major' : 'moderate',
    risk: round2(pressure.totalRisk),
    targetMemberId: target.id,
    targetMemberName: targetName,
    message: `${targetName} froze after a wardrobe mishap and the stage rhythm broke.`,
    modifiers: {
      qualityDelta: -10,
      attendancePenalty: 0.05,
      trustPenalty: 1.6,
      goodwillPenalty: 1.2,
      reputationPenalty: 0.9,
      memberEffects: {
        [target.id]: {
          moraleChange: -4.2,
          confidenceChange: -6.4,
          fanPressureGain: 4.5,
          notes: ['A wardrobe accident rattled her confidence on stage.'],
        },
      },
    },
  });
}

function maybeCreateHardwareIncident(entry, performers, leadPerformer, pressure, performance, staffSupport, rng) {
  const liveSupportGap = Math.max(0, 24 - num(staffSupport.normalizedLiveQuality, 0));
  const triggerChance = clamp(
    0.025 +
      num(entry.scale, 1) * 0.012 +
      liveSupportGap / 260 +
      num(pressure.totalRisk, 0) / 430,
    0.025,
    0.38
  );

  if (rng.roll('hardware:trigger') > triggerChance) return null;

  const teamVocal = num(performance?.averages?.vocal, 56);
  const teamwork = num(performance?.averages?.teamwork, 56);
  const talk = num(performance?.averages?.talk, 55);
  const target = leadPerformer ?? performers[0];
  const targetName = target?.profile?.name_ja || target?.id || 'The cast';

  if (teamVocal >= 74 && teamwork >= 70 && rng.roll('hardware:legendary') <= 0.42) {
    return createLiveIncident(entry, {
      type: 'hardware_failure',
      outcome: 'legendary_acappella',
      severity: 'minor',
      risk: round2(pressure.totalRisk),
      targetMemberId: target?.id || '',
      targetMemberName: targetName,
      message: `${entry.title || 'The live'} lost the backing track, but the cast turned it into a legendary a cappella singalong.`,
      modifiers: {
        qualityDelta: 50,
        attendanceBonus: 0.08,
        costMultiplierDelta: 0.05,
        trustBonus: 5.5,
        goodwillBonus: 5,
        reputationBonus: 6.5,
        boardTrustBonus: 3.2,
        moraleBonus: 2.8,
        confidenceBonus: 2.5,
        forceMaxLoyalty: true,
        segmentTrust: {
          veteran: 1.6,
          theater: 1.5,
          kamiOshi: 1.9,
        },
        segmentSize: {
          veteran: 180,
          theater: 220,
          kamiOshi: 160,
        },
      },
    });
  }

  const rescueScore =
    Math.max(teamVocal, talk) +
    num(staffSupport.normalizedLiveQuality, 0) * 0.18 +
    teamwork * 0.14 +
    rng.roll('hardware:rescue') * 16;

  if (rescueScore >= 66) {
    return createLiveIncident(entry, {
      type: 'hardware_failure',
      outcome: 'salvaged',
      severity: 'minor',
      risk: round2(pressure.totalRisk),
      targetMemberId: target?.id || '',
      targetMemberName: targetName,
      message: `${targetName} covered a sudden mic failure and kept the room with quick ad-libs.`,
      modifiers: {
        qualityDelta: -2,
        costMultiplierDelta: 0.04,
        trustBonus: 0.3,
        goodwillBonus: 0.2,
        reputationBonus: 0.5,
        memberEffects: target
          ? {
              [target.id]: {
                confidenceChange: 1.8,
                moraleChange: 0.8,
              },
            }
          : {},
      },
    });
  }

  return createLiveIncident(entry, {
    type: 'hardware_failure',
    outcome: 'dead_air',
    severity: rescueScore < 56 ? 'major' : 'moderate',
    risk: round2(pressure.totalRisk),
    targetMemberId: target?.id || '',
    targetMemberName: targetName,
    message: `${entry.title || 'The live'} fell into dead air after a hardware failure the cast could not cover.`,
    modifiers: {
      qualityDelta: -15,
      attendancePenalty: 0.12,
      costMultiplierDelta: 0.14,
      trustPenalty: 2.5,
      goodwillPenalty: 2.2,
      reputationPenalty: 3.2,
      boardTrustPenalty: 1.4,
      moralePenalty: 1.4,
      loyaltyDelta: -0.8,
      fanPressureGainDelta: 3,
      memberEffects: target
        ? {
            [target.id]: {
              confidenceChange: -2.4,
            },
          }
        : {},
    },
  });
}

function maybeCreateStaminaCollapseIncident(entry, performers, leadPerformer, pressure, performance, rng, medicalFacilityMitigation = 0) {
  const target =
    leadPerformer ??
    [...performers].sort((left, right) => {
      const leftLoad = (100 - num(left?.status?.stamina, 100)) + num(left?.seasonal?.consecutiveLiveWeeks, 0) * 3;
      const rightLoad = (100 - num(right?.status?.stamina, 100)) + num(right?.seasonal?.consecutiveLiveWeeks, 0) * 3;
      return rightLoad - leftLoad;
    })[0];
  if (!target) return null;

  const exhaustionIndex =
    Math.max(0, 48 - num(target?.status?.stamina, 100)) * 0.55 +
    num(entry.workload, 0) * 3.1 +
    num(pressure.averageFatigue, 0) * 0.14 +
    num(target?.seasonal?.consecutiveLiveWeeks, 0) * 1.7;
  const injuryMitigation = clamp(num(medicalFacilityMitigation, 0), 0, 0.65);
  const mitigatedExhaustionIndex = round2(exhaustionIndex * (1 - injuryMitigation));
  const triggerChance = clamp((exhaustionIndex / 150) * (1 - injuryMitigation), 0.02, 0.42);

  if (rng.roll('stamina:trigger') > triggerChance) return null;

  const saveScore =
    num(target?.status?.stamina, 100) * 0.42 +
    abilityOf(target, ['consistency', 'professionalism'], 58) * 0.48 +
    rng.roll('stamina:save') * 18;
  const targetName = target.profile?.name_ja || target.id;

  if (saveScore >= 72) {
    return createLiveIncident(entry, {
      type: 'stamina_collapse',
      outcome: 'held_together',
      severity: 'minor',
      risk: mitigatedExhaustionIndex,
      targetMemberId: target.id,
      targetMemberName: targetName,
      message: `${targetName} looked close to empty, but paced herself and finished the set cleanly.`,
      modifiers: {
        qualityDelta: -3,
        memberEffects: {
          [target.id]: {
            staminaLoss: 4,
            hiddenFatigueGain: 3,
            moraleChange: 1,
            notes: ['Finished a difficult set under careful pacing.'],
          },
        },
      },
    });
  }

  return createLiveIncident(entry, {
    type: 'stamina_collapse',
    outcome: 'collapsed',
    severity: 'major',
    risk: mitigatedExhaustionIndex,
    targetMemberId: target.id,
    targetMemberName: targetName,
    message: `${targetName} finished the live, then the staff pulled her into immediate recovery before it became dangerous.`,
    modifiers: {
      qualityDelta: -7,
      attendancePenalty: 0.035,
      costMultiplierDelta: 0.06,
      trustPenalty: 0.9,
      goodwillPenalty: 0.6,
      reputationPenalty: 0.4,
      boardTrustPenalty: 0.3,
      moralePenalty: 0.2,
      memberEffects: {
        [target.id]: {
          moraleChange: -2,
          confidenceChange: -1.4,
          fanPressureGain: 3.5,
          staminaLoss: 6,
          hiddenFatigueGain: 5,
          injuryDays: mitigatedExhaustionIndex >= 82 ? 2 : 0,
          notes: ['Needed immediate recovery after pushing through a hard live.'],
        },
      },
    },
  });
}

function maybeCreateMcIncident(entry, performers, pressure, performance, rng) {
  const varietyAverage = averageValue(
    performers.map((member) => averageValue([
      abilityOf(member, ['talk', 'mc'], 55),
      abilityOf(member, ['variety_sense', 'varietySense'], 54),
    ]))
  );
  const standout = [...performers].sort((left, right) => {
    const leftScore = abilityOf(left, ['talk', 'mc'], 55) + abilityOf(left, ['variety_sense', 'varietySense'], 54);
    const rightScore = abilityOf(right, ['talk', 'mc'], 55) + abilityOf(right, ['variety_sense', 'varietySense'], 54);
    return rightScore - leftScore;
  })[0];

  if (standout) {
    const talk = abilityOf(standout, ['talk', 'mc'], 55);
    const snsSkill = abilityOf(standout, ['sns_skill', 'snsSkill'], 52);
    const varietySense = abilityOf(standout, ['variety_sense', 'varietySense'], 54);
    const teamwork = num(performance?.averages?.teamwork, 56);
    const specialChance = clamp(0.04 + Math.max(0, talk - 72) / 120 + Math.max(0, varietySense - 68) / 180, 0.04, 0.32);

    if (talk >= 72 && snsSkill <= 52 && rng.roll('mc:special') <= specialChance) {
      const targetName = standout.profile?.name_ja || standout.id;

      if (teamwork < 60 && rng.roll('mc:leak') <= 0.48) {
        return createLiveIncident(entry, {
          type: 'mc_slip',
          outcome: 'backstage_leak',
          severity: 'moderate',
          risk: round2(num(pressure.totalRisk, 0)),
          targetMemberId: standout.id,
          targetMemberName: targetName,
          message: `${targetName} overshared backstage drama during MC and the team chemistry took a hit.`,
          modifiers: {
            qualityDelta: -6,
            trustPenalty: 0.8,
            goodwillPenalty: 0.6,
            boardTrustPenalty: 0.7,
            moralePenalty: 0.8,
            loyaltyDelta: -1.2,
            memberEffects: {
              [standout.id]: {
                confidenceChange: -2.2,
                fanPressureGain: 4,
                notes: ['An MC overshare turned into an awkward leak.'],
              },
            },
          },
        });
      }

      return createLiveIncident(entry, {
        type: 'mc_slip',
        outcome: 'viral_clip',
        severity: 'minor',
        risk: round2(num(pressure.totalRisk, 0)),
        targetMemberId: standout.id,
        targetMemberName: targetName,
        message: `${targetName} accidentally dropped a viral MC moment and the clip spread everywhere overnight.`,
        modifiers: {
          qualityDelta: 4,
          trustBonus: 1.1,
          goodwillBonus: 0.9,
          reputationBonus: 2.8,
          boardTrustBonus: 0.9,
          saturationDelta: -0.8,
          segmentTrust: {
            sns: 1.2,
            newFans: 0.8,
            female: 0.5,
          },
          segmentSize: {
            sns: 260,
            newFans: 180,
          },
          memberEffects: {
            [standout.id]: {
              fameGain: 18,
              confidenceChange: 3.2,
              moraleChange: 2.4,
              queueEvents: [
                {
                  type: 'live_viral_clip',
                  source: 'liveEngine',
                  eventId: entry.id,
                  title: entry.title,
                },
              ],
              notes: ['A viral MC clip opened up new media momentum.'],
            },
          },
        },
      });
    }
  }

  const blackholeChance = clamp(0.015 + Math.max(0, 61 - varietyAverage) / 220 + num(pressure.totalRisk, 0) / 720, 0.015, 0.24);
  if (rng.roll('mc:blackhole') > blackholeChance) return null;

  return createLiveIncident(entry, {
    type: 'mc_blackhole',
    outcome: 'cold_silence',
    severity: 'moderate',
    risk: round2(num(pressure.totalRisk, 0)),
    message: `${entry.title || 'The live'} hit a dead MC stretch and the room went noticeably cold.`,
    modifiers: {
      qualityDelta: -8,
      attendancePenalty: 0.05,
      trustPenalty: 0.9,
      goodwillPenalty: 1.3,
      reputationPenalty: 0.5,
      moralePenalty: 0.8,
    },
  });
}

function maybeCreateUnderstudyMiracle(entry, participants, performers, performance, rng) {
  if (entry.subtype === 'theater') return null;
  const centerId = String(entry.centerId || '').trim();
  if (!centerId) return null;

  const blockedCenter = participants.blockedMembers.find((item) => item.memberId === centerId);
  if (!blockedCenter) return null;

  const candidate = [...performers]
    .filter((member) => hasAnyTrait(member, ['Hard Worker', 'High Work Rate']))
    .map((member) => ({
      member,
      currentAbility: normalizeAbilityToTwentyScale(resolveMemberCurrentAbility(member)),
    }))
    .filter((item) => Number.isFinite(item.currentAbility) && item.currentAbility <= 11.5)
    .sort((left, right) => left.currentAbility - right.currentAbility)[0];

  if (!candidate) return null;

  const triggerChance = clamp(0.08 + Math.max(0, 12 - candidate.currentAbility) / 22 + num(performance.baseQuality, 0) / 700, 0.08, 0.3);
  if (rng.roll('understudy:miracle') > triggerChance) return null;

  const target = candidate.member;
  const targetName = target.profile?.name_ja || target.id;

  return createLiveIncident(entry, {
    type: 'understudy_miracle',
    outcome: 'breakout',
    severity: 'minor',
    risk: round2(46 - candidate.currentAbility * 2.4),
    targetMemberId: target.id,
    targetMemberName: targetName,
    message: `${targetName} stepped in for a missing center and somehow delivered an understudy miracle.`,
    modifiers: {
      qualityDelta: 12,
      attendanceBonus: 0.05,
      trustBonus: 2.2,
      goodwillBonus: 2.4,
      reputationBonus: 2.6,
      segmentSize: {
        veteran: 240,
        kamiOshi: 160,
      },
      segmentTrust: {
        veteran: 1.1,
        kamiOshi: 1.4,
      },
      memberEffects: {
        [target.id]: {
          fameGain: 50,
          confidenceChange: 6.4,
          moraleChange: 5.2,
          notes: ['Delivered an understudy miracle and earned veteran fans.'],
        },
      },
    },
  });
}

function maybeCreateAwakeningIncident(entry, performers, leadPerformer, performance, rng, context = {}) {
  const target = leadPerformer ?? performers[0];
  if (!target) return null;

  const currentAbility = normalizeAbilityToTwentyScale(resolveMemberCurrentAbility(target));
  const potentialAbility = normalizeAbilityToTwentyScale(resolveMemberPotentialAbility(target));
  const abilityGap = Number.isFinite(currentAbility) && Number.isFinite(potentialAbility)
    ? potentialAbility - currentAbility
    : null;

  if (!Number.isFinite(abilityGap) || abilityGap < 4 || currentAbility > 12.5 || num(performance.baseQuality, 0) < 66) {
    return null;
  }

  const triggerChance = clamp(0.05 + abilityGap * 0.045 + Math.max(0, num(performance.baseQuality, 0) - 66) / 280, 0.05, 0.34);
  if (rng.roll('awakening:trigger') > triggerChance) return null;

  const activeUntilTick = Number(context?.tick ?? 0) + 4;
  const targetName = target.profile?.name_ja || target.id;

  return createLiveIncident(entry, {
    type: 'awakening',
    outcome: 'awakened',
    severity: 'minor',
    risk: round2(abilityGap * 8.5),
    targetMemberId: target.id,
    targetMemberName: targetName,
    message: `${targetName} survived a brutal spotlight assignment and awakened on stage.`,
    modifiers: {
      qualityDelta: 6,
      trustBonus: 1.6,
      goodwillBonus: 1.2,
      reputationBonus: 1.1,
      segmentTrust: {
        newFans: 0.6,
        sns: 0.4,
      },
      segmentSize: {
        newFans: 120,
      },
      memberEffects: {
        [target.id]: {
          fameGain: 12,
          confidenceChange: 8,
          moraleChange: 6,
          grantTraits: ['Iron Will'],
          liveAwakening: {
            source: 'liveEngine',
            expMultiplier: 3,
            activeUntilTick,
            activatedAtTick: Number(context?.tick ?? 0),
            label: 'Awakened',
          },
          notes: ['Awakened on stage and entered a rapid-growth state.'],
        },
      },
    },
  });
}

function createLiveIncident(entry = {}, config = {}) {
  return {
    eventId: String(entry.id || ''),
    type: String(config.type || 'generic_incident'),
    outcome: String(config.outcome || ''),
    severity: String(config.severity || 'minor'),
    risk: round2(num(config.risk, 0)),
    targetMemberId: String(config.targetMemberId || ''),
    targetMemberName: String(config.targetMemberName || ''),
    message: String(config.message || `${entry.title || 'Live event'} hit an incident.`),
    modifiers: clonePlainObject(config.modifiers || {}),
  };
}

function summarizeLiveIncidents(incidents = []) {
  const summary = {
    qualityDelta: 0,
    attendancePenalty: 0,
    attendanceBonus: 0,
    costMultiplierDelta: 0,
    trustPenalty: 0,
    trustBonus: 0,
    goodwillPenalty: 0,
    goodwillBonus: 0,
    reputationPenalty: 0,
    reputationBonus: 0,
    boardTrustPenalty: 0,
    boardTrustBonus: 0,
    walletDelta: 0,
    saturationDelta: 0,
    moralePenalty: 0,
    moraleBonus: 0,
    confidencePenalty: 0,
    confidenceBonus: 0,
    loyaltyDelta: 0,
    staminaLossDelta: 0,
    fatigueGainDelta: 0,
    hiddenFatigueGainDelta: 0,
    sorenessGainDelta: 0,
    fanPressureGainDelta: 0,
    forceMaxLoyalty: false,
    memberEffects: {},
    segmentTrust: createZeroSegmentMap(),
    segmentRetention: createZeroSegmentMap(),
    segmentSize: createZeroSegmentMap(),
  };

  incidents.forEach((incident) => {
    const modifiers = incident?.modifiers && typeof incident.modifiers === 'object' ? incident.modifiers : {};

    summary.qualityDelta += num(modifiers.qualityDelta, 0);
    summary.attendancePenalty += num(modifiers.attendancePenalty, 0);
    summary.attendanceBonus += num(modifiers.attendanceBonus, 0);
    summary.costMultiplierDelta += num(modifiers.costMultiplierDelta, 0);
    summary.trustPenalty += num(modifiers.trustPenalty, 0);
    summary.trustBonus += num(modifiers.trustBonus, 0);
    summary.goodwillPenalty += num(modifiers.goodwillPenalty, 0);
    summary.goodwillBonus += num(modifiers.goodwillBonus, 0);
    summary.reputationPenalty += num(modifiers.reputationPenalty, 0);
    summary.reputationBonus += num(modifiers.reputationBonus, 0);
    summary.boardTrustPenalty += num(modifiers.boardTrustPenalty, 0);
    summary.boardTrustBonus += num(modifiers.boardTrustBonus, 0);
    summary.walletDelta += num(modifiers.walletDelta, 0);
    summary.saturationDelta += num(modifiers.saturationDelta, 0);
    summary.moralePenalty += num(modifiers.moralePenalty, 0);
    summary.moraleBonus += num(modifiers.moraleBonus, 0);
    summary.confidencePenalty += num(modifiers.confidencePenalty, 0);
    summary.confidenceBonus += num(modifiers.confidenceBonus, 0);
    summary.loyaltyDelta += num(modifiers.loyaltyDelta, 0);
    summary.staminaLossDelta += num(modifiers.staminaLossDelta, 0);
    summary.fatigueGainDelta += num(modifiers.fatigueGainDelta, 0);
    summary.hiddenFatigueGainDelta += num(modifiers.hiddenFatigueGainDelta, 0);
    summary.sorenessGainDelta += num(modifiers.sorenessGainDelta, 0);
    summary.fanPressureGainDelta += num(modifiers.fanPressureGainDelta, 0);
    summary.forceMaxLoyalty = summary.forceMaxLoyalty || modifiers.forceMaxLoyalty === true;

    mergeSegmentMap(summary.segmentTrust, modifiers.segmentTrust);
    mergeSegmentMap(summary.segmentRetention, modifiers.segmentRetention);
    mergeSegmentMap(summary.segmentSize, modifiers.segmentSize);
    mergeMemberEffectMap(summary.memberEffects, modifiers.memberEffects);
  });

  return {
    ...summary,
    qualityDelta: round2(summary.qualityDelta),
    attendancePenalty: round2(summary.attendancePenalty),
    attendanceBonus: round2(summary.attendanceBonus),
    costMultiplierDelta: round2(summary.costMultiplierDelta),
    trustPenalty: round2(summary.trustPenalty),
    trustBonus: round2(summary.trustBonus),
    goodwillPenalty: round2(summary.goodwillPenalty),
    goodwillBonus: round2(summary.goodwillBonus),
    reputationPenalty: round2(summary.reputationPenalty),
    reputationBonus: round2(summary.reputationBonus),
    boardTrustPenalty: round2(summary.boardTrustPenalty),
    boardTrustBonus: round2(summary.boardTrustBonus),
    walletDelta: round2(summary.walletDelta),
    saturationDelta: round2(summary.saturationDelta),
    moralePenalty: round2(summary.moralePenalty),
    moraleBonus: round2(summary.moraleBonus),
    confidencePenalty: round2(summary.confidencePenalty),
    confidenceBonus: round2(summary.confidenceBonus),
    loyaltyDelta: round2(summary.loyaltyDelta),
    staminaLossDelta: round2(summary.staminaLossDelta),
    fatigueGainDelta: round2(summary.fatigueGainDelta),
    hiddenFatigueGainDelta: round2(summary.hiddenFatigueGainDelta),
    sorenessGainDelta: round2(summary.sorenessGainDelta),
    fanPressureGainDelta: round2(summary.fanPressureGainDelta),
  };
}

function resolveLeadPerformer(entry = {}, performers = []) {
  const centerId = String(entry.centerId || '').trim();
  if (centerId) {
    const explicitCenter = performers.find((member) => member.id === centerId);
    if (explicitCenter) return explicitCenter;
  }

  return [...performers].sort((left, right) => {
    const leftScore =
      abilityOf(left, ['stage_presence', 'stagePresence', 'appeal'], 60) +
      abilityOf(left, ['professionalism', 'consistency'], 56) * 0.4;
    const rightScore =
      abilityOf(right, ['stage_presence', 'stagePresence', 'appeal'], 60) +
      abilityOf(right, ['professionalism', 'consistency'], 56) * 0.4;
    return rightScore - leftScore;
  })[0] ?? null;
}

function resolveTopIncidentSeverity(incidents = []) {
  const order = { major: 3, moderate: 2, minor: 1 };
  return [...incidents]
    .sort((left, right) => (order[right?.severity] || 0) - (order[left?.severity] || 0))[0]?.severity || '';
}

function resolveIncidentInjuryDays(incidents = [], memberId = '') {
  const cleanedId = String(memberId || '').trim();
  if (!cleanedId) return 0;
  return incidents.reduce((highest, incident) => {
    const injuryDays = num(incident?.modifiers?.memberEffects?.[cleanedId]?.injuryDays, 0);
    return Math.max(highest, injuryDays);
  }, 0);
}

function mergeSegmentMap(target = {}, patch = {}) {
  if (!patch || typeof patch !== 'object') return target;
  Object.keys(target).forEach((key) => {
    target[key] = round2(num(target[key], 0) + num(patch[key], 0));
  });
  return target;
}

function mergeMemberEffectMap(target = {}, patch = {}) {
  if (!patch || typeof patch !== 'object') return target;

  Object.entries(patch).forEach(([memberId, effect]) => {
    if (!memberId || !effect || typeof effect !== 'object') return;
    const current = target[memberId] || createEmptyMemberIncidentEffect();
    target[memberId] = {
      moraleChange: round2(num(current.moraleChange, 0) + num(effect.moraleChange, 0)),
      confidenceChange: round2(num(current.confidenceChange, 0) + num(effect.confidenceChange, 0)),
      loyaltyChange: round2(num(current.loyaltyChange, 0) + num(effect.loyaltyChange, 0)),
      staminaLoss: round2(num(current.staminaLoss, 0) + num(effect.staminaLoss, 0)),
      fatigueGain: round2(num(current.fatigueGain, 0) + num(effect.fatigueGain, 0)),
      hiddenFatigueGain: round2(num(current.hiddenFatigueGain, 0) + num(effect.hiddenFatigueGain, 0)),
      sorenessGain: round2(num(current.sorenessGain, 0) + num(effect.sorenessGain, 0)),
      fanPressureGain: round2(num(current.fanPressureGain, 0) + num(effect.fanPressureGain, 0)),
      injuryDays: Math.max(num(current.injuryDays, 0), num(effect.injuryDays, 0)),
      fameGain: round2(num(current.fameGain, 0) + num(effect.fameGain, 0)),
      handshakeGain: round2(num(current.handshakeGain, 0) + num(effect.handshakeGain, 0)),
      notes: uniqueStrings([...(current.notes || []), ...(effect.notes || [])]),
      queueEvents: [...(current.queueEvents || []), ...(Array.isArray(effect.queueEvents) ? effect.queueEvents.map(clonePlainObject) : [])],
      grantTraits: uniqueStrings([...(current.grantTraits || []), ...(effect.grantTraits || [])]),
      liveAwakening: effect.liveAwakening ? clonePlainObject(effect.liveAwakening) : current.liveAwakening,
    };
  });

  return target;
}

function createEmptyMemberIncidentEffect() {
  return {
    moraleChange: 0,
    confidenceChange: 0,
    loyaltyChange: 0,
    staminaLoss: 0,
    fatigueGain: 0,
    hiddenFatigueGain: 0,
    sorenessGain: 0,
    fanPressureGain: 0,
    injuryDays: 0,
    fameGain: 0,
    handshakeGain: 0,
    notes: [],
    queueEvents: [],
    grantTraits: [],
    liveAwakening: null,
  };
}

function createZeroSegmentMap() {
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

function pushIncident(target = [], incident = null) {
  if (!incident) return target;
  target.push(incident);
  return target;
}

function seededUnitInterval(seed = '') {
  let hash = 2166136261;
  const text = String(seed);
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10000) / 10000;
}

function hasAnyTrait(member, candidateTraits = []) {
  const traits = [
    ...(Array.isArray(member?.traits) ? member.traits : []),
    ...(Array.isArray(member?.tags) ? member.tags : []),
    ...(Array.isArray(member?.gameplay?.hiddenTraitSeeds) ? member.gameplay.hiddenTraitSeeds : []),
    ...(Array.isArray(member?.personality?.traits) ? member.personality.traits.flatMap((item) => [item?.key, item?.label]) : []),
  ]
    .map((item) => String(item ?? '').trim().toLowerCase())
    .filter(Boolean);

  return candidateTraits.some((trait) => traits.includes(String(trait).trim().toLowerCase()));
}

function resolveMemberCurrentAbility(member) {
  const candidates = [
    member?.attributes?.current_ability,
    member?.attributes?.currentAbility,
    member?.attributes?.CA,
  ];
  for (const candidate of candidates) {
    const parsed = Number(candidate);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function resolveMemberPotentialAbility(member) {
  const candidates = [
    member?.attributes?.potential_ability,
    member?.attributes?.potentialAbility,
    member?.attributes?.PA,
  ];
  for (const candidate of candidates) {
    const parsed = Number(candidate);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeAbilityToTwentyScale(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return numeric <= 20 ? clampRange(numeric, 0, 20) : clampRange(numeric / 5, 0, 20);
}

export function calculateLiveAttendance(entry = {}, profile = LIVE_TYPE_PROFILE.generic, viability = {}, performance = {}, incidents = []) {
  if (viability.status === LIVE_SETTLEMENT_STATUS.cancelled) {
    return {
      capacity: roundInt(resolveLiveCapacity(entry, profile)),
      attendanceRate: 0,
      actualAttendance: 0,
    };
  }

  const capacity = roundInt(resolveLiveCapacity(entry, profile));
  const incidentSummary = performance.incidentSummary ?? summarizeLiveIncidents(incidents);

  const rate =
    profile.attendanceBias +
    num(entry.ticketPush, 0) * 0.0021 +
    num(entry.visibility, 0) * 0.0016 +
    (num(performance.quality, 0) - 60) * 0.0032 -
    num(incidentSummary.attendancePenalty, 0) +
    num(incidentSummary.attendanceBonus, 0) -
    (viability.status === LIVE_SETTLEMENT_STATUS.partial ? 0.08 : 0);

  const attendanceRate = clamp(rate, 0.18, 1);

  return {
    capacity,
    attendanceRate: round2(attendanceRate),
    actualAttendance: roundInt(capacity * attendanceRate),
  };
}

export function calculateLiveFinance(entry = {}, profile = LIVE_TYPE_PROFILE.generic, attendance = {}, participants = {}, incidents = [], staffSupport = {}) {
  const performerCount = participants.performerIds.length;
  const incidentSummary = summarizeLiveIncidents(incidents);
  const incidentCostMultiplier = clamp(
    1 + num(incidentSummary.costMultiplierDelta, 0),
    0.82,
    1.8
  );

  const capacity = num(attendance.capacity, profile.baseCapacity);
  const attendanceCount = num(attendance.actualAttendance, 0);
  const attendanceRatio = capacity > 0 ? attendanceCount / capacity : 0;
  const merchAttach = clamp(0.1 + num(entry.ticketPush, 0) * 0.0018 + attendanceRatio * 0.12, 0, 0.42);
  const ancillaryRevenue = attendanceCount * profile.ticketPrice * merchAttach * (entry.subtype === 'handshake' ? 0.52 : 0.28);
  const revenueBooked = round2(attendanceCount * profile.ticketPrice + ancillaryRevenue);

  const staffingDiscount = clamp(num(staffSupport.normalizedLiveQuality, 0) * 0.004, 0, 0.18);
  const costBooked = round2(
    (
      profile.costBase +
      performerCount * profile.costPerCast +
      num(entry.scale, 1) * 32000 +
      num(entry.visibility, 0) * 1100
    ) *
      incidentCostMultiplier *
      (1 - staffingDiscount)
  );

  return {
    revenueBooked,
    costBooked,
    netChange: round2(revenueBooked - costBooked),
    metadata: {
      eventId: String(entry.id || ''),
      subtype: entry.subtype || 'generic',
      attendance: attendanceCount,
      capacity,
      performerCount,
      incidentSeverity: resolveTopIncidentSeverity(incidents),
      incidentTypes: incidents.map((incident) => incident.type),
    },
  };
}

export function calculateLiveFanImpact(entry = {}, profile = LIVE_TYPE_PROFILE.generic, viability = {}, performance = {}, attendance = {}, incidents = [], styleEvaluation = null) {
  const attendanceRatio = num(attendance.capacity, 0) > 0
    ? num(attendance.actualAttendance, 0) / num(attendance.capacity, 1)
    : 0;
  const incidentSummary = performance.incidentSummary ?? summarizeLiveIncidents(incidents);
  const styleFactor = Math.max(0.82, num(styleEvaluation?.score, performance?.styleTrendFit, 60) / 82);

  const trust =
    profile.trustBase * styleFactor +
    (num(performance.quality, 0) - 62) * 0.055 +
    attendanceRatio * 1.35 -
    num(incidentSummary.trustPenalty, 0) +
    num(incidentSummary.trustBonus, 0) -
    (viability.status === LIVE_SETTLEMENT_STATUS.partial ? 1.2 : 0) -
    (viability.status === LIVE_SETTLEMENT_STATUS.cancelled ? 6.5 : 0);

  const goodwill =
    profile.goodwillBase * styleFactor +
    (num(performance.quality, 0) - 60) * 0.05 +
    attendanceRatio * 1.15 -
    num(incidentSummary.goodwillPenalty, 0) +
    num(incidentSummary.goodwillBonus, 0);

  const reputation =
    profile.reputationBase * styleFactor +
    (num(performance.quality, 0) - 60) * 0.06 +
    num(entry.visibility, 0) * 0.015 -
    num(incidentSummary.reputationPenalty, 0) +
    num(incidentSummary.reputationBonus, 0);

  const boardTrust =
    (reputation * 0.42 + trust * 0.22) -
    num(incidentSummary.boardTrustPenalty, 0) +
    num(incidentSummary.boardTrustBonus, 0);

  const wallet =
    profile.walletBase +
    Math.min(0, (attendanceRatio - 0.72) * -0.65) +
    (entry.subtype === 'handshake' ? -0.35 : 0) +
    num(incidentSummary.walletDelta, 0);

  const saturation = profile.saturation + num(entry.ticketPush, 0) * 0.015 + num(incidentSummary.saturationDelta, 0);

  return {
    trust: round2(trust),
    goodwill: round2(goodwill),
    reputation: round2(reputation),
    boardTrust: round2(boardTrust),
    wallet: round2(wallet),
    saturation: round2(saturation),
    segmentTrust: { ...incidentSummary.segmentTrust },
    segmentRetention: { ...incidentSummary.segmentRetention },
    segmentSize: { ...incidentSummary.segmentSize },
  };
}

export function calculateLiveMemberImpact(entry = {}, profile = LIVE_TYPE_PROFILE.generic, participants = {}, incidents = [], performance = {}, styleEvaluation = null) {
  const performers = participants.performers.map((item) => item.member);
  const qualityFactor = Math.max(0.7, num(performance.quality, 60) / 70);
  const incidentSummary = performance.incidentSummary ?? summarizeLiveIncidents(incidents);
  const styleFactor = Math.max(0.84, num(styleEvaluation?.score, performance?.styleTrendFit, 60) / 82);

  return {
    performers: performers.map((member) => {
      const recoveryLiveModifier = resolveRecoveryPlanLiveModifier(member, entry, profile);
      return {
        memberId: member.id,
        subtype: entry.subtype || 'generic',
        fameGain: round2(
          profile.fameGain * qualityFactor * styleFactor +
            num(entry.visibility, 0) * 0.012 +
            num(incidentSummary.memberEffects?.[member.id]?.fameGain, 0)
        ),
        handshakeGain: round2(
          (entry.subtype === 'handshake' ? 3.2 * qualityFactor * styleFactor : 0.8 * qualityFactor * styleFactor) +
            num(incidentSummary.memberEffects?.[member.id]?.handshakeGain, 0)
        ),
        workloadGain: round2(num(entry.workload, 0) * profile.fatigueWeight * recoveryLiveModifier.workloadFactor),
        moraleChange: round2(
          2.2 +
          Math.max(0, num(performance.quality, 0) - 60) * 0.04 -
          num(incidentSummary.moralePenalty, 0) +
          num(incidentSummary.moraleBonus, 0) +
          (styleFactor - 1) * 2.2 +
          num(incidentSummary.memberEffects?.[member.id]?.moraleChange, 0) +
          recoveryLiveModifier.moraleChange
        ),
        confidenceChange: round2(
          1.4 +
          Math.max(0, num(performance.quality, 0) - 58) * 0.035 -
          num(incidentSummary.confidencePenalty, 0) +
          num(incidentSummary.confidenceBonus, 0) +
          (styleFactor - 1) * 1.8 +
          num(incidentSummary.memberEffects?.[member.id]?.confidenceChange, 0) +
          recoveryLiveModifier.confidenceChange
        ),
        loyaltyChange: round2(
          (entry.subtype === 'concert'
            ? 1.2
            : entry.subtype === 'theater'
              ? 0.8
              : 0.5) +
            num(incidentSummary.loyaltyDelta, 0) +
            num(incidentSummary.memberEffects?.[member.id]?.loyaltyChange, 0) +
            (incidentSummary.forceMaxLoyalty
              ? Math.max(0, 100 - num(member?.status?.loyalty, 0))
              : 0)
        ),
        staminaLoss: round2((
          num(entry.workload, 0) * 2.6 * profile.fatigueWeight +
            num(incidentSummary.staminaLossDelta, 0) +
            num(incidentSummary.memberEffects?.[member.id]?.staminaLoss, 0)
        ) * recoveryLiveModifier.loadFactor),
        fatigueGain: round2((
          num(entry.workload, 0) * 1.5 * profile.fatigueWeight +
            num(incidentSummary.fatigueGainDelta, 0) +
            num(incidentSummary.memberEffects?.[member.id]?.fatigueGain, 0)
        ) * recoveryLiveModifier.loadFactor),
        hiddenFatigueGain: round2((
          num(entry.workload, 0) * 0.95 * profile.fatigueWeight +
            num(incidentSummary.hiddenFatigueGainDelta, 0) +
            num(incidentSummary.memberEffects?.[member.id]?.hiddenFatigueGain, 0)
        ) * recoveryLiveModifier.loadFactor),
        sorenessGain: round2((
          num(entry.workload, 0) * 0.8 * profile.fatigueWeight +
            num(incidentSummary.sorenessGainDelta, 0) +
            num(incidentSummary.memberEffects?.[member.id]?.sorenessGain, 0)
        ) * recoveryLiveModifier.loadFactor),
        fanPressureGain: round2(
          num(entry.visibility, 0) * 0.035 +
            num(entry.scale, 1) * 0.75 +
            num(incidentSummary.fanPressureGainDelta, 0) +
            num(incidentSummary.memberEffects?.[member.id]?.fanPressureGain, 0)
        ),
        incidentInjuryDays: Math.max(
          resolveIncidentInjuryDays(incidents, member.id),
          num(incidentSummary.memberEffects?.[member.id]?.injuryDays, 0)
        ),
        notes: [
          ...(incidentSummary.memberEffects?.[member.id]?.notes ?? []),
          ...recoveryLiveModifier.notes,
        ],
        queueEvents: [...(incidentSummary.memberEffects?.[member.id]?.queueEvents ?? [])],
        grantTraits: [...(incidentSummary.memberEffects?.[member.id]?.grantTraits ?? [])],
        liveAwakening: incidentSummary.memberEffects?.[member.id]?.liveAwakening ?? null,
      };
    }),
  };
}

function settleCurtainMc(member, attendance, impact, returning) {
  const rushed = member.attributes.talk < 15 || member.status.stamina < 55;
  const wave = attendance?.attendanceRate >= 0.8;
  const steady = member.attributes.pressure + member.attributes.talk >= 22 && impact.moraleChange >= 0;
  const recalled = returning && member.status.stamina >= 35 && impact.moraleChange >= 0;
  const opening = recalled ? '佢舉起支咪，記得上次停嗰一拍，今次開口之前就留定。' :
    returning ? '佢記得要等一拍，但支咪一到手，第一句又講快咗。' : rushed ? '「今日真係好多謝大家……」頭兩句一口氣滑咗過去。' : '佢等掌聲細落嚟，先慢慢講第一句多謝。';
  const moment = wave ? '尾排有人舉高手揮咗兩下。' : '收尾嗰陣，台邊傳嚟兩下掌聲。';
  const thanks = returning
    ? (wave ? '尾排嗰位，我見到你揮手呀。出門口小心啲，路上見。' : '台邊嗰兩下，我聽到呀。多謝你哋陪我哋唱到尾。')
    : '我見到你哋呀。多謝你哋留到最後。';
  const ending = steady ? '佢停咗一拍，抬起頭：「'+thanks+'」' : '佢望過去點咗頭，最後嗰句多謝講得有啲細聲。';
  const memory = (recalled ? '今次開口之前，我記得留返一拍。' : returning || rushed ? '我一開口就將頭兩句黐埋咗。' : '我記得自己等到掌聲靜咗先開口。')+
    (wave ? '尾排嗰隻手揮咗兩下，' : '台邊嗰兩下掌聲一響，')+
    (steady ? (returning ? '我停咗一拍，先望住嗰邊講：「'+thanks+'」' : '我停咗一拍，先夠膽望住大家講埋最後嗰句。') : '我淨係識點頭。下次想講大聲啲，等佢哋聽得清楚。');
  return {opening,moment,ending,memory};
}

export function applyLiveMemberImpact(gameState, entry = {}, memberImpact = {}, context = {}, attendance) {
  const moraleDrops = [];
  const loyaltyDrops = [];
  const injuredMembers = [];

  coerceArray(memberImpact.performers).forEach((impact) => {
    const member = getMember(gameState, impact.memberId);
    if (!member) return;

    const skills = ['fanEvent', 'handshake'].includes(entry.subtype) ? ['fan_service', 'talk'] : ['stage_presence', 'dance', 'vocal'];
    developFromAppearance(member, skills, growthContext(gameState, entry.id));

    member.seasonal.recentWorkload = num(member.seasonal.recentWorkload) + num(impact.workloadGain);
    member.seasonal.recentAppearances = num(member.seasonal.recentAppearances) + 1;
    member.seasonal.recentMediaExposure = num(member.seasonal.recentMediaExposure) + Math.max(0, num(entry.visibility, 0) * 0.08);
    member.seasonal.liveAppearancesThisTick = num(member.seasonal.liveAppearancesThisTick) + 1;
    member.seasonal.lastMajorPushAtTick = Number(gameState?.meta?.tick ?? 0);

    member.status.stamina = clamp100(num(member.status.stamina) - num(impact.staminaLoss));
    member.status.fatigue = clamp100(num(member.status.fatigue) + num(impact.fatigueGain));
    member.status.hiddenFatigue = clamp100(num(member.status.hiddenFatigue) + num(impact.hiddenFatigueGain));
    member.status.soreness = clamp100(num(member.status.soreness) + num(impact.sorenessGain));
    member.status.morale = clamp100(num(member.status.morale) + num(impact.moraleChange));
    member.status.confidence = clamp100(num(member.status.confidence) + num(impact.confidenceChange));
    member.status.loyalty = clamp100(num(member.status.loyalty) + num(impact.loyaltyChange));
    member.status.fanPressure = clamp100(num(member.status.fanPressure) + num(impact.fanPressureGain));
    member.status.currentCondition = resolveLiveConditionTag(member);

    if (num(impact.incidentInjuryDays) > 0) {
      member.status.injuryDays = Math.max(num(member.status.injuryDays), roundInt(impact.incidentInjuryDays));
      member.status.currentCondition = 'injured';
      injuredMembers.push(member.id);
    }

    if (num(impact.moraleChange) < 0) moraleDrops.push(member.id);
    if (num(impact.loyaltyChange) < 0) loyaltyDrops.push(member.id);

    member.market.fame = clampRange(num(member.market.fame) + num(impact.fameGain), 0, 200);
    member.market.mediaHeat = clampRange(num(member.market.mediaHeat) + num(entry.visibility, 0) * 0.08 + num(impact.fameGain) * 0.5, 0, 200);
    member.market.handshakePower = clampRange(num(member.market.handshakePower) + num(impact.handshakeGain), 0, 200);
    member.market.salesMomentum = clampRange(num(member.market.salesMomentum) + num(entry.ticketPush, 0) * 0.04 + num(impact.fameGain) * 0.35, 0, 200);

    if (!Array.isArray(member.traits)) member.traits = [];
    member.traits = uniqueStrings([...(member.traits || []), ...(impact.grantTraits || [])]);

    if (!member.gameplay || typeof member.gameplay !== 'object') member.gameplay = {};
    if (impact.liveAwakening && typeof impact.liveAwakening === 'object') {
      member.gameplay.liveAwakening = {
        ...(member.gameplay.liveAwakening || {}),
        ...clonePlainObject(impact.liveAwakening),
      };
    }

    if (!member.queues || typeof member.queues !== 'object') member.queues = {};
    if (!Array.isArray(member.queues?.pendingEvents)) {
      member.queues.pendingEvents = [];
    }
    (impact.queueEvents || []).forEach((queueEvent) => {
      member.queues.pendingEvents.push({
        ...clonePlainObject(queueEvent),
        tick: Number(gameState?.meta?.tick ?? 0),
        dateKey: String(entry.dateKey || gameState?.meta?.date || ''),
      });
    });
    if (member.queues.pendingEvents.length > 20) {
      member.queues.pendingEvents = member.queues.pendingEvents.slice(-20);
    }

    if (!Array.isArray(member.status.notes)) member.status.notes = [];
    (impact.notes || []).forEach((note) => {
      if (!note || member.status.notes.includes(note)) return;
      member.status.notes.push(note);
    });
    if (member.status.notes.length > 16) {
      member.status.notes = member.status.notes.slice(-16);
    }

    if (!member.history || typeof member.history !== 'object') member.history = {};
    if (!Array.isArray(member.history.stageLives)) member.history.stageLives = [];
    member.history.stageLives.push({
      ...(entry.metadata?.voiceMcId === member.id ? {curtainMc:settleCurtainMc(member, attendance, impact, entry.metadata.voiceMcReturn)} : {}),
      eventId: entry.id,
      title: entry.title,
      subtype: entry.subtype,
      dateKey: entry.dateKey,
      tick: Number(gameState?.meta?.tick ?? 0),
      visibility: round2(num(entry.visibility, 0)),
      workload: round2(num(entry.workload, 0)),
      impact: {
        fameGain: round2(num(impact.fameGain)),
        moraleChange: round2(num(impact.moraleChange)),
        staminaLoss: round2(num(impact.staminaLoss)),
      },
      notes: [...(impact.notes || [])],
      specialTraits: [...(impact.grantTraits || [])],
    });

    if (member.history.stageLives.length > 32) {
      member.history.stageLives = member.history.stageLives.slice(-32);
    }
  });

  return {
    moraleDrops: uniqueStrings(moraleDrops),
    loyaltyDrops: uniqueStrings(loyaltyDrops),
    injuredMembers: uniqueStrings(injuredMembers),
  };
}
export function queueLiveSettlementEntries(gameState, entry = {}, financePayload = {}, context = {}) {
  const phaseKey = 'live';

  const queuedEntries = queueLiveFinanceSettlement(
    gameState,
    entry,
    {
      phase: phaseKey,
      costBooked: round2(financePayload.costBooked),
      revenueBooked: round2(financePayload.revenueBooked),
      netChange: round2(financePayload.netChange),
      metadata: {
        eventId: entry.id,
        title: entry.title,
        subtype: entry.subtype,
        queuedAtTick: Number(gameState?.meta?.tick ?? 0),
        ...(financePayload.metadata ?? {}),
      },
    },
    {
      context,
      phase: phaseKey,
      bookedBy: 'liveEngine',
      dedupeBase: `live:${entry.id}:${phaseKey}`,
    }
  );

  entry.finance = {
    ...(entry.finance || {}),
    bookedCost: round2(num(entry.finance?.bookedCost) + num(financePayload.costBooked)),
    bookedRevenue: round2(num(entry.finance?.bookedRevenue) + num(financePayload.revenueBooked)),
    netBooked: round2(num(entry.finance?.netBooked) + num(financePayload.netChange)),
    pendingEntryIds: uniqueStrings([
      ...(entry.finance?.pendingEntryIds || []),
      ...queuedEntries.map((financeEntry) => financeEntry.id),
    ]),
    bookedPhases: uniqueStrings([
      ...(entry.finance?.bookedPhases || []),
      phaseKey,
    ]),
    lastQueuedTick: Number(gameState?.meta?.tick ?? 0),
  };

  return queuedEntries;
}

export function persistLiveOutcome(gameState, entry = {}, outcome = {}, financeEntries = []) {
  entry.status = outcome.summary.status === LIVE_SETTLEMENT_STATUS.cancelled ? 'cancelled' : 'completed';
  entry.completedAtTick = Number(gameState?.meta?.tick ?? 0);
  entry.completedAtDate = String(gameState?.meta?.date || '');
  entry.availableMemberIds = [...(outcome.participants.performerIds || [])];
  entry.blockedMemberIds = uniqueStrings([
    ...(entry.blockedMemberIds || []),
    ...outcome.participants.blockedMembers.map((item) => item.memberId),
  ]);
  entry.memberIds = [...(outcome.participants.performerIds || [])];
  entry.liveSettlement = {
    version: LIVE_ENGINE_VERSION,
    status: outcome.summary.status,
    minimumCast: outcome.participants.minimum,
    emergencyCalls: (outcome.participants.calls ?? []).map(clonePlainObject),
    blockedReasonsByMember: Object.fromEntries(
      (entry.requestedMemberIds ?? []).concat(outcome.participants.blockedMembers.map(item => item.memberId))
        .filter(id => !outcome.participants.performerIds.includes(id))
        .map(id => {
          const schedule = getMember(gameState, id)?.queues?.pendingEvents?.find(item => item.eventId === entry.id);
          const blocked = outcome.participants.blockedMembers.find(item => item.memberId === id);
          return [id, [...new Set([...(schedule?.blockedReasons ?? []), ...(blocked?.reasons ?? [])])]];
        })
    ),
    attendance: clonePlainObject(outcome.attendance),
    performance: clonePlainObject(outcome.performance),
    styleDemand: clonePlainObject(outcome.styleDemand),
    styleEvaluation: clonePlainObject(outcome.styleEvaluation),
    incidents: outcome.incidents.map(clonePlainObject),
    fanImpact: clonePlainObject(outcome.fanImpact),
    finance: {
      ...clonePlainObject(outcome.finance),
      queuedEntryIds: financeEntries.map((item) => item.id),
    },
  };

  if (!gameState.records) gameState.records = {};
  if (!Array.isArray(gameState.records.liveHistory)) gameState.records.liveHistory = [];
  if (!Array.isArray(gameState.records.liveIncidents)) gameState.records.liveIncidents = [];
  if (!Array.isArray(gameState.records.liveAttendance)) gameState.records.liveAttendance = [];

  gameState.records.liveHistory.push({
    ...(entry.metadata?.printedSetlist ? {printedSetlist:entry.metadata.printedSetlist} : {}),
    ...(entry.metadata?.songParts?.length ? {songParts:entry.metadata.songParts.map(p=>({...clonePlainObject(p),performed:['held','partial'].includes(outcome.summary.status) && p.pair.every(id=>outcome.participants.performerIds.includes(id))}))} : {}),
    ...(entry.metadata?.setlist ? { setlist: entry.metadata.setlist } : {}),
    ...(entry.metadata?.theaterSize ? { performerIds: [...outcome.participants.performerIds] } : {}),
    eventId: entry.id,
    title: entry.title,
    subtype: entry.subtype,
    dateKey: entry.dateKey,
    status: outcome.summary.status,
    performerCount: outcome.summary.performerCount,
    blockedCount: outcome.summary.blockedCount,
    minimumCast: outcome.participants.minimum,
    emergencyCalls: (outcome.participants.calls ?? []).map(clonePlainObject),
    attendance: roundInt(outcome.attendance.actualAttendance),
    ticketPush: round2(num(entry.ticketPush, 0)),
    quality: round2(num(outcome.performance?.quality, 0)),
    styleDemandKey: clean(outcome.styleDemand?.key || entry?.metadata?.styleDemand?.key),
    styleDemandLabel: clean(outcome.styleDemand?.label || entry?.metadata?.styleDemand?.label),
    styleTrendFit: round2(num(outcome.styleEvaluation?.score, outcome.performance?.styleTrendFit, 0)),
    styleDominantQuadrant: clean(outcome.styleEvaluation?.dominantQuadrant),
    incidentCount: outcome.incidents.length,
    tick: Number(gameState?.meta?.tick ?? 0),
  });

  gameState.records.liveAttendance.push({
    eventId: entry.id,
    title: entry.title,
    dateKey: entry.dateKey,
    attendance: roundInt(outcome.attendance.actualAttendance),
    capacity: roundInt(outcome.attendance.capacity),
    attendanceRate: round2(num(outcome.attendance.attendanceRate, 0)),
  });

  outcome.incidents.forEach((incident) => {
    gameState.records.liveIncidents.push({
      ...clonePlainObject(incident),
      title: entry.title,
      dateKey: entry.dateKey,
      tick: Number(gameState?.meta?.tick ?? 0),
    });
  });

  trimRecordHistory(gameState.records.liveHistory, 160);
  trimRecordHistory(gameState.records.liveAttendance, 160);
  trimRecordHistory(gameState.records.liveIncidents, 80);
}

export function refreshUpcomingLivesView(gameState) {
  if (!gameState?.schedules) return [];

  gameState.schedules.upcomingLives = gameState.schedules.calendar
    .filter((entry) => isLiveScheduleEntry(entry))
    .filter((entry) => entry.status !== 'completed' && entry.status !== 'cancelled')
    .sort(compareLiveEntries);

  return gameState.schedules.upcomingLives;
}

function resolveLiveTypeProfile(subtype) {
  return LIVE_TYPE_PROFILE[subtype] || LIVE_TYPE_PROFILE.generic;
}

function resolveMinimumCast(profile, requestedCount) {
  if (requestedCount <= 0) return profile.minCast;
  return Math.min(requestedCount, profile.minCast);
}

function averageLiveAbilities(members = []) {
  return {
    dance: averageValue(members.map((member) => abilityOf(member, ['dance', 'performance', 'bodyControl'], 58))),
    vocal: averageValue(members.map((member) => abilityOf(member, ['vocal', 'singing'], 56))),
    stagePresence: averageValue(members.map((member) => abilityOf(member, ['stage_presence', 'presence', 'appeal'], 60))),
    professionalism: averageValue(members.map((member) => abilityOf(member, ['professionalism', 'consistency', 'discipline'], 58))),
    teamwork: averageValue(members.map((member) => abilityOf(member, ['teamwork', 'coordination', 'adaptability'], 56))),
    fanService: averageValue(members.map((member) => abilityOf(member, ['fan_service', 'service', 'hospitality'], 58))),
    talk: averageValue(members.map((member) => abilityOf(member, ['talk', 'mc', 'variety_sense'], 55))),
    stamina: averageValue(members.map((member) => num(member?.status?.stamina, 80))),
  };
}

function resolveLiveCapacity(entry, profile) {
  if (entry.subtype === 'theater' && (entry.source === 'storyMode:autoTheater' || /AKB48\s*劇場/i.test(entry.venue ?? ''))) {
    return Math.min(250, num(entry.capacity, 0) > 0 ? roundInt(entry.capacity) : 250);
  }
  if (num(entry.capacity, 0) > 0) return roundInt(entry.capacity);
  return roundInt(
    profile.baseCapacity +
      num(entry.scale, 1) * (entry.subtype === 'concert' ? 180 : 28) +
      num(entry.visibility, 0) * (entry.subtype === 'concert' ? 4.4 : 1.1)
  );
}

function isLiveScheduleEntry(entry = {}) {
  return entry?.kind === 'live' && entry?.status !== 'cancelled' && entry?.status !== 'completed';
}

function isLiveEntryDue(entry = {}, referenceDate, windowEnd) {
  const dateKey = normalizeDateKey(entry.dateKey || entry.startsAt);
  if (!dateKey) return false;
  return dateKey <= windowEnd && dateKey >= referenceDate;
}

function hasSameDayEventCollision(member, entry = {}) {
  const dateKey = normalizeDateKey(entry.dateKey || entry.startsAt);
  if (!dateKey) return false;

  return coerceArray(member?.queues?.pendingEvents).some((queueItem) => {
    if (!queueItem || queueItem.eventId === entry.id) return false;
    return normalizeDateKey(queueItem.dateKey) === dateKey;
  });
}

function matchesRoleHint(role = '', hints = []) {
  return hints.some((hint) => role.includes(hint));
}

function compareLiveEntries(left = {}, right = {}) {
  const leftDate = normalizeDateKey(left.dateKey || left.startsAt);
  const rightDate = normalizeDateKey(right.dateKey || right.startsAt);

  if (leftDate !== rightDate) return leftDate.localeCompare(rightDate);

  return String(left.id || '').localeCompare(String(right.id || ''));
}

function resolveLiveConditionTag(member) {
  if (num(member?.status?.injuryDays, 0) > 0) return 'injured';
  if (num(member?.status?.stamina, 100) <= 22) return 'exhausted';
  if (num(member?.status?.fatigue, 0) >= 65 || num(member?.status?.hiddenFatigue, 0) >= 60) return 'heavy';
  return 'fit';
}

function isRecoveryPlanLiveRestricted(member, entry = {}, profile = LIVE_TYPE_PROFILE.generic) {
  const stamina = num(member?.status?.stamina, 100);
  const fatigue = num(member?.status?.fatigue, 0);
  const hiddenFatigue = num(member?.status?.hiddenFatigue, 0);
  const workload = num(entry?.workload, 0);
  const fatigueWeight = num(profile?.fatigueWeight, 1);
  return workload >= 3.8 ||
    (fatigueWeight >= 1.35 && workload >= 2.6) ||
    stamina <= 24 ||
    fatigue >= 76 ||
    hiddenFatigue >= 82;
}

function resolveRecoveryPlanLiveModifier(member, entry = {}, profile = LIVE_TYPE_PROFILE.generic) {
  if (!getMedicalRecoveryPlan(member)) {
    return {
      loadFactor: 1,
      workloadFactor: 1,
      moraleChange: 0,
      confidenceChange: 0,
      notes: [],
    };
  }

  const lowImpactAppearance = num(entry?.workload, 0) <= 1.4 && num(profile?.fatigueWeight, 1) <= 1;
  if (lowImpactAppearance) {
    return {
      loadFactor: 0.72,
      workloadFactor: 0.68,
      moraleChange: 0.7,
      confidenceChange: 0.4,
      notes: ['Medical pacing turned this into a controlled comeback appearance.'],
    };
  }

  return {
    loadFactor: 0.86,
    workloadFactor: 0.82,
    moraleChange: 0.1,
    confidenceChange: 0,
    notes: ['Performed under medical monitoring with a reduced load plan.'],
  };
}

function createLiveDelta() {
  return {
    livesCompleted: 0,
    fanTrustChange: 0,
    goodwillChange: 0,
    reputationChange: 0,
    boardTrustChange: 0,
    walletIndexChange: 0,
    financeEntriesQueued: 0,
    revenueBooked: 0,
    costsBooked: 0,
    totalAttendance: 0,
    incidentCount: 0,
    moraleDrops: [],
    loyaltyDrops: [],
    injuredMembers: [],
  };
}

function ensureReportShape(report) {
  if (!Array.isArray(report.warnings)) report.warnings = [];
  if (!report.stats || typeof report.stats !== 'object') report.stats = {};
  return report;
}

function trimRecordHistory(items = [], maxLength = 120) {
  if (!Array.isArray(items) || items.length <= maxLength) return items;
  items.splice(0, items.length - maxLength);
  return items;
}

function abilityOf(member, keys = [], fallback = 50) {
  const attributes = member?.attributes || {};
  for (const key of keys) {
    if (Number.isFinite(Number(attributes[key]))) {
      return Number(attributes[key]);
    }
  }
  return fallback;
}

function averageValue(values = []) {
  const valid = coerceArray(values).map((value) => Number(value)).filter(Number.isFinite);
  if (valid.length === 0) return 0;
  return round2(valid.reduce((sum, value) => sum + value, 0) / valid.length);
}

function addDaysToDateKey(dateKey, days = 7) {
  const safeDate = normalizeDateKey(dateKey);
  if (!safeDate) return '';
  const date = new Date(`${safeDate}T00:00:00`);
  date.setDate(date.getDate() + Math.max(0, Math.round(num(days, 7)) - 1));
  return date.toISOString().slice(0, 10);
}

function normalizeTickDays(value) {
  const parsed = Math.round(num(value, 7));
  return parsed > 0 ? parsed : 7;
}

function normalizeDateKey(value) {
  const source = String(value || '').trim();
  if (!source) return '';
  const match = source.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;

  const date = new Date(source);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function clonePlainObject(value) {
  if (!value || typeof value !== 'object') return {};
  return JSON.parse(JSON.stringify(value));
}

function coerceArray(value) {
  return Array.isArray(value) ? value : [];
}

function uniqueStrings(values = []) {
  return [...new Set(coerceArray(values).map((value) => String(value ?? '').trim()).filter(Boolean))];
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

function roundInt(value) {
  return Math.max(0, Math.round(num(value)));
}

function clamp(value, min, max) {
  return Math.min(Math.max(num(value), min), max);
}

function clamp100(value) {
  return clamp(value, 0, 100);
}

function clampRange(value, min, max) {
  return clamp(value, min, max);
}

function pushUnique(target, value) {
  if (!value) return target;
  if (!target.includes(value)) target.push(value);
  return target;
}

export default {
  LIVE_ENGINE_VERSION,
  LIVE_SETTLEMENT_STATUS,
  LIVE_TYPE_PROFILE,
  runLivePhase,
  ensureLiveRuntimeState,
  collectDueLiveEntries,
  settleLiveEntry,
  applyLiveOutcome,
  resolveLiveParticipants,
  evaluateLiveMemberAvailability,
  evaluateLiveStaffSupport,
  evaluateLiveViability,
  calculateLivePerformance,
  evaluateLiveIncidents,
  calculateLiveAttendance,
  calculateLiveFinance,
  calculateLiveFanImpact,
  calculateLiveMemberImpact,
  applyLiveMemberImpact,
  queueLiveSettlementEntries,
  persistLiveOutcome,
  refreshUpcomingLivesView,
};
