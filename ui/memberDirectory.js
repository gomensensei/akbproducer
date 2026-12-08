import {
  createMemberResolver,
  filterMembers,
  groupMembersByGeneration,
} from '../resolver/memberResolver.js';
import {
  ensureMemberStatCardStyles,
  renderMemberDetailCard,
  renderMemberMiniCard,
} from './memberStatCards.js';

export const MEMBER_DIRECTORY_VERSION = '0.2.1';
export const MEMBER_DIRECTORY_STYLE_ID = 'akb-member-directory-styles';

const DEFAULT_LABELS = Object.freeze({
  title: '成員名冊',
  subtitle: '查看全員能力、定位與近況，點選成員即可展開詳細資料。',
  search: '搜尋',
  searchPlaceholder: '輸入姓名、暱稱、期別或編號',
  generation: '期別篩選',
  generationPlaceholder: '全部期別',
  sortBy: '排序',
  sortGeneration: '按期別',
  sortName: '按姓名',
  sortAbility: '按當前戰力',
  sortPotential: '按成長潛力',
  selectableOnly: '只看可出勤',
  showImages: '顯示照片',
  total: '總數',
  visible: '目前顯示',
  noResults: '目前找不到符合條件的成員。',
  focus: '焦點成員',
  generationAll: '全部期別',
  page: '頁',
  prevPage: '上一頁',
  nextPage: '下一頁',
});

const DEFAULT_OPTIONS = Object.freeze({
  localeBias: 'ja',
  selectableOnly: false,
  showImages: true,
  sortBy: 'generation',
  pageSize: 8,
  autoInjectStyles: true,
});

