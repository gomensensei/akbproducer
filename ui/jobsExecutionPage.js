import { getMember, listMembers, touchGameState } from '../state/gameState.js';
import { rebuildScheduleIndexes } from '../resolver/scheduleResolver.js';
import { evaluateJobMemberAvailability, resolveJobParticipants, evaluateJobViability } from '../engine/jobsEngine.js';
import { getMedicalRecoveryPlan } from '../engine/medicalSupport.js';
import { getStyleTrendSnapshot, recommendTrendCast } from '../engine/styleTrendEngine.js';
import { ensureSimSceneStyles, renderSimScene } from './simScene.js';

export const JOBS_EXECUTION_PAGE_VERSION = '0.4.0';
const STYLE_ID = 'akb-jobs-execution-page-css';

export function ensureJobsExecutionPageStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./jobsExecutionPage.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createJobsExecutionPage(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createJobsExecutionPage() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureJobsExecutionPageStyles(target.ownerDocument ?? globalThis.document);
    ensureSimSceneStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedKey: clean(options.initialSelectedKey),
    laneFilter: clean(options.initialLaneFilter) || 'all',
    advanceBlockers: normalizeBlockers(options.advanceBlockers),
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'jobs-execution-page-root';
  state.root.dataset.uiModule = 'jobs-execution-page';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('change', onChange);
  render();

  return {
    version: JOBS_EXECUTION_PAGE_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSelectedKey != null) state.selectedKey = clean(nextOptions.initialSelectedKey);
      if (nextOptions.initialLaneFilter != null) state.laneFilter = clean(nextOptions.initialLaneFilter) || 'all';
      state.advanceBlockers = normalizeBlockers(nextOptions.advanceBlockers ?? state.advanceBlockers);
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
    const entryKey = clean(trigger.dataset.entryKey);
    const memberId = clean(trigger.dataset.memberId);

    if (action === 'select-job') {
      state.selectedKey = entryKey;
      render();
      return;
    }

    if (action === 'open-medical-member') {
      openMemberLane(memberId, 'medical');
      return;
    }
    if (action === 'open-training-member') {
      openMemberLane(memberId, 'training');
      return;
    }

    if (!entryKey) return;

    if (action === 'apply-current-recommendation') {
      applyRecommendation(entryKey, 'current');
      return;
    }
    if (action === 'apply-forecast-recommendation') {
      applyRecommendation(entryKey, 'forecast');
      return;
    }
    if (action === 'restore-original-cast') {
      restoreOriginalCast(entryKey);
      return;
    }
    if (action === 'toggle-cast-member') {
      toggleCastMember(entryKey, memberId);
      return;
    }
    if (action === 'trim-blocked-cast') {
      trimBlockedCast(entryKey);
      return;
    }
    if (action === 'open-planner') {
      state.callbacks.onNavigate?.('planner', {
        tab: 'planner',
        selectedEntryId: entryKey,
      });
    }
  }

  function onChange(event) {
    const targetRef = event.target;
    if (targetRef?.name !== 'jobsLaneFilter') return;
    state.laneFilter = clean(targetRef.value) || 'all';
    render();
  }

  function applyRecommendation(entryKey, mode) {
    const snapshot = buildSnapshot(state.gameState, state.laneFilter);
    const selected = snapshot.entries.find((entry) => entry.key === entryKey);
    const recommendation = mode === 'forecast' ? selected?.planning?.forecast : selected?.planning?.current;
    if (!selected || !recommendation) return;

    mutateJobEntry(
      entryKey,
      {
        reason: 'job-cast-recommended',
        entryId: entryKey,
        mode,
        recommendation,
      },
      (rawEntry) => {
        writeJobCast(state.gameState, rawEntry, recommendation.castIds, {
          castSize: Math.max(num(rawEntry.castSize, 0), recommendation.castIds.length),
          styleDemand: recommendation.demand,
          policy: mode,
          source: `trend_${mode}`,
        });
      }
    );
  }

  function restoreOriginalCast(entryKey) {
    const rawEntry = resolveJobTargetEntry(state.gameState, entryKey);
    const originalIds = normalizeIds(
      rawEntry?.metadata?.originalRequestedMemberIds?.length
        ? rawEntry.metadata.originalRequestedMemberIds
        : rawEntry?.metadata?.originalMemberIds
    );
    if (!rawEntry || !originalIds.length) return;

    mutateJobEntry(
      entryKey,
      {
        reason: 'job-cast-restored',
        entryId: entryKey,
      },
      (entry) => {
        writeJobCast(state.gameState, entry, originalIds, {
          castSize: Math.max(1, Math.round(num(entry?.metadata?.originalCastSize, originalIds.length, 1))),
          styleDemand: entry?.metadata?.originalStyleDemand ? clonePlain(entry.metadata.originalStyleDemand) : null,
          policy: 'restore',
          source: 'restore',
        });
      }
    );
  }

  function toggleCastMember(entryKey, memberId) {
    if (!memberId) return;
    mutateJobEntry(
      entryKey,
      {
        reason: 'job-cast-manual-toggle',
        entryId: entryKey,
        memberId,
      },
      (entry) => {
        const currentIds = resolveRequestedCastIds(entry);
        const nextIds = currentIds.includes(memberId)
          ? currentIds.filter((id) => id !== memberId)
          : [...currentIds, memberId];
        writeJobCast(state.gameState, entry, nextIds, {
          castSize: Math.max(num(entry.castSize, currentIds.length, 1), nextIds.length),
          source: 'manual_cast_toggle',
          policy: 'manual',
        });
      }
    );
  }

  function trimBlockedCast(entryKey) {
    const rawEntry = resolveJobTargetEntry(state.gameState, entryKey);
    if (!rawEntry) return;
    const currentIds = resolveRequestedCastIds(rawEntry);
    const blockedSet = new Set(normalizeIds(rawEntry.blockedMemberIds));
    const conflictedSet = new Set(normalizeIds(rawEntry.conflictedMemberIds));
    const nextIds = currentIds.filter((memberId) => {
      const availability = evaluateJobMemberAvailability(getMember(state.gameState, memberId));
      return availability.available && !blockedSet.has(memberId) && !conflictedSet.has(memberId);
    });
    if (nextIds.length === currentIds.length) return;

    mutateJobEntry(
      entryKey,
      {
        reason: 'job-cast-trimmed',
        entryId: entryKey,
        removedCount: currentIds.length - nextIds.length,
      },
      (entry) => {
        writeJobCast(state.gameState, entry, nextIds, {
          castSize: Math.max(num(entry.castSize, currentIds.length, 1), nextIds.length),
          source: 'trim_blocked',
          policy: 'manual',
        });
      }
    );
  }

  function openMemberLane(memberId, lane) {
    const member = getMember(state.gameState, memberId);
    if (!member) return;
    if (lane === 'medical') {
      state.callbacks.onNavigate?.('medical', {
        tab: 'medical',
        search: clean(member?.displayName || member?.profile?.name_ja || memberId),
        filter: getMedicalRecoveryPlan(member) ? 'planned' : 'redline',
      });
      return;
    }
    if (lane === 'training') {
      state.callbacks.onNavigate?.('training', {
        tab: 'training',
        search: clean(member?.displayName || member?.profile?.name_ja || memberId),
        filter: num(member?.status?.hiddenFatigue, 0) >= 60 || num(member?.status?.stamina, 100) <= 35
          ? 'fatigued'
          : getMedicalRecoveryPlan(member)
            ? 'recovery'
            : 'all',
      });
    }
  }

  function mutateJobEntry(entryKey, detail, mutator) {
    const rawEntry = resolveJobTargetEntry(state.gameState, entryKey);
    if (!rawEntry || typeof mutator !== 'function') return;
    ensureOriginalCastSnapshot(rawEntry);
    mutator(rawEntry);
    rebuildScheduleIndexes(state.gameState, { referenceDate: state.gameState?.meta?.date });
    touchGameState(state.gameState);
    state.callbacks.onStateMutated?.(state.gameState, detail);
    render();
  }

  function render() {
    const snapshot = buildSnapshot(state.gameState, state.laneFilter);
    if (!snapshot.entries.some((entry) => entry.key === state.selectedKey)) {
      state.selectedKey = snapshot.entries[0]?.key || '';
    }
    const selected = snapshot.entries.find((entry) => entry.key === state.selectedKey) || null;
    const blockers = state.advanceBlockers.filter((item) => item.tab === 'jobs');

    state.root.innerHTML = `
      <div class="jobs-execution-page">
        <section class="jobs-execution-page__hero apple-glass-3d hover-glow">
          <div>
            <span class="jobs-execution-page__eyebrow">邀請與執行軌跡</span>
            <h2>工作執行台</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="jobs-execution-page__hero-grid">
            ${renderStat('收件邀請', String(snapshot.inboxCount))}
            ${renderStat('已排工作', String(snapshot.scheduledCount))}
            ${renderStat('已結算工作', String(snapshot.historyCount))}
            ${renderStat('當前風向', snapshot.currentTrendLabel)}
          </div>
        </section>

        ${blockers.length ? `
          <section class="jobs-execution-page__alert apple-glass-3d ui-attention-pulse">
            <strong>本頁仍有待處理事項</strong>
            <p>${escapeHtml(blockers[0].message)}</p>
          </section>
        ` : ''}

        <section class="jobs-execution-page__toolbar apple-glass-3d">
          <label class="jobs-execution-page__field">
            <span>分類</span>
            <select class="jobs-execution-page__select" name="jobsLaneFilter">
              <option value="all"${state.laneFilter === 'all' ? ' selected' : ''}>全部分類</option>
              <option value="invite"${state.laneFilter === 'invite' ? ' selected' : ''}>收件邀請</option>
              <option value="scheduled"${state.laneFilter === 'scheduled' ? ' selected' : ''}>已排 / 已接受</option>
              <option value="settled"${state.laneFilter === 'settled' ? ' selected' : ''}>已結算工作</option>
            </select>
          </label>
          <div class="jobs-execution-page__summary-grid">
            ${renderSummaryCard('接受率', snapshot.acceptanceRate)}
            ${renderSummaryCard('預測風向', snapshot.forecastTrendLabel)}
            ${renderSummaryCard('待結算財務', String(snapshot.pendingFinanceCount))}
            ${renderSummaryCard('已拒邀請', String(snapshot.rejectedCount))}
          </div>
        </section>

        <div class="jobs-execution-page__layout">
          <aside class="jobs-execution-page__rail apple-glass-3d">
            <div class="jobs-execution-page__section-head"><div><h3>執行隊列</h3><p>把所有邀請與工作狀態集中在同一處。</p></div></div>
            <div class="jobs-execution-page__entry-list">
              ${snapshot.entries.length ? snapshot.entries.map((entry) => renderEntryCard(entry, entry.key === state.selectedKey)).join('') : renderEmpty('這個分類目前沒有工作。', '安排自家內容或接受外來邀請後，這裡就會出現資料。')}
            </div>
          </aside>

          <section class="jobs-execution-page__detail apple-glass-3d">
${selected ? renderDetail(selected, blockers, state.gameState) : renderEmpty('尚未選擇工作。', '先從左側選一項，才能查看執行路徑。')}
          </section>
        </div>
      </div>
    `;
  }
}

