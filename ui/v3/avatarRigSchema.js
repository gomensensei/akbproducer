import {
  MEMBER_HEIGHT_SCALE_STRATEGY,
  MEMBER_PRESENTATION_PROFILES_BY_ID,
  computeMemberHeightScale,
} from '../../data/memberPresentationProfiles.js';

export const AVATAR_RIG_V3_SCHEMA_VERSION = '3.0.0-draft.1';
export const AVATAR_RIG_V3_RENDERER = 'modular-avatar-v3';

export const AVATAR_RIG_V3_CORE_PART_IDS = deepFreeze([
  'head',
  'hairBack',
  'hairFront',
  'eyes',
  'brows',
  'nose',
  'mouth',
  'torso',
  'upperArmL',
  'upperArmR',
  'lowerArmL',
  'lowerArmR',
  'handL',
  'handR',
  'upperLegL',
  'upperLegR',
  'lowerLegL',
  'lowerLegR',
  'footL',
  'footR',
]);

export const AVATAR_RIG_V3_OUTFIT_OVERLAY_SLOT_IDS = deepFreeze([
  'outfitTorso',
  'outfitUpperArmL',
  'outfitUpperArmR',
  'outfitLowerArmL',
  'outfitLowerArmR',
  'outfitUpperLegL',
  'outfitUpperLegR',
  'outfitLowerLegL',
  'outfitLowerLegR',
  'outfitFootL',
  'outfitFootR',
]);

export const AVATAR_RIG_V3_ACCESSORY_SLOT_IDS = deepFreeze([
  'accessoryHair',
  'accessoryFace',
  'accessoryEarL',
  'accessoryEarR',
  'accessoryNeck',
  'accessoryHandL',
  'accessoryHandR',
  'accessoryBack',
]);

export const AVATAR_RIG_V3_EYE_SHAPE_IDS = deepFreeze([
  'open',
  'soft',
  'happy_closed',
  'wide',
  'worried',
  'sad',
  'focused',
  'half_lidded',
  'closed',
]);

export const AVATAR_RIG_V3_BROW_SHAPE_IDS = deepFreeze([
  'neutral',
  'soft',
  'raised',
  'worried',
  'sad',
  'furrowed',
  'tired',
]);

export const AVATAR_RIG_V3_NOSE_SHAPE_IDS = deepFreeze([
  'identity',
  'soft',
  'round',
  'angular',
  'short',
  'long',
]);

export const AVATAR_RIG_V3_MOUTH_SHAPE_IDS = deepFreeze([
  'rest',
  'smile_small',
  'smile_open',
  'o',
  'worry',
  'frown',
  'pout',
  'yawn',
  'viseme_a',
  'viseme_i',
  'viseme_u',
  'viseme_e',
  'viseme_o',
  'viseme_mbp',
]);

export const AVATAR_RIG_V3_FACE_STATE_IDS = deepFreeze([
  'neutral',
  'pleased',
  'celebrate',
  'surprised',
  'worried',
  'sad',
  'frustrated',
  'tired',
]);

export const AVATAR_RIG_V3_POSE_IDS = deepFreeze([
  'idle',
  'pleased',
  'celebrate',
  'surprised',
  'worried',
  'sad',
  'frustrated',
  'tired',
]);

export const AVATAR_RIG_V3_COMMON_OUTFIT_IDS = deepFreeze([
  'handshake_tv',
  'training',
  'concert_music',
  'theater',
  'mv_other',
]);

const OUTFIT_SLOT_PARENT = deepFreeze({
  outfitTorso: 'torso',
  outfitUpperArmL: 'upperArmL',
  outfitUpperArmR: 'upperArmR',
  outfitLowerArmL: 'lowerArmL',
  outfitLowerArmR: 'lowerArmR',
  outfitUpperLegL: 'upperLegL',
  outfitUpperLegR: 'upperLegR',
  outfitLowerLegL: 'lowerLegL',
  outfitLowerLegR: 'lowerLegR',
  outfitFootL: 'footL',
  outfitFootR: 'footR',
});

