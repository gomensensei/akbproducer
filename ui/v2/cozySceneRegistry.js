export const COZY_SCENE_REGISTRY_VERSION = '0.1.0';

const STYLE_ID = 'akb-cozy-scene-registry-css';

const freezeRecord = (value) => Object.freeze(value);

export const COZY_PROPS = freezeRecord({
  phone: freezeRecord({
    key: 'phone',
    label: '電話通知',
    category: 'communication',
    className: 'cozy-prop--phone',
  }),
  newspaper: freezeRecord({
    key: 'newspaper',
    label: '本週報紙',
    category: 'media',
    className: 'cozy-prop--newspaper',
  }),
  towel: freezeRecord({
    key: 'towel',
    label: '成員推巾',
    category: 'merch',
    className: 'cozy-prop--towel',
  }),
  tshirt: freezeRecord({
    key: 'tshirt',
    label: '紀念 T-shirt',
    category: 'merch',
    className: 'cozy-prop--tshirt',
  }),
  stage_lights: freezeRecord({
    key: 'stage_lights',
    label: '舞台燈光',
    category: 'stage',
    className: 'cozy-prop--stage-lights',
  }),
  microphone: freezeRecord({
    key: 'microphone',
    label: '收音咪高峰',
    category: 'stage',
    className: 'cozy-prop--microphone',
  }),
  camera: freezeRecord({
    key: 'camera',
    label: '錄影機',
    category: 'media',
    className: 'cozy-prop--camera',
  }),
  merch_shelf: freezeRecord({
    key: 'merch_shelf',
    label: '周邊展示架',
    category: 'merch',
    className: 'cozy-prop--merch-shelf',
  }),
});

export const COZY_SCENES = freezeRecord({
  office: freezeScene({
    key: 'office',
    label: '事務所',
    palette: {
      sky: '#e5f4ef',
      wall: '#fff9ed',
      floor: '#d9c3a6',
      accent: '#67c2a3',
      accentSoft: '#cdeadd',
      trim: '#b89c7e',
      ink: '#665748',
    },
    backdrop: {
      motif: 'pinboard',
      lighting: 'window_daylight',
      surface: 'warm_wood',
      depth: 'intimate',
    },
    defaultProps: ['phone', 'newspaper'],
  }),
  theater: freezeScene({
    key: 'theater',
    label: 'AKB48 劇場',
    palette: {
      sky: '#303752',
      wall: '#514967',
      floor: '#9d735e',
      accent: '#f4c05f',
      accentSoft: '#fbe5a8',
      trim: '#dba2af',
      ink: '#443744',
    },
    backdrop: {
      motif: 'stage_curtain',
      lighting: 'warm_spotlight',
      surface: 'theater_stage',
      depth: 'wide',
    },
    defaultProps: ['stage_lights', 'microphone'],
  }),
  media_studio: freezeScene({
    key: 'media_studio',
    label: '媒體錄影廠',
    palette: {
      sky: '#dff2f8',
      wall: '#eef7f7',
      floor: '#b8ccd1',
      accent: '#6db8d5',
      accentSoft: '#cdebf3',
      trim: '#7e9ba5',
      ink: '#465d65',
    },
    backdrop: {
      motif: 'studio_panels',
      lighting: 'softbox',
      surface: 'matte_floor',
      depth: 'wide',
    },
    defaultProps: ['camera', 'microphone'],
  }),
  merch_corner: freezeScene({
    key: 'merch_corner',
    label: '周邊小店',
    palette: {
      sky: '#fdecef',
      wall: '#fff9f0',
      floor: '#d8b995',
      accent: '#ef9ca7',
      accentSoft: '#f8d7dc',
      trim: '#b98e73',
      ink: '#6c5148',
    },
    backdrop: {
      motif: 'shop_awning',
      lighting: 'display_glow',
      surface: 'light_wood',
      depth: 'intimate',
    },
    defaultProps: ['merch_shelf', 'towel', 'tshirt'],
  }),
  town_event: freezeScene({
    key: 'town_event',
    label: '城鎮活動廣場',
    palette: {
      sky: '#bfe6ee',
      wall: '#dff1d7',
      floor: '#b8d393',
      accent: '#efaa75',
      accentSoft: '#f7dbc0',
      trim: '#8fad73',
      ink: '#536249',
    },
    backdrop: {
      motif: 'town_bunting',
      lighting: 'open_air',
      surface: 'park_lawn',
      depth: 'open',
    },
    defaultProps: ['stage_lights', 'camera', 'towel'],
  }),
});

