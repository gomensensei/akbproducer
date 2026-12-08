import { buildRecoveryEntry } from '../resolver/recoveryEntry.js';
import { getMember, listMembers, touchGameState } from '../state/gameState.js';
import { buildMedicalCenterOverview } from '../engine/medicalCenterEngine.js';
import { getMedicalRecoveryPlan, isMedicalHiatus } from '../engine/medicalSupport.js';
import { LIVE_TYPE_PROFILE, evaluateLiveMemberAvailability } from '../engine/liveEngine.js';
import {
  DEFAULT_SCHEDULE_TIMEZONE,
  SCHEDULE_KIND,
  ensureScheduleState,
  evaluateMemberScheduleAvailability,
  isEntryActive,
  rebuildScheduleIndexes,
  upsertScheduleEntry,
} from '../resolver/scheduleResolver.js';
import {
  WEEKLY_OPERATIONS_PLANNER_VERSION,
  createWeeklyOperationsPlanner,
  ensureWeeklyOperationsPlannerStyles,
} from './weeklyOperationsPlanner.js';

export const WEEKLY_CALENDAR_VERSION = '0.2.1';
export const WEEKLY_CALENDAR_RECOVERY_SUBTYPE = 'recoveryblock';

const STYLE_ID = 'akb-weekly-calendar-css';
const DEFAULT_FILTER = 'all';
const DAY_LOAD_ALERT_THRESHOLD = 6;

const FILTER_OPTIONS = Object.freeze([
  { value: 'all', label: '全部排程' },
  { value: 'live', label: '公演' },
  { value: 'job', label: '工作' },
  { value: 'recovery', label: '休養' },
  { value: 'medical', label: '醫療風險' },
  { value: 'blocked', label: '受阻排程' },
]);

const SLOT_DEFINITIONS = Object.freeze([
  {
    id: 'am',
    label: '上半日',
    description: '訓練 / 會議 / 移動 / 半日休養',
    genericHour: 10,
    liveHour: 11,
    jobHour: 10,
    recoveryHour: 9,
  },
  {
    id: 'pm',
    label: '下半日',
    description: '媒體 / 公演 / 醫療 / 晚場',
    genericHour: 15,
    liveHour: 19,
    jobHour: 15,
    recoveryHour: 14,
  },
]);

const SLOT_BY_ID = Object.freeze(
  Object.fromEntries(SLOT_DEFINITIONS.map((slot) => [slot.id, slot]))
);

export function ensureWeeklyCalendarStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./weeklyCalendar.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createWeeklyCalendar(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createWeeklyCalendar() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureWeeklyCalendarStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedEntryId: clean(options.initialSelectedEntryId),
    filter: clean(options.initialFilter) || DEFAULT_FILTER,
    message: clean(options.initialMessage),
    draggedEntryId: '',
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'weekly-calendar-root';
  state.root.dataset.uiModule = 'weekly-calendar';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('change', onChange);
  state.root.addEventListener('dragstart', onDragStart);
  state.root.addEventListener('dragover', onDragOver);
  state.root.addEventListener('drop', onDrop);
  state.root.addEventListener('dragend', onDragEnd);
  render();

  return {
    version: WEEKLY_CALENDAR_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSelectedEntryId != null) state.selectedEntryId = clean(nextOptions.initialSelectedEntryId);
      if (nextOptions.initialFilter != null) state.filter = clean(nextOptions.initialFilter) || DEFAULT_FILTER;
      if (nextOptions.initialMessage != null) state.message = clean(nextOptions.initialMessage);
      state.callbacks = {
        ...state.callbacks,
        onStateMutated: nextOptions.onStateMutated ?? state.callbacks.onStateMutated,
        onNavigate: nextOptions.onNavigate ?? state.callbacks.onNavigate,
      };
      render();
      return this;
    },
    destroy() {
      state.root.removeEventListener('click', onClick);
      state.root.removeEventListener('change', onChange);
      state.root.removeEventListener('dragstart', onDragStart);
      state.root.removeEventListener('dragover', onDragOver);
      state.root.removeEventListener('drop', onDrop);
      state.root.removeEventListener('dragend', onDragEnd);
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest?.('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;

    const action = clean(trigger.dataset.action);
    const entryId = clean(trigger.dataset.entryId);

    if (action === 'select-entry') {
      state.selectedEntryId = entryId;
      render();
      return;
    }

    if (action === 'shift-entry') {
      shiftEntry(entryId, trigger.dataset.direction);
      return;
    }

    if (action === 'move-entry-slot') {
      moveEntryToWindow(entryId, trigger.dataset.dateKey, trigger.dataset.slotId);
      return;
    }

    if (action === 'open-entry-route') {
      openEntryRoute(entryId);
      return;
    }

    if (action === 'open-medical-entry') {
      openMedicalRouteForEntry(entryId);
      return;
    }

    if (action === 'open-medical-member') {
      openMedicalRouteForMember(trigger.dataset.memberId);
      return;
    }

    if (action === 'schedule-recovery') {
      scheduleRecovery({
        memberId: trigger.dataset.memberId,
        dateKey: trigger.dataset.dateKey,
        slotId: trigger.dataset.slotId,
        duration: trigger.dataset.duration,
      });
      return;
    }

    if (action === 'delete-entry') {
      deleteEntry(entryId);
      return;
    }

    if (action === 'open-inbox') {
      const selectedId = clean(trigger.dataset.inboxId);
      if (!selectedId) return;
      state.callbacks.onNavigate?.('inbox', {
        tab: 'inbox',
        selectedId,
      });
    }
  }

  function onChange(event) {
    const targetRef = event.target;
    if (targetRef?.name !== 'weeklyCalendarFilter') return;
    state.filter = clean(targetRef.value) || DEFAULT_FILTER;
    render();
  }

  function onDragStart(event) {
    const trigger = event.target.closest?.('[data-drag-entry-id]');
    if (!trigger || !state.root.contains(trigger)) return;
    const entryId = clean(trigger.dataset.dragEntryId);
    if (!entryId) return;

    state.draggedEntryId = entryId;
    if (event.dataTransfer?.setData) event.dataTransfer.setData('text/plain', entryId);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  function onDragOver(event) {
    const zone = event.target.closest?.('[data-drop-slot="true"]');
    if (!zone || !state.root.contains(zone)) return;
    event.preventDefault?.();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  }

  function onDrop(event) {
    const zone = event.target.closest?.('[data-drop-slot="true"]');
    if (!zone || !state.root.contains(zone)) return;
    event.preventDefault?.();

    const entryId = clean(state.draggedEntryId || event.dataTransfer?.getData?.('text/plain'));
    state.draggedEntryId = '';
    if (!entryId) return;

    moveEntryToWindow(entryId, zone.dataset.dateKey, zone.dataset.slotId);
  }

  function onDragEnd() {
    state.draggedEntryId = '';
  }

  function shiftEntry(entryId, direction) {
    const entry = findCalendarEntry(state.gameState, entryId);
    if (!entry) return;
    const currentDateKey = normalizeDateKey(entry.dateKey);
    if (!currentDateKey) return;
    const nextDateKey = addDaysToDateKey(currentDateKey, clean(direction) === 'earlier' ? -1 : 1);
    moveEntryToWindow(entryId, nextDateKey, resolveEntrySlotId(entry));
  }

  function moveEntryToWindow(entryId, dateKey, slotId) {
    if (!state.gameState || !entryId) return;
    ensureScheduleState(state.gameState);
    const nextDateKey = normalizeDateKey(dateKey);
    const nextSlotId = normalizeSlotId(slotId);
    if (!nextDateKey || !nextSlotId) return;

    const entry = findCalendarEntry(state.gameState, entryId);
    if (!entry) return;

    const currentDateKey = normalizeDateKey(entry.dateKey);
    const currentSlotId = resolveEntrySlotId(entry);
    if (currentDateKey === nextDateKey && currentSlotId === nextSlotId) return;

    applyEntryTiming(entry, nextDateKey, nextSlotId);
    if (!entry.metadata || typeof entry.metadata !== 'object') entry.metadata = {};
    entry.metadata.lastCalendarMoveAt = new Date().toISOString();
    entry.metadata.lastCalendarMoveFrom = { dateKey: currentDateKey, slotId: currentSlotId };
    entry.metadata.lastCalendarMoveTo = { dateKey: nextDateKey, slotId: nextSlotId };

    rebuildScheduleIndexes(state.gameState, {
      referenceDate: state.gameState?.meta?.date,
    });
    touchGameState(state.gameState);
    state.selectedEntryId = entryId;

    const slotLabel = SLOT_BY_ID[nextSlotId]?.label || nextSlotId.toUpperCase();
    announce(`${clean(entry.title) || '排程'} 已移到 ${nextDateKey} ${slotLabel}。`, {
      reason: 'weekly-calendar-entry-moved',
      entryId,
      dateKey: nextDateKey,
      slotId: nextSlotId,
    });
  }

  function scheduleRecovery({ memberId, dateKey, slotId, duration }) {
    if (!state.gameState) return;
    const member = getMember(state.gameState, memberId);
    if (!member) return;

    const nextDateKey = normalizeDateKey(dateKey) || normalizeDateKey(state.gameState?.meta?.date);
    const primarySlotId = normalizeSlotId(slotId) || 'pm';
    const slotIds = clean(duration) === 'full' ? ['am', 'pm'] : [primarySlotId];
    let firstEntryId = '';

    slotIds.forEach((targetSlotId) => {
      const recoveryEntry = buildRecoveryEntry(clean(member.id), resolveMemberName(member), nextDateKey, targetSlotId, slotIds.length === 2);
      upsertScheduleEntry(state.gameState, recoveryEntry);
      if (!firstEntryId) firstEntryId = recoveryEntry.id;
    });

    rebuildScheduleIndexes(state.gameState, {
      referenceDate: state.gameState?.meta?.date,
    });
    touchGameState(state.gameState);
    state.selectedEntryId = firstEntryId;

    const label = slotIds.length === 2
      ? '全日休養'
      : `${SLOT_BY_ID[primarySlotId]?.label || primarySlotId.toUpperCase()}休養`;
    announce(`${resolveMemberName(member)} 已在 ${nextDateKey} 預留${label}。`, {
      reason: 'weekly-calendar-recovery-scheduled',
      memberId: clean(member?.id),
      dateKey: nextDateKey,
      slotIds,
    });
  }

  function deleteEntry(entryId) {
    if (!state.gameState || !entryId) return;
    ensureScheduleState(state.gameState);
    const entry = findCalendarEntry(state.gameState, entryId);
    if (!entry) return;

    state.gameState.schedules.calendar = state.gameState.schedules.calendar.filter((item) => clean(item?.id) !== entryId);
    rebuildScheduleIndexes(state.gameState, {
      referenceDate: state.gameState?.meta?.date,
    });
    touchGameState(state.gameState);
    state.selectedEntryId = '';

    announce(`${clean(entry.title) || '排程'} 已從本週週格移除。`, {
      reason: 'weekly-calendar-entry-deleted',
      entryId,
    });
  }

  function openEntryRoute(entryId) {
    const snapshot = buildSnapshot(state.gameState, { filter: state.filter, message: state.message });
    const entry = snapshot.allEntries.find((item) => item.id === entryId);
    if (!entry?.routeTab) return;
    state.callbacks.onNavigate?.(entry.routeTab, entry.routeFocus);
  }

  function openMedicalRouteForEntry(entryId) {
    const snapshot = buildSnapshot(state.gameState, { filter: state.filter, message: state.message });
    const entry = snapshot.allEntries.find((item) => item.id === entryId);
    const memberId = clean(entry?.primaryMedicalMember?.id);
    if (!memberId) return;
    openMedicalRouteForMember(memberId);
  }

  function openMedicalRouteForMember(memberId) {
    const member = getMember(state.gameState, memberId);
    if (!member) return;
    state.callbacks.onNavigate?.('medical', {
      tab: 'medical',
      search: resolveMemberName(member),
      filter: getMedicalRecoveryPlan(member) ? 'planned' : 'redline',
    });
  }

  function announce(message, detail = {}) {
    state.message = clean(message);
    state.callbacks.onStateMutated?.(state.gameState, {
      message: state.message,
      ...detail,
    });
    render();
  }

  function render() {
    const snapshot = buildSnapshot(state.gameState, {
      filter: state.filter,
      message: state.message,
    });

    if (!snapshot.visibleEntries.some((entry) => entry.id === state.selectedEntryId)) {
      state.selectedEntryId = snapshot.visibleEntries[0]?.id || '';
    }

    const selected = snapshot.allEntries.find((entry) => entry.id === state.selectedEntryId) ||
      snapshot.visibleEntries[0] ||
      null;

    state.root.innerHTML = `
      <div class="weekly-calendar">
        <section class="weekly-calendar__hero apple-glass-3d hover-glow">
          <div>
            <span class="weekly-calendar__eyebrow">本週微觀營運</span>
            <h2>星期一至日上下午調度</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="weekly-calendar__metric-grid">
            ${renderMetric('本週事件', String(snapshot.summary.weekEntryCount), '包含公演、工作與休養')}
            ${renderMetric('高壓日', String(snapshot.summary.overloadDayCount), '容易累積隱藏疲勞')}
            ${renderMetric('休養時段', String(snapshot.summary.recoveryBlockCount), '週曆內真實保留檔期')}
            ${renderMetric('醫療紅線', String(snapshot.summary.untreatedRedlineCount), '仍未處理成員')}
          </div>
        </section>

        <section class="weekly-calendar__toolbar apple-glass-3d">
          <div class="weekly-calendar__toolbar-grid">
            <label class="weekly-calendar__field">
              <span>篩選</span>
              <select class="weekly-calendar__select" name="weeklyCalendarFilter">
                ${FILTER_OPTIONS.map((option) => `<option value="${escapeHtml(option.value)}"${state.filter === option.value ? ' selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}
              </select>
            </label>
            <div class="weekly-calendar__legend">
              <span><strong>拖放</strong>：把卡片拖去另一個上下午時段會更新日期與時間。</span>
              <span><strong>休養</strong>：由右側風險雷達保留休養時段，疲勞結算會計入。</span>
              <span><strong>下半日</strong>：包含傍晚公演與夜場媒體工作。</span>
            </div>
          </div>
          <p class="weekly-calendar__note">${escapeHtml(snapshot.note)}</p>
        </section>

        ${snapshot.alerts.length ? `
          <section class="weekly-calendar__alerts">
            ${snapshot.alerts.map((alert) => renderAlert(alert)).join('')}
          </section>
        ` : ''}

        <div class="weekly-calendar__layout">
          <section class="weekly-calendar__board">
            <div class="weekly-calendar__board-grid">
              ${snapshot.days.map((day) => renderDayColumn(day, selected?.id, state.draggedEntryId)).join('')}
            </div>
          </section>

          <aside class="weekly-calendar__sidebar">
            ${selected ? renderDetail(selected) : renderEmptyPanel('尚未選中事件', '從左邊週格選一張卡，或者先為高風險成員預留休養時段。')}
            ${renderRecoveryRadar(snapshot.recoveryTargets)}
            ${snapshot.urgentInbox.length ? renderInboxDigest(snapshot.urgentInbox) : ''}
          </aside>
        </div>
      </div>
    `;
  }
}

function buildSnapshot(gameState, options = {}) {
  const referenceDate = normalizeDateKey(gameState?.meta?.date) || new Date().toISOString().slice(0, 10);
  const weekKeys = buildWeekKeys(referenceDate);
  const weekEnd = weekKeys[weekKeys.length - 1];

  if (!gameState) {
    return {
      referenceDate,
      weekEnd,
      heroCopy: '把總排程切成星期一至日上下午後，就可以在推週前先處理過載與休養。',
      note: clean(options.message) || '載入營運資料後，這裡會顯示真實 7 日微觀週格。',
      alerts: [],
      urgentInbox: [],
      days: weekKeys.map((dateKey) => buildEmptyDay(dateKey, dateKey === referenceDate)),
      allEntries: [],
      visibleEntries: [],
      recoveryTargets: [],
      summary: {
        weekEntryCount: 0,
        overloadDayCount: 0,
        recoveryBlockCount: 0,
        untreatedRedlineCount: 0,
      },
    };
  }

  ensureScheduleState(gameState);
  const medicalOverview = buildMedicalCenterOverview(gameState);
  const urgentInbox = buildUrgentInbox(gameState);
  const allEntries = (Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [])
    .filter((entry) => isEntryActive(entry) && isDateInRange(normalizeDateKey(entry?.dateKey), referenceDate, weekEnd))
    .map((entry) => normalizeWeeklyEntry(gameState, entry))
    .sort(compareCalendarEntries);
  const visibleEntries = allEntries.filter((entry) => matchesFilter(entry, clean(options.filter) || DEFAULT_FILTER));
  const recoveryTargets = buildRecoveryTargets(gameState, allEntries, weekKeys);
  const days = weekKeys.map((dateKey) => buildDaySnapshot(dateKey, dateKey === referenceDate, visibleEntries));
  const overloadDayCount = days.filter((day) => day.overloaded).length;
  const recoveryBlockCount = allEntries.filter((entry) => entry.isRecoveryBlock).length;
  const blockedCount = allEntries.filter((entry) => entry.hasBlockingIssues).length;
  const heroCopy = allEntries.length
    ? `${formatWeekRange(referenceDate, weekEnd)} 共有 ${allEntries.length} 個本週事件；其中 ${blockedCount} 個已經出現受阻或衝突，${recoveryBlockCount} 個是休養時段。`
    : `${formatWeekRange(referenceDate, weekEnd)} 目前仍然是空週。你可以先替高風險成員預留休養時段，再決定要不要安排公演或工作。`;
  const note = clean(options.message) ||
    (urgentInbox.length
      ? `收件箱仍有 ${urgentInbox.length} 份急件，接受後它們會進來這個週格。`
      : overloadDayCount > 0
        ? '本週已有高壓日。建議先把事件拖開，或者替雷達中的成員預留下半日 / 全日休養。'
        : '把卡片拖到別的上下午時段會更新日期與時間。右邊休養雷達會幫你提早騰出恢復空檔。');

  const alerts = [];
  if (urgentInbox.length > 0) {
    alerts.push({
      tone: 'alert',
      title: `收件箱仍有 ${urgentInbox.length} 份急件`,
      body: '未接受的急件不會進入微觀週格，最好在推週前先處理。',
      action: 'open-inbox',
      actionLabel: '打開收件箱',
      inboxId: urgentInbox[0].id,
    });
  }
  if (medicalOverview.untreatedRedlineCount > 0) {
    const target = recoveryTargets[0] || null;
    alerts.push({
      tone: 'warn',
      title: `${medicalOverview.untreatedRedlineCount} 位成員仍在紅線`,
      body: '目前就算排程順利，醫療紅線不處理也可能在疲勞或公演階段爆開。',
      action: 'open-medical-member',
      actionLabel: '打開醫療調度',
      memberId: clean(target?.id),
    });
  }
  if (overloadDayCount > 0) {
    const firstOverloaded = days.find((day) => day.overloaded);
    alerts.push({
      tone: 'neutral',
      title: `本週有 ${overloadDayCount} 個高壓日`,
      body: `最早的高壓日是 ${firstOverloaded?.weekdayLabel || '本週'}。把事件拆去別的上下午時段，通常比硬推更安全。`,
    });
  }

  return {
    referenceDate,
    weekEnd,
    heroCopy,
    note,
    alerts,
    urgentInbox,
    days,
    allEntries,
    visibleEntries,
    recoveryTargets,
    summary: {
      weekEntryCount: allEntries.length,
      overloadDayCount,
      recoveryBlockCount,
      untreatedRedlineCount: num(medicalOverview?.untreatedRedlineCount, 0),
    },
  };
}

function buildDaySnapshot(dateKey, isToday, entries) {
  const dayEntries = entries.filter((entry) => entry.dateKey === dateKey);
  const slots = SLOT_DEFINITIONS.map((slot) => {
    const slotEntries = dayEntries.filter((entry) => entry.slotId === slot.id);
    const loadScore = round1(slotEntries.reduce((sum, entry) => sum + entry.loadScore, 0));
    return {
      ...slot,
      dateKey,
      loadScore,
      entryCount: slotEntries.length,
      entries: slotEntries,
      overloaded: loadScore >= 3.6 || slotEntries.length >= 3,
    };
  });
  const loadScore = round1(slots.reduce((sum, slot) => sum + slot.loadScore, 0));
  const liveCount = dayEntries.filter((entry) => entry.kind === SCHEDULE_KIND.live).length;
  const overloaded = loadScore >= DAY_LOAD_ALERT_THRESHOLD || liveCount >= 4 || dayEntries.length >= 5;

  return {
    dateKey,
    label: formatDayLabel(dateKey),
    weekdayLabel: formatWeekdayLabel(dateKey),
    isToday,
    slots,
    totalCount: dayEntries.length,
    loadScore,
    blockedCount: dayEntries.filter((entry) => entry.hasBlockingIssues).length,
    overloaded,
  };
}

function buildEmptyDay(dateKey, isToday) {
  return buildDaySnapshot(dateKey, isToday, []);
}

function normalizeWeeklyEntry(gameState, entry = {}) {
  const memberIds = uniqueStrings(entry?.memberIds);
  const kind = clean(entry?.kind) || SCHEDULE_KIND.misc;
  const isRecoveryBlock = isRecoveryBlockEntry(entry);
  const members = memberIds
    .map((memberId) => normalizeWeeklyMember(gameState, memberId, entry, kind))
    .filter(Boolean);
  const issueMembers = members.filter((member) => member.hasIssue);
  const blockedCount = Math.max(arrayLength(entry?.blockedMemberIds), members.filter((member) => !member.available).length);
  const conflictCount = arrayLength(entry?.conflictedMemberIds);
  const unmatchedCount = arrayLength(entry?.unmatchedNames);
  const requestedCount = Math.max(
    arrayLength(entry?.requestedMemberIds),
    arrayLength(entry?.memberNames),
    Math.round(num(entry?.castSize, 0)),
    members.length
  );
  const medicalRiskCount = issueMembers.filter((member) => member.medicalRisk).length;
  const hasBlockingIssues = blockedCount > 0 ||
    conflictCount > 0 ||
    unmatchedCount > 0 ||
    ['blocked', 'partial', 'conflicted', 'unmatched'].includes(clean(entry?.resolutionStatus));
  const slotId = resolveEntrySlotId(entry);
  const routeTab = kind === SCHEDULE_KIND.live
    ? 'live'
    : kind === SCHEDULE_KIND.job
      ? 'jobs'
      : '';
  const primaryMedicalMember = issueMembers[0] || null;

  return {
    id: clean(entry?.id),
      title: clean(entry?.title) || '未命名排程',
    dateKey: normalizeDateKey(entry?.dateKey),
    timeLabel: formatTimeLabel(entry?.startsAt, slotId),
    slotId,
    slotLabel: SLOT_BY_ID[slotId]?.label || slotId.toUpperCase(),
    kind,
    kindLabel: resolveKindLabel(kind, isRecoveryBlock),
    subtypeLabel: resolveSubtypeLabel(entry, isRecoveryBlock),
      venue: clean(entry?.venue) || (isRecoveryBlock ? '休養 / 醫療時段' : '場地未定'),
      statusLabel: formatStatusLabel(entry?.status),
      resolutionLabel: formatResolutionLabel(entry?.resolutionStatus),
    loadScore: resolveEntryLoadScore(kind, isRecoveryBlock, blockedCount, medicalRiskCount),
    loadLabel: resolveEntryLoadLabel(kind, isRecoveryBlock),
    members,
    issueMembers,
    requestedCount,
    assignedCount: members.length,
    blockedCount,
    conflictCount,
    unmatchedCount,
    medicalRiskCount,
    hasBlockingIssues,
    isRecoveryBlock,
    routeTab,
    routeFocus: routeTab
      ? {
          tab: routeTab,
          ...(routeTab === 'live'
            ? { selectedEventId: clean(entry?.id) }
            : { selectedKey: clean(entry?.id) }),
        }
      : null,
    primaryMedicalMember,
    badges: buildEntryBadges({
      isRecoveryBlock,
      blockedCount,
      conflictCount,
      medicalRiskCount,
      requestedCount,
      assignedCount: members.length,
    }),
  };
}

function normalizeWeeklyMember(gameState, memberId, entry, kind) {
  const member = getMember(gameState, memberId);
  if (!member) return null;

  const availability = kind === SCHEDULE_KIND.live
    ? evaluateLiveMemberAvailability(member, entry, resolveLiveProfile(entry))
    : evaluateMemberScheduleAvailability(member);
  const recoveryPlan = getMedicalRecoveryPlan(member);
  const hiatus = isMedicalHiatus(member);
  const injuryDays = Math.max(0, round0(member?.status?.injuryDays));
  const stamina = round0(member?.status?.stamina);
  const fatigue = round0(member?.status?.fatigue);
  const hiddenFatigue = round0(member?.status?.hiddenFatigue);
  const issueLabels = uniqueStrings([
    ...normalizeStringArray(availability?.reasons).map(formatAvailabilityReason),
    recoveryPlan ? '休養計畫中' : '',
    hiatus ? '醫療休養鎖定' : '',
  ]);
  const medicalRisk = Boolean(recoveryPlan) || hiatus || injuryDays > 0 || hiddenFatigue >= 60 || stamina <= 35;

  return {
    id: clean(member?.id),
    name: resolveMemberName(member),
    available: availability?.available === true,
    medicalRisk,
    hasIssue: issueLabels.length > 0,
    primaryIssue: issueLabels[0] || '可上場',
    stamina,
    fatigue,
    hiddenFatigue,
    injuryDays,
  };
}

function buildRecoveryTargets(gameState, entries, weekKeys) {
  return listMembers(gameState)
    .map((member) => normalizeRecoveryTarget(member, entries, weekKeys))
    .filter(Boolean)
    .sort((left, right) => right.riskScore - left.riskScore)
    .slice(0, 6);
}

function normalizeRecoveryTarget(member, entries, weekKeys) {
  const stamina = round0(member?.status?.stamina);
  const fatigue = round0(member?.status?.fatigue);
  const hiddenFatigue = round0(member?.status?.hiddenFatigue);
  const injuryDays = Math.max(0, round0(member?.status?.injuryDays));
  const recoveryPlan = getMedicalRecoveryPlan(member);
  const hiatus = isMedicalHiatus(member);
  const existingRecoveryCount = entries.filter((entry) => entry.isRecoveryBlock && entry.members.some((item) => item.id === member.id)).length;
  const riskScore = round1(
    (100 - stamina) / 10 +
    fatigue / 18 +
    hiddenFatigue / 15 +
    injuryDays * 1.25 +
    (recoveryPlan ? 4 : 0) +
    (hiatus ? 5 : 0)
  );

  if (riskScore < 5 && existingRecoveryCount === 0) return null;

  const suggestion = suggestRecoveryWindow(clean(member?.id), entries, weekKeys);
  return {
    id: clean(member?.id),
    name: resolveMemberName(member),
    riskScore,
    summary: `體力 ${stamina} / 疲勞 ${fatigue} / 暗疲 ${hiddenFatigue} / 傷病 ${injuryDays}`,
    priorityLabel: hiatus
      ? '休養鎖定優先'
      : recoveryPlan
        ? '休養計畫中'
        : hiddenFatigue >= 65 || stamina <= 30
          ? '即時保留空檔'
          : '建議提早恢復',
    suggestion,
    existingRecoveryCount,
  };
}

function suggestRecoveryWindow(memberId, entries, weekKeys) {
  const occupied = new Set();
  const dayLoad = new Map();

  entries.forEach((entry) => {
    if (!entry.members.some((member) => member.id === memberId)) return;
    occupied.add(`${entry.dateKey}|${entry.slotId}`);
    dayLoad.set(entry.dateKey, (dayLoad.get(entry.dateKey) || 0) + entry.loadScore);
  });

  for (const dateKey of weekKeys) {
    const amBusy = occupied.has(`${dateKey}|am`);
    const pmBusy = occupied.has(`${dateKey}|pm`);
    if (!amBusy && !pmBusy) {
      return {
        dateKey,
        slotId: 'pm',
        duration: 'full',
        label: '全日空檔，可直接留休養',
      };
    }
    if (!pmBusy) {
      return {
        dateKey,
        slotId: 'pm',
        duration: 'pm',
        label: '下半日還有空位',
      };
    }
    if (!amBusy) {
      return {
        dateKey,
        slotId: 'am',
        duration: 'am',
        label: '上半日尚可拆出休養窗',
      };
    }
  }

  const fallbackDateKey = [...weekKeys].sort((left, right) => (dayLoad.get(left) || 0) - (dayLoad.get(right) || 0))[0] || weekKeys[0];
  return {
    dateKey: fallbackDateKey,
    slotId: 'pm',
    duration: 'pm',
    label: '本週很擠，先搶較輕的一格',
  };
}

function buildUrgentInbox(gameState) {
  return (Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox : [])
    .filter((item) => item?.metadata?.readOnly !== true && num(item?.priority, 0) >= 68)
    .slice(0, 4)
    .map((item) => ({
      id: clean(item?.id),
    title: clean(item?.title) || '急件邀請',
    subtitle: clean(item?.offerSummary || item?.timingNote || item?.audienceHook || item?.subtype || '等待決定'),
    }));
}

function applyEntryTiming(entry, dateKey, slotId) {
  const nextSlot = SLOT_BY_ID[slotId] || SLOT_BY_ID.pm;
  const startHour = isRecoveryBlockEntry(entry)
    ? nextSlot.recoveryHour
    : clean(entry?.kind) === SCHEDULE_KIND.live
      ? nextSlot.liveHour
      : clean(entry?.kind) === SCHEDULE_KIND.job
        ? nextSlot.jobHour
        : nextSlot.genericHour;
  const endHour = Math.min(23, startHour + resolveEntryDurationHours(entry));

  entry.dateKey = dateKey;
  entry.dateLabel = dateKey;
  entry.startsAt = buildDateTime(dateKey, startHour);
  entry.endsAt = buildDateTime(dateKey, endHour);
  if (!entry.metadata || typeof entry.metadata !== 'object') entry.metadata = {};
  entry.metadata.calendarSlot = slotId;
}

function renderDayColumn(day, selectedEntryId, draggedEntryId) {
  return `
    <section class="weekly-calendar__day ${day.isToday ? 'is-today' : ''} ${day.overloaded ? 'is-overloaded' : ''}">
      <header class="weekly-calendar__day-head">
        <div>
          <strong>${escapeHtml(day.weekdayLabel)}</strong>
          <p>${escapeHtml(day.label)}</p>
        </div>
        <div class="weekly-calendar__day-chips">
          <span class="weekly-calendar__chip">${escapeHtml(String(day.totalCount))} 件</span>
          <span class="weekly-calendar__chip ${day.overloaded ? 'is-alert' : ''}">負荷 ${escapeHtml(String(day.loadScore))}</span>
          ${day.blockedCount > 0 ? `<span class="weekly-calendar__chip is-warn">${escapeHtml(String(day.blockedCount))} 風險</span>` : ''}
        </div>
      </header>
      <div class="weekly-calendar__slot-grid">
        ${day.slots.map((slot) => renderSlot(day, slot, selectedEntryId, draggedEntryId)).join('')}
      </div>
    </section>
  `;
}

function renderSlot(day, slot, selectedEntryId, draggedEntryId) {
  return `
    <section
      class="weekly-calendar__slot ${slot.overloaded ? 'is-overloaded' : ''} ${draggedEntryId ? 'is-droppable' : ''}"
      data-drop-slot="true"
      data-date-key="${escapeHtml(day.dateKey)}"
      data-slot-id="${escapeHtml(slot.id)}"
    >
      <header class="weekly-calendar__slot-head">
        <div>
          <strong>${escapeHtml(slot.label)}</strong>
          <p>${escapeHtml(slot.description)}</p>
        </div>
        <span class="weekly-calendar__slot-load">負荷 ${escapeHtml(String(slot.loadScore))}</span>
      </header>
      <div class="weekly-calendar__slot-body">
        ${slot.entries.length
          ? slot.entries.map((entry) => renderEntryCard(entry, entry.id === selectedEntryId, day.dateKey)).join('')
          : `<div class="weekly-calendar__slot-empty"><strong>空檔</strong><p>可拖排程進來，或用右側雷達預留休養。</p></div>`}
      </div>
    </section>
  `;
}

function renderEntryCard(entry, isSelected, dateKey) {
  const alternateSlot = entry.slotId === 'am' ? 'pm' : 'am';
  return `
    <article class="weekly-calendar__entry is-${escapeHtml(resolveEntryTone(entry))} ${isSelected ? 'is-selected' : ''}" draggable="true" data-drag-entry-id="${escapeHtml(entry.id)}">
      <button type="button" class="weekly-calendar__entry-hitbox" data-action="select-entry" data-entry-id="${escapeHtml(entry.id)}">
        <div class="weekly-calendar__entry-top">
          <div>
            <span class="weekly-calendar__pill is-kind">${escapeHtml(entry.kindLabel)}</span>
            <h3>${escapeHtml(entry.title)}</h3>
          </div>
          <span class="weekly-calendar__time">${escapeHtml(entry.timeLabel)}</span>
        </div>
        <p class="weekly-calendar__entry-copy">${escapeHtml(entry.subtypeLabel)} / ${escapeHtml(entry.venue)}</p>
        <div class="weekly-calendar__badge-row">
          ${entry.badges.map((badge) => `<span class="weekly-calendar__pill is-${escapeHtml(badge.tone)}">${escapeHtml(badge.label)}</span>`).join('')}
        </div>
      </button>
      <div class="weekly-calendar__entry-actions">
        <button type="button" class="weekly-calendar__button" data-tone="secondary" data-action="move-entry-slot" data-entry-id="${escapeHtml(entry.id)}" data-date-key="${escapeHtml(dateKey)}" data-slot-id="${escapeHtml(alternateSlot)}">改到${escapeHtml(SLOT_BY_ID[alternateSlot]?.label || alternateSlot.toUpperCase())}</button>
      </div>
    </article>
  `;
}

function renderDetail(entry) {
  return `
    <section class="weekly-calendar__panel apple-glass-3d">
      <div class="weekly-calendar__panel-head">
        <div>
          <span class="weekly-calendar__eyebrow">已選排程</span>
          <h3>${escapeHtml(entry.title)}</h3>
          <p>${escapeHtml(entry.dateKey)} / ${escapeHtml(entry.slotLabel)} / ${escapeHtml(entry.timeLabel)} / ${escapeHtml(entry.venue)}</p>
        </div>
        <div class="weekly-calendar__panel-actions">
          ${entry.routeTab ? `<button type="button" class="weekly-calendar__button" data-action="open-entry-route" data-entry-id="${escapeHtml(entry.id)}">打開${escapeHtml(entry.routeTab === 'live' ? '公演板' : '工作台')}</button>` : ''}
          ${entry.primaryMedicalMember ? `<button type="button" class="weekly-calendar__button" data-tone="secondary" data-action="open-medical-entry" data-entry-id="${escapeHtml(entry.id)}">醫療調度</button>` : ''}
          ${entry.isRecoveryBlock ? `<button type="button" class="weekly-calendar__button" data-tone="ghost" data-action="delete-entry" data-entry-id="${escapeHtml(entry.id)}">刪除休養時段</button>` : ''}
        </div>
      </div>

      <div class="weekly-calendar__detail-grid">
        ${renderDetailMetric('類型', entry.kindLabel, entry.subtypeLabel)}
        ${renderDetailMetric('成員', `${entry.assignedCount} / ${entry.requestedCount}`, `${entry.blockedCount} 名受阻`)}
        ${renderDetailMetric('負荷', `${entry.loadScore}`, entry.loadLabel)}
        ${renderDetailMetric('醫療', `${entry.medicalRiskCount}`, entry.hasBlockingIssues ? '需要先處理' : '穩定')}
      </div>

      <div class="weekly-calendar__panel-actions is-wrap">
        <button type="button" class="weekly-calendar__button" data-tone="secondary" data-action="shift-entry" data-entry-id="${escapeHtml(entry.id)}" data-direction="earlier">前移一天</button>
        <button type="button" class="weekly-calendar__button" data-tone="secondary" data-action="shift-entry" data-entry-id="${escapeHtml(entry.id)}" data-direction="later">延後一天</button>
        <button type="button" class="weekly-calendar__button" data-tone="secondary" data-action="move-entry-slot" data-entry-id="${escapeHtml(entry.id)}" data-date-key="${escapeHtml(entry.dateKey)}" data-slot-id="am">放入上半日</button>
        <button type="button" class="weekly-calendar__button" data-tone="secondary" data-action="move-entry-slot" data-entry-id="${escapeHtml(entry.id)}" data-date-key="${escapeHtml(entry.dateKey)}" data-slot-id="pm">放入下半日</button>
      </div>

      <div class="weekly-calendar__detail-section">
        <h4>成員與風險</h4>
        ${entry.members.length
          ? `<div class="weekly-calendar__member-list">${entry.members.map((member) => renderMemberCard(member)).join('')}</div>`
          : `<div class="weekly-calendar__slot-empty"><strong>未綁定成員</strong><p>這個事件暫時未指向任何成員。</p></div>`}
      </div>
    </section>
  `;
}

function renderMemberCard(member) {
  return `
    <article class="weekly-calendar__member-card ${member.medicalRisk ? 'is-risk' : ''}">
      <div>
        <strong>${escapeHtml(member.name)}</strong>
        <p>${escapeHtml(member.primaryIssue)}</p>
      </div>
      <div class="weekly-calendar__member-metrics">
        <span>體力 ${escapeHtml(String(member.stamina))}</span>
        <span>疲勞 ${escapeHtml(String(member.fatigue))}</span>
        <span>暗疲 ${escapeHtml(String(member.hiddenFatigue))}</span>
        <span>傷病 ${escapeHtml(String(member.injuryDays))}</span>
      </div>
      ${member.medicalRisk ? `<button type="button" class="weekly-calendar__button" data-tone="ghost" data-action="open-medical-member" data-member-id="${escapeHtml(member.id)}">醫療</button>` : ''}
    </article>
  `;
}

function renderRecoveryRadar(targets) {
  return `
    <section class="weekly-calendar__panel apple-glass-3d">
      <div class="weekly-calendar__panel-head">
        <div>
          <span class="weekly-calendar__eyebrow">休養雷達</span>
          <h3>先替高風險成員騰恢復窗</h3>
          <p>這裡排入的休養時段會寫回本週週格，疲勞結算亦會給予額外恢復。</p>
        </div>
      </div>
      ${targets.length
        ? `<div class="weekly-calendar__target-list">${targets.map((target) => renderRecoveryTarget(target)).join('')}</div>`
        : `<div class="weekly-calendar__slot-empty"><strong>暫時穩定</strong><p>本週未見明顯紅線成員，可以放心安排公演或工作。</p></div>`}
    </section>
  `;
}

function renderRecoveryTarget(target) {
  const suggestion = target.suggestion || {};
  return `
    <article class="weekly-calendar__target-card">
      <div>
        <strong>${escapeHtml(target.name)}</strong>
        <p>${escapeHtml(target.priorityLabel)}</p>
      </div>
      <p class="weekly-calendar__entry-copy">${escapeHtml(target.summary)}</p>
      <p class="weekly-calendar__entry-copy">${escapeHtml(suggestion.label || '本週儘快預留空檔')}</p>
      <div class="weekly-calendar__target-actions">
        <button type="button" class="weekly-calendar__button" data-tone="secondary" data-action="schedule-recovery" data-member-id="${escapeHtml(target.id)}" data-date-key="${escapeHtml(suggestion.dateKey || '')}" data-slot-id="${escapeHtml(suggestion.slotId || 'pm')}" data-duration="pm">預留下半日</button>
        <button type="button" class="weekly-calendar__button" data-action="schedule-recovery" data-member-id="${escapeHtml(target.id)}" data-date-key="${escapeHtml(suggestion.dateKey || '')}" data-slot-id="${escapeHtml(suggestion.slotId || 'pm')}" data-duration="full">預留全日</button>
        <button type="button" class="weekly-calendar__button" data-tone="ghost" data-action="open-medical-member" data-member-id="${escapeHtml(target.id)}">打開醫療</button>
      </div>
    </article>
  `;
}

function renderInboxDigest(items) {
  return `
    <section class="weekly-calendar__panel apple-glass-3d">
      <div class="weekly-calendar__panel-head">
        <div>
          <span class="weekly-calendar__eyebrow">收件箱仍有待處理</span>
          <h3>急件未進週曆</h3>
          <p>這些邀請尚未接受，所以仍未成為本週排程。</p>
        </div>
      </div>
      <div class="weekly-calendar__digest-list">
        ${items.map((item) => `
          <article class="weekly-calendar__digest-card">
            <div>
              <strong>${escapeHtml(item.title)}</strong>
              <p>${escapeHtml(item.subtitle)}</p>
            </div>
            <button type="button" class="weekly-calendar__button" data-tone="secondary" data-action="open-inbox" data-inbox-id="${escapeHtml(item.id)}">去收件箱</button>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function renderAlert(alert) {
  return `
    <article class="weekly-calendar__alert is-${escapeHtml(alert.tone)} apple-glass-3d">
      <div>
        <strong>${escapeHtml(alert.title)}</strong>
        <p>${escapeHtml(alert.body)}</p>
      </div>
      ${alert.actionLabel
        ? `<button type="button" class="weekly-calendar__button" data-action="${escapeHtml(alert.action)}"${alert.inboxId ? ` data-inbox-id="${escapeHtml(alert.inboxId)}"` : ''}${alert.memberId ? ` data-member-id="${escapeHtml(alert.memberId)}"` : ''}>${escapeHtml(alert.actionLabel)}</button>`
        : ''}
    </article>
  `;
}

function renderMetric(label, value, note) {
  return `
    <article class="weekly-calendar__metric-card">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <p>${escapeHtml(note)}</p>
    </article>
  `;
}

function renderDetailMetric(label, value, note) {
  return `
    <article class="weekly-calendar__detail-metric">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <p>${escapeHtml(note)}</p>
    </article>
  `;
}

function renderEmptyPanel(title, body) {
  return `
    <section class="weekly-calendar__panel apple-glass-3d">
      <div class="weekly-calendar__slot-empty">
        <strong>${escapeHtml(title)}</strong>
        <p>${escapeHtml(body)}</p>
      </div>
    </section>
  `;
}

function buildEntryBadges({ isRecoveryBlock, blockedCount, conflictCount, medicalRiskCount, requestedCount, assignedCount }) {
  const badges = [];
  if (isRecoveryBlock) badges.push({ tone: 'recovery', label: '休養' });
  if (medicalRiskCount > 0) badges.push({ tone: 'warn', label: `${medicalRiskCount} 名醫療風險` });
  if (blockedCount > 0) badges.push({ tone: 'alert', label: `${blockedCount} 名受阻` });
  if (conflictCount > 0) badges.push({ tone: 'alert', label: `${conflictCount} 名撞期` });
  if (!isRecoveryBlock) badges.push({ tone: 'muted', label: `${assignedCount}/${requestedCount} 名成員` });
  return badges;
}

function matchesFilter(entry, filter) {
  switch (filter) {
    case 'live':
      return entry.kind === SCHEDULE_KIND.live;
    case 'job':
      return entry.kind === SCHEDULE_KIND.job;
    case 'recovery':
      return entry.isRecoveryBlock;
    case 'medical':
      return entry.medicalRiskCount > 0;
    case 'blocked':
      return entry.hasBlockingIssues || entry.medicalRiskCount > 0;
    default:
      return true;
  }
}

function findCalendarEntry(gameState, entryId) {
  if (!gameState?.schedules?.calendar || !entryId) return null;
  return gameState.schedules.calendar.find((entry) => clean(entry?.id) === clean(entryId)) || null;
}

function resolveLiveProfile(entry = {}) {
  const subtype = clean(entry?.subtype);
  return LIVE_TYPE_PROFILE[subtype] || LIVE_TYPE_PROFILE.generic || Object.values(LIVE_TYPE_PROFILE)[0] || {};
}

function resolveEntryTone(entry) {
  if (entry.isRecoveryBlock) return 'recovery';
  if (entry.hasBlockingIssues) return 'alert';
  if (entry.medicalRiskCount > 0) return 'warn';
  if (entry.kind === SCHEDULE_KIND.live) return 'live';
  if (entry.kind === SCHEDULE_KIND.job) return 'job';
  return 'neutral';
}

function resolveKindLabel(kind, isRecoveryBlock) {
  if (isRecoveryBlock) return '休養';
  if (kind === SCHEDULE_KIND.live) return '公演';
  if (kind === SCHEDULE_KIND.job) return '工作';
  return '營運';
}

function resolveSubtypeLabel(entry, isRecoveryBlock) {
  if (isRecoveryBlock) return '休養 / 醫療保留';
  return formatSubtypeLabel(entry?.subtype);
}

function resolveEntryLoadScore(kind, isRecoveryBlock, blockedCount, medicalRiskCount) {
  const base = isRecoveryBlock
    ? 0.6
    : kind === SCHEDULE_KIND.live
      ? 2.8
      : kind === SCHEDULE_KIND.job
        ? 1.9
        : 1;
  return round1(base + blockedCount * 0.7 + medicalRiskCount * 0.45);
}

function resolveEntryLoadLabel(kind, isRecoveryBlock) {
  if (isRecoveryBlock) return '恢復 / 風險緩衝';
  if (kind === SCHEDULE_KIND.live) return '高負荷舞台';
  if (kind === SCHEDULE_KIND.job) return '中負荷曝光';
  return '低負荷營運';
}

function resolveEntryDurationHours(entry = {}) {
  if (isRecoveryBlockEntry(entry)) return 4;
  if (clean(entry?.kind) === SCHEDULE_KIND.live) return 4;
  if (clean(entry?.kind) === SCHEDULE_KIND.job) return 3;
  return 2;
}

function resolveEntrySlotId(entry = {}) {
  const metadataSlot = normalizeSlotId(entry?.metadata?.calendarSlot);
  if (metadataSlot) return metadataSlot;
  const startsAt = clean(entry?.startsAt);
  const hourMatch = startsAt.match(/T(\d{2}):/);
  if (!hourMatch) return 'pm';
  return Number(hourMatch[1]) < 13 ? 'am' : 'pm';
}

function isRecoveryBlockEntry(entry = {}) {
  return clean(entry?.subtype).toLowerCase() === WEEKLY_CALENDAR_RECOVERY_SUBTYPE ||
    clean(entry?.metadata?.calendarMode) === 'recovery';
}

function buildDateTime(dateKey, hour, minute = 0) {
  return `${dateKey}T${pad2(hour)}:${pad2(minute)}:00${DEFAULT_SCHEDULE_TIMEZONE}`;
}

function normalizeSlotId(value) {
  const raw = clean(value).toLowerCase();
  return raw === 'am' || raw === 'pm' ? raw : '';
}

function compareCalendarEntries(left, right) {
  return String(left?.dateKey || '').localeCompare(String(right?.dateKey || '')) ||
    String(left?.slotId || '').localeCompare(String(right?.slotId || '')) ||
    String(left?.timeLabel || '').localeCompare(String(right?.timeLabel || '')) ||
    String(left?.title || '').localeCompare(String(right?.title || ''));
}

function buildWeekKeys(referenceDate) {
  return Array.from({ length: 7 }, (_, index) => addDaysToDateKey(referenceDate, index));
}

function formatWeekRange(startDate, endDate) {
  return `${startDate} 至 ${endDate}`;
}

function formatDayLabel(dateKey) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
}

function formatWeekdayLabel(dateKey) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return new Intl.DateTimeFormat('zh-HK', { weekday: 'short' }).format(date);
}

function formatTimeLabel(startsAt, slotId) {
  const raw = clean(startsAt);
  const match = raw.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : (SLOT_BY_ID[slotId]?.label || slotId.toUpperCase());
}

function formatSubtypeLabel(value) {
  const normalized = clean(value).toLowerCase();
  const lookup = {
    theater: '劇場公演',
    concert: '大型演出',
    fanevent: '粉絲活動',
    handshake: '握手會',
    festival: '活動祭典',
    tv: '電視',
    tvvariety: '電視綜藝',
    tvtravel: '旅番外景',
    radio: '電台',
    magazine: '雜誌',
    stream: '直播節目',
    shortvideo: '短影片',
    interview: '訪問',
    photo: '拍攝',
    brand: '品牌合作',
    job: '工作',
    generic: '一般項目',
  };
  return lookup[normalized] || clean(value) || '一般項目';
}

function formatStatusLabel(value) {
  const normalized = clean(value).toLowerCase();
  if (normalized === 'scheduled') return '已排定';
  if (normalized === 'draft') return '草案';
  if (normalized === 'completed') return '已完成';
  if (normalized === 'cancelled') return '已取消';
  if (normalized === 'pending') return '待處理';
  return clean(value) || '已排定';
}

function formatResolutionLabel(value) {
  const normalized = clean(value).toLowerCase();
  if (normalized === 'ready') return '可執行';
  if (normalized === 'partial') return '部分可行';
  if (normalized === 'blocked') return '受阻';
  if (normalized === 'conflicted') return '撞期';
  if (normalized === 'unmatched') return '未匹配';
  if (normalized === 'completed') return '已完成';
  if (normalized === 'cancelled') return '已取消';
  return clean(value) || '可執行';
}

function formatAvailabilityReason(reason) {
  const lookup = {
    injured: '傷病中',
    locked: '已鎖定',
    inactive: '未在活動名單',
    staminaTooLow: '體力過低',
    fatigueTooHigh: '疲勞過高',
    hiddenFatigueTooHigh: '隱藏疲勞偏高',
    medicalRecovery: '醫療休養中',
    sameDayConflict: '同日撞期',
    missing: '成員不存在',
  };
  return lookup[clean(reason)] || clean(reason);
}

function resolveMemberName(member = {}) {
  return clean(member?.displayName || member?.profile?.name_zh_hk || member?.profile?.name_ja || member?.profile?.name_en || member?.id || '成員');
}

function normalizeDateKey(value) {
  const raw = clean(value);
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (/^\d{8}$/.test(raw)) return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) return raw.slice(0, 10);
  return '';
}

function addDaysToDateKey(dateKey, deltaDays) {
  if (!dateKey) return '';
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Math.round(num(deltaDays, 0)));
  return date.toISOString().slice(0, 10);
}

function isDateInRange(dateKey, startDate, endDate) {
  if (!dateKey) return false;
  return (!startDate || dateKey >= startDate) && (!endDate || dateKey <= endDate);
}

function normalizeStringArray(values = []) {
  return (Array.isArray(values) ? values : [values])
    .map((value) => clean(value))
    .filter(Boolean);
}

function uniqueStrings(values = []) {
  return [...new Set(normalizeStringArray(values))];
}

function arrayLength(value) {
  return Array.isArray(value) ? value.length : 0;
}

function clean(value) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function round0(value) {
  return Math.round(num(value, 0));
}

function round1(value) {
  return Math.round(num(value, 0) * 10) / 10;
}

function pad2(value) {
  return String(Math.max(0, Math.round(num(value, 0)))).padStart(2, '0');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function resolveElement(target, documentRef = globalThis.document) {
  if (!target) return null;
  if (typeof target === 'string') return documentRef?.querySelector?.(target) ?? null;
  return target;
}

export {
  WEEKLY_OPERATIONS_PLANNER_VERSION,
  createWeeklyOperationsPlanner,
  ensureWeeklyOperationsPlannerStyles,
};

export default {
  WEEKLY_CALENDAR_VERSION,
  WEEKLY_CALENDAR_RECOVERY_SUBTYPE,
  ensureWeeklyCalendarStyles,
  createWeeklyCalendar,
  WEEKLY_OPERATIONS_PLANNER_VERSION,
  createWeeklyOperationsPlanner,
  ensureWeeklyOperationsPlannerStyles,
};
