import {
  applyCozySceneTheme,
  ensureCozySceneRegistryStyles,
  renderCozyPropMarkup,
  resolveCozySceneCue,
} from './cozySceneRegistry.js?v=cozy-v2-sprites-20260820';

export const SCENE_DIRECTOR_VERSION = '0.3.0';

const STYLE_ID = 'akb-cozy-scene-director-css';

export const COZY_REACTIONS = Object.freeze({
  neutral: Object.freeze({ label: '平靜', symbol: '・' }),
  pleased: Object.freeze({ label: '安心', symbol: '♪' }),
  celebrate: Object.freeze({ label: '開心', symbol: '★' }),
  surprised: Object.freeze({ label: '驚喜', symbol: '!' }),
  worried: Object.freeze({ label: '擔心', symbol: '…' }),
  sad: Object.freeze({ label: '失落', symbol: '↓' }),
  frustrated: Object.freeze({ label: '不甘', symbol: '!' }),
  tired: Object.freeze({ label: '疲倦', symbol: 'z' }),
});

const REACTION_ALIASES = Object.freeze({
  happy: 'celebrate',
  hopeful: 'pleased',
  focused: 'neutral',
  proud: 'pleased',
  nervous: 'worried',
  uneasy: 'worried',
});

export function ensureSceneDirectorStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./sceneDirector.css?v=cozy-v2-sprites-20260820', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createSceneDirector(options = {}) {
  const documentRef = options.documentRef ?? globalThis.document;
  const members = options.members ?? [];
  const assetManifest = options.assetManifest ?? null;
  let host = null;
  let root = null;
  let currentCue = null;

  ensureSceneDirectorStyles(documentRef);
  ensureCozySceneRegistryStyles(documentRef);

  function mount(nextHost) {
    if (!nextHost?.replaceChildren) {
      throw new TypeError('sceneDirector.mount(host) requires a DOM element.');
    }

    if (root?.isConnected && root.parentElement !== nextHost) {
      root.remove();
    }

    host = nextHost;
    root = documentRef.createElement('section');
    root.className = 'cozy-scene';
    root.dataset.scene = 'office';
    root.dataset.reaction = 'neutral';
    root.setAttribute('aria-hidden', 'true');
    host.replaceChildren(root);
    render(createIdleCue());
    return api;
  }

  function show(rawCue = {}) {
    if (!root) {
      throw new Error('sceneDirector.show(cue) requires mount(host) first.');
    }

    currentCue = normalizeCue(rawCue, members, assetManifest);
    render(currentCue);
    return currentCue;
  }

  function render(cue) {
    if (!root) return;
    const reaction = normalizeReaction(cue?.actor?.reaction);
    const actorName = clean(cue?.actor?.name) || '成員';
    const imageUrl = safeImageUrl(cue?.actor?.imageUrl);
    const initials = buildInitials(actorName);
    const sceneCue = resolveCozySceneCue(cue?.sceneKey, cue?.propCue);
    const visual = cue?.actor?.visual ?? null;
    const spriteSheet = visual?.spriteSheet ?? null;

    applyCozySceneTheme(root, sceneCue.sceneKey);
    root.dataset.reaction = reaction;
    root.dataset.visualPilot = visual ? 'true' : 'false';
    root.dataset.spriteReady = spriteSheet ? 'pending' : 'false';
    applyVisualTokens(root, visual);
    root.innerHTML = `
      <div class="cozy-scene__backdrop" aria-hidden="true">
        <span class="cozy-scene__light cozy-scene__light--left"></span>
        <span class="cozy-scene__light cozy-scene__light--right"></span>
        <span class="cozy-scene__floor"></span>
      </div>
      <div class="cozy-scene__props">
        ${sceneCue.props.map((prop) => renderCozyPropMarkup(prop.key, { actorName })).join('')}
      </div>
      <figure class="cozy-scene__actor">
        <div class="cozy-scene__portrait-shell">
          <div class="cozy-scene__portrait-fallback" aria-hidden="true">${escapeHtml(initials)}</div>
          ${imageUrl ? `<img class="cozy-scene__portrait" src="${escapeHtml(imageUrl)}" alt="" loading="eager" decoding="async">` : ''}
          ${spriteSheet ? '<span class="cozy-scene__sprite" aria-hidden="true"></span>' : ''}
          <span class="cozy-scene__reaction-mark" aria-hidden="true">${escapeHtml(COZY_REACTIONS[reaction].symbol)}</span>
          <span class="cozy-scene__reaction-effects" aria-hidden="true"><i></i><i></i><i></i></span>
        </div>
        <figcaption>
          <strong>${escapeHtml(actorName)}</strong>
          <span>${escapeHtml(COZY_REACTIONS[reaction].label)}</span>
        </figcaption>
      </figure>
      <div class="cozy-scene__caption ${clean(cue?.headline) ? '' : 'is-idle'}">
        ${clean(cue?.eyebrow) ? `<span>${escapeHtml(cue.eyebrow)}</span>` : ''}
        <strong>${escapeHtml(clean(cue?.headline) || '準備好之後，今週就會開始。')}</strong>
      </div>
    `;

    const image = root.querySelector('.cozy-scene__portrait');
    image?.addEventListener('error', () => {
      image.hidden = true;
    }, { once: true });
    prepareSprite(root, spriteSheet, documentRef);
  }

  function dispose() {
    root?.remove();
    host = null;
    root = null;
    currentCue = null;
  }

  const api = {
    version: SCENE_DIRECTOR_VERSION,
    mount,
    show,
    dispose,
    getCurrentCue() {
      return currentCue;
    },
  };

  return api;
}

