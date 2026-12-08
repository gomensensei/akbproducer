#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MEMBER_VISUAL_PILOT_IDS,
  MEMBER_VISUAL_REACTIONS,
  createMemberVisualPilotManifest,
} from '../ui/v2/memberVisualPilot.js';

const EXPECTED_MEMBER_IDS = Object.freeze(['1', '3', '4']);
const EXPECTED_REACTIONS = Object.freeze([
  'neutral',
  'pleased',
  'celebrate',
  'surprised',
  'worried',
  'sad',
  'frustrated',
  'tired',
]);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ALPHA_COLOR_TYPES = new Set([4, 6]);
const OPAQUE_IVORY_COLOR_TYPES = new Set([2, 6]);
const MAX_ASPECT_ERROR = 0.005;
const COLOR_TYPE_NAMES = Object.freeze({
  0: 'grayscale',
  2: 'truecolor',
  3: 'indexed-color',
  4: 'grayscale+alpha',
  6: 'truecolor+alpha',
});

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, '..');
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

function sameArray(actual, expected) {
  return Array.isArray(actual)
    && actual.length === expected.length
    && actual.every((value, index) => value === expected[index]);
}

function validateUniqueOrderedList(label, actual, expected) {
  if (!sameArray(actual, expected)) {
    fail(`${label} must be exactly: ${expected.join(', ')}; received: ${actual?.join?.(', ') ?? String(actual)}`);
    return false;
  }

  if (new Set(actual).size !== actual.length) {
    fail(`${label} contains duplicate values.`);
    return false;
  }

  pass(`${label}: ${actual.join(', ')}`);
  return true;
}

function makePilotMembers() {
  return EXPECTED_MEMBER_IDS.map((id) => ({
    id,
    name: `V2 art pilot ${id}`,
    media: { portraitUrl: `./reference-only/member-${id}.png` },
  }));
}

function validateFrameMap(entry) {
  const sheet = entry?.spriteSheet;
  const label = `member ${entry?.memberId ?? '(unknown)'}`;

  if (!sheet || typeof sheet !== 'object') {
    fail(`${label} has no spriteSheet manifest entry.`);
    return;
  }

  if (sheet.columns !== 4 || sheet.rows !== 2) {
    fail(`${label} spriteSheet grid must be 4 columns x 2 rows; received ${sheet.columns}x${sheet.rows}.`);
  } else {
    pass(`${label} manifest grid is 4x2.`);
  }

  const frames = sheet.frames;
  if (!frames || typeof frames !== 'object' || Array.isArray(frames)) {
    fail(`${label} spriteSheet.frames must be an object.`);
    return;
  }

  const reactionNames = Object.keys(frames);
  const frameIndexes = reactionNames.map((reaction) => frames[reaction]);
  const namesCorrect = sameArray(reactionNames, EXPECTED_REACTIONS);
  const indexesCorrect = frameIndexes.every((value, index) => Number.isInteger(value) && value === index);
  const indexesUnique = new Set(frameIndexes).size === EXPECTED_REACTIONS.length;

  if (!namesCorrect) {
    fail(`${label} frame names/order must be: ${EXPECTED_REACTIONS.join(', ')}; received: ${reactionNames.join(', ')}.`);
  }
  if (!indexesCorrect || !indexesUnique) {
    fail(`${label} frame indexes must be the unique integers 0 through 7; received: ${frameIndexes.join(', ')}.`);
  }
  if (namesCorrect && indexesCorrect && indexesUnique) {
    pass(`${label} has eight uniquely mapped reaction frames.`);
  }
}

function readPngHeader(filePath) {
  const bytes = readFileSync(filePath);
  if (bytes.length < 33) {
    throw new Error(`file is only ${bytes.length} bytes; a PNG with IHDR needs at least 33 bytes`);
  }
  if (!bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    throw new Error('PNG signature is missing or invalid');
  }

  const ihdrLength = bytes.readUInt32BE(8);
  const chunkType = bytes.toString('ascii', 12, 16);
  if (chunkType !== 'IHDR' || ihdrLength !== 13) {
    throw new Error(`first chunk must be a 13-byte IHDR; received ${chunkType || '(unknown)'} (${ihdrLength} bytes)`);
  }

  return Object.freeze({
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    bitDepth: bytes[24],
    colorType: bytes[25],
    compression: bytes[26],
    filter: bytes[27],
    interlace: bytes[28],
  });
}

