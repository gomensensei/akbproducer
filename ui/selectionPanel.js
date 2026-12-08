/**
 * AKB48 Manager / AKB Producer
 * ui/selectionPanel.js
 *
 * 檔案責任：
 * - 提供選拔 UI
 * - 只做互動、呈現、payload 輸出
 * - 不把 UI draft state 當最終 roster schema
 */

import {
  filterMembers,
  groupMembersByGeneration,
  resolveMemberRef,
} from '../resolver/memberResolver.js';
import { getMemberStyleArchetype } from '../engine/styleTrendEngine.js';
import { createSelectionBuilder } from '../resolver/selectionBuilder.js';
import { allocateLineupSlots } from '../resolver/slotAllocator.js';

export const SELECTION_PANEL_VERSION = '0.3.1';

export const DEFAULT_SELECTION_PRESETS = Object.freeze([
  { id: 'preset_8', label: '8', slotCount: 8 },
  { id: 'preset_12', label: '12', slotCount: 12 },
  { id: 'preset_16', label: '16', slotCount: 16 },
  { id: 'preset_24', label: '24', slotCount: 24 },
]);

const DEFAULT_LABELS = Object.freeze({
  panelTitle: '選拔面板',
  title: '標題',
  titlePlaceholder: '未命名選拔',
  search: '搜尋',
  searchPlaceholder: '名字 / 暱稱 / 編號',
  generation: '整期載入',
  generationPlaceholder: '全部成員',
  schedule: '排程載入',
  schedulePlaceholder: '未選擇排程',
  noSchedules: '目前沒有可載入排程',
  slotCount: '席位數',
  frontRow: '前排席位',
  handshakeTycoon: '握手會後勤',
  handshakeIntensity: '握手強度',
  configureWelfare: '啟用後勤預算',
  securityLevel: '保安級別',
  mobility: '場內移動',
  cateringTier: '餐飲與休息',
  cateringCoverage: '供應範圍',
  laneGuidance: '列導流',
  filled: '已填',
  center: 'C 位',
  none: '未設定',
  clearAll: '清空',
  removeActive: '移除當前',
  setCenter: '設為 C 位',
  exportJson: '匯出草案',
  selectableOnly: '只顯示可用成員',
  showPhotos: '顯示照片',
  showNicknames: '顯示暱稱',
  sortGeneration: '期別排序',
  sortName: '名字排序',
  page: '頁',
  noMembers: '找不到符合條件的成員。',
  noSelection: '尚未選人。',
  handshakeNotConfigured: '未配置後勤預算。',
  handshakeUnsafeDefault: '高強度但未配置，將落入危險預設。',
  handshakeConfigReady: '已配置握手後勤。',
});

const STYLE_ID = 'akb-selection-panel-css';

