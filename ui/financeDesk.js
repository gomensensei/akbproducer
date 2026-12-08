import {
  FINANCE_DIRECTION,
  refreshFinanceSummary,
} from '../engine/financeEngine.js';

export const FINANCE_DESK_VERSION = '0.1.0';
const STYLE_ID = 'akb-finance-desk-css';

export function ensureFinanceDeskStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./financeDesk.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createFinanceDesk(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createFinanceDesk() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureFinanceDeskStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    streamFilter: clean(options.initialStreamFilter) || 'all',
    advanceBlockers: normalizeBlockers(options.advanceBlockers),
  };

  state.root.className = 'finance-desk-root';
  state.root.dataset.uiModule = 'finance-desk';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('change', onChange);
  render();

  return {
    version: FINANCE_DESK_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialStreamFilter != null) state.streamFilter = clean(nextOptions.initialStreamFilter) || 'all';
      state.advanceBlockers = normalizeBlockers(nextOptions.advanceBlockers ?? state.advanceBlockers);
      render();
      return this;
    },
    destroy() {
      state.root.removeEventListener('change', onChange);
      state.root.replaceChildren();
    },
  };

  function onChange(event) {
    const targetRef = event.target;
    if (targetRef?.name !== 'financeStreamFilter') return;
    state.streamFilter = clean(targetRef.value) || 'all';
    render();
  }

  function render() {
    const snapshot = buildSnapshot(state.gameState, state.streamFilter);
    const blockers = state.advanceBlockers.filter((item) => item.tab === 'finance');

    state.root.innerHTML = `
      <div class="finance-desk">
        <section class="finance-desk__hero apple-glass-3d hover-glow">
          <div>
            <span class="finance-desk__eyebrow">結算監看</span>
            <h2>財務桌</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="finance-desk__hero-grid">
            ${renderStat('資金', snapshot.funds)}
            ${renderStat('待結算', String(snapshot.summary.pendingCount))}
            ${renderStat('逾期', String(snapshot.summary.overdueCount))}
            ${renderStat('累計淨額', snapshot.summary.lifetimeNet)}
          </div>
        </section>

        <section class="finance-desk__toolbar apple-glass-3d">
          ${blockers.length ? `<div class="finance-desk__empty"><strong>本頁待處理</strong><p>${escapeHtml(blockers[0].message)}</p></div>` : ''}
          <label class="finance-desk__field">
            <span>帳流類別</span>
            <select class="finance-desk__select" name="financeStreamFilter">
              <option value="all"${state.streamFilter === 'all' ? ' selected' : ''}>全部帳流</option>
              ${snapshot.streamOptions.map((item) => `<option value="${escapeHtml(item)}"${item === state.streamFilter ? ' selected' : ''}>${escapeHtml(item)}</option>`).join('')}
            </select>
          </label>
          <div class="finance-desk__summary-grid">
            ${renderSummaryCard('最近結算', snapshot.lastSettlement)}
            ${renderSummaryCard('最近入帳', snapshot.summary.lastInflow)}
            ${renderSummaryCard('最近支出', snapshot.summary.lastOutflow)}
            ${renderSummaryCard('待處理數', String(snapshot.summary.blockedCount))}
          </div>
        </section>

        <div class="finance-desk__layout">
          <article class="finance-desk__panel apple-glass-3d">
            <div class="finance-desk__section-head"><div><h3>待結算項</h3><p>仍未正式入帳或扣帳的項目。</p></div></div>
            <div class="finance-desk__stack">
              ${snapshot.pending.length ? snapshot.pending.map(renderPendingCard).join('') : renderEmpty('目前沒有待結算項。', '單曲、周邊與公演在正式進入財務階段前，會先落在這裡。')}
            </div>
          </article>
          <article class="finance-desk__panel apple-glass-3d">
            <div class="finance-desk__section-head"><div><h3>近期結算</h3><p>每週財務結算歷史。</p></div></div>
            <div class="finance-desk__stack">
              ${snapshot.history.length ? snapshot.history.map(renderHistoryCard).join('') : renderEmpty('目前尚未有結算歷史。', '建立收入或支出後，再跑一週結算，這裡就會出現紀錄。')}
            </div>
          </article>
          <article class="finance-desk__panel apple-glass-3d finance-desk__panel--wide">
            <div class="finance-desk__section-head"><div><h3>總帳</h3><p>按帳流篩選近期入帳與支出紀錄。</p></div></div>
            <div class="finance-desk__stack">
              ${snapshot.ledger.length ? snapshot.ledger.map(renderLedgerCard).join('') : renderEmpty('這個帳流目前沒有紀錄。', '可改看其他帳流，或先把待結算項正式結算。')}
            </div>
          </article>
        </div>
      </div>
    `;
  }
}