function parseAspectRatio(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value !== 'string') return null;

  const parts = value.split('/').map((part) => Number(part.trim()));
  if (parts.length === 1) {
    return Number.isFinite(parts[0]) && parts[0] > 0 ? parts[0] : null;
  }
  if (
    parts.length === 2
    && Number.isFinite(parts[0])
    && Number.isFinite(parts[1])
    && parts[0] > 0
    && parts[1] > 0
  ) {
    return parts[0] / parts[1];
  }
  return null;
}

function validateBackgroundMode(sheet, header, expectedUrl) {
  if (sheet.backgroundMode === 'transparent') {
    if (!ALPHA_COLOR_TYPES.has(header.colorType)) {
      fail(`${expectedUrl}: transparent mode requires IHDR alpha color type 4 or 6; received type ${header.colorType}.`);
      return false;
    }
    pass(`${expectedUrl}: transparent mode uses alpha color type ${header.colorType}.`);
    return true;
  }

  if (sheet.backgroundMode === 'opaque-ivory') {
    if (String(sheet.backgroundColor ?? '').toLowerCase() !== '#fff8ee') {
      fail(`${expectedUrl}: opaque-ivory mode requires manifest backgroundColor #fff8ee; received ${sheet.backgroundColor ?? '(missing)'}.`);
      return false;
    }
    if (!OPAQUE_IVORY_COLOR_TYPES.has(header.colorType)) {
      fail(`${expectedUrl}: opaque-ivory mode requires truecolor PNG type 2 or 6; received type ${header.colorType}.`);
      return false;
    }
    pass(`${expectedUrl}: intentional opaque-ivory background is declared as #fff8ee.`);
    return true;
  }

  fail(`${expectedUrl}: unknown spriteSheet.backgroundMode ${sheet.backgroundMode ?? '(missing)'}.`);
  return false;
}

function validateSheetAspect(sheet, header, expectedUrl) {
  const frameAspect = parseAspectRatio(sheet.frameAspectRatio);
  if (frameAspect === null) {
    fail(`${expectedUrl}: invalid manifest frameAspectRatio ${sheet.frameAspectRatio ?? '(missing)'}.`);
    return false;
  }

  const expectedSheetAspect = (sheet.columns / sheet.rows) * frameAspect;
  const actualSheetAspect = header.width / header.height;
  const relativeError = Math.abs(actualSheetAspect - expectedSheetAspect) / expectedSheetAspect;
  const errorPercent = (relativeError * 100).toFixed(3);

  if (relativeError > MAX_ASPECT_ERROR) {
    fail(
      `${expectedUrl}: sheet aspect ${actualSheetAspect.toFixed(6)} does not match `
      + `${sheet.columns}x${sheet.rows} frames at ${sheet.frameAspectRatio}; error ${errorPercent}% exceeds 0.5%.`
    );
    return false;
  }

  pass(
    `${expectedUrl}: sheet aspect matches ${sheet.columns}x${sheet.rows} frames at `
    + `${sheet.frameAspectRatio} (${errorPercent}% error).`
  );
  return true;
}

function resolveSpriteFile(imageUrl, memberId) {
  const expectedPathname = `/assets/v2/member-sprites/${memberId}.png`;
  let assetUrl;

  try {
    assetUrl = new URL(imageUrl);
  } catch {
    fail(
      `member ${memberId} spriteSheet.imageUrl must be resolved against import.meta.url; `
      + `document-relative value ${imageUrl ?? '(missing)'} is not allowed.`
    );
    return null;
  }

  if (!['file:', 'http:', 'https:'].includes(assetUrl.protocol)) {
    fail(`member ${memberId} spriteSheet.imageUrl uses unsupported protocol ${assetUrl.protocol}.`);
    return null;
  }
  if (!assetUrl.pathname.endsWith(expectedPathname)) {
    fail(
      `member ${memberId} spriteSheet.imageUrl pathname must end with ${expectedPathname}; `
      + `received ${assetUrl.pathname}.`
    );
    return null;
  }

  const filePath = assetUrl.protocol === 'file:'
    ? fileURLToPath(assetUrl)
    : resolve(projectRoot, `.${expectedPathname}`);
  const relativePath = relative(projectRoot, filePath);
  if (relativePath === '..' || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    fail(`member ${memberId} sprite file resolves outside the project root.`);
    return null;
  }
  return Object.freeze({ filePath, expectedPathname });
}