export function ensureSelectionPanelStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./selectionPanel.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createSelectionPanel(options = {}) {
  const root = resolveElement(options.root ?? options.container, options.documentRef);
  if (!root) throw new Error('createSelectionPanel() requires a valid root/container.');

  if (options.autoInjectStyles !== false) {
    ensureSelectionPanelStyles(root.ownerDocument ?? globalThis.document);
  }

  const labels = { ...DEFAULT_LABELS, ...(options.labels ?? {}) };
  const core = getCoreHelpers();
  const allocator = options.slotAllocator ?? allocateLineupSlots;
  const builder =
    options.selectionBuilder ??
    createSelectionBuilder(options.resolver ?? options.members ?? options.source ?? [], {
      resolver: options.resolver,
      localeBias: 'ja',
    });

  const state = {
    labels,
    core,
    allocator,
    builder,
    resolver: builder.resolver,
    presets: normalizePresets(options.presets),
    schedules: normalizeSchedules(options.schedules),
    mode: 'manual',
    slotCount: clampInt(options.initialSlotCount ?? 16, 1, 48),
    frontRowSize: clampInt(options.initialFrontRowSize ?? 4, 0, 48),
    handshakeIntensity: clampInt(options.initialHandshakeIntensity ?? 48, 0, 100),
    handshakeConfigured: Boolean(options.initialHandshakeConfigured),
    handshakeSecurityLevel: normalizeHandshakeEnum(options.initialHandshakeSecurityLevel, ['basic', 'elite'], 'basic'),
    handshakeMobility: normalizeHandshakeEnum(options.initialHandshakeMobility, ['walk', 'scooter'], 'walk'),
    handshakeCateringTier: normalizeHandshakeEnum(options.initialHandshakeCateringTier, ['basic', 'premium'], 'basic'),
    handshakeCateringCoverage: normalizeHandshakeEnum(options.initialHandshakeCateringCoverage, ['all', 'front', 'center'], 'all'),
    handshakeLaneGuidance: normalizeHandshakeEnum(options.initialHandshakeLaneGuidance, ['none', 'balanced'], 'none'),
    draftSlots: [],
    centerId: null,
    activeSlotIndex: 0,
    title: '',
    customTitle: false,
    search: '',
    generationKey: '',
    scheduleId: '',
    presetId: '',
    sortBy: 'generation',
    selectableOnly: options.selectableOnly !== false,
    showPhotos: options.showPhotos !== false,
    showNicknames: options.showNicknames !== false,
    memberPage: 0,
    memberPageSize: clampInt(options.memberPageSize ?? 12, 6, 24),
    message: '',
    computed: {
      selection: null,
      allocation: null,
    },
  };

  state.draftSlots = new Array(state.slotCount).fill(null);

  if (options.initialSelection) {
    seedStateFromSelection(state, options.initialSelection);
  }

  rebuildComputed(state);

  root.classList.add('selection-panel-root');
  root.dataset.selectionPanelVersion = SELECTION_PANEL_VERSION;
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);

  render();

  return {
    version: SELECTION_PANEL_VERSION,
    root,
    getSelectionPayload() {
      return buildPanelPayload(state);
    },
    getLineupPayload() {
      return buildLineupPayload(state);
    },
    setResolver(resolver, { emit = true } = {}) {
      state.builder = createSelectionBuilder(resolver ?? [], {
        resolver,
        localeBias: 'ja',
      });
      state.resolver = state.builder.resolver;
      state.memberPage = 0;
      rebuildComputed(state);
      refresh('resolver', emit);
    },
    setMembers(source, { emit = true } = {}) {
      state.builder = createSelectionBuilder(source ?? [], {
        localeBias: 'ja',
      });
      state.resolver = state.builder.resolver;
      state.memberPage = 0;
      rebuildComputed(state);
      refresh('members', emit);
    },
    setSchedules(schedules, { emit = false } = {}) {
      state.schedules = normalizeSchedules(schedules);
      refresh('schedules', emit);
    },
    setSelection(selection, { emit = true } = {}) {
      seedStateFromSelection(state, selection);
      rebuildComputed(state);
      refresh('selection', emit);
    },
    clearSelection({ emit = true } = {}) {
      state.mode = 'manual';
      state.draftSlots = new Array(state.slotCount).fill(null);
      state.centerId = null;
      state.activeSlotIndex = 0;
      state.presetId = '';
      state.scheduleId = '';
      state.generationKey = '';
      state.memberPage = 0;
      state.message = labels.noSelection;
      rebuildComputed(state);
      refresh('clear', emit);
    },
    exportSelection(filename = 'selection-payload.json') {
      exportJson(buildPanelPayload(state), filename, core);
    },
    destroy() {
      root.removeEventListener('click', onClick);
      root.removeEventListener('input', onInput);
      root.removeEventListener('change', onChange);
      root.replaceChildren();
    },
  };

  function onClick(event) {
    const actionTarget = event.target.closest('[data-action]');
    if (!actionTarget || !root.contains(actionTarget)) return;
    const action = actionTarget.dataset.action;

    if (action === 'preset') {
      state.mode = 'preset';
      state.presetId = clean(actionTarget.dataset.presetId);
      state.scheduleId = '';
      state.generationKey = '';
      state.memberPage = 0;
      rebuildComputed(state);
      refresh('preset');
      return;
    }

    if (action === 'activate-slot') {
      state.activeSlotIndex = clampInt(actionTarget.dataset.slotIndex, 0, Math.max(0, state.slotCount - 1));
      refresh('focus-slot');
      return;
    }

    if (action === 'remove-slot') {
      switchToManualDraft(state);
      state.draftSlots[clampInt(actionTarget.dataset.slotIndex, 0, Math.max(0, state.slotCount - 1))] = null;
      state.message = '已移除席位成員';
      rebuildComputed(state);
      refresh('remove-slot');
      return;
    }

    if (action === 'pick-member') {
      switchToManualDraft(state);
      assignDraftMember(state, clean(actionTarget.dataset.memberId));
      rebuildComputed(state);
      refresh('pick-member');
      return;
    }

    if (action === 'remove-active') {
      switchToManualDraft(state);
      state.draftSlots[state.activeSlotIndex] = null;
      state.message = '已移除當前席位';
      rebuildComputed(state);
      refresh('remove-active');
      return;
    }

    if (action === 'set-center') {
      const current = state.computed.allocation?.slots?.[state.activeSlotIndex]?.memberId ?? null;
      if (!current) return;
      switchToManualDraft(state);
      state.centerId = current;
      state.message = `${getMemberDisplayName(state, current)} 已設為 C 位`;
      rebuildComputed(state);
      refresh('set-center');
      return;
    }

    if (action === 'clear-all') {
      state.mode = 'manual';
      state.draftSlots = new Array(state.slotCount).fill(null);
      state.centerId = null;
      state.message = labels.noSelection;
      state.memberPage = 0;
      rebuildComputed(state);
      refresh('clear-all');
      return;
    }

    if (action === 'export-json') {
      exportJson(buildPanelPayload(state), 'selection-payload.json', core);
      return;
    }

    if (action === 'member-page') {
      const visibleMembers = getVisibleMembers(state);
      const totalPages = Math.max(1, Math.ceil(visibleMembers.length / state.memberPageSize));
      state.memberPage = clampInt(state.memberPage + clampInt(actionTarget.dataset.direction, -1, 1), 0, totalPages - 1);
      render();
    }
  }

  function onInput(event) {
    const target = event.target;
    if (!target || target.tagName !== 'INPUT') return;

    if (target.name === 'title') {
      state.title = clean(target.value);
      state.customTitle = Boolean(state.title);
      if (!state.title) {
        state.customTitle = false;
        target.value = resolveDisplayTitle(state);
      }
      rebuildComputed(state);
      renderSummaryCanvas();
      emitChange('title');
      return;
    }
    if (target.name === 'search') {
      state.search = clean(target.value);
      state.memberPage = 0;
      render();
      emitChange('search');
      return;
    }

    if (target.name === 'handshakeConfigured') {
      state.handshakeConfigured = Boolean(target.checked);
      render();
      emitChange('handshakeConfigured');
      return;
    }

    if (target.name === 'selectableOnly') {
      state.selectableOnly = Boolean(target.checked);
      state.memberPage = 0;
      rebuildComputed(state);
      render();
      emitChange('toggle-selectable');
      return;
    }

    if (target.name === 'showPhotos') {
      state.showPhotos = Boolean(target.checked);
      render();
      emitChange('toggle-photos');
      return;
    }

    if (target.name === 'showNicknames') {
      state.showNicknames = Boolean(target.checked);
      render();
      emitChange('toggle-nicknames');
      return;
    }

    if (target.type === 'range' && typeof core.initSliderDebounce !== 'function') {
      updateRange(target);
    }
  }

  function onChange(event) {
    const target = event.target;
    if (!target) return;

    if (target.tagName === 'SELECT') {
      if (target.name === 'generation') {
        state.generationKey = clean(target.value);
        state.scheduleId = '';
        state.presetId = '';
        state.mode = state.generationKey ? 'generation' : 'manual';
        state.memberPage = 0;
        rebuildComputed(state);
        refresh('generation');
        return;
      }

      if (target.name === 'schedule') {
        state.scheduleId = clean(target.value);
        state.generationKey = '';
        state.presetId = '';
        state.mode = state.scheduleId ? 'schedule' : 'manual';
        state.memberPage = 0;
        rebuildComputed(state);
        refresh('schedule');
        return;
      }

      if (target.name === 'sortBy') {
        state.sortBy = clean(target.value) || 'generation';
        state.memberPage = 0;
        rebuildComputed(state);
        render();
        emitChange('sort');
        return;
      }

      if (target.name === 'handshakeSecurityLevel') {
        state.handshakeSecurityLevel = normalizeHandshakeEnum(target.value, ['basic', 'elite'], 'basic');
        render();
        emitChange('handshakeSecurityLevel');
        return;
      }

      if (target.name === 'handshakeMobility') {
        state.handshakeMobility = normalizeHandshakeEnum(target.value, ['walk', 'scooter'], 'walk');
        render();
        emitChange('handshakeMobility');
        return;
      }

      if (target.name === 'handshakeCateringTier') {
        state.handshakeCateringTier = normalizeHandshakeEnum(target.value, ['basic', 'premium'], 'basic');
        render();
        emitChange('handshakeCateringTier');
        return;
      }

      if (target.name === 'handshakeCateringCoverage') {
        state.handshakeCateringCoverage = normalizeHandshakeEnum(target.value, ['all', 'front', 'center'], 'all');
        render();
        emitChange('handshakeCateringCoverage');
        return;
      }

      if (target.name === 'handshakeLaneGuidance') {
        state.handshakeLaneGuidance = normalizeHandshakeEnum(target.value, ['none', 'balanced'], 'none');
        render();
        emitChange('handshakeLaneGuidance');
      }
    }

    if (target.tagName === 'INPUT' && target.type === 'range') {
      updateRange(target);
    }
  }

  function updateRange(target) {
    if (target.name === 'slotCount') {
      state.slotCount = clampInt(target.value, 1, 48);
      state.draftSlots = resizeSlots(state.draftSlots, state.slotCount);
      state.frontRowSize = clampInt(state.frontRowSize, 0, state.slotCount);
      rebuildComputed(state);
      refresh('slotCount');
      return;
    }

    if (target.name === 'frontRowSize') {
      state.frontRowSize = clampInt(target.value, 0, state.slotCount);
      rebuildComputed(state);
      refresh('frontRow');
      return;
    }

    if (target.name === 'handshakeIntensity') {
      state.handshakeIntensity = clampInt(target.value, 0, 100);
      render();
      emitChange('handshakeIntensity');
    }
  }

  function refresh(reason, emit = true) {
    render();
    if (emit) emitChange(reason);
  }

  function render() {
    const visibleMembers = getVisibleMembers(state);
    const memberTotalPages = Math.max(1, Math.ceil(visibleMembers.length / state.memberPageSize));
    state.memberPage = clampInt(state.memberPage, 0, memberTotalPages - 1);
    const memberPageStart = state.memberPage * state.memberPageSize;
    const pagedMembers = visibleMembers.slice(memberPageStart, memberPageStart + state.memberPageSize);
    const groups = groupMembersByGeneration(state.resolver, {
      selectableOnly: state.selectableOnly,
    });
    const allocation = state.computed.allocation;
    const selectedIds = new Set(state.computed.selection?.selectedIds ?? []);
    const handshakePlan = buildHandshakePlanPayload(state);
    const handshakeRequired = isHandshakeRequired(state);
    const handshakeRisk = describeHandshakeRisk(state, handshakePlan);
    const handshakeDisabled = state.handshakeConfigured ? '' : ' disabled';

    root.innerHTML = `
      <div class="selection-panel__shell">
        <section class="selection-panel__summary apple-glass-3d hover-glow">
          <canvas class="selection-panel__summary-canvas allow-save" data-role="summary-canvas"></canvas>
          <div class="selection-panel__summary-meta">
            <div class="selection-panel__summary-kpi"><span>${labels.filled}</span><strong>${allocation?.filledSlotCount ?? 0} / ${state.slotCount}</strong></div>
            <div class="selection-panel__summary-kpi"><span>${labels.center}</span><strong>${escapeHtml(getMemberDisplayName(state, state.computed.selection?.centerId) || labels.none)}</strong></div>
            <div class="selection-panel__summary-kpi"><span>模式</span><strong>${escapeHtml(formatSelectionMode(state.computed.selection?.mode || state.mode))}</strong></div>
            <div class="selection-panel__summary-kpi"><span>警告</span><strong>${(state.computed.selection?.warnings?.length ?? 0) + (state.computed.selection?.conflicts?.length ?? 0)}</strong></div>
            <p class="selection-panel__message">${escapeHtml(state.message)}</p>
          </div>
        </section>

        <section class="selection-panel__controls apple-glass-3d">
          <div class="selection-panel__field">
            <label>${labels.title}</label>
            <input class="selection-panel__input" name="title" value="${escapeHtml(resolveDisplayTitle(state))}" placeholder="${escapeHtml(labels.titlePlaceholder)}" />
          </div>
          <div class="selection-panel__field">
            <label>${labels.panelTitle}</label>
            <div class="selection-panel__preset-row">
              ${state.presets.map((preset) => `<button type="button" class="selection-panel__button${preset.id === state.presetId && state.mode === 'preset' ? ' is-active' : ''}" data-action="preset" data-preset-id="${escapeHtml(preset.id)}">${escapeHtml(preset.label)}</button>`).join('')}
            </div>
          </div>
          <div class="selection-panel__control-grid">
            <div class="selection-panel__field">
              <label>${labels.generation}</label>
              <select class="selection-panel__select" name="generation">
                <option value="">${escapeHtml(labels.generationPlaceholder)}</option>
                ${groups.map((group) => `<option value="${escapeHtml(group.generation)}"${group.generation === state.generationKey ? ' selected' : ''}>${escapeHtml(group.generation)} (${group.members.length})</option>`).join('')}
              </select>
            </div>
            <div class="selection-panel__field">
              <label>${labels.schedule}</label>
              <select class="selection-panel__select" name="schedule">
                <option value="">${escapeHtml(state.schedules.length ? labels.schedulePlaceholder : labels.noSchedules)}</option>
                ${state.schedules.map((schedule) => `<option value="${escapeHtml(schedule.id)}"${schedule.id === state.scheduleId ? ' selected' : ''}>${escapeHtml(schedule.autoTitle)}</option>`).join('')}
              </select>
            </div>
            <div class="selection-panel__field">
              <label>${labels.search}</label>
              <input class="selection-panel__input" name="search" value="${escapeHtml(state.search)}" placeholder="${escapeHtml(labels.searchPlaceholder)}" />
            </div>
            <div class="selection-panel__field">
              <label>排序</label>
              <select class="selection-panel__select" name="sortBy">
                <option value="generation"${state.sortBy === 'generation' ? ' selected' : ''}>${labels.sortGeneration}</option>
                <option value="name"${state.sortBy === 'name' ? ' selected' : ''}>${labels.sortName}</option>
              </select>
            </div>
            <div class="selection-panel__field">
              <label>${labels.slotCount}: ${state.slotCount}</label>
              <input type="range" name="slotCount" min="1" max="48" value="${state.slotCount}" />
            </div>
            <div class="selection-panel__field">
              <label>${labels.frontRow}: ${state.frontRowSize}</label>
              <input type="range" name="frontRowSize" min="0" max="${state.slotCount}" value="${state.frontRowSize}" />
            </div>
          </div>
          <div class="selection-panel__toggle-row">
            <label><input type="checkbox" name="selectableOnly"${state.selectableOnly ? ' checked' : ''} /> ${labels.selectableOnly}</label>
            <label><input type="checkbox" name="showPhotos"${state.showPhotos ? ' checked' : ''} /> ${labels.showPhotos}</label>
            <label><input type="checkbox" name="showNicknames"${state.showNicknames ? ' checked' : ''} /> ${labels.showNicknames}</label>
          </div>
          <div class="selection-panel__ops-shell">
            <div class="selection-panel__section-head">
              <div><h3>${labels.handshakeTycoon}</h3><p>${handshakeRequired ? '高強度已觸發後勤壓力' : '可預先排練發售活動握手配置'}</p></div>
            </div>
            <div class="selection-panel__ops-grid">
              <div class="selection-panel__field">
                <label>${labels.handshakeIntensity}: ${state.handshakeIntensity}</label>
                <input type="range" name="handshakeIntensity" min="0" max="100" value="${state.handshakeIntensity}" />
              </div>
              <div class="selection-panel__field">
                <label>${labels.configureWelfare}</label>
                <label class="selection-panel__toggle-pill"><input type="checkbox" name="handshakeConfigured"${state.handshakeConfigured ? ' checked' : ''} /> ${state.handshakeConfigured ? '已啟用' : '未啟用'}</label>
              </div>
              <div class="selection-panel__field">
                <label>${labels.securityLevel}</label>
                <select class="selection-panel__select" name="handshakeSecurityLevel"${handshakeDisabled}>
                  <option value="basic"${state.handshakeSecurityLevel === 'basic' ? ' selected' : ''}>基礎保安 (免費)</option>
                  <option value="elite"${state.handshakeSecurityLevel === 'elite' ? ' selected' : ''}>特種黑衣保安 (-￥2,000,000)</option>
                </select>
              </div>
              <div class="selection-panel__field">
                <label>${labels.mobility}</label>
                <select class="selection-panel__select" name="handshakeMobility"${handshakeDisabled}>
                  <option value="walk"${state.handshakeMobility === 'walk' ? ' selected' : ''}>徒步 (免費)</option>
                  <option value="scooter"${state.handshakeMobility === 'scooter' ? ' selected' : ''}>電動滑板車 (-￥500,000)</option>
                </select>
              </div>
              <div class="selection-panel__field">
                <label>${labels.cateringTier}</label>
                <select class="selection-panel__select" name="handshakeCateringTier"${handshakeDisabled}>
                  <option value="basic"${state.handshakeCateringTier === 'basic' ? ' selected' : ''}>白開水與飯糰 (免費)</option>
                  <option value="premium"${state.handshakeCateringTier === 'premium' ? ' selected' : ''}>高級外燴與按摩椅</option>
                </select>
              </div>
              <div class="selection-panel__field">
                <label>${labels.cateringCoverage}</label>
                <select class="selection-panel__select" name="handshakeCateringCoverage"${handshakeDisabled}>
                  <option value="all"${state.handshakeCateringCoverage === 'all' ? ' selected' : ''}>全員供應</option>
                  <option value="front"${state.handshakeCateringCoverage === 'front' ? ' selected' : ''}>只限前排</option>
                  <option value="center"${state.handshakeCateringCoverage === 'center' ? ' selected' : ''}>只限 C 位</option>
                </select>
              </div>
              <div class="selection-panel__field">
                <label>${labels.laneGuidance}</label>
                <select class="selection-panel__select" name="handshakeLaneGuidance"${handshakeDisabled}>
                  <option value="none"${state.handshakeLaneGuidance === 'none' ? ' selected' : ''}>不導流 (免費)</option>
                  <option value="balanced"${state.handshakeLaneGuidance === 'balanced' ? ' selected' : ''}>按票面成員及部次增派引導 (-￥800,000)</option>
                </select>
              </div>
            </div>
            <div class="selection-panel__ops-kpis">
              <div class="selection-panel__ops-kpi">
                <span>需要後勤</span>
                <strong>${handshakePlan.required ? '是' : '否'}</strong>
              </div>
              <div class="selection-panel__ops-kpi">
                <span>已配置</span>
                <strong>${state.handshakeConfigured ? '是' : '否'}</strong>
              </div>
              <div class="selection-panel__ops-kpi">
                <span>預算</span>
                <strong>${formatYen(handshakePlan.estimatedCost)}</strong>
              </div>
              <div class="selection-panel__ops-kpi">
                <span>風險</span>
                <strong>${escapeHtml(handshakeRisk)}</strong>
              </div>
            </div>
            <p class="selection-panel__ops-note">${escapeHtml(resolveHandshakeMessage(state, labels, handshakePlan))}</p>
          </div>
        </section>

        <section class="selection-panel__workspace">
          <article class="selection-panel__grid-panel apple-glass-3d">
            <div class="selection-panel__section-head">
              <div><h3>排位表</h3><p>目前席位 ${state.activeSlotIndex + 1}</p></div>
              <div class="selection-panel__action-row">
                <button type="button" class="selection-panel__button" data-action="remove-active">${labels.removeActive}</button>
                <button type="button" class="selection-panel__button is-accent" data-action="set-center">${labels.setCenter}</button>
              </div>
            </div>
            <div class="selection-panel__slot-grid">
              ${(allocation?.slots ?? []).map((slot) => renderSlot(slot, state)).join('')}
            </div>
          </article>

          <article class="selection-panel__browser-panel apple-glass-3d">
            <div class="selection-panel__section-head">
              <div><h3>成員候選</h3><p>顯示 ${pagedMembers.length} / 符合 ${visibleMembers.length} / 全員 ${state.resolver.members.length}</p></div>
              <div class="selection-panel__pager" aria-label="${labels.page}">
                <button type="button" class="selection-panel__button" data-action="member-page" data-direction="-1" ${state.memberPage <= 0 ? 'disabled' : ''}>‹</button>
                <span>${labels.page} ${state.memberPage + 1} / ${memberTotalPages}</span>
                <button type="button" class="selection-panel__button" data-action="member-page" data-direction="1" ${state.memberPage >= memberTotalPages - 1 ? 'disabled' : ''}>›</button>
              </div>
            </div>
            <div class="selection-panel__member-grid">
              ${pagedMembers.length ? pagedMembers.map((member) => renderMemberCard(member, selectedIds.has(member.id), state)).join('') : `<div class="selection-panel__empty">${labels.noMembers}</div>`}
            </div>
          </article>
        </section>

        <section class="selection-panel__footer apple-glass-3d">
          <button type="button" class="selection-panel__button" data-action="clear-all">${labels.clearAll}</button>
          <button type="button" class="selection-panel__button is-accent" data-action="export-json">${labels.exportJson}</button>
        </section>
      </div>
    `;

    if (typeof core.initSliderDebounce === 'function') {
      core.initSliderDebounce((evt) => {
        if (!root.contains(evt.target)) return;
        if (evt.target.name === 'slotCount' || evt.target.name === 'frontRowSize') updateRange(evt.target);
      });
    }

    renderSummaryCanvas();
  }

  function renderSummaryCanvas() {
    const canvas = root.querySelector('[data-role="summary-canvas"]');
    if (!canvas) return;

    const width = Math.max(320, Math.floor(canvas.getBoundingClientRect().width || 480));
    const height = 168;
    const ctx = initCanvas(canvas, width, height, core);
    const centerMember = getMemberById(state, state.computed.selection?.centerId);
    const colors = centerMember?.colorHexes?.slice(0, 3) || ['#ff7cab', '#ffd8e8', '#87d9ff'];
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    colors.forEach((color, index) => gradient.addColorStop(index / Math.max(colors.length - 1, 1), color));
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(12, 12, width - 24, height - 24);

    const title = resolveDisplayTitle(state);
    const filled = `${state.computed.selection?.selectedIds?.length ?? 0} / ${state.slotCount} ${labels.filled}`;
    const center = `${labels.center}: ${centerMember?.displayName || labels.none}`;

    if (typeof core.drawInfoGraphicText === 'function') {
      core.drawInfoGraphicText(ctx, width / 2, height / 2, [
        { text: title, font: '700 24px "Noto Sans JP", sans-serif', color: '#fff', h: 28, gap: 10 },
        { text: filled, font: '600 14px "Noto Sans JP", sans-serif', color: 'rgba(255,255,255,0.95)', h: 18, gap: 6 },
        { text: center, font: '500 13px "Noto Sans JP", sans-serif', color: 'rgba(255,255,255,0.88)', h: 16, gap: 0 },
      ]);
      return;
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '700 24px "Noto Sans JP", sans-serif';
    ctx.fillText(title, width / 2, 64);
    ctx.font = '600 14px "Noto Sans JP", sans-serif';
    ctx.fillText(filled, width / 2, 98);
    ctx.font = '500 13px "Noto Sans JP", sans-serif';
    ctx.fillText(center, width / 2, 122);
  }

  function emitChange(reason) {
    const payload = buildPanelPayload(state);
    const lineup = buildLineupPayload(state, payload);
    options.onSelectionChange?.(payload, { reason, lineup });
    if (typeof CustomEvent === 'function') {
      root.dispatchEvent(new CustomEvent('selectionpanel:change', { detail: { reason, payload, lineup } }));
    }
  }
}
function switchToManualDraft(state) {
  if (state.mode === 'manual') return;
  state.mode = 'manual';
  state.presetId = '';
  state.scheduleId = '';
  state.generationKey = '';
  state.draftSlots = resizeSlots(state.computed.selection?.selectedIds ?? [], state.slotCount);
}

