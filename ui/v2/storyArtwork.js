import {castBackdrop} from './sceneBackdrop.js';

// Weekly episodes are saved with their original scene keys. Resolve art when displaying
// them so old careers, sequels and journal replays use the same artwork as new games.
const art = (place, ...props) => ({place, props});
const scenes = {
  'ticket-sketch-opening': art(null, 'note'),
  'ticket-sketch-return': art(null, 'note'),
  'lunch-note-open': art(null, null, null, 'bento', 'note'),
  'lunch-margin-0': art(null, 'bento', 'note'),
  'lunch-margin-2': art(null, 'pencil', 'note'),
  'lunch-margin-5': art(null, 'bento'),
  'audience-postcard-0': art(null, 'note'),
  'audience-postcard-1': art(null, 'pencil', 'note'),
  'audience-postcard-2': art(null, 'note'),
  'street-piano-1': art(null, null, null, null, 'practice-book'),
  'street-sewing-3': art(null, null, 'stool', 'stool'),
  'left-ear-open': art(null, null, null, 'earphones'),
  'shop-queue-return': art(null, null, null, 'tea-pair'),
  'dedication-pencil': art(null, 'letter-open', 'letter-open', 'letter-open', 'letter-open', 'pencil'),
  'last-slot-opening': art(null, 'setlist', 'setlist', 'pencil', 'setlist'),
  'last-slot-release-desk': art(null, 'lyrics'),
  'last-slot-release-door': art(null, 'pencil'),
  'last-slot-closed': art(null, 'setlist'),
  supper: art('fried-stall', 'croquettes'),
  'croquette-order': art('fried-stall', 'croquettes'),
  'croquette-sound': art('fried-stall', 'croquettes', 'croquettes', 'phone'),
  taiyaki: art('fish-stall', 'taiyaki', 'taiyaki-bitten'),
  'taiyaki-return': art('fish-stall', 'taiyaki-pair'),
  'curry-white': art('curry-shop', 'curry', 'tshirt', 'curry'),
  'curry-map': art('curry-shop', 'phone', 'curry', 'phone'),
  pudding: art(null, 'pudding'),
  sandwich: art('station', 'egg-sandwich'),
  tea: art('drinks-stand', 'tea-pair'),
  umbrella: art(null, 'umbrella', 'bread-bag'),
  stock: art(null, 'merch-box'),
  setback: art(null, 'practice-book', 'pencil'),
  progress: art(null, 'phone'),
  encore: art(null, 'microphone', 'trainers'),
  'mirror-left': art(null, 'phone', 'watch'),
  'mirror-mark': art(null, 'tape'),
  'count-in': art(null, 'phone'),
  squeak: art(null, 'trainers'),
  'fan-page': art(null, 'lyrics', 'bottle'),
  'towel-line': art(null, 'towel-open'),
  'quiet-corner': art(null, 'stool'),
  'chair-note': art(null, 'note'),
  'photo-back': art(null, 'photo-back'),
  badge: art(null, 'badge-blue', 'duffel', 'badge-blue'),
  shirt: art(null, 'tshirt-folded', 'duffel'),
  paper: art(null, 'newspaper-open', 'bento', 'newspaper-open'),

  'count-in-return': art(null, 'phone'),
  'quiet-corner-return': art(null, 'stool', 'phone'),
  'chair-note-return': art(null, 'note', 'note', 'pencil'),
  'mirror-mark-return': art(null, 'tape'),

  'stamina-drop': art(null, 'bottle', 'towel'),
  recovery: art(null),
  tired: art(null, 'trainers'),
  'morale-up': art('station'),
  'morale-down': art(null, 'towel-open'),
  'loyalty-up': art(null, 'schedule-board', 'bread-bag'),
  'loyalty-down': art(null, 'phone-chat'),
  confidence: art(null, 'cue-cards'),
  vocal: art(null, 'lyrics'),
  dance: art(null, 'trainers'),
  expression: art(null, 'phone'),
  talk: art(null, 'cue-cards'),
  ambitious: art(null, 'practice-book'),
  'dance-gain': art(null, 'lyrics'),
  'vocal-gain': art(null, 'practice-book', 'pencil'),
  'dance-loss': art(null, 'phone'),
  introvert: art(null, 'phone', 'earphones'),
  extrovert: art(null, 'microphone'),
  planner: art(null, 'bag-list'),
  improv: art(null, 'cue-cards'),
  detail: art(null, 'tape'),
  ticket: art('station', 'ticket-wallet', 'egg-sandwich'),
  marker: art(null, 'markers'),
  locker: art(null, 'cinema-ticket', 'trainers'),
  light: art(null),
  ice: art('drinks-stand', 'ice-cup'),
  bag: art(null, 'duffel'),

  'hummed-harmony': art(null, null, null, 'kettle'),
  'hummed-harmony-sequel': art(null, 'kettle'),
  'one-elbow': art(null, 'phone'),
  'mirror-cover': art(null, 'towel-open'),
  'applause-gap': art(null, 'microphone'),
  'folded-fan': art(null, 'uchiwa-back'),
  'laces-bench': art(null, 'trainers'),
  'alarm-break': art(null, 'phone', null, 'socks'),
  'radio-lunch': art(null, 'radio'),
  'receipt-smile': art(null, 'phone'),
  'unsealed-envelope': art(null, 'letter-open'),
  'door-nameplate': art(null, 'schedule-board'),
  'counter-display': art(null, 'merch-box'),
  'quiet-lift': art(null),
  'shop-voice': art('convenience'),
  'shop-voice-sequel': art('convenience', null, null, 'onigiri'),
  'ceiling-stars': art(null),
  'ceiling-stars-sequel': art(null, 'star-fish'),
  'cup-sleeve': art(null, 'cup-sleeve'),
  'blind-earphones': art(null, 'earphones'),
  'last-train-note': art('station', 'wallet', 'onigiri', 'wallet'),
  'last-train-note-sequel': art('station', 'train-note-noodles'),
  'ginger-soba': art('soba-counter', 'soba'),
  'ginger-soba-sequel': art('soba-counter', 'soba-spoon'),
  'bakery-tongs': art('bakery', 'bread-tongs'),
  'oden-radish': art('convenience', 'oden'),
  'oden-radish-sequel': art('convenience', 'oden-halves'),
  'ramune-marble': art('drinks-stand', 'ramune'),
  'capsule-change': art('capsule-arcade', 'capsule'),
  'capsule-change-sequel': art('capsule-arcade', 'capsule', 'capsule', 'capsule-stand'),
  'word-chain': art(null, 'curry', 'onigiri'),
  'word-chain-sequel': art(null, 'onigiri', 'tofu', 'yuba-udon', 'century-egg'),
  'piano-key': art(null, 'mint'),
  'piano-key-sequel': art(null, 'bare-keys'),
  'camera-timer': art(null, 'phone'),
  'zipper-thread': art(null, 'zipper'),
  'zipper-thread-sequel': art(null, 'zipper', 'zipper-cord'),
  'fridge-thursday': art(null, 'cold-box', 'cold-box', 'cold-pads'),
  'fridge-thursday-sequel': art(null, 'cold-pads', 'bento', 'cold-box'),
  'umbrella-choir': art(null, 'umbrella', 'umbrella-watch'),
  'umbrella-choir-sequel': art(null, 'umbrella', 'watch'),
  'dry-stamp': art(null, 'stamp'),

  'mirror-cover-sequel': art(null, null, null, 'towel-open'),
  'applause-gap-sequel': art(null, 'microphone', 'stool', 'microphone'),
  'alarm-break-sequel': art(null, 'phone', 'socks', 'phone'),
  'door-nameplate-sequel': art(null, 'schedule-board'),
  'radio-lunch-sequel': art(null, 'radio', 'radio', 'bento'),
  'bakery-tongs-sequel': art('bakery', 'bread-tongs', 'bread-tongs', 'bread-tongs', 'bread-bag'),
  'dry-stamp-sequel': art(null, 'diary', 'stamp', 'diary'),

  'voice-ceiling': art(null, 'diary'),
  'voice-frustration': art(null, 'practice-book'),
  'voice-ambition': art(null, 'practice-book'),
  'voice-variety': art(null, 'cue-cards'),
  'voice-audience': art(null, 'microphone'),
  'house-key': art(null, 'keyring'),
  'house-book': art(null, 'diary'),
};

