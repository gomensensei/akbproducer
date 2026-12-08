import {
  buildContractNegotiationOverview,
  negotiateMemberContract,
} from '../engine/contractNegotiationEngine.js';

export const CONTRACT_NEGOTIATION_UI_VERSION = '0.1.0';

const STYLE_ID = 'akb-contract-negotiation-css';

export function ensureContractNegotiationStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./contractNegotiation.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createContractNegotiation(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createContractNegotiation() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureContractNegotiationStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedMemberId: clean(options.initialSelectedMemberId),
    message: clean(options.initialMessage),
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'contract-negotiation-root';
  state.root.dataset.uiModule = 'contract-negotiation';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  render();

  return {
    version: CONTRACT_NEGOTIATION_UI_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSelectedMemberId != null) {
        state.selectedMemberId = clean(nextOptions.initialSelectedMemberId);
      }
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
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest?.('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;

    const action = clean(trigger.dataset.action);
    if (action === 'select-member') {
      state.selectedMemberId = clean(trigger.dataset.memberId);
      render();
      return;
    }
    if (action === 'negotiate-contract') {
      runNegotiation(clean(trigger.dataset.memberId), clean(trigger.dataset.offerKey));
      return;
    }
    if (action === 'open-selection') {
      state.callbacks.onNavigate?.('selection', { tab: 'selection' });
      return;
    }
    if (action === 'open-records') {
      state.callbacks.onNavigate?.('records', { tab: 'records' });
      return;
    }
    if (action === 'open-finance') {
      state.callbacks.onNavigate?.('finance', { tab: 'finance' });
    }
  }

  function runNegotiation(memberId, offerKey) {
    if (!state.gameState || !memberId || !offerKey) return;
    const result = negotiateMemberContract(state.gameState, memberId, offerKey);

    if (!result.ok) {
      state.message = result.reason === 'member-not-found'
        ? '找不到該成員，請重新選擇談判對象。'
        : '談判方案無法套用，請重新選擇籌碼。';
      render();
      return;
    }

    state.selectedMemberId = memberId;
    state.message = result.accepted
      ? `${result.member.name} 接受續約：底薪 ${formatCurrency(result.member.currentWage)}，抽成 ${formatPercent(result.member.revenueShare)}。`
      : `${result.member.name} 拒絕方案，士氣與忠誠已受損。判定點數 ${result.roll} / 成功率 ${Math.round(result.offer.acceptanceChance)}%。`;
    state.callbacks.onStateMutated?.(state.gameState, {
      reason: 'contract-negotiation',
      memberId,
      offerKey,
      result,
      message: state.message,
    });
    render();
  }

  function render() {
    if (!state.gameState) {
      state.root.innerHTML = `
        <div class="contract-negotiation__empty">
          <strong>尚未載入營運資料。</strong>
          <p>載入存檔後，這裡會顯示成員合約、續約方案與談判紀錄。</p>
        </div>
      `;
      return;
    }

    const snapshot = buildContractNegotiationOverview(state.gameState, {
      selectedMemberId: state.selectedMemberId,
    });
    if (!snapshot.candidates.some((member) => member.id === state.selectedMemberId)) {
      state.selectedMemberId = snapshot.selectedMember?.id || '';
    }
    const selected = snapshot.selectedMember;
    const latestMessage = state.message || snapshot.latestAction?.message || '爆紅成員合約到期時，這裡就是你同經紀團隊對坐的談判桌。';

    state.root.innerHTML = `
      <article class="contract-negotiation">
        <section class="contract-negotiation__hero">
          <div>
            <span class="contract-negotiation__eyebrow">續約相談</span>
            <h2>合約與薪酬談判桌</h2>
            <p>面對成員續約要求：加底薪、加抽成、承諾中心位，或者壓低薪酬。每個選擇都會影響忠誠、士氣、合約承諾與後續表現。</p>
          </div>
          <div class="contract-negotiation__hero-grid">
            ${renderStat('急件', String(snapshot.urgentCount), '爆紅或到期')}
            ${renderStat('到期/臨期', String(snapshot.expiringCount), '8 週內或已過期')}
            ${renderStat('月度底薪', formatCurrency(snapshot.totalMonthlyBaseWage), '目前成員底薪總額')}
            ${renderStat('續約要求', formatCurrency(snapshot.projectedDemandLoad), '全員預估要求')}
          </div>
        </section>

        <section class="contract-negotiation__notice">
          <strong>談判備忘</strong>
          <p>${escapeHtml(latestMessage)}</p>
        </section>

        <section class="contract-negotiation__layout">
          <aside class="contract-negotiation__panel">
            <div class="contract-negotiation__section-head">
              <div>
                <h3>談判對象</h3>
                <p>優先顯示爆紅、臨期、薪酬落差高的成員。</p>
              </div>
            </div>
            <div class="contract-negotiation__member-list">
              ${snapshot.candidates.length ? snapshot.candidates.map((member) => renderMemberCard(member, selected?.id)).join('') : renderEmpty('未有可談判成員', '目前成員名單未有可談判對象。')}
            </div>
          </aside>

          <main class="contract-negotiation__panel contract-negotiation__panel--main">
            ${selected ? renderSelectedMember(selected, snapshot.offerCards) : renderEmpty('未選擇成員', '請先在左邊選擇需要續約的成員。')}
          </main>

          <aside class="contract-negotiation__panel">
            <div class="contract-negotiation__section-head">
              <div>
                <h3>承諾與紀錄</h3>
                <p>中心位承諾會在下一張單曲完成時自動審核。</p>
              </div>
            </div>
            <div class="contract-negotiation__promise-list">
              ${snapshot.activePromises.length ? snapshot.activePromises.map(renderPromise).join('') : renderEmpty('暫無未履行承諾', '使用「承諾下一單中心位」後，承諾會在此追蹤。')}
            </div>
            <div class="contract-negotiation__shortcut-row">
              <button type="button" data-action="open-selection">打開單曲工作室</button>
              <button type="button" data-action="open-records">打開回憶殿堂</button>
              <button type="button" data-action="open-finance">打開財務桌</button>
            </div>
            <div class="contract-negotiation__ledger">
              <h3>談判紀錄</h3>
              ${snapshot.ledger.length ? snapshot.ledger.map(renderLedgerRow).join('') : renderEmpty('未有談判紀錄', '第一次續約、拒絕或違約會在這裡留下紀錄。')}
            </div>
          </aside>
        </section>
      </article>
    `;
  }
}