const SCENE_ALIASES = freezeRecord({
  hq: 'office',
  studio: 'media_studio',
  media: 'media_studio',
  tv_studio: 'media_studio',
  merch: 'merch_corner',
  merchandise: 'merch_corner',
  goods: 'merch_corner',
  shop: 'merch_corner',
  town: 'town_event',
  local_event: 'town_event',
  event: 'town_event',
  stage: 'theater',
});

const PROP_ALIASES = freezeRecord({
  document: 'newspaper',
  folder: 'newspaper',
  keycard: 'phone',
  mobile: 'phone',
  t_shirt: 'tshirt',
  shirt: 'tshirt',
  'oshi-towel': 'towel',
  oshi_towel: 'towel',
  'practice-tshirt': 'tshirt',
  practice_tshirt: 'tshirt',
  'stage-lights': 'stage_lights',
  lights: 'stage_lights',
  mic: 'microphone',
  'video-camera': 'camera',
  video_camera: 'camera',
  'merch-shelf': 'merch_shelf',
  shelf: 'merch_shelf',
});

const PALETTE_STYLE_TOKENS = freezeRecord({
  sky: '--cozy-backdrop-sky',
  wall: '--cozy-backdrop-wall',
  floor: '--cozy-backdrop-floor',
  accent: '--cozy-backdrop-accent',
  accentSoft: '--cozy-backdrop-accent-soft',
  trim: '--cozy-backdrop-trim',
  ink: '--cozy-backdrop-ink',
});

export function ensureCozySceneRegistryStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./cozySceneRegistry.css?v=cozy-v2-sprites-20260820', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function resolveCozyScene(sceneKey = 'office') {
  const key = normalizeToken(sceneKey);
  const resolvedKey = SCENE_ALIASES[key] || resolveLegacySceneKey(key) || key;
  return COZY_SCENES[resolvedKey] ?? COZY_SCENES.office;
}

export function resolveCozyProp(propKey) {
  const key = normalizeToken(propKey);
  return COZY_PROPS[PROP_ALIASES[key] ?? key] ?? null;
}

export function resolveCozySceneProps(sceneKey, propCues, options = {}) {
  const scene = resolveCozyScene(sceneKey);
  const requested = toList(propCues);
  const hasKnownRequestedProp = requested.some((value) => resolveCozyProp(value));
  const includeDefaults = options.includeDefaults ?? !hasKnownRequestedProp;
  const values = includeDefaults ? [...requested, ...scene.defaultProps] : requested;
  const maxProps = clampInteger(options.maxProps, 1, 8, 3);
  const seen = new Set();
  const props = [];

  for (const value of values) {
    const prop = resolveCozyProp(value);
    if (!prop || seen.has(prop.key)) continue;
    seen.add(prop.key);
    props.push(prop);
    if (props.length >= maxProps) break;
  }

  return props;
}

export function resolveCozySceneCue(sceneKey, propCues, options = {}) {
  const scene = resolveCozyScene(sceneKey);
  return {
    scene,
    sceneKey: scene.key,
    sceneLabel: scene.label,
    props: resolveCozySceneProps(scene.key, propCues, options),
  };
}

