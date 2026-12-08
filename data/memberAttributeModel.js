import { memberRatingEvidence, xFollowers } from './memberRatingEvidence.js';
import { MANUAL_MEMBER_ARCHETYPE, STYLE_ARCHETYPE_PRESETS } from './memberArchetypeProfiles.js';
import { APRIL_FM_RATINGS } from './aprilFmRatings.js';

export const MEMBER_ATTRIBUTE_MODEL_VERSION = '0.2.0';

const profileInterview = 'https://thetv.jp/news/detail/1443825/p2/';
const memberInterviewSignals = {
  '大西ゆな': { adjustments: { expression: 1 }, source: ['本人形容自己開朗活潑，對表情表現作低信心調整', profileInterview] },
  '長谷川百々花': { adjustments: { professionalism: 1 }, source: ['同期座談提及帶領新成員的角色', 'https://www.grajapa.shueisha.co.jp/news/6166'] },
  '前田衣澄': { adjustments: { vocal: 1 }, source: ['本人列鋼琴及絕對音感為特技，輕微調整音準相關評分', profileInterview] },
  '山内利乃明': { adjustments: { dance: 2 }, source: ['本人列舞蹈為特技', profileInterview] },
  '伊藤百花': { adjustments: { sns_skill: 2 }, source: ['本人自我介紹帖與粉絲轉發引起廣泛回應', 'https://www.oricon.co.jp/news/2437614/embed/video/?anc=313'] },
};
const APRIL_FM_GROUPS = [
  ['技術能力', { dance: '舞蹈', vocal: '歌唱', expression: '表情', stage_presence: '舞台感', live_adaptability: '公演應變' }],
  ['心理能力', { professionalism: '職業感', consistency: '穩定', pressure: '抗壓', work_rate: '工作投入', ambition: '上進心', teamwork: '團隊合作', leadership: '領導力' }],
  ['社交能力', { fan_service: '粉絲互動', sns_skill: '社群', talk: '談吐', variety_sense: '綜藝' }],
  ['戰術能力', { theatre_utility: '劇場適配', position_flexibility: '位置靈活度', senbatsu_fit: '選拔適性', unit_song_fit: '小組曲適性' }],
  ['體能能力', { stamina: '體力', availability: '出勤', injury_risk: '傷病指標（原欄）', recovery: '恢復力' }],
  ['市場價值', { visual_marketability: '形象市場適性', commercial_value: '商業價值', popularity: '人氣' }],
  ['發展能力', { growth_speed: '成長速度', adaptability: '適應力', potential: '成長' }],
];
const APRIL_FM_STAT_KEYS = {
  pressure_resilience: 'pressure',
  positioning_flexibility: 'position_flexibility',
  attendance_rate: 'availability',
};

function findAprilFmRating(memberSource = {}) {
  const nameJa = memberSource.profile?.name_ja ?? memberSource.name_ja;
  // The April sample's numeric IDs differ from canonical roster IDs.
  return APRIL_FM_RATINGS.find(row => row.name_ja === clean(nameJa).replace(/\s+/g, ''));
}

function aprilScore(row, key) {
  const value = row?.[key];
  return Number.isInteger(value) && value >= 1 && value <= 20 ? value : null;
}

export function getAprilFmAbilitySnapshot(memberSource) {
  const row = findAprilFmRating(memberSource);
  return {
    currentAbility: aprilScore(row, 'current_ability'),
    potentialAbility: aprilScore(row, 'potential_ability'),
    hasSource: Boolean(row),
    groups: APRIL_FM_GROUPS.map(([label, fields]) => ({
      label,
      fields: Object.entries(fields).map(([key, fieldLabel]) => ({
        key,
        label: fieldLabel,
        value: aprilScore(row, key),
      })),
    })),
  };
}

export const MEMBER_STAT_GROUPS = Object.freeze([
  Object.freeze({
    key: 'performance',
    label: '技術能力',
    shortLabel: '技術',
    fields: Object.freeze([
      Object.freeze({ key: 'dance', label: '舞蹈' }),
      Object.freeze({ key: 'vocal', label: '歌唱' }),
      Object.freeze({ key: 'expression', label: '表情' }),
      Object.freeze({ key: 'stage_presence', label: '舞台感' }),
      Object.freeze({ key: 'live_adaptability', label: '公演應變' }),
    ]),
  }),
  Object.freeze({
    key: 'mental',
    label: '心理能力',
    shortLabel: '心理',
    fields: Object.freeze([
      Object.freeze({ key: 'professionalism', label: '職業感' }),
      Object.freeze({ key: 'pressure_resilience', label: '抗壓' }),
      Object.freeze({ key: 'consistency', label: '穩定' }),
      Object.freeze({ key: 'ambition', label: '上進心' }),
    ]),
  }),
  Object.freeze({
    key: 'social',
    label: '社交能力',
    shortLabel: '社交',
    fields: Object.freeze([
      Object.freeze({ key: 'fan_service', label: '飯撒' }),
      Object.freeze({ key: 'sns_skill', label: '社群' }),
      Object.freeze({ key: 'talk', label: '談吐' }),
      Object.freeze({ key: 'variety_sense', label: '綜藝' }),
    ]),
  }),
  Object.freeze({
    key: 'tactical',
    label: '戰術能力',
    shortLabel: '戰術',
    fields: Object.freeze([
      Object.freeze({ key: 'positioning_flexibility', label: '位置感' }),
      Object.freeze({ key: 'senbatsu_fit', label: '選拔適性' }),
      Object.freeze({ key: 'unit_song_fit', label: '小組曲' }),
    ]),
  }),
  Object.freeze({
    key: 'physical',
    label: '體能能力',
    shortLabel: '體能',
    fields: Object.freeze([
      Object.freeze({ key: 'stamina', label: '體力' }),
      Object.freeze({ key: 'attendance_rate', label: '出勤' }),
      Object.freeze({ key: 'injury_risk', label: '傷病風險', inverse: true }),
    ]),
  }),
  Object.freeze({
    key: 'market',
    label: '市場價值',
    shortLabel: '市場',
    fields: Object.freeze([
      Object.freeze({ key: 'popularity', label: '人氣' }),
      Object.freeze({ key: 'commercial_value', label: '商業' }),
      Object.freeze({ key: 'potential', label: '成長' }),
    ]),
  }),
]);