function normalizeCue(rawCue = {}, members = [], assetManifest = null) {
  const member = findMember(members, rawCue?.actor?.memberId ?? rawCue?.memberId);
  const actor = rawCue?.actor ?? {};
  const memberId = clean(actor.memberId ?? rawCue.memberId ?? member?.id ?? member?.profile?.id);
  const visual = findVisualEntry(assetManifest, memberId);
  const reaction = normalizeReaction(actor.reaction ?? rawCue.reaction);
  const sceneCue = resolveCozySceneCue(rawCue.sceneKey, rawCue.propCue ?? rawCue.propCues);
  return {
    sceneKey: sceneCue.sceneKey,
    headline: clean(rawCue.headline),
    eyebrow: clean(rawCue.eyebrow),
    propCue: sceneCue.props.map((prop) => prop.key),
    actor: {
      memberId,
      name: clean(actor.name) || clean(visual?.displayName) || resolveMemberName(member),
      imageUrl: safeImageUrl(actor.imageUrl) || safeImageUrl(visual?.source?.imageUrl) || resolveMemberImage(member),
      reaction,
      visual: visual ? {
        renderer: clean(visual.renderer),
        portraitPosition: clean(visual.portraitPosition),
        motionScale: finiteNumber(visual.motionScale, 1),
        palette: {
          primary: safeColor(visual.palette?.primary, '#67c2a3'),
          secondary: safeColor(visual.palette?.secondary, '#fffdf7'),
          accent: safeColor(visual.palette?.accent, '#f4c05f'),
        },
        spriteSheet: normalizeSpriteSheet(visual.spriteSheet, reaction),
      } : null,
    },
  };
}

function findVisualEntry(manifest, memberId) {
  const id = clean(memberId);
  if (!id || !manifest) return null;
  if (manifest?.byId && typeof manifest.byId === 'object') return manifest.byId[id] ?? null;
  if (Array.isArray(manifest?.roster)) return manifest.roster.find((entry) => clean(entry?.memberId) === id) ?? null;
  if (Array.isArray(manifest)) return manifest.find((entry) => clean(entry?.memberId) === id) ?? null;
  return null;
}

