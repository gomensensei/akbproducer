import {
  applyDeepTissueTherapy,
  buildMedicalCenterOverview,
  listMedicalRoster,
  placeMemberOnHiatus,
  releaseMemberFromHiatus,
  scheduleRecoveryPlan,
  stabilizeRedlineMembers,
} from '../engine/medicalCenterEngine.js';

export const MEDICAL_CENTER_VERSION = '0.1.0';
const STYLE_ID = 'akb-medical-center-css';

export function ensureMedicalCenterStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./medicalCenter.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createMedicalCenter(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createMedicalCenter() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureMedicalCenterStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    search: clean(options.initialSearch),
    filter: clean(options.initialFilter) || 'redline',
    message: '',
    callbacks: {
      onStateMutated: options.onStateMutated,
    },
  };

  state.root.className = 'medical-center-root';
  state.root.dataset.uiModule = 'medical-center';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('input', onInput);
  state.root.addEventListener('change', onChange);
  render();

  return {
    version: MEDICAL_CENTER_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSearch != null) state.search = clean(nextOptions.initialSearch);
      if (nextOptions.initialFilter != null) state.filter = clean(nextOptions.initialFilter) || 'redline';
      if (nextOptions.message != null) state.message = clean(nextOptions.message);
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
    if (!trigger || !state.root.contains(trigger) || !state.gameState) return;

    const action = clean(trigger.dataset.action);
    const memberId = clean(trigger.dataset.memberId);

    if (action === 'stabilize-redline') {
      const result = stabilizeRedlineMembers(state.gameState);
      announce(`已穩住 ${result.targetedCount} 名紅線成員，當中 ${result.hiatusCount} 人切入休養，${result.recoveryCount} 人轉入回復課表。`);
      return;
    }

    if (!memberId) return;

    if (action === 'therapy') {
      const result = applyDeepTissueTherapy(state.gameState, memberId);
      if (!result.ok) {
        const shortfall = Math.max(0, num(result.requiredFunds, 0) - num(result.availableFunds, 0));
        announce(`資金不足，未能安排深層物理治療。仍差 ${formatCurrency(shortfall)}。`, false);
        return;
      }
      announce(`${resolveMemberName(state.gameState, memberId)} 已完成深層物理治療，資金變動 ${formatSignedCurrency(result.fundsDelta)}。`);
      return;
    }

    if (action === 'recovery-plan') {
      scheduleRecoveryPlan(state.gameState, memberId);
      announce(`${resolveMemberName(state.gameState, memberId)} 已排入回復訓練。`);
      return;
    }

    if (action === 'hiatus-on') {
      placeMemberOnHiatus(state.gameState, memberId);
      announce(`${resolveMemberName(state.gameState, memberId)} 已切入休養封盤。`);
      return;
    }

    if (action === 'hiatus-off') {
      releaseMemberFromHiatus(state.gameState, memberId);
      announce(`${resolveMemberName(state.gameState, memberId)} 已解除休養，重新回到可調度名單。`);
    }
  }

  function onInput(event) {
    const targetRef = event.target;
    if (!targetRef) return;
    if (targetRef.name === 'medicalSearch') {
      state.search = clean(targetRef.value);
      render();
    }
  }

  function onChange(event) {
    const targetRef = event.target;
    if (!targetRef) return;
    if (targetRef.name === 'medicalFilter') {
      state.filter = clean(targetRef.value) || 'redline';
      render();
    }
  }

  function announce(message, rerender = true) {
    state.message = clean(message);
    state.callbacks.onStateMutated?.(state.gameState, {
      reason: 'medical-center-mutated',
      message: state.message,
    });
    if (rerender) render();
  }

  function render() {
    const snap = buildSnapshot(state.gameState, state.search, state.filter, state.message);
    state.root.innerHTML = `
      <div class="medical-center">
        <section class="medical-center__hero apple-glass-3d hover-glow">
          <div>
            <span class="medical-center__eyebrow">保健室</span>
            <h2>醫療與休養調度台</h2>
            <p>${escapeHtml(snap.heroCopy)}</p>
          </div>
          <div class="medical-center__hero-grid">
            ${renderStat('紅線成員', String(snap.overview.criticalCount))}
            ${renderStat('傷病中', String(snap.overview.injuredCount))}
            ${renderStat('休養中', String(snap.overview.hiatusCount))}
            ${renderStat('醫療室 Lv', String(snap.overview.roomLevel))}
          </div>
        </section>

        <section class="medical-center__toolbar apple-glass-3d">
          <div class="medical-center__toolbar-grid">
            <label class="medical-center__field">
              <span>搜尋成員</span>
              <input class="medical-center__input" name="medicalSearch" value="${escapeHtml(state.search)}" placeholder="輸入名字 / 世代 / 標籤" />
            </label>
            <label class="medical-center__field">
              <span>篩選</span>
              <select class="medical-center__select" name="medicalFilter">
                <option value="redline"${state.filter === 'redline' ? ' selected' : ''}>紅線優先</option>
                <option value="injured"${state.filter === 'injured' ? ' selected' : ''}>傷病中</option>
                <option value="hiatus"${state.filter === 'hiatus' ? ' selected' : ''}>休養中</option>
                <option value="planned"${state.filter === 'planned' ? ' selected' : ''}>已排回復</option>
                <option value="all"${state.filter === 'all' ? ' selected' : ''}>全部成員</option>
              </select>
            </label>
          </div>
          <div class="medical-center__actions">
            <button type="button" class="medical-center__button" data-action="stabilize-redline">紅線名單一鍵穩定</button>
          </div>
          <p class="medical-center__note">${escapeHtml(snap.note)}</p>
        </section>

        <section class="medical-center__summary apple-glass-3d">
          <div class="medical-center__summary-grid">
            ${renderSummaryCard('可動用現金', formatCurrency(snap.overview.funds), '即時可安排的醫療預算。')}
            ${renderSummaryCard('回復 staff', `${snap.overview.recoveryStaffCount} 人`, `回復支援值 ${snap.overview.recoveryPower}`)}
            ${renderSummaryCard('紅線未處理', String(snap.overview.untreatedRedlineCount), '仍未切休養或未排回復。')}
            ${renderSummaryCard('平均治療價', formatCurrency(snap.overview.averageTherapyCost), '以目前紅線 roster 估算。')}
          </div>
        </section>

        <section class="medical-center__cards">
          ${snap.members.length
            ? snap.members.map((member) => renderMemberCard(member)).join('')
            : renderEmpty('目前沒有符合篩選條件的成員。', '可以改變篩選條件，或者等下一次週結算再回來看。')}
        </section>
      </div>
    `;
  }
}

