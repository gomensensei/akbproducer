/**
 * AKB48 Manager / AKB Producer
 * state/gameState.js
 *
 * 中央世界狀態工廠。
 *
 * 目標：
 * 1. 所有系統共用同一份 GameState，不再各自持有假資料
 * 2. 將「全域狀態 / 成員狀態 / staff / fanbase / 行程 / 單曲 / goods / records」統一收口
 * 3. 之後的 tickEngine / trainingEngine / singleEngine / goodsEngine 只讀寫這裡輸出的狀態
 *
 * 規則：
 * - 純 Vanilla JS ES Module
 * - 不依賴 DOM
 * - 不在此檔做業務運算，只做 state schema 與初始化
 */

import { toGameStateMemberSeed } from '../data/memberSchema.js';

export const GAME_STATE_VERSION = '0.1.0';

export const DEFAULT_DATE = '2026-06-30';

// New careers open after the last activity on each listed date.
const finalActivityDates = new Map([
  ['向井地美音', '2026-04-30'], ['鈴木くるみ', '2026-05-15'],
  ['白鳥沙怜', '2026-05-31'], ['田口愛佳', '2026-06-22'],
  ['花田藍衣', '2026-06-23'], ['大盛真歩', '2026-06-30'],
]);
export const DEFAULT_FUNDS = 25000000;
export const DEFAULT_FAN_TRUST = 72;
export const DEFAULT_REPUTATION = 65;
export const DEFAULT_BOARD_TRUST = 55;
export const DEFAULT_GOODWILL = 60;
export const DEFAULT_DIFFICULTY = 'hardcore';
export const DEFAULT_LOCALE = 'zh-HK';
export const STORY_MODE_MAX_WEEKS = 52;
export const CASUAL_MODE_MAX_WEEKS = 156;
export const PRODUCER_STAT_MAX = 20;

export const PRODUCER_CORE_STATS = Object.freeze([
  {
    key: 'planningCreativity',
    label: '企劃與創意',
    shortLabel: '企劃',
    effect: '影響大型活動話題度。',
  },
  {
    key: 'songcraft',
    label: '樂曲與填詞',
    shortLabel: '樂曲',
    effect: '影響單曲爆紅機率。',
  },
  {
    key: 'spotting',
    label: '原石發掘',
    shortLabel: '發掘',
    effect: '影響看穿研究生潛力的準確度。',
  },
  {
    key: 'coaching',
    label: '舞台指導',
    shortLabel: '指導',
    effect: '提升成員屬性成長及劇場底分。',
  },
  {
    key: 'manManagement',
    label: '人心掌握',
    shortLabel: '帶人',
    effect: '化解糾紛、降低畢業機率。',
  },
  {
    key: 'businessPr',
    label: '商業與公關',
    shortLabel: '商務',
    effect: '拉攏贊助商、化解炎上危機。',
  },
]);

export const PRODUCER_BACKGROUND_PRESETS = Object.freeze({
  broadcast_writer: Object.freeze({
    id: 'broadcast_writer',
    label: '放送作家 / 鬼才企劃',
    shortLabel: '鬼才企劃',
    description: '擅長把普通企劃包裝成全民話題，善於運用節奏、衝突與敘事製造焦點。',
    freePoints: 15,
    baseStats: Object.freeze({
      planningCreativity: 15,
      songcraft: 8,
      spotting: 9,
      coaching: 8,
      manManagement: 10,
      businessPr: 10,
    }),
  }),
  music_producer: Object.freeze({
    id: 'music_producer',
    label: '知名音樂製作人',
    shortLabel: '音樂製作',
    description: '對 hook、編曲、錄音與歌手定位有極強控制力，能判斷哪些旋律容易留下記憶點。',
    freePoints: 15,
    baseStats: Object.freeze({
      planningCreativity: 9,
      songcraft: 15,
      spotting: 8,
      coaching: 10,
      manManagement: 7,
      businessPr: 11,
    }),
  }),
  theater_manager: Object.freeze({
    id: 'theater_manager',
    label: '前劇場支配人',
    shortLabel: '劇場支配',
    description: '熟悉場務、現場與人事管理，最懂得維持公演穩定度與團隊秩序。',
    freePoints: 15,
    baseStats: Object.freeze({
      planningCreativity: 8,
      songcraft: 7,
      spotting: 10,
      coaching: 15,
      manManagement: 11,
      businessPr: 9,
    }),
  }),
  idol_otaku: Object.freeze({
    id: 'idol_otaku',
    label: '究極偶像阿宅',
    shortLabel: '究極阿宅',
    description: '對成員魅力、飯圈反應與原石感應極敏銳，總能比其他人更早看出誰會發光。',
    freePoints: 15,
    baseStats: Object.freeze({
      planningCreativity: 11,
      songcraft: 7,
      spotting: 15,
      coaching: 8,
      manManagement: 8,
      businessPr: 11,
    }),
  }),
});

/**
 * Fan segment 預設值。
 * wallet: 當前可消費力指數
 * trust: 對營運信任
 * retention: 黏性
 * growthBias: 容易增長 / 流失程度
 */
export function createDefaultFanSegments() {
  return {
    veteran: {
      key: 'veteran',
      label: '古參飯',
      size: 1800,
      wallet: 105,
      trust: 78,
      retention: 86,
      growthBias: 0.85,
    },
    newFans: {
      key: 'newFans',
      label: '新規飯',
      size: 2400,
      wallet: 62,
      trust: 58,
      retention: 46,
      growthBias: 1.18,
    },
    theater: {
      key: 'theater',
      label: '劇場派',
      size: 1400,
      wallet: 88,
      trust: 74,
      retention: 80,
      growthBias: 0.9,
    },
    sns: {
      key: 'sns',
      label: 'SNS派',
      size: 2600,
      wallet: 55,
      trust: 52,
      retention: 38,
      growthBias: 1.22,
    },
    kamiOshi: {
      key: 'kamiOshi',
      label: '單推 / 神推',
      size: 850,
      wallet: 125,
      trust: 84,
      retention: 92,
      growthBias: 0.72,
    },
    dd: {
      key: 'dd',
      label: 'DD',
      size: 1600,
      wallet: 72,
      trust: 56,
      retention: 54,
      growthBias: 1.05,
    },
    overseas: {
      key: 'overseas',
      label: '海外飯',
      size: 1200,
      wallet: 98,
      trust: 61,
      retention: 60,
      growthBias: 0.96,
    },
    female: {
      key: 'female',
      label: '女飯',
      size: 980,
      wallet: 82,
      trust: 69,
      retention: 64,
      growthBias: 0.98,
    },
  };
}

