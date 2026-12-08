import {songEditor,applySongPart} from './songEditor.js';
import {followCard,editFollow} from './pairFollow.js';
import {sharedCastJournal,sharedCastReport} from './sharedCastJournal.js';
import {followPlanner,addFollowTask,followWeekCard} from './followPlanner.js';
import {journalScenePairs} from '../../engine/weeklySketchSequels.js';
import {journalEnsembleStories} from '../../engine/ensembleStories.js';
import {notebookReplies,notebookJournal} from '../../engine/peerNotebook.js';
import {quarterCard,quarterEditor,quarterJournal} from './quarterShow.js';
import {debutCard, debutEditor, debutJournal, debutReport} from './mcDebut.js';
import {draftLastSlot, lastSlotActiveFields, lastSlotCard, lastSlotDraftFields, lastSlotEpisode, lastSlotJournal, lastSlotPair, lastSlotReport} from './lastSlot.js';
import {lastSlotScenes} from './lastSlotStory.js';
import {bindCareerPicker, careerJournalEntry, renderCareerReview} from './careerReview.js';
import {calculateCareerCrisis} from '../../engine/conflictEngine.js';
import {openEpisode} from './weeklyEpisode.js';
import {openDomeReview} from './domeReview.js';
import {domeOpening, domeBrief, domeJournal} from './domeStory.js';
import {resolveStoryArt} from './storyArtwork.js';
import {openWeekPlayback} from './weekPlayback.js';
import { GOODS_SAMPLES } from '../../engine/fullWeekGoods.js';
import { eveningBill } from '../../engine/theaterProgram.js';
import { createStageProps, sceneImage } from './stageProps.js';
import { isEntryActive, SCHEDULE_KIND } from '../../resolver/scheduleResolver.js';
import { isCrisisInboxEntry } from '../../engine/crisisEngine.js';
import { SCAN_PROFILE } from '../../engine/recruitGraduationEngine.js';
import { careerLogs } from '../../engine/seniorCareer.js';
import { voiceReplyOptions } from '../../engine/voiceReplies.js';
import { ACHIEVEMENT_DEFINITIONS } from '../../engine/achievementEngine.js';
import { getRosterFmRating } from '../../data/memberAttributeModel.js';
const APP_V2_VERSION = '0.2.0';
const STYLE_ID = 'akbp-v2-styles';
const BODY_CLASS = 'akbp-v2-mounted';
const INTRO_DURATION_MS = 2400;

const ICONS = Object.freeze({
  hq: icon('<path d="M4 9.5 12 3l8 6.5V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/><path d="M9 21v-7h6v7"/>'),
  members: icon('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="3"/><path d="M5.5 18c.7-2.1 2-3.2 3.5-3.2s2.8 1.1 3.5 3.2M15 9h3M15 13h3"/>'),
  business: icon('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M8 12h8M12 9v6"/>'),
  growth: icon('<path d="M12 3 4 9v11a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9Z"/><path d="M8 21v-7h8v7M9 10c0-2 1.2-3.5 3-4 1.8.5 3 2 3 4-2.2.2-3.2 1-3 3-.2-2-1.1-2.8-3-3Z"/>'),
  calendar: icon('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M8 14h3M14 14h2M8 17h2"/>'),
  bell: icon('<path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>'),
  wallet: icon('<path d="M4 6h14a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12"/><path d="M15 11h6v5h-6a2.5 2.5 0 0 1 0-5Z"/>'),
  leaf: icon('<path d="M19 4C12 4 6 7 5 13c-.6 3.4 1.7 6 5 6 6 0 9-7 9-15Z"/><path d="M5 21c2-5 5-8 10-11"/>'),
  spark: icon('<path d="m12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5ZM19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7Z"/>'),
  arrow: icon('<path d="M5 12h14M14 7l5 5-5 5"/>'),
  back: icon('<path d="M19 12H5M10 7l-5 5 5 5"/>'),
  check: icon('<path d="m5 12 4 4L19 6"/>'),
  play: icon('<path d="m8 5 11 7-11 7Z"/>'),
  phone: icon('<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 5h4M11 18h2"/>'),
  record: icon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>'),
  shirt: icon('<path d="m8 4-5 4 3 4 2-1v9h8v-9l2 1 3-4-5-4c-.7 1.2-2 2-4 2s-3.3-.8-4-2Z"/>'),
  people: icon('<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.5-4 2.3-6 5.5-6s5 2 5.5 6M16 7.5a2.5 2.5 0 0 1 0 5M16 14c2.8.2 4.3 1.8 4.5 5"/>'),
  building: icon('<path d="M4 21V6l8-3 8 3v15M8 8h2M14 8h2M8 12h2M14 12h2M9 21v-5h6v5"/>'),
  coin: icon('<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v5c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 11v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5"/>'),
});

const PLAYSTYLES = Object.freeze([
  {
    id: 'talent',
    icon: '🌱',
    label: '同行派',
    description: '先照顧成員狀態。',
  },
  {
    id: 'stage',
    icon: '🎤',
    label: '舞台派',
    description: '先把每次演出做好。',
  },
  {
    id: 'storyteller',
    icon: '🗺️',
    label: '企劃派',
    description: '用故事打開新機會。',
  },
]);

const OPENING_DIALOGUE = Object.freeze([
  {
    speaker: '營運顧問',
    avatar: '📝',
    text: '劇場每日都會亮燈，但今後要走邊條路，由你決定。',
    cue: cue('opening-office', 'staff-guide', 'neutral', ['phone']),
  },
  {
    speaker: '總監督',
    avatar: '🎀',
    text: '大家有期待，亦會有不安。先聽清楚，再落決定。',
    cue: cue('opening-theater', 'captain', 'worried', []),
  },
  {
    speaker: '成員代表',
    avatar: '🌟',
    text: '請唔好只睇結果，也看看我們走到舞台前的每一步。',
    cue: cue('opening-backstage', 'member-guide', 'hopeful', ['towel']),
  },
  {
    speaker: '營運顧問',
    avatar: '🔑',
    text: '辦公室準備好喇。先告訴我們，你想點樣帶領團隊。',
    cue: cue('opening-office', 'staff-guide', 'pleased', ['keycard']),
  },
]);

const SECTION_REGISTRY = Object.freeze([
  {
    id: 'hq',
    label: '營運總部',
    shortLabel: '總部',
    icon: ICONS.hq,
    tone: 'mint',
    tabs: [
      { id: 'briefing', label: '本週簡報', icon: ICONS.calendar },
      { id: 'pulse', label: '營運脈搏', icon: ICONS.spark },
    ],
  },
  {
    id: 'members',
    label: '成員名冊',
    shortLabel: '成員',
    icon: ICONS.members,
    tone: 'pink',
    tabs: [
      { id: 'roster', label: '全員', icon: ICONS.people },
      { id: 'focus', label: '焦點成員', icon: ICONS.spark },
    ],
  },
  {
    id: 'business',
    label: '作品商務',
    shortLabel: '作品',
    icon: ICONS.business,
    tone: 'blue',
    tabs: [
      { id: 'single', label: '宣傳企劃', icon: ICONS.phone },
      { id: 'promotion', label: '外部通告', icon: ICONS.record },
      { id: 'goods', label: '周邊開發', icon: ICONS.shirt },
    ],
  },
  {
    id: 'growth',
    label: '設施培育',
    shortLabel: '培育',
    icon: ICONS.growth,
    tone: 'gold',
    tabs: [
      { id: 'facilities', label: '設施', icon: ICONS.building },
      { id: 'staff', label: '職員', icon: ICONS.people },
      { id: 'finance', label: '財務', icon: ICONS.coin },
    ],
  },
]);

const FALLBACK_ACTIVITIES = Object.freeze([
  { id: 'theater_show', label: '劇場公演', description: '穩定累積默契。', meta: '低風險' },
  { id: 'media_pitch', label: '媒體提案', description: '爭取新觀眾。', meta: '曝光機會' },
  { id: 'training_day', label: '集中培訓', description: '整理基本功。', meta: '成長優先' },
]);

const FALLBACK_SUPPORTS = Object.freeze([
  { id: 'check_in', label: '一對一傾談', description: '先理解成員需要。', icon: '💬' },
  { id: 'mentor', label: '前輩陪同', description: '安排可靠支援。', icon: '🤝' },
  { id: 'recovery', label: '恢復時段', description: '預留休息空間。', icon: '☕' },
]);

const MANAGEMENT_TARGETS = {
  live: '[data-v2-live-date]', single: '[data-v2-single-title]', promotion: '[data-v2-content]', goods: '[data-v2-goods-plan]',
  facilities: '[data-v2-facility]', staff: '[data-v2-coach]', training: '[data-v2-plan-field="headlineActivityId"]',
};
const LOCATION_SOUNDS = {
  live: 'stage-call', single: 'photo-flick', goods: 'foil-open', promotion: 'studio-slate',
  staff: 'pass-beep', facilities: 'acrylic-tap', training: 'practice-count', finance: 'newsprint',
  briefing: 'newsprint', roster: 'photo-flick', journal: 'pencil-check', pulse: 'message-buzz',
};

const BUSINESS_TAB_PROJECT = Object.freeze({
  single: 'promotion',
  promotion: 'job',
  goods: 'goods',
});

const FALLBACK_BUSINESS_PROJECTS = Object.freeze([
  { id: 'promotion', label: '作品宣傳', description: '為新作品打開話題。', meta: '曝光', icon: '💿' },
  { id: 'job', label: '外部通告', description: '把合適成員送到新舞台。', meta: '合作', icon: '📺' },
  { id: 'goods', label: '周邊企劃', description: '把支持變成可收藏的回憶。', meta: '商品', icon: '👕' },
]);

const FALLBACK_BUSINESS_DIRECTIONS = Object.freeze({
  promotion: [
    { id: 'story', label: '故事先行', description: '先讓觀眾認識作品背後的心意。', icon: '📰' },
    { id: 'visual', label: '視覺主打', description: '以鮮明畫面建立第一印象。', icon: '📸' },
    { id: 'fan', label: '飯圈共創', description: '讓支持者參與擴散話題。', icon: '📱' },
  ],
  job: [
    { id: 'safe', label: '穩陣亮相', description: '選擇熟悉而可靠的工作。', icon: '🎙️' },
    { id: 'challenge', label: '跨界挑戰', description: '用新類型工作打開可能。', icon: '✨' },
    { id: 'team', label: '團隊出動', description: '用成員之間的互動留下印象。', icon: '🤝' },
  ],
  goods: [
    { id: 'daily', label: '日常陪伴', description: '設計每天都可以使用的款式。', icon: '👜' },
    { id: 'collectible', label: '收藏限定', description: '集中做好一件有紀念價值的商品。', icon: '🎁' },
    { id: 'event', label: '現場應援', description: '讓劇場與活動更有一體感。', icon: '🧣' },
  ],
});

export function ensureAppV2Styles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./appV2.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

/**
 * Mount the isolated V2 presentation layer.
 *
 * UI mutations stay inside target. Game mutations are delegated to facade.
 */
