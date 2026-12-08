import { listMembers } from '../state/gameState.js';
import { ensureSingleState, queueSingleProject } from '../engine/singleEngine.js';
import {
  evaluateCastStyleFit,
  getStyleTrendSnapshot,
  resolveStyleDemand,
} from '../engine/styleTrendEngine.js';
import { createSelectionPanel } from './selectionPanel.js';

export const SINGLE_PROJECT_STUDIO_VERSION = '0.1.0';
const STYLE_ID = 'akb-single-project-studio-css';

const THEME_OPTIONS = Object.freeze([
  { value: 'mainstream', label: '王道主推' },
  { value: 'summer', label: '夏日爆發' },
  { value: 'drama', label: '戲劇 / 情感' },
  { value: 'underdog', label: '下剋上 spotlight' },
  { value: 'experimental', label: '實驗性賭注' },
]);

const FORMAT_OPTIONS = Object.freeze([
  { value: 'cd', label: 'CD 單曲' },
  { value: 'hybrid', label: 'CD + 數位' },
  { value: 'digital', label: '數位先行' },
]);

const AUDIENCE_OPTIONS = Object.freeze([
  { value: 'broad', label: '大眾向' },
  { value: 'core', label: '核心飯' },
  { value: 'theater', label: '劇場常客' },
  { value: 'sns', label: 'SNS virality' },
  { value: 'global', label: '海外擴張' },
]);

export function ensureSingleProjectStudioStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./singleProjectStudio.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createSingleProjectStudio(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) {
    throw new Error('createSingleProjectStudio() requires a valid target/root element.');
  }

  if (options.autoInjectStyles !== false) {
    ensureSingleProjectStudioStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? options.runtime?.gameState ?? null,
    runtime: options.runtime ?? null,
    selectionPayload: clonePlain(options.initialSelection ?? buildSelectionSeedFromState(options.gameState ?? options.runtime?.gameState)),
    selectionLineup: null,
    selectedProjectId: clean(options.initialProjectId),
    message: '',
    advanceBlockers: normalizeBlockers(options.advanceBlockers),
    selectionController: null,
    callbacks: {
      onProjectQueued: options.onProjectQueued,
      onSelectionChange: options.onSelectionChange,
      onStateMutated: options.onStateMutated,
    },
    form: createDraftForm(options.initialDraft, options.gameState ?? options.runtime?.gameState),
  };

  state.root.className = 'single-project-studio-root';
  state.root.dataset.uiModule = 'single-project-studio';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('input', onInput);
  state.root.addEventListener('change', onInput);
  render();

  return {
    version: SINGLE_PROJECT_STUDIO_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState ?? state.runtime?.gameState ?? null;
      if (nextOptions.runtime) state.runtime = nextOptions.runtime;
      if (nextOptions.initialSelection) state.selectionPayload = clonePlain(nextOptions.initialSelection);
      if (nextOptions.initialDraft) state.form = createDraftForm(nextOptions.initialDraft, state.gameState);
      state.advanceBlockers = normalizeBlockers(nextOptions.advanceBlockers ?? state.advanceBlockers);
      render();
      return this;
    },
    setRuntime(runtime) {
      state.runtime = runtime ?? null;
      state.gameState = runtime?.gameState ?? state.gameState;
      render();
      return this;
    },
    getDraftPayload() {
      return buildQueuedProjectPayload(state);
    },
    destroy() {
      destroySelectionController(state);
      state.root.removeEventListener('click', onClick);
      state.root.removeEventListener('input', onInput);
      state.root.removeEventListener('change', onInput);
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;
    const action = clean(trigger.dataset.action);

    if (action === 'queue-project') {
      queueProject();
      return;
    }

    if (action === 'reset-form') {
      state.form = createDraftForm({}, state.gameState);
      state.message = '單曲企劃簡報已重設為預設值。';
      render();
      return;
    }

    if (action === 'seed-current') {
      const project = resolveReferenceProject(state, clean(trigger.dataset.projectId));
      if (!project) return;
      state.form = createDraftForm(project, state.gameState);
      state.selectionPayload = buildSelectionSeedFromProject(project);
      state.selectedProjectId = clean(project.id);
      state.message = `已把 ${project.title || '企劃'} 載回工作室草案。`;
      render();
      return;
    }
  }

  function onInput(event) {
    const targetRef = event.target;
    if (!targetRef?.name) return;

    if (Object.prototype.hasOwnProperty.call(state.form, targetRef.name)) {
      applyDraftField(state.form, targetRef.name, targetRef.value);
      syncBriefReadout(state);
    }
  }

  function queueProject() {
    if (!state.gameState) return;
    ensureSingleState(state.gameState);

    const payload = buildQueuedProjectPayload(state);
    if ((payload.senbatsuIds?.length ?? 0) < 5) {
      state.message = '建立單曲企劃前，至少需要選入 5 名成員。';
      syncBriefReadout(state);
      return;
    }
    if (!payload.centerId) {
      state.message = '建立單曲企劃前，請先設定 C 位。';
      syncBriefReadout(state);
      return;
    }

    const project = queueSingleProject(state.gameState, payload);
    state.selectedProjectId = clean(project.id);
    state.message = `${project.title} 已加入排程。啟動後，節奏鎖會維持到第 ${Math.max(1, num(state.gameState?.singles?.cadence?.nextEligibleTick, 0) + 1)} 週。`;
    state.callbacks.onProjectQueued?.(project, payload);
    state.callbacks.onStateMutated?.(state.gameState, { reason: 'single-project-queued', project, payload });
    render();
  }

  function render() {
    destroySelectionController(state);
    const snapshot = buildSnapshot(state);
    const blockers = state.advanceBlockers.filter((item) => item.tab === 'selection');
    const blockedMessage = blockers[0]?.message || '';

    state.root.innerHTML = `
      <div class="single-project-studio">
        <section class="single-project-studio__hero apple-glass-3d hover-glow">
          <div>
            <span class="single-project-studio__eyebrow">選拔草案 -> 單曲企劃</span>
            <h2>單曲工作室</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="single-project-studio__hero-grid">
            ${renderStat('當前企劃', snapshot.currentProjectTitle)}
            ${renderStat('排隊企劃', String(snapshot.queuedCount))}
            ${renderStat('節奏鎖', snapshot.cadenceLabel)}
            ${renderStat('目前風格線', snapshot.currentTrendLabel)}
            ${renderStat('下一波風向', snapshot.forecastTrendLabel)}
            ${renderStat('握手後勤', snapshot.handshakeBudget)}
          </div>
        </section>

        <div class="single-project-studio__layout">
          <section class="single-project-studio__brief apple-glass-3d">
            <div class="single-project-studio__section-head">
              <div>
                <h3>企劃簡報</h3>
                <p>這些設定會和下方的選拔草案一起，建立成已排隊的單曲企劃。</p>
              </div>
              <div class="single-project-studio__actions">
                <button type="button" class="single-project-studio__button ${blockers.length ? 'is-blocked ui-attention-pulse' : ''}" data-action="reset-form" title="${escapeHtml(blockers.length ? blockedMessage : '重設單曲企劃簡報')}">重設簡報</button>
                <button type="button" class="single-project-studio__button is-accent ${blockers.length ? 'is-blocked ui-attention-pulse' : ''}" data-action="queue-project" title="${escapeHtml(blockers.length ? blockedMessage : '把當前草案建立成單曲企劃')}">建立單曲企劃</button>
              </div>
            </div>

            ${blockers.length ? `<div class="single-project-studio__empty"><strong>本頁待處理</strong><p>${escapeHtml(blockedMessage)}</p></div>` : ''}

            <div class="single-project-studio__field-grid">
              <label class="single-project-studio__field">
                <span>標題</span>
                <input class="single-project-studio__input" name="title" value="${escapeHtml(state.form.title)}" placeholder="第 ${snapshot.weekNumber} 週單曲" />
              </label>
              <label class="single-project-studio__field">
                <span>主題</span>
                <select class="single-project-studio__select" name="titleTheme">
                  ${THEME_OPTIONS.map((item) => `<option value="${escapeHtml(item.value)}"${item.value === state.form.titleTheme ? ' selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}
                </select>
              </label>
              <label class="single-project-studio__field">
                <span>發售形式</span>
                <select class="single-project-studio__select" name="releaseFormat">
                  ${FORMAT_OPTIONS.map((item) => `<option value="${escapeHtml(item.value)}"${item.value === state.form.releaseFormat ? ' selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}
                </select>
              </label>
              <label class="single-project-studio__field">
                <span>目標客群</span>
                <select class="single-project-studio__select" name="targetAudience">
                  ${AUDIENCE_OPTIONS.map((item) => `<option value="${escapeHtml(item.value)}"${item.value === state.form.targetAudience ? ' selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}
                </select>
              </label>
              <label class="single-project-studio__field">
                <span>版本數：<strong data-role="version-count">${escapeHtml(String(state.form.versionCount))}</strong></span>
                <input type="range" name="versionCount" min="1" max="12" value="${escapeHtml(String(state.form.versionCount))}" />
              </label>
              <label class="single-project-studio__field">
                <span>宣傳強度：<strong data-role="promo-intensity">${escapeHtml(String(state.form.promoIntensity))}</strong></span>
                <input type="range" name="promoIntensity" min="0" max="100" value="${escapeHtml(String(state.form.promoIntensity))}" />
              </label>
              <label class="single-project-studio__field">
                <span>品質目標：<strong data-role="quality-target">${escapeHtml(String(state.form.qualityTarget))}</strong></span>
                <input type="range" name="qualityTarget" min="30" max="100" value="${escapeHtml(String(state.form.qualityTarget))}" />
              </label>
              <label class="single-project-studio__field">
                <span>基礎成本</span>
                <input class="single-project-studio__input" type="number" min="100000" step="100000" name="baseCost" value="${escapeHtml(String(state.form.baseCost))}" />
              </label>
            </div>

            <div class="single-project-studio__readout">
              ${renderReadoutCard('已選成員', String(snapshot.selectedCount), snapshot.selectedNote)}
              ${renderReadoutCard('C 位', snapshot.centerName, snapshot.centerNote)}
              ${renderReadoutCard('前排', String(snapshot.frontCount), snapshot.frontNote)}
              ${renderReadoutCard('風格契合', snapshot.styleFitLabel, snapshot.styleFitNote)}
              ${renderReadoutCard('警告', String(snapshot.issueCount), snapshot.issueNote)}
            </div>
            <p class="single-project-studio__message" data-role="studio-message">${escapeHtml(state.message || snapshot.defaultMessage)}</p>
          </section>

          <section class="single-project-studio__rail">
            <article class="single-project-studio__queue apple-glass-3d">
              <div class="single-project-studio__section-head">
                <div>
                  <h3>企劃排程列</h3>
                  <p>查看目前啟動中的單曲，以及卡在節奏鎖後面的待啟動企劃。</p>
                </div>
              </div>
              <div class="single-project-studio__queue-list">
                ${snapshot.projectCards.length ? snapshot.projectCards.map(renderProjectCard).join('') : renderEmpty('目前尚未有進行中或排隊中的單曲。', '先在下方整理選拔草案，再從這裡建立第一個企劃。')}
              </div>
            </article>
            <article class="single-project-studio__selection apple-glass-3d">
              <div class="single-project-studio__section-head">
                <div>
                  <h3>選拔草案</h3>
                  <p>在這裡整理成員、席位與中心位，建立企劃時會沿用目前草案。</p>
                </div>
              </div>
              <div data-role="selection-mount"></div>
            </article>
          </section>
        </div>
      </div>
    `;

    const selectionMount = state.root.querySelector('[data-role="selection-mount"]');
    if (selectionMount) {
      state.selectionController = createSelectionPanel({
        root: selectionMount,
        members: listMembers(state.gameState),
        schedules: state.gameState?.schedules?.calendar ?? [],
        initialSelection: state.selectionPayload ?? buildSelectionSeedFromState(state.gameState),
        initialSlotCount: Math.max(16, arrayLength(state.selectionPayload?.selectedMemberIds) || 16),
        onSelectionChange: (payload, detail = {}) => {
          state.selectionPayload = payload;
          state.selectionLineup = detail.lineup ?? null;
          state.callbacks.onSelectionChange?.(payload, detail);
          syncBriefReadout(state);
        },
      });
    }

    syncBriefReadout(state);
  }
}

function buildSnapshot(state) {
  ensureSingleState(state.gameState);
  const singles = state.gameState?.singles ?? {};
  const currentProject = singles.currentProject ?? null;
  const queuedProjects = Array.isArray(singles.queuedProjects) ? singles.queuedProjects : [];
  const cadence = singles.cadence ?? {};
  const payload = state.selectionPayload ?? {};
  const lineup = state.selectionLineup ?? state.selectionController?.getLineupPayload?.() ?? {};
  const issueCount = arrayLength(payload.warnings) + arrayLength(payload.conflicts);
  const selectedCount = Math.max(arrayLength(lineup.senbatsuIds), arrayLength(payload.selectedMemberIds));
  const centerName = resolveMemberName(state.gameState, lineup.centerId || payload.centerId);
  const handshakeBudget = formatYen(lineup.handshakePlan?.estimatedCost ?? payload.handshakePlan?.estimatedCost ?? 0);
  const trend = getStyleTrendSnapshot(state.gameState);
  const styleDemand = resolveStyleDemand(state.gameState, {
    domain: 'single',
    titleTheme: state.form.titleTheme,
    targetAudience: state.form.targetAudience,
  });
  const styleEvaluation = evaluateCastStyleFit(
    state.gameState,
    lineup.senbatsuIds ?? payload.selectedMemberIds ?? [],
    styleDemand,
    {
      centerId: lineup.centerId || payload.centerId,
      frontIds: lineup.frontIds || payload.frontIds,
    }
  );
  const projectCards = [currentProject, ...queuedProjects].filter(Boolean).map((project, index) => ({
    id: clean(project.id) || `project_${index + 1}`,
    title: clean(project.title) || `Single ${index + 1}`,
    phase: clean(project.phase) || (index === 0 ? 'current' : 'queued'),
    center: resolveMemberName(state.gameState, project.lineup?.centerId),
    selectedCount: arrayLength(project.lineup?.senbatsuIds),
    promoIntensity: clampInt(project.promoIntensity, 0, 100, 55),
    qualityTarget: clampInt(project.qualityTarget, 30, 100, 68),
    styleTrendFit: formatFloat(project.metrics?.styleTrendFit ?? 0),
    isCurrent: currentProject?.id === project.id,
  }));

  return {
    heroCopy: currentProject
      ? `${currentProject.title} 目前正處於 ${clean(currentProject.phase)}。你現在建立的新企劃，會先卡在 12 週節奏鎖之後等待啟動。`
      : '先完成完整選拔草案，接好握手會後勤設定，再把單曲企劃排進發售節奏。',
    currentProjectTitle: currentProject?.title || '未有',
    queuedCount: queuedProjects.length,
    cadenceLabel: num(cadence.nextEligibleTick, 0) > num(state.gameState?.meta?.tick, 0)
      ? `第 ${num(cadence.nextEligibleTick, 0) + 1} 週`
      : '可立即建立',
    currentTrendLabel: trend.currentLabel || '未提供',
    forecastTrendLabel: trend.forecastLabel || '未提供',
    handshakeBudget,
    weekNumber: num(state.gameState?.meta?.tick, 0) + 1,
    selectedCount,
    selectedNote: selectedCount > 0 ? `${selectedCount} 名成員會成為本次選拔。` : '目前尚未從草案選入成員。',
    centerName,
    centerNote: centerName !== '未指派' ? '草案中的 C 位會直接成為單曲中心。' : '請先在下方草案設定 C 位。',
    frontCount: arrayLength(lineup.frontIds) || arrayLength(payload.frontIds),
    frontNote: '前排與備選配置會直接沿用草案中的安排。',
    styleFitLabel: `${formatFloat(styleEvaluation.score)} / 100`,
    styleFitNote: `${styleDemand.label} / 預測 ${trend.forecastLabel || '未提供'}`,
    issueCount,
    issueNote: issueCount > 0 ? '這些警告與衝突會一併帶進已排隊企劃。' : '目前草案沒有額外警告。',
    defaultMessage: '準備好選拔和簡報後，就可以建立下一張單曲企劃。',
    projectCards,
  };
}

function syncBriefReadout(state) {
  const snapshot = buildSnapshot(state);
  patchText(state.root, '[data-role="version-count"]', String(state.form.versionCount));
  patchText(state.root, '[data-role="promo-intensity"]', String(state.form.promoIntensity));
  patchText(state.root, '[data-role="quality-target"]', String(state.form.qualityTarget));
  patchText(state.root, '[data-role="studio-message"]', state.message || snapshot.defaultMessage);
}

function buildQueuedProjectPayload(state) {
  const lineup = state.selectionLineup ?? state.selectionController?.getLineupPayload?.() ?? buildFallbackLineup(state.selectionPayload);
  const title = clean(state.form.title) || `第 ${num(state.gameState?.meta?.tick, 0) + 1} 週單曲`;
  return {
    title,
    titleTheme: state.form.titleTheme,
    releaseFormat: state.form.releaseFormat,
    versionCount: clampInt(state.form.versionCount, 1, 12, 3),
    promoIntensity: clampInt(state.form.promoIntensity, 0, 100, 55),
    qualityTarget: clampInt(state.form.qualityTarget, 30, 100, 68),
    targetAudience: state.form.targetAudience,
    baseCost: clampInt(state.form.baseCost, 100000, 999999999, 4200000),
    senbatsuIds: [...(lineup.senbatsuIds ?? [])],
    underIds: [...(lineup.underIds ?? [])],
    centerId: clean(lineup.centerId),
    frontIds: [...(lineup.frontIds ?? [])],
    targetSenbatsuSize: Math.max(arrayLength(lineup.senbatsuIds), clampInt(state.selectionPayload?.slotCount, 5, 24, 16)),
    handshakeIntensity: clampInt(lineup.handshakeIntensity ?? state.selectionPayload?.handshakeIntensity, 0, 100, 48),
    handshakeConfigured: Boolean(lineup.handshakeConfigured ?? state.selectionPayload?.handshakeConfigured),
    handshakePlan: lineup.handshakePlan ? clonePlain(lineup.handshakePlan) : null,
    handshakeOps: lineup.handshakeOps ? clonePlain(lineup.handshakeOps) : null,
  };
}

function buildFallbackLineup(payload = {}) {
  return {
    senbatsuIds: [...(payload.selectedMemberIds ?? [])],
    underIds: [...(payload.underIds ?? [])],
    centerId: clean(payload.centerId),
    frontIds: [...(payload.frontIds ?? [])],
    handshakeIntensity: clampInt(payload.handshakeIntensity, 0, 100, 48),
    handshakeConfigured: Boolean(payload.handshakeConfigured),
    handshakePlan: payload.handshakePlan ? clonePlain(payload.handshakePlan) : null,
    handshakeOps: payload.handshakeOps ? clonePlain(payload.handshakeOps) : null,
  };
}

function renderProjectCard(project) {
  return `
    <article class="single-project-studio__project-card ${project.isCurrent ? 'is-current' : ''}">
      <div class="single-project-studio__project-top">
        <div>
          <h4>${escapeHtml(project.title)}</h4>
          <p>${escapeHtml(project.phase)} / C 位 ${escapeHtml(project.center)}</p>
        </div>
        <button type="button" class="single-project-studio__button" data-action="seed-current" data-project-id="${escapeHtml(project.id)}">載入草案</button>
      </div>
      <div class="single-project-studio__mini-grid">
        ${renderStat('選拔數', String(project.selectedCount))}
        ${renderStat('宣傳', String(project.promoIntensity))}
        ${renderStat('品質', String(project.qualityTarget))}
        ${renderStat('風格契合', String(project.styleTrendFit))}
      </div>
    </article>
  `;
}

function renderReadoutCard(label, value, note) {
  return `
    <div class="single-project-studio__readout-card">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <p>${escapeHtml(note)}</p>
    </div>
  `;
}

function renderStat(label, value) {
  return `<div class="single-project-studio__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderEmpty(title, note) {
  return `<div class="single-project-studio__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>`;
}

function createDraftForm(seed = {}, gameState = null) {
  return {
    title: clean(seed.title) || '',
    titleTheme: clean(seed.titleTheme || seed.concept) || 'mainstream',
    releaseFormat: clean(seed.releaseFormat) || 'cd',
    versionCount: clampInt(seed.versionCount, 1, 12, 3),
    promoIntensity: clampInt(seed.promoIntensity, 0, 100, 55),
    qualityTarget: clampInt(seed.qualityTarget, 30, 100, 68),
    targetAudience: clean(seed.targetAudience) || 'broad',
    baseCost: clampInt(seed.baseCost, 100000, 999999999, 4200000),
  };
}

function applyDraftField(form, name, value) {
  if (['versionCount', 'promoIntensity', 'qualityTarget', 'baseCost'].includes(name)) {
    form[name] = Math.round(num(value, form[name]));
    return;
  }
  form[name] = clean(value);
}

function buildSelectionSeedFromState(gameState) {
  const currentProject = gameState?.singles?.currentProject;
  if (currentProject) return buildSelectionSeedFromProject(currentProject);

  const latest = Array.isArray(gameState?.records?.singleHistory) && gameState.records.singleHistory.length
    ? gameState.records.singleHistory[gameState.records.singleHistory.length - 1]
    : null;
  if (!latest) return null;

  return {
    title: latest.title,
    selectedMemberIds: [...(latest.senbatsuIds ?? [])],
    centerId: clean(latest.centerId),
    handshakeIntensity: clampInt(latest.handshakeIntensity, 0, 100, 48),
    handshakePlan: clonePlain(latest.handshakePlan),
    handshakeConfigured: Boolean(latest.handshakePlan?.configured),
  };
}

function buildSelectionSeedFromProject(project = {}) {
  return {
    title: clean(project.title),
    selectedMemberIds: [...(project.lineup?.senbatsuIds ?? [])],
    centerId: clean(project.lineup?.centerId),
    frontRowSize: arrayLength(project.lineup?.frontIds) || 4,
    handshakeIntensity: clampInt(project.handshakeIntensity, 0, 100, 48),
    handshakePlan: clonePlain(project.handshakePlan),
    handshakeConfigured: Boolean(project.handshakePlan?.configured),
  };
}

function resolveReferenceProject(state, projectId) {
  const singles = state.gameState?.singles ?? {};
  const current = singles.currentProject ?? null;
  if (current && clean(current.id) === projectId) return current;
  return (Array.isArray(singles.queuedProjects) ? singles.queuedProjects : []).find((project) => clean(project.id) === projectId) || null;
}

function resolveMemberName(gameState, memberId) {
  if (!memberId) return '未指派';
  return listMembers(gameState).find((member) => clean(member.id) === clean(memberId))?.displayName || clean(memberId) || '未指派';
}

function patchText(root, selector, value) {
  const node = root?.querySelector?.(selector);
  if (node) node.textContent = value;
}

function destroySelectionController(state) {
  if (state.selectionController && typeof state.selectionController.destroy === 'function') {
    state.selectionController.destroy();
  }
  state.selectionController = null;
}

function resolveElement(target, documentRef = globalThis.document) {
  if (target?.replaceChildren) return target;
  if (typeof target === 'string' && documentRef?.querySelector) return documentRef.querySelector(target);
  return null;
}

function clonePlain(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function clampInt(value, min, max, fallback) {
  const numeric = Math.round(num(value, fallback));
  return Math.max(min, Math.min(max, numeric));
}

function arrayLength(value) {
  return Array.isArray(value) ? value.length : 0;
}

function formatYen(value) {
  return `￥${Math.round(num(value, 0)).toLocaleString('en-US')}`;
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

function formatFloat(value) {
  return num(value, 0).toFixed(1);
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
  SINGLE_PROJECT_STUDIO_VERSION,
  ensureSingleProjectStudioStyles,
  createSingleProjectStudio,
};
