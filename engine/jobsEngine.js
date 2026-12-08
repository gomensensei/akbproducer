import { growthContext, developFromAppearance } from './memberGrowth.js';
/**
 * AKB48 Manager / AKB Producer
 * engine/jobsEngine.js
 *
 * External and owned-content job settlement.
 * - TV / brand jobs come in through the shared inbox as external invites.
 * - YouTube / TikTok are self-produced jobs that can be queued proactively.
 * - Results write back to members, fanbase, finance, and records.jobHistory.
 */

import { getMember } from '../state/gameState.js';
import { getMedicalRecoveryPlan } from './medicalSupport.js';
import { applyFanEventImpact } from './fanbaseEngine.js';
import { ensureFinanceState, queuePendingFinanceEntry } from './financeEngine.js';
import {
  evaluateCastStyleFit,
  grantStyleMomentum,
  resolveStyleDemand,
} from './styleTrendEngine.js';

export const JOBS_ENGINE_VERSION = '0.3.0';

export const JOB_SETTLEMENT_STATUS = Object.freeze({
  completed: 'completed',
  partial: 'partial',
  cancelled: 'cancelled',
});

export const JOB_TYPE_PROFILE = Object.freeze({
  tv: Object.freeze({
    label: 'TV',
    baseRevenue: 980000,
    bonusRevenueScale: 22000,
    productionCost: 120000,
    visibilityWeight: 0.95,
    fatigueWeight: 1.15,
    trustBase: 1.5,
    goodwillBase: 1.1,
    reputationBase: 1.8,
    boardTrustBase: 1.1,
  }),
  brand: Object.freeze({
    label: 'Brand',
    baseRevenue: 2300000,
    bonusRevenueScale: 42000,
    productionCost: 180000,
    visibilityWeight: 0.82,
    fatigueWeight: 1,
    trustBase: 0.8,
    goodwillBase: 0.7,
    reputationBase: 1.3,
    boardTrustBase: 1.8,
  }),
  radio: Object.freeze({
    label: 'Radio',
    baseRevenue: 420000,
    bonusRevenueScale: 11000,
    productionCost: 95000,
    visibilityWeight: 0.58,
    fatigueWeight: 0.78,
    trustBase: 1.2,
    goodwillBase: 1,
    reputationBase: 0.95,
    boardTrustBase: 0.7,
  }),
  magazine: Object.freeze({
    label: 'Magazine',
    baseRevenue: 360000,
    bonusRevenueScale: 9500,
    productionCost: 85000,
    visibilityWeight: 0.64,
    fatigueWeight: 0.7,
    trustBase: 0.9,
    goodwillBase: 0.75,
    reputationBase: 1.05,
    boardTrustBase: 0.8,
  }),
  interview: Object.freeze({
    label: 'Interview',
    baseRevenue: 280000,
    bonusRevenueScale: 8500,
    productionCost: 70000,
    visibilityWeight: 0.56,
    fatigueWeight: 0.72,
    trustBase: 0.95,
    goodwillBase: 0.82,
    reputationBase: 0.88,
    boardTrustBase: 0.62,
  }),
  photo: Object.freeze({
    label: 'Photo',
    baseRevenue: 320000,
    bonusRevenueScale: 9000,
    productionCost: 82000,
    visibilityWeight: 0.61,
    fatigueWeight: 0.68,
    trustBase: 0.82,
    goodwillBase: 0.7,
    reputationBase: 0.9,
    boardTrustBase: 0.72,
  }),
  stream: Object.freeze({
    label: 'YouTube',
    baseRevenue: 180000,
    bonusRevenueScale: 6500,
    productionCost: 90000,
    visibilityWeight: 0.62,
    fatigueWeight: 0.7,
    trustBase: 1.2,
    goodwillBase: 1.4,
    reputationBase: 0.7,
    boardTrustBase: 0.4,
  }),
  shortVideo: Object.freeze({
    label: 'TikTok',
    baseRevenue: 45000,
    bonusRevenueScale: 2500,
    productionCost: 30000,
    visibilityWeight: 0.72,
    fatigueWeight: 0.45,
    trustBase: 0.9,
    goodwillBase: 0.8,
    reputationBase: 0.55,
    boardTrustBase: 0.2,
  }),
  generic: Object.freeze({
    label: 'Job',
    baseRevenue: 220000,
    bonusRevenueScale: 9000,
    productionCost: 70000,
    visibilityWeight: 0.54,
    fatigueWeight: 0.8,
    trustBase: 0.7,
    goodwillBase: 0.8,
    reputationBase: 0.6,
    boardTrustBase: 0.4,
  }),
});