export function createAppV2({
  target,
  runtime,
  facade,
  businessFacade = null,
  sceneDirector = null,
  members = [],
  fullWeek = false,
  careerMode = null,
  fullWeekUrl = '',
  restoredResult = null,
  recoveredSave = false,
} = {}) {
  if (!target?.ownerDocument || typeof target.replaceChildren !== 'function') {
    throw new TypeError('createAppV2 requires a DOM target.');
  }
  if (!facade || typeof facade !== 'object') {
    throw new TypeError('createAppV2 requires a facade.');
  }

  const documentRef = target.ownerDocument;
  const domeMode = careerMode === 'hardcore';
  const openingDialogue = domeMode ? domeOpening(cue) : OPENING_DIALOGUE;
  ensureAppV2Styles(documentRef);
  documentRef.body?.classList.add(BODY_CLASS);

  const root = documentRef.createElement('div');
  root.className = 'akbp-v2';
  root.dataset.appV2 = APP_V2_VERSION;
  root.innerHTML = `
    <div class="v2-scene-host" data-v2-scene-host aria-hidden="true"></div>
    <div class="v2-view-host" data-v2-view-host></div>
    <div class="v2-announcer" data-v2-announcer aria-live="polite" aria-atomic="true"></div>
  `;
  target.replaceChildren(root);

  const viewHost = root.querySelector('[data-v2-view-host]');
  const sceneHost = root.querySelector('[data-v2-scene-host]');
  const announcer = root.querySelector('[data-v2-announcer]');
  const normalizedMembers = normalizeMembers(members, runtime);
  const stageProps = createStageProps();
  const fullWeekHref = safeNavigationUrl(fullWeekUrl, documentRef.baseURI);
  const sections = fullWeek
    ? SECTION_REGISTRY.map(section => {
      if (section.id === 'hq') return { ...section, tabs: [...section.tabs, { id: 'journal', label: '製作人手帳', icon: ICONS.record }] };
      if (section.id === 'members') return { ...section, tabs: [...section.tabs, { id: 'hall', label: '名人堂', icon: ICONS.record }] };
      if (section.id === 'business') return { ...section, tabs: [{id:'live', label:'劇場公演', icon:ICONS.spark}, ...section.tabs.map(tab => tab.id === 'single' ? { ...tab, label: '單曲企劃' } : tab)] };
      if (section.id === 'growth') return { ...section, tabs: [{id:'training', label:'訓練場', icon:ICONS.growth}, ...section.tabs] };
      return section;
    })
    : SECTION_REGISTRY;
  let mountedSceneHost = null;

  const state = {
    farewellBeat: 0,
    journalReviewOpen: false,
    showFinalReport: false,
    disposed: false,
    mode: 'loading',
    openingStep: 'intro',
    dialogueIndex: 0,
    disclaimerAccepted: false,
    producerName: readProducerName(runtime),
    playstyle: '',
    tutorial: true,
    setupBusy: false,
    setupError: '',
    activeSection: 'hq',
    activeTabs: Object.fromEntries(sections.map((section) => [section.id, section.tabs[0].id])),
    briefingStatus: 'idle',
    briefing: null,
    briefingError: '',
    flowPhase: 'briefing',
    planStage: 1,
    plan: {
      headlineActivityId: '',
      focusMemberId: '',
      supportActionId: '',
      startGoods: false,
      content: '', contentLead: '', focus: 'technical', coachChoice: '', facilityKey: '', scan: '', signId: '', gradAction: '', gradId: '',
      liveDate: '', liveCast: [], liveSize: 16, singleTitle: '', singleCast: [], singleCenter: '', crisisChoices: {}, careId: '', career: '', pressure: '',
    },
    preview: null,
    result: null,
    recoveredSave,
    actionError: '',
    requestSerial: 0,
    businessStatus: 'idle',
    businessBoard: null,
    businessPhase: 'board',
    businessStage: 1,
    businessPlan: {
      project: BUSINESS_TAB_PROJECT.single,
      memberId: '',
      direction: '',
    },
    businessPreview: null,
    businessResult: null,
    businessError: '',
    introTimer: null,
    lastCueKey: '',
  };

  const onClick = (event) => {
    const control = event.target.closest?.('[data-v2-action]');
    if (!control || !root.contains(control) || control.disabled) return;
    const sound = control.dataset.sfx ?? ({ 'resolve-week': 'pass-beep', 'preview-plan': 'pencil-check', 'open-pulse': 'message-buzz', 'fill-cast': 'photo-flick', 'reuse-single-roster': 'newsprint' })[control.dataset.v2Action];
    stageProps.play(sound);
    handleAction(control.dataset.v2Action, control);
  };
  const onInput = (event) => {
    if (event.target.matches?.('[data-setlist]')) {state.plan.setlist=event.target.value;refreshSongs();}
    if (event.target.matches?.('input[data-quarter]')) (state.plan.quarter??={})[event.target.dataset.quarter]=event.target.value;
    if (event.target.matches?.('[data-roster-search]')) {
      const query = searchName(event.target.value);
      let count = 0;
      for (const tile of root.querySelectorAll('[data-roster-key]')) {
        tile.hidden = !searchName(tile.dataset.rosterKey).includes(query);
        if (!tile.hidden) count++;
      }
      root.querySelector('[data-roster-count]').textContent = count ? `顯示 ${count} 位成員` : '搵唔到相符成員。';
    }
    if (event.target.matches?.('[data-member-search]')) {
      const picker = event.target.closest('[data-member-picker]');
      const query = searchName(event.target.value);
      let matches = 0;
      for (const button of picker.querySelectorAll('[data-member-id]')) {
        button.hidden = !searchName(button.dataset.memberName + button.dataset.memberId).includes(query);
        if (!button.hidden) matches++;
      }
      picker.querySelector('[data-no-members]').hidden = matches > 0;
      picker.querySelector('.v2-cast-options').scrollTop = 0;
    }
    if (event.target.matches?.('[data-v2-single-title]')) state.plan.singleTitle = event.target.value;
    if (event.target.matches?.('[data-v2-producer-name]')) {
      state.producerName = event.target.value;
      const count = root.querySelector('[data-v2-name-count]');
      if (count) count.textContent = `${Array.from(state.producerName).length}/20`;
    }
  };
  const onChange = (event) => {
    if (event.target.matches('select[data-quarter]')) {
      const key=event.target.dataset.quarter;
      if (key==='action') state.plan.quarter={action:event.target.value};
      else (state.plan.quarter??={})[key]=event.target.value;
      if (key==='action') {render();const panel=root.querySelector('[data-quarter-editor]');panel.open=true;panel.querySelector('select').focus();}
      return;
    }
    if (event.target.matches('[data-last-slot-field]')) {
      const key = event.target.dataset.lastSlotField;
      (state.plan.lastSlot ??= {})[key] = event.target.value;
      if (!state.briefing.lastSlot.story) {
        const {junior, incumbent} = lastSlotPair(state.briefing, state.plan);
        state.plan.lastSlot.juniorId = junior?.id;
        state.plan.lastSlot.incumbentId = incumbent?.id;
        refreshLastSlotDraft();
        root.querySelector(`[data-last-slot-field="${key}"]`)?.focus({preventScroll:true});
      }
      return;
    }
    if (event.target.matches('[data-debut-field]')) {
      const key = event.target.dataset.debutField;
      if (key === 'action') {
        state.plan.mcDebut = {action:event.target.value};
        if (event.target.value === 'switch') state.plan.mcDebut.mentor = state.briefing.mcDebut.goal.mentorId;
        if (event.target.value === 'practice') {
          state.plan.focusMemberId = state.briefing.mcDebut.goal.juniorId;
          state.plan.focus = 'social';
        }
        render();
        const field = root.querySelector('[data-debut-field="action"]');
        field.closest('details').open = true;
        field.focus();
      } else {
        (state.plan.mcDebut ??= {})[key] = event.target.value;
      }
      return;
    }
    if (event.target.matches('[data-advanced-choice]')) {
      chooseAdvanced(event.target,event.target.value);
      return;
    }
    if (event.target.matches('[data-offer]')) {
      const choices = state.plan.offerChoices ??= {};
      if (event.target.value) choices[event.target.dataset.offer] = event.target.value;
      else delete choices[event.target.dataset.offer];
      return;
    }
    if (event.target.matches?.('[data-song-choice]')) {refreshSongs(event.target.value);root.querySelector('[data-song-choice]')?.focus();return;}
    if (event.target.matches?.('[data-follow-task]')) {
      state.followTask=event.target.value;
      root.querySelector('[data-follow-planner]').outerHTML=followPlanner(readRuntimeState(runtime).records.pairFollow,state.briefing,state.plan,state.followTask,escapeHtml);
      root.querySelector('[data-follow-task]').focus();
      return;
    }
    if (event.target.matches?.('[data-v2-live-date]')) stageProps.play('pencil-check');
    if (event.target.matches?.('[data-v2-plan-field="headlineActivityId"]')) stageProps.play('practice-count');
    if (event.target.matches?.('[data-v2-plan-field]')) {
      const key = event.target.dataset.v2PlanField;
      state.plan[key] = event.target.value;
      if (key==='supportActionId') {
        const dates=root.querySelector('[data-rest-day-editor]');
        if (dates) dates.hidden=!['rest','full-rest'].includes(event.target.value);
      }
      if (key === 'voiceReply') {
        const option = voiceReplyOptions(readRuntimeState(runtime)).find(o => o.token === state.plan.voiceReply);
        if (option && option.key !== 'ceiling') {
          state.plan.focusMemberId = option.id;
          state.plan.contentLead = '';
          if (option.key === 'variety') state.plan.content = 'YouTube';
          if (option.focus) state.plan.focus = option.focus;
        }
        render();
        const field = root.querySelector('[data-v2-plan-field="voiceReply"]');
        for (let parent = field?.closest('details'); parent; parent = parent.parentElement.closest('details')) parent.open = true;
        field?.focus();
        return;
      }
      if (['mentorId','senior'].includes(key)) {
        state.plan.juniorId = '';
        render();
        const field = root.querySelector(`[data-v2-plan-field="${key}"]`);
        if (field) {
          for (let parent = field.closest('details'); parent; parent = parent.parentElement.closest('details')) parent.open = true;
          field.focus();
        }
        return;
      }
      syncPlanRequirements();
      return;
    }
    if (event.target.matches?.('[data-v2-disclaimer]')) {
      state.disclaimerAccepted = event.target.checked;
      render();
      return;
    }
    if (event.target.matches?.('[data-v2-member-select]')) {
      choosePlanValue('focusMemberId', event.target.value, 3);
      return;
    }
    if (event.target.matches?.('[data-v2-crisis]')) {
      const id = event.target.dataset.v2Crisis;
      if (event.target.value) state.plan.crisisChoices[id] = event.target.value;
      else delete state.plan.crisisChoices[id];
      return;
    }
    if (event.target.matches?.('[data-live-size]')) {
      state.plan.liveSize = Number(event.target.value);
      state.plan.liveCast = state.plan.liveCast.slice(0, state.plan.liveSize);
      root.querySelector('[data-live-picker]').innerHTML = livePicker();
      syncNewPickers();
      return;
    }
    if (event.target.matches?.('[data-v2-live-date]')) {
      const prior = state.plan.liveDate;
      state.plan.liveDate = event.target.value;
      if (!prior && !state.plan.liveCast.length) state.plan.liveSize = state.briefing.weekProgram.find(slot => slot.date === state.plan.liveDate)?.size ?? 16;
      const unavailable = unavailableLiveMembers();
      const removed = state.plan.liveCast.filter(id => unavailable.includes(id));
      if (removed.length) state.plan.liveCast = state.plan.liveCast.filter(id => !unavailable.includes(id));
      root.querySelector('[data-live-picker]').innerHTML = livePicker(removed);
      syncNewPickers();
      return;
    }
    if (event.target.matches?.('[data-v2-graduation]')) {
      state.plan.gradAction = event.target.value;
      return;
    }
    if (event.target.matches?.('[data-v2-coach]')) {
      state.plan.coachChoice = event.target.value;
      const fees = root.querySelector('[data-coach-fees]');
      if (fees) fees.textContent = coachFees(state.briefing);
      return;
    }
    if (event.target.matches?.('[data-v2-training-focus]')) {
      state.plan.focus = event.target.value;
      return;
    }
    if (event.target.matches?.('[data-v2-facility]')) {
      state.plan.facilityKey = event.target.value;
      return;
    }
    if (event.target.matches?.('[data-v2-scan]')) {
      state.plan.scan = event.target.value;
      return;
    }
    if (event.target.matches?.('[data-v2-content]')) {
      state.plan.content = event.target.value;
      if (!state.plan.content) state.plan.contentLead = '';
      root.querySelector('[data-v2-casting]').innerHTML = contentCasting();
      syncNewPickers();
      return;
    }
    if (event.target.matches?.('[data-v2-goods-plan]')) {
      state.plan.startGoods = event.target.checked;
      return;
    }
    if (event.target.matches?.('[data-v2-business-member-select]')) {
      chooseBusinessValue('memberId', event.target.value, 3);
    }
  };

  const showReplayPhoto = event => {
    if (event.target.matches?.('img[data-replay-photo]')) event.target.classList.add('is-loaded');
  };
  root.addEventListener('load', showReplayPhoto, true);
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  syncSceneMount();
  render();
  boot();

  const destroy = () => {
    if (state.disposed) return;
    state.disposed = true;
    state.requestSerial += 1;
    clearTimeout(state.introTimer);
    root.removeEventListener('load', showReplayPhoto, true);
    root.removeEventListener('click', onClick);
    root.removeEventListener('input', onInput);
    root.removeEventListener('change', onChange);
    try {
      sceneDirector?.dispose?.();
    } catch {
      // Scene cleanup must not block UI cleanup.
    }
    root.remove();
    if (!documentRef.querySelector('.akbp-v2')) {
      documentRef.body?.classList.remove(BODY_CLASS);
    }
  };

  return Object.freeze({
    version: APP_V2_VERSION,
    root,
    getState() {
      return {
        mode: state.mode,
        openingStep: state.openingStep,
        activeSection: state.activeSection,
        activeTab: state.activeTabs[state.activeSection],
        flowPhase: state.flowPhase,
        plan: { ...state.plan },
        businessPhase: state.businessPhase,
        businessPlan: { ...state.businessPlan },
      };
    },
    update() {
      if (!state.disposed) render();
    },
    navigate(sectionId, tabId) {
      navigate(sectionId, tabId);
    },
    restartOpening() {
      if (state.disposed) return;
      state.mode = 'opening';
      state.openingStep = 'intro';
      state.dialogueIndex = 0;
      state.disclaimerAccepted = false;
      scheduleIntro();
      render();
    },
    dispose: destroy,
    destroy,
  });

  async function boot() {
    let ready = false;
    try {
      ready = typeof facade.isProducerReady === 'function'
        ? await facade.isProducerReady()
        : isProducerReadyFromRuntime(runtime);
    } catch {
      ready = isProducerReadyFromRuntime(runtime);
    }
    if (state.disposed) return;
    if (ready) {
      enterShell(false, restoredResult);
    } else {
      state.mode = 'opening';
      state.openingStep = 'intro';
      scheduleIntro();
      render();
    }
  }

  function scheduleIntro() {
    clearTimeout(state.introTimer);
    state.introTimer = setTimeout(() => {
      if (state.disposed || state.mode !== 'opening' || state.openingStep !== 'intro') return;
      state.openingStep = 'logo';
      render();
    }, INTRO_DURATION_MS);
  }

  function render() {
    if (state.disposed) return;
    root.dataset.mode = state.mode;
    if (state.mode === 'loading') {
      viewHost.innerHTML = renderLoading('準備辦公室…');
      syncSceneMount();
      showSceneCue(cue('loading', 'staff-guide', 'neutral', []));
      return;
    }
    if (state.mode === 'opening') {
      viewHost.innerHTML = renderOpening();
      syncSceneMount();
      syncOpeningCue();
      return;
    }
    const review = fullWeek && state.activeSection === 'hq' ? facade.getCareerReview?.() : null;
    viewHost.innerHTML = renderShell(review);
    const panel = viewHost.querySelector('[data-career-review]');
    if (panel) bindCareerPicker(panel, review, async id => {
      const saved = await facade.chooseCareerWork(id);
      if (!panel.isConnected && !state.disposed) render();
      return saved;
    }, escapeHtml);
    initAdvanced();
    syncNewPickers();
    syncSceneMount();
    syncShellCue();
  }

  function renderOpening() {
    const progress = ['logo', 'disclaimer', 'dialogue', 'setup', 'tutorial'];
    const activeIndex = Math.max(0, progress.indexOf(state.openingStep));
    return `
      <main class="v2-opening v2-opening-${escapeHtml(state.openingStep)}">
        ${state.openingStep === 'intro'
          ? '<button type="button" class="v2-quiet-button v2-opening-skip" data-v2-action="skip-intro">略過片頭</button>'
          : ''}
        <div class="v2-opening-progress" aria-label="開場進度">
          ${progress.map((step, index) => `<span class="${index <= activeIndex ? 'is-on' : ''}" aria-hidden="true"></span>`).join('')}
        </div>
        <div class="v2-opening-frame">
          ${renderOpeningScene()}
        </div>
      </main>
    `;
  }

  function renderOpeningScene() {
    if (state.openingStep === 'intro') {
      return `
        <section class="v2-cinematic" aria-label="序幕">
          <span class="v2-cinematic-kicker">${domeMode ? '劇情模式 · 東京巨蛋' : '一個新的營運週期'}</span>
          <p>${domeMode ? '由呢間劇場出發。<br>你有 52 週，帶佢哋踏上東京巨蛋。' : '燈光亮起之前，<br>每個選擇都會留下故事。'}</p>
        </section>
      `;
    }

    if (state.openingStep === 'logo') {
      return `
        <section class="v2-logo-scene">
          <div class="v2-logo-mark" aria-hidden="true">${ICONS.leaf}</div>
          <p class="v2-kicker">Welcome to the office</p>
          <h1>AKB Producer</h1>
          <p class="v2-logo-sub">${domeMode ? '劇情模式 · 從劇場到東京巨蛋' : 'Another Theater, Another Future.'}</p>
          <button type="button" class="v2-primary-button" data-v2-action="open-disclaimer">
            ${careerMode === 'hardcore' ? '開始 52 週東京巨蛋挑戰' : careerMode === 'casual' ? '開始 156 週休閒任期' : '開始'} ${ICONS.arrow}
          </button>
          ${renderCareerSwitch()}
          ${renderFullWeekLink()}
        </section>
      `;
    }

    if (state.openingStep === 'disclaimer') {
      return `
        <section class="v2-paper v2-disclaimer-sheet">
          <span class="v2-paper-icon" aria-hidden="true">✦</span>
          <p class="v2-kicker">開始之前</p>
          <h1>這是一個架空故事</h1>
          <p class="v2-lead">數值、事件與角色反應只屬遊戲創作，並不代表任何真實人物。</p>
          <details class="v2-details">
            <summary>查看完整說明</summary>
            <p>本作為非官方、非商業的偶像營運模擬。所有能力、性格、事件及結果均為虛構推演。</p>
          </details>
          <label class="v2-checkline">
            <input type="checkbox" data-v2-disclaimer ${state.disclaimerAccepted ? 'checked' : ''}>
            <span aria-hidden="true">${ICONS.check}</span>
            <strong>我明白</strong>
          </label>
          <button type="button" class="v2-primary-button" data-v2-action="accept-disclaimer" ${state.disclaimerAccepted ? '' : 'disabled'}>
            進入辦公室 ${ICONS.arrow}
          </button>
        </section>
      `;
    }

    if (state.openingStep === 'dialogue') {
      const line = openingDialogue[state.dialogueIndex] ?? openingDialogue[0];
      return `
        <section class="v2-dialogue-scene">
          <div class="v2-avatar" aria-hidden="true">${escapeHtml(line.avatar)}</div>
          <div class="v2-speech">
            <span class="v2-speaker">${escapeHtml(line.speaker)}</span>
            <p>${escapeHtml(line.text)}</p>
            <div class="v2-dialogue-footer">
              <span>${state.dialogueIndex + 1} / ${openingDialogue.length}</span>
              <button type="button" class="v2-primary-button" data-v2-action="next-dialogue">
                ${state.dialogueIndex === openingDialogue.length - 1 ? '建立檔案' : '繼續'} ${ICONS.arrow}
              </button>
            </div>
          </div>
        </section>
      `;
    }

    if (state.openingStep === 'setup') {
      const nameLength = Array.from(state.producerName).length;
      return `
        <section class="v2-paper v2-setup-sheet">
          <p class="v2-kicker">製作人建檔</p>
          <h1>你想點樣帶隊？</h1>
          <label class="v2-field">
            <span>製作人名稱</span>
            <span class="v2-input-wrap">
              <input type="text" maxlength="20" autocomplete="nickname" data-v2-producer-name value="${escapeAttribute(state.producerName)}" placeholder="輸入名稱">
              <small data-v2-name-count>${nameLength}/20</small>
            </span>
          </label>
          <fieldset class="v2-playstyle-fieldset">
            <legend>帶隊風格</legend>
            <div class="v2-playstyle-grid">
              ${PLAYSTYLES.map((style) => `
                <button type="button" class="v2-playstyle ${state.playstyle === style.id ? 'is-selected' : ''}" data-v2-action="choose-playstyle" data-value="${escapeAttribute(style.id)}" aria-pressed="${state.playstyle === style.id}">
                  <span aria-hidden="true">${style.icon}</span>
                  <strong>${escapeHtml(style.label)}</strong>
                  <small>${escapeHtml(style.description)}</small>
                </button>
              `).join('')}
            </div>
          </fieldset>
          ${state.setupError ? renderInlineError(state.setupError) : ''}
          <button type="button" class="v2-primary-button" data-v2-action="submit-setup" ${state.setupBusy || !state.producerName.trim() || !state.playstyle ? 'disabled' : ''}>
            ${state.setupBusy ? '<span class="v2-spinner" aria-hidden="true"></span> 儲存中…' : `完成建檔 ${ICONS.arrow}`}
          </button>
        </section>
      `;
    }

    return `
      <section class="v2-paper v2-tutorial-sheet">
        <div class="v2-paper-icon" aria-hidden="true">🗂️</div>
        <p class="v2-kicker">最後一步</p>
        <h1>要唔要一起行第一週？</h1>
        <p class="v2-lead">只會帶你完成一個決定。</p>
        <div class="v2-tutorial-actions">
          <button type="button" class="v2-secondary-button" data-v2-action="enter-shell-free">自己探索</button>
          <button type="button" class="v2-primary-button" data-v2-action="enter-shell-tutorial">跟住我 ${ICONS.arrow}</button>
        </div>
      </section>
    `;
  }

  function renderShell(review) {
    const section = sections.find(item => item.id === state.activeSection) ?? sections[0];
    const activeTab = state.activeTabs[section.id];
    const hud = readHud(runtime);
    const crises = fullWeek ? (readRuntimeState(runtime).schedules?.inbox ?? []).filter(isCrisisInboxEntry).length + (readRuntimeState(runtime).records.workOffers ?? []).filter(o => o.dateKey >= readRuntimeState(runtime).meta.date).length : 0;
    return `
      <main class="v2-shell" data-tone="${escapeAttribute(section.tone)}">
        <aside class="v2-sidebar" aria-label="主要導覽">
          <div class="v2-brand">
            <span class="v2-brand-mark" aria-hidden="true">${ICONS.leaf}</span>
            <span><strong>AKB Producer</strong><small>${escapeHtml(hud.producerName || 'Producer')}</small></span>
          </div>
          <nav class="v2-main-nav">
            ${sections.map((item) => `
              <button type="button" class="v2-nav-button ${item.id === section.id ? 'is-active' : ''}" data-v2-action="navigate-section" data-section="${escapeAttribute(item.id)}" aria-current="${item.id === section.id ? 'page' : 'false'}">
                ${item.icon}
                <span>${escapeHtml(item.label)}</span>
                <small>${escapeHtml(item.shortLabel)}</small>
              </button>
            `).join('')}
          </nav>
          <div class="v2-wallet">
            <span>${ICONS.wallet} 營運資金</span>
            <strong>${formatYen(hud.funds)}</strong>
          </div>
        </aside>

        <section class="v2-main-area">
          <header class="v2-hud">
            <div class="v2-hud-date">${ICONS.calendar}<span><small>${escapeHtml(hud.weekLabel)}</small><strong>${escapeHtml(hud.dateLabel)}</strong></span></div>
            <div class="v2-hud-actions">${stageProps.soundButton()}
              ${fullWeek ? `<button type="button" class="v2-notice-pill" data-v2-action="open-pulse" aria-label="查看 ${crises} 封待處理短訊">${ICONS.bell}<strong>${crises}</strong><span>封待處理短訊</span></button>` :
                `<span class="v2-notice-pill">${ICONS.bell}<strong>${hud.noticeCount}</strong><span>件待辦</span></span>`}
            </div>
          </header>
          <nav class="v2-folder-tabs" aria-label="${escapeAttribute(section.label)}分頁">
            ${section.tabs.map((tab) => `
              <button type="button" class="v2-folder-tab ${tab.id === activeTab ? 'is-active' : ''}" data-v2-action="navigate-tab" data-tab="${escapeAttribute(tab.id)}" aria-current="${tab.id === activeTab ? 'page' : 'false'}">
                ${tab.icon}<span>${escapeHtml(tab.label)}</span>
              </button>
            `).join('')}
          </nav>
          <div class="v2-content-board" tabindex="-1" data-v2-content-board>
            ${renderSectionContent(section.id, activeTab, hud, review)}
          </div>
        </section>
      </main>
    `;
  }

  function renderSectionContent(sectionId, tabId, hud, review) {
    if (sectionId === 'hq' && tabId === 'journal') {
      if (review && state.journalReviewOpen) return renderCareerReview(review, escapeHtml, false, careerReplayLink);
      return renderProducerJournal(review);
    }
    if (sectionId === 'hq' && tabId === 'briefing') {
      if (review) {
        if (state.showFinalReport && state.result) return renderResult(true);
        return renderCareerReview(review, escapeHtml, Boolean(state.result), careerReplayLink);
      }
      return renderHeadquartersFlow();
    }
    if (sectionId === 'hq') return renderPulse(hud);
    if (sectionId === 'members' && tabId === 'hall') {
      const rows = readRuntimeState(runtime).records.hallOfFame;
      return `<section class="v2-simple-page"><h1>名人堂</h1>${rows.length ? rows.map(row => `<article><h2>${escapeHtml(row.memberName)}</h2><p>${escapeHtml(row.farewell?.date ?? row.date)} 畢業</p>${row.farewell ? `<p>${escapeHtml(row.farewell.speaker)}「${escapeHtml(row.farewell.line)}」</p>` : ''}${row.farewell ? replayButton(row.memberId,row.farewell.eventId) : ''}</article>`).join('') : '<p>成員畢業後，會在這裡留下紀錄。</p>'}</section>`;
    }
    if (sectionId === 'members') return renderMembers(tabId);
    if (fullWeek && (sectionId === 'business' || sectionId === 'growth')) return renderManagement(tabId);
    if (sectionId === 'business') return renderBusiness(tabId);
    return renderGrowth(tabId, hud);
  }

  function renderHeadquartersFlow() {
    if (state.briefingStatus === 'loading' || state.briefingStatus === 'idle') {
      return renderLoading('整理本週簡報…');
    }
    if (state.briefingStatus === 'error') {
      return `
        <section class="v2-empty-state">
          <span aria-hidden="true">📭</span>
          <h1>簡報未能送達</h1>
          <p>${escapeHtml(state.briefingError)}</p>
          <button type="button" class="v2-primary-button" data-v2-action="reload-briefing">再試一次</button>
        </section>
      `;
    }
    if (state.flowPhase === 'plan') return renderPlan();
    if (state.flowPhase === 'preview-loading') return renderLoading('評估這個安排…');
    if (state.flowPhase === 'preview') return renderPreview();
    if (state.flowPhase === 'resolve-loading') return renderLoading('本週正在展開…');
    if (state.flowPhase === 'result') return renderResult();
    return renderBriefing();
  }

  function renderBriefing() {
    const brief = state.briefing;
    return `
      <section class="v2-brief-layout">
        <div class="v2-brief-main">
          <span class="v2-section-kicker">${escapeHtml(brief.eyebrow)}</span>
          <h1>${escapeHtml(brief.title)}</h1>
          ${fullWeek ? followCard(readRuntimeState(runtime),escapeHtml,true) : ''}
          <p class="v2-lead">${escapeHtml(brief.summary)}</p>
          ${brief.crises.length ? `<p>待處理危機：${brief.crises.map(event => escapeHtml(event.title)).join('、')}。可在本週安排選擇處理方法。</p>` : ''}
          ${brief.goods?.text ? `<p class="v2-goods-progress"><strong>${escapeHtml(brief.goods.title)}</strong> · ${escapeHtml(brief.goods.text)}</p>` : ''}
          ${state.recoveredSave ? '<p class="v2-warning">已從上一個可用存檔恢復進度。</p>' : ''}
          ${brief.signals.length ? `
            <div class="v2-signal-strip">
              ${brief.signals.slice(0, 3).map((signal) => `<span><b>${escapeHtml(signal.value)}</b>${escapeHtml(signal.label)}</span>`).join('')}
            </div>
          ` : ''}
          ${!brief.locked && brief.focusMembers.length ? `
            <button type="button" class="v2-primary-button" data-v2-action="start-plan">
              安排本週 ${ICONS.arrow}
            </button>
          ` : ''}
          ${!brief.locked && brief.focusMembers.length ? debutCard(brief.mcDebut, escapeHtml) : ''}
          ${lastSlotCard(brief, escapeHtml)}
          ${quarterCard(brief.quarter,escapeHtml)}
          ${brief.peerNotebook?.canReply ? '<button type="button" class="v2-secondary-button" data-v2-action="plan-peer-note">回覆阿甘 · 同期排練簿</button>' : ''}
          ${domeMode ? domeBrief(facade.getDomeProgress(), escapeHtml) : ''}
          ${renderReleaseArchive()}
          ${renderFullWeekLink()}
        </div>
        <aside class="v2-brief-note">
          <span class="v2-speaker">營運顧問</span>
          <p>${escapeHtml(brief.note)}</p>${fullWeek ? `<button class="v2-desk-action" type="button" data-v2-action="open-pulse"><img src="./assets/theater-props/sprites/phone.png" alt="">後台聯絡電話 · 查看營運脈搏</button>` : ''}
          <details class="v2-details">
            <summary>查看本週背景</summary>
            <p>${escapeHtml(brief.context)}</p>
          </details>
        </aside>
      </section>
    `;
  }

  function renderFullWeekLink() {
    return fullWeekHref
      ? `<a class="v2-full-week-link" href="${escapeAttribute(fullWeekHref)}" target="_blank" rel="noopener">另開完整模擬試玩</a>`
      : '';
  }

  function renderCareerSwitch() {
    if (!careerMode) return '';
    return careerMode === 'hardcore'
      ? '<a class="v2-full-week-link" data-career-switch href="?mode=full-week">前往 156 週休閒任期</a>'
      : '<a class="v2-full-week-link" data-career-switch href="?mode=dome">劇情模式 · 從劇場到東京巨蛋（52 週）</a>';
  }


  function coachFees(brief) {
    const coach = brief.coachMarket.find(c => state.plan.coachChoice === 'hire:' + c.id);
    return coach ? `簽約費 ${formatYen(coach.fee)} · 週薪 ${formatYen(coach.salary)}` : '';
  }

  function initAdvanced() {
    const menu = root.querySelector('[data-advanced-choice]');
    if (!menu) return;
    const panels = [...menu.closest('[data-v2-advanced]').children].slice(2);
    for (const panel of panels) {
      const title = panel.querySelector('summary,h2')?.textContent.trim() || '成員安排';
      panel.dataset.workPanel = panel.dataset.crisisPanel || title;
      menu.add(new Option(title, panel.dataset.workPanel));
      panel.hidden = true;
    }
    if (state.advancedWork && panels.some(el => el.dataset.workPanel === state.advancedWork)) {
      chooseAdvanced(menu,state.advancedWork);
    }
  }
  function chooseAdvanced(menu, title) {
    const container = menu.closest('[data-v2-advanced]');
    state.advancedWork = title;
    menu.value = title;
    container.open = true;
    for (const panel of container.querySelectorAll(':scope > [data-work-panel]')) {
      panel.hidden = panel.dataset.workPanel !== title;
      if (panel.tagName === 'DETAILS') panel.open = !panel.hidden;
    }
  }
  function revealWork(target) {
    const panel = target?.closest('[data-work-panel]');
    if (panel) chooseAdvanced(root.querySelector('[data-advanced-choice]'),panel.dataset.workPanel);
  }
  function renderAdvancedPlan(brief) {
    return `
        ${brief.trainingFocuses.length ? `<details class="v2-details" ${state.plan.coachChoice || state.plan.focus !== 'technical' ? 'open' : ''}><summary>調整訓練重點</summary>
          <label>訓練方向 <select data-v2-training-focus>${brief.trainingFocuses.map(item => `<option value="${escapeAttribute(item.key)}" ${item.key === state.plan.focus ? 'selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}</select></label>
          <label>指導教練 <select data-v2-coach><option value="">自動選擇</option>
          ${brief.coaches.map(c => `<option value="staff:${escapeAttribute(c.id)}" ${state.plan.coachChoice === 'staff:' + c.id ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}
          ${brief.coachMarket.map(c => `<option value="hire:${escapeAttribute(c.id)}" ${state.plan.coachChoice === 'hire:' + c.id ? 'selected' : ''} ${c.affordable ? '' : 'disabled'}>聘用 · ${escapeHtml(c.label)}${c.affordable ? '' : '（資金不足）'}</option>`).join('')}
          </select></label><p data-coach-fees aria-live="polite">${escapeHtml(coachFees(brief))}</p></details>` : ''}
        ${brief.liveDates.length ? `
          <details class="v2-details" ${state.plan.liveDate ? 'open' : ''}>
            <summary>安排劇場公演</summary>
            <label>演出日期 <select data-v2-live-date><option value="">沿用劇場原定安排</option>${brief.weekProgram.filter(slot => !state.plan.savedShows?.some(show => show.liveDate === slot.date)).map(slot => `<option value="${slot.date}" ${state.plan.liveDate === slot.date ? 'selected' : ''}>${slot.date} · ${slot.title}（${slot.size} 人 · ${slot.time}）</option>`).join('')}</select></label>
            <label>公演曲順表<textarea data-setlist rows="4" maxlength="600" aria-describedby="week-setlist-help" placeholder="每行一首歌或一段 MC">${escapeHtml(state.plan.setlist || '')}</textarea></label>
            <p id="week-setlist-help">留空沿用本場演目。自訂曲序會另列為「製作人特別場」，按排練好嘅次序演出。用「MC：成員姓名」指定接咪人，另起一行寫「安可」再填安可曲。</p>
            <div data-live-picker>${livePicker()}</div>
            <button class="v2-secondary-button" data-v2-action="save-show" type="button">保留這場，再排另一日</button>
            ${(state.plan.savedShows || []).map(show => `<p>${show.liveDate} · ${show.liveSize} 人 <button type="button" data-v2-action="edit-show" data-date="${show.liveDate}">修改</button> <button type="button" data-v2-action="drop-show" data-date="${show.liveDate}">還原原定安排</button></p>`).join('')}
          </details>` : ''}
        ${brief.followupGroups.filter(group => group.members.length).map(group => `<details class="v2-details" ${state.plan[group.key] ? 'open' : ''}>
          <summary>跟進${group.label}（${group.members.length} 人）</summary>${memberPicker(group.key, group.action, group.members, {empty:'本週先觀察'})}</details>`).join('')}
        ${brief.burnoutMembers.length ? `<details class="v2-details" ${state.plan.careId ? 'open' : ''}>
          <summary>跟進成員倦怠（${brief.burnoutMembers.length} 人）</summary>
          ${memberPicker('careId', '安排深層理療', brief.burnoutMembers, {empty:'本週先觀察'})}<p>預覽可查看費用，確認後扣款。</p></details>` : ''}
        ${brief.offers.map(o => `<details class="v2-details" data-crisis-panel="${escapeAttribute(o.id)}"><summary>${escapeHtml(o.sender)} · ${escapeHtml(o.title)}</summary><h3>${escapeHtml(o.title)}</h3><p>${escapeHtml(o.text)}</p><p>${escapeHtml(o.date)} · ${escapeHtml(o.cast)} · 酬金 ${formatYen(o.fee)}</p><label>回覆<select data-offer="${escapeAttribute(o.id)}">${[['','稍後回覆'],['accepted','接受邀請'],['rejected','婉拒']].map(([v,t]) => `<option value="${v}" ${state.plan.offerChoices?.[o.id] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></details>`).join('')}
        ${brief.crises.map(event => `<details class="v2-details" data-crisis-panel="${escapeAttribute(event.id)}" ${state.plan.crisisChoices[event.id] ? 'open' : ''}>
          <summary>${escapeHtml(event.title)}</summary><p>${escapeHtml(event.description)}</p>
          <div class="v2-radio-options" role="radiogroup" aria-label="處理方法">
            ${[['', '暫不處理'], ['accepted', event.accept], ['rejected', event.reject]].map(([value, label]) =>
              `<label><input type="radio" name="crisis-${escapeAttribute(event.id)}" data-v2-crisis="${escapeAttribute(event.id)}"
                value="${value}" ${(state.plan.crisisChoices[event.id] || '') === value ? 'checked' : ''}><span>${escapeHtml(label)}</span></label>`).join('')}
          </div></details>`).join('')}
        ${brief.singleProject ? renderReleaseArchive() : ''}
        ${fullWeek && !brief.singleProject && !['booked','selection'].includes(brief.lastSlot?.story?.status) ? `<details class="v2-details" ${state.plan.singleCast.length || state.plan.singleTitle ? 'open' : ''}>
          <summary>開單曲企劃</summary>
          ${renderReleaseArchive(true)}
          <p data-reused-roster role="status"></p>
          <label>單曲名稱 <input data-v2-single-title maxlength="60" placeholder="新單曲" value="${escapeAttribute(state.plan.singleTitle)}"></label>
          ${memberPicker('singleCast', '單曲選拔 · 通常 16 至 18 人', brief.singleMembers, {min:5, max:24})}
          <div data-center-picker>${centerPicker()}</div>
          <div data-last-slot-draft>${lastSlotDraftFields(brief,state.plan,escapeHtml)}</div>
        </details>` : ''}
        ${fullWeek && brief.graduationRisks.length ? `<details class="v2-details" ${state.plan.gradId ? 'open' : ''}>
          <summary>畢業風險跟進</summary>
          ${memberPicker('gradId', '查看成員', brief.graduationRisks.map(r => ({id:r.id, label:r.name, riskScore:r.graduationRisk, detail:`畢業風險 ${r.graduationRisk} · 忠誠度 ${r.loyalty}` })))}
          <div data-v2-advice>${graduationAdvice(brief.graduationRisks.find(r => r.id === state.plan.gradId))}</div>
          </details>` : ''}
        ${fullWeek && brief.candidates.length ? `<details class="v2-details" ${state.plan.signId ? 'open' : ''}>
          <summary>簽約研究生（${brief.candidates.length} 人待選）</summary>
          ${memberPicker('signId', '本週簽約人選', brief.candidates.map(c => ({id:c.id, label:c.name, detail:`${c.generation} · ${c.id} · 能力 ${c.currentAbility}/20 · 潛力 ${c.potentialAbility}/20 · 簽約費 ${formatYen(c.recruitCost)}` })), {empty:'暫不簽約'})}</details>` : ''}
        ${fullWeek && brief.facilities.length ? `<details class="v2-details" ${state.plan.facilityKey ? 'open' : ''}><summary>升級設施</summary>
          <div class="v2-radio-options" role="radiogroup" aria-label="本週設施升級">
            <label><input type="radio" name="facility" data-v2-facility value="" ${!state.plan.facilityKey ? 'checked' : ''}><strong>本週不升級</strong></label>
            ${brief.facilities.map(card => `<label>
              <input type="radio" name="facility" data-v2-facility value="${escapeAttribute(card.key)}" ${state.plan.facilityKey === card.key ? 'checked' : ''} ${card.affordable && !card.isMaxed ? '' : 'disabled'}>
              <span><strong>${escapeHtml(card.label)} Lv.${card.level}</strong>
                <span>${card.isMaxed ? '已達最高等級' : `升級費 ${formatYen(card.nextCost)} · 每週維護費增加 ${formatYen(card.weeklyUpkeepDelta)}${card.affordable ? '' : ` · 尚欠 ${formatYen(card.shortfall)}`}`}</span>
                <span>${escapeHtml(card.effect.label)} ${escapeHtml(card.effect.display)}${card.isMaxed ? '' : ` → ${escapeHtml(card.nextEffect.display)}`}</span>
              </span></label>`).join('')}
          </div></details>` : ''}
        ${fullWeek && brief.recruitOpen ? `<details class="v2-details" ${state.plan.scan ? 'open' : ''}><summary>招募 23 期研究生</summary>
          <label>尋訪方案 <select data-v2-scan><option value="">本週不安排</option>
          ${Object.values(SCAN_PROFILE).map(profile => `<option value="${profile.key}" ${state.plan.scan === profile.key ? 'selected' : ''}>${profile.label} · ${formatYen(profile.cost)}（${profile.count} 人）</option>`).join('')}
          </select></label></details>` : ''}
        ${fullWeek ? `<details class="v2-details" ${state.plan.content ? 'open' : ''}>
          <summary>安排官方頻道拍攝</summary>
          <label>拍攝通告 <select data-v2-content>
            <option value="">本週不安排</option>
            ${['YouTube', 'TikTok'].map(format => `<option ${state.plan.content === format ? 'selected' : ''}>${format}</option>`).join('')}
          </select></label><div data-v2-casting>${contentCasting()}</div><p>自動安排在本週空檔，預覽時可查看日期。</p>
        </details>` : ''}
        ${brief.goods?.cost ? renderGoodsOption(brief.goods) : ''}
`;
  }

  function renderFullWeekEditor() {
    const brief = state.briefing;
    const trainee = brief.assessment;
    const { seniors, juniors } = brief.mentorOptions;
    const veteran = seniors.find(m => m.id === state.plan.mentorId) ?? seniors[0];
    const lessons = careerLogs(readRuntimeState(runtime).records).find(log => log.memberId === veteran?.id)?.lessons ?? [];
    const choices = ['soloMC','farewell'].includes(state.plan.senior) ? juniors.filter(m => lessons.some(l => l.juniorId === m.id)) : juniors;
    const options = (rows, selected) => rows.map(m => `<option value="${escapeAttribute(m.id)}" ${m.id === selected ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('');
    const seniorField = veteran ? `<details class="v2-details" ${state.plan.senior ? 'open' : ''}><summary>前輩帶教與生涯安排 · ${escapeHtml(veteran.name)}（${escapeHtml(veteran.age)} 歲）</summary>
      <label>前輩<select data-v2-plan-field="mentorId">${options(seniors,veteran.id)}</select></label>
      <p>資深成員滿 30 歲後，每八週對照一次舞蹈紀錄，每十六週亦會回顧恢復力。</p>
      <label>本週安排<select data-v2-plan-field="senior">${[['','維持原定安排'],['reduce','減少例行公演'],...(juniors.length ? [['mentor','安排同台帶教']] : []),...(lessons.some(l => juniors.some(m => m.id === l.juniorId)) ? [['soloMC','畀後輩自己帶一段 MC']] : []),['farewell','舉行畢業公演，完成後離隊']].map(([id,label]) => `<option value="${id}" ${state.plan.senior === id ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select></label>
      ${['mentor','soloMC','farewell'].includes(state.plan.senior) ? `<label>${state.plan.senior === 'mentor' ? '帶教後輩' : state.plan.senior === 'soloMC' ? '獨立主持 MC 的後輩' : '畢業接咪人'}<select data-v2-plan-field="juniorId"><option value="">${state.plan.senior === 'mentor' ? '按本週建議' : state.plan.senior === 'soloMC' ? '請選後輩' : choices.length ? '按同台帶教紀錄' : '由前輩親自道別'}</option>${options(choices,state.plan.juniorId)}</select></label>` : ''}</details>` : '';
    const replies = voiceReplyOptions(readRuntimeState(runtime)).filter(o => o.key === 'ceiling' || brief.focusMembers.some(m => m.id === o.id));
    const meeting = replies.find(o => o.token === state.plan.voiceReply && o.quote);
    const original = meeting && readRuntimeState(runtime).records.memberVoices.stories.find(s => s.week === meeting.week && s.id === meeting.id);
    const replyField = replies.length ? `<label class="v2-field">回應成員心聲<select data-v2-plan-field="voiceReply">
      <option value="">今週先擱低</option>${replies.map(o => `<option value="${escapeAttribute(o.token)}" ${state.plan.voiceReply === o.token ? 'selected' : ''}>${escapeHtml(o.name)} · ${escapeHtml(o.label)}</option>`).join('')}</select></label>${meeting ? `<aside class="v2-journal-highlight"><p><strong>${escapeHtml(meeting.name)}</strong>「${escapeHtml(original.text)}」</p><p><strong>製作人</strong>「${escapeHtml(meeting.quote)}」</p></aside>` : ''}` : '';
    const nomination = trainee?.phase ? `<section class="v2-journal-highlight"><small>20期研究生 · ${escapeHtml(trainee.name)}</small>
      <h2>${trainee.phase === 'candidate' ? '昇格候選名單' : '再次台上考察'}</h2>
      <p>${trainee.phase === 'candidate' ? '總監督已作推薦。今次要喺台上公布佢正式昇格嗎？' : '安排佢再演研究生輪替公演。總監督會睇返佢有冇實際登台，同今場演出嘅評分，再作推薦。'}</p>
      <label class="v2-field">本週決定<select data-v2-plan-field="assessment"><option value="">稍後決定</option>
      ${(trainee.phase === 'candidate' ? [['promote','今次正式昇格'],['defer','今次暫緩昇格']] : [['encore','安排再上台考察']]).map(([id,label]) =>
        `<option value="${id}" ${state.plan.assessment === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label></section>` : trainee ? `<section class="v2-journal-highlight"><small>20期研究生 · 第一次被點名</small>
      <h2>研究生輪替公演</h2><p><strong>總監督</strong>「今次我想點 ${escapeHtml(trainee.name)} 個名。你睇過佢今日嘅狀態，呢場點排？」</p>
      <p>體力 ${escapeHtml(trainee.stamina)} · 疲勞 ${escapeHtml(trainee.fatigue)}</p>
      <label class="v2-field">考察安排<select data-v2-plan-field="assessment">
        <option value="">稍後點名</option><option value="perform" ${state.plan.assessment === 'perform' ? 'selected' : ''}>安排佢上台</option>
        <option value="recast" ${state.plan.assessment === 'recast' ? 'selected' : ''}>因應狀態改陣，今場由隊友上</option></select></label></section>` : '';
    const fields = [
      ['訓練強度', 'headlineActivityId', brief.activities],
      ['休息安排', 'supportActionId', brief.supportActions],
    ];
    return `${followPlanner(readRuntimeState(runtime).records.pairFollow,brief,state.plan,state.followTask,escapeHtml)}${sceneImage('thumbs/26-rehearsal-formation.webp','訓練場')}<div class="v2-full-week-fields">${memberPicker('focusMemberId', '焦點成員', brief.focusMembers)}${fields.map(([label, key, items]) =>
      `<label class="v2-field"><span>${label}</span>
        <select data-v2-plan-field="${key}"><option value="">請選擇</option>${items.map(item =>
          `<option value="${escapeAttribute(item.id)}" ${state.plan[key] === item.id ? 'selected' : ''}>${escapeHtml(item.label)}</option>`
        ).join('')}</select></label>`
    ).join('')}</div>
      <div data-rest-day-editor ${['rest','full-rest'].includes(state.plan.supportActionId)?'':'hidden'}><label class="v2-field">焦點成員休息日<select data-v2-plan-field="restDay">${restDayOptions()}</select></label></div>
      <div data-member-arc-notes>${memberArcNotes()}</div>
      ${debutEditor(brief, state.plan.mcDebut, escapeHtml,state.plan.debutRestDate)}
      ${renderMarginEditor(brief.margin)}
      ${renderPeerNotebook(brief.peerNotebook)}
      ${quarterEditor(brief,state.plan.quarter,escapeHtml)}
      ${lastSlotActiveFields(brief, state.plan, escapeHtml)}
      <details class="v2-details" data-v2-advanced><summary>進階安排</summary><label class="v2-field">工作項目<select data-advanced-choice><option value="">選擇要處理的工作</option></select></label>${replyField ? `<details class="v2-details"><summary>回應成員心聲</summary>${replyField}</details>` : ''}${nomination}${seniorField}${renderAdvancedPlan(brief)}</details>
      ${state.actionError ? renderInlineError(state.actionError) : ''}
      <p data-plan-missing aria-live="polite">${planRequirements()}</p>
      <button type="button" class="v2-primary-button" data-v2-action="preview-plan" ${isPlanComplete(state.plan) ? '' : 'disabled'}>
        ${state.editingPreview ? '更新預覽' : '查看預覽'} ${ICONS.arrow}</button>`;
  }

  function renderMarginEditor(story) {
    if (!story) return '';
    const gates = {pair:'需兩週實際同台',mic:'需完成個人頻道拍攝',post:'需全日休養或真正讓出場次'};
    const options = Object.entries(story.labels).map(([key,label]) => {
      const allowed = story.options.includes(key);
      return '<option value="'+key+'" '+(allowed?'':'disabled')+' '+(state.plan.marginChoice===key?'selected':'')+'>'+
        escapeHtml(label+(allowed?'':'（'+gates[key]+'）'))+'</option>';
    }).join('');
    return '<details class="v2-details" data-margin-story open><summary>背面留畀你 · '+story.pair.map(p=>escapeHtml(p.name)).join('、')+'</summary>'+
      '<p>'+ (story.window==='second'?'上次交稿之後':'張飯盒紙出現之後')+'，兩人同台 '+story.shared+' 週、個人拍攝 '+story.mic+' 週、留空檔 '+story.space+' 週。</p>'+
      '<label class="v2-field">第 '+story.deadline+' 週或之前點交稿<select data-v2-plan-field="marginChoice"><option value="">今週先留低</option>'+options+'</select></label></details>';
  }

  function renderPeerNotebook(book) {
    if (!book) return '';
    const counts = '同台 ' + book.shared + ' 週 · 留空檔 ' + book.space + ' 週 · 個人拍攝 ' + book.mic + ' 週';
    const names = book.pair.map(p => escapeHtml(p.name)).join('、');
    const options = Object.entries(notebookReplies).map(([id,label]) => {
      const gate = id === 'crew' && !book.canShare ? '需兩週自訂場同台' :
        id === 'voice' && !book.canRecord ? '需其中一人完成一次個人頻道拍攝' : '';
      return '<option value="'+id+'" '+(gate ? 'disabled' : '')+' '+(state.plan.peerReply===id ? 'selected' : '')+'>'+
        escapeHtml(label + (gate ? '（'+gate+'）' : ''))+'</option>';
    }).join('');
    return `<details class="v2-details" data-peer-notebook ${book.canReply ? 'open' : ''}>
      <summary>同期排練簿 · ${names}</summary><p>${counts}</p>
      <p>自訂場兩人都出到場先計同台。全日休養，或者季度公演真係讓出咗場次，都會記低邊個有空檔。</p>
      ${book.reply ? '<p>第 '+book.reply.week+' 週 · '+escapeHtml(notebookReplies[book.reply.choice])+'</p>' :
        book.canReply ? '<label class="v2-field">點覆場務<select data-v2-plan-field="peerReply"><option value="">今週先留白</option>'+options+'</select></label>' :
        '<p>第 62 週場務會嚟問走台紙。第 63 至 75 週可以回覆。</p>'}</details>`;
  }

  function memberArcNotes() {
    const id=state.plan.focusMemberId;
    if (!id) return '';
    const game=readRuntimeState(runtime);
    const active=journalEnsembleStories(game.records.weeklyEpisodes).filter(s=>s.id.startsWith('member-arc-'))
      .map(s=>s.scenes.at(-1)).filter(s=>!s.memory.ended && s.memory.pair.some(p=>p.id===id) &&
        s.memory.pair.every(p=>game.members.allIds.includes(p.id)));
    if (!active.length) return '';
    return '<details class="v2-details"><summary>呢位成員有約在先（'+active.length+'）</summary>'+
      active.map(s=>'<p><strong>'+escapeHtml(s.title)+'</strong> · '+escapeHtml(s.detail)+'<br>'+escapeHtml(s.journalHint)+'</p>').join('')+'</details>';
  }

  function renderPlan() {
    if (fullWeek) return `<section class="v2-workflow"><h1>本週計劃</h1>${renderFullWeekEditor()}
      <footer><button class="v2-text-button" data-v2-action="plan-back">返回簡報</button></footer></section>`;
    const brief = state.briefing;
    const selectedActivity = brief.activities.find((item) => item.id === state.plan.headlineActivityId);
    const selectedMember = brief.focusMembers.find((item) => item.id === state.plan.focusMemberId);
    const selectedSupport = brief.supportActions.find((item) => item.id === state.plan.supportActionId);
    const headings = ['今週主力做咩？', '由邊位成員帶頭？', '再加一個支援'];
    return `
      <section class="v2-workflow">
        <header class="v2-workflow-head">
          <div>
            <span class="v2-section-kicker">本週安排</span>
            <h1>${headings[state.planStage - 1]}</h1>
          </div>
          <div class="v2-step-meter" aria-label="步驟 ${state.planStage}，共 3 步">
            ${[1, 2, 3].map((step) => `<span class="${step <= state.planStage ? 'is-on' : ''}">${step}</span>`).join('')}
          </div>
        </header>
        ${selectedActivity || selectedMember ? `
          <div class="v2-plan-chips" aria-label="已選安排">
            ${selectedActivity ? `<button type="button" data-v2-action="edit-plan-step" data-step="1"><small>主活動</small>${escapeHtml(selectedActivity.label)}</button>` : ''}
            ${selectedMember ? `<button type="button" data-v2-action="edit-plan-step" data-step="2"><small>焦點</small>${escapeHtml(selectedMember.label)}</button>` : ''}
            ${selectedSupport ? `<button type="button" data-v2-action="edit-plan-step" data-step="3"><small>支援</small>${escapeHtml(selectedSupport.label)}</button>` : ''}
          </div>
        ` : ''}
        ${state.planStage === 1 ? renderActivityChoices(brief.activities) : ''}
        ${state.planStage === 2 ? renderMemberChoices(brief.focusMembers) : ''}
        ${state.planStage === 3 ? renderSupportChoices(brief.supportActions) : ''}
        ${state.planStage === 3 ? renderAdvancedPlan(brief) : ''}
        ${state.actionError ? renderInlineError(state.actionError) : ''}
        <footer class="v2-workflow-footer">
          <button type="button" class="v2-text-button" data-v2-action="plan-back">${ICONS.back} ${state.planStage === 1 ? '返回簡報' : '上一步'}</button>
          ${state.planStage === 3 && selectedSupport
            ? `<button type="button" class="v2-primary-button" data-v2-action="preview-plan">查看預覽 ${ICONS.arrow}</button>`
            : ''}
        </footer>
      </section>
    `;
  }

  function recentContentQuality() {
    const { contentLead, focusMemberId, content } = state.plan;
    const recent = state.briefing.contentQuality[contentLead || focusMemberId]?.[content]?.recent ?? [];
    if (!recent.length) return `未有可核對的 ${content} 品質紀錄。`;
    return `最近 ${recent.length} 次 ${content} 品質（由舊到新）：${recent.map(value => value.toFixed(2)).join(' → ')}`;
  }

  function graduationAdvice(risk) {
    if (!risk) return '';
    const reasons = [];
    if (risk.graduationRisk >= 20) reasons.push(`畢業風險達 ${risk.graduationRisk}`);
    if (risk.loyalty <= 58) reasons.push(`忠誠度偏低（${risk.loyalty}）`);
    if (risk.careerRiskTier !== 'low') reasons.push(`發展受挫風險${({ medium: '中等', high: '偏高', critical: '危急' })[risk.careerRiskTier]}（${risk.careerRiskScore}）`);
    const advice = risk.advice;
    return `<div data-v2-grad-advice><p>跟進原因：${reasons.join('、')}。</p>
      ${advice ? `<p>按目前狀態估算，挽留成功率 ${advice.wins}%（包括大成功）。</p>
      <p>面談前：畢業風險 ${risk.graduationRisk}，忠誠度 ${risk.loyalty}。面談即時結果：</p>
      <ul>${['成功','大成功','失敗','大失敗'].filter(k => advice.outcomes[k]).map(k => `<li>${k}：畢業風險 ${advice.outcomes[k].risk}，忠誠度 ${advice.outcomes[k].loyalty}</li>`).join('')}</ul>` : '<p>合約不允許挽留。</p>'}
      </div><p>商議畢業後嘅送別安排</p><ul data-v2-farewells>${risk.farewells.map(text => `<li>${escapeHtml(text)}</li>`).join('')}</ul><label>處理方法 <select data-v2-graduation><option value="">本週先觀察</option>
      <option value="persuade" ${!advice ? 'disabled' : ''} ${state.plan.gradAction === 'persuade' ? 'selected' : ''}>挽留面談</option>
      <option value="approve" ${state.plan.gradAction === 'approve' ? 'selected' : ''}>按畢業意願安排溫馨送別</option><option value="exploit" ${state.plan.gradAction === 'exploit' ? 'selected' : ''}>按畢業意願安排紀念企劃</option></select></label>
      <p>遊戲將已商定嘅最後活動日結算喺今週，之後轉入名人堂。</p>`;
  }

  function contentCasting() {
    const brief = state.briefing;
    const id = state.plan.focusMemberId;
    const risk = brief.contentRisks[id];
    if (!state.plan.content || !risk?.triggered) return '';
    const quality = memberId => {
      const history = brief.contentQuality[memberId]?.[state.plan.content];
      return history ? `平均品質 ${(history.total / history.count).toFixed(2)}（${history.count} 次）` : '暫無同類品質記錄';
    };
    const original = brief.focusMembers.find(m => m.id === id);
    const options = brief.focusMembers.filter(m => !brief.contentRisks[m.id]?.triggered)
      .sort((a, b) => brief.contentRisks[a.id].riskScore - brief.contentRisks[b.id].riskScore);
    return `<p>${escapeHtml(original.label)}曝光壓力偏高（${risk.riskScore}）。可保留原定主角，或改由曝光壓力較低的成員拍攝。</p>
      ${memberPicker('contentLead', '拍攝主角', options.map(m => ({...m, detail:`壓力 ${brief.contentRisks[m.id].riskScore} · ${quality(m.id)}`})), {empty:`照舊 · ${original.label} · ${quality(id)}`})}<p data-v2-recent-quality role="status">${recentContentQuality()}</p>`;
  }

  function searchName(value) {
    return value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  }

  function centerPicker() {
    const members = state.briefing.singleMembers.filter(m => state.plan.singleCast.includes(m.id));
    return members.length ? memberPicker('singleCenter', 'C 位', members, {empty:'自動選擇'}) : '';
  }

  function refreshLastSlotDraft() {
    const host = root.querySelector('[data-last-slot-draft]');
    if (!host || !state.briefing.lastSlot) return;
    const choice = state.plan.lastSlot;
    if (choice?.action) {
      const {junior, incumbent} = lastSlotPair(state.briefing,state.plan);
      if (state.plan.singleCast.length < 5 || junior?.id !== choice.juniorId || incumbent?.id !== choice.incumbentId) delete choice.action;
    }
    host.innerHTML = lastSlotDraftFields(state.briefing,state.plan,escapeHtml);
  }

  function unavailableLiveMembers() {
    const day = state.plan.liveDate;
    return state.briefing.liveUnavailable[day] ?? state.briefing.liveAssignments[day] ?? [];
  }

  function extraCurtain() {
    const slot = state.briefing.weekProgram.find(slot => slot.date === state.plan.liveDate);
    return slot?.time || '';
  }
  function refreshSongs(chosen) {
    const editor=root.querySelector('[data-song-editor]');
    if(editor) editor.innerHTML=songEditor(state.plan,state.briefing,readRuntimeState(runtime).records.pairFollow,escapeHtml,chosen);
  }
  function livePicker(removed = []) {
    if (!state.plan.liveDate) return '<p>選好公演日期後即可安排陣容。</p>';
    const busy = state.briefing.liveAssignments[state.plan.liveDate] ?? [];
    const unavailable = unavailableLiveMembers();
    const members = state.briefing.focusMembers.map(m => ({...m, unavailable:unavailable.includes(m.id), detail:unavailable.includes(m.id) ? (busy.includes(m.id) ? '已知撞期' : '未能出演') : busy.includes(m.id) ? '已有原定安排' : m.energy <= 14 ? '低體力 · 有休演風險' : ''}));
    const removedNames = members.filter(m => removed.includes(m.id)).map(m => m.label);
    const notice = removedNames.length ? `<p role="status">原班陣容有 ${removedNames.length} 人未能出演：${escapeHtml(removedNames.join('、'))}。</p>` : '';
    const size = state.plan.liveSize ?? 16;
    return notice + `<label>本場演目 <select data-live-size>${[16,8].map(n => `<option value="${n}" ${size === n ? 'selected' : ''}>${eveningBill(state.briefing.weekProgram.find(slot => slot.date === state.plan.liveDate), n)} · ${n} 人公演</option>`).join('')}</select></label>` +
      '<section data-song-editor>'+songEditor(state.plan,state.briefing,readRuntimeState(runtime).records.pairFollow,escapeHtml)+'</section>'+memberPicker('liveCast', `${size} 人公演 · ${extraCurtain()} 開演`, members, {min:size, max:size}) +
      '<p>呢份係演出前嘅排期。名單落實後有人休演，週報會記低實際陣容。本作容許少一人演出，再少就取消該場。</p>';
  }

  function riskBadge(score) {
    if (!Number.isFinite(score)) return '';
    const level = score >= 80 ? '高' : score >= 50 ? '中' : '低';
    return `<small class="risk-score" data-level="${level}">${level} · ${score}</small>`;
  }
  function memberPicker(key, label, members, {min = 0, max = 0, empty = '請選擇'} = {}) {
    const multi = Array.isArray(state.plan[key]);
    const options = multi ? members : [{id:'', label:empty}, ...members];
    const rows = options.map(m => `<button type="button" data-v2-action="pick-member"
      ${m.unavailable ? 'data-unavailable' : ''} data-member-id="${escapeAttribute(m.id)}" data-member-name="${escapeAttribute(m.label)}" aria-pressed="false">
      <span>${escapeHtml(m.label)}${riskBadge(m.riskScore)}${m.detail ? `<small>${escapeHtml(m.detail)}</small>` : ''}</span>
      <b aria-hidden="true"></b></button>`).join('');
    const list = `<input type="search" data-member-search aria-label="搜尋${escapeAttribute(label)}" placeholder="搜尋姓名或成員 ID">
      <div class="v2-cast-options">${rows}</div><p data-no-members hidden>搵唔到相符成員。</p>`;
    const attrs = `class="v2-cast-picker" data-member-picker="${escapeAttribute(key)}" data-min="${min}" data-max="${max}"`;
    if (multi) return `<section ${attrs}><strong>${escapeHtml(label)}</strong>
      <p data-cast-count role="status"></p>
      <div class="v2-cast-fill">${(key === 'singleCast' ? [16,18] : [max]).map(size => `<button type="button" class="v2-secondary-button" data-v2-action="fill-cast" data-size="${size}">${key === 'liveCast' ? '按出勤狀態' : ''}補至 ${size} 人</button>`).join('')}</div><div class="v2-cast-chips"></div>${list}</section>`;
    return `<details ${attrs}><summary><small>${escapeHtml(label)}</small><strong data-current-member></strong></summary>${list}</details>`;
  }

  function syncMemberPicker(picker) {
    const value = state.plan[picker.dataset.memberPicker];
    const multi = Array.isArray(value);
    const selected = multi ? value : [value];
    const buttons = [...picker.querySelectorAll('[data-member-id]')];
    const limit = Number(picker.dataset.max);
    for (const button of buttons) {
      const active = selected.includes(button.dataset.memberId);
      button.setAttribute('aria-pressed', String(active));
      button.disabled = !active && (button.hasAttribute('data-unavailable') || (limit > 0 && selected.length >= limit));
    }
    const chosen = buttons.filter(button => selected.includes(button.dataset.memberId));
    if (!multi) {
      picker.querySelector('[data-current-member]').textContent = chosen[0]?.dataset.memberName ?? '請選擇';
      return;
    }
    for (const fill of picker.querySelectorAll('[data-size]')) {
      const size = Number(fill.dataset.size);
      fill.disabled = selected.length >= size || buttons.filter(button => !button.hasAttribute('data-unavailable') || selected.includes(button.dataset.memberId)).length < size;
    }
    const remaining = Number(picker.dataset.min) - chosen.length;
    const tooFew = picker.dataset.memberPicker === 'liveCast' && buttons.filter(button => !button.hasAttribute('data-unavailable')).length < limit;
    picker.querySelector('[data-cast-count]').textContent = `已選 ${chosen.length} 人 · ${remaining > 0 ? '尚欠 ' + remaining + ' 人' : '人數已足'}${limit ? ' · 上限 ' + limit + ' 人' : ''}${tooFew ? ' · 當日可出演人數不足，請改期' : ''}`;
    picker.querySelector('.v2-cast-chips').innerHTML = chosen.map(button => `<button type="button" data-v2-action="remove-member" data-value="${escapeAttribute(button.dataset.memberId)}" aria-label="移除${escapeAttribute(button.dataset.memberName)}">${escapeHtml(button.dataset.memberName)} ×</button>`).join('');
  }

  function restDayOptions() {
    const brief=state.briefing;
    return '<option value="">自動選擇空檔</option>'+brief.weekDates.map(d=>
      `<option value="${d}" ${d===state.plan.restDay?'selected':''}>${d} · ${escapeHtml(brief.agenda?.[state.plan.focusMemberId]?.[d]?.map(e=>e.title).join('、')||'未見已排行程')}</option>`).join('');
  }

  function pickMember(control, remove) {
    const picker = control.closest('[data-member-picker]');
    const key = picker.dataset.memberPicker;
    const id = remove ? control.dataset.value : control.dataset.memberId;
    const current = state.plan[key];
    if (Array.isArray(current)) {
      state.plan[key] = current.includes(id) ? current.filter(value => value !== id) : [...current, id];
    } else {
      state.plan[key] = id;
      picker.open = false;
      picker.querySelector('summary').focus();
    }
    syncMemberPicker(picker);
    if (remove) picker.querySelector('[data-member-search]').focus();
    if (key === 'singleCast') {
      if (!state.plan.singleCast.includes(state.plan.singleCenter)) state.plan.singleCenter = '';
      root.querySelector('[data-center-picker]').innerHTML = centerPicker();
      refreshLastSlotDraft();
    } else if (key === 'singleCenter') {
      refreshLastSlotDraft();
    } else if (key === 'focusMemberId') {
      const notes=root.querySelector('[data-member-arc-notes]');
      if (notes) notes.innerHTML=memberArcNotes();
      if (id !== current) {
        state.plan.contentLead = '';
        state.plan.restDay='';
        const day=root.querySelector('[data-v2-plan-field="restDay"]');
        if (day) day.innerHTML=restDayOptions();
      }
      root.querySelector('[data-v2-casting]').innerHTML = contentCasting();
      syncPlanRequirements();
    } else if (key === 'gradId') {
      state.plan.gradAction = '';
      root.querySelector('[data-v2-advice]').innerHTML = graduationAdvice(state.briefing.graduationRisks.find(r => r.id === id));
    } else if (key === 'contentLead') {
      root.querySelector('[data-v2-recent-quality]').textContent = recentContentQuality();
    }
    syncNewPickers();
  }

  function syncNewPickers() {
    for (const picker of root.querySelectorAll('[data-member-picker]:not([data-ready])')) {
      syncMemberPicker(picker);
      picker.dataset.ready = '';
    }
  }

  function planRequirements() {
    const missing=[['focusMemberId','焦點成員'],['headlineActivityId','訓練強度'],['supportActionId','休息安排']]
      .filter(([key])=>!state.plan[key]).map(([,label])=>label);
    return missing.length?'預覽前仲要揀：'+missing.join('、')+'。':'';
  }
  function syncPlanRequirements() {
    root.querySelector('[data-v2-action="preview-plan"]').disabled=!isPlanComplete(state.plan);
    const hint=root.querySelector('[data-plan-missing]');
    if (hint) hint.textContent=planRequirements();
  }

  function renderGoodsOption(goods) {
    return `
      <details class="v2-details v2-goods-option" ${state.plan.startGoods ? 'open' : ''}>
        <summary>加一項周邊企劃</summary>
        <label>
          <input type="checkbox" data-v2-goods-plan ${state.plan.startGoods ? 'checked' : ''}>
          <span><strong>${escapeHtml(GOODS_SAMPLES[state.plan.goodsSample || "photo"][0])}</strong> · 首週 ${escapeHtml(formatYen(goods.cost))}<small>可指定周邊成員。設計及製作費會在稍後結算。</small></span>
        </label>
        ${memberPicker('goodsMember','周邊成員',state.briefing.focusMembers,{empty:'沿用本週焦點'})}
      </details>
    `;
  }

  function renderActivityChoices(activities) {
    return `
      <div class="v2-option-grid v2-option-grid-wide">
        ${activities.map((activity, index) => `
          <button type="button" class="v2-option ${state.plan.headlineActivityId === activity.id ? 'is-selected' : ''}" data-v2-action="choose-activity" data-value="${escapeAttribute(activity.id)}">
            <span class="v2-option-icon" aria-hidden="true">${escapeHtml(activity.icon || ['🎭', '📣', '🎧'][index % 3])}</span>
            <strong>${escapeHtml(activity.label)}</strong>
            <p>${escapeHtml(activity.description)}</p>
            ${activity.meta ? `<small>${escapeHtml(activity.meta)}</small>` : ''}
          </button>
        `).join('')}
      </div>
    `;
  }

  function renderMemberChoices(focusMembers) {
    const recommended = focusMembers.slice(0, 6);
    return `
      <div class="v2-member-choices">
        <div class="v2-option-grid v2-member-option-grid">
          ${recommended.map((member) => renderMemberChoice(member)).join('')}
        </div>
        ${focusMembers.length > recommended.length ? `
          <details class="v2-details v2-all-members">
            <summary>從全員名冊選擇</summary>
            <label class="v2-field">
              <span>焦點成員</span>
              <select data-v2-member-select>
                <option value="">請選擇</option>
                ${focusMembers.map((member) => `<option value="${escapeAttribute(member.id)}" ${state.plan.focusMemberId === member.id ? 'selected' : ''}>${escapeHtml(member.label)}</option>`).join('')}
              </select>
            </label>
          </details>
        ` : ''}
      </div>
    `;
  }

  function renderMemberChoice(member) {
    return `
      <button type="button" class="v2-member-choice ${state.plan.focusMemberId === member.id ? 'is-selected' : ''}" data-v2-action="choose-member" data-value="${escapeAttribute(member.id)}">
        ${renderMemberPortrait(member, 'small')}
        <span><strong>${escapeHtml(member.label)}</strong><small>${escapeHtml(member.meta || '可安排')}</small></span>
        ${ICONS.arrow}
      </button>
    `;
  }

  function renderSupportChoices(supports) {
    return `
      <div class="v2-option-grid">
        ${supports.map((support) => `
          <button type="button" class="v2-option v2-support-option ${state.plan.supportActionId === support.id ? 'is-selected' : ''}" data-v2-action="choose-support" data-value="${escapeAttribute(support.id)}">
            <span class="v2-option-icon" aria-hidden="true">${escapeHtml(support.icon || '✦')}</span>
            <strong>${escapeHtml(support.label)}</strong>
            <p>${escapeHtml(support.description)}</p>
          </button>
        `).join('')}
      </div>
    `;
  }

  function renderWeekForecast(preview) {
    return `<dl class="v2-week-forecast">${preview.forecast.map(row =>
            `<div><dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.value)}</dd></div>`).join('')}</dl>`;
  }

  function renderRosterList(performers) {
    return `<ul class="v2-performer-list">${performers.map(m => `<li data-performer-id="${escapeAttribute(m.id)}">${escapeHtml(m.name)}${m.isCenter ? '<strong class="v2-center-mark">C 位</strong>' : ''}</li>`).join('')}</ul>`;
  }

  function renderReleaseArchive(canReuse = false) {
    const releases = fullWeek ? facade.getReleasedSingles?.() : null;
    if (!releases?.length) return '';
    const covers=new Map();
    for(const episode of readRuntimeState(runtime).records.weeklyEpisodes ?? [])
      for(const scene of episode.scenes) if(scene.coverReleaseId) covers.set(scene.coverReleaseId,scene);
    return `<details class="v2-details v2-release-archive"><summary>單曲發行紀錄（${releases.length} 張）</summary>
      ${releases.map(release => {
        const center = release.roster.find(member => member.isCenter);
        const cover=covers.get(release.id);
        return `<details name="v2-release-roster" data-release-id="${escapeAttribute(release.id)}">
          <summary>
            <span class="v2-release-title"><small>第 ${release.number} 張</small><strong>${escapeHtml(release.title)}</strong></span>
            <span class="v2-release-stat"><small>實際銷量</small>${release.sales === null ? '未有紀錄' : escapeHtml(release.sales) + ' 張'}</span>
            <span class="v2-release-stat"><small>C 位</small>${center ? escapeHtml(center.name) : '未有紀錄'}</span>
            <span class="v2-release-toggle">選拔 ${release.roster.length} 人</span>
          </summary>
          ${canReuse && release.roster.length ? '<button type="button" class="v2-secondary-button" data-v2-action="reuse-single-roster">沿用呢張選拔</button>' : ''}
          <h4>發行選拔名單（${release.roster.length} 人）</h4>${renderRosterList(release.roster)}
          ${cover?'<details><summary>出碟嗰日 · '+escapeHtml(cover.title)+'</summary>'+cover.lines.map(l=>'<p><strong>'+escapeHtml(l.name)+'</strong>　'+escapeHtml(l.text)+'</p>').join('')+'</details>':''}
        </details>`;
      }).join('')}</details>`;
  }

  function renderPerformers(row) {
    const settled = row.actual !== undefined;
    const performers = settled ? row.actualPerformers : row.performers;
    if (!performers?.length) return '';
    return `<h4>${settled ? '實際' : '預計'}${row.key === '單曲企劃' ? '選拔' : '出演'}名單（${performers.length} 人）</h4>
      ${renderRosterList(performers)}`;
  }

  function renderActivityComparison(rows) {
    if (!rows.length) return '';
    return `<section class="v2-activity-comparison"><h2>本週進階安排</h2>
      ${rows.map(row => `<article><h3>${escapeHtml(row.key)}</h3><dl>
        <div><dt>預計</dt><dd>${escapeHtml(row.value)}</dd></div>
        ${row.actual !== undefined ? `<div><dt>實際</dt><dd>${escapeHtml(row.actual)}</dd></div>` : ''}
      </dl>${renderPerformers(row)}</article>`).join('')}</section>`;
  }

  function renderPreview() {
    const preview = state.preview;
    if (fullWeek && state.editingPreview) return `<section class="v2-workflow"><span class="v2-section-kicker">安排預覽</span><h1>即場調整方案</h1><h2>上次預計結果</h2>${renderWeekForecast(preview)}${renderFullWeekEditor()}</section>`;
    return `
      <section class="v2-preview-layout">
        <div class="v2-preview-main">
          <span class="v2-section-kicker">安排預覽</span>
          <h1>${fullWeek ? '今週預計結果' : escapeHtml(preview.title)}</h1>
          ${followWeekCard(preview.followWeek,false,escapeHtml)}
          ${debutReport(preview.mcForecast, true, escapeHtml)}
          ${lastSlotReport(preview.lastSlot, true, escapeHtml)}
          ${fullWeek ? `<strong>${escapeHtml(preview.title)}</strong>${renderWeekForecast(preview)}${renderActivityComparison(preview.activityForecast)}` : ''}
          <p class="v2-lead">${escapeHtml(preview.summary)}</p>
          ${preview.metrics.length ? `
            <div class="v2-metric-grid">
              ${preview.metrics.slice(0, 3).map((metric) => `<div><small>${escapeHtml(metric.label)}</small><strong>${escapeHtml(metric.value)}</strong></div>`).join('')}
            </div>
          ` : ''}
          ${preview.injuryComparison?.length ? `<section aria-label="訓練受傷風險"><strong>今週訓練受傷風險</strong>
            <p data-v2-coach-preview>${renderAbilityChanges(preview.injuryComparison.find(row => row.selected)?.coachPreview ?? '')}</p>
            <p>${escapeHtml(preview.injuryComparison.find(row => row.selected)?.text ?? '')}</p>
            <details class="v2-details"><summary>比較及選擇教練</summary>
              ${preview.coachComparison.map((row, index) => `<p><strong>${row.selected ? '已選 · ' : ''}${escapeHtml(row.label)}</strong><br>
                本次簽約費 ${formatYen(row.fee)} · 週薪 ${formatYen(row.salary)}<br>${escapeHtml(row.text)}
                ${row.choice !== undefined && !row.selected ? `<br><button type="button" class="v2-secondary-button" data-v2-action="apply-coach-choice" data-value="${index}" aria-label="選用：${escapeAttribute(row.label)}">${row.fee ? '選用聘用方案' : '選用此方案'}</button>` : ''}</p>`).join('')}
            </details>
            <details class="v2-details"><summary>比較訓練、休息與醫療室</summary>
              ${preview.injuryComparison.map((row, index) => `<p><strong>${row.selected ? '已選 · ' : ''}${escapeHtml(row.label)}</strong><br>${escapeHtml(row.text)}
                ${row.choice && !row.selected ? `<br><button type="button" class="v2-secondary-button" data-v2-action="apply-risk-choice" data-value="${index}" aria-label="選用：${escapeAttribute(row.label)}">選用此方案</button>` : ''}</p>`).join('')}
            </details></section>` : ''}
          ${preview.outcomes.length ? `
            ${preview.activityForecast.length ? '<details class="v2-details v2-plan-breakdown"><summary>查看安排詳情及成員名單</summary>' : ''}
            <ul class="v2-effect-list">
              ${(fullWeek ? preview.outcomes : preview.outcomes.slice(0, 3)).map((item) => `<li>${ICONS.check}<span>${escapeHtml(item)}</span></li>`).join('')}
            </ul>${preview.activityForecast.length ? '</details>' : ''}
          ` : ''}
          ${preview.warning ? `<p class="v2-warning">${escapeHtml(preview.warning)}</p>` : ''}
        </div>
        <aside class="v2-preview-side">
          <span class="v2-speaker">營運顧問</span>
          <p>${escapeHtml(preview.note)}</p>
          <div class="v2-preview-actions">
            <button type="button" class="v2-secondary-button" data-v2-action="${fullWeek ? 'edit-preview' : 'back-to-plan'}">${fullWeek ? '即場調整方案' : '修改'}</button>
            <button type="button" class="v2-primary-button" data-v2-action="resolve-week">開始本週 ${ICONS.play}</button>
          </div>
          ${state.actionError ? renderInlineError(state.actionError) : ''}
        </aside>
      </section>
    `;
  }

  function renderFarewellBeat(scene, mentorName, eyebrow, index, origin = '', nextChapter = '') {
    const beat = scene.beats[index];
    const replay = Boolean(origin);
    const art = resolveStoryArt({...scene,key:'career'},index);
      const cast = [[scene.mentorId,mentorName],[scene.juniorId,scene.speaker]];
      const speaker = beat.role === 'pass' ? '交咪' : cast[beat.role === 'mentor' ? 0 : 1][1];
      return `<section class="v2-result v2-farewell"><small>${escapeHtml(eyebrow)}</small><h1>${escapeHtml(scene.replayTitle ?? mentorName+' 畢業公演')}</h1>
        <div class="v2-farewell-stage is-${beat.role}">${cast.filter(([id]) => id).map(([id,name]) => {
          const member = normalizedMembers.find(m=>m.id===id) ?? {label:name,image:readRuntimeState(runtime).members.byId[id]?.profile.image};
          return `<div>${renderMemberPortrait(member,'large',id)}<strong>${escapeHtml(name)}</strong></div>`;
        }).join('')}<img class="v2-farewell-backdrop" src="${escapeAttribute(art.background)}" alt="">
        <img class="${scene.backstageReplay ? 'v2-farewell-object' : 'v2-farewell-mic'}" src="${escapeAttribute(art.prop)}" alt=""></div>
        <aside class="v2-journal-highlight" aria-live="polite"><strong>${escapeHtml(speaker)}</strong><p>${escapeHtml(beat.text)}</p></aside>
        <button type="button" class="v2-primary-button" data-v2-action="${replay ? 'replay-next' : 'farewell-next'}">${index === scene.beats.length-1 ? (nextChapter ? escapeHtml(nextChapter) : replay ? '返回'+origin : '查看週報') : scene.backstageReplay ? '繼續' : beat.role === 'mentor' && scene.beats[index+1]?.role === 'pass' ? '交出咪高峰' : beat.role === 'pass' ? '聽後輩講' : '繼續'}</button></section>`;
  }

  function renderResult(finalWeek = false) {
    const result = state.result;
    const scene = result.seniorScene;
    const graduate = scene?.title === '畢業公演' && readRuntimeState(runtime).records?.hallOfFame?.find(row =>
      row.memberId === scene.mentorId && row.farewell?.eventId === scene.eventId);
    const ledger = fullWeek ? readRuntimeState(runtime).records?.achievements : null;
    const week = ledger?.weeks?.find(item => item.week === result.achievementWeek);
    const featured = week && ledger.unlocked.find(entry => entry.id === week.highlight.id);
    if (graduate && scene.beats?.[state.farewellBeat]) return renderFarewellBeat(scene, graduate.memberName, result.eyebrow, state.farewellBeat);
    return `
      <section class="v2-result ${result.success ? 'is-success' : 'is-soft'}">
        ${graduate ? '' : `<div class="v2-result-badge" aria-hidden="true">${result.success ? '✦' : '↗'}</div>`}
        <span class="v2-section-kicker">${escapeHtml(result.eyebrow)}</span>
        <h1>${escapeHtml(graduate ? graduate.memberName + ' 畢業公演' : result.title)}</h1>
        ${(result.weeklyEpisode?.scenes ?? []).map((chapter,index)=>chapter.coverReleaseId ?
          '<button data-v2-action="follow-scene" data-index="'+index+'" class="v2-secondary-button">出碟嗰日 · '+escapeHtml(chapter.title)+'</button>' : '').join('')}
        ${followWeekCard(result.followWeek,true,escapeHtml,result.weeklyEpisode)}
        ${sharedCastReport(result.weeklyEpisode,result.followWeek?.ids,escapeHtml)}
        ${fullWeek && !finalWeek ? followCard(readRuntimeState(runtime),escapeHtml,true) : ''}
        <p class="v2-lead">${escapeHtml(graduate ? (graduate.farewell.successorId ? scene.speaker + ' 接咪' : graduate.memberName + ' 親自道別') : result.summary)}</p>
        ${result.incomingMail.length ? `<aside class="v2-journal-highlight"><strong>收到 ${result.incomingMail.length} 封短訊</strong>${result.incomingMail.map(mail => `<p>${escapeHtml(mail.sender)} · ${escapeHtml(mail.title)}</p>`).join('')}<button data-v2-action="open-pulse" class="v2-secondary-button">開啟後台電話</button></aside>` : ''}
        ${debutReport(result.mcDebut, false, escapeHtml)}
        ${lastSlotReport(result.lastSlot, false, escapeHtml)}
        ${result.weeklyEpisode ? '<button data-v2-action="episode-result" class="v2-secondary-button">重看本週劇情</button>' : ''}
        ${result.scenes?.length ? '<button data-v2-action="replay-week" class="v2-secondary-button">重播本週活動</button>' : ''}
        ${result.seniorScene ? `<aside class="v2-journal-highlight"><small>${escapeHtml(result.seniorScene.title)}</small><strong>${escapeHtml(result.seniorScene.speaker)}</strong><p>「${escapeHtml(result.seniorScene.line)}」</p></aside>` : ''}
        ${result.seniorScene?.backstage ? `<details class="v2-details"><summary>散場後 · ${escapeHtml(result.seniorScene.backstage.title)}</summary>
          ${result.seniorScene.backstage.beats.map(b => `<p><strong>${escapeHtml(readRuntimeState(runtime).members.byId[b.role === 'mentor' ? result.seniorScene.mentorId : result.seniorScene.juniorId]?.profile.name_ja)}</strong>「${escapeHtml(b.text)}」</p>`).join('')}</details>` : ''}
        ${result.assessmentScene ? `<aside class="v2-journal-highlight"><small>${escapeHtml(result.assessmentScene.title)}</small>${storyFigure({...result.assessmentScene,key:'assessment'})}<strong>${escapeHtml(result.assessmentScene.speaker)}</strong><p>「${escapeHtml(result.assessmentScene.line)}」</p></aside>` : ''}
        ${featured ? `<aside class="v2-journal-highlight" aria-label="本週成就">
          <small>第 ${escapeHtml(week.week)} 週成就</small><strong>${escapeHtml(featured.title)}</strong>
          <p>${escapeHtml(week.highlight.reason)}</p>
          <button type="button" class="v2-text-button" data-v2-action="navigate-tab" data-tab="journal">${week.ids.length > 1 ? `另有 ${week.ids.length - 1} 項 · ` : ''}查看製作人手帳</button>
        </aside>` : ''}
        ${graduate ? `<h2>${escapeHtml(result.title)}</h2><p>${escapeHtml(result.summary)}</p>` : ''}
        ${renderActivityComparison(result.activityComparison)}
        ${result.responseReport && (result.responseReport.id !== result.voiceReflection?.id || result.responseReport.key !== result.voiceReflection?.key) ? renderMemberVoice(result.responseReport) : ''}
        ${result.memberVoice ? renderMemberVoice(result.memberVoice) : ''}
        ${result.voiceReflection ? renderMemberVoice(result.voiceReflection) : ''}
        ${result.everydayStory ? renderEverydayStory(result.everydayStory) : ''}
        ${result.comparison.length ? `<table class="v2-week-comparison"><caption>預計與實際結果</caption>
          <thead><tr><th>項目</th><th>預計</th><th>實際</th></tr></thead>
          <tbody>${result.comparison.map(row => `<tr><th scope="row">${escapeHtml(row.label)}</th><td>${escapeHtml(row.value)}</td><td>${escapeHtml(row.actual)}</td></tr>`).join('')}</tbody></table>` : ''}
        ${!result.recap.length || result.assessmentScene || result.seniorScene ? '<div class="v2-result-stage" data-v2-inline-scene aria-hidden="true"></div>' : ''}
        ${result.reaction ? `<blockquote><span>${escapeHtml(result.reactionAvatar)}</span><p>${escapeHtml(result.reaction)}</p></blockquote>` : ''}
        ${result.metrics.length ? `
          <div class="v2-metric-grid">
            ${result.metrics.slice(0, 3).map((metric) => `<div><small>${escapeHtml(metric.label)}</small><strong>${escapeHtml(metric.value)}</strong></div>`).join('')}
          </div>
        ` : ''}
        ${result.abilityReport ? `<section class="v2-ability-report"><h2>${escapeHtml(result.abilityReport.name)} · 本週能力變化</h2><dl>${result.abilityReport.rows.map(row => `<dt>${escapeHtml(row.label)}</dt><dd>${renderAbilityChanges(row.text)}</dd>`).join('')}</dl></section>` : ''}
        ${result.goodsRecap ? `<p class="v2-goods-progress"><strong>${escapeHtml(result.goodsRecap.label)}</strong> · ${escapeHtml(result.goodsRecap.text)}</p>` : ''}
        ${result.recap.length ? `
          <details class="v2-details v2-week-recap">
            <summary>點解會有呢個結果？</summary>
            <dl>${result.recap.map(({ label, text }) => `<dt>${escapeHtml(label)}</dt><dd>${label === '能力' || label.startsWith('生涯後段 ·') ? renderAbilityChanges(text) : escapeHtml(text)}</dd>`).join('')}</dl>
          </details>
        ` : ''}
        ${result.unlock ? `<div class="v2-unlock"><span aria-hidden="true">🎁</span><span><small>新增回憶</small><strong>${escapeHtml(result.unlock)}</strong></span></div>` : ''}
        ${renderReleaseArchive()}
        ${fullWeek ? `<p class="v2-save-note" role="status">${state.recoveredSave ? '已從上一個可用存檔恢復進度。' : '已自動儲存'}</p>` : ''}
        ${state.actionError ? renderInlineError(state.actionError) : ''}
        ${finalWeek ? '<button type="button" class="v2-primary-button" data-v2-action="open-career-review">查看任期回顧</button>' :
          `<button type="button" class="v2-primary-button" data-v2-action="next-briefing">查看下一週 ${ICONS.arrow}</button>`}
      </section>
    `;
  }

  function replayButton(mentorId, eventId) {
    const record = careerLogs(readRuntimeState(runtime).records).find(log => log.memberId === mentorId);
    const scene = record?.scenes.find(s => s.eventId === eventId && s.title === '畢業公演' && s.beats?.length);
    return scene ? `<button class="v2-secondary-button" type="button" data-v2-action="replay-farewell" data-mentor="${escapeAttribute(mentorId)}" data-event="${escapeAttribute(eventId)}">${scene.juniorId ? '重播畢業接咪' : '重播畢業公演'}</button>` : '';
  }

  function lessonChapters(record, lesson, title) {
    const scene = record.scenes.find(s => s.eventId === lesson.eventId && s.juniorId === lesson.juniorId);
    if (!scene) return [];
    const speaker = lesson.juniorName ?? readRuntimeState(runtime).members.byId[lesson.juniorId]?.profile.name_ja;
    const performance = {...scene, speaker, replayTitle:title, caption:`${lesson.date} · ${lesson.title ?? '週末公演'}`,
      beats:[{role:lesson.role === 'soloMC' ? 'junior' : 'mentor', text:scene.line}]};
    return scene.backstage ? [performance, {...performance, eventId:lesson.eventId+'-backstage',
      backstageReplay:true, replayTitle:scene.backstage.title, caption:lesson.date+' · 散場後', beats:scene.backstage.beats}] : [performance];
  }

  function reviewChapters(record, eventId, juniorId) {
    const farewell = record.scenes.find(s => s.eventId === eventId && s.title === '畢業公演' && s.beats?.length);
    if (farewell) return [farewell];
    const lesson = record.lessons.find(l => l.eventId === eventId && l.juniorId === juniorId);
    return lesson ? lessonChapters(record, lesson, lesson.role === 'soloMC' ? '獨立主持 MC' : '同台練接咪') : [];
  }

  function careerReplayLink({mentorId, juniorId, eventId}) {
    const record = careerLogs(readRuntimeState(runtime).records).find(log => log.memberId === mentorId);
    const scene = record && reviewChapters(record, eventId, juniorId)[0];
    if (!scene) return '';
    return `<button type="button" class="v2-secondary-button" data-v2-action="replay-farewell" data-review-replay
      data-mentor="${escapeAttribute(mentorId)}" data-junior="${escapeAttribute(juniorId)}" data-event="${escapeAttribute(eventId)}">
      重播第 ${escapeHtml(scene.week)} 週 · ${escapeHtml(scene.replayTitle ?? scene.title)}</button>`;
  }

  function pairChapters(record, juniorId) {
    const lessons = record.lessons.filter(l => l.juniorId === juniorId);
    const chapters = [];
    for (const lesson of new Set([lessons[0], lessons.find(l => l.role === 'soloMC')])) {
      if (!lesson) continue;
      chapters.push(...lessonChapters(record, lesson, lesson.role === 'soloMC' ? '首次獨立 MC' : '首次合作'));
    }
    const ending = record.scenes.find(s => s.title === '畢業公演' && s.juniorId === juniorId && s.beats?.length);
    if (ending) {
      const hall = readRuntimeState(runtime).records.hallOfFame.find(row => row.memberId === record.memberId && row.farewell?.eventId === ending.eventId);
      if (hall) chapters.push({...ending, caption:hall.farewell.date});
    }
    return chapters;
  }

  function pairReplayLinks(record) {
    return [...new Set(record.lessons.map(l=>l.juniorId))].map(id=>{
      const chapters = pairChapters(record,id);
      const links = chapters.filter(c=>c.replayTitle && !c.backstageReplay).map(c=>`<button type="button" class="v2-secondary-button" data-v2-action="replay-farewell" data-mentor="${escapeAttribute(record.memberId)}" data-junior="${escapeAttribute(id)}" data-event="${escapeAttribute(c.eventId)}">由${escapeHtml(c.replayTitle)}開始</button>`).join(' ');
      return links ? `<details class="v2-details"><summary>${escapeHtml(record.name)} × ${escapeHtml(chapters[0].speaker)} · 配對重播</summary>${links}</details>` : '';
    }).join('');
  }

  function openFarewellReplay(control) {
    const record = careerLogs(readRuntimeState(runtime).records).find(log => log.memberId === control.dataset.mentor);
    if (!record) return;
    const pair = control.dataset.junior;
    const fromReview = control.hasAttribute('data-review-replay');
    const chapters = fromReview ? reviewChapters(record, control.dataset.event, pair)
      : pair ? pairChapters(record,pair) : record.scenes.filter(s => s.title === '畢業公演' && s.beats?.length);
    let chapter = chapters.findIndex(s=>s.eventId === control.dataset.event);
    if (chapter < 0) return;
    const origin = fromReview ? '任期回顧' : state.activeSection === 'members' ? '名人堂' : '製作人手帳';
    const dialog = documentRef.createElement('dialog');
    const scrollPositions = [];
    for (let node = control.parentElement; node; node = node.parentElement) {
      if (node.scrollHeight > node.clientHeight) scrollPositions.push([node,node.scrollTop]);
    }
    dialog.className = 'v2-replay-dialog';
    dialog.setAttribute('aria-label',pair ? '配對重播' : '重播畢業接咪');
    let index = 0;
    function draw() {
      const scene = chapters[chapter], next = chapters[chapter+1];
      dialog.innerHTML = renderFarewellBeat(scene, record.name, scene.caption ?? `第 ${scene.week} 週 · 重播`, index, origin, next && ('下一場 · '+(next.replayTitle ?? '畢業交咪')));
    }
    dialog.addEventListener('click', event => {
      if (!event.target.closest('[data-v2-action="replay-next"]')) return;
      event.stopPropagation();
      if (++index === chapters[chapter].beats.length) {
        if (++chapter === chapters.length) { dialog.close(); return; }
        index = 0;
      }
      draw();
      dialog.querySelector('button').focus({preventScroll:true});
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      control.focus({preventScroll:true});
      for (const [node,top] of scrollPositions) node.scrollTop = top;
    }, {once:true});
    root.append(dialog);
    draw();
    dialog.showModal();
  }

  function showEpisode(episode, options) {
    openEpisode(root,episode,{playSound:stageProps.play,stories:readRuntimeState(runtime).records.memberVoices?.stories,...options});
  }

  function storyFigure(story, beat = 0, options = {}) {
    const {background, prop} = resolveStoryArt(story,beat,{thumbnail:true,...options});
    if (!background) return '';
    return `<figure class="v2-story-figure"><img class="v2-everyday-place" loading="lazy" alt="" src="${escapeAttribute(background)}">
      ${prop ? `<img class="v2-everyday-prop" loading="lazy" alt="" src="${escapeAttribute(prop)}">` : ''}</figure>`;
  }

  function renderMemberVoice(story) {
    const reply = story.reply;
    const attempts = reply ? [reply, ...(reply.encore ? [reply.encore] : []), ...(reply.followups ?? [])] : [];
    return `<article class="v2-details"><small>成員心聲 · 第 ${escapeHtml(story.week)} 週 · ${escapeHtml(story.detail)}</small><h3>${escapeHtml(story.title)}</h3>${storyFigure({key:'voice-'+story.key})}<p><strong>${escapeHtml(story.name)}</strong>「${escapeHtml(story.text)}」</p>
      ${attempts.map((attempt,index) => `<section class="v2-voice-attempt">
        ${storyFigure({key:'voice-'+story.key},0,{attempt})}
        <p><strong>第 ${escapeHtml(attempt.week)} 週 · ${index === 0 ? '你嘅安排' : '再跟進'}</strong>　${escapeHtml(attempt.label)}<br>${escapeHtml(attempt.detail)}</p>
        ${attempt.curtainMc ? `<strong>謝幕 MC · ${escapeHtml(story.name)}</strong>${[attempt.curtainMc.opening,attempt.curtainMc.moment,attempt.curtainMc.ending].map(line=>`<p>${escapeHtml(line)}</p>`).join('')}` : ''}
        ${attempt.reflectionWeek ? `${['audience','variety'].includes(story.key) && attempt.completed !== false ? storyFigure({key:'voice-'+story.key},0,{attempt,reflection:true}) : ''}<p><strong>第 ${escapeHtml(attempt.reflectionWeek)} 週 · ${escapeHtml(story.name)}</strong>「${escapeHtml(attempt.text)}」</p>` : ''}
      </section>`).join('')}
      ${reply?.farewell ? `<p><strong>${escapeHtml(reply.farewell.date)} · 畢業公演</strong>「${escapeHtml(reply.farewell.text)}」</p>` : ''}</article>`;
  }

  function renderEverydayStory(story) {
    return `<details class="v2-details v2-everyday"><summary>第 ${escapeHtml(story.week)} 週 · ${escapeHtml(story.title)}</summary>
      ${storyFigure(story)}
      <small>${escapeHtml(story.detail)}${story.recalls ? ` · 續第 ${escapeHtml(story.recalls.week)} 週《${escapeHtml(story.recalls.title)}》` : ''}</small>${story.lines.map(l=>`<p><strong>${escapeHtml(l.name)}</strong>「${escapeHtml(l.text)}」</p>`).join('')}</details>`;
  }

  function renderProducerJournal(review) {
    const pairs = journalScenePairs(readRuntimeState(runtime).records.weeklyEpisodes);
    const stories = journalEnsembleStories(readRuntimeState(runtime).records.weeklyEpisodes);
    const ensemble = stories.filter(story=>!story.scenes[0].memory?.sharedCast);
    const assessment = readRuntimeState(runtime).records?.traineeAssessment;
    const seniors = careerLogs(readRuntimeState(runtime).records);
    const ledger = readRuntimeState(runtime).records?.achievements;
    const entries = new Map((ledger?.unlocked ?? []).map(entry => [entry.id, entry]));
    const definitions = new Map(ACHIEVEMENT_DEFINITIONS.map(item => [item.id, item]));
    const weeks = [...(ledger?.weeks ?? [])].reverse();
    const grouped = new Set(weeks.flatMap(week => week.ids));
    const earlier = [...entries.keys()].filter(id => !grouped.has(id));
    function awardList(ids, highlight) {
      return `<ul class="v2-journal-awards">${ids.filter(id => entries.has(id)).map(id => {
        const entry = entries.get(id);
        const definition = definitions.get(id);
        return `<li><strong>${escapeHtml(entry.title)}</strong><small>${escapeHtml(definition?.categoryLabel ?? '')}</small>
          <p>${escapeHtml(definition?.description ?? '')}</p>
          ${highlight?.id === id ? `<p>本週精選 · ${escapeHtml(highlight.reason)}</p>` : ''}</li>`;
      }).join('')}</ul>`;
    }
    return `<section class="v2-simple-page v2-journal"><h1>製作人手帳</h1>
      ${careerJournalEntry(review, escapeHtml)}
      ${domeMode ? domeJournal(facade.getDomeReviews(), escapeHtml) : ''}
      ${debutJournal(readRuntimeState(runtime).records.mcDebuts, escapeHtml)}
      ${lastSlotJournal(facade.getLastSlotStory?.(), escapeHtml)}
      ${quarterJournal(readRuntimeState(runtime).records.quarterShows,escapeHtml)}
      ${sharedCastJournal(stories,escapeHtml)}
      ${ensemble.length ? `<details class="v2-details" data-ensemble-journal><summary>劇場群像</summary>
        ${ensemble.map(story => `<article><h3>${escapeHtml(story.title)}</h3>
          <p>${story.scenes.map(scene => '第 ' + escapeHtml(scene.chapterWeek) + ' 週 · ' + escapeHtml(scene.title)).join(' ／ ')}</p>
          ${story.id === 'center-peers' && readRuntimeState(runtime).records.peerNotebook ? '<details><summary>排練簿入面嘅安排</summary>'+notebookJournal(readRuntimeState(runtime).records.peerNotebook).map(note=>'<p>'+escapeHtml(note)+'</p>').join('')+'</details>' : ''}
          ${!['audience-postcard','street-piano','street-sewing'].includes(story.id) && story.scenes.at(-1).journalHint ? '<p>'+escapeHtml(story.scenes.at(-1).journalHint)+'</p>' : ''}
          <button type="button" class="v2-secondary-button" data-v2-action="replay-ensemble" data-story="${escapeAttribute(story.id)}">${story.scenes.length > 2 ? '連續重播 '+story.scenes.length+' 幕' : story.scenes.length === 2 ? '連續重播兩幕' : '重播第一幕'}</button></article>`).join('')}</details>` : ''}
      ${readRuntimeState(runtime).records.weeklyEpisodes?.length ? `<details class="v2-details"><summary>每週劇情</summary>${[...readRuntimeState(runtime).records.weeklyEpisodes].reverse().map(e=>`<p><button class="v2-secondary-button" data-v2-action="episode-journal" data-week="${escapeAttribute(e.week)}">第 ${escapeHtml(e.week)} 週 · ${escapeHtml(e.scenes[0].title)}</button></p>`).join('')}</details>` : ''}
      ${pairs.length ? `<details class="v2-details"><summary>日常後續</summary>${pairs.map(({origin,first,episode,sequel})=>
        `<article><h3>${escapeHtml(first.lines[0].name)} × ${escapeHtml(first.lines[1].name)}</h3>
          <div class="v2-pair-art"><div>${storyFigure(first)}<small>第 ${escapeHtml(origin.week)} 週 · ${escapeHtml(origin.date)}</small><p>${escapeHtml(first.title)}</p></div>
          <div>${storyFigure(sequel,sequel.lines.length-1)}<small>第 ${escapeHtml(episode.week)} 週 · ${escapeHtml(episode.date)}</small><p>${escapeHtml(sequel.title)}</p></div></div>
          <button class="v2-secondary-button" data-v2-action="replay-daily-pair" data-week="${escapeAttribute(episode.week)}" data-origin-key="${escapeAttribute(first.key)}">連續重播兩幕</button></article>`).join('')}</details>` : ''}
      <p class="v2-lead">已達成 ${entries.size} 項成就</p>
      ${readRuntimeState(runtime).records.memberVoices?.stories.length ? `<details class="v2-details"><summary>成員心聲</summary>${[...readRuntimeState(runtime).records.memberVoices.stories].reverse().map(renderMemberVoice).join('')}</details>` : ''}
      ${readRuntimeState(runtime).records.everydayStories?.length ? `<details class="v2-details"><summary>成員日常</summary>${[...readRuntimeState(runtime).records.everydayStories].reverse().map(renderEverydayStory).join('')}</details>` : ''}
      ${seniors.filter(log => log.scenes.length).map(senior => `<details class="v2-details"><summary>${escapeHtml(senior.name)} · 生涯手記</summary>
        ${pairReplayLinks(senior)}
        ${senior.lessons.map(l => `<p>${senior.lessons.find(row => row.juniorId === l.juniorId) === l ? '首次合作' : l.role === 'soloMC' ? (senior.lessons.find(row => row.juniorId === l.juniorId && row.role === 'soloMC') === l ? '首次獨立 MC' : '獨立 MC') : '同台練習'} · ${escapeHtml(l.date)} · 《${escapeHtml(l.title ?? '週末公演')}》 · ${escapeHtml(senior.name)} × ${escapeHtml(l.juniorName ?? readRuntimeState(runtime).members.byId[l.juniorId]?.profile.name_ja ?? l.juniorId)}</p>`).join('')}
        ${senior.scenes.map(s => `<h3>第 ${escapeHtml(s.week)} 週 · ${escapeHtml(s.title)}</h3><p>${escapeHtml(s.speaker)}「${escapeHtml(s.line)}」</p>${s.title === '畢業公演' ? replayButton(senior.memberId,s.eventId) : ''} `).join('')}</details>`).join('')}
      ${assessment?.scenes?.length ? `<details class="v2-details"><summary>${escapeHtml(assessment.name)} · 昇格考察紀錄</summary>
        ${assessment.scenes.map(scene => `<h3>第 ${escapeHtml(scene.week)} 週 · ${escapeHtml(scene.title)}</h3><p>${escapeHtml(scene.speaker)}「${escapeHtml(scene.line)}」</p>`).join('')}</details>` : ''}
      ${entries.size ? '' : '<p>完成一週安排後，達成的成就會記在這裡。</p>'}
      ${weeks.map((week, index) => `<details class="v2-details" ${index === 0 ? 'open' : ''}>
        <summary>第 ${escapeHtml(week.week)} 週 · ${week.ids.length} 項成就</summary>
        <p>${escapeHtml(week.date)} 結算 · 焦點成員 ${escapeHtml(week.focus)}</p>
        <p>${escapeHtml(week.decision)}</p>
        ${awardList([week.highlight.id, ...week.ids.filter(id => id !== week.highlight.id)], week.highlight)}
        <details class="v2-details"><summary>查看第 ${escapeHtml(week.week)} 週週報</summary>
          <strong>${escapeHtml(week.headline)}</strong>
          <dl>${week.recap.map(row => `<dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.text)}</dd>`).join('')}</dl>
        </details></details>`).join('')}
      ${earlier.length ? `<details class="v2-details" ${weeks.length ? '' : 'open'}><summary>以往存檔 · ${earlier.length} 項成就</summary>${awardList(earlier)}</details>` : ''}
    </section>`;
  }

  function pulseFollowups(source) {
    return [
      ...source.followupGroups,
      { key: 'careId', label: '成員倦怠', members: source.burnoutMembers },
      { key: 'gradId', label: '畢業風險', members: source.graduationRisks.map(m => ({
        id: m.id, label: m.name, riskScore:m.graduationRisk,
      })) },
    ].filter(group => group.members.length);
  }

  async function openPulseFollowup(key, id) {
    if (state.flowPhase === 'result') await loadBriefing(true);
    if (state.disposed || state.activeTabs.hq !== 'pulse' || state.activeSection !== 'hq' || state.briefingStatus !== 'ready') return;
    const brief = state.briefing;
    if (brief.locked) return;
    const crisis = key === 'offer' ? brief.offers.find(o => o.id === id) : key === 'crisis' && brief.crises.find(event => event.id === id);
    const group = pulseFollowups(brief).find(item => item.key === key);
    if (!crisis) {
      if (!group?.members.some(member => member.id === id)) return;
      if (key === 'gradId' && state.plan.gradId !== id) state.plan.gradAction = '';
      state.plan[key] = id;
    }
    state.preview = null;
    state.editingPreview = false;
    state.actionError = '';
    state.flowPhase = 'plan';
    state.activeTabs.hq = 'briefing';
    render();
    root.querySelector('[data-v2-advanced]').open = true;
    let target;
    if (crisis) {
      const panel = [...root.querySelectorAll('[data-crisis-panel]')].find(item => item.dataset.crisisPanel === id);
      panel.open = true;
      target = panel.querySelector('select,input:checked');
    } else {
      target = root.querySelector(`[data-member-picker="${key}"] > summary`);
    }
    revealWork(target);
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center' });
    announce(crisis ? `已展開「${crisis.title}」嘅處理方法。` : `已選好${group.label}跟進成員。`);
  }

  function renderPulse(hud) {
    if (fullWeek && facade.getPulse) {
      const pulse = facade.getPulse();
      const groups = pulseFollowups(pulse);
      const canPlan = state.briefingStatus === 'ready' && !pulse.locked &&
        !['preview-loading', 'resolve-loading'].includes(state.flowPhase);
      return `<section class="v2-simple-page v2-pulse"><header><span class="v2-section-kicker">${escapeHtml(hud.weekLabel)}</span><h1>營運脈搏</h1></header>
        <dl class="v2-pulse-totals">
          <div><dt>營運資金</dt><dd>${escapeHtml(formatYen(pulse.funds))}</dd></div>
          <div><dt>粉絲總數</dt><dd>${escapeHtml(pulse.fans.toLocaleString('zh-HK'))}</dd></div>
        </dl>
        <section><h2>後台短訊</h2>${pulse.offers.map(o => `<div class="v2-details"><small>${escapeHtml(o.sender)}</small><p>${escapeHtml(o.title)} · ${escapeHtml(o.date)}</p>${canPlan ? `<button data-v2-action="pulse-followup" data-key="offer" data-id="${escapeAttribute(o.id)}">查看邀請</button>` : ''}</div>`).join('')}${pulse.crises.length ? pulse.crises.map(event =>
          `<div class="v2-details v2-pulse-crisis">${canPlan
            ? `<button type="button" data-v2-action="pulse-followup" data-key="crisis" data-id="${escapeAttribute(event.id)}">${escapeHtml(event.title)} ${ICONS.arrow}</button>`
            : `<strong>${escapeHtml(event.title)}</strong>`}<p>${escapeHtml(event.description)}</p></div>`
        ).join('') : '<p>本週暫無待處理危機。</p>'}</section>
        <section><h2>成員跟進</h2>${groups.length ? groups.map(group =>
          `<details class="v2-details"><summary>${escapeHtml(group.label)}（${group.members.length} 人）</summary>
            <ul>${group.members.map(member => `<li>${canPlan
              ? `<button type="button" data-v2-action="pulse-followup" data-key="${escapeAttribute(group.key)}" data-id="${escapeAttribute(member.id)}">${escapeHtml(member.label)} ${riskBadge(member.riskScore)} ${ICONS.arrow}</button>`
              : escapeHtml(member.label)}</li>`).join('')}</ul></details>`
        ).join('') : '<p>本週暫無需要跟進嘅成員。</p>'}</section>
        ${pulse.project ? `<section><h2>製作中單曲</h2><p>${escapeHtml(pulse.project.title)} · ${escapeHtml(pulse.project.stage)}</p></section>` : ''}
        ${renderCareerSwitch()}
      </section>`;
    }
    const brief = state.briefing;
    const signals = brief?.signals?.length ? brief.signals : [
      { label: '待辦', value: `${hud.noticeCount}` },
      { label: '名冊', value: `${normalizedMembers.length}` },
      { label: '節奏', value: '穩定' },
    ];
    return `
      <section class="v2-simple-page">
        <span class="v2-section-kicker">營運總部</span>
        <h1>現在的脈搏</h1>
        <div class="v2-metric-grid">
          ${signals.slice(0, 4).map((signal) => `<div><small>${escapeHtml(signal.label)}</small><strong>${escapeHtml(signal.value)}</strong></div>`).join('')}
        </div>
        <details class="v2-details v2-wide-details">
          <summary>這頁之後會放甚麼？</summary>
          <p>飯圈趨勢、成員狀態與財務警號會在這裡聚合；平時只顯示需要你處理的項目。</p>
        </details>
      </section>
    `;
  }

  async function openManagementPlan(tab, memberId, work) {
    const origin = state.activeSection;
    if (state.flowPhase === 'result') await loadBriefing(true);
    if (state.activeSection !== origin || state.activeTabs[origin] !== tab || state.briefingStatus !== 'ready' || state.briefing.locked) return;
    if (tab === 'goods' && Object.hasOwn(GOODS_SAMPLES, work) && state.briefing.goods?.cost) {
      state.plan.goodsSample = work;
      state.plan.startGoods = true;
    }
    if (memberId) {
      if (!state.briefing.focusMembers.some(m => m.id === memberId)) return;
      if (state.plan.focusMemberId !== memberId) state.plan.contentLead = '';
      state.plan.focusMemberId = memberId;
    }
    state.flowPhase = 'plan';
    state.preview = null;
    state.editingPreview = false;
    state.actionError = '';
    state.activeSection = 'hq';
    state.activeTabs.hq = 'briefing';
    render();
    if (memberId) {
      root.querySelector('[data-member-picker="focusMemberId"] > summary')?.focus();
      return;
    }
    if (work === 'lastSlot') {
      const panel = root.querySelector('[data-last-slot-editor]');
      if (panel) {
        revealWork(panel);
        panel.scrollIntoView({block:'center'});
        panel.querySelector('select,button')?.focus({preventScroll:true});
      }
      return;
    }
    const target = root.querySelector(tab === 'promotion' && work === 'career'
      ? '[data-member-picker="career"] > summary' : MANAGEMENT_TARGETS[tab]);
    if (target) {
      revealWork(target);
      for (let panel = target.closest('details'); panel; panel = panel.parentElement.closest('details')) panel.open = true;
      target.focus();
      target.scrollIntoView({ block: 'center' });
    }
  }

  function renderManagement(tab) {
    const game = readRuntimeState(runtime);
    const canPlan = !game.flags?.runState?.locked && state.briefingStatus === 'ready' &&
      !['preview-loading','resolve-loading'].includes(state.flowPhase);
    const locations = {live:'thumbs/34-theater-stage-left.webp', single:'thumbs/12-senbatsu-wide.webp',
      promotion:'thumbs/16-official-social.webp', training:'thumbs/26-rehearsal-formation.webp',
      facilities:'thumbs/27-backstage-doors.webp', staff:'thumbs/02-choreography-review.webp', finance:'thumbs/08-producer-meeting.webp'};
    const heading = title => locations[tab]
      ? `<header class="v2-workplace-heading">${sceneImage(locations[tab], '')}<h1>${title}</h1></header>` : `<h1>${title}</h1>`;
    const page = (title, body, action = '') => `<section class="v2-simple-page v2-management">${heading(title)}
      ${action && canPlan
        ? `<button class="v2-primary-button" type="button" data-v2-action="management-plan" data-sfx="${LOCATION_SOUNDS[tab]}" data-tab-id="${tab}">${action}</button>` : ''}${body}</section>`;
    const entry = (title, text) => `<article><h2>${escapeHtml(title)}</h2><p>${escapeHtml(text)}</p></article>`;
    if (tab === 'live') {
      const shows = [...(game.records.liveHistory ?? [])].reverse();
      return page('劇場公演', '<h2>本週演出表</h2><ul class="week-bills">' + (state.briefing?.weekProgram ?? []).map(slot => `<li><time>${slot.date} · ${slot.time}</time><strong>${slot.title}</strong><small>${slot.size} 人</small></li>`).join('') + '</ul>' + (canPlan
          ? '<button type="button" class="v2-desk-action" data-v2-action="management-plan" data-tab-id="live" data-sfx="pencil-check"><img src="./assets/theater-props/sprites/setlist.png" alt=""><span>公演曲順表<small>排日期、曲順及出演陣容</small></span></button>' : '') +
        stageProps.shelf(['ticket','penlight','silverLight','theaterPass','letter'], '劇場前台') +
        (shows.length ? '<h2>公演紀錄</h2>' + shows.map(show => `<details class="v2-details"><summary>${escapeHtml(show.dateKey)} · ${escapeHtml(show.title)}</summary>
          <p>出演 ${show.performerCount} 人 · 入場 ${show.attendance} 人次</p>
          ${show.setlist ? '<h3>公演曲順</h3><ol>' + show.setlist.split('\n').filter(Boolean).map(song => '<li>' + escapeHtml(song) + '</li>').join('') + '</ol>' : ''}
          ${show.performerIds?.length ? renderRosterList(show.performerIds.map(id => ({id, name:game.members.byId[id]?.profile?.name_ja || id}))) : ''}</details>`).join('') : '<p>公演結算後可查看演出紀錄。</p>'));
    }
    if (tab === 'single') {
      const project = facade.getBusinessSingle();
      const story = facade.getLastSlotStory?.();
      const pending = ['booked','selection'].includes(story?.status);
      const heldDraft = pending ? entry(story.singleTitle,'單曲草案 · 等候簽定最後一個選拔位') : '';
      const liveBrief = story ? {...state.briefing,lastSlot:{story}} : state.flowPhase !== 'result' ? state.briefing : null;
      return page('單曲企劃', (project ? entry(project.title, project.stage) + renderRosterList(project.roster) : heldDraft || '<p>目前未有製作中嘅單曲。</p>') +
        (canPlan ? lastSlotCard(liveBrief, escapeHtml) : '') +
        renderReleaseArchive(), project || pending ? '' : '安排新單曲');
    }
    if (tab === 'promotion') {
      const jobs = [...(game.records.jobHistory ?? [])].reverse();
      const status = { completed: '已完成', cancelled: '已取消', partial: '部分完成' };
      const upcoming = game.schedules.calendar.filter(job => job.kind === SCHEDULE_KIND.job && isEntryActive(job) && state.briefing?.weekDates.includes(job.dateKey))
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
      const career = state.briefing?.followupGroups.find(group => group.key === 'career');
      return page('外部通告', (canPlan && career?.members.length ? '<button type="button" class="v2-secondary-button" data-v2-action="management-plan" data-tab-id="promotion" data-work="career" data-sfx="message-sent">安排成員個人通告</button>' : '') +
        '<h2>本週通告表</h2>' + (upcoming.map(job => entry(job.title, [job.dateKey, ...(job.memberIds ?? []).map(id => game.members.byId[id]?.profile?.name_ja || id)].join(' · '))).join('') || '<p>暫無已排期通告。</p>') +
        stageProps.shelf(['newspaper','handshake'], '通告工作物品') +
        (jobs.length ? `<details class="v2-details"><summary>已結算通告（${jobs.length}）</summary>${jobs.map(job => entry(job.title, `${job.dateKey} · ${status[job.status] ?? job.status} · 參與 ${job.participantCount} 人`)).join('')}</details>` : ''), '安排本週拍攝');
    }
    if (tab === 'goods') {
      const goods = facade.getGoods();
      return page('周邊開發', stageProps.shelf(['photo','tshirt','badge','uchiwa','towel','standee','portraitTee','slogan','frame'], '物販櫃枱 · 查看樣辦') + '<button hidden data-sample-project type="button" class="v2-secondary-button" data-v2-action="sample-project"></button>' +
        (game.goods.inventory ?? []).filter(item => item.projectId?.startsWith('v2_full_week_photo_')).map(item => entry(item.title, `製作 ${item.totalProduced} 件 · 已售 ${item.soldUnits} 件 · 庫存 ${item.remainingUnits} 件`)).join('') + entry(goods.title, goods.text || `開發首週費用 ${formatYen(goods.cost)}`), goods.cost ? '安排周邊企劃' : '');
    }
    if (tab === 'facilities') {
      const { facilityCards, weeklyFacilityUpkeep } = facade.getFacilities();
      return page('設施', `<p>每週設施維護費 <strong>${formatYen(weeklyFacilityUpkeep)}</strong></p>` +
        facilityCards.map(card => entry(`${card.label} Lv.${card.level}`, `${card.effect.label} ${card.effect.display} · ${card.isMaxed ? '已達最高等級' : '升級費 ' + formatYen(card.nextCost)}`)).join(''), state.briefing?.facilities.length ? '安排設施升級' : '');
    }
    if (tab === 'training') {
      const brief = state.briefing;
      const focus = brief?.focusMembers.find(member => member.id === state.plan.focusMemberId);
      const intensity = brief?.activities.find(item => item.id === state.plan.headlineActivityId);
      const rest = brief?.supportActions.find(item => item.id === state.plan.supportActionId);
      return page('訓練場', entry('本週練習安排', [focus?.label, intensity?.label, rest?.label].filter(Boolean).join(' · ') || '尚未安排本週練習。'), '安排練習與休息');
    }
    if (tab === 'staff') {
      const staff = game.staff.allIds.map(id => game.staff.byId[id]);
      return page('職員', staff.length ? staff.map(person => entry(person.profile.name || person.id, `${person.profile.role} · 週薪 ${formatYen(person.status.salary)}`)).join('') :
        '<p>目前未有在職職員。</p>', '聘用或指派教練');
    }
    const weeks = [...(game.finance?.history ?? [])].reverse();
    return page('財務', `<p>目前營運資金 <strong>${formatYen(game.global.funds)}</strong></p>` +
      (weeks.length ? weeks.map(week => entry(week.date, `收入 ${formatYen(week.inflow)} · 支出 ${formatYen(week.outflow)} · 淨變動 ${formatYen(week.netChange)}`)).join('') : '<p>完成一週後可查看收支紀錄。</p>'));
  }

  function renderMembers(tabId) {
    const career = readRuntimeState(runtime);
    const roster = career.members;
    const active = roster?.allIds?.map(id => roster.byId?.[id]).filter(Boolean).map(normalizeMember) ?? normalizedMembers;
    if (!active.length) return renderEmptyArea('名冊正在整理', '資料接通後，成員會在這裡出現。', '👥');
    const fatigue = member => roster?.byId?.[member.id]?.status?.fatigue ?? 0;
    const list = tabId === 'focus' ? (fullWeek ? [...active].sort((a, b) => fatigue(b) - fatigue(a)) : active).slice(0, 3) : active;
    const traineeStory = fullWeek ? career.records?.traineeAssessment : null;
    return `
      <section class="v2-simple-page">
        <span class="v2-section-kicker">成員名冊</span>
        <h1>${tabId === 'focus' ? '今週焦點' : '全員一覽'}</h1>
        <p class="v2-lead">${tabId === 'focus' ? (fullWeek ? '按目前疲勞由高至低排列。' : '先看需要你留意的人。') : `共 ${active.length} 位成員。`}</p>
        ${tabId === 'roster' ? `<label class="v2-field">搜尋成員<input type="search" data-roster-search placeholder="姓名或成員 ID"></label>
          <p data-roster-count role="status"></p>` : ''}
        <div class="v2-roster-grid">
          ${list.map((member) => `
            <details class="v2-member-entry" name="v2-member-ratings" data-roster-key="${escapeAttribute(member.label + ' ' + member.name_ja + ' ' + member.id)}">
              <summary class="v2-member-tile">
                ${renderMemberPortrait(member, 'large')}
                <span class="v2-member-tile-info"><strong>${escapeHtml(member.label)}</strong><small>${fullWeek && roster?.byId?.[member.id]?.status ? `體力 ${Math.round(roster.byId[member.id].status.stamina)} · 疲勞 ${Math.round(fatigue(member))}` : escapeHtml(member.meta)}</small>
                ${traineeStory?.memberId === member.id ? `<small>${roster.byId[member.id]?.profile.membership === 'regular' ? `正式成員 · 第 ${escapeHtml(traineeStory.promotionWeek)} 週昇格` : '研究生'}</small>` : ''}</span>
                <span class="v2-member-disclosure" aria-hidden="true">⌄</span>
              </summary>
              ${fullWeek ? `<section class="v2-member-ratings"><h2>目前狀態</h2><p>發展受挫 ${riskBadge(calculateCareerCrisis(roster.byId[member.id]).riskScore)}　畢業風險 ${riskBadge(roster.byId[member.id].status.graduationRisk ?? 0)}</p>
                <p>士氣 ${Math.round(roster.byId[member.id].status.morale)} · 忠誠度 ${Math.round(roster.byId[member.id].status.loyalty)} · 傷患餘下 ${roster.byId[member.id].status.injuryDays ?? 0} 日</p>
                <button type="button" class="v2-secondary-button" data-v2-action="roster-focus" data-id="${escapeAttribute(member.id)}" ${state.briefing?.focusMembers.some(m => m.id === member.id) && !career.flags?.runState?.locked && !['resolve-loading','preview-loading'].includes(state.flowPhase) ? '' : 'disabled'}>設為今週焦點</button></section>` : ''}
              ${renderAprilFmRatings(member)}
            </details>
          `).join('')}
        </div>
      </section>
    `;
  }

  function renderAprilFmRatings(member) {
    const rating = getRosterFmRating(readRuntimeState(runtime)?.members?.byId?.[member.id] ?? member);
    const score = (value, estimated, original) => {
      if (!Number.isFinite(value)) return '—';
      const band = value >= 18 ? 'bright' : value >= 15 ? 'deep' : value >= 10 ? 'yellow' : 'red';
      return `<span class="fm-score fm-score-${band}">${estimated ? '≈' : ''}${Number(value.toFixed(2))}/20${Number.isFinite(original) && Math.abs(value - original) >= 0.005 ? ` <small>（四月：${original}）</small>` : ''}</span>`;
    };
    return `
      <div class="v2-member-ratings">
        <h2>成員 FM 評分</h2>
        <dl class="v2-member-ability-totals">
          <div><dt>CA 現有能力</dt><dd>${score(rating.currentAbility, rating.originalCA == null, rating.originalCA)}</dd></div>
          <div><dt>PA 潛在能力</dt><dd>${score(rating.potentialAbility, rating.originalPA == null, rating.originalPA)}</dd></div>
        </dl>
        <p>≈ 表示開局採用推算分。分數隨遊戲進度更新，有變動的四月原分會列於括號內。四月傷病指標沿用原表，方向待核。</p>
        ${rating.evidence.length ? `<details><summary>公開資料依據</summary><ul>${rating.evidence.map(([label, url]) => `<li><a href="${escapeAttribute(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a></li>`).join('')}</ul></details>` : '<p>個別公開證據有限，推算採用原有模型。</p>'}

        <div class="v2-member-rating-groups">
          ${rating.groups.map(group => `
            <section>
              <h3>${group.label}</h3>
              <dl>${group.fields.map(field => `<div><dt>${field.label}</dt><dd data-fm-field="${field.key}">${score(field.value, field.estimated, field.originalValue)}</dd></div>`).join('')}</dl>
            </section>
          `).join('')}
        </div>
      </div>`;
  }

  function renderBusiness(tabId) {
    if (!businessFacade || typeof businessFacade !== 'object') {
      return `
        <section class="v2-empty-state v2-business-fallback">
          <span aria-hidden="true">🗂️</span>
          <small>商務室準備中</small>
          <h1>資料線尚未接通</h1>
          <p>本週營運仍可照常進行；商務提案會在接上資料後出現。</p>
          <button type="button" class="v2-secondary-button" data-v2-action="go-hq">返回本週簡報</button>
        </section>
      `;
    }
    if (state.businessStatus === 'idle' || state.businessStatus === 'loading') {
      return renderLoading('整理商務桌…');
    }
    if (state.businessStatus === 'error') {
      return `
        <section class="v2-empty-state">
          <span aria-hidden="true">📭</span>
          <h1>商務資料未能送達</h1>
          <p>${escapeHtml(state.businessError)}</p>
          <button type="button" class="v2-primary-button" data-v2-action="reload-business">再試一次</button>
        </section>
      `;
    }
    if (state.businessPhase === 'plan') return renderBusinessPlan();
    if (state.businessPhase === 'preview-loading') return renderLoading('評估這份提案…');
    if (state.businessPhase === 'preview') return renderBusinessPreview();
    if (state.businessPhase === 'resolve-loading') return renderLoading('提案正在展開…');
    if (state.businessPhase === 'result') return renderBusinessResult();
    return renderBusinessBoard(tabId);
  }

  function renderBusinessBoard(tabId) {
    const board = state.businessBoard;
    const selectedProject = board.projects.find((item) => item.id === state.businessPlan.project);
    const tabLabel = getSection('business').tabs.find((tab) => tab.id === tabId)?.label ?? '作品商務';
    return `
      <section class="v2-business-board">
        <div class="v2-business-board-main">
          <span class="v2-section-kicker">${escapeHtml(board.eyebrow)}</span>
          <h1 data-v2-business-view-heading tabindex="-1">${escapeHtml(board.title)}</h1>
          <p class="v2-lead">${escapeHtml(board.summary)}</p>
          ${selectedProject ? `<p class="v2-business-route"><small>${escapeHtml(tabLabel)}</small><strong>${escapeHtml(selectedProject.label)}</strong></p>` : ''}
          ${board.resources.length ? `
            <div class="v2-metric-grid v2-business-resources">
              ${board.resources.slice(0, 3).map((metric) => `<div><small>${escapeHtml(metric.label)}</small><strong>${escapeHtml(metric.value)}</strong></div>`).join('')}
            </div>
          ` : ''}
          ${board.available
            ? `<button type="button" class="v2-primary-button" data-v2-action="start-business">開始提案 ${ICONS.arrow}</button>`
            : `<p class="v2-business-done">✓ 今週商務安排已完成</p>`}
        </div>
        <aside class="v2-business-note">
          <span class="v2-speaker">商務經理</span>
          <p>${escapeHtml(board.note)}</p>
          ${board.recentResult ? `
            <details class="v2-details">
              <summary>最近一次結果</summary>
              <p><strong>${escapeHtml(board.recentResult.title)}</strong>${board.recentResult.summary ? `<br>${escapeHtml(board.recentResult.summary)}` : ''}</p>
            </details>
          ` : ''}
        </aside>
      </section>
    `;
  }

  function renderBusinessPlan() {
    const board = state.businessBoard;
    const selectedProject = board.projects.find((item) => item.id === state.businessPlan.project);
    const projectMembers = getBusinessMembers(board, state.businessPlan.project);
    const selectedMember = projectMembers.find((item) => item.id === state.businessPlan.memberId);
    const directions = getBusinessDirections(board, state.businessPlan.project);
    const selectedDirection = directions.find((item) => item.id === state.businessPlan.direction);
    const heading = businessStepHeading(state.businessStage);
    return `
      <section class="v2-workflow v2-business-workflow">
        <header class="v2-workflow-head">
          <div>
            <span class="v2-section-kicker">商務提案</span>
            <h1 data-v2-business-step-heading tabindex="-1">${heading}</h1>
          </div>
          <div class="v2-step-meter" aria-label="步驟 ${state.businessStage}，共 3 步">
            ${[1, 2, 3].map((step) => `<span class="${step <= state.businessStage ? 'is-on' : ''}">${step}</span>`).join('')}
          </div>
        </header>
        ${selectedProject || selectedMember ? `
          <div class="v2-plan-chips" aria-label="已選提案">
            ${selectedProject ? `<button type="button" data-v2-action="edit-business-step" data-step="1"><small>企劃</small>${escapeHtml(selectedProject.label)}</button>` : ''}
            ${selectedMember ? `<button type="button" data-v2-action="edit-business-step" data-step="2"><small>焦點</small>${escapeHtml(selectedMember.label)}</button>` : ''}
            ${selectedDirection ? `<button type="button" data-v2-action="edit-business-step" data-step="3"><small>方向</small>${escapeHtml(selectedDirection.label)}</button>` : ''}
          </div>
        ` : ''}
        ${state.businessStage === 1 ? renderBusinessProjectChoices(board.projects) : ''}
        ${state.businessStage === 2 ? renderBusinessMemberChoices(projectMembers) : ''}
        ${state.businessStage === 3 ? renderBusinessDirectionChoices(directions) : ''}
        ${state.businessError ? renderInlineError(state.businessError) : ''}
        <footer class="v2-workflow-footer">
          <button type="button" class="v2-text-button" data-v2-action="business-back">${ICONS.back} ${state.businessStage === 1 ? '返回商務桌' : '上一步'}</button>
          ${state.businessStage === 3 && selectedDirection
            ? `<button type="button" class="v2-primary-button" data-v2-action="preview-business">查看預覽 ${ICONS.arrow}</button>`
            : ''}
        </footer>
      </section>
    `;
  }

  function renderBusinessProjectChoices(projects) {
    return `
      <div class="v2-option-grid v2-option-grid-wide v2-business-options">
        ${projects.map((project) => `
          <button type="button" class="v2-option ${state.businessPlan.project === project.id ? 'is-selected' : ''}" data-v2-action="choose-business-project" data-value="${escapeAttribute(project.id)}" aria-pressed="${state.businessPlan.project === project.id}">
            <span class="v2-option-icon" aria-hidden="true">${escapeHtml(project.icon || '✦')}</span>
            <strong>${escapeHtml(project.label)}</strong>
            <p>${escapeHtml(project.description)}</p>
            ${project.meta ? `<small>${escapeHtml(project.meta)}</small>` : ''}
          </button>
        `).join('')}
      </div>
    `;
  }

  function renderBusinessMemberChoices(focusMembers) {
    const recommended = focusMembers.slice(0, 6);
    return `
      <div class="v2-member-choices">
        <div class="v2-option-grid v2-member-option-grid">
          ${recommended.map((member) => `
            <button type="button" class="v2-member-choice ${state.businessPlan.memberId === member.id ? 'is-selected' : ''}" data-v2-action="choose-business-member" data-value="${escapeAttribute(member.id)}" aria-pressed="${state.businessPlan.memberId === member.id}">
              ${renderMemberPortrait(member, 'small')}
              <span><strong>${escapeHtml(member.label)}</strong><small>${escapeHtml(member.meta || '可安排')}</small></span>
              ${ICONS.arrow}
            </button>
          `).join('')}
        </div>
        ${focusMembers.length > recommended.length ? `
          <details class="v2-details v2-all-members">
            <summary>從全員名冊選擇</summary>
            <label class="v2-field">
              <span>焦點成員</span>
              <select data-v2-business-member-select>
                <option value="">請選擇</option>
                ${focusMembers.map((member) => `<option value="${escapeAttribute(member.id)}" ${state.businessPlan.memberId === member.id ? 'selected' : ''}>${escapeHtml(member.label)}</option>`).join('')}
              </select>
            </label>
          </details>
        ` : ''}
      </div>
    `;
  }

  function renderBusinessDirectionChoices(directions) {
    if (!directions.length) {
      return renderInlineError('這個企劃暫時沒有可選方向。');
    }
    return `
      <div class="v2-option-grid v2-business-options">
        ${directions.map((direction) => `
          <button type="button" class="v2-option v2-support-option ${state.businessPlan.direction === direction.id ? 'is-selected' : ''}" data-v2-action="choose-business-direction" data-value="${escapeAttribute(direction.id)}" aria-pressed="${state.businessPlan.direction === direction.id}">
            <span class="v2-option-icon" aria-hidden="true">${escapeHtml(direction.icon || '✦')}</span>
            <strong>${escapeHtml(direction.label)}</strong>
            <p>${escapeHtml(direction.description)}</p>
          </button>
        `).join('')}
      </div>
    `;
  }

  function renderBusinessPreview() {
    const preview = state.businessPreview;
    return `
      <section class="v2-preview-layout v2-business-preview">
        <div class="v2-preview-main">
          <span class="v2-section-kicker">提案預覽</span>
          <h1 data-v2-business-view-heading tabindex="-1">${escapeHtml(preview.title)}</h1>
          <p class="v2-lead">${escapeHtml(preview.summary)}</p>
          ${preview.metrics.length ? `
            <div class="v2-metric-grid">
              ${preview.metrics.slice(0, 3).map((metric) => `<div><small>${escapeHtml(metric.label)}</small><strong>${escapeHtml(metric.value)}</strong></div>`).join('')}
            </div>
          ` : ''}
          ${preview.outcomes.length ? `
            <ul class="v2-effect-list">
              ${preview.outcomes.slice(0, 3).map((item) => `<li>${ICONS.check}<span>${escapeHtml(item)}</span></li>`).join('')}
            </ul>
          ` : ''}
          ${preview.warning ? `<p class="v2-warning">${escapeHtml(preview.warning)}</p>` : ''}
        </div>
        <aside class="v2-preview-side">
          <span class="v2-speaker">商務經理</span>
          <p>${escapeHtml(preview.note)}</p>
          <div class="v2-preview-actions">
            <button type="button" class="v2-secondary-button" data-v2-action="back-to-business-plan">修改</button>
            <button type="button" class="v2-primary-button" data-v2-action="resolve-business">確認提案 ${ICONS.play}</button>
          </div>
          ${state.businessError ? renderInlineError(state.businessError) : ''}
        </aside>
      </section>
    `;
  }

  function renderBusinessResult() {
    const result = state.businessResult;
    return `
      <section class="v2-result v2-business-result ${result.success ? 'is-success' : 'is-soft'}">
        <div class="v2-result-badge" aria-hidden="true">${result.success ? '✦' : '↗'}</div>
        <span class="v2-section-kicker">提案結果</span>
        <h1 data-v2-business-view-heading tabindex="-1">${escapeHtml(result.title)}</h1>
        <p class="v2-lead">${escapeHtml(result.summary)}</p>
        <div class="v2-result-stage" data-v2-inline-scene aria-hidden="true"></div>
        ${result.reaction ? `<blockquote><span>${escapeHtml(result.reactionAvatar)}</span><p>${escapeHtml(result.reaction)}</p></blockquote>` : ''}
        ${result.metrics.length ? `
          <div class="v2-metric-grid">
            ${result.metrics.slice(0, 3).map((metric) => `<div><small>${escapeHtml(metric.label)}</small><strong>${escapeHtml(metric.value)}</strong></div>`).join('')}
          </div>
        ` : ''}
        ${result.unlock ? `<div class="v2-unlock"><span aria-hidden="true">🎁</span><span><small>新增項目</small><strong>${escapeHtml(result.unlock)}</strong></span></div>` : ''}
        ${state.businessError ? renderInlineError(state.businessError) : ''}
        <button type="button" class="v2-primary-button" data-v2-action="next-business">返回商務桌 ${ICONS.arrow}</button>
      </section>
    `;
  }

  function renderGrowth(tabId, hud) {
    const rooms = {
      facilities: ['🏠', '設施', '排練室與劇場升級會集中到這裡。'],
      staff: ['🧑‍💼', '職員', '只在需要招聘或分派時展開細節。'],
      finance: ['🧾', '財務', `目前營運資金：${formatYen(hud.funds)}`],
    };
    const [visual, title, copy] = rooms[tabId] ?? rooms.facilities;
    return renderEmptyArea(title, copy, visual, '下一階段');
  }

  function renderEmptyArea(title, copy, visual, badge = '') {
    return `
      <section class="v2-empty-state">
        <span aria-hidden="true">${escapeHtml(visual)}</span>
        ${badge ? `<small>${escapeHtml(badge)}</small>` : ''}
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(copy)}</p>
      </section>
    `;
  }

  function renderLoading(label) {
    return `
      <section class="v2-loading" aria-busy="true">
        <span class="v2-loading-leaf" aria-hidden="true">${ICONS.leaf}</span>
        <p>${escapeHtml(label)}</p>
      </section>
    `;
  }

  function renderInlineError(message) {
    return `<p class="v2-inline-error" role="alert">${escapeHtml(message)}</p>`;
  }

  function renderMemberPortrait(member, size, replayMemberId) {
    const imageUrl = safeImageUrl(member.image);
    const initials = member.initials || Array.from(member.label || '?').slice(0, 2).join('');
    if (replayMemberId !== undefined) {
      const index = Number(replayMemberId) - 1;
      const hasSlot = Number.isInteger(index) && index >= 0 && index < 56;
      const tile = hasSlot ? `<i aria-hidden="true" style="background-position:${index % 8 / 7 * 100}% ${Math.floor(index / 8) / 6 * 100}%"></i>` : '';
      return `<span class="v2-member-portrait is-${escapeAttribute(size)} v2-replay-portrait">
        <b aria-hidden="true">${escapeHtml(initials)}</b>${tile}
        ${imageUrl ? `<img data-replay-photo src="${escapeAttribute(imageUrl)}" alt="" referrerpolicy="no-referrer">` : ''}
      </span>`;
    }
    return `
      <span class="v2-member-portrait is-${escapeAttribute(size)}">
        ${imageUrl
          ? `<img src="${escapeAttribute(imageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
          : `<b aria-hidden="true">${escapeHtml(initials)}</b>`}
      </span>
    `;
  }

  function handleAction(action, control) {
    if (state.disposed) return;
    if (action === 'last-slot-conversation' || action === 'replay-last-slot') {
      const draft = action === 'last-slot-conversation';
      const story = draft ? draftLastSlot(state.briefing,state.plan) : facade.getLastSlotStory?.();
      if (!story) return;
      const scenes = lastSlotScenes(story, draft ? 'opening' : control.dataset.phase);
      if (scenes.length) showEpisode({scenes, week:scenes[0].chapterWeek ?? readRuntimeState(runtime).meta.tick + 1},{
        exitLabel:draft ? '返回單曲企劃' : state.activeTabs.hq === 'journal' ? '返回製作人手帳' : '返回',
      });
      return;
    }
    switch (action) {
      case 'replay-dome-review': {
        const snapshot = facade.getDomeReviews().find(review => review.week === Number(control.dataset.week));
        if (snapshot) openDomeReview(root, snapshot, {continueLabel:'返回製作人手帳'});
        break;
      }
      case 'open-career-review':
        state.showFinalReport = false;
        state.journalReviewOpen = state.activeTabs.hq === 'journal';
        render();
        root.querySelector('#career-review-title')?.focus();
        break;
      case 'close-career-review':
        navigate('hq','journal');
        root.querySelector('[data-v2-action="open-career-review"]')?.focus();
        break;
      case 'career-week-report':
        state.showFinalReport = true;
        render();
        root.querySelector('[data-v2-content-board]')?.focus();
        break;
      case 'set-song-part':
      case 'remove-song-part': {
        const editor=control.closest('[data-song-editor]'), step=editor.querySelector('[data-song-choice]')?.value;
        try {
          if(action==='remove-song-part')state.plan.parts=state.plan.parts.filter(p=>p.step!==Number(control.dataset.step));
          else applySongPart(state.plan,state.briefing,editor);
          refreshSongs(step);
          syncMemberPicker(root.querySelector('[data-member-picker="liveCast"]'));
          editor.querySelector('[data-song-status]').textContent=action==='set-song-part'?'已記入本場安排。':'已移除分工。';
        }catch(err){editor.querySelector('[data-song-status]').textContent=err.message;}
        return;
      }
      case 'save-show':
      case 'edit-show':
      case 'drop-show': {
        const p = state.plan;
        const saved = p.savedShows ??= [];
        const i = saved.findIndex(show => show.liveDate === control.dataset.date);
        if (action !== 'drop-show' && p.liveDate) {
          if (p.liveCast.length !== p.liveSize) { announce('請先補齊本場陣容。'); root.querySelector('[data-cast-count]')?.scrollIntoView({block:'center'}); return; }
          saved.push({liveDate:p.liveDate,liveSize:p.liveSize,liveCast:[...p.liveCast],setlist:p.setlist,parts:structuredClone(p.parts ?? [])});
        }
        if (action !== 'drop-show') Object.assign(p,{liveDate:'',liveCast:[],setlist:'',parts:[],liveSize:16});
        if (i >= 0) { const [removed] = saved.splice(i,1); if (action === 'edit-show') Object.assign(p,removed); }
        render(); root.querySelector('[data-v2-live-date]')?.focus(); return;
      }
      case 'episode-result': showEpisode(state.result?.weeklyEpisode); return;
      case 'follow-scene': {
        const episode=state.result?.weeklyEpisode;
        const scene=episode?.scenes[Number(control.dataset.index)];
        if (scene) showEpisode({...episode,scenes:[scene]},{exitLabel:'返回週報'});
        return;
      }
      case 'replay-ensemble': {
        const stories = journalEnsembleStories(readRuntimeState(runtime).records.weeklyEpisodes);
        const story = stories.find(entry => entry.id === control.dataset.story);
        if (story) showEpisode({scenes:story.scenes},{exitLabel:'返回手帳'});
        return;
      }
      case 'replay-daily-pair': {
        const pairs = journalScenePairs(readRuntimeState(runtime).records.weeklyEpisodes);
        const pair = pairs.find(p=>p.episode.week===Number(control.dataset.week) && p.first.key===control.dataset.originKey);
        if (pair) {
          const scenes = [{...pair.first, chapterWeek:pair.origin.week, chapterDate:pair.origin.date},
            {...pair.sequel, chapterWeek:pair.episode.week, chapterDate:pair.episode.date}];
          showEpisode({scenes},{exitLabel:'返回手帳'});
        }
        return;
      }
      case 'episode-journal': {
        const episode = readRuntimeState(runtime).records.weeklyEpisodes?.find(e=>e.week===Number(control.dataset.week));
        showEpisode(episode,{exitLabel:'返回手帳'}); return;
      }
      case 'quarter-replay': {
        const p=readRuntimeState(runtime).records.quarterShows?.find(p=>p.start===Number(control.dataset.start));
        if (p?.curtain) showEpisode({scenes:[p.curtain]},{exitLabel:'返回手帳'});
        return;
      }
      case 'replay-week': openWeekPlayback(root,state.result?.scenes,stageProps.play); return;
      case 'toggle-sound': stageProps.toggle(control); return;
      case 'touch-prop': stageProps.touch(control);
        if (state.activeTabs.business === 'goods' && state.activeSection === 'business' && facade.getGoods().cost && state.briefingStatus === 'ready' && !state.briefing.locked) {
          const slot = root.querySelector('[data-sample-project]');
          slot.hidden = false; slot.dataset.sample = control.dataset.prop;
          slot.textContent = '用「' + GOODS_SAMPLES[control.dataset.prop][0] + '」開企劃';
          root.querySelector(`.v2-samples [data-prop="${control.dataset.prop}"]`).after(slot);
        }
        return;
      case 'sample-project':
        openManagementPlan('goods', null, control.dataset.sample);
        return;
      case 'replay-farewell':
        openFarewellReplay(control);
        break;
      case 'farewell-next':
        state.farewellBeat++;
        render();
        (root.querySelector('[data-v2-action="farewell-next"]') ?? root.querySelector('.v2-result h1'))?.focus({preventScroll:true});
        break;
      case 'reuse-single-roster': {
        const id = control.closest('[data-release-id]').dataset.releaseId;
        const release = facade.getReleasedSingles().find(record => String(record.id) === id);
        if (!release || state.briefing.singleProject) return;
        const eligible = new Set(state.briefing.singleMembers.map(member => member.id));
        const roster = release.roster.filter(member => eligible.has(member.id));
        const skipped = release.roster.filter(member => !eligible.has(member.id));
        state.plan.singleCast = roster.map(member => member.id);
        state.plan.singleCenter = roster.find(member => member.isCenter)?.id ?? '';
        const picker = root.querySelector('[data-member-picker="singleCast"]');
        syncMemberPicker(picker);
        root.querySelector('[data-center-picker]').innerHTML = centerPicker();
        refreshLastSlotDraft();
        syncNewPickers();
        control.closest('.v2-release-archive').open = false;
        root.querySelector('[data-reused-roster]').textContent = `已從《${release.title}》帶入 ${roster.length} 人。${skipped.length ? '本週未能入選：' + skipped.map(member => member.name).join('、') + '。' : ''}${!state.plan.singleCenter ? 'C 位暫設為自動選擇。' : ''}`;
        picker.querySelector('[data-member-search]').focus();
        break;
      }
      case 'fill-cast': {
        const picker = control.closest('[data-member-picker]');
        const key = picker.dataset.memberPicker;
        const selected = state.plan[key];
        const candidates = [...picker.querySelectorAll('[data-member-id]:not([data-unavailable])')]
          .map(button => button.dataset.memberId).filter(id => !selected.includes(id));
        if (key==='liveCast') {
          const readiness=state.briefing.readiness ?? {};
          candidates.sort((a,b)=>(readiness[a]?.reasons?.length ?? 0)-(readiness[b]?.reasons?.length ?? 0) ||
            (readiness[b]?.stamina ?? 0)-(readiness[a]?.stamina ?? 0));
        }
        selected.push(...candidates.slice(0, Math.max(0, Number(control.dataset.size) - selected.length)));
        syncMemberPicker(picker);
        if (key === 'singleCast') {
          root.querySelector('[data-center-picker]').innerHTML = centerPicker();
          refreshLastSlotDraft();
          syncNewPickers();
        }
        break;
      }
      case 'pick-member':
      case 'remove-member':
        pickMember(control, action === 'remove-member');
        break;
      case 'skip-intro':
        clearTimeout(state.introTimer);
        state.openingStep = 'logo';
        render();
        break;
      case 'open-disclaimer':
        state.openingStep = 'disclaimer';
        render();
        break;
      case 'accept-disclaimer':
        if (!state.disclaimerAccepted) return;
        state.openingStep = 'dialogue';
        state.dialogueIndex = 0;
        render();
        break;
      case 'next-dialogue':
        if (state.dialogueIndex < openingDialogue.length - 1) {
          state.dialogueIndex += 1;
        } else {
          state.openingStep = 'setup';
        }
        render();
        break;
      case 'choose-playstyle':
        state.playstyle = control.dataset.value || '';
        state.setupError = '';
        render();
        break;
      case 'submit-setup':
        submitProducerSetup();
        break;
      case 'enter-shell-tutorial':
        state.tutorial = true;
        enterShell(true);
        break;
      case 'enter-shell-free':
        state.tutorial = false;
        enterShell(false);
        break;
      case 'navigate-section':
        navigate(control.dataset.section);
        break;
      case 'navigate-tab':
        navigate(state.activeSection, control.dataset.tab);
        break;
      case 'go-hq':
        navigate('hq', 'briefing');
        break;
      case 'reload-briefing':
      case 'next-briefing':
        loadBriefing(true);
        break;
      case 'edit-pair-follow':
        editFollow(root,readRuntimeState(runtime),facade,escapeHtml,render);
        break;
      case 'follow-plan': openFollowPlan(); break;
      case 'apply-follow-task': {
        const value=key=>root.querySelector('[data-follow-'+key+']')?.value;
        try {
          const [panel,selector,message]=addFollowTask(readRuntimeState(runtime).records.pairFollow.pair,state.briefing,state.plan,
            {task:value('task'),person:value('person'),date:value('date'),format:value('format'),rest:value('rest'),selection:value('selection')});
          state.advancedWork=panel;
          state.actionError='';
          render();
          const target=root.querySelector(selector);
          if (target?.closest('details')) target.closest('details').open=true;
          target?.scrollIntoView({block:'center'});
          if(target?.matches('select,input')) target.focus({preventScroll:true});
          root.querySelector('[data-follow-status]').textContent=message;
          announce(message);
        } catch(err) {root.querySelector('[data-follow-status]').textContent=err.message;}
        break;
      }
      case 'open-pulse':
        navigate('hq', 'pulse');
        break;
      case 'roster-focus':
        openManagementPlan(state.activeTabs.members, control.dataset.id);
        break;
      case 'management-plan':
        openManagementPlan(control.dataset.tabId, null, control.dataset.work);
        break;
      case 'pulse-followup':
        openPulseFollowup(control.dataset.key, control.dataset.id);
        break;
      case 'plan-last-slot':
        if (state.activeSection === 'business') {
          openManagementPlan('single',null,'lastSlot');
          return;
        }
      case 'plan-debut':
      case 'plan-peer-note':
      case 'plan-quarter':
      case 'start-plan':
        state.flowPhase = 'plan';
        state.planStage = 1;
        state.actionError = '';
        if (action === 'plan-last-slot') {
          state.activeSection = 'hq';
          state.activeTabs.hq = 'briefing';
          state.editingPreview = false;
          if (!state.briefing.lastSlot?.story) state.advancedWork = '開單曲企劃';
        }
        if (action === 'plan-debut' && !state.briefing.mcDebut.goal) state.plan.mcDebut = {action:'start'};
        if (action === 'plan-quarter' && !state.briefing.quarter.project) state.plan.quarter={action:'start'};
        render();
        if (action==='plan-peer-note') root.querySelector('[data-v2-plan-field="peerReply"]')?.focus();
        if (action==='plan-quarter') {const panel=root.querySelector('[data-quarter-editor]');panel.open=true;panel.querySelector('select').focus();}
        if (action === 'plan-debut') {
          const panel = root.querySelector('[data-debut-editor]');
          panel.open = true;
          panel.querySelector('select').focus();
        }
        if (action === 'plan-last-slot') {
          const panel = root.querySelector('[data-last-slot-editor]');
          if (panel) {
            panel.scrollIntoView({block:'center'});
            panel.querySelector('select,button')?.focus({preventScroll:true});
          }
        }
        announce('開始安排本週。');
        break;
      case 'choose-activity':
        choosePlanValue('headlineActivityId', control.dataset.value, 2);
        break;
      case 'quarter-book': {
        const p=state.plan,q=p.quarter, brief=state.briefing, project=brief.quarter?.project;
        if (!project || !q?.date) {announce('請先選擇場次。');root.querySelector('[data-quarter="date"]')?.focus();return;}
        if (p.savedShows?.some(s=>s.liveDate===q.date) || p.liveDate && p.liveDate!==q.date) {
          state.actionError='呢日已有保留場次，或者另一場未存好。可沿用同日保留場次，或先在劇場安排處理。';render();return;
        }
        if (p.liveDate!==q.date) {
          const rehearsal=project.entries.findLast(e=>e.label==='試演');
          const free=brief.focusMembers.filter(m=>!brief.liveUnavailable[q.date]?.includes(m.id))
            .sort((x,y)=>Number(project.pair.includes(y.id))-Number(project.pair.includes(x.id)) ||
              Number(rehearsal?.cast?.includes(y.id)??false)-Number(rehearsal?.cast?.includes(x.id)??false) ||
              (brief.readiness[y.id]?.stamina??0)-(brief.readiness[x.id]?.stamina??0));
          Object.assign(p,{liveDate:q.date,liveSize:8,liveCast:free.slice(0,8).map(m=>m.id),setlist:rehearsal?.setlist??project.song+'\nMC'});
        }
        state.actionError='';render();
        const field=root.querySelector('[data-setlist]');revealWork(field);field?.focus();
        break;
      }
      case 'choose-member':
        choosePlanValue('focusMemberId', control.dataset.value, 3);
        break;
      case 'choose-support':
        choosePlanValue('supportActionId', control.dataset.value, 3);
        break;
      case 'edit-plan-step':
        state.planStage = clampInteger(control.dataset.step, 1, 3, 1);
        state.flowPhase = 'plan';
        render();
        break;
      case 'plan-back':
        if (!fullWeek && state.planStage > 1) state.planStage -= 1;
        else state.flowPhase = 'briefing';
        render();
        break;
      case 'apply-coach-choice': {
        if (state.flowPhase !== 'preview') return;
        const row = state.preview.coachComparison[control.dataset.value];
        if (row?.choice === undefined) return;
        state.plan.coachChoice = row.choice;
        requestPreview();
        return;
      }
      case 'apply-risk-choice': {
        if (state.flowPhase !== 'preview') return;
        const choice = state.preview.injuryComparison[control.dataset.value]?.choice;
        if (!choice) return;
        Object.assign(state.plan, { headlineActivityId: choice.activity, supportActionId: choice.support, facilityKey: choice.facilityKey });
        requestPreview();
        return;
      }
      case 'preview-plan':
        requestPreview();
        break;
      case 'edit-preview':
        state.editingPreview = true;
        state.actionError = '';
        render();
        root.querySelector('[data-v2-plan-field]')?.focus();
        break;
      case 'back-to-plan':
        state.flowPhase = 'plan';
        state.planStage = 3;
        state.actionError = '';
        render();
        break;
      case 'resolve-week':
        resolveWeek();
        break;
      case 'reload-business':
      case 'next-business':
        loadBusinessBoard(true);
        break;
      case 'start-business':
        if (!state.businessBoard?.available) return;
        state.businessPhase = 'plan';
        state.businessStage = 1;
        state.businessError = '';
        render();
        focusBusinessStage();
        announce(businessStepHeading(state.businessStage));
        break;
      case 'choose-business-project':
        chooseBusinessValue('project', control.dataset.value, 2);
        break;
      case 'choose-business-member':
        chooseBusinessValue('memberId', control.dataset.value, 3);
        break;
      case 'choose-business-direction':
        chooseBusinessValue('direction', control.dataset.value, 3);
        break;
      case 'edit-business-step':
        state.businessStage = clampInteger(control.dataset.step, 1, 3, 1);
        state.businessPhase = 'plan';
        state.businessError = '';
        render();
        focusBusinessStage();
        announce(businessStepHeading(state.businessStage));
        break;
      case 'business-back':
        if (state.businessStage > 1) state.businessStage -= 1;
        else state.businessPhase = 'board';
        state.businessError = '';
        render();
        focusBusinessStage();
        announce(state.businessPhase === 'board' ? '已返回商務桌。' : businessStepHeading(state.businessStage));
        break;
      case 'preview-business':
        requestBusinessPreview();
        break;
      case 'back-to-business-plan':
        state.businessPhase = 'plan';
        state.businessStage = 3;
        state.businessError = '';
        render();
        focusBusinessStage();
        announce(businessStepHeading(state.businessStage));
        break;
      case 'resolve-business':
        resolveBusinessProposal();
        break;
      default:
        break;
    }
  }

  function choosePlanValue(key, value, nextStage) {
    if (!value) return;
    if (key === 'focusMemberId' && state.plan[key] !== value) state.plan.contentLead = '';
    state.plan[key] = value;
    state.planStage = nextStage;
    state.actionError = '';
    render();
  }

  function chooseBusinessValue(key, value, nextStage) {
    if (!value) return;
    if (key === 'project' && state.businessPlan.project !== value) {
      state.businessPlan.direction = '';
      state.businessPlan.memberId = '';
      const matchingTab = businessTabForProject(value);
      if (matchingTab) state.activeTabs.business = matchingTab;
    }
    state.businessPlan[key] = value;
    state.businessStage = nextStage;
    state.businessError = '';
    render();
    focusBusinessStage();
    announce(businessStepHeading(state.businessStage));
  }

  function focusBusinessStage() {
    requestAnimationFrameSafe(() => {
      const heading = root.querySelector('[data-v2-business-step-heading], [data-v2-business-view-heading]');
      const fallback = root.querySelector('[data-v2-content-board]');
      (heading ?? fallback)?.focus({ preventScroll: true });
    });
  }

  async function submitProducerSetup() {
    const name = state.producerName.trim();
    if (!name || !state.playstyle || state.setupBusy) return;
    if (typeof facade.setupProducer !== 'function') {
      state.setupError = '建檔功能尚未接通。';
      render();
      return;
    }
    state.setupBusy = true;
    state.setupError = '';
    render();
    try {
      await facade.setupProducer({ name, playstyle: state.playstyle });
      if (state.disposed) return;
      state.setupBusy = false;
      state.openingStep = 'tutorial';
      render();
      announce('製作人檔案已建立。');
    } catch (error) {
      if (state.disposed) return;
      state.setupBusy = false;
      state.setupError = readableError(error, '未能完成建檔。');
      render();
    }
  }

  function enterShell(withTutorial, previousResult = null) {
    clearTimeout(state.introTimer);
    state.mode = 'shell';
    state.activeSection = 'hq';
    state.activeTabs.hq = 'briefing';
    state.tutorial = withTutorial;
    if (previousResult) {
      state.result = normalizeResult(previousResult, null, state.plan);
      if (state.result.weeklyEpisode && state.result.seniorScene?.title === '畢業公演') {
        state.farewellBeat = state.result.seniorScene.beats?.length ?? 0;
      }
      state.flowPhase = 'result';
    }
    render();
    const game=fullWeek && readRuntimeState(runtime);
    loadBriefing(!previousResult || Boolean(game?.records?.pairFollow && game.meta.tick<game.meta.maxWeeks && !game.flags?.runState?.locked));
    announce(withTutorial ? '歡迎。先看看本週簡報。' : '已進入營運總部。');
  }

  function navigate(sectionId, tabId) {
    if (state.disposed) return;
    state.journalReviewOpen = false;
    state.showFinalReport = false;
    const previousSection = state.activeSection;
    const section = sections.find(item => item.id === sectionId) ?? sections[0];
    state.activeSection = section.id;
    if (section.tabs.some((tab) => tab.id === tabId)) {
      state.activeTabs[section.id] = tabId;
    }
    if (fullWeek && (previousSection !== section.id || tabId)) stageProps.play(LOCATION_SOUNDS[state.activeTabs[section.id]]);
    if (!fullWeek && section.id === 'business') {
      const businessTab = state.activeTabs.business;
      const project = BUSINESS_TAB_PROJECT[businessTab] ?? BUSINESS_TAB_PROJECT.single;
      const projectChanged = state.businessPlan.project !== project;
      state.businessPlan.project = project;
      if (projectChanged) {
        state.businessPlan.direction = '';
        state.businessPlan.memberId = '';
        state.businessPhase = 'board';
        state.businessStage = 1;
        state.businessPreview = null;
        state.businessResult = null;
        state.businessError = '';
      }
    }
    render();
    if (section.id === 'hq' && previousSection !== 'hq' && (!fullWeek || state.briefingStatus !== 'ready')) {
      loadBriefing(!fullWeek);
    }
    if (!fullWeek && section.id === 'business' && (state.businessStatus === 'idle' || previousSection !== 'business')) {
      loadBusinessBoard(true);
    }
    root.querySelector('[data-v2-content-board]')?.focus({ preventScroll: true });
  }

  async function loadBriefing(resetFlow) {
    const serial = ++state.requestSerial;
    state.briefingStatus = 'loading';
    state.briefingError = '';
    if (resetFlow) {
      state.flowPhase = 'briefing';
      state.planStage = 1;
      state.advancedWork = '';
      state.followTask = '';
      state.plan = {
        headlineActivityId: '',
        focusMemberId: '',
        supportActionId: '',
        startGoods: false,
      content: '', contentLead: '', focus: 'technical', coachChoice: '', facilityKey: '', scan: '', signId: '', gradAction: '', gradId: '',
      liveDate: '', liveCast: [], liveSize: 16, singleTitle: '', singleCast: [], singleCenter: '', crisisChoices: {}, careId: '', career: '', pressure: '',
      };
      state.editingPreview = false;
      state.preview = null;
      state.result = null;
    }
    render();
    try {
      if (typeof facade.getBriefing !== 'function') {
        throw new Error('Briefing facade is not available.');
      }
      const raw = await facade.getBriefing();
      if (state.disposed || serial !== state.requestSerial) return;
      state.briefing = normalizeBriefing(raw, normalizedMembers, runtime, fullWeek);
      state.briefingStatus = 'ready';
      render();
    } catch (error) {
      if (state.disposed || serial !== state.requestSerial) return;
      state.briefingStatus = 'error';
      state.briefingError = readableError(error, '請稍後再試。');
      render();
    }
  }

  async function openFollowPlan() {
    if (state.flowPhase==='result') await loadBriefing(true);
    if (state.briefingStatus!=='ready' || state.briefing.locked || state.activeSection!=='hq' || state.activeTabs.hq!=='briefing') return;
    const pair=readRuntimeState(runtime).records.pairFollow?.pair ?? [];
    state.plan.focusMemberId ||= pair.find(p=>state.briefing.focusMembers.some(m=>m.id===p.id))?.id || '';
    state.flowPhase='plan';
    state.actionError='';
    render();
    root.querySelector('[data-follow-task]')?.focus();
  }

  async function requestPreview() {
    if (!isPlanComplete(state.plan) || typeof facade.previewPlan !== 'function') {
      state.actionError = '請先完成三個選擇。';
      render();
      return;
    }
    const serial = ++state.requestSerial;
    state.flowPhase = 'preview-loading';
    state.actionError = '';
    render();
    try {
      const raw = await facade.previewPlan(toFacadePlan(state.plan));
      if (raw?.valid === false) {
        const errors = normalizeTextList(raw.errors);
        throw new Error(errors.join('、') || '這個安排未能通過檢查。');
      }
      if (state.disposed || serial !== state.requestSerial) return;
      state.editingPreview = false;
      state.preview = normalizePreview(raw, state.briefing, state.plan);
      state.flowPhase = 'preview';
      render();
      announce('安排預覽已準備。');
    } catch (error) {
      if (state.disposed || serial !== state.requestSerial) return;
      state.flowPhase = state.editingPreview ? 'preview' : 'plan';
      state.planStage = 3;
      state.actionError = readableError(error, '未能評估這個安排。');
      render();
      const alert=root.querySelector('.v2-inline-error');
      if (alert) {alert.tabIndex=-1;alert.focus();}
    }
  }

  async function resolveWeek() {
    if (state.flowPhase !== 'preview') return;
    if (typeof facade.resolveWeek !== 'function') {
      state.actionError = '結算功能尚未接通。';
      render();
      return;
    }
    const serial = ++state.requestSerial;
    state.flowPhase = 'resolve-loading';
    state.actionError = '';
    render();
    showSceneCue(state.preview?.cue ?? cue('weekly-action', state.plan.focusMemberId, 'focused', []));
    try {
      const raw = await facade.resolveWeek(toFacadePlan(state.plan));
      if (state.disposed || serial !== state.requestSerial) return;
      state.result = normalizeResult(raw, state.briefing, state.plan);
      state.farewellBeat = 0;
      state.recoveredSave = false;
      state.flowPhase = 'result';
      render();
      const terminal = fullWeek && readRuntimeState(runtime).flags?.runState?.locked;
      const notifyMail = () => { if (state.result?.incomingMail.length) stageProps.play('message-buzz'); };
      const afterClose = () => {
        if (state.disposed) return;
        if (raw.domeReview) {
          openDomeReview(root, raw.domeReview, {continueLabel:terminal ? '查看任期回顧' : '查看週報', onClose:notifyMail});
        } else notifyMail();
      };
      if (state.result.weeklyEpisode) {
        if (state.result.seniorScene?.title === '畢業公演') {
          state.farewellBeat = state.result.seniorScene.beats?.length ?? 0;
          render();
        }
        const exitLabel = raw.domeReview ? '查看東蛋進度' : terminal ? '查看任期回顧' : '查看週報';
        showEpisode(state.result.weeklyEpisode,{onClose:afterClose, exitLabel});
      } else if (state.result.scenes?.length) openWeekPlayback(root,state.result.scenes,stageProps.play,afterClose);
      else afterClose();
      announce(state.result.title);
    } catch (error) {
      if (state.disposed || serial !== state.requestSerial) return;
      state.flowPhase = 'preview';
      state.actionError = readableError(error, '本週未能完成結算。');
      render();
    }
  }

  async function loadBusinessBoard(resetFlow) {
    if (!businessFacade || typeof businessFacade.getBoard !== 'function') {
      state.businessStatus = 'idle';
      render();
      return;
    }
    const serial = ++state.requestSerial;
    state.businessStatus = 'loading';
    state.businessError = '';
    if (resetFlow) {
      state.businessPhase = 'board';
      state.businessStage = 1;
      state.businessPlan = {
        project: BUSINESS_TAB_PROJECT[state.activeTabs.business] ?? BUSINESS_TAB_PROJECT.single,
        memberId: '',
        direction: '',
      };
      state.businessPreview = null;
      state.businessResult = null;
    }
    render();
    try {
      const boardPromise = businessFacade.getBoard();
      const availabilityPromise = typeof businessFacade.hasActionAvailable === 'function'
        ? businessFacade.hasActionAvailable()
        : undefined;
      const [raw, explicitAvailability] = await Promise.all([boardPromise, availabilityPromise]);
      if (state.disposed || serial !== state.requestSerial) return;
      const board = normalizeBusinessBoard(raw, normalizedMembers);
      if (typeof explicitAvailability === 'boolean') {
        board.available = board.available && explicitAvailability;
      }
      state.businessBoard = board;
      state.businessStatus = 'ready';
      if (!board.projects.some((item) => item.id === state.businessPlan.project)) {
        state.businessPlan.project = board.projects[0]?.id ?? '';
      }
      render();
      focusBusinessStage();
    } catch (error) {
      if (state.disposed || serial !== state.requestSerial) return;
      state.businessStatus = 'error';
      state.businessError = readableError(error, '請稍後再試。');
      render();
    }
  }

  async function requestBusinessPreview() {
    if (!isBusinessPlanComplete(state.businessPlan) || typeof businessFacade?.previewProposal !== 'function') {
      state.businessError = '請先完成三個選擇。';
      render();
      return;
    }
    const serial = ++state.requestSerial;
    state.businessPhase = 'preview-loading';
    state.businessError = '';
    render();
    try {
      const raw = await businessFacade.previewProposal(toBusinessFacadePlan(state.businessPlan));
      if (raw?.valid === false) {
        const errors = normalizeTextList(raw.errors);
        throw new Error(errors.join('、') || '這份提案未能通過檢查。');
      }
      if (state.disposed || serial !== state.requestSerial) return;
      state.businessPreview = normalizeBusinessPreview(raw, state.businessBoard, state.businessPlan);
      state.businessPhase = 'preview';
      render();
      focusBusinessStage();
      announce('提案預覽已準備。');
    } catch (error) {
      if (state.disposed || serial !== state.requestSerial) return;
      state.businessPhase = 'plan';
      state.businessStage = 3;
      state.businessError = readableError(error, '未能評估這份提案。');
      render();
      focusBusinessStage();
    }
  }

  async function resolveBusinessProposal() {
    if (typeof businessFacade?.resolveProposal !== 'function') {
      state.businessError = '商務結算功能尚未接通。';
      render();
      return;
    }
    const serial = ++state.requestSerial;
    state.businessPhase = 'resolve-loading';
    state.businessError = '';
    render();
    showSceneCue(state.businessPreview?.cue ?? cue('business-action', state.businessPlan.memberId, 'focused', ['phone']));
    try {
      const raw = await businessFacade.resolveProposal(toBusinessFacadePlan(state.businessPlan));
      if (state.disposed || serial !== state.requestSerial) return;
      state.businessResult = normalizeBusinessResult(raw, state.businessBoard, state.businessPlan);
      state.businessPhase = 'result';
      render();
      focusBusinessStage();
      announce(state.businessResult.title);
    } catch (error) {
      if (state.disposed || serial !== state.requestSerial) return;
      state.businessPhase = 'preview';
      state.businessError = readableError(error, '提案未能完成結算。');
      render();
      focusBusinessStage();
    }
  }

  function syncOpeningCue() {
    if (state.openingStep === 'dialogue') {
      showSceneCue(openingDialogue[state.dialogueIndex]?.cue);
      return;
    }
    const cueByStep = {
      intro: cue('opening-black', '', 'neutral', []),
      logo: cue('opening-logo', '', 'pleased', []),
      disclaimer: cue('opening-paper', 'staff-guide', 'neutral', ['document']),
      setup: cue('opening-desk', 'staff-guide', 'pleased', ['phone', 'keycard']),
      tutorial: cue('opening-office', 'staff-guide', 'celebrate', ['folder']),
    };
    showSceneCue(cueByStep[state.openingStep]);
  }

  function syncSceneMount() {
    if (typeof sceneDirector?.mount !== 'function') return;
    const inlineHost = viewHost.querySelector?.('[data-v2-inline-scene]');
    const nextHost = inlineHost ?? sceneHost;
    if (!nextHost || nextHost === mountedSceneHost) return;
    if (mountSceneDirector(sceneDirector, nextHost)) {
      mountedSceneHost = nextHost;
      state.lastCueKey = '';
    }
  }

  function syncShellCue() {
    if (state.activeSection === 'business' && state.businessPhase === 'preview' && state.businessPreview?.cue) {
      showSceneCue(state.businessPreview.cue);
      return;
    }
    if (state.activeSection === 'business' && state.businessPhase === 'result' && state.businessResult?.cue) {
      showSceneCue(state.businessResult.cue);
      return;
    }
    if (state.activeSection === 'business') {
      showSceneCue(state.businessBoard?.cue ?? cue('business-office', 'staff-guide', 'neutral', ['phone', 'newspaper']));
      return;
    }
    if (state.activeSection === 'hq' && state.flowPhase === 'preview' && state.preview?.cue) {
      showSceneCue(state.preview.cue);
      return;
    }
    if (state.activeSection === 'hq' && state.flowPhase === 'result' && state.result?.cue) {
      showSceneCue(state.result.cue);
      return;
    }
    if (state.activeSection === 'hq') {
      showSceneCue(state.briefing?.cue ?? cue('hq-office', 'staff-guide', 'neutral', ['phone']));
    }
  }

  function showSceneCue(nextCue) {
    if (!nextCue || typeof sceneDirector?.show !== 'function') return;
    const normalized = normalizeCue(nextCue);
    const key = stableCueKey(normalized);
    if (key === state.lastCueKey) return;
    state.lastCueKey = key;
    try {
      Promise.resolve(sceneDirector.show(normalized)).catch(() => {});
    } catch {
      // The fallback presentation remains usable without a renderer.
    }
  }

  function announce(message) {
    if (!announcer) return;
    announcer.textContent = '';
    requestAnimationFrameSafe(() => {
      if (!state.disposed) announcer.textContent = String(message ?? '');
    });
  }
}

function mountSceneDirector(sceneDirector, host) {
  if (!host || typeof sceneDirector?.mount !== 'function') return false;
  try {
    Promise.resolve(sceneDirector.mount(host)).catch(() => {});
    return true;
  } catch {
    // Scene rendering is additive; the UI has a complete fallback.
    return false;
  }
}

function normalizeBriefing(raw, members, runtime, fullWeek) {
  const source = isPlainObject(raw?.briefing) ? raw.briefing : (isPlainObject(raw) ? raw : {});
  const optionSource = source.options ?? source.planOptions ?? {};
  const objective = isPlainObject(source.objective) ? source.objective : {};
  const activities = normalizeChoices(
    firstArray(source.headlineActivities, source.activities, optionSource.headlineActivities, optionSource.activities),
    FALLBACK_ACTIVITIES,
    'activity'
  );
  const supportActions = normalizeChoices(
    firstArray(source.supportActions, source.supports, optionSource.supportActions, optionSource.supports),
    FALLBACK_SUPPORTS,
    'support'
  );
  const memberSource = firstArray(source.focusMembers, source.members, optionSource.focusMembers, optionSource.members);
  const focusMembers = fullWeek && source.focusMembers?.length === 0 ? [] : normalizeFocusMembers(memberSource, members);
  const hud = readHud(runtime);

  return {
    contentQuality: source.contentQuality ?? {},
    contentRisks: source.contentRisks ?? {},
    followupGroups: source.followupGroups ?? [],
    burnoutMembers: source.burnoutMembers ?? [],
    crises: source.crises ?? [],
    graduationRisks: source.graduationRisks ?? [],
    coaches: source.coaches ?? [], coachMarket: source.coachMarket ?? [],
    trainingFocuses: source.trainingFocuses ?? [],
    facilities: source.facilities ?? [],
    offers: source.offers ?? [], weekProgram: source.weekProgram ?? [], recruitOpen: source.recruitOpen,
    candidates: source.candidates ?? [],
    singleMembers: source.singleMembers ?? [],
    singleProject: source.singleProject,
    weekDates: source.weekDates ?? source.liveDates ?? [],
    liveDates: source.liveDates ?? [],
    assessment: source.assessment,
    mcDebut: source.mcDebut,
    margin:source.margin,peerNotebook:source.peerNotebook,quarter:source.quarter,agenda:source.agenda,readiness:source.readiness,
    lastSlot: source.lastSlot,
    senior: source.senior,
    mentorOptions: source.mentorOptions ?? {seniors:[], juniors:[]},
    liveUnavailable: source.liveUnavailable ?? {},
    liveAssignments: source.liveAssignments ?? {},
    locked: source.locked === true,
    goods: isPlainObject(source.goods) ? source.goods : null,
    eyebrow: firstText(source.eyebrow, source.periodLabel, source.weekLabel, hud.weekLabel, '本週簡報'),
    title: firstText(source.title, source.headline, objective.title, objective.label, source.objective, '今週先做好一件事'),
    summary: firstText(source.summary, source.description, source.message, objective.summary, objective.description, objective.detail, '揀一個主活動，再安排焦點成員與支援。'),
    note: firstText(source.note, source.advisorNote, source.guidance, objective.detail, '資源有限，集中做好一件事就夠。'),
    context: firstText(source.context, source.background, source.detail, objective.detail, '市場、成員狀態與營運節奏已整理成以下選項。'),
    signals: normalizeMetrics(firstNonEmptyCollection(source.signals, source.metrics, source.kpis, source.resources))
      .map((metric) => metric.label === '資金變化' ? { ...metric, label: '營運資金' } : metric),
    activities,
    focusMembers,
    supportActions,
    cue: source.sceneCue ?? source.cue ?? null,
  };
}

function normalizePreview(raw, briefing, plan) {
  const source = isPlainObject(raw?.preview) ? raw.preview : (isPlainObject(raw) ? raw : {});
  const metrics = normalizeMetrics(firstNonEmptyCollection(source.metrics, source.estimates, source.stats, source.resourceChanges));
  if (!metrics.length) {
    const chance = firstDefined(source.successChance, source.chance, source.probability, source.estimate?.successChance);
    const cost = firstDefined(source.cost, source.estimatedCost, source.estimate?.cost);
    const impact = firstDefined(source.impact, source.expectedImpact, source.estimate?.impact);
    if (chance !== undefined) metrics.push({ label: '成功機會', value: formatPercent(chance) });
    if (cost !== undefined) metrics.push({ label: '預計花費', value: formatYen(cost) });
    if (impact !== undefined) metrics.push({ label: '預期影響', value: String(impact) });
  }
  const activity = briefing?.activities?.find((item) => item.id === plan.headlineActivityId);
  return {
    activityForecast: source.activityForecast ?? [],
    followWeek:source.followWeek,
    mcForecast: source.mcForecast,
    lastSlot: source.lastSlot,
    forecast: source.forecast ?? [],
    coachComparison: source.coachComparison ?? [],
    injuryComparison: source.injuryComparison ?? [],
    title: firstText(source.title, source.headline, activity?.label, '本週安排'),
    summary: firstText(source.summary, source.assessment, source.description, '安排可行，可以開始。'),
    note: firstText(source.note, source.advisorNote, source.recommendation, source.memberMoment?.text, source.memberMoment?.message, source.memberMoment?.quote, '如果你滿意，就由這個方向展開本週。'),
    metrics,
    outcomes: normalizeTextList(firstArray(source.outcomes, source.expectedEffects, source.effects, source.highlights)),
    warning: firstText(source.warning, normalizeTextList(source.warnings)[0], source.risk, ''),
    cue: source.sceneCue ?? source.cue ?? null,
  };
}

function renderAbilityChanges(text) {
  return escapeHtml(text).replace(/[↑↓]+(?: [＋+−-][0-9]+)?/g, marker =>
    `<span class="v2-ability-${marker.startsWith('↓') ? 'loss' : 'gain'}">${marker}</span>`);
}

function normalizeResult(raw, briefing, plan) {
  const source = isPlainObject(raw?.result) ? raw.result : (isPlainObject(raw) ? raw : {});
  const rawOutcome = String(source.outcome ?? source.status ?? '').toLowerCase();
  const success = typeof source.success === 'boolean'
    ? source.success
    : !['failed', 'failure', 'loss', 'bad', 'rough'].includes(rawOutcome);
  const activity = briefing?.activities?.find((item) => item.id === plan.headlineActivityId);
  const reactionSource = source.memberMoment ?? source.memberReaction ?? source.reaction ?? source.scene?.reaction;
  const selectionEpisode = lastSlotEpisode(source.lastSlot);
  const weeklyEpisode = selectionEpisode && !source.weeklyEpisode?.scenes.some(s=>s.key?.startsWith('last-slot-')) ? {
    ...source.weeklyEpisode, week:selectionEpisode.week,
    scenes:[...selectionEpisode.scenes, ...(source.weeklyEpisode?.scenes ?? [])].slice(0,3),
  } : source.weeklyEpisode;
  return {
    incomingMail: source.incomingMail ?? [],
    weeklyEpisode,
    lastSlot: source.lastSlot,
    mcDebut: source.mcDebut,
    scenes: Array.isArray(source.scenes) ? source.scenes : [],
    achievementWeek: source.achievementWeek,
    assessmentScene: source.assessmentScene,
    seniorScene: source.seniorScene,
    responseReport: source.responseReport ?? source.curtainReport,
    memberVoice: source.memberVoice,
    voiceReflection: source.voiceReflection,
    everydayStory: source.everydayStory,
    success,
    eyebrow: firstText(source.eyebrow, '本週結算'),
    title: firstText(source.title, source.headline, success ? '本週順利完成' : '本週留下了經驗'),
    summary: firstText(source.summary, source.message, source.description, `${activity?.label ?? '本週安排'}已完成。`),
    metrics: normalizeMetrics(firstNonEmptyCollection(source.metrics, source.resourceChanges, source.changes, source.deltas, source.stats)),
    activityComparison: source.activityComparison ?? [],
    followWeek:source.followWeek,
    comparison: source.comparison ?? [],
    abilityReport: source.abilityReport,
    recap: Array.isArray(source.recap) ? source.recap : [],
    goodsRecap: isPlainObject(source.goodsRecap) ? source.goodsRecap : null,
    reaction: typeof reactionSource === 'string'
      ? reactionSource
      : firstText(reactionSource?.text, reactionSource?.message, reactionSource?.quote, ''),
    reactionAvatar: firstText(reactionSource?.avatar, source.reactionAvatar, success ? '😊' : '🌱'),
    unlock: firstText(
      source.unlock?.label,
      source.unlock?.name,
      source.unlocks?.[0]?.label,
      source.unlocks?.[0]?.name,
      source.unlocks?.[0],
      source.unlockedItem,
      source.reward?.label,
      ''
    ),
    cue: source.sceneCue ?? source.cue ?? source.scene?.cue ?? null,
  };
}

function normalizeBusinessBoard(raw, members) {
  const source = isPlainObject(raw?.board) ? raw.board : (isPlainObject(raw) ? raw : {});
  const optionSource = isPlainObject(source.options) ? source.options : {};
  const rawProjects = firstArray(source.projects, optionSource.projects);
  const projects = normalizeChoices(rawProjects, FALLBACK_BUSINESS_PROJECTS, 'project');
  const focusMembers = normalizeFocusMembers(
    firstArray(
      source.focusMembers,
      source.recommendedMembers,
      source.members,
      optionSource.focusMembers,
      optionSource.recommendedMembers,
      optionSource.members
    ),
    members
  );
  const rawMembersByProject = firstPlainObject(
    source.recommendationsByProject,
    source.membersByProject,
    optionSource.recommendationsByProject,
    optionSource.membersByProject
  );
  const membersByProject = Object.fromEntries(projects.map((project) => {
    const projectMembers = rawMembersByProject?.[project.id];
    return [
      project.id,
      Array.isArray(projectMembers) && projectMembers.length
        ? normalizeFocusMembers(projectMembers, members)
        : focusMembers,
    ];
  }));
  const rawDirections = source.directionsByProject ?? optionSource.directionsByProject ?? source.directions ?? optionSource.directions;
  const rawProjectById = new Map(rawProjects.map((item) => {
    const project = isPlainObject(item) ? item : {};
    return [firstText(project.id, project.key, project.value, project.project, project.projectId), project];
  }));
  const directionsByProject = {};

  for (const project of projects) {
    const projectSource = rawProjectById.get(project.id) ?? {};
    let directionList = [];
    if (isPlainObject(rawDirections)) {
      directionList = firstArray(rawDirections[project.id], rawDirections.default);
    } else if (Array.isArray(rawDirections)) {
      const matching = rawDirections.filter((item) => {
        if (!isPlainObject(item)) return true;
        const projectId = firstText(item.project, item.projectId, item.type, '');
        return !projectId || projectId === project.id;
      });
      directionList = matching;
    }
    directionList = firstArray(projectSource.directions, projectSource.options, directionList);
    const fallback = FALLBACK_BUSINESS_DIRECTIONS[project.id] ?? [];
    directionsByProject[project.id] = normalizeChoices(directionList, fallback, 'direction');
  }

  const availableValue = firstDefined(source.available, source.actionAvailable, source.canPropose, true);
  const recentSource = source.recentResult ?? source.lastResult ?? null;
  const recentResult = recentSource
    ? {
        title: typeof recentSource === 'string'
          ? recentSource
          : firstText(recentSource.title, recentSource.headline, recentSource.label, '最近一次提案'),
        summary: typeof recentSource === 'string'
          ? ''
          : firstText(recentSource.summary, recentSource.message, recentSource.description, ''),
      }
    : null;
  const resources = normalizeMetrics(firstNonEmptyCollection(source.resources, source.metrics, source.budget))
    .map((metric) => metric.label === '資金變化' ? { ...metric, label: '營運資金' } : metric);
  return {
    eyebrow: firstText(source.eyebrow, source.periodLabel, '作品商務'),
    title: firstText(source.title, source.headline, '今週商務桌'),
    summary: firstText(source.summary, source.description, '集中做好一份提案。'),
    note: firstText(source.note, source.managerNote, source.guidance, '先選企劃，再配對成員與呈現方向。'),
    projects,
    focusMembers,
    membersByProject,
    directionsByProject,
    available: availableValue !== false,
    resources,
    recentResult,
    cue: source.sceneCue ?? source.cue ?? null,
  };
}

function normalizeBusinessPreview(raw, board, plan) {
  const source = isPlainObject(raw?.preview) ? raw.preview : (isPlainObject(raw) ? raw : {});
  const metrics = normalizeMetrics(firstNonEmptyCollection(source.metrics, source.estimates, source.resourceChanges, source.stats));
  if (!metrics.length) {
    const chance = firstDefined(source.successChance, source.chance, source.probability, source.estimate?.successChance);
    const cost = firstDefined(source.cost, source.estimatedCost, source.estimate?.cost);
    const reach = firstDefined(source.reach, source.expectedReach, source.estimate?.reach);
    if (chance !== undefined) metrics.push({ label: '成功機會', value: formatPercent(chance) });
    if (cost !== undefined) metrics.push({ label: '預計花費', value: formatYen(cost) });
    if (reach !== undefined) metrics.push({ label: '預期觸及', value: String(reach) });
  }
  const project = board?.projects?.find((item) => item.id === plan.project);
  return {
    title: firstText(source.title, source.headline, project?.label, '商務提案'),
    summary: firstText(source.summary, source.assessment, source.description, '提案可行，可以確認。'),
    note: firstText(source.note, source.managerNote, source.recommendation, '確認後就會使用本週商務行動。'),
    metrics,
    outcomes: normalizeTextList(firstArray(source.outcomes, source.expectedEffects, source.effects, source.highlights)),
    warning: firstText(source.warning, normalizeTextList(source.warnings)[0], source.risk, ''),
    cue: source.sceneCue ?? source.cue ?? null,
  };
}

function normalizeBusinessResult(raw, board, plan) {
  const source = isPlainObject(raw?.result) ? raw.result : (isPlainObject(raw) ? raw : {});
  const rawOutcome = String(source.outcome ?? source.status ?? '').toLowerCase();
  const success = typeof source.success === 'boolean'
    ? source.success
    : !['failed', 'failure', 'loss', 'bad', 'rough'].includes(rawOutcome);
  const project = board?.projects?.find((item) => item.id === plan.project);
  const reactionSource = source.memberMoment ?? source.memberReaction ?? source.reaction ?? source.scene?.reaction;
  return {
    success,
    title: firstText(source.title, source.headline, success ? '提案順利完成' : '提案留下了經驗'),
    summary: firstText(source.summary, source.message, source.description, `${project?.label ?? '商務提案'}已完成。`),
    metrics: normalizeMetrics(firstNonEmptyCollection(source.metrics, source.resourceChanges, source.changes, source.deltas, source.stats)),
    reaction: typeof reactionSource === 'string'
      ? reactionSource
      : firstText(reactionSource?.text, reactionSource?.message, reactionSource?.quote, ''),
    reactionAvatar: firstText(reactionSource?.avatar, source.reactionAvatar, success ? '😊' : '🌱'),
    unlock: firstText(
      source.unlock?.label,
      source.unlock?.name,
      source.unlocks?.[0]?.label,
      source.unlocks?.[0]?.name,
      source.unlocks?.[0],
      source.unlockedItem,
      source.reward?.label,
      ''
    ),
    cue: source.sceneCue ?? source.cue ?? source.scene?.cue ?? null,
  };
}

function normalizeChoices(rawList, fallback, kind) {
  const list = Array.isArray(rawList) && rawList.length ? rawList : fallback;
  return list.slice(0, 8).map((item, index) => {
    const primitiveValue = typeof item === 'string' || typeof item === 'number' ? String(item) : '';
    const source = isPlainObject(item) ? item : { label: item };
    const id = firstText(
      source.id,
      source.key,
      source.value,
      kind === 'activity'
        ? source.activityId
        : kind === 'project'
          ? firstText(source.project, source.projectId, source.type)
          : kind === 'direction'
            ? firstText(source.direction, source.directionId)
            : source.supportActionId,
      primitiveValue,
      `${kind}-${index + 1}`
    );
    return {
      id,
      label: firstText(source.label, source.title, source.name, primitiveValue, `選項 ${index + 1}`),
      description: firstText(source.description, source.summary, source.hint, ''),
      meta: firstText(source.meta, source.badge, source.impactLabel, source.effectHint, ''),
      icon: firstText(source.icon, ''),
    };
  });
}

function normalizeFocusMembers(rawList, members) {
  const byId = new Map(members.map((member) => [member.id, member]));
  const sourceList = Array.isArray(rawList) && rawList.length ? rawList : members;
  const result = sourceList.map((item, index) => {
    if (typeof item === 'string' || typeof item === 'number') {
      const id = String(item);
      return byId.get(id) ?? { id, label: id, meta: '推薦', image: '', initials: id.slice(0, 2) };
    }
    const normalized = normalizeMember(item, index);
    const canonical = byId.get(normalized.id);
    if (!canonical) return normalized;
    return {
      ...normalized,
      ...canonical,
      id: canonical.id,
      energy: item.energy ?? canonical.energy,
      label: firstText(canonical.label, normalized.label),
      image: firstText(canonical.image, normalized.image),
      meta: firstText(item?.recommendationLabel, item?.meta, item?.recommendation, normalized.meta, canonical.meta, '可安排'),
      initials: firstText(canonical.initials, normalized.initials),
    };
  });
  if (!result.length) {
    return [{ id: 'group', label: '全體成員', meta: '團體安排', image: '', initials: '全員' }];
  }
  return uniqueById(result).slice(0, 60);
}

function normalizeMembers(input, runtime) {
  const provided = toObjectArray(input);
  const runtimeMembers = toObjectArray(readRuntimeState(runtime)?.members);
  const source = provided.length ? provided : runtimeMembers;
  return uniqueById(source.map((member, index) => normalizeMember(member, index)));
}

function normalizeMember(member, index) {
  const source = isPlainObject(member) ? member : {};
  const profile = isPlainObject(source.profile) ? source.profile : source;
  const identity = isPlainObject(source.identity) ? source.identity : {};
  const id = firstText(
    profile.id,
    source.id,
    source.memberId,
    identity.officialId,
    identity.nameKey,
    `member-${index + 1}`
  );
  const label = firstText(
    profile.name_zh_hk,
    profile.name_ja,
    profile.name,
    source.name,
    source.label,
    identity.nameKey,
    `成員 ${index + 1}`
  );
  const image = firstText(
    profile.image,
    profile.portraitUrl,
    source.image,
    source.imageUrl,
    source.portraitUrl,
    source.media?.portraitUrl,
    source.media?.avatarUrl,
    ''
  );
  const statusMeta = Number.isFinite(Number(source.energy))
    ? `體力 ${Math.round(Number(source.energy))}`
    : Number.isFinite(Number(source.morale)) ? `士氣 ${Math.round(Number(source.morale))}` : '';
  const meta = firstText(
    source.recommendationLabel,
    source.meta,
    source.recommendation,
    source.fitLabel,
    profile.generation,
    profile.role,
    source.status?.label,
    source.status,
    statusMeta,
    '可安排'
  );
  return {
    id,
    label,
    name_ja: firstText(profile.name_ja, source.name_ja),
    image,
    meta,
    initials: Array.from(label).filter((char) => !/\s/.test(char)).slice(0, 2).join(''),
  };
}

function normalizeMetrics(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item, index) => {
      if (isPlainObject(item)) {
        return {
          label: firstText(item.label, item.name, item.key, `指標 ${index + 1}`),
          value: firstText(item.displayValue, item.value, item.text, '—'),
        };
      }
      return { label: `指標 ${index + 1}`, value: String(item) };
    }).filter((item) => item.value);
  }
  if (isPlainObject(raw)) {
    return Object.entries(raw).map(([key, value]) => ({
      label: humanizeKey(key),
      value: formatMetricValue(key, value),
    }));
  }
  return [];
}

function readHud(runtime) {
  const gameState = readRuntimeState(runtime);
  const explicitWeek = firstDefined(gameState?.meta?.week, gameState?.calendar?.week, gameState?.week);
  const week = explicitWeek === undefined
    ? firstFinite(gameState?.meta?.tick, 0) + (gameState?.flags?.runState?.locked ? 0 : 1)
    : firstFinite(explicitWeek, 1);
  const date = firstText(gameState?.meta?.date, gameState?.calendar?.date, '');
  const funds = firstFinite(
    gameState?.resources?.funds,
    gameState?.global?.funds,
    gameState?.finance?.cashBalance,
    gameState?.finance?.funds,
    gameState?.funds,
    0
  );
  const noticeCount = firstFinite(
    gameState?.inbox?.pendingCount,
    gameState?.operations?.pendingCount,
    arrayLength(gameState?.inbox?.pending),
    arrayLength(gameState?.messages?.pending),
    0
  );
  return {
    weekLabel: `第 ${Math.max(1, Math.trunc(week))} 週`,
    dateLabel: formatDate(date),
    funds,
    noticeCount: Math.max(0, Math.trunc(noticeCount)),
    producerName: readProducerName(runtime),
  };
}

function readRuntimeState(runtime) {
  try {
    return runtime?.getState?.() ?? runtime?.gameState ?? {};
  } catch {
    return runtime?.gameState ?? {};
  }
}

function readProducerName(runtime) {
  return firstText(
    readRuntimeState(runtime)?.producer?.name,
    readRuntimeState(runtime)?.producer?.profile?.name,
    ''
  );
}

function isProducerReadyFromRuntime(runtime) {
  const producer = readRuntimeState(runtime)?.producer;
  return producer?.setup?.completed === true || producer?.completed === true;
}

function toFacadePlan(plan) {
  return {
    activity: plan.headlineActivityId,
    mcDebut: plan.mcDebut,
    quarter: plan.quarter,
    peerReply: plan.peerReply, marginChoice:plan.marginChoice,
    restDay:plan.restDay,debutRestDate:plan.debutRestDate,
    lastSlot: plan.lastSlot,
    voiceReply: plan.voiceReply,
    memberId: plan.focusMemberId,
    support: plan.supportActionId,
    startGoods: plan.startGoods, goodsSample: plan.goodsSample, goodsMember: plan.goodsMember, offerChoices: plan.offerChoices,
    career: plan.career, pressure: plan.pressure, careId: plan.careId, crisisChoices: plan.crisisChoices, singleCenter: plan.singleCenter, singleTitle: plan.singleTitle, singleCast: plan.singleCast,
    coachId: plan.coachChoice?.startsWith('staff:') ? plan.coachChoice.slice(6) : '',
    hireCoach: plan.coachChoice?.startsWith('hire:') ? plan.coachChoice.slice(5) : '',
    mentorId: plan.mentorId, juniorId: plan.juniorId, senior: plan.senior, assessment: plan.assessment, focus: plan.focus, facilityKey: plan.facilityKey, gradId: plan.gradId, gradAction: plan.gradAction, signId: plan.signId, scan: plan.scan, contentLead: plan.contentLead, content: plan.content,
    savedShows:plan.savedShows, parts:plan.parts, setlist: plan.setlist, liveDate: plan.liveDate, liveCast: plan.liveCast, liveSize: plan.liveSize,
  };
}

function toBusinessFacadePlan(plan) {
  return {
    project: plan.project,
    memberId: plan.memberId,
    direction: plan.direction,
  };
}

function isBusinessPlanComplete(plan) {
  return Boolean(plan.project && plan.memberId && plan.direction);
}

function getBusinessDirections(board, projectId) {
  const directions = board?.directionsByProject?.[projectId];
  return Array.isArray(directions) ? directions : [];
}

function getBusinessMembers(board, projectId) {
  const projectMembers = board?.membersByProject?.[projectId];
  if (Array.isArray(projectMembers) && projectMembers.length) return projectMembers;
  return Array.isArray(board?.focusMembers) ? board.focusMembers : [];
}

function businessStepHeading(stage) {
  if (stage === 1) return '今次做邊類企劃？';
  if (stage === 2) return '由邊位成員做焦點？';
  return '用邊個方向呈現？';
}

function businessTabForProject(projectId) {
  return Object.entries(BUSINESS_TAB_PROJECT).find(([, value]) => value === projectId)?.[0] ?? '';
}

function isPlanComplete(plan) {
  return Boolean(plan.headlineActivityId && plan.focusMemberId && plan.supportActionId);
}

function getSection(sectionId) {
  return SECTION_REGISTRY.find((section) => section.id === sectionId) ?? SECTION_REGISTRY[0];
}

function cue(sceneId, actorId, expression, propIds) {
  const actorNames = {
    'staff-guide': '營運顧問',
    captain: '總監督',
    'member-guide': '成員代表',
  };
  return {
    sceneKey: sceneId,
    headline: '',
    eyebrow: '',
    propCue: propIds,
    actor: {
      memberId: actorId,
      name: actorNames[actorId] ?? '',
      imageUrl: '',
      reaction: expression,
    },
  };
}

function normalizeCue(value) {
  if (typeof value === 'string') return cue(value, '', 'neutral', []);
  const source = isPlainObject(value) ? value : {};
  const actor = isPlainObject(source.actor) ? source.actor : {};
  const rawProps = firstDefined(source.propCue, source.propCues, source.propIds, source.props);
  return {
    sceneKey: firstText(source.sceneKey, source.sceneId, source.id, source.scene, 'office'),
    headline: firstText(source.headline, source.title, ''),
    eyebrow: firstText(source.eyebrow, source.dialogueKey, source.lineKey, ''),
    propCue: Array.isArray(rawProps) ? rawProps.map(String) : rawProps ? [String(rawProps)] : [],
    actor: {
      memberId: firstText(actor.memberId, source.actorId, source.memberId, ''),
      name: firstText(actor.name, source.actorName, ''),
      imageUrl: firstText(actor.imageUrl, source.imageUrl, ''),
      reaction: firstText(actor.reaction, source.expression, source.reaction, 'neutral'),
    },
  };
}

function stableCueKey(value) {
  return [
    value.sceneKey,
    value.headline,
    value.eyebrow,
    value.propCue.join(','),
    value.actor.memberId,
    value.actor.name,
    value.actor.reaction,
  ].join('|');
}

function icon(paths) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths}</svg>`;
}

function firstArray(...values) {
  return values.find((value) => Array.isArray(value) && value.length) ?? [];
}

function firstPlainObject(...values) {
  return values.find((value) => isPlainObject(value) && Object.keys(value).length) ?? {};
}

function firstNonEmptyCollection(...values) {
  return values.find((value) => (
    (Array.isArray(value) && value.length > 0)
    || (isPlainObject(value) && Object.keys(value).length > 0)
  )) ?? [];
}

function firstText(...values) {
  for (const value of values) {
    if (value === 0) return '0';
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}

function firstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function firstFinite(...values) {
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return 0;
}

function arrayLength(value) {
  return Array.isArray(value) ? value.length : Number.NaN;
}

function toObjectArray(value) {
  if (Array.isArray(value)) return value;
  if (value instanceof Map) return Array.from(value.values());
  if (isPlainObject(value)) return Object.values(value);
  return [];
}

function uniqueById(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = String(item.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeTextList(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (typeof item === 'string' || typeof item === 'number') return String(item);
    return firstText(item?.label, item?.text, item?.description, item?.message, '');
  }).filter(Boolean);
}

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function formatYen(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '¥ —';
  try {
    return new Intl.NumberFormat('ja-JP', {
      style: 'currency',
      currency: 'JPY',
      maximumFractionDigits: 0,
    }).format(numeric);
  } catch {
    return `¥ ${Math.round(numeric).toLocaleString()}`;
  }
}

function formatPercent(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value ?? '—');
  const percent = numeric > 0 && numeric <= 1 ? numeric * 100 : numeric;
  return `${Math.round(percent)}%`;
}

function formatMetricValue(key, value) {
  if (isPlainObject(value)) return firstText(value.displayValue, value.value, value.text, '—');
  if (/chance|rate|percent|probability/i.test(key)) return formatPercent(value);
  if (/cost|fund|cash|money|budget/i.test(key)) return formatYen(value);
  if (typeof value === 'number') return new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value);
  return String(value ?? '—');
}

function humanizeKey(key) {
  const known = {
    successChance: '成功機會',
    chance: '成功機會',
    cost: '預計花費',
    funds: '資金變化',
    fans: '粉絲',
    fanDelta: '粉絲變化',
    morale: '士氣',
    trust: '信任',
    fatigue: '疲勞',
    energy: '體力變化',
    revenue: '收入',
    expense: '支出',
  };
  if (known[key]) return known[key];
  return String(key).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
}

function formatDate(value) {
  if (!value) return '開局日';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  try {
    return new Intl.DateTimeFormat('zh-HK', { month: 'short', day: 'numeric', weekday: 'short' }).format(date);
  } catch {
    return String(value);
  }
}

function safeImageUrl(value) {
  if (!value || typeof value !== 'string') return '';
  try {
    const url = new URL(value, globalThis.location?.href ?? 'https://localhost/');
    if (['http:', 'https:', 'blob:'].includes(url.protocol)) return url.href;
    if (url.protocol === 'data:' && /^data:image\/(?:png|jpe?g|gif|webp|avif);/i.test(value)) return value;
  } catch {
    return '';
  }
  return '';
}

function safeNavigationUrl(value, baseUrl) {
  if (!value || typeof value !== 'string') return '';
  try {
    const url = new URL(value, baseUrl ?? globalThis.location?.href ?? 'https://localhost/');
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function readableError(error, fallback) {
  if (typeof error === 'string' && error.trim()) return error.trim();
  if (typeof error?.message === 'string' && error.message.trim()) return error.message.trim();
  return fallback;
}

function clampInteger(value, minimum, maximum, fallback) {
  const numeric = Math.trunc(Number(value));
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(maximum, Math.max(minimum, numeric));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll('`', '&#096;');
}

function requestAnimationFrameSafe(callback) {
  const raf = globalThis.requestAnimationFrame ?? ((handler) => setTimeout(handler, 0));
  raf(callback);
}

export const APP_V2_SECTIONS = SECTION_REGISTRY;
export { APP_V2_VERSION };
