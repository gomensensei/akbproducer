#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { normalizeNameKey, toGameStateMemberSeed } from '../data/memberSchema.js';
import {
  MEMBER_HEIGHT_SCALE_STRATEGY,
  MEMBER_PRESENTATION_PROFILES,
  MEMBER_PRESENTATION_PROFILES_BY_ID,
  UNMATCHED_MEMBER_PRESENTATION_PROFILES,
  computeMemberHeightScale,
  filterMembersForPresentation,
} from '../data/memberPresentationProfiles.js';
import {
  AVATAR_RIG_V3_HEIGHT_SCALE_POLICY,
  computeAvatarHeightScale,
} from '../ui/v3/avatarRigSchema.js';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const canonicalPath = resolve(projectRoot, 'data/canonicalMembers.json');
const canonicalMembers = JSON.parse(readFileSync(canonicalPath, 'utf8'));
const failures = [];
let passes = 0;

const EXPECTED_DEFERRED_NAMES = new Set([
  '向井地美音',
  '鈴木くるみ',
  '田口愛佳',
  '村山彩希',
  '白鳥沙怜',
  '大盛真歩',
]);
const EXPECTED_EXCLUDED_NAME = '花田藍衣';
const ALLOWED_PRODUCTION = new Set(['active', 'defer', 'excluded']);

function pass(message) {
  passes += 1;
  console.log(`[PASS] ${message}`);
}

function fail(message) {
  failures.push(message);
  console.error(`[FAIL] ${message}`);
}

function assert(condition, message) {
  if (condition) pass(message);
  else fail(message);
}

function hasForbiddenExplanationKey(value) {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, nested]) => (
    /reason|note|explanation/i.test(key) || hasForbiddenExplanationKey(nested)
  ));
}

const canonicalById = new Map(canonicalMembers.map((member) => [String(member.profile?.id ?? ''), member]));
const canonicalByName = new Map(canonicalMembers.map((member) => [normalizeNameKey(member.profile?.name_ja), member]));
const profileIds = MEMBER_PRESENTATION_PROFILES.map((profile) => profile.memberId);
const allSourceProfiles = [...MEMBER_PRESENTATION_PROFILES, ...UNMATCHED_MEMBER_PRESENTATION_PROFILES];

assert(canonicalMembers.length === 51, 'canonical roster remains 51 members.');
assert(new Set(profileIds).size === profileIds.length, 'presentation member IDs are unique.');
assert(
  Object.keys(MEMBER_PRESENTATION_PROFILES_BY_ID).length === MEMBER_PRESENTATION_PROFILES.length,
  'by-ID presentation index covers every matched profile.'
);

for (const profile of MEMBER_PRESENTATION_PROFILES) {
  const canonical = canonicalById.get(profile.memberId);
  if (!canonical) {
    fail(`${profile.sourceName}: memberId ${profile.memberId} is absent from canonicalMembers.json.`);
    continue;
  }

  assert(
    profile.canonicalName === canonical.profile.name_ja,
    `${profile.sourceName}: canonical name agrees with memberId ${profile.memberId}.`
  );
  assert(
    normalizeNameKey(profile.sourceName) === normalizeNameKey(canonical.profile.name_ja),
    `${profile.sourceName}: source name normalizes to ${canonical.profile.name_ja}.`
  );
  assert(
    Number.isFinite(profile.heightCm) && profile.heightCm >= 140 && profile.heightCm <= 190,
    `${profile.sourceName}: heightCm ${profile.heightCm} is plausible.`
  );
  assert(
    profile.heightScale === computeMemberHeightScale(profile.heightCm),
    `${profile.sourceName}: heightScale ${profile.heightScale} follows the declared strategy.`
  );
  assert(
    ALLOWED_PRODUCTION.has(profile.assetStatus?.assetProduction)
      && typeof profile.assetStatus?.hideByDefault === 'boolean'
      && typeof profile.assetStatus?.historicalMentionAllowed === 'boolean',
    `${profile.sourceName}: assetStatus has the required fields.`
  );
}

for (const profile of UNMATCHED_MEMBER_PRESENTATION_PROFILES) {
  assert(
    !canonicalByName.has(normalizeNameKey(profile.sourceName)),
    `${profile.sourceName}: remains explicitly unmatched instead of receiving an invented canonical ID.`
  );
  assert(
    profile.heightScale === computeMemberHeightScale(profile.heightCm),
    `${profile.sourceName}: unmatched heightScale follows the declared strategy.`
  );
}

const deferredProfiles = allSourceProfiles.filter(
  (profile) => profile.assetStatus.assetProduction === 'defer'
);
assert(
  deferredProfiles.length === 6
    && deferredProfiles.every((profile) => EXPECTED_DEFERRED_NAMES.has(normalizeNameKey(profile.sourceName)))
    && deferredProfiles.every((profile) => (
      profile.assetStatus.hideByDefault === true
      && profile.assetStatus.historicalMentionAllowed === true
    )),
  'six deferred profiles are hidden by default and allow historical mentions.'
);

