import { getMemberAbilitySnapshot } from '../data/memberAttributeModel.js';
import {
  ensureMemberStatCardStyles,
  renderMemberCategoryRadar,
  renderMemberDetailCard,
} from './memberStatCards.js';

export const PERSONALITY_PANEL_VERSION = '0.3.0';
export const PERSONALITY_PANEL_STYLE_ID = 'akb-personality-panel-styles';

const DEFAULT_EXPORT_WIDTH = 1400;
const DEFAULT_EXPORT_HEIGHT = 1880;
const DEFAULT_ACCENT = '#ff5c8a';
const DEFAULT_SECONDARY = '#35d8ff';

const LOCALE_LABELS = Object.freeze({
  'zh-HK': {
    title: '焦點成員能力總覽',
    radar: '六維能力輪廓',
    exportCard: '輸出 PNG',
    mbtiAxes: 'MBTI 傾向讀數',
    personalityNotes: '人格 / Producer 解讀',
    traitNotes: 'Trait 與市場印象',
    noPersonality: '目前未有足夠人格資料。',
    noAnalysis: '目前未有完整人格分析。',
    unknown: '未定',
    generation: '期別',
    runtimeStatus: '近期狀態',
  },
  en: {
    title: 'Focus Member Overview',
    radar: 'Six-Domain Radar',
    exportCard: 'Export PNG',
    mbtiAxes: 'MBTI Axis Readout',
    personalityNotes: 'Producer Readout',
    traitNotes: 'Traits',
    noPersonality: 'Not enough personality data yet.',
    noAnalysis: 'No personality analysis available yet.',
    unknown: 'Unknown',
    generation: 'Generation',
    runtimeStatus: 'Runtime Status',
  },
});

const AXIS_CONFIG = Object.freeze([
  { key: 'E', positive: 'E', negative: 'I', label: { 'zh-HK': '能量方向', en: 'Energy Direction' } },
  { key: 'S', positive: 'S', negative: 'N', label: { 'zh-HK': '感知方式', en: 'Perception Style' } },
  { key: 'T', positive: 'T', negative: 'F', label: { 'zh-HK': '決策取向', en: 'Decision Style' } },
  { key: 'J', positive: 'J', negative: 'P', label: { 'zh-HK': '節奏結構', en: 'Structure Rhythm' } },
  { key: 'A', positive: 'A', negative: 'T', label: { 'zh-HK': '自我穩定', en: 'Identity Stability' } },
]);

export function createPersonalityPanel(options = {}) {
  const target = options.target;
  if (!target || typeof target.replaceChildren !== 'function') {
    throw new Error('createPersonalityPanel requires a valid target element.');
  }

  ensurePersonalityPanelStyles(target.ownerDocument ?? globalThis.document);
  ensureMemberStatCardStyles(target.ownerDocument ?? globalThis.document);

  const state = {
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    locale: normalizeLocale(options.locale),
    labels: resolveLabels(options.locale, options.labels),
    showExport: options.showExport !== false,
    source: options.member ?? options.payload ?? {},
    model: normalizePersonalityOverlay(options.member ?? options.payload ?? {}, options.locale),
    resizeObserver: null,
    resizeHandler: null,
    cleanupHandlers: [],
  };

  state.root.className = 'personality-panel';
  state.root.setAttribute('data-ui-module', 'personality-panel');
  target.replaceChildren(state.root);

  const controller = {
    root: state.root,
    update(nextSource = state.source, nextOptions = {}) {
      state.locale = normalizeLocale(nextOptions.locale ?? state.locale);
      state.labels = resolveLabels(state.locale, nextOptions.labels);
      state.showExport = nextOptions.showExport ?? state.showExport;
      state.source = nextSource;
      state.model = normalizePersonalityOverlay(nextSource, state.locale);
      render();
      return controller;
    },
    redraw() {
      redrawRadar(state);
      return controller;
    },
    exportCard(exportOptions = {}) {
      return exportPersonalityCard(state.source, {
        locale: state.locale,
        labels: state.labels,
        ...exportOptions,
      });
    },
    getModel() {
      return clonePlain(state.model);
    },
    destroy() {
      teardown(state);
      state.root.remove();
    },
  };

  function render() {
    teardown(state);
    applyPaletteVars(state.root, state.model.palette);
    state.root.innerHTML = createPanelMarkup(state.model, state.labels, state.showExport);
    bindPanelEvents(state, controller);
    redrawRadar(state);
  }

  render();
  return controller;
}