/**
 * Producer 建檔 / 能力狀態。
 * 背景提供初始六維與自由點數；玩家再於 setup 內重新分配。
 */
export function createDefaultProducerProfile(overrides = {}) {
  return normalizeProducerProfile({
    name: '',
    codename: '',
    backgroundId: '',
    baseStats: createEmptyProducerStats(),
    stats: createEmptyProducerStats(),
    freePoints: 15,
    pointsBudget: 15,
    availablePoints: 15,
    setup: {
      completed: false,
      lastEditedAt: '',
    },
    ...clonePlainValue(overrides),
  });
}

export function createEmptyProducerStats() {
  return Object.fromEntries(PRODUCER_CORE_STATS.map((item) => [item.key, 0]));
}

export function resolveProducerBackground(backgroundId) {
  const key = String(backgroundId ?? '').trim();
  return PRODUCER_BACKGROUND_PRESETS[key] ?? null;
}

export function normalizeProducerProfile(profile = {}) {
  const legacySeed = normalizeLegacyProducerSeed(profile);
  const background =
    resolveProducerBackground(profile?.backgroundId) ??
    resolveProducerBackground(legacySeed.backgroundId);
  const baseStats = normalizeProducerStats(profile?.baseStats ?? background?.baseStats ?? legacySeed.baseStats);
  const fallbackStats = sumProducerStats(legacySeed.stats) > 0 ? legacySeed.stats : baseStats;
  const stats = normalizeProducerStats(profile?.stats ?? fallbackStats);
  const freePoints = Math.max(
    0,
    Math.round(
      finiteNumber(
        profile?.freePoints,
        background?.freePoints,
        Math.max(0, 15 - Math.max(0, sumProducerStats(stats) - sumProducerStats(baseStats)))
      )
    )
  );
  const pointsBudget = Math.max(
    sumProducerStats(baseStats),
    Math.round(finiteNumber(profile?.pointsBudget, sumProducerStats(baseStats) + freePoints))
  );
  const normalizedStats = normalizeProducerStats(trimProducerStatsToBudget(stats, pointsBudget));
  const name = String(profile?.name ?? legacySeed.name ?? '').trim();
  const codename = String(profile?.codename ?? '').trim();
  const setup = {
    completed: profile?.setup?.completed === true,
    lastEditedAt: String(profile?.setup?.lastEditedAt ?? '').trim(),
  };
  const legacy = buildProducerLegacyFacets(normalizedStats);
  const summary = buildProducerSummary({
    name,
    codename,
    background,
    stats: normalizedStats,
    freePoints,
    pointsBudget,
    setup,
  });

  return {
    name,
    codename,
    backgroundId: background?.id ?? '',
    backgroundLabel: background?.label ?? '',
    backgroundShortLabel: background?.shortLabel ?? '',
    backgroundDescription: background?.description ?? '',
    baseStats,
    stats: normalizedStats,
    freePoints,
    pointsBudget,
    availablePoints: Math.max(0, pointsBudget - sumProducerStats(normalizedStats)),
    setup,
    legacy,
    summary,
  };
}

export function applyProducerSetup(gameState, payload = {}) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('applyProducerSetup() requires a valid gameState.');
  }

  const current = normalizeProducerProfile(gameState.producer ?? {});
  const background =
    resolveProducerBackground(payload.backgroundId ?? current.backgroundId) ??
    Object.values(PRODUCER_BACKGROUND_PRESETS)[0];

  const baseStats = normalizeProducerStats(payload.baseStats ?? background.baseStats);
  const freePoints = Math.max(0, Math.round(finiteNumber(payload.freePoints, current.freePoints, background.freePoints)));
  const pointsBudget = sumProducerStats(baseStats) + freePoints;
  const nextStats = normalizeProducerStats(payload.stats ?? current.stats ?? baseStats);

  if (sumProducerStats(nextStats) > pointsBudget) {
    throw new Error('Producer setup exceeds available points.');
  }

  gameState.producer = normalizeProducerProfile({
    ...current,
    name: payload.name ?? current.name,
    codename: payload.codename ?? current.codename,
    backgroundId: background.id,
    baseStats,
    stats: nextStats,
    freePoints,
    pointsBudget,
    setup: {
      completed: payload.completed !== false,
      lastEditedAt: new Date().toISOString(),
    },
  });

  return gameState.producer;
}

export function reopenProducerSetup(gameState) {
  if (!gameState || typeof gameState !== 'object') return null;
  const current = normalizeProducerProfile(gameState.producer ?? {});
  gameState.producer = normalizeProducerProfile({
    ...current,
    setup: {
      ...current.setup,
      completed: false,
      lastEditedAt: new Date().toISOString(),
    },
  });
  return gameState.producer;
}

