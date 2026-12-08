/**
 * Presentation and art-production metadata keyed to canonical member IDs.
 *
 * This sidecar must stay outside the canonical member schema and runtime game
 * state. Height only controls visual scale; asset status only controls asset
 * production and default presentation visibility.
 */

export const MEMBER_PRESENTATION_PROFILES_VERSION = '1.0.0';

export const MEMBER_HEIGHT_SCALE_STRATEGY = Object.freeze({
  mode: 'body-and-legs-only',
  referenceHeightCm: 160,
  inputRangeCm: Object.freeze([145, 180]),
  bodyScaleYRange: Object.freeze([0.94, 1.08]),
  formula: 'linear-clamped',
  stretchParts: Object.freeze([
    'torso',
    'upperLegL',
    'upperLegR',
    'lowerLegL',
    'lowerLegR',
  ]),
  stretchWeights: Object.freeze({
    torso: 0.35,
    upperLegL: 1,
    upperLegR: 1,
    lowerLegL: 1,
    lowerLegR: 1,
  }),
  fixedScaleParts: Object.freeze([
    'head',
    'hairBack',
    'hairFront',
    'eyes',
    'brows',
    'nose',
    'mouth',
    'upperArmL',
    'upperArmR',
    'lowerArmL',
    'lowerArmR',
    'handL',
    'handR',
    'footL',
    'footR',
  ]),
  descendantPolicy: 'follow-parent-anchor-without-inheriting-y-scale',
  outfitOverlayPolicy: 'inherit-owner-part-transform',
  roundToDecimals: 6,
  scope: 'presentation-only',
});

const ACTIVE_ASSET_STATUS = Object.freeze({
  assetProduction: 'active',
  hideByDefault: false,
  historicalMentionAllowed: true,
});

const DEFERRED_ASSET_STATUS = Object.freeze({
  assetProduction: 'defer',
  hideByDefault: true,
  historicalMentionAllowed: true,
});

const EXCLUDED_ASSET_STATUS = Object.freeze({
  assetProduction: 'excluded',
  hideByDefault: true,
  historicalMentionAllowed: false,
});

const DEFERRED_MEMBER_IDS = new Set(['4', '15', '16', '17', '43']);
const EXCLUDED_MEMBER_IDS = new Set(['44']);

// [canonical member ID, canonical name, user-supplied name, height in cm]
const PROFILE_ROWS = Object.freeze([
  ['45', '大賀 彩姫', '大賀 彩姫', 168.2],
  ['14', '千葉 恵里', '千葉恵里', 164.2],
  ['35', '久保 姫菜乃', '久保 姫菜乃', 163.7],
  ['36', '迫 由芽実', '迫由芽実', 163],
  ['33', '新井 彩永', '新井彩永', 162.2],
  ['15', '大盛 真歩', '大盛真歩', 162.1],
  ['5', '小栗 有以', '小栗有以', 162],
  ['20', '山内 瑞葵', '山内瑞葵', 161.5],
  ['8', '下尾 みう', '下尾みう', 161.3],
  ['18', '長友 彩海', '長友彩海', 161.2],
  ['7', '坂川 陽香', '坂川陽香', 161.1],
  ['43', '白鳥 沙怜', '白鳥 沙怜', 161],
  ['39', '山口 結愛', '山口結愛', 160],
  ['38', '八木 愛月', '八木愛月', 159.2],
  ['23', '太田 有紀', '太田有紀', 159],
  ['10', '徳永 羚海', '徳永羚海', 158.7],
  ['3', '福岡 聖菜', '福岡聖菜', 158.6],
  ['37', '成田 香姫奈', '成田香姫奈', 158.4],
  ['47', '丸山 ひなた', '丸山ひなた', 158.1],
  ['34', '工藤 華純', '工藤華純', 158],
  ['11', '永野 芹佳', '永野芹佳', 157.5],
  ['32', '秋山 由奈', '秋山由奈', 157.1],
  ['25', '橋本 恵理子', '橋本恵理子', 156.9],
  ['1', '岩立 沙穂', '岩立沙穂', 156.8],
  ['40', '伊藤 百花', '伊藤百花', 156.2],
  ['30', '水島 美結', '水島美結', 156.1],
  ['46', '近藤 沙樹', '近藤 沙樹', 155.7],
  ['27', '平田 侑希', '平田侑希', 155.4],
  ['41', '奥本 カイリ', '奥本カイリ', 155.4],
  ['42', '川村 結衣', '川村結衣', 154.8],
  ['24', '佐藤 綺星', '佐藤綺星', 153.8],
  ['19', '武藤 小麟', '武藤小麟', 153.5],
  ['17', '田口 愛佳', '田口愛佳', 153.3],
  ['16', '鈴木 くるみ', '鈴木くるみ', 153],
  ['9', '髙橋 彩音', '髙橋彩音', 152.9],
  ['29', '正鋳 真優', '正鋳真優', 152.3],
  ['6', '倉野尾 成美', '倉野尾成美', 152.1],
  ['44', '花田 藍衣', '花田藍衣', 151.6],
  ['31', '山﨑 空', '山﨑空', 151.2],
  ['28', '布袋 百椛', '布袋百椛', 150.6],
  ['12', '橋本 陽菜', '橋本陽菜', 150],
  ['4', '向井地 美音', '向井地美音', 149.4],
  ['49', '田中 沙友利', '田中沙友利', 165],
  ['51', '森川 優', '森川優', 161],
  ['52', '渡邉 葵心', '渡邊葵心', 160],
  ['48', '髙橋 舞桜', '高橋舞桜', 156],
  ['50', '牧戸 愛茉', '牧戸愛茉', 156],
]);

