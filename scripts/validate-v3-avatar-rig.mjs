#!/usr/bin/env node

import {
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
} from '../ui/v3/avatarRigSchema.js';

import {
  MEMBER_HEIGHT_SCALE_STRATEGY,
  MEMBER_PRESENTATION_PROFILES_BY_ID,
  computeMemberHeightScale,
} from '../data/memberPresentationProfiles.js';

const EXPECTED_CORE_PART_IDS = Object.freeze([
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

const EXPECTED_OUTFIT_SLOTS = Object.freeze([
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

const EXPECTED_ACCESSORY_SLOTS = Object.freeze([
  'accessoryHair',
  'accessoryFace',
  'accessoryEarL',
  'accessoryEarR',
  'accessoryNeck',
  'accessoryHandL',
  'accessoryHandR',
  'accessoryBack',
]);

const EXPECTED_EYE_SHAPES = Object.freeze([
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

const EXPECTED_BROW_SHAPES = Object.freeze([
  'neutral',
  'soft',
  'raised',
  'worried',
  'sad',
  'furrowed',
  'tired',
]);

const EXPECTED_NOSE_SHAPES = Object.freeze([
  'identity',
  'soft',
  'round',
  'angular',
  'short',
  'long',
]);

const EXPECTED_MOUTH_SHAPES = Object.freeze([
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

const EXPECTED_FACE_STATES = Object.freeze([
  'neutral',
  'pleased',
  'celebrate',
  'surprised',
  'worried',
  'sad',
  'frustrated',
  'tired',
]);

const EXPECTED_POSES = Object.freeze([
  'idle',
  'pleased',
  'celebrate',
  'surprised',
  'worried',
  'sad',
  'frustrated',
  'tired',
]);

const EXPECTED_OUTFITS = Object.freeze([
  'handshake_tv',
  'training',
  'concert_music',
  'theater',
  'mv_other',
]);

const EXPECTED_OUTFIT_PARENT = Object.freeze({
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

const failures = [];
const passes = [];

function pass(message) {
  passes.push(message);
  console.log(`[PASS] ${message}`);
}

function fail(message) {
  failures.push(message);
  console.error(`[FAIL] ${message}`);
}

function check(condition, successMessage, failureMessage = successMessage) {
  if (condition) pass(successMessage);
  else fail(failureMessage);
  return Boolean(condition);
}

function sameArray(actual, expected) {
  return Array.isArray(actual)
    && actual.length === expected.length
    && actual.every((value, index) => value === expected[index]);
}

function checkExactList(label, actual, expected) {
  return check(
    sameArray(actual, expected) && new Set(actual).size === actual.length,
    `${label} matches the required unique order.`,
    `${label} must be exactly ${expected.join(', ')}; received ${actual?.join?.(', ') ?? String(actual)}.`
  );
}

function checkExactKeys(label, record, expected) {
  return checkExactList(`${label} keys`, Object.keys(record ?? {}), expected);
}

function isFiniteInRange(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

function isPoint(value) {
  return value
    && typeof value === 'object'
    && isFiniteInRange(value.x, 0, 1)
    && isFiniteInRange(value.y, 0, 1)
    && Object.keys(value).length === 2;
}

function isTransform(value) {
  if (!value || typeof value !== 'object') return false;
  const expectedKeys = ['offsetX', 'offsetY', 'rotationDeg', 'scaleX', 'scaleY'];
  return sameArray(Object.keys(value), expectedKeys)
    && isFiniteInRange(value.offsetX, -0.5, 0.5)
    && isFiniteInRange(value.offsetY, -0.5, 0.5)
    && isFiniteInRange(value.rotationDeg, -180, 180)
    && isFiniteInRange(value.scaleX, 0.5, 1.5)
    && isFiniteInRange(value.scaleY, 0.5, 1.5);
}

function isPlaceholderAsset(asset) {
  return asset
    && typeof asset === 'object'
    && asset.status === 'placeholder'
    && asset.imageUrl === null
    && asset.mimeType === 'image/png'
    && asset.alphaMode === 'transparent'
    && sameArray(Object.keys(asset), ['status', 'imageUrl', 'mimeType', 'alphaMode']);
}

function isHexColor(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value ?? ''));
}

function validateContract() {
  check(
    AVATAR_RIG_V3_SCHEMA_VERSION === '3.0.0-draft.1',
    'Schema version is the expected isolated V3 draft.',
    `Unexpected schema version ${AVATAR_RIG_V3_SCHEMA_VERSION}.`
  );
  check(
    AVATAR_RIG_V3_RENDERER === 'modular-avatar-v3',
    'Renderer id is modular-avatar-v3.',
    `Unexpected renderer id ${AVATAR_RIG_V3_RENDERER}.`
  );
  checkExactList('Core part ids', AVATAR_RIG_V3_CORE_PART_IDS, EXPECTED_CORE_PART_IDS);
  checkExactList('Outfit overlay slots', AVATAR_RIG_V3_OUTFIT_OVERLAY_SLOT_IDS, EXPECTED_OUTFIT_SLOTS);
  checkExactList('Accessory slots', AVATAR_RIG_V3_ACCESSORY_SLOT_IDS, EXPECTED_ACCESSORY_SLOTS);
  checkExactList('Eye shapes', AVATAR_RIG_V3_EYE_SHAPE_IDS, EXPECTED_EYE_SHAPES);
  checkExactList('Brow shapes', AVATAR_RIG_V3_BROW_SHAPE_IDS, EXPECTED_BROW_SHAPES);
  checkExactList('Nose shapes', AVATAR_RIG_V3_NOSE_SHAPE_IDS, EXPECTED_NOSE_SHAPES);
  checkExactList('Mouth shapes', AVATAR_RIG_V3_MOUTH_SHAPE_IDS, EXPECTED_MOUTH_SHAPES);
  checkExactList('Face states', AVATAR_RIG_V3_FACE_STATE_IDS, EXPECTED_FACE_STATES);
  checkExactList('Pose ids', AVATAR_RIG_V3_POSE_IDS, EXPECTED_POSES);
  checkExactList('Common outfit ids', AVATAR_RIG_V3_COMMON_OUTFIT_IDS, EXPECTED_OUTFITS);

  const coordinates = AVATAR_RIG_V3_CONTRACT.coordinateSystem;
  check(
    coordinates?.name === 'normalized-local-2d'
      && coordinates?.unit === 'normalized'
      && coordinates?.origin === 'top-left'
      && coordinates?.anchorSpace === 'parent-bounds'
      && coordinates?.pivotSpace === 'part-bounds'
      && sameArray(coordinates?.normalizedRange, [0, 1])
      && sameArray(coordinates?.depthRange, [-1, 1]),
    'Coordinate, anchor, pivot and depth conventions are explicit.',
    'Coordinate-system contract is incomplete or out of range.'
  );
  check(
    AVATAR_RIG_V3_CONTRACT.schemaVersion === AVATAR_RIG_V3_SCHEMA_VERSION
      && AVATAR_RIG_V3_CONTRACT.renderer === AVATAR_RIG_V3_RENDERER,
    'Top-level contract points to the exported schema and renderer.'
  );
  check(
    Object.isFrozen(AVATAR_RIG_V3_CONTRACT)
      && Object.isFrozen(AVATAR_RIG_V3_CORE_PART_IDS)
      && Object.isFrozen(AVATAR_RIG_V3_HEIGHT_SCALE_POLICY)
      && Object.isFrozen(AVATAR_RIG_V3_OFFICIAL_STYLE_ACCEPTANCE),
    'Public contract objects are immutable.'
  );
}

function validateOfficialStyleAcceptance(manifest) {
  const acceptance = AVATAR_RIG_V3_OFFICIAL_STYLE_ACCEPTANCE;
  const expectedProportions = {
    headsTall: [2, 2.5],
    headToShoulderWidth: [1.45, 1.85],
    eyeWidthToHeadWidth: [0.12, 0.2],
    noseLengthToHeadHeight: [0.07, 0.16],
    mouthWidthToHeadWidth: [0.14, 0.28],
    handWidthToHeadWidth: [0.14, 0.22],
    shoeLengthToHeadWidth: [0.18, 0.28],
  };
  checkExactKeys('Official-style proportion metrics', acceptance?.proportions, Object.keys(expectedProportions));
  check(
    Object.entries(expectedProportions).every(([key, range]) => sameArray(acceptance.proportions[key], range)),
    'Official-style body and feature proportion ranges match the acceptance envelope.',
    'One or more official-style proportion ranges have drifted.'
  );
  check(
    sameArray(acceptance?.hairGeometry?.blockCount, [4, 8])
      && sameArray(acceptance?.hairGeometry?.hardHighlightPlaneCount, [2, 4]),
    'Hair acceptance requires 4-8 blocks and 2-4 hard highlight planes.'
  );
  check(
    acceptance?.alpha?.mode === 'true-alpha'
      && acceptance?.alpha?.requiredCornerAlpha === 0
      && sameArray(
        acceptance?.alpha?.corners,
        ['topLeft', 'topRight', 'bottomLeft', 'bottomRight']
      ),
    'True-alpha acceptance explicitly checks all four canvas corners.',
    'True-alpha four-corner acceptance is incomplete.'
  );
  check(
    manifest.officialStyleAcceptance === acceptance
      && AVATAR_RIG_V3_CONTRACT.officialStyleAcceptance === acceptance,
    'Contract and member manifest share one official-style acceptance object.'
  );
}

function validateHeightPolicy() {
  const policy = AVATAR_RIG_V3_HEIGHT_SCALE_POLICY;
  const stretchExpected = ['torso', 'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR'];
  check(
    policy === MEMBER_HEIGHT_SCALE_STRATEGY,
    'V3 reuses MEMBER_HEIGHT_SCALE_STRATEGY by object identity.',
    'V3 defines a drifting copy of MEMBER_HEIGHT_SCALE_STRATEGY.'
  );
  check(policy.mode === 'body-and-legs-only', 'Height policy only stretches body and legs.');
  check(policy.referenceHeightCm === 160, 'Height policy uses 160cm as the neutral reference.');
  check(
    sameArray(policy.inputRangeCm, [145, 180])
      && sameArray(policy.bodyScaleYRange, [0.94, 1.08])
      && policy.formula === 'linear-clamped',
    'Height input and body-scale ranges are clamped and deterministic.'
  );
  checkExactList('Height stretch parts', policy.stretchParts, stretchExpected);
  checkExactKeys('Height stretch weights', policy.stretchWeights, stretchExpected);
  check(
    stretchExpected.every((partId) => isFiniteInRange(policy.stretchWeights[partId], 0.01, 1)),
    'Every stretchable part has a bounded positive weight.'
  );
  const overlap = policy.stretchParts.filter((partId) => policy.fixedScaleParts.includes(partId));
  const union = new Set([...policy.stretchParts, ...policy.fixedScaleParts]);
  check(
    overlap.length === 0 && union.size === EXPECTED_CORE_PART_IDS.length
      && EXPECTED_CORE_PART_IDS.every((partId) => union.has(partId)),
    'Stretch and fixed-scale parts form a disjoint complete partition.',
    `Height part partition is invalid; overlap: ${overlap.join(', ') || '(none)'}.`
  );
  check(
    policy.descendantPolicy === 'follow-parent-anchor-without-inheriting-y-scale'
      && policy.outfitOverlayPolicy === 'inherit-owner-part-transform',
    'Child attachment and outfit-overlay height behavior are explicit.'
  );

  let sampleResults;
  try {
    sampleResults = [145, 156.8, 160, 180, 200].map((heightCm) => computeAvatarHeightScale(heightCm));
    pass('Height-scale helper accepts bounded and out-of-range sample heights.');
  } catch (error) {
    fail(`Height-scale helper threw unexpectedly: ${error.message}`);
    return;
  }

  const [minimum, memberOne, reference, maximum, clampedHigh] = sampleResults;
  check(
    minimum.bodyScaleY === 0.94
      && reference.bodyScaleY === 1
      && maximum.bodyScaleY === 1.08
      && clampedHigh.clampedHeightCm === 180
      && clampedHigh.bodyScaleY === 1.08,
    'Height-scale helper hits both clamps and the 160cm neutral point.'
  );
  check(
    policy.fixedScaleParts.every((partId) => memberOne.partScaleY[partId] === 1)
      && policy.stretchParts.every((partId) => memberOne.partScaleY[partId] !== 1),
    'A 156.8cm rig changes only torso and leg scale values.'
  );
  check(
    JSON.stringify(memberOne) === JSON.stringify(MEMBER_1_AVATAR_RIG_V3_PLACEHOLDER.heightScale.resolved),
    'Member 1 stores the deterministic resolved 156.8cm scale result.'
  );
  check(
    memberOne.bodyScaleY === computeMemberHeightScale(156.8, MEMBER_HEIGHT_SCALE_STRATEGY),
    'V3 height calculation delegates its body scale to the shared presentation helper.'
  );
  let rejectedInvalidHeight = false;
  try {
    computeAvatarHeightScale('not-a-number');
  } catch (error) {
    rejectedInvalidHeight = error instanceof TypeError;
  }
  check(rejectedInvalidHeight, 'Height-scale helper rejects non-numeric heightCm.');
}

function validateParts(manifest) {
  checkExactKeys('Member 1 rig parts', manifest.parts, EXPECTED_CORE_PART_IDS);
  checkExactKeys('Part blueprints', AVATAR_RIG_V3_PART_BLUEPRINTS, EXPECTED_CORE_PART_IDS);

  const allowedParents = new Set(['root', ...EXPECTED_CORE_PART_IDS]);
  let allPartsValid = true;
  for (const partId of EXPECTED_CORE_PART_IDS) {
    const part = manifest.parts?.[partId];
    const blueprint = AVATAR_RIG_V3_PART_BLUEPRINTS?.[partId];
    if (
      !part
      || part.id !== partId
      || !allowedParents.has(part.parentId)
      || part.parentId === partId
      || part.parentId !== blueprint?.parentId
      || !isPoint(part.anchor)
      || !isPoint(part.pivot)
      || !Number.isInteger(part.z)
      || !isFiniteInRange(part.z, -100, 100)
      || !isFiniteInRange(part.depth, -1, 1)
      || !isTransform(part.rest)
      || !isPlaceholderAsset(part.asset)
    ) {
      allPartsValid = false;
      fail(`Part ${partId} violates id, hierarchy, transform, depth or placeholder-asset rules.`);
    }
  }
  if (allPartsValid) pass('All 20 core parts have valid anchors, pivots, hierarchy, z/depth and null placeholder assets.');

  const cycleErrors = [];
  for (const partId of EXPECTED_CORE_PART_IDS) {
    const visited = new Set([partId]);
    let parentId = manifest.parts[partId]?.parentId;
    while (parentId && parentId !== 'root') {
      if (!manifest.parts[parentId]) {
        cycleErrors.push(`${partId} -> missing ${parentId}`);
        break;
      }
      if (visited.has(parentId)) {
        cycleErrors.push(`${partId} -> cycle at ${parentId}`);
        break;
      }
      visited.add(parentId);
      parentId = manifest.parts[parentId].parentId;
    }
  }
  check(
    cycleErrors.length === 0,
    'Part hierarchy reaches root without cycles.',
    `Part hierarchy errors: ${cycleErrors.join('; ')}.`
  );
}

function validateFaceRig(manifest) {
  const faceRig = manifest.faceRig;
  checkExactKeys('Face channels', faceRig?.channels, ['eyes', 'brows', 'nose', 'mouth']);
  const channelSpecs = [
    ['eyes', 'eyes', EXPECTED_EYE_SHAPES],
    ['brows', 'brows', EXPECTED_BROW_SHAPES],
    ['nose', 'nose', EXPECTED_NOSE_SHAPES],
    ['mouth', 'mouth', EXPECTED_MOUTH_SHAPES],
  ];
  let channelsValid = true;
  for (const [channelId, expectedPartId, expectedShapes] of channelSpecs) {
    const channel = faceRig?.channels?.[channelId];
    if (channel?.partId !== expectedPartId || !sameArray(Object.keys(channel?.shapes ?? {}), expectedShapes)) {
      channelsValid = false;
      fail(`${channelId} channel is missing its part binding or exact shape set.`);
      continue;
    }
    for (const [shapeId, asset] of Object.entries(channel.shapes)) {
      if (!isPlaceholderAsset(asset)) {
        channelsValid = false;
        fail(`${channelId}.${shapeId} must remain a null transparent placeholder asset.`);
      }
    }
  }
  if (channelsValid) pass('Eyes, brows, nose and mouth channels expose complete null placeholder shape libraries.');

  checkExactKeys('Face-state map', faceRig?.states, EXPECTED_FACE_STATES);
  checkExactKeys('Exported face-state map', AVATAR_RIG_V3_FACE_STATES, EXPECTED_FACE_STATES);
  let statesValid = true;
  for (const faceStateId of EXPECTED_FACE_STATES) {
    const state = faceRig?.states?.[faceStateId];
    if (
      !state
      || !EXPECTED_EYE_SHAPES.includes(state.eyeShape)
      || !EXPECTED_BROW_SHAPES.includes(state.browShape)
      || !EXPECTED_NOSE_SHAPES.includes(state.noseShape)
      || !EXPECTED_MOUTH_SHAPES.includes(state.mouthShape)
      || typeof state.blinkAllowed !== 'boolean'
    ) {
      statesValid = false;
      fail(`Face state ${faceStateId} references an invalid shape or blink flag.`);
    }
  }
  if (statesValid) pass('All eight face states resolve valid eye, brow, nose and mouth shapes.');
  check(
    EXPECTED_FACE_STATES.every((faceStateId) => faceRig.states[faceStateId].noseShape === 'identity'),
    'Expression states preserve the member identity nose shape.'
  );
  check(faceRig?.defaultStateId === 'neutral', 'Neutral is the default face state.');

  const blink = faceRig?.blink;
  const blinkShapesValid = blink?.sequence?.every((frame) => (
    (frame.eyeShape === 'base' || EXPECTED_EYE_SHAPES.includes(frame.eyeShape))
      && Number.isInteger(frame.durationMs)
      && isFiniteInRange(frame.durationMs, 0, 250)
  ));
  check(
    blink === AVATAR_RIG_V3_BLINK
      && blink.enabled === true
      && blink.trigger === 'random-interval'
      && Array.isArray(blink.intervalMs)
      && blink.intervalMs.length === 2
      && blink.intervalMs[0] >= 1000
      && blink.intervalMs[1] > blink.intervalMs[0]
      && blink.sequence[0]?.eyeShape === 'base'
      && blink.sequence.at(-1)?.eyeShape === 'base'
      && blinkShapesValid
      && blink.restorePolicy === 'restore-active-face-state',
    'Blink sequence is bounded and restores the active face state.',
    'Blink contract is incomplete, invalid or does not restore the active state.'
  );
  check(
    ['viseme_a', 'viseme_i', 'viseme_u', 'viseme_e', 'viseme_o', 'viseme_mbp']
      .every((shapeId) => EXPECTED_MOUTH_SHAPES.includes(shapeId)),
    'Mouth library includes a/i/u/e/o/mbp lip-sync shapes.'
  );
}

function validatePoses(manifest) {
  checkExactKeys('Pose map', manifest.poses, EXPECTED_POSES);
  checkExactKeys('Exported pose map', AVATAR_RIG_V3_POSES, EXPECTED_POSES);
  let posesValid = true;
  for (const poseId of EXPECTED_POSES) {
    const pose = manifest.poses?.[poseId];
    if (!pose || !EXPECTED_FACE_STATES.includes(pose.faceStateId)) {
      posesValid = false;
      fail(`Pose ${poseId} references an invalid face state.`);
      continue;
    }
    for (const [partId, value] of Object.entries(pose.transforms ?? {})) {
      if (!EXPECTED_CORE_PART_IDS.includes(partId) || !isTransform(value)) {
        posesValid = false;
        fail(`Pose ${poseId} has an invalid transform for ${partId}.`);
      }
    }
    if (
      !pose.motion
      || typeof pose.motion.clipId !== 'string'
      || !Number.isInteger(pose.motion.durationMs)
      || pose.motion.durationMs < 0
      || typeof pose.motion.loop !== 'boolean'
      || !isFiniteInRange(pose.motion.amplitude, 0, 1)
    ) {
      posesValid = false;
      fail(`Pose ${poseId} has an invalid motion descriptor.`);
    }
  }
  if (posesValid) pass('All eight poses use valid face states, sparse part transforms and bounded motion descriptors.');
  check(manifest.defaultPoseId === 'idle', 'Idle is the default pose.');
}

function validateOutfits(manifest) {
  checkExactKeys('Common outfit map', manifest.outfits, EXPECTED_OUTFITS);
  checkExactKeys('Exported common outfits', AVATAR_RIG_V3_COMMON_OUTFITS, EXPECTED_OUTFITS);
  let outfitsValid = true;
  for (const outfitId of EXPECTED_OUTFITS) {
    const outfit = manifest.outfits?.[outfitId];
    if (
      !outfit
      || outfit.id !== outfitId
      || outfit.status !== 'placeholder'
      || typeof outfit.label !== 'string'
      || outfit.label.trim() === ''
      || !Array.isArray(outfit.activityTypes)
      || outfit.activityTypes.length === 0
      || new Set(outfit.activityTypes).size !== outfit.activityTypes.length
      || !Array.isArray(outfit.palette)
      || outfit.palette.length < 3
      || !outfit.palette.every(isHexColor)
      || !Array.isArray(outfit.accessories)
    ) {
      outfitsValid = false;
      fail(`Outfit ${outfitId} has invalid metadata, palette or accessory collection.`);
      continue;
    }
    if (!sameArray(Object.keys(outfit.layers ?? {}), EXPECTED_OUTFIT_SLOTS)) {
      outfitsValid = false;
      fail(`Outfit ${outfitId} does not cover every required body overlay slot.`);
      continue;
    }
    for (const [slotId, layer] of Object.entries(outfit.layers)) {
      if (
        layer.slotId !== slotId
        || layer.parentPartId !== EXPECTED_OUTFIT_PARENT[slotId]
        || !Number.isInteger(layer.zOffset)
        || !isFiniteInRange(layer.zOffset, 1, 100)
        || !isPlaceholderAsset(layer.asset)
      ) {
        outfitsValid = false;
        fail(`Outfit ${outfitId}.${slotId} violates parent, z or placeholder-asset rules.`);
      }
    }
  }
  if (outfitsValid) pass('All five common outfits provide every torso/arm/leg/foot overlay as null placeholders.');
  check(EXPECTED_OUTFITS.includes(manifest.activeOutfitId), 'Active outfit points to a common outfit id.');
}

function validateAccessories(manifest) {
  const accessories = manifest.accessories;
  check(
    accessories && typeof accessories === 'object' && Object.keys(accessories).length >= 1,
    'Member manifest includes an independent accessory collection.'
  );
  let accessoriesValid = true;
  for (const [accessoryId, accessory] of Object.entries(accessories ?? {})) {
    if (
      accessory.id !== accessoryId
      || !EXPECTED_ACCESSORY_SLOTS.includes(accessory.slotId)
      || !EXPECTED_CORE_PART_IDS.includes(accessory.parentId)
      || !isPoint(accessory.anchor)
      || !isPoint(accessory.pivot)
      || !Number.isInteger(accessory.z)
      || !isFiniteInRange(accessory.z, -100, 100)
      || !isFiniteInRange(accessory.depth, -1, 1)
      || !isPlaceholderAsset(accessory.asset)
    ) {
      accessoriesValid = false;
      fail(`Accessory ${accessoryId} violates slot, parent, transform or placeholder-asset rules.`);
    }
  }
  if (accessoriesValid) pass('Accessories have valid slots, attachment data, z/depth and null assets.');
}

function validateReducedMotion(manifest) {
  const reduced = manifest.motion?.reducedMotion;
  check(
    reduced === AVATAR_RIG_V3_REDUCED_MOTION
      && reduced.mediaQuery === '(prefers-reduced-motion: reduce)'
      && reduced.mode === 'static-pose'
      && EXPECTED_POSES.includes(reduced.fallbackPoseId)
      && EXPECTED_FACE_STATES.includes(reduced.fallbackFaceStateId)
      && reduced.blink === 'disabled'
      && EXPECTED_MOUTH_SHAPES.includes(reduced.mouth)
      && reduced.secondaryMotion === 'disabled'
      && reduced.transitionDurationMs === 0,
    'Reduced-motion mode resolves to a complete static fallback.',
    'Reduced-motion fallback is missing or still animates.'
  );
  check(
    sameArray(reduced?.preserve, ['activeOutfitId', 'accessories', 'heightScale']),
    'Reduced-motion fallback preserves outfit, accessories and height scale.'
  );
}

function validateManifest() {
  const manifest = MEMBER_1_AVATAR_RIG_V3_PLACEHOLDER;
  const memberProfile = MEMBER_PRESENTATION_PROFILES_BY_ID['1'];
  check(
    manifest.schemaVersion === AVATAR_RIG_V3_SCHEMA_VERSION
      && manifest.renderer === AVATAR_RIG_V3_RENDERER
      && manifest.status === 'placeholder'
      && manifest.memberId === '1',
    'Member 1 placeholder targets the isolated V3 renderer.'
  );
  check(
    manifest.identity?.displayName === '岩立 沙穂'
      && memberProfile?.heightCm === 156.8
      && manifest.identity?.heightCm === memberProfile.heightCm
      && manifest.heightScale?.heightCm === memberProfile.heightCm
      && manifest.identity?.heightSource?.kind === 'member-presentation-profile'
      && manifest.identity?.heightSource?.memberId === memberProfile.memberId,
    'Member 1 reads source height 156.8cm from the presentation profile.'
  );
  check(
    manifest.artDirection?.family === 'original-graphic-life-sim'
      && manifest.artDirection?.medium === 'modular-2.5d-toon-puppet'
      && manifest.artDirection?.bodyProportion === 'reference-derived-2.0-to-2.5-heads-tall'
      && manifest.artDirection?.surfaceLanguage === 'flat-graphic-forms-with-hard-highlight-planes'
      && manifest.artDirection?.directFranchiseReplication === 'forbidden'
      && manifest.artDirection?.transparency === 'required',
    'Art direction requires an original transparent graphic 2.5D toon puppet.'
  );
  check(
    manifest.root?.id === 'root'
      && isPoint(manifest.root.anchor)
      && isPoint(manifest.root.pivot)
      && Number.isInteger(manifest.root.z)
      && isFiniteInRange(manifest.root.depth, -1, 1),
    'Rig root has valid normalized attachment and depth data.'
  );
  check(
    manifest.assetPolicy?.placeholderOnly === true
      && manifest.assetPolicy?.rasterAssetCount === 0
      && manifest.assetPolicy?.generatedImageCount === 0
      && manifest.assetPolicy?.productionBackground === 'transparent-alpha',
    'Sample manifest explicitly contains zero raster or generated images.'
  );

  validateParts(manifest);
  validateFaceRig(manifest);
  validateOfficialStyleAcceptance(manifest);
  validatePoses(manifest);
  validateOutfits(manifest);
  validateAccessories(manifest);
  validateReducedMotion(manifest);

  const imageUrlViolations = [];
  walk(manifest, 'member1', (value, path) => {
    if (path.endsWith('.imageUrl') && value !== null) imageUrlViolations.push(`${path}=${String(value)}`);
  });
  check(
    imageUrlViolations.length === 0,
    'Every placeholder imageUrl is null; no generated art is embedded.',
    `Placeholder manifest contains image references: ${imageUrlViolations.join(', ')}.`
  );
  check(Object.isFrozen(manifest), 'Member 1 placeholder manifest is immutable.');
}

function walk(value, path, visitor) {
  if (!value || typeof value !== 'object') return;
  for (const [key, nested] of Object.entries(value)) {
    const nestedPath = `${path}.${key}`;
    visitor(nested, nestedPath);
    walk(nested, nestedPath, visitor);
  }
}

validateContract();
validateHeightPolicy();
validateManifest();

console.log(`\nV3 modular avatar rig QA: ${passes.length} passed, ${failures.length} failed.`);
if (failures.length > 0) process.exitCode = 1;
