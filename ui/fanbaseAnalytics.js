import {
  FAN_SEGMENT_KEYS,
  calculateMemberPullProfile,
  collectWeeklyMarketPressure,
  ensureFanbaseState,
  evaluateMemberFanPull,
} from '../engine/fanbaseEngine.js';
import { listMembers } from '../state/gameState.js';

export const FANBASE_ANALYTICS_VERSION = '0.2.0';

const STYLE_ID = 'akb-fanbase-analytics-css';
const DEFAULT_SORT_MODE = 'magnet';
const DEFAULT_SEGMENT_KEY = 'veteran';
const MEMBERS_PER_PAGE = 8;

const SEGMENT_LABELS = Object.freeze({
  veteran: '古參飯',
  newFans: '新規飯',
  theater: '劇場派',
  sns: '社群派',
  kamiOshi: '單推 / 神推',
  dd: '全推飯',
  overseas: '海外飯',
  female: '女飯',
  other: '其他飯圈',
});

const SEGMENT_COLORS = Object.freeze({
  veteran: '#d7ad6a',
  newFans: '#75cfc1',
  theater: '#8cc977',
  sns: '#7db7f4',
  kamiOshi: '#f39aa5',
  dd: '#d9cf75',
  overseas: '#91b8f7',
  female: '#ffb078',
  other: '#a3a8a8',
});

const SORT_OPTIONS = Object.freeze([
  { value: 'magnet', label: '吸粉力', note: '優先看能帶來新觀眾的成員。', tone: 'peach' },
  { value: 'retention', label: '留存力', note: '優先看能穩住核心飯的成員。', tone: 'mint' },
  { value: 'risk', label: '流失風險', note: '優先處理容易掉隊的成員或飯圈。', tone: 'sun' },
  { value: 'segment', label: '飯圈親和', note: '聚焦目前選中的飯圈。', tone: 'sky' },
]);

const MOOD_LABELS = Object.freeze({
  booming: '飯圈升溫',
  warm: '飯圈偏暖',
  stable: '飯圈穩定',
  tense: '飯圈緊繃',
  cynical: '信任偏低',
});