function assignDraftMember(state, memberId) {
  const existingIndex = state.draftSlots.findIndex((value) => value === memberId);
  if (existingIndex >= 0) {
    state.activeSlotIndex = existingIndex;
    state.message = `${getMemberDisplayName(state, memberId)} 已在席位 ${existingIndex + 1}`;
    return;
  }

  const targetIndex = clampInt(state.activeSlotIndex, 0, Math.max(0, state.slotCount - 1));
  state.draftSlots[targetIndex] = memberId;
  if (!state.centerId) state.centerId = memberId;
  state.activeSlotIndex = findNextEmptySlot(state.draftSlots, targetIndex + 1);
  state.message = `已加入 ${getMemberDisplayName(state, memberId)}`;
}

function rebuildComputed(state) {
  const selection = buildSelectionFromState(state);
  state.computed.selection = selection;
  state.computed.allocation = state.allocator({
    selectedMemberIds: selection.selectedIds,
    slotCount: selection.slotCount,
    frontRowSize: selection.frontRowSize,
    centerMemberId: selection.centerId,
    backupMemberIds: selection.backupIds,
  });
  state.slotCount = selection.slotCount;
  state.frontRowSize = selection.frontRowSize;
  state.centerId = selection.centerId;
  state.draftSlots = resizeSlots(selection.selectedIds, selection.slotCount);
  state.activeSlotIndex = clampInt(state.activeSlotIndex, 0, Math.max(0, selection.slotCount - 1));
  if (!state.customTitle) state.title = selection.title || resolveAutoTitle(state);
  if (!state.message) state.message = buildSelectionMessage(selection);
}