export function renderPersonalityPanel(target, source, options = {}) {
  return createPersonalityPanel({ ...options, target, member: source });
}

export function drawPersonalityRadar(canvas, source, options = {}) {
  return renderMemberCategoryRadar(canvas, source, options);
}

export async function exportPersonalityCard(source, options = {}) {
  const model = normalizePersonalityOverlay(source, options.locale);
  const labels = resolveLabels(options.locale, options.labels);
  const width = clampNumber(options.width, 960, 2200, DEFAULT_EXPORT_WIDTH);
  const height = clampNumber(options.height, 1320, 2800, DEFAULT_EXPORT_HEIGHT);
  const canvas = options.canvas || document.createElement('canvas');
  const ctx = initHiDPICanvas(canvas, width, height, 2);
  const portrait = model.image ? await loadImage(model.image) : null;

  ctx.clearRect(0, 0, width, height);
  drawExportBackground(ctx, width, height, model.palette);
  drawRoundedPanel(ctx, 60, 60, width - 120, height - 120, 42, 'rgba(255,255,255,0.08)');
  drawRoundedPanel(ctx, 92, 92, width - 184, 360, 36, 'rgba(18,20,30,0.74)');
  drawExportPortrait(ctx, portrait, model, 126, 126, 286, 320);
  drawExportIdentity(ctx, model, labels, width);

  const radarCanvas = document.createElement('canvas');
  renderMemberCategoryRadar(radarCanvas, source, { width: 460, height: 460 });
  ctx.drawImage(radarCanvas, width - 566, 148, 420, 420);

  const groupsTop = 500;
  const columns = 3;
  const cardWidth = (width - 184 - 32) / columns;
  const groupHeight = 246;
  model.groups.forEach((group, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const left = 92 + (column * (cardWidth + 16));
    const top = groupsTop + (row * (groupHeight + 18));
    drawGroupCard(ctx, left, top, cardWidth, groupHeight, group, model.palette);
  });

  drawRoundedPanel(ctx, 92, height - 392, width - 184, 264, 30, 'rgba(18,20,30,0.78)');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '700 24px "BIZ UDPGothic", "Yu Gothic", sans-serif';
  ctx.fillText(labels.personalityNotes, 126, height - 360);
  ctx.font = '500 20px "BIZ UDPGothic", "Yu Gothic", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  wrapCanvasText(ctx, model.analysis || labels.noAnalysis, width - 252).slice(0, 6).forEach((line, index) => {
    ctx.fillText(line, 126, height - 314 + (index * 28));
  });

  const dataUrl = canvas.toDataURL('image/png');
  const filename = options.filename || `${sanitizeFilename(model.nameJa || 'member')}_ability_card.png`;
  if (options.download !== false) {
    triggerDownload(dataUrl, filename);
  }
  return { canvas, dataUrl, filename };
}

export function ensurePersonalityPanelStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(PERSONALITY_PANEL_STYLE_ID);
  if (existing) return existing;

  const style = documentRef.createElement('style');
  style.id = PERSONALITY_PANEL_STYLE_ID;
  style.textContent = `
    .personality-panel {
      display: grid;
      gap: 18px;
      width: 100%;
      color: #f6f8ff;
    }
    .personality-panel__shell {
      display: grid;
      gap: 18px;
    }
    .personality-panel__top {
      display: grid;
      grid-template-columns: minmax(0, 1.02fr) minmax(320px, 0.98fr);
      gap: 18px;
      align-items: start;
    }
    .personality-panel__side {
      display: grid;
      gap: 18px;
    }
    .personality-panel__panel {
      display: grid;
      gap: 14px;
      padding: 20px 22px;
      border-radius: 24px;
      background: linear-gradient(160deg, rgba(19,22,31,0.94), rgba(12,14,20,0.98));
      border: 1px solid rgba(255,255,255,0.08);
      box-shadow: 0 18px 42px rgba(7, 10, 20, 0.24);
    }
    .personality-panel__head {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      align-items: center;
    }
    .personality-panel__title {
      margin: 0;
      color: #ffffff;
      font: 800 1.08rem/1.2 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .personality-panel__button {
      appearance: none;
      border: 0;
      padding: 10px 14px;
      border-radius: 999px;
      background: linear-gradient(135deg, var(--pp-accent), var(--pp-secondary));
      color: #09111d;
      cursor: pointer;
      font: 800 0.8rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .personality-panel__radar {
      min-height: 320px;
      border-radius: 24px;
      overflow: hidden;
      background: radial-gradient(circle at center, rgba(255,255,255,0.08), rgba(255,255,255,0.02));
      border: 1px solid rgba(255,255,255,0.08);
    }
    .personality-panel__radar canvas {
      width: 100%;
      height: 100%;
      display: block;
    }
    .personality-panel__axis-list,
    .personality-panel__traits {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .personality-panel__axis-pill,
    .personality-panel__trait {
      display: inline-flex;
      align-items: center;
      padding: 8px 12px;
      border-radius: 999px;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.08);
      color: rgba(255,255,255,0.88);
      font: 700 0.84rem/1 "BIZ UDPGothic", "Yu Gothic", sans-serif;
    }
    .personality-panel__body {
      color: rgba(255,255,255,0.84);
      font: 600 0.95rem/1.72 "BIZ UDPGothic", "Yu Gothic", sans-serif;
      white-space: pre-wrap;
    }
    @media (max-width: 1180px) {
      .personality-panel__top {
        grid-template-columns: 1fr;
      }
    }
  `;

  documentRef.head.appendChild(style);
  return style;
}