const theaterProps = new Set([
  'badge-blue', 'letter-open', 'newspaper-open', 'phone', 'phone-chat', 'photo-back',
  'setlist', 'setlist-checked', 'towel', 'towel-open', 'tshirt', 'tshirt-folded', 'uchiwa-back',
]);

// Journal voice entries store a theme but no background. Use the same
// reference-based theatre art for the voice card and its animated episode.
const voiceLocations = {
  'voice-ceiling': '20-dressing-room-a',
  'voice-frustration': '26-rehearsal-formation',
  'voice-ambition': '01-rehearsal-rest',
  'voice-audience': '34-theater-stage-left',
  'voice-variety': '14-livestream-host',
};

const stageLeft = '34-theater-stage-left';
const dressingRoom = '20-dressing-room-a';
const stageLocations = new Set([stageLeft,'03-theater-mc','18-theater-penlights','35-theater-spotlight']);

function careerArt(scene, beat) {
  const title = scene.title;
  if (['減少公演','帶教改期','畢業公演延期'].includes(title)) {
    return {background:dressingRoom,prop:'schedule-board'};
  }
  const teaching = title === '同後輩練接咪';
  const firstSolo = title === '第一次自己撐場';
  // The weekly cut places the backstage lines after the one onstage line.
  if (scene.backstageReplay || ((teaching || firstSolo) && beat > 0)) {
    return {background:dressingRoom,prop:teaching ? 'setlist' : 'phone'};
  }
  return {background:stageLeft,prop:'microphone'};
}

