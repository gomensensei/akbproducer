#!/usr/bin/env node

import { access, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  AVATAR_RIG_V3_COMMON_OUTFIT_IDS,
  AVATAR_RIG_V3_CORE_PART_IDS,
  AVATAR_RIG_V3_OUTFIT_OVERLAY_SLOT_IDS,
} from '../ui/v3/avatarRigSchema.js';
import {
  AVATAR_MODULAR_CORE_PART_IDS,
  AVATAR_MODULAR_EMPTY_OUTFIT_SLOTS,
  AVATAR_MODULAR_OUTFITS,
  AVATAR_MODULAR_OUTFIT_SLOT_IDS,
  AVATAR_MODULAR_PART_ORDER,
  AVATAR_MODULAR_REACTIONS,
  MEMBER_1_AVATAR_MODULAR_RIG,
  getAvatarModularAccessoryAsset,
  getAvatarModularCoreAsset,
  getAvatarModularOutfitAsset,
} from '../ui/v3/avatarModularAssetManifest.js';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const ROOT = path.resolve('.');
const MANIFEST_PATH = path.resolve('assets/v3/avatars/1/production/modular/v1/build-manifest.json');
const passes = [];
const failures = [];

function check(condition, successMessage, failureMessage = successMessage) {
  if (condition) {
    passes.push(successMessage);
    console.log(`[PASS] ${successMessage}`);
  } else {
    failures.push(failureMessage);
    console.error(`[FAIL] ${failureMessage}`);
  }
}

const build = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
const prototypeSource = await readFile(path.resolve('ui/v3/avatarPrototype.js'), 'utf8');
const prototypeCss = await readFile(path.resolve('ui/v3/avatarPrototype.css'), 'utf8');

check(
  AVATAR_MODULAR_CORE_PART_IDS === AVATAR_RIG_V3_CORE_PART_IDS
    && AVATAR_MODULAR_OUTFIT_SLOT_IDS === AVATAR_RIG_V3_OUTFIT_OVERLAY_SLOT_IDS
    && AVATAR_MODULAR_OUTFITS === AVATAR_RIG_V3_COMMON_OUTFIT_IDS,
  'Modular manifest reuses the V3 core, outfit-slot, and outfit ID arrays by identity.'
);
check(
  AVATAR_MODULAR_REACTIONS.length === 3
    && ['neutral', 'pleased', 'worried'].every((id) => AVATAR_MODULAR_REACTIONS.includes(id)),
  'Single-member rig exposes the three completed reaction sets.'
);
check(
  AVATAR_MODULAR_PART_ORDER.length === 20
    && new Set(AVATAR_MODULAR_PART_ORDER).size === 20
    && AVATAR_RIG_V3_CORE_PART_IDS.every((id) => AVATAR_MODULAR_PART_ORDER.includes(id)),
  'Renderer order covers every core part exactly once.'
);
check(
  build.counts.registeredLayers === 88
    && build.counts.baseBodyAndHair === 16
    && build.counts.faceChannels === 12
    && build.counts.outfitAndAccessoryLayers === 60
    && build.counts.png === 88
    && build.counts.webp === 88,
  'Build manifest records 88 registered layers in both PNG and WebP.'
);
check(
  MEMBER_1_AVATAR_MODULAR_RIG.scope.modularLayerReady === true
    && MEMBER_1_AVATAR_MODULAR_RIG.scope.compositeLookGateComplete === true
    && MEMBER_1_AVATAR_MODULAR_RIG.scope.v2RuntimeConnected === false
    && MEMBER_1_AVATAR_MODULAR_RIG.scope.memberExpansionApproved === false,
  'Scope is locked to a V3-only, single-member modular rig.'
);

const expectedEmpty = new Set(Object.entries(AVATAR_MODULAR_EMPTY_OUTFIT_SLOTS)
  .flatMap(([outfit, slots]) => slots.map((slot) => `${outfit}:${slot}`)));
const actualEmpty = new Set(build.layers
  .filter((layer) => layer.kind === 'outfit' && layer.empty)
  .map((layer) => `${layer.outfit}:${layer.partId}`));
check(
  expectedEmpty.size === actualEmpty.size && [...expectedEmpty].every((key) => actualEmpty.has(key)),
  'Deliberately unused outfit slots match the generated transparent layers exactly.'
);