export function buildProducerSummary({ name = '', codename = '', background = null, stats = {}, freePoints = 15, pointsBudget = 15, setup = {} } = {}) {
  const ranked = [...PRODUCER_CORE_STATS]
    .map((item) => ({
      ...item,
      value: finiteNumber(stats?.[item.key], 0),
    }))
    .sort((left, right) => right.value - left.value);
  const specialty = ranked[0] ?? PRODUCER_CORE_STATS[0];
  const support = ranked[1] ?? PRODUCER_CORE_STATS[1];
  const pressure = ranked[ranked.length - 1] ?? PRODUCER_CORE_STATS[ranked.length - 1];
  const displayName = String(name || '').trim() || '未命名製作人';
  const roleLine = background
    ? `${background.label} / 主修 ${specialty.label}`
    : '尚未完成建檔';

  return {
    displayName,
    codename: String(codename || '').trim(),
    roleLine,
    specialtyKey: specialty.key,
    specialtyLabel: specialty.label,
    supportLabel: support.label,
    pressureLabel: pressure.label,
    spentPoints: sumProducerStats(stats),
    pointsBudget,
    remainingPoints: Math.max(0, pointsBudget - sumProducerStats(stats)),
    totalPower: sumProducerStats(stats),
    setupCompleted: setup?.completed === true,
    narrative:
      background
        ? `${displayName} 以「${background.shortLabel}」出身進場，最強項落在 ${specialty.label}，副軸則係 ${support.label}。現時最需要補課的是 ${pressure.label}。`
        : `${displayName} 尚未選定背景與點數分配，遊戲週期未算正式開局。`,
    infographicLines: [
      { label: '背景', value: background?.shortLabel || '未定' },
      { label: '主修', value: specialty.label },
      { label: '副軸', value: support.label },
      { label: '剩餘點數', value: String(Math.max(0, pointsBudget - sumProducerStats(stats))) },
    ],
  };
}

function normalizeLegacyProducerSeed(profile = {}) {
  const hasLegacyFields = ['planning', 'scouting', 'negotiation', 'crisisHandling', 'branding']
    .some((key) => profile?.[key] != null);
  if (!hasLegacyFields) {
    return {
      name: '',
      backgroundId: '',
      baseStats: createEmptyProducerStats(),
      stats: createEmptyProducerStats(),
    };
  }

  const planning = finiteNumber(profile?.planning, 10);
  const scouting = finiteNumber(profile?.scouting, 10);
  const negotiation = finiteNumber(profile?.negotiation, 10);
  const crisisHandling = finiteNumber(profile?.crisisHandling, 10);
  const branding = finiteNumber(profile?.branding, 10);
  const derivedStats = {
    planningCreativity: roundStat((planning + branding) / 2),
    songcraft: roundStat((planning + branding) / 2),
    spotting: roundStat(scouting),
    coaching: roundStat((planning + crisisHandling) / 2),
    manManagement: roundStat(crisisHandling),
    businessPr: roundStat((negotiation + branding) / 2),
  };

  return {
    name: '',
    backgroundId: '',
    baseStats: createEmptyProducerStats(),
    stats: derivedStats,
  };
}

function normalizeProducerStats(stats = {}) {
  const source = stats && typeof stats === 'object' ? stats : {};
  return Object.fromEntries(
    PRODUCER_CORE_STATS.map((item) => [
      item.key,
      clampNumber(finiteNumber(source[item.key], 0), 0, PRODUCER_STAT_MAX, 0),
    ])
  );
}

function trimProducerStatsToBudget(stats = {}, pointsBudget = 0) {
  const normalized = normalizeProducerStats(stats);
  let remainingOverflow = Math.max(0, sumProducerStats(normalized) - Math.max(0, Math.round(finiteNumber(pointsBudget, 0))));
  if (remainingOverflow <= 0) return normalized;

  const mutable = { ...normalized };
  const orderedKeys = [...PRODUCER_CORE_STATS]
    .map((item) => item.key)
    .reverse();

  orderedKeys.forEach((key) => {
    if (remainingOverflow <= 0) return;
    const reduction = Math.min(mutable[key], remainingOverflow);
    mutable[key] -= reduction;
    remainingOverflow -= reduction;
  });

  return mutable;
}

function sumProducerStats(stats = {}) {
  return PRODUCER_CORE_STATS.reduce((total, item) => total + finiteNumber(stats?.[item.key], 0), 0);
}

function buildProducerLegacyFacets(stats = {}) {
  return {
    planning: roundStat((finiteNumber(stats?.planningCreativity, 0) + finiteNumber(stats?.songcraft, 0)) / 2),
    scouting: roundStat(stats?.spotting),
    negotiation: roundStat(stats?.businessPr),
    crisisHandling: roundStat(stats?.manManagement),
    branding: roundStat((finiteNumber(stats?.planningCreativity, 0) + finiteNumber(stats?.businessPr, 0)) / 2),
  };
}

function roundStat(value) {
  return clampNumber(Math.round(finiteNumber(value, 0)), 0, PRODUCER_STAT_MAX, 0);
}

/**
 * Member status 的核心隱藏值。
 * 注意：
 * - stamina 是當前可用體力（0-100）
 * - fatigue 是顯性疲勞（0-100）
 * - hiddenFatigue 是看不見的過勞債
 * - soreness 是肌肉痠痛 / 身體負擔
 * - spotlightHunger 是曝光飢渴
 * - fanPressure 是被飯期待壓住的負擔
 */
export function createDefaultMemberStatus() {
  return {
    stamina: 100,
    fatigue: 0,
    hiddenFatigue: 0,
    soreness: 0,
    morale: 80,
    confidence: 70,
    loyalty: 75,
    graduationRisk: 0,
    injuryDays: 0,
    availabilityLock: false,
    spotlightHunger: 0,
    fanPressure: 0,
    currentCondition: 'fit',
    notes: [],
  };
}

/**
 * 成員短期週期資料。
 * recentWorkload 與 recentAppearances 會在 tick 中不斷更新。
 */
export function createDefaultMemberSeasonalState() {
  return {
    recentWorkload: 0,
    recentAppearances: 0,
    recentGoodsUsage: 0,
    recentSingleExposure: 0,
    recentMediaExposure: 0,
    consecutiveTrainingWeeks: 0,
    consecutiveLiveWeeks: 0,
    lastMajorPushAtTick: null,
  };
}

/**
 * 合約資料。
 * isProtected: 5 年保護條款 / 系統限制畢業勸退等可用
 * cannotPersuade: 現實已鎖定畢業或不可挽留
 */
export function createDefaultMemberContract() {
  return {
    wage: 0,
    termEnd: '',
    isProtected: false,
    cannotPersuade: false,
    renewalDemand: 0,
    rolePromise: '',
  };
}

