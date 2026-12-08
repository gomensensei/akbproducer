import { getMember, listMembers, listStaff } from '../state/gameState.js';
import {
  getMedicalRecoveryPlan,
  MEDICAL_HIATUS_REASON,
  MEDICAL_RECOVERY_PLAN_SOURCE,
} from './medicalSupport.js';
import { guessRecoveryCoachId } from './trainingEngine.js';

export const MEDICAL_CENTER_ENGINE_VERSION = '0.1.0';
export const MEDICAL_LEDGER_LIMIT = 160;
export const THERAPY_BASE_COST = 280000;

export function ensureMedicalCenterState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureMedicalCenterState() requires a valid gameState.');
  }
  if (!gameState.records) gameState.records = {};
  if (!Array.isArray(gameState.records.medicalLedger)) gameState.records.medicalLedger = [];
  return gameState.records.medicalLedger;
}

export function listMedicalRoster(gameState) {
  ensureMedicalCenterState(gameState);
  const support = resolveRecoverySupport(gameState);
  const recoveryCoachId = guessRecoveryCoachId(gameState);
  const roomLevel = Math.max(1, num(gameState?.facilities?.medicalRoom, 1));

  return listMembers(gameState)
    .map((member) => normalizeMedicalMember(member, {
      support,
      recoveryCoachId,
      roomLevel,
    }))
    .sort((left, right) => right.priorityScore - left.priorityScore || left.name.localeCompare(right.name, 'zh-HK'));
}

export function buildMedicalCenterOverview(gameState) {
  const roster = listMedicalRoster(gameState);
  const critical = roster.filter((member) => member.priority === 'critical');
  const injured = roster.filter((member) => member.injuryDays > 0);
  const hiatus = roster.filter((member) => member.availabilityLock);
  const planned = roster.filter((member) => member.hasRecoveryPlan);
  const untreatedRedline = critical.filter((member) => !member.availabilityLock && !member.hasRecoveryPlan);
  const roomLevel = Math.max(1, num(gameState?.facilities?.medicalRoom, 1));
  const support = resolveRecoverySupport(gameState);
  const latestAction = Array.isArray(gameState?.records?.medicalLedger) && gameState.records.medicalLedger.length
    ? gameState.records.medicalLedger[gameState.records.medicalLedger.length - 1]
    : null;

  return {
    roomLevel,
    rehearsalRoomLevel: Math.max(1, num(gameState?.facilities?.rehearsalRoom, 1)),
    recoveryStaffCount: support.staffCount,
    recoveryPower: support.recoveryPower,
    funds: num(gameState?.global?.funds, 0),
    criticalCount: critical.length,
    injuredCount: injured.length,
    hiatusCount: hiatus.length,
    recoveryPlannedCount: planned.length,
    untreatedRedlineCount: untreatedRedline.length,
    averageTherapyCost: critical.length
      ? round0(average(critical.map((member) => member.deepTherapyCost)))
      : round0(THERAPY_BASE_COST),
    topMember: critical[0] ?? roster[0] ?? null,
    latestAction,
  };
}

export function scheduleRecoveryPlan(gameState, memberId, options = {}) {
  ensureMedicalCenterState(gameState);
  const member = getMember(gameState, memberId);
  if (!member) return { ok: false, reason: 'member-not-found' };

  if (!member.queues || typeof member.queues !== 'object') member.queues = {};
  const coachId = clean(options.coachId || guessRecoveryCoachId(gameState)) || null;
  const plan = {
    id: `medical_recovery_${clean(member.id)}_${currentTick(gameState)}`,
    active: true,
    intensity: 'light',
    focus: 'physical',
    coachId,
    source: MEDICAL_RECOVERY_PLAN_SOURCE,
    plannedAtTick: currentTick(gameState),
    plannedAtDate: clean(gameState?.meta?.date),
    metadata: {
      medicalRecovery: true,
    },
  };

  member.queues.scheduledTraining = [plan];
  pushStatusNote(member, `Recovery track assigned at tick ${currentTick(gameState)}.`);
  const entry = recordMedicalAction(gameState, member, {
    action: 'recovery-plan',
    message: 'Assigned a light recovery plan.',
    metadata: {
      coachId,
    },
  });

  return {
    ok: true,
    memberId: member.id,
    plan,
    ledgerEntry: entry,
  };
}