const SPECIAL_MEMBER_MODIFIERS = Object.freeze({
  '岩立 沙穂': Object.freeze({ professionalism: 3, consistency: 2, leadership: 2, talk: 1, live_adaptability: 2, pressure_resilience: 1 }),
  '福岡 聖菜': Object.freeze({ professionalism: 2, expression: 1, talk: 1, commercial_value: 1, consistency: 1 }),
  '向井地 美音': Object.freeze({ stage_presence: 2, talk: 2, professionalism: 2, senbatsu_fit: 2, teamwork: 2, leadership: 3, pressure_resilience: 1 }),
  '小栗 有以': Object.freeze({ stage_presence: 3, senbatsu_fit: 3, popularity: 3, visual: 2, fan_service: 1, variety_sense: 1 }),
  '倉野尾 成美': Object.freeze({ leadership: 3, talk: 2, teamwork: 2, professionalism: 2, pressure_resilience: 2, fan_service: 1 }),
  '下尾 みう': Object.freeze({ dance: 3, stage_presence: 3, commercial_value: 2, visual: 2, variety_sense: 1, live_adaptability: 1 }),
  '髙橋 彩音': Object.freeze({ fan_service: 1, consistency: 2, vocal: 1, attendance_rate: 1 }),
  '永野 芹佳': Object.freeze({ talk: 2, variety_sense: 1, commercial_value: 2, visual: 2, fan_service: 1 }),
  '橋本 陽菜': Object.freeze({ fan_service: 2, talk: 1, professionalism: 1, consistency: 1 }),
  '行天 優莉奈': Object.freeze({ fan_service: 1, talk: 1, variety_sense: 2, stamina: 1, commercial_value: 1 }),
  '千葉 恵里': Object.freeze({ variety_sense: 2, talk: 1, visual: 2, fan_service: 2, popularity: 2, commercial_value: 1, pressure_resilience: 1 }),
  '鈴木 くるみ': Object.freeze({ talk: 1, variety_sense: 2, fan_service: 1, stage_presence: 1 }),
  '田口 愛佳': Object.freeze({ talk: 3, variety_sense: 3, professionalism: 2, stage_presence: 1, leadership: 1 }),
  '長友 彩海': Object.freeze({ fan_service: 1, talk: 1, consistency: 2, professionalism: 1 }),
  '武藤 小麟': Object.freeze({ talk: 1, professionalism: 2, commercial_value: 1, positioning_flexibility: 1 }),
  '山内 瑞葵': Object.freeze({ dance: 3, talk: 2, stage_presence: 2, senbatsu_fit: 2, fan_service: 1, live_adaptability: 1 }),
  '黒須 遥香': Object.freeze({ professionalism: 2, consistency: 2, live_adaptability: 1, fan_service: 1 }),
  '山根 涼羽': Object.freeze({ fan_service: 1, talk: 2, variety_sense: 1, expression: 1 }),
  '大盛 真歩': Object.freeze({ variety_sense: 3, talk: 2, fan_service: 2, sns_skill: 1, stamina: 1 }),
  '坂川 陽香': Object.freeze({ talk: 3, variety_sense: 2, professionalism: 1, sns_skill: 1 }),
  '徳永 羚海': Object.freeze({ expression: 1, fan_service: 2, talk: 1, sns_skill: 1 }),
  '太田 有紀': Object.freeze({ consistency: 2, positioning_flexibility: 1, visual: 1, professionalism: 1 }),
  '佐藤 綺星': Object.freeze({ fan_service: 3, popularity: 2, potential: 3, stage_presence: 1, senbatsu_fit: 1 }),
  '橋本 恵理子': Object.freeze({ variety_sense: 3, talk: 3, positioning_flexibility: 1, unit_song_fit: 1 }),
  '畠山 希美': Object.freeze({ fan_service: 2, potential: 2, expression: 1, popularity: 1 }),
  '平田 侑希': Object.freeze({ visual: 2, commercial_value: 2, stamina: 1, fan_service: 1 }),
  '布袋 百椛': Object.freeze({ vocal: 3, expression: 2, fan_service: 2, talk: 1 }),
  '正鋳 真優': Object.freeze({ variety_sense: 2, talk: 2, sns_skill: 1, stage_presence: 1 }),
  '水島 美結': Object.freeze({ professionalism: 3, stamina: 2, dance: 2, consistency: 2, visual: 1 }),
  '山﨑 空': Object.freeze({ variety_sense: 1, talk: 1, stage_presence: 1, vocal: 1, sns_skill: 1 }),
  '秋山 由奈': Object.freeze({ professionalism: 2, attendance_rate: 2, positioning_flexibility: 1, fan_service: 1 }),
  '新井 彩永': Object.freeze({ vocal: 3, stage_presence: 2, professionalism: 2, pressure_resilience: 1, commercial_value: 2 }),
  '工藤 華純': Object.freeze({ variety_sense: 3, talk: 2, professionalism: 1, sns_skill: 1 }),
  '久保 姫菜乃': Object.freeze({ fan_service: 2, expression: 1, potential: 2, popularity: 1 }),
  '迫 由芽実': Object.freeze({ variety_sense: 3, talk: 1, positioning_flexibility: 2, unit_song_fit: 1 }),
  '成田 香姫奈': Object.freeze({ vocal: 3, sns_skill: 2, commercial_value: 2, stage_presence: 2, visual: 2 }),
  '八木 愛月': Object.freeze({ expression: 3, fan_service: 2, variety_sense: 2, popularity: 1, potential: 1 }),
  '山口 結愛': Object.freeze({ dance: 2, talk: 2, variety_sense: 3, ambition: 2, stage_presence: 1 }),
  '伊藤 百花': Object.freeze({ talk: 3, professionalism: 2, unit_song_fit: 2, potential: 3, variety_sense: 1 }),
  '奥本 カイリ': Object.freeze({ sns_skill: 1, talk: 1, potential: 2, positioning_flexibility: 1 }),
  '川村 結衣': Object.freeze({ dance: 2, vocal: 2, professionalism: 2, consistency: 2, positioning_flexibility: 2, potential: 2 }),
  '白鳥 沙怜': Object.freeze({ stage_presence: 3, potential: 3, expression: 2, dance: 1, pressure_resilience: 1 }),
  '花田 藍衣': Object.freeze({ fan_service: 3, talk: 3, professionalism: 2, variety_sense: 1 }),
  '大賀 彩姫': Object.freeze({ fan_service: 2, expression: 1, potential: 2, variety_sense: 1 }),
  '近藤 沙樹': Object.freeze({ ambition: 3, professionalism: 2, potential: 3, talk: 1 }),
  '丸山 ひなた': Object.freeze({ fan_service: 1, talk: 2, potential: 2, variety_sense: 1 }),
  '髙橋 舞桜': Object.freeze({ stage_presence: 1, expression: 2, fan_service: 2, potential: 2 }),
  '田中 沙友利': Object.freeze({ consistency: 2, fan_service: 1, potential: 2, teamwork: 1 }),
  '牧戸 愛茉': Object.freeze({ fan_service: 2, expression: 1, potential: 2, popularity: 1 }),
  '森川 優': Object.freeze({ talk: 1, variety_sense: 2, positioning_flexibility: 1, professionalism: 1 }),
  '渡邉 葵心': Object.freeze({ fan_service: 2, expression: 1, potential: 2, sns_skill: 1 }),
});

