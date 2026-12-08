import { DEFAULT_SCHEDULE_TIMEZONE, SCHEDULE_KIND } from './scheduleResolver.js';

export function buildRecoveryEntry(memberId, memberName, dateKey, slotId, isFullDay) {
  const startHour = slotId === 'am' ? 9 : 14;
  const endHour = Math.min(23, startHour + 4);

  return {
    id: `recovery_${memberId}_${dateKey}_${slotId}`,
    kind: SCHEDULE_KIND.misc,
    subtype: 'recoveryblock',
    title: `${memberName} 休養保留`,
    venue: '醫療 / 休養時段',
    status: 'scheduled',
    dateKey,
    dateLabel: dateKey,
    startsAt: `${dateKey}T${String(startHour).padStart(2, '0')}:00:00${DEFAULT_SCHEDULE_TIMEZONE}`,
    endsAt: `${dateKey}T${endHour}:00:00${DEFAULT_SCHEDULE_TIMEZONE}`,
    memberIds: [memberId],
    memberNames: [memberName],
    castSize: 1,
    workload: 0.4,
    visibility: 0.2,
    scale: 0.8,
    notes: [
      '已由週營運預留。',
      '此休養時段保留在本週內時，疲勞結算會給予額外恢復。',
    ],
    metadata: {
      calendarMode: 'recovery',
      calendarSlot: slotId,
      fullDay: Boolean(isFullDay),
      source: 'weeklyCalendar',
    },
  };
}