const CSS_TEXT = `
.fanbase-analytics-root {
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
  color: var(--text-brown, #6b5b4b);
}

.fanbase-analytics-root,
.fanbase-analytics-root * {
  box-sizing: border-box;
}

.fanbase-analytics {
  position: relative;
  display: grid;
  gap: 1rem;
  max-width: 100%;
  padding: 1rem;
  border-radius: 24px;
  border: 4px solid var(--border-wood, #d8c8ba);
  background:
    radial-gradient(circle at 24px 24px, rgba(117, 207, 193, 0.18) 0 5px, transparent 6px),
    radial-gradient(circle at 72px 62px, rgba(255, 196, 112, 0.18) 0 4px, transparent 5px),
    linear-gradient(180deg, rgba(255, 253, 247, 0.96), rgba(248, 242, 231, 0.96));
  background-size: 96px 96px, 116px 116px, auto;
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.74), 0 14px 0 rgba(172, 142, 111, 0.18);
  animation: fanbasePopIn 360ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

.fanbase-analytics__hero,
.fanbase-analytics__panel,
.fanbase-analytics__speech {
  min-width: 0;
  border: 3px solid var(--border-wood, #d8c8ba);
  border-radius: 22px;
  background: rgba(255, 253, 247, 0.94);
  box-shadow: 0 5px 0 rgba(172, 142, 111, 0.2);
}

.fanbase-analytics__hero {
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(0, 1.2fr) minmax(280px, 0.8fr);
  align-items: stretch;
  padding: clamp(1rem, 2vw, 1.35rem);
  background:
    radial-gradient(circle at 8% 12%, rgba(117, 207, 193, 0.2), transparent 28%),
    radial-gradient(circle at 96% 22%, rgba(248, 168, 168, 0.22), transparent 28%),
    rgba(255, 253, 247, 0.96);
}

.fanbase-analytics__eyebrow,
.fanbase-analytics__kicker {
  display: inline-flex;
  width: fit-content;
  align-items: center;
  gap: 0.38rem;
  margin: 0 0 0.5rem;
  padding: 0.32rem 0.62rem;
  border-radius: 999px;
  background: rgba(117, 207, 193, 0.18);
  color: #4c9f91;
  font-size: 0.78rem;
  font-weight: 900;
}

.fanbase-analytics__hero h2,
.fanbase-analytics__section-head h3,
.fanbase-analytics__speech strong {
  margin: 0;
  color: var(--text-brown, #6b5b4b);
  font-family: "Segoe UI", "PingFang HK", "Microsoft JhengHei", sans-serif;
  font-weight: 900;
  letter-spacing: 0;
}

.fanbase-analytics__hero h2 {
  font-size: clamp(1.35rem, 2vw, 1.95rem);
  line-height: 1.18;
}

.fanbase-analytics__hero p,
.fanbase-analytics__section-head p,
.fanbase-analytics__speech p,
.fanbase-analytics__empty p,
.fanbase-analytics__member-main span,
.fanbase-analytics__mini-stat span,
.fanbase-analytics__stat span,
.fanbase-analytics__segment-card small,
.fanbase-analytics__segment-card em {
  margin: 0;
  color: var(--text-soft, #8c7d70);
  line-height: 1.58;
  letter-spacing: 0;
}

.fanbase-analytics__hero-copy {
  display: grid;
  align-content: center;
  gap: 0.7rem;
  min-width: 0;
}

.fanbase-analytics__hero-grid,
.fanbase-analytics__impact-grid,
.fanbase-analytics__detail-metrics {
  display: grid;
  gap: 0.7rem;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.fanbase-analytics__stat,
.fanbase-analytics__mini-stat {
  display: grid;
  gap: 0.24rem;
  min-width: 0;
  padding: 0.82rem;
  border: 2px solid rgba(216, 200, 186, 0.78);
  border-radius: 18px;
  background: rgba(255, 250, 239, 0.82);
}

.fanbase-analytics__stat strong,
.fanbase-analytics__mini-stat strong,
.fanbase-analytics__member-score strong,
.fanbase-analytics__legend-row strong,
.fanbase-analytics__segment-card strong {
  min-width: 0;
  color: var(--text-brown, #6b5b4b);
  overflow-wrap: anywhere;
}

.fanbase-analytics__folder-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.52rem;
  min-width: 0;
  margin: 0 0 -0.42rem;
  padding: 0 0.25rem;
}

.fanbase-analytics__folder-tabs button {
  appearance: none;
  position: relative;
  display: inline-grid;
  gap: 0.16rem;
  min-width: 138px;
  min-height: 58px;
  padding: 0.66rem 1rem 0.78rem;
  border: 3px solid var(--border-wood, #d8c8ba);
  border-bottom-width: 0;
  border-radius: 20px 20px 10px 10px;
  background: #f3eadf;
  color: var(--text-brown, #6b5b4b);
  box-shadow: 0 4px 0 rgba(172, 142, 111, 0.18);
  text-align: left;
  cursor: pointer;
  transform: translateY(8px);
  transition: transform 160ms ease, box-shadow 160ms ease, background 160ms ease;
}

.fanbase-analytics__folder-tabs button::after {
  content: "";
  position: absolute;
  inset: 50% auto auto 50%;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.64);
  opacity: 0;
  transform: translate(-50%, -50%) scale(1);
}

.fanbase-analytics__folder-tabs button:active::after {
  animation: fanbaseRipple 360ms ease-out;
}

.fanbase-analytics__folder-tabs button:hover,
.fanbase-analytics__folder-tabs button.is-active {
  transform: translateY(0);
}

.fanbase-analytics__folder-tabs button.is-active {
  z-index: 2;
  background: var(--tab-color, #fffdf7);
  box-shadow: 0 7px 0 rgba(172, 142, 111, 0.2);
}

.fanbase-analytics__folder-tabs strong {
  color: inherit;
  font-size: 0.95rem;
}

.fanbase-analytics__folder-tabs small {
  color: color-mix(in srgb, currentColor 72%, transparent);
  font-size: 0.72rem;
  font-weight: 800;
  line-height: 1.25;
}

.fanbase-analytics__layout {
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(300px, 0.92fr) minmax(360px, 1.08fr);
  align-items: start;
  max-width: 100%;
}

.fanbase-analytics__panel {
  display: grid;
  gap: 0.95rem;
  padding: clamp(0.92rem, 1.7vw, 1.2rem);
  animation: fanbasePageIn 280ms ease both;
}

.fanbase-analytics__panel--wide {
  grid-column: 1 / -1;
}

.fanbase-analytics__section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.8rem;
  min-width: 0;
}

.fanbase-analytics__pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  max-width: 100%;
  padding: 0.3rem 0.7rem;
  border: 2px solid rgba(117, 207, 193, 0.48);
  border-radius: 999px;
  background: rgba(221, 246, 238, 0.94);
  color: #3f8f82;
  font-size: 0.8rem;
  font-weight: 900;
  white-space: nowrap;
}

.fanbase-analytics__pie-wrap {
  display: grid;
  align-items: center;
  gap: 1rem;
  grid-template-columns: minmax(170px, 0.74fr) minmax(0, 1fr);
  min-width: 0;
}

.fanbase-analytics__pie {
  display: grid;
  place-items: center;
  width: min(220px, 100%);
  aspect-ratio: 1;
  border: 4px solid #fff7e8;
  border-radius: 50%;
  background: var(--fanbase-pie, conic-gradient(#75cfc1 0% 100%));
  box-shadow: 0 8px 0 rgba(172, 142, 111, 0.16), inset 0 0 0 1px rgba(107, 91, 75, 0.12);
}

.fanbase-analytics__pie > div {
  display: grid;
  place-items: center;
  width: 50%;
  aspect-ratio: 1;
  border: 3px solid rgba(216, 200, 186, 0.8);
  border-radius: 50%;
  background: rgba(255, 253, 247, 0.95);
  text-align: center;
}

.fanbase-analytics__pie strong {
  color: var(--text-brown, #6b5b4b);
  font-size: 1.25rem;
}

.fanbase-analytics__pie span {
  color: var(--text-soft, #8c7d70);
  font-size: 0.74rem;
  font-weight: 800;
}

.fanbase-analytics__legend,
.fanbase-analytics__segment-grid,
.fanbase-analytics__alert-stack,
.fanbase-analytics__member-table {
  display: grid;
  gap: 0.68rem;
  min-width: 0;
}

.fanbase-analytics__legend-row,
.fanbase-analytics__member-row,
.fanbase-analytics__alert,
.fanbase-analytics__empty {
  min-width: 0;
  border: 2px solid rgba(216, 200, 186, 0.78);
  border-radius: 18px;
  background: rgba(255, 250, 239, 0.82);
}

.fanbase-analytics__legend-row {
  display: grid;
  align-items: center;
  gap: 0.62rem;
  grid-template-columns: auto minmax(0, 1fr);
  padding: 0.74rem;
}

.fanbase-analytics__legend-row > span,
.fanbase-analytics__segment-color {
  width: 0.8rem;
  height: 0.8rem;
  border-radius: 999px;
  background: var(--dot, #75cfc1);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--dot, #75cfc1) 22%, transparent);
}

.fanbase-analytics__segment-grid {
  grid-template-columns: repeat(auto-fit, minmax(164px, 1fr));
}

.fanbase-analytics__segment-card {
  appearance: none;
  position: relative;
  display: grid;
  gap: 0.46rem;
  min-width: 0;
  min-height: 142px;
  padding: 0.82rem;
  border: 3px solid var(--border-wood, #d8c8ba);
  border-radius: 20px;
  background: rgba(255, 253, 247, 0.95);
  color: var(--text-brown, #6b5b4b);
  text-align: left;
  cursor: pointer;
  box-shadow: 0 4px 0 rgba(172, 142, 111, 0.18);
  transition: transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease;
}

.fanbase-analytics__segment-card:hover,
.fanbase-analytics__segment-card.is-selected {
  border-color: var(--dot, #75cfc1);
  background: linear-gradient(135deg, rgba(255, 253, 247, 0.98), color-mix(in srgb, var(--dot, #75cfc1) 16%, white));
  transform: translateY(-3px);
  box-shadow: 0 7px 0 color-mix(in srgb, var(--dot, #75cfc1) 38%, rgba(172, 142, 111, 0.18));
}

.fanbase-analytics__segment-card.is-danger {
  border-color: #f08f91;
}

.fanbase-analytics__segment-card.is-warning {
  border-color: #e2bc69;
}

.fanbase-analytics__bar {
  overflow: hidden;
  height: 0.5rem;
  border-radius: 999px;
  background: rgba(216, 200, 186, 0.52);
}

.fanbase-analytics__bar span {
  display: block;
  width: clamp(0%, var(--value, 0%), 100%);
  height: 100%;
  border-radius: inherit;
  background: var(--bar-color, #75cfc1);
}

.fanbase-analytics__member-row {
  display: grid;
  align-items: center;
  gap: 0.68rem;
  grid-template-columns: 44px minmax(160px, 1fr) repeat(3, minmax(88px, 0.52fr));
  padding: 0.72rem;
}

.fanbase-analytics__member-row.is-danger {
  border-color: #f08f91;
  background: rgba(255, 239, 239, 0.9);
}

.fanbase-analytics__member-row.is-warning {
  border-color: #e2bc69;
  background: rgba(255, 248, 226, 0.92);
}

.fanbase-analytics__rank {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 14px;
  background: #ffd782;
  color: #7a5f1f;
  font-weight: 900;
  box-shadow: 0 3px 0 rgba(154, 119, 45, 0.18);
}

.fanbase-analytics__member-main,
.fanbase-analytics__member-score,
.fanbase-analytics__detail-card {
  display: grid;
  gap: 0.24rem;
  min-width: 0;
}

.fanbase-analytics__member-main strong,
.fanbase-analytics__member-main span {
  overflow-wrap: anywhere;
}

.fanbase-analytics__score-dot {
  display: inline-flex;
  width: 0.62rem;
  height: 0.62rem;
  margin-right: 0.3rem;
  border-radius: 999px;
  background: var(--score-color, #75cfc1);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--score-color, #75cfc1) 22%, transparent);
}

.fanbase-analytics__speech {
  position: relative;
  display: grid;
  gap: 0.72rem;
  padding: 1rem;
  background:
    radial-gradient(circle at 90% 8%, rgba(125, 183, 244, 0.18), transparent 28%),
    rgba(255, 253, 247, 0.96);
}

.fanbase-analytics__speech::before {
  content: "";
  position: absolute;
  top: 24px;
  left: -15px;
  width: 26px;
  height: 26px;
  border-left: 3px solid var(--border-wood, #d8c8ba);
  border-bottom: 3px solid var(--border-wood, #d8c8ba);
  border-radius: 0 0 0 8px;
  background: rgba(255, 253, 247, 0.96);
  transform: rotate(45deg);
}

.fanbase-analytics__advisor {
  display: inline-flex;
  width: fit-content;
  align-items: center;
  gap: 0.45rem;
  padding: 0.36rem 0.68rem;
  border: 2px solid rgba(117, 207, 193, 0.54);
  border-radius: 999px;
  background: rgba(221, 246, 238, 0.94);
  color: #3f8f82;
  font-weight: 900;
}

.fanbase-analytics__advisor svg {
  width: 18px;
  height: 18px;
}

.fanbase-analytics__impact-grid,
.fanbase-analytics__detail-metrics {
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
}

.fanbase-analytics__mini-stat.is-good,
.fanbase-analytics__alert.is-good {
  border-color: #87cf93;
  background: rgba(231, 248, 229, 0.92);
}

.fanbase-analytics__mini-stat.is-warning,
.fanbase-analytics__alert.is-warning {
  border-color: #e2bc69;
  background: rgba(255, 248, 226, 0.92);
}

.fanbase-analytics__mini-stat.is-danger,
.fanbase-analytics__alert.is-danger {
  border-color: #f08f91;
  background: rgba(255, 239, 239, 0.92);
}

.fanbase-analytics__alert,
.fanbase-analytics__empty {
  display: grid;
  gap: 0.28rem;
  padding: 0.82rem;
}

.fanbase-analytics__alert strong {
  color: var(--text-brown, #6b5b4b);
}

.fanbase-analytics__nav-row,
.fanbase-analytics__pager {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
}

.fanbase-analytics__nav-row button,
.fanbase-analytics__pager button {
  appearance: none;
  min-height: 42px;
  padding: 0.56rem 0.88rem;
  border: 3px solid rgba(78, 162, 148, 0.45);
  border-radius: 999px;
  background: var(--nook-green, #67c2a3);
  color: #fff;
  font-weight: 900;
  cursor: pointer;
  box-shadow: 0 4px 0 var(--nook-green-dark, #4ea294);
}

.fanbase-analytics__pager button[disabled] {
  cursor: default;
  opacity: 0.54;
  transform: none;
}

.fanbase-analytics__pager span {
  color: var(--text-soft, #8c7d70);
  font-weight: 900;
}

@keyframes fanbasePopIn {
  from { opacity: 0; transform: translateY(14px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes fanbasePageIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes fanbaseRipple {
  from { opacity: 0.55; transform: translate(-50%, -50%) scale(1); }
  to { opacity: 0; transform: translate(-50%, -50%) scale(24); }
}

@media (max-width: 1180px) {
  .fanbase-analytics__hero,
  .fanbase-analytics__layout {
    grid-template-columns: 1fr;
  }

  .fanbase-analytics__speech::before {
    display: none;
  }
}

@media (max-width: 820px) {
  .fanbase-analytics {
    padding: 0.7rem;
    border-radius: 20px;
  }

  .fanbase-analytics__folder-tabs button {
    min-width: min(100%, 148px);
    flex: 1 1 142px;
  }

  .fanbase-analytics__hero-grid,
  .fanbase-analytics__pie-wrap,
  .fanbase-analytics__member-row {
    grid-template-columns: 1fr;
  }

  .fanbase-analytics__section-head {
    display: grid;
  }

  .fanbase-analytics__pie {
    justify-self: center;
    width: min(220px, 78vw);
  }
}
`;

export function ensureFanbaseAnalyticsStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing?.tagName === 'STYLE') {
    if (existing.dataset.version !== FANBASE_ANALYTICS_VERSION) {
      existing.textContent = CSS_TEXT;
      existing.dataset.version = FANBASE_ANALYTICS_VERSION;
    }
    return existing;
  }
  if (existing) existing.remove();

  const style = documentRef.createElement('style');
  style.id = STYLE_ID;
  style.dataset.version = FANBASE_ANALYTICS_VERSION;
  style.textContent = CSS_TEXT;
  documentRef.head.appendChild(style);
  return style;
}

export function createFanbaseAnalytics(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createFanbaseAnalytics() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureFanbaseAnalyticsStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedSegment: normalizeSegmentKey(options.initialSelectedSegment) || DEFAULT_SEGMENT_KEY,
    sortMode: normalizeSortMode(options.initialSortMode),
    memberPage: 0,
    callbacks: {
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'fanbase-analytics-root';
  state.root.dataset.uiModule = 'fanbase-analytics';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('change', onChange);
  render();

  return {
    version: FANBASE_ANALYTICS_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSelectedSegment != null) {
        state.selectedSegment = normalizeSegmentKey(nextOptions.initialSelectedSegment) || state.selectedSegment;
        state.memberPage = 0;
      }
      if (nextOptions.initialSortMode != null) {
        state.sortMode = normalizeSortMode(nextOptions.initialSortMode);
        state.memberPage = 0;
      }
      state.callbacks = {
        ...state.callbacks,
        onNavigate: nextOptions.onNavigate ?? state.callbacks.onNavigate,
      };
      render();
      return this;
    },
    destroy() {
      state.root.removeEventListener('click', onClick);
      state.root.removeEventListener('change', onChange);
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest?.('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;

    const action = clean(trigger.dataset.action);
    if (action === 'select-segment') {
      state.selectedSegment = normalizeSegmentKey(trigger.dataset.segmentKey) || state.selectedSegment;
      state.memberPage = 0;
      render();
      return;
    }

    if (action === 'sort-members') {
      state.sortMode = normalizeSortMode(trigger.dataset.sortMode);
      state.memberPage = 0;
      render();
      return;
    }

    if (action === 'page-members') {
      state.memberPage = Math.max(0, state.memberPage + clampInt(trigger.dataset.delta, -1, 1, 0));
      render();
      return;
    }

    if (action === 'open-campaign') {
      state.callbacks.onNavigate?.('campaign', { tab: 'campaign' });
      return;
    }

    if (action === 'open-trend') {
      state.callbacks.onNavigate?.('trend', { tab: 'trend' });
    }
  }

  function onChange(event) {
    const targetRef = event.target;
    if (!targetRef) return;
    if (targetRef.name === 'fanbaseSortMode') {
      state.sortMode = normalizeSortMode(targetRef.value);
      state.memberPage = 0;
      render();
    }
    if (targetRef.name === 'fanbaseSegment') {
      state.selectedSegment = normalizeSegmentKey(targetRef.value) || state.selectedSegment;
      state.memberPage = 0;
      render();
    }
  }

  function render() {
    const snapshot = buildFanbaseAnalyticsSnapshot(state.gameState, {
      selectedSegment: state.selectedSegment,
      sortMode: state.sortMode,
    });
    const totalPages = Math.max(1, Math.ceil(snapshot.members.length / MEMBERS_PER_PAGE));
    const page = Math.min(state.memberPage, totalPages - 1);
    state.memberPage = page;
    const pageMembers = snapshot.members.slice(page * MEMBERS_PER_PAGE, (page + 1) * MEMBERS_PER_PAGE);

    state.root.innerHTML = `
      <div class="fanbase-analytics">
        <section class="fanbase-analytics__hero">
          <div class="fanbase-analytics__hero-copy">
            <span class="fanbase-analytics__eyebrow">${renderMiniIcon('spark')} 飯圈分析室</span>
            <h2>深度飯圈與受眾分析</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="fanbase-analytics__hero-grid">
            ${renderStat('總粉絲數', formatInteger(snapshot.totalFans))}
            ${renderStat('古參比例', `${formatPercent(snapshot.veteranShare)} / ${formatInteger(snapshot.veteranSize)}`)}
            ${renderStat('新規比例', `${formatPercent(snapshot.newFansShare)} / ${formatInteger(snapshot.newFansSize)}`)}
            ${renderStat('流失警訊', `${snapshot.churnRiskSegments.length} 個飯圈`)}
          </div>
        </section>

        <nav class="fanbase-analytics__folder-tabs" aria-label="飯圈分析排序">
          ${SORT_OPTIONS.map((option) => renderSortTab(option, snapshot.sortMode)).join('')}
        </nav>

        <div class="fanbase-analytics__layout">
          <article class="fanbase-analytics__panel">
            <div class="fanbase-analytics__section-head">
              <div>
                <span class="fanbase-analytics__kicker">${renderMiniIcon('pie')} 飯圈組成</span>
                <h3>古參與新規的平衡</h3>
                <p>這裡用比例、信任與消費力判斷本週應該穩核心，還是把新規觀眾接住。</p>
              </div>
              <span class="fanbase-analytics__pill">${escapeHtml(snapshot.moodLabel)}</span>
            </div>
            <div class="fanbase-analytics__pie-wrap">
              <div class="fanbase-analytics__pie" style="${escapeHtml(snapshot.pieStyle)}">
                <div>
                  <strong>${formatPercent(snapshot.newFansShare)}</strong>
                  <span>新規佔比</span>
                </div>
              </div>
              <div class="fanbase-analytics__legend">
                ${snapshot.audienceMix.map(renderLegendRow).join('')}
              </div>
            </div>
          </article>

          <article class="fanbase-analytics__speech">
            <span class="fanbase-analytics__advisor">${renderMiniIcon('advisor')} 飯圈觀察員</span>
            <strong>${escapeHtml(snapshot.advisorTitle)}</strong>
            <p>${escapeHtml(snapshot.toolbarNote)}</p>
            <div class="fanbase-analytics__impact-grid">
              ${renderMiniStat('推廣壓力', formatScore(snapshot.pressure.extractionPressure), snapshot.pressureTone)}
              ${renderMiniStat('信任受損', formatScore(snapshot.pressure.trustDamage), snapshot.trustTone)}
              ${renderMiniStat('最強飯圈', snapshot.strongestSegmentLabel, 'good')}
              ${renderMiniStat('需要補強', snapshot.weakestSegmentLabel, snapshot.weakestTone)}
            </div>
            <div class="fanbase-analytics__nav-row">
              <button type="button" data-action="open-campaign">調整宣傳節奏</button>
              <button type="button" data-action="open-trend">查看風向報告</button>
            </div>
          </article>

          <article class="fanbase-analytics__panel fanbase-analytics__panel--wide">
            <div class="fanbase-analytics__section-head">
              <div>
                <span class="fanbase-analytics__kicker">${renderMiniIcon('segments')} 飯圈健康度</span>
                <h3>各飯圈狀態</h3>
                <p>點選一個飯圈後，下面的成員表會轉為該飯圈的親和排序。</p>
              </div>
              <span class="fanbase-analytics__pill">${escapeHtml(snapshot.selectedSegment.label)}</span>
            </div>
            <div class="fanbase-analytics__segment-grid">
              ${snapshot.segments.map((segment) => renderSegmentCard(segment, snapshot.selectedSegmentKey)).join('')}
            </div>
          </article>

          <article class="fanbase-analytics__panel fanbase-analytics__panel--wide">
            <div class="fanbase-analytics__section-head">
              <div>
                <span class="fanbase-analytics__kicker">${renderMiniIcon('member')} 成員吸粉力與留存力</span>
                <h3>本週成員受眾表現</h3>
                <p>成員列表已分頁，避免一路向下滑；顏色會按能力與風險自動分級。</p>
              </div>
              <span class="fanbase-analytics__pill">第 ${page + 1} / ${totalPages} 頁</span>
            </div>
            ${pageMembers.length ? `
              <div class="fanbase-analytics__member-table">
                ${pageMembers.map((member, index) => renderMemberRow(member, page * MEMBERS_PER_PAGE + index)).join('')}
              </div>
              ${renderPager(page, totalPages, snapshot.members.length)}
            ` : renderEmpty('暫無成員資料', '完成成員載入後，這裡會顯示吸粉與留存分析。')}
          </article>

          <article class="fanbase-analytics__panel fanbase-analytics__panel--wide">
            <div class="fanbase-analytics__section-head">
              <div>
                <span class="fanbase-analytics__kicker">${renderMiniIcon('alert')} 營運壓力</span>
                <h3>本週處理建議</h3>
                <p>把推廣壓力、信任傷害與飯圈流失警訊合併成可行動的提示。</p>
              </div>
            </div>
            <div class="fanbase-analytics__alert-stack">
              ${snapshot.impactAlerts.length ? snapshot.impactAlerts.map(renderAlert).join('') : renderEmpty('暫無急切警訊', '目前飯圈仍可承受本週推廣節奏。')}
            </div>
          </article>
        </div>
      </div>
    `;
  }
}

export function buildFanbaseAnalyticsSnapshot(gameState, options = {}) {
  if (gameState) ensureFanbaseState(gameState);

  const sortMode = normalizeSortMode(options.sortMode);
  const selectedSegmentKey = normalizeSegmentKey(options.selectedSegment) || DEFAULT_SEGMENT_KEY;
  const fanbase = gameState?.fanbase ?? {};
  const pressure = gameState ? collectWeeklyMarketPressure(gameState) : { extractionPressure: 0, trustDamage: 0 };
  const memberPull = gameState ? evaluateMemberFanPull(gameState) : { bySegment: {}, summary: {} };
  const rawSegments = fanbase.segments ?? {};
  const segments = FAN_SEGMENT_KEYS.map((key) => normalizeSegment(rawSegments[key], key));
  const totalFans = Math.max(0, round2(segments.reduce((total, segment) => total + segment.size, 0)));
  const pullScale = Math.max(1, ...Object.values(memberPull.bySegment ?? {}).map((value) => num(value, 0)));

  const enrichedSegments = segments.map((segment) => enrichSegment(segment, {
    totalFans,
    pressure,
    pullSupportRaw: num(memberPull.bySegment?.[segment.key], 0),
    pullScale,
  }));

  const selectedSegment = enrichedSegments.find((segment) => segment.key === selectedSegmentKey) ?? enrichedSegments[0] ?? createEmptySegment(DEFAULT_SEGMENT_KEY);
  const audienceMix = buildAudienceMix(enrichedSegments, totalFans);
  const memberRows = buildMemberRows(gameState, selectedSegment.key, sortMode);
  const churnRiskSegments = enrichedSegments.filter((segment) =>
    segment.riskTone === 'danger' ||
    (segment.riskTone === 'warning' && (pressure.trustDamage >= 12 || pressure.extractionPressure >= 55))
  );
  const summary = memberPull.summary ?? fanbase.lastMemberPullSummary ?? {};
  const strongestSegmentKey = clean(summary.strongestSegment) || findHighestSegment(enrichedSegments, 'pullSupport')?.key || DEFAULT_SEGMENT_KEY;
  const weakestSegmentKey = clean(summary.weakestSegment) || findLowestSegment(enrichedSegments, 'pullSupport')?.key || DEFAULT_SEGMENT_KEY;
  const veteran = enrichedSegments.find((segment) => segment.key === 'veteran') ?? createEmptySegment('veteran');
  const newFans = enrichedSegments.find((segment) => segment.key === 'newFans') ?? createEmptySegment('newFans');
  const pressureTone = damageTone(pressure.extractionPressure, { danger: 70, warning: 52 });
  const trustTone = damageTone(pressure.trustDamage, { danger: 18, warning: 10 });
  const weakestTone = scoreTone(findLowestSegment(enrichedSegments, 'healthScore')?.healthScore ?? 100);

  return {
    version: FANBASE_ANALYTICS_VERSION,
    sortMode,
    selectedSegmentKey: selectedSegment.key,
    selectedSegment,
    totalFans,
    veteranSize: veteran.size,
    newFansSize: newFans.size,
    veteranShare: veteran.share,
    newFansShare: newFans.share,
    audienceMix,
    pieStyle: buildPieStyle(audienceMix),
    segments: enrichedSegments,
    members: memberRows,
    churnRiskSegments,
    pressure,
    pressureTone,
    trustTone,
    strongestSegmentKey,
    strongestSegmentLabel: segmentLabel(strongestSegmentKey),
    weakestSegmentKey,
    weakestSegmentLabel: segmentLabel(weakestSegmentKey),
    weakestTone,
    moodLabel: formatMood(fanbase.mood, fanbase.trend),
    advisorTitle: buildAdvisorTitle({ churnRiskSegments, pressure, selectedSegment }),
    toolbarNote: buildToolbarNote({ churnRiskSegments, pressure, selectedSegment, sortMode }),
    heroCopy: buildHeroCopy({ veteran, newFans, churnRiskSegments, pressure }),
    impactAlerts: buildImpactAlerts({ churnRiskSegments, pressure, selectedSegment, memberRows }),
  };
}

function buildMemberRows(gameState, selectedSegmentKey, sortMode) {
  const rawRows = listMembers(gameState).map((member) => {
    const pull = calculateMemberPullProfile(member);
    const retentionScore = estimateMemberRetention(member, pull);
    const segmentScoreRaw = num(pull.bySegment?.[selectedSegmentKey], 0);
    const riskScore = clamp(
      100 - retentionScore +
        num(member?.status?.graduationRisk, 0) * 0.35 +
        num(member?.status?.hiddenFatigue, 0) * 0.18,
      0,
      100
    );

    return {
      id: clean(member?.id),
      name: resolveMemberName(member),
      generation: clean(member?.profile?.generation || member?.profile?.generationGroup || member?.profile?.role),
      rawMagnet: num(pull.totalPull, 0),
      rawRetention: retentionScore,
      segmentScoreRaw,
      riskScore,
      pull,
      tags: buildMemberTags(member, retentionScore),
      tone: scoreTone(retentionScore, { danger: 45, warning: 64 }),
    };
  });

  const maxMagnet = Math.max(1, ...rawRows.map((row) => row.rawMagnet));
  const maxSegment = Math.max(1, ...rawRows.map((row) => row.segmentScoreRaw));
  const rows = rawRows.map((row) => ({
    ...row,
    magnetScore: clamp(round2((row.rawMagnet / maxMagnet) * 100), 0, 100),
    retentionScore: round2(row.rawRetention),
    selectedSegmentScore: clamp(round2((row.segmentScoreRaw / maxSegment) * 100), 0, 100),
  }));

  return rows.sort((left, right) => compareMemberRows(left, right, sortMode));
}

function compareMemberRows(left, right, sortMode) {
  if (sortMode === 'retention') return right.retentionScore - left.retentionScore || right.magnetScore - left.magnetScore;
  if (sortMode === 'risk') return right.riskScore - left.riskScore || left.retentionScore - right.retentionScore;
  if (sortMode === 'segment') return right.selectedSegmentScore - left.selectedSegmentScore || right.magnetScore - left.magnetScore;
  return right.magnetScore - left.magnetScore || right.retentionScore - left.retentionScore;
}

function enrichSegment(segment, context) {
  const share = context.totalFans > 0 ? round2((segment.size / context.totalFans) * 100) : 0;
  const pullSupport = clamp(round2((num(context.pullSupportRaw, 0) / context.pullScale) * 100), 0, 100);
  const pressureDrag = num(context.pressure?.trustDamage, 0) * 0.28 + num(context.pressure?.extractionPressure, 0) * 0.1;
  const movementScore = round2(
    (pullSupport - 50) * 0.22 +
      (segment.trust - 55) * 0.18 +
      (segment.retention - 55) * 0.24 +
      (segment.wallet - 70) * 0.08 +
      (segment.growthBias - 1) * 16 -
      pressureDrag
  );
  const healthScore = clamp(round2(segment.retention * 0.42 + segment.trust * 0.34 + segment.wallet * 0.16 + pullSupport * 0.08), 0, 100);
  const riskTone = deriveSegmentTone({ segment, movementScore, healthScore, pressure: context.pressure });

  return {
    ...segment,
    share,
    pullSupport,
    movementScore,
    healthScore,
    riskTone,
    detail: buildSegmentDetail(segment, { movementScore, healthScore, riskTone, pressure: context.pressure }),
  };
}

function buildAudienceMix(segments, totalFans) {
  const veteran = segments.find((segment) => segment.key === 'veteran') ?? createEmptySegment('veteran');
  const newFans = segments.find((segment) => segment.key === 'newFans') ?? createEmptySegment('newFans');
  const otherSize = Math.max(0, totalFans - veteran.size - newFans.size);
  const makeSlice = (key, size) => ({
    key,
    label: segmentLabel(key),
    size,
    share: totalFans > 0 ? round2((size / totalFans) * 100) : 0,
    color: SEGMENT_COLORS[key] || SEGMENT_COLORS.other,
  });
  return [
    makeSlice('veteran', veteran.size),
    makeSlice('newFans', newFans.size),
    makeSlice('other', otherSize),
  ];
}

function buildPieStyle(audienceMix) {
  let cursor = 0;
  const stops = audienceMix.map((slice) => {
    const start = cursor;
    cursor = Math.min(100, cursor + slice.share);
    return `${slice.color} ${round2(start)}% ${round2(cursor)}%`;
  });
  if (!stops.length || cursor <= 0) {
    stops.push(`${SEGMENT_COLORS.other} 0% 100%`);
  }
  return `--fanbase-pie: conic-gradient(${stops.join(', ')});`;
}

function buildHeroCopy({ veteran, newFans, churnRiskSegments, pressure }) {
  const balance = veteran.share >= newFans.share
    ? `古參飯佔 ${formatPercent(veteran.share)}，核心支撐仍然較厚。`
    : `新規飯佔 ${formatPercent(newFans.share)}，需要把首次接觸轉成長期關注。`;
  const riskCopy = churnRiskSegments.length
    ? `目前有 ${churnRiskSegments.length} 個飯圈出現警訊，優先處理 ${churnRiskSegments[0].label}。`
    : '目前未見急切流失警訊，可以維持溫和推進。';
  return `${balance} 本週推廣壓力 ${formatScore(pressure.extractionPressure)}，信任受損 ${formatScore(pressure.trustDamage)}。${riskCopy}`;
}

function buildAdvisorTitle({ churnRiskSegments, pressure, selectedSegment }) {
  if (churnRiskSegments.length) return `${churnRiskSegments[0].label} 需要先安撫`;
  if (pressure.trustDamage >= 12) return '宣傳節奏需要降噪';
  if (selectedSegment.movementScore >= 10) return `${selectedSegment.label} 可以加推`;
  return '本週適合穩定經營';
}

function buildToolbarNote({ churnRiskSegments, pressure, selectedSegment, sortMode }) {
  const sortLabel = SORT_OPTIONS.find((option) => option.value === sortMode)?.label || SORT_OPTIONS[0].label;
  if (churnRiskSegments.length > 0) {
    return `目前以「${sortLabel}」排序。${selectedSegment.label} 的變化值為 ${signedNumber(selectedSegment.movementScore)}，信任受損為 ${formatScore(pressure.trustDamage)}；建議先安排低壓曝光和成員互動。`;
  }
  return `目前以「${sortLabel}」排序。${selectedSegment.label} 狀態 ${formatScore(selectedSegment.healthScore)}，可配合宣傳企劃安排節奏較柔和的內容。`;
}

function buildImpactAlerts({ churnRiskSegments, pressure, selectedSegment, memberRows }) {
  const alerts = [];
  if (pressure.extractionPressure >= 65) {
    alerts.push({
      tone: 'danger',
      title: '推廣壓力偏高',
      body: `本週壓力已到 ${formatScore(pressure.extractionPressure)}，建議減少同時收費或高曝光活動，避免飯圈疲勞。`,
    });
  }
  if (pressure.trustDamage >= 18) {
    alerts.push({
      tone: 'danger',
      title: '信任受損明顯',
      body: `信任受損為 ${formatScore(pressure.trustDamage)}，請先用透明說明、劇場內容或成員關懷回穩。`,
    });
  }
  churnRiskSegments.slice(0, 3).forEach((segment) => {
    alerts.push({
      tone: segment.riskTone,
      title: `${segment.label} 有流失警訊`,
      body: `${segment.detail} 可優先安排 ${memberRows[0]?.name || '高留存成員'} 參與低壓曝光。`,
    });
  });
  if (selectedSegment.movementScore >= 10) {
    alerts.push({
      tone: 'good',
      title: `${selectedSegment.label} 反應良好`,
      body: `變化值 ${signedNumber(selectedSegment.movementScore)}，可以承接一個小型自家內容或宣傳節點。`,
    });
  }
  return alerts.slice(0, 5);
}

function estimateMemberRetention(member, pull) {
  const attributes = member?.attributes ?? {};
  const status = member?.status ?? {};
  const seasonal = member?.seasonal ?? {};
  const corePull = average([
    num(pull.bySegment?.veteran, 0),
    num(pull.bySegment?.theater, 0),
    num(pull.bySegment?.kamiOshi, 0),
    num(pull.bySegment?.female, 0),
  ]);
  const coreScore = normalizeAttributeScore(corePull);
  const reliability = average([
    normalizeAttributeScore(attributes.consistency, 50),
    normalizeAttributeScore(attributes.professionalism, 50),
    normalizeAttributeScore(attributes.fan_service ?? attributes.fanService, 50),
    normalizeAttributeScore(attributes.talk, 50),
    normalizeAttributeScore(attributes.stage_presence ?? attributes.stagePresence, 50),
  ]);
  const loyalty = clamp(num(status.loyalty, 75), 0, 100);
  const morale = clamp(num(status.morale, 80), 0, 100);
  const fatiguePenalty =
    num(status.hiddenFatigue, 0) * 0.16 +
    num(status.fatigue, 0) * 0.08 +
    num(status.graduationRisk, 0) * 0.22 +
    num(status.injuryDays, 0) * 1.8 +
    Math.max(0, num(seasonal.recentWorkload, 0) - 55) * 0.12 +
    (status.availabilityLock ? 8 : 0);

  return clamp(round2(coreScore * 0.36 + reliability * 0.28 + loyalty * 0.24 + morale * 0.12 - fatiguePenalty), 0, 100);
}

function buildMemberTags(member, retentionScore) {
  const tags = [];
  const attributes = member?.attributes ?? {};
  const status = member?.status ?? {};
  const market = member?.market ?? {};
  if (num(market.fame, 0) >= 55) tags.push('知名度高');
  if (num(attributes.sns_skill ?? attributes.snsSkill, 0) >= 16 || num(attributes.sns_skill ?? attributes.snsSkill, 0) >= 70) tags.push('社群強');
  if (num(attributes.fan_service ?? attributes.fanService, 0) >= 16 || num(attributes.fan_service ?? attributes.fanService, 0) >= 70) tags.push('飯撒佳');
  if (num(status.hiddenFatigue, 0) >= 55 || num(status.fatigue, 0) >= 65) tags.push('疲勞高');
  if (num(status.graduationRisk, 0) >= 50) tags.push('畢業風險');
  if (retentionScore >= 78) tags.push('核心穩定');
  return tags.slice(0, 4);
}

function normalizeSegment(segment, key) {
  const segmentKey = normalizeSegmentKey(segment?.key) || key;
  return {
    key: segmentKey,
    label: clean(segment?.label) || segmentLabel(segmentKey),
    size: Math.max(0, round2(num(segment?.size, 0))),
    wallet: clamp(round2(num(segment?.wallet, 0)), 0, 150),
    trust: clamp(round2(num(segment?.trust, 0)), 0, 100),
    retention: clamp(round2(num(segment?.retention, 0)), 0, 100),
    growthBias: round2(num(segment?.growthBias, 1)),
    color: SEGMENT_COLORS[segmentKey] || SEGMENT_COLORS.other,
  };
}

function createEmptySegment(key) {
  return enrichSegment(normalizeSegment(null, key), {
    totalFans: 0,
    pressure: { extractionPressure: 0, trustDamage: 0 },
    pullSupportRaw: 0,
    pullScale: 1,
  });
}

function deriveSegmentTone({ segment, movementScore, healthScore, pressure }) {
  if (
    healthScore < 44 ||
    segment.retention < 38 ||
    segment.trust < 40 ||
    movementScore <= -14 ||
    (pressure.trustDamage >= 18 && segment.trust < 55)
  ) {
    return 'danger';
  }
  if (healthScore < 62 || segment.retention < 55 || segment.trust < 55 || movementScore < -5) {
    return 'warning';
  }
  if (movementScore >= 12 && healthScore >= 68) return 'good';
  return 'neutral';
}

function buildSegmentDetail(segment, { movementScore, healthScore, riskTone, pressure }) {
  if (riskTone === 'danger') {
    return `${segment.label} 健康度 ${formatScore(healthScore)}，變化 ${signedNumber(movementScore)}；信任受損 ${formatScore(pressure.trustDamage)}，需要先降低刺激。`;
  }
  if (riskTone === 'warning') {
    return `${segment.label} 留存 ${formatScore(segment.retention)}，仍可透過低壓曝光與劇場內容回穩。`;
  }
  if (riskTone === 'good') {
    return `${segment.label} 變化 ${signedNumber(movementScore)}，適合承接小型宣傳或自家內容。`;
  }
  return `${segment.label} 狀態平穩，健康度 ${formatScore(healthScore)}，適合維持節奏。`;
}

function renderSortTab(option, activeSortMode) {
  const toneColor = {
    peach: '#ffd4cf',
    mint: '#ddf6ee',
    sun: '#ffe6a9',
    sky: '#dff0ff',
  }[option.tone] || '#fffdf7';
  return `
    <button
      type="button"
      class="${option.value === activeSortMode ? 'is-active' : ''}"
      style="${escapeHtml(`--tab-color:${toneColor}`)}"
      data-action="sort-members"
      data-sort-mode="${escapeHtml(option.value)}"
    >
      <strong>${escapeHtml(option.label)}</strong>
      <small>${escapeHtml(option.note)}</small>
    </button>
  `;
}

function renderStat(label, value) {
  return `<div class="fanbase-analytics__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderMiniStat(label, value, tone = 'neutral') {
  return `<div class="fanbase-analytics__mini-stat is-${escapeHtml(tone)}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderLegendRow(item) {
  return `
    <div class="fanbase-analytics__legend-row">
      <span style="${escapeHtml(`--dot:${item.color}`)}"></span>
      <div>
        <strong>${escapeHtml(item.label)}</strong>
        <p>${formatPercent(item.share)} / ${formatInteger(item.size)}</p>
      </div>
    </div>
  `;
}

function renderSegmentCard(segment, selectedSegmentKey) {
  const barColor = scoreColor(segment.healthScore, false);
  return `
    <button
      type="button"
      class="fanbase-analytics__segment-card is-${escapeHtml(segment.riskTone)} ${segment.key === selectedSegmentKey ? 'is-selected' : ''}"
      style="${escapeHtml(`--dot:${segment.color};--bar-color:${barColor}`)}"
      data-action="select-segment"
      data-segment-key="${escapeHtml(segment.key)}"
    >
      <span class="fanbase-analytics__segment-color"></span>
      <strong>${escapeHtml(segment.label)}</strong>
      <small>${formatPercent(segment.share)} / ${formatInteger(segment.size)}</small>
      <div class="fanbase-analytics__bar" style="${escapeHtml(`--value:${segment.healthScore}%`)}"><span></span></div>
      <em>信任 ${formatScore(segment.trust)} / 留存 ${formatScore(segment.retention)} / ${signedNumber(segment.movementScore)}</em>
    </button>
  `;
}

function renderMemberRow(member, index) {
  return `
    <article class="fanbase-analytics__member-row is-${escapeHtml(member.tone)}">
      <div class="fanbase-analytics__rank">${index + 1}</div>
      <div class="fanbase-analytics__member-main">
        <strong>${escapeHtml(member.name)}</strong>
        <span>${escapeHtml(member.generation || '成員')} ${member.tags.length ? `/ ${member.tags.map(escapeHtml).join(' / ')}` : ''}</span>
      </div>
      ${renderMemberScore('吸粉力', member.magnetScore)}
      ${renderMemberScore('留存力', member.retentionScore)}
      ${renderMemberScore('飯圈親和', member.selectedSegmentScore)}
    </article>
  `;
}

function renderMemberScore(label, score) {
  return `
    <div class="fanbase-analytics__member-score">
      <span><i class="fanbase-analytics__score-dot" style="${escapeHtml(`--score-color:${scoreColor(score)}`)}"></i>${escapeHtml(label)}</span>
      <strong>${formatScore(score)}</strong>
    </div>
  `;
}

function renderPager(page, totalPages, totalMembers) {
  return `
    <div class="fanbase-analytics__pager">
      <button type="button" data-action="page-members" data-delta="-1"${page <= 0 ? ' disabled' : ''}>上一頁</button>
      <span>${formatInteger(totalMembers)} 位成員 · 第 ${page + 1} / ${totalPages} 頁</span>
      <button type="button" data-action="page-members" data-delta="1"${page >= totalPages - 1 ? ' disabled' : ''}>下一頁</button>
    </div>
  `;
}

function renderAlert(alert) {
  return `
    <div class="fanbase-analytics__alert is-${escapeHtml(alert.tone || 'neutral')}">
      <strong>${escapeHtml(alert.title)}</strong>
      <p>${escapeHtml(alert.body)}</p>
    </div>
  `;
}

function renderEmpty(title, body) {
  return `
    <div class="fanbase-analytics__empty">
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(body)}</p>
    </div>
  `;
}

function renderMiniIcon(kind) {
  const icons = {
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.1L19 10l-5.2 1.9L12 17l-1.8-5.1L5 10l5.2-1.9L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/></svg>',
    pie: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M11 3a9 9 0 1 0 9 9h-9z"/><path d="M14 3.5A9 9 0 0 1 20.5 10H14z"/></svg>',
    advisor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11a5 5 0 0 1 10 0"/><path d="M5 11h14v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M9 15h.01"/><path d="M15 15h.01"/></svg>',
    segments: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M4 12h12"/><path d="M4 17h8"/><path d="M18 15l2 2 2-4"/></svg>',
    member: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/><path d="M5 21a7 7 0 0 1 14 0"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 4.4 2.8 18a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 4.4a2 2 0 0 0-3.4 0z"/></svg>',
  };
  return icons[kind] || icons.spark;
}

function resolveMemberName(member) {
  return clean(
    member?.profile?.name_zh_hk ||
      member?.profile?.name_zh_tw ||
      member?.profile?.name_ja ||
      member?.profile?.nickname ||
      member?.id
  ) || '未命名成員';
}

function scoreColor(score, highIsGood = true) {
  const value = clamp(num(score, 0), 0, 100);
  const danger = highIsGood ? value < 45 : value >= 70;
  const warning = highIsGood ? value < 64 : value >= 52;
  if (danger) return '#f08f91';
  if (warning) return '#e2bc69';
  return '#75cfc1';
}

function scoreTone(score, thresholds = { danger: 45, warning: 64 }) {
  const value = num(score, 0);
  if (value < thresholds.danger) return 'danger';
  if (value < thresholds.warning) return 'warning';
  if (value >= 78) return 'good';
  return 'neutral';
}

function damageTone(score, thresholds = { danger: 18, warning: 10 }) {
  const value = num(score, 0);
  if (value >= thresholds.danger) return 'danger';
  if (value >= thresholds.warning) return 'warning';
  return 'good';
}

function segmentLabel(key) {
  return SEGMENT_LABELS[key] || SEGMENT_LABELS.other;
}

function normalizeSegmentKey(value) {
  const key = clean(value);
  return FAN_SEGMENT_KEYS.includes(key) ? key : '';
}

function normalizeSortMode(value) {
  const key = clean(value) || DEFAULT_SORT_MODE;
  return SORT_OPTIONS.some((option) => option.value === key) ? key : DEFAULT_SORT_MODE;
}

function formatMood(mood, trend) {
  const base = MOOD_LABELS[clean(mood)] || MOOD_LABELS.stable;
  if (trend === 'up') return `${base}上行`;
  if (trend === 'down') return `${base}下行`;
  return base;
}

function findHighestSegment(segments, key) {
  return [...segments].sort((left, right) => num(right?.[key], 0) - num(left?.[key], 0))[0] ?? null;
}

function findLowestSegment(segments, key) {
  return [...segments].sort((left, right) => num(left?.[key], 0) - num(right?.[key], 0))[0] ?? null;
}

function normalizeAttributeScore(value, fallback = 50) {
  const raw = num(value, fallback);
  return raw <= 25 ? clamp((raw / 20) * 100, 0, 100) : clamp(raw, 0, 100);
}

function formatInteger(value) {
  return Math.round(num(value, 0)).toLocaleString('zh-HK');
}

function formatPercent(value) {
  return `${round2(num(value, 0))}%`;
}

function formatScore(value) {
  return `${Math.round(num(value, 0))}`;
}

function signedNumber(value) {
  const amount = round2(num(value, 0));
  return `${amount >= 0 ? '+' : ''}${amount}`;
}

function average(values = []) {
  const valid = values.map((value) => num(value, NaN)).filter((value) => Number.isFinite(value));
  if (!valid.length) return 0;
  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

function round2(value) {
  const numeric = num(value, 0);
  return Math.round(numeric * 100) / 100;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value, min)));
}

function clampInt(value, min, max, fallback = min) {
  return Math.round(clamp(Number.isFinite(Number(value)) ? Number(value) : fallback, min, max));
}

function num(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

function resolveElement(target, documentRef = globalThis.document) {
  if (!target) return null;
  if (typeof target === 'string') return documentRef?.querySelector?.(target) ?? null;
  return target;
}

function escapeHtml(value) {
  return clean(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default {
  FANBASE_ANALYTICS_VERSION,
  createFanbaseAnalytics,
  buildFanbaseAnalyticsSnapshot,
  ensureFanbaseAnalyticsStyles,
};
