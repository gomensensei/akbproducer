import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import {
  computeMemberHeightScale, getMemberPresentationProfile, isMemberVisibleByDefault,
} from '../data/memberPresentationProfiles.js';

const read = async (url) => JSON.parse(await readFile(new URL(url, import.meta.url), 'utf8'));
const canonical = await read('../data/canonicalMembers.json');
const references = await read('../artifact/v3-roster/references/appearance.json');
const debut = 'https://thetv.jp/news/detail/1443825/p2/';
const additionalHeights = {
  13: [162, 'https://wpb.shueisha.co.jp/gravure/20240901-124332/'],
  21: [161, 'https://www.mtown.my/interview/harukakurosu20251211/'],
  22: [158, 'https://wpb.shueisha.co.jp/gravure/news/20260806-132387/'],
  26: [159, 'https://wpb.shueisha.co.jp/gravure/news/20240704-123754/'],
  53: [158, debut], 54: [161.5, debut], 55: [155, debut], 56: [158, debut],
};
const eligibleIds = canonical.map(m => m.profile.id).filter(isMemberVisibleByDefault);
const newNames = {53: '大西 ゆな', 54: '長谷川 百々花', 55: '前田 衣澄', 56: '山内 利乃明'};
const expected = [...eligibleIds, ...Object.keys(newNames)].sort();
assert.deepEqual(references.map(r => r.id).sort(), expected);
const members = references.map(({id, name, generation, portrait, referenceFile, cheekRgb, faceRatio, eyeSpacing, mouthWidth, noseDepth,features}) => {
  const original = canonical.find(m => m.profile.id === id);
  assert.equal(name, original?.profile.name_ja ?? newNames[id]);
  assert.equal(generation, original?.profile.generation ?? '22期生');
  const [heightCm, heightSource] = additionalHeights[id]
    ?? [getMemberPresentationProfile(id).heightCm, 'data/memberPresentationProfiles.js'];
  return {id, name, generation, heightCm, heightScale: computeMemberHeightScale(heightCm), heightSource,
    portrait, referenceFile, referenceSkin: '#' + cheekRgb.map(v => v.toString(16).padStart(2, '0')).join(''),
    proportions: {faceRatio, eyeSpacing, mouthWidth, noseDepth},features};
});
await writeFile(new URL('../assets/v3/avatars/roster.json', import.meta.url), JSON.stringify(members, null, 2) + '\n');
console.log(`Prepared ${members.length} reference profiles, including ${members.filter(m => m.generation === '22期生').length} from generation 22.`);
