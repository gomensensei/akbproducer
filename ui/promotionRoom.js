import {
  buildPromotionRoomOverview,
  pitchPromotion,
} from '../engine/promotionRoomEngine.js';

export const PROMOTION_ROOM_UI_VERSION = '0.2.0';

const STYLE_ID = 'akb-promotion-room-css';
const DEFAULT_TARGET = 'fashionMagazine';
const DEFAULT_TIER = 'standard';
const MEMBER_PAGE_SIZE = 8;
const RECENT_PAGE_SIZE = 4;

const PROMOTION_ROOM_STYLES = `
.promotion-room-root {
  width: 100%;
  color: var(--text-brown, #6b5b4b);
}

.promotion-room,
.promotion-room * {
  box-sizing: border-box;
  min-width: 0;
  overflow-wrap: break-word;
  letter-spacing: 0;
}

.promotion-room {
  --promo-cream: var(--panel-cream, #fffdf7);
  --promo-paper: var(--panel-paper, #fbf4e8);
  --promo-line: var(--border-wood, #d4c4b7);
  --promo-line-dark: var(--border-wood-dark, #bba796);
  --promo-green: var(--nook-green, #67c2a3);
  --promo-green-dark: var(--nook-green-dark, #4a9e82);
  --promo-blue: var(--sky-blue, #7ac1e4);
  --promo-blue-dark: var(--sky-blue-dark, #438fba);
  --promo-peach: var(--peach-pink, #f8a8a8);
  --promo-peach-dark: var(--peach-pink-dark, #d76b72);
  --promo-orange: var(--warning-orange, #f4c05f);
  --promo-orange-dark: var(--warning-orange-dark, #b98127);
  --promo-lavender: var(--lavender, #bca0dc);
  --promo-text: var(--text-brown, #6b5b4b);
  --promo-soft: var(--text-soft, #9d8c7c);
  position: relative;
  isolation: isolate;
  min-height: 100%;
  padding: 0.15rem;
}

.promotion-room::before {
  content: "";
  position: absolute;
  inset: -0.7rem;
  z-index: -1;
  border-radius: 30px;
  opacity: 0.78;
  background-image:
    radial-gradient(rgba(122, 193, 228, 0.18) 2px, transparent 2.5px),
    radial-gradient(rgba(244, 192, 95, 0.14) 2px, transparent 2.5px);
  background-position: 0 0, 16px 18px;
  background-size: 30px 30px, 38px 38px;
  animation: promoDotsDrift 42s linear infinite;
}

@keyframes promoDotsDrift {
  from { background-position: 0 0, 16px 18px; }
  to { background-position: 120px 90px, 136px 108px; }
}

.promotion-room__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(310px, 360px);
  gap: 1.25rem;
  align-items: start;
}

.promotion-room__main {
  display: grid;
  gap: 1rem;
}

.promotion-room__hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(300px, 0.92fr);
  gap: 1rem;
  align-items: stretch;
}

.promotion-room__intro,
.promotion-room__panel,
.promotion-room__dialogue-box,
.promotion-room__recent {
  border: 4px solid var(--promo-line);
  border-radius: 26px;
  background: rgba(255, 253, 247, 0.94);
  box-shadow: 0 6px 0 rgba(188, 168, 150, 0.26);
}

.promotion-room__intro {
  display: grid;
  gap: 0.5rem;
  padding: 1.1rem 1.15rem;
  border-color: var(--promo-blue);
}

.promotion-room__eyebrow,
.promotion-room__speaker-tag,
.promotion-room__pager-count,
.promotion-room__badge {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  border-radius: 999px;
  font-weight: 900;
}

.promotion-room__eyebrow {
  padding: 0.34rem 0.72rem;
  color: #fffdf7;
  background: var(--promo-blue);
  box-shadow: 0 4px 0 var(--promo-blue-dark);
  font-size: 0.78rem;
}

.promotion-room h2,
.promotion-room h3,
.promotion-room p {
  margin: 0;
}

.promotion-room h2 {
  color: var(--promo-text);
  font-size: clamp(1.22rem, 1.8vw, 1.7rem);
  line-height: 1.18;
  font-weight: 900;
}

.promotion-room h3 {
  color: var(--promo-text);
  font-size: 1rem;
  line-height: 1.25;
  font-weight: 900;
}

.promotion-room p,
.promotion-room small,
.promotion-room em {
  color: var(--promo-soft);
  font-style: normal;
  font-weight: 750;
  line-height: 1.52;
}

.promotion-room__stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem;
}

.promotion-room__stat,
.promotion-room__mini-stat {
  display: grid;
  gap: 0.22rem;
  padding: 0.78rem 0.86rem;
  border: 3px solid rgba(212, 196, 183, 0.72);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.72);
}

.promotion-room__stat span,
.promotion-room__mini-stat span {
  color: var(--promo-soft);
  font-size: 0.76rem;
  font-weight: 900;
}

.promotion-room__stat strong,
.promotion-room__mini-stat strong {
  color: var(--promo-text);
  font-size: 1.06rem;
  line-height: 1.12;
  font-weight: 900;
}

.promotion-room__mini-stat.is-good strong,
.promotion-room__badge.is-good {
  color: var(--promo-green-dark);
}

.promotion-room__mini-stat.is-warning strong,
.promotion-room__badge.is-warning {
  color: var(--promo-orange-dark);
}

.promotion-room__mini-stat.is-danger strong,
.promotion-room__badge.is-danger {
  color: var(--promo-peach-dark);
}

.promotion-room__panel {
  display: grid;
  gap: 0.85rem;
  padding: 1rem;
}

.promotion-room__section-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.8rem;
}

.promotion-room__target-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
}

.promotion-room__target-card,
.promotion-room__tier-card,
.promotion-room__member-card,
.promotion-room__pager button,
.promotion-room__nav-row button,
.promotion-room__action {
  appearance: none;
  border: 0;
  cursor: pointer;
  font: inherit;
}

.promotion-room__target-card,
.promotion-room__tier-card,
.promotion-room__member-card {
  position: relative;
  text-align: left;
  color: var(--promo-text);
  border: 4px solid var(--promo-line);
  border-radius: 22px;
  background: #fff;
  box-shadow: 0 4px 0 rgba(188, 168, 150, 0.26);
  transition: transform 150ms ease, box-shadow 150ms ease, border-color 150ms ease, background 150ms ease;
}

.promotion-room__target-card {
  display: grid;
  gap: 0.55rem;
  min-height: 190px;
  padding: 0.9rem;
}

.promotion-room__target-card:hover,
.promotion-room__tier-card:hover,
.promotion-room__member-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 0 rgba(188, 168, 150, 0.32);
}

.promotion-room__target-card:active,
.promotion-room__tier-card:active,
.promotion-room__member-card:active {
  transform: translateY(3px);
  box-shadow: 0 1px 0 rgba(188, 168, 150, 0.24);
}

.promotion-room__target-card.is-selected,
.promotion-room__member-card.is-selected,
.promotion-room__tier-card.is-selected {
  border-color: var(--promo-blue);
  background: #f0f8fc;
  box-shadow: 0 5px 0 rgba(122, 193, 228, 0.74);
}

.promotion-room__target-card.is-locked,
.promotion-room__tier-card.is-locked {
  opacity: 0.62;
}

.promotion-room__target-icon {
  display: inline-grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 14px;
  color: var(--promo-blue-dark);
  background: rgba(122, 193, 228, 0.18);
}

.promotion-room__target-card[data-target-key="fashionMagazine"] .promotion-room__target-icon {
  color: var(--promo-peach-dark);
  background: rgba(248, 168, 168, 0.2);
}

.promotion-room__target-card[data-target-key="localGovernment"] .promotion-room__target-icon {
  color: var(--promo-orange-dark);
  background: rgba(244, 192, 95, 0.22);
}

.promotion-room__target-icon svg,
.promotion-room__speaker-tag svg,
.promotion-room__member-peek svg,
.promotion-room__action svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.promotion-room__target-card strong,
.promotion-room__tier-card strong,
.promotion-room__member-card strong {
  color: var(--promo-text);
  font-weight: 900;
}

.promotion-room__target-foot,
.promotion-room__member-meta,
.promotion-room__record-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.38rem;
  align-items: center;
}

.promotion-room__badge {
  padding: 0.26rem 0.55rem;
  border: 2px solid rgba(103, 194, 163, 0.32);
  background: rgba(103, 194, 163, 0.12);
  color: var(--promo-green-dark);
  font-size: 0.72rem;
}

.promotion-room__member-zone {
  position: relative;
  overflow: visible;
}

.promotion-room__member-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.55rem;
  overflow: visible;
}

.promotion-room__member-card {
  display: grid;
  gap: 0.45rem;
  min-height: 98px;
  padding: 0.72rem;
}

.promotion-room__member-card.is-selected {
  border-color: var(--promo-green);
  background: #f3fbf5;
  box-shadow: 0 5px 0 rgba(103, 194, 163, 0.62);
}

.promotion-room__member-card.is-good {
  --member-bar: var(--promo-green);
}

.promotion-room__member-card.is-warning {
  --member-bar: var(--promo-orange);
}

.promotion-room__member-card.is-danger {
  --member-bar: var(--promo-peach);
}

.promotion-room__bar {
  height: 0.45rem;
  border-radius: 999px;
  background: rgba(212, 196, 183, 0.38);
  overflow: hidden;
}

.promotion-room__bar span {
  display: block;
  width: clamp(0%, var(--value, 0%), 100%);
  height: 100%;
  border-radius: inherit;
  background: var(--member-bar, var(--promo-blue));
}

.promotion-room__member-peek {
  display: none;
}

.promotion-room__member-card:hover .promotion-room__member-peek,
.promotion-room__member-card:focus-visible .promotion-room__member-peek {
  display: none;
}

.promotion-room__member-peek strong,
.promotion-room__member-peek small {
  grid-column: 2;
}

.promotion-room__member-peek svg {
  grid-row: 1 / span 2;
  width: 22px;
  height: 22px;
  color: var(--promo-green-dark);
}

.promotion-room__pager {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.55rem;
}

.promotion-room__pager-controls {
  display: flex;
  gap: 0.45rem;
}

.promotion-room__pager button,
.promotion-room__nav-row button {
  min-height: 36px;
  padding: 0.48rem 0.7rem;
  border-radius: 14px;
  color: var(--promo-text);
  background: var(--promo-paper);
  border: 3px solid var(--promo-line);
  box-shadow: 0 3px 0 rgba(188, 168, 150, 0.32);
  font-weight: 900;
}

.promotion-room__pager button:disabled {
  cursor: not-allowed;
  opacity: 0.46;
  transform: none;
  box-shadow: none;
}

.promotion-room__pager-count {
  padding: 0.3rem 0.62rem;
  color: var(--promo-blue-dark);
  background: rgba(122, 193, 228, 0.16);
  border: 2px solid rgba(122, 193, 228, 0.36);
  font-size: 0.78rem;
}

.promotion-room__tier-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.7rem;
}

.promotion-room__tier-card {
  display: grid;
  gap: 0.35rem;
  min-height: 122px;
  padding: 0.78rem;
}

.promotion-room__dialogue {
  position: sticky;
  top: 0;
  display: grid;
  gap: 0.8rem;
}

.promotion-room__dialogue-box {
  position: relative;
  display: grid;
  gap: 0.9rem;
  padding: 1rem;
  border-color: var(--promo-blue);
}

.promotion-room__dialogue-box::before {
  content: "";
  position: absolute;
  top: 34px;
  left: -18px;
  border-top: 13px solid transparent;
  border-bottom: 13px solid transparent;
  border-right: 14px solid var(--promo-blue);
}

.promotion-room__dialogue-box::after {
  content: "";
  position: absolute;
  top: 39px;
  left: -10px;
  border-top: 8px solid transparent;
  border-bottom: 8px solid transparent;
  border-right: 9px solid var(--promo-cream);
}

.promotion-room__dialogue-box.is-success {
  border-color: var(--promo-green);
}

.promotion-room__dialogue-box.is-success::before {
  border-right-color: var(--promo-green);
}

.promotion-room__dialogue-box.is-failure {
  border-color: var(--promo-peach);
}

.promotion-room__dialogue-box.is-failure::before {
  border-right-color: var(--promo-peach);
}

.promotion-room__speaker-tag {
  gap: 0.42rem;
  padding: 0.34rem 0.8rem;
  color: #fffdf7;
  background: var(--promo-blue);
  box-shadow: 0 4px 0 var(--promo-blue-dark);
  font-size: 0.86rem;
}

.promotion-room__dialogue-text {
  color: var(--promo-text);
  font-size: 1rem;
  font-weight: 850;
  line-height: 1.62;
}

.promotion-room__dialogue-box.is-success .promotion-room__dialogue-text {
  color: var(--promo-green-dark);
}

.promotion-room__dialogue-box.is-failure .promotion-room__dialogue-text {
  color: var(--promo-peach-dark);
}

.promotion-room__evaluation-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.55rem;
}

.promotion-room__action {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 0.5rem;
  min-height: 54px;
  width: 100%;
  padding: 0.85rem 1rem;
  border-radius: 20px;
  color: #fffdf7 !important;
  background: var(--promo-green);
  box-shadow: 0 6px 0 var(--promo-green-dark);
  font-weight: 900;
  transition: transform 110ms ease, box-shadow 110ms ease, filter 150ms ease;
}

.promotion-room__action:hover:not(:disabled) {
  filter: brightness(1.02);
  transform: translateY(-1px);
}

.promotion-room__action:active:not(:disabled) {
  transform: translateY(6px);
  box-shadow: 0 0 0 transparent;
}

.promotion-room__action:disabled {
  cursor: not-allowed;
  opacity: 0.55;
  background: #c7beb2;
  box-shadow: 0 6px 0 #a79c8f;
}

.promotion-room__recent {
  display: grid;
  gap: 0.65rem;
  padding: 0.95rem;
  border-color: var(--promo-orange);
}

.promotion-room__record-list {
  display: grid;
  gap: 0.5rem;
}

.promotion-room__record {
  display: grid;
  gap: 0.25rem;
  padding: 0.62rem 0.68rem;
  border: 3px solid rgba(212, 196, 183, 0.64);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.7);
}

.promotion-room__record.is-success {
  border-color: rgba(103, 194, 163, 0.5);
  background: rgba(103, 194, 163, 0.12);
}

.promotion-room__record.is-failure {
  border-color: rgba(248, 168, 168, 0.55);
  background: rgba(248, 168, 168, 0.13);
}

.promotion-room__nav-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
}

.promotion-room__empty {
  padding: 0.75rem;
  border: 3px dashed var(--promo-line);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.58);
}

body.native-feel .promotion-room :is(
  .promotion-room__target-card,
  .promotion-room__tier-card,
  .promotion-room__member-card
) {
  min-height: unset !important;
  color: var(--promo-text) !important;
  background: #fff !important;
  border: 4px solid var(--promo-line) !important;
  border-radius: 22px !important;
  box-shadow: 0 4px 0 rgba(188, 168, 150, 0.26) !important;
  font-weight: 800 !important;
  text-shadow: none !important;
}

body.native-feel .promotion-room .promotion-room__target-card {
  min-height: 190px !important;
}

body.native-feel .promotion-room .promotion-room__tier-card {
  min-height: 122px !important;
}

body.native-feel .promotion-room .promotion-room__member-card {
  min-height: 98px !important;
}

body.native-feel .promotion-room :is(
  .promotion-room__target-card.is-selected,
  .promotion-room__tier-card.is-selected
) {
  color: var(--promo-text) !important;
  background: #f0f8fc !important;
  border-color: var(--promo-blue) !important;
  box-shadow: 0 5px 0 rgba(122, 193, 228, 0.74) !important;
}

body.native-feel .promotion-room .promotion-room__member-card.is-selected {
  color: var(--promo-text) !important;
  background: #f3fbf5 !important;
  border-color: var(--promo-green) !important;
  box-shadow: 0 5px 0 rgba(103, 194, 163, 0.62) !important;
}

body.native-feel .promotion-room :is(
  .promotion-room__target-card strong,
  .promotion-room__tier-card strong,
  .promotion-room__member-card strong,
  .promotion-room__dialogue-text
) {
  color: var(--promo-text) !important;
  text-shadow: none !important;
}

body.native-feel .promotion-room :is(
  .promotion-room__target-card p,
  .promotion-room__tier-card p,
  .promotion-room__member-card small,
  .promotion-room__record small
) {
  color: var(--promo-soft) !important;
  text-shadow: none !important;
}

body.native-feel .promotion-room .promotion-room__badge {
  min-height: 0 !important;
  padding: 0.26rem 0.55rem !important;
  border: 2px solid rgba(103, 194, 163, 0.32) !important;
  border-radius: 999px !important;
  color: var(--promo-green-dark) !important;
  background: rgba(103, 194, 163, 0.12) !important;
  box-shadow: none !important;
}

body.native-feel .promotion-room .promotion-room__badge.is-warning {
  color: var(--promo-orange-dark) !important;
}

body.native-feel .promotion-room .promotion-room__badge.is-danger {
  color: var(--promo-peach-dark) !important;
}

body.native-feel .promotion-room .promotion-room__action {
  min-height: 54px !important;
  color: #fffdf7 !important;
  background: var(--promo-green) !important;
  border: 0 !important;
  border-radius: 20px !important;
  box-shadow: 0 6px 0 var(--promo-green-dark) !important;
}

body.native-feel .promotion-room :is(.promotion-room__pager button, .promotion-room__nav-row button) {
  min-height: 36px !important;
  color: var(--promo-text) !important;
  background: var(--promo-paper) !important;
  border: 3px solid var(--promo-line) !important;
  border-radius: 14px !important;
  box-shadow: 0 3px 0 rgba(188, 168, 150, 0.32) !important;
  text-shadow: none !important;
}

body.native-feel .promotion-room .promotion-room__pager button:disabled {
  opacity: 0.46 !important;
  box-shadow: none !important;
}

@media (max-width: 1180px) {
  .promotion-room__layout,
  .promotion-room__hero {
    grid-template-columns: 1fr;
  }

  .promotion-room__dialogue {
    position: static;
  }

  .promotion-room__dialogue-box::before,
  .promotion-room__dialogue-box::after {
    display: none;
  }

  .promotion-room__member-peek {
    right: 0.5rem;
    top: 0.5rem;
    transform: translateY(-8px);
  }

  .promotion-room__member-card:hover .promotion-room__member-peek,
  .promotion-room__member-card:focus-visible .promotion-room__member-peek {
    transform: translateY(0);
  }
}

@media (max-width: 760px) {
  .promotion-room__target-grid,
  .promotion-room__member-list,
  .promotion-room__tier-row,
  .promotion-room__stats,
  .promotion-room__evaluation-grid {
    grid-template-columns: 1fr;
  }

  .promotion-room__section-head,
  .promotion-room__pager {
    display: grid;
  }
}
`;