// V3 deliberately aliases the presentation sidecar strategy. Keep one source
// of truth for height behavior instead of copying scale ranges into the rig.
export const AVATAR_RIG_V3_HEIGHT_SCALE_POLICY = MEMBER_HEIGHT_SCALE_STRATEGY;

export const AVATAR_RIG_V3_OFFICIAL_STYLE_ACCEPTANCE = deepFreeze({
  proportions: {
    headsTall: [2, 2.5],
    headToShoulderWidth: [1.45, 1.85],
    eyeWidthToHeadWidth: [0.12, 0.2],
    noseLengthToHeadHeight: [0.07, 0.16],
    mouthWidthToHeadWidth: [0.14, 0.28],
    handWidthToHeadWidth: [0.14, 0.22],
    shoeLengthToHeadWidth: [0.18, 0.28],
  },
  hairGeometry: {
    blockCount: [4, 8],
    hardHighlightPlaneCount: [2, 4],
  },
  alpha: {
    mode: 'true-alpha',
    requiredCornerAlpha: 0,
    corners: ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'],
  },
});

export const AVATAR_RIG_V3_PART_BLUEPRINTS = deepFreeze({
  head: partBlueprint('torso', 0.5, 0.04, 0.5, 0.92, 20, 0.22),
  hairBack: partBlueprint('head', 0.5, 0.5, 0.5, 0.5, -12, -0.12),
  hairFront: partBlueprint('head', 0.5, 0.5, 0.5, 0.5, 42, 0.32),
  eyes: partBlueprint('head', 0.5, 0.46, 0.5, 0.5, 34, 0.26),
  brows: partBlueprint('head', 0.5, 0.36, 0.5, 0.5, 35, 0.27),
  nose: partBlueprint('head', 0.5, 0.57, 0.5, 0.5, 36, 0.28),
  mouth: partBlueprint('head', 0.5, 0.68, 0.5, 0.5, 37, 0.29),
  torso: partBlueprint('root', 0.5, 0.56, 0.5, 0.18, 0, 0),
  upperArmL: partBlueprint('torso', 0.18, 0.24, 0.5, 0.12, 8, 0.08, 6),
  upperArmR: partBlueprint('torso', 0.82, 0.24, 0.5, 0.12, 8, 0.08, -6),
  lowerArmL: partBlueprint('upperArmL', 0.5, 0.9, 0.5, 0.12, 9, 0.09),
  lowerArmR: partBlueprint('upperArmR', 0.5, 0.9, 0.5, 0.12, 9, 0.09),
  handL: partBlueprint('lowerArmL', 0.5, 0.92, 0.5, 0.18, 10, 0.1),
  handR: partBlueprint('lowerArmR', 0.5, 0.92, 0.5, 0.18, 10, 0.1),
  upperLegL: partBlueprint('torso', 0.38, 0.88, 0.5, 0.12, -2, -0.02),
  upperLegR: partBlueprint('torso', 0.62, 0.88, 0.5, 0.12, -2, -0.02),
  lowerLegL: partBlueprint('upperLegL', 0.5, 0.9, 0.5, 0.12, -1, -0.01),
  lowerLegR: partBlueprint('upperLegR', 0.5, 0.9, 0.5, 0.12, -1, -0.01),
  footL: partBlueprint('lowerLegL', 0.5, 0.92, 0.5, 0.25, 2, 0.02),
  footR: partBlueprint('lowerLegR', 0.5, 0.92, 0.5, 0.25, 2, 0.02),
});