export function applyDeepTissueTherapy(gameState, memberId, options = {}) {
  ensureMedicalCenterState(gameState);
  const member = getMember(gameState, memberId);
  if (!member) return { ok: false, reason: 'member-not-found' };

  const support = resolveRecoverySupport(gameState);
  const cost = computeDeepTherapyCost(gameState, member, support);
  const funds = num(gameState?.global?.funds, 0);
  if (funds < cost) {
    return {
      ok: false,
      reason: 'insufficient-funds',
      requiredFunds: cost,
      availableFunds: funds,
    };
  }

  const gains = computeTherapyGains(gameState, member, support);
  gameState.global.funds = round2(Math.max(0, funds - cost));

  member.status.stamina = clamp(num(member?.status?.stamina, 100) + gains.staminaGain, 0, 100);
  member.status.fatigue = clamp(num(member?.status?.fatigue, 0) - gains.fatigueDrop, 0, 100);
  member.status.hiddenFatigue = clamp(num(member?.status?.hiddenFatigue, 0) - gains.hiddenFatigueDrop, 0, 100);
  member.status.soreness = clamp(num(member?.status?.soreness, 0) - gains.sorenessDrop, 0, 100);
  member.status.injuryDays = Math.max(0, Math.round(num(member?.status?.injuryDays, 0) - gains.injuryDaysDrop));
  member.status.morale = clamp(num(member?.status?.morale, 80) + gains.moraleGain, 0, 100);
  member.status.confidence = clamp(num(member?.status?.confidence, 70) + gains.confidenceGain, 0, 100);
  updateCurrentCondition(member);

  pushStatusNote(member, `Deep therapy booked at tick ${currentTick(gameState)}.`);
  const entry = recordMedicalAction(gameState, member, {
    action: 'deep-therapy',
    message: 'Booked deep tissue therapy.',
    fundsDelta: round2(-cost),
    metadata: gains,
  });

  return {
    ok: true,
    memberId: member.id,
    fundsDelta: round2(-cost),
    gains,
    ledgerEntry: entry,
  };
}

export function placeMemberOnHiatus(gameState, memberId, options = {}) {
  ensureMedicalCenterState(gameState);
  const member = getMember(gameState, memberId);
  if (!member) return { ok: false, reason: 'member-not-found' };

  if (!member.queues || typeof member.queues !== 'object') member.queues = {};
  member.status.availabilityLock = true;
  member.status.availabilityLockReason = MEDICAL_HIATUS_REASON;
  member.queues.scheduledTraining = [];
  member.status.hiddenFatigue = clamp(num(member?.status?.hiddenFatigue, 0) - 8, 0, 100);
  member.status.fatigue = clamp(num(member?.status?.fatigue, 0) - 6, 0, 100);
  member.status.soreness = clamp(num(member?.status?.soreness, 0) - 6, 0, 100);
  member.status.fanPressure = clamp(num(member?.status?.fanPressure, 0) - 10, 0, 100);
  member.status.morale = clamp(num(member?.status?.morale, 80) + 5, 0, 100);
  pushStatusNote(member, clean(options.note) || `Placed on medical hiatus at tick ${currentTick(gameState)}.`);
  updateCurrentCondition(member);

  const entry = recordMedicalAction(gameState, member, {
    action: 'hiatus-on',
    message: 'Locked the member for recovery hiatus.',
    metadata: {
      note: clean(options.note),
    },
  });

  return {
    ok: true,
    memberId: member.id,
    ledgerEntry: entry,
  };
}

export function releaseMemberFromHiatus(gameState, memberId) {
  ensureMedicalCenterState(gameState);
  const member = getMember(gameState, memberId);
  if (!member) return { ok: false, reason: 'member-not-found' };

  member.status.availabilityLock = false;
  if (clean(member.status.availabilityLockReason) === MEDICAL_HIATUS_REASON) {
    member.status.availabilityLockReason = '';
  }
  pushStatusNote(member, `Released from medical hiatus at tick ${currentTick(gameState)}.`);
  updateCurrentCondition(member);

  const entry = recordMedicalAction(gameState, member, {
    action: 'hiatus-off',
    message: 'Released the member from hiatus.',
  });

  return {
    ok: true,
    memberId: member.id,
    ledgerEntry: entry,
  };
}

export function stabilizeRedlineMembers(gameState) {
  ensureMedicalCenterState(gameState);
  const roster = listMedicalRoster(gameState);
  const targets = roster.filter((member) => member.priority === 'critical' && !member.availabilityLock);
  let hiatusCount = 0;
  let recoveryCount = 0;

  targets.forEach((member) => {
    if (member.injuryDays > 0 || member.stamina <= 20 || member.hiddenFatigue >= 80) {
      placeMemberOnHiatus(gameState, member.id, {
        note: 'Auto-stabilized from redline roster.',
      });
      hiatusCount += 1;
      return;
    }
    scheduleRecoveryPlan(gameState, member.id);
    recoveryCount += 1;
  });

  return {
    ok: true,
    targetedCount: targets.length,
    hiatusCount,
    recoveryCount,
  };
}

