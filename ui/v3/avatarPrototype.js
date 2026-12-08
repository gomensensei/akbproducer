import {
  AVATAR_RIG_V3_CORE_PART_IDS,
  MEMBER_1_AVATAR_RIG_V3_PLACEHOLDER,
} from './avatarRigSchema.js';
import {
  getAvatarRasterPilotAsset,
} from './avatarRasterPilotManifest.js';
import {
  AVATAR_MODULAR_OUTFIT_SLOT_IDS,
  AVATAR_MODULAR_OUTFITS,
  AVATAR_MODULAR_PART_PIVOTS,
  AVATAR_MODULAR_REACTIONS,
  getAvatarModularAccessoryAsset,
  getAvatarModularCoreAsset,
  getAvatarModularOutfitAsset,
} from './avatarModularAssetManifest.js';

export const AVATAR_PROTOTYPE_V3_VERSION = '3.3.3-modular-rig.5';

export const AVATAR_PROTOTYPE_V3_REACTIONS = AVATAR_MODULAR_REACTIONS;

export const AVATAR_PROTOTYPE_V3_OUTFITS = AVATAR_MODULAR_OUTFITS;

const REACTION_LABELS = Object.freeze({
  neutral: '平靜',
  pleased: '開心',
  worried: '擔心',
});

const OUTFIT_LABELS = Object.freeze({
  handshake_tv: '握手／電視',
  training: '訓練',
  concert_music: '演唱會／音番',
  theater: '劇場公演',
  mv_other: 'MV／其他',
});

const OUTFIT_SLOT_IDS = AVATAR_MODULAR_OUTFIT_SLOT_IDS;
const FACE_PART_IDS = Object.freeze(['eyes', 'brows', 'nose', 'mouth']);
const PART_TO_OUTFIT_SLOT = Object.freeze({
  torso: 'outfitTorso',
  upperArmL: 'outfitUpperArmL',
  upperArmR: 'outfitUpperArmR',
  lowerArmL: 'outfitLowerArmL',
  lowerArmR: 'outfitLowerArmR',
  upperLegL: 'outfitUpperLegL',
  upperLegR: 'outfitUpperLegR',
  lowerLegL: 'outfitLowerLegL',
  lowerLegR: 'outfitLowerLegR',
  footL: 'outfitFootL',
  footR: 'outfitFootR',
});
const OUTFIT_SLOT_TO_PART = Object.freeze(Object.fromEntries(
  Object.entries(PART_TO_OUTFIT_SLOT).map(([partId, slotId]) => [slotId, partId])
));

