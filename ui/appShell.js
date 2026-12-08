import { getMember, listMembers } from '../state/gameState.js';
import { ensureScheduleState, rebuildScheduleIndexes, upsertScheduleEntry } from '../resolver/scheduleResolver.js';
import { HIGH_INTENSITY_HANDSHAKE_THRESHOLD } from '../engine/handshakeTycoon.js';
import { STORY_MODE_WEEKLY_THEATER_TARGET, ensureStoryModeState, ensureWeeklyTheaterSchedule } from '../engine/storyModeEngine.js';
import {
  acceptCrisisEntry,
  isCrisisInboxEntry,
  rejectCrisisEntry,
} from '../engine/crisisEngine.js';
import { buildMedicalCenterOverview } from '../engine/medicalCenterEngine.js';
import { buildStaffManagementOverview } from '../engine/staffManagementEngine.js';
import { buildContractNegotiationOverview } from '../engine/contractNegotiationEngine.js';
import { buildChemistryMatrixSnapshot } from '../engine/chemistryMatrixEngine.js';
import { buildRecruitGraduationOverview } from '../engine/recruitGraduationEngine.js';
import { buildPromotionRoomOverview } from '../engine/promotionRoomEngine.js';
import { buildFacilitiesManagerOverview } from '../engine/facilitiesManagerEngine.js';
import { ensureUiLocale, formatUiCurrency, formatUiPercent, localizeUiTree, resolveUiLocale } from './locale.js';
import { createMemberDirectory } from './memberDirectory.js';
import { createPersonalityPanel } from './personalityPanel.js';
import { createStoryDashboard } from './storyDashboard.js';
import { createOperationsInbox } from './operationsInbox.js';
import { createTrendIntelDesk } from './trendIntelDesk.js';
import { buildFanbaseAnalyticsSnapshot, createFanbaseAnalytics } from './fanbaseAnalytics.js';
import { createJobsExecutionPage } from './jobsExecutionPage.js';
import { createCampaignTimeline } from './campaignTimeline.js';
import { createPromotionRoom } from './promotionRoom.js';
import { createSingleProjectStudio } from './singleProjectStudio.js';
import { createChemistryMatrix } from './chemistryMatrix.js';
import { createLiveReplayPanel } from './liveReplayPanel.js';
import { createTrainingCenter } from './trainingCenter.js';
import { createMedicalCenter } from './medicalCenter.js';
import { createStaffManagement } from './staffManagement.js';
import { createContractNegotiation } from './contractNegotiation.js';
import { createFacilitiesManager } from './facilitiesManager.js';
import { createRecruitGraduation } from './recruitGraduation.js';
import { createAchievementCollection } from './achievementCollection.js';
import { buildRecordsHallSnapshot, createRecordsHall } from './recordsHall.js';
import { buildAchievementCollectionSnapshot } from '../engine/achievementEngine.js';
import { createWeeklyCalendar } from './weeklyCalendar.js';
import { createGoodsStudio } from './goodsStudio.js';
import { createFinanceDesk } from './financeDesk.js';
import { createProducerProfile } from './producerProfile.js';
import {
  ensureCoreThemeStyles,
  mountCoreExperience,
  refreshCoreExperience,
  triggerScreenShake,
} from './coreExperience.js';
import { mountTextAdjustmentEditor } from './textAdjustmentEditor.js';
import {
  normalizeProducerProfile,
} from '../state/gameState.js';

export const APP_SHELL_VERSION = '0.3.0';
const STYLE_ID = 'akb-phrase3-shell-css';
const DEFAULT_TAB = 'dashboard';

