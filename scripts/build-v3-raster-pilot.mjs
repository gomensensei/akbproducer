import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  throw new Error('sharp is required. Run with NODE_PATH pointing at the bundled workspace node_modules directory.');
}

const OUTFITS = [
  'handshake_tv',
  'training',
  'concert_music',
  'theater',
  'mv_other',
];

const [inputPath, outputRoot, reaction = 'neutral', assetVersion = 'v1'] = process.argv.slice(2);
if (!inputPath || !outputRoot) {
  throw new Error('Usage: node scripts/build-v3-raster-pilot.mjs <sheet.png> <output-dir> [reaction]');
}

const source = sharp(inputPath, { failOn: 'error' });
const metadata = await source.metadata();
if (metadata.format !== 'png' || metadata.channels !== 4 || !metadata.width || !metadata.height) {
  throw new Error(`Source sheet must be an RGBA PNG; received ${metadata.format}, ${metadata.channels} channels, ${metadata.width}x${metadata.height}.`);
}

const sourceStats = await alphaStats(source);
if (!sourceStats.corners.every((value) => value === 0)) {
  throw new Error(`Source sheet is not true-alpha: corner alpha values are ${sourceStats.corners.join(', ')}.`);
}
if (sourceStats.transparentRatio < 0.25) {
  throw new Error(`Source sheet has too little transparent area (${sourceStats.transparentRatio.toFixed(4)}).`);
}

const mainComponents = (await findAlphaComponents(inputPath))
  .filter((component) => component.pixels >= 10_000)
  .sort((a, b) => a.minX - b.minX);
if (mainComponents.length !== OUTFITS.length) {
  throw new Error(`Expected five connected character components; received ${mainComponents.length}.`);
}
const outputs = [];

await fs.mkdir(outputRoot, { recursive: true });

for (let index = 0; index < OUTFITS.length; index += 1) {
  const component = mainComponents[index];
  const padding = 5;
  const left = Math.max(0, component.minX - padding);
  const top = Math.max(0, component.minY - padding);
  const right = Math.min(metadata.width, component.maxX + padding + 1);
  const bottom = Math.min(metadata.height, component.maxY + padding + 1);
  const width = right - left;
  const height = bottom - top;
  const outfitId = OUTFITS[index];
  const baseName = `member-1-${reaction}-${outfitId}-${assetVersion}`;
  const pngPath = path.join(outputRoot, `${baseName}.png`);
  const webpPath = path.join(outputRoot, `${baseName}.webp`);

  const prepared = sharp(inputPath)
    .extract({ left, top, width, height })
    .resize({
      width: 340,
      height: 700,
      fit: 'inside',
      withoutEnlargement: false,
    })
    .ensureAlpha();

  const { data: spriteData, info: spriteInfo } = await prepared.raw().toBuffer({ resolveWithObject: true });
  const canvasWidth = 384;
  const canvasHeight = 768;
  const canvasChannels = 4;
  const canvas = Buffer.alloc(canvasWidth * canvasHeight * canvasChannels);
  const offsetX = Math.floor((canvasWidth - spriteInfo.width) / 2);
  const offsetY = canvasHeight - 34 - spriteInfo.height;
  for (let y = 0; y < spriteInfo.height; y += 1) {
    const sourceStart = y * spriteInfo.width * spriteInfo.channels;
    const sourceEnd = sourceStart + (spriteInfo.width * spriteInfo.channels);
    const targetStart = (((offsetY + y) * canvasWidth) + offsetX) * canvasChannels;
    spriteData.copy(canvas, targetStart, sourceStart, sourceEnd);
  }
  normalizeAlpha(canvas, canvasChannels);

  const normalized = sharp(canvas, {
    raw: { width: canvasWidth, height: canvasHeight, channels: canvasChannels },
  });
  await normalized.clone().png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(pngPath);
  await normalized.clone().webp({ lossless: true, quality: 100, alphaQuality: 100 }).toFile(webpPath);

  const stats = await alphaStats(sharp(pngPath));
  if (!stats.corners.every((value) => value === 0) || stats.opaqueRatio <= 0) {
    throw new Error(`${baseName} failed alpha gate.`);
  }
  outputs.push({
    reaction,
    outfitId,
    pngPath,
    webpPath,
    width: canvasWidth,
    height: canvasHeight,
    sourceComponent: component,
    alpha: stats,
  });
}