export function ensureMemberDirectoryStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(MEMBER_DIRECTORY_STYLE_ID);
  if (existing) return existing;

  const style = documentRef.createElement('style');
  style.id = MEMBER_DIRECTORY_STYLE_ID;
  style.textContent = `
    .member-directory-root {
      display: grid;
      gap: 18px;
      width: 100%;
      color: #f6f8ff;
    }
    .member-directory-shell {
      display: grid;
      gap: 18px;
    }
    .member-directory-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 18px;
      align-items: flex-start;
      padding: 20px 22px;
      border-radius: 26px;
      background: linear-gradient(145deg, rgba(21,24,34,0.94), rgba(12,14,20,0.98));
      border: 1px solid rgba(255,255,255,0.08);
      box-shadow: 0 20px 40px rgba(7, 10, 20, 0.24);
    }
    .member-directory-heading {
      display: grid;
      gap: 6px;
      min-width: 0;
    }
    .member-directory-title {
      margin: 0;
      color: #ffffff;
      font: 800 clamp(1.4rem, 1.2rem + 1vw, 2.2rem) "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-directory-subtitle {
      margin: 0;
      color: rgba(255,255,255,0.76);
      font: 600 0.96rem/1.6 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-directory-stats {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      justify-content: flex-end;
    }
    .member-directory-stat {
      min-width: 112px;
      padding: 12px 14px;
      border-radius: 18px;
      background: rgba(255,255,255,0.05);
      border: 1px solid rgba(255,255,255,0.08);
    }
    .member-directory-stat-label {
      display: block;
      margin-bottom: 4px;
      color: rgba(255,255,255,0.68);
      font: 800 0.76rem/1.2 "M PLUS Rounded 1c", "Zen Maru Gothic", "BIZ UDPGothic", "Yu Gothic", sans-serif;
      letter-spacing: 0;
      text-transform: none;
    }
    .member-directory-stat-value {
      color: #ffffff;
      font: 900 1.18rem/1.1 "M PLUS Rounded 1c", "Zen Maru Gothic", "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-directory-toolbar {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(160px, 1fr) minmax(160px, 1fr);
      gap: 12px;
      padding: 18px 20px;
      border-radius: 24px;
      background: linear-gradient(145deg, rgba(19,22,31,0.94), rgba(12,14,20,0.98));
      border: 1px solid rgba(255,255,255,0.08);
    }
    .member-directory-field {
      display: grid;
      gap: 6px;
    }
    .member-directory-field-inline {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      align-items: center;
      grid-column: 1 / -1;
    }
    .member-directory-label {
      color: rgba(255,255,255,0.7);
      font: 800 0.78rem/1.2 "M PLUS Rounded 1c", "Zen Maru Gothic", "BIZ UDPGothic", "Yu Gothic", sans-serif;
      letter-spacing: 0;
      text-transform: none;
    }
    .member-directory-input,
    .member-directory-select {
      width: 100%;
      padding: 12px 14px;
      border-radius: 16px;
      border: 1px solid rgba(255,255,255,0.1);
      background: rgba(255,255,255,0.06);
      color: #f6f8ff;
      font: 600 0.95rem/1.2 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      outline: none;
    }
    .member-directory-input::placeholder {
      color: rgba(255,255,255,0.48);
    }
    .member-directory-toggle {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: rgba(255,255,255,0.84);
      font: 700 0.9rem/1.2 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-directory-toggle input {
      accent-color: #ff5ca1;
    }
    .member-directory-generation-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .member-directory-chip {
      border: 0;
      border-radius: 999px;
      padding: 9px 13px;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.08);
      color: rgba(255,255,255,0.84);
      font: 700 0.84rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      cursor: pointer;
    }
    .member-directory-chip.is-active {
      background: linear-gradient(135deg, #ff5ca1, #34d8ff);
      color: #0f1624;
      box-shadow: 0 12px 24px rgba(255, 92, 161, 0.24);
    }
    .member-directory-body {
      display: grid;
      grid-template-columns: minmax(320px, 0.88fr) minmax(0, 1.12fr);
      gap: 18px;
      align-items: start;
      overflow: visible;
    }
    .member-directory-list-shell,
    .member-directory-detail-shell {
      display: grid;
      gap: 14px;
      padding: 18px;
      border-radius: 20px;
      background: linear-gradient(145deg, rgba(19,22,31,0.94), rgba(12,14,20,0.98));
      border: 1px solid rgba(255,255,255,0.08);
      box-shadow: 0 20px 40px rgba(7, 10, 20, 0.22);
    }
    .member-directory-list-shell {
      position: relative;
      z-index: 3;
      overflow: visible;
    }
    .member-directory-detail-shell {
      position: relative;
      z-index: 1;
    }
    .member-directory-list-head {
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      min-width: 0;
    }
    .member-directory-section-title {
      margin: 0;
      color: #ffffff;
      font: 800 1rem/1.2 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-directory-pager {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: rgba(255,255,255,0.78);
      font: 800 0.82rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      white-space: nowrap;
    }
    .member-directory-page-button {
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: 999px;
      background: rgba(255,255,255,0.1);
      color: #ffffff;
      cursor: pointer;
      font: 900 1.15rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .member-directory-page-button:disabled {
      cursor: default;
      opacity: 0.36;
    }
    .member-directory-list {
      display: grid;
      gap: 12px;
      max-height: none;
      overflow: visible;
      padding: 2px 4px 4px 2px;
    }
    .member-directory-empty {
      padding: 20px 18px;
      border-radius: 20px;
      background: rgba(255,255,255,0.05);
      border: 1px dashed rgba(255,255,255,0.14);
      color: rgba(255,255,255,0.72);
      font: 700 0.94rem/1.6 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      text-align: center;
    }
    .member-directory-root {
      color: #2f261b;
    }
    .member-directory-header,
    .member-directory-toolbar,
    .member-directory-list-shell,
    .member-directory-detail-shell {
      background: linear-gradient(135deg, rgba(255,253,247,0.98), rgba(255,248,232,0.95));
      border: 1px solid rgba(168,132,100,0.28);
      box-shadow: 0 12px 24px rgba(107,91,75,0.1);
    }
    .member-directory-title,
    .member-directory-section-title,
    .member-directory-stat-value {
      color: #2f261b;
    }
    .member-directory-subtitle,
    .member-directory-label,
    .member-directory-stat-label,
    .member-directory-toggle,
    .member-directory-pager,
    .member-directory-empty {
      color: rgba(47,38,27,0.72);
    }
    .member-directory-stat,
    .member-directory-input,
    .member-directory-select,
    .member-directory-chip,
    .member-directory-empty {
      background: rgba(255,255,255,0.58);
      border-color: rgba(168,132,100,0.24);
      color: #2f261b;
    }
    .member-directory-input::placeholder {
      color: rgba(47,38,27,0.44);
    }
    .member-directory-chip.is-active,
    .member-directory-page-button:not(:disabled) {
      background: #4c9f85 !important;
      color: #fffdf7 !important;
      box-shadow: 0 5px 0 rgba(49,109,89,0.36) !important;
      border-radius: 999px !important;
    }
    body.native-feel .member-directory-chip:not(.is-active),
    body.native-feel .member-directory-page-button:disabled {
      background: rgba(255,255,255,0.62) !important;
      color: #2f261b !important;
      border: 1px solid rgba(168,132,100,0.24) !important;
      box-shadow: none !important;
      border-radius: 999px !important;
    }
    body.native-feel .member-directory-page-button,
    body.native-feel .member-directory-chip {
      min-height: 32px !important;
    }
    body.native-feel .member-directory-page-button {
      width: 32px !important;
      height: 32px !important;
      padding: 0 !important;
    }
    body.native-feel .member-directory-list {
      padding-right: 4px !important;
    }
    @media (max-width: 1080px) {
      .member-directory-body {
        grid-template-columns: 1fr;
      }
      .member-directory-list {
        max-height: none;
      }
    }
    @media (max-width: 820px) {
      .member-directory-toolbar {
        grid-template-columns: 1fr;
      }
      .member-directory-stats {
        justify-content: flex-start;
      }
      .member-directory-list {
        padding-right: 2px;
      }
    }
  `;

  documentRef.head.appendChild(style);
  return style;
}