function renderMemberCard(member, selectedId) {
  return `
    <button
      type="button"
      class="contract-negotiation__member-card ${member.id === selectedId ? 'is-selected' : ''} is-${escapeHtml(member.contractStatus)}"
      data-action="select-member"
      data-member-id="${escapeHtml(member.id)}"
    >
      <span>${escapeHtml(member.heatLabel)} / ${escapeHtml(statusLabel(member.contractStatus))}</span>
      <strong>${escapeHtml(member.name)}</strong>
      <p>要求 ${formatCurrency(member.renewalDemand)} / 現底薪 ${formatCurrency(member.currentWage)}</p>
      <div class="contract-negotiation__meter" style="--risk:${Math.max(0, Math.min(100, member.heatScore))}%"><i></i></div>
      <small>忠誠 ${formatNumber(member.loyalty)} / 士氣 ${formatNumber(member.morale)}</small>
    </button>
  `;
}

function renderSelectedMember(member, offerCards) {
  return `
    <section class="contract-negotiation__profile">
      <div class="contract-negotiation__section-head">
        <div>
          <span class="contract-negotiation__eyebrow">目前談判對象</span>
          <h3>${escapeHtml(member.name)}</h3>
          <p>${escapeHtml(member.heatLabel)} / ${escapeHtml(statusLabel(member.contractStatus))} / 表現倍率 x${formatNumber(member.performanceMultiplier)}</p>
        </div>
      </div>
      <div class="contract-negotiation__detail-grid">
        ${renderMiniStat('現底薪', formatCurrency(member.currentWage), '成員合約底薪')}
        ${renderMiniStat('續約要求', formatCurrency(member.renewalDemand), `差額 ${formatCurrency(member.demandGap)}`)}
        ${renderMiniStat('抽成', formatPercent(member.revenueShare), '合約抽成比例')}
        ${renderMiniStat('剩餘週數', member.weeksRemaining >= 900 ? '未設定' : `${member.weeksRemaining} 週`, member.termEnd || '合約到期日未設定')}
        ${renderMiniStat('忠誠', formatNumber(member.loyalty), '反悔承諾會跌至冰點')}
        ${renderMiniStat('畢業意向', formatNumber(member.graduationRisk), '壓價會推高')}
      </div>
    </section>
    <section class="contract-negotiation__offers">
      ${offerCards.map((offer) => renderOfferCard(member, offer)).join('')}
    </section>
  `;
}