export function applyCozySceneTheme(element, sceneKey = 'office') {
  const scene = resolveCozyScene(sceneKey);
  if (!element) return scene;

  element.dataset.scene = scene.key;
  element.dataset.sceneLabel = scene.label;
  element.dataset.backdropMotif = scene.backdrop.motif;
  element.dataset.backdropLighting = scene.backdrop.lighting;
  element.dataset.backdropSurface = scene.backdrop.surface;
  element.dataset.backdropDepth = scene.backdrop.depth;

  if (element.style?.setProperty) {
    for (const [key, cssProperty] of Object.entries(PALETTE_STYLE_TOKENS)) {
      element.style.setProperty(cssProperty, scene.palette[key]);
    }
  }
  return scene;
}

export function renderCozyPropMarkup(propKey, options = {}) {
  const prop = resolveCozyProp(propKey);
  if (!prop) return '';
  const title = escapeHtml(prop.label);
  const className = `cozy-prop ${prop.className}`;

  switch (prop.key) {
    case 'phone':
      return `<div class="${className}" data-prop="phone" title="${title}" aria-hidden="true"><span class="cozy-prop__screen"></span><i></i></div>`;
    case 'newspaper':
      return `<div class="${className}" data-prop="newspaper" title="${title}" aria-hidden="true"><strong>AKB WEEKLY</strong><span></span><span></span></div>`;
    case 'towel':
      return `<div class="${className}" data-prop="towel" title="${title}" aria-hidden="true"><span>${escapeHtml(shortName(options.actorName))}</span></div>`;
    case 'tshirt':
      return `<div class="${className}" data-prop="tshirt" title="${title}" aria-hidden="true"><span>48</span></div>`;
    case 'stage_lights':
      return `<div class="${className}" data-prop="stage_lights" title="${title}" aria-hidden="true"><i></i><i></i><i></i></div>`;
    case 'microphone':
      return `<div class="${className}" data-prop="microphone" title="${title}" aria-hidden="true"><span></span><i></i></div>`;
    case 'camera':
      return `<div class="${className}" data-prop="camera" title="${title}" aria-hidden="true"><span></span><i></i><b></b></div>`;
    case 'merch_shelf':
      return `<div class="${className}" data-prop="merch_shelf" title="${title}" aria-hidden="true"><span></span><i></i><b></b></div>`;
    default:
      return '';
  }
}

function freezeScene(scene) {
  return freezeRecord({
    ...scene,
    palette: freezeRecord({ ...scene.palette }),
    backdrop: freezeRecord({ ...scene.backdrop }),
    defaultProps: Object.freeze([...scene.defaultProps]),
  });
}

function resolveLegacySceneKey(key) {
  if (!key || key === 'cozy-plan-preview' || key === 'cozy-business-preview') return 'office';
  if (key.startsWith('cozy-theater-')) return 'theater';
  if (key.startsWith('cozy-training-')) return 'office';
  if (key.startsWith('cozy-promotion-')) return 'media_studio';
  if (key.startsWith('cozy-business-goods-')) return 'merch_corner';
  if (key.startsWith('cozy-business-job-')) return 'media_studio';
  if (key.startsWith('cozy-business-promotion-local_event')) return 'town_event';
  if (key.startsWith('cozy-business-promotion-')) return 'media_studio';
  return '';
}

function normalizeToken(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function toList(value) {
  if (Array.isArray(value)) return value;
  return value == null || value === '' ? [] : [value];
}

function clampInteger(value, min, max, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(numeric)));
}

function shortName(value) {
  const compact = String(value ?? '').trim().replace(/\s+/g, '');
  return compact.slice(-4) || 'MEMBER';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export default {
  COZY_SCENE_REGISTRY_VERSION,
  COZY_SCENES,
  COZY_PROPS,
  ensureCozySceneRegistryStyles,
  resolveCozyScene,
  resolveCozyProp,
  resolveCozySceneProps,
  resolveCozySceneCue,
  applyCozySceneTheme,
  renderCozyPropMarkup,
};