function buildSelectionFromState(state) {
  const shared = {
    title: state.customTitle ? state.title : '',
    slotCount: state.slotCount,
    frontRowSize: state.frontRowSize,
    selectableOnly: state.selectableOnly,
    sortBy: state.sortBy,
  };

  if (state.mode === 'preset') {
    const preset = state.presets.find((item) => item.id === state.presetId) ?? state.presets[0] ?? DEFAULT_SELECTION_PRESETS[2];
    return state.builder.buildPreset({
      ...shared,
      mode: 'preset',
      preset,
      selectedRefs: state.draftSlots.filter(Boolean),
      centerRef: state.centerId,
    });
  }

  if (state.mode === 'generation' && state.generationKey) {
    return state.builder.buildGeneration({
      ...shared,
      mode: 'generation',
      generation: state.generationKey,
      centerRef: state.centerId,
    });
  }

  if (state.mode === 'schedule' && state.scheduleId) {
    const schedule = state.schedules.find((item) => item.id === state.scheduleId) ?? { memberRefs: [] };
    return state.builder.buildSchedule({
      ...shared,
      mode: 'schedule',
      schedule,
      centerRef: state.centerId,
    });
  }

  return state.builder.buildManual({
    ...shared,
    mode: 'manual',
    selectedRefs: state.draftSlots.filter(Boolean),
    centerRef: state.centerId,
  });
}

