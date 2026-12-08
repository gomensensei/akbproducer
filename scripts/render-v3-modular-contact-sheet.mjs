#!/usr/bin/env node

import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const ROOT = path.resolve('assets/v3/avatars/1/production/modular/v1');
const OUTPUT = path.resolve(process.argv[2] || 'artifact/v3-avatar-modular-all-combinations.png');
const REACTIONS = ['neutral', 'pleased', 'worried'];
const OUTFITS = ['handshake_tv', 'training', 'concert_music', 'theater', 'mv_other'];
const CELL = { width: 192, height: 420, avatarWidth: 180, avatarHeight: 360 };

const sheet = sharp({
  create: {
    width: CELL.width * OUTFITS.length,
    height: CELL.height * REACTIONS.length,
    channels: 4,
    background: '#f6ecd7',
  },
});
const composites = [];

for (let row = 0; row < REACTIONS.length; row += 1) {
  for (let column = 0; column < OUTFITS.length; column += 1) {
    const reaction = REACTIONS[row];
    const outfit = OUTFITS[column];
    const avatar = await renderAvatar(reaction, outfit);
    const label = Buffer.from(`
      <svg xmlns="http://www.w3.org/2000/svg" width="${CELL.width}" height="${CELL.height}">
        <text x="96" y="25" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="700" fill="#17324d">${reaction} · ${outfit}</text>
      </svg>
    `);
    const left = column * CELL.width;
    const top = row * CELL.height;
    composites.push({ input: label, left, top });
    composites.push({ input: avatar, left: left + 6, top: top + 36 });
  }
}

await sheet.composite(composites).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(OUTPUT);
console.log(OUTPUT);

async function renderAvatar(reaction, outfit) {
  const base = (part) => path.join(ROOT, 'base', `${part}.png`);
  const face = (part) => path.join(ROOT, 'face', reaction, `${part}.png`);
  const costume = (part) => path.join(ROOT, 'outfits', outfit, `${part}.png`);
  const layers = [
    base('hairBack'),
    base('upperLegL'), base('upperLegR'), base('lowerLegL'), base('lowerLegR'), base('footL'), base('footR'),
    base('torso'),
    base('lowerArmL'), base('lowerArmR'), base('upperArmL'), base('upperArmR'),
    costume('outfitTorso'),
    costume('outfitUpperLegL'), costume('outfitUpperLegR'), costume('outfitLowerLegL'), costume('outfitLowerLegR'),
    costume('outfitFootL'), costume('outfitFootR'),
    costume('outfitLowerArmL'), costume('outfitLowerArmR'), costume('outfitUpperArmL'), costume('outfitUpperArmR'),
    base('head'), face('eyes'), face('brows'), face('nose'), face('mouth'),
    base('handL'), base('handR'), base('hairFront'), costume('outfitAccessory'),
  ];
  const composed = await sharp({
    create: { width: 384, height: 768, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(layers.map((input) => ({ input })))
    .png()
    .toBuffer();
  return sharp(composed)
    .resize({ width: CELL.avatarWidth, height: CELL.avatarHeight, fit: 'contain' })
    .png()
    .toBuffer();
}
