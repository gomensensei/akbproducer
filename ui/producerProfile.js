import {
  PRODUCER_BACKGROUND_PRESETS,
  PRODUCER_CORE_STATS,
  PRODUCER_STAT_MAX,
  applyProducerSetup,
  normalizeProducerProfile,
  resolveProducerBackground,
} from '../state/gameState.js';

export const PRODUCER_PROFILE_VERSION = '0.2.0';
const STYLE_ID = 'akb-producer-profile-css';

const LEGACY_FACETS = Object.freeze([
  { key: 'planning', label: '企劃統率' },
  { key: 'scouting', label: '發掘眼光' },
  { key: 'negotiation', label: '商務談判' },
  { key: 'crisisHandling', label: '危機處理' },
  { key: 'branding', label: '品牌塑造' },
]);

export function ensureProducerProfileStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./producerProfile.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createProducerProfile(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createProducerProfile() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureProducerProfileStyles(target.ownerDocument ?? globalThis.document);
  }

  const initialProducer = normalizeProducerProfile(options.gameState?.producer);
  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    editing: options.forceSetup === true || initialProducer.setup.completed !== true,
    draft: createDraftFromProducer(initialProducer),
    callbacks: {
      onCommit: options.onCommit,
    },
  };

  state.root.className = 'producer-profile-root';
  state.root.dataset.uiModule = 'producer-profile';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('input', onInput);
  render();

  return {
    version: PRODUCER_PROFILE_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.forceSetup != null) {
        state.editing = nextOptions.forceSetup === true;
      } else if (!state.editing) {
        state.editing = normalizeProducerProfile(nextGameState?.producer).setup.completed !== true;
      }
      if (typeof nextOptions.onCommit === 'function') {
        state.callbacks.onCommit = nextOptions.onCommit;
      }
      state.draft = createDraftFromProducer(nextGameState?.producer);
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

    if (action === 'choose-background') {
      setBackground(clean(trigger.dataset.backgroundId));
      return;
    }
    if (action === 'adjust-stat') {
      adjustStat(clean(trigger.dataset.statKey), Number(trigger.dataset.delta || 0));
      return;
    }
    if (action === 'reset-to-background') {
      resetToBackground();
      return;
    }
    if (action === 'commit-setup') {
      commitSetup();
      return;
    }
    if (action === 'edit-setup') {
      state.editing = true;
      render();
    }
  }

  function onInput(event) {
    const targetRef = event.target;
    if (targetRef?.name === 'producerName') {
      state.draft.name = clean(targetRef.value);
      syncDraft();
      render();
      return;
    }
    if (targetRef?.name === 'producerCodename') {
      state.draft.codename = clean(targetRef.value);
      syncDraft();
      render();
    }
  }

  function setBackground(backgroundId) {
    const background = resolveProducerBackground(backgroundId);
    if (!background) return;

    state.draft.backgroundId = background.id;
    state.draft.baseStats = { ...background.baseStats };
    state.draft.stats = { ...background.baseStats };
    state.draft.freePoints = background.freePoints;
    state.draft.pointsBudget = sumStats(background.baseStats) + background.freePoints;
    syncDraft();
    render();
  }

  function adjustStat(statKey, delta) {
    if (!statKey || !Number.isFinite(delta)) return;

    const baseValue = Number(state.draft.baseStats?.[statKey] ?? 0);
    const currentValue = Number(state.draft.stats?.[statKey] ?? baseValue);
    const nextValue = clamp(currentValue + delta, baseValue, PRODUCER_STAT_MAX);
    if (nextValue === currentValue) return;

    const nextStats = {
      ...state.draft.stats,
      [statKey]: nextValue,
    };
    if (sumStats(nextStats) > state.draft.pointsBudget) return;

    state.draft.stats = nextStats;
    syncDraft();
    render();
  }

  function resetToBackground() {
    const background = resolveProducerBackground(state.draft.backgroundId);
    if (!background) return;

    state.draft.baseStats = { ...background.baseStats };
    state.draft.stats = { ...background.baseStats };
    state.draft.freePoints = background.freePoints;
    state.draft.pointsBudget = sumStats(background.baseStats) + background.freePoints;
    syncDraft();
    render();
  }

  function commitSetup() {
    const background = resolveProducerBackground(state.draft.backgroundId);
    if (!background || !state.gameState) return;

    const payload = {
      name: state.draft.name,
      codename: state.draft.codename,
      backgroundId: background.id,
      baseStats: state.draft.baseStats,
      stats: state.draft.stats,
      freePoints: state.draft.freePoints,
      completed: true,
    };

    const nextProfile = applyProducerSetup(state.gameState, payload);
    state.callbacks.onCommit?.(nextProfile, payload);
    state.editing = false;
    state.draft = createDraftFromProducer(nextProfile);
    render();
  }

  function syncDraft() {
    state.draft.profile = normalizeProducerProfile({
      name: state.draft.name,
      codename: state.draft.codename,
      backgroundId: state.draft.backgroundId,
      baseStats: state.draft.baseStats,
      stats: state.draft.stats,
      freePoints: state.draft.freePoints,
      pointsBudget: state.draft.pointsBudget,
      setup: { completed: false },
    });
  }

  function render() {
    const producer = normalizeProducerProfile(state.gameState?.producer);
    const pendingSetup = producer.setup.completed !== true;
    const draftProfile = state.draft.profile ?? producer;
    const background =
      resolveProducerBackground(state.draft.backgroundId) ??
      resolveProducerBackground(producer.backgroundId);

    state.root.innerHTML = `
      <div class="producer-profile">
        <section class="producer-profile__hero apple-glass-3d hover-glow">
          <div class="producer-profile__hero-copy">
            <span class="producer-profile__eyebrow">${escapeHtml(pendingSetup ? '開局設定' : '製作人檔案')}</span>
            <h2>${escapeHtml(draftProfile.summary.displayName)}</h2>
            <p>${escapeHtml(draftProfile.summary.narrative)}</p>
            <div class="producer-profile__hero-metrics">
              ${renderMetric('背景', background?.shortLabel || '未定')}
              ${renderMetric('總能力', String(draftProfile.summary.totalPower))}
              ${renderMetric('剩餘點數', String(draftProfile.availablePoints))}
              ${renderMetric('主修', draftProfile.summary.specialtyLabel)}
            </div>
            <div class="producer-profile__chip-row">
              ${draftProfile.summary.infographicLines.map((item) => renderChip(item.label, item.value)).join('')}
            </div>
            <div class="producer-profile__actions">
              ${(state.editing || pendingSetup)
                ? `<button type="button" class="producer-profile__action" data-action="commit-setup" ${background ? '' : 'disabled'}>確認建檔</button>
                   <button type="button" class="producer-profile__action" data-tone="secondary" data-action="reset-to-background" ${background ? '' : 'disabled'}>還原背景底值</button>`
                : `<button type="button" class="producer-profile__action" data-action="edit-setup">重新分配點數</button>`}
            </div>
          </div>
          <aside class="producer-profile__hero-side">
            <div class="producer-profile__visual"><canvas data-producer-radar></canvas></div>
            <div class="producer-profile__line-grid">
              <div class="producer-profile__panel">
                <h3>角色定位</h3>
                <p class="producer-profile__section-copy">${escapeHtml(draftProfile.summary.roleLine)}</p>
              </div>
              <div class="producer-profile__panel">
                <h3>代號 / 暱稱</h3>
                <p class="producer-profile__section-copy">${escapeHtml(draftProfile.summary.codename || '未設定')}</p>
              </div>
              <div class="producer-profile__panel">
                <h3>副軸能力</h3>
                <p class="producer-profile__section-copy">${escapeHtml(draftProfile.summary.supportLabel)}</p>
              </div>
              <div class="producer-profile__panel">
                <h3>短板警告</h3>
                <p class="producer-profile__section-copy">${escapeHtml(draftProfile.summary.pressureLabel)}</p>
              </div>
            </div>
          </aside>
        </section>

        ${(state.editing || pendingSetup)
          ? renderSetupLayout(state.draft, background)
          : renderSummaryLayout(producer)}
      </div>
    `;

    drawProducerRadar(state.root.querySelector('[data-producer-radar]'), draftProfile.stats);
  }
}