export function createMemberDirectory(options = {}) {
  const root = resolveElement(options.root ?? options.target ?? options.container, options.documentRef);
  if (!root) {
    throw new Error('createMemberDirectory() requires a valid root/target/container.');
  }

  if (options.autoInjectStyles !== false) {
    ensureMemberDirectoryStyles(root.ownerDocument ?? globalThis.document);
    ensureMemberStatCardStyles(root.ownerDocument ?? globalThis.document);
  }

  const labels = { ...DEFAULT_LABELS, ...(options.labels ?? {}) };
  const state = {
    labels,
    resolver: options.resolver ?? createMemberResolver(options.members ?? options.source ?? [], {
      localeBias: options.localeBias ?? DEFAULT_OPTIONS.localeBias,
    }),
    search: clean(options.initialSearch),
    generation: clean(options.initialGeneration),
    sortBy: normalizeSortBy(options.sortBy ?? DEFAULT_OPTIONS.sortBy),
    selectableOnly: options.selectableOnly ?? DEFAULT_OPTIONS.selectableOnly,
    showImages: options.showImages ?? DEFAULT_OPTIONS.showImages,
    page: 0,
    pageSize: clampInt(options.pageSize ?? DEFAULT_OPTIONS.pageSize, 4, 14),
    selectedId: clean(options.selectedId),
    onMemberClick: typeof options.onMemberClick === 'function' ? options.onMemberClick : null,
  };

  root.classList.add('member-directory-root');
  root.dataset.memberDirectoryVersion = MEMBER_DIRECTORY_VERSION;
  root.dataset.uiModule = 'member-directory';
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  root.addEventListener('click', onClick);

  render();

  return {
    version: MEMBER_DIRECTORY_VERSION,
    root,
    getVisibleMembers() {
      return buildVisibleEntries(state).map((entry) => entry.raw ?? entry);
    },
    getVisibleGroups() {
      return buildVisibleGroups(state);
    },
    setResolver(resolver, { emit = false } = {}) {
      state.resolver = resolver?.members ? resolver : createMemberResolver(resolver ?? [], {
        localeBias: DEFAULT_OPTIONS.localeBias,
      });
      state.page = 0;
      ensureSelection();
      render();
      emitChange(emit);
    },
    setMembers(source, { emit = false } = {}) {
      state.resolver = createMemberResolver(source ?? [], {
        localeBias: DEFAULT_OPTIONS.localeBias,
      });
      state.page = 0;
      ensureSelection();
      render();
      emitChange(emit);
    },
    setSearch(value, { emit = false } = {}) {
      state.search = clean(value);
      state.page = 0;
      ensureSelection();
      render();
      emitChange(emit);
    },
    setGeneration(value, { emit = false } = {}) {
      state.generation = clean(value);
      state.page = 0;
      ensureSelection();
      render();
      emitChange(emit);
    },
    setSelectedId(value, { emit = false } = {}) {
      state.selectedId = clean(value);
      ensureSelection();
      render();
      emitChange(emit);
    },
    update(nextSource, { emit = false } = {}) {
      if (Array.isArray(nextSource)) {
        state.resolver = createMemberResolver(nextSource, { localeBias: DEFAULT_OPTIONS.localeBias });
      }
      ensureSelection();
      render();
      emitChange(emit);
    },
    destroy() {
      root.removeEventListener('input', onInput);
      root.removeEventListener('change', onChange);
      root.removeEventListener('click', onClick);
      root.replaceChildren();
    },
  };

  function emitChange(emit) {
    if (emit && typeof options.onChange === 'function') options.onChange(createSnapshot(state));
  }

  function onInput(event) {
    const search = event.target.closest('[data-member-directory-search]');
    if (!search) return;
    state.search = clean(search.value);
    state.page = 0;
    ensureSelection();
    render();
  }

  function onChange(event) {
    const generation = event.target.closest('[data-member-directory-generation]');
    if (generation) {
      state.generation = clean(generation.value);
      state.page = 0;
      ensureSelection();
      render();
      return;
    }

    const sort = event.target.closest('[data-member-directory-sort]');
    if (sort) {
      state.sortBy = normalizeSortBy(sort.value);
      state.page = 0;
      ensureSelection();
      render();
      return;
    }

    const selectableOnly = event.target.closest('[data-member-directory-selectable]');
    if (selectableOnly) {
      state.selectableOnly = Boolean(selectableOnly.checked);
      state.page = 0;
      ensureSelection();
      render();
      return;
    }

    const showImages = event.target.closest('[data-member-directory-images]');
    if (showImages) {
      state.showImages = Boolean(showImages.checked);
      render();
    }
  }

  function onClick(event) {
    const chip = event.target.closest('[data-member-directory-chip]');
    if (chip) {
      state.generation = clean(chip.dataset.generation);
      state.page = 0;
      ensureSelection();
      render();
      return;
    }

    const pager = event.target.closest('[data-member-directory-page]');
    if (pager) {
      const visibleEntries = buildVisibleEntries(state);
      const totalPages = Math.max(1, Math.ceil(visibleEntries.length / state.pageSize));
      state.page = clampInt(state.page + Number(pager.dataset.memberDirectoryPage || 0), 0, totalPages - 1);
      render();
      return;
    }

    const card = event.target.closest('[data-action="select-member"]');
    if (card) {
      state.selectedId = clean(card.dataset.memberId);
      render();
      const selectedEntry = resolveSelectedEntry(state);
      if (selectedEntry && state.onMemberClick) {
        state.onMemberClick(selectedEntry.raw ?? selectedEntry, createSnapshot(state));
      }
    }
  }

  function render() {
    const visibleEntries = buildVisibleEntries(state);
    const visibleGroups = buildVisibleGroups(state, visibleEntries);
    const selectedEntry = resolveSelectedEntry(state, visibleEntries);
    const totalPages = Math.max(1, Math.ceil(visibleEntries.length / state.pageSize));
    state.page = clampInt(state.page, 0, totalPages - 1);
    const pageStart = state.page * state.pageSize;
    const pageEntries = visibleEntries.slice(pageStart, pageStart + state.pageSize);

    root.innerHTML = `
      <div class="member-directory-shell">
        <header class="member-directory-header">
          <div class="member-directory-heading">
            <h2 class="member-directory-title">${escapeHtml(labels.title)}</h2>
            <p class="member-directory-subtitle">${escapeHtml(labels.subtitle)}</p>
          </div>
          <div class="member-directory-stats">
            ${renderStatBox(labels.total, state.resolver?.members?.length ?? 0)}
            ${renderStatBox(labels.visible, visibleEntries.length)}
            ${renderStatBox(labels.focus, selectedEntry ? resolveEntryName(selectedEntry) : '—')}
          </div>
        </header>

        <section class="member-directory-toolbar">
          <label class="member-directory-field">
            <span class="member-directory-label">${escapeHtml(labels.search)}</span>
            <input class="member-directory-input" type="search" value="${escapeHtml(state.search)}" placeholder="${escapeHtml(labels.searchPlaceholder)}" data-member-directory-search>
          </label>
          <label class="member-directory-field">
            <span class="member-directory-label">${escapeHtml(labels.generation)}</span>
            <select class="member-directory-select" data-member-directory-generation>
              <option value="">${escapeHtml(labels.generationPlaceholder)}</option>
              ${buildGenerationOptions(state).map((generation) => `<option value="${escapeHtml(generation)}" ${generation === state.generation ? 'selected' : ''}>${escapeHtml(generation)}</option>`).join('')}
            </select>
          </label>
          <label class="member-directory-field">
            <span class="member-directory-label">${escapeHtml(labels.sortBy)}</span>
            <select class="member-directory-select" data-member-directory-sort>
              <option value="generation" ${state.sortBy === 'generation' ? 'selected' : ''}>${escapeHtml(labels.sortGeneration)}</option>
              <option value="name" ${state.sortBy === 'name' ? 'selected' : ''}>${escapeHtml(labels.sortName)}</option>
              <option value="ability" ${state.sortBy === 'ability' ? 'selected' : ''}>${escapeHtml(labels.sortAbility)}</option>
              <option value="potential" ${state.sortBy === 'potential' ? 'selected' : ''}>${escapeHtml(labels.sortPotential)}</option>
            </select>
          </label>
          <div class="member-directory-field-inline">
            <label class="member-directory-toggle"><input type="checkbox" ${state.selectableOnly ? 'checked' : ''} data-member-directory-selectable> ${escapeHtml(labels.selectableOnly)}</label>
            <label class="member-directory-toggle"><input type="checkbox" ${state.showImages ? 'checked' : ''} data-member-directory-images> ${escapeHtml(labels.showImages)}</label>
          </div>
        </section>

        <div class="member-directory-generation-strip">
          <button type="button" class="member-directory-chip ${state.generation ? '' : 'is-active'}" data-member-directory-chip data-generation="">${escapeHtml(labels.generationAll)}</button>
          ${buildGenerationOptions(state).map((generation) => `
            <button type="button" class="member-directory-chip ${generation === state.generation ? 'is-active' : ''}" data-member-directory-chip data-generation="${escapeHtml(generation)}">${escapeHtml(generation)}</button>
          `).join('')}
        </div>

        <section class="member-directory-body">
          <div class="member-directory-list-shell">
            <div class="member-directory-list-head">
              <h3 class="member-directory-section-title">${escapeHtml(labels.visible)} (${visibleEntries.length})</h3>
              <div class="member-directory-pager" aria-label="${escapeHtml(labels.page)}">
                <button type="button" class="member-directory-page-button" data-member-directory-page="-1" ${state.page <= 0 ? 'disabled' : ''}>‹</button>
                <span>${escapeHtml(labels.page)} ${state.page + 1} / ${totalPages}</span>
                <button type="button" class="member-directory-page-button" data-member-directory-page="1" ${state.page >= totalPages - 1 ? 'disabled' : ''}>›</button>
              </div>
            </div>
            <div class="member-directory-list">
              ${pageEntries.length > 0 ? pageEntries.map((entry) => renderMemberMiniCard(entry.raw ?? entry, { active: clean(entry.id) === clean(selectedEntry?.id), showImage: state.showImages })).join('') : `<div class="member-directory-empty">${escapeHtml(labels.noResults)}</div>`}
            </div>
          </div>
          <div class="member-directory-detail-shell">
            ${selectedEntry ? renderMemberDetailCard(selectedEntry.raw ?? selectedEntry, { showAnalysis: true, showRuntime: true }) : `<div class="member-directory-empty">${escapeHtml(labels.noResults)}</div>`}
          </div>
        </section>
      </div>
    `;
  }

  function ensureSelection() {
    const visibleEntries = buildVisibleEntries(state);
    if (visibleEntries.some((entry) => clean(entry.id) === clean(state.selectedId))) return;
    state.selectedId = clean(visibleEntries[0]?.id);
  }
}