const ICONS = Object.freeze({
  magazine: '<svg viewBox="0 0 24 24"><path d="M5 19.5A2.5 2.5 0 0 1 7.5 17H20"></path><path d="M7.5 3H20v18H7.5A2.5 2.5 0 0 1 5 18.5v-13A2.5 2.5 0 0 1 7.5 3z"></path><path d="M10 8h6M10 12h6"></path></svg>',
  tv: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="3"></rect><path d="m8 3 4 4 4-4"></path><path d="M9 20h6"></path></svg>',
  gov: '<svg viewBox="0 0 24 24"><path d="M3 21h18"></path><path d="M5 21V8l7-5 7 5v13"></path><path d="M9 21v-5h6v5"></path><path d="M9 10h.01M12 10h.01M15 10h.01"></path></svg>',
  person: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="4"></circle><path d="M5 21v-2a7 7 0 0 1 14 0v2"></path></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4z"></path><path d="M22 2 11 13"></path></svg>',
  briefcase: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="3"></rect><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"></path><path d="M3 13h18"></path></svg>',
});

export function ensurePromotionRoomStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing?.tagName === 'STYLE') {
    if (existing.textContent !== PROMOTION_ROOM_STYLES) existing.textContent = PROMOTION_ROOM_STYLES;
    return existing;
  }
  if (existing) existing.remove();

  const style = documentRef.createElement('style');
  style.id = STYLE_ID;
  style.textContent = PROMOTION_ROOM_STYLES;
  documentRef.head.appendChild(style);
  return style;
}