function buildSnapshot(gameState, laneFilter) {
  const schedules = gameState?.schedules ?? {};
  const finance = gameState?.finance ?? {};
  const trend = getStyleTrendSnapshot(gameState);
  const inbox = normalizeInboxJobs(schedules.inbox);
  const calendarJobs = normalizeCalendarJobs(schedules.calendar);
  const pendingJobs = normalizeCalendarJobs(schedules.pendingJobs);
  const jobHistory = normalizeJobHistory(gameState?.records?.jobHistory);
  const inviteLedger = normalizeInviteLedger(schedules.inviteLedger);
  const pendingFinance = Array.isArray(finance.pending) ? finance.pending : [];
  const ledger = Array.isArray(finance.ledger) ? finance.ledger : [];

  const byEventId = new Map();
  const upsert = (base = {}) => {
    const eventId = clean(base.eventId || base.id || base.refId);
    if (!eventId) return null;
    const existing = byEventId.get(eventId) || {
      key: eventId,
      eventId,
      title: clean(base.title) || '未命名工作',
      subtype: clean(base.subtype) || 'job',
      source: clean(base.source) || '',
      lane: clean(base.lane) || 'scheduled',
      dateKey: clean(base.dateKey) || '',
      venue: clean(base.venue) || '',
      cast: [],
      memberIds: [],
      fee: 0,
      requestedCastSize: Math.max(1, Math.round(num(base.castSize, 0))),
      styleDemandLabel: clean(base.styleDemandLabel) || '',
      styleTrendFit: base.styleTrendFit != null ? num(base.styleTrendFit, null) : null,
      invite: null,
      scheduled: null,
      history: null,
      financeEntries: [],
    };
    byEventId.set(eventId, existing);
    return existing;
  };

  inviteLedger.forEach((entry) => {
    const target = upsert({ eventId: entry.id, title: entry.title, subtype: entry.subtype, source: entry.source, lane: 'invite', dateKey: entry.date });
    if (!target) return;
    target.invite = entry;
    if (!target.title) target.title = entry.title;
  });

  inbox.forEach((entry) => {
    const target = upsert({ ...entry, lane: 'invite' });
    if (!target) return;
    target.invite = { ...(target.invite || {}), ...entry };
    target.cast = entry.cast;
    target.memberIds = entry.memberIds;
    target.fee = entry.fee;
    target.venue = entry.venue;
    target.dateKey = entry.dateKey || target.dateKey;
    target.requestedCastSize = Math.max(target.requestedCastSize, entry.requestedCastSize);
    target.styleDemandLabel = entry.styleDemandLabel || target.styleDemandLabel;
  });

  calendarJobs.forEach((entry) => {
    const target = upsert({ ...entry, lane: 'scheduled' });
    if (!target) return;
    target.scheduled = entry;
    target.cast = entry.cast;
    target.memberIds = entry.memberIds;
    target.fee = entry.fee;
    target.venue = entry.venue;
    target.dateKey = entry.dateKey || target.dateKey;
    target.requestedCastSize = Math.max(target.requestedCastSize, entry.requestedCastSize);
    target.styleDemandLabel = entry.styleDemandLabel || target.styleDemandLabel;
  });

  pendingJobs.forEach((entry) => {
    const target = upsert({ ...entry, lane: 'scheduled' });
    if (!target || target.scheduled) return;
    target.scheduled = entry;
  });

  jobHistory.forEach((entry) => {
    const target = upsert({ ...entry, lane: 'settled' });
    if (!target) return;
    target.history = entry;
    target.dateKey = entry.dateKey || target.dateKey;
    target.styleDemandLabel = entry.styleDemandLabel || target.styleDemandLabel;
    target.styleTrendFit = entry.styleTrendFit ?? target.styleTrendFit;
    target.financeEntries = resolveFinanceEntries(entry.queuedEntryIds, pendingFinance, ledger);
  });

  const entries = [...byEventId.values()]
    .map((entry) => finalizeEntry(entry, gameState, trend))
    .filter((entry) => laneFilter === 'all' || entry.lane === laneFilter)
    .sort(compareEntries);

  const acceptedCount = inviteLedger.filter((entry) => clean(entry.decision) === 'accepted').length;
  const rejectedCount = inviteLedger.filter((entry) => clean(entry.decision) === 'rejected').length;
  const totalDecided = acceptedCount + rejectedCount;
  const acceptanceRate = totalDecided > 0 ? `${Math.round((acceptedCount / totalDecided) * 100)}%` : '未提供';

  return {
    heroCopy: '這個工作台會追蹤完整三層流程：邀請適配、執行表現與後續餘波；在每週結算前仍可按風向調整排人。',
    inboxCount: inbox.length,
    scheduledCount: calendarJobs.filter((entry) => entry.status !== 'completed' && entry.status !== 'cancelled').length,
    historyCount: jobHistory.length,
    acceptanceRate,
    currentTrendLabel: clean(trend.currentLabel) || '未提供',
    forecastTrendLabel: clean(trend.forecastLabel) || '未提供',
    pendingFinanceCount: pendingFinance.length,
    rejectedCount,
    entries,
  };
}

