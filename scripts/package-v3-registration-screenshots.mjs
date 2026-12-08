import { readdir, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
const sharp = createRequire(import.meta.url)('sharp');
const out = 'artifact/v3-rig-audit/20260908-registration';
const normalized = path.join(out, 'png');
await mkdir(normalized, { recursive: true });
// The browser may encode screenshot bytes as JPEG; normalize to the PNG extension.
for (const name of await readdir(out)) {
  if (!/^(live-|mobile-).*\.png$/.test(name)) continue;
  const file = path.join(out, name);
  const buffer = await sharp(file).png().toBuffer();
  await writeFile(path.join(normalized, name), buffer);
}
const layers = [];
for (const [index, outfit] of ['handshake', 'theater', 'mv'].entries()) {
  const input = await sharp(path.join(out, `live-${outfit}.png`))
    .extract({ left: 220, top: 240, width: 200, height: 310 })
    .resize(300, 465).png().toBuffer();
  layers.push({ input, left: index * 300, top: 0 });
}
await sharp({ create: { width: 900, height: 465, channels: 3, background: '#ecddbc' } })
  .composite(layers).png().toFile(path.join(out, 'live-detail-strip.png'));