/**
 * 市場面局部數值。
 * fame 與 popularity 不等同；popularity 通常屬 attributes，fame 是 campaign 後的短中期熱度。
 */
export function createDefaultMemberMarketState() {
  return {
    fame: 0,
    salesMomentum: 0,
    merchPower: 0,
    handshakePower: 0,
    mediaHeat: 0,
    formatExp: createDefaultMemberFormatExp(),
    segmentAffinity: {
      veteran: 0,
      newFans: 0,
      theater: 0,
      sns: 0,
      kamiOshi: 0,
      dd: 0,
      overseas: 0,
      female: 0,
    },
  };
}

/**
 * 將 legacy profile 或完整 runtime seed 正規化成 gameState 可用輸入。
 * 支援兩種入口：
 * 1. createMemberRuntime(profile, attributes, contract)
 * 2. createMemberRuntime(runtimeSeed)
 */
export function createMemberRuntimeSeed(profileOrSeed = {}, attributes = {}, contract = {}) {
  const isSeedLike = Boolean(profileOrSeed && typeof profileOrSeed === 'object' && 'profile' in profileOrSeed);

  const seed = isSeedLike ? profileOrSeed : {};
  const profile = isSeedLike ? seed.profile ?? {} : profileOrSeed ?? {};
  const id = String(seed.id ?? profile.id ?? '');
  const penlight = normalizePenlightSeed(
    isSeedLike ? seed.penlight : profile.penlight,
    profile.colors
  );
  const personality = normalizePersonalitySeed(isSeedLike ? seed.personality : profile.personality);
  const market = normalizeMarketSeed(isSeedLike ? seed.market : profile.market);
  const seasonal = normalizeSeasonalSeed(isSeedLike ? seed.seasonal : profile.seasonal);
  const queues = normalizeQueuesSeed(isSeedLike ? seed.queues : profile.queues);
  const relations = normalizeRelationsSeed(isSeedLike ? seed.relations : profile.relations);
  const sourceTags = normalizeStringArray(profile.sourceTags);
  const aliases = normalizeStringArray(profile.aliases ?? seed.identity?.aliases);

  return {
    id,
    profile: {
      id,
      name_ja: profile.name_ja ?? '',
      name_en: profile.name_en ?? '',
      name_kana: profile.name_kana ?? '',
      name_ko: profile.name_ko ?? '',
      name_zh_hk: profile.name_zh_hk ?? '',
      name_zh_tw: profile.name_zh_tw ?? '',
      name_zh_cn: profile.name_zh_cn ?? '',
      nickname: profile.nickname ?? '',
      generation: profile.generation ?? profile.ki ?? '',
      generationGroup: profile.generationGroup ?? '',
      generationSort: profile.generationSort ?? profile.genNum ?? 99,
      image: profile.image ?? '',
      colors: penlight.colors.map((item) => item.hex),
      status: profile.status ?? 'active',
      role: profile.role ?? '',
      sourceTags,
      officialId: profile.officialId ?? seed.identity?.officialId ?? null,
      canonicalKey: profile.canonicalKey ?? seed.identity?.canonicalKey ?? '',
      aliases,
    },
    attributes: {
      ...(isSeedLike ? seed.attributes ?? {} : attributes ?? {}),
    },
    contract: {
      ...(isSeedLike ? seed.contract ?? {} : contract ?? {}),
    },
    traits: normalizeStringArray(isSeedLike ? seed.traits : profile.traits),
    tags: normalizeStringArray(isSeedLike ? seed.tags : profile.tags),
    identity: {
      officialId: seed.identity?.officialId ?? profile.officialId ?? null,
      canonicalKey: seed.identity?.canonicalKey ?? profile.canonicalKey ?? '',
      nameKey: seed.identity?.nameKey ?? profile.nameKey ?? '',
      sourceIds: {
        ...(seed.identity?.sourceIds ?? profile.sourceIds ?? {}),
      },
      aliases,
    },
    penlight,
    personality,
    media: normalizeMediaSeed(isSeedLike ? seed.media : profile.media, profile.image),
    source: normalizeSourceSeed(
      isSeedLike ? seed.source : profile.source,
      isSeedLike ? seed.profile?.sourceTags : profile.sourceTags
    ),
    gameplay: normalizeGameplaySeed(isSeedLike ? seed.gameplay : profile.gameplay),
    relations,
    market,
    seasonal,
    queues,
  };
}

export function createDefaultMemberFormatExp() {
  return {
    tvVariety: 0,
    tvTravel: 0,
    radio: 0,
    magazine: 0,
    drama: 0,
    brand: 0,
    sports: 0,
    stream: 0,
    shortVideo: 0,
    interview: 0,
    photo: 0,
    generic: 0,
  };
}

/**
 * 由 canonical member 建立 runtime seed。
 * 給 createInitialGameState / resolver 層直接使用。
 */
export function createMemberRuntimeSeedFromCanonicalMember(canonicalMember, overrides = {}) {
  return createMemberRuntimeSeed(toGameStateMemberSeed(canonicalMember, overrides));
}

/**
 * 建立單一成員 runtime state。
 * @param {Object} profileOrSeed - legacy profile 或完整 runtime seed
 * @param {Object} attributes - legacy 入口專用
 * @param {Object} contract - legacy 入口專用
 */