const eyeLayers = build.layers.filter((layer) => layer.kind === 'face' && layer.partId === 'eyes');
check(
  eyeLayers.length === 3
    && eyeLayers.find((layer) => layer.reaction === 'neutral')?.processing?.sourceTrimTopRatio === 0.35
    && eyeLayers.find((layer) => layer.reaction === 'worried')?.processing?.sourceTrimTopRatio === 0.35
    && eyeLayers.find((layer) => layer.reaction === 'pleased')?.processing?.sourceTrimTopRatio === 0,
  'Eye registration uses reaction-specific crops so pleased closed eyes remain visible.'
);

const baseLayer = (partId) => build.layers.find((layer) => layer.kind === 'base' && layer.partId === partId);
const sameTarget = (left, right) => JSON.stringify(baseLayer(left)?.target) === JSON.stringify(baseLayer(right)?.target);
check(
  sameTarget('upperArmL', 'lowerArmL')
    && sameTarget('upperArmR', 'lowerArmR')
    && baseLayer('upperArmL')?.processing?.sourceTrimBottomRatio === 0.18
    && baseLayer('lowerArmL')?.processing?.eraseRegions?.length === 2
    && baseLayer('lowerArmL')?.processing?.eraseRegions?.[1]?.top === 462
    && baseLayer('lowerArmR')?.processing?.eraseRegions?.[1]?.top === 462
    && baseLayer('lowerArmL')?.processing?.wristRegistration?.join === 450
    && baseLayer('lowerArmR')?.processing?.wristRegistration?.join === 450
    && baseLayer('lowerArmL')?.processing?.alphaFadeOut === null
    && baseLayer('lowerArmR')?.processing?.alphaFadeOut === null,
  'Upper and lower arms share one registration transform and end cleanly beneath opaque hands.'
);
check(
  baseLayer('upperArmR')?.source?.cellIndex === baseLayer('upperArmL')?.source?.cellIndex
    && baseLayer('lowerArmR')?.source?.cellIndex === baseLayer('lowerArmL')?.source?.cellIndex
    && baseLayer('handR')?.source?.cellIndex === baseLayer('handL')?.source?.cellIndex
    && baseLayer('upperArmR')?.processing?.flipX === true
    && baseLayer('lowerArmR')?.processing?.flipX === true
    && baseLayer('handR')?.processing?.flipX === true
    && baseLayer('handL')?.target?.left === 56
    && baseLayer('handR')?.target?.left === 278
    && baseLayer('handL')?.target?.top === 438
    && baseLayer('handR')?.target?.top === 438,
  'Left and right wrist chains use one mirrored canonical geometry and inward anchors.'
);
check(
  sameTarget('upperLegL', 'lowerLegL')
    && sameTarget('upperLegR', 'lowerLegR')
    && baseLayer('upperLegL')?.processing?.forceEmpty === true
    && baseLayer('lowerLegL')?.processing?.forceEmpty === true
    && baseLayer('upperLegR')?.processing?.forceEmpty === true
    && baseLayer('lowerLegR')?.processing?.forceEmpty === true
    && baseLayer('upperLegL')?.processing?.underlayPaths?.[0]?.d === baseLayer('lowerLegL')?.processing?.underlayPaths?.[0]?.d
    && baseLayer('upperLegR')?.processing?.underlayPaths?.[0]?.d === baseLayer('lowerLegR')?.processing?.underlayPaths?.[0]?.d
    && baseLayer('upperLegL')?.processing?.underlayPaths?.[0]?.strokeWidth === 2
    && baseLayer('upperLegL')?.processing?.eraseRegions?.[0]?.height === 522,
  'Upper and lower legs share one smooth canonical silhouette without cap or bridge-strip seams.'
);
check(
  baseLayer('torso')?.processing?.forceEmpty === true
    && baseLayer('torso')?.processing?.underlayPaths?.length === 1
    && baseLayer('torso')?.processing?.underlayPaths?.[0]?.d?.includes('238 356H146')
    && !baseLayer('torso')?.processing?.underlayPaths?.[0]?.d?.includes('V500')
    && baseLayer('torso')?.empty === false,
  'Base torso ends at the upper chest instead of leaking beside outfit waists.'
);
check(
  baseLayer('hairFront')?.source?.sheet?.endsWith('/manual/hairFront-clean-v2.png')
    && build.layers.find((layer) => layer.outfit === 'training' && layer.partId === 'outfitUpperLegL')?.source?.sheet?.endsWith('/manual/training-pants-full-v2.png'),
  'Clean hair and one-piece training trousers are registered from explicit manual raster sources.'
);