function normalizeInboxJobs(list = []) {
  return (Array.isArray(list) ? list : [])
    .filter((entry) => clean(entry?.kind) === 'job')
    .map((entry, index) => ({
      id: clean(entry.id) || `inbox_job_${index + 1}`,
      title: clean(entry.title) || '收件工作',
      subtype: clean(entry.subtype) || 'job',
      source: clean(entry.source || entry.metadata?.sourceLabel || '收件箱'),
      dateKey: clean(entry.dateKey || entry.date),
      venue: clean(entry.venue),
      fee: num(entry.metadata?.fee, 0),
      cast: normalizeCast(entry.memberIds),
      memberIds: normalizeIds(entry.memberIds),
      requestedCastSize: Math.max(1, Math.round(num(entry.castSize, entry.memberIds?.length, 1))),
      status: clean(entry.status) || 'scheduled',
      styleDemandLabel: clean(entry.metadata?.styleDemand?.label),
      notes: normalizeCast(entry.notes),
    }));
}

function normalizeCalendarJobs(list = []) {
  return (Array.isArray(list) ? list : [])
    .filter((entry) => clean(entry?.kind) === 'job')
    .map((entry, index) => ({
      id: clean(entry.id) || `calendar_job_${index + 1}`,
      title: clean(entry.title) || '已排工作',
      subtype: clean(entry.subtype) || 'job',
      source: clean(entry.source),
      dateKey: clean(entry.dateKey),
      venue: clean(entry.venue),
      status: clean(entry.status) || 'scheduled',
      cast: normalizeCast(entry.memberIds),
      memberIds: normalizeIds(entry.memberIds),
      requestedCastSize: Math.max(1, Math.round(num(entry.castSize, entry.memberIds?.length, 1))),
      fee: num(entry.metadata?.fee, 0),
      styleDemandLabel: clean(entry.metadata?.styleDemand?.label),
    }));
}

function normalizeJobHistory(list = []) {
  return (Array.isArray(list) ? list : [])
    .slice()
    .reverse()
    .map((entry, index) => ({
      id: clean(entry.eventId) || `history_job_${index + 1}`,
      title: clean(entry.title) || '已結算工作',
      subtype: clean(entry.subtype) || 'job',
      source: clean(entry.source),
      status: clean(entry.status) || 'completed',
      dateKey: clean(entry.dateKey),
      quality: round1(num(entry.quality, 0)),
      formatLabel: clean(entry.formatLabel),
      inviteScore: round1(num(entry.inviteScore, 0)),
      inviteTier: clean(entry.inviteTier),
      inviteNotes: Array.isArray(entry.inviteNotes) ? entry.inviteNotes.map(clean).filter(Boolean) : [],
      executionHeadline: clean(entry.executionHeadline),
      executionNotes: Array.isArray(entry.executionNotes) ? entry.executionNotes.map(clean).filter(Boolean) : [],
      resultTag: clean(entry.resultTag),
      afterglowTier: clean(entry.afterglowTier),
      afterglowHeadline: clean(entry.afterglowHeadline),
      futureInviteLift: round1(num(entry.futureInviteLift, 0)),
      formatExpGain: round1(num(entry.formatExpGain, 0)),
      styleDemandLabel: clean(entry.styleDemandLabel),
      styleTrendFit: round1(num(entry.styleTrendFit, 0)),
      participantCount: Math.round(num(entry.participantCount, 0)),
      revenueBooked: Math.round(num(entry.revenueBooked, 0)),
      costBooked: Math.round(num(entry.costBooked, 0)),
      queuedEntryIds: Array.isArray(entry.queuedEntryIds) ? entry.queuedEntryIds.map(clean).filter(Boolean) : [],
    }));
}

function normalizeInviteLedger(list = []) {
  return (Array.isArray(list) ? list : []).slice().reverse().map((entry, index) => ({
    id: clean(entry.id) || `invite_${index + 1}`,
    title: clean(entry.title) || '邀請',
    subtype: clean(entry.subtype) || 'job',
    source: clean(entry.source) || 'storyMode',
    date: clean(entry.date),
    decision: clean(entry.decision) || 'pending',
    decidedAtDate: clean(entry.decidedAtDate),
    decidedAtTick: num(entry.decidedAtTick, null),
  }));
}

function resolveFinanceEntries(ids = [], pending = [], ledger = []) {
  return (Array.isArray(ids) ? ids : [])
    .map((id) => pending.find((entry) => clean(entry.id) === clean(id)) || ledger.find((entry) => clean(entry.id) === clean(id)) || null)
    .filter(Boolean)
    .map((entry) => ({
      id: clean(entry.id),
      direction: clean(entry.direction) || 'inflow',
      amount: formatYen(entry.amount),
      status: clean(entry.status) || 'settled',
      description: clean(entry.description) || '財務項',
    }));
}

