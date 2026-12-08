#!/usr/bin/env node

import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  AVATAR_RASTER_PILOT_OUTFITS,
  AVATAR_RASTER_PILOT_REACTIONS,
  AVATAR_RASTER_PILOT_VERSION,
  MEMBER_1_AVATAR_RASTER_PILOT,
  getAvatarRasterPilotAsset,
} from '../ui/v3/avatarRasterPilotManifest.js';
import { decodePngAlpha } from './validate-v3-avatar-assets.mjs';

const passes = [];
const failures = [];

function check(condition, successMessage, failureMessage = successMessage) {
  if (condition) {
    passes.push(successMessage);
    console.log(`[PASS] ${successMessage}`);
  } else {
    failures.push(failureMessage);
    console.error(`[FAIL] ${failureMessage}`);
  }
}

async function main() {
  const pairs = [];
  for (const reaction of AVATAR_RASTER_PILOT_REACTIONS) {
    for (const outfit of AVATAR_RASTER_PILOT_OUTFITS) {
      const asset = getAvatarRasterPilotAsset(reaction, outfit);
      const pngUrl = new URL(`../${asset.png.replace(/^\.\//, '')}`, import.meta.url);
      const webpUrl = new URL(`../${asset.webp.replace(/^\.\//, '')}`, import.meta.url);
      const [pngBuffer, webpBuffer] = await Promise.all([readFile(pngUrl), readFile(webpUrl)]);
      pairs.push({
        reaction,
        outfit,
        asset,
        png: decodePngAlpha(pngBuffer),
        webpBuffer,
      });
    }
  }

  check(AVATAR_RASTER_PILOT_VERSION === '1.0.0', 'Raster pilot version is explicit.');
  check(
    MEMBER_1_AVATAR_RASTER_PILOT.combinationCount === 15 && pairs.length === 15,
    'Raster pilot covers all 3 reaction × 5 outfit combinations.'
  );
  check(
    pairs.every(({ png }) => png.width === 384 && png.height === 768 && png.bitDepth === 8 && png.colorType === 6),
    'All 15 PNG sprites use the registered 384×768 RGBA canvas.'
  );
  check(
    pairs.every(({ png }) => png.corners.every((alpha) => alpha === 0)),
    'All 60 PNG canvas corners have alpha 0.'
  );
  check(
    pairs.every(({ png }) => png.ratios.transparent >= 0.35 && png.ratios.opaque > 0.08 && png.ratios.maximum === 255),
    'Every PNG contains genuine transparent space and fully opaque character pixels.'
  );
  check(
    pairs.every(({ webpBuffer }) => webpBuffer.subarray(0, 4).toString('ascii') === 'RIFF'
      && webpBuffer.subarray(8, 12).toString('ascii') === 'WEBP'
      && webpBuffer.length > 4096),
    'All 15 WebP fallbacks have valid RIFF/WEBP signatures and non-trivial payloads.'
  );
  check(
    MEMBER_1_AVATAR_RASTER_PILOT.scope.compositeLookGate === true
      && MEMBER_1_AVATAR_RASTER_PILOT.scope.modularLayerReady === false
      && MEMBER_1_AVATAR_RASTER_PILOT.scope.v2RuntimeConnected === false,
    'Manifest keeps the raster look gate separate from modular-layer and V2 integration claims.'
  );

  const productionRoot = new URL('../assets/v3/avatars/1/production/pilot/', import.meta.url);
  const files = [];
  for (const reaction of AVATAR_RASTER_PILOT_REACTIONS) {
    files.push(...await readdir(new URL(`${reaction}/`, productionRoot)));
  }
  check(
    files.filter((name) => name.endsWith('-v3.png')).length === 15
      && files.filter((name) => name.endsWith('-v3.webp')).length === 15,
    'Production pilot directory contains the complete current v3 set: 15 PNG and 15 WebP sprites.'
  );

  console.log(`[INFO] pilotRoot=${fileURLToPath(productionRoot)}`);
  console.log(`V3 raster pilot QA: ${passes.length} passed, ${failures.length} failed.`);
  if (failures.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`[FAIL] ${error.stack || error.message}`);
  process.exitCode = 1;
});