function buildVisibleEntries(state) {
  const filtered = filterMembers(state.resolver, {
    search: state.search,
    generation: state.generation || undefined,
    selectableOnly: state.selectableOnly,
  });

  return filtered.slice().sort((left, right) => compareEntries(left, right, state.sortBy));
}

function buildVisibleGroups(state, visibleEntries = buildVisibleEntries(state)) {
  const bucket = new Map();
  visibleEntries.forEach((entry) => {
    const generation = clean(entry.generation) || '未分類';
    if (!bucket.has(generation)) {
      bucket.set(generation, { generation, members: [] });
    }
    bucket.get(generation).members.push(entry.raw ?? entry);
  });
  return [...bucket.values()];
}

function resolveSelectedEntry(state, visibleEntries = buildVisibleEntries(state)) {
  return visibleEntries.find((entry) => clean(entry.id) === clean(state.selectedId)) ?? visibleEntries[0] ?? null;
}

function createSnapshot(state) {
  return {
    search: state.search,
    generation: state.generation,
    sortBy: state.sortBy,
    selectableOnly: state.selectableOnly,
    showImages: state.showImages,
    selectedId: state.selectedId,
    visibleEntries: buildVisibleEntries(state),
    visibleGroups: buildVisibleGroups(state),
  };
}