function buildPanelPayload(state) {
  const selection = state.computed.selection;
  const allocation = state.computed.allocation;
  const handshakeDraft = buildHandshakeDraft(state);
  const handshakePlan = state.handshakeConfigured ? buildHandshakePlanPayload(state) : null;
  return {
    version: SELECTION_PANEL_VERSION,
    title: selection.title,
    mode: selection.mode,
    slotCount: selection.slotCount,
    frontRowSize: selection.frontRowSize,
    centerId: selection.centerId,
    selectedMemberIds: [...selection.selectedIds],
    selectedMembers: selection.selectedMembers.map((member) => ({ ...member })),
    frontIds: [...selection.frontRowIds],
    underIds: [...selection.underIds],
    backupIds: [...selection.backupIds],
    warnings: selection.warnings.map((item) => ({ ...item })),
    conflicts: selection.conflicts.map((item) => ({ ...item })),
    slots: allocation.allSlots.map((slot) => ({
      slotIndex: slot.slotIndex,
      role: slot.role,
      lane: slot.lane,
      memberId: slot.memberId,
      rowIndex: slot.rowIndex,
      rowSlotIndex: slot.rowSlotIndex,
      rowSize: slot.rowSize,
      rowOffset: slot.rowOffset,
    })),
    filters: {
      search: state.search,
      generation: state.generationKey,
      sortBy: state.sortBy,
      selectableOnly: state.selectableOnly,
    },
    handshakeIntensity: state.handshakeIntensity,
    handshakeConfigured: state.handshakeConfigured,
    handshakeDraft,
    handshakePlan,
    handshakeOps: handshakePlan ? { ...handshakePlan } : null,
    ui: {
      activeSlotIndex: state.activeSlotIndex,
      customTitle: state.customTitle,
      draftSlots: [...state.draftSlots],
    },
  };
}