const excludedProfiles = allSourceProfiles.filter(
  (profile) => profile.assetStatus.assetProduction === 'excluded'
);
assert(
  excludedProfiles.length === 1
    && normalizeNameKey(excludedProfiles[0].sourceName) === EXPECTED_EXCLUDED_NAME
    && excludedProfiles[0].assetStatus.hideByDefault === true
    && excludedProfiles[0].assetStatus.historicalMentionAllowed === false,
  'the single excluded profile has the required visibility and historical-mention policy.'
);
assert(
  !hasForbiddenExplanationKey(excludedProfiles[0]),
  'the excluded profile contains no reason, note, or explanation field.'
);

const activeProfiles = allSourceProfiles.filter(
  (profile) => profile.assetStatus.assetProduction === 'active'
);
assert(
  activeProfiles.length === 41
    && activeProfiles.every((profile) => profile.assetStatus.hideByDefault === false),
  'all other supplied-height profiles are active and visible by default.'
);

assert(
  MEMBER_HEIGHT_SCALE_STRATEGY.scope === 'presentation-only'
    && MEMBER_HEIGHT_SCALE_STRATEGY.inputRangeCm[0] < MEMBER_HEIGHT_SCALE_STRATEGY.inputRangeCm[1]
    && MEMBER_HEIGHT_SCALE_STRATEGY.bodyScaleYRange[0] < MEMBER_HEIGHT_SCALE_STRATEGY.bodyScaleYRange[1],
  'height-scale strategy is bounded and presentation-only.'
);
assert(
  MEMBER_HEIGHT_SCALE_STRATEGY.mode === AVATAR_RIG_V3_HEIGHT_SCALE_POLICY.mode
    && MEMBER_HEIGHT_SCALE_STRATEGY.referenceHeightCm === AVATAR_RIG_V3_HEIGHT_SCALE_POLICY.referenceHeightCm
    && JSON.stringify(MEMBER_HEIGHT_SCALE_STRATEGY.inputRangeCm) === JSON.stringify(AVATAR_RIG_V3_HEIGHT_SCALE_POLICY.inputRangeCm)
    && JSON.stringify(MEMBER_HEIGHT_SCALE_STRATEGY.bodyScaleYRange) === JSON.stringify(AVATAR_RIG_V3_HEIGHT_SCALE_POLICY.bodyScaleYRange)
    && JSON.stringify(MEMBER_HEIGHT_SCALE_STRATEGY.stretchWeights) === JSON.stringify(AVATAR_RIG_V3_HEIGHT_SCALE_POLICY.stretchWeights),
  'presentation height-scale strategy agrees with the V3 avatar rig contract.'
);
assert(
  MEMBER_PRESENTATION_PROFILES.every((profile) => (
    profile.heightScale === computeAvatarHeightScale(profile.heightCm).bodyScaleY
  )),
  'every matched height resolves to the same scale as the V3 avatar rig.'
);

const canonicalSnapshot = JSON.stringify(canonicalMembers);
const visibleCanonicalMembers = filterMembersForPresentation(canonicalMembers);
assert(
  JSON.stringify(canonicalMembers) === canonicalSnapshot,
  'presentation filtering does not mutate canonical members.'
);
assert(
  visibleCanonicalMembers.length === 45 && canonicalMembers.length === 51,
  'default presentation filtering hides six canonical profiles without removing runtime members.'
);

const runtimeSeeds = canonicalMembers.map((member) => toGameStateMemberSeed(member));
const leakedPresentationFields = runtimeSeeds.filter((seed) => (
  'heightCm' in seed
  || 'heightScale' in seed
  || 'assetStatus' in seed
  || 'assetProduction' in seed
  || 'hideByDefault' in seed
  || 'historicalMentionAllowed' in seed
));
assert(
  runtimeSeeds.length === canonicalMembers.length && leakedPresentationFields.length === 0,
  'runtime seeds keep all canonical members and contain no presentation/asset-production fields.'
);

const unmatchedNames = UNMATCHED_MEMBER_PRESENTATION_PROFILES.map((profile) => profile.sourceName);
const missingHeightMembers = canonicalMembers
  .filter((member) => !MEMBER_PRESENTATION_PROFILES_BY_ID[String(member.profile.id)])
  .map((member) => `${member.profile.name_ja} (#${member.profile.id})`);

console.log(`[INFO] Matched source names: ${MEMBER_PRESENTATION_PROFILES.length}/${allSourceProfiles.length}.`);
console.log(`[INFO] Unmatched source names: ${unmatchedNames.join(', ') || '(none)'}.`);
console.log(`[INFO] Canonical members without supplied height: ${missingHeightMembers.join(', ') || '(none)'}.`);
console.log(`Member presentation QA: ${passes} passed, ${failures.length} failed.`);

if (failures.length > 0) process.exitCode = 1;