export function createMemberRuntime(profileOrSeed = {}, attributes = {}, contract = {}) {
  const seed = createMemberRuntimeSeed(profileOrSeed, attributes, contract);
  const id = String(seed.id ?? '');
  const defaultMarket = createDefaultMemberMarketState();
  const defaultSeasonal = createDefaultMemberSeasonalState();
  const defaultQueues = createDefaultMemberQueues();

  return {
    id,
    identity: {
      ...seed.identity,
      sourceIds: { ...seed.identity.sourceIds },
      aliases: [...seed.identity.aliases],
    },
    profile: {
      ...seed.profile,
      colors: [...seed.profile.colors],
      sourceTags: [...seed.profile.sourceTags],
      aliases: [...seed.profile.aliases],
    },
    attributes: {
      ...seed.attributes,
    },
    traits: [...seed.traits],
    tags: [...seed.tags],
    penlight: {
      ...seed.penlight,
      colors: seed.penlight.colors.map((item) => ({ ...item })),
    },
    personality: {
      ...seed.personality,
      axes: { ...seed.personality.axes },
      traits: seed.personality.traits.map((item) => ({ ...item })),
    },
    media: {
      ...seed.media,
      gallery: [...seed.media.gallery],
    },
    source: {
      ...seed.source,
      sourceTags: [...seed.source.sourceTags],
      fieldSources: { ...seed.source.fieldSources },
      notes: [...seed.source.notes],
    },
    gameplay: {
      ...seed.gameplay,
      hiddenTraitSeeds: [...seed.gameplay.hiddenTraitSeeds],
      chemistryTags: [...seed.gameplay.chemistryTags],
      fanAffinityHints: [...seed.gameplay.fanAffinityHints],
    },
    status: createDefaultMemberStatus(),
    seasonal: {
      ...defaultSeasonal,
      ...seed.seasonal,
    },
    contracts: {
      ...createDefaultMemberContract(),
      ...seed.contract,
    },
    market: {
      ...defaultMarket,
      ...seed.market,
      segmentAffinity: {
        ...defaultMarket.segmentAffinity,
        ...(seed.market.segmentAffinity ?? {}),
      },
    },
    relations: normalizeRelationsSeed(seed.relations),
    queues: {
      ...defaultQueues,
      ...seed.queues,
      scheduledJobs: normalizeQueueItems(seed.queues?.scheduledJobs),
      scheduledTraining: normalizeQueueItems(seed.queues?.scheduledTraining),
      pendingEvents: normalizeQueueItems(seed.queues?.pendingEvents),
    },
    history: {
      singles: [],
      stageLives: [],
      externalJobs: [],
      injuries: [],
      crises: [],
      graduationsTalks: [],
    },
  };
}

/**
 * Staff runtime。
 * style 是將來拉開玩法差異的核心。
 */
export function createStaffRuntime(staff = {}) {
  const id = String(staff.id ?? cryptoLikeId('staff'));

  return {
    id,
    profile: {
      id,
      name: staff.name ?? 'Unknown Staff',
      role: staff.role ?? 'Support',
      style: staff.style ?? 'neutral',
      rarity: staff.rarity ?? 'normal',
      description: staff.description ?? '',
      department: staff.department ?? '',
      specialty: staff.specialty ?? '',
      candidateId: staff.candidateId ?? '',
      tags: Array.isArray(staff.tags) ? [...staff.tags] : [],
    },
    stats: {
      level: staff.level ?? 10,
      efficiency: staff.efficiency ?? 10,
      recoveryBoost: staff.recoveryBoost ?? 0,
      moraleImpact: staff.moraleImpact ?? 0,
      injuryMitigation: staff.injuryMitigation ?? 0,
      costControl: staff.costControl ?? 0,
      brandingBoost: staff.brandingBoost ?? 0,
    },
    status: {
      salary: staff.salary ?? 0,
      fatigue: staff.fatigue ?? 0,
      morale: staff.morale ?? 75,
      loyalty: staff.loyalty ?? 70,
      turnoverRisk: staff.turnoverRisk ?? 0,
    },
    chemistry: {
      memberAffinity: {},
      departmentAffinity: {},
    },
    economics: {
      signingCost: staff.signingCost ?? 0,
      upgradeBaseCost: staff.upgradeBaseCost ?? 0,
      monthlyBudgetWeight: staff.monthlyBudgetWeight ?? 0,
    },
    meta: {
      hireSource: staff.hireSource ?? '',
      joinedAtTick: staff.joinedAtTick ?? null,
      joinedAtDate: staff.joinedAtDate ?? '',
    },
  };
}

/**
 * 預設設施。
 */
export function createDefaultFacilities() {
  return {
    studio: 1,
    medicalRoom: 1,
    rehearsalRoom: 1,
    warehouse: 1,
    onlineStore: 1,
    theaterTech: 1,
    dressingRoom: 1,
  };
}

/**
 * 空 inbox / schedule / history 容器。
 */
export function createDefaultScheduleState() {
  return {
    inbox: [],
    calendar: [],
    pendingJobs: [],
    upcomingLives: [],
    singleCampaigns: [],
    goodsProjects: [],
    staffTasks: [],
    inviteLedger: [],
    generatedStoryEvents: [],
  };
}

export function createDefaultSingleState() {
  return {
    currentProject: null,
    queuedProjects: [],
    releaseLedger: [],
    history: [],
    cadence: {
      minReleaseGapWeeks: 12,
      campaignSupportWeeks: 12,
      nextEligibleTick: 0,
      lastReleaseTick: null,
      blockedReason: '',
    },
  };
}

export function createDefaultMemberQueues() {
  return {
    scheduledJobs: [],
    scheduledTraining: [],
    pendingEvents: [],
  };
}

export function createDefaultGoodsState() {
  return {
    activeProjects: [],
    inventory: [],
    salesLogs: [],
  };
}

export function createDefaultRecruitmentState() {
  return {
    market: [],
    scanHistory: [],
    lastScanTick: null,
    lastScanDate: '',
  };
}

export function createDefaultPromotionRoomState() {
  return {
    version: '0.1.0',
    lastPitchTick: null,
    lastPitchDate: '',
    totalBudgetSpent: 0,
    successCount: 0,
    failureCount: 0,
  };
}

export function createDefaultFinanceState() {
  return {
    ledger: [],
    pending: [],
    history: [],
    settings: {},
    summary: {},
    meta: {},
  };
}

export function createDefaultStyleTrendState() {
  return {
    cycleIndex: 0,
    currentKey: 'idol_cute',
    currentLabel: '王道 x 可愛',
    forecastKey: 'variety_cute',
    forecastLabel: '綜藝 x 可愛',
    confidence: 58,
    lastEvaluatedTick: null,
    lastReportCycle: null,
    lastSignals: [],
    recommendedMemberIds: [],
    recommendedMembers: [],
    history: [],
  };
}