export function createPromotionRoom(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createPromotionRoom() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensurePromotionRoomStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedMemberId: clean(options.initialSelectedMemberId),
    selectedTargetKey: clean(options.initialTargetKey) || DEFAULT_TARGET,
    selectedTierKey: clean(options.initialTierKey) || DEFAULT_TIER,
    memberPage: 0,
    message: clean(options.initialMessage),
    messageTone: 'neutral',
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'promotion-room-root';
  state.root.dataset.uiModule = 'promotion-room';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  render();

  return {
    version: PROMOTION_ROOM_UI_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSelectedMemberId != null) state.selectedMemberId = clean(nextOptions.initialSelectedMemberId);
      if (nextOptions.initialTargetKey != null) state.selectedTargetKey = clean(nextOptions.initialTargetKey) || DEFAULT_TARGET;
      if (nextOptions.initialTierKey != null) state.selectedTierKey = clean(nextOptions.initialTierKey) || DEFAULT_TIER;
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
      clearMessage();
      render();
      return;
    }
    if (action === 'select-target') {
      state.selectedTargetKey = clean(trigger.dataset.targetKey) || state.selectedTargetKey;
      clearMessage();
      render();
      return;
    }
    if (action === 'select-tier') {
      state.selectedTierKey = clean(trigger.dataset.tierKey) || state.selectedTierKey;
      clearMessage();
      render();
      return;
    }
    if (action === 'page-members') {
      const direction = clean(trigger.dataset.direction);
      const snapshot = buildSnapshot();
      const totalPages = pageCount(snapshot.memberCards.length, MEMBER_PAGE_SIZE);
      state.memberPage = clampInt(state.memberPage + (direction === 'next' ? 1 : -1), 0, totalPages - 1);
      render();
      return;
    }
    if (action === 'run-promotion') {
      runPromotion();
      return;
    }
    if (action === 'open-jobs') {
      const snapshot = buildSnapshot();
      const latestSuccess = snapshot.recentPitches.find((entry) => entry.success && entry.scheduledEntryId);
      state.callbacks.onNavigate?.('jobs', {
        tab: 'jobs',
        selectedKey: latestSuccess?.scheduledEntryId || '',
      });
      return;
    }
    if (action === 'open-fanbase') {
      state.callbacks.onNavigate?.('fanbase', { tab: 'fanbase' });
    }
  }

  function clearMessage() {
    state.message = '';
    state.messageTone = 'neutral';
  }

  function runPromotion() {
    if (!state.gameState) return;
    const snapshot = buildSnapshot();
    const memberId = state.selectedMemberId || snapshot.selectedMember?.id || snapshot.memberCards[0]?.id || '';
    if (!memberId) {
      state.message = '請先選擇一位可出外務的成員。成員名單準備好後，業務公關長就可以開始提案。';
      state.messageTone = 'failure';
      render();
      return;
    }

    const result = pitchPromotion(state.gameState, {
      memberId,
      targetKey: state.selectedTargetKey,
      tierKey: state.selectedTierKey,
    });

    if (!result.ok) {
      state.messageTone = 'failure';
      if (result.reason === 'insufficient-funds') {
        state.message = `預算不足，還差 ${formatCurrency(Math.max(0, num(result.requiredFunds, 0) - num(result.availableFunds, 0)))}。先保留提案，不會扣款。`;
      } else {
        state.message = '這份提案暫時送不出去。請重新選擇成員或合作目標。';
      }
      render();
      return;
    }

    const targetLabel = displayTargetLabel(result.target?.key, result.target?.label);
    state.messageTone = result.success ? 'success' : 'failure';
    state.message = result.success
      ? `${result.memberName} 成功取得「${targetLabel}」機會，相關工作已排入週營運。判定值 ${result.roll}，成功率 ${Math.round(result.chance)}%。`
      : `${result.memberName} 今次未能說服「${targetLabel}」。已扣除 ${formatCurrency(result.cost)}，但近失敗也會留下少量市場記憶。判定值 ${result.roll}，成功率 ${Math.round(result.chance)}%。`;

    state.callbacks.onStateMutated?.(state.gameState, {
      reason: 'promotion-room-proposal',
      result,
      message: state.message,
    });
    render();
  }

  function buildSnapshot() {
    if (!state.gameState) return createEmptySnapshot();
    let snapshot = buildPromotionRoomOverview(state.gameState, {
      memberId: state.selectedMemberId,
      targetKey: state.selectedTargetKey,
      tierKey: state.selectedTierKey,
    });

    let changed = false;
    if (!snapshot.memberCards.some((member) => member.id === state.selectedMemberId)) {
      state.selectedMemberId = snapshot.memberCards[0]?.id || '';
      changed = true;
    }
    if (!snapshot.targetCards.some((targetCard) => targetCard.key === state.selectedTargetKey)) {
      state.selectedTargetKey = snapshot.targetCards[0]?.key || DEFAULT_TARGET;
      changed = true;
    }
    if (!snapshot.investmentTiers.some((tier) => tier.key === state.selectedTierKey)) {
      state.selectedTierKey = DEFAULT_TIER;
      changed = true;
    }

    if (changed) {
      snapshot = buildPromotionRoomOverview(state.gameState, {
        memberId: state.selectedMemberId,
        targetKey: state.selectedTargetKey,
        tierKey: state.selectedTierKey,
      });
    }

    const totalPages = pageCount(snapshot.memberCards.length, MEMBER_PAGE_SIZE);
    state.memberPage = clampInt(state.memberPage, 0, totalPages - 1);
    return snapshot;
  }

  function render() {
    const snapshot = buildSnapshot();
    const evaluation = snapshot.selectedEvaluation;
    const totalMemberPages = pageCount(snapshot.memberCards.length, MEMBER_PAGE_SIZE);
    const memberStart = state.memberPage * MEMBER_PAGE_SIZE;
    const visibleMembers = snapshot.memberCards.slice(memberStart, memberStart + MEMBER_PAGE_SIZE);
    const canRun = Boolean(snapshot.selectedMember && evaluation?.affordable);
    const dialogueText = state.message || buildAdvisorCopy(snapshot);
    const dialogueTone = state.messageTone === 'success' ? 'is-success' : state.messageTone === 'failure' ? 'is-failure' : '';

    state.root.innerHTML = `
      <div class="promotion-room">
        <div class="promotion-room__layout">
          <main class="promotion-room__main">
            <section class="promotion-room__hero">
              <div class="promotion-room__intro">
                <span class="promotion-room__eyebrow">營業部提案</span>
                <h2>主動爭取曝光機會</h2>
                <p>${escapeHtml(buildHeroCopy(snapshot))}</p>
              </div>
              <div class="promotion-room__stats">
                ${renderStat('可用資金', formatCurrency(snapshot.funds))}
                ${renderStat('公關能力', `${Math.round(num(snapshot.producerPr, 0))} / 20`)}
                ${renderStat('本週行銷', formatCurrency(snapshot.budgetSpentThisWeek))}
                ${renderStat('已排外務', String(snapshot.scheduledPromotionJobs))}
              </div>
            </section>

            <section class="promotion-room__panel">
              <div class="promotion-room__section-head">
                <div>
                  <h3>合作目標</h3>
                  <p>三種入口各有成本、曝光與適合成員類型。</p>
                </div>
              </div>
              <div class="promotion-room__target-grid">
                ${snapshot.targetCards.map((targetCard) => renderTargetCard(targetCard, targetCard.key === state.selectedTargetKey)).join('')}
              </div>
            </section>

            <section class="promotion-room__panel promotion-room__member-zone">
              <div class="promotion-room__section-head">
                <div>
                  <h3>指定成員</h3>
                  <p>每頁顯示 ${MEMBER_PAGE_SIZE} 位。卡片保持在列表內，方便快速比較。</p>
                </div>
                ${renderMemberPager(state.memberPage, totalMemberPages)}
              </div>
              <div class="promotion-room__member-list">
                ${visibleMembers.length
                  ? visibleMembers.map((member) => renderMemberCard(member, member.id === state.selectedMemberId)).join('')
                  : renderEmpty('沒有可提案成員', '目前名單未有可安排外務的成員。')}
              </div>
            </section>

            <section class="promotion-room__panel">
              <div class="promotion-room__section-head">
                <div>
                  <h3>提案規模</h3>
                  <p>試探、標準與豪華三種打法會改變費用和成功率。</p>
                </div>
              </div>
              <div class="promotion-room__tier-row">
                ${snapshot.investmentTiers.map((tier) => renderTierCard(tier, tier.key === state.selectedTierKey)).join('')}
              </div>
            </section>
          </main>

          <aside class="promotion-room__dialogue">
            <section class="promotion-room__dialogue-box ${dialogueTone}">
              <span class="promotion-room__speaker-tag">
                ${ICONS.person}
                業務公關長
              </span>
              <p class="promotion-room__dialogue-text">${escapeHtml(dialogueText)}</p>
              ${evaluation ? renderEvaluation(evaluation) : renderEmpty('等待提案', '先選擇成員、目標與提案規模。')}
              <button type="button" class="promotion-room__action" data-action="run-promotion"${canRun ? '' : ' disabled'}>
                ${ICONS.send}
                發起提案！
              </button>
            </section>

            <section class="promotion-room__recent">
              <div class="promotion-room__section-head">
                <div>
                  <h3>近期提案紀錄</h3>
                  <p>只顯示最新 ${RECENT_PAGE_SIZE} 筆，詳細排程可到週營運查看。</p>
                </div>
              </div>
              <div class="promotion-room__record-list">
                ${snapshot.recentPitches.length
                  ? snapshot.recentPitches.slice(0, RECENT_PAGE_SIZE).map(renderRecentPitch).join('')
                  : renderEmpty('尚未發起提案', '公關長會在這裡保留最近結果。')}
              </div>
              <div class="promotion-room__nav-row">
                <button type="button" data-action="open-jobs">查看已排工作</button>
                <button type="button" data-action="open-fanbase">查看飯圈反應</button>
              </div>
            </section>
          </aside>
        </div>
      </div>
    `;
  }
}