function buildLineupPayload(state, payload = null) {
  const source = payload ?? buildPanelPayload(state);
  return {
    title: source.title,
    centerId: source.centerId,
    frontIds: [...source.frontIds],
    senbatsuIds: [...source.selectedMemberIds],
    targetSenbatsuSize: source.selectedMemberIds.length || source.slotCount,
    underIds: [...source.underIds],
    backupIds: [...source.backupIds],
    handshakeIntensity: source.handshakeIntensity,
    handshakeConfigured: source.handshakeConfigured,
    handshakePlan: source.handshakePlan ? { ...source.handshakePlan } : null,
    handshakeOps: source.handshakeOps ? { ...source.handshakeOps } : null,
    warnings: [...source.warnings],
    conflicts: [...source.conflicts],
    slotAssignments: [...source.slots],
  };
}

function renderSlot(slot, state) {
  const member = getMemberById(state, slot.memberId);
  const gradient = member?.colorHexes?.length ? `style="--panel-gradient:${escapeHtml(toGradient(member.colorHexes))}"` : '';
  const active = slot.slotIndex === state.activeSlotIndex ? ' is-active' : '';
  const center = slot.role === 'center' ? ' is-center' : '';
  const archetype = member ? getMemberStyleArchetype(member.raw ?? member) : null;
  const badges = member
    ? [
        `<span class="selection-panel__badge">${escapeHtml(formatSlotRole(slot.role))}</span>`,
        archetype ? `<span class="selection-panel__badge">${escapeHtml(archetype.shortLabel)}</span>` : '',
      ].join('')
    : '';
  return `
    <button type="button" class="selection-panel__slot apple-glass-3d hover-glow cq-card${active}${center}" data-action="activate-slot" data-slot-index="${slot.slotIndex ?? 0}" ${gradient}>
      <div class="selection-panel__slot-top">
        <span>#${slot.slotIndex != null ? slot.slotIndex + 1 : '-'}</span>
        ${member ? `<span class="selection-panel__slot-remove" data-action="remove-slot" data-slot-index="${slot.slotIndex ?? 0}" role="button" tabindex="0">×</span>` : ''}
      </div>
      ${member ? `
        <div class="selection-panel__slot-body">
          ${state.showPhotos ? renderAvatar(member, 'selection-panel__avatar float-anim') : ''}
          <strong class="cq-title">${escapeHtml(member.displayName)}</strong>
          ${state.showNicknames && member.names.nickname ? `<span>${escapeHtml(member.names.nickname)}</span>` : ''}
          <span>${escapeHtml(member.generation || '')}</span>
          <div class="selection-panel__colors">${renderColors(member.colorHexes)}</div>
          <div class="selection-panel__badges">${badges}</div>
        </div>
      ` : `<div class="selection-panel__slot-empty">${escapeHtml(state.labels.none)}</div>`}
    </button>
  `;
}

function renderMemberCard(member, selected, state) {
  const gradient = member.colorHexes?.length ? `style="--panel-gradient:${escapeHtml(toGradient(member.colorHexes))}"` : '';
  const archetype = getMemberStyleArchetype(member.raw ?? member);
  return `
    <button type="button" class="selection-panel__member-card apple-glass-3d hover-glow cq-card${selected ? ' is-selected' : ''}" data-action="pick-member" data-member-id="${escapeHtml(member.id)}" ${gradient}>
      <div class="selection-panel__member-head">
        ${state.showPhotos ? renderAvatar(member, 'selection-panel__avatar float-anim is-small') : ''}
        <div class="selection-panel__member-copy cq-padding">
          <strong class="cq-title">${escapeHtml(member.displayName)}</strong>
          <span>${escapeHtml(member.generation || '')}</span>
          ${state.showNicknames && member.names.nickname ? `<span>${escapeHtml(member.names.nickname)}</span>` : ''}
          ${member.personality?.mbtiLabel ? `<span>${escapeHtml(member.personality.mbtiLabel)}</span>` : ''}
        </div>
      </div>
      <div class="selection-panel__member-foot">
        <div class="selection-panel__colors">${renderColors(member.colorHexes)}</div>
        ${archetype ? `<span class="selection-panel__badge">${escapeHtml(archetype.shortLabel)}</span>` : ''}
        ${selected ? '<span class="selection-panel__badge">已選</span>' : ''}
      </div>
    </button>
  `;
}