function finalizeEntry(entry, gameState, trend) {
  const lane = entry.history
    ? 'settled'
    : entry.scheduled
      ? 'scheduled'
      : 'invite';

  const steps = [];
  if (entry.invite) {
    steps.push({
      label: '邀請生成',
      detail: `${formatSourceLabel(entry.invite.source || 'storyMode')} / ${entry.invite.date || entry.dateKey || '未定'}`,
      tone: 'neutral',
    });
    const decision = clean(entry.invite.decision);
    steps.push({
      label: decision === 'accepted' ? '邀請已接受' : decision === 'rejected' ? '邀請已拒絕' : '等待決定',
      detail: decision === 'accepted'
        ? `${entry.invite.decidedAtDate || '已接受'}${entry.invite.decidedAtTick != null ? ` / 第 ${entry.invite.decidedAtTick} 週` : ''}`
        : decision === 'rejected'
          ? `${entry.invite.decidedAtDate || '已拒絕'}${entry.invite.decidedAtTick != null ? ` / 第 ${entry.invite.decidedAtTick} 週` : ''}`
          : '目前仍留在收件箱。',
      tone: decision === 'rejected' ? 'negative' : decision === 'accepted' ? 'positive' : 'neutral',
    });
  }

  if (entry.scheduled) {
    steps.push({
      label: '已排 / 待結算',
      detail: `${entry.scheduled.dateKey || entry.dateKey || '未定'} / ${entry.scheduled.venue || '未定場地'} / 排定 ${entry.scheduled.cast.length} 人`,
      tone: 'neutral',
    });
  }

  if (entry.history) {
    if (entry.history.formatLabel || entry.history.inviteScore) {
      steps.push({
        label: '邀請適配',
        detail: `${entry.history.formatLabel || entry.subtype || '工作'} / 分數 ${entry.history.inviteScore || '未提供'} / ${entry.history.inviteTier || '未提供'}`,
        tone: entry.history.inviteScore >= 72 ? 'positive' : entry.history.inviteScore >= 58 ? 'neutral' : 'negative',
      });
    }
    steps.push({
      label: `結算：${formatStatusLabel(entry.history.status)}`,
      detail: `表現 ${entry.history.quality} / 收入 ${formatYen(entry.history.revenueBooked)} / 成本 ${formatYen(entry.history.costBooked)}`,
      tone: entry.history.status === 'completed' ? 'positive' : entry.history.status === 'cancelled' ? 'negative' : 'neutral',
    });
    if (entry.history.executionHeadline) {
      steps.push({
        label: `執行 / ${entry.history.resultTag || '表現'}`,
        detail: entry.history.executionHeadline,
        tone: entry.history.quality >= 74 ? 'positive' : entry.history.quality >= 58 ? 'neutral' : 'negative',
      });
    }
    if (entry.history.afterglowHeadline) {
      steps.push({
        label: `後續餘波 / ${entry.history.afterglowTier || '回響'}`,
        detail: `${entry.history.afterglowHeadline}${Number.isFinite(entry.history.futureInviteLift) ? ` / 未來邀請 ${entry.history.futureInviteLift >= 0 ? '+' : ''}${entry.history.futureInviteLift}` : ''}${Number.isFinite(entry.history.formatExpGain) ? ` / 格式經驗 +${entry.history.formatExpGain}` : ''}`,
        tone: entry.history.futureInviteLift > 0 ? 'positive' : entry.history.futureInviteLift < 0 ? 'negative' : 'neutral',
      });
    }
  }

  const memberIds = entry.memberIds.length ? entry.memberIds : entry.scheduled?.memberIds || [];
  const cast = resolveCastNames(gameState, memberIds, entry.cast.length ? entry.cast : entry.scheduled?.cast || []);

  return attachPlanning({
    ...entry,
    lane,
    laneLabel: lane === 'invite' ? '邀請' : lane === 'scheduled' ? '已排' : '已結算',
    sourceLabel: formatSourceLabel(entry.source),
    statusLabel: formatStatusLabel(entry.history?.status || entry.scheduled?.status || entry.invite?.decision || 'pending'),
    cast,
    memberIds,
    quality: entry.history?.quality ?? null,
    inviteScore: entry.history?.inviteScore ?? null,
    inviteTier: entry.history?.inviteTier || '',
    afterglowTier: entry.history?.afterglowTier || '',
    futureInviteLift: entry.history?.futureInviteLift ?? null,
    formatExpGain: entry.history?.formatExpGain ?? null,
    styleDemandLabel: entry.styleDemandLabel || '',
    formatLabel: entry.history?.formatLabel || '',
    styleTrendFit: entry.styleTrendFit ?? null,
    revenueBooked: entry.history?.revenueBooked ?? 0,
    costBooked: entry.history?.costBooked ?? 0,
    steps,
  }, gameState, trend);
}

function attachPlanning(entry, gameState, trend) {
  if (!gameState || entry.lane === 'settled') {
    return { ...entry, planning: null };
  }

  const rawEntry = resolveJobTargetEntry(gameState, entry.key) ?? entry.scheduled ?? entry.invite ?? entry;
  const castIds = resolveRequestedCastIds(rawEntry);
  const castSize = Math.max(1, num(rawEntry.castSize, castIds.length, entry.requestedCastSize, 3));
  const current = buildJobRecommendation(gameState, { ...entry, memberIds: castIds }, clean(trend?.currentKey), castSize, '當前風格線');
  const forecast = buildJobRecommendation(gameState, { ...entry, memberIds: castIds }, clean(trend?.forecastKey), castSize, '預測風格線');
  const participants = resolveJobParticipants(gameState, { memberIds: castIds, availableMemberIds: castIds });
  const blockedIds = uniqueIds([
    ...(participants.blockedIds || []),
    ...normalizeIds(rawEntry?.blockedMemberIds),
    ...normalizeIds(rawEntry?.conflictedMemberIds),
  ]);
  const viability = evaluateJobViability({ title: entry.title, castSize }, {
    ...participants,
    requestedIds: castIds,
    availableIds: castIds.filter((memberId) => !blockedIds.includes(memberId)),
  });

  return {
    ...entry,
    memberIds: castIds,
    cast: resolveCastNames(gameState, castIds, entry.cast),
    planning: {
      castSize,
      current,
      forecast,
      blockedCount: blockedIds.length,
      viabilityStatus: clean(viability.status) || 'scheduled',
      hasRestore: entry.lane !== 'settled',
    },
  };
}

function buildJobRecommendation(gameState, entry, trendKey, castSize, label) {
  if (!trendKey) return null;
  const recommendation = recommendTrendCast(gameState, {
    domain: 'job',
    subtype: entry.subtype,
    trendKey,
    castSize,
    preferredIds: entry.memberIds,
  });
  return {
    ...recommendation,
    label,
    displayTrendLabel: recommendation.demand?.label || label,
    castNames: recommendation.recommendedMembers.map((item) => item.name),
  };
}