const theaterFootL = build.layers.find((layer) => layer.outfit === 'theater' && layer.partId === 'outfitFootL');
const theaterFootR = build.layers.find((layer) => layer.outfit === 'theater' && layer.partId === 'outfitFootR');
check(
  theaterFootL?.source?.cellIndex === 10 && theaterFootR?.source?.cellIndex === 9,
  'Theater shoes use the corrected left/right source cells.'
);
check(
  prototypeSource.includes("outfit === 'theater'")
    && prototypeSource.indexOf("? ['outfitFootL', 'outfitFootR', 'outfitLowerLegL'") > 0
    && prototypeCss.includes('translate(20px, 8px)')
    && prototypeCss.includes('translate(-20px, 8px)')
    && prototypeCss.includes('[data-modular-part="footL"]')
    && prototypeCss.includes('[data-modular-part="footR"]'),
  'Theater shoes render behind trouser legs, hands use matched cuff anchors, and fallback shoes stay hidden.'
);
const mvTorso = build.layers.find((layer) => layer.outfit === 'mv_other' && layer.partId === 'outfitTorso');
const mvSkirt = build.layers.find((layer) => layer.outfit === 'mv_other' && layer.partId === 'outfitUpperLegL');
const mvFootR = build.layers.find((layer) => layer.outfit === 'mv_other' && layer.partId === 'outfitFootR');
check(
  mvTorso?.target?.left === 96
    && mvTorso?.target?.top === 287
    && mvTorso?.target?.width === 196
    && mvSkirt?.processing?.rowShift?.fromX === -32
    && mvSkirt?.processing?.rowShift?.toX === 0
    && mvFootR?.processing?.flipX === true
    && mvFootR?.source?.cellIndex === 9,
  'MV blouse is fitted and right footwear mirrors the same shoe design for complementary perspective.'
);

const basePixels = async (id) => sharp(fromBuildRelative(baseLayer(id).png)).ensureAlpha().raw().toBuffer();
const wristArm = await basePixels('lowerArmL');
const wristHand = await basePixels('handL');
const wristRight = await basePixels('lowerArmR');
const rowBytes = 384 * 4;
check(wristArm.subarray(450 * rowBytes, 462 * rowBytes).equals(wristHand.subarray(450 * rowBytes, 462 * rowBytes)),
  'Wrist overlap uses identical hand pixels, not two mismatched cut edges.');
let wristContinuous = true, wristMirrored = true;
for (let y = 414; y < 462; y++) {
  const opaque = [];
  for (let x = 0; x < 384; x++) {
    const offset = y * rowBytes + x * 4;
    if (wristArm[offset + 3] > 20) opaque.push(x);
    for (let c = 0; c < 4; c++) wristMirrored &&= wristArm[offset + c] === wristRight[y * rowBytes + (383 - x) * 4 + c];
  }
  wristContinuous &&= opaque.length > 10 && opaque.at(-1) - opaque[0] + 1 === opaque.length;
}
check(wristContinuous && wristMirrored, 'All wrist rows have a continuous silhouette and pixel-identical mirrored widths.');
check(prototypeSource.includes('headLayer.before(layer)') && prototypeSource.includes('for (const slot of modularOutfitOrder(outfit))'),
  'Outfit switching reapplies layer order, not only image URLs (live switch also requires visual review).');