function renderSetupLayout(draft, background) {
  const profile = draft.profile ?? normalizeProducerProfile();

  return `
    <div class="producer-profile__layout">
      <div class="producer-profile__setup-stack">
        <section class="producer-profile__backgrounds apple-glass-3d">
          <h3 class="producer-profile__section-title">過往業界資歷</h3>
          <p class="producer-profile__section-copy">先揀背景流派。背景會決定六維底值同自由點數，之後你只可以在底值之上分配剩餘點數。</p>
          <div class="producer-profile__background-grid">
            ${Object.values(PRODUCER_BACKGROUND_PRESETS).map((item) => renderBackgroundCard(item, draft.backgroundId === item.id)).join('')}
          </div>
        </section>

        <section class="producer-profile__allocation apple-glass-3d">
          <h3 class="producer-profile__section-title">製作人資料與六維分配</h3>
          <p class="producer-profile__section-copy">每項能力上限為 ${PRODUCER_STAT_MAX}。背景底值不能扣低，只能運用餘下點數去強化你想主修的方向。</p>
          <div class="producer-profile__field-grid">
            <div class="producer-profile__field">
              <label for="producer-name">製作人姓名</label>
              <input id="producer-name" class="producer-profile__input core-ui-form" name="producerName" value="${escapeHtml(draft.name)}" placeholder="例如：秋元系新任總監">
            </div>
            <div class="producer-profile__field">
              <label for="producer-codename">代號 / 暱稱</label>
              <input id="producer-codename" class="producer-profile__input core-ui-form" name="producerCodename" value="${escapeHtml(draft.codename)}" placeholder="例如：舞台建築師">
            </div>
          </div>
          <div class="producer-profile__stat-list">
            ${PRODUCER_CORE_STATS.map((item) => renderStatEditor(item, draft)).join('')}
          </div>
        </section>
      </div>

      <aside class="producer-profile__summary apple-glass-3d">
        <h3 class="producer-profile__section-title">製作人簡介板</h3>
        <p class="producer-profile__section-copy">${escapeHtml(profile.summary.narrative)}</p>
        <div class="producer-profile__facet-grid">
          ${profile.summary.infographicLines.map((item) => `
            <div class="producer-profile__facet">
              <strong>${escapeHtml(item.value)}</strong>
              <span>${escapeHtml(item.label)}</span>
            </div>
          `).join('')}
        </div>
        <div class="producer-profile__panel">
          <h3>背景簡介</h3>
          <p class="producer-profile__section-copy">${escapeHtml(background?.description || '尚未選定背景。')}</p>
        </div>
        <div class="producer-profile__panel">
          <h3>加點規則</h3>
          <p class="producer-profile__section-copy">尚餘 ${escapeHtml(String(profile.availablePoints))} 點可分配。六維會即時反映到右上雷達圖與下方簡介板，完成後才會正式開局。</p>
        </div>
      </aside>
    </div>
  `;
}

