import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const [inputPath] = process.argv.slice(2);
if (!inputPath) throw new Error('Usage: node scripts/analyze-v3-alpha-components.mjs <input.png>');

const { data, info } = await sharp(inputPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height, channels } = info;
const visited = new Uint8Array(width * height);
const queue = new Int32Array(width * height);
const components = [];
let head = 0;
let tail = 0;

for (let seed = 0; seed < visited.length; seed += 1) {
  if (visited[seed] || alphaAt(seed) === 0) continue;
  head = 0;
  tail = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  visited[seed] = 1;
  queue[tail++] = seed;
  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    const y = Math.floor(index / width);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    if (x > 0) visit(index - 1);
    if (x + 1 < width) visit(index + 1);
    if (y > 0) visit(index - width);
    if (y + 1 < height) visit(index + width);
  }
  components.push({ pixels: tail, minX, minY, maxX, maxY, width: maxX - minX + 1, height: maxY - minY + 1 });
}

components.sort((a, b) => b.pixels - a.pixels);
console.log(JSON.stringify({ inputPath, width, height, components: components.slice(0, 30) }, null, 2));

function alphaAt(index) {
  return data[(index * channels) + channels - 1];
}

function visit(index) {
  if (visited[index] || alphaAt(index) === 0) return;
  visited[index] = 1;
  queue[tail++] = index;
}