export function createAvatarPrototype({
  target,
  initialReaction = 'neutral',
  initialOutfit = 'handshake_tv',
  referenceUrl = './assets/v3/avatars/1/reference/member-1-turnaround-alpha-v1.png',
} = {}) {
  if (!target || typeof target.querySelector !== 'function') {
    throw new TypeError('createAvatarPrototype requires a DOM target.');
  }

  let reaction = normalizeChoice(initialReaction, AVATAR_PROTOTYPE_V3_REACTIONS, 'neutral');
  let outfit = normalizeChoice(initialOutfit, AVATAR_PROTOTYPE_V3_OUTFITS, 'handshake_tv');
  let disposed = false;
  const listeners = [];

  target.innerHTML = renderAvatarPrototypeMarkup({ reaction, outfit, referenceUrl });

  const rig = target.querySelector('[data-av3-modular-rig]');
  const live = target.querySelector('[data-av3-live]');

  function updatePressed(selector, value) {
    target.querySelectorAll(selector).forEach((button) => {
      const selected = button.dataset.avatarReaction === value
        || button.dataset.avatarOutfit === value;
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function announce() {
    if (!live) return;
    live.textContent = `${REACTION_LABELS[reaction]}表情，${OUTFIT_LABELS[outfit]}服裝`;
  }

  function syncFaceLayers() {
    target.querySelectorAll('[data-av3-face-part]').forEach((image) => {
      const asset = getAvatarModularCoreAsset(image.dataset.av3FacePart, reaction);
      image.src = asset.png;
      image.closest('picture')?.querySelector('source')?.setAttribute('srcset', asset.webp);
    });
  }

  function syncOutfitLayers() {
    target.querySelectorAll('[data-av3-outfit-slot]').forEach((image) => {
      const asset = getAvatarModularOutfitAsset(image.dataset.av3OutfitSlot, outfit);
      image.src = asset.png;
      image.dataset.empty = String(asset.empty);
      image.closest('picture')?.querySelector('source')?.setAttribute('srcset', asset.webp);
    });
    // Switching costumes must update stacking as well as image URLs.
    // The initial handshake order otherwise leaves theater shoes on top.
    const headLayer = rig?.querySelector('[data-modular-part="head"]');
    if (headLayer) {
      for (const slot of modularOutfitOrder(outfit)) {
        const layer = rig.querySelector(`[data-modular-outfit-layer="${slot}"]`);
        if (layer) headLayer.before(layer);
      }
    }
    const accessoryImage = target.querySelector('[data-av3-accessory]');
    if (accessoryImage) {
      const asset = getAvatarModularAccessoryAsset(outfit);
      accessoryImage.src = asset.png;
      accessoryImage.closest('picture')?.querySelector('source')?.setAttribute('srcset', asset.webp);
    }
  }

  function syncReferenceComposite() {
    const asset = getAvatarRasterPilotAsset(reaction, outfit);
    const source = target.querySelector('[data-av3-reference-source]');
    const image = target.querySelector('[data-av3-reference-image]');
    source?.setAttribute('srcset', asset.webp);
    if (image) {
      image.src = asset.png;
      image.alt = `岩立沙穂 ${REACTION_LABELS[asset.reaction]}表情，${OUTFIT_LABELS[asset.outfit]}服裝 composite 參考圖`;
    }
  }

  function syncAccessibleName() {
    rig?.setAttribute('aria-label', `岩立沙穂 ${REACTION_LABELS[reaction]}表情，${OUTFIT_LABELS[outfit]}服裝 modular avatar`);
  }

  function setReaction(nextReaction, { shouldAnnounce = true } = {}) {
    if (disposed) return reaction;
    reaction = normalizeChoice(nextReaction, AVATAR_PROTOTYPE_V3_REACTIONS, reaction);
    rig?.setAttribute('data-reaction', reaction);
    syncFaceLayers();
    syncReferenceComposite();
    syncAccessibleName();
    updatePressed('[data-avatar-reaction]', reaction);
    if (shouldAnnounce) announce();
    return reaction;
  }

  function setOutfit(nextOutfit, { shouldAnnounce = true } = {}) {
    if (disposed) return outfit;
    outfit = normalizeChoice(nextOutfit, AVATAR_PROTOTYPE_V3_OUTFITS, outfit);
    rig?.setAttribute('data-outfit', outfit);
    syncOutfitLayers();
    syncReferenceComposite();
    syncAccessibleName();
    updatePressed('[data-avatar-outfit]', outfit);
    if (shouldAnnounce) announce();
    return outfit;
  }

  target.querySelectorAll('[data-avatar-reaction]').forEach((button) => {
    const handler = () => setReaction(button.dataset.avatarReaction);
    button.addEventListener('click', handler);
    listeners.push([button, handler]);
  });

  target.querySelectorAll('[data-avatar-outfit]').forEach((button) => {
    const handler = () => setOutfit(button.dataset.avatarOutfit);
    button.addEventListener('click', handler);
    listeners.push([button, handler]);
  });

  setReaction(reaction, { shouldAnnounce: false });
  setOutfit(outfit, { shouldAnnounce: false });

  return Object.freeze({
    version: AVATAR_PROTOTYPE_V3_VERSION,
    getState: () => Object.freeze({ reaction, outfit }),
    setReaction,
    setOutfit,
    destroy() {
      if (disposed) return;
      disposed = true;
      listeners.forEach(([button, handler]) => button.removeEventListener('click', handler));
      listeners.length = 0;
      target.innerHTML = '';
    },
  });
}

export function renderAvatarPrototypeMarkup({
  reaction = 'neutral',
  outfit = 'handshake_tv',
  referenceUrl = './assets/v3/avatars/1/reference/member-1-turnaround-alpha-v1.png',
} = {}) {
  const safeReaction = normalizeChoice(reaction, AVATAR_PROTOTYPE_V3_REACTIONS, 'neutral');
  const safeOutfit = normalizeChoice(outfit, AVATAR_PROTOTYPE_V3_OUTFITS, 'handshake_tv');
  const heightCm = MEMBER_1_AVATAR_RIG_V3_PLACEHOLDER.identity.heightCm;
  const referenceAsset = getAvatarRasterPilotAsset(safeReaction, safeOutfit);

  return `
    <section class="av3-shell" aria-labelledby="av3-title">
      <header class="av3-header">
        <div>
          <p class="av3-eyebrow">V3 SINGLE-MEMBER MODULAR RIG</p>
          <h1 id="av3-title">岩立沙穂・正式分件角色</h1>
        </div>
        <div class="av3-meta" aria-label="角色資料">
          <span>20-part rig</span><span>3／8 reactions</span><span>${heightCm}cm</span>
        </div>
      </header>

      <div class="av3-scene">
        <div class="av3-room" aria-hidden="true">
          <div class="av3-window"><i></i><i></i><i></i></div>
          <div class="av3-poster"><span>48</span></div>
          <div class="av3-shelf"><i></i><i></i><i></i></div>
          <div class="av3-rug"></div>
        </div>
        <div class="av3-stage">
          <div
            class="av3-modular-rig"
            data-av3-modular-rig
            data-reaction="${safeReaction}"
            data-outfit="${safeOutfit}"
            role="img"
            aria-label="岩立沙穂 ${REACTION_LABELS[safeReaction]}表情，${OUTFIT_LABELS[safeOutfit]}服裝 modular avatar"
          >
            ${renderModularRigLayers(safeReaction, safeOutfit)}
            ${renderModularAccessory(safeOutfit)}
          </div>
        </div>
        <div class="av3-caption">
          <span class="av3-name">岩立 沙穂</span>
          <span data-av3-live aria-live="polite">${REACTION_LABELS[safeReaction]}表情，${OUTFIT_LABELS[safeOutfit]}服裝</span>
        </div>
      </div>

      <div class="av3-controls">
        <fieldset>
          <legend>反應</legend>
          <div class="av3-choice-row">
            ${AVATAR_PROTOTYPE_V3_REACTIONS.map((id) => choiceButton('reaction', id, REACTION_LABELS[id], id === safeReaction)).join('')}
          </div>
        </fieldset>
        <fieldset>
          <legend>服裝</legend>
          <div class="av3-choice-row av3-choice-row--outfits">
            ${AVATAR_PROTOTYPE_V3_OUTFITS.map((id) => choiceButton('outfit', id, OUTFIT_LABELS[id], id === safeOutfit)).join('')}
          </div>
        </fieldset>
      </div>

      <details class="av3-inspector">
        <summary>查看參考圖及技術資料</summary>
        <div class="av3-inspector-grid">
          <figure>
            <img src="${escapeAttribute(referenceUrl)}" alt="岩立沙穂 V3 front、3/4、side 透明 turnaround reference" />
            <figcaption>RGBA turnaround reference；唔會當成 modular layer。</figcaption>
          </figure>
          <figure>
            <picture class="av3-reference-picture">
              <source data-av3-reference-source type="image/webp" srcset="${referenceAsset.webp}" />
              <img data-av3-reference-image src="${referenceAsset.png}" width="384" height="768" alt="岩立沙穂 composite 畫風參考圖" />
            </picture>
            <figcaption>上一階段 composite look gate；只作摺疊參考。</figcaption>
          </figure>
          <div>
            <h2>Modular rig</h2>
            <ul>
              <li>20 個 core parts＋11 個服裝 slots</li>
              <li>88 張 registered PNG＋88 張 lossless WebP</li>
              <li>384 × 768 同畫布、四角 alpha 0</li>
              <li>只接 V3 sidecar；V2 runtime 未連接</li>
            </ul>
          </div>
        </div>
        <details class="av3-rig-diagnostic">
          <summary>查看 SVG rig 施工底稿</summary>
          <div class="av3-rig-preview">
            ${renderAvatarSvg({ reaction: safeReaction, outfit: safeOutfit })}
          </div>
        </details>
      </details>
    </section>
  `;
}

function modularOutfitOrder(outfit) {
  const legs = outfit === 'theater'
    ? ['outfitFootL', 'outfitFootR', 'outfitLowerLegL', 'outfitLowerLegR', 'outfitUpperLegL', 'outfitUpperLegR']
    : ['outfitLowerLegL', 'outfitLowerLegR', 'outfitUpperLegL', 'outfitUpperLegR', 'outfitFootL', 'outfitFootR'];
  return [...legs, 'outfitLowerArmL', 'outfitLowerArmR', 'outfitUpperArmL', 'outfitUpperArmR', 'outfitTorso'];
}

function renderModularRigLayers(reaction, outfit) {
  const beforeOutfit = [
    'hairBack',
    'lowerLegL', 'lowerLegR', 'upperLegL', 'upperLegR', 'footL', 'footR',
    'handL', 'handR',
    'lowerArmL', 'lowerArmR', 'upperArmL', 'upperArmR',
    'torso',
  ];
  const outfitOrder = modularOutfitOrder(outfit);
  const foreground = ['head', 'eyes', 'brows', 'nose', 'mouth', 'hairFront'];
  return [
    ...beforeOutfit.map((partId) => renderModularCorePart(partId, reaction)),
    ...outfitOrder.map((slotId) => renderModularOutfitLayer(slotId, outfit)),
    ...foreground.map((partId) => renderModularCorePart(partId, reaction)),
  ].join('');
}

function renderModularCorePart(partId, reaction) {
  const coreAsset = getAvatarModularCoreAsset(partId, reaction);
  const pivot = AVATAR_MODULAR_PART_PIVOTS[partId];
  return `
    <div
      class="av3-modular-part av3-modular-${partId}"
      data-modular-part="${partId}"
      style="--pivot-x:${pivot[0] * 100}%;--pivot-y:${pivot[1] * 100}%"
      aria-hidden="true"
    >
      ${renderLayerPicture(coreAsset, FACE_PART_IDS.includes(partId) ? `data-av3-face-part="${partId}"` : '')}
    </div>
  `;
}

function renderModularOutfitLayer(slotId, outfit) {
  const partId = OUTFIT_SLOT_TO_PART[slotId];
  const pivot = AVATAR_MODULAR_PART_PIVOTS[partId];
  return `
    <div
      class="av3-modular-part av3-modular-${partId} av3-modular-outfit-layer"
      data-modular-outfit-layer="${slotId}"
      style="--pivot-x:${pivot[0] * 100}%;--pivot-y:${pivot[1] * 100}%"
      aria-hidden="true"
    >
      ${renderLayerPicture(getAvatarModularOutfitAsset(slotId, outfit), `data-av3-outfit-slot="${slotId}"`)}
    </div>
  `;
}

function renderModularAccessory(outfit) {
  return `
    <div class="av3-modular-part av3-modular-accessory" data-modular-accessory style="--pivot-x:75%;--pivot-y:17%" aria-hidden="true">
      ${renderLayerPicture(getAvatarModularAccessoryAsset(outfit), 'data-av3-accessory="accessoryHair"')}
    </div>
  `;
}

function renderLayerPicture(asset, imageAttributes = '') {
  return `
    <picture class="av3-modular-layer">
      <source type="image/webp" srcset="${asset.webp}" />
      <img ${imageAttributes} src="${asset.png}" width="384" height="768" alt="" draggable="false" decoding="async" />
    </picture>
  `;
}

export function renderAvatarSvg({ reaction = 'neutral', outfit = 'handshake_tv' } = {}) {
  const safeReaction = normalizeChoice(reaction, AVATAR_PROTOTYPE_V3_REACTIONS, 'neutral');
  const safeOutfit = normalizeChoice(outfit, AVATAR_PROTOTYPE_V3_OUTFITS, 'handshake_tv');

  return `
    <svg class="av3-avatar" viewBox="0 0 400 620" role="img" aria-labelledby="av3-avatar-title av3-avatar-desc">
      <title id="av3-avatar-title">岩立沙穂 modular avatar</title>
      <desc id="av3-avatar-desc">由獨立頭髮、五官、身體、手腳及服裝圖層組成的可動畫角色。</desc>
      <g class="av3-rig" data-av3-rig data-reaction="${safeReaction}" data-outfit="${safeOutfit}">
        <g class="av3-part av3-hair-back" data-part="hairBack">
          <path d="M72 132C72 56 123 18 200 18s128 38 128 114v233c-24 30-58 43-86 45l-42-49-42 49c-35-3-64-18-86-45Z" fill="#252321" stroke="#171615" stroke-width="7" />
          <path d="M104 86c34-45 154-63 199 18M94 170c22 34 27 118 8 174M306 170c-22 34-27 118-8 174" fill="none" stroke="#4b4641" stroke-width="16" stroke-linecap="round" opacity=".72" />
        </g>

        <g class="av3-body" data-height-scale="0.9872">
          <g class="av3-part av3-upper-leg av3-upper-leg-l" data-part="upperLegL"><rect x="154" y="405" width="39" height="82" rx="19" fill="#efb27d" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-upper-leg av3-upper-leg-r" data-part="upperLegR"><rect x="207" y="405" width="39" height="82" rx="19" fill="#efb27d" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-lower-leg av3-lower-leg-l" data-part="lowerLegL"><rect x="155" y="467" width="38" height="77" rx="18" fill="#f5bc88" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-lower-leg av3-lower-leg-r" data-part="lowerLegR"><rect x="207" y="467" width="38" height="77" rx="18" fill="#f5bc88" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-foot av3-foot-l" data-part="footL"><path d="M143 534h57l6 31c-4 19-69 21-75 2Z" fill="#f4d2aa" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-foot av3-foot-r" data-part="footR"><path d="M200 534h57l12 33c-8 19-72 17-75-2Z" fill="#f4d2aa" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-torso" data-part="torso"><path d="M133 267q67-34 134 0l-9 166H142Z" fill="#f0b47f" stroke="#2b211c" stroke-width="7" /></g>
          <g class="av3-part av3-upper-arm av3-upper-arm-l" data-part="upperArmL"><rect x="104" y="278" width="44" height="104" rx="22" fill="#f2b784" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-upper-arm av3-upper-arm-r" data-part="upperArmR"><rect x="252" y="278" width="44" height="104" rx="22" fill="#f2b784" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-lower-arm av3-lower-arm-l" data-part="lowerArmL"><rect x="101" y="358" width="43" height="91" rx="21" fill="#f5bc88" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-lower-arm av3-lower-arm-r" data-part="lowerArmR"><rect x="256" y="358" width="43" height="91" rx="21" fill="#f5bc88" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-hand av3-hand-l" data-part="handL"><path d="M88 442c3-21 17-35 31-28 8-13 20-6 18 6 11-7 19 4 13 14 12-1 15 13 4 20-18 19-49 19-66-12Z" fill="#f5bc88" stroke="#2b211c" stroke-width="6" /></g>
          <g class="av3-part av3-hand av3-hand-r" data-part="handR"><path d="M312 442c-3-21-17-35-31-28-8-13-20-6-18 6-11-7-19 4-13 14-12-1-15 13-4 20 18 19 49 19 66-12Z" fill="#f5bc88" stroke="#2b211c" stroke-width="6" /></g>

          ${renderOutfits()}
        </g>

        <g class="av3-part av3-head" data-part="head">
          <ellipse cx="200" cy="143" rx="128" ry="116" fill="#f3b57e" stroke="#211c19" stroke-width="8" />
          <path d="M94 152c15 64 53 99 106 103 53-4 91-39 106-103-22 34-59 44-106 44S116 186 94 152Z" fill="#f8c493" opacity=".42" />
          <ellipse cx="112" cy="150" rx="22" ry="31" fill="#f3b57e" stroke="#211c19" stroke-width="6" />
          <ellipse cx="288" cy="150" rx="22" ry="31" fill="#f3b57e" stroke="#211c19" stroke-width="6" />
        </g>

        <g class="av3-part av3-brows" data-part="brows">
          <g data-expression="neutral"><path d="M124 113q26-15 50 0M226 113q26-15 50 0" /></g>
          <g data-expression="pleased"><path d="M124 116q25-11 50 1M226 117q25-12 50-1" /></g>
          <g data-expression="worried"><path d="M124 105q26 2 49 16M227 121q24-14 49-16" /></g>
        </g>
        <g class="av3-part av3-eyes" data-part="eyes">
          <g data-expression="neutral"><ellipse cx="149" cy="142" rx="15" ry="12" /><ellipse cx="251" cy="142" rx="15" ry="12" /></g>
          <g data-expression="pleased"><path d="M132 147q17-18 34 0M234 147q17-18 34 0" /></g>
          <g data-expression="worried"><ellipse cx="149" cy="146" rx="14" ry="11" /><ellipse cx="251" cy="146" rx="14" ry="11" /><circle cx="145" cy="143" r="3" fill="#fff" /><circle cx="247" cy="143" r="3" fill="#fff" /></g>
        </g>
        <g class="av3-part av3-nose" data-part="nose"><path d="m199 143-20 53 22 12 21-13Z" fill="#d98e55" stroke="#6c422a" stroke-width="5" stroke-linejoin="round" /><path d="m199 151-10 40 18 5" fill="none" stroke="#f6c795" stroke-width="6" stroke-linecap="round" opacity=".72" /></g>
        <g class="av3-part av3-mouth" data-part="mouth">
          <g data-expression="neutral"><path d="M169 219q31 20 62 0" /></g>
          <g data-expression="pleased"><path d="M161 214q39 43 78 0c-7 40-70 44-78 0Z" fill="#9c4e46" /><path d="M171 219h58" stroke="#fff2dc" stroke-width="7" /></g>
          <g data-expression="worried"><path d="M174 232q26-21 52 0" /></g>
        </g>

        <g class="av3-part av3-hair-front" data-part="hairFront">
          <path d="M77 124C81 48 129 23 200 23s119 25 123 101c-29-48-75-66-123-66S106 76 77 124Z" fill="#2b2926" stroke="#171615" stroke-width="7" />
          <path d="M103 83q15 76 29 99M139 61q9 78 17 119M175 55q1 76 8 120M213 54q-2 77-3 120M249 61q-9 72-18 116M286 83q-15 65-29 94" fill="none" stroke="#2b2926" stroke-width="22" stroke-linecap="round" />
          <path d="M116 58q40-31 82-28M225 31q45 3 72 38" fill="none" stroke="#57514b" stroke-width="15" stroke-linecap="round" opacity=".72" />
          <path d="M87 145q-14 105 32 190M313 145q14 105-32 190" fill="none" stroke="#2b2926" stroke-width="35" stroke-linecap="round" />
        </g>
        <g class="av3-accessory av3-hair-clip" data-accessory="signatureHairClip" aria-hidden="true">
          <path d="m287 88 12-17 11 17 18-4-7 17 12 13-19 2-9 17-11-16-19 3 7-17-12-13Z" fill="#f8e7b1" stroke="#8b6531" stroke-width="4" />
          <circle cx="304" cy="101" r="8" fill="#fff" stroke="#c59a54" stroke-width="3" />
        </g>
      </g>
    </svg>
  `;
}

function renderOutfits() {
  return [
    renderOutfit('handshake_tv', {
      outfitTorso: '<path d="M128 274q72-30 144 0l18 166H110Z" fill="#fff7e8" stroke="#6a5746" stroke-width="6"/><path d="M151 288h98v96h-98Z" fill="#fffdf6"/><g class="av3-floral"><circle cx="169" cy="312" r="4"/><circle cx="226" cy="342" r="4"/><circle cx="194" cy="374" r="4"/><circle cx="248" cy="400" r="4"/></g>',
      outfitUpperArmL: '<path d="M104 279q23-18 49 2l-10 47-43-8Z" fill="#fff7e8" stroke="#6a5746" stroke-width="5"/>',
      outfitUpperArmR: '<path d="M247 281q26-20 49-2l4 41-43 8Z" fill="#fff7e8" stroke="#6a5746" stroke-width="5"/>',
      outfitLowerArmL: '', outfitLowerArmR: '',
      outfitUpperLegL: '<path d="M110 396h90v79h-72Z" fill="#fff7e8" stroke="#6a5746" stroke-width="5"/>',
      outfitUpperLegR: '<path d="M200 396h90l-18 79h-72Z" fill="#fff7e8" stroke="#6a5746" stroke-width="5"/>',
      outfitLowerLegL: '', outfitLowerLegR: '',
      outfitFootL: '<path d="M139 532h64l3 38c-16 15-58 14-74-2Z" fill="#fffaf0" stroke="#6a5746" stroke-width="5"/><path d="M145 544h52" stroke="#c9a977" stroke-width="6"/>',
      outfitFootR: '<path d="M197 532h64l8 36c-17 16-59 17-74 2Z" fill="#fffaf0" stroke="#6a5746" stroke-width="5"/><path d="M203 544h52" stroke="#c9a977" stroke-width="6"/>',
    }),
    renderOutfit('training', {
      outfitTorso: '<path d="M126 274q74-26 148 0l-8 135H134Z" fill="#d9dde0" stroke="#383b42" stroke-width="6"/><path d="M145 285h110v110H145Z" rx="12" fill="#f06aa7" stroke="#383b42" stroke-width="6"/><path d="M168 302h64" stroke="#fff" stroke-width="8" opacity=".7"/>',
      outfitUpperArmL: '<path d="M104 279q24-17 50 2l-5 51-47-8Z" fill="#d9dde0" stroke="#383b42" stroke-width="5"/>',
      outfitUpperArmR: '<path d="M246 281q26-19 50-2l2 45-47 8Z" fill="#d9dde0" stroke="#383b42" stroke-width="5"/>',
      outfitLowerArmL: '<rect x="99" y="378" width="48" height="22" rx="9" fill="#f06aa7" stroke="#383b42" stroke-width="5"/>',
      outfitLowerArmR: '<rect x="253" y="378" width="48" height="22" rx="9" fill="#232830" stroke="#383b42" stroke-width="5"/>',
      outfitUpperLegL: '<path d="M132 394h70v92h-70Z" fill="#26313d" stroke="#1d242c" stroke-width="6"/>',
      outfitUpperLegR: '<path d="M198 394h70v92h-70Z" fill="#26313d" stroke="#1d242c" stroke-width="6"/>',
      outfitLowerLegL: '<path d="M150 470h47v70h-47Z" fill="#26313d" stroke="#1d242c" stroke-width="5"/>',
      outfitLowerLegR: '<path d="M203 470h47v70h-47Z" fill="#26313d" stroke="#1d242c" stroke-width="5"/>',
      outfitFootL: '<path d="M137 531h67l5 39c-20 16-57 14-77-2Z" fill="#fff" stroke="#28313b" stroke-width="6"/><path d="m149 549 35-9" stroke="#f06aa7" stroke-width="6"/>',
      outfitFootR: '<path d="M196 531h67l8 37c-20 16-58 18-77 2Z" fill="#fff" stroke="#28313b" stroke-width="6"/><path d="m211 540 35 9" stroke="#f06aa7" stroke-width="6"/>',
    }),
    renderOutfit('concert_music', {
      outfitTorso: '<path d="M126 270q74-28 148 0l10 153H116Z" fill="#1e1d20" stroke="#c99c3f" stroke-width="7"/><path d="M163 280h74v113h-74Z" fill="#b9892d"/><path d="M178 286h44v101h-44Z" fill="#242225"/><circle cx="200" cy="307" r="8" fill="#f8e4a6"/><circle cx="200" cy="350" r="8" fill="#f8e4a6"/>',
      outfitUpperArmL: '<path d="M102 277q27-20 52 4l-8 50-46-8Z" fill="#1f1e21" stroke="#c99c3f" stroke-width="6"/>',
      outfitUpperArmR: '<path d="M246 281q25-24 52-4l2 46-46 8Z" fill="#1f1e21" stroke="#c99c3f" stroke-width="6"/>',
      outfitLowerArmL: '<rect x="98" y="375" width="50" height="27" rx="8" fill="#1f1e21" stroke="#c99c3f" stroke-width="5"/>',
      outfitLowerArmR: '<rect x="252" y="375" width="50" height="27" rx="8" fill="#1f1e21" stroke="#c99c3f" stroke-width="5"/>',
      outfitUpperLegL: '<path d="M116 390h89l-18 89h-74Z" fill="#1f1e21" stroke="#c99c3f" stroke-width="6"/>',
      outfitUpperLegR: '<path d="M195 390h89l3 89h-74Z" fill="#1f1e21" stroke="#c99c3f" stroke-width="6"/>',
      outfitLowerLegL: '<path d="M148 458h51v86h-51Z" fill="#242225" stroke="#c99c3f" stroke-width="5"/>',
      outfitLowerLegR: '<path d="M201 458h51v86h-51Z" fill="#242225" stroke="#c99c3f" stroke-width="5"/>',
      outfitFootL: '<path d="M135 530h70l5 42c-20 15-61 14-79-2Z" fill="#242225" stroke="#c99c3f" stroke-width="6"/>',
      outfitFootR: '<path d="M195 530h70l8 40c-20 16-62 17-80 2Z" fill="#242225" stroke="#c99c3f" stroke-width="6"/>',
    }),
    renderOutfit('theater', {
      outfitTorso: '<path d="M126 272q74-28 148 0l7 146H119Z" fill="#edb9d3" stroke="#6e506e" stroke-width="6"/><path d="M170 276h60v132h-60Z" fill="#bda9e6"/><path d="M174 298h52M174 329h52M174 360h52" stroke="#fff" stroke-width="8"/><circle cx="174" cy="298" r="6" fill="#fff"/><circle cx="226" cy="298" r="6" fill="#fff"/>',
      outfitUpperArmL: '<path d="M102 278q27-20 52 3l-6 52-48-8Z" fill="#edb9d3" stroke="#6e506e" stroke-width="5"/>',
      outfitUpperArmR: '<path d="M246 281q25-23 52-3l2 47-48 8Z" fill="#bda9e6" stroke="#6e506e" stroke-width="5"/>',
      outfitLowerArmL: '<rect x="98" y="375" width="50" height="30" rx="8" fill="#bda9e6" stroke="#6e506e" stroke-width="5"/>',
      outfitLowerArmR: '<rect x="252" y="375" width="50" height="30" rx="8" fill="#edb9d3" stroke="#6e506e" stroke-width="5"/>',
      outfitUpperLegL: '<path d="M117 397h87l-14 78h-76Z" fill="#fffdf9" stroke="#6e506e" stroke-width="5"/>',
      outfitUpperLegR: '<path d="M196 397h87l3 78h-76Z" fill="#fffdf9" stroke="#6e506e" stroke-width="5"/>',
      outfitLowerLegL: '<path d="M150 470h47v72h-47Z" fill="#fff" stroke="#bda9e6" stroke-width="5"/>',
      outfitLowerLegR: '<path d="M203 470h47v72h-47Z" fill="#fff" stroke="#edb9d3" stroke-width="5"/>',
      outfitFootL: '<path d="M136 531h69l5 40c-18 16-61 15-79-2Z" fill="#fff" stroke="#6e506e" stroke-width="6"/>',
      outfitFootR: '<path d="M195 531h69l9 38c-18 17-62 18-80 2Z" fill="#fff" stroke="#6e506e" stroke-width="6"/>',
    }),
    renderOutfit('mv_other', {
      outfitTorso: '<path d="M126 272q74-28 148 0l8 143H118Z" fill="#f1b9d1" stroke="#5d6a81" stroke-width="6"/><path d="M153 282h47v122h-47Z" fill="#acd9ec"/><path d="M200 282h47v122h-47Z" fill="#fff0d4"/><circle cx="200" cy="312" r="11" fill="#fff" stroke="#e293b5" stroke-width="5"/>',
      outfitUpperArmL: '<path d="M102 278q27-20 52 3l-7 52-47-8Z" fill="#acd9ec" stroke="#5d6a81" stroke-width="5"/>',
      outfitUpperArmR: '<path d="M246 281q25-23 52-3l2 47-47 8Z" fill="#fff0d4" stroke="#5d6a81" stroke-width="5"/>',
      outfitLowerArmL: '<path d="M99 375h48v27h-48Z" fill="#f1b9d1" stroke="#5d6a81" stroke-width="5"/>',
      outfitLowerArmR: '<path d="M253 375h48v27h-48Z" fill="#acd9ec" stroke="#5d6a81" stroke-width="5"/>',
      outfitUpperLegL: '<path d="M115 392h90l-17 88h-75Z" fill="#f1b9d1" stroke="#5d6a81" stroke-width="6"/><path d="M128 404h58l-8 54h-52Z" fill="#fff0d4"/>',
      outfitUpperLegR: '<path d="M195 392h90l2 88h-75Z" fill="#acd9ec" stroke="#5d6a81" stroke-width="6"/><path d="M215 404h55v54h-49Z" fill="#fff" opacity=".55"/>',
      outfitLowerLegL: '<path d="M151 470h46v72h-46Z" fill="#fff8e8" stroke="#5d6a81" stroke-width="5"/>',
      outfitLowerLegR: '<path d="M203 470h46v72h-46Z" fill="#fff8e8" stroke="#5d6a81" stroke-width="5"/>',
      outfitFootL: '<path d="M136 531h69l5 40c-18 16-61 15-79-2Z" fill="#f7c2d8" stroke="#5d6a81" stroke-width="6"/>',
      outfitFootR: '<path d="M195 531h69l9 38c-18 17-62 18-80 2Z" fill="#addbec" stroke="#5d6a81" stroke-width="6"/>',
    }),
  ].join('');
}

function renderOutfit(outfitId, slotMarkup) {
  return `
    <g class="av3-outfit" data-outfit-id="${outfitId}">
      ${OUTFIT_SLOT_IDS.map((slotId) => `<g data-outfit-slot="${slotId}">${slotMarkup[slotId] ?? ''}</g>`).join('')}
    </g>
  `;
}

function choiceButton(kind, id, label, selected) {
  const attribute = kind === 'reaction' ? 'data-avatar-reaction' : 'data-avatar-outfit';
  return `<button type="button" ${attribute}="${id}" aria-pressed="${selected}">${label}</button>`;
}

function normalizeChoice(value, allowed, fallback) {
  const normalized = String(value ?? '').trim();
  return allowed.includes(normalized) ? normalized : fallback;
}

function escapeAttribute(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function validatePrototypePartCoverage(markup = renderAvatarSvg()) {
  const partMatches = [...String(markup).matchAll(/data-part="([^"]+)"/g)].map((match) => match[1]);
  return Object.freeze({
    expected: AVATAR_RIG_V3_CORE_PART_IDS,
    actual: Object.freeze(partMatches),
    complete: partMatches.length === AVATAR_RIG_V3_CORE_PART_IDS.length
      && AVATAR_RIG_V3_CORE_PART_IDS.every((partId) => partMatches.includes(partId)),
  });
}


export default {
  AVATAR_PROTOTYPE_V3_VERSION,
  AVATAR_PROTOTYPE_V3_REACTIONS,
  AVATAR_PROTOTYPE_V3_OUTFITS,
  createAvatarPrototype,
  renderAvatarPrototypeMarkup,
  renderAvatarSvg,
  validatePrototypePartCoverage,
};
