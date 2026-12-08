#!/usr/bin/env node

import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  throw new Error('sharp is required. Run with NODE_PATH pointing at the bundled workspace node_modules directory.');
}

const ROOT = path.resolve('assets/v3/avatars/1/production/modular');
const SOURCE_ROOT = path.join(ROOT, 'source-sheets');
const OUTPUT_ROOT = path.join(ROOT, 'v1');
const MANUAL_ROOT = path.join(ROOT, 'manual');
const CANVAS = Object.freeze({ width: 384, height: 768 });
const TRAINING_PANTS_MANUAL = path.join(MANUAL_ROOT, 'training-pants-full-v2.png');
const HAIR_FRONT_MANUAL = path.join(MANUAL_ROOT, 'hairFront-clean-v2.png');

const BASE_SHEET = path.join(SOURCE_ROOT, 'member-1-base-parts-sheet-v1-alpha.png');
const FACE_SHEET = path.join(SOURCE_ROOT, 'member-1-face-reactions-sheet-v1-alpha.png');
const OUTFIT_SHEETS = Object.freeze({
  handshake_tv: path.join(SOURCE_ROOT, 'member-1-outfit-handshake_tv-sheet-v1-alpha.png'),
  training: path.join(SOURCE_ROOT, 'member-1-outfit-training-sheet-v1-alpha.png'),
  concert_music: path.join(SOURCE_ROOT, 'member-1-outfit-concert_music-sheet-v1-alpha.png'),
  theater: path.join(SOURCE_ROOT, 'member-1-outfit-theater-sheet-v1-alpha.png'),
  mv_other: path.join(SOURCE_ROOT, 'member-1-outfit-mv_other-sheet-v1-alpha.png'),
});

const BASE_PARTS = Object.freeze([
  ['hairBack', 0, box(53, 31, 278, 326)],
  ['head', 1, box(91, 67, 202, 218), {
    eraseRegions: [box(0, 256, 384, 512)],
  }],
  ['hairFront', 2, box(84, 35, 216, 205)],
  ['torso', 3, box(126, 252, 132, 292), {
    forceEmpty: true,
    underlayPaths: [{
      d: 'M174 246H210V272C210 282 220 288 236 294C248 299 256 312 258 330C252 344 246 352 238 356H146C138 352 132 344 126 330C128 312 136 299 148 294C164 288 174 282 174 272Z',
      fill: '#fbd5b1',
    }],
  }],
  ['upperArmL', 9, box(55, 300, 84, 190), {
    sourceTrimBottomRatio: 0.18,
    eraseRegions: [box(0, 414, 384, 354)],
  }],
  ['lowerArmL', 9, box(55, 300, 84, 190), {
    sourceTrimBottomRatio: 0.18,
    eraseRegions: [box(0, 0, 384, 390), box(0, 462, 384, 306)],
  }],
  ['handL', 10, box(56, 438, 50, 78)],
  ['upperArmR', 9, box(245, 300, 84, 190), {
    sourceTrimBottomRatio: 0.18,
    eraseRegions: [box(0, 414, 384, 354)],
    flipX: true,
  }],
  ['lowerArmR', 9, box(245, 300, 84, 190), {
    sourceTrimBottomRatio: 0.18,
    eraseRegions: [box(0, 0, 384, 390), box(0, 462, 384, 306)],
    flipX: true,
  }],
  ['handR', 10, box(278, 438, 50, 78), { flipX: true }],
  ['upperLegL', 15, box(112, 522, 82, 195), {
    forceEmpty: true,
    underlayPaths: [{
      d: 'M126 520C127 552 128 584 129 616C130 650 132 682 134 708H172C174 682 176 650 177 616C178 584 179 552 180 520Z',
      fill: '#fbd5b1',
      stroke: '#5a4638',
      strokeWidth: 2,
    }],
    eraseRegions: [box(0, 0, 384, 522), box(0, 632, 384, 136)],
  }],
  ['lowerLegL', 15, box(112, 522, 82, 195), {
    forceEmpty: true,
    underlayPaths: [{
      d: 'M126 520C127 552 128 584 129 616C130 650 132 682 134 708H172C174 682 176 650 177 616C178 584 179 552 180 520Z',
      fill: '#fbd5b1',
      stroke: '#5a4638',
      strokeWidth: 2,
    }],
    eraseRegions: [box(0, 0, 384, 610)],
  }],
  ['footL', 16, box(103, 674, 91, 84)],
  ['upperLegR', 18, box(190, 522, 82, 195), {
    forceEmpty: true,
    underlayPaths: [{
      d: 'M204 520C205 552 206 584 207 616C208 650 210 682 212 708H250C252 682 254 650 255 616C256 584 257 552 258 520Z',
      fill: '#fbd5b1',
      stroke: '#5a4638',
      strokeWidth: 2,
    }],
    eraseRegions: [box(0, 0, 384, 522), box(0, 632, 384, 136)],
  }],
  ['lowerLegR', 18, box(190, 522, 82, 195), {
    forceEmpty: true,
    underlayPaths: [{
      d: 'M204 520C205 552 206 584 207 616C208 650 210 682 212 708H250C252 682 254 650 255 616C256 584 257 552 258 520Z',
      fill: '#fbd5b1',
      stroke: '#5a4638',
      strokeWidth: 2,
    }],
    eraseRegions: [box(0, 0, 384, 610)],
  }],
  ['footR', 19, box(190, 674, 91, 84)],
]);