function buildSnapshot(gameState, streamFilter) {
  const finance = gameState?.finance ?? {};
  const globalState = gameState?.global ?? {};
  const summary = refreshFinanceSummary(gameState);
  const pending = Array.isArray(finance.pending) ? finance.pending : [];
  const history = Array.isArray(finance.history) ? finance.history : [];
  const ledger = Array.isArray(finance.ledger) ? finance.ledger : [];
  const streamOptions = [...new Set(ledger.map((entry) => clean(entry.stream)).filter(Boolean).concat(pending.map((entry) => clean(entry.stream)).filter(Boolean)))].sort();
  const filteredLedger = ledger
    .filter((entry) => streamFilter === 'all' || clean(entry.stream) === streamFilter)
    .slice(-10)
    .reverse();

  return {
    heroCopy: '這裡直接讀取 finance.summary、待結算項、結算歷史與總帳，讓你看到現金流何時真正落袋，而不是只靠儀表板猜測。',
    funds: formatYen(globalState.funds),
    summary: {
      pendingCount: num(summary.pendingCount, 0),
      overdueCount: num(summary.overdueCount, 0),
      blockedCount: num(summary.blockedCount, 0),
      lastInflow: formatYen(summary.lastInflow),
      lastOutflow: formatYen(summary.lastOutflow),
      lifetimeNet: formatYen(summary.lifetimeNet),
    },
    lastSettlement: summary.lastSettledTick != null ? `第 ${summary.lastSettledTick} 週 / ${clean(summary.lastSettledDate)}` : '未提供',
    streamOptions,
    pending: pending.slice().sort((left, right) => num(left.priority, 50) - num(right.priority, 50)).slice(0, 10).map((entry) => ({
      id: clean(entry.id),
      stream: clean(entry.stream) || 'misc',
      description: clean(entry.description) || '待結算項',
      direction: clean(entry.direction) || 'inflow',
      amount: formatYen(entry.amount),
      dueTick: entry.dueTick != null ? `第 ${entry.dueTick} 週` : clean(entry.dueDate) || '本週',
      priority: num(entry.priority, 50),
    })),
    history: history.slice(-8).reverse().map((entry) => ({
      id: clean(entry.id),
      tick: num(entry.tick, 0),
      date: clean(entry.date) || '待定',
      netChange: formatSignedYen(entry.netChange),
      inflow: formatYen(entry.inflow),
      outflow: formatYen(entry.outflow),
      settledCount: num(entry.settledCount, 0),
      blockedCount: num(entry.blockedCount, 0),
    })),
    ledger: filteredLedger.map((entry) => ({
      id: clean(entry.id),
      stream: clean(entry.stream) || 'misc',
      category: clean(entry.category) || 'adjustment',
      description: clean(entry.description) || '帳流項',
      direction: clean(entry.direction) || FINANCE_DIRECTION.inflow,
      amount: formatYen(entry.amount),
      settledAt: entry.settledAtTick != null ? `第 ${entry.settledAtTick} 週` : clean(entry.settledAtDate) || '已結算',
    })),
  };
}

function renderStat(label, value) {
  return `<div class="finance-desk__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderSummaryCard(label, value) {
  return `<div class="finance-desk__summary-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderPendingCard(entry) {
  return `
    <article class="finance-desk__entry-card ${entry.direction === 'outflow' ? 'is-outflow' : 'is-inflow'}">
      <div class="finance-desk__entry-top">
        <div>
          <h4>${escapeHtml(entry.description)}</h4>
          <p>${escapeHtml(entry.stream)} / 到期 ${escapeHtml(entry.dueTick)}</p>
        </div>
        <span class="finance-desk__badge">P${escapeHtml(String(entry.priority))}</span>
      </div>
      <strong>${escapeHtml(entry.direction === 'outflow' ? `-${entry.amount}` : entry.amount)}</strong>
    </article>
  `;
}

function renderHistoryCard(entry) {
  return `
    <article class="finance-desk__entry-card">
      <div class="finance-desk__entry-top">
        <div>
          <h4>${escapeHtml(entry.date)}</h4>
          <p>第 ${entry.tick} 週 / 已結算 ${entry.settledCount} / 待處理 ${entry.blockedCount}</p>
        </div>
        <span class="finance-desk__badge">${escapeHtml(entry.netChange)}</span>
      </div>
      <div class="finance-desk__split-row">
        ${renderSummaryCard('入帳', entry.inflow)}
        ${renderSummaryCard('支出', entry.outflow)}
      </div>
    </article>
  `;
}

function renderLedgerCard(entry) {
  return `
    <article class="finance-desk__entry-card ${entry.direction === 'outflow' ? 'is-outflow' : 'is-inflow'}">
      <div class="finance-desk__entry-top">
        <div>
          <h4>${escapeHtml(entry.description)}</h4>
          <p>${escapeHtml(entry.stream)} / ${escapeHtml(entry.category)} / ${escapeHtml(entry.settledAt)}</p>
        </div>
        <span class="finance-desk__badge">${escapeHtml(entry.direction)}</span>
      </div>
      <strong>${escapeHtml(entry.direction === 'outflow' ? `-${entry.amount}` : entry.amount)}</strong>
    </article>
  `;
}

function renderEmpty(title, note) {
  return `<div class="finance-desk__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>`;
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
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return 0;
}

function formatYen(value) {
  return `￥${Math.round(num(value, 0)).toLocaleString('en-US')}`;
}

function formatSignedYen(value) {
  const amount = Math.round(num(value, 0));
  if (!amount) return '￥0';
  const prefix = amount > 0 ? '+' : '-';
  return `${prefix}￥${Math.abs(amount).toLocaleString('en-US')}`;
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

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default {
  FINANCE_DESK_VERSION,
  ensureFinanceDeskStyles,
  createFinanceDesk,
};