function normalizeMedicalMember(member, context) {
  const recoveryPlan = getMedicalRecoveryPlan(member);
  const priorityScore = computeMedicalPriorityScore(member);
  const priority = resolveMedicalPriority(priorityScore, member);
  const suggestedAction = resolveSuggestedAction(member, priority, recoveryPlan);
  const deepTherapyCost = computeDeepTherapyCost(
    { facilities: { medicalRoom: context.roomLevel } },
    member,
    context.support
  );

  return {
    id: clean(member.id),
    name: clean(member.displayName || member?.profile?.name_ja || member.id),
    generation: clean(member?.profile?.generation || member?.profile?.generationGroup),
    priority,
    priorityScore: round1(priorityScore),
    suggestedAction,
    stamina: round0(num(member?.status?.stamina, 100)),
    morale: round0(num(member?.status?.morale, 80)),
    fatigue: round0(num(member?.status?.fatigue, 0)),
    hiddenFatigue: round0(num(member?.status?.hiddenFatigue, 0)),
    soreness: round0(num(member?.status?.soreness, 0)),
    confidence: round0(num(member?.status?.confidence, 70)),
    fanPressure: round0(num(member?.status?.fanPressure, 0)),
    injuryDays: round0(num(member?.status?.injuryDays, 0)),
    currentCondition: clean(member?.status?.currentCondition) || 'fit',
    availabilityLock: member?.status?.availabilityLock === true,
    hasRecoveryPlan: Boolean(recoveryPlan),
    recoveryPlan,
    recoveryCoachId: clean(recoveryPlan?.coachId || context.recoveryCoachId),
    deepTherapyCost,
    tags: buildMedicalTags(member, priority, recoveryPlan),
  };
}

function computeMedicalPriorityScore(member) {
  return round1(
    num(member?.status?.injuryDays, 0) * 7 +
      Math.max(0, 100 - num(member?.status?.stamina, 100)) * 0.34 +
      num(member?.status?.hiddenFatigue, 0) * 0.42 +
      num(member?.status?.fatigue, 0) * 0.18 +
      num(member?.status?.soreness, 0) * 0.12 +
      Math.max(0, 100 - num(member?.status?.morale, 80)) * 0.08 +
      num(member?.status?.fanPressure, 0) * 0.05 +
      (member?.status?.availabilityLock === true ? 8 : 0)
  );
}

function resolveMedicalPriority(score, member) {
  if (num(member?.status?.injuryDays, 0) > 0 || score >= 72) return 'critical';
  if (score >= 48) return 'high';
  if (score >= 28 || member?.status?.availabilityLock === true) return 'watch';
  return 'stable';
}

function resolveSuggestedAction(member, priority, recoveryPlan) {
  if (member?.status?.availabilityLock === true) return 'release-check';
  if (priority === 'critical' && num(member?.status?.injuryDays, 0) > 0) return 'deep-therapy';
  if (priority === 'critical') return 'hiatus';
  if (priority === 'high' && !recoveryPlan) return 'recovery-plan';
  if (priority === 'high') return 'monitor';
  if (priority === 'watch' && !recoveryPlan) return 'recovery-plan';
  return 'monitor';
}

function resolveRecoverySupport(gameState) {
  const recoveryStaff = listStaff(gameState).filter((staff) => {
    const role = clean(staff?.profile?.role || staff?.name).toLowerCase();
    return role.includes('doctor') || role.includes('physio') || role.includes('medical');
  });
  const staffCount = recoveryStaff.length;
  const recoveryBoost = average(recoveryStaff.map((staff) => num(staff?.stats?.recoveryBoost, 0)));
  const injuryMitigation = average(recoveryStaff.map((staff) => num(staff?.stats?.injuryMitigation, 0)));
  return {
    staffCount,
    recoveryBoost,
    injuryMitigation,
    recoveryPower: round1(recoveryBoost * 2 + injuryMitigation * 2.4 + staffCount * 5),
  };
}

