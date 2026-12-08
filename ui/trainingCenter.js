import { getMember, listMembers, listStaff, touchGameState } from '../state/gameState.js';
import { getMedicalRecoveryPlan } from '../engine/medicalSupport.js';
import {
  TRAINING_FOCUS,
  TRAINING_INTENSITY,
  buildStaffTaskTrainingPlanMap,
  createFallbackTrainingPlan,
  guessRecoveryCoachId,
  guessTechnicalCoachId,
  isRookieCandidate,
  normalizeFocus,
  normalizeIntensity,
} from '../engine/trainingEngine.js';
import { ensureScheduleState } from '../resolver/scheduleResolver.js';

export const TRAINING_CENTER_VERSION = '0.2.0';
const STYLE_ID = 'akb-training-center-css';
const MANUAL_PLAN_SOURCE = 'ui_training_center';
const REHEARSAL_TASK_SOURCE = 'ui_training_allocator';
const DEFAULT_FILTER = 'all';

const FILTER_OPTIONS = Object.freeze([
  { value: 'all', label: '全部成員' },
  { value: 'selected', label: '已選成員' },
  { value: 'planned', label: '手動計畫' },
  { value: 'fatigued', label: '高疲勞' },
  { value: 'rookies', label: '研究生 / 新人' },
  { value: 'recovery', label: '醫療回復中' },
  { value: 'rehearsal', label: '已掛彩排' },
]);