function buildJobBookingSnapshot(gameState, entry = {}) {
  const fallback = {
    requestedCount: Math.max(1, Math.round(num(entry?.requestedCastSize, 1))),
    selectedCount: normalizeIds(entry?.memberIds).length,
    blockedCount: 0,
    currentCast: [],
    availableBench: [],
    viabilityLabel: 'scheduled',
    reserveCopy: '目前未讀到可調整的工作名單。',
  };
  if (!gameState) return fallback;

  const rawEntry = resolveJobTargetEntry(gameState, entry.key || entry.id) ?? entry;
  const currentIds = resolveRequestedCastIds(rawEntry);
  const currentSet = new Set(currentIds);
  const currentRecommendationSet = new Set(normalizeIds(entry?.planning?.current?.castIds));
  const forecastRecommendationSet = new Set(normalizeIds(entry?.planning?.forecast?.castIds));
  const blockedSet = new Set(uniqueIds([
    ...normalizeIds(rawEntry?.blockedMemberIds),
    ...normalizeIds(rawEntry?.conflictedMemberIds),
  ]));
  const requestedCount = Math.max(Math.round(num(rawEntry.castSize, currentIds.length, entry?.requestedCastSize, 1)), currentIds.length);
  const participants = resolveJobParticipants(gameState, {
    kind: 'job',
    castSize: requestedCount,
    memberIds: [...currentIds],
    availableMemberIds: [...currentIds],
  });
  const viability = evaluateJobViability({ title: entry.title, castSize: requestedCount }, {
    ...participants,
    requestedIds: currentIds,
    availableIds: currentIds.filter((memberId) => !blockedSet.has(memberId) && !participants.blockedIds.includes(memberId)),
  });
  const memberMap = new Map();

  listMembers(gameState).forEach((member) => {
    const memberId = clean(member?.id);
    if (!memberId) return;

    const engineAvailability = evaluateJobMemberAvailability(member);
    const hasConflict = blockedSet.has(memberId);
    const recoveryPlan = getMedicalRecoveryPlan(member);
    const reasons = uniqueIds([
      ...(engineAvailability.reasons || []),
      hasConflict ? 'conflict' : '',
    ]);
    const available = reasons.length === 0;
    const stamina = round1(num(member?.status?.stamina, 100));
    const hiddenFatigue = round1(num(member?.status?.hiddenFatigue, 0));
    const injuryDays = Math.max(0, Math.round(num(member?.status?.injuryDays, 0)));
    const inCast = currentSet.has(memberId);
    const currentRecommended = currentRecommendationSet.has(memberId);
    const forecastRecommended = forecastRecommendationSet.has(memberId);
    const needsMedical = Boolean(recoveryPlan) || reasons.some((reason) => ['injured', 'locked', 'medicalRecovery'].includes(reason));
    const needsTraining = !needsMedical && (hiddenFatigue >= 60 || stamina <= 35);
    const tags = [
      inCast ? '已編入' : '',
      currentRecommended ? '當前推薦' : '',
      forecastRecommended ? '預測推薦' : '',
      recoveryPlan ? '休養計畫' : '',
      !available ? formatJobAvailabilityLabel(reasons[0]) : '',
    ].filter(Boolean);

    memberMap.set(memberId, {
      id: memberId,
      name: resolveMemberName(gameState, memberId),
      subtitle: [
        clean(member?.profile?.generation),
        available ? '可上場' : formatJobAvailabilityReasons(reasons),
      ].filter(Boolean).join(' / '),
      available,
      statusLabel: available ? '可上場' : formatJobAvailabilityLabel(reasons[0]),
      reasons: [...reasons],
      inCast,
      currentRecommended,
      forecastRecommended,
      needsMedical,
      needsTraining,
      tags,
      stamina,
      hiddenFatigue,
      injuryDays,
    });
  });

  const currentCast = currentIds.map((memberId) => memberMap.get(memberId)).filter(Boolean);
  const availableBench = [...memberMap.values()]
    .filter((member) => !member.inCast)
    .sort(compareBookingMembers)
    .slice(0, 12);

  return {
    requestedCount,
    selectedCount: currentIds.length,
    blockedCount: currentCast.filter((member) => !member.available).length,
    currentCast,
    availableBench,
    viabilityLabel: clean(viability.status) || 'scheduled',
    reserveCopy: currentCast.some((member) => !member.available)
      ? '目前名單仍有受阻成員。請先換走或送去醫療、訓練處理，再進入工作結算。'
      : '候補名單已優先顯示可上場成員，風格推薦成員會排在較前位置。',
  };
}

function compareBookingMembers(left, right) {
  return Number(right.available) - Number(left.available) ||
    Number(right.currentRecommended) - Number(left.currentRecommended) ||
    Number(right.forecastRecommended) - Number(left.forecastRecommended) ||
    (left.hiddenFatigue - right.hiddenFatigue) ||
    (right.stamina - left.stamina) ||
    left.name.localeCompare(right.name);
}

function resolveJobTargetEntry(gameState, entryKey) {
  const inbox = Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox : [];
  const calendar = Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [];
  return inbox.find((entry) => clean(entry?.id) === clean(entryKey)) || calendar.find((entry) => clean(entry?.id) === clean(entryKey)) || null;
}

function compareEntries(left, right) {
  const laneOrder = { invite: 0, scheduled: 1, settled: 2 };
  const laneDelta = (laneOrder[left.lane] ?? 99) - (laneOrder[right.lane] ?? 99);
  if (laneDelta !== 0) return laneDelta;
  return clean(right.dateKey).localeCompare(clean(left.dateKey)) || clean(left.title).localeCompare(clean(right.title));
}

function renderEntryCard(entry, active) {
  return     `
    <button type="button" class="jobs-execution-page__entry-card ${active ? 'is-active' : ''}" data-action="select-job" data-entry-key="${escapeHtml(entry.key)}">
      <div class="jobs-execution-page__entry-top">
        <div>
          <h3>${escapeHtml(entry.title)}</h3>
          <p>${escapeHtml(entry.dateKey || '??')} / ${escapeHtml(entry.subtypeLabel || entry.subtype)} / ${escapeHtml(entry.laneLabel)}</p>
        </div>
        <span class="jobs-execution-page__badge is-${escapeHtml(entry.lane)}">${escapeHtml(entry.statusLabel)}</span>
      </div>
      <div class="jobs-execution-page__mini-grid">
        ${renderStat('排定成員', String(entry.cast.length || entry.history?.participantCount || 0))}
        ${renderStat('收入', entry.history ? formatYen(entry.history.revenueBooked) : (entry.fee > 0 ? formatYen(entry.fee) : '未提供'))}
        ${renderStat('風格線', entry.styleDemandLabel || entry.planning?.current?.displayTrendLabel || '未提供')}
      </div>
    </button>
  `;
}

