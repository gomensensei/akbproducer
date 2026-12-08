import {
  AVATAR_RIG_V3_COMMON_OUTFIT_IDS,
  AVATAR_RIG_V3_CORE_PART_IDS,
  AVATAR_RIG_V3_OUTFIT_OVERLAY_SLOT_IDS,
} from './avatarRigSchema.js';
import { AVATAR_RASTER_PILOT_REACTIONS } from './avatarRasterPilotManifest.js';

export const AVATAR_MODULAR_ASSET_VERSION = '1.3.1';
export const AVATAR_MODULAR_CANVAS = Object.freeze([384, 768]);
export const AVATAR_MODULAR_REACTIONS = AVATAR_RASTER_PILOT_REACTIONS;
export const AVATAR_MODULAR_OUTFITS = AVATAR_RIG_V3_COMMON_OUTFIT_IDS;
export const AVATAR_MODULAR_CORE_PART_IDS = AVATAR_RIG_V3_CORE_PART_IDS;
export const AVATAR_MODULAR_OUTFIT_SLOT_IDS = AVATAR_RIG_V3_OUTFIT_OVERLAY_SLOT_IDS;

const BASE_URL = './assets/v3/avatars/1/production/modular/v1';
const FACE_PART_IDS = Object.freeze(['eyes', 'brows', 'nose', 'mouth']);

export const AVATAR_MODULAR_PART_ORDER = Object.freeze([
  'hairBack',
  'lowerLegL', 'lowerLegR', 'upperLegL', 'upperLegR', 'footL', 'footR',
  'handL', 'handR',
  'lowerArmL', 'lowerArmR', 'upperArmL', 'upperArmR',
  'torso',
  'head', 'eyes', 'brows', 'nose', 'mouth',
  'hairFront',
]);

export const AVATAR_MODULAR_PART_PIVOTS = deepFreeze({
  hairBack: [0.5, 0.36],
  head: [0.5, 0.35],
  hairFront: [0.5, 0.35],
  eyes: [0.5, 0.35],
  brows: [0.5, 0.35],
  nose: [0.5, 0.35],
  mouth: [0.5, 0.35],
  torso: [0.5, 0.37],
  upperArmL: [0.35, 0.39],
  upperArmR: [0.65, 0.39],
  lowerArmL: [0.27, 0.53],
  lowerArmR: [0.73, 0.53],
  handL: [0.2, 0.66],
  handR: [0.8, 0.66],
  upperLegL: [0.42, 0.69],
  upperLegR: [0.58, 0.69],
  lowerLegL: [0.42, 0.82],
  lowerLegR: [0.58, 0.82],
  footL: [0.4, 0.9],
  footR: [0.6, 0.9],
});

export const AVATAR_MODULAR_EMPTY_OUTFIT_SLOTS = deepFreeze({
  handshake_tv: ['outfitUpperArmL', 'outfitUpperArmR', 'outfitLowerArmL', 'outfitLowerArmR', 'outfitUpperLegR', 'outfitLowerLegL', 'outfitLowerLegR'],
  training: ['outfitUpperArmL', 'outfitUpperArmR', 'outfitLowerArmL', 'outfitLowerArmR', 'outfitUpperLegR', 'outfitLowerLegL', 'outfitLowerLegR'],
  concert_music: ['outfitUpperArmL', 'outfitUpperArmR', 'outfitLowerArmL', 'outfitLowerArmR', 'outfitUpperLegL', 'outfitUpperLegR', 'outfitLowerLegL', 'outfitLowerLegR'],
  theater: ['outfitLowerArmL', 'outfitLowerArmR', 'outfitUpperLegR'],
  mv_other: ['outfitLowerArmL', 'outfitLowerArmR', 'outfitUpperLegR', 'outfitLowerLegL', 'outfitLowerLegR'],
});

export function getAvatarModularCoreAsset(partId, reaction = 'neutral') {
  if (!AVATAR_MODULAR_CORE_PART_IDS.includes(partId)) throw new RangeError(`Unknown V3 modular part: ${partId}`);
  const safeReaction = AVATAR_MODULAR_REACTIONS.includes(reaction) ? reaction : 'neutral';
  const relativePath = FACE_PART_IDS.includes(partId)
    ? `face/${safeReaction}/${partId}`
    : `base/${partId}`;
  return asset(relativePath, { partId, reaction: FACE_PART_IDS.includes(partId) ? safeReaction : null });
}

export function getAvatarModularOutfitAsset(slotId, outfit = 'handshake_tv') {
  if (!AVATAR_MODULAR_OUTFIT_SLOT_IDS.includes(slotId)) throw new RangeError(`Unknown V3 outfit slot: ${slotId}`);
  const safeOutfit = AVATAR_MODULAR_OUTFITS.includes(outfit) ? outfit : 'handshake_tv';
  return asset(`outfits/${safeOutfit}/${slotId}`, {
    slotId,
    outfit: safeOutfit,
    empty: AVATAR_MODULAR_EMPTY_OUTFIT_SLOTS[safeOutfit].includes(slotId),
  });
}

export function getAvatarModularAccessoryAsset(outfit = 'handshake_tv') {
  const safeOutfit = AVATAR_MODULAR_OUTFITS.includes(outfit) ? outfit : 'handshake_tv';
  return asset(`outfits/${safeOutfit}/outfitAccessory`, {
    slotId: 'accessoryHair',
    outfit: safeOutfit,
    empty: false,
  });
}

export const MEMBER_1_AVATAR_MODULAR_RIG = deepFreeze({
  version: AVATAR_MODULAR_ASSET_VERSION,
  memberId: '1',
  displayName: '岩立 沙穂',
  status: 'single-member-production-rig',
  renderer: 'registered-modular-raster-avatar-v3',
  formats: ['image/webp', 'image/png'],
  reactions: AVATAR_MODULAR_REACTIONS,
  outfits: AVATAR_MODULAR_OUTFITS,
  corePartIds: AVATAR_MODULAR_CORE_PART_IDS,
  outfitSlotIds: AVATAR_MODULAR_OUTFIT_SLOT_IDS,
  registration: {
    canvas: AVATAR_MODULAR_CANVAS,
    pivotSpace: 'full-canvas-normalized',
    pivots: AVATAR_MODULAR_PART_PIVOTS,
    partOrder: AVATAR_MODULAR_PART_ORDER,
  },
  counts: {
    registeredLayers: 88,
    baseBodyAndHair: 16,
    faceChannels: 12,
    outfitAndAccessoryLayers: 60,
    png: 88,
    webp: 88,
  },
  alpha: {
    mode: 'true-alpha',
    requiredCornerAlpha: 0,
  },
  scope: {
    compositeLookGateComplete: true,
    modularLayerReady: true,
    v2RuntimeConnected: false,
    memberExpansionApproved: false,
  },
});

function asset(relativePath, metadata) {
  return Object.freeze({
    ...metadata,
    png: `${BASE_URL}/${relativePath}.png`,
    webp: `${BASE_URL}/${relativePath}.webp`,
    canvas: AVATAR_MODULAR_CANVAS,
  });
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

export default MEMBER_1_AVATAR_MODULAR_RIG;