export const AVATAR_RIG_V3_FACE_STATES = deepFreeze({
  neutral: faceState('open', 'neutral', 'rest', true),
  pleased: faceState('soft', 'soft', 'smile_small', true),
  celebrate: faceState('happy_closed', 'raised', 'smile_open', false),
  surprised: faceState('wide', 'raised', 'o', true),
  worried: faceState('worried', 'worried', 'worry', true),
  sad: faceState('sad', 'sad', 'frown', true),
  frustrated: faceState('focused', 'furrowed', 'pout', true),
  tired: faceState('half_lidded', 'tired', 'yawn', false),
});

export const AVATAR_RIG_V3_BLINK = deepFreeze({
  enabled: true,
  trigger: 'random-interval',
  intervalMs: [2800, 5200],
  sequence: [
    { eyeShape: 'base', durationMs: 0 },
    { eyeShape: 'half_lidded', durationMs: 45 },
    { eyeShape: 'closed', durationMs: 90 },
    { eyeShape: 'half_lidded', durationMs: 45 },
    { eyeShape: 'base', durationMs: 0 },
  ],
  restorePolicy: 'restore-active-face-state',
});

export const AVATAR_RIG_V3_POSES = deepFreeze({
  idle: pose('neutral', {}, idleMotion('idle_breathe', 2600)),
  pleased: pose('pleased', {
    upperArmL: transform(0.01, 0, 18),
    upperArmR: transform(-0.01, 0, -18),
    lowerArmL: transform(0, 0, 28),
    lowerArmR: transform(0, 0, -28),
  }),
  celebrate: pose('celebrate', {
    torso: transform(0, -0.015, 0),
    upperArmL: transform(-0.01, -0.01, -58),
    upperArmR: transform(0.01, -0.01, 58),
    lowerArmL: transform(0, 0, -24),
    lowerArmR: transform(0, 0, 24),
  }, idleMotion('celebrate_bounce', 780, 1)),
  surprised: pose('surprised', {
    upperArmL: transform(0, -0.01, -32),
    upperArmR: transform(0, -0.01, 32),
    lowerArmL: transform(0, 0, -28),
    lowerArmR: transform(0, 0, 28),
  }),
  worried: pose('worried', {
    upperArmL: transform(0.015, 0, 20),
    upperArmR: transform(-0.015, 0, -20),
    lowerArmL: transform(0, -0.01, 34),
    lowerArmR: transform(0, -0.01, -34),
  }),
  sad: pose('sad', {
    head: transform(0, 0.012, 3),
    torso: transform(0, 0.014, 1),
    upperArmL: transform(0, 0.008, 8),
    upperArmR: transform(0, 0.008, -8),
  }),
  frustrated: pose('frustrated', {
    upperArmL: transform(0.015, -0.005, 52),
    upperArmR: transform(-0.015, -0.005, -52),
    lowerArmL: transform(0.012, -0.01, 58),
    lowerArmR: transform(-0.012, -0.01, -58),
  }),
  tired: pose('tired', {
    head: transform(0.008, 0.018, 5),
    torso: transform(0, 0.022, 2),
    upperArmL: transform(0, 0.012, 10),
    upperArmR: transform(0, 0.012, -10),
  }, idleMotion('tired_sway', 3200)),
});

const OUTFIT_SPECS = deepFreeze({
  handshake_tv: {
    label: '握手會／電視',
    activityTypes: ['handshake', 'tv'],
    palette: ['#fff8ee', '#73bda5', '#2d4766'],
  },
  training: {
    label: '訓練',
    activityTypes: ['training'],
    palette: ['#f7faf7', '#8fc9bd', '#5f7180'],
  },
  concert_music: {
    label: '演唱會／音樂節目',
    activityTypes: ['concert', 'music'],
    palette: ['#fff9ef', '#ef9eaa', '#c89b45'],
  },
  theater: {
    label: '劇場公演',
    activityTypes: ['theater'],
    palette: ['#fff8ee', '#df7990', '#7d4055'],
  },
  mv_other: {
    label: 'MV／其他',
    activityTypes: ['mv', 'other'],
    palette: ['#fff8ee', '#7ac1e4', '#67c2a3'],
  },
});