function renderDetail(entry, blockers = [], gameState = null) {
  const sceneKind = resolveJobSceneKind(entry);
  const sceneLabel = sceneKind === 'handshake'
    ? '握手會營運模擬'
    : sceneKind === 'goods'
      ? '周邊製作工房模擬'
      : '外來工作現場模擬';
  const jobBlockers = blockers.filter((item) => item.tab === 'jobs');
  const booking = buildJobBookingSnapshot(gameState, entry);
  return     `
    <div class="jobs-execution-page__detail-shell">
      <div class="jobs-execution-page__detail-head">
        <div>
          <span class="jobs-execution-page__eyebrow">${escapeHtml(entry.laneLabel)} / ${escapeHtml(entry.subtypeLabel || entry.subtype)}</span>
          <h3>${escapeHtml(entry.title)}</h3>
          <p>${escapeHtml(entry.dateKey || '待定')} / ${escapeHtml(entry.venue || '場地未定')} / ${escapeHtml(entry.sourceLabel || formatSourceLabel(entry.source))}</p>
        </div>
        <span class="jobs-execution-page__badge is-${escapeHtml(entry.lane)}">${escapeHtml(entry.statusLabel)}</span>
      </div>

      ${jobBlockers.length ? `
        <article class="jobs-execution-page__trace-panel jobs-execution-page__trace-panel--alert">
          <h4>本頁待處理</h4>
          <p>${escapeHtml(jobBlockers[0].message)}</p>
          <div class="jobs-execution-page__chip-row">
            ${jobBlockers.map((blocker) => `<span class="jobs-execution-page__chip is-empty">${escapeHtml(blocker.label)}</span>`).join('')}
          </div>
        </article>
      ` : ''}

      <article class="jobs-execution-page__trace-panel jobs-execution-page__trace-panel--scene">
        <h4>現場模擬</h4>
        ${renderSimScene({ kind: sceneKind, label: sceneLabel })}
      </article>

      <div class="jobs-execution-page__summary-grid jobs-execution-page__summary-grid--detail">
        ${renderSummaryCard('排定成員數', String(entry.cast.length || entry.history?.participantCount || 0))}
        ${renderSummaryCard('預定收入', formatYen(entry.revenueBooked || entry.fee))}
        ${renderSummaryCard('預定成本', formatYen(entry.costBooked))}
        ${renderSummaryCard('完成品質', entry.quality != null ? String(entry.quality) : '待結算')}
        ${renderSummaryCard('邀請適配', entry.inviteScore != null ? `${entry.inviteScore} / ${entry.inviteTier || '未提供'}` : '待結算')}
        ${renderSummaryCard('後續餘波', entry.afterglowTier || '待結算')}
        ${renderSummaryCard('格式經驗', entry.formatExpGain != null ? `+${entry.formatExpGain}` : '待結算')}
        ${renderSummaryCard('風格線', entry.styleDemandLabel || entry.planning?.current?.displayTrendLabel || '未提供')}
        ${renderSummaryCard('風格契合', entry.styleTrendFit != null ? String(entry.styleTrendFit) : (entry.planning?.current?.evaluation?.score != null ? String(round1(entry.planning.current.evaluation.score)) : '未提供'))}
      </div>

      ${entry.planning ? renderPlanningPanel(entry, jobBlockers) : ''}
      ${entry.planning ? renderBookingResolver(entry, booking) : ''}

      <article class="jobs-execution-page__trace-panel">
        <h4>執行路徑</h4>
        <div class="jobs-execution-page__trace-list">
          ${entry.steps.length ? entry.steps.map(renderTraceStep).join('') : renderEmpty('尚未產生執行紀錄', '這個項目目前還未累積邀請、排程或結算狀態。')}
        </div>
      </article>

      <article class="jobs-execution-page__trace-panel">
        <h4>排定成員</h4>
        <div class="jobs-execution-page__chip-row">
          ${entry.cast.length ? entry.cast.map((member) => `<span class="jobs-execution-page__chip">${escapeHtml(member)}</span>`).join('') : '<span class="jobs-execution-page__chip is-empty">尚未編入成員</span>'}
        </div>
      </article>

      <article class="jobs-execution-page__trace-panel">
        <h4>財務軌跡</h4>
        <div class="jobs-execution-page__trace-list">
          ${entry.financeEntries.length ? entry.financeEntries.map(renderFinanceTrace).join('') : renderEmpty('尚未記錄財務項', '這份工作目前尚未排入或結算任何財務項目。')}
        </div>
      </article>
    </div>
  `;
}

function renderPlanningPanel(entry, blockers = []) {
  const planning = entry.planning;
  const actionBlocked = blockers.length > 0;
  return     `
    <article class="jobs-execution-page__trace-panel jobs-execution-page__trace-panel--planner">
      <div class="jobs-execution-page__planner-head">
        <div>
          <h4>風格趨勢半自動編成</h4>
          <p>保留既定工作內容，同時把排人往當前或下一波風向微調。</p>
        </div>
        <div class="jobs-execution-page__planner-actions">
          <button type="button" class="jobs-execution-page__button ${actionBlocked ? 'is-blocked ui-attention-pulse' : ''}" data-action="apply-current-recommendation" data-entry-key="${escapeHtml(entry.key)}" title="${escapeHtml(actionBlocked ? blockers[0].message : '套用當前風向推薦編成')}">套用當前推薦</button>
          <button type="button" class="jobs-execution-page__button ${actionBlocked ? 'is-blocked ui-attention-pulse' : ''}" data-action="apply-forecast-recommendation" data-entry-key="${escapeHtml(entry.key)}" title="${escapeHtml(actionBlocked ? blockers[0].message : '套用預測風向推薦編成')}">套用預測推薦</button>
          <button type="button" class="jobs-execution-page__button" data-tone="secondary" data-action="restore-original-cast" data-entry-key="${escapeHtml(entry.key)}" title="恢復原始編成">恢復原編成</button>
        </div>
      </div>
      ${actionBlocked ? `<p class="jobs-execution-page__planner-copy">${escapeHtml(blockers[0].message)}</p>` : ''}
      <div class="jobs-execution-page__summary-grid jobs-execution-page__summary-grid--detail">
        ${renderSummaryCard('目前待處理', String(planning.blockedCount))}
        ${renderSummaryCard('可行性', formatStatusLabel(planning.viabilityStatus))}
        ${renderSummaryCard('當前契合', planning.current ? String(round1(planning.current.evaluation.score)) : '未提供')}
        ${renderSummaryCard('預測契合', planning.forecast ? String(round1(planning.forecast.evaluation.score)) : '未提供')}
        ${renderSummaryCard('當前風格線', planning.current?.displayTrendLabel || '未提供')}
        ${renderSummaryCard('預測風格線', planning.forecast?.displayTrendLabel || '未提供')}
      </div>
      <div class="jobs-execution-page__recommend-grid">
        ${renderRecommendationCard(planning.current, 'current')}
        ${renderRecommendationCard(planning.forecast, 'forecast')}
      </div>
    </article>
  `;
}