function buildHeroCopy(snapshot) {
  if (!snapshot.memberCards.length) {
    return '等待成員名單同步後，營業部就可以開始安排主動提案。';
  }
  const best = snapshot.recommendations[0];
  if (!best) return '先選擇合作入口與成員，公關長會即時計算預算和成功率。';
  return `目前最值得試的是 ${best.memberName} 前往「${displayTargetLabel(best.targetKey, best.targetLabel)}」，預估成功率 ${Math.round(best.chance)}%。`;
}

function buildAdvisorCopy(snapshot) {
  const evaluation = snapshot.selectedEvaluation;
  const memberName = snapshot.selectedMember?.name || '成員';
  if (!evaluation) return '先選一位成員，再決定合作目標與提案規模。';
  if (!evaluation.affordable) {
    return `這份提案需要 ${formatCurrency(evaluation.cost)}，目前預算不足。建議先降低規模或等週結算。`;
  }
  const targetLabel = displayTargetLabel(evaluation.target?.key, evaluation.target?.label);
  return `${memberName} 對「${targetLabel}」的契合度是 ${Math.round(evaluation.memberFit)}，目前成功率 ${Math.round(evaluation.chance)}%。可以送出提案，或者先換一位成員比較。`;
}

function renderTargetCard(targetCard, selected) {
  const key = clean(targetCard.key);
  return `
    <button type="button" class="promotion-room__target-card ${selected ? 'is-selected' : ''} ${targetCard.affordable ? '' : 'is-locked'}" data-action="select-target" data-target-key="${escapeHtml(key)}">
      <span class="promotion-room__target-icon" aria-hidden="true">${targetIcon(key)}</span>
      <strong>${escapeHtml(displayTargetLabel(key, targetCard.label))}</strong>
      <p>${escapeHtml(displayTargetDescription(key, targetCard.description))}</p>
      <div class="promotion-room__target-foot">
        <span class="promotion-room__badge is-${toneForScore(targetCard.chance)}">成功率 ${Math.round(num(targetCard.chance, 0))}%</span>
        <span class="promotion-room__badge">費用 ${escapeHtml(formatCurrency(targetCard.cost))}</span>
      </div>
    </button>
  `;
}

