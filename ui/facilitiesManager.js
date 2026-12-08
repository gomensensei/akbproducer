import {
  buildFacilitiesManagerOverview,
  FACILITY_ORDER,
  upgradeFacility,
} from '../engine/facilitiesManagerEngine.js';

export const FACILITIES_MANAGER_UI_VERSION = '0.1.0';

const STYLE_ID = 'akb-facilities-manager-css';
const DEFAULT_FACILITY = FACILITY_ORDER[0];

export function ensureFacilitiesManagerStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./facilitiesManager.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createFacilitiesManager(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createFacilitiesManager() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureFacilitiesManagerStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedFacilityKey: clean(options.initialFacilityKey) || DEFAULT_FACILITY,
    message: clean(options.initialMessage),
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'facilities-manager-root';
  state.root.dataset.uiModule = 'facilities-manager';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  render();

  return {
    version: FACILITIES_MANAGER_UI_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialFacilityKey != null) {
        state.selectedFacilityKey = clean(nextOptions.initialFacilityKey) || DEFAULT_FACILITY;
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
    const facilityKey = clean(trigger.dataset.facilityKey);

    if (action === 'select-facility' && facilityKey) {
      state.selectedFacilityKey = facilityKey;
      render();
      return;
    }

    if (action === 'upgrade-facility' && facilityKey) {
      runUpgrade(facilityKey);
      return;
    }

    if (action === 'open-training') {
      state.callbacks.onNavigate?.('training', { tab: 'training' });
      return;
    }

    if (action === 'open-medical') {
      state.callbacks.onNavigate?.('medical', { tab: 'medical' });
      return;
    }

    if (action === 'open-goods') {
      state.callbacks.onNavigate?.('goods', { tab: 'goods' });
    }
  }

  function runUpgrade(facilityKey) {
    if (!state.gameState) return;
    const result = upgradeFacility(state.gameState, facilityKey);

    if (!result.ok) {
      if (result.reason === 'insufficient-funds') {
        const shortfall = Math.max(0, num(result.requiredFunds, 0) - num(result.availableFunds, 0));
        state.message = `資金不足，還差 ${formatCurrency(shortfall)} 才可升級。`;
      } else if (result.reason === 'facility-maxed') {
        state.message = '這項設施已經滿級，可以把資金投向其他基建。';
      } else {
        state.message = '升級未能完成，請先重新選擇設施。';
      }
      render();
      return;
    }

    state.selectedFacilityKey = result.facility.key;
    state.message = `${result.facility.label} 升到 ${result.facility.level} 級，${result.effectsAfter.label} 變成 ${result.effectsAfter.display}。`;
    state.callbacks.onStateMutated?.(state.gameState, {
      reason: 'facility-upgraded',
      facilityKey: result.facility.key,
      result,
      message: state.message,
    });
    render();
  }

  function render() {
    if (!state.gameState) {
      state.root.innerHTML = `
        <div class="facilities-manager__empty">
          <strong>尚未載入營運資料。</strong>
          <p>載入存檔後，這裡會顯示資金、設施等級與升級效果。</p>
        </div>
      `;
      return;
    }

    const snapshot = buildFacilitiesManagerOverview(state.gameState);
    if (!snapshot.facilityCards.some((facility) => facility.key === state.selectedFacilityKey)) {
      state.selectedFacilityKey = snapshot.facilityCards[0]?.key || DEFAULT_FACILITY;
    }
    const selected = snapshot.facilityCards.find((facility) => facility.key === state.selectedFacilityKey) ?? snapshot.facilityCards[0];
    const latestMessage = state.message || snapshot.latestAction?.message || '資金爆棚時，這裡會把一次性現金轉成永久營運效率。';

    state.root.innerHTML = `
      <article class="facilities-manager">
        <section class="facilities-manager__hero">
          <div>
            <span class="facilities-manager__eyebrow">設施基建</span>
            <h2>設施與基建擴建</h2>
            <p>升級排練室、醫療室與周邊倉庫，將資金沉澱成每週都會影響訓練、受傷與滯銷成本的永久能力。</p>
          </div>
          <div class="facilities-manager__hero-grid">
            ${renderStat('現金', formatCurrency(snapshot.funds), '可用投資資金')}
            ${renderStat('基建等級', `${snapshot.totalLevel} / ${snapshot.maxLevelTotal}`, `${snapshot.maxedCount} 項滿級`)}
            ${renderStat('每週維護費', formatCurrency(snapshot.weeklyFacilityUpkeep), '每週財務結算會扣除')}
            ${renderStat('建議下一刀', snapshot.nextRecommended?.label || '全部滿級', snapshot.nextRecommended ? formatCurrency(snapshot.nextRecommended.nextCost) : '無需再投資')}
          </div>
        </section>

        <section class="facilities-manager__notice">
          <strong>營運提示</strong>
          <p>${escapeHtml(latestMessage)}</p>
        </section>

        <section class="facilities-manager__layout">
          <div class="facilities-manager__panel">
            <div class="facilities-manager__section-head">
              <div>
                <h3>投資項目</h3>
                <p>每次升級會即時扣款，並留下最近工程記錄。</p>
              </div>
            </div>
            <div class="facilities-manager__cards">
              ${snapshot.facilityCards.map((facility) => renderFacilityCard(facility, selected?.key)).join('')}
            </div>
          </div>

          <div class="facilities-manager__panel facilities-manager__panel--detail">
            ${selected ? renderSelectedDetail(selected) : renderEmptyDetail()}
          </div>

          <div class="facilities-manager__panel">
            <div class="facilities-manager__section-head">
              <div>
                <h3>永久效果</h3>
                <p>三條效果會影響後續營運結算，不只是表面數字。</p>
              </div>
            </div>
            <div class="facilities-manager__effect-grid">
              ${renderEffectPill('訓練經驗', `x${snapshot.trainingExpMultiplier}`, '排練室加成')}
              ${renderEffectPill('受傷風險', `-${formatPercent(snapshot.injuryMitigation)}`, '醫療室減免')}
              ${renderEffectPill('倉儲成本', `x${snapshot.warehouseStorageCostMultiplier}`, '滯銷周邊維護費')}
            </div>
            <div class="facilities-manager__shortcut-row">
              <button type="button" data-action="open-training">去訓練中心</button>
              <button type="button" data-action="open-medical">去醫療調度</button>
              <button type="button" data-action="open-goods">去周邊工作室</button>
            </div>
            <div class="facilities-manager__ledger">
              <h3>最近升級</h3>
              ${snapshot.upgradeLedger.length ? snapshot.upgradeLedger.map(renderLedgerRow).join('') : `
                <div class="facilities-manager__empty-card">
                  <strong>未有基建工程。</strong>
                  <p>第一筆升級會在這裡留下時間、扣款與效果變化。</p>
                </div>
              `}
            </div>
          </div>
        </section>
      </article>
    `;
  }
}

