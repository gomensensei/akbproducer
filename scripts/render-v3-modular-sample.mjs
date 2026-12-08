#!/usr/bin/env node

import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const [outfit = 'theater', reaction = 'neutral', outputPath = 'artifact/v3-modular-sample.png'] = process.argv.slice(2);
const ROOT = path.resolve('assets/v3/avatars/1/production/modular/v1');
const base = (part) => path.join(ROOT, 'base', `${part}.png`);
const face = (part) => path.join(ROOT, 'face', reaction, `${part}.png`);
const costume = (part) => path.join(ROOT, 'outfits', outfit, `${part}.png`);

const layers = [
  base('hairBack'),
  base('lowerLegL'), base('lowerLegR'), base('upperLegL'), base('upperLegR'), base('footL'), base('footR'),
  base('lowerArmL'), base('lowerArmR'), base('upperArmL'), base('upperArmR'),
  base('torso'),
  costume('outfitTorso'),
  costume('outfitLowerLegL'), costume('outfitLowerLegR'), costume('outfitUpperLegL'), costume('outfitUpperLegR'),
  costume('outfitFootL'), costume('outfitFootR'),
  costume('outfitUpperArmL'), costume('outfitUpperArmR'), costume('outfitLowerArmL'), costume('outfitLowerArmR'),
  base('head'),
  face('eyes'), face('brows'), face('nose'), face('mouth'),
  base('handL'), base('handR'),
  base('hairFront'),
  costume('outfitAccessory'),
];

await sharp({
  create: { width: 384, height: 768, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .composite(layers.map((input) => ({ input })))
  .png({ compressionLevel: 9, adaptiveFiltering: true })
  .toFile(path.resolve(outputPath));

console.log(path.resolve(outputPath));