export const AVATAR_RIG_V3_COMMON_OUTFITS = deepFreeze(Object.fromEntries(
  AVATAR_RIG_V3_COMMON_OUTFIT_IDS.map((outfitId) => [
    outfitId,
    createPlaceholderOutfit(outfitId, OUTFIT_SPECS[outfitId]),
  ])
));

export const AVATAR_RIG_V3_REDUCED_MOTION = deepFreeze({
  mediaQuery: '(prefers-reduced-motion: reduce)',
  mode: 'static-pose',
  fallbackPoseId: 'idle',
  fallbackFaceStateId: 'neutral',
  blink: 'disabled',
  mouth: 'rest',
  secondaryMotion: 'disabled',
  transitionDurationMs: 0,
  preserve: ['activeOutfitId', 'accessories', 'heightScale'],
});

export const AVATAR_RIG_V3_CONTRACT = deepFreeze({
  schemaVersion: AVATAR_RIG_V3_SCHEMA_VERSION,
  renderer: AVATAR_RIG_V3_RENDERER,
  coordinateSystem: {
    name: 'normalized-local-2d',
    unit: 'normalized',
    origin: 'top-left',
    xAxis: 'right',
    yAxis: 'down',
    depthAxis: 'toward-camera',
    anchorSpace: 'parent-bounds',
    pivotSpace: 'part-bounds',
    normalizedRange: [0, 1],
    zPolicy: 'integer-sibling-order',
    depthRange: [-1, 1],
  },
  corePartIds: AVATAR_RIG_V3_CORE_PART_IDS,
  outfitOverlaySlotIds: AVATAR_RIG_V3_OUTFIT_OVERLAY_SLOT_IDS,
  accessorySlotIds: AVATAR_RIG_V3_ACCESSORY_SLOT_IDS,
  face: {
    eyeShapeIds: AVATAR_RIG_V3_EYE_SHAPE_IDS,
    browShapeIds: AVATAR_RIG_V3_BROW_SHAPE_IDS,
    noseShapeIds: AVATAR_RIG_V3_NOSE_SHAPE_IDS,
    mouthShapeIds: AVATAR_RIG_V3_MOUTH_SHAPE_IDS,
    faceStateIds: AVATAR_RIG_V3_FACE_STATE_IDS,
    blink: AVATAR_RIG_V3_BLINK,
  },
  poseIds: AVATAR_RIG_V3_POSE_IDS,
  commonOutfitIds: AVATAR_RIG_V3_COMMON_OUTFIT_IDS,
  heightScalePolicy: AVATAR_RIG_V3_HEIGHT_SCALE_POLICY,
  officialStyleAcceptance: AVATAR_RIG_V3_OFFICIAL_STYLE_ACCEPTANCE,
  reducedMotion: AVATAR_RIG_V3_REDUCED_MOTION,
});

const MEMBER_1_PRESENTATION_PROFILE = MEMBER_PRESENTATION_PROFILES_BY_ID['1'];