function computeDeepTherapyCost(gameState, member, support) {
  const roomLevel = Math.max(1, num(gameState?.facilities?.medicalRoom, 1));
  const riskPremium =
    num(member?.status?.injuryDays, 0) * 26000 +
    num(member?.status?.hiddenFatigue, 0) * 900 +
    Math.max(0, 40 - num(member?.status?.stamina, 100)) * 1800;
  const facilityDiscount = roomLevel * 28000;
  const staffDiscount = num(support?.recoveryPower, 0) * 1200;
  return round0(Math.max(110000, THERAPY_BASE_COST + riskPremium - facilityDiscount - staffDiscount));
}

function computeTherapyGains(gameState, member, support) {
  const roomLevel = Math.max(1, num(gameState?.facilities?.medicalRoom, 1));
  const supportPower = num(support?.recoveryPower, 0);
  const injuryDays = num(member?.status?.injuryDays, 0);
  return {
    staminaGain: round1(14 + roomLevel * 3 + supportPower * 0.14),
    fatigueDrop: round1(10 + roomLevel * 2 + supportPower * 0.1),
    hiddenFatigueDrop: round1(18 + roomLevel * 3 + supportPower * 0.16),
    sorenessDrop: round1(14 + roomLevel * 2 + supportPower * 0.1),
    injuryDaysDrop: Math.min(injuryDays, round0(2 + roomLevel + supportPower * 0.08)),
    moraleGain: round1(3 + roomLevel * 0.8),
    confidenceGain: round1(2 + roomLevel * 0.5),
  };
}

function buildMedicalTags(member, priority, recoveryPlan) {
  const tags = [priority.toUpperCase()];
  if (num(member?.status?.injuryDays, 0) > 0) tags.push('INJURED');
  if (member?.status?.availabilityLock === true) tags.push('HIATUS');
  if (num(member?.status?.hiddenFatigue, 0) >= 70) tags.push('OVERLOAD');
  if (num(member?.status?.stamina, 100) <= 24) tags.push('LOW STA');
  if (recoveryPlan) tags.push('RECOVERY PLAN');
  return tags;
}

function updateCurrentCondition(member) {
  if (!member?.status) return;
  if (num(member.status.injuryDays, 0) > 0) {
    member.status.currentCondition = 'injured';
    return;
  }
  if (num(member.status.stamina, 100) <= 22) {
    member.status.currentCondition = 'exhausted';
    return;
  }
  if (num(member.status.fatigue, 0) >= 60 || num(member.status.hiddenFatigue, 0) >= 60) {
    member.status.currentCondition = 'heavy';
    return;
  }
  member.status.currentCondition = 'fit';
}

function recordMedicalAction(gameState, member, payload = {}) {
  ensureMedicalCenterState(gameState);
  const entry = {
    id: `medical_${currentTick(gameState)}_${clean(member?.id)}_${clean(payload.action)}`,
    tick: currentTick(gameState),
    date: clean(gameState?.meta?.date),
    memberId: clean(member?.id),
    memberName: clean(member?.displayName || member?.profile?.name_ja || member?.id),
    action: clean(payload.action),
    message: clean(payload.message),
    fundsDelta: round2(num(payload.fundsDelta, 0)),
    metadata: clonePlain(payload.metadata ?? {}),
  };
  gameState.records.medicalLedger.push(entry);
  if (gameState.records.medicalLedger.length > MEDICAL_LEDGER_LIMIT) {
    gameState.records.medicalLedger = gameState.records.medicalLedger.slice(-MEDICAL_LEDGER_LIMIT);
  }
  return entry;
}

function pushStatusNote(member, note) {
  if (!member?.status) return;
  if (!Array.isArray(member.status.notes)) member.status.notes = [];
  const text = clean(note);
  if (!text) return;
  member.status.notes.push(text);
  if (member.status.notes.length > 12) {
    member.status.notes = member.status.notes.slice(-12);
  }
}

function currentTick(gameState) {
  return Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
}

function average(values = []) {
  const nums = values.map((value) => num(value, NaN)).filter(Number.isFinite);
  if (!nums.length) return 0;
  return nums.reduce((sum, value) => sum + value, 0) / nums.length;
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

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value, min)));
}

function round0(value) {
  return Math.round(num(value, 0));
}

function round1(value) {
  return Math.round(num(value, 0) * 10) / 10;
}

function round2(value) {
  return Math.round(num(value, 0) * 100) / 100;
}

function clonePlain(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export default {
  MEDICAL_CENTER_ENGINE_VERSION,
  ensureMedicalCenterState,
  listMedicalRoster,
  buildMedicalCenterOverview,
  scheduleRecoveryPlan,
  applyDeepTissueTherapy,
  placeMemberOnHiatus,
  releaseMemberFromHiatus,
  stabilizeRedlineMembers,
};