function renderRecommendationCard(recommendation, mode) {
  if (!recommendation) {
    return `<div class="jobs-execution-page__recommend-card">${renderEmpty('目前沒有推薦編成', '這條風格線暫時無法生成可用的排人建議。')}</div>`;
  }
  return     `
    <div class="jobs-execution-page__recommend-card ${mode === 'forecast' ? 'is-forecast' : 'is-current'}">
      <div class="jobs-execution-page__planner-top">
        <div>
          <strong>${escapeHtml(mode === 'forecast' ? '預測風格線' : '當前風格線')}</strong>
          <p>${escapeHtml(recommendation.displayTrendLabel)}</p>
        </div>
        <span class="jobs-execution-page__badge is-${escapeHtml(mode)}">契合 ${escapeHtml(String(round1(recommendation.evaluation.score)))}</span>
      </div>
      <div class="jobs-execution-page__chip-row">
        ${recommendation.castNames.length ? recommendation.castNames.map((member) => `<span class="jobs-execution-page__chip">${escapeHtml(member)}</span>`).join('') : '<span class="jobs-execution-page__chip is-empty">沒有推薦成員</span>'}
      </div>
      <p class="jobs-execution-page__planner-copy">${escapeHtml(recommendation.evaluation.notes?.[0] || '這組成員會更貼近目前選定的風格線。')}</p>
    </div>
  `;
}

function renderBookingResolver(entry, booking) {
  return `
    <article class="jobs-execution-page__trace-panel jobs-execution-page__trace-panel--booking">
      <div class="jobs-execution-page__planner-head">
        <div>
          <h4>工作名單調整</h4>
          <p>結算前先換走受阻成員；需要休養或訓練的成員可直接轉去相應頁面處理。</p>
        </div>
        <div class="jobs-execution-page__planner-actions">
          <button type="button" class="jobs-execution-page__button" data-action="trim-blocked-cast" data-entry-key="${escapeHtml(entry.key)}">移除受阻成員</button>
          <button type="button" class="jobs-execution-page__button" data-tone="secondary" data-action="open-planner" data-entry-key="${escapeHtml(entry.key)}">打開週營運</button>
        </div>
      </div>

      <div class="jobs-execution-page__summary-grid jobs-execution-page__summary-grid--detail">
        ${renderSummaryCard('已編成員', `${booking.selectedCount} / ${booking.requestedCount}`)}
        ${renderSummaryCard('受阻成員', String(booking.blockedCount))}
        ${renderSummaryCard('候補池', String(booking.availableBench.length))}
        ${renderSummaryCard('可行性', formatStatusLabel(booking.viabilityLabel))}
      </div>

      <div class="jobs-execution-page__booking-columns">
        <div class="jobs-execution-page__booking-column">
          <div class="jobs-execution-page__section-head">
            <div>
              <h4>目前編成</h4>
              <p>${escapeHtml(booking.blockedCount > 0 ? '目前有成員受阻，建議結算前替換。' : '目前名單可進入下一次工作結算。')}</p>
            </div>
          </div>
          <div class="jobs-execution-page__booking-grid">
            ${booking.currentCast.length
              ? booking.currentCast.map((member) => renderBookingMemberCard(entry.key, member, true)).join('')
              : renderEmpty('尚未編入成員', '可由下方候補池加入，或套用上方風格推薦。')}
          </div>
        </div>

        <div class="jobs-execution-page__booking-column">
          <div class="jobs-execution-page__section-head">
            <div>
              <h4>候補池</h4>
              <p>${escapeHtml(booking.reserveCopy)}</p>
            </div>
          </div>
          <div class="jobs-execution-page__booking-grid">
            ${booking.availableBench.length
              ? booking.availableBench.map((member) => renderBookingMemberCard(entry.key, member, false)).join('')
              : renderEmpty('暫無候補成員', '其餘成員可能暫時受阻，或者目前名單已經用盡可用人選。')}
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderBookingMemberCard(entryKey, member, inCast) {
  return `
    <article class="jobs-execution-page__booking-card ${member.available ? '' : 'is-risk'}">
      <div class="jobs-execution-page__planner-top">
        <div>
          <strong>${escapeHtml(member.name)}</strong>
          <p>${escapeHtml(member.subtitle)}</p>
        </div>
        <span class="jobs-execution-page__badge ${member.available ? 'is-scheduled' : 'is-pending'}">${escapeHtml(member.statusLabel)}</span>
      </div>

      <div class="jobs-execution-page__chip-row">
        ${member.tags.length ? member.tags.map((tag) => `<span class="jobs-execution-page__chip">${escapeHtml(tag)}</span>`).join('') : '<span class="jobs-execution-page__chip is-empty">暫無調度標記</span>'}
      </div>

      <div class="jobs-execution-page__mini-grid">
        ${renderStat('體力', String(member.stamina))}
        ${renderStat('暗疲', String(member.hiddenFatigue))}
        ${renderStat('傷病', String(member.injuryDays))}
      </div>

      <div class="jobs-execution-page__planner-actions">
        <button type="button" class="jobs-execution-page__button" data-action="toggle-cast-member" data-entry-key="${escapeHtml(entryKey)}" data-member-id="${escapeHtml(member.id)}">${escapeHtml(inCast ? '移出' : '加入')}</button>
        ${member.needsMedical ? `<button type="button" class="jobs-execution-page__button" data-tone="secondary" data-action="open-medical-member" data-member-id="${escapeHtml(member.id)}">醫療</button>` : ''}
        ${member.needsTraining ? `<button type="button" class="jobs-execution-page__button" data-tone="secondary" data-action="open-training-member" data-member-id="${escapeHtml(member.id)}">訓練</button>` : ''}
      </div>
    </article>
  `;
}

function renderTraceStep(step) {
  return `
    <div class="jobs-execution-page__trace-step is-${escapeHtml(step.tone || 'neutral')}">
      <strong>${escapeHtml(step.label)}</strong>
      <p>${escapeHtml(step.detail)}</p>
    </div>
  `;
}

function renderFinanceTrace(entry) {
  return `
    <div class="jobs-execution-page__trace-step is-${entry.direction === 'outflow' ? 'negative' : 'positive'}">
      <strong>${escapeHtml(entry.description)}</strong>
      <p>${escapeHtml(formatStatusLabel(entry.status))} / ${escapeHtml(formatFinanceDirection(entry.direction))} / ${escapeHtml(entry.amount)}</p>
    </div>
  `;
}

function renderStat(label, value) {
  return `<div class="jobs-execution-page__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderSummaryCard(label, value) {
  return `<div class="jobs-execution-page__summary-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderEmpty(title, note) {
  return `<div class="jobs-execution-page__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>`;
}

function resolveJobSceneKind(entry = {}) {
  const subtype = clean(entry?.subtype).toLowerCase();
  if (['shortvideo', 'stream', 'tv', 'radio', 'magazine', 'brand'].includes(subtype)) return 'jobs';
  if (subtype === 'handshake') return 'handshake';
  return 'jobs';
}

function normalizeCast(value) {
  return (Array.isArray(value) ? value : [value])
    .map((item) => {
      if (typeof item === 'string' || typeof item === 'number') return String(item);
      if (item && typeof item === 'object') return clean(item.displayName || item.name || item.id || item.memberId);
      return '';
    })
    .filter(Boolean);
}