function validatePng(entry) {
  const memberId = entry.memberId;
  const imageUrl = entry?.spriteSheet?.imageUrl;
  const resolvedAsset = resolveSpriteFile(imageUrl, memberId);
  if (!resolvedAsset) return;
  const { filePath, expectedPathname } = resolvedAsset;
  const expectedUrl = `.${expectedPathname}`;

  let header;
  try {
    header = readPngHeader(filePath);
  } catch (error) {
    const detail = error?.code === 'ENOENT' ? 'file is missing' : error.message;
    fail(`${expectedUrl}: ${detail}.`);
    return;
  }

  const colorName = COLOR_TYPE_NAMES[header.colorType] ?? 'unknown';
  const summary = `${header.width}x${header.height}, ${header.bitDepth}-bit ${colorName} (type ${header.colorType})`;

  if (header.width <= 0 || header.height <= 0) {
    fail(`${expectedUrl}: invalid IHDR dimensions ${header.width}x${header.height}.`);
  }
  const aspectValid = header.width > 0
    && header.height > 0
    && validateSheetAspect(entry.spriteSheet, header, expectedUrl);
  const backgroundValid = validateBackgroundMode(entry.spriteSheet, header, expectedUrl);
  if (header.compression !== 0 || header.filter !== 0 || ![0, 1].includes(header.interlace)) {
    fail(`${expectedUrl}: unsupported IHDR method values (compression ${header.compression}, filter ${header.filter}, interlace ${header.interlace}).`);
  }

  if (
    header.width > 0
    && header.height > 0
    && aspectValid
    && backgroundValid
    && header.compression === 0
    && header.filter === 0
    && [0, 1].includes(header.interlace)
  ) {
    pass(`${expectedUrl}: valid ${summary}.`);
  }
}

validateUniqueOrderedList('MEMBER_VISUAL_PILOT_IDS', MEMBER_VISUAL_PILOT_IDS, EXPECTED_MEMBER_IDS);
validateUniqueOrderedList('MEMBER_VISUAL_REACTIONS', MEMBER_VISUAL_REACTIONS, EXPECTED_REACTIONS);

let manifest;
try {
  manifest = createMemberVisualPilotManifest(makePilotMembers());
  pass('member visual pilot manifest can be created from the three canonical IDs.');
} catch (error) {
  fail(`member visual pilot manifest could not be created: ${error.message}`);
}

if (manifest) {
  const rosterIds = manifest.roster?.map((entry) => entry.memberId);
  if (sameArray(rosterIds, EXPECTED_MEMBER_IDS)) {
    pass(`manifest roster contains the expected three members: ${rosterIds.join(', ')}.`);
  } else {
    fail(`manifest roster must contain IDs ${EXPECTED_MEMBER_IDS.join(', ')} in order; received ${rosterIds?.join?.(', ') ?? '(missing)'}.`);
  }

  const byIdKeys = Object.keys(manifest.byId ?? {});
  if (!sameArray(byIdKeys, EXPECTED_MEMBER_IDS)) {
    fail(`manifest.byId keys must be ${EXPECTED_MEMBER_IDS.join(', ')}; received ${byIdKeys.join(', ') || '(missing)'}.`);
  }

  for (const memberId of EXPECTED_MEMBER_IDS) {
    const entry = manifest.byId?.[memberId];
    if (!entry) {
      fail(`manifest.byId is missing member ${memberId}.`);
      continue;
    }
    validateFrameMap(entry);
    validatePng(entry);
  }
}

console.log(`\nV2 art asset QA: ${passes.length} passed, ${failures.length} failed.`);
if (failures.length > 0) {
  process.exitCode = 1;
}