const MEMBER_ABILITY_TUNING = Object.freeze({
  '向井地 美音': Object.freeze({ currentFloor: 16, potentialFloor: 17 }),
  '小栗 有以': Object.freeze({ currentFloor: 17, potentialFloor: 18 }),
  '倉野尾 成美': Object.freeze({ currentFloor: 16, potentialFloor: 17 }),
  '下尾 みう': Object.freeze({ currentFloor: 16, potentialFloor: 17 }),
  '山内 瑞葵': Object.freeze({ currentFloor: 16, potentialFloor: 18 }),
  '千葉 恵里': Object.freeze({ currentFloor: 15, potentialFloor: 16 }),
  '田口 愛佳': Object.freeze({ currentFloor: 15, potentialFloor: 16 }),
  '佐藤 綺星': Object.freeze({ currentFloor: 14, potentialFloor: 19 }),
  '成田 香姫奈': Object.freeze({ currentFloor: 14, potentialFloor: 18 }),
  '八木 愛月': Object.freeze({ currentFloor: 13, potentialFloor: 19 }),
  '伊藤 百花': Object.freeze({ currentFloor: 13, potentialFloor: 19 }),
  '新井 彩永': Object.freeze({ currentFloor: 14, potentialFloor: 18 }),
  '水島 美結': Object.freeze({ currentFloor: 14, potentialFloor: 17 }),
  '川村 結衣': Object.freeze({ currentFloor: 13, potentialFloor: 18 }),
  '白鳥 沙怜': Object.freeze({ currentFloor: 13, potentialFloor: 19 }),
  '花田 藍衣': Object.freeze({ currentFloor: 13, potentialFloor: 18 }),
  '橋本 恵理子': Object.freeze({ currentFloor: 13, potentialFloor: 18 }),
  '近藤 沙樹': Object.freeze({ potentialFloor: 18 }),
});