export const MEMBER_1_AVATAR_RIG_V3_PLACEHOLDER = deepFreeze({
  schemaVersion: AVATAR_RIG_V3_SCHEMA_VERSION,
  renderer: AVATAR_RIG_V3_RENDERER,
  status: 'placeholder',
  memberId: '1',
  identity: {
    displayName: '岩立 沙穂',
    heightCm: MEMBER_1_PRESENTATION_PROFILE.heightCm,
    heightSource: {
      kind: 'member-presentation-profile',
      memberId: MEMBER_1_PRESENTATION_PROFILE.memberId,
    },
    styleKeys: [
      'long-near-black-hair',
      'airy-straight-fringe',
      'braided-half-up-crown',
      'gold-crystal-clip-screen-right',
    ],
  },
  artDirection: {
    family: 'original-graphic-life-sim',
    medium: 'modular-2.5d-toon-puppet',
    bodyProportion: 'reference-derived-2.0-to-2.5-heads-tall',
    surfaceLanguage: 'flat-graphic-forms-with-hard-highlight-planes',
    transparency: 'required',
    directFranchiseReplication: 'forbidden',
  },
  officialStyleAcceptance: AVATAR_RIG_V3_OFFICIAL_STYLE_ACCEPTANCE,
  root: {
    id: 'root',
    anchor: point(0.5, 0.5),
    pivot: point(0.5, 0.5),
    z: 0,
    depth: 0,
  },
  parts: Object.fromEntries(
    AVATAR_RIG_V3_CORE_PART_IDS.map((partId) => [
      partId,
      createPlaceholderPart(partId, AVATAR_RIG_V3_PART_BLUEPRINTS[partId]),
    ])
  ),
  faceRig: {
    channels: {
      eyes: createPlaceholderShapeChannel('eyes', AVATAR_RIG_V3_EYE_SHAPE_IDS),
      brows: createPlaceholderShapeChannel('brows', AVATAR_RIG_V3_BROW_SHAPE_IDS),
      nose: createPlaceholderShapeChannel('nose', AVATAR_RIG_V3_NOSE_SHAPE_IDS),
      mouth: createPlaceholderShapeChannel('mouth', AVATAR_RIG_V3_MOUTH_SHAPE_IDS),
    },
    states: AVATAR_RIG_V3_FACE_STATES,
    blink: AVATAR_RIG_V3_BLINK,
    defaultStateId: 'neutral',
  },
  poses: AVATAR_RIG_V3_POSES,
  defaultPoseId: 'idle',
  outfits: AVATAR_RIG_V3_COMMON_OUTFITS,
  activeOutfitId: 'handshake_tv',
  accessories: {
    signatureHairClip: {
      id: 'signatureHairClip',
      slotId: 'accessoryHair',
      parentId: 'hairFront',
      anchor: point(0.78, 0.34),
      pivot: point(0.5, 0.5),
      z: 46,
      depth: 0.38,
      asset: placeholderAsset(),
    },
  },
  heightScale: {
    heightCm: MEMBER_1_PRESENTATION_PROFILE.heightCm,
    policy: AVATAR_RIG_V3_HEIGHT_SCALE_POLICY,
    resolved: computeAvatarHeightScale(MEMBER_1_PRESENTATION_PROFILE.heightCm),
  },
  motion: {
    defaultMode: 'animated',
    reducedMotion: AVATAR_RIG_V3_REDUCED_MOTION,
  },
  assetPolicy: {
    placeholderOnly: true,
    rasterAssetCount: 0,
    generatedImageCount: 0,
    productionBackground: 'transparent-alpha',
  },
});

export function computeAvatarHeightScale(heightCm, policy = AVATAR_RIG_V3_HEIGHT_SCALE_POLICY) {
  const height = Number(heightCm);
  if (!Number.isFinite(height)) throw new TypeError('heightCm must be a finite number.');

  const [minHeight, maxHeight] = policy.inputRangeCm;
  const clampedHeightCm = clamp(height, minHeight, maxHeight);
  const bodyScaleY = computeMemberHeightScale(height, policy);
  const partScaleY = Object.fromEntries(AVATAR_RIG_V3_CORE_PART_IDS.map((partId) => {
    const weight = Number(policy.stretchWeights?.[partId] ?? 0);
    return [partId, round(1 + ((bodyScaleY - 1) * weight), policy.roundToDecimals)];
  }));

  return deepFreeze({
    requestedHeightCm: height,
    clampedHeightCm,
    bodyScaleY,
    partScaleY,
  });
}

function createPlaceholderPart(id, blueprint) {
  return {
    id,
    parentId: blueprint.parentId,
    anchor: blueprint.anchor,
    pivot: blueprint.pivot,
    z: blueprint.z,
    depth: blueprint.depth,
    rest: blueprint.rest,
    asset: placeholderAsset(),
  };
}