const APP_SHELL_STYLES = `
.phrase3-shell-root {
  --bg-mint: #e8f5e9;
  --panel-cream: #fffdf7;
  --panel-paper: #fbf4e8;
  --border-wood: #d4c4b7;
  --border-wood-dark: #bba796;
  --nook-green: #67c2a3;
  --nook-green-dark: #4a9e82;
  --peach-pink: #f8a8a8;
  --peach-pink-dark: #d76b72;
  --sky-blue: #7ac1e4;
  --sky-blue-dark: #438fba;
  --warning-orange: #f4c05f;
  --warning-orange-dark: #b98127;
  --lavender: #bca0dc;
  --lavender-dark: #8262ad;
  --leaf: #94cf78;
  --leaf-dark: #5d9a42;
  --text-brown: #6b5b4b;
  --text-soft: #9d8c7c;
  --shadow-soft: 0 8px 0 rgba(188, 168, 150, 0.34);
  min-height: 100dvh;
  color: var(--text-brown);
  background-color: var(--bg-mint);
  background-image:
    radial-gradient(rgba(103, 194, 163, 0.22) 2.5px, transparent 3px),
    radial-gradient(rgba(248, 168, 168, 0.12) 2px, transparent 2.5px);
  background-position: 0 0, 18px 14px;
  background-size: 28px 28px, 34px 34px;
  animation: phrase3ShellBgDrift 34s linear infinite;
  font-family: "M PLUS Rounded 1c", "Zen Maru Gothic", "Noto Sans TC", "PingFang HK", "Microsoft JhengHei", sans-serif;
  font-size: 17px;
  overflow-x: hidden;
  overflow-y: visible;
}

.phrase3-shell-root,
.phrase3-shell-root * {
  box-sizing: border-box;
}

.phrase3-shell-root button,
.phrase3-shell-root input,
.phrase3-shell-root select,
.phrase3-shell-root textarea {
  font: inherit;
}

.phrase3-shell-root :is(h1, h2, h3, p, strong, span, button) {
  min-width: 0;
  overflow-wrap: anywhere;
  letter-spacing: 0;
}

@keyframes phrase3ShellBgDrift {
  0% { background-position: 0 0, 18px 14px; }
  100% { background-position: 140px 140px, 158px 154px; }
}

.phrase3-shell {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 1.15rem;
  align-items: start;
  min-height: 100dvh;
  width: min(100%, 1540px);
  margin: 0 auto;
  padding: 1.15rem;
  background: transparent;
}

.phrase3-shell__sidebar {
  position: relative;
  z-index: 20;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto auto;
  gap: 1rem;
  min-height: 0;
  padding: 1.15rem 1rem;
  border: 5px solid var(--border-wood);
  border-radius: 34px;
  background: rgba(255, 253, 247, 0.96);
  box-shadow: var(--shadow-soft);
  position: sticky;
  top: 1rem;
  max-height: calc(100dvh - 2rem);
  overflow: auto;
}

.phrase3-shell__brand,
.phrase3-shell__status,
.phrase3-shell__producer,
.phrase3-shell__notice,
.phrase3-shell__pane,
.phrase3-shell__empty {
  border: 0;
  box-shadow: none;
  background: transparent;
  transform: none !important;
  backdrop-filter: none;
}

.phrase3-shell__brand {
  display: grid;
  gap: 0.65rem;
  padding: 0.35rem 0.25rem 0.95rem;
  border-bottom: 4px dashed var(--border-wood);
}

.phrase3-shell__brand-mark {
  display: inline-flex;
  width: fit-content;
  padding: 0.38rem 0.7rem;
  border-radius: 999px;
  color: #fffdf7;
  background: var(--nook-green);
  box-shadow: 0 4px 0 var(--nook-green-dark);
  font-weight: 900;
  font-size: 0.78rem;
  text-transform: none;
}

.phrase3-shell__brand h1 {
  margin: 0;
  color: var(--nook-green-dark);
  font-size: 1.32rem;
  line-height: 1.15;
  font-weight: 900;
}

.phrase3-shell__brand p,
.phrase3-shell__status p,
.phrase3-shell__producer p,
.phrase3-shell__pane-header p,
.phrase3-shell__notice p,
.phrase3-shell__empty p,
.phrase3-shell__info-card p {
  margin: 0;
  color: var(--text-soft);
  font-size: 0.88rem;
  line-height: 1.58;
  font-weight: 700;
}

.phrase3-shell__mascot-slot {
  display: none;
}

.phrase3-shell__nav {
  display: grid;
  align-content: start;
  gap: 0.55rem;
  min-height: 0;
  overflow: auto;
  padding: 0.12rem 0.16rem 0.2rem 0;
}

.phrase3-shell__nav::-webkit-scrollbar,
.phrase3-shell__subnav::-webkit-scrollbar,
.phrase3-shell__pane::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}

.phrase3-shell__nav::-webkit-scrollbar-thumb,
.phrase3-shell__subnav::-webkit-scrollbar-thumb,
.phrase3-shell__pane::-webkit-scrollbar-thumb {
  border: 3px solid var(--panel-cream);
  border-radius: 999px;
  background: var(--border-wood);
}

.phrase3-shell__nav button {
  appearance: none;
  position: relative;
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr);
  gap: 0.75rem;
  align-items: center;
  min-height: 62px;
  width: 100%;
  padding: 0.72rem 0.78rem;
  border: 0;
  border-radius: 22px;
  color: var(--text-brown);
  background: transparent;
  cursor: pointer;
  text-align: left;
  transition: transform 170ms ease, background 170ms ease, color 170ms ease, box-shadow 170ms ease;
}

.phrase3-shell__nav button:hover {
  background: rgba(103, 194, 163, 0.13);
  transform: translateY(-2px);
}

.phrase3-shell__nav button:active {
  transform: translateY(2px);
}

.phrase3-shell__nav button.is-active {
  color: #fffdf7;
  background: var(--nook-green);
  box-shadow: 0 5px 0 var(--nook-green-dark);
  transform: translateY(-2px);
}

.phrase3-shell__nav button.is-alert:not(.is-active) {
  background: rgba(248, 168, 168, 0.18);
  box-shadow: inset 0 0 0 3px rgba(248, 168, 168, 0.48);
}

.phrase3-shell__nav-icon svg,
.phrase3-shell__tab-icon svg,
.phrase3-shell__notice-badge svg {
  display: block;
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.phrase3-shell__nav-icon {
  width: 28px;
  height: 28px;
  color: currentColor;
}

.phrase3-shell__nav button strong,
.phrase3-shell__status strong,
.phrase3-shell__producer strong,
.phrase3-shell__notice strong,
.phrase3-shell__pane-header h2,
.phrase3-shell__empty strong,
.phrase3-shell__metric strong,
.phrase3-shell__info-card strong {
  margin: 0;
}

.phrase3-shell__nav button strong {
  display: block;
  font-size: 0.98rem;
  line-height: 1.2;
  font-weight: 900;
}

.phrase3-shell__nav button span:not(.phrase3-shell__nav-icon) {
  display: grid;
  gap: 0.18rem;
}

.phrase3-shell__nav button small {
  color: color-mix(in srgb, currentColor 76%, transparent);
  font-size: 0.73rem;
  line-height: 1.32;
  font-weight: 800;
}

.phrase3-shell__status,
.phrase3-shell__producer {
  display: grid;
  gap: 0.55rem;
  padding: 0.95rem;
  border: 3px solid rgba(103, 194, 163, 0.38);
  border-radius: 22px;
  background: rgba(103, 194, 163, 0.12);
}

.phrase3-shell__producer {
  background: rgba(244, 192, 95, 0.16);
  border-color: rgba(244, 192, 95, 0.52);
}

.phrase3-shell__main {
  display: grid;
  grid-template-rows: auto minmax(0, auto);
  gap: 0.9rem;
  min-width: 0;
  min-height: 0;
  overflow: visible;
}

.phrase3-shell__topbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.9rem;
  padding: 0.95rem;
  border: 4px solid var(--border-wood);
  border-radius: 28px;
  background: rgba(255, 253, 247, 0.9);
  box-shadow: 0 6px 0 rgba(188, 168, 150, 0.22);
}

.phrase3-shell__metrics {
  display: grid;
  grid-template-columns: repeat(5, minmax(112px, 1fr));
  gap: 0.55rem;
  min-width: min(100%, 660px);
  flex: 1 1 640px;
}

.phrase3-shell__metric {
  display: grid;
  gap: 0.22rem;
  min-height: 60px;
  padding: 0.62rem 0.75rem;
  border: 3px solid rgba(212, 196, 183, 0.68);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.74);
}

.phrase3-shell__metric span {
  color: var(--text-soft);
  font-size: 0.74rem;
  font-weight: 900;
}

.phrase3-shell__metric strong {
  color: var(--text-brown);
  font-size: 0.96rem;
  line-height: 1.15;
  font-weight: 900;
  word-break: keep-all;
  overflow-wrap: normal;
}

.phrase3-shell__top-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.55rem;
  flex: 1 1 360px;
}

.phrase3-shell__button {
  appearance: none;
  min-height: 42px;
  border: 0;
  border-radius: 18px;
  padding: 0.72rem 1rem;
  color: #fffdf7 !important;
  background: var(--nook-green);
  box-shadow: 0 5px 0 var(--nook-green-dark);
  cursor: pointer;
  font-weight: 900;
  line-height: 1.05;
  transition: transform 120ms ease, box-shadow 120ms ease, filter 160ms ease;
}

.phrase3-shell__button[data-tone="secondary"] {
  color: var(--text-brown) !important;
  background: var(--panel-paper);
  border: 3px solid var(--border-wood);
  box-shadow: 0 4px 0 rgba(188, 168, 150, 0.38);
}

.phrase3-shell__button[data-tone="primary"],
.phrase3-shell__button.is-blocked {
  color: #fffdf7 !important;
  background: var(--warning-orange);
  box-shadow: 0 5px 0 var(--warning-orange-dark);
}

.phrase3-shell__button:hover:not(:disabled) {
  transform: translateY(-2px);
  filter: brightness(1.02);
}

.phrase3-shell__button:active:not(:disabled) {
  transform: translateY(4px);
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.14);
}

.phrase3-shell__notice {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.9rem;
  margin: 0;
  padding: 0.95rem 1rem;
  border: 4px solid var(--border-wood);
  border-radius: 28px;
  background: rgba(255, 253, 247, 0.94);
  box-shadow: 0 6px 0 rgba(188, 168, 150, 0.22);
}

.phrase3-shell__notice.is-alert {
  border-color: var(--peach-pink);
}

.phrase3-shell__notice.is-good {
  border-color: var(--nook-green);
}

.phrase3-shell__notice strong {
  display: block;
  font-weight: 900;
}

.phrase3-shell__notice-badge {
  display: inline-grid;
  place-items: center;
  width: 54px;
  height: 54px;
  border-radius: 18px;
  color: #fffdf7;
  background: var(--sky-blue);
  box-shadow: 0 5px 0 var(--sky-blue-dark);
}

.phrase3-shell__notice.is-alert .phrase3-shell__notice-badge {
  background: var(--peach-pink);
  box-shadow: 0 5px 0 var(--peach-pink-dark);
}

.phrase3-shell__content {
  min-width: 0;
  min-height: 0;
  overflow: visible;
}

.phrase3-shell__pane {
  display: grid;
  grid-template-rows: auto auto auto;
  min-height: calc(100dvh - 2.3rem);
  height: auto;
  padding: 1.05rem 1.1rem 1.15rem;
  border: 5px solid var(--border-wood);
  border-radius: 34px;
  background: rgba(255, 253, 247, 0.96);
  box-shadow: var(--shadow-soft);
  overflow: visible;
}

.phrase3-shell__pane.c-red { border-color: var(--peach-pink); }
.phrase3-shell__pane.c-orange { border-color: var(--warning-orange); }
.phrase3-shell__pane.c-blue { border-color: var(--sky-blue); }
.phrase3-shell__pane.c-green { border-color: var(--nook-green); }
.phrase3-shell__pane.c-purple { border-color: var(--lavender); }

.phrase3-shell__pane-header {
  display: grid;
  grid-template-columns: minmax(220px, 0.95fr) minmax(360px, 1.25fr);
  align-items: start;
  gap: 1rem;
  margin: 0 0 0.85rem;
}

.phrase3-shell__pane-header h2 {
  color: var(--text-brown);
  font-size: clamp(1.18rem, 1.6vw, 1.62rem);
  line-height: 1.2;
  font-weight: 900;
}

.phrase3-shell__pane-aside {
  display: grid;
  gap: 0.65rem;
  min-width: 0;
}

.phrase3-shell__pane-infographic {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.55rem;
}

.phrase3-shell__info-card {
  display: grid;
  gap: 0.2rem;
  min-height: 74px;
  padding: 0.62rem 0.72rem;
  border: 3px solid rgba(212, 196, 183, 0.68);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.72);
}

.phrase3-shell__info-card span {
  color: var(--text-soft);
  font-size: 0.72rem;
  font-weight: 900;
}

.phrase3-shell__info-card strong {
  color: var(--text-brown);
  font-size: 1.05rem;
  line-height: 1.1;
  font-weight: 900;
}

.phrase3-shell__blocker-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.phrase3-shell__blocker-chip {
  display: inline-flex;
  max-width: 100%;
  padding: 0.42rem 0.65rem;
  border: 2px solid rgba(248, 168, 168, 0.64);
  border-radius: 999px;
  color: var(--peach-pink-dark);
  background: rgba(248, 168, 168, 0.16);
  font-size: 0.76rem;
  font-weight: 900;
}

.phrase3-shell__subnav {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  min-height: 58px;
  margin: 0 0 -5px;
  padding: 0 0.8rem 0.25rem;
  overflow: visible;
  border: 0;
  border-radius: 0;
  background: transparent;
  z-index: 5;
}

.phrase3-shell__subnav button {
  appearance: none;
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  min-height: 50px;
  flex: 1 1 132px;
  padding: 0.65rem 1rem 0.82rem;
  border: 4px solid var(--border-wood);
  border-bottom: 0;
  border-radius: 22px 22px 0 0;
  color: var(--text-soft);
  background: #eee6dc;
  cursor: pointer;
  font-weight: 900;
  line-height: 1.05;
  white-space: nowrap;
  transform: translateY(8px);
  transition: transform 170ms ease, color 170ms ease, background 170ms ease, border-color 170ms ease;
}

.phrase3-shell__subnav button:hover {
  color: var(--text-brown);
  background: #fffaf3;
}

.phrase3-shell__subnav button.is-active {
  color: var(--text-brown);
  background: var(--panel-cream);
  transform: translateY(0);
}

.phrase3-shell__subnav button.c-red.is-active { border-color: var(--peach-pink); color: var(--peach-pink-dark); }
.phrase3-shell__subnav button.c-orange.is-active { border-color: var(--warning-orange); color: var(--warning-orange-dark); }
.phrase3-shell__subnav button.c-blue.is-active { border-color: var(--sky-blue); color: var(--sky-blue-dark); }
.phrase3-shell__subnav button.c-green.is-active { border-color: var(--nook-green); color: var(--nook-green-dark); }
.phrase3-shell__subnav button.c-purple.is-active { border-color: var(--lavender); color: var(--lavender-dark); }

.phrase3-shell__tab-icon {
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 18px;
}

.phrase3-shell__mount {
  min-width: 0;
  min-height: 0;
  overflow: visible;
  animation: phrase3PopIn 0.32s cubic-bezier(0.34, 1.56, 0.64, 1);
}

@keyframes phrase3PopIn {
  from { opacity: 0; transform: translateY(14px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.phrase3-shell__empty {
  display: grid;
  gap: 0.45rem;
  padding: 1rem;
  border: 3px dashed var(--border-wood);
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.58);
}

.phrase3-shell-root .global-ripple {
  border-color: var(--nook-green);
}

body.native-feel .phrase3-shell-root .apple-glass-3d,
body.native-feel .phrase3-shell-root .hover-glow:hover {
  transform: none !important;
  transition: border-color 160ms ease, box-shadow 160ms ease, background 160ms ease;
}

body.native-feel .phrase3-shell-root :is(button.is-active, button[aria-pressed="true"], [class*="__button"].is-active) {
  color: #fffdf7 !important;
}

body.native-feel .phrase3-shell-root .phrase3-shell__nav button {
  min-height: 62px !important;
  color: var(--text-brown) !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 22px !important;
  box-shadow: none !important;
  text-shadow: none !important;
}

body.native-feel .phrase3-shell-root .phrase3-shell__nav button:hover {
  background: rgba(103, 194, 163, 0.13) !important;
}

body.native-feel .phrase3-shell-root .phrase3-shell__nav button.is-active {
  color: #fffdf7 !important;
  background: var(--nook-green) !important;
  box-shadow: 0 5px 0 var(--nook-green-dark) !important;
}

body.native-feel .phrase3-shell-root .phrase3-shell__nav button.is-alert:not(.is-active) {
  color: var(--text-brown) !important;
  background: rgba(248, 168, 168, 0.18) !important;
  box-shadow: inset 0 0 0 3px rgba(248, 168, 168, 0.48) !important;
}

body.native-feel .phrase3-shell-root .phrase3-shell__subnav button {
  min-height: 50px !important;
  flex: 1 1 132px !important;
  color: var(--text-soft) !important;
  background: #eee6dc !important;
  border: 4px solid var(--border-wood) !important;
  border-bottom: 0 !important;
  border-radius: 22px 22px 0 0 !important;
  box-shadow: none !important;
  text-shadow: none !important;
}

body.native-feel .phrase3-shell-root .phrase3-shell__subnav button.is-active {
  background: var(--panel-cream) !important;
  box-shadow: none !important;
}

body.native-feel .phrase3-shell-root .phrase3-shell__subnav button.c-red.is-active { color: var(--peach-pink-dark) !important; }
body.native-feel .phrase3-shell-root .phrase3-shell__subnav button.c-orange.is-active { color: var(--warning-orange-dark) !important; }
body.native-feel .phrase3-shell-root .phrase3-shell__subnav button.c-blue.is-active { color: var(--sky-blue-dark) !important; }
body.native-feel .phrase3-shell-root .phrase3-shell__subnav button.c-green.is-active { color: var(--nook-green-dark) !important; }
body.native-feel .phrase3-shell-root .phrase3-shell__subnav button.c-purple.is-active { color: var(--lavender-dark) !important; }

@media (max-width: 1220px) {
  .phrase3-shell {
    grid-template-columns: 240px minmax(0, 1fr);
    gap: 1rem;
    padding: 1rem;
  }

  .phrase3-shell__metrics {
    grid-template-columns: repeat(3, minmax(112px, 1fr));
  }

  .phrase3-shell__pane-header {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 820px) {
  .phrase3-shell-root {
    font-size: 16px;
    overflow-x: hidden;
    overflow-y: visible;
  }

  .phrase3-shell {
    height: auto;
    min-height: 100dvh;
    grid-template-columns: 1fr;
  }

  .phrase3-shell__sidebar {
    position: static;
    max-height: none;
  }

  .phrase3-shell__nav {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .phrase3-shell__metrics,
  .phrase3-shell__pane-infographic {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 560px) {
  .phrase3-shell {
    padding: 0.7rem;
  }

  .phrase3-shell__nav,
  .phrase3-shell__metrics,
  .phrase3-shell__pane-infographic {
    grid-template-columns: 1fr;
  }

  .phrase3-shell__notice {
    grid-template-columns: 1fr;
  }
}
`;

const SHELL_ICONS = Object.freeze({
  control: '<svg viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5"></path><path d="M5 9.5V21h14V9.5"></path><path d="M9 21v-6h6v6"></path></svg>',
  intel: '<svg viewBox="0 0 24 24"><path d="M4 4h16v13H4z"></path><path d="M8 21h8"></path><path d="M12 17v4"></path><path d="M8 12l2-2 2 2 4-5"></path></svg>',
  weekly: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="3"></rect><path d="M8 3v4M16 3v4M4 10h16"></path><path d="M8 14h3M13 14h3M8 17h2"></path></svg>',
  release: '<svg viewBox="0 0 24 24"><path d="M5 8h14v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"></path><path d="M8 8V6a4 4 0 0 1 8 0v2"></path><path d="M9 13h6"></path></svg>',
  office: '<svg viewBox="0 0 24 24"><path d="M4 21V7l8-4 8 4v14"></path><path d="M9 21v-7h6v7"></path><path d="M8 10h.01M12 10h.01M16 10h.01"></path></svg>',
  archive: '<svg viewBox="0 0 24 24"><path d="M4 6h16v4H4z"></path><path d="M6 10v10h12V10"></path><path d="M10 14h4"></path></svg>',
  members: '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"></path><circle cx="9.5" cy="7" r="4"></circle><path d="M21 21v-2a3.5 3.5 0 0 0-2.6-3.38"></path><path d="M16.5 3.4a3.5 3.5 0 0 1 0 6.8"></path></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2h6.5A2.5 2.5 0 0 1 21 9.5V18a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18z"></path></svg>',
  notice: '<svg viewBox="0 0 24 24"><path d="M12 5v7"></path><path d="M12 17h.01"></path><circle cx="12" cy="12" r="9"></circle></svg>',
  done: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"></path></svg>',
});

const TAB_COLOR_CLASS = Object.freeze({
  dashboard: 'c-green',
  producer: 'c-orange',
  inbox: 'c-red',
  trend: 'c-blue',
  fanbase: 'c-green',
  planner: 'c-blue',
  jobs: 'c-orange',
  campaign: 'c-green',
  promotion: 'c-blue',
  selection: 'c-red',
  chemistry: 'c-purple',
  live: 'c-orange',
  training: 'c-green',
  medical: 'c-red',
  staff: 'c-blue',
  contracts: 'c-orange',
  facilities: 'c-green',
  recruit: 'c-purple',
  achievements: 'c-orange',
  goods: 'c-orange',
  finance: 'c-green',
  records: 'c-purple',
  members: 'c-green',
  insight: 'c-purple',
});