const BALANCE_REFERENCE_NOTES = Object.freeze({
  '千葉 恵里': '參考排行榜：一途、冷外熱內、理想女友氣場。',
  '布袋 百椛': '參考排行榜：馬卡龍聲線與超萌談吐。',
  '山内 瑞葵': '參考排行榜：迪士尼式心動感；兼具王道與溝通力。',
  '橋本 恵理子': '參考排行榜：一句定江山，喜劇節奏極好。',
  '田口 愛佳': '參考排行榜：綜藝王者，控場能力強。',
  '坂川 陽香': '參考排行榜：反應快，年輕吐槽擔當。',
  '工藤 華純': '參考排行榜：研究生但搞笑風格成熟。',
  '山口 結愛': '參考排行榜：天然代表，同時有 MC 野心。',
  '小栗 有以': '參考排行榜：天然代表；王道 Ace 維持高選拔適配。',
  '下尾 みう': '參考排行榜：自認天然但舞台型格；冷酷表演力補強。',
  '八木 愛月': '參考排行榜：八木世界觀，天然呆萌與驚喜感。',
  '成田 香姫奈': '參考排行榜：短髮後蛻變，魅惑感與歌聲感染力。',
  '倉野尾 成美': '參考排行榜：由尖銳轉為溫柔圓滑的總監督。',
  '川村 結衣': '參考排行榜：由零起步到歌舞全能，進步驚人。',
  '正鋳 真優': '參考排行榜：後台噪音源，活力與綜藝反應補強。',
  '山﨑 空': '參考排行榜：笑聲是後台背景配樂。',
  '平田 侑希': '參考排行榜：大胃王生活實錄，體力與市場記憶點補強。',
  '永野 芹佳': '參考排行榜：專業級女友，儀容保養與女子力高。',
  '秋山 由奈': '參考排行榜：多啦A夢式準備力。',
  '伊藤 百花': '參考排行榜：新人但心智成熟，五十歲靈魂。',
  '新井 彩永': '參考排行榜：帶火眼神，歌聲具感染力。',
  '近藤 沙樹': '參考排行榜：上進心魔人，積極向長輩請教。',
});

const TRAIT_KEYWORD_BONUS = Object.freeze([
  Object.freeze({ pattern: /努力|Hard Worker|努力家/i, key: 'stamina', delta: 1 }),
  Object.freeze({ pattern: /冷静|理性|邏輯|分析/i, key: 'professionalism', delta: 1 }),
  Object.freeze({ pattern: /搞笑|綜藝|落語|MC/i, key: 'variety_sense', delta: 1 }),
  Object.freeze({ pattern: /溝通|對應|愛嬌/i, key: 'fan_service', delta: 1 }),
  Object.freeze({ pattern: /高貴|知性|學霸|英文/i, key: 'commercial_value', delta: 1 }),
]);

