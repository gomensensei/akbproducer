#!/usr/bin/env node

import { readFile } from 'node:fs/promises';
import {
  AVATAR_RIG_V3_COMMON_OUTFIT_IDS,
  AVATAR_RIG_V3_CORE_PART_IDS,
  AVATAR_RIG_V3_FACE_STATE_IDS,
} from '../ui/v3/avatarRigSchema.js';
import {
  AVATAR_PROTOTYPE_V3_OUTFITS,
  AVATAR_PROTOTYPE_V3_REACTIONS,
  AVATAR_PROTOTYPE_V3_VERSION,
  renderAvatarPrototypeMarkup,
  validatePrototypePartCoverage,
} from '../ui/v3/avatarPrototype.js';
import {
  getAvatarRasterPilotAsset,
} from '../ui/v3/avatarRasterPilotManifest.js';
import {
  AVATAR_MODULAR_OUTFITS,
  AVATAR_MODULAR_REACTIONS,
  MEMBER_1_AVATAR_MODULAR_RIG,
  getAvatarModularAccessoryAsset,
  getAvatarModularCoreAsset,
  getAvatarModularOutfitAsset,
} from '../ui/v3/avatarModularAssetManifest.js';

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

function sameArray(actual, expected) {
  return Array.isArray(actual)
    && actual.length === expected.length
    && actual.every((value, index) => value === expected[index]);
}

function matches(markup, pattern) {
  return [...markup.matchAll(pattern)].map((match) => match[1]);
}