export function createDefaultHardcoreRecordsState() {
  return {
    active: false,
    status: 'inactive',
    verdict: null,
    endingKey: null,
    resolvedAtTick: null,
    resolvedAtDate: '',
    lastEvaluatedAtTick: null,
    consecutiveSingleBombs: 0,
    latestSingleId: null,
    latestEvaluation: null,
    history: [],
  };
}

export function createDefaultRecordsState() {
  return {
    singleHistory: [],
    jobHistory: [],
    liveHistory: [],
    liveIncidents: [],
    liveAttendance: [],
    centers: [],
    graduatedMembers: [],
    hallOfFame: [],
    awardLogs: [],
    hardcore: createDefaultHardcoreRecordsState(),
    expectations: {
      operations: {
        current: null,
        history: [],
      },
      fans: {
        current: null,
        history: [],
      },
    },
    trendReports: [],
    intelMessages: [],
    crisisHistory: [],
    medicalLedger: [],
    staffLedger: [],
    recruitGraduationLedger: [],
    promotionRoomLedger: [],
    facilityUpgradeLedger: [],
    contractNegotiationLedger: [],
    achievements: {
      unlocked: [],
      notifications: [],
    },
    inboxArchive: [],
    inboxDismissed: [],
    tickLogs: [],
  };
}

export function createDefaultFlagsState() {
  return {
    tutorialsSeen: {},
    crisisFlags: {},
    recruitGraduation: {
      permanentFanTrustPenalty: 0,
      exploitGraduations: 0,
    },
    importedAssets: {},
    debug: false,
    runState: {
      resolved: false,
      outcome: null,
      endingKey: null,
      message: '',
      locked: false,
      resolvedAtTick: null,
      resolvedAtDate: '',
    },
  };
}

/**
 * 建立完整初始世界。
 *
 * @param {Object} options
 * @param {string} options.date
 * @param {number} options.seed
 * @param {string} options.difficulty
 * @param {number} options.funds
 * @param {number} options.fanTrust
 * @param {number} options.reputation
 * @param {number} options.boardTrust
 * @param {number} options.goodwill
 * @param {Array<Object>} options.memberRuntimeSeeds
 * @param {Array<Object>} options.canonicalMembers
 * @param {Array<Object>} options.memberProfiles
 * @param {Object<string, Object>} options.memberAttributesById
 * @param {Object<string, Object>} options.memberContractsById
 * @param {Array<Object>} options.staffList
 */
export function createInitialGameState(options = {}) {
  const memberAttributesById = options.memberAttributesById ?? {};
  const memberContractsById = options.memberContractsById ?? {};
  const memberRuntimeSeeds = resolveInitialMemberRuntimeSeeds(
    options,
    memberAttributesById,
    memberContractsById
  );
  const staffList = Array.isArray(options.staffList) ? options.staffList : [];

  const membersById = {};
  const memberIds = [];

  memberRuntimeSeeds.forEach((seed) => {
    const id = String(seed.id ?? seed.profile?.id ?? '');
    if (!id) return;
    const finalDate = finalActivityDates.get(String(seed.profile?.name_ja ?? '').replace(/\s/g, ''));
    if (finalDate && (options.date ?? DEFAULT_DATE) >= finalDate) return;

    membersById[id] = createMemberRuntime(seed);
    if (!memberIds.includes(id)) {
      memberIds.push(id);
    }
  });

  const staffById = {};
  const staffIds = [];

  staffList.forEach((staff) => {
    const runtime = createStaffRuntime(staff);
    staffById[runtime.id] = runtime;
    staffIds.push(runtime.id);
  });

  return {
    schemaVersion: GAME_STATE_VERSION,
    meta: {
      saveVersion: GAME_STATE_VERSION,
      date: options.date ?? DEFAULT_DATE,
      locale: options.locale ?? DEFAULT_LOCALE,
      tick: 0,
      seed: options.seed ?? createSeed(),
      difficulty: options.difficulty ?? DEFAULT_DIFFICULTY,
      maxWeeks: resolveModeMaxWeeks(options.difficulty ?? DEFAULT_DIFFICULTY),
      storyArc: resolveStoryArcLabel(options.difficulty ?? DEFAULT_DIFFICULTY),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },

    global: {
      funds: clampNumber(options.funds, 0, 999999999, DEFAULT_FUNDS),
      fanTrust: clampNumber(options.fanTrust, 0, 100, DEFAULT_FAN_TRUST),
      reputation: clampNumber(options.reputation, 0, 100, DEFAULT_REPUTATION),
      boardTrust: clampNumber(options.boardTrust, 0, 100, DEFAULT_BOARD_TRUST),
      goodwill: clampNumber(options.goodwill, 0, 100, DEFAULT_GOODWILL),
      campaignSaturation: 0,
      fanWalletIndex: 100,
      industryHeat: 50,
    },

    producer: createDefaultProducerProfile(options.producer),

    members: {
      byId: membersById,
      allIds: memberIds,
    },

    staff: {
      byId: staffById,
      allIds: staffIds,
    },

    facilities: createDefaultFacilities(),

    fanbase: {
      segments: createDefaultFanSegments(),
      mood: 'stable',
      trend: 'flat',
    },

    schedules: createDefaultScheduleState(),
    singles: createDefaultSingleState(),
    goods: createDefaultGoodsState(),
    recruitment: createDefaultRecruitmentState(),
    promotionRoom: createDefaultPromotionRoomState(),
    finance: createDefaultFinanceState(),
    trends: {
      style: createDefaultStyleTrendState(),
    },
    records: createDefaultRecordsState(),
    flags: createDefaultFlagsState(),
  };
}

/**
 * 產生乾淨可序列化的 clone。
 * saveLoad 之後可以直接用。
 */
export function cloneGameState(gameState) {
  if (typeof structuredClone === 'function') {
    return structuredClone(gameState);
  }
  return JSON.parse(JSON.stringify(gameState));
}

/**
 * 更新 meta.updatedAt。
 * engine 在每次 tick 結束時應調用。
 */