export function deriveMemberExplicitAttributes(memberSource = {}) {
  const profile = memberSource.profile ?? memberSource ?? {};
  const personality = memberSource.personality ?? {};
  const nameJa = clean(profile.name_ja ?? memberSource.name_ja);
  const april = findAprilFmRating(memberSource);
  const archetype = resolveMemberArchetypeProfile(memberSource);
  const preset = STYLE_ARCHETYPE_PRESETS[archetype.key] || STYLE_ARCHETYPE_PRESETS.balanced;
  const axes = personality.axes ?? {};
  const extro = axisCentered(axes.E, 54);
  const practical = axisCentered(axes.S, 52);
  const thinking = axisCentered(axes.T, 50);
  const structured = axisCentered(axes.J, 52);
  const assured = axisCentered(axes.A, 55);
  const feeling = -thinking;
  const intuitive = -practical;
  const idol = num(archetype.idol, preset.idol) / 5;
  const variety = num(archetype.variety, preset.variety) / 5;
  const cute = num(archetype.cute, preset.cute) / 5;
  const cool = num(archetype.cool, preset.cool) / 5;
  const generationSort = num(profile.generationSort, 18);
  const experience = clamp(19 - ((generationSort - 13) * 0.82), 8.5, 18.5);
  const youth = clamp(22 - experience, 3.5, 12.5);
  const balance = clamp(20 - (Math.abs(idol - variety) * 0.65) - (Math.abs(cute - cool) * 0.65), 6, 20);

  const stats = {
    dance: toStat(7.1 + idol * 0.34 + cool * 0.16 + practical * 1.1 + experience * 0.14 + spread(nameJa, 1, 1.15)),
    vocal: toStat(6.9 + idol * 0.2 + cute * 0.12 + feeling * 0.65 + structured * 0.5 + experience * 0.15 + spread(nameJa, 2, 1.1)),
    expression: toStat(6.8 + cute * 0.18 + variety * 0.18 + extro * 0.8 + intuitive * 1.05 + spread(nameJa, 3, 1.2)),
    stage_presence: toStat(7.3 + idol * 0.18 + cool * 0.2 + extro * 1.05 + assured * 0.85 + experience * 0.19 + spread(nameJa, 4, 1.1)),
    live_adaptability: 0,
    professionalism: toStat(7.7 + structured * 1.35 + thinking * 0.72 + cool * 0.08 + experience * 0.25 + spread(nameJa, 5, 0.95)),
    pressure_resilience: toStat(6.9 + assured * 1.55 + structured * 0.58 + experience * 0.18 + cool * 0.06 + spread(nameJa, 6, 0.9)),
    consistency: toStat(7.1 + structured * 1.2 + practical * 0.88 + experience * 0.22 + spread(nameJa, 7, 0.85)),
    ambition: toStat(6.8 + youth * 0.52 + idol * 0.08 + variety * 0.06 + extro * 0.4 + spread(nameJa, 8, 0.9)),
    fan_service: toStat(7 + cute * 0.28 + extro * 0.86 + feeling * 0.78 + idol * 0.08 + spread(nameJa, 9, 1.05)),
    sns_skill: toStat(6.3 + variety * 0.22 + extro * 0.9 + intuitive * 0.92 + youth * 0.18 + spread(nameJa, 10, 1)),
    talk: toStat(6.2 + variety * 0.3 + extro * 1.18 + experience * 0.18 + spread(nameJa, 11, 1.2)),
    variety_sense: toStat(5.9 + variety * 0.35 + extro * 0.78 + intuitive * 0.72 + spread(nameJa, 12, 1.25)),
    positioning_flexibility: toStat(6.7 + balance * 0.12 + practical * 0.82 + experience * 0.18 + variety * 0.08 + spread(nameJa, 13, 0.95)),
    senbatsu_fit: 0,
    unit_song_fit: 0,
    stamina: toStat(7 + experience * 0.14 + structured * 0.48 + practical * 0.6 + cool * 0.05 + spread(nameJa, 14, 0.95)),
    attendance_rate: 0,
    injury_risk: 0,
    popularity: 0,
    commercial_value: 0,
    potential: 0,
  };

  stats.live_adaptability = toStat(
    6.9 +
      stats.stage_presence * 0.18 +
      practical * 0.78 +
      structured * 0.34 +
      experience * 0.2 +
      balance * 0.08 +
      spread(nameJa, 15, 0.75)
  );
  stats.senbatsu_fit = toStat(
    7.1 +
      idol * 0.22 +
      stats.stage_presence * 0.2 +
      balance * 0.08 +
      experience * 0.12 +
      spread(nameJa, 16, 0.8)
  );
  stats.unit_song_fit = toStat(
    6.6 +
      stats.expression * 0.16 +
      stats.positioning_flexibility * 0.16 +
      variety * 0.1 +
      cute * 0.06 +
      cool * 0.06 +
      spread(nameJa, 17, 0.9)
  );
  stats.attendance_rate = toStat(
    7 +
      stats.professionalism * 0.18 +
      stats.consistency * 0.22 +
      stats.stamina * 0.16 +
      experience * 0.1 +
      spread(nameJa, 18, 0.7)
  );
  stats.injury_risk = toRiskStat(
    9.4 +
      (stats.dance + stats.stage_presence) * 0.1 -
      stats.stamina * 0.24 -
      stats.consistency * 0.2 -
      stats.professionalism * 0.08 +
      spread(nameJa, 19, 1.1)
  );
  stats.popularity = toStat(
    7.2 +
      cute * 0.16 +
      cool * 0.1 +
      idol * 0.1 +
      extro * 0.46 +
      experience * 0.16 +
      spread(nameJa, 20, 1.05)
  );
  stats.commercial_value = toStat(
    6.8 +
      cool * 0.18 +
      stats.popularity * 0.18 +
      stats.professionalism * 0.16 +
      average([cute, cool]) * 0.09 +
      spread(nameJa, 21, 0.95)
  );
  stats.potential = toStat(
    8 +
      youth * 0.56 +
      stats.ambition * 0.18 +
      variety * 0.05 +
      spread(nameJa, 22, 1)
  );

  applySpecialModifiers(stats, nameJa, memberSource);
  applyTraitKeywordBonuses(stats, personality.traits);
  const evidence = memberRatingEvidence[nameJa.replace(/\s+/g, '')] ?? [];
  const name = nameJa.replace(/\s+/g, '');
  const followers = xFollowers[name];
  if (followers) {
    const reach = Math.max(1, Math.min(20, Math.round(10 + 5 * Math.log10(followers / 10000))));
    stats.popularity = toStat((stats.popularity + reach) / 2);
  }
  const interviewSignals = memberInterviewSignals[name];
  for (const [key, delta] of Object.entries(interviewSignals?.adjustments ?? {})) {
    stats[key] = toStat(stats[key] + delta);
  }
  // Exposure is a modest market signal. Archive coverage varies by member.
  stats.commercial_value = toStat(stats.commercial_value + Math.min(2, evidence.length * 0.4));
  if (evidence.some(([label]) => label.includes('售罄'))) stats.popularity = toStat(stats.popularity + 1);
  if (evidence.some(([label]) => label.includes('中心位'))) stats.stage_presence = toStat(stats.stage_presence + 1);


  // The source labels disagree on whether a high injury score is good or bad.
  for (const key of Object.keys(stats)) {
    if (key === 'injury_risk') continue;
    stats[key] = aprilScore(april, APRIL_FM_STAT_KEYS[key] ?? key) ?? stats[key];
  }
  const additionalAprilStats = Object.fromEntries(['availability', 'work_rate', 'recovery', 'growth_speed']
    .map(key => [key, aprilScore(april, key)])
    .filter(([, value]) => value !== null));

  const teamwork = aprilScore(april, 'teamwork') ?? toStat(
    6.8 +
      balance * 0.18 +
      stats.fan_service * 0.12 +
      stats.talk * 0.1 +
      stats.professionalism * 0.16 +
      extro * 0.3 +
      experience * 0.1 +
      spread(nameJa, 23, 0.8)
  );
  const leadership = aprilScore(april, 'leadership') ?? toStat(
    6.2 +
      stats.professionalism * 0.18 +
      stats.talk * 0.12 +
      experience * 0.24 +
      balance * 0.12 +
      spread(nameJa, 24, 0.8)
  );
  const visual = aprilScore(april, 'visual_marketability') ?? toStat(
    6.8 +
      cute * 0.16 +
      cool * 0.2 +
      extro * 0.2 +
      average([stats.popularity, stats.commercial_value]) * 0.12 +
      spread(nameJa, 25, 0.8)
  );

  const performanceAvg = average([
    stats.dance,
    stats.vocal,
    stats.expression,
    stats.stage_presence,
    stats.live_adaptability,
  ]);
  const mentalAvg = average([
    stats.professionalism,
    stats.pressure_resilience,
    stats.consistency,
    stats.ambition,
  ]);
  const socialAvg = average([
    stats.fan_service,
    stats.sns_skill,
    stats.talk,
    stats.variety_sense,
  ]);
  const tacticalAvg = average([
    stats.positioning_flexibility,
    stats.senbatsu_fit,
    stats.unit_song_fit,
  ]);
  const physicalAvg = average([
    stats.stamina,
    stats.attendance_rate,
    21 - stats.injury_risk,
  ]);
  const marketAvg = average([
    stats.popularity,
    stats.commercial_value,
    stats.potential,
  ]);

  const abilityTuning = resolveNamedEntry(MEMBER_ABILITY_TUNING, nameJa) ?? {};
  const currentAbilityBase = clamp(
    round(
      performanceAvg * 0.31 +
        mentalAvg * 0.22 +
        socialAvg * 0.14 +
        tacticalAvg * 0.17 +
        physicalAvg * 0.08 +
        marketAvg * 0.08
    ),
    8,
    20
  );
  const currentAbility = aprilScore(april, 'current_ability') ?? clamp(
    Math.max(
      currentAbilityBase + num(abilityTuning.currentDelta, 0),
      num(abilityTuning.currentFloor, currentAbilityBase)
    ),
    8,
    20
  );
  const potentialAbilityBase = clamp(
    round(
      Math.max(
        currentAbility + 1,
        currentAbility + ((stats.potential - currentAbility) * 0.82) + (youth * 0.1)
      )
    ),
    currentAbility,
    20
  );
  const potentialAbility = aprilScore(april, 'potential_ability') ?? clamp(
    Math.max(
      potentialAbilityBase + num(abilityTuning.potentialDelta, 0),
      num(abilityTuning.potentialFloor, potentialAbilityBase)
    ),
    currentAbility,
    20
  );
  const balanceReferenceNote = clean(resolveNamedEntry(BALANCE_REFERENCE_NOTES, nameJa));

  return {
    dance: stats.dance,
    vocal: stats.vocal,
    expression: stats.expression,
    stage_presence: stats.stage_presence,
    live_adaptability: stats.live_adaptability,
    professionalism: stats.professionalism,
    pressure_resilience: stats.pressure_resilience,
    pressure: stats.pressure_resilience,
    consistency: stats.consistency,
    ambition: stats.ambition,
    fan_service: stats.fan_service,
    sns_skill: stats.sns_skill,
    talk: stats.talk,
    variety_sense: stats.variety_sense,
    positioning_flexibility: stats.positioning_flexibility,
    senbatsu_fit: stats.senbatsu_fit,
    unit_song_fit: stats.unit_song_fit,
    stamina: stats.stamina,
    attendance_rate: stats.attendance_rate,
    injury_risk: stats.injury_risk,
    popularity: stats.popularity,
    commercial_value: stats.commercial_value,
    potential: stats.potential,
    current_ability: currentAbility,
    potential_ability: potentialAbility,
    visual,
    visual_marketability: visual,
    teamwork,
    leadership,
    theatre_utility: aprilScore(april, 'theatre_utility') ?? stats.live_adaptability,
    appeal: stats.stage_presence,
    performance: round(average([stats.dance, stats.vocal, stats.expression])),
    bodyControl: stats.dance,
    singing: stats.vocal,
    presence: stats.stage_presence,
    discipline: stats.professionalism,
    service: stats.fan_service,
    hospitality: stats.fan_service,
    mc: stats.talk,
    coordination: teamwork,
    adaptability: aprilScore(april, 'adaptability') ?? stats.live_adaptability,
    ...additionalAprilStats,
    currentAbility,
    potentialAbility,
    commercialValue: stats.commercial_value,
    fanService: stats.fan_service,
    snsSkill: stats.sns_skill,
    varietySense: stats.variety_sense,
    stagePresence: stats.stage_presence,
    style_archetype_key: archetype.key,
    style_archetype_label: preset.label,
    style_short_label: preset.shortLabel,
    style_axes_idol: round(archetype.idol),
    style_axes_variety: round(archetype.variety),
    style_axes_cute: round(archetype.cute),
    style_axes_cool: round(archetype.cool),
    balance_reference_note: balanceReferenceNote,
  };
}