function applyVisualTokens(root, visual) {
  const style = root?.style;
  if (!style) return;
  if (!visual) {
    style.removeProperty('--scene-member-primary');
    style.removeProperty('--scene-member-secondary');
    style.removeProperty('--scene-member-accent');
    style.removeProperty('--scene-member-position');
    style.removeProperty('--scene-member-scale');
    style.removeProperty('--scene-sprite-columns');
    style.removeProperty('--scene-sprite-rows');
    style.removeProperty('--scene-sprite-size-x');
    style.removeProperty('--scene-sprite-size-y');
    style.removeProperty('--scene-sprite-x');
    style.removeProperty('--scene-sprite-y');
    style.removeProperty('--scene-sprite-frame-aspect');
    return;
  }
  style.setProperty('--scene-member-primary', safeColor(visual.palette?.primary, '#67c2a3'));
  style.setProperty('--scene-member-secondary', safeColor(visual.palette?.secondary, '#fffdf7'));
  style.setProperty('--scene-member-accent', safeColor(visual.palette?.accent, '#f4c05f'));
  style.setProperty('--scene-member-position', clean(visual.portraitPosition) || '50% 16%');
  style.setProperty('--scene-member-scale', String(Math.min(1.08, Math.max(0.96, finiteNumber(visual.motionScale, 1)))));
  const spriteSheet = visual.spriteSheet;
  if (!spriteSheet) {
    style.removeProperty('--scene-sprite-columns');
    style.removeProperty('--scene-sprite-rows');
    style.removeProperty('--scene-sprite-size-x');
    style.removeProperty('--scene-sprite-size-y');
    style.removeProperty('--scene-sprite-x');
    style.removeProperty('--scene-sprite-y');
    style.removeProperty('--scene-sprite-frame-aspect');
    return;
  }
  style.setProperty('--scene-sprite-columns', String(spriteSheet.columns));
  style.setProperty('--scene-sprite-rows', String(spriteSheet.rows));
  style.setProperty('--scene-sprite-size-x', `${spriteSheet.columns * 100}%`);
  style.setProperty('--scene-sprite-size-y', `${spriteSheet.rows * 100}%`);
  style.setProperty('--scene-sprite-x', `${spriteSheet.positionX}%`);
  style.setProperty('--scene-sprite-y', `${spriteSheet.positionY}%`);
  style.setProperty('--scene-sprite-frame-aspect', spriteSheet.frameAspectRatio);
}

function normalizeSpriteSheet(rawSpriteSheet, reaction) {
  const imageUrl = safeImageUrl(rawSpriteSheet?.imageUrl);
  if (!imageUrl) return null;

  const columns = boundedInteger(rawSpriteSheet?.columns, 1, 16, 1);
  const rows = boundedInteger(rawSpriteSheet?.rows, 1, 16, 1);
  const frameCount = columns * rows;
  const neutralFrame = boundedInteger(rawSpriteSheet?.frames?.neutral, 0, frameCount - 1, 0);
  const frameIndex = boundedInteger(rawSpriteSheet?.frames?.[reaction], 0, frameCount - 1, neutralFrame);
  const column = frameIndex % columns;
  const row = Math.floor(frameIndex / columns);

  return {
    imageUrl,
    columns,
    rows,
    frameIndex,
    frameAspectRatio: safeAspectRatio(rawSpriteSheet?.frameAspectRatio, '1 / 1.08'),
    positionX: columns === 1 ? 0 : roundPercentage((column / (columns - 1)) * 100),
    positionY: rows === 1 ? 0 : roundPercentage((row / (rows - 1)) * 100),
  };
}