function renderAvatar(member, className) {
  const url = clean(member?.raw?.media?.portraitUrl ?? member?.raw?.profile?.image ?? '');
  if (url) return `<img class="${escapeHtml(className)}" src="${escapeHtml(url)}" alt="${escapeHtml(member.displayName)}" loading="lazy" />`;
  return `<div class="${escapeHtml(className)} selection-panel__avatar-fallback">${escapeHtml((member.displayName || '?').slice(0, 2))}</div>`;
}

function getVisibleMembers(state) {
  return filterMembers(state.resolver, {
    search: state.search,
    generation: state.generationKey || undefined,
    selectableOnly: state.selectableOnly,
    sortBy: state.sortBy,
  });
}
function normalizeSchedules(list = []) {
  return (Array.isArray(list) ? list : []).map((item, index) => ({
    id: clean(item.id || `schedule_${index + 1}`),
    autoTitle: [clean(item.date), clean(item.title || item.performance || item.name || '排程選拔')].filter(Boolean).join(' '),
    memberRefs: normalizeScheduleMemberRefs(item),
  }));
}

function normalizeScheduleMemberRefs(schedule) {
  if (Array.isArray(schedule.memberIds)) return schedule.memberIds.map(String);
  if (!Array.isArray(schedule.members)) return [];
  return schedule.members.map((item) => {
    if (typeof item === 'string' || typeof item === 'number') return String(item);
    return String(item.id ?? item.officialId ?? item.name_ja ?? item.name ?? '');
  }).filter(Boolean);
}

function normalizePresets(list = DEFAULT_SELECTION_PRESETS) {
  return (Array.isArray(list) ? list : DEFAULT_SELECTION_PRESETS).map((item, index) => ({
    id: clean(item.id || `preset_${index + 1}`),
    label: clean(item.label || `${item.slotCount}`),
    slotCount: clampInt(item.slotCount, 1, 48),
  }));
}

function seedStateFromSelection(state, selection = {}) {
  const handshakeSeed =
    (selection.handshakePlan && typeof selection.handshakePlan === 'object' && !Array.isArray(selection.handshakePlan) ? selection.handshakePlan : null) ??
    (selection.handshakeOps && typeof selection.handshakeOps === 'object' && !Array.isArray(selection.handshakeOps) ? selection.handshakeOps : null) ??
    (selection.handshakeDraft && typeof selection.handshakeDraft === 'object' && !Array.isArray(selection.handshakeDraft) ? selection.handshakeDraft : null) ??
    (selection.welfareBudget && typeof selection.welfareBudget === 'object' && !Array.isArray(selection.welfareBudget) ? selection.welfareBudget : null);
  state.mode = inferMode(selection.mode, selection);
  state.slotCount = clampInt(selection.slotCount ?? state.slotCount, 1, 48);
  state.frontRowSize = clampInt(selection.frontRowSize ?? state.frontRowSize, 0, state.slotCount);
  state.title = clean(selection.title);
  state.customTitle = Boolean(state.title);
  state.centerId = clean(selection.centerId ?? selection.centerRef ?? '');
  state.presetId = clean(selection.presetId ?? selection.preset?.id ?? '');
  state.scheduleId = clean(selection.scheduleId ?? selection.schedule?.id ?? '');
  state.generationKey = clean(selection.generation ?? selection.generationKey ?? '');
  state.draftSlots = resizeSlots(selection.selectedMemberIds ?? selection.memberIds ?? selection.senbatsuIds ?? [], state.slotCount);
  state.handshakeIntensity = clampInt(selection.handshakeIntensity ?? selection.single?.handshakeIntensity ?? state.handshakeIntensity, 0, 100);
  state.handshakeConfigured = selection.handshakeConfigured === true || Boolean(handshakeSeed?.configured);
  state.handshakeSecurityLevel = normalizeHandshakeEnum(handshakeSeed?.securityLevel ?? state.handshakeSecurityLevel, ['basic', 'elite'], 'basic');
  state.handshakeMobility = normalizeHandshakeEnum(handshakeSeed?.mobility ?? state.handshakeMobility, ['walk', 'scooter'], 'walk');
  state.handshakeCateringTier = normalizeHandshakeEnum(handshakeSeed?.cateringTier ?? state.handshakeCateringTier, ['basic', 'premium'], 'basic');
  state.handshakeCateringCoverage = normalizeHandshakeEnum(handshakeSeed?.cateringCoverage ?? state.handshakeCateringCoverage, ['all', 'front', 'center'], 'all');
  state.handshakeLaneGuidance = normalizeHandshakeEnum(handshakeSeed?.laneGuidance ?? state.handshakeLaneGuidance, ['none', 'balanced'], 'none');
}

function buildHandshakeDraft(state) {
  return {
    securityLevel: normalizeHandshakeEnum(state.handshakeSecurityLevel, ['basic', 'elite'], 'basic'),
    mobility: normalizeHandshakeEnum(state.handshakeMobility, ['walk', 'scooter'], 'walk'),
    cateringTier: normalizeHandshakeEnum(state.handshakeCateringTier, ['basic', 'premium'], 'basic'),
    cateringCoverage: normalizeHandshakeEnum(state.handshakeCateringCoverage, ['all', 'front', 'center'], 'all'),
    laneGuidance: normalizeHandshakeEnum(state.handshakeLaneGuidance, ['none', 'balanced'], 'none'),
  };
}

function buildHandshakePlanPayload(state) {
  const draft = buildHandshakeDraft(state);
  return {
    configured: Boolean(state.handshakeConfigured),
    required: isHandshakeRequired(state),
    estimatedCost: estimateHandshakePlanCost(draft),
    ...draft,
  };
}

function isHandshakeRequired(state) {
  return clampInt(state.handshakeIntensity, 0, 100) >= 70;
}

function resolveHandshakeMessage(state, labels, handshakePlan) {
  if (!state.handshakeConfigured && handshakePlan.required) {
    return labels.handshakeUnsafeDefault;
  }
  if (!state.handshakeConfigured) {
    return labels.handshakeNotConfigured;
  }
  return labels.handshakeConfigReady;
}

function describeHandshakeRisk(state, handshakePlan) {
  if (!state.handshakeConfigured && handshakePlan.required) return '危險預設';
  if (!state.handshakeConfigured) return '未規劃';

  let score = 0;
  if (handshakePlan.securityLevel === 'elite') score += 1;
  if (handshakePlan.mobility === 'scooter') score += 1;
  if (handshakePlan.cateringTier === 'premium') score += handshakePlan.cateringCoverage === 'all' ? 2 : 1;
  if (handshakePlan.laneGuidance === 'balanced') score += 1;

  if (score >= 5) return '豪華';
  if (score >= 3) return '穩定';
  if (score >= 1) return '偏危險';
  return '硬扛';
}