export function getFmAttributes(attrs) {
  return {
    ...attrs,
    pressure: attrs.pressure ?? attrs.pressure_resilience,
    position_flexibility: attrs.positioning_flexibility,
    availability: attrs.availability ?? attrs.attendance_rate,
    work_rate: attrs.work_rate ?? Math.round((attrs.professionalism + attrs.ambition) / 2),
    recovery: attrs.recovery ?? Math.round((attrs.stamina + attrs.consistency) / 2),
    growth_speed: attrs.growth_speed ?? Math.round((attrs.potential + attrs.ambition) / 2),
  };
}

export function getRosterFmRating(member) {
  const original = getAprilFmAbilitySnapshot(member);
  const attrs = getFmAttributes(ensureMemberAttributes(member));
  const name = clean(member.profile?.name_ja ?? member.name_ja).replace(/\s+/g, '');
  return {
    ...original,
    evidence: [
      ...(memberRatingEvidence[name] ?? []),
      ...(xFollowers[name] ? [[`X 追蹤人數約 ${xFollowers[name].toLocaleString()}（2026 年 9 月）`, 'https://oshikatsu.co.jp/akb48/member-ranking/']] : []),
      ...(memberInterviewSignals[name] ? [memberInterviewSignals[name].source] : []),
    ],
    currentAbility: attrs.current_ability ?? original.currentAbility,
    potentialAbility: attrs.potential_ability ?? original.potentialAbility,
    originalCA: original.currentAbility,
    originalPA: original.potentialAbility,
    groups: original.groups.map(group => ({
      ...group,
      fields: group.fields.map(field => ({
        ...field,
        estimated: field.value === null,
        originalValue: field.value,
        value: field.key === 'injury_risk' && field.value !== null ? field.value : attrs[field.key] ?? field.value,
      })),
    })),
  };
}