const FACE_PARTS = Object.freeze([
  ['eyes', box(136, 143, 112, 40)],
  ['brows', box(142, 121, 100, 28)],
  ['nose', box(180, 181, 24, 22)],
  ['mouth', box(162, 207, 60, 30)],
]);
const REACTIONS = Object.freeze(['neutral', 'pleased', 'worried']);
const FACE_OVERRIDES = Object.freeze({
  neutral: { eyes: { sourceTrimTopRatio: 0.35 } },
  pleased: { eyes: { sourceTrimTopRatio: 0, target: box(130, 139, 124, 50) } },
  worried: { eyes: { sourceTrimTopRatio: 0.35 } },
});

const OUTFIT_PARTS = Object.freeze([
  ['outfitTorso', 0, box(92, 265, 200, 225)],
  ['outfitUpperArmL', 1, box(88, 286, 66, 109)],
  ['outfitLowerArmL', 2, box(61, 371, 66, 121)],
  ['outfitUpperArmR', 3, box(230, 286, 66, 109)],
  ['outfitLowerArmR', 4, box(257, 371, 66, 121)],
  ['outfitUpperLegL', 5, box(103, 426, 100, 174)],
  ['outfitLowerLegL', 6, box(112, 552, 87, 143)],
  ['outfitUpperLegR', 7, box(181, 426, 100, 174)],
  ['outfitLowerLegR', 8, box(185, 552, 87, 143)],
  ['outfitFootL', 9, box(101, 662, 96, 96)],
  ['outfitFootR', 10, box(187, 662, 96, 96)],
  ['outfitAccessory', 11, box(249, 36, 82, 102)],
]);