function estimateHandshakePlanCost(plan = {}) {
  const securityLevel = normalizeHandshakeEnum(plan.securityLevel, ['basic', 'elite'], 'basic');
  const mobility = normalizeHandshakeEnum(plan.mobility, ['walk', 'scooter'], 'walk');
  const cateringTier = normalizeHandshakeEnum(plan.cateringTier, ['basic', 'premium'], 'basic');
  const cateringCoverage = normalizeHandshakeEnum(plan.cateringCoverage, ['all', 'front', 'center'], 'all');
  const laneGuidance = normalizeHandshakeEnum(plan.laneGuidance, ['none', 'balanced'], 'none');

  const securityCost = securityLevel === 'elite' ? 2000000 : 0;
  const mobilityCost = mobility === 'scooter' ? 500000 : 0;
  const cateringCost =
    cateringTier === 'premium'
      ? cateringCoverage === 'all'
        ? 1500000
        : cateringCoverage === 'front'
          ? 900000
          : 450000
      : 0;
  const laneGuidanceCost = laneGuidance === 'balanced' ? 800000 : 0;

  return securityCost + mobilityCost + cateringCost + laneGuidanceCost;
}

function normalizeHandshakeEnum(value, allowed = [], fallback = '') {
  const candidate = clean(value);
  return allowed.includes(candidate) ? candidate : fallback;
}

function formatYen(value) {
  return `￥${Math.round(num(value)).toLocaleString('en-US')}`;
}

function getMemberById(state, memberId) {
  if (!memberId) return null;
  const result = resolveMemberRef(state.resolver, memberId, { allowPartial: false });
  return result?.member ?? null;
}

function getMemberDisplayName(state, memberId) {
  return getMemberById(state, memberId)?.displayName || clean(memberId);
}

function resolveDisplayTitle(state) {
  return formatSelectionTitle(state.customTitle && state.title ? state.title : state.computed.selection?.title || resolveAutoTitle(state));
}

function formatSelectionTitle(value) {
  const title = clean(value);
  if (!title) return DEFAULT_LABELS.titlePlaceholder;
  if (/^manual selection$/i.test(title)) return '手動選拔';
  if (/^preset selection$/i.test(title)) return '預設選拔';
  if (/^generation selection$/i.test(title)) return '整期選拔';
  if (/^schedule selection$/i.test(title)) return '排程選拔';
  return title;
}

function buildSelectionMessage(selection) {
  if (!selection) return '';
  if (selection.conflicts?.length) return `${selection.conflicts.length} 個衝突`;
  if (selection.warnings?.length) return `${selection.warnings.length} 個警告`;
  return `已選 ${selection.selectedIds?.length ?? 0} 名成員`;
}

function formatSelectionMode(mode) {
  const normalized = clean(mode).toLowerCase();
  if (normalized === 'preset') return '預設編制';
  if (normalized === 'generation') return '整期載入';
  if (normalized === 'schedule') return '排程載入';
  if (normalized === 'manual') return '手動編排';
  return normalized || '手動編排';
}

function formatSlotRole(role) {
  const normalized = clean(role).toLowerCase();
  if (normalized === 'center') return 'C 位';
  if (normalized === 'front') return '前排';
  if (normalized === 'under') return '後列';
  if (normalized === 'backup') return '備選';
  return normalized || '席位';
}

function inferMode(mode, selection = {}) {
  const normalized = clean(mode).toLowerCase();
  if (normalized) return normalized;
  if (selection.schedule || selection.scheduleId) return 'schedule';
  if (selection.generation || selection.generationKey) return 'generation';
  if (selection.preset || selection.presetId) return 'preset';
  return 'manual';
}

function resolveAutoTitle(state) {
  if (state.mode === 'generation' && state.generationKey) return `${state.generationKey} 全體名單`;
  if (state.mode === 'schedule' && state.scheduleId) return state.schedules.find((item) => item.id === state.scheduleId)?.autoTitle || DEFAULT_LABELS.titlePlaceholder;
  if (state.mode === 'preset' && state.presetId) return `${state.slotCount}人編制`;
  return DEFAULT_LABELS.titlePlaceholder;
}

function resizeSlots(source, size) {
  const next = new Array(size).fill(null);
  (source ?? []).slice(0, size).forEach((value, index) => {
    next[index] = clean(value) || null;
  });
  return next;
}

function findNextEmptySlot(slots, startIndex = 0) {
  for (let index = Math.max(0, startIndex); index < slots.length; index += 1) {
    if (!slots[index]) return index;
  }
  return Math.max(0, Math.min(startIndex, slots.length - 1));
}

function resolveElement(target, documentRef = globalThis.document) {
  if (!target) return null;
  if (typeof target === 'string') return documentRef?.querySelector?.(target) ?? null;
  return target?.nodeType === 1 ? target : null;
}

function getCoreHelpers() {
  return {
    initSliderDebounce: globalThis.initSliderDebounce,
    initHiDPICanvas: globalThis.initHiDPICanvas,
    drawInfoGraphicText: globalThis.drawInfoGraphicText,
    triggerDownload: globalThis.triggerDownload,
  };
}

function initCanvas(canvas, width, height, core) {
  if (typeof core.initHiDPICanvas === 'function') return core.initHiDPICanvas(canvas, width, height, 2);
  const ctx = canvas.getContext('2d');
  canvas.width = width * 2;
  canvas.height = height * 2;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.scale(2, 2);
  return ctx;
}

function exportJson(payload, filename, core = {}) {
  const dataUrl = `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(payload, null, 2))}`;
  if (typeof core.triggerDownload === 'function') {
    core.triggerDownload(dataUrl, filename);
    return;
  }
  const link = globalThis.document?.createElement?.('a');
  if (!link) return;
  link.href = dataUrl;
  link.download = filename;
  link.click();
}

function toGradient(colors = []) {
  return `linear-gradient(135deg, ${colors.filter(Boolean).join(', ') || 'rgba(255,255,255,0.12), rgba(255,255,255,0.06)'})`;
}

function renderColors(colors = []) {
  return colors.slice(0, 4).map((hex) => `<span class="selection-panel__swatch" style="--swatch:${escapeHtml(hex)}"></span>`).join('');
}

function clampInt(value, min, max) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}