function renderSummaryLayout(producer) {
  return `
    <div class="producer-profile__layout">
      <div class="producer-profile__summary-stack">
        <section class="producer-profile__panel apple-glass-3d">
          <h3 class="producer-profile__section-title">製作人簡介</h3>
          <p class="producer-profile__section-copy">${escapeHtml(producer.summary.narrative)}</p>
          <div class="producer-profile__stat-grid">
            ${PRODUCER_CORE_STATS.map((item) => renderSummaryStat(item, producer)).join('')}
          </div>
        </section>
      </div>

      <aside class="producer-profile__summary-stack">
        <section class="producer-profile__panel apple-glass-3d">
          <h3 class="producer-profile__section-title">經典五面向</h3>
          <div class="producer-profile__facet-grid">
            ${LEGACY_FACETS.map((item) => renderLegacyFacet(item.label, producer.legacy?.[item.key])).join('')}
          </div>
        </section>

        <section class="producer-profile__panel apple-glass-3d">
          <h3 class="producer-profile__section-title">建檔摘要</h3>
          <div class="producer-profile__line-grid">
            <div class="producer-profile__summary-card">
              <strong>${escapeHtml(producer.summary.specialtyLabel)}</strong>
              <span>主修核心</span>
            </div>
            <div class="producer-profile__summary-card">
              <strong>${escapeHtml(producer.summary.supportLabel)}</strong>
              <span>副軸能力</span>
            </div>
            <div class="producer-profile__summary-card">
              <strong>${escapeHtml(producer.summary.pressureLabel)}</strong>
              <span>最弱一環</span>
            </div>
            <div class="producer-profile__summary-card">
              <strong>${escapeHtml(producer.backgroundLabel || '未定')}</strong>
              <span>出身背景</span>
            </div>
            <div class="producer-profile__summary-card">
              <strong>${escapeHtml(producer.summary.codename || '未設定')}</strong>
              <span>代號 / 暱稱</span>
            </div>
            <div class="producer-profile__summary-card">
              <strong>${escapeHtml(String(producer.availablePoints))}</strong>
              <span>未用自由點數</span>
            </div>
          </div>
        </section>
      </aside>
    </div>
  `;
}

