import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  throw new Error('sharp is required. Run with NODE_PATH pointing at the bundled workspace node_modules directory.');
}

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath) {
  throw new Error('Usage: node scripts/extract-v3-sheet-alpha.mjs <input.png> <output.png>');
}

const { data, info } = await sharp(inputPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height, channels } = info;
if (channels !== 3) throw new Error(`Expected RGB source data; received ${channels} channels.`);

const pixelCount = width * height;
const background = new Uint8Array(pixelCount);
const queue = new Int32Array(pixelCount);
let head = 0;
let tail = 0;

for (let x = 0; x < width; x += 1) {
  enqueue(x);
  enqueue(((height - 1) * width) + x);
}
for (let y = 1; y < height - 1; y += 1) {
  enqueue(y * width);
  enqueue((y * width) + width - 1);
}

while (head < tail) {
  const index = queue[head++];
  const x = index % width;
  const y = Math.floor(index / width);
  if (x > 0) enqueue(index - 1);
  if (x + 1 < width) enqueue(index + 1);
  if (y > 0) enqueue(index - width);
  if (y + 1 < height) enqueue(index + width);
}

// Remove light neutral checker remnants trapped just outside a dark
// antialiased contour. A pixel is discarded only when it falls outside the
// non-background core span on its row or column, so enclosed white clothing
// remains intact.
const rowMin = new Int32Array(height).fill(width);
const rowMax = new Int32Array(height).fill(-1);
const columnMin = new Int32Array(width).fill(height);
const columnMax = new Int32Array(width).fill(-1);
for (let index = 0; index < pixelCount; index += 1) {
  if (background[index] || !isCharacterCore(index)) continue;
  const x = index % width;
  const y = Math.floor(index / width);
  rowMin[y] = Math.min(rowMin[y], x);
  rowMax[y] = Math.max(rowMax[y], x);
  columnMin[x] = Math.min(columnMin[x], y);
  columnMax[x] = Math.max(columnMax[x], y);
}
for (let index = 0; index < pixelCount; index += 1) {
  if (background[index] || !isBackgroundCandidate(index)) continue;
  const x = index % width;
  const y = Math.floor(index / width);
  if (x < rowMin[y] || x > rowMax[y] || y < columnMin[x] || y > columnMax[x]) {
    background[index] = 1;
  }
}

const rgba = Buffer.alloc(pixelCount * 4);
let removed = 0;
for (let index = 0; index < pixelCount; index += 1) {
  const sourceOffset = index * 3;
  const targetOffset = index * 4;
  const isBackground = Boolean(background[index]);
  rgba[targetOffset] = isBackground ? 0 : data[sourceOffset];
  rgba[targetOffset + 1] = isBackground ? 0 : data[sourceOffset + 1];
  rgba[targetOffset + 2] = isBackground ? 0 : data[sourceOffset + 2];
  rgba[targetOffset + 3] = isBackground ? 0 : 255;
  if (background[index]) removed += 1;
}

// Feather only pixels immediately adjacent to the extracted exterior. This
// removes the checkerboard's antialiased fringe without touching enclosed
// white fabric, eyes or highlights.
for (let pass = 0; pass < 2; pass += 1) {
  const updates = [];
  for (let index = 0; index < pixelCount; index += 1) {
    if (background[index]) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    if (!hasBackgroundNeighbour(index, x, y)) continue;
    const offset = index * 3;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (min >= 185 && max - min <= 30) updates.push(index);
  }
  for (const index of updates) {
    background[index] = 1;
    const offset = index * 4;
    rgba[offset] = 0;
    rgba[offset + 1] = 0;
    rgba[offset + 2] = 0;
    rgba[offset + 3] = 0;
    removed += 1;
  }
}

await sharp(rgba, { raw: { width, height, channels: 4 } })
  .png({ compressionLevel: 9, adaptiveFiltering: true })
  .toFile(outputPath);

console.log(JSON.stringify({
  inputPath,
  outputPath,
  width,
  height,
  removedRatio: removed / pixelCount,
  cornerAlpha: [
    rgba[3],
    rgba[((width - 1) * 4) + 3],
    rgba[(((height - 1) * width) * 4) + 3],
    rgba[((pixelCount - 1) * 4) + 3],
  ],
}, null, 2));

function enqueue(index) {
  if (background[index] || !isBackgroundCandidate(index)) return;
  background[index] = 1;
  queue[tail++] = index;
}

function isBackgroundCandidate(index) {
  const offset = index * 3;
  const r = data[offset];
  const g = data[offset + 1];
  const b = data[offset + 2];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  // Generated checkerboards are neutral but their antialiased fringe can be
  // much darker than the square interiors. The character outline and hair
  // are chromatic/dark enough to stop this exterior-only flood.
  return min >= 118 && max - min <= 36;
}

function isCharacterCore(index) {
  const offset = index * 3;
  const r = data[offset];
  const g = data[offset + 1];
  const b = data[offset + 2];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return min < 118 || max - min > 36;
}

function hasBackgroundNeighbour(index, x, y) {
  return (x > 0 && background[index - 1])
    || (x + 1 < width && background[index + 1])
    || (y > 0 && background[index - width])
    || (y + 1 < height && background[index + width]);
}