function renderFacilityCard(facility, selectedKey) {
  const selected = facility.key === selectedKey;
  const canUpgrade = !facility.isMaxed && facility.affordable;
  const status = facility.isMaxed
    ? '滿級'
    : facility.affordable
      ? '可升級'
      : `差 ${formatCurrency(facility.shortfall)}`;

  return `
    <button
      type="button"
      class="facilities-manager__facility-card ${selected ? 'is-selected' : ''} ${facility.isMaxed ? 'is-maxed' : ''}"
      data-action="select-facility"
      data-facility-key="${escapeHtml(facility.key)}"
      style="--progress:${Math.max(0, Math.min(1, num(facility.progressRatio, 0)))}"
    >
      <span>${escapeHtml(facility.shortLabel)}</span>
      <strong>${escapeHtml(facility.label)} ${facility.level} 級</strong>
      <p>${escapeHtml(facility.tagline)}</p>
      <div class="facilities-manager__progress" aria-hidden="true"><i></i></div>
      <div class="facilities-manager__card-foot">
        <small>${escapeHtml(facility.effect.display)} / ${escapeHtml(facility.effect.label)}</small>
        <em class="${canUpgrade ? 'is-good' : facility.isMaxed ? 'is-calm' : 'is-warn'}">${escapeHtml(status)}</em>
      </div>
    </button>
  `;
}

function renderSelectedDetail(facility) {
  const upgradeDisabled = facility.isMaxed || !facility.affordable;
  const buttonLabel = facility.isMaxed
    ? '已滿級'
    : facility.affordable
      ? `升級 ${formatCurrency(facility.nextCost)}`
      : `資金不足：差 ${formatCurrency(facility.shortfall)}`;

  return `
    <div class="facilities-manager__detail">
      <div class="facilities-manager__section-head">
        <div>
          <h3>${escapeHtml(facility.label)} ${facility.level} 級</h3>
          <p>${escapeHtml(facility.description)}</p>
        </div>
      </div>

      <div class="facilities-manager__detail-grid">
        ${renderMiniStat('目前效果', facility.effect.display, facility.effect.note)}
        ${renderMiniStat('下級效果', facility.nextEffect.display, facility.isMaxed ? '已達上限' : facility.nextEffect.note)}
        ${renderMiniStat('目前維護費', formatCurrency(facility.weeklyUpkeep), '每週設施維護')}
        ${renderMiniStat('維護費變化', formatSignedCurrency(facility.weeklyUpkeepDelta), '升級後每週追加成本')}
      </div>

      <button
        type="button"
        class="facilities-manager__upgrade"
        data-action="upgrade-facility"
        data-facility-key="${escapeHtml(facility.key)}"
        ${upgradeDisabled ? 'disabled' : ''}
      >
        ${escapeHtml(buttonLabel)}
      </button>
    </div>
  `;
}

function renderEmptyDetail() {
  return `
    <div class="facilities-manager__empty-card">
      <strong>未選擇設施。</strong>
      <p>請先在左邊選擇一項基建。</p>
    </div>
  `;
}

function renderStat(label, value, note) {
  return `
    <div class="facilities-manager__stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderMiniStat(label, value, note) {
  return `
    <div class="facilities-manager__mini-stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderEffectPill(label, value, note) {
  return `
    <div class="facilities-manager__effect-pill">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderLedgerRow(entry) {
  return `
    <div class="facilities-manager__ledger-row">
      <div>
        <strong>${escapeHtml(entry.facilityLabel)} ${escapeHtml(entry.toLevel)} 級</strong>
        <p>${escapeHtml(entry.date)} / 第 ${escapeHtml(entry.tick)} 週 / ${escapeHtml(entry.effectsAfter?.label)} ${escapeHtml(entry.effectsAfter?.display)}</p>
      </div>
      <span>${formatSignedCurrency(entry.fundsDelta)}</span>
    </div>
  `;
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
  FACILITIES_MANAGER_UI_VERSION,
  ensureFacilitiesManagerStyles,
  createFacilitiesManager,
};