async function main() {
  const markup = renderAvatarPrototypeMarkup();
  const coverage = validatePrototypePartCoverage(markup);
  const css = await readFile(new URL('../ui/v3/avatarPrototype.css', import.meta.url), 'utf8');
  const bootstrap = await readFile(new URL('../ui/v3/bootstrapAvatarPreview.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../v3-avatar-preview.html', import.meta.url), 'utf8');

  check(AVATAR_PROTOTYPE_V3_VERSION === '3.3.3-modular-rig.5', 'Retained raster prototype matches the registration repair version.');
  check(
    sameArray(AVATAR_PROTOTYPE_V3_REACTIONS, ['neutral', 'pleased', 'worried'])
      && AVATAR_PROTOTYPE_V3_REACTIONS.every((id) => AVATAR_RIG_V3_FACE_STATE_IDS.includes(id)),
    'Prototype exposes three valid production-gate reactions.'
  );
  check(
    AVATAR_PROTOTYPE_V3_OUTFITS === AVATAR_RIG_V3_COMMON_OUTFIT_IDS,
    'Prototype reuses the five common outfit IDs by object identity.'
  );
  check(
    AVATAR_PROTOTYPE_V3_REACTIONS === AVATAR_MODULAR_REACTIONS
      && AVATAR_PROTOTYPE_V3_OUTFITS === AVATAR_MODULAR_OUTFITS,
    'Preview controls and modular manifest share one reaction/outfit source of truth.'
  );
  const defaultHead = getAvatarModularCoreAsset('head', 'neutral');
  const defaultEyes = getAvatarModularCoreAsset('eyes', 'neutral');
  const defaultTorso = getAvatarModularOutfitAsset('outfitTorso', 'handshake_tv');
  const defaultAccessory = getAvatarModularAccessoryAsset('handshake_tv');
  check(
    markup.includes('data-av3-modular-rig')
      && markup.includes(defaultHead.webp)
      && markup.includes(defaultHead.png)
      && markup.includes(defaultEyes.webp)
      && markup.includes(defaultTorso.webp)
      && markup.includes(defaultAccessory.webp),
    'Primary preview uses WebP-first registered modular layers with PNG fallbacks.'
  );
  const combinationMarkupValid = AVATAR_PROTOTYPE_V3_REACTIONS.every((reaction) => (
    AVATAR_PROTOTYPE_V3_OUTFITS.every((outfit) => {
      const combinationMarkup = renderAvatarPrototypeMarkup({ reaction, outfit });
      return ['eyes', 'brows', 'nose', 'mouth'].every((partId) => {
        const asset = getAvatarModularCoreAsset(partId, reaction);
        return combinationMarkup.includes(asset.webp) && combinationMarkup.includes(asset.png);
      })
        && [
          getAvatarModularOutfitAsset('outfitTorso', outfit),
          getAvatarModularOutfitAsset('outfitFootL', outfit),
          getAvatarModularOutfitAsset('outfitFootR', outfit),
          getAvatarModularAccessoryAsset(outfit),
        ].every((asset) => combinationMarkup.includes(asset.webp) && combinationMarkup.includes(asset.png));
    })
  ));
  check(combinationMarkupValid, 'All 15 reaction/outfit combinations resolve their modular WebP and PNG paths.');
  check(
    matches(markup, /data-modular-part="([^"]+)"/g).length === AVATAR_RIG_V3_CORE_PART_IDS.length
      && matches(markup, /data-av3-outfit-slot="([^"]+)"/g).length === 11
      && matches(markup, /data-av3-face-part="([^"]+)"/g).length === 4,
    'Primary renderer exposes 20 core parts, 11 outfit overlays, and four swappable face channels.'
  );
  const defaultRaster = getAvatarRasterPilotAsset('neutral', 'handshake_tv');
  check(
    markup.includes('data-av3-reference-source')
      && markup.includes('data-av3-reference-image')
      && markup.indexOf('data-av3-reference-image') > markup.indexOf('<details class="av3-inspector">')
      && markup.includes(defaultRaster.webp),
    'Composite look-gate artwork is retained only inside progressive-disclosure reference UI.'
  );
  check(
    coverage.complete
      && coverage.actual.length === AVATAR_RIG_V3_CORE_PART_IDS.length
      && new Set(coverage.actual).size === coverage.actual.length,
    'SVG prototype renders all 20 core parts exactly once.'
  );

  const outfitIds = matches(markup, /data-outfit-id="([^"]+)"/g);
  check(
    sameArray(outfitIds, AVATAR_RIG_V3_COMMON_OUTFIT_IDS),
    'SVG prototype renders every common outfit exactly once.'
  );

  const slotIds = matches(markup, /data-outfit-slot="([^"]+)"/g);
  const expectedSlotsPerOutfit = 11;
  check(
    slotIds.length === AVATAR_RIG_V3_COMMON_OUTFIT_IDS.length * expectedSlotsPerOutfit,
    'Five outfits expose all 55 independent overlay slots.'
  );
  const slotCounts = Object.fromEntries([...new Set(slotIds)].map((id) => [id, slotIds.filter((slotId) => slotId === id).length]));
  check(
    Object.keys(slotCounts).length === expectedSlotsPerOutfit
      && Object.values(slotCounts).every((count) => count === AVATAR_RIG_V3_COMMON_OUTFIT_IDS.length),
    'Every overlay slot appears once in each outfit.'
  );

  check(
    matches(markup, /data-avatar-reaction="([^"]+)"/g).length === AVATAR_PROTOTYPE_V3_REACTIONS.length
      && matches(markup, /data-avatar-outfit="([^"]+)"/g).length === AVATAR_PROTOTYPE_V3_OUTFITS.length,
    'Preview renders accessible controls for all reactions and outfits.'
  );
  check(
    markup.includes('aria-live="polite"')
      && markup.includes('aria-pressed="true"')
      && markup.includes('<details class="av3-inspector">')
      && MEMBER_1_AVATAR_MODULAR_RIG.scope.v2RuntimeConnected === false,
    'Preview uses progressive disclosure and announces control changes.'
  );
  check(
    css.includes('@media (prefers-reduced-motion: reduce)')
      && !css.includes('!important')
      && (css.match(/\{/g) ?? []).length === (css.match(/\}/g) ?? []).length,
    'Prototype CSS has reduced-motion support, balanced braces, and no !important rules.'
  );
  check(
    bootstrap.includes('createAvatarPrototype')
      && html.includes('data-avatar-preview-root')
      && html.includes('./ui/v3/bootstrapAvatarPreview.js')
      && !bootstrap.includes('/v2/')
      && !html.includes('/v2/'),
    'Standalone preview boots V3 without importing V2 runtime.'
  );

  console.log(`V3 avatar prototype QA: ${passes.length} passed, ${failures.length} failed.`);
  if (failures.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`[FAIL] ${error.stack || error.message}`);
  process.exitCode = 1;
});