function bindPanelEvents(state, controller) {
  const exportButton = state.root.querySelector('[data-personality-export]');
  const radarCanvas = state.root.querySelector('[data-personality-radar]');

  if (exportButton) {
    const handleExport = async () => {
      exportButton.disabled = true;
      try {
        await controller.exportCard();
      } finally {
        exportButton.disabled = false;
      }
    };
    exportButton.addEventListener('click', handleExport);
    state.cleanupHandlers.push(() => exportButton.removeEventListener('click', handleExport));
  }

  if (radarCanvas && typeof ResizeObserver !== 'undefined') {
    state.resizeObserver = new ResizeObserver(() => redrawRadar(state));
    state.resizeObserver.observe(radarCanvas);
  } else if (radarCanvas) {
    state.resizeHandler = () => redrawRadar(state);
    window.addEventListener('resize', state.resizeHandler, { passive: true });
    state.cleanupHandlers.push(() => window.removeEventListener('resize', state.resizeHandler));
  }
}

function teardown(state) {
  state.cleanupHandlers.forEach((cleanup) => cleanup());
  state.cleanupHandlers = [];
  if (state.resizeObserver) {
    state.resizeObserver.disconnect();
    state.resizeObserver = null;
  }
  state.resizeHandler = null;
}

function redrawRadar(state) {
  const canvas = state.root.querySelector('[data-personality-radar]');
  if (!canvas) return;
  renderMemberCategoryRadar(canvas, state.source, {
    width: canvas.clientWidth || 420,
    height: canvas.clientHeight || 340,
  });
}

function createPanelMarkup(model, labels, showExport) {
  return `
    <div class="personality-panel__shell">
      <div class="personality-panel__top">
        <div>${renderMemberDetailCard(model.raw, { showAnalysis: true, showRuntime: true })}</div>
        <aside class="personality-panel__side">
          <section class="personality-panel__panel">
            <div class="personality-panel__head">
              <h3 class="personality-panel__title">${escapeHtml(labels.radar)}</h3>
              ${showExport ? `<button type="button" class="personality-panel__button" data-personality-export>${escapeHtml(labels.exportCard)}</button>` : ''}
            </div>
            <div class="personality-panel__radar"><canvas data-personality-radar></canvas></div>
          </section>
          <section class="personality-panel__panel">
            <h3 class="personality-panel__title">${escapeHtml(labels.mbtiAxes)}</h3>
            <div class="personality-panel__axis-list">
              ${model.axes.filter((axis) => axis.available).map((axis) => `<span class="personality-panel__axis-pill"><strong style="margin-right:8px;">${escapeHtml(axis.pair)}</strong>${escapeHtml(axis.label)} ${escapeHtml(String(axis.preference))}%</span>`).join('') || `<span class="personality-panel__axis-pill">${escapeHtml(labels.noPersonality)}</span>`}
            </div>
          </section>
          <section class="personality-panel__panel">
            <h3 class="personality-panel__title">${escapeHtml(labels.traitNotes)}</h3>
            <div class="personality-panel__traits">
              ${model.traitLabels.length > 0 ? model.traitLabels.map((trait) => `<span class="personality-panel__trait">${escapeHtml(trait)}</span>`).join('') : `<span class="personality-panel__trait">${escapeHtml(labels.unknown)}</span>`}
            </div>
            <div class="personality-panel__body">${escapeHtml(model.analysis || labels.noAnalysis)}</div>
          </section>
        </aside>
      </div>
    </div>
  `;
}