function renderMemberCard(member, selected) {
  const chance = Math.round(num(member.selectedChance, 0));
  const fit = Math.round(num(member.selectedFit, 0));
  const tone = toneForScore(chance);
  return `
    <button type="button" class="promotion-room__member-card ${selected ? 'is-selected' : ''} is-${tone}" data-action="select-member" data-member-id="${escapeHtml(member.id)}">
      <strong>${escapeHtml(member.name)}</strong>
      <div class="promotion-room__member-meta">
        <small>${escapeHtml(member.generation || '成員')}</small>
        <span class="promotion-room__badge is-${tone}">成功率 ${chance}%</span>
      </div>
      <div class="promotion-room__bar" style="${escapeHtml(`--value:${chance}%`)}"><span></span></div>
      <span class="promotion-room__member-peek" aria-hidden="true">
        ${ICONS.person}
        <strong>${escapeHtml(member.bestTargetLabel ? displayTargetLabel(member.bestTargetKey, member.bestTargetLabel) : '適合度')}</strong>
        <small>契合 ${fit} / 知名度 ${Math.round(num(member.fame, 0))}</small>
        <small>話題 ${Math.round(num(member.mediaHeat, 0))} / 疲勞 ${Math.round(num(member.fatigue, 0))}</small>
      </span>
    </button>
  `;
}