const manifestPath = path.join(outputRoot, `member-1-${reaction}-raster-manifest-${assetVersion}.json`);
await fs.writeFile(manifestPath, `${JSON.stringify({
  version: '1.0.0',
  memberId: '1',
  reaction,
  sourceSheet: path.resolve(inputPath),
  registration: {
    canvas: [384, 768],
    pivot: [0.5, 0.94],
    fit: 'contain',
  },
  alphaPolicy: {
    corners: 0,
    normalizeOpaqueAtOrAbove: 250,
    clearAtOrBelow: 2,
  },
  sprites: outputs,
}, null, 2)}\n`, 'utf8');

console.log(JSON.stringify({
  source: { width: metadata.width, height: metadata.height, alpha: sourceStats },
  reaction,
  outputs: outputs.length,
  manifestPath,
}, null, 2));

function normalizeAlpha(buffer, channels) {
  const alphaIndex = channels - 1;
  for (let offset = alphaIndex; offset < buffer.length; offset += channels) {
    const alpha = buffer[offset];
    const pixelOffset = offset - alphaIndex;
    const r = buffer[pixelOffset];
    const g = buffer[pixelOffset + 1];
    const b = buffer[pixelOffset + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (alpha < 250 && min > 150 && max - min < 38) {
      buffer[offset] = 0;
      buffer[pixelOffset] = 0;
      buffer[pixelOffset + 1] = 0;
      buffer[pixelOffset + 2] = 0;
    } else if (alpha >= 250) buffer[offset] = 255;
    else if (alpha <= 2) buffer[offset] = 0;
  }
}

async function alphaStats(instance) {
  const { data, info } = await instance.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alphaIndex = info.channels - 1;
  let transparent = 0;
  let partial = 0;
  let opaque = 0;
  let maximum = 0;
  for (let offset = alphaIndex; offset < data.length; offset += info.channels) {
    const alpha = data[offset];
    maximum = Math.max(maximum, alpha);
    if (alpha === 0) transparent += 1;
    else if (alpha === 255) opaque += 1;
    else partial += 1;
  }
  const total = info.width * info.height;
  const cornerOffsets = [
    alphaIndex,
    ((info.width - 1) * info.channels) + alphaIndex,
    (((info.height - 1) * info.width) * info.channels) + alphaIndex,
    ((((info.height * info.width) - 1) * info.channels) + alphaIndex),
  ];
  return {
    corners: cornerOffsets.map((offset) => data[offset]),
    transparentRatio: transparent / total,
    partialRatio: partial / total,
    opaqueRatio: opaque / total,
    maximum,
  };
}

async function findAlphaComponents(filePath) {
  const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixelCount = info.width * info.height;
  const visited = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  const components = [];
  const alphaOffset = info.channels - 1;
  const alphaAt = (index) => data[(index * info.channels) + alphaOffset];

  for (let seed = 0; seed < pixelCount; seed += 1) {
    if (visited[seed] || alphaAt(seed) === 0) continue;
    let head = 0;
    let tail = 0;
    let minX = info.width;
    let minY = info.height;
    let maxX = -1;
    let maxY = -1;
    visited[seed] = 1;
    queue[tail++] = seed;
    while (head < tail) {
      const index = queue[head++];
      const x = index % info.width;
      const y = Math.floor(index / info.width);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      visit(index - 1, x > 0);
      visit(index + 1, x + 1 < info.width);
      visit(index - info.width, y > 0);
      visit(index + info.width, y + 1 < info.height);
    }
    components.push({
      pixels: tail,
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    });

    function visit(index, inBounds) {
      if (!inBounds || visited[index] || alphaAt(index) === 0) return;
      visited[index] = 1;
      queue[tail++] = index;
    }
  }
  return components.sort((a, b) => b.pixels - a.pixels);
}