function prepareSprite(sceneRoot, spriteSheet, documentRef) {
  const sprite = sceneRoot?.querySelector?.('.cozy-scene__sprite');
  if (!sprite || !spriteSheet?.imageUrl || !documentRef?.createElement) {
    if (sceneRoot?.dataset) sceneRoot.dataset.spriteReady = 'false';
    return;
  }

  const backgroundImage = `url("${escapeCssUrl(spriteSheet.imageUrl)}")`;
  sprite.style.backgroundImage = backgroundImage;
  const loader = documentRef.createElement('img');
  loader.alt = '';
  loader.decoding = 'async';

  const settle = (ready) => {
    if (!sceneRoot.contains(sprite)) return;
    sceneRoot.dataset.spriteReady = ready ? 'true' : 'false';
    if (ready) sprite.style.backgroundImage = backgroundImage;
    else sprite.style.removeProperty('background-image');
  };

  loader.addEventListener('load', () => settle(loader.naturalWidth > 0), { once: true });
  loader.addEventListener('error', () => settle(false), { once: true });
  loader.src = spriteSheet.imageUrl;
  if (loader.complete) settle(loader.naturalWidth > 0);
}

function createIdleCue() {
  return {
    sceneKey: 'office',
    headline: '',
    eyebrow: '',
    propCue: ['phone'],
    actor: {
      memberId: '',
      name: '本週焦點成員',
      imageUrl: '',
      reaction: 'neutral',
    },
  };
}

function findMember(members, memberId) {
  const id = clean(memberId);
  if (!id) return null;
  if (Array.isArray(members)) {
    return members.find((member) => clean(member?.id ?? member?.profile?.id) === id) ?? null;
  }
  if (members?.byId && typeof members.byId === 'object') return members.byId[id] ?? null;
  if (typeof members === 'object') return members[id] ?? null;
  return null;
}

function resolveMemberName(member) {
  return firstText(
    member?.profile?.name_zh_hk,
    member?.profile?.name_ja,
    member?.name_zh_hk,
    member?.name_ja,
    member?.name,
    '成員'
  );
}

function resolveMemberImage(member) {
  return safeImageUrl(
    firstText(
      member?.media?.portraitUrl,
      member?.media?.avatarUrl,
      member?.profile?.image,
      member?.image
    )
  );
}

function normalizeReaction(value) {
  const rawKey = normalizeToken(value, 'neutral');
  const key = REACTION_ALIASES[rawKey] ?? rawKey;
  return COZY_REACTIONS[key] ? key : 'neutral';
}

function normalizeToken(value, fallback = '') {
  const token = clean(value).toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
  return token || fallback;
}

function safeImageUrl(value) {
  const url = clean(value);
  if (!url) return '';
  if (/^data:image\/(?:png|jpe?g|gif|webp|avif);/i.test(url)) return url;
  try {
    const baseUrl = globalThis.document?.baseURI ?? globalThis.location?.href ?? import.meta.url;
    const normalized = new URL(url, baseUrl);
    if (['http:', 'https:', 'blob:'].includes(normalized.protocol)) return normalized.href;
  } catch {
    return '';
  }
  return '';
}

function safeColor(value, fallback) {
  const color = clean(value);
  return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
}

function finiteNumber(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function boundedInteger(value, minimum, maximum, fallback) {
  const numeric = Number(value);
  if (!Number.isInteger(numeric)) return fallback;
  return Math.min(maximum, Math.max(minimum, numeric));
}

function safeAspectRatio(value, fallback) {
  const ratio = clean(value).replace(/\s+/g, ' ');
  if (/^(?:\d+(?:\.\d+)?)(?:\s*\/\s*(?:\d+(?:\.\d+)?))?$/.test(ratio)) {
    const parts = ratio.split('/').map(Number);
    if (parts.every((part) => Number.isFinite(part) && part > 0)) return ratio;
  }
  return fallback;
}

function roundPercentage(value) {
  return Math.round(value * 10000) / 10000;
}

function escapeCssUrl(value) {
  return String(value ?? '')
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"')
    .replace(/[\n\r\f]/g, '');
}

function buildInitials(name) {
  const compact = clean(name).replace(/\s+/g, '');
  return compact.slice(0, 2) || '48';
}

function clean(value) {
  return String(value ?? '').trim();
}

function firstText(...values) {
  for (const value of values) {
    const text = clean(value);
    if (text) return text;
  }
  return '';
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
  SCENE_DIRECTOR_VERSION,
  COZY_REACTIONS,
  ensureSceneDirectorStyles,
  createSceneDirector,
};