export const EXTERNAL_WORK_FORMAT_PROFILE = Object.freeze({
  tvVariety: Object.freeze({
    key: 'tvVariety',
    label: 'TV / Variety',
    inviteWeights: Object.freeze({ talk: 0.24, variety: 0.26, popularity: 0.12, mediaHeat: 0.12, professionalism: 0.1, fame: 0.08, formatExp: 0.08 }),
    executionWeights: Object.freeze({ talk: 0.28, variety: 0.3, professionalism: 0.16, pressure: 0.12, consistency: 0.08, formatExp: 0.06 }),
    audienceBias: Object.freeze({ newFans: 24, sns: 12, female: 6 }),
    expGainBase: 1.55,
    fatigueScale: 1.06,
  }),
  tvTravel: Object.freeze({
    key: 'tvTravel',
    label: 'TV / Travel',
    inviteWeights: Object.freeze({ fanService: 0.22, talk: 0.2, consistency: 0.16, popularity: 0.12, mediaHeat: 0.1, stamina: 0.1, formatExp: 0.1 }),
    executionWeights: Object.freeze({ fanService: 0.24, talk: 0.22, consistency: 0.18, stamina: 0.16, professionalism: 0.12, formatExp: 0.08 }),
    audienceBias: Object.freeze({ newFans: 18, female: 10, veteran: 6 }),
    expGainBase: 1.35,
    fatigueScale: 1.08,
  }),
  radio: Object.freeze({
    key: 'radio',
    label: 'Radio',
    inviteWeights: Object.freeze({ talk: 0.26, vocal: 0.18, consistency: 0.16, professionalism: 0.14, mediaHeat: 0.1, formatExp: 0.16 }),
    executionWeights: Object.freeze({ talk: 0.3, vocal: 0.18, consistency: 0.2, professionalism: 0.14, variety: 0.08, formatExp: 0.1 }),
    audienceBias: Object.freeze({ veteran: 10, theater: 8, kamiOshi: 8 }),
    expGainBase: 1.25,
    fatigueScale: 0.82,
  }),
  magazine: Object.freeze({
    key: 'magazine',
    label: 'Magazine',
    inviteWeights: Object.freeze({ visual: 0.28, expression: 0.18, commercial: 0.18, popularity: 0.1, professionalism: 0.12, formatExp: 0.14 }),
    executionWeights: Object.freeze({ visual: 0.26, expression: 0.24, professionalism: 0.18, consistency: 0.12, stage: 0.1, formatExp: 0.1 }),
    audienceBias: Object.freeze({ female: 12, newFans: 10, sns: 6 }),
    expGainBase: 1.18,
    fatigueScale: 0.74,
  }),
  drama: Object.freeze({
    key: 'drama',
    label: 'Drama / Reading',
    inviteWeights: Object.freeze({ expression: 0.22, stage: 0.18, professionalism: 0.18, pressure: 0.12, visual: 0.08, formatExp: 0.22 }),
    executionWeights: Object.freeze({ expression: 0.28, stage: 0.18, professionalism: 0.2, pressure: 0.14, consistency: 0.1, formatExp: 0.1 }),
    audienceBias: Object.freeze({ female: 8, newFans: 8, veteran: 6 }),
    expGainBase: 1.4,
    fatigueScale: 0.94,
  }),
  brand: Object.freeze({
    key: 'brand',
    label: 'Brand / Tie-up',
    inviteWeights: Object.freeze({ commercial: 0.28, visual: 0.18, professionalism: 0.18, fame: 0.12, popularity: 0.08, formatExp: 0.16 }),
    executionWeights: Object.freeze({ commercial: 0.24, visual: 0.2, professionalism: 0.2, consistency: 0.12, sns: 0.12, formatExp: 0.12 }),
    audienceBias: Object.freeze({ female: 10, newFans: 8, overseas: 6 }),
    expGainBase: 1.32,
    fatigueScale: 0.92,
  }),
  sports: Object.freeze({
    key: 'sports',
    label: 'Sports Collaboration',
    inviteWeights: Object.freeze({ stage: 0.2, teamwork: 0.18, stamina: 0.18, fanService: 0.16, mediaHeat: 0.1, formatExp: 0.18 }),
    executionWeights: Object.freeze({ stage: 0.24, teamwork: 0.2, stamina: 0.2, fanService: 0.14, professionalism: 0.12, formatExp: 0.1 }),
    audienceBias: Object.freeze({ newFans: 18, female: 6, overseas: 6 }),
    expGainBase: 1.38,
    fatigueScale: 1.1,
  }),
  stream: Object.freeze({
    key: 'stream',
    label: 'Streaming',
    inviteWeights: Object.freeze({ talk: 0.22, sns: 0.22, variety: 0.14, mediaHeat: 0.14, morale: 0.08, formatExp: 0.2 }),
    executionWeights: Object.freeze({ talk: 0.24, sns: 0.24, variety: 0.16, professionalism: 0.12, morale: 0.12, formatExp: 0.12 }),
    audienceBias: Object.freeze({ sns: 18, kamiOshi: 8, dd: 6 }),
    expGainBase: 1.16,
    fatigueScale: 0.68,
  }),
  shortVideo: Object.freeze({
    key: 'shortVideo',
    label: 'Short Video',
    inviteWeights: Object.freeze({ sns: 0.24, visual: 0.18, expression: 0.14, mediaHeat: 0.14, popularity: 0.1, formatExp: 0.2 }),
    executionWeights: Object.freeze({ sns: 0.26, visual: 0.2, expression: 0.16, variety: 0.12, morale: 0.12, formatExp: 0.14 }),
    audienceBias: Object.freeze({ sns: 26, newFans: 18, female: 8 }),
    expGainBase: 1.08,
    fatigueScale: 0.62,
  }),
  interview: Object.freeze({
    key: 'interview',
    label: 'Interview',
    inviteWeights: Object.freeze({ talk: 0.24, professionalism: 0.2, expression: 0.12, consistency: 0.12, commercial: 0.1, formatExp: 0.22 }),
    executionWeights: Object.freeze({ talk: 0.28, professionalism: 0.22, expression: 0.14, consistency: 0.14, pressure: 0.1, formatExp: 0.12 }),
    audienceBias: Object.freeze({ veteran: 8, female: 6, newFans: 6 }),
    expGainBase: 1.16,
    fatigueScale: 0.76,
  }),
  photo: Object.freeze({
    key: 'photo',
    label: 'Photo Shoot',
    inviteWeights: Object.freeze({ visual: 0.26, expression: 0.2, stage: 0.12, professionalism: 0.12, commercial: 0.12, formatExp: 0.18 }),
    executionWeights: Object.freeze({ visual: 0.28, expression: 0.22, stage: 0.14, professionalism: 0.14, consistency: 0.08, formatExp: 0.14 }),
    audienceBias: Object.freeze({ female: 8, newFans: 8, sns: 6 }),
    expGainBase: 1.12,
    fatigueScale: 0.7,
  }),
  generic: Object.freeze({
    key: 'generic',
    label: 'External Work',
    inviteWeights: Object.freeze({ professionalism: 0.22, popularity: 0.14, talk: 0.12, visual: 0.12, mediaHeat: 0.12, formatExp: 0.28 }),
    executionWeights: Object.freeze({ professionalism: 0.24, consistency: 0.18, talk: 0.14, visual: 0.12, pressure: 0.14, formatExp: 0.18 }),
    audienceBias: Object.freeze({ newFans: 10, veteran: 6, sns: 6 }),
    expGainBase: 1.04,
    fatigueScale: 0.84,
  }),
});

export function runJobsPhase(gameState, context = {}, report = {}) {
  ensureJobsRuntimeState(gameState);
  ensureFinanceState(gameState);
  if (!report.stats || typeof report.stats !== 'object') report.stats = {};

  const dueJobs = collectDueJobEntries(gameState, context);
  const outcomes = [];
  const delta = createJobsDelta();

  dueJobs.forEach((entry) => {
    const outcome = settleJobEntry(gameState, entry, context);
    outcomes.push(outcome);
    applyJobOutcome(gameState, entry, outcome, delta, context);

    if (outcome.summary.warning) {
      pushUnique(report.warnings, outcome.summary.warning);
    }
  });

  refreshPendingJobsView(gameState);

  report.stats = {
    ...(report.stats || {}),
    dueJobs: dueJobs.length,
    completedJobs: outcomes.filter((item) => item.summary.status === JOB_SETTLEMENT_STATUS.completed).length,
    partialJobs: outcomes.filter((item) => item.summary.status === JOB_SETTLEMENT_STATUS.partial).length,
    cancelledJobs: outcomes.filter((item) => item.summary.status === JOB_SETTLEMENT_STATUS.cancelled).length,
    youtubeCount: delta.youtubeCount,
    tiktokCount: delta.tiktokCount,
    externalInviteCount: delta.externalInviteCount,
    brandCount: delta.brandCount,
    tvCount: delta.tvCount,
    queuedFinanceEntries: delta.financeEntriesQueued,
    projectedRevenue: round2(delta.revenueBooked),
    projectedCosts: round2(delta.costsBooked),
    formatExpGain: round2(delta.formatExpGain),
  };

  return {
    dueJobs,
    outcomes,
    delta,
  };
}

export function ensureJobsRuntimeState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureJobsRuntimeState() requires a valid gameState.');
  }

  if (!gameState.records) gameState.records = {};
  if (!Array.isArray(gameState.records.jobHistory)) gameState.records.jobHistory = [];

  if (!gameState.schedules) gameState.schedules = {};
  if (!Array.isArray(gameState.schedules.calendar)) gameState.schedules.calendar = [];
  if (!Array.isArray(gameState.schedules.pendingJobs)) gameState.schedules.pendingJobs = [];

  return gameState;
}

