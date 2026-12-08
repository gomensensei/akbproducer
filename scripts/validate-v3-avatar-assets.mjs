#!/usr/bin/env node

import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TURNAROUND_URL = new URL(
  '../assets/v3/avatars/1/reference/member-1-turnaround-alpha-v1.png',
  import.meta.url
);

const failures = [];
const passes = [];

function check(condition, successMessage, failureMessage = successMessage) {
  if (condition) {
    passes.push(successMessage);
    console.log(`[PASS] ${successMessage}`);
  } else {
    failures.push(failureMessage);
    console.error(`[FAIL] ${failureMessage}`);
  }
}

function paeth(a, b, c) {
  const estimate = a + b - c;
  const distanceA = Math.abs(estimate - a);
  const distanceB = Math.abs(estimate - b);
  const distanceC = Math.abs(estimate - c);
  if (distanceA <= distanceB && distanceA <= distanceC) return a;
  if (distanceB <= distanceC) return b;
  return c;
}

export function decodePngAlpha(buffer) {
  const signature = buffer.subarray(0, 8).toString('hex');
  if (signature !== '89504e470d0a1a0a') throw new Error('Not a PNG file.');

  let offset = 8;
  let ihdr = null;
  const idat = [];

  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset += length + 12;
    if (type === 'IHDR') {
      ihdr = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data[8],
        colorType: data[9],
        compression: data[10],
        filter: data[11],
        interlace: data[12],
      };
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (!ihdr || idat.length === 0) throw new Error('PNG is missing IHDR or IDAT.');
  if (ihdr.bitDepth !== 8 || ![4, 6].includes(ihdr.colorType) || ihdr.interlace !== 0) {
    throw new Error(`Unsupported PNG format: bitDepth=${ihdr.bitDepth}, colorType=${ihdr.colorType}, interlace=${ihdr.interlace}.`);
  }

  const bytesPerPixel = ihdr.colorType === 6 ? 4 : 2;
  const alphaOffset = ihdr.colorType === 6 ? 3 : 1;
  const stride = ihdr.width * bytesPerPixel;
  const inflated = inflateSync(Buffer.concat(idat));
  const rows = [];
  let sourceOffset = 0;
  let previous = Buffer.alloc(stride);

  for (let y = 0; y < ihdr.height; y += 1) {
    const filterType = inflated[sourceOffset];
    sourceOffset += 1;
    const encoded = inflated.subarray(sourceOffset, sourceOffset + stride);
    sourceOffset += stride;
    const row = Buffer.allocUnsafe(stride);

    for (let x = 0; x < stride; x += 1) {
      const left = x >= bytesPerPixel ? row[x - bytesPerPixel] : 0;
      const above = previous[x] ?? 0;
      const upperLeft = x >= bytesPerPixel ? previous[x - bytesPerPixel] : 0;
      let predictor = 0;
      if (filterType === 1) predictor = left;
      else if (filterType === 2) predictor = above;
      else if (filterType === 3) predictor = Math.floor((left + above) / 2);
      else if (filterType === 4) predictor = paeth(left, above, upperLeft);
      else if (filterType !== 0) throw new Error(`Unsupported PNG filter ${filterType}.`);
      row[x] = (encoded[x] + predictor) & 0xff;
    }

    rows.push(row);
    previous = row;
  }

  const alphaAt = (x, y) => rows[y][(x * bytesPerPixel) + alphaOffset];
  let transparent = 0;
  let partial = 0;
  let opaque = 0;
  let alphaSum = 0;
  let alphaMaximum = 0;
  let nonTransparent = 0;
  for (let y = 0; y < ihdr.height; y += 1) {
    for (let x = 0; x < ihdr.width; x += 1) {
      const alpha = alphaAt(x, y);
      if (alpha === 0) transparent += 1;
      else {
        nonTransparent += 1;
        alphaSum += alpha;
        alphaMaximum = Math.max(alphaMaximum, alpha);
        if (alpha === 255) opaque += 1;
        else partial += 1;
      }
    }
  }

  const total = ihdr.width * ihdr.height;
  return {
    ...ihdr,
    alphaAt,
    corners: [
      alphaAt(0, 0),
      alphaAt(ihdr.width - 1, 0),
      alphaAt(0, ihdr.height - 1),
      alphaAt(ihdr.width - 1, ihdr.height - 1),
    ],
    ratios: {
      transparent: transparent / total,
      partial: partial / total,
      opaque: opaque / total,
      averageNonTransparent: nonTransparent > 0 ? alphaSum / nonTransparent : 0,
      maximum: alphaMaximum,
    },
  };
}

async function main() {
  const filePath = fileURLToPath(TURNAROUND_URL);
  const buffer = await readFile(filePath);
  const image = decodePngAlpha(buffer);

  check(image.width === 1536 && image.height === 1024, 'Turnaround uses the expected 1536×1024 canvas.');
  check(image.bitDepth === 8 && image.colorType === 6, 'Turnaround is an 8-bit RGBA PNG.');
  check(image.compression === 0 && image.filter === 0 && image.interlace === 0, 'Turnaround uses standard non-interlaced PNG encoding.');
  check(image.corners.every((alpha) => alpha === 0), 'All four turnaround corners have alpha 0.');
  check(image.ratios.transparent >= 0.35, 'At least 35% of the turnaround canvas is fully transparent.');
  check(
    image.ratios.maximum >= 250 && image.ratios.averageNonTransparent >= 230,
    'Turnaround reference has visually solid non-transparent character pixels.'
  );
  check(
    image.ratios.partial > 0 && image.ratios.partial < 0.65,
    'Partial-alpha reference content remains below 65% of the canvas.'
  );
  check(
    image.ratios.opaque === 0,
    'Reference is correctly classified as non-production because it has no alpha-255 pixels.'
  );

  console.log(`[INFO] alpha ratios ${JSON.stringify(image.ratios)}`);
  console.log('[INFO] productionLayerReady=false for this turnaround reference; validate the separate raster pilot independently.');
  console.log(`V3 avatar reference QA: ${passes.length} passed, ${failures.length} failed.`);
  if (failures.length > 0) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    console.error(`[FAIL] ${error.stack || error.message}`);
    process.exitCode = 1;
  });
}