const OUTFIT_OVERRIDES = Object.freeze({
  handshake_tv: {
    outfitUpperArmL: { forceEmpty: true },
    outfitLowerArmL: { forceEmpty: true },
    outfitUpperArmR: { forceEmpty: true },
    outfitLowerArmR: { forceEmpty: true },
    outfitUpperLegL: { sourceCellIndex: 5, target: box(90, 418, 204, 180) },
    outfitUpperLegR: { forceEmpty: true },
    outfitLowerLegL: { forceEmpty: true },
    outfitLowerLegR: { forceEmpty: true },
  },
  training: {
    outfitUpperArmL: { forceEmpty: true },
    outfitLowerArmL: { forceEmpty: true },
    outfitUpperArmR: { forceEmpty: true },
    outfitLowerArmR: { forceEmpty: true },
    outfitUpperLegL: { sourceAssetPath: TRAINING_PANTS_MANUAL, target: box(101, 410, 182, 292) },
    outfitUpperLegR: { forceEmpty: true },
    outfitLowerLegL: { forceEmpty: true },
    outfitLowerLegR: { forceEmpty: true },
  },
  concert_music: {
    outfitTorso: { sourceCellIndex: 0, target: box(82, 253, 220, 330) },
    outfitUpperArmL: { forceEmpty: true },
    outfitLowerArmL: { forceEmpty: true },
    outfitUpperArmR: { forceEmpty: true },
    outfitLowerArmR: { forceEmpty: true },
    outfitUpperLegL: { forceEmpty: true },
    outfitUpperLegR: { forceEmpty: true },
    outfitLowerLegL: { forceEmpty: true },
    outfitLowerLegR: { forceEmpty: true },
    outfitFootL: { sourceCellIndex: 9, target: box(109, 570, 82, 188) },
    outfitFootR: { sourceCellIndex: 10, target: box(193, 570, 82, 188) },
  },
  theater: {
    outfitUpperArmL: { sourceCellIndex: 1, target: box(70, 294, 80, 206) },
    outfitLowerArmL: { forceEmpty: true },
    outfitUpperArmR: { sourceCellIndex: 3, target: box(234, 294, 80, 206) },
    outfitLowerArmR: { forceEmpty: true },
    outfitUpperLegL: { sourceCellIndex: 5, target: box(90, 420, 204, 172) },
    outfitUpperLegR: { forceEmpty: true },
    outfitLowerLegL: { sourceCellIndex: 6, target: box(105, 535, 90, 175) },
    outfitLowerLegR: { sourceCellIndex: 8, target: box(189, 535, 90, 175) },
    outfitFootL: { sourceCellIndex: 10, target: box(101, 662, 96, 96) },
    outfitFootR: { sourceCellIndex: 9, target: box(187, 662, 96, 96) },
  },
  mv_other: {
    outfitTorso: { sourceCellIndex: 0, target: box(96, 287, 196, 148), stretch: true },
    outfitUpperArmL: { sourceCellIndex: 1, target: box(104, 300, 48, 90) },
    outfitLowerArmL: { forceEmpty: true },
    outfitUpperArmR: { sourceCellIndex: 3, target: box(232, 300, 48, 90) },
    outfitLowerArmR: { forceEmpty: true },
    outfitUpperLegL: {
      sourceCellIndex: 5,
      target: box(90, 410, 204, 190),
      rowShift: { fromY: 410, toY: 600, fromX: -32, toX: 0 },
    },
    outfitUpperLegR: { forceEmpty: true },
    outfitLowerLegL: { forceEmpty: true },
    outfitLowerLegR: { forceEmpty: true },
    outfitFootL: { sourceCellIndex: 9, target: box(101, 662, 96, 96), rowShift: { fromY: 662, toY: 758, fromX: -10, toX: 0 } },
    outfitFootR: { sourceCellIndex: 9, target: box(187, 662, 96, 96), flipX: true, rowShift: { fromY: 662, toY: 758, fromX: 10, toX: 0 } },
  },
});

const built = [];
const COMPONENT_CACHE = new Map();

await mkdir(OUTPUT_ROOT, { recursive: true });

for (const [partId, cellIndex, target, options = {}] of BASE_PARTS) {
  const usesRegisteredManual = partId === 'hairFront';
  built.push(await buildRegisteredLayer({
    sheetPath: usesRegisteredManual ? HAIR_FRONT_MANUAL : BASE_SHEET,
    columns: usesRegisteredManual ? 1 : 4,
    rows: usesRegisteredManual ? 1 : 5,
    cellIndex: usesRegisteredManual ? 0 : cellIndex,
    target,
    outputDir: path.join(OUTPUT_ROOT, 'base'),
    outputName: partId,
    kind: 'base',
    sourceMode: usesRegisteredManual ? 'registered' : 'component',
    ...options,
  }));
}

for (let reactionIndex = 0; reactionIndex < REACTIONS.length; reactionIndex += 1) {
  const reaction = REACTIONS[reactionIndex];
  for (let partIndex = 0; partIndex < FACE_PARTS.length; partIndex += 1) {
    const [partId, target] = FACE_PARTS[partIndex];
    const override = FACE_OVERRIDES[reaction]?.[partId] ?? {};
    built.push(await buildRegisteredLayer({
      sheetPath: FACE_SHEET,
      columns: 4,
      rows: 3,
      cellIndex: (reactionIndex * 4) + partIndex,
      target: override.target ?? target,
      outputDir: path.join(OUTPUT_ROOT, 'face', reaction),
      outputName: partId,
      kind: 'face',
      reaction,
      sourceTrimTopRatio: override.sourceTrimTopRatio ?? 0,
      sourceTrimBottomRatio: override.sourceTrimBottomRatio ?? 0,
      solidFill: override.solidFill ?? null,
    }));
  }
}