function buildSnapshot(gameState, search, filter, message) {
  const overview = gameState ? buildMedicalCenterOverview(gameState) : createEmptyOverview();
  const allMembers = gameState ? listMedicalRoster(gameState) : [];
  const filtered = allMembers.filter((member) => matchesSearch(member, search)).filter((member) => matchesFilter(member, filter));
  const latestAction = overview.latestAction;
  const heroCopy = overview.topMember
    ? `${overview.topMember.name} 目前是最高優先處理對象。醫療室 Lv ${overview.roomLevel}、回復 staff ${overview.recoveryStaffCount} 人，未處理紅線 ${overview.untreatedRedlineCount} 名。`
    : '把高疲勞、低 stamina、傷病與休養狀態收口到同一頁，避免直接推進週期前漏處理。';
  const note = message || (latestAction
    ? `最近一次操作：${latestAction.memberName} / ${formatLedgerAction(latestAction.action)}。`
    : '深層物理治療會即時扣錢並回血；休養會鎖住 availability；回復課表則把成員轉入 light + physical。');

  return {
    overview,
    members: filtered,
    heroCopy,
    note,
  };
}

function renderMemberCard(member) {
  const therapyLabel = `深層治療 ${formatCurrency(member.deepTherapyCost)}`;
  return `
    <article class="medical-center__member-card is-${escapeHtml(member.priority)}">
      <div class="medical-center__member-top">
        <div>
          <h3>${escapeHtml(member.name)}</h3>
          <p>${escapeHtml(member.generation || '未註明世代')} / ${escapeHtml(formatConditionLabel(member.currentCondition))} / ${escapeHtml(formatPriorityLabel(member.priority))}</p>
        </div>
        <div class="medical-center__score">
          <span>風險分數</span>
          <strong>${escapeHtml(String(member.priorityScore))}</strong>
        </div>
      </div>

      <div class="medical-center__pill-row">
        ${member.tags.map((tag) => `<span class="medical-center__pill">${escapeHtml(tag)}</span>`).join('')}
      </div>

      <div class="medical-center__mini-grid">
        ${renderStat('體力', String(member.stamina))}
        ${renderStat('疲勞', String(member.hiddenFatigue))}
        ${renderStat('傷病', String(member.injuryDays))}
        ${renderStat('士氣', String(member.morale))}
      </div>

      <div class="medical-center__detail-grid">
        ${renderMeta('疲勞', String(member.fatigue))}
        ${renderMeta('痠痛', String(member.soreness))}
        ${renderMeta('信心', String(member.confidence))}
        ${renderMeta('飯壓', String(member.fanPressure))}
      </div>

      <p class="medical-center__copy">建議操作：${escapeHtml(formatSuggestedAction(member.suggestedAction))}${member.hasRecoveryPlan ? ` / 已有回復課表${member.recoveryCoachId ? ` / 教練 ${escapeHtml(member.recoveryCoachId)}` : ''}` : ''}</p>

      <div class="medical-center__actions-row">
        <button type="button" class="medical-center__button" data-action="therapy" data-member-id="${escapeHtml(member.id)}">${escapeHtml(therapyLabel)}</button>
        <button type="button" class="medical-center__button" data-tone="secondary" data-action="recovery-plan" data-member-id="${escapeHtml(member.id)}">安排回復課表</button>
        ${member.availabilityLock
          ? `<button type="button" class="medical-center__button" data-tone="secondary" data-action="hiatus-off" data-member-id="${escapeHtml(member.id)}">解除休養</button>`
          : `<button type="button" class="medical-center__button" data-tone="reject" data-action="hiatus-on" data-member-id="${escapeHtml(member.id)}">切入休養</button>`}
      </div>
    </article>
  `;
}