function renderMemberPager(page, totalPages) {
  return `
    <div class="promotion-room__pager">
      <span class="promotion-room__pager-count">第 ${page + 1} / ${totalPages} 頁</span>
      <span class="promotion-room__pager-controls">
        <button type="button" data-action="page-members" data-direction="prev"${page <= 0 ? ' disabled' : ''}>上一頁</button>
        <button type="button" data-action="page-members" data-direction="next"${page >= totalPages - 1 ? ' disabled' : ''}>下一頁</button>
      </span>
    </div>
  `;
}

function renderTierCard(tier, selected) {
  return `
    <button type="button" class="promotion-room__tier-card ${selected ? 'is-selected' : ''} ${tier.affordable ? '' : 'is-locked'}" data-action="select-tier" data-tier-key="${escapeHtml(tier.key)}">
      <strong>${escapeHtml(displayTierLabel(tier.key, tier.label))}</strong>
      <span class="promotion-room__badge">${escapeHtml(formatCurrency(tier.cost))}</span>
      <p>${escapeHtml(displayTierNote(tier.key, tier.note))}</p>
    </button>
  `;
}

function renderEvaluation(evaluation) {
  return `
    <div class="promotion-room__evaluation-grid">
      ${renderMiniStat('成功率', `${Math.round(num(evaluation.chance, 0))}%`, toneForScore(evaluation.chance))}
      ${renderMiniStat('需要預算', formatCurrency(evaluation.cost), evaluation.affordable ? 'good' : 'danger')}
      ${renderMiniStat('成員契合', String(Math.round(num(evaluation.memberFit, 0))), toneForScore(evaluation.memberFit))}
      ${renderMiniStat('預期曝光', String(Math.round(num(evaluation.expectedExposure, 0))), 'neutral')}
    </div>
  `;
}

