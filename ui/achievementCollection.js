import {
  ACHIEVEMENT_CATEGORIES,
  buildAchievementCollectionSnapshot,
} from '../engine/achievementEngine.js';

export const ACHIEVEMENT_COLLECTION_VERSION = '0.1.0';

const STYLE_ID = 'akb-achievement-collection-css';

export function ensureAchievementCollectionStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./achievementCollection.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createAchievementCollection(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createAchievementCollection() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureAchievementCollectionStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    filter: clean(options.initialFilter || 'all') || 'all',
    query: clean(options.initialQuery),
  };

  state.root.className = 'achievement-collection-root';
  state.root.dataset.uiModule = 'achievement-collection';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('input', onInput);
  render();

  return {
    version: ACHIEVEMENT_COLLECTION_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialFilter != null) state.filter = clean(nextOptions.initialFilter) || 'all';
      if (nextOptions.initialQuery != null) state.query = clean(nextOptions.initialQuery);
      render();
      return this;
    },
    destroy() {
      state.root.removeEventListener('click', onClick);
      state.root.removeEventListener('input', onInput);
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;
    const action = clean(trigger.dataset.action);
    if (action === 'set-filter') {
      state.filter = clean(trigger.dataset.filter) || 'all';
      render();
    }
  }

  function onInput(event) {
    const targetNode = event.target;
    if (!targetNode?.matches?.('[data-role="achievement-search"]')) return;
    const caret = targetNode.selectionStart;
    state.query = clean(targetNode.value);
    render();
    const nextInput = state.root.querySelector('[data-role="achievement-search"]');
    if (nextInput) {
      nextInput.focus();
      if (Number.isFinite(caret)) nextInput.setSelectionRange(caret, caret);
    }
  }

  function render() {
    const snap = buildAchievementCollectionSnapshot(state.gameState, {
      filter: state.filter,
      query: state.query,
    });
    const filters = [
      { key: 'all', label: '全部成就', count: snap.totalCount },
      { key: 'unlocked', label: '已達成', count: snap.unlockedCount },
      { key: 'locked', label: '未達成', count: snap.totalCount - snap.unlockedCount },
      ...ACHIEVEMENT_CATEGORIES.map((category) => ({
        key: category.key,
        label: category.label,
        count: snap.achievements.filter((entry) => entry.category === category.key).length,
      })),
    ];

    state.root.innerHTML = `
      <article class="achievement-collection">
        <section class="achievement-collection__hero">
          <div class="achievement-collection__hero-copy">
            <span class="achievement-collection__eyebrow">成就收藏</span>
            <h2>成就收藏</h2>
            <p>把每週完成過的難關、造星判斷、劇場神回與財務逆轉留成可回看的故事記錄。</p>
          </div>
          <div class="achievement-collection__progress">
            <div class="achievement-collection__progress-top">
              <strong>已達成 ${snap.unlockedCount} / ${snap.totalCount} 項成就</strong>
              <span>${snap.completionPercent}%</span>
            </div>
            <div class="achievement-collection__bar" aria-label="成就進度">
              <i style="width:${clamp(snap.completionPercent, 0, 100)}%"></i>
            </div>
            <small>${snap.totalPoints} 成就點</small>
          </div>
        </section>

        <section class="achievement-collection__toolbar">
          <div class="achievement-collection__tabs">
            ${filters.map((filter) => `
              <button type="button" class="${state.filter === filter.key ? 'is-active' : ''}" data-action="set-filter" data-filter="${escapeHtml(filter.key)}">
                <span>${escapeHtml(filter.label)}</span>
                <em>${filter.count}</em>
              </button>
            `).join('')}
          </div>
          <label class="achievement-collection__search">
            <span>搜尋</span>
            <input type="search" value="${escapeHtml(state.query)}" data-role="achievement-search" placeholder="成就名稱 / 類型" />
          </label>
        </section>

        <section class="achievement-collection__list">
          ${snap.visibleAchievements.length
            ? snap.visibleAchievements.map(renderAchievementRow).join('')
            : renderEmpty()}
        </section>
      </article>
    `;
  }
}

function renderAchievementRow(entry) {
  const tierLabel = formatTier(entry.tier);
  const dateLabel = entry.unlockedAtDate
    ? `解鎖於 ${entry.unlockedAtDate}`
    : `${entry.progressPercent}%`;
  return `
    <article class="achievement-collection__item ${entry.unlocked ? 'is-unlocked' : 'is-locked'}" data-tier="${escapeHtml(entry.tier)}">
      <div class="achievement-collection__icon" aria-hidden="true">
        <strong>${escapeHtml(tierLabel.short)}</strong>
      </div>
      <div class="achievement-collection__body">
        <div class="achievement-collection__item-top">
          <div>
            <h3>${escapeHtml(entry.title)}</h3>
            <p>${escapeHtml(entry.description)}</p>
          </div>
          <span>${escapeHtml(entry.unlocked ? '已達成' : '未達成')}</span>
        </div>
        <div class="achievement-collection__meta">
          <small>${escapeHtml(entry.categoryLabel)}</small>
          <small>${escapeHtml(tierLabel.label)}</small>
          <small>${entry.points} 點</small>
          <small>${escapeHtml(dateLabel)}</small>
        </div>
        <div class="achievement-collection__mini-bar">
          <i style="width:${clamp(entry.progressPercent, 0, 100)}%"></i>
        </div>
      </div>
    </article>
  `;
}

function renderEmpty() {
  return `
    <div class="achievement-collection__empty">
      <strong>暫時沒有符合條件的成就。</strong>
      <p>換一個分類或清空搜尋，就可以回到完整收藏。</p>
    </div>
  `;
}

function formatTier(tier = '') {
  const key = clean(tier).toLowerCase();
  if (key === 'platinum') return { short: '白', label: '白金' };
  if (key === 'gold') return { short: '金', label: '金章' };
  if (key === 'silver') return { short: '銀', label: '銀章' };
  return { short: '銅', label: '銅章' };
}

function resolveElement(value, documentRef = globalThis.document) {
  if (!value && documentRef?.body) return documentRef.body;
  if (typeof value === 'string') return documentRef?.querySelector(value);
  return value ?? null;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function clean(value) {
  return String(value ?? '').trim();
}

function clamp(value, min, max) {
  const parsed = Number(value);
  return Math.max(min, Math.min(max, Number.isFinite(parsed) ? parsed : min));
}

export default {
  ACHIEVEMENT_COLLECTION_VERSION,
  ensureAchievementCollectionStyles,
  createAchievementCollection,
};