export function touchGameState(gameState) {
  if (!gameState || !gameState.meta) return gameState;
  gameState.meta.updatedAt = new Date().toISOString();
  return gameState;
}

/**
 * 將靜態屬性表批量套入 members.byId。
 * 常用於 load save 後補回最新 attribute schema。
 */
export function hydrateMemberAttributes(gameState, memberAttributesById = {}) {
  if (!gameState?.members?.byId) return gameState;

  Object.entries(memberAttributesById).forEach(([id, attrs]) => {
    if (!gameState.members.byId[id]) return;
    gameState.members.byId[id].attributes = {
      ...gameState.members.byId[id].attributes,
      ...attrs,
    };
  });

  return touchGameState(gameState);
}

/**
 * 給未來 resolver / engine 用的小工具。
 */
export function getMember(gameState, memberId) {
  return gameState?.members?.byId?.[String(memberId)] ?? null;
}

export function getStaff(gameState, staffId) {
  return gameState?.staff?.byId?.[String(staffId)] ?? null;
}

export function listMembers(gameState) {
  if (!gameState?.members?.allIds) return [];
  return gameState.members.allIds
    .map((id) => gameState.members.byId[id])
    .filter(Boolean);
}

export function listStaff(gameState) {
  if (!gameState?.staff?.allIds) return [];
  return gameState.staff.allIds
    .map((id) => gameState.staff.byId[id])
    .filter(Boolean);
}

function createSeed() {
  return Math.floor((Date.now() + Math.random() * 999999) % 2147483647);
}

function resolveModeMaxWeeks(difficulty) {
  const mode = String(difficulty ?? DEFAULT_DIFFICULTY).trim().toLowerCase();
  return mode === 'casual' ? CASUAL_MODE_MAX_WEEKS : STORY_MODE_MAX_WEEKS;
}

function resolveStoryArcLabel(difficulty) {
  const mode = String(difficulty ?? DEFAULT_DIFFICULTY).trim().toLowerCase();
  return mode === 'casual' ? 'casualSandbox' : 'mainStory';
}

function cryptoLikeId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

function resolveInitialMemberRuntimeSeeds(options, memberAttributesById, memberContractsById) {
  const explicitSeeds = Array.isArray(options.memberRuntimeSeeds) ? options.memberRuntimeSeeds : [];
  if (explicitSeeds.length > 0) {
    return explicitSeeds.map((seed) => mergeMemberSeedState(seed, memberAttributesById, memberContractsById));
  }

  const canonicalMembers = Array.isArray(options.canonicalMembers) ? options.canonicalMembers : [];
  if (canonicalMembers.length > 0) {
    return canonicalMembers.map((member) =>
      mergeMemberSeedState(
        createMemberRuntimeSeedFromCanonicalMember(member),
        memberAttributesById,
        memberContractsById
      )
    );
  }

  const memberProfiles = Array.isArray(options.memberProfiles) ? options.memberProfiles : [];
  return memberProfiles.map((profile) =>
    createMemberRuntimeSeed(
      profile,
      memberAttributesById[String(profile?.id ?? '')] ?? {},
      memberContractsById[String(profile?.id ?? '')] ?? {}
    )
  );
}

function mergeMemberSeedState(seed, memberAttributesById, memberContractsById) {
  const normalizedSeed = createMemberRuntimeSeed(seed);
  const id = String(normalizedSeed.id ?? normalizedSeed.profile?.id ?? '');

  return {
    ...normalizedSeed,
    attributes: {
      ...normalizedSeed.attributes,
      ...(memberAttributesById[id] ?? {}),
    },
    contract: {
      ...normalizedSeed.contract,
      ...(memberContractsById[id] ?? {}),
    },
  };
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function finiteNumber(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function normalizeStringArray(values = []) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map((value) => String(value ?? '').trim()).filter(Boolean))];
}

function normalizePenlightSeed(penlight = {}, fallbackColors = []) {
  const fallbackObjects = Array.isArray(fallbackColors)
    ? fallbackColors
        .map((hex, index) => {
          const value = String(hex ?? '').trim();
          if (!value) return null;
          return {
            hex: value,
            name_ja: '',
            name_en: '',
            order: index,
          };
        })
        .filter(Boolean)
    : [];

  const colors = Array.isArray(penlight?.colors) && penlight.colors.length > 0
    ? penlight.colors.map((item, index) => normalizePenlightColor(item, index)).filter(Boolean)
    : fallbackObjects;

  const primary = penlight?.primary ?? colors[0]?.hex ?? null;
  const secondary = penlight?.secondary ?? colors[1]?.hex ?? primary;

  return {
    colors,
    primary,
    secondary,
    displayModeHint: penlight?.displayModeHint ?? 'block',
  };
}

function normalizePenlightColor(item, index) {
  if (!item) return null;
  if (typeof item === 'string') {
    const hex = String(item).trim();
    if (!hex) return null;
    return {
      hex,
      name_ja: '',
      name_en: '',
      order: index,
    };
  }

  const hex = String(item.hex ?? item.color ?? '').trim();
  if (!hex) return null;

  return {
    hex,
    name_ja: String(item.name_ja ?? item.name ?? '').trim(),
    name_en: String(item.name_en ?? '').trim(),
    order: Number.isFinite(Number(item.order)) ? Number(item.order) : index,
  };
}

function normalizePersonalitySeed(personality = {}) {
  const sourceTraits = Array.isArray(personality?.traits) ? personality.traits : [];

  return {
    mbtiType: String(personality?.mbtiType ?? '').trim(),
    mbtiSuffix: String(personality?.mbtiSuffix ?? '').trim(),
    mbtiLabel: String(personality?.mbtiLabel ?? '').trim(),
    title: String(personality?.title ?? '').trim(),
    axes: {
      E: toNullableNumber(personality?.axes?.E),
      S: toNullableNumber(personality?.axes?.S),
      T: toNullableNumber(personality?.axes?.T),
      J: toNullableNumber(personality?.axes?.J),
      A: toNullableNumber(personality?.axes?.A),
    },
    traits: sourceTraits.map((item) => {
      if (typeof item === 'string') {
        return {
          key: '',
          label: item.trim(),
          text: '',
        };
      }

      return {
        key: String(item?.key ?? '').trim(),
        label: String(item?.label ?? '').trim(),
        text: String(item?.text ?? '').trim(),
      };
    }),
    analysis: String(personality?.analysis ?? '').trim(),
  };
}