export function collectDueJobEntries(gameState, context = {}) {
  const referenceDate = normalizeDateKey(context.referenceDate ?? gameState?.meta?.date);
  const windowEnd = addDaysToDateKey(referenceDate, normalizeTickDays(context.tickDays));
  const seen = new Set();

  return gameState.schedules.calendar
    .filter((entry) => isJobScheduleEntry(entry))
    .filter((entry) => isJobEntryDue(entry, referenceDate, windowEnd))
    .filter((entry) => {
      const key = String(entry?.id || '');
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort(compareJobEntries);
}

export function settleJobEntry(gameState, entry = {}, context = {}) {
  const subtype = canonicalJobSubtype(entry.subtype);
  const profile = resolveJobProfile(subtype);
  const participants = resolveJobParticipants(gameState, entry);
  const viability = evaluateJobViability(entry, participants);
  const styleDemand = resolveStyleDemand(gameState, {
    domain: 'job',
    subtype,
    demand: entry?.metadata?.styleDemand,
  });
  const styleEvaluation = evaluateCastStyleFit(gameState, participants.availableIds, styleDemand);
  const externalFormat = resolveExternalWorkFormat({ ...entry, subtype });
  const inviteAssessment = calculateExternalWorkInviteAssessment(
    gameState,
    { ...entry, subtype },
    participants,
    externalFormat,
    styleEvaluation
  );
  const performance = calculateJobPerformance(
    gameState,
    { ...entry, subtype },
    participants,
    profile,
    viability,
    context,
    styleEvaluation,
    externalFormat,
    inviteAssessment
  );
  const afterglow = calculateJobAfterglow(
    { ...entry, subtype },
    profile,
    performance,
    participants,
    viability,
    styleEvaluation,
    externalFormat,
    inviteAssessment
  );
  const finance = calculateJobFinance(entry, profile, performance, participants);
  const fanImpact = calculateJobFanImpact(
    { ...entry, subtype },
    profile,
    performance,
    participants,
    viability,
    styleEvaluation,
    externalFormat,
    inviteAssessment,
    afterglow
  );
  const memberImpact = calculateJobMemberImpact(
    { ...entry, subtype },
    profile,
    performance,
    participants,
    styleEvaluation,
    externalFormat,
    inviteAssessment,
    afterglow
  );

  return {
    profile,
    participants,
    viability,
    styleDemand,
    styleEvaluation,
    externalFormat,
    inviteAssessment,
    performance,
    afterglow,
    finance,
    fanImpact,
    memberImpact,
    summary: {
      status: viability.status,
      warning: viability.warning,
      participantCount: participants.availableIds.length,
      blockedCount: participants.blockedIds.length,
      quality: performance.quality,
      formatLabel: externalFormat.label,
      inviteTier: inviteAssessment.tier,
      afterglowTier: afterglow.tier,
    },
  };
}

export function applyJobOutcome(gameState, entry, outcome, delta, context = {}) {
  if (outcome.fanImpact) {
    applyFanEventImpact(gameState, outcome.fanImpact);
    delta.fanTrustChange += round2(num(outcome.fanImpact.trust));
    delta.goodwillChange += round2(num(outcome.fanImpact.goodwill));
    delta.reputationChange += round2(num(outcome.fanImpact.reputation));
    delta.boardTrustChange += round2(num(outcome.fanImpact.boardTrust));
    delta.walletIndexChange += round2(num(outcome.fanImpact.wallet));
  }

  const memberDelta = applyJobMemberImpact(gameState, entry, outcome.memberImpact);
  delta.moraleDrops.push(...memberDelta.moraleDrops);
  delta.loyaltyDrops.push(...memberDelta.loyaltyDrops);
  delta.formatExpGain += round2(num(memberDelta.formatExpGainTotal, 0));

  const financeEntries = queueJobFinanceEntries(gameState, entry, outcome.finance, context);
  delta.financeEntriesQueued += financeEntries.length;
  delta.revenueBooked += round2(num(outcome.finance.revenueBooked));
  delta.costsBooked += round2(num(outcome.finance.costBooked));

  if (outcome.summary.status !== JOB_SETTLEMENT_STATUS.cancelled) {
    delta.jobsCompleted += 1;
  }

  const subtype = canonicalJobSubtype(entry?.subtype);
  if (subtype === 'shortVideo') delta.tiktokCount += 1;
  if (subtype === 'stream') delta.youtubeCount += 1;
  if (subtype === 'tv') delta.tvCount += 1;
  if (subtype === 'brand') delta.brandCount += 1;
  if (String(entry?.source || '').includes('external')) delta.externalInviteCount += 1;

  grantStyleMomentum(gameState, outcome.participants?.availableIds || [], outcome.styleEvaluation, {
    sourceType: 'job',
    eventId: entry?.id,
  });

  persistJobOutcome(gameState, entry, outcome, financeEntries);
}

export function resolveJobParticipants(gameState, entry = {}) {
  const requestedIds = uniqueStrings(
    entry.availableMemberIds?.length > 0 ? entry.availableMemberIds : entry.memberIds
  );
  const availableIds = [];
  const blockedIds = [];

  requestedIds.forEach((memberId) => {
    const member = getMember(gameState, memberId);
    if (!member) return;
    if (evaluateJobMemberAvailability(member).available) {
      availableIds.push(memberId);
    } else {
      blockedIds.push(memberId);
    }
  });

  return {
    requestedIds,
    availableIds,
    blockedIds,
  };
}

export function evaluateJobMemberAvailability(member) {
  const reasons = [];
  if (!member) reasons.push('missing');
  if (member?.profile?.status !== 'active') reasons.push('inactive');
  if (num(member?.status?.injuryDays, 0) > 0) reasons.push('injured');
  if (member?.status?.availabilityLock === true) reasons.push('locked');
  if (getMedicalRecoveryPlan(member)) reasons.push('medicalRecovery');

  return {
    available: reasons.length === 0,
    reasons,
  };
}

export function evaluateJobViability(entry = {}, participants = {}) {
  const requested = Math.max(1, participants.requestedIds.length || num(entry.castSize, 1));
  const available = participants.availableIds.length;

  if (available <= 0) {
    return {
      status: JOB_SETTLEMENT_STATUS.cancelled,
      warning: `${entry.title || 'Job'} collapsed: no available members.`,
    };
  }
  if (available < requested) {
    return {
      status: JOB_SETTLEMENT_STATUS.partial,
      warning: `${entry.title || 'Job'} lost cast and will air in a reduced form.`,
    };
  }
  return {
    status: JOB_SETTLEMENT_STATUS.completed,
    warning: '',
  };
}

export function calculateExternalWorkInviteAssessment(gameState, entry = {}, participants = {}, formatProfile = EXTERNAL_WORK_FORMAT_PROFILE.generic, styleEvaluation = null) {
  const cast = resolveJobCastMembers(gameState, participants);
  const visibility = num(entry.visibility, 48);
  const styleFit = num(styleEvaluation?.score, 60);
  const marketPull = average(cast.map((member) => average([
    resolveMemberJobMetric(member, 'popularity'),
    resolveMemberJobMetric(member, 'fame'),
    resolveMemberJobMetric(member, 'mediaHeat'),
  ])));
  const skillFit = average(cast.map((member) => weightedMemberMetricScore(member, formatProfile.inviteWeights, formatProfile.key)));
  const formatExpAverage = average(cast.map((member) => getMemberFormatExp(member, formatProfile.key)));
  const staminaReserve = average(cast.map((member) => resolveMemberJobMetric(member, 'stamina')));
  const score = clamp(
    skillFit * 0.58 +
      marketPull * 0.18 +
      styleFit * 0.1 +
      visibility * 0.14 +
      formatExpAverage * 3.4 -
      Math.max(0, 62 - staminaReserve) * 0.1,
    18,
    98
  );
  const tier = score >= 84 ? 'breakthrough-ready' : score >= 72 ? 'strong' : score >= 58 ? 'fragile-but-viable' : 'heat-led';
  const notes = [];
  if (marketPull >= skillFit + 8) {
    notes.push('This booking leans more on heat and recognizability than pure format skill.');
  }
  if (formatExpAverage >= 2.4) {
    notes.push(`The cast already has usable ${formatProfile.label} repetition, so producers read them as safer hands.`);
  } else {
    notes.push(`This cast is still early in its ${formatProfile.label} reps; appearances should not be mistaken for mastery yet.`);
  }
  if (styleFit >= 74) {
    notes.push('Current trend direction supports the booking and lowers the editorial risk.');
  }

  return {
    formatKey: formatProfile.key,
    formatLabel: formatProfile.label,
    score: round2(score),
    tier,
    marketPull: round2(marketPull),
    skillFit: round2(skillFit),
    formatExpAverage: round2(formatExpAverage),
    notes: notes.slice(0, 3),
  };
}

export function scoreMemberForExternalWorkInvite(member = {}, entry = {}, formatKey = '') {
  const formatProfile = EXTERNAL_WORK_FORMAT_PROFILE[formatKey] || EXTERNAL_WORK_FORMAT_PROFILE.generic;
  return round2(weightedMemberMetricScore(member, formatProfile.inviteWeights, formatProfile.key));
}

export function calculateJobPerformance(gameState, entry = {}, participants = {}, profile = JOB_TYPE_PROFILE.generic, viability = {}, context = {}, styleEvaluation = null, formatProfile = EXTERNAL_WORK_FORMAT_PROFILE.generic, inviteAssessment = null) {
  const cast = resolveJobCastMembers(gameState, participants);
  const visibility = num(entry.visibility, 48);
  const viabilityPenalty =
    viability.status === JOB_SETTLEMENT_STATUS.cancelled
      ? 36
      : viability.status === JOB_SETTLEMENT_STATUS.partial
        ? 11
        : 0;
  const rng = context?.rng;
  const roll = rng && typeof rng.next === 'function' ? rng.next() : Math.random();
  const styleFit = num(styleEvaluation?.score, 60);
  const inviteScore = num(inviteAssessment?.score, 58);
  const executionCore = average(cast.map((member) => weightedMemberMetricScore(member, formatProfile.executionWeights, formatProfile.key)));
  const readiness = average(cast.map((member) => average([
    resolveMemberJobMetric(member, 'professionalism'),
    resolveMemberJobMetric(member, 'consistency'),
    resolveMemberJobMetric(member, 'pressure'),
    resolveMemberJobMetric(member, 'morale'),
    resolveMemberJobMetric(member, 'stamina'),
  ])));
  const fatiguePenalty = average(cast.map((member) => (
    Math.max(0, 100 - resolveMemberJobMetric(member, 'stamina')) * 0.34 +
    resolveMemberJobMetric(member, 'fatigue') * 0.28
  )));
  const formatExpAverage = average(cast.map((member) => getMemberFormatExp(member, formatProfile.key)));
  const quality = clamp(
    executionCore * 0.52 +
      readiness * 0.18 +
      styleFit * 0.12 +
      inviteScore * 0.08 +
      visibility * profile.visibilityWeight * 0.16 +
      formatExpAverage * 3.2 -
      viabilityPenalty -
      fatiguePenalty * 0.18 +
      roll * 6,
    18,
    100
  );
  const resultTag = quality >= 88 ? 'breakthrough' : quality >= 74 ? 'clean-delivery' : quality >= 58 ? 'mixed' : 'awkward';
  const headline = buildExecutionHeadline(formatProfile, quality, inviteAssessment, viability, executionCore, formatExpAverage);
  const notes = buildExecutionNotes(formatProfile, quality, executionCore, readiness, fatiguePenalty, formatExpAverage);

  return {
    quality: round2(quality),
    visibilityScore: round2(visibility * profile.visibilityWeight),
    styleTrendFit: round2(styleFit),
    inviteScore: round2(inviteScore),
    executionCore: round2(executionCore),
    readiness: round2(readiness),
    fatiguePenalty: round2(fatiguePenalty),
    formatExpAverage: round2(formatExpAverage),
    resultTag,
    headline,
    notes,
  };
}

export function calculateJobFinance(entry = {}, profile = JOB_TYPE_PROFILE.generic, performance = {}, participants = {}) {
  const participantCount = Math.max(1, participants.availableIds.length);
  const metadata = entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : {};
  const bonusRevenue = Math.max(0, num(performance.quality, 0) - 60) * profile.bonusRevenueScale;
  const negotiatedFee = Math.max(0, num(metadata.fee, profile.baseRevenue));
  const sponsorValue = Math.max(0, num(metadata.sponsorValue, 0));
  const rewardRate = Math.max(0, num(metadata.rewardRate, 0));
  const productionCost = Math.max(0, num(metadata.productionCost, profile.productionCost));

  const revenueBooked = round2(negotiatedFee + bonusRevenue + sponsorValue + participantCount * rewardRate * 1000);
  const costBooked = round2(productionCost + participantCount * 18000 * profile.fatigueWeight);

  return {
    revenueBooked,
    costBooked,
    netChange: round2(revenueBooked - costBooked),
  };
}

export function calculateJobAfterglow(entry = {}, profile = JOB_TYPE_PROFILE.generic, performance = {}, participants = {}, viability = {}, styleEvaluation = null, formatProfile = EXTERNAL_WORK_FORMAT_PROFILE.generic, inviteAssessment = null) {
  const qualityFactor = Math.max(0.55, num(performance.quality, 60) / 82);
  const inviteFactor = Math.max(0.72, num(inviteAssessment?.score, 60) / 84);
  const styleFactor = Math.max(0.8, num(styleEvaluation?.score, 60) / 82);
  const viabilityFactor = viability.status === JOB_SETTLEMENT_STATUS.cancelled ? 0.36 : viability.status === JOB_SETTLEMENT_STATUS.partial ? 0.72 : 1;
  const resonance = round2(
    qualityFactor * 0.6 +
    inviteFactor * 0.18 +
    styleFactor * 0.14 +
    viabilityFactor * 0.08
  );
  const tier =
    resonance >= 1.28 ? 'carry-over buzz' :
    resonance >= 1.04 ? 'clean landing' :
    resonance >= 0.82 ? 'quiet conversion' :
    'awkward fade';
  const futureInviteLift = round2(clamp((num(performance.quality, 60) - 54) * 0.05 * viabilityFactor, -1.8, 3.8));
  const formatExpGain = round2(Math.max(0.45, num(formatProfile.expGainBase, 1)) * resonance);
  const headline =
    tier === 'carry-over buzz'
      ? `${formatProfile.label} landed hard enough to raise future booking appetite.`
      : tier === 'clean landing'
        ? `${formatProfile.label} converted cleanly and should read as repeatable.`
        : tier === 'quiet conversion'
          ? `${formatProfile.label} was serviceable, but the echo will be modest.`
          : `${formatProfile.label} did not convert cleanly, so the next offer gets harder.`;

  return {
    tier,
    headline,
    futureInviteLift,
    formatExpGain,
    resonance,
  };
}

export function calculateJobFanImpact(entry = {}, profile = JOB_TYPE_PROFILE.generic, performance = {}, participants = {}, viability = {}, styleEvaluation = null, formatProfile = EXTERNAL_WORK_FORMAT_PROFILE.generic, inviteAssessment = null, afterglow = null) {
  const qualityFactor = Math.max(0.55, num(performance.quality, 60) / 80);
  const partialPenalty = viability.status === JOB_SETTLEMENT_STATUS.partial ? 0.65 : viability.status === JOB_SETTLEMENT_STATUS.cancelled ? 1.2 : 0;
  const visibility = num(entry.visibility, 48);
  const styleFactor = Math.max(0.82, num(styleEvaluation?.score, 60) / 80);
  const inviteFactor = Math.max(0.84, num(inviteAssessment?.score, 60) / 84);
  const afterglowLift = num(afterglow?.futureInviteLift, 0);
  const audienceBias = formatProfile.audienceBias || EXTERNAL_WORK_FORMAT_PROFILE.generic.audienceBias;

  const trust = round2(profile.trustBase * qualityFactor * styleFactor * inviteFactor - partialPenalty + afterglowLift * 0.18);
  const goodwill = round2(profile.goodwillBase * qualityFactor * styleFactor * inviteFactor - partialPenalty * 0.7 + afterglowLift * 0.12);
  const reputation = round2(profile.reputationBase * qualityFactor * styleFactor * inviteFactor + visibility * 0.01 - partialPenalty + afterglowLift * 0.24);
  const boardTrust = round2(profile.boardTrustBase * qualityFactor * styleFactor * inviteFactor + (entry.subtype === 'brand' ? 0.6 : 0) - partialPenalty * 0.8 + Math.max(0, afterglowLift) * 0.12);
  const wallet = round2(entry.subtype === 'brand' ? -0.2 : entry.subtype === 'tv' ? -0.08 : 0);

  const segmentSize = {
    newFans: round2(num(audienceBias.newFans, entry.subtype === 'tv' ? 22 : entry.subtype === 'shortVideo' ? 28 : 8) * qualityFactor * styleFactor * inviteFactor),
    sns: round2(num(audienceBias.sns, entry.subtype === 'shortVideo' ? 34 : entry.subtype === 'stream' ? 16 : 10) * qualityFactor * styleFactor * inviteFactor),
    female: round2(num(audienceBias.female, 0) * qualityFactor * styleFactor * inviteFactor),
    veteran: round2(num(audienceBias.veteran, 0) * qualityFactor * styleFactor * inviteFactor),
    kamiOshi: round2(num(audienceBias.kamiOshi, 0) * qualityFactor * styleFactor * inviteFactor),
    overseas: round2(num(audienceBias.overseas, 0) * qualityFactor * styleFactor * inviteFactor),
  };

  return {
    trust,
    goodwill,
    reputation,
    boardTrust,
    wallet,
    segmentSize,
  };
}

export function calculateJobMemberImpact(entry = {}, profile = JOB_TYPE_PROFILE.generic, performance = {}, participants = {}, styleEvaluation = null, formatProfile = EXTERNAL_WORK_FORMAT_PROFILE.generic, inviteAssessment = null, afterglow = null) {
  const qualityFactor = Math.max(0.55, num(performance.quality, 60) / 80);
  const styleFactor = Math.max(0.85, num(styleEvaluation?.score, 60) / 82);
  const inviteFactor = Math.max(0.82, num(inviteAssessment?.score, 60) / 84);
  const resonance = Math.max(0.7, num(afterglow?.resonance, 1));
  const formatExpGain = round2(num(afterglow?.formatExpGain, num(formatProfile.expGainBase, 1)));

  return participants.availableIds.map((memberId) => ({
    memberId,
    formatKey: formatProfile.key,
    formatLabel: formatProfile.label,
    formatExpGain,
    futureInviteLift: round2(num(afterglow?.futureInviteLift, 0)),
    fameGain: round2((entry.subtype === 'brand' ? 4 : entry.subtype === 'tv' ? 3.2 : 1.4) * qualityFactor * styleFactor * inviteFactor + Math.max(0, num(afterglow?.futureInviteLift, 0)) * 0.45),
    mediaHeatGain: round2((entry.subtype === 'shortVideo' ? 5 : 3) * qualityFactor * styleFactor * inviteFactor + Math.max(0, num(afterglow?.futureInviteLift, 0)) * 0.7),
    moraleChange: round2((entry.subtype === 'stream' ? 1.4 : 0.6) * qualityFactor * styleFactor * resonance),
    confidenceChange: round2(0.8 * qualityFactor * styleFactor * inviteFactor),
    fatigueGain: round2(2.4 * profile.fatigueWeight * num(formatProfile.fatigueScale, 1)),
    hiddenFatigueGain: round2(1.3 * profile.fatigueWeight * num(formatProfile.fatigueScale, 1)),
    staminaLoss: round2(4.2 * profile.fatigueWeight * num(formatProfile.fatigueScale, 1)),
  }));
}

const jobDevelopmentSkills = {
  tvVariety: ['talk', 'variety_sense'], tvTravel: ['talk', 'expression'], radio: ['talk', 'vocal'],
  magazine: ['expression'], drama: ['expression', 'stage_presence'], brand: ['commercial_value'],
  sports: ['stamina'], stream: ['talk', 'sns_skill'], shortVideo: ['expression', 'sns_skill'], interview: ['talk'],
};

export function applyJobMemberImpact(gameState, entry = {}, impacts = []) {
  const moraleDrops = [];
  const loyaltyDrops = [];
  let formatExpGainTotal = 0;

  impacts.forEach((impact) => {
    const member = getMember(gameState, impact.memberId);
    if (!member?.status) return;

    developFromAppearance(member, jobDevelopmentSkills[impact.formatKey] ?? ['professionalism'], growthContext(gameState, entry.id));
    if (!member.market) member.market = {};
    if (!member.market.formatExp || typeof member.market.formatExp !== 'object') {
      member.market.formatExp = createEmptyFormatExpState();
    }
    if (!member.history) member.history = {};
    if (!Array.isArray(member.history.externalJobs)) member.history.externalJobs = [];

    member.market.fame = round2(clamp(num(member.market.fame, 0) + num(impact.fameGain), 0, 200));
    member.market.mediaHeat = round2(clamp(num(member.market.mediaHeat, 0) + num(impact.mediaHeatGain), 0, 200));
    member.market.formatExp[impact.formatKey || 'generic'] = round2(
      clamp(
        num(member.market.formatExp[impact.formatKey || 'generic'], 0) + num(impact.formatExpGain, 0),
        0,
        20
      )
    );
    member.status.morale = clamp(num(member.status.morale, 80) + num(impact.moraleChange), 0, 100);
    member.status.confidence = clamp(num(member.status.confidence, 70) + num(impact.confidenceChange), 0, 100);
    member.status.fatigue = clamp(num(member.status.fatigue, 0) + num(impact.fatigueGain), 0, 100);
    member.status.hiddenFatigue = clamp(num(member.status.hiddenFatigue, 0) + num(impact.hiddenFatigueGain), 0, 100);
    member.status.stamina = clamp(num(member.status.stamina, 100) - num(impact.staminaLoss), 0, 100);
    member.seasonal = member.seasonal || {};
    member.seasonal.recentMediaExposure = num(member.seasonal.recentMediaExposure, 0) + num(entry.mediaExposure, 0);
    member.seasonal.recentAppearances = num(member.seasonal.recentAppearances, 0) + 1;

    member.history.externalJobs.push({
      eventId: entry.id,
      subtype: entry.subtype,
      formatKey: impact.formatKey || 'generic',
      formatExpGain: round2(num(impact.formatExpGain, 0)),
      tick: Math.max(0, Math.round(num(gameState?.meta?.tick, 0))),
      dateKey: String(entry.dateKey || gameState?.meta?.date || ''),
    });
    formatExpGainTotal += num(impact.formatExpGain, 0);

    if (num(impact.moraleChange) < 0) moraleDrops.push(member.id);
    if (num(impact.confidenceChange) < 0) loyaltyDrops.push(member.id);
  });

  return { moraleDrops, loyaltyDrops, formatExpGainTotal: round2(formatExpGainTotal) };
}

export function queueJobFinanceEntries(gameState, entry = {}, financePayload = {}, context = {}) {
  const queued = [];
  const tick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  const baseMetadata = {
    jobId: entry.id,
    title: entry.title,
    subtype: entry.subtype,
    queuedAtTick: tick,
  };

  if (num(financePayload.costBooked) > 0) {
    const outflow = queuePendingFinanceEntry(
      gameState,
      {
        stream: 'misc',
        category: 'job_cost',
        direction: 'outflow',
        amount: round2(financePayload.costBooked),
        description: `${entry.title || 'Job'} production cost`,
        sourceType: 'job',
        sourceId: entry.id,
        sourceLabel: entry.title || 'Job',
        dueTick: tick,
        metadata: baseMetadata,
        dedupeKey: `job:${entry.id}:cost`,
      },
      { context, phase: 'jobs', bookedBy: 'jobsEngine' }
    );
    if (outflow) queued.push(outflow);
  }

  if (num(financePayload.revenueBooked) > 0) {
    const inflow = queuePendingFinanceEntry(
      gameState,
      {
        stream: 'misc',
        category: 'job_revenue',
        direction: 'inflow',
        amount: round2(financePayload.revenueBooked),
        description: `${entry.title || 'Job'} appearance fee`,
        sourceType: 'job',
        sourceId: entry.id,
        sourceLabel: entry.title || 'Job',
        dueTick: tick,
        metadata: baseMetadata,
        dedupeKey: `job:${entry.id}:revenue`,
      },
      { context, phase: 'jobs', bookedBy: 'jobsEngine' }
    );
    if (inflow) queued.push(inflow);
  }

  return queued;
}

export function persistJobOutcome(gameState, entry = {}, outcome = {}, financeEntries = []) {
  entry.status =
    outcome.summary.status === JOB_SETTLEMENT_STATUS.cancelled
      ? 'cancelled'
      : 'completed';
  entry.completedAtTick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  entry.completedAtDate = String(gameState?.meta?.date || '');
  entry.memberIds = [...(outcome.participants.availableIds || [])];
  entry.availableMemberIds = [...(outcome.participants.availableIds || [])];
  entry.blockedMemberIds = [...(outcome.participants.blockedIds || [])];
  entry.adjudication = {
    formatKey: clean(outcome.externalFormat?.key),
    formatLabel: clean(outcome.externalFormat?.label),
    inviteAssessment: clonePlainValue(outcome.inviteAssessment),
    execution: clonePlainValue({
      quality: outcome.performance?.quality,
      resultTag: outcome.performance?.resultTag,
      headline: outcome.performance?.headline,
      notes: outcome.performance?.notes,
      styleTrendFit: outcome.performance?.styleTrendFit,
    }),
    afterglow: clonePlainValue(outcome.afterglow),
  };

  gameState.records.jobHistory.push({
    eventId: entry.id,
    title: entry.title,
    subtype: entry.subtype,
    source: entry.source,
    expectationTag: normalizeExpectationTag(entry),
    tick: Math.max(0, Math.round(num(gameState?.meta?.tick, 0))),
    dateKey: String(entry.dateKey || gameState?.meta?.date || ''),
    status: outcome.summary.status,
    participantCount: outcome.summary.participantCount,
    memberIds: [...outcome.participants.availableIds],
    quality: round2(num(outcome.performance?.quality, 0)),
    formatKey: clean(outcome.externalFormat?.key),
    formatLabel: clean(outcome.externalFormat?.label),
    inviteScore: round2(num(outcome.inviteAssessment?.score, 0)),
    inviteTier: clean(outcome.inviteAssessment?.tier),
    inviteNotes: Array.isArray(outcome.inviteAssessment?.notes) ? outcome.inviteAssessment.notes.slice(0, 3) : [],
    executionHeadline: clean(outcome.performance?.headline),
    executionNotes: Array.isArray(outcome.performance?.notes) ? outcome.performance.notes.slice(0, 3) : [],
    resultTag: clean(outcome.performance?.resultTag),
    afterglowTier: clean(outcome.afterglow?.tier),
    afterglowHeadline: clean(outcome.afterglow?.headline),
    futureInviteLift: round2(num(outcome.afterglow?.futureInviteLift, 0)),
    formatExpGain: round2(sumValues((outcome.memberImpact || []).map((item) => num(item?.formatExpGain, 0)))),
    styleDemandKey: clean(outcome.styleDemand?.key || entry?.metadata?.styleDemand?.key),
    styleDemandLabel: clean(outcome.styleDemand?.label || entry?.metadata?.styleDemand?.label),
    styleTrendFit: round2(num(outcome.styleEvaluation?.score, outcome.performance?.styleTrendFit, 0)),
    styleDominantQuadrant: clean(outcome.styleEvaluation?.dominantQuadrant),
    revenueBooked: round2(num(outcome.finance?.revenueBooked)),
    costBooked: round2(num(outcome.finance?.costBooked)),
    queuedEntryIds: financeEntries.map((item) => item.id),
  });

  trimHistory(gameState.records.jobHistory, 240);
}

export function refreshPendingJobsView(gameState) {
  if (!gameState?.schedules) return [];
  gameState.schedules.pendingJobs = gameState.schedules.calendar
    .filter((entry) => isJobScheduleEntry(entry))
    .filter((entry) => entry.status !== 'completed' && entry.status !== 'cancelled')
    .sort(compareJobEntries);
  return gameState.schedules.pendingJobs;
}

function resolveExternalWorkFormat(entry = {}) {
  const explicit = canonicalExternalFormatKey(entry?.metadata?.externalFormat || entry?.externalFormat);
  if (explicit) return EXTERNAL_WORK_FORMAT_PROFILE[explicit] || EXTERNAL_WORK_FORMAT_PROFILE.generic;

  const subtype = canonicalJobSubtype(entry?.subtype);
  const text = [
    entry?.title,
    entry?.venue,
    entry?.metadata?.sourceLabel,
    ...(Array.isArray(entry?.tags) ? entry.tags : []),
  ]
    .map((value) => String(value ?? '').toLowerCase())
    .join(' ');

  if (subtype === 'tv') {
    if (containsAny(text, ['travel', 'trip', 'journey', 'tabi', '旅'])) return EXTERNAL_WORK_FORMAT_PROFILE.tvTravel;
    if (containsAny(text, ['drama', 'stage reading', 'reading', '朗読', '劇'])) return EXTERNAL_WORK_FORMAT_PROFILE.drama;
    return EXTERNAL_WORK_FORMAT_PROFILE.tvVariety;
  }
  if (subtype === 'radio') return EXTERNAL_WORK_FORMAT_PROFILE.radio;
  if (subtype === 'magazine') return EXTERNAL_WORK_FORMAT_PROFILE.magazine;
  if (subtype === 'interview') return EXTERNAL_WORK_FORMAT_PROFILE.interview;
  if (subtype === 'photo') return EXTERNAL_WORK_FORMAT_PROFILE.photo;
  if (subtype === 'stream') return EXTERNAL_WORK_FORMAT_PROFILE.stream;
  if (subtype === 'shortVideo') return EXTERNAL_WORK_FORMAT_PROFILE.shortVideo;
  if (subtype === 'brand') {
    if (containsAny(text, ['sports', 'stadium', 'series', 'basket', 'rugby', 'baseball', 'football', 'thunders', 'baystars'])) {
      return EXTERNAL_WORK_FORMAT_PROFILE.sports;
    }
    return EXTERNAL_WORK_FORMAT_PROFILE.brand;
  }
  if (containsAny(text, ['sports', 'stadium', 'series', 'basket', 'rugby', 'baseball', 'football'])) {
    return EXTERNAL_WORK_FORMAT_PROFILE.sports;
  }
  if (containsAny(text, ['drama', 'stage reading', 'reading', '朗読', '劇'])) {
    return EXTERNAL_WORK_FORMAT_PROFILE.drama;
  }
  return EXTERNAL_WORK_FORMAT_PROFILE.generic;
}

function canonicalExternalFormatKey(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized) return '';
  if (['tvvariety', 'tv_variety', 'variety', 'tv-variety'].includes(normalized)) return 'tvVariety';
  if (['tvtravel', 'tv_travel', 'travel', 'tv-travel'].includes(normalized)) return 'tvTravel';
  if (['radio'].includes(normalized)) return 'radio';
  if (['magazine'].includes(normalized)) return 'magazine';
  if (['drama', 'reading', 'stage-reading', 'stage_reading'].includes(normalized)) return 'drama';
  if (['brand', 'brandcampaign', 'brand_campaign'].includes(normalized)) return 'brand';
  if (['sports', 'sportscollab', 'sports_collab', 'sports-collab'].includes(normalized)) return 'sports';
  if (['stream', 'streaming'].includes(normalized)) return 'stream';
  if (['shortvideo', 'short_video', 'short-video', 'tiktok'].includes(normalized)) return 'shortVideo';
  if (['interview'].includes(normalized)) return 'interview';
  if (['photo', 'photoshoot', 'photo_shoot', 'photo-shoot'].includes(normalized)) return 'photo';
  if (['generic', 'external'].includes(normalized)) return 'generic';
  return '';
}

function resolveJobCastMembers(gameState, participants = {}) {
  const members = (Array.isArray(participants.availableIds) ? participants.availableIds : [])
    .map((memberId) => getMember(gameState, memberId))
    .filter(Boolean);

  return members.length > 0
    ? members
    : (Array.isArray(participants.availableIds) ? participants.availableIds : [])
        .map((memberId) => ({ id: memberId, attributes: {}, status: {}, market: {} }));
}

function weightedMemberMetricScore(member = {}, weights = {}, formatKey = 'generic') {
  const entries = Object.entries(weights || {});
  if (entries.length === 0) return 0;
  const totalWeight = entries.reduce((sum, [, weight]) => sum + num(weight, 0), 0);
  if (totalWeight <= 0) return 0;
  return entries.reduce(
    (sum, [metric, weight]) => sum + resolveMemberJobMetric(member, metric, formatKey) * num(weight, 0),
    0
  ) / totalWeight;
}

function resolveMemberJobMetric(member = {}, metric = '', formatKey = 'generic') {
  const attributes = member?.attributes ?? {};
  const status = member?.status ?? {};
  const market = member?.market ?? {};

  switch (metric) {
    case 'talk':
      return statToPct(attributes.talk);
    case 'variety':
      return statToPct(attributes.variety_sense, attributes.varietySense);
    case 'professionalism':
      return statToPct(attributes.professionalism);
    case 'pressure':
      return statToPct(attributes.pressure_resilience, attributes.pressure);
    case 'consistency':
      return statToPct(attributes.consistency);
    case 'sns':
      return statToPct(attributes.sns_skill, attributes.snsSkill);
    case 'visual':
      return statToPct(attributes.visual_marketability, attributes.visual);
    case 'commercial':
      return statToPct(attributes.commercial_value, attributes.commercialValue);
    case 'expression':
      return statToPct(attributes.expression);
    case 'stage':
      return statToPct(attributes.stage_presence, attributes.stagePresence);
    case 'fanService':
      return statToPct(attributes.fan_service, attributes.fanService);
    case 'stamina':
      return clamp(num(status.stamina, 100), 0, 100);
    case 'morale':
      return clamp(num(status.morale, 80), 0, 100);
    case 'fatigue':
      return clamp(num(status.fatigue, 0), 0, 100);
    case 'fame':
      return clamp(num(market.fame, 0), 0, 100);
    case 'mediaHeat':
      return clamp(num(market.mediaHeat, 0), 0, 100);
    case 'popularity':
      return statToPct(attributes.popularity);
    case 'vocal':
      return statToPct(attributes.vocal);
    case 'teamwork':
      return statToPct(attributes.teamwork);
    case 'formatExp':
      return clamp(getMemberFormatExp(member, formatKey) * 5, 0, 100);
    default:
      return 50;
  }
}

function getMemberFormatExp(member = {}, formatKey = 'generic') {
  const formatExp = member?.market?.formatExp;
  if (!formatExp || typeof formatExp !== 'object') return 0;
  return clamp(num(formatExp[formatKey], 0), 0, 20);
}

function buildExecutionHeadline(formatProfile, quality, inviteAssessment, viability, executionCore, formatExpAverage) {
  if (viability.status === JOB_SETTLEMENT_STATUS.cancelled) {
    return `${formatProfile.label} collapsed before recording because the cast could not hold together.`;
  }
  if (quality >= 88) {
    return `${formatProfile.label} turned into a cut-through moment; editors will keep more of this than expected.`;
  }
  if (quality >= 74) {
    return `${formatProfile.label} delivered cleanly and looked repeatable on set.`;
  }
  if (quality >= 58) {
    return `${formatProfile.label} got through, but the final edit will need help.`;
  }
  if (num(inviteAssessment?.marketPull, 0) >= num(inviteAssessment?.skillFit, 0) + 8) {
    return `${formatProfile.label} exposed the gap between booking heat and actual on-camera fit.`;
  }
  if (formatExpAverage >= 2.5 && executionCore >= 62) {
    return `${formatProfile.label} was rescued by repetition and basic set survival.`;
  }
  return `${formatProfile.label} landed awkwardly and the room never quite warmed up.`;
}

function buildExecutionNotes(formatProfile, quality, executionCore, readiness, fatiguePenalty, formatExpAverage) {
  const notes = [];
  if (executionCore >= 72) notes.push(`${formatProfile.label} core skill checked out on camera.`);
  if (readiness >= 70) notes.push('Professionalism and stress handling kept the job stable.');
  if (fatiguePenalty >= 18) notes.push('Fatigue bled into delivery and capped the upside.');
  if (formatExpAverage >= 2.5) notes.push('formatExp added visible smoothness in timing and set behavior.');
  if (quality < 58) notes.push('This should not be read as \"bad luck\" only; the lane fit still needs work.');
  return notes.slice(0, 3);
}

function createEmptyFormatExpState() {
  return Object.keys(EXTERNAL_WORK_FORMAT_PROFILE).reduce((state, key) => {
    state[key] = 0;
    return state;
  }, {});
}

function statToPct(...values) {
  return clamp(num(...values, 10) * 5, 0, 100);
}

function containsAny(text, needles = []) {
  const source = String(text || '').toLowerCase();
  return needles.some((needle) => source.includes(String(needle || '').toLowerCase()));
}

function sumValues(values = []) {
  return (Array.isArray(values) ? values : []).reduce((sum, value) => sum + num(value, 0), 0);
}

function clonePlainValue(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function resolveJobProfile(subtype) {
  return JOB_TYPE_PROFILE[canonicalJobSubtype(subtype)] || JOB_TYPE_PROFILE.generic;
}

function isMemberAvailableForJob(member) {
  return evaluateJobMemberAvailability(member).available;
}

function isJobScheduleEntry(entry = {}) {
  return entry?.kind === 'job' && entry?.status !== 'completed' && entry?.status !== 'cancelled';
}

function isJobEntryDue(entry = {}, referenceDate, windowEnd) {
  const dateKey = normalizeDateKey(entry.dateKey || entry.startsAt);
  if (!dateKey) return false;
  return dateKey >= referenceDate && dateKey <= windowEnd;
}

function normalizeExpectationTag(entry = {}) {
  const metadata = entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : {};
  if (String(metadata.expectationTag || '').trim()) return String(metadata.expectationTag).trim();
  const subtype = canonicalJobSubtype(entry.subtype);
  if (subtype === 'shortVideo') return 'tiktok';
  if (subtype === 'stream') return 'youtube';
  return subtype || 'job';
}

function createJobsDelta() {
  return {
    jobsCompleted: 0,
    fanTrustChange: 0,
    goodwillChange: 0,
    reputationChange: 0,
    boardTrustChange: 0,
    walletIndexChange: 0,
    financeEntriesQueued: 0,
    revenueBooked: 0,
    costsBooked: 0,
    youtubeCount: 0,
    tiktokCount: 0,
    externalInviteCount: 0,
    brandCount: 0,
    tvCount: 0,
    formatExpGain: 0,
    moraleDrops: [],
    loyaltyDrops: [],
  };
}

function compareJobEntries(left = {}, right = {}) {
  const leftDate = normalizeDateKey(left.dateKey || left.startsAt);
  const rightDate = normalizeDateKey(right.dateKey || right.startsAt);
  if (leftDate !== rightDate) return leftDate.localeCompare(rightDate);
  return String(left.id || '').localeCompare(String(right.id || ''));
}

function pushUnique(list, value) {
  if (!Array.isArray(list) || !value) return;
  if (!list.includes(value)) list.push(value);
}

function trimHistory(list, limit) {
  if (!Array.isArray(list)) return;
  if (list.length > limit) {
    list.splice(0, list.length - limit);
  }
}

function uniqueStrings(values = []) {
  return [...new Set((Array.isArray(values) ? values : []).map((value) => String(value ?? '').trim()).filter(Boolean))];
}

function canonicalJobSubtype(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'shortvideo') return 'shortVideo';
  if (normalized === 'stream') return 'stream';
  if (normalized === 'tv') return 'tv';
  if (normalized === 'brand') return 'brand';
  if (normalized === 'radio') return 'radio';
  if (normalized === 'magazine') return 'magazine';
  if (normalized === 'interview') return 'interview';
  if (normalized === 'photo') return 'photo';
  return normalized || 'generic';
}

function addDaysToDateKey(dateKey, days = 7) {
  const safeDate = normalizeDateKey(dateKey);
  if (!safeDate) return '';
  const [year, month, day] = safeDate.split('-').map((value) => Number(value));
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + Math.max(0, Math.round(num(days, 7)) - 1));
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

function normalizeDateKey(value) {
  const source = String(value || '').trim();
  if (!source) return '';
  const match = source.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(source);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

function normalizeTickDays(value) {
  const days = Number(value);
  if (!Number.isFinite(days) || days <= 0) return 7;
  return Math.max(1, Math.round(days));
}

function clean(value) {
  return String(value ?? '').trim();
}

function average(values = []) {
  const valid = values.filter((value) => Number.isFinite(Number(value)));
  if (valid.length === 0) return 0;
  return valid.reduce((sum, value) => sum + Number(value), 0) / valid.length;
}

function num(value, fallback = 0, secondFallback = 0) {
  const candidates = [value, fallback, secondFallback];
  for (const candidate of candidates) {
    const parsed = Number(candidate);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value)));
}

export default {
  JOBS_ENGINE_VERSION,
  JOB_SETTLEMENT_STATUS,
  JOB_TYPE_PROFILE,
  EXTERNAL_WORK_FORMAT_PROFILE,
  runJobsPhase,
  ensureJobsRuntimeState,
  collectDueJobEntries,
  settleJobEntry,
  applyJobOutcome,
  resolveJobParticipants,
  evaluateJobMemberAvailability,
  evaluateJobViability,
  calculateExternalWorkInviteAssessment,
  scoreMemberForExternalWorkInvite,
  calculateJobPerformance,
  calculateJobFinance,
  calculateJobAfterglow,
  calculateJobFanImpact,
  calculateJobMemberImpact,
  applyJobMemberImpact,
  queueJobFinanceEntries,
  persistJobOutcome,
  refreshPendingJobsView,
};