function normalizePersonalityOverlay(source = {}, locale = 'zh-HK') {
  const snapshot = getMemberAbilitySnapshot(source);
  const personality = source.personality ?? {};
  const colors = snapshot.colors.length > 0 ? snapshot.colors : [DEFAULT_ACCENT, DEFAULT_SECONDARY];

  return {
    raw: source,
    ...snapshot,
    image: snapshot.image,
    analysis: snapshot.analysis,
    traitLabels: normalizeTraitLabels(snapshot.traits),
    axes: AXIS_CONFIG.map((axis) => createAxisModel(axis, personality.axes?.[axis.key], normalizeLocale(locale))),
    palette: createPalette(colors),
  };
}

function createAxisModel(axis, rawValue, locale) {
  const label = axis.label[locale] || axis.label.en;
  if (rawValue == null || rawValue === '') {
    return {
      ...axis,
      label,
      available: false,
      dominant: axis.positive,
      opposite: axis.negative,
      pair: `${axis.positive}/${axis.negative}`,
      preference: 0,
    };
  }
  const numericValue = clampNumber(rawValue, 0, 100, 50);
  const dominant = numericValue >= 50 ? axis.positive : axis.negative;
  const opposite = dominant === axis.positive ? axis.negative : axis.positive;
  const preference = Math.round(Math.abs(numericValue - 50) * 2);
  return {
    ...axis,
    label,
    available: true,
    dominant,
    opposite,
    pair: `${dominant}/${opposite}`,
    preference,
  };
}

function drawExportBackground(ctx, width, height, palette) {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, `rgba(${palette.accentRgb.join(',')}, 0.96)`);
  gradient.addColorStop(0.6, `rgba(${palette.secondaryRgb.join(',')}, 0.9)`);
  gradient.addColorStop(1, '#111827');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function drawExportPortrait(ctx, image, model, x, y, width, height) {
  if (image) {
    ctx.save();
    roundedRectPath(ctx, x, y, width, height, 28);
    ctx.clip();
    ctx.drawImage(image, x, y, width, height);
    ctx.restore();
    return;
  }
  drawRoundedPanel(ctx, x, y, width, height, 28, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 112px "BIZ UDPGothic", "Yu Gothic", sans-serif';
  ctx.fillText(createMonogram(model.nameJa || model.nameEn || 'AKB'), x + (width / 2), y + (height / 2));
}

function drawExportIdentity(ctx, model, labels, width) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 60px "BIZ UDPGothic", "Yu Gothic", sans-serif';
  ctx.fillText(model.nameJa || labels.unknown, 450, 132);
  ctx.fillStyle = '#2ae0ff';
  ctx.font = '700 26px "BIZ UDPGothic", "Yu Gothic", sans-serif';
  ctx.fillText([model.styleLabel, model.generation, model.role].filter(Boolean).join(' | '), 450, 212);
  ctx.font = '700 18px "BIZ UDPGothic", "Yu Gothic", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  const metrics = [
    ['綜合評分', model.overall],
    ['當前戰力', model.currentAbility],
    ['成長上限', model.potentialAbility],
    ['市場熱度', model.attributes.popularity],
  ];
  metrics.forEach(([label, value], index) => {
    const left = 450 + (index * 182);
    drawRoundedPanel(ctx, left, 272, 160, 92, 18, 'rgba(255,255,255,0.1)');
    ctx.fillStyle = 'rgba(255,255,255,0.74)';
    ctx.font = '700 14px "IBM Plex Mono", Consolas, monospace';
    ctx.fillText(label, left + 16, 292);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 36px "IBM Plex Mono", Consolas, monospace';
    ctx.fillText(String(value), left + 16, 316);
  });
  if (model.colors.length > 0) {
    model.colors.slice(0, 4).forEach((color, index) => {
      ctx.fillStyle = color;
      drawRoundedPanel(ctx, 450 + (index * 44), 392, 30, 14, 7, color, false);
    });
  }
}