check(
  prototypeCss.includes('grid-template-columns: repeat(2, minmax(0, 1fr))')
    && !prototypeCss.includes('scroll-snap-type: x proximity')
    && !prototypeCss.includes('flex: 0 0 132px'),
  'Narrow-screen outfit controls use complete grid buttons instead of clipped carousel fragments.'
);
check(
  !/\.av3-modular-rig\[data-reaction=[^\]]+\]\s+\.av3-modular-(?:upperArm|lowerArm|hand)/.test(prototypeCss),
  'Reaction CSS does not independently transform arm or hand segments.'
);
check(
  prototypeSource.indexOf("'lowerArmL', 'lowerArmR', 'upperArmL', 'upperArmR'")
    < prototypeSource.indexOf("'torso',", prototypeSource.indexOf('function renderModularRigLayers')),
  'Renderer puts continuous arms behind the torso before outfit overlays.'
);

const requiredNonEmpty = [
  ...AVATAR_RIG_V3_CORE_PART_IDS.map((partId) => getAvatarModularCoreAsset(partId, 'neutral')),
  ...AVATAR_MODULAR_REACTIONS.flatMap((reaction) => ['eyes', 'brows', 'nose', 'mouth'].map((partId) => getAvatarModularCoreAsset(partId, reaction))),
  ...AVATAR_MODULAR_OUTFITS.flatMap((outfit) => [
    getAvatarModularOutfitAsset('outfitTorso', outfit),
    getAvatarModularOutfitAsset('outfitFootL', outfit),
    getAvatarModularOutfitAsset('outfitFootR', outfit),
    getAvatarModularAccessoryAsset(outfit),
  ]),
];
check(
  requiredNonEmpty.every((asset) => {
    const layer = build.layers.find((candidate) => candidate.png === toBuildRelative(asset.png));
    return layer && layer.empty === false && layer.alpha.nonTransparent > 0;
  }),
  'Every core, face, torso, shoe, and accessory asset required by the preview is non-empty.'
);

let pngShapeValid = true;
let cornerAlphaValid = true;
let webpSignatureValid = true;
let fileCount = 0;
for (const layer of build.layers) {
  const pngPath = fromBuildRelative(layer.png);
  const webpPath = fromBuildRelative(layer.webp);
  await access(pngPath);
  await access(webpPath);
  fileCount += 2;
  const png = sharp(pngPath).ensureAlpha();
  const metadata = await png.metadata();
  pngShapeValid &&= metadata.width === 384 && metadata.height === 768 && metadata.channels === 4 && metadata.format === 'png';
  const { data, info } = await png.raw().toBuffer({ resolveWithObject: true });
  const a = info.channels - 1;
  const corners = [
    data[a],
    data[((info.width - 1) * info.channels) + a],
    data[(((info.height - 1) * info.width) * info.channels) + a],
    data[(((info.height * info.width) - 1) * info.channels) + a],
  ];
  cornerAlphaValid &&= corners.every((value) => value === 0);
  const webp = await readFile(webpPath);
  webpSignatureValid &&= webp.subarray(0, 4).toString('ascii') === 'RIFF'
    && webp.subarray(8, 12).toString('ascii') === 'WEBP';
}
check(fileCount === 176, 'All 176 modular output files are present.');
check(pngShapeValid, 'All modular PNG layers are RGBA 384 × 768 registered canvases.');
check(cornerAlphaValid, 'All modular PNG layers have alpha 0 at every canvas corner.');
check(webpSignatureValid, 'All modular WebP fallbacks have valid RIFF/WEBP signatures.');

const allManifestAssets = [
  ...AVATAR_RIG_V3_CORE_PART_IDS.map((id) => getAvatarModularCoreAsset(id, 'neutral')),
  ...AVATAR_MODULAR_OUTFITS.flatMap((outfit) => [
    ...AVATAR_RIG_V3_OUTFIT_OVERLAY_SLOT_IDS.map((slot) => getAvatarModularOutfitAsset(slot, outfit)),
    getAvatarModularAccessoryAsset(outfit),
  ]),
];
check(
  allManifestAssets.every((asset) => asset.png.includes('/production/modular/v1/') && !asset.png.includes('/production/pilot/')),
  'Primary modular assets cannot resolve to composite pilot files.'
);

console.log(`V3 modular avatar QA: ${passes.length} passed, ${failures.length} failed.`);
if (failures.length > 0) process.exitCode = 1;

function fromBuildRelative(value) {
  return path.resolve(ROOT, value.replace(/^\.\//, ''));
}

function toBuildRelative(value) {
  return `./${value.replace(/^\.\//, '')}`;
}