function normalizeMediaSeed(media = {}, fallbackImage = '') {
  const gallery = Array.isArray(media?.gallery) ? media.gallery.map((item) => clonePlainValue(item)) : [];
  const portraitUrl = String(media?.portraitUrl ?? fallbackImage ?? '').trim();
  const avatarUrl = String(media?.avatarUrl ?? portraitUrl).trim();

  return {
    portraitUrl,
    avatarUrl,
    gallery,
  };
}

function normalizeSourceSeed(source = {}, fallbackSourceTags = []) {
  return {
    schemaVersion: String(source?.schemaVersion ?? '').trim(),
    sourceTags: normalizeStringArray(source?.sourceTags ?? fallbackSourceTags),
    fieldSources: { ...(source?.fieldSources ?? {}) },
    notes: normalizeStringArray(source?.notes),
  };
}

function normalizeGameplaySeed(gameplay = {}) {
  return {
    hiddenTraitSeeds: normalizeStringArray(gameplay?.hiddenTraitSeeds),
    chemistryTags: normalizeStringArray(gameplay?.chemistryTags),
    fanAffinityHints: normalizeStringArray(gameplay?.fanAffinityHints),
  };
}

function normalizeRelationsSeed(relations = {}) {
  return {
    bonds: normalizeRelationMap(relations?.bonds),
    rivals: normalizeRelationMap(relations?.rivals),
    mentors: normalizeStringArray(relations?.mentors),
    mentees: normalizeStringArray(relations?.mentees),
  };
}

function normalizeRelationMap(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.entries(value).reduce((map, [key, relationValue]) => {
    const id = String(key ?? '').trim();
    if (!id) return map;
    map[id] = clonePlainValue(relationValue);
    return map;
  }, {});
}

function normalizeMarketSeed(market = {}) {
  const defaultMarket = createDefaultMemberMarketState();

  return {
    ...market,
    formatExp: {
      ...defaultMarket.formatExp,
      ...(market?.formatExp ?? {}),
    },
    segmentAffinity: {
      ...defaultMarket.segmentAffinity,
      ...(market?.segmentAffinity ?? {}),
    },
  };
}

function normalizeSeasonalSeed(seasonal = {}) {
  const defaults = createDefaultMemberSeasonalState();

  return {
    ...defaults,
    ...seasonal,
    recentWorkload: toFiniteNumber(seasonal?.recentWorkload, defaults.recentWorkload),
    recentAppearances: toFiniteNumber(seasonal?.recentAppearances, defaults.recentAppearances),
    recentGoodsUsage: toFiniteNumber(seasonal?.recentGoodsUsage, defaults.recentGoodsUsage),
    recentSingleExposure: toFiniteNumber(seasonal?.recentSingleExposure, defaults.recentSingleExposure),
    recentMediaExposure: toFiniteNumber(seasonal?.recentMediaExposure, defaults.recentMediaExposure),
    consecutiveTrainingWeeks: toFiniteNumber(
      seasonal?.consecutiveTrainingWeeks,
      defaults.consecutiveTrainingWeeks
    ),
    consecutiveLiveWeeks: toFiniteNumber(seasonal?.consecutiveLiveWeeks, defaults.consecutiveLiveWeeks),
    lastMajorPushAtTick:
      seasonal?.lastMajorPushAtTick == null ? defaults.lastMajorPushAtTick : seasonal.lastMajorPushAtTick,
  };
}

function normalizeQueuesSeed(queues = {}) {
  const defaults = createDefaultMemberQueues();

  return {
    ...defaults,
    ...queues,
    scheduledJobs: normalizeQueueItems(queues?.scheduledJobs),
    scheduledTraining: normalizeQueueItems(queues?.scheduledTraining),
    pendingEvents: normalizeQueueItems(queues?.pendingEvents),
  };
}

function toNullableNumber(value) {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toFiniteNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeQueueItems(values = []) {
  return Array.isArray(values) ? values.map((item) => clonePlainValue(item)) : [];
}

function clonePlainValue(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export default {
  GAME_STATE_VERSION,
  DEFAULT_DATE,
  DEFAULT_FUNDS,
  DEFAULT_FAN_TRUST,
  DEFAULT_REPUTATION,
  DEFAULT_BOARD_TRUST,
  DEFAULT_GOODWILL,
  DEFAULT_DIFFICULTY,
  STORY_MODE_MAX_WEEKS,
  CASUAL_MODE_MAX_WEEKS,
  PRODUCER_STAT_MAX,
  PRODUCER_CORE_STATS,
  PRODUCER_BACKGROUND_PRESETS,
  createDefaultFanSegments,
  createDefaultProducerProfile,
  createEmptyProducerStats,
  resolveProducerBackground,
  normalizeProducerProfile,
  applyProducerSetup,
  reopenProducerSetup,
  buildProducerSummary,
  createDefaultMemberStatus,
  createDefaultMemberSeasonalState,
  createDefaultMemberContract,
  createDefaultMemberMarketState,
  createMemberRuntimeSeed,
  createMemberRuntimeSeedFromCanonicalMember,
  createMemberRuntime,
  createStaffRuntime,
  createDefaultFacilities,
  createDefaultScheduleState,
  createDefaultMemberQueues,
  createDefaultSingleState,
  createDefaultGoodsState,
  createDefaultRecruitmentState,
  createDefaultPromotionRoomState,
  createDefaultFinanceState,
  createDefaultHardcoreRecordsState,
  createDefaultRecordsState,
  createDefaultFlagsState,
  createInitialGameState,
  cloneGameState,
  touchGameState,
  hydrateMemberAttributes,
  getMember,
  getStaff,
  listMembers,
  listStaff,
};