function drawGroupCard(ctx, x, y, width, height, group, palette) {
  drawRoundedPanel(ctx, x, y, width, height, 26, 'rgba(17, 20, 30, 0.82)');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.accent;
  ctx.font = '800 18px "IBM Plex Mono", Consolas, monospace';
  ctx.fillText(group.label, x + 18, y + 18);
  group.fields.forEach((field, index) => {
    const top = y + 62 + (index * 42);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '700 18px "BIZ UDPGothic", "Yu Gothic", sans-serif';
    ctx.fillText(field.label, x + 18, top);
    const pillWidth = 46;
    const pillLeft = x + width - pillWidth - 18;
    ctx.fillStyle = resolveCanvasTone(field.value, field.inverse, palette);
    drawRoundedPanel(ctx, pillLeft, top - 4, pillWidth, 30, 10, ctx.fillStyle, false);
    ctx.fillStyle = '#081118';
    ctx.font = '800 20px "IBM Plex Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(field.value), pillLeft + (pillWidth / 2), top + 11);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  });
}

function createPalette(colors) {
  const accent = colors[0] || DEFAULT_ACCENT;
  const secondary = colors[1] || DEFAULT_SECONDARY;
  return { accent, secondary, accentRgb: hexToRgb(accent), secondaryRgb: hexToRgb(secondary) };
}

function applyPaletteVars(root, palette) {
  root.style.setProperty('--pp-accent', palette.accent);
  root.style.setProperty('--pp-secondary', palette.secondary);
}

function resolveCanvasTone(value, inverse, palette) {
  const score = Number(value);
  if (!Number.isFinite(score)) return 'rgba(255,255,255,0.22)';
  const effective = inverse ? 21 - score : score;
  if (effective >= 17) return '#21f48d';
  if (effective >= 13) return '#7fff36';
  if (effective >= 9) return '#ffdb3d';
  return '#ff5573';
}

function resolveLabels(locale, customLabels = {}) {
  return { ...LOCALE_LABELS.en, ...(LOCALE_LABELS[normalizeLocale(locale)] || {}), ...(customLabels || {}) };
}

function normalizeLocale(locale) {
  const value = String(locale || 'zh-HK').trim().toLowerCase();
  return value.startsWith('zh') ? 'zh-HK' : 'en';
}

function normalizeTraitLabels(traits = []) {
  return [...new Set((Array.isArray(traits) ? traits : []).map((trait) => cleanString(trait?.label || trait?.key || trait)).filter(Boolean))];
}

function initHiDPICanvas(canvas, width, height, scale = 2) {
  const ctx = canvas.getContext('2d');
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return ctx;
}

function drawRoundedPanel(ctx, x, y, width, height, radius, fillStyle, beginPath = true) {
  ctx.fillStyle = fillStyle;
  roundedRectPath(ctx, x, y, width, height, radius, beginPath);
  ctx.fill();
}

function roundedRectPath(ctx, x, y, width, height, radius, beginPath = true) {
  const safeRadius = Math.max(0, Math.min(radius, width / 2, height / 2));
  if (beginPath) ctx.beginPath();
  ctx.moveTo(x + safeRadius, y);
  ctx.arcTo(x + width, y, x + width, y + height, safeRadius);
  ctx.arcTo(x + width, y + height, x, y + height, safeRadius);
  ctx.arcTo(x, y + height, x, y, safeRadius);
  ctx.arcTo(x, y, x + width, y, safeRadius);
  ctx.closePath();
}

function loadImage(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function wrapCanvasText(ctx, text, maxWidth) {
  const source = cleanString(text);
  if (!source) return [];
  if (!source.includes(' ')) {
    const lines = [];
    let current = '';
    for (const char of source) {
      const next = current + char;
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = char;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines;
  }
  const lines = [];
  let current = '';
  source.split(/\s+/).forEach((word) => {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  });
  if (current) lines.push(current);
  return lines;
}

function triggerDownload(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.click();
}

function hexToRgb(hex) {
  const source = cleanString(hex).replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(source)) return [255, 92, 138];
  return [
    Number.parseInt(source.slice(0, 2), 16),
    Number.parseInt(source.slice(2, 4), 16),
    Number.parseInt(source.slice(4, 6), 16),
  ];
}

function createMonogram(value) {
  const source = cleanString(value).replace(/\s+/g, '');
  return Array.from(source || 'AK').slice(0, 2).join('').toUpperCase();
}

function sanitizeFilename(value) {
  return cleanString(value).replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_').slice(0, 64) || 'export';
}

function clampNumber(value, min, max, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(max, Math.max(min, numeric));
}

function cleanString(value) {
  return String(value ?? '').trim();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clonePlain(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

export default {
  PERSONALITY_PANEL_VERSION,
  PERSONALITY_PANEL_STYLE_ID,
  createPersonalityPanel,
  renderPersonalityPanel,
  drawPersonalityRadar,
  exportPersonalityCard,
  ensurePersonalityPanelStyles,
};