function normalizeBlockers(value) {
  return (Array.isArray(value) ? value : [])
    .map((item) => ({
      id: clean(item?.id),
      tab: clean(item?.targetTab || item?.tab),
      label: clean(item?.label),
      message: clean(item?.message),
    }))
    .filter((item) => item.id || item.tab || item.label || item.message);
}

function formatStatusLabel(value) {
  const key = clean(value).toLowerCase();
  if (key === 'completed') return '已完成';
  if (key === 'accepted') return '已接受';
  if (key === 'rejected') return '已拒絕';
  if (key === 'queued') return '已排隊';
  if (key === 'scheduled') return '已排程';
  if (key === 'pending') return '待處理';
  if (key === 'held') return '保留';
  if (key === 'cancelled') return '取消';
  if (key === 'dismissed') return '略過';
  return clean(value) || '未提供';
}

function formatFinanceDirection(value) {
  const key = clean(value).toLowerCase();
  if (key === 'inflow') return '收入';
  if (key === 'outflow') return '支出';
  return clean(value) || '未提供';
}

function formatSourceLabel(value) {
  const normalized = clean(value).toLowerCase();
  if (!normalized) return '營運排程';
  if (normalized.startsWith('storymode:autotheater')) return '劇場自動排程';
  if (normalized.startsWith('storymode:singlecampaign')) return '單曲宣傳排程';
  if (normalized === 'storymode') return '故事排程';
  if (normalized === 'ownedcontent') return '自家內容';
  if (normalized.startsWith('trend_')) return '風向推薦';
  if (normalized === 'manual' || normalized.startsWith('manual_')) return '手動調整';
  if (normalized === 'restore') return '還原編成';
  if (normalized === 'trim_blocked') return '移除受阻成員';
  return clean(value) || '營運排程';
}

function normalizeIds(value) {
  return (Array.isArray(value) ? value : [value])
    .map((item) => {
      if (typeof item === 'string' || typeof item === 'number') return clean(item);
      if (item && typeof item === 'object') return clean(item.memberId || item.id || item.value);
      return '';
    })
    .filter(Boolean);
}

function uniqueIds(value) {
  return [...new Set(normalizeIds(value))];
}

function resolveRequestedCastIds(entry = {}) {
  const requestedIds = normalizeIds(entry?.requestedMemberIds);
  const memberIds = normalizeIds(entry?.memberIds);
  if (!requestedIds.length) return memberIds;
  if (!memberIds.length) return requestedIds;
  return requestedIds.join('|') === memberIds.join('|') ? requestedIds : memberIds;
}

function ensureOriginalCastSnapshot(entry = {}) {
  if (!entry.metadata || typeof entry.metadata !== 'object') entry.metadata = {};
  const requestedIds = resolveRequestedCastIds(entry);
  if (!Array.isArray(entry.metadata.originalRequestedMemberIds)) {
    entry.metadata.originalRequestedMemberIds = [...requestedIds];
  }
  if (!Array.isArray(entry.metadata.originalMemberIds)) {
    entry.metadata.originalMemberIds = [...requestedIds];
  }
  if (!Array.isArray(entry.metadata.originalMemberNames)) {
    entry.metadata.originalMemberNames = normalizeNameList(entry.memberNames);
  }
  if (entry.metadata.originalCastSize == null) {
    entry.metadata.originalCastSize = Math.max(1, Math.round(num(entry.castSize, requestedIds.length, 1)));
  }
  if (entry.metadata.originalStyleDemand == null && entry.metadata.styleDemand) {
    entry.metadata.originalStyleDemand = clonePlain(entry.metadata.styleDemand);
  }
}

function writeJobCast(gameState, entry, memberIds, options = {}) {
  if (!entry.metadata || typeof entry.metadata !== 'object') entry.metadata = {};
  const nextIds = uniqueIds(memberIds);
  const currentCastSize = Math.max(1, Math.round(num(entry.castSize, nextIds.length, 1)));
  const nextCastSize = Math.max(
    Math.round(num(options.castSize, currentCastSize)),
    nextIds.length,
    nextIds.length ? 1 : 0
  );
  const requestedNames = nextIds.map((memberId) => resolveMemberName(gameState, memberId)).filter(Boolean);

  entry.requestedMemberIds = [...nextIds];
  entry.availableMemberIds = [...nextIds];
  entry.memberIds = [...nextIds];
  entry.memberNames = requestedNames;
  entry.castSize = nextCastSize;
  entry.blockedMemberIds = normalizeIds(entry.blockedMemberIds).filter((memberId) => nextIds.includes(memberId));
  entry.conflictedMemberIds = normalizeIds(entry.conflictedMemberIds).filter((memberId) => nextIds.includes(memberId));
  entry.metadata.jobCastSource = clean(options.source) || 'manual';
  entry.metadata.styleTrendPolicy = clean(options.policy) || 'manual';
  entry.metadata.lastCastEditedAt = new Date().toISOString();

  if (options.styleDemand === null) {
    delete entry.metadata.styleDemand;
  } else if (options.styleDemand) {
    entry.metadata.styleDemand = clonePlain(options.styleDemand);
  }
}

function formatJobAvailabilityLabel(reason) {
  switch (clean(reason)) {
    case 'injured':
      return '傷病中';
    case 'locked':
      return '暫時鎖定';
    case 'inactive':
      return '未能出席';
    case 'medicalRecovery':
      return '休養中';
    case 'conflict':
      return '撞期';
    case 'missing':
      return '未列入';
    default:
      return clean(reason) || '受阻';
  }
}

function formatJobAvailabilityReasons(reasons = []) {
  const labels = uniqueIds((Array.isArray(reasons) ? reasons : []).map(formatJobAvailabilityLabel));
  return labels.length ? labels.slice(0, 2).join(' / ') : '可上場';
}

function resolveCastNames(gameState, memberIds = [], fallbackCast = []) {
  const resolved = normalizeIds(memberIds)
    .map((memberId) => resolveMemberName(gameState, memberId))
    .filter(Boolean);
  return resolved.length ? resolved : normalizeCast(fallbackCast);
}

function normalizeNameList(value) {
  return (Array.isArray(value) ? value : [value])
    .map((item) => clean(item))
    .filter(Boolean);
}

function resolveMemberName(gameState, memberId) {
  const member = getMember(gameState, memberId);
  return clean(member?.profile?.name_ja || member?.displayName || member?.profile?.nickname || memberId);
}

function clonePlain(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function resolveElement(target, documentRef = globalThis.document) {
  if (target?.replaceChildren) return target;
  if (typeof target === 'string' && documentRef?.querySelector) return documentRef.querySelector(target);
  return null;
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(...values) {
  for (const value of values) {
    if (value === null && values.length === 1) return null;
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return 0;
}

function round1(value) {
  return Math.round(num(value, 0) * 10) / 10;
}

function formatYen(value) {
  const amount = Math.round(num(value, 0));
  return `JPY ${amount.toLocaleString('en-US')}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default {
  JOBS_EXECUTION_PAGE_VERSION,
  ensureJobsExecutionPageStyles,
  createJobsExecutionPage,
};
