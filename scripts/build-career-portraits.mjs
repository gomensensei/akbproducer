// Build the offline replay portraits from the game's existing stage illustrations.
import { createRequire } from 'node:module';
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(import.meta.url)(process.env.SHARP_MODULE || 'sharp');
const originals = new URL('../assets/v3/avatars/illustrator/', import.meta.url);
const output = new URL('../assets/v2/member-sprites/career-portraits.webp', import.meta.url);
const tile = 112, columns = 8, rows = 7;
const layers = [];
for (const filename of (await readdir(originals)).sort()) {
  const match = /^(\d+)-.+\.svg$/i.exec(filename);
  if (!match) continue;
  const index = Number(match[1]) - 1;
  if (index < 0 || index >= columns * rows) throw Error('Portrait sheet needs space for ' + filename);
  const input = await sharp(fileURLToPath(new URL(filename, originals)))
    .extract({left:58, top:22, width:268, height:268}).resize(tile, tile)
    .flatten({background:'#deefe6'}).png().toBuffer();
  layers.push({input, left:index % columns * tile, top:Math.floor(index / columns) * tile});
}
await sharp({create:{width:columns*tile, height:rows*tile, channels:4, background:'#0000'}})
  .composite(layers).webp({quality:88}).toFile(fileURLToPath(output));
console.log(layers.length + ' replay portraits');