const TABS = Object.freeze([
  { id: 'dashboard', label: '事務所總覽', hint: '查看本週目標、資金、飯圈與週期節奏。' },
  { id: 'producer', label: '製作人名片', hint: '完成開局背景、六維點數與能力簡介。' },
  { id: 'inbox', label: '收件箱', hint: '處理外來邀請、自家內容與風向消息。' },
  { id: 'trend', label: '風向角', hint: '集中查看媒體、社群觀測與下一波話題。' },
  { id: 'fanbase', label: '飯圈觀察', hint: '查看飯圈分層、留存警訊與核心飯變化。' },
  { id: 'planner', label: '一週安排', hint: '用 7 日行程總覽統籌公演、工作、保健與改期。' },
  { id: 'jobs', label: '工作台', hint: '查看邀請到結算的完整流程與財務軌跡。' },
  { id: 'campaign', label: '單曲進度', hint: '調整宣傳強度、自家宣傳與支援節奏。' },
  { id: 'promotion', label: '宣傳室', hint: '花行銷預算主動提案雜誌、電視與地方合作。' },
  { id: 'selection', label: '單曲工作室', hint: '把選拔草案正式排成單曲企劃。' },
  { id: 'chemistry', label: '關係圖', hint: '把羈絆、競合與導師線轉成排陣提示。' },
  { id: 'live', label: '公演板', hint: '查看公演重播、臨場狀況與排人建議。' },
  { id: 'training', label: '練習室', hint: '按週為成員安排明確訓練計畫。' },
  { id: 'medical', label: '保健室', hint: '集中處理紅線疲勞、傷病與休養鎖定。' },
  { id: 'staff', label: '營運部', hint: '管理每月職員預算、招募與升級。' },
  { id: 'contracts', label: '合約相談', hint: '處理成員續約、底薪、抽成與中心位承諾。' },
  { id: 'facilities', label: '設施整備', hint: '把資金轉成永久訓練、保健與倉儲效率。' },
  { id: 'recruit', label: '甄選與畢業', hint: '尋找高潛力新人、勸留動搖成員與處理畢業。' },
  { id: 'achievements', label: '成就簿', hint: '查看已達成與未達成的故事、劇場、成員與財務成就。' },
  { id: 'goods', label: '周邊工房', hint: '安排周邊企劃並追蹤銷售結果。' },
  { id: 'finance', label: '財務桌', hint: '查看現金流、待結算項與總帳。' },
  { id: 'records', label: '回憶殿堂', hint: '展示歷代中心位、畢業傳奇、單曲銷量與獎項史。' },
  { id: 'members', label: '成員名冊', hint: '查看全員底稿、能力與目前狀態。' },
  { id: 'insight', label: '中心位觀察', hint: '查看目前焦點成員的個性與定位。' },
]);

const NAV_GROUPS = Object.freeze([
  {
    id: 'control',
    label: '事務所',
    hint: '總覽、製作人與收件箱。',
    primaryTab: 'dashboard',
    tabs: ['dashboard', 'producer', 'inbox'],
  },
  {
    id: 'intel',
    label: '情報角',
    hint: '風向、飯圈、關係與中心位觀察。',
    primaryTab: 'trend',
    tabs: ['trend', 'fanbase', 'chemistry', 'insight'],
  },
  {
    id: 'weekly',
    label: '一週安排',
    hint: '調度、公演、工作、練習與保健。',
    primaryTab: 'planner',
    tabs: ['planner', 'jobs', 'live', 'training', 'medical', 'staff'],
  },
  {
    id: 'release',
    label: '作品企劃',
    hint: '單曲、宣傳、營業與周邊。',
    primaryTab: 'campaign',
    tabs: ['campaign', 'promotion', 'selection', 'goods'],
  },
  {
    id: 'office',
    label: '事務管理',
    hint: '合約、設施、甄選畢業與財務。',
    primaryTab: 'contracts',
    tabs: ['contracts', 'facilities', 'recruit', 'finance'],
  },
  {
    id: 'archive',
    label: '回憶收藏',
    hint: '成就簿與回憶殿堂。',
    primaryTab: 'achievements',
    tabs: ['achievements', 'records'],
  },
  {
    id: 'members',
    label: '成員名冊',
    hint: '全員名單、能力色階與成員詳情。',
    primaryTab: 'members',
    tabs: ['members'],
  },
]);

export function ensureAppShellStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  ensureCoreThemeStyles(documentRef);
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing?.tagName === 'STYLE') {
    if (existing.textContent !== APP_SHELL_STYLES) existing.textContent = APP_SHELL_STYLES;
    return existing;
  }
  if (existing) existing.remove();

  const style = documentRef.createElement('style');
  style.id = STYLE_ID;
  style.textContent = APP_SHELL_STYLES;
  documentRef.head.appendChild(style);
  return style;
}