function resolveAssetStatus(memberId) {
  if (EXCLUDED_MEMBER_IDS.has(memberId)) return EXCLUDED_ASSET_STATUS;
  if (DEFERRED_MEMBER_IDS.has(memberId)) return DEFERRED_ASSET_STATUS;
  return ACTIVE_ASSET_STATUS;
}

export function computeMemberHeightScale(heightCm, strategy = MEMBER_HEIGHT_SCALE_STRATEGY) {
  const height = Number(heightCm);
  if (!Number.isFinite(height)) return 1;
  const [minHeight, maxHeight] = strategy.inputRangeCm;
  const [minScale, maxScale] = strategy.bodyScaleYRange;
  const clampedHeight = Math.min(maxHeight, Math.max(minHeight, height));
  const progress = (clampedHeight - minHeight) / (maxHeight - minHeight);
  const scale = minScale + ((maxScale - minScale) * progress);
  return Number(scale.toFixed(strategy.roundToDecimals));
}

export const MEMBER_PRESENTATION_PROFILES = Object.freeze(PROFILE_ROWS.map(([
  memberId,
  canonicalName,
  sourceName,
  heightCm,
]) => Object.freeze({
  memberId,
  canonicalName,
  sourceName,
  heightCm,
  heightScale: computeMemberHeightScale(heightCm),
  assetStatus: resolveAssetStatus(memberId),
})));

export const MEMBER_PRESENTATION_PROFILES_BY_ID = Object.freeze(Object.fromEntries(
  MEMBER_PRESENTATION_PROFILES.map((profile) => [profile.memberId, profile])
));

export const UNMATCHED_MEMBER_PRESENTATION_PROFILES = Object.freeze([
  Object.freeze({
    sourceName: '村山彩希',
    heightCm: 157.5,
    heightScale: computeMemberHeightScale(157.5),
    assetStatus: DEFERRED_ASSET_STATUS,
  }),
]);

export function resolveMemberPresentationId(memberOrId) {
  if (memberOrId && typeof memberOrId === 'object') {
    return String(
      memberOrId.id
      ?? memberOrId.profile?.id
      ?? memberOrId.identity?.officialId
      ?? ''
    ).trim();
  }
  return String(memberOrId ?? '').trim();
}

export function getMemberPresentationProfile(memberOrId) {
  return MEMBER_PRESENTATION_PROFILES_BY_ID[resolveMemberPresentationId(memberOrId)] ?? null;
}

export function getMemberPresentationHeightScale(memberOrId, fallback = 1) {
  return getMemberPresentationProfile(memberOrId)?.heightScale ?? fallback;
}

export function isMemberVisibleByDefault(memberOrId) {
  return getMemberPresentationProfile(memberOrId)?.assetStatus.hideByDefault !== true;
}

export function filterMembersForPresentation(members = [], { includeHidden = false } = {}) {
  const source = Array.isArray(members) ? members : [];
  return includeHidden ? [...source] : source.filter(isMemberVisibleByDefault);
}

export default {
  MEMBER_PRESENTATION_PROFILES_VERSION,
  MEMBER_HEIGHT_SCALE_STRATEGY,
  MEMBER_PRESENTATION_PROFILES,
  MEMBER_PRESENTATION_PROFILES_BY_ID,
  UNMATCHED_MEMBER_PRESENTATION_PROFILES,
  computeMemberHeightScale,
  resolveMemberPresentationId,
  getMemberPresentationProfile,
  getMemberPresentationHeightScale,
  isMemberVisibleByDefault,
  filterMembersForPresentation,
};