for (const [outfit, sheetPath] of Object.entries(OUTFIT_SHEETS)) {
  for (const [partId, cellIndex, target] of OUTFIT_PARTS) {
    const override = OUTFIT_OVERRIDES[outfit]?.[partId] ?? {};
    const sourceAssetPath = override.sourceAssetPath ?? sheetPath;
    const usesManualSource = Boolean(override.sourceAssetPath);
    built.push(await buildRegisteredLayer({
      sheetPath: sourceAssetPath,
      columns: usesManualSource ? 1 : 4,
      rows: usesManualSource ? 1 : 3,
      cellIndex: usesManualSource ? 0 : (override.sourceCellIndex ?? cellIndex),
      target: override.target ?? target,
      outputDir: path.join(OUTPUT_ROOT, 'outfits', outfit),
      outputName: partId,
      kind: partId === 'outfitAccessory' ? 'accessory' : 'outfit',
      outfit,
      forceEmpty: override.forceEmpty === true,
      sourceMode: usesManualSource ? 'cell' : 'component',
      sourceTrimTopRatio: override.sourceTrimTopRatio ?? 0,
      sourceTrimBottomRatio: override.sourceTrimBottomRatio ?? 0,
      solidFill: override.solidFill ?? null,
      underlayShapes: override.underlayShapes ?? [],
      underlayPaths: override.underlayPaths ?? [],
      eraseRegions: override.eraseRegions ?? [],
      alphaFadeOut: override.alphaFadeOut ?? null,
      alphaClipPath: override.alphaClipPath ?? null,
      flipX: override.flipX === true,
      rowShift: override.rowShift ?? null,
      stretch: override.stretch === true,
    }));
  }
}

await registerWristSeams();

const manifest = {
  version: '1.3.1',
  memberId: '1',
  canvas: [CANVAS.width, CANVAS.height],
  sources: {
    base: relative(BASE_SHEET),
    face: relative(FACE_SHEET),
    outfits: Object.fromEntries(Object.entries(OUTFIT_SHEETS).map(([key, value]) => [key, relative(value)])),
    manual: {
      hairFront: relative(HAIR_FRONT_MANUAL),
      trainingPants: relative(TRAINING_PANTS_MANUAL),
    },
  },
  counts: {
    registeredLayers: built.length,
    baseBodyAndHair: BASE_PARTS.length,
    faceChannels: REACTIONS.length * FACE_PARTS.length,
    outfitAndAccessoryLayers: Object.keys(OUTFIT_SHEETS).length * OUTFIT_PARTS.length,
    png: built.length,
    webp: built.length,
  },
  layers: built,
};