function renderStat(label, value) {
  return `<div class="medical-center__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderSummaryCard(label, value, note) {
  return `
    <div class="medical-center__summary-card">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <p>${escapeHtml(note)}</p>
    </div>
  `;
}

function renderMeta(label, value) {
  return `
    <div class="medical-center__meta">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `;
}

function renderEmpty(title, note) {
  return `<div class="medical-center__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>`;
}

function formatPriorityLabel(value) {
  if (value === 'critical') return '紅線';
  if (value === 'high') return '高壓';
  if (value === 'watch') return '觀察';
  return '穩定';
}

function formatConditionLabel(value) {
  const normalized = clean(value).toLowerCase();
  if (normalized === 'injured') return '傷病';
  if (normalized === 'exhausted') return '極限疲勞';
  if (normalized === 'heavy') return '重負荷';
  return '可運作';
}

function formatSuggestedAction(value) {
  if (value === 'deep-therapy') return '先做深層物理治療';
  if (value === 'hiatus') return '先封盤休養';
  if (value === 'recovery-plan') return '先排回復課表';
  if (value === 'release-check') return '檢查是否可解除休養';
  return '持續觀察';
}

function formatLedgerAction(value) {
  if (value === 'deep-therapy') return '深層物理治療';
  if (value === 'recovery-plan') return '排入回復課表';
  if (value === 'hiatus-on') return '切入休養';
  if (value === 'hiatus-off') return '解除休養';
  return clean(value) || '未命名操作';
}

function matchesSearch(member, search) {
  if (!search) return true;
  const haystack = [member.name, member.generation, ...member.tags].join(' ').toLowerCase();
  return haystack.includes(search.toLowerCase());
}

function matchesFilter(member, filter) {
  if (filter === 'all') return true;
  if (filter === 'redline') return member.priority === 'critical' || member.priority === 'high';
  if (filter === 'injured') return member.injuryDays > 0;
  if (filter === 'hiatus') return member.availabilityLock;
  if (filter === 'planned') return member.hasRecoveryPlan;
  return true;
}

function createEmptyOverview() {
  return {
    roomLevel: 1,
    funds: 0,
    recoveryStaffCount: 0,
    recoveryPower: 0,
    criticalCount: 0,
    injuredCount: 0,
    hiatusCount: 0,
    untreatedRedlineCount: 0,
    averageTherapyCost: 0,
    topMember: null,
    latestAction: null,
  };
}

function resolveMemberName(gameState, memberId) {
  const roster = listMedicalRoster(gameState);
  return roster.find((member) => member.id === memberId)?.name || memberId;
}

function formatCurrency(value) {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(num(value, 0));
}

function formatSignedCurrency(value) {
  const amount = num(value, 0);
  return `${amount >= 0 ? '+' : '-'}${formatCurrency(Math.abs(amount))}`;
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
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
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
  MEDICAL_CENTER_VERSION,
  ensureMedicalCenterStyles,
  createMedicalCenter,
};