export function getMemberStatGroups(memberSource = {}) {
  const attributes = ensureMemberAttributes(memberSource);
  return MEMBER_STAT_GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    shortLabel: group.shortLabel,
    average: average(group.fields.map((field) => num(attributes[field.key], 0))),
    fields: group.fields.map((field) => ({
      ...field,
      value: clamp(round(num(attributes[field.key], 0)), 0, 20),
    })),
  }));
}

export function getMemberAbilitySnapshot(memberSource = {}) {
  const profile = memberSource.profile ?? memberSource ?? {};
  const personality = memberSource.personality ?? {};
  const market = memberSource.market ?? {};
  const status = memberSource.status ?? {};
  const media = memberSource.media ?? {};
  const penlight = memberSource.penlight ?? {};
  const attributes = ensureMemberAttributes(memberSource);
  const groups = getMemberStatGroups(memberSource);
  const overall = round(average(groups.map((group) => group.average)));
  const colors = uniqueStrings(
    (Array.isArray(penlight.colors) && penlight.colors.length > 0
      ? penlight.colors.map((item) => normalizeHex(item?.hex ?? item?.color ?? item))
      : (profile.colors ?? []).map(normalizeHex))
      .filter(Boolean)
  );

  return {
    id: clean(memberSource.id ?? profile.id),
    nameJa: clean(profile.name_ja ?? memberSource.name_ja),
    nameEn: clean(profile.name_en ?? memberSource.name_en),
    nickname: clean(profile.nickname ?? memberSource.nickname),
    generation: clean(profile.generation ?? memberSource.generation),
    role: clean(profile.role),
    image: clean(media.portraitUrl ?? media.avatarUrl ?? profile.image ?? memberSource.image),
    colors,
    mbtiType: clean(personality.mbtiType ?? personality.mbti).toUpperCase(),
    mbtiLabel: clean(personality.mbtiLabel),
    title: clean(personality.title),
    analysis: clean(personality.analysis),
    traits: Array.isArray(personality.traits) ? personality.traits : [],
    attributes,
    groups,
    overall,
    currentAbility: clamp(round(num(attributes.current_ability, attributes.currentAbility, 0)), 0, 20),
    potentialAbility: clamp(round(num(attributes.potential_ability, attributes.potentialAbility, 0)), 0, 20),
    styleKey: clean(attributes.style_archetype_key),
    styleLabel: clean(attributes.style_archetype_label),
    styleShortLabel: clean(attributes.style_short_label),
    balanceNote: clean(attributes.balance_reference_note),
    runtime: {
      stamina: clamp(round(num(status.stamina, 100) / 5), 0, 20),
      morale: clamp(round(num(status.morale, 0) / 5), 0, 20),
      confidence: clamp(round(num(status.confidence, 0) / 5), 0, 20),
      loyalty: clamp(round(num(status.loyalty, 0) / 5), 0, 20),
      fatigue: clamp(round(num(status.fatigue, 0) / 5), 0, 20),
      injuryDays: clamp(round(num(status.injuryDays, 0)), 0, 99),
      fame: clamp(round(num(market.fame, 0) / 5), 0, 20),
      mediaHeat: clamp(round(num(market.mediaHeat, 0) / 5), 0, 20),
      handshakePower: clamp(round(num(market.handshakePower, 0) / 5), 0, 20),
      merchPower: clamp(round(num(market.merchPower, 0) / 5), 0, 20),
    },
  };
}

export default {
  MEMBER_ATTRIBUTE_MODEL_VERSION,
  MEMBER_STAT_GROUPS,
  deriveMemberExplicitAttributes,
  getMemberAbilitySnapshot,
  getMemberStatGroups,
};

function ensureMemberAttributes(memberSource = {}) {
  const attributes = memberSource.attributes ?? {};
  return Object.keys(attributes).length > 0
    ? attributes
    : deriveMemberExplicitAttributes(memberSource);
}

function resolveNamedEntry(map = {}, rawName = '') {
  const nameJa = clean(rawName);
  const compactName = nameJa.replace(/\s+/g, '');
  return map[nameJa] ??
    map[compactName] ??
    map[toEscapedUnicodeKey(nameJa)] ??
    map[toEscapedUnicodeKey(compactName)] ??
    null;
}