await writeFile(path.join(OUTPUT_ROOT, 'build-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(manifest.counts, null, 2));
console.log(`V3 modular assets built at ${OUTPUT_ROOT}`);

async function buildRegisteredLayer({
  sheetPath,
  columns,
  rows,
  cellIndex,
  target,
  outputDir,
  outputName,
  kind,
  reaction = null,
  outfit = null,
  sourceTrimTopRatio = 0,
  sourceTrimBottomRatio = 0,
  solidFill = null,
  underlayShapes = [],
  underlayPaths = [],
  eraseRegions = [],
  alphaFadeOut = null,
  alphaClipPath = null,
  flipX = false,
  rowShift = null,
  stretch = false,
  forceEmpty = false,
  sourceMode = 'cell',
}) {
  const sheet = sharp(sheetPath).ensureAlpha();
  const metadata = await sheet.metadata();
  const cell = gridCell(metadata.width, metadata.height, columns, rows, cellIndex);
  let sourceImage = null;
  let alphaBounds = null;
  if (!forceEmpty && sourceMode === 'registered') {
    const registeredBuffer = await sheet.clone().png().toBuffer();
    sourceImage = sharp(registeredBuffer).ensureAlpha();
  } else if (!forceEmpty && sourceMode === 'component') {
    const component = await componentNearestCell(sheetPath, metadata, columns, rows, cellIndex);
    if (component) {
      const componentBuffer = await sheet.clone().extract(component.bounds).png().toBuffer();
      sourceImage = sharp(componentBuffer).ensureAlpha();
      alphaBounds = { left: 0, top: 0, width: component.bounds.width, height: component.bounds.height };
    }
  } else if (!forceEmpty) {
    const cellBuffer = await sheet.clone().extract(cell).png().toBuffer();
    sourceImage = sharp(cellBuffer).ensureAlpha();
    alphaBounds = await findAlphaBounds(sourceImage);
  }
  const outputPng = path.join(outputDir, `${outputName}.png`);
  const outputWebp = path.join(outputDir, `${outputName}.webp`);
  await mkdir(outputDir, { recursive: true });

  let layer = sharp({ create: { ...CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  const compositeInputs = [];
  let sourceBounds = null;
  let placed = null;

  if (underlayShapes.length > 0 || underlayPaths.length > 0) {
    const shapeMarkup = underlayShapes.map((shape) => (
      `<rect x="${shape.left}" y="${shape.top}" width="${shape.width}" height="${shape.height}" rx="${Math.min(shape.width, shape.height) / 3}" fill="#fbd5b1"/>`
    )).join('') + underlayPaths.map((shape) => (
      `<path d="${shape.d}" fill="${shape.fill ?? '#fbd5b1'}" stroke="${shape.stroke ?? 'none'}" stroke-width="${shape.strokeWidth ?? 0}" stroke-linejoin="round"/>`
    )).join('');
    const underlay = Buffer.from(`<svg width="${CANVAS.width}" height="${CANVAS.height}" xmlns="http://www.w3.org/2000/svg">${shapeMarkup}</svg>`);
    compositeInputs.push({ input: underlay, left: 0, top: 0 });
  }

  if (sourceMode === 'registered' && sourceImage) {
    const registeredBuffer = await sourceImage.clone().png().toBuffer();
    const registeredMetadata = await sourceImage.metadata();
    if (registeredMetadata.width !== CANVAS.width || registeredMetadata.height !== CANVAS.height) {
      throw new Error(`${outputName} registered source must match ${CANVAS.width}x${CANVAS.height}.`);
    }
    sourceBounds = { left: 0, top: 0, width: CANVAS.width, height: CANVAS.height };
    placed = { ...sourceBounds };
    compositeInputs.push({ input: registeredBuffer, left: 0, top: 0 });
  } else if (alphaBounds) {
    sourceBounds = { ...alphaBounds };
    if (sourceTrimTopRatio > 0 || sourceTrimBottomRatio > 0) {
      const originalHeight = sourceBounds.height;
      const trimTop = Math.floor(originalHeight * sourceTrimTopRatio);
      const trimBottom = Math.floor(originalHeight * sourceTrimBottomRatio);
      sourceBounds.top += trimTop;
      sourceBounds.height -= trimTop + trimBottom;
      if (sourceBounds.height < 1) throw new Error(`${outputName} source crop removed the whole part.`);
    }
    const croppedBuffer = await sourceImage.clone().extract(sourceBounds).png().toBuffer();
    let trimmed = sharp(croppedBuffer).ensureAlpha();
    const trimmedAlphaBounds = await findAlphaBounds(trimmed);
    if (!trimmedAlphaBounds) throw new Error(`${outputName} source crop removed all visible pixels.`);
    trimmed = sharp(await trimmed.extract(trimmedAlphaBounds).png().toBuffer()).ensureAlpha();
    if (flipX) trimmed = sharp(await trimmed.flop().png().toBuffer()).ensureAlpha();
    if (solidFill) trimmed = sharp(await fillVisiblePixels(trimmed, solidFill)).ensureAlpha();
    const resized = await trimmed
      .resize({
        width: target.width,
        height: target.height,
        fit: stretch ? 'fill' : 'contain',
        withoutEnlargement: false,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer({ resolveWithObject: true });
    const left = target.left + Math.floor((target.width - resized.info.width) / 2);
    const top = target.top + Math.floor((target.height - resized.info.height) / 2);
    placed = { left, top, width: resized.info.width, height: resized.info.height };
    compositeInputs.push({ input: resized.data, left, top });
  }

  if (compositeInputs.length > 0) layer = layer.composite(compositeInputs);

  let layerBuffer = await layer.png().toBuffer();
  if (rowShift) layerBuffer = await shiftRows(layerBuffer, rowShift);
  if (alphaClipPath) {
    const clipMask = Buffer.from(`<svg width="${CANVAS.width}" height="${CANVAS.height}" xmlns="http://www.w3.org/2000/svg"><path d="${alphaClipPath}" fill="#fff"/></svg>`);
    layerBuffer = await sharp(layerBuffer).composite([{ input: clipMask, blend: 'dest-in' }]).png().toBuffer();
  }
  const registered = await normalizeTransparentPixels(layerBuffer, eraseRegions, alphaFadeOut);
  await sharp(registered).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(outputPng);
  await sharp(registered).webp({ lossless: true, quality: 100, alphaQuality: 100 }).toFile(outputWebp);
  const alpha = await alphaStats(sharp(outputPng));
  if (!alpha.corners.every((value) => value === 0)) {
    throw new Error(`${outputPng} failed transparent-corner validation.`);
  }

  return {
    kind,
    partId: outputName,
    reaction,
    outfit,
    source: { sheet: relative(sheetPath), cellIndex, grid: [columns, rows], bounds: sourceBounds },
    target,
    placed,
    processing: {
      forceEmpty,
      sourceTrimTopRatio,
      sourceTrimBottomRatio,
      solidFill,
      underlayShapes,
      underlayPaths,
      eraseRegions,
      alphaFadeOut,
      alphaClipPath,
      flipX,
      rowShift,
      stretch,
    },
    empty: alpha.nonTransparent === 0,
    png: relative(outputPng),
    webp: relative(outputWebp),
    alpha,
  };
}

// Resample the outline into the palm's measured width instead of clipping it.
// Both parts retain real overlapping pixels and the same tangent at the wrist.
async function registerWristSeams() {
  const armPath = path.join(OUTPUT_ROOT, 'base/lowerArmL.png');
  const handPath = path.join(OUTPUT_ROOT, 'base/handL.png');
  const arm = await sharp(armPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const hand = await sharp(handPath).ensureAlpha().raw().toBuffer();
  const output = Buffer.from(arm.data);
  const stride = CANVAS.width * 4;
  const span = (data, y) => {
    let left = CANVAS.width, right = -1;
    for (let x = 0; x < CANVAS.width; x++) {
      if (data[y * stride + x * 4 + 3] > 20) { left = Math.min(left, x); right = x; }
    }
    return [left, right];
  };
  const start = span(arm.data, 414);
  const end = span(hand, 450);
  for (let y = 414; y < 462; y++) {
    output.fill(0, y * stride, (y + 1) * stride);
    if (y >= 450) {
      hand.copy(output, y * stride, y * stride, (y + 1) * stride);
      continue;
    }
    const t = (y - 414) / 36;
      const left = start[0] + (end[0] - start[0]) * t;
      const right = start[1] + (end[1] - start[1]) * t;
      const [a, b] = span(arm.data, y);
      // Sample fractional edges with premultiplied alpha; rounding the bounds
      // per row creates visible staircase teeth at the wrist taper.
      for (let x = Math.max(0, Math.floor(left) - 3); x <= Math.min(CANVAS.width - 1, Math.ceil(right) + 3); x++) {
        const sums = [0, 0, 0, 0];
        for (const sub of [-0.375, -0.125, 0.125, 0.375]) {
          const sourceX = a + (x + sub - left) * (b - a) / (right - left);
          const x0 = Math.floor(sourceX), fraction = sourceX - x0;
          for (const [sx, weight] of [[x0, 1 - fraction], [x0 + 1, fraction]]) {
            if (sx < 0 || sx >= CANVAS.width) continue;
            const offset = y * stride + sx * 4;
            const alpha = arm.data[offset + 3] / 255;
            sums[3] += alpha * weight / 4;
            for (let c = 0; c < 3; c++) sums[c] += arm.data[offset + c] * alpha * weight / 4;
          }
        }
        const offset = y * stride + x * 4;
        output[offset + 3] = Math.round(sums[3] * 255);
        if (sums[3]) for (let c = 0; c < 3; c++) output[offset + c] = Math.round(sums[c] / sums[3]);
      }
  }
  for (const [id, buffer] of [
    ['lowerArmL', await sharp(output, { raw: arm.info }).png().toBuffer()],
    ['lowerArmR', await sharp(output, { raw: arm.info }).flop().png().toBuffer()],
    ['handR', await sharp(hand, { raw: arm.info }).flop().png().toBuffer()],
  ]) {
    const destination = path.join(OUTPUT_ROOT, 'base', id);
    await sharp(buffer).png().toFile(`${destination}.png`);
    await sharp(buffer).webp({ lossless: true }).toFile(`${destination}.webp`);
    const entry = built.find(layer => layer.kind === 'base' && layer.partId === id);
    entry.alpha = await alphaStats(sharp(buffer));
    entry.processing.wristRegistration = { from: 414, join: 450, overlapEnd: 462, canonicalSide: 'left' };
  }
}

async function fillVisiblePixels(instance, color) {
  const { data, info } = await instance.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alphaIndex = info.channels - 1;
  for (let offset = 0; offset < data.length; offset += info.channels) {
    if (data[offset + alphaIndex] === 0) continue;
    data[offset] = color.r;
    data[offset + 1] = color.g;
    data[offset + 2] = color.b;
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

async function shiftRows(buffer, { fromY, toY, fromX, toX }) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const output = Buffer.alloc(data.length);
  const span = Math.max(1, toY - fromY);
  for (let y = 0; y < info.height; y += 1) {
    const progress = Math.max(0, Math.min(1, (y - fromY) / span));
    const shift = fromX + ((toX - fromX) * progress);
    for (let x = 0; x < info.width; x += 1) {
      const sourceX = x - shift;
      const x0 = Math.floor(sourceX), fraction = sourceX - x0;
      const targetOffset = (y * info.width + x) * info.channels;
      const sums = [0, 0, 0, 0];
      for (const [sx, weight] of [[x0, 1 - fraction], [x0 + 1, fraction]]) {
        if (sx < 0 || sx >= info.width) continue;
        const offset = (y * info.width + sx) * info.channels;
        const alpha = data[offset + 3] / 255;
        sums[3] += alpha * weight;
        for (let c = 0; c < 3; c++) sums[c] += data[offset + c] * alpha * weight;
      }
      output[targetOffset + 3] = Math.round(sums[3] * 255);
      if (sums[3]) for (let c = 0; c < 3; c++) output[targetOffset + c] = Math.round(sums[c] / sums[3]);
    }
  }
  return sharp(output, { raw: info }).png().toBuffer();
}

async function componentNearestCell(sheetPath, metadata, columns, rows, cellIndex) {
  let components = COMPONENT_CACHE.get(sheetPath);
  if (!components) {
    components = await findConnectedComponents(sharp(sheetPath).ensureAlpha());
    COMPONENT_CACHE.set(sheetPath, components);
  }
  const column = cellIndex % columns;
  const row = Math.floor(cellIndex / columns);
  const centerX = ((column + 0.5) * metadata.width) / columns;
  const centerY = ((row + 0.5) * metadata.height) / rows;
  const cellWidth = metadata.width / columns;
  const cellHeight = metadata.height / rows;
  return components
    .map((component) => {
      const dx = (component.centerX - centerX) / cellWidth;
      const dy = (component.centerY - centerY) / cellHeight;
      return { component, distance: Math.hypot(dx, dy) };
    })
    .filter(({ distance }) => distance < 0.9)
    .sort((a, b) => a.distance - b.distance || b.component.pixels - a.component.pixels)[0]?.component ?? null;
}

async function findConnectedComponents(instance) {
  const { data, info } = await instance.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alphaIndex = info.channels - 1;
  const pixelCount = info.width * info.height;
  const visited = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  const components = [];
  const isVisible = (index) => data[(index * info.channels) + alphaIndex] > 8;

  for (let start = 0; start < pixelCount; start += 1) {
    if (visited[start] || !isVisible(start)) continue;
    visited[start] = 1;
    let read = 0;
    let write = 1;
    queue[0] = start;
    let minX = info.width;
    let minY = info.height;
    let maxX = -1;
    let maxY = -1;
    let sumX = 0;
    let sumY = 0;

    while (read < write) {
      const index = queue[read++];
      const x = index % info.width;
      const y = Math.floor(index / info.width);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      sumX += x;
      sumY += y;
      const neighbours = [index - 1, index + 1, index - info.width, index + info.width];
      for (const neighbour of neighbours) {
        if (neighbour < 0 || neighbour >= pixelCount || visited[neighbour]) continue;
        const nx = neighbour % info.width;
        if (Math.abs(nx - x) > 1 || !isVisible(neighbour)) continue;
        visited[neighbour] = 1;
        queue[write++] = neighbour;
      }
    }

    if (write < 32) continue;
    components.push({
      bounds: { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
      centerX: sumX / write,
      centerY: sumY / write,
      pixels: write,
    });
  }
  return components;
}

async function findAlphaBounds(instance) {
  const { data, info } = await instance.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alphaIndex = info.channels - 1;
  let minX = info.width;
  let minY = info.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const alpha = data[((y * info.width) + x) * info.channels + alphaIndex];
      if (alpha <= 8) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

async function normalizeTransparentPixels(buffer, eraseRegions = [], alphaFadeOut = null) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const shouldErase = (x, y) => eraseRegions.some((region) => (
    x >= region.left && x < region.left + region.width
      && y >= region.top && y < region.top + region.height
  ));
  for (let offset = 0; offset < data.length; offset += info.channels) {
    const alphaOffset = offset + info.channels - 1;
    const pixelIndex = offset / info.channels;
    const x = pixelIndex % info.width;
    const y = Math.floor(pixelIndex / info.width);
    let alpha = data[alphaOffset];
    if (alphaFadeOut && y >= alphaFadeOut.from) {
      const span = Math.max(1, alphaFadeOut.to - alphaFadeOut.from);
      const factor = Math.max(0, Math.min(1, (alphaFadeOut.to - y) / span));
      alpha = Math.round(alpha * factor);
    }
    if (shouldErase(x, y) || alpha <= 2) {
      data[offset] = 0;
      data[offset + 1] = 0;
      data[offset + 2] = 0;
      data[alphaOffset] = 0;
    } else {
      data[alphaOffset] = alpha >= 253 ? 255 : alpha;
    }
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

async function alphaStats(instance) {
  const { data, info } = await instance.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alphaIndex = info.channels - 1;
  let transparent = 0;
  let opaque = 0;
  let nonTransparent = 0;
  for (let offset = alphaIndex; offset < data.length; offset += info.channels) {
    const alpha = data[offset];
    if (alpha === 0) transparent += 1;
    else nonTransparent += 1;
    if (alpha === 255) opaque += 1;
  }
  const corners = [
    data[alphaIndex],
    data[((info.width - 1) * info.channels) + alphaIndex],
    data[(((info.height - 1) * info.width) * info.channels) + alphaIndex],
    data[((((info.height * info.width) - 1) * info.channels) + alphaIndex)],
  ];
  return { width: info.width, height: info.height, corners, transparent, opaque, nonTransparent };
}

function gridCell(width, height, columns, rows, index) {
  const column = index % columns;
  const row = Math.floor(index / columns);
  const left = Math.round((column * width) / columns);
  const top = Math.round((row * height) / rows);
  const right = Math.round(((column + 1) * width) / columns);
  const bottom = Math.round(((row + 1) * height) / rows);
  return { left, top, width: right - left, height: bottom - top };
}

function box(left, top, width, height) {
  return Object.freeze({ left, top, width, height });
}

function relative(filePath) {
  return `./${path.relative(path.resolve('.'), filePath).replaceAll('\\', '/')}`;
}
