export const MEDICAL_RECOVERY_PLAN_SOURCE = 'ui_medical_center';
export const MEDICAL_RECOVERY_PLAN_PREFIX = 'medical_recovery_';
export const MEDICAL_HIATUS_REASON = 'medical-hiatus';

export function getActiveScheduledTrainingItem(member = {}) {
  const queue = Array.isArray(member?.queues?.scheduledTraining) ? member.queues.scheduledTraining : [];
  return queue.find((item) => item && item.active !== false) ?? null;
}

export function isMedicalRecoveryTrainingItem(item = {}) {
  const source = clean(item?.source).toLowerCase();
  const itemId = clean(item?.id);
  return source === MEDICAL_RECOVERY_PLAN_SOURCE ||
    itemId.startsWith(MEDICAL_RECOVERY_PLAN_PREFIX) ||
    item?.metadata?.medicalRecovery === true;
}

export function getMedicalRecoveryPlan(member = {}) {
  const active = getActiveScheduledTrainingItem(member);
  if (!isMedicalRecoveryTrainingItem(active)) return null;
  return {
    id: clean(active?.id),
    intensity: clean(active?.intensity) || 'light',
    focus: clean(active?.focus) || 'physical',
    coachId: clean(active?.coachId),
    source: clean(active?.source) || MEDICAL_RECOVERY_PLAN_SOURCE,
    plannedAtTick: toNumber(active?.plannedAtTick, 0),
    plannedAtDate: clean(active?.plannedAtDate),
    metadata: clonePlain(active?.metadata ?? {}),
  };
}

export function hasMedicalRecoveryPlan(member = {}) {
  return Boolean(getMedicalRecoveryPlan(member));
}

export function isMedicalHiatus(member = {}) {
  return member?.status?.availabilityLock === true &&
    clean(member?.status?.availabilityLockReason).toLowerCase() === MEDICAL_HIATUS_REASON;
}

function clean(value) {
  return String(value ?? '').trim();
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clonePlain(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export default {
  MEDICAL_RECOVERY_PLAN_SOURCE,
  MEDICAL_RECOVERY_PLAN_PREFIX,
  MEDICAL_HIATUS_REASON,
  getActiveScheduledTrainingItem,
  isMedicalRecoveryTrainingItem,
  getMedicalRecoveryPlan,
  hasMedicalRecoveryPlan,
  isMedicalHiatus,
};