function resolveMemberArchetypeProfile(memberSource = {}) {
  const profile = memberSource.profile ?? memberSource ?? {};
  const nameJa = clean(profile.name_ja ?? memberSource.name_ja);
  const manual = resolveNamedEntry(MANUAL_MEMBER_ARCHETYPE, nameJa);
  if (manual) return manual;

  const personality = memberSource.personality ?? {};
  const axes = personality.axes ?? {};
  const extro = axisNormalized(axes.E, 54);
  const structured = axisNormalized(axes.J, 52);
  const thinking = axisNormalized(axes.T, 50);
  const practical = axisNormalized(axes.S, 52);
  const variety = clamp(58 + (extro - 50) * 0.48 + (100 - structured) * 0.18 + (100 - practical) * 0.12, 32, 92);
  const idol = clamp(92 - ((variety - 52) * 0.82), 42, 94);
  const cute = clamp(62 + (100 - thinking) * 0.22 + (extro - 50) * 0.12, 34, 92);
  const cool = clamp(62 + (thinking - 50) * 0.24 + structured * 0.08, 34, 92);
  return {
    key: determineArchetypeKey({ idol, variety, cute, cool }),
    idol,
    variety,
    cute,
    cool,
    blendWeight: 0.82,
  };
}

function determineArchetypeKey(axes = {}) {
  const idolVsVariety = num(axes.idol, 0) - num(axes.variety, 0);
  const cuteVsCool = num(axes.cute, 0) - num(axes.cool, 0);
  if (Math.abs(idolVsVariety) <= 6 && Math.abs(cuteVsCool) <= 6) return 'balanced';
  if (idolVsVariety >= 0 && cuteVsCool >= 0) return 'idol_cute';
  if (idolVsVariety >= 0 && cuteVsCool < 0) return 'idol_cool';
  if (idolVsVariety < 0 && cuteVsCool >= 0) return 'variety_cute';
  return 'variety_cool';
}

function applySpecialModifiers(stats, nameJa, memberSource = {}) {
  const modifier = resolveNamedEntry(SPECIAL_MEMBER_MODIFIERS, nameJa);
  if (!modifier) return;
  Object.entries(modifier).forEach(([key, delta]) => {
    if (stats[key] == null) return;
    if (key === 'injury_risk') {
      stats[key] = toRiskStat(num(stats[key]) + num(delta));
      return;
    }
    stats[key] = toStat(num(stats[key]) + num(delta));
  });

  const profile = memberSource.profile ?? memberSource ?? {};
  if (/總監督/.test(clean(profile.role))) {
    stats.professionalism = toStat(stats.professionalism + 1);
    stats.talk = toStat(stats.talk + 1);
  }
}

function applyTraitKeywordBonuses(stats, traits = []) {
  const text = (Array.isArray(traits) ? traits : [])
    .map((trait) => [trait?.key, trait?.label, trait?.text].filter(Boolean).join(' '))
    .join(' ');
  if (!text) return;

  TRAIT_KEYWORD_BONUS.forEach((entry) => {
    if (!entry.pattern.test(text)) return;
    if (stats[entry.key] == null) return;
    stats[entry.key] = entry.key === 'injury_risk'
      ? toRiskStat(stats[entry.key] + entry.delta)
      : toStat(stats[entry.key] + entry.delta);
  });
}

function spread(seedText, salt, amount = 1) {
  const source = `${clean(seedText)}::${salt}`;
  let hash = 0;
  for (let index = 0; index < source.length; index += 1) {
    hash = ((hash * 131) + source.charCodeAt(index)) % 104729;
  }
  return ((((hash % 2000) / 1000) - 1) * amount);
}

function axisNormalized(value, fallback = 50) {
  return clamp(num(value, fallback), 0, 100);
}

function axisCentered(value, fallback = 50) {
  return (axisNormalized(value, fallback) - 50) / 50;
}

function normalizeHex(value) {
  const source = clean(value).replace(/^#/, '');
  if (!source) return '';
  if (/^[0-9a-f]{3}$/i.test(source)) {
    return `#${source.split('').map((char) => `${char}${char}`).join('').toUpperCase()}`;
  }
  if (/^[0-9a-f]{6}$/i.test(source)) return `#${source.toUpperCase()}`;
  return '';
}

function toStat(value) {
  return clamp(round(value), 1, 20);
}

function toRiskStat(value) {
  return clamp(round(value), 1, 20);
}

function average(values = []) {
  const list = values.map((value) => num(value, null)).filter((value) => Number.isFinite(value));
  if (list.length === 0) return 0;
  return list.reduce((sum, value) => sum + value, 0) / list.length;
}

function uniqueStrings(values = []) {
  return [...new Set(values.map((value) => clean(value)).filter(Boolean))];
}

function num(...values) {
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return 0;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round(value) {
  return Math.round(num(value, 0));
}

function clean(value) {
  return String(value ?? '').trim();
}

function toEscapedUnicodeKey(value) {
  return Array.from(clean(value))
    .map((char) => {
      const codePoint = char.codePointAt(0);
      if (!Number.isFinite(codePoint) || codePoint <= 0x7f) return char;
      if (codePoint <= 0xffff) return `\\u${codePoint.toString(16).padStart(4, '0')}`;
      return char;
    })
    .join('');
}