export function ensureTrainingCenterStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./trainingCenter.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createTrainingCenter(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createTrainingCenter() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureTrainingCenterStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    search: clean(options.initialSearch),
    filter: clean(options.initialFilter) || DEFAULT_FILTER,
    selectedMemberIds: [],
    bulkPlan: {
      intensity: 'normal',
      focus: 'technical',
      coachId: '',
    },
    rehearsalDrafts: {},
    message: '',
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'training-center-root';
  state.root.dataset.uiModule = 'training-center';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('input', onInput);
  state.root.addEventListener('change', onChange);
  render();

  return {
    version: TRAINING_CENTER_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSearch != null) state.search = clean(nextOptions.initialSearch);
      if (nextOptions.initialFilter != null) state.filter = clean(nextOptions.initialFilter) || DEFAULT_FILTER;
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
      state.root.removeEventListener('input', onInput);
      state.root.removeEventListener('change', onChange);
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;

    const action = clean(trigger.dataset.action);
    const memberId = clean(trigger.dataset.memberId);
    const entryId = clean(trigger.dataset.entryId);

    if (action === 'select-visible') {
      const snapshot = buildSnapshot(state.gameState, state);
      state.selectedMemberIds = uniqueStrings(snapshot.members.filter((member) => member.planLocked !== true).map((member) => member.id));
      render();
      return;
    }

    if (action === 'clear-selection') {
      state.selectedMemberIds = [];
      render();
      return;
    }

    if (action === 'apply-bulk-plan') {
      const snapshot = buildSnapshot(state.gameState, state);
      const targetIds = resolveTargetMemberIds(snapshot);
      if (!targetIds.length) {
        announce('目前沒有可套用的成員。請先選人，或者放寬篩選。');
        return;
      }
      const result = applyManualPlanToMembers(targetIds, state.bulkPlan);
      announce(
        `已為 ${result.updatedCount} 位成員套用 ${formatIntensityLabel(state.bulkPlan.intensity)} / ${formatFocusLabel(state.bulkPlan.focus)} 訓練。`,
        {
          reason: 'training-bulk-plan-updated',
          updatedCount: result.updatedCount,
          plan: result.plan,
        }
      );
      return;
    }

    if (action === 'auto-rookies') {
      const snapshot = buildSnapshot(state.gameState, state);
      const targetIds = resolveTargetMemberIds(snapshot, (member) => member.isRookie && member.planLocked !== true);
      if (!targetIds.length) {
        announce('目前沒有可安排新人養成的目標。');
        return;
      }
      const result = applyManualPlanToMembers(targetIds, {
        intensity: 'normal',
        focus: 'technical',
        coachId: guessTechnicalCoachId(state.gameState),
      });
      announce(`已為 ${result.updatedCount} 位新人安排基礎養成。`, {
        reason: 'training-rookie-plan-updated',
        updatedCount: result.updatedCount,
      });
      return;
    }

    if (action === 'auto-recovery') {
      const snapshot = buildSnapshot(state.gameState, state);
      const targetIds = resolveTargetMemberIds(
        snapshot,
        (member) => member.planLocked !== true && !member.recoveryPlan && (member.hiddenFatigue >= 60 || member.stamina <= 35)
      );
      if (!targetIds.length) {
        announce('目前沒有需要由訓練台安排休養的成員。');
        return;
      }
      const result = applyManualPlanToMembers(targetIds, {
        intensity: 'light',
        focus: 'physical',
        coachId: guessRecoveryCoachId(state.gameState),
      });
      announce(`已為 ${result.updatedCount} 位高疲勞成員安排休息調整。`, {
        reason: 'training-auto-recovery-updated',
        updatedCount: result.updatedCount,
      });
      return;
    }

    if (action === 'clear-manual-plans') {
      const snapshot = buildSnapshot(state.gameState, state);
      const targetIds = resolveTargetMemberIds(snapshot);
      if (!targetIds.length) {
        announce('目前沒有可清除的手動訓練計劃。');
        return;
      }
      const clearedCount = clearManualPlans(targetIds);
      announce(
        clearedCount > 0 ? `已清除 ${clearedCount} 位成員的手動訓練計劃。` : '所選成員目前沒有手動訓練計劃。',
        {
          reason: 'training-manual-plan-cleared',
          clearedCount,
        }
      );
      return;
    }

    if (action === 'save-rehearsal-task') {
      if (!entryId) return;
      const result = saveRehearsalTask(entryId);
      if (!result.ok) {
        announce(result.message || '未能保存彩排時段。');
        return;
      }
      announce(`${result.title} 彩排時段已更新。`, {
        reason: 'training-rehearsal-task-saved',
        entryId,
        task: result.task,
      });
      return;
    }

    if (action === 'remove-rehearsal-task') {
      if (!entryId) return;
      const removed = removeRehearsalTask(entryId);
      announce(removed ? '已移除彩排時段。' : '這個場次暫時沒有彩排時段。', {
        reason: 'training-rehearsal-task-removed',
        entryId,
      });
      return;
    }

    if (action === 'open-live') {
      if (!entryId) return;
      state.callbacks.onNavigate?.('live', {
        tab: 'live',
        selectedEventId: entryId,
      });
      return;
    }

    if (action === 'open-medical') {
      const member = getMember(state.gameState, memberId);
      state.callbacks.onNavigate?.('medical', {
        tab: 'medical',
        search: clean(member?.displayName || member?.profile?.name_ja || memberId),
        filter: getMedicalRecoveryPlan(member) ? 'planned' : 'redline',
      });
      return;
    }
  }

  function onInput(event) {
    const targetRef = event.target;
    if (!targetRef) return;
    if (targetRef.name === 'trainingSearch') {
      state.search = clean(targetRef.value);
      render();
    }
  }

  function onChange(event) {
    const targetRef = event.target;
    if (!targetRef) return;

    if (targetRef.name === 'trainingFilter') {
      state.filter = clean(targetRef.value) || DEFAULT_FILTER;
      render();
      return;
    }
    if (targetRef.name === 'bulkIntensity') {
      state.bulkPlan.intensity = normalizeIntensity(targetRef.value);
      return;
    }
    if (targetRef.name === 'bulkFocus') {
      state.bulkPlan.focus = normalizeFocus(targetRef.value);
      return;
    }
    if (targetRef.name === 'bulkCoachId') {
      state.bulkPlan.coachId = clean(targetRef.value);
      return;
    }

    const memberId = clean(targetRef.dataset.memberId);
    if (memberId && targetRef.dataset.field === 'selected') {
      const nextIds = new Set(state.selectedMemberIds);
      if (targetRef.checked) nextIds.add(memberId);
      else nextIds.delete(memberId);
      state.selectedMemberIds = [...nextIds];
      render();
      return;
    }

    const entryId = clean(targetRef.dataset.entryId);
    const rehearsalField = clean(targetRef.dataset.rehearsalField);
    if (entryId && rehearsalField) {
      const current = state.rehearsalDrafts[entryId] ?? {};
      state.rehearsalDrafts[entryId] = {
        ...current,
        [rehearsalField]: rehearsalField === 'coachId'
          ? clean(targetRef.value)
          : rehearsalField === 'focus'
            ? normalizeFocus(targetRef.value)
            : normalizeIntensity(targetRef.value),
      };
      return;
    }
  }

  function resolveTargetMemberIds(snapshot, predicate = null) {
    const selected = uniqueStrings(state.selectedMemberIds);
    const visibleIds = snapshot.members
      .filter((member) => predicate ? predicate(member) : member.planLocked !== true)
      .map((member) => member.id);
    if (selected.length > 0) {
      return visibleIds.filter((memberId) => selected.includes(memberId));
    }
    return visibleIds;
  }

  function applyManualPlanToMembers(memberIds, plan) {
    let updatedCount = 0;
    uniqueStrings(memberIds).forEach((memberId) => {
      const member = getMember(state.gameState, memberId);
      if (!member || getMedicalRecoveryPlan(member)) return;
      ensureMemberQueues(member);
      member.queues.scheduledTraining = [{
        id: `training_${memberId}_${num(state.gameState?.meta?.tick, 0)}`,
        active: true,
        intensity: normalizeIntensity(plan.intensity),
        focus: normalizeFocus(plan.focus),
        coachId: clean(plan.coachId) || null,
        source: MANUAL_PLAN_SOURCE,
        plannedAtTick: num(state.gameState?.meta?.tick, 0),
        plannedAtDate: clean(state.gameState?.meta?.date),
        metadata: {
          manual: true,
        },
      }];
      updatedCount += 1;
    });
    return {
      updatedCount,
      plan: {
        intensity: normalizeIntensity(plan.intensity),
        focus: normalizeFocus(plan.focus),
        coachId: clean(plan.coachId) || null,
      },
    };
  }

  function clearManualPlans(memberIds) {
    let clearedCount = 0;
    uniqueStrings(memberIds).forEach((memberId) => {
      const member = getMember(state.gameState, memberId);
      if (!member?.queues) return;
      const nextQueue = (Array.isArray(member.queues.scheduledTraining) ? member.queues.scheduledTraining : [])
        .filter((item) => item?.source !== MANUAL_PLAN_SOURCE);
      if (nextQueue.length === member.queues.scheduledTraining.length) return;
      member.queues.scheduledTraining = nextQueue;
      clearedCount += 1;
    });
    return clearedCount;
  }

  function saveRehearsalTask(entryId) {
    if (!state.gameState) return { ok: false, message: '未載入營運資料。' };
    ensureScheduleState(state.gameState);
    const entry = findLiveEntry(state.gameState, entryId);
    if (!entry) return { ok: false, message: '找不到對應公演排程。' };

    const draft = resolveRehearsalDraft(state.gameState, entry, state.rehearsalDrafts[entryId]);
    const memberIds = uniqueStrings(entry.memberIds ?? entry.availableMemberIds);
    if (!memberIds.length) {
      return { ok: false, message: '這個公演目前沒有可彩排的上陣成員。' };
    }

    const task = {
      id: `rehearsal_${entryId}`,
      active: true,
      role: 'rehearsal',
      taskType: 'rehearsal',
      source: REHEARSAL_TASK_SOURCE,
      title: `彩排：${clean(entry.title) || '未命名公演'}`,
      linkedEntryId: entry.id,
      memberIds,
      intensity: normalizeIntensity(draft.intensity),
      focus: normalizeFocus(draft.focus),
      coachId: clean(draft.coachId) || guessTechnicalCoachId(state.gameState) || null,
      dateKey: clean(entry.dateKey),
      priority: resolveRehearsalPriority(entry),
      plannedAtTick: num(state.gameState?.meta?.tick, 0),
      plannedAtDate: clean(state.gameState?.meta?.date),
      metadata: {
        taskType: 'rehearsal',
        linkedEntryId: entry.id,
        linkedEntryTitle: clean(entry.title),
        linkedEntrySubtype: clean(entry.subtype),
        linkedEntryDateKey: clean(entry.dateKey),
        memberIds,
      },
    };

    const tasks = state.gameState.schedules.staffTasks;
    const index = tasks.findIndex((item) => clean(item?.linkedEntryId) === entryId && clean(item?.taskType || item?.metadata?.taskType) === 'rehearsal');
    if (index >= 0) tasks[index] = task;
    else tasks.push(task);

    return { ok: true, title: clean(entry.title) || 'Live', task };
  }

  function removeRehearsalTask(entryId) {
    if (!state.gameState) return false;
    ensureScheduleState(state.gameState);
    const tasks = state.gameState.schedules.staffTasks;
    const nextTasks = tasks.filter((item) => !(clean(item?.linkedEntryId) === entryId && clean(item?.taskType || item?.metadata?.taskType) === 'rehearsal'));
    if (nextTasks.length === tasks.length) return false;
    state.gameState.schedules.staffTasks = nextTasks;
    return true;
  }

  function finalizeMutation(detail = {}) {
    touchGameState(state.gameState);
    state.callbacks.onStateMutated?.(state.gameState, detail);
    render();
  }

  function announce(message, detail = {}) {
    state.message = clean(message);
    finalizeMutation({
      reason: 'training-center-message',
      message: state.message,
      ...detail,
    });
  }

  function render() {
    const snapshot = buildSnapshot(state.gameState, state);

    state.root.innerHTML = `
      <div class="training-center">
        <section class="training-center__hero apple-glass-3d hover-glow">
          <div>
            <span class="training-center__eyebrow">練習室 / 彩排安排</span>
            <h2>練習與彩排安排</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="training-center__hero-grid">
            ${renderStat('手動計畫', String(snapshot.summary.manualPlanCount))}
            ${renderStat('醫療回復', String(snapshot.summary.recoveryCount))}
            ${renderStat('彩排', String(snapshot.summary.rehearsalTaskCount))}
            ${renderStat('場地容量', `${snapshot.summary.roomUsage}`)}
          </div>
        </section>

        <section class="training-center__toolbar apple-glass-3d">
          <div class="training-center__toolbar-grid">
            <label class="training-center__field">
              <span>搜尋</span>
              <input class="training-center__input" name="trainingSearch" value="${escapeHtml(state.search)}" placeholder="成員名 / 標籤 / 期數" />
            </label>
            <label class="training-center__field">
              <span>篩選</span>
              <select class="training-center__select" name="trainingFilter">
                ${FILTER_OPTIONS.map((option) => `<option value="${escapeHtml(option.value)}"${state.filter === option.value ? ' selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}
              </select>
            </label>
          </div>

          <div class="training-center__allocator">
            <div class="training-center__section-head">
              <div>
                <h3>批量安排</h3>
                <p>先選成員，再一次過套用計劃。沒有選人時，會對目前可見名單生效。</p>
              </div>
              <div class="training-center__selection-chip">
                <strong>${escapeHtml(String(snapshot.summary.selectedCount))}</strong>
                <span>已選成員</span>
              </div>
            </div>

            <div class="training-center__plan-grid">
              <label class="training-center__field">
                <span>強度</span>
                <select class="training-center__select" name="bulkIntensity">
                  ${Object.keys(TRAINING_INTENSITY).map((key) => `<option value="${escapeHtml(key)}"${state.bulkPlan.intensity === key ? ' selected' : ''}>${escapeHtml(formatIntensityLabel(key))}</option>`).join('')}
                </select>
              </label>
              <label class="training-center__field">
                <span>重點</span>
                <select class="training-center__select" name="bulkFocus">
                  ${Object.keys(TRAINING_FOCUS).map((key) => `<option value="${escapeHtml(key)}"${state.bulkPlan.focus === key ? ' selected' : ''}>${escapeHtml(formatFocusLabel(key))}</option>`).join('')}
                </select>
              </label>
              <label class="training-center__field">
                <span>教練</span>
                <select class="training-center__select" name="bulkCoachId">
                  <option value="">自動分配</option>
                  ${snapshot.coaches.map((coach) => `<option value="${escapeHtml(coach.id)}"${state.bulkPlan.coachId === coach.id ? ' selected' : ''}>${escapeHtml(coach.label)}</option>`).join('')}
                </select>
              </label>
            </div>

            <div class="training-center__actions">
              <button type="button" class="training-center__button" data-action="apply-bulk-plan">套用到所選成員</button>
              <button type="button" class="training-center__button" data-action="auto-rookies">新人養成</button>
              <button type="button" class="training-center__button" data-action="auto-recovery">高疲勞休息調整</button>
              <button type="button" class="training-center__button" data-tone="secondary" data-action="clear-manual-plans">清除手動計畫</button>
              <button type="button" class="training-center__button" data-tone="secondary" data-action="select-visible">全選目前列表</button>
              <button type="button" class="training-center__button" data-tone="secondary" data-action="clear-selection">清空選擇</button>
            </div>
          </div>

          <p class="training-center__note">${escapeHtml(snapshot.note)}</p>
        </section>

        <section class="training-center__rehearsal-board apple-glass-3d">
          <div class="training-center__section-head">
            <div>
              <h3>公演彩排板</h3>
              <p>這裡會把本週公演轉成彩排時段，並在訓練階段生效。</p>
            </div>
            <div class="training-center__selection-chip ${snapshot.summary.roomOverbooked ? 'is-alert' : ''}">
              <strong>${escapeHtml(snapshot.summary.roomUsage)}</strong>
              <span>${snapshot.summary.roomOverbooked ? '場地超載' : '彩排室'}</span>
            </div>
          </div>

          <div class="training-center__rehearsal-grid">
            ${snapshot.rehearsalEntries.length
              ? snapshot.rehearsalEntries.map((entry) => renderRehearsalCard(entry, snapshot.coaches)).join('')
              : renderEmpty('本週未有公演彩排對象', '當前 7 日視窗內未有公演排程，或者仍未接受進入行事曆。')}
          </div>
        </section>

        <section class="training-center__cards">
          ${snapshot.members.length
            ? snapshot.members.map((member) => renderMemberCard(member)).join('')
            : renderEmpty('目前沒有符合條件的成員', '試著清空篩選，或者先由調度台或醫療台補足本週人力。')}
        </section>
      </div>
    `;
  }
}

function buildSnapshot(gameState, state) {
  if (!gameState) {
    return createEmptySnapshot(state);
  }

  ensureScheduleState(gameState);
  const referenceDate = normalizeDateKey(gameState?.meta?.date) || new Date().toISOString().slice(0, 10);
  const weekEnd = addDaysToDateKey(referenceDate, 6);
  const staffTaskPlanMap = buildStaffTaskTrainingPlanMap(gameState, { referenceDate });
  const rehearsalTasks = listWeeklyRehearsalTasks(gameState, referenceDate, weekEnd);
  const rehearsalTaskByEntryId = new Map(rehearsalTasks.map((task) => [clean(task.linkedEntryId), task]));
  const coaches = listStaff(gameState).map((staff) => ({
    id: clean(staff.id),
    label: clean(staff.profile?.name || staff.name || staff.id || '教練'),
  }));
  const members = listMembers(gameState)
    .map((member) => normalizeMemberSnapshot(member, gameState, staffTaskPlanMap, rehearsalTasks, state.selectedMemberIds))
    .filter((member) => matchesSearch(member, state.search))
    .filter((member) => matchesFilter(member, state.filter))
    .sort(compareMemberSnapshots);

  const roomLevel = Math.max(1, Math.round(num(gameState?.facilities?.rehearsalRoom, 1)));
  const manualPlanCount = listMembers(gameState).filter((member) => hasManualTrainingPlan(member)).length;
  const recoveryCount = listMembers(gameState).filter((member) => Boolean(getMedicalRecoveryPlan(member))).length;
  const rehearsalEntries = listWeeklyLiveEntries(gameState, referenceDate, weekEnd).map((entry) =>
    normalizeRehearsalEntry(gameState, entry, rehearsalTaskByEntryId.get(clean(entry.id)), state.rehearsalDrafts[clean(entry.id)])
  );
  const lastTraining = readLatestTrainingStats(gameState);
  const roomOverbooked = rehearsalTasks.length > roomLevel;
  const selectedCount = uniqueStrings(state.selectedMemberIds).length;
  const heroCopy = rehearsalEntries.length
    ? `本週有 ${rehearsalEntries.length} 場公演候選彩排。手動訓練與彩排時段都會在下一次訓練階段生效。`
    : '目前沒有公演彩排候選，但你仍然可以先為成員排個人訓練計劃，等待下一次週結算生效。';

  return {
    heroCopy,
    note: clean(state.message) || `上一輪訓練結算：計畫 ${num(lastTraining.plannedSessions, 0)} / 彩排 ${num(lastTraining.rehearsalSessions, 0)} / 休息 ${num(lastTraining.recoverySessions, 0)} / 受傷 ${num(lastTraining.injuryTriggered, 0)}。`,
    coaches,
    members,
    rehearsalEntries,
    summary: {
      manualPlanCount,
      recoveryCount,
      rehearsalTaskCount: rehearsalTasks.length,
      selectedCount,
      roomLevel,
      roomUsage: `${rehearsalTasks.length}/${roomLevel}`,
      roomOverbooked,
    },
  };
}

function normalizeMemberSnapshot(member, gameState, staffTaskPlanMap, rehearsalTasks, selectedMemberIds) {
  const manualPlan = extractManualTrainingPlan(member);
  const recoveryPlan = getMedicalRecoveryPlan(member);
  const staffTaskPlan = recoveryPlan ? null : staffTaskPlanMap.get(clean(member.id)) ?? null;
  const fallbackPlan = !manualPlan && !recoveryPlan && !staffTaskPlan ? createFallbackTrainingPlan(member, gameState) : null;
  const effectivePlan = manualPlan || recoveryPlan || staffTaskPlan || fallbackPlan;
  const rehearsalTitles = rehearsalTasks
    .filter((task) => normalizeIdArray(task.memberIds).includes(clean(member.id)))
    .map((task) => clean(task.metadata?.linkedEntryTitle || task.title))
    .filter(Boolean);

  const stamina = round0(num(member?.status?.stamina, 100));
  const hiddenFatigue = round0(num(member?.status?.hiddenFatigue, 0));
  const injuryDays = round0(num(member?.status?.injuryDays, 0));
  const fatigue = round0(num(member?.status?.fatigue, 0));
  const currentCondition = clean(member?.status?.currentCondition) || resolveConditionLabel({ stamina, hiddenFatigue, injuryDays });
  const selected = uniqueStrings(selectedMemberIds).includes(clean(member.id));

  return {
    id: clean(member.id),
    name: clean(member.displayName || member.profile?.name_ja || member.id),
    generation: clean(member.profile?.generation || member.profile?.generationGroup),
    currentAbility: resolveAbility(member, ['current_ability', 'currentAbility', 'CA']),
    potentialAbility: resolveAbility(member, ['potential_ability', 'potentialAbility', 'PA']),
    stamina,
    morale: round0(num(member?.status?.morale, 80)),
    fatigue,
    hiddenFatigue,
    injuryDays,
    selected,
    planLocked: Boolean(recoveryPlan),
    manualPlan,
    recoveryPlan,
    staffTaskPlan,
    fallbackPlan,
    effectivePlan,
    effectiveSourceLabel: resolvePlanSourceLabel(manualPlan, recoveryPlan, staffTaskPlan, fallbackPlan),
    recommendationLabel: fallbackPlan ? `${formatIntensityLabel(fallbackPlan.intensity)} / ${formatFocusLabel(fallbackPlan.focus)}` : '由現有計畫覆蓋',
    isRookie: isRookieCandidate(member),
    currentCondition,
    rehearsalTitles,
    hasRehearsal: rehearsalTitles.length > 0,
    riskTone: injuryDays > 0 || hiddenFatigue >= 65 || stamina <= 35 ? 'risk' : 'stable',
    tags: buildMemberTags({
      member,
      manualPlan,
      recoveryPlan,
      staffTaskPlan,
      rehearsalTitles,
      stamina,
      hiddenFatigue,
      injuryDays,
    }),
  };
}

function normalizeRehearsalEntry(gameState, entry, existingTask, draftOverride) {
  const draft = resolveRehearsalDraft(gameState, entry, draftOverride, existingTask);
  return {
    id: clean(entry.id),
    title: clean(entry.title) || '未命名公演',
    dateKey: clean(entry.dateKey),
    timeLabel: formatTimeLabel(entry.startsAt),
    venue: clean(entry.venue) || '待定場地',
    subtypeLabel: formatSubtypeLabel(clean(entry.subtype)),
    castCount: normalizeIdArray(entry.memberIds).length,
    blockedCount: arrayLength(entry.blockedMemberIds),
    conflictCount: arrayLength(entry.conflictedMemberIds),
    resolutionStatus: clean(entry.resolutionStatus) || 'ready',
    existingTask,
    draft,
    note: existingTask
      ? `現有彩排：${formatIntensityLabel(existingTask.intensity)} / ${formatFocusLabel(existingTask.focus)}`
      : '未建立彩排時段',
  };
}

function renderRehearsalCard(entry, coaches) {
  return `
    <article class="training-center__rehearsal-card ${entry.existingTask ? 'is-active' : ''}">
      <div class="training-center__section-head">
        <div>
          <h4>${escapeHtml(entry.title)}</h4>
          <p>${escapeHtml(entry.subtypeLabel)} / ${escapeHtml(entry.dateKey)} ${escapeHtml(entry.timeLabel)} / ${escapeHtml(entry.venue)}</p>
        </div>
        <div class="training-center__pill-row">
          <span class="training-center__pill">${escapeHtml(String(entry.castCount))} 人</span>
          ${entry.blockedCount > 0 ? `<span class="training-center__pill is-alert">${escapeHtml(String(entry.blockedCount))} 待處理</span>` : ''}
          ${entry.conflictCount > 0 ? `<span class="training-center__pill is-alert">${escapeHtml(String(entry.conflictCount))} 撞期</span>` : ''}
        </div>
      </div>

      <div class="training-center__plan-grid">
        <label class="training-center__field">
          <span>強度</span>
          <select class="training-center__select" data-entry-id="${escapeHtml(entry.id)}" data-rehearsal-field="intensity">
            ${Object.keys(TRAINING_INTENSITY).map((key) => `<option value="${escapeHtml(key)}"${entry.draft.intensity === key ? ' selected' : ''}>${escapeHtml(formatIntensityLabel(key))}</option>`).join('')}
          </select>
        </label>
        <label class="training-center__field">
          <span>重點</span>
          <select class="training-center__select" data-entry-id="${escapeHtml(entry.id)}" data-rehearsal-field="focus">
            ${Object.keys(TRAINING_FOCUS).map((key) => `<option value="${escapeHtml(key)}"${entry.draft.focus === key ? ' selected' : ''}>${escapeHtml(formatFocusLabel(key))}</option>`).join('')}
          </select>
        </label>
        <label class="training-center__field">
          <span>教練</span>
          <select class="training-center__select" data-entry-id="${escapeHtml(entry.id)}" data-rehearsal-field="coachId">
            <option value="">自動分配</option>
            ${coaches.map((coach) => `<option value="${escapeHtml(coach.id)}"${entry.draft.coachId === coach.id ? ' selected' : ''}>${escapeHtml(coach.label)}</option>`).join('')}
          </select>
        </label>
      </div>

      <p class="training-center__card-note">${escapeHtml(entry.note)}</p>

      <div class="training-center__actions">
        <button type="button" class="training-center__button" data-action="save-rehearsal-task" data-entry-id="${escapeHtml(entry.id)}">${entry.existingTask ? '更新彩排' : '建立彩排'}</button>
        <button type="button" class="training-center__button" data-tone="secondary" data-action="open-live" data-entry-id="${escapeHtml(entry.id)}">打開公演板</button>
        ${entry.existingTask ? `<button type="button" class="training-center__button" data-tone="secondary" data-action="remove-rehearsal-task" data-entry-id="${escapeHtml(entry.id)}">移除時段</button>` : ''}
      </div>
    </article>
  `;
}

function renderMemberCard(member) {
  return `
    <article class="training-center__member-card ${member.riskTone === 'risk' ? 'is-risk' : ''} ${member.selected ? 'is-selected' : ''}">
      <div class="training-center__member-top">
        <div>
          <h3>${escapeHtml(member.name)}</h3>
          <p>${escapeHtml(member.generation || '未定期數')} / 現能力 ${escapeHtml(String(member.currentAbility))} / 潛力 ${escapeHtml(String(member.potentialAbility))}</p>
        </div>
        <label class="training-center__toggle">
          <input type="checkbox" data-member-id="${escapeHtml(member.id)}" data-field="selected"${member.selected ? ' checked' : ''}${member.planLocked ? ' disabled' : ''} />
          <span>${member.planLocked ? '由醫療管理' : '加入選擇'}</span>
        </label>
      </div>

      <div class="training-center__pill-row">
        ${member.tags.map((tag) => `<span class="training-center__pill">${escapeHtml(tag)}</span>`).join('')}
      </div>

      <div class="training-center__mini-grid">
        ${renderStat('體力', String(member.stamina))}
        ${renderStat('疲勞', String(member.hiddenFatigue))}
        ${renderStat('傷病', String(member.injuryDays))}
        ${renderStat('士氣', String(member.morale))}
      </div>

      <div class="training-center__copy-grid">
        <p><strong>目前:</strong> ${escapeHtml(member.effectiveSourceLabel)}</p>
        <p><strong>建議:</strong> ${escapeHtml(member.recommendationLabel)}</p>
        <p><strong>狀態:</strong> ${escapeHtml(member.currentCondition)}</p>
        <p><strong>彩排：</strong> ${escapeHtml(member.rehearsalTitles[0] || '未掛彩排')}</p>
      </div>

      ${member.planLocked || member.injuryDays > 0 || member.hiddenFatigue >= 70 ? `
        <div class="training-center__actions">
          <button type="button" class="training-center__button" data-tone="secondary" data-action="open-medical" data-member-id="${escapeHtml(member.id)}">打開保健室</button>
        </div>
      ` : ''}
    </article>
  `;
}

function renderStat(label, value) {
  return `<div class="training-center__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderEmpty(title, note) {
  return `<div class="training-center__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>`;
}

function createEmptySnapshot(state) {
  return {
    heroCopy: '尚未載入營運資料，暫時未能建立訓練排班台。',
    note: clean(state.message) || '請先載入營運資料。',
    coaches: [],
    members: [],
    rehearsalEntries: [],
    summary: {
      manualPlanCount: 0,
      recoveryCount: 0,
      rehearsalTaskCount: 0,
      selectedCount: uniqueStrings(state.selectedMemberIds).length,
      roomLevel: 1,
      roomUsage: '0/1',
      roomOverbooked: false,
    },
  };
}

function listWeeklyLiveEntries(gameState, referenceDate, weekEnd) {
  const source = Array.isArray(gameState?.schedules?.upcomingLives) && gameState.schedules.upcomingLives.length
    ? gameState.schedules.upcomingLives
    : Array.isArray(gameState?.schedules?.calendar)
      ? gameState.schedules.calendar.filter((entry) => clean(entry?.kind) === 'live')
      : [];

  return source
    .filter((entry) => isDateInRange(clean(entry?.dateKey), referenceDate, weekEnd))
    .filter((entry) => clean(entry?.status) !== 'completed' && clean(entry?.status) !== 'cancelled')
    .sort((left, right) =>
      clean(left?.dateKey).localeCompare(clean(right?.dateKey)) ||
      clean(left?.startsAt).localeCompare(clean(right?.startsAt)) ||
      clean(left?.title).localeCompare(clean(right?.title))
    );
}

function listWeeklyRehearsalTasks(gameState, referenceDate, weekEnd) {
  ensureScheduleState(gameState);
  return (Array.isArray(gameState?.schedules?.staffTasks) ? gameState.schedules.staffTasks : [])
    .filter((task) => task?.active !== false)
    .filter((task) => clean(task?.taskType || task?.metadata?.taskType) === 'rehearsal' || clean(task?.role) === 'rehearsal')
    .filter((task) => {
      const dateKey = normalizeDateKey(task?.dateKey ?? task?.plannedDate ?? task?.metadata?.linkedEntryDateKey);
      return !dateKey || isDateInRange(dateKey, referenceDate, weekEnd);
    });
}

function resolveRehearsalDraft(gameState, entry, override = null, existingTask = null) {
  const defaultPreset = buildDefaultRehearsalPreset(gameState, entry);
  return {
    intensity: normalizeIntensity(override?.intensity ?? existingTask?.intensity ?? defaultPreset.intensity),
    focus: normalizeFocus(override?.focus ?? existingTask?.focus ?? defaultPreset.focus),
    coachId: clean(override?.coachId ?? existingTask?.coachId ?? defaultPreset.coachId),
  };
}

function buildDefaultRehearsalPreset(gameState, entry) {
  const subtype = clean(entry?.subtype);
  const blockedCount = arrayLength(entry?.blockedMemberIds) + arrayLength(entry?.conflictedMemberIds);
  const intensity = subtype === 'concert' || blockedCount > 0 ? 'hard' : subtype === 'theater' ? 'normal' : 'normal';
  const focus = subtype === 'handshake' ? 'social' : subtype === 'fanEvent' ? 'mental' : 'technical';
  return {
    intensity,
    focus,
    coachId: guessTechnicalCoachId(gameState) || '',
  };
}

function findLiveEntry(gameState, entryId) {
  const source = Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [];
  return source.find((entry) => clean(entry?.id) === clean(entryId) && clean(entry?.kind) === 'live') ?? null;
}

function hasManualTrainingPlan(member) {
  return Boolean(extractManualTrainingPlan(member));
}

function extractManualTrainingPlan(member = {}) {
  const queue = Array.isArray(member?.queues?.scheduledTraining) ? member.queues.scheduledTraining : [];
  const active = queue.find((item) => item && item.active !== false && clean(item.source) === MANUAL_PLAN_SOURCE);
  if (!active) return null;
  return {
    intensity: normalizeIntensity(active.intensity),
    focus: normalizeFocus(active.focus),
    coachId: clean(active.coachId),
    source: MANUAL_PLAN_SOURCE,
  };
}

function resolvePlanSourceLabel(manualPlan, recoveryPlan, staffTaskPlan, fallbackPlan) {
  if (recoveryPlan) {
    return `醫療回復 / ${formatIntensityLabel(recoveryPlan.intensity)} / ${formatFocusLabel(recoveryPlan.focus)}`;
  }
  if (manualPlan) {
    return `手動計畫 / ${formatIntensityLabel(manualPlan.intensity)} / ${formatFocusLabel(manualPlan.focus)}`;
  }
  if (staffTaskPlan) {
    return `彩排 / ${formatIntensityLabel(staffTaskPlan.intensity)} / ${formatFocusLabel(staffTaskPlan.focus)}`;
  }
  if (fallbackPlan) {
    return `自動策略 / ${formatIntensityLabel(fallbackPlan.intensity)} / ${formatFocusLabel(fallbackPlan.focus)}`;
  }
  return '未安排';
}

function buildMemberTags({ member, manualPlan, recoveryPlan, staffTaskPlan, rehearsalTitles, stamina, hiddenFatigue, injuryDays }) {
  const tags = [];
  if (isRookieCandidate(member)) tags.push('新人');
  if (manualPlan) tags.push('手動');
  if (recoveryPlan) tags.push('醫療回復');
  if (staffTaskPlan) tags.push('彩排');
  if (rehearsalTitles.length > 0) tags.push(`排練 ${rehearsalTitles.length}`);
  if (injuryDays > 0) tags.push('傷病中');
  if (stamina <= 35) tags.push('低體力');
  if (hiddenFatigue >= 60) tags.push('高疲勞');
  return tags;
}

function matchesSearch(member, search) {
  if (!search) return true;
  const needle = search.toLowerCase();
  const haystack = [
    member.name,
    member.generation,
    member.effectiveSourceLabel,
    member.recommendationLabel,
    member.currentCondition,
    ...member.tags,
    ...member.rehearsalTitles,
  ].join(' ').toLowerCase();
  return haystack.includes(needle);
}

function matchesFilter(member, filter) {
  switch (filter) {
    case 'selected':
      return member.selected;
    case 'planned':
      return Boolean(member.manualPlan);
    case 'fatigued':
      return member.hiddenFatigue >= 60 || member.stamina <= 35;
    case 'rookies':
      return member.isRookie;
    case 'recovery':
      return Boolean(member.recoveryPlan);
    case 'rehearsal':
      return member.hasRehearsal;
    default:
      return true;
  }
}

function compareMemberSnapshots(left, right) {
  return Number(right.selected) - Number(left.selected) ||
    Number(right.planLocked) - Number(left.planLocked) ||
    (right.hiddenFatigue + right.injuryDays * 8) - (left.hiddenFatigue + left.injuryDays * 8) ||
    left.name.localeCompare(right.name, 'zh-HK');
}

function readLatestTrainingStats(gameState) {
  const logs = Array.isArray(gameState?.records?.tickLogs) ? gameState.records.tickLogs : [];
  const latest = logs.length ? logs[logs.length - 1] : null;
  return latest?.phaseReports?.find((report) => clean(report?.phase) === 'training')?.stats ?? {};
}

function resolveRehearsalPriority(entry = {}) {
  return Math.max(50, round0(num(entry?.priority, 50) + arrayLength(entry?.blockedMemberIds) * 6 + arrayLength(entry?.conflictedMemberIds) * 4));
}

function resolveAbility(member, keys) {
  const attrs = member?.attributes || {};
  for (const key of keys) {
    if (Number.isFinite(Number(attrs[key]))) {
      const value = Number(attrs[key]);
      return value > 20 ? round1(value / 5) : round1(value);
    }
  }
  return 0;
}

function resolveConditionLabel({ stamina, hiddenFatigue, injuryDays }) {
  if (injuryDays > 0) return 'injured';
  if (stamina <= 22) return 'exhausted';
  if (hiddenFatigue >= 60) return 'heavy';
  return 'fit';
}

function formatIntensityLabel(value) {
  const key = clean(value).toLowerCase();
  if (key === 'light') return '輕';
  if (key === 'normal') return '標準';
  if (key === 'hard') return '高';
  if (key === 'brutal') return '極限';
  return key || '標準';
}

function formatFocusLabel(value) {
  const key = clean(value).toLowerCase();
  if (key === 'technical') return '技術';
  if (key === 'mental') return '心理';
  if (key === 'social') return '社交';
  if (key === 'physical') return '體能';
  return key || '技術';
}

function formatSubtypeLabel(value) {
  const key = clean(value);
  if (key === 'theater') return 'Theater';
  if (key === 'concert') return 'Concert';
  if (key === 'fanEvent') return 'Fan Event';
  if (key === 'handshake') return 'Handshake';
  return key || '公演';
}

function formatTimeLabel(value) {
  const match = clean(value).match(/T(\d{2}:\d{2})/);
  return match ? match[1] : '未定';
}

function normalizeIdArray(values = []) {
  return uniqueStrings(Array.isArray(values) ? values : [values]);
}

function ensureMemberQueues(member) {
  if (!member.queues || typeof member.queues !== 'object') member.queues = {};
  if (!Array.isArray(member.queues.scheduledTraining)) member.queues.scheduledTraining = [];
  return member.queues;
}

function isDateInRange(dateKey, startDate, endDate) {
  const normalized = normalizeDateKey(dateKey);
  if (!normalized) return false;
  return (!startDate || normalized >= startDate) && (!endDate || normalized <= endDate);
}

function normalizeDateKey(value) {
  const raw = clean(value);
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (/^\d{8}$/.test(raw)) return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) return raw.slice(0, 10);
  return '';
}

function addDaysToDateKey(dateKey, days) {
  if (!dateKey) return '';
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Math.round(num(days, 0)));
  return date.toISOString().slice(0, 10);
}

function resolveElement(target, documentRef = globalThis.document) {
  if (target?.replaceChildren) return target;
  if (typeof target === 'string' && documentRef?.querySelector) return documentRef.querySelector(target);
  return null;
}

function clean(value) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';
}

function num(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function round0(value) {
  return Math.round(num(value, 0));
}

function round1(value) {
  return Math.round(num(value, 0) * 10) / 10;
}

function arrayLength(value) {
  return Array.isArray(value) ? value.length : 0;
}

function uniqueStrings(values = []) {
  return [...new Set((Array.isArray(values) ? values : [values]).map((value) => clean(value)).filter(Boolean))];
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
  TRAINING_CENTER_VERSION,
  ensureTrainingCenterStyles,
  createTrainingCenter,
};