function renderBackgroundCard(background, active) {
  return `
    <button type="button" class="producer-profile__background-card ${active ? 'is-active' : ''}" data-action="choose-background" data-background-id="${escapeHtml(background.id)}">
      <div class="producer-profile__background-top">
        <div>
          <h3>${escapeHtml(background.label)}</h3>
          <p>${escapeHtml(background.description)}</p>
        </div>
        <span class="producer-profile__badge">+${escapeHtml(String(background.freePoints))}</span>
      </div>
      <div class="producer-profile__facet-grid">
        ${PRODUCER_CORE_STATS.map((item) => `
          <div class="producer-profile__facet">
            <strong>${escapeHtml(String(background.baseStats[item.key]))}</strong>
            <span>${escapeHtml(item.shortLabel)}</span>
          </div>
        `).join('')}
      </div>
    </button>
  `;
}

function renderStatEditor(stat, draft) {
  const baseValue = Number(draft.baseStats?.[stat.key] ?? 0);
  const value = Number(draft.stats?.[stat.key] ?? baseValue);
  const investedValue = Math.max(0, value - baseValue);
  const ratio = Math.max(0, Math.min(1, value / PRODUCER_STAT_MAX));
  const canIncrease = draft.profile.availablePoints > 0 && value < PRODUCER_STAT_MAX;
  const canDecrease = value > baseValue;

  return `
    <article class="producer-profile__stat-card">
      <div class="producer-profile__stat-top">
        <div>
          <h4>${escapeHtml(stat.label)}</h4>
          <p class="producer-profile__stat-copy">${escapeHtml(stat.effect)}</p>
        </div>
        <strong class="producer-profile__stat-value">${escapeHtml(String(value))}</strong>
      </div>
      <div class="producer-profile__stat-controls">
        <div class="producer-profile__stepper">
          <button type="button" data-action="adjust-stat" data-stat-key="${escapeHtml(stat.key)}" data-delta="-1" ${canDecrease ? '' : 'disabled'}>-</button>
          <button type="button" data-action="adjust-stat" data-stat-key="${escapeHtml(stat.key)}" data-delta="1" ${canIncrease ? '' : 'disabled'}>+</button>
        </div>
        <span class="producer-profile__helper">底值 ${escapeHtml(String(baseValue))} / 已投 ${escapeHtml(String(investedValue))}</span>
      </div>
      <div class="producer-profile__progress"><span style="width:${Math.round(ratio * 100)}%"></span></div>
    </article>
  `;
}

function renderSummaryStat(stat, producer) {
  const value = Number(producer.stats?.[stat.key] ?? 0);
  const ratio = Math.max(0, Math.min(1, value / PRODUCER_STAT_MAX));
  return `
    <div class="producer-profile__summary-card">
      <strong>${escapeHtml(String(value))}</strong>
      <span>${escapeHtml(stat.label)} / ${escapeHtml(stat.effect)}</span>
      <div class="producer-profile__progress"><span style="width:${Math.round(ratio * 100)}%"></span></div>
    </div>
  `;
}

function renderLegacyFacet(label, value) {
  return `
    <div class="producer-profile__facet">
      <strong>${escapeHtml(String(value ?? 0))}</strong>
      <span>${escapeHtml(label)}</span>
    </div>
  `;
}

function renderMetric(label, value) {
  return `
    <div class="producer-profile__metric">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `;
}