export function createAppShell(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createAppShell() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureAppShellStyles(target.ownerDocument ?? globalThis.document);
    mountCoreExperience(target.ownerDocument ?? globalThis.document, target.ownerDocument?.body ?? target);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    runtime: options.runtime ?? null,
    gameState: options.gameState ?? options.runtime?.gameState ?? null,
    locale: resolveUiLocale(options.locale ?? options.gameState?.meta?.locale ?? options.runtime?.gameState?.meta?.locale),
    activeTab: DEFAULT_TAB,
    childController: null,
    focusMemberId: clean(options.focusMemberId),
    selectionPayload: null,
    selectionLineup: null,
    paneFocus: null,
    callbacks: {
      onTick: options.onTick,
      onNavigate: options.onNavigate,
    },
    advanceBlockers: [],
    notice: null,
    localizerObserver: null,
    textEditorController: null,
  };

  state.root.className = 'phrase3-shell-root nook-shell-root';
  state.root.dataset.uiModule = 'phrase3-shell';
  state.root.lang = state.locale;
  state.activeTab = resolveInitialTab(options.initialTab, state.gameState);
  state.target.replaceChildren(state.root);
  if (options.enableTextAdjustmentEditor !== false) {
    state.textEditorController = mountTextAdjustmentEditor({
      root: state.root,
      getContext: () => ({
        activeTab: state.activeTab,
        activeGroup: resolveNavGroupByTab(state.activeTab)?.id ?? '',
        locale: state.locale,
      }),
    });
  }
  state.root.addEventListener('click', onClick);
  installLocalizer(state);
  render();

  return {
    version: APP_SHELL_VERSION,
    root: state.root,
    update(nextState = state.gameState, nextOptions = {}) {
      if (nextOptions.runtime) state.runtime = nextOptions.runtime;
      state.gameState = nextState ?? state.runtime?.gameState ?? null;
      state.locale = resolveUiLocale(nextOptions.locale ?? state.gameState?.meta?.locale ?? state.locale);
      state.root.lang = state.locale;
      if (nextOptions.focusMemberId != null) state.focusMemberId = clean(nextOptions.focusMemberId);
      if (nextOptions.activeTab) state.activeTab = resolveTab(nextOptions.activeTab);
      render();
      return this;
    },
    navigate(tab) {
      state.activeTab = resolveTab(tab);
      state.paneFocus = null;
      render();
      return this;
    },
    setRuntime(runtime) {
      state.runtime = runtime ?? null;
      state.gameState = runtime?.gameState ?? state.gameState;
      state.locale = resolveUiLocale(state.gameState?.meta?.locale ?? state.locale);
      state.root.lang = state.locale;
      render();
      return this;
    },
    getSelectionPayload() {
      return state.selectionPayload ? clonePlain(state.selectionPayload) : null;
    },
    destroy() {
      destroyChild(state);
      state.root.removeEventListener('click', onClick);
      state.textEditorController?.destroy();
      if (state.localizerObserver) state.localizerObserver.disconnect();
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;
    const action = clean(trigger.dataset.action);

    if (action === 'navigate') {
      state.activeTab = resolveTab(trigger.dataset.tab);
      state.paneFocus = null;
      state.notice = null;
      state.callbacks.onNavigate?.(state.activeTab);
      render();
      return;
    }
    if (action === 'open-top-action') {
      handleTopAction(clean(trigger.dataset.actionId));
      return;
    }
    if (action === 'toggle-text-editor') {
      state.textEditorController?.toggle();
      return;
    }
    if (action === 'advance-week') {
      advanceWeek();
      return;
    }
  }

  function advanceWeek() {
    synchronizeWeeklyReadiness(state);
    const blockers = collectAdvanceBlockers(state.gameState);
    state.advanceBlockers = blockers;
    if (blockers.length > 0) {
      const primary = blockers[0];
      state.activeTab = resolveTab(primary.tab);
      state.notice = {
        tone: 'alert',
        title: '本週仍有未完成事項',
        body: primary.message,
      };
      triggerScreenShake(420, state.root.ownerDocument ?? globalThis.document);
      render();
      return;
    }

    if (state.runtime?.runTick) {
      const result = state.runtime.runTick();
      state.gameState = state.runtime.gameState;
      state.locale = ensureUiLocale(state.gameState, state.locale);
      state.root.lang = state.locale;
      state.notice = {
        tone: 'good',
        title: '已推進一週',
        body: '週結算已完成，新的收件箱、趨勢與舞台結果已同步。',
      };
      state.callbacks.onTick?.(result, state.gameState);
      render();
      return;
    }
    if (typeof options.onAdvanceWeek === 'function') {
      const maybeState = options.onAdvanceWeek(state.gameState);
      if (maybeState) state.gameState = maybeState;
      state.locale = ensureUiLocale(state.gameState, state.locale);
      state.root.lang = state.locale;
      render();
    }
  }

  function handleTopAction(actionId) {
    const actions = buildTopActions(state.gameState, state.advanceBlockers);
    const action = actions.find((item) => item.id === actionId);
    if (!action) return;

    state.activeTab = resolveTab(action.tab);
    state.paneFocus = clonePlain(action.focus ?? null);
    state.notice = {
      tone: action.tone === 'primary' ? 'alert' : 'good',
      title: action.label,
      body: action.note,
    };
    state.callbacks.onNavigate?.(state.activeTab);
    render();
  }

  function acceptInvite(entry) {
    if (!state.gameState || !entry) return;
    if (isCrisisInboxEntry(entry)) {
      acceptCrisisEntry(state.gameState, entry);
      render();
      return;
    }
    ensureScheduleState(state.gameState);
    upsertScheduleEntry(state.gameState, entry.entry ?? entry);
    state.gameState.schedules.inbox = state.gameState.schedules.inbox.filter((item) => clean(item?.id) !== clean(entry.id));
    recordInviteDecision(state.gameState, entry, 'accepted');
    rebuildScheduleIndexes(state.gameState, {
      referenceDate: state.gameState?.meta?.date,
    });
    render();
  }

  function rejectInvite(entry) {
    if (!state.gameState || !entry) return;
    if (isCrisisInboxEntry(entry)) {
      rejectCrisisEntry(state.gameState, entry);
      render();
      return;
    }
    ensureScheduleState(state.gameState);
    state.gameState.schedules.inbox = state.gameState.schedules.inbox.filter((item) => clean(item?.id) !== clean(entry.id));
    recordInviteDecision(state.gameState, entry, 'rejected');
    rebuildScheduleIndexes(state.gameState, {
      referenceDate: state.gameState?.meta?.date,
    });
    render();
  }

  function archiveEntry(entry) {
    if (!state.gameState || !entry) return;
    ensureScheduleState(state.gameState);
    state.gameState.schedules.inbox = state.gameState.schedules.inbox.filter((item) => clean(item?.id) !== clean(entry.id));
    recordInboxDisposition(state.gameState, entry, 'archived');
    render();
  }

  function dismissEntry(entry) {
    if (!state.gameState || !entry) return;
    ensureScheduleState(state.gameState);
    state.gameState.schedules.inbox = state.gameState.schedules.inbox.filter((item) => clean(item?.id) !== clean(entry.id));
    recordInboxDisposition(state.gameState, entry, 'dismissed');
    if (entry?.readOnly !== true) {
      recordInviteDecision(state.gameState, entry, 'dismissed');
    }
    rebuildScheduleIndexes(state.gameState, {
      referenceDate: state.gameState?.meta?.date,
    });
    render();
  }

  function render() {
    destroyChild(state);
    if (state.gameState) {
      state.locale = ensureUiLocale(state.gameState, state.locale);
      state.root.lang = state.locale;
      synchronizeWeeklyReadiness(state);
      state.advanceBlockers = collectAdvanceBlockers(state.gameState);
    } else {
      state.advanceBlockers = [];
    }
    const snap = buildShellSnapshot(state);
    state.root.innerHTML = `
      <div class="phrase3-shell">
        <aside class="phrase3-shell__sidebar">
          <section class="phrase3-shell__brand">
            <span class="phrase3-shell__brand-mark">製作人室</span>
            <h1>製作人事務所</h1>
            <p>${escapeHtml(snap.brandCopy)}</p>
          </section>
          <nav class="phrase3-shell__nav">
            ${NAV_GROUPS.map((group) => `
              <button
                type="button"
                class="${group.id === snap.activeGroup.id ? 'is-active' : ''} ${group.tabs.some((tabId) => snap.attentionTabs.includes(tabId)) ? 'is-alert ui-attention-pulse' : ''}"
                data-action="navigate"
                data-tab="${escapeHtml(group.primaryTab)}"
              >
                <span class="phrase3-shell__nav-icon" aria-hidden="true">${renderShellIcon(group.id)}</span>
                <span>
                  <strong>${escapeHtml(group.label)}</strong>
                  <small>${escapeHtml(group.hint)}</small>
                </span>
              </button>
            `).join('')}
          </nav>
          <section class="phrase3-shell__status">
            <strong>${escapeHtml(snap.statusTitle)}</strong>
            <p>${escapeHtml(snap.statusBody)}</p>
          </section>
          <section class="phrase3-shell__producer">
            <div>
              <strong>${escapeHtml(snap.producerTitle)}</strong>
              <p>${escapeHtml(snap.producerBody)}</p>
            </div>
            <button type="button" class="phrase3-shell__button" data-tone="secondary" data-action="navigate" data-tab="producer">${escapeHtml(snap.producerCta)}</button>
          </section>
        </aside>

        <main class="phrase3-shell__main">
          <header class="phrase3-shell__topbar">
            <div class="phrase3-shell__metrics">
              ${renderMetric('日期', snap.date)}
              ${renderMetric('週數', snap.week)}
              ${renderMetric('資金', snap.funds)}
              ${renderMetric('粉絲信任', snap.fanTrust)}
              ${renderMetric('董事會信任', snap.boardTrust)}
            </div>
            <div class="phrase3-shell__top-actions">
              <button type="button" class="phrase3-shell__button" data-tone="secondary" data-action="toggle-text-editor">文字調校</button>
              <button type="button" class="phrase3-shell__button ${snap.blocked ? 'is-blocked ui-attention-pulse' : ''}" data-action="advance-week">${escapeHtml(snap.advanceLabel)}</button>
              ${snap.topActions.map((action) => `
                <button
                  type="button"
                  class="phrase3-shell__button ${action.emphasis ? 'ui-attention-pulse' : ''}"
                  data-tone="${escapeHtml(action.tone)}"
                  data-action="open-top-action"
                  data-action-id="${escapeHtml(action.id)}"
                >
                  ${escapeHtml(action.label)}
                </button>
              `).join('')}
            </div>
          </header>
          ${snap.notice ? `
            <section class="phrase3-shell__notice is-${escapeHtml(snap.notice.tone || 'neutral')}">
              <div>
                <strong>${escapeHtml(snap.notice.title)}</strong>
                <p>${escapeHtml(snap.notice.body)}</p>
              </div>
              ${renderNoticeBadge(snap.notice.tone)}
            </section>
          ` : ''}
          <div class="phrase3-shell__content">
            <section class="phrase3-shell__pane ${escapeHtml(tabColorClass(state.activeTab))}">
              <div class="phrase3-shell__pane-header">
                <div>
                  <h2>${escapeHtml(snap.paneTitle)}</h2>
                  <p>${escapeHtml(snap.paneCopy)}</p>
                </div>
                <div class="phrase3-shell__pane-aside">
                  <div class="phrase3-shell__pane-infographic">
                    ${snap.paneInfographic.map((item) => `
                      <div class="phrase3-shell__info-card">
                        <span>${escapeHtml(item.label)}</span>
                        <strong>${escapeHtml(item.value)}</strong>
                        <p>${escapeHtml(item.note)}</p>
                      </div>
                    `).join('')}
                  </div>
                  ${snap.blockers.length ? `
                    <div class="phrase3-shell__blocker-list">
                      ${snap.blockers.slice(0, 3).map((blocker) => `<span class="phrase3-shell__blocker-chip">${escapeHtml(blocker.shortLabel)}</span>`).join('')}
                    </div>
                  ` : ''}
                  ${renderShellAssetSlots(snap.assetSlots)}
                </div>
              </div>
              ${snap.subTabs.length > 1 ? `
                <nav class="phrase3-shell__subnav" aria-label="${escapeHtml(snap.activeGroup.label)} 分頁">
                  ${snap.subTabs.map((tab) => `
                    <button
                      type="button"
                      class="${escapeHtml(tabColorClass(tab.id))} ${tab.id === state.activeTab ? 'is-active' : ''} ${snap.attentionTabs.includes(tab.id) ? 'is-alert ui-attention-pulse' : ''}"
                      data-action="navigate"
                      data-tab="${escapeHtml(tab.id)}"
                    >
                      <span class="phrase3-shell__tab-icon" aria-hidden="true">${SHELL_ICONS.folder}</span>
                      ${escapeHtml(tab.label)}
                    </button>
                  `).join('')}
                </nav>
              ` : ''}
              <div class="phrase3-shell__mount" data-role="pane-mount"></div>
            </section>
          </div>
        </main>
      </div>
    `;
    mountActiveView();
    localizeUiTree(state.root, state.locale);
    refreshCoreExperience(state.root);
    state.textEditorController?.refresh();
  }

  function mountActiveView() {
    const mount = state.root.querySelector('[data-role="pane-mount"]');
    if (!mount) return;
    const paneFocus = state.paneFocus?.tab === state.activeTab ? state.paneFocus : null;

    if (!state.gameState) {
      mount.innerHTML = `<div class="phrase3-shell__empty"><strong>尚未載入營運資料。</strong><p>請重新開啟預覽，或返回事務所再試一次。</p></div>`;
      return;
    }

    if (state.activeTab === 'dashboard') {
      const quickActions = buildTopActions(state.gameState, state.advanceBlockers);
      state.childController = createStoryDashboard({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        quickActions,
        onNavigate: (tab) => {
          state.activeTab = resolveTab(tab);
          render();
        },
        onAdvanceWeek: advanceWeek,
        onQuickAction: (actionId) => handleTopAction(actionId),
      });
      return;
    }

    if (state.activeTab === 'producer') {
      state.childController = createProducerProfile({
        target: mount,
        gameState: state.gameState,
        forceSetup: normalizeProducerProfile(state.gameState?.producer).setup.completed !== true,
        onCommit: () => {
          state.gameState = state.runtime?.gameState ?? state.gameState;
          state.notice = {
            tone: 'good',
            title: '製作人建檔已完成',
            body: '背景與六維點數已保存，之後可以隨時回來重新分配。',
          };
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'inbox') {
      state.childController = createOperationsInbox({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        initialSelectedId: paneFocus?.selectedId,
        onAcceptInvite: acceptInvite,
        onRejectInvite: rejectInvite,
        onArchiveEntry: archiveEntry,
        onDismissEntry: dismissEntry,
        onOpenTrendDesk: () => {
          state.activeTab = 'trend';
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'trend') {
      state.childController = createTrendIntelDesk({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
      });
      return;
    }

    if (state.activeTab === 'fanbase') {
      state.childController = createFanbaseAnalytics({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        initialSelectedSegment: paneFocus?.selectedSegment,
        initialSortMode: paneFocus?.sortMode,
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'planner') {
      state.childController = createWeeklyCalendar({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        initialSelectedEntryId: paneFocus?.selectedEntryId,
        initialFilter: paneFocus?.filter,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'jobs') {
      state.childController = createJobsExecutionPage({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        initialSelectedKey: paneFocus?.selectedKey,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'campaign') {
      state.childController = createCampaignTimeline({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        initialSelectedCampaignId: paneFocus?.selectedCampaignId,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'promotion') {
      state.childController = createPromotionRoom({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        initialSelectedMemberId: paneFocus?.selectedMemberId,
        initialTargetKey: paneFocus?.targetKey,
        initialTierKey: paneFocus?.tierKey,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'selection') {
      state.childController = createSingleProjectStudio({
        target: mount,
        gameState: state.gameState,
        runtime: state.runtime,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        initialSelection: state.selectionPayload ?? buildSelectionSeedFromState(state.gameState),
        onSelectionChange: (payload, detail = {}) => {
          state.selectionPayload = payload;
          state.selectionLineup = detail.lineup ?? null;
          state.focusMemberId = clean(payload.centerId || detail.lineup?.centerId || state.focusMemberId);
        },
        onProjectQueued: (project, payload) => {
          state.selectionPayload = payload ? buildSelectionSeedFromQueuedPayload(payload) : state.selectionPayload;
          state.focusMemberId = clean(project?.lineup?.centerId || payload?.centerId || state.focusMemberId);
          state.gameState = state.runtime?.gameState ?? state.gameState;
        },
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
      });
      return;
    }

    if (state.activeTab === 'chemistry') {
      state.childController = createChemistryMatrix({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        initialSelectedMemberId: paneFocus?.selectedMemberId || state.focusMemberId,
        initialFilter: paneFocus?.filter,
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'live') {
      state.childController = createLiveReplayPanel({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        initialSelectedEventId: paneFocus?.selectedEventId,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'training') {
      state.childController = createTrainingCenter({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        initialSearch: paneFocus?.search,
        initialFilter: paneFocus?.filter,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'medical') {
      state.childController = createMedicalCenter({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        initialSearch: paneFocus?.search,
        initialFilter: paneFocus?.filter,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
      });
      return;
    }

    if (state.activeTab === 'staff') {
      state.childController = createStaffManagement({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        initialSearch: paneFocus?.search,
        initialFilter: paneFocus?.filter,
        initialSelectedStaffId: paneFocus?.selectedStaffId,
        initialSelectedCandidateId: paneFocus?.selectedCandidateId,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'contracts') {
      state.childController = createContractNegotiation({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        initialSelectedMemberId: paneFocus?.selectedMemberId,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'facilities') {
      state.childController = createFacilitiesManager({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        initialFacilityKey: paneFocus?.facilityKey,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'recruit') {
      state.childController = createRecruitGraduation({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        initialSelectedCandidateId: paneFocus?.selectedCandidateId,
        initialSelectedMemberId: paneFocus?.selectedMemberId,
        initialScanProfile: paneFocus?.scanProfile,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'achievements') {
      state.childController = createAchievementCollection({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        initialFilter: paneFocus?.filter,
      });
      return;
    }

    if (state.activeTab === 'goods') {
      state.childController = createGoodsStudio({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        onStateMutated: (nextGameState) => {
          state.gameState = nextGameState ?? state.runtime?.gameState ?? state.gameState;
        },
      });
      return;
    }

    if (state.activeTab === 'finance') {
      state.childController = createFinanceDesk({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        advanceBlockers: state.advanceBlockers,
        initialStreamFilter: paneFocus?.streamFilter,
      });
      return;
    }

    if (state.activeTab === 'records') {
      state.childController = createRecordsHall({
        target: mount,
        gameState: state.gameState,
        locale: state.locale,
        initialSection: paneFocus?.section,
        onNavigate: (tab, focus = null) => {
          state.activeTab = resolveTab(tab);
          state.paneFocus = clonePlain(focus ?? (tab ? { tab } : null));
          render();
        },
      });
      return;
    }

    if (state.activeTab === 'members') {
      state.childController = createMemberDirectory({
        root: mount,
        members: listMembers(state.gameState),
        labels: {},
      });
      return;
    }

    if (state.activeTab === 'insight') {
      const member = resolveFocusMember(state);
      if (!member) {
        mount.innerHTML = `<div class="phrase3-shell__empty"><strong>目前未有焦點成員。</strong><p>先在單曲工作室設置中心位，或選擇一個已有中心位的單曲企劃。</p></div>`;
        return;
      }
      state.childController = createPersonalityPanel({
        target: mount,
        member,
        locale: state.locale,
        showExport: false,
      });
    }

    localizeUiTree(mount, state.locale);
  }
}

function buildShellSnapshot(state) {
  const gameState = state.gameState;
  const meta = gameState?.meta ?? {};
  const globalState = gameState?.global ?? {};
  const runState = gameState?.flags?.runState ?? {};
  const producer = normalizeProducerProfile(gameState?.producer);
  const difficulty = clean(meta.difficulty).toLowerCase() === 'casual' ? 'casual' : 'hardcore';
  const maxWeeks = difficulty === 'casual' ? 156 : 52;
  const weekDisplay = Math.min(maxWeeks, Math.max(1, Math.round(num(meta.tick, 0)) + 1));
  const activeTab = findTabConfig(state.activeTab);
  const activeGroup = resolveNavGroupByTab(state.activeTab);
  const subTabs = activeGroup.tabs.map(findTabConfig).filter(Boolean);
  const blockers = state.advanceBlockers ?? [];
  const urgentBlockers = blockers.slice(0, 3);
  const topActions = buildTopActions(gameState, blockers);

  return {
    brandCopy:
      difficulty === 'casual'
        ? '自由營運：自家內容、外來邀請與長期培育可以按自己節奏慢慢排。'
        : '主線營運：照顧資金、飯圈信任、劇場與單曲節奏，讓這一年走得穩。',
    statusTitle: runState.locked ? `營運已結算 / ${clean(runState.outcome) || '已判定'}` : '本週事務',
    statusBody: runState.locked
      ? clean(runState.message) || `${clean(runState.endingKey) || '已完成'} / 第 ${clean(runState.resolvedAtTick)} 週結算`
      : blockers.length
        ? `本週仍有 ${blockers.length} 件待處理：${urgentBlockers.map((item) => item.shortLabel).join(' / ')}`
        : `收件箱 ${arrayLength(gameState?.schedules?.inbox)} 封 / 待處理工作 ${arrayLength(gameState?.schedules?.pendingJobs)} 件 / 即將舉行公演 ${arrayLength(gameState?.schedules?.upcomingLives)} 場。`,
    date: clean(meta.date) || '未定',
    week: `${weekDisplay} / ${maxWeeks}`,
    funds: formatUiCurrency(state.locale, globalState.funds),
    fanTrust: formatUiPercent(state.locale, globalState.fanTrust),
    boardTrust: formatUiPercent(state.locale, globalState.boardTrust),
    activeGroup,
    subTabs,
    paneTitle: activeGroup.label,
    paneCopy: activeTab.hint,
    paneInfographic: buildPaneInfographic(gameState, activeTab.id, blockers, producer),
    assetSlots: buildCozyAssetSlots(activeGroup, activeTab.id),
    blockers,
    blocked: blockers.length > 0,
    attentionTabs: uniqueStrings(blockers.map((item) => item.tab)),
    advanceLabel: blockers.length > 0 ? '先處理本週待辦' : '推進一週',
    notice: state.notice,
    producerTitle: producer.setup.completed ? `${producer.summary.displayName} / ${producer.backgroundShortLabel || '未定'}` : '製作人建檔未完成',
    producerBody: producer.setup.completed
      ? `主修 ${producer.summary.specialtyLabel} / 副軸 ${producer.summary.supportLabel} / 剩餘點數 ${producer.availablePoints}`
      : '先完成背景與六維點數分配，之後先可以正式推進週期。',
    producerCta: producer.setup.completed ? '查看製作人檔案' : '完成開局建檔',
    topActions,
  };
}

function buildPaneInfographic(gameState, activeTabId, blockers = [], producer = normalizeProducerProfile(gameState?.producer)) {
  const inbox = Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox : [];
  const pendingJobs = Array.isArray(gameState?.schedules?.pendingJobs) ? gameState.schedules.pendingJobs : [];
  const upcomingLives = Array.isArray(gameState?.schedules?.upcomingLives) ? gameState.schedules.upcomingLives : [];
  const overdueFinanceCount = num(gameState?.finance?.summary?.overdueCount, 0);
  const urgentInboxCount = countUrgentInbox(inbox);
  const currentProject = gameState?.singles?.currentProject ?? null;
  const medical = resolveMedicalOverview(gameState);
  const staff = resolveStaffOverview(gameState);
  const contracts = resolveContractNegotiationOverview(gameState);
  const chemistry = resolveChemistryMatrixOverview(gameState);
  const facilities = resolveFacilitiesManagerOverview(gameState);
  const recruit = resolveRecruitGraduationOverview(gameState);
  const fanbase = resolveFanbaseAnalyticsOverview(gameState);
  const promotion = resolvePromotionRoomOverview(gameState);
  const recordsHall = resolveRecordsHallOverview(gameState);
  const achievements = buildAchievementCollectionSnapshot(gameState);
  const weeklyCalendarCount = countWeeklyCalendarEntries(gameState);
  const weeklyBlockedCount = countWeeklyBlockedEntries(gameState);
  const weeklyRehearsalCount = countWeeklyRehearsalTasks(gameState);

  if (activeTabId === 'producer') {
    return [
      { label: '背景', value: producer.backgroundShortLabel || '未定', note: '開局流派' },
      { label: '主修', value: producer.summary.specialtyLabel, note: '目前最強核心' },
      { label: '剩餘點數', value: String(producer.availablePoints), note: '可再分配' },
    ];
  }
  if (activeTabId === 'inbox') {
    return [
      { label: '待處理', value: String(inbox.length), note: '目前收件箱總量' },
      { label: '急件', value: String(urgentInboxCount), note: '高優先邀請' },
      { label: '只讀報告', value: String(inbox.filter((entry) => entry?.metadata?.readOnly === true || entry?.kind === 'report').length), note: '風向 / 分析' },
    ];
  }
  if (activeTabId === 'fanbase') {
    return [
      { label: '總飯數', value: formatCompactCount(fanbase.totalFans), note: fanbase.moodLabel },
      { label: '古參 / 新規', value: `${Math.round(num(fanbase.veteranShare, 0))}% / ${Math.round(num(fanbase.newFansShare, 0))}%`, note: '核心盤 vs 增長盤' },
      { label: '流失風險', value: String(arrayLength(fanbase.churnRiskSegments)), note: fanbase.churnRiskSegments?.[0]?.label || '暫時穩定' },
    ];
  }
  if (activeTabId === 'planner') {
    return [
      { label: '本週排程', value: String(weeklyCalendarCount), note: '本週 7 日視窗' },
      { label: '受阻場次', value: String(weeklyBlockedCount), note: '受阻 / 衝突 / 未排好' },
      { label: '醫療紅線', value: String(medical.untreatedRedlineCount), note: '先穩住再排班' },
    ];
  }
  if (activeTabId === 'jobs') {
    return [
      { label: '待處理工作', value: String(pendingJobs.length), note: '近期視窗內' },
      { label: '排程衝突', value: String(countBlockedEntries(pendingJobs)), note: '需要改排人' },
      { label: '近期媒體口', value: resolveTopSubtype(pendingJobs), note: '最常出現類型' },
    ];
  }
  if (activeTabId === 'promotion') {
    return [
      { label: '公關能力', value: `${Math.round(num(promotion.producerPr, 0))} / 20`, note: '製作人商務與公關' },
      { label: '本週行銷', value: formatUiCurrency('zh-HK', promotion.budgetSpentThisWeek), note: '提案已花預算' },
      { label: '成功 / 失敗', value: `${promotion.successCount} / ${promotion.failureCount}`, note: '營業部提案戰績' },
    ];
  }
  if (activeTabId === 'live') {
    return [
      { label: '即將公演', value: String(upcomingLives.length), note: '近期視窗內' },
      { label: '劇場數', value: String(upcomingLives.filter((entry) => clean(entry?.subtype) === 'theater').length), note: '本週底盤' },
      { label: '狀況件', value: String(countBlockedEntries(upcomingLives)), note: '需修正編成' },
    ];
  }
  if (activeTabId === 'training') {
    return [
      { label: '手動計畫', value: String(countMembersWithTraining(gameState)), note: '成員訓練已排' },
      { label: '排練支援', value: String(weeklyRehearsalCount), note: '本週排練支援' },
      { label: '高疲勞', value: String(countHighFatigueMembers(gameState)), note: '建議優先回復' },
    ];
  }
  if (activeTabId === 'selection') {
    return [
      { label: '當前單曲', value: currentProject?.title || '未立項', note: '目前企劃狀態' },
      { label: '握手強度', value: String(clampInt(currentProject?.handshakeIntensity, 0, 100, 0)), note: '後勤會受影響' },
      { label: '待處理', value: String(blockers.filter((item) => item.tab === 'selection').length), note: '選拔相關' },
    ];
  }
  if (activeTabId === 'chemistry') {
    return [
      { label: '羈絆線', value: String(chemistry.summary.bondCount), note: '正向關係' },
      { label: '競合線', value: String(chemistry.summary.competitiveCount), note: '競爭關係與性格推導' },
      { label: '後台風險', value: String(Math.round(num(chemistry.lineupAssessment.backstageRisk, 0))), note: '本單排陣' },
    ];
  }
  if (activeTabId === 'finance') {
    return [
      { label: '現金', value: formatUiCurrency('zh-HK', gameState?.global?.funds), note: '可動用現金' },
      { label: '逾期待結算', value: String(overdueFinanceCount), note: '需優先清理' },
      { label: '待結算數', value: String(arrayLength(gameState?.finance?.pending)), note: '尚未入帳' },
    ];
  }
  if (activeTabId === 'records') {
    return [
      { label: '單曲', value: String(recordsHall.singleCount), note: '歷代單曲紀錄' },
      { label: '中心位', value: String(recordsHall.uniqueCenterCount), note: '登上王座的人數' },
      { label: '總銷量', value: formatCompactCount(recordsHall.totalSingleSales), note: recordsHall.bestSingle?.title || '等待第一張單曲' },
    ];
  }
  if (activeTabId === 'achievements') {
    return [
      { label: '已達成', value: `${achievements.unlockedCount} / ${achievements.totalCount}`, note: `完成度 ${achievements.completionPercent}%` },
      { label: '點數', value: String(achievements.totalPoints), note: '收藏點數' },
      { label: '最新分類', value: resolveTopAchievementCategory(achievements), note: '目前最有進度' },
    ];
  }
  if (activeTabId === 'medical') {
    return [
      { label: '紅線成員', value: String(medical.criticalCount), note: '優先救火' },
      { label: '傷病中', value: String(medical.injuredCount), note: '需要醫療處置' },
      { label: '休養中', value: String(medical.hiatusCount), note: '暫停外務' },
    ];
  }
  if (activeTabId === 'staff') {
    return [
      { label: '月薪金', value: formatUiCurrency('zh-HK', staff.monthlyPayroll), note: '每週薪金 x 4' },
      { label: '超支', value: formatUiCurrency('zh-HK', staff.overBudgetAmount), note: '0 代表仍在預算內' },
      { label: '缺口', value: String(arrayLength(staff.criticalGaps)), note: '訓練 / 品牌 / 醫療' },
    ];
  }
  if (activeTabId === 'contracts') {
    return [
      { label: '急件', value: String(contracts.urgentCount), note: '爆紅 / 臨期續約' },
      { label: '臨期', value: String(contracts.expiringCount), note: '8 週內或已過期' },
      { label: '底薪', value: formatUiCurrency('zh-HK', contracts.totalMonthlyBaseWage), note: '成員合約' },
    ];
  }
  if (activeTabId === 'facilities') {
    return [
      { label: '基建等級', value: `${facilities.totalLevel} / ${facilities.maxLevelTotal}`, note: `${facilities.maxedCount} 項滿級` },
      { label: '訓練加成', value: `x${facilities.trainingExpMultiplier}`, note: '排練室永久加成' },
      { label: '倉儲成本', value: `x${facilities.warehouseStorageCostMultiplier}`, note: '滯銷周邊維持成本' },
    ];
  }
  if (activeTabId === 'recruit') {
    return [
      { label: '候選原石', value: String(recruit.marketCount), note: '新人候選池' },
      { label: '畢業風險', value: String(recruit.riskCount), note: '忠誠度 / 畢業意向' },
      { label: '永久信任扣減', value: `-${recruit.permanentFanTrustPenalty}`, note: '榨取畢業累積代價' },
    ];
  }
  if (activeTabId === 'members') {
    return [
      { label: '成員總數', value: String(arrayLength(gameState?.members?.allIds)), note: '當前名單' },
      { label: '焦點中心位', value: clean(currentProject?.lineup?.centerId) || '未定', note: '單曲中心位' },
      { label: '待訓練成員', value: String(countMembersWithTraining(gameState)), note: '已排訓練' },
    ];
  }

  return [
    { label: '本週待辦', value: String(blockers.length), note: '未完成事項' },
    { label: '待處理工作', value: String(pendingJobs.length), note: '工作壓力' },
    { label: '即將公演', value: String(upcomingLives.length), note: '舞台壓力' },
  ];
}

function buildCozyAssetSlots(activeGroup = NAV_GROUPS[0], activeTabId = DEFAULT_TAB) {
  const groupId = clean(activeGroup?.id) || 'control';
  const tabId = clean(activeTabId) || DEFAULT_TAB;
  const slotsByGroup = {
    control: [
      { kind: '場景', title: '製作人室', note: '週報與收件箱背景', assetId: 'BG-OFFICE-MEETING-01', expression: 'idle_normal' },
      { kind: '成員', title: '對話表情', note: '感謝訊息與近況', assetId: 'CHAR-CHIBI-BASE-01', expression: 'idle_happy' },
      { kind: '動效', title: '慢漂背景', note: '低噪聲圓點動效', assetId: 'MOTION-COZY-DOTS-01', expression: 'idle_normal' },
    ],
    intel: [
      { kind: '場景', title: '研判白板', note: '媒體與飯圈觀察', assetId: 'I-NEWS-FLASH-01', expression: 'idle_uneasy' },
      { kind: '成員', title: '焦點表情', note: '中心位洞察反應', assetId: 'CHAR-CHIBI-BASE-01', expression: 'react_proud' },
      { kind: '圖表', title: '小型圖表', note: '派系與留存視覺', assetId: 'I-NEWSPAPER-01', expression: 'idle_normal' },
    ],
    weekly: [
      { kind: '場景', title: '劇場 / 練習室', note: '公演與訓練背景', assetId: tabId === 'training' ? 'BG-TRAINING-STUDIO-01' : 'BG-THEATER-STAGE-01', expression: 'idle_normal' },
      { kind: '成員', title: '疲勞表情', note: '回復與上陣訊息', assetId: 'CHAR-CHIBI-BASE-01', expression: 'idle_tired' },
      { kind: '動效', title: '排程豆豆', note: '行程壓力提示', assetId: 'MOTION-SCHEDULE-BEANS-01', expression: 'idle_uneasy' },
    ],
    release: [
      { kind: '場景', title: '單曲主視覺', note: '企劃會議看板', assetId: 'KV-SINGLE-01', expression: 'react_proud' },
      { kind: '商品', title: '周邊樣品', note: '小店貨架位置', assetId: 'GOODS-PHOTOSET-01', expression: 'idle_happy' },
      { kind: '動效', title: '發售氣泡', note: '話題與錢包壓力', assetId: 'MOTION-RELEASE-BUZZ-01', expression: 'react_nervous' },
    ],
    office: [
      { kind: '場景', title: '會議室', note: '合約與基建背景', assetId: 'BG-OFFICE-MEETING-01', expression: 'idle_normal' },
      { kind: '成員', title: '談判表情', note: '續約與畢業反應', assetId: 'CHAR-CHIBI-BASE-01', expression: 'react_nervous' },
      { kind: '圖表', title: '財務豆豆', note: '現金流與固定成本', assetId: 'I-ONLINE-SHOP-01', expression: 'idle_uneasy' },
    ],
    archive: [
      { kind: '收藏', title: '獎章卡面', note: '成就收藏圖示', assetId: 'I-ACHIEVEMENT-CARD-01', expression: 'react_proud' },
      { kind: '成員', title: '一覽表情', note: '人物檔案立繪', assetId: 'CHAR-CHIBI-BASE-01', expression: 'idle_normal' },
      { kind: '動效', title: '收藏閃光', note: '柔和完成動效', assetId: 'MOTION-ACHIEVEMENT-SOFT-01', expression: 'react_happy' },
    ],
  };

  return {
    label: `${clean(activeGroup?.label) || '事務所'}視覺提示`,
    items: slotsByGroup[groupId] || slotsByGroup.control,
  };
}

function buildTopActions(gameState, blockers = []) {
  const inbox = Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox : [];
  const pendingJobs = Array.isArray(gameState?.schedules?.pendingJobs) ? gameState.schedules.pendingJobs : [];
  const upcomingLives = Array.isArray(gameState?.schedules?.upcomingLives) ? gameState.schedules.upcomingLives : [];
  const producer = normalizeProducerProfile(gameState?.producer);
  const medical = resolveMedicalOverview(gameState);
  const staff = resolveStaffOverview(gameState);
  const contracts = resolveContractNegotiationOverview(gameState);
  const chemistry = resolveChemistryMatrixOverview(gameState);
  const facilities = resolveFacilitiesManagerOverview(gameState);
  const recruit = resolveRecruitGraduationOverview(gameState);
  const fanbase = resolveFanbaseAnalyticsOverview(gameState);
  const promotion = resolvePromotionRoomOverview(gameState);
  const blockerTabs = new Set((Array.isArray(blockers) ? blockers : []).map((item) => clean(item?.tab)));
  const actions = [];

  if (producer.setup.completed !== true) {
    actions.push({
      id: 'producer-setup',
      label: '完成製作人建檔',
      note: '先確認背景與六維點數，之後先好正式開局。',
      tab: 'producer',
      tone: 'secondary',
      emphasis: true,
      focus: { tab: 'producer' },
    });
  }

  const urgentInbox = inbox.find((entry) => entry?.metadata?.readOnly !== true && num(entry?.priority, 0) >= 68);
  if (urgentInbox) {
    const subtypeLabel = formatScheduleSubtypeLabel(urgentInbox?.subtype);
    actions.push({
      id: 'urgent-inbox',
      label: `處理${subtypeLabel}邀請`,
      note: `${clean(urgentInbox.title) || subtypeLabel} 仍未處理，請先決定接受、拒絕、封存或略過。`,
      tab: 'inbox',
      tone: 'secondary',
      emphasis: true,
      focus: { tab: 'inbox', selectedId: clean(urgentInbox.id) },
    });
  }

  const latestReport = inbox.find((entry) => entry?.metadata?.readOnly === true || clean(entry?.kind) === 'report');
  if (!urgentInbox && latestReport) {
    actions.push({
      id: 'latest-trend-report',
      label: '查看最新風向報告',
      note: `${clean(latestReport.title) || '最新報告'} 已送達，先看清楚當前媒體與社群風向。`,
      tab: 'trend',
      tone: blockerTabs.has('trend') ? 'primary' : 'secondary',
      emphasis: blockerTabs.has('trend'),
      focus: { tab: 'trend' },
    });
  }

  const fanbaseRisk = fanbase.churnRiskSegments?.[0] ?? null;
  const shouldShowFanbaseRisk =
    fanbaseRisk &&
    (
      num(fanbase.pressure?.trustDamage, 0) >= 12 ||
      num(fanbase.pressure?.extractionPressure, 0) >= 55 ||
      (clean(fanbaseRisk.riskTone) === 'danger' && num(fanbaseRisk.movementScore, 0) <= -10)
    );
  if (shouldShowFanbaseRisk) {
    actions.push({
      id: 'fanbase-churn-risk',
      label: '檢查飯圈流失',
      note: `${clean(fanbaseRisk.label) || '主要飯圈'} 已有流失警訊；先查看古參 / 新規比例與成員留存，再調宣傳節奏。`,
      tab: 'fanbase',
      tone: 'secondary',
      emphasis: true,
      focus: { tab: 'fanbase', selectedSegment: clean(fanbaseRisk.key), sortMode: 'risk' },
    });
  }

  const pitchCandidate = promotion.recommendations?.find?.((item) => item.affordable && num(item.chance, 0) >= 68) ?? null;
  if (pitchCandidate) {
    actions.push({
      id: 'promotion-room-pitch',
      label: '主動提案通告',
      note: `${clean(pitchCandidate.memberName)} 去 ${clean(pitchCandidate.targetLabel)} 的成功率約 ${Math.round(num(pitchCandidate.chance, 0))}%，可以用營業部主動出擊。`,
      tab: 'promotion',
      tone: 'secondary',
      emphasis: false,
      focus: {
        tab: 'promotion',
        selectedMemberId: clean(pitchCandidate.memberId),
        targetKey: clean(pitchCandidate.targetKey),
        tierKey: clean(pitchCandidate.tierKey),
      },
    });
  }

  const wCenterRisk = chemistry.lineupAssessment?.wCenterRisk ?? null;
  if (wCenterRisk?.severity >= 58) {
    const names = Array.isArray(wCenterRisk.memberNames) && wCenterRisk.memberNames.length
      ? wCenterRisk.memberNames.join(' x ')
      : '目前雙中心';
    actions.push({
      id: 'chemistry-w-center-risk',
      label: '檢查雙中心競合',
      note: `${names} 有競合火花，會加話題性但亦會推高後台風險與士氣扣減。`,
      tab: 'chemistry',
      tone: 'secondary',
      emphasis: wCenterRisk.severity >= 78,
      focus: { tab: 'chemistry', selectedMemberId: clean(wCenterRisk.memberIds?.[0]), filter: 'risks' },
    });
  }

  const problematicLive = upcomingLives.find((entry) => isProblematicScheduleEntry(entry));
  if (problematicLive) {
    const subtypeLabel = formatScheduleSubtypeLabel(problematicLive?.subtype);
    actions.push({
      id: 'live-fix',
      label: `修正${subtypeLabel}編成`,
      note: `${clean(problematicLive.title) || subtypeLabel} 的演出名單仍有衝突或缺口，請直接回去重排。`,
      tab: 'live',
      tone: 'secondary',
      emphasis: true,
      focus: { tab: 'live', selectedEventId: clean(problematicLive.id) },
    });
  } else if (upcomingLives[0]) {
    const nextLive = upcomingLives[0];
    const subtypeLabel = formatScheduleSubtypeLabel(nextLive?.subtype);
    actions.push({
      id: 'live-review',
      label: `查看${subtypeLabel}排人`,
      note: `${clean(nextLive.title) || subtypeLabel} 已在行程表上，先檢查上陣成員與場次細節。`,
      tab: 'live',
      tone: blockerTabs.has('live') ? 'primary' : 'secondary',
      emphasis: blockerTabs.has('live'),
      focus: { tab: 'live', selectedEventId: clean(nextLive.id) },
    });
  }

  const problematicJob = pendingJobs.find((entry) => isProblematicScheduleEntry(entry));
  if (problematicJob) {
    const subtypeLabel = formatScheduleSubtypeLabel(problematicJob?.subtype);
    actions.push({
      id: 'job-fix',
      label: `修正${subtypeLabel}工作`,
      note: `${clean(problematicJob.title) || subtypeLabel} 仍未達可執行狀態，請先確認上陣成員與衝突。`,
      tab: 'jobs',
      tone: 'secondary',
      emphasis: true,
      focus: { tab: 'jobs', selectedKey: clean(problematicJob.id) },
    });
  } else if (pendingJobs[0]) {
    const nextJob = pendingJobs[0];
    const subtypeLabel = formatScheduleSubtypeLabel(nextJob?.subtype);
    actions.push({
      id: 'job-review',
      label: `處理${subtypeLabel}工作`,
      note: `${clean(nextJob.title) || subtypeLabel} 已排入本週，請先進去確認執行細節。`,
      tab: 'jobs',
      tone: blockerTabs.has('jobs') ? 'primary' : 'secondary',
      emphasis: blockerTabs.has('jobs'),
      focus: { tab: 'jobs', selectedKey: clean(nextJob.id) },
    });
  }

  if (medical.criticalCount > 0 || medical.untreatedRedlineCount > 0) {
    const untreated = Math.max(medical.untreatedRedlineCount, medical.criticalCount);
    actions.push({
      id: 'medical-stabilize',
      label: '先穩住紅線成員',
      note: `目前有 ${untreated} 位高風險成員仍未穩住，請先安排治療、休養或回復計畫。`,
      tab: 'medical',
      tone: blockerTabs.has('medical') ? 'primary' : 'secondary',
      emphasis: true,
      focus: { tab: 'medical' },
    });
  }

  const criticalGraduation = recruit.riskMembers?.find?.((member) => member.riskTone === 'critical') ?? null;
  if (criticalGraduation) {
    actions.push({
      id: 'recruit-graduation-critical',
      label: '處理畢業風險',
      note: `${clean(criticalGraduation.name)} 已進入高畢業風險，請先勸留或決定畢業方式。`,
      tab: 'recruit',
      tone: blockerTabs.has('recruit') ? 'primary' : 'secondary',
      emphasis: true,
      focus: { tab: 'recruit', selectedMemberId: clean(criticalGraduation.id) },
    });
  }

  const urgentContract = contracts.candidates?.find?.((member) => member.isUrgent) ?? null;
  if (urgentContract) {
    actions.push({
      id: 'contract-renewal',
      label: '處理續約要求',
      note: `${clean(urgentContract.name)} 合約已進入 ${formatContractStatusLabel(urgentContract.contractStatus)}；可用底薪、中心位承諾或抽成比例談判。`,
      tab: 'contracts',
      tone: 'secondary',
      emphasis: true,
      focus: { tab: 'contracts', selectedMemberId: clean(urgentContract.id) },
    });
  }

  if (staff.overBudgetAmount > 0) {
    actions.push({
      id: 'staff-budget-fix',
      label: '整理職員預算',
      note: `職員月薪已超支 ${formatUiCurrency('zh-HK', staff.overBudgetAmount)}，請先回營運部整理人手。`,
      tab: 'staff',
      tone: 'secondary',
      emphasis: true,
      focus: { tab: 'staff' },
    });
  } else if (arrayLength(staff.criticalGaps) > 0) {
    const gap = clean(staff.criticalGaps[0]);
    actions.push({
      id: 'staff-gap-fill',
      label: '補職員核心位',
      note: `${formatDepartmentGapLabel(gap)} 仍然沒有核心職員，相關營運加成會偏弱。`,
      tab: 'staff',
      tone: blockerTabs.has('staff') ? 'primary' : 'secondary',
      emphasis: blockerTabs.has('staff'),
      focus: { tab: 'staff', filter: gap },
    });
  }

  const facilityCandidate = facilities.nextRecommended ?? null;
  const hasSurplusCash = num(gameState?.global?.funds, 0) >= Math.max(30000000, num(facilityCandidate?.nextCost, 0) * 3);
  if (facilityCandidate && facilityCandidate.affordable && hasSurplusCash) {
    actions.push({
      id: 'facilities-capital-sink',
      label: '投資設施基建',
      note: `現金充裕，可以升級${clean(facilityCandidate.label)}，把資金轉成${clean(facilityCandidate.nextEffect?.label)}。`,
      tab: 'facilities',
      tone: 'secondary',
      emphasis: false,
      focus: { tab: 'facilities', facilityKey: clean(facilityCandidate.key) },
    });
  }

  const financeOverdue = num(gameState?.finance?.summary?.overdueCount, 0);
  if (financeOverdue > 0) {
    actions.push({
      id: 'finance-overdue',
      label: '清理財務待結算',
      note: `目前有 ${financeOverdue} 筆逾期待結算項。`,
      tab: 'finance',
      tone: 'secondary',
      emphasis: true,
      focus: { tab: 'finance', streamFilter: 'all' },
    });
  }

  const singleProject = gameState?.singles?.currentProject;
  if (singleProject && singleProject?.handshakePlan?.configured !== true && num(singleProject?.handshakeIntensity, 0) >= HIGH_INTENSITY_HANDSHAKE_THRESHOLD) {
    actions.push({
      id: 'selection-handshake',
      label: '補握手後勤方案',
      note: '高強度握手已排入單曲，但後勤仍未配置。',
      tab: 'selection',
      tone: 'secondary',
      emphasis: true,
      focus: { tab: 'selection' },
    });
  }

  if (!singleProject) {
    actions.push({
      id: 'selection-kickoff',
      label: '確認本週單曲企劃',
    note: '目前未有正在推進中的單曲，適合先回單曲工作室排定方向。',
      tab: 'selection',
      tone: blockerTabs.has('selection') ? 'primary' : 'secondary',
      emphasis: blockerTabs.has('selection'),
      focus: { tab: 'selection' },
    });
  }

  if (!actions.length) {
    actions.push({
      id: 'default-selection',
      label: '檢查本週主線節奏',
      note: '目前沒有急件，適合先檢查單曲、公演與收件箱下一步節奏。',
      tab: 'selection',
      tone: 'secondary',
      emphasis: false,
      focus: { tab: 'selection' },
    });
  }

  return uniqueBy(actions, (item) => item.id).slice(0, 3);
}

function buildSelectionSeedFromState(gameState) {
  const project = gameState?.singles?.currentProject;
  if (project?.lineup) {
    return {
      title: project.title,
      selectedMemberIds: [...(project.lineup.senbatsuIds ?? [])],
      centerId: clean(project.lineup.centerId),
      frontRowSize: arrayLength(project.lineup.frontIds) || 4,
      handshakeIntensity: clampInt(project.handshakeIntensity, 0, 100, 48),
      handshakePlan: project.handshakePlan ?? null,
      handshakeConfigured: Boolean(project.handshakePlan?.configured),
    };
  }

  const latest = Array.isArray(gameState?.records?.singleHistory) && gameState.records.singleHistory.length
    ? gameState.records.singleHistory[gameState.records.singleHistory.length - 1]
    : null;

  if (latest?.senbatsuIds?.length) {
    return {
      title: latest.title,
      selectedMemberIds: [...latest.senbatsuIds],
      centerId: clean(latest.centerId),
      frontRowSize: arrayLength(latest.frontIds) || 4,
    };
  }

  return null;
}

function resolveMedicalOverview(gameState) {
  if (!gameState) {
    return {
      criticalCount: 0,
      injuredCount: 0,
      hiatusCount: 0,
      untreatedRedlineCount: 0,
    };
  }
  return buildMedicalCenterOverview(gameState);
}

function resolveStaffOverview(gameState) {
  if (!gameState) {
    return {
      monthlyPayroll: 0,
      overBudgetAmount: 0,
      criticalGaps: [],
    };
  }
  return buildStaffManagementOverview(gameState);
}

function resolveContractNegotiationOverview(gameState) {
  if (!gameState) {
    return {
      urgentCount: 0,
      expiringCount: 0,
      totalMonthlyBaseWage: 0,
      candidates: [],
    };
  }
  return buildContractNegotiationOverview(gameState);
}

function resolveChemistryMatrixOverview(gameState) {
  if (!gameState) {
    return {
      summary: {
        bondCount: 0,
        competitiveCount: 0,
      },
      lineupAssessment: {
        backstageRisk: 0,
        wCenterRisk: null,
      },
    };
  }
  return buildChemistryMatrixSnapshot(gameState);
}

function resolveFacilitiesManagerOverview(gameState) {
  if (!gameState) {
    return {
      totalLevel: 0,
      maxLevelTotal: 0,
      maxedCount: 0,
      trainingExpMultiplier: 1,
      injuryMitigation: 0,
      warehouseStorageCostMultiplier: 1,
      nextRecommended: null,
    };
  }
  return buildFacilitiesManagerOverview(gameState);
}

function resolveRecruitGraduationOverview(gameState) {
  if (!gameState) {
    return {
      marketCount: 0,
      riskCount: 0,
      criticalRiskCount: 0,
      permanentFanTrustPenalty: 0,
      riskMembers: [],
    };
  }
  return buildRecruitGraduationOverview(gameState);
}

function resolveFanbaseAnalyticsOverview(gameState) {
  if (!gameState) {
    return {
      totalFans: 0,
      veteranShare: 0,
      newFansShare: 0,
      moodLabel: '飯圈穩定',
      churnRiskSegments: [],
      pressure: {
        extractionPressure: 0,
        trustDamage: 0,
      },
    };
  }
  return buildFanbaseAnalyticsSnapshot(gameState);
}

function resolvePromotionRoomOverview(gameState) {
  if (!gameState) {
    return {
      producerPr: 0,
      budgetSpentThisWeek: 0,
      successCount: 0,
      failureCount: 0,
      recommendations: [],
    };
  }
  return buildPromotionRoomOverview(gameState);
}

function resolveRecordsHallOverview(gameState) {
  if (!gameState) {
    return {
      singleCount: 0,
      uniqueCenterCount: 0,
      legendCount: 0,
      awardCount: 0,
      totalSingleSales: 0,
      bestSingle: null,
    };
  }
  return buildRecordsHallSnapshot(gameState);
}

function resolveTopAchievementCategory(snapshot = {}) {
  const categories = Array.isArray(snapshot.categories) ? snapshot.categories : [];
  const achievements = Array.isArray(snapshot.achievements) ? snapshot.achievements : [];
  const ranked = categories
    .map((category) => {
      const scoped = achievements.filter((entry) => entry.category === category.key);
      const unlocked = scoped.filter((entry) => entry.unlocked).length;
      const progress = scoped.reduce((sum, entry) => sum + num(entry.progress, 0), 0);
      return {
        label: category.label,
        score: unlocked * 10 + progress,
      };
    })
    .sort((left, right) => right.score - left.score);
  return ranked[0]?.label || '等待第一個故事';
}

function countWeeklyCalendarEntries(gameState) {
  const referenceDate = clean(gameState?.meta?.date);
  if (!referenceDate) return 0;
  const endDate = addDaysToDateKey(referenceDate, 6);
  const calendar = Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [];
  return calendar.filter((entry) =>
    clean(entry?.dateKey) >= referenceDate &&
    clean(entry?.dateKey) <= endDate &&
    clean(entry?.status) !== 'completed' &&
    clean(entry?.status) !== 'cancelled'
  ).length;
}

function countWeeklyBlockedEntries(gameState) {
  const referenceDate = clean(gameState?.meta?.date);
  if (!referenceDate) return 0;
  const endDate = addDaysToDateKey(referenceDate, 6);
  const calendar = Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [];
  return calendar.filter((entry) =>
    clean(entry?.dateKey) >= referenceDate &&
    clean(entry?.dateKey) <= endDate &&
    clean(entry?.status) !== 'completed' &&
    clean(entry?.status) !== 'cancelled' &&
    (
      ['partial', 'blocked', 'conflicted', 'unmatched'].includes(clean(entry?.resolutionStatus)) ||
      arrayLength(entry?.blockedMemberIds) > 0 ||
      arrayLength(entry?.conflictedMemberIds) > 0
    )
  ).length;
}

function addDaysToDateKey(dateKey, days) {
  if (!dateKey) return '';
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Math.round(num(days, 0)));
  return date.toISOString().slice(0, 10);
}

function installLocalizer(state) {
  const MutationObserverRef = state.root?.ownerDocument?.defaultView?.MutationObserver;
  if (!MutationObserverRef || state.localizerObserver) return;
  state.localizerObserver = new MutationObserverRef(() => {
    localizeUiTree(state.root, state.locale);
  });
  state.localizerObserver.observe(state.root, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}

function buildSelectionSeedFromQueuedPayload(payload = {}) {
  return {
    title: clean(payload.title),
    selectedMemberIds: [...(payload.senbatsuIds ?? payload.selectedMemberIds ?? [])],
    centerId: clean(payload.centerId),
    frontRowSize: arrayLength(payload.frontIds) || 4,
    handshakeIntensity: clampInt(payload.handshakeIntensity, 0, 100, 48),
    handshakePlan: payload.handshakePlan ?? payload.handshakeOps ?? null,
    handshakeConfigured: Boolean(payload.handshakePlan?.configured || payload.handshakeConfigured),
  };
}

function synchronizeWeeklyReadiness(state) {
  const gameState = state?.gameState;
  if (!gameState) return;
  ensureUiLocale(gameState, state.locale);
  ensureScheduleState(gameState);
  ensureStoryModeState(gameState);
  ensureWeeklyTheaterSchedule(gameState, {
    referenceDate: gameState?.meta?.date,
  });
  rebuildScheduleIndexes(gameState, {
    referenceDate: gameState?.meta?.date,
  });
}

function collectAdvanceBlockers(gameState) {
  if (!gameState) return [];
  const blockers = [];
  const producer = normalizeProducerProfile(gameState?.producer);
  const upcomingLives = Array.isArray(gameState?.schedules?.upcomingLives) ? gameState.schedules.upcomingLives : [];
  const pendingJobs = Array.isArray(gameState?.schedules?.pendingJobs) ? gameState.schedules.pendingJobs : [];
  const inbox = Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox : [];
  const currentProject = gameState?.singles?.currentProject ?? null;
  const overdueFinanceCount = num(gameState?.finance?.summary?.overdueCount, 0);
  const medical = buildMedicalCenterOverview(gameState);
  const staff = buildStaffManagementOverview(gameState);
  const contracts = buildContractNegotiationOverview(gameState);
  const recruit = buildRecruitGraduationOverview(gameState);

  if (producer.setup.completed !== true) {
    blockers.push({
      id: 'producer-setup',
      tab: 'producer',
      shortLabel: '未完成製作人建檔',
      message: '開局背景與六維點數尚未確認，請先完成製作人建檔，之後再正式推進週期。',
    });
  }

  const theaterCount = upcomingLives.filter((entry) => clean(entry?.subtype) === 'theater' && clean(entry?.status) !== 'completed').length;
  if (theaterCount < STORY_MODE_WEEKLY_THEATER_TARGET) {
    blockers.push({
      id: 'theater-readiness',
      tab: 'live',
      shortLabel: '劇場公演未補足',
      message: `本週劇場公演只有 ${theaterCount} 場，未達工作人員自動排好的 ${STORY_MODE_WEEKLY_THEATER_TARGET} 場基準。請先回到公演板確認排程。`,
    });
  }

  const liveIssueCount = upcomingLives.filter((entry) =>
    ['partial', 'blocked', 'conflicted'].includes(clean(entry?.resolutionStatus)) ||
    arrayLength(entry?.blockedMemberIds) > 0 ||
    arrayLength(entry?.conflictedMemberIds) > 0
  ).length;
  if (liveIssueCount > 0) {
    blockers.push({
      id: 'live-resolution',
      tab: 'live',
      shortLabel: '公演編成待修正',
      message: `有 ${liveIssueCount} 場公演仍存在受阻或互相衝突的編成，請先在公演板重排人選。`,
    });
  }

  const jobIssueCount = pendingJobs.filter((entry) =>
    ['partial', 'blocked', 'conflicted'].includes(clean(entry?.resolutionStatus)) ||
    arrayLength(entry?.blockedMemberIds) > 0 ||
    arrayLength(entry?.conflictedMemberIds) > 0
  ).length;
  if (jobIssueCount > 0) {
    blockers.push({
      id: 'job-resolution',
      tab: 'jobs',
      shortLabel: '工作編成待修正',
      message: `有 ${jobIssueCount} 件工作仍存在排人衝突或受阻成員，請先回到工作執行台修正編成。`,
    });
  }

  const urgentInboxCount = inbox.filter((entry) => {
    if (entry?.metadata?.readOnly === true) return false;
    return num(entry?.priority, 0) >= 68;
  }).length;
  if (urgentInboxCount > 0) {
    blockers.push({
      id: 'urgent-inbox',
      tab: 'inbox',
      shortLabel: '急件未回覆',
      message: `收件箱仍有 ${urgentInboxCount} 封高優先邀請或急件未處理，請先回到收件箱決定接受、拒絕、封存或略過。`,
    });
  }

  if (medical.untreatedRedlineCount > 0) {
    blockers.push({
      id: 'medical-redline',
      tab: 'medical',
      shortLabel: '紅線成員未穩住',
      message: `醫療調度台仍有 ${medical.untreatedRedlineCount} 位紅線成員未安排休養或回復計畫。請先穩住傷病與疲勞，再推進下一週。`,
    });
  }

  if (staff.overBudgetAmount > 0) {
    blockers.push({
      id: 'staff-overbudget',
      tab: 'staff',
      shortLabel: '職員預算超支',
      message: `目前職員月薪已超支 ${formatUiCurrency('zh-HK', staff.overBudgetAmount)}。請先回營運部調整人手或放慢升級節奏。`,
    });
  } else if (arrayLength(staff.criticalGaps) > 0) {
    blockers.push({
      id: 'staff-core-gap',
      tab: 'staff',
      shortLabel: '核心職員未補足',
      message: `目前仍缺 ${staff.criticalGaps.map(formatDepartmentGapLabel).join(' / ')} 核心職員，相關加成會偏弱。`,
    });
  }

  if (contracts.urgentCount > 0) {
    blockers.push({
      id: 'contract-renewal',
      tab: 'contracts',
      shortLabel: '續約談判待處理',
      message: `合約相談桌有 ${contracts.urgentCount} 位成員進入爆紅或臨期續約狀態。請先處理底薪、中心位承諾或抽成談判。`,
    });
  }

  if (recruit.criticalRiskCount > 0) {
    blockers.push({
      id: 'recruit-graduation-critical',
      tab: 'recruit',
      shortLabel: '畢業風險待處理',
      message: `甄選與畢業大廳有 ${recruit.criticalRiskCount} 位成員進入高畢業風險。請先勸留或批准畢業。`,
    });
  }

  const handshakeNeedsConfig =
    currentProject &&
    num(currentProject?.handshakeIntensity, 0) >= HIGH_INTENSITY_HANDSHAKE_THRESHOLD &&
    currentProject?.handshakePlan?.configured !== true;
  if (handshakeNeedsConfig) {
    blockers.push({
      id: 'handshake-config',
      tab: 'selection',
      shortLabel: '握手後勤未配置',
      message: `目前單曲的握手強度已達 ${HIGH_INTENSITY_HANDSHAKE_THRESHOLD} 以上，但握手後勤仍未配置。請先回到單曲工作室補上後勤方案。`,
    });
  }

  if (overdueFinanceCount > 0) {
    blockers.push({
      id: 'finance-overdue',
      tab: 'finance',
      shortLabel: '財務待結算已逾期',
      message: `目前有 ${overdueFinanceCount} 筆財務待結算項已逾期。請先回到財務桌確認現金流與待結算狀態。`,
    });
  }

  return blockers;
}

function formatDepartmentGapLabel(department) {
  switch (clean(department)) {
    case 'training': return 'Training';
    case 'branding': return 'Brand / Goods';
    case 'medical': return '醫療';
    case 'operations': return '營運';
    default: return '職員';
  }
}

function formatContractStatusLabel(status) {
  switch (clean(status)) {
    case 'expired': return '已到期';
    case 'expiring': return '臨期';
    case 'hot-demand': return '爆紅加價';
    case 'stable': return '穩定';
    default: return '需要檢查';
  }
}

function buildInitialSlotCount(state) {
  const payload = state.selectionPayload ?? buildSelectionSeedFromState(state.gameState);
  const memberCount = arrayLength(payload?.selectedMemberIds);
  return Math.max(16, memberCount || 16);
}

function resolveFocusMember(state) {
  const explicitId = clean(
    state.focusMemberId ||
      state.selectionPayload?.centerId ||
      state.selectionLineup?.centerId ||
      state.gameState?.singles?.currentProject?.lineup?.centerId
  );
  if (explicitId) {
    const member = getMember(state.gameState, explicitId);
    if (member) return member;
  }

  const draftIds = state.selectionPayload?.selectedMemberIds ?? state.selectionLineup?.senbatsuIds ?? [];
  for (const memberId of draftIds) {
    const member = getMember(state.gameState, memberId);
    if (member) return member;
  }

  return listMembers(state.gameState)[0] ?? null;
}

function recordInviteDecision(gameState, entry, decision) {
  ensureScheduleState(gameState);
  const ledger = gameState.schedules.inviteLedger;
  const targetId = clean(entry?.id);
  let record = null;

  for (let index = ledger.length - 1; index >= 0; index -= 1) {
    if (clean(ledger[index]?.id) === targetId) {
      record = ledger[index];
      break;
    }
  }

  if (!record) {
    record = {
      id: targetId,
      tick: Math.max(0, Math.round(num(gameState?.meta?.tick, 0))),
      date: clean(gameState?.meta?.date),
      source: clean(entry?.source),
      subtype: clean(entry?.subtype),
      title: clean(entry?.title),
    };
    ledger.push(record);
  }

  record.decision = decision;
  record.decidedAtTick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  record.decidedAtDate = clean(gameState?.meta?.date);
}

function recordInboxDisposition(gameState, entry, action) {
  if (!gameState?.records) gameState.records = {};
  if (!Array.isArray(gameState.records.inboxArchive)) gameState.records.inboxArchive = [];
  if (!Array.isArray(gameState.records.inboxDismissed)) gameState.records.inboxDismissed = [];

  const targetId = clean(entry?.id);
  [gameState.records.inboxArchive, gameState.records.inboxDismissed].forEach((list) => {
    for (let index = list.length - 1; index >= 0; index -= 1) {
      if (clean(list[index]?.id) === targetId) {
        list.splice(index, 1);
      }
    }
  });

  const target = action === 'archived' ? gameState.records.inboxArchive : gameState.records.inboxDismissed;
  target.push({
    id: targetId,
    action,
    handledTick: Math.max(0, Math.round(num(gameState?.meta?.tick, 0))),
    handledDateKey: clean(gameState?.meta?.date),
    originDateKey: clean(entry?.dateKey || entry?.originDateKey),
    title: clean(entry?.title),
    source: clean(entry?.source),
    kind: clean(entry?.kind),
    subtype: clean(entry?.subtype),
    venue: clean(entry?.venue),
    fee: num(entry?.fee, 0),
    cast: Array.isArray(entry?.cast) ? [...entry.cast] : [],
    notes: Array.isArray(entry?.notes) ? [...entry.notes] : [],
    readOnly: entry?.readOnly === true,
    reportType: clean(entry?.reportType),
    channelLabel: clean(entry?.channelLabel),
    sentiment: clean(entry?.sentiment),
    sourceEventTitle: clean(entry?.sourceEventTitle || entry?.metadata?.sourceEventTitle),
    impactLabels: Array.isArray(entry?.impactLabels) ? [...entry.impactLabels] : [],
    offerSummary: clean(entry?.offerSummary),
    offerBullets: Array.isArray(entry?.offerBullets) ? [...entry.offerBullets] : [],
    editorialAsk: clean(entry?.editorialAsk),
    audienceHook: clean(entry?.audienceHook),
    timingNote: clean(entry?.timingNote),
    riskNote: clean(entry?.riskNote),
    deadlineLabel: clean(entry?.deadlineLabel),
    decisionHint: clean(entry?.decisionHint),
    networkLabel: clean(entry?.networkLabel),
    sourceTags: Array.isArray(entry?.sourceTags) ? [...entry.sourceTags] : [],
    sourceTagPrimary: clean(entry?.sourceTagPrimary),
    currentTrendLabel: clean(entry?.currentTrendLabel),
    forecastTrendLabel: clean(entry?.forecastTrendLabel),
    recommendedQuadrants: Array.isArray(entry?.recommendedQuadrants) ? [...entry.recommendedQuadrants] : [],
    recommendedMembers: Array.isArray(entry?.recommendedMembers) ? [...entry.recommendedMembers] : [],
    confidence: num(entry?.confidence, 0),
    metadata: clonePlain(entry?.metadata ?? {}),
  });

  if (target.length > 160) {
    target.splice(0, target.length - 160);
  }
}

function resolveInitialTab(initialTab, gameState) {
  const explicit = resolveTab(initialTab);
  if (clean(initialTab)) return explicit;
  const producer = normalizeProducerProfile(gameState?.producer);
  return producer.setup.completed === true ? explicit : 'producer';
}

function findTabConfig(tabId) {
  const target = clean(tabId) || DEFAULT_TAB;
  return TABS.find((tab) => tab.id === target) ?? TABS.find((tab) => tab.id === DEFAULT_TAB) ?? TABS[0];
}

function resolveNavGroupByTab(tabId) {
  const target = clean(tabId) || DEFAULT_TAB;
  return NAV_GROUPS.find((group) => group.tabs.includes(target)) ?? NAV_GROUPS[0];
}

function isProblematicScheduleEntry(entry = {}) {
  const resolution = clean(entry?.resolutionStatus);
  return ['partial', 'blocked', 'conflicted'].includes(resolution) ||
    arrayLength(entry?.blockedMemberIds) > 0 ||
    arrayLength(entry?.conflictedMemberIds) > 0;
}

function countBlockedEntries(entries = []) {
  return (Array.isArray(entries) ? entries : []).filter((entry) => isProblematicScheduleEntry(entry)).length;
}

function countUrgentInbox(entries = []) {
  return (Array.isArray(entries) ? entries : []).filter((entry) => entry?.metadata?.readOnly !== true && num(entry?.priority, 0) >= 68).length;
}

function resolveTopSubtype(entries = []) {
  const counts = new Map();
  (Array.isArray(entries) ? entries : []).forEach((entry) => {
    const subtype = clean(entry?.subtype) || 'generic';
    counts.set(subtype, (counts.get(subtype) ?? 0) + 1);
  });
  const top = [...counts.entries()].sort((left, right) => right[1] - left[1])[0];
  return formatScheduleSubtypeLabel(top ? top[0] : 'generic');
}

function formatScheduleSubtypeLabel(value) {
  const normalized = clean(value).toLowerCase();
  if (normalized === 'tvvariety') return '電視綜藝';
  if (normalized === 'tvtravel') return '旅番外景';
  if (normalized === 'radio') return '電台通告';
  if (normalized === 'magazine') return '雜誌拍攝';
  if (normalized === 'brand') return '品牌合作';
  if (normalized === 'sports') return '運動合作';
  if (normalized === 'stream') return '自家節目';
  if (normalized === 'shortvideo') return '短影片';
  if (normalized === 'theater') return '劇場公演';
  if (normalized === 'handshake') return '握手會後勤';
  if (normalized === 'live') return '舞台公演';
  if (normalized === 'job') return '工作';
  if (normalized === 'generic') return '工作';
  return clean(value) || '項目';
}

function countMembersWithTraining(gameState) {
  return listMembers(gameState).filter((member) => arrayLength(member?.queues?.scheduledTraining) > 0).length;
}

function countWeeklyRehearsalTasks(gameState) {
  const referenceDate = clean(gameState?.meta?.date);
  if (!referenceDate) return 0;
  const endDate = addDaysToDateKey(referenceDate, 6);
  const staffTasks = Array.isArray(gameState?.schedules?.staffTasks) ? gameState.schedules.staffTasks : [];
  return staffTasks.filter((task) => {
    if (task?.active === false) return false;
    const taskType = clean(task?.taskType || task?.metadata?.taskType);
    if (taskType !== 'rehearsal' && clean(task?.role) !== 'rehearsal') return false;
    const dateKey = clean(task?.dateKey || task?.plannedDate || task?.metadata?.linkedEntryDateKey);
    return !dateKey || (dateKey >= referenceDate && dateKey <= endDate);
  }).length;
}

function countHighFatigueMembers(gameState) {
  return listMembers(gameState).filter((member) =>
    num(member?.status?.hiddenFatigue, 0) >= 60 ||
    num(member?.status?.stamina, 100) <= 35 ||
    num(member?.status?.injuryDays, 0) > 0
  ).length;
}

function formatCompactCount(value) {
  return new Intl.NumberFormat('zh-HK', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Math.max(0, Math.round(num(value, 0))));
}

function uniqueBy(values = [], keyFn = (value) => value) {
  const seen = new Set();
  return (Array.isArray(values) ? values : []).filter((value) => {
    const key = keyFn(value);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function renderShellAssetSlots(assetSlots = {}) {
  const items = Array.isArray(assetSlots.items) ? assetSlots.items : [];
  if (!items.length) return '';

  return '';
}

function renderShellIcon(key) {
  return SHELL_ICONS[clean(key)] || SHELL_ICONS.folder;
}

function tabColorClass(tabId) {
  return TAB_COLOR_CLASS[clean(tabId)] || 'c-green';
}

function renderNoticeBadge(tone = 'neutral') {
  const icon = clean(tone) === 'alert' ? SHELL_ICONS.notice : SHELL_ICONS.done;
  return `<span class="phrase3-shell__notice-badge" aria-hidden="true">${icon}</span>`;
}

function renderMetric(label, value) {
  return `<div class="phrase3-shell__metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function destroyChild(state) {
  if (state.childController && typeof state.childController.destroy === 'function') {
    state.childController.destroy();
  }
  state.childController = null;
}

function resolveTab(value) {
  const target = clean(value) || DEFAULT_TAB;
  if (TABS.some((tab) => tab.id === target)) return target;
  const group = NAV_GROUPS.find((item) => item.id === target);
  return group?.primaryTab || DEFAULT_TAB;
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

function uniqueStrings(values = []) {
  return [...new Set((Array.isArray(values) ? values : [values]).map((value) => clean(value)).filter(Boolean))];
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
  APP_SHELL_VERSION,
  ensureAppShellStyles,
  createAppShell,
};