function renderOfferCard(member, offer) {
  return `
    <div class="contract-negotiation__offer-card is-${escapeHtml(offer.tone)}">
      <div>
        <span>${escapeHtml(offer.label)}</span>
        <strong>${formatCurrency(offer.offeredWage)}</strong>
        <p>${escapeHtml(offer.description)}</p>
      </div>
      <div class="contract-negotiation__offer-grid">
        ${renderMiniStat('成功率', offer.forced ? '強制' : `${Math.round(offer.acceptanceChance)}%`, offer.forced ? '不需接受，但有後患' : '固定判定')}
        ${renderMiniStat('底薪變化', formatSignedCurrency(offer.wageDelta), '每月固定薪酬')}
        ${renderMiniStat('抽成後', formatPercent(offer.revenueShareAfter), formatSignedPercent(offer.revenueShareDelta))}
        ${renderMiniStat('忠誠', signedNumber(offer.loyaltyDelta), offer.createsCenterPromise ? '含中心位承諾' : '即時影響')}
      </div>
      ${offer.createsCenterPromise ? '<p class="contract-negotiation__warning">承諾會鎖定「下一張單曲中心位」檢查；違約會令忠誠跌至冰點。</p>' : ''}
      ${offer.forced ? '<p class="contract-negotiation__warning">強行降薪會引發合約不滿，短期公演表現倍率下降。</p>' : ''}
      <button
        type="button"
        data-action="negotiate-contract"
        data-member-id="${escapeHtml(member.id)}"
        data-offer-key="${escapeHtml(offer.key)}"
      >
        套用方案
      </button>
    </div>
  `;
}

function renderPromise(promise) {
  return `
    <div class="contract-negotiation__promise">
      <span>${escapeHtml(promise.label)}</span>
      <strong>${escapeHtml(promise.memberName)}</strong>
      <p>第 ${escapeHtml(promise.dueSingleIndex)} 張單曲前 / 還有 ${escapeHtml(promise.remainingSingles)} 張</p>
    </div>
  `;
}

function renderLedgerRow(entry) {
  return `
    <div class="contract-negotiation__ledger-row">
      <div>
        <strong>${escapeHtml(entry.memberName || entry.action)}</strong>
        <p>${escapeHtml(formatLedgerMessage(entry.message))} / 第 ${escapeHtml(entry.tick)} 週</p>
      </div>
      <span>${entry.offeredWage ? formatCurrency(entry.offeredWage) : escapeHtml(formatActionLabel(entry.action))}</span>
    </div>
  `;
}

function renderStat(label, value, note) {
  return `
    <div class="contract-negotiation__stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderMiniStat(label, value, note) {
  return `
    <div class="contract-negotiation__mini-stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderEmpty(title, body) {
  return `
    <div class="contract-negotiation__empty">
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(body)}</p>
    </div>
  `;
}

function formatLedgerMessage(message) {
  const text = clean(message);
  if (!text) return '未有補充紀錄。';
  return text
    .replace(/\brenewed via\b/gi, '以方案續約：')
    .replace(/\brejected the\b/gi, '未接受方案：')
    .replace(/\bproposal\b/gi, '')
    .replace(/\breceived the promised next-single Center\b/gi, '已獲安排承諾中的下一張單曲中心位')
    .replace(/\bwas denied the promised next-single Center\. Loyalty collapsed\./gi, '未獲安排承諾中的下一張單曲中心位，忠誠度大幅下跌。')
    .replace(/\bCenter\b/g, '中心位')
    .replace(/\bLoyalty\b/g, '忠誠');
}

function formatActionLabel(action) {
  const key = clean(action);
  if (key === 'rejected-offer') return '未接受';
  if (key === 'forced-renewal') return '強制續約';
  if (key === 'renewal') return '續約';
  if (key === 'promise-fulfilled') return '承諾達成';
  if (key === 'promise-breached') return '承諾未履行';
  return key || '紀錄';
}

function statusLabel(status) {
  const key = clean(status);
  if (key === 'expired') return '已到期';
  if (key === 'expiring') return '臨期';
  if (key === 'hot-demand') return '爆紅加薪壓力';
  return '穩定';
}

function resolveElement(value, documentRef = globalThis.document) {
  if (!value) return null;
  if (typeof value === 'string') return documentRef?.querySelector?.(value) ?? null;
  return value;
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
  const prefix = amount > 0 ? '+' : amount < 0 ? '-' : '';
  return `${prefix}${formatCurrency(Math.abs(amount))}`;
}

function formatPercent(value) {
  return `${Math.round(num(value, 0) * 100)}%`;
}

function formatSignedPercent(value) {
  const amount = num(value, 0);
  const prefix = amount > 0 ? '+' : amount < 0 ? '-' : '';
  return `${prefix}${Math.round(Math.abs(amount) * 100)}%`;
}

function signedNumber(value) {
  const amount = num(value, 0);
  return `${amount > 0 ? '+' : ''}${formatNumber(amount)}`;
}

function formatNumber(value) {
  return String(Math.round(num(value, 0) * 10) / 10);
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

function escapeHtml(value) {
  return clean(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export default {
  CONTRACT_NEGOTIATION_UI_VERSION,
  ensureContractNegotiationStyles,
  createContractNegotiation,
};