function renderRecentPitch(entry) {
  const tone = entry.success ? 'is-success' : 'is-failure';
  const status = entry.success ? '成功' : '未成';
  return `
    <article class="promotion-room__record ${tone}">
      <strong>${escapeHtml(entry.memberName || '成員')} / ${escapeHtml(displayTargetLabel(entry.targetKey, entry.targetLabel || '提案'))}</strong>
      <div class="promotion-room__record-meta">
        <span class="promotion-room__badge ${entry.success ? 'is-good' : 'is-danger'}">${status}</span>
        <small>判定 ${Math.round(num(entry.roll, 0))} / ${Math.round(num(entry.chance, 0))}%</small>
        <small>${escapeHtml(formatCurrency(Math.abs(num(entry.fundsDelta, 0))))}</small>
      </div>
    </article>
  `;
}

function renderStat(label, value) {
  return `<div class="promotion-room__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderMiniStat(label, value, tone = 'neutral') {
  return `<div class="promotion-room__mini-stat is-${escapeHtml(tone)}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderEmpty(title, body) {
  return `<div class="promotion-room__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(body)}</p></div>`;
}

function targetIcon(key) {
  if (key === 'mainstreamTv') return ICONS.tv;
  if (key === 'localGovernment') return ICONS.gov;
  return ICONS.magazine;
}