// Full-week saves keep each attempt in the voice journal. Match by member and
// the week being replayed so a later booking cannot change an earlier scene.
function voiceAttempt(scene, beat, stories, week) {
  for (const story of stories ?? []) {
    if ('voice-'+story.key+'-'+story.id !== scene.key || !story.reply) continue;
    const attempts = [story.reply,story.reply.encore,...(story.reply.followups ?? [])].filter(Boolean);
    const action = attempts.find(a=>a.week === week);
    const reflection = attempts.find(a=>a.reflectionWeek === week);
    if (reflection && (!action || beat === scene.lines?.length-1)) return {attempt:reflection,reflection:true};
    if (action) return {attempt:action};
  }
}

function voiceArt(base, attempt, reflection) {
  if (!attempt) return;
  if (attempt.completed === false) return {background:dressingRoom,prop:'schedule-board'};
  if (base === 'voice-audience') return reflection ? {background:dressingRoom,prop:'setlist'} : {background:stageLeft,prop:'microphone'};
  if (base === 'voice-variety') return {background:reflection ? dressingRoom : '14-livestream-host',
    prop:attempt.choice === 'guest' ? 'microphone' : 'cue-cards'};
  if (base === 'voice-ceiling') return {background:dressingRoom,prop:attempt.choice === 'prepare' ? 'schedule-board' : 'diary'};
  if (attempt.skill === 'dance') return {background:'26-rehearsal-formation',prop:'trainers'};
  if (attempt.skill === 'vocal') return {background:'01-rehearsal-rest',prop:'lyrics'};
  if (attempt.skill === 'expression') return {background:'02-choreography-review',prop:'phone'};
  return {background:voiceLocations[base],prop:attempt.choice === 'split' ? 'pencil' : 'practice-book'};
}

export function resolveStoryArt(scene, beat = 0, options = {}) {
  const {thumbnail = false, stories, week} = options;
  const key = scene.key ?? '';
  const base = key.startsWith('voice-') ? key.split('-').slice(0, 2).join('-')
    : scene.originKey ?? scene.recalls?.key ?? key.replace(/-(?:return|sequel)$/, '');
  const design = scenes[key] ?? scenes[base];
  // Only the generic Akihabara street shot may stand in for a shop or station.
  // A specifically assigned rehearsal, dressing-room or theatre angle takes precedence.
  let direction;
  if (key === 'career') direction = careerArt(scene,beat);
  if (key === 'assessment') {
    const announcement = scene.title === '20期正式昇格發表';
    direction = {background:announcement ? stageLeft : dressingRoom,prop:announcement ? 'microphone' : 'schedule-board'};
  }
  if (key.startsWith('voice-')) {
    const cue = options.attempt ? options : voiceAttempt(scene,beat,stories,week);
    direction = voiceArt(base,cue?.attempt,cue?.reflection);
  }
  const original = direction?.background ?? voiceLocations[base] ?? scene.background;
  const place = original === '22-akihabara-exterior' ? design?.place : null;
  const background = place
    ? './assets/story-art/' + (thumbnail ? 'thumbs/' : 'places/') + place + '.webp'
    : original ? castBackdrop(original, thumbnail) : null;
  const sequence = direction ? [direction.prop] : design?.props;
  const prop = sequence?.length ? sequence[Math.min(beat, sequence.length - 1)] : scene.prop;
  let propUrl = null;
  if (prop) {
    propUrl = sequence?.length && !theaterProps.has(prop)
      ? './assets/story-art/props/' + prop + '.webp'
      : './assets/theater-props/sprites/' + encodeURIComponent(prop) + '.png';
  }
  return {background,prop:propUrl,outfit:stageLocations.has(original) ? 'theater' : 'training',microphone:prop === 'microphone'};
}
