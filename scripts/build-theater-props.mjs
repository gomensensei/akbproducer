import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(import.meta.url)('sharp');
const root = new URL('../assets/theater-props/', import.meta.url);
const path = name => fileURLToPath(new URL(name, root));

// The objects are not equally spaced on the painted sheets. The last field
// keeps both halves of the torn ticket as one sprite.
const regions = {
  props: [
    ['towel', 0, 0, 420, 402], ['tshirt', 424, 0, 830, 404],
    ['penlight', 845, 0, 1254, 408], ['standee', 0, 405, 410, 838],
    ['photo', 425, 407, 816, 838], ['ticket', 824, 410, 1254, 838],
    ['newspaper', 0, 841, 417, 1254], ['phone', 425, 841, 815, 1254],
    ['setlist', 840, 835, 1254, 1254],
  ],
  'paper-and-cloth': [
    ['towel-open', 0, 0, 760, 567], ['tshirt-folded', 775, 0, 1254, 567],
    ['newspaper-open', 0, 635, 755, 1254], ['photo-back', 778, 635, 1254, 1254],
  ],
  showtime: [
    ['standee-side', 0, 0, 555, 625], ['ticket-torn', 565, 0, 1254, 610, 2],
    ['phone-chat', 0, 636, 575, 1254], ['setlist-checked', 605, 625, 1254, 1254],
  ],
  'event-goods': [
    ['uchiwa', 0, 0, 413, 438], ['uchiwa-back', 425, 0, 825, 440],
    ['badge-packet', 850, 0, 1254, 390], ['badge-yellow', 0, 445, 408, 808],
    ['badge-blue', 425, 440, 819, 808], ['slogan', 850, 406, 1254, 824],
    ['slogan-back', 0, 816, 402, 1254], ['portrait-tee', 403, 820, 849, 1254],
    ['portrait-tee-folded', 850, 830, 1254, 1254],
  ],
  'lobby-goods': [
    ['silver-light', 0, 0, 417, 420], ['silver-light-pink', 418, 0, 835, 420],
    ['silver-light-blue', 836, 0, 1254, 420], ['frame', 0, 422, 417, 840],
    ['frame-side', 418, 420, 822, 840], ['letter', 830, 425, 1254, 815],
    ['letter-open', 0, 844, 417, 1254], ['theater-pass', 418, 841, 820, 1254],
    ['handshake-pass', 835, 841, 1254, 1254],
  ],
};

// Ignore only detached alpha noise. Preserve the painted interior, holes
// and antialiased outer edge of each retained connected component.
async function writeSprite(sheet, [name, x, y, right, bottom, parts = 1]) {
  const w = right - x, h = bottom - y;
  const pixels = await sharp(path('masters/' + sheet + '.png'))
    .extract({left: x, top: y, width: w, height: h}).ensureAlpha().raw().toBuffer();
  const labels = new Int32Array(w * h), queue = new Int32Array(w * h);
  const groups = [];
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] || pixels[i * 4 + 3] < 36) continue;
    const id = groups.length + 1;
    queue[0] = i;
    labels[i] = id;
    let count = 1;
    for (let n = 0; n < count; n++) {
      const k = queue[n];
      for (const neighbor of [k - w, k + w, k % w ? k - 1 : -1, k % w < w - 1 ? k + 1 : -1]) {
        if (neighbor < 0 || neighbor >= labels.length || labels[neighbor] || pixels[neighbor * 4 + 3] < 36) continue;
        labels[neighbor] = id;
        queue[count++] = neighbor;
      }
    }
    groups.push({id, count});
  }
  const selected = new Set(groups.sort((a, b) => b.count - a.count).slice(0, parts).map(group => group.id));
  const keep = new Uint8Array(w * h);
  let left = w, top = h, lastX = 0, lastY = 0;
  for (let i = 0; i < labels.length; i++) {
    if (!selected.has(labels[i])) continue;
    const col = i % w, row = Math.floor(i / w);
    left = Math.min(left, col); top = Math.min(top, row);
    lastX = Math.max(lastX, col); lastY = Math.max(lastY, row);
    for (let j = Math.max(0, row - 1); j <= Math.min(h - 1, row + 1); j++) {
      keep.fill(1, j * w + Math.max(0, col - 1), j * w + Math.min(w, col + 2));
    }
  }
  for (let i = 0; i < keep.length; i++) if (!keep[i]) pixels.fill(0, i * 4, i * 4 + 4);
  left = Math.max(0, left - 1); top = Math.max(0, top - 1);
  await sharp(pixels, {raw: {width: w, height: h, channels: 4}})
    .extract({left, top, width: Math.min(w, lastX + 2) - left, height: Math.min(h, lastY + 2) - top})
    .extend({top: 4, right: 4, bottom: 4, left: 4, background: '#00000000'})
    .png({compressionLevel: 9}).toFile(path('sprites/' + name + '.png'));
}

for (const [sheet, items] of Object.entries(regions)) {
  for (const item of items) await writeSprite(sheet, item);
}
for (const scene of ['foyer', 'backstage', 'event', 'lobby']) {
  await sharp(path('masters/' + scene + '.png')).webp({quality: 88}).toFile(path('scenes/' + scene + '.webp'));
}
