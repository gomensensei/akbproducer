import { AVATAR_RIG_V3_COMMON_OUTFIT_IDS } from './avatarRigSchema.js';

export const AVATAR_RASTER_PILOT_VERSION = '1.0.0';

export const AVATAR_RASTER_PILOT_REACTIONS = Object.freeze([
  'neutral',
  'pleased',
  'worried',
]);

export const AVATAR_RASTER_PILOT_OUTFITS = AVATAR_RIG_V3_COMMON_OUTFIT_IDS;

const BASE_URL = './assets/v3/avatars/1/production/pilot';
const ASSET_VERSION = 'v3';

export function getAvatarRasterPilotAsset(reaction, outfit) {
  const safeReaction = AVATAR_RASTER_PILOT_REACTIONS.includes(reaction) ? reaction : 'neutral';
  const safeOutfit = AVATAR_RASTER_PILOT_OUTFITS.includes(outfit) ? outfit : 'handshake_tv';
  const baseName = `member-1-${safeReaction}-${safeOutfit}-${ASSET_VERSION}`;
  return Object.freeze({
    reaction: safeReaction,
    outfit: safeOutfit,
    png: `${BASE_URL}/${safeReaction}/${baseName}.png`,
    webp: `${BASE_URL}/${safeReaction}/${baseName}.webp`,
    canvas: Object.freeze([384, 768]),
    pivot: Object.freeze([0.5, 0.94]),
  });
}

export const MEMBER_1_AVATAR_RASTER_PILOT = deepFreeze({
  version: AVATAR_RASTER_PILOT_VERSION,
  memberId: '1',
  displayName: '岩立 沙穂',
  status: 'production-look-pilot',
  renderer: 'registered-raster-avatar-v3',
  formats: ['image/webp', 'image/png'],
  reactions: AVATAR_RASTER_PILOT_REACTIONS,
  outfits: AVATAR_RASTER_PILOT_OUTFITS,
  combinationCount: AVATAR_RASTER_PILOT_REACTIONS.length * AVATAR_RASTER_PILOT_OUTFITS.length,
  registration: {
    canvas: [384, 768],
    pivot: [0.5, 0.94],
  },
  alpha: {
    mode: 'true-alpha',
    requiredCornerAlpha: 0,
    opaquePixelsRequired: true,
  },
  scope: {
    compositeLookGate: true,
    modularLayerReady: false,
    v2RuntimeConnected: false,
  },
});

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

export default MEMBER_1_AVATAR_RASTER_PILOT;