function displayTargetLabel(key, fallback = '') {
  const labels = {
    fashionMagazine: '時尚雜誌',
    mainstreamTv: '電視綜藝',
    localGovernment: '地方合作',
  };
  return labels[clean(key)] || clean(fallback) || '合作目標';
}

function displayTargetDescription(key, fallback = '') {
  const descriptions = {
    fashionMagazine: '適合外貌、表現力與商業感強的成員，能帶動女性粉與新規關注。',
    mainstreamTv: '曝光大、壓力也大，適合談吐穩定或綜藝反應好的成員。',
    localGovernment: '重視可靠形象與服務感，成功後能提升信任與穩定度。',
  };
  return descriptions[clean(key)] || clean(fallback);
}

function displayTierLabel(key, fallback = '') {
  const labels = {
    lean: '試探提案',
    standard: '標準提案',
    premium: '豪華資料包',
  };
  return labels[clean(key)] || clean(fallback) || '提案規模';
}

function displayTierNote(key, fallback = '') {
  const notes = {
    lean: '低成本測試水溫，失敗損失較低，但曝光也較薄。',
    standard: '最穩定的常規打法，成本與回報維持平衡。',
    premium: '投入更多資料與人脈，提高桌面能見度和回報。',
  };
  return notes[clean(key)] || clean(fallback);
}

function toneForScore(value) {
  const score = num(value, 0);
  if (score >= 70) return 'good';
  if (score >= 45) return 'warning';
  return 'danger';
}

function createEmptySnapshot() {
  return {
    funds: 0,
    producerPr: 0,
    budgetSpentThisWeek: 0,
    scheduledPromotionJobs: 0,
    memberCards: [],
    targetCards: [],
    investmentTiers: [],
    recommendations: [],
    recentPitches: [],
    selectedMember: null,
    selectedEvaluation: null,
  };
}

function pageCount(length, size) {
  return Math.max(1, Math.ceil(Math.max(0, length) / Math.max(1, size)));
}

function formatCurrency(value) {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(Math.round(num(value, 0)));
}

function resolveElement(target, documentRef = globalThis.document) {
  if (target?.replaceChildren) return target;
  if (typeof target === 'string' && documentRef?.querySelector) return documentRef.querySelector(target);
  return null;
}

function escapeHtml(value) {
  return clean(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function clampInt(value, min, max) {
  const numeric = Math.round(num(value, min));
  return Math.max(min, Math.min(max, numeric));
}

export default {
  createPromotionRoom,
  ensurePromotionRoomStyles,
};