function buildGenerationOptions(state) {
  return [...new Set((state.resolver?.members ?? []).map((entry) => clean(entry.generation)).filter(Boolean))]
    .sort((left, right) => compareText(left, right));
}

function renderStatBox(label, value) {
  return `
    <div class="member-directory-stat">
      <span class="member-directory-stat-label">${escapeHtml(label)}</span>
      <span class="member-directory-stat-value">${escapeHtml(value)}</span>
    </div>
  `;
}

function compareEntries(left, right, sortBy) {
  if (sortBy === 'name') {
    return compareText(resolveEntryName(left), resolveEntryName(right));
  }
  if (sortBy === 'ability') {
    const leftAbility = Number(left?.raw?.attributes?.current_ability ?? left?.raw?.attributes?.currentAbility ?? 0);
    const rightAbility = Number(right?.raw?.attributes?.current_ability ?? right?.raw?.attributes?.currentAbility ?? 0);
    return rightAbility - leftAbility || compareText(resolveEntryName(left), resolveEntryName(right));
  }
  if (sortBy === 'potential') {
    const leftPotential = Number(left?.raw?.attributes?.potential_ability ?? left?.raw?.attributes?.potentialAbility ?? left?.raw?.attributes?.potential ?? 0);
    const rightPotential = Number(right?.raw?.attributes?.potential_ability ?? right?.raw?.attributes?.potentialAbility ?? right?.raw?.attributes?.potential ?? 0);
    return rightPotential - leftPotential || compareText(resolveEntryName(left), resolveEntryName(right));
  }
  const genDiff = Number(left?.generationSort ?? 99) - Number(right?.generationSort ?? 99);
  if (genDiff !== 0) return genDiff;
  return compareText(resolveEntryName(left), resolveEntryName(right));
}

function resolveEntryName(entry) {
  return clean(entry?.displayName ?? entry?.names?.ja ?? entry?.profile?.name_ja ?? entry?.raw?.profile?.name_ja);
}

function normalizeSortBy(value) {
  const sortBy = clean(value).toLowerCase();
  if (['name', 'ability', 'potential'].includes(sortBy)) return sortBy;
  return 'generation';
}

function resolveElement(candidate, documentRef = globalThis.document) {
  if (candidate && typeof candidate.replaceChildren === 'function') return candidate;
  if (typeof candidate === 'string') return documentRef?.querySelector?.(candidate) ?? null;
  return null;
}

function compareText(left, right) {
  return clean(left).localeCompare(clean(right), 'ja');
}

function clean(value) {
  return String(value ?? '').trim();
}

function clampInt(value, min, max) {
  const numeric = Number.parseInt(value, 10);
  const fallback = Number.isFinite(numeric) ? numeric : min;
  return Math.max(min, Math.min(max, fallback));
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
  MEMBER_DIRECTORY_VERSION,
  MEMBER_DIRECTORY_STYLE_ID,
  ensureMemberDirectoryStyles,
  createMemberDirectory,
};