function createPlaceholderShapeChannel(partId, shapeIds) {
  return {
    partId,
    shapes: Object.fromEntries(shapeIds.map((shapeId) => [shapeId, placeholderAsset()])),
  };
}

function createPlaceholderOutfit(id, spec) {
  return {
    id,
    label: spec.label,
    activityTypes: [...spec.activityTypes],
    status: 'placeholder',
    palette: [...spec.palette],
    layers: Object.fromEntries(AVATAR_RIG_V3_OUTFIT_OVERLAY_SLOT_IDS.map((slotId, index) => [
      slotId,
      {
        slotId,
        parentPartId: OUTFIT_SLOT_PARENT[slotId],
        zOffset: 1 + index,
        asset: placeholderAsset(),
      },
    ])),
    accessories: [],
  };
}

function placeholderAsset() {
  return {
    status: 'placeholder',
    imageUrl: null,
    mimeType: 'image/png',
    alphaMode: 'transparent',
  };
}

function partBlueprint(parentId, anchorX, anchorY, pivotX, pivotY, z, depth, rotationDeg = 0) {
  return {
    parentId,
    anchor: point(anchorX, anchorY),
    pivot: point(pivotX, pivotY),
    z,
    depth,
    rest: transform(0, 0, rotationDeg),
  };
}

function faceState(eyeShape, browShape, mouthShape, blinkAllowed) {
  return { eyeShape, browShape, noseShape: 'identity', mouthShape, blinkAllowed };
}

function pose(faceStateId, transforms, motion = idleMotion('static', 0, 0)) {
  return {
    faceStateId,
    transforms,
    motion,
  };
}

function idleMotion(clipId, durationMs, amplitude = 0.35) {
  return {
    clipId,
    durationMs,
    loop: durationMs > 0,
    amplitude,
  };
}

function transform(offsetX = 0, offsetY = 0, rotationDeg = 0, scaleX = 1, scaleY = 1) {
  return { offsetX, offsetY, rotationDeg, scaleX, scaleY };
}

function point(x, y) {
  return { x, y };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value, decimals = 6) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const nested of Object.values(value)) deepFreeze(nested);
  return Object.freeze(value);
}

export default {
  AVATAR_RIG_V3_SCHEMA_VERSION,
  AVATAR_RIG_V3_RENDERER,
  AVATAR_RIG_V3_CONTRACT,
  AVATAR_RIG_V3_CORE_PART_IDS,
  AVATAR_RIG_V3_OUTFIT_OVERLAY_SLOT_IDS,
  AVATAR_RIG_V3_ACCESSORY_SLOT_IDS,
  AVATAR_RIG_V3_EYE_SHAPE_IDS,
  AVATAR_RIG_V3_BROW_SHAPE_IDS,
  AVATAR_RIG_V3_NOSE_SHAPE_IDS,
  AVATAR_RIG_V3_MOUTH_SHAPE_IDS,
  AVATAR_RIG_V3_FACE_STATE_IDS,
  AVATAR_RIG_V3_POSE_IDS,
  AVATAR_RIG_V3_COMMON_OUTFIT_IDS,
  AVATAR_RIG_V3_HEIGHT_SCALE_POLICY,
  AVATAR_RIG_V3_OFFICIAL_STYLE_ACCEPTANCE,
  AVATAR_RIG_V3_PART_BLUEPRINTS,
  AVATAR_RIG_V3_FACE_STATES,
  AVATAR_RIG_V3_BLINK,
  AVATAR_RIG_V3_POSES,
  AVATAR_RIG_V3_COMMON_OUTFITS,
  AVATAR_RIG_V3_REDUCED_MOTION,
  MEMBER_1_AVATAR_RIG_V3_PLACEHOLDER,
  computeAvatarHeightScale,
};
