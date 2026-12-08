import { getMember, touchGameState } from '../state/gameState.js';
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
} from '../resolver/scheduleResolver.js';

export const WEEKLY_OPERATIONS_PLANNER_VERSION = '0.1.1';
const STYLE_ID = 'akb-weekly-operations-planner-css';
const DEFAULT_FILTER = 'all';
const FILTER_OPTIONS = Object.freeze([
  { value: 'all', label: '全部排程' },
  { value: 'live', label: '公演' },
  { value: 'job', label: '工作' },
  { value: 'blocked', label: '受阻排程' },
  { value: 'medical', label: '醫療風險' },
]);

export function ensureWeeklyOperationsPlannerStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./weeklyOperationsPlanner.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createWeeklyOperationsPlanner(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createWeeklyOperationsPlanner() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureWeeklyOperationsPlannerStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedEntryId: clean(options.initialSelectedEntryId),
    filter: clean(options.initialFilter) || DEFAULT_FILTER,
    message: clean(options.initialMessage),
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'weekly-operations-planner-root';
  state.root.dataset.uiModule = 'weekly-operations-planner';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('change', onChange);
  render();

  return {
    version: WEEKLY_OPERATIONS_PLANNER_VERSION,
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
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;

    const action = clean(trigger.dataset.action);
    const entryId = clean(trigger.dataset.entryId);
    const inboxId = clean(trigger.dataset.inboxId);

    if (action === 'select-entry') {
      state.selectedEntryId = entryId;
      render();
      return;
    }

    if (action === 'shift-entry') {
      shiftEntry(entryId, trigger.dataset.direction);
      return;
    }

    if (action === 'open-entry-route') {
      openEntryRoute(entryId);
      return;
    }

    if (action === 'open-medical') {
      openMedicalRoute(entryId);
      return;
    }

    if (action === 'open-inbox') {
      const targetId = inboxId || entryId;
      if (!targetId) return;
      state.callbacks.onNavigate?.('inbox', {
        tab: 'inbox',
        selectedId: targetId,
      });
      return;
    }
  }

  function onChange(event) {
    const targetRef = event.target;
    if (targetRef?.name !== 'plannerFilter') return;
    state.filter = clean(targetRef.value) || DEFAULT_FILTER;
    render();
  }

  function shiftEntry(entryId, direction) {
    if (!state.gameState || !entryId) return;
    ensureScheduleState(state.gameState);

    const delta = clean(direction) === 'earlier' ? -1 : 1;
    const entry = state.gameState.schedules.calendar.find((item) => clean(item?.id) === entryId);
    if (!entry) return;

    const currentDateKey = normalizeDateKey(entry.dateKey);
    if (!currentDateKey) {
      announce('這個排程沒有有效日期，暫時不能改期。', {
        reason: 'planner-entry-shift-skipped',
        entryId,
      });
      return;
    }

    const nextDateKey = addDaysToDateKey(currentDateKey, delta);
    entry.dateKey = nextDateKey;
    entry.dateLabel = nextDateKey;
    if (entry.startsAt) entry.startsAt = rewriteDateTimeWithNewDay(entry.startsAt, nextDateKey);
    if (entry.endsAt) entry.endsAt = rewriteDateTimeWithNewDay(entry.endsAt, nextDateKey);
    if (!entry.metadata || typeof entry.metadata !== 'object') entry.metadata = {};
    entry.metadata.lastPlannerShiftAt = new Date().toISOString();
    entry.metadata.lastPlannerShiftDirection = delta;
    entry.metadata.lastPlannerShiftFrom = currentDateKey;
    entry.metadata.lastPlannerShiftTo = nextDateKey;

    rebuildScheduleIndexes(state.gameState, {
      referenceDate: state.gameState?.meta?.date,
    });
    touchGameState(state.gameState);
    state.selectedEntryId = entryId;

    const referenceDate = normalizeDateKey(state.gameState?.meta?.date);
    const windowEnd = addDaysToDateKey(referenceDate, 6);
    const movedOutsideWindow = referenceDate && windowEnd && (nextDateKey < referenceDate || nextDateKey > windowEnd);
    announce(
      movedOutsideWindow
        ? `${clean(entry.title) || '排程'} 已改到 ${nextDateKey}，目前已移出本週視窗。`
        : `${clean(entry.title) || '排程'} 已改到 ${nextDateKey}。`,
      {
        reason: 'planner-entry-shifted',
        entryId,
        deltaDays: delta,
        dateKey: nextDateKey,
      }
    );
  }

  function openEntryRoute(entryId) {
    const snapshot = buildSnapshot(state.gameState, {
      filter: state.filter,
      message: state.message,
    });
    const entry = snapshot.allEntries.find((item) => item.id === entryId);
    if (!entry?.routeTab) return;
    state.callbacks.onNavigate?.(entry.routeTab, entry.routeFocus);
  }

  function openMedicalRoute(entryId) {
    const snapshot = buildSnapshot(state.gameState, {
      filter: state.filter,
      message: state.message,
    });
    const entry = snapshot.allEntries.find((item) => item.id === entryId);
    const search = clean(entry?.medicalFocus?.search || entry?.atRiskMemberName || entry?.atRiskMemberId);
    state.callbacks.onNavigate?.('medical', {
      tab: 'medical',
      search,
      filter: entry?.medicalFocus?.filter || 'redline',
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
      <div class="weekly-operations-planner">
        <section class="weekly-operations-planner__hero apple-glass-3d hover-glow">
          <div>
            <span class="weekly-operations-planner__eyebrow">本週營運排程</span>
            <h2>週調度台</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="weekly-operations-planner__hero-grid">
            ${renderStat('本週排程', String(snapshot.summary.weekEntryCount))}
            ${renderStat('受阻排程', String(snapshot.summary.blockedCount))}
            ${renderStat('醫療風險', String(snapshot.summary.medicalRiskCount))}
            ${renderStat('急件邀請', String(snapshot.summary.urgentInboxCount))}
          </div>
        </section>

        <section class="weekly-operations-planner__toolbar apple-glass-3d">
          <div class="weekly-operations-planner__toolbar-grid">
            <label class="weekly-operations-planner__field">
              <span>視圖</span>
              <select class="weekly-operations-planner__select" name="plannerFilter">
                ${FILTER_OPTIONS.map((option) => `<option value="${escapeHtml(option.value)}"${state.filter === option.value ? ' selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}
              </select>
            </label>
            <div class="weekly-operations-planner__summary-grid">
              ${renderSummaryCard('公演', String(snapshot.summary.liveCount), '本週劇場、公演與粉絲活動')}
              ${renderSummaryCard('工作', String(snapshot.summary.jobCount), '本週媒體、品牌與自家節目')}
              ${renderSummaryCard('待結算', String(snapshot.summary.pendingFinanceCount), '尚未入帳項目')}
              ${renderSummaryCard('紅線成員', String(snapshot.summary.untreatedRedlineCount), '仍需安排醫療 / 休養')}
            </div>
          </div>
          <p class="weekly-operations-planner__note">${escapeHtml(snapshot.note)}</p>
        </section>

        ${snapshot.alerts.length ? `
          <section class="weekly-operations-planner__alerts">
            ${snapshot.alerts.map((alert) => renderAlert(alert)).join('')}
          </section>
        ` : ''}

        <div class="weekly-operations-planner__layout">
          <section class="weekly-operations-planner__calendar">
            <div class="weekly-operations-planner__day-grid">
              ${snapshot.days.map((day) => renderDayColumn(day, selected?.id)).join('')}
            </div>
          </section>

          <aside class="weekly-operations-planner__detail apple-glass-3d">
            ${selected ? renderDetail(selected) : renderEmpty('本週未有排程', '收件箱可以繼續處理邀請，但目前 7 日內未有已接受日程。')}
          </aside>
        </div>
      </div>
    `;
  }
}

function buildSnapshot(gameState, options = {}) {
  if (!gameState) {
    const referenceDate = new Date().toISOString().slice(0, 10);
    return {
      referenceDate,
      weekEnd: addDaysToDateKey(referenceDate, 6),
      heroCopy: '尚未載入營運資料，暫時未能建立本週調度視圖。',
      note: clean(options.message) || '請先載入營運資料。',
      alerts: [],
      days: buildWeekKeys(referenceDate).map((dateKey, index) => ({
        dateKey,
        label: formatDayLabel(dateKey),
        weekdayLabel: formatWeekdayLabel(dateKey),
        isToday: index === 0,
        offset: index,
        totalCount: 0,
        blockedCount: 0,
        entries: [],
      })),
      urgentInbox: [],
      allEntries: [],
      visibleEntries: [],
      summary: {
        weekEntryCount: 0,
        liveCount: 0,
        jobCount: 0,
        blockedCount: 0,
        medicalRiskCount: 0,
        urgentInboxCount: 0,
        pendingFinanceCount: 0,
        untreatedRedlineCount: 0,
      },
    };
  }

  ensureScheduleState(gameState);
  const referenceDate = normalizeDateKey(gameState?.meta?.date) || new Date().toISOString().slice(0, 10);
  const weekKeys = buildWeekKeys(referenceDate);
  const weekEnd = weekKeys[weekKeys.length - 1];
  const inbox = Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox : [];
  const urgentInbox = inbox
    .filter((entry) => entry?.metadata?.readOnly !== true && num(entry?.priority, 0) >= 68)
    .slice(0, 4)
    .map((entry) => ({
      id: clean(entry?.id),
      title: clean(entry?.title) || '未命名邀請',
      subtypeLabel: formatSubtypeLabel(clean(entry?.subtype)),
      dateKey: normalizeDateKey(entry?.dateKey || entry?.originDateKey || entry?.metadata?.dateKey),
      summary: clean(entry?.offerSummary || entry?.timingNote || entry?.audienceHook),
    }));

  const allEntries = (Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [])
    .filter((entry) => isEntryActive(entry) && isEntryInWeek(entry, referenceDate, weekEnd))
    .map((entry) => normalizePlannerEntry(gameState, entry))
    .sort(comparePlannerEntries);

  const visibleEntries = allEntries.filter((entry) => matchesFilter(entry, clean(options.filter) || DEFAULT_FILTER));
  const days = weekKeys.map((dateKey, index) => {
    const dayEntries = visibleEntries.filter((entry) => entry.dateKey === dateKey);
    return {
      dateKey,
      label: formatDayLabel(dateKey),
      weekdayLabel: formatWeekdayLabel(dateKey),
      isToday: dateKey === referenceDate,
      offset: index,
      totalCount: dayEntries.length,
      blockedCount: dayEntries.filter((entry) => entry.hasBlockingIssues).length,
      entries: dayEntries,
    };
  });

  const medical = buildMedicalCenterOverview(gameState);
  const liveCount = allEntries.filter((entry) => entry.kind === SCHEDULE_KIND.live).length;
  const jobCount = allEntries.filter((entry) => entry.kind === SCHEDULE_KIND.job).length;
  const blockedCount = allEntries.filter((entry) => entry.hasBlockingIssues).length;
  const medicalRiskCount = allEntries.filter((entry) => entry.medicalRiskCount > 0).length;
  const pendingFinanceCount = arrayLength(gameState?.finance?.pending);
  const heroCopy = allEntries.length
    ? `${formatWeekRange(referenceDate, weekEnd)} 共有 ${allEntries.length} 個已接受排程，當中 ${blockedCount} 個受阻或衝突，${medicalRiskCount} 個帶醫療風險。你可以在這裡先看本週全局，再決定前往公演、工作或醫療調度。`
    : `${formatWeekRange(referenceDate, weekEnd)} 暫時未有已接受排程。本週仍可先處理收件箱、醫療紅線，或者回單曲工作室安排主線。`;

  const note = clean(options.message) ||
    (urgentInbox.length
      ? `收件箱仍有 ${urgentInbox.length} 封急件未回覆，接受前不會進入行事曆。`
      : allEntries.length
        ? '受阻、衝突與醫療風險會直接標示，方便你在排程前線先調度。'
        : '如果想見到行程，先去收件箱接受邀請，或者等下一次週結算自動送入。');

  const alerts = [];
  if (urgentInbox.length > 0) {
    alerts.push({
      id: 'urgent-inbox',
      tone: 'alert',
      title: `收件箱仍有 ${urgentInbox.length} 封急件`,
      body: `接受前不會進入行事曆。最快可以直接跳去收件箱處理 ${urgentInbox[0].subtypeLabel} 邀請。`,
      actionLabel: '打開收件箱',
      action: 'open-inbox',
      inboxId: urgentInbox[0].id,
    });
  }
  if (medical.untreatedRedlineCount > 0) {
    alerts.push({
      id: 'medical-redline',
      tone: 'warn',
      title: `有 ${medical.untreatedRedlineCount} 位紅線成員未穩住`,
      body: '如果直接照排，之後公演與疲勞結算可能再出事，建議先在醫療調度台補休養或停工。',
      actionLabel: '打開醫療台',
      action: 'open-medical',
      entryId: allEntries.find((entry) => entry.medicalRiskCount > 0)?.id || '',
    });
  }

  return {
    referenceDate,
    weekEnd,
    heroCopy,
    note,
    alerts,
    days,
    urgentInbox,
    allEntries,
    visibleEntries,
    summary: {
      weekEntryCount: allEntries.length,
      liveCount,
      jobCount,
      blockedCount,
      medicalRiskCount,
      urgentInboxCount: urgentInbox.length,
      pendingFinanceCount,
      untreatedRedlineCount: num(medical?.untreatedRedlineCount, 0),
    },
  };
}

function normalizePlannerEntry(gameState, entry = {}) {
  const kind = clean(entry?.kind) || SCHEDULE_KIND.misc;
  const profile = resolveLiveProfile(entry);
  const memberIds = uniqueStrings(entry?.memberIds);
  const members = memberIds
    .map((memberId) => normalizeEntryMember(gameState, memberId, entry, kind, profile))
    .filter(Boolean);
  const issueMembers = members.filter((member) => member.hasIssue);
  const blockedCount = Math.max(arrayLength(entry?.blockedMemberIds), members.filter((member) => !member.available).length);
  const conflictCount = arrayLength(entry?.conflictedMemberIds);
  const unmatchedCount = arrayLength(entry?.unmatchedNames);
  const requestedCount = Math.max(
    arrayLength(entry?.requestedMemberIds),
    arrayLength(entry?.memberNames),
    members.length,
    Math.round(num(entry?.castSize, 0))
  );
  const medicalRiskCount = issueMembers.filter((member) => member.medicalRisk).length;
  const hasBlockingIssues = blockedCount > 0 ||
    conflictCount > 0 ||
    unmatchedCount > 0 ||
    ['blocked', 'partial', 'conflicted', 'unmatched'].includes(clean(entry?.resolutionStatus));
  const primaryMedicalMember = issueMembers.find((member) => member.medicalRisk) ?? null;
  const routeTab = kind === SCHEDULE_KIND.live
    ? 'live'
    : kind === SCHEDULE_KIND.job
      ? 'jobs'
      : '';

  return {
    id: clean(entry?.id),
    title: clean(entry?.title) || '未命名排程',
    venue: clean(entry?.venue) || '待定場地',
    kind,
    kindLabel: formatKindLabel(kind),
    subtype: clean(entry?.subtype) || 'generic',
    subtypeLabel: formatSubtypeLabel(clean(entry?.subtype)),
    status: clean(entry?.status) || 'scheduled',
    statusLabel: formatStatusLabel(clean(entry?.status)),
    resolutionStatus: clean(entry?.resolutionStatus) || 'ready',
    resolutionLabel: formatResolutionLabel(clean(entry?.resolutionStatus)),
    resolutionTone: resolveResolutionTone(clean(entry?.resolutionStatus), hasBlockingIssues, medicalRiskCount),
    dateKey: normalizeDateKey(entry?.dateKey),
    timeLabel: formatStartsAt(entry?.startsAt),
    startsAt: clean(entry?.startsAt),
    notes: normalizeStringArray(entry?.notes),
    requestedCount,
    assignedCount: members.length,
    availableCount: members.filter((member) => member.available).length,
    blockedCount,
    conflictCount,
    unmatchedCount,
    medicalRiskCount,
    hasBlockingIssues,
    issueMembers,
    members,
    atRiskMemberId: clean(primaryMedicalMember?.id),
    atRiskMemberName: clean(primaryMedicalMember?.name),
    medicalFocus: primaryMedicalMember
      ? {
          search: primaryMedicalMember.name || primaryMedicalMember.id,
          filter: primaryMedicalMember.medicalFocusFilter,
        }
      : null,
    routeTab,
    routeFocus: routeTab
      ? {
          tab: routeTab,
          ...(routeTab === 'live'
            ? { selectedEventId: clean(entry?.id) }
            : routeTab === 'jobs'
              ? { selectedKey: clean(entry?.id) }
              : {}),
        }
      : null,
    badges: buildEntryBadges({
      blockedCount,
      conflictCount,
      unmatchedCount,
      medicalRiskCount,
    }),
    laneSummary: buildLaneSummary({
      kind,
      members,
      requestedCount,
      blockedCount,
      conflictCount,
      unmatchedCount,
    }),
    workloadLabel: resolveWorkloadLabel(entry?.workload, kind),
    pressureLabel: resolvePressureLabel(entry),
  };
}

function normalizeEntryMember(gameState, memberId, entry, kind, profile) {
  const member = getMember(gameState, memberId);
  if (!member) return null;

  const liveAvailability = kind === SCHEDULE_KIND.live
    ? evaluateLiveMemberAvailability(member, entry, profile)
    : null;
  const scheduleAvailability = kind === SCHEDULE_KIND.live
    ? liveAvailability
    : evaluateMemberScheduleAvailability(member);
  const recoveryPlan = getMedicalRecoveryPlan(member);
  const hiatus = isMedicalHiatus(member);
  const injuryDays = Math.max(0, Math.round(num(member?.status?.injuryDays, 0)));
  const fatigue = round0(num(member?.status?.fatigue, 0));
  const hiddenFatigue = round0(num(member?.status?.hiddenFatigue, 0));
  const stamina = round0(num(member?.status?.stamina, 100));
  const issueLabels = uniqueStrings([
    ...normalizeStringArray(scheduleAvailability?.reasons).map(formatAvailabilityReason),
    recoveryPlan ? '休養計畫中' : '',
    hiatus ? '醫療休養鎖定' : '',
  ]);
  const medicalRisk = Boolean(recoveryPlan) ||
    hiatus ||
    injuryDays > 0 ||
    normalizeStringArray(scheduleAvailability?.reasons).includes('medicalRecovery');

  return {
    id: clean(member?.id),
    name: clean(member?.displayName || member?.profile?.name_ja || member?.profile?.name_en || memberId),
    available: scheduleAvailability?.available === true,
    reasons: normalizeStringArray(scheduleAvailability?.reasons).map(formatAvailabilityReason),
    primaryIssue: issueLabels[0] || '可排',
    hasIssue: issueLabels.length > 0,
    medicalRisk,
    medicalFocusFilter: recoveryPlan && !hiatus && injuryDays <= 0 ? 'planned' : 'redline',
    recoveryPlan,
    stamina,
    fatigue,
    hiddenFatigue,
    injuryDays,
  };
}

function renderDayColumn(day, selectedEntryId) {
  return `
    <section class="weekly-operations-planner__day ${day.isToday ? 'is-today' : ''}">
      <header class="weekly-operations-planner__day-head">
        <div>
          <strong>${escapeHtml(day.weekdayLabel)}</strong>
          <p>${escapeHtml(day.label)}</p>
        </div>
        <div class="weekly-operations-planner__day-meta">
          <span>${escapeHtml(String(day.totalCount))} 件</span>
          ${day.blockedCount > 0 ? `<span class="weekly-operations-planner__day-chip is-alert">${escapeHtml(String(day.blockedCount))} 受阻</span>` : ''}
        </div>
      </header>
      <div class="weekly-operations-planner__day-body">
        ${day.entries.length
          ? day.entries.map((entry) => renderEntryCard(entry, entry.id === selectedEntryId)).join('')
          : `<div class="weekly-operations-planner__empty-card"><strong>本日清空</strong><p>暫時未有符合篩選條件的排程。</p></div>`}
      </div>
    </section>
  `;
}

function renderEntryCard(entry, isSelected) {
  return `
    <article class="weekly-operations-planner__entry is-${escapeHtml(entry.resolutionTone)} ${isSelected ? 'is-selected' : ''}">
      <button type="button" class="weekly-operations-planner__entry-hitbox" data-action="select-entry" data-entry-id="${escapeHtml(entry.id)}">
        <div class="weekly-operations-planner__entry-top">
          <div>
            <span class="weekly-operations-planner__pill is-kind">${escapeHtml(entry.kindLabel)}</span>
            <h3>${escapeHtml(entry.title)}</h3>
          </div>
          <span class="weekly-operations-planner__time">${escapeHtml(entry.timeLabel)}</span>
        </div>
        <p class="weekly-operations-planner__entry-copy">${escapeHtml(entry.subtypeLabel)} / ${escapeHtml(entry.venue)}</p>
        <div class="weekly-operations-planner__badge-row">
          ${entry.badges.map((badge) => `<span class="weekly-operations-planner__pill is-${escapeHtml(badge.tone)}">${escapeHtml(badge.label)}</span>`).join('')}
        </div>
        <p class="weekly-operations-planner__entry-copy">${escapeHtml(entry.laneSummary)}</p>
      </button>
      <div class="weekly-operations-planner__entry-actions">
        <button type="button" class="weekly-operations-planner__button" data-action="shift-entry" data-entry-id="${escapeHtml(entry.id)}" data-direction="earlier">前移一天</button>
        <button type="button" class="weekly-operations-planner__button" data-action="shift-entry" data-entry-id="${escapeHtml(entry.id)}" data-direction="later">延後一天</button>
      </div>
    </article>
  `;
}

function renderDetail(entry) {
  return `
    <div class="weekly-operations-planner__detail-wrap">
      <section class="weekly-operations-planner__detail-hero">
        <div>
          <span class="weekly-operations-planner__pill is-kind">${escapeHtml(entry.kindLabel)}</span>
          <h3>${escapeHtml(entry.title)}</h3>
          <p>${escapeHtml(entry.subtypeLabel)} / ${escapeHtml(entry.dateKey)} ${escapeHtml(entry.timeLabel)} / ${escapeHtml(entry.venue)}</p>
        </div>
        <div class="weekly-operations-planner__detail-actions">
          ${entry.routeTab ? `<button type="button" class="weekly-operations-planner__button" data-action="open-entry-route" data-entry-id="${escapeHtml(entry.id)}">打開${escapeHtml(entry.routeTab === 'live' ? '公演板' : '工作台')}</button>` : ''}
          ${entry.medicalRiskCount > 0 ? `<button type="button" class="weekly-operations-planner__button" data-tone="secondary" data-action="open-medical" data-entry-id="${escapeHtml(entry.id)}">打開醫療台</button>` : ''}
        </div>
      </section>

      <section class="weekly-operations-planner__detail-grid">
        ${renderDetailStat('排程狀態', entry.statusLabel, entry.resolutionLabel)}
        ${renderDetailStat('成員', `${entry.assignedCount} / ${entry.requestedCount}`, `${entry.availableCount} 位可上`)}
        ${renderDetailStat('工作量', entry.workloadLabel, entry.pressureLabel)}
        ${renderDetailStat('醫療風險', String(entry.medicalRiskCount), entry.hasBlockingIssues ? '建議先處理阻礙' : '可直接派工')}
      </section>

      <section class="weekly-operations-planner__detail-card">
        <div class="weekly-operations-planner__section-head">
          <div>
            <h4>改期與派工</h4>
            <p>這裡是本週真正要做決定的位置。</p>
          </div>
        </div>
        <div class="weekly-operations-planner__detail-actions">
          <button type="button" class="weekly-operations-planner__button" data-action="shift-entry" data-entry-id="${escapeHtml(entry.id)}" data-direction="earlier">前移一天</button>
          <button type="button" class="weekly-operations-planner__button" data-action="shift-entry" data-entry-id="${escapeHtml(entry.id)}" data-direction="later">延後一天</button>
          ${entry.routeTab ? `<button type="button" class="weekly-operations-planner__button" data-tone="secondary" data-action="open-entry-route" data-entry-id="${escapeHtml(entry.id)}">去${escapeHtml(entry.routeTab === 'live' ? '公演板' : '工作台')}</button>` : ''}
        </div>
        <p class="weekly-operations-planner__detail-copy">${escapeHtml(entry.laneSummary)}</p>
      </section>

      <section class="weekly-operations-planner__detail-card">
        <div class="weekly-operations-planner__section-head">
          <div>
            <h4>風險名單</h4>
            <p>受阻、衝突與醫療風險會全部集中在這裡。</p>
          </div>
        </div>
        ${entry.issueMembers.length
          ? `
            <div class="weekly-operations-planner__member-list">
              ${entry.issueMembers.map((member) => renderIssueMember(member, entry.id)).join('')}
            </div>
          `
          : `<div class="weekly-operations-planner__empty-card"><strong>目前可上</strong><p>這個排程暫時沒有受阻或醫療風險成員。</p></div>`}
      </section>

      <section class="weekly-operations-planner__detail-card">
        <div class="weekly-operations-planner__section-head">
          <div>
            <h4>全體成員</h4>
            <p>用來快速看人數、體力，以及是否有人仍在休養計畫中。</p>
          </div>
        </div>
        ${entry.members.length
          ? `
            <div class="weekly-operations-planner__cast-grid">
              ${entry.members.map((member) => renderCastMember(member)).join('')}
            </div>
          `
          : `<div class="weekly-operations-planner__empty-card"><strong>未有匹配成員</strong><p>此排程目前未匹配到有效成員，請回到原本頁面修正名單。</p></div>`}
      </section>
    </div>
  `;
}

function renderIssueMember(member, entryId) {
  return `
    <article class="weekly-operations-planner__member-card is-risk">
      <div>
        <strong>${escapeHtml(member.name)}</strong>
        <p>${escapeHtml(member.primaryIssue)}</p>
      </div>
      <div class="weekly-operations-planner__member-metrics">
        <span>體力 ${escapeHtml(String(member.stamina))}</span>
        <span>暗疲 ${escapeHtml(String(member.hiddenFatigue))}</span>
        <span>傷病 ${escapeHtml(String(member.injuryDays))}</span>
      </div>
      <div class="weekly-operations-planner__detail-actions">
        <button type="button" class="weekly-operations-planner__button" data-tone="secondary" data-action="open-medical" data-entry-id="${escapeHtml(entryId)}">去醫療台</button>
      </div>
    </article>
  `;
}

function renderCastMember(member) {
  return `
    <article class="weekly-operations-planner__member-card ${member.hasIssue ? 'is-risk' : ''}">
      <div>
        <strong>${escapeHtml(member.name)}</strong>
        <p>${escapeHtml(member.primaryIssue)}</p>
      </div>
      <div class="weekly-operations-planner__member-metrics">
        <span>體力 ${escapeHtml(String(member.stamina))}</span>
        <span>疲勞 ${escapeHtml(String(member.fatigue))}</span>
        <span>暗疲 ${escapeHtml(String(member.hiddenFatigue))}</span>
      </div>
    </article>
  `;
}

function renderAlert(alert) {
  return `
    <article class="weekly-operations-planner__alert is-${escapeHtml(alert.tone)} apple-glass-3d">
      <div>
        <strong>${escapeHtml(alert.title)}</strong>
        <p>${escapeHtml(alert.body)}</p>
      </div>
      ${alert.actionLabel
        ? `<button type="button" class="weekly-operations-planner__button" data-action="${escapeHtml(alert.action)}"${alert.entryId ? ` data-entry-id="${escapeHtml(alert.entryId)}"` : ''}${alert.inboxId ? ` data-inbox-id="${escapeHtml(alert.inboxId)}"` : ''}>${escapeHtml(alert.actionLabel)}</button>`
        : ''}
    </article>
  `;
}

function renderSummaryCard(label, value, note) {
  return `
    <article class="weekly-operations-planner__summary-card">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <p>${escapeHtml(note)}</p>
    </article>
  `;
}

function renderDetailStat(label, value, note) {
  return `
    <article class="weekly-operations-planner__detail-stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <p>${escapeHtml(note)}</p>
    </article>
  `;
}

function renderStat(label, value) {
  return `
    <article class="weekly-operations-planner__stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </article>
  `;
}

function renderEmpty(title, body) {
  return `
    <div class="weekly-operations-planner__empty-card">
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(body)}</p>
    </div>
  `;
}

function resolveLiveProfile(entry = {}) {
  return LIVE_TYPE_PROFILE[clean(entry?.subtype)] ?? LIVE_TYPE_PROFILE.generic;
}

function buildEntryBadges({ blockedCount, conflictCount, unmatchedCount, medicalRiskCount }) {
  const badges = [];
  if (blockedCount > 0) badges.push({ label: `${blockedCount} 名受阻`, tone: 'alert' });
  if (conflictCount > 0) badges.push({ label: `${conflictCount} 名撞期`, tone: 'alert' });
  if (medicalRiskCount > 0) badges.push({ label: `${medicalRiskCount} 名醫療風險`, tone: 'warn' });
  if (unmatchedCount > 0) badges.push({ label: `${unmatchedCount} 名未匹配`, tone: 'muted' });
  if (!badges.length) badges.push({ label: '可執行', tone: 'good' });
  return badges;
}

function buildLaneSummary({ kind, members, requestedCount, blockedCount, conflictCount, unmatchedCount }) {
  const availableCount = members.filter((member) => member.available).length;
  const base = `${formatKindLabel(kind)} ${availableCount}/${Math.max(requestedCount, members.length)} 可排`;
  const problems = [];
  if (blockedCount > 0) problems.push(`${blockedCount} 名受阻`);
  if (conflictCount > 0) problems.push(`${conflictCount} 衝突`);
  if (unmatchedCount > 0) problems.push(`${unmatchedCount} 未匹配`);
  return problems.length ? `${base} / ${problems.join(' / ')}` : `${base} / 目前可直接派工`;
}

function matchesFilter(entry, filter) {
  if (!entry) return false;
  if (filter === 'all') return true;
  if (filter === 'live') return entry.kind === SCHEDULE_KIND.live;
  if (filter === 'job') return entry.kind === SCHEDULE_KIND.job;
  if (filter === 'blocked') return entry.hasBlockingIssues;
  if (filter === 'medical') return entry.medicalRiskCount > 0;
  return true;
}

function isEntryInWeek(entry, startDate, endDate) {
  const dateKey = normalizeDateKey(entry?.dateKey);
  if (!dateKey) return false;
  return dateKey >= startDate && dateKey <= endDate;
}

function buildWeekKeys(referenceDate) {
  return Array.from({ length: 7 }, (_, index) => addDaysToDateKey(referenceDate, index));
}

function formatWeekRange(startDate, endDate) {
  return `${startDate} 至 ${endDate}`;
}

function formatDayLabel(dateKey) {
  if (!dateKey) return '未定';
  return `${dateKey.slice(5, 7)}/${dateKey.slice(8, 10)}`;
}

function formatWeekdayLabel(dateKey) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return labels[date.getUTCDay()] || 'Day';
}

function formatStartsAt(value) {
  const raw = clean(value);
  const match = raw.match(/T(\d{2}:\d{2})/);
  if (match) return match[1];
  const fallback = raw.match(/(\d{1,2}:\d{2})/);
  return fallback ? fallback[1] : '未定';
}

function formatKindLabel(kind) {
  if (kind === SCHEDULE_KIND.live) return '公演';
  if (kind === SCHEDULE_KIND.job) return '工作';
  return '營運';
}

function formatSubtypeLabel(value) {
  const subtype = clean(value);
  if (!subtype) return 'Generic';
  const lookup = {
    theater: '劇場公演',
    concert: '大型演出',
    fanEvent: '粉絲活動',
    handshake: '握手會',
    festival: '活動祭典',
    tv: '電視',
    radio: '電台',
    magazine: '雜誌',
    stream: '直播節目',
    shortVideo: '短影片',
    interview: '訪問',
    photo: '拍攝',
    brand: '品牌合作',
    generic: '一般項目',
  };
  return lookup[subtype] || subtype;
}

function formatStatusLabel(status) {
  const value = clean(status).toLowerCase();
  if (value === 'scheduled') return '已排定';
  if (value === 'draft') return '草案';
  if (value === 'completed') return '已完成';
  if (value === 'cancelled') return '已取消';
  return value || '已排定';
}

function formatResolutionLabel(status) {
  const value = clean(status).toLowerCase();
  if (value === 'ready') return '可執行';
  if (value === 'partial') return '部分可行';
  if (value === 'blocked') return '受阻';
  if (value === 'conflicted') return '同日衝突';
  if (value === 'unmatched') return '未匹配';
  if (value === 'completed') return '已結算';
  if (value === 'cancelled') return '已取消';
  return value || '可執行';
}

function resolveResolutionTone(status, hasBlockingIssues, medicalRiskCount) {
  const value = clean(status).toLowerCase();
  if (['blocked', 'conflicted', 'unmatched'].includes(value) || hasBlockingIssues) return 'alert';
  if (medicalRiskCount > 0 || value === 'partial') return 'warn';
  return 'good';
}

function resolveWorkloadLabel(value, kind) {
  const workload = round1(num(value, kind === SCHEDULE_KIND.live ? 1 : 0.8));
  if (workload >= 1.35) return `高負荷 ${workload}`;
  if (workload >= 1.05) return `中負荷 ${workload}`;
  return `低負荷 ${workload}`;
}

function resolvePressureLabel(entry = {}) {
  const scale = round1(num(entry?.scale, 0));
  const visibility = round0(num(entry?.visibility, 0));
  return `規模 ${scale || 1} / 曝光 ${visibility}`;
}

function formatAvailabilityReason(reason) {
  const value = clean(reason);
  const lookup = {
    injured: '傷病中',
    locked: '已鎖定不可用',
    inactive: '未在活動名單',
    staminaTooLow: '體力太低',
    fatigueTooHigh: '疲勞太高',
    hiddenFatigueTooHigh: '隱性疲勞過高',
    medicalRecovery: '休養中',
    sameDayConflict: '同日撞期',
    missing: '成員不存在',
  };
  return lookup[value] || value;
}

function rewriteDateTimeWithNewDay(value, newDateKey) {
  const raw = clean(value);
  if (!raw) return `${newDateKey}T19:00:00${DEFAULT_SCHEDULE_TIMEZONE}`;
  const timeMatch = raw.match(/T(\d{2}:\d{2})(?::(\d{2}))?([+-]\d{2}:\d{2}|Z)?/);
  if (timeMatch) {
    const seconds = timeMatch[2] || '00';
    const timezone = timeMatch[3] || DEFAULT_SCHEDULE_TIMEZONE;
    return `${newDateKey}T${timeMatch[1]}:${seconds}${timezone}`;
  }
  const shortTime = raw.match(/(\d{1,2}:\d{2})/);
  if (shortTime) return `${newDateKey}T${padTime(shortTime[1])}:00${DEFAULT_SCHEDULE_TIMEZONE}`;
  return newDateKey;
}

function comparePlannerEntries(left, right) {
  return String(left?.dateKey || '').localeCompare(String(right?.dateKey || '')) ||
    String(left?.timeLabel || '').localeCompare(String(right?.timeLabel || '')) ||
    String(left?.title || '').localeCompare(String(right?.title || ''));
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

function padTime(value) {
  const match = clean(value).match(/(\d{1,2}):(\d{2})/);
  if (!match) return '19:00';
  return `${String(match[1]).padStart(2, '0')}:${match[2]}`;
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

export default {
  WEEKLY_OPERATIONS_PLANNER_VERSION,
  ensureWeeklyOperationsPlannerStyles,
  createWeeklyOperationsPlanner,
};