function renderChip(label, value) {
  return `
    <div class="producer-profile__chip">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `;
}

function createDraftFromProducer(producer) {
  const normalized = normalizeProducerProfile(producer ?? {});
  const background = resolveProducerBackground(normalized.backgroundId) ?? null;
  const baseStats = { ...(background?.baseStats ?? normalized.baseStats) };
  const freePoints = background?.freePoints ?? normalized.freePoints;

  return {
    name: normalized.name,
    codename: normalized.codename,
    backgroundId: normalized.backgroundId,
    baseStats,
    stats: { ...normalized.stats },
    freePoints,
    pointsBudget: sumStats(baseStats) + freePoints,
    profile: normalized,
  };
}

function drawProducerRadar(canvas, stats = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') return;

  const width = Math.max(280, Math.round(canvas.clientWidth || 320));
  const height = Math.max(280, Math.round(canvas.clientHeight || 320));
  const scale = 2;
  const ctx = canvas.getContext('2d');

  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) * 0.3;
  const items = PRODUCER_CORE_STATS.map((item) => ({
    ...item,
    value: Number(stats?.[item.key] ?? 0),
  }));
  const points = items.map((item, index) => polarPoint(centerX, centerY, radius, items.length, index, item.value / PRODUCER_STAT_MAX));

  ctx.fillStyle = 'rgba(255, 253, 247, 0.72)';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(212, 196, 183, 0.58)';
  ctx.lineWidth = 1;

  for (let ring = 1; ring <= 4; ring += 1) {
    ctx.beginPath();
    items.forEach((item, index) => {
      const point = polarPoint(centerX, centerY, radius * (ring / 4), items.length, index, 1);
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.stroke();
  }

  items.forEach((item, index) => {
    const edge = polarPoint(centerX, centerY, radius, items.length, index, 1);
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(edge.x, edge.y);
    ctx.stroke();
  });

  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(103, 194, 163, 0.22)';
  ctx.strokeStyle = 'rgba(76, 159, 133, 0.94)';
  ctx.lineWidth = 2.4;
  ctx.fill();
  ctx.stroke();

  points.forEach((point) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f8a8a8';
    ctx.fill();
  });

  ctx.font = '800 12px "M PLUS Rounded 1c", "Zen Maru Gothic", "BIZ UDPGothic", "Yu Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  items.forEach((item, index) => {
    const point = polarPoint(centerX, centerY, radius + 26, items.length, index, 1);
    ctx.fillStyle = '#fffdf7';
    roundRect(ctx, point.x - 39, point.y - 14, 78, 28, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 196, 183, 0.88)';
    ctx.lineWidth = 2;
    roundRect(ctx, point.x - 39, point.y - 14, 78, 28, 14);
    ctx.stroke();
    ctx.fillStyle = '#6b5b4b';
    ctx.fillText(item.shortLabel, point.x, point.y + 0.5);
  });
}

function polarPoint(centerX, centerY, radius, total, index, ratio) {
  const angle = (-Math.PI / 2) + ((Math.PI * 2) / total) * index;
  return {
    x: centerX + Math.cos(angle) * radius * ratio,
    y: centerY + Math.sin(angle) * radius * ratio,
  };
}

function roundRect(ctx, x, y, width, height, radius) {
  const safe = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + safe, y);
  ctx.arcTo(x + width, y, x + width, y + height, safe);
  ctx.arcTo(x + width, y + height, x, y + height, safe);
  ctx.arcTo(x, y + height, x, y, safe);
  ctx.arcTo(x, y, x + width, y, safe);
  ctx.closePath();
}

function sumStats(stats = {}) {
  return PRODUCER_CORE_STATS.reduce((total, item) => total + Number(stats?.[item.key] ?? 0), 0);
}

function resolveElement(target, documentRef = globalThis.document) {
  if (target?.replaceChildren) return target;
  if (typeof target === 'string' && documentRef?.querySelector) return documentRef.querySelector(target);
  return null;
}

function clean(value) {
  return String(value ?? '').trim();
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(Number(value)) ? Number(value) : min));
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
  PRODUCER_PROFILE_VERSION,
  ensureProducerProfileStyles,
  createProducerProfile,
};
