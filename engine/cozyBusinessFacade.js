/**
 * AKB Producer - Cozy V2 business proposal adapter.
 *
 * A business proposal is a small, same-week action. It intentionally does not
 * advance the world tick/date and it never calls the legacy weekly engine.
 * The caller may preview freely, but only one proposal can be committed for a
 * given meta.tick. All state changes go through runtime.setState().
 */

import {
  cloneGameState,
  getMember,
  listMembers,
} from '../state/gameState.js';
import {
  createSeededRng,
  normalizeGlobalState,
} from './tickEngine.js';
import {
  FINANCE_CURRENCY,
  FINANCE_DIRECTION,
  FINANCE_ENGINE_VERSION,
  FINANCE_ENTRY_STATUS,
  FINANCE_STREAM,
  refreshFinanceSummary,
} from './financeEngine.js';

export const COZY_BUSINESS_FACADE_VERSION = '0.2.0';

export const COZY_BUSINESS_PROJECT = Object.freeze({
  PROMOTION: 'promotion',
  JOB: 'job',
  GOODS: 'goods',
});

export const COZY_BUSINESS_DIRECTIONS = Object.freeze({
  promotion: Object.freeze(['sns', 'magazine', 'local_event']),
  job: Object.freeze(['tv_variety', 'radio', 'fashion']),
  goods: Object.freeze(['towel', 'tshirt', 'photo_set']),
});

const MAX_FUNDS = 999999999;
const MAX_FANS = 999999999;
const BUSINESS_LOG_LIMIT = 104;
const INVALID_MEMBER_STATUSES = new Set(['graduated', 'inactive', 'retired', 'suspended']);

const OUTCOMES = Object.freeze({
  standout: Object.freeze({
    label: '大受注目',
    fansMultiplier: 1.4,
    revenueMultiplier: 1.3,
    reputationMultiplier: 1.25,
    marketMultiplier: 1.3,
    trustBonus: 0.5,
    fatigueBonus: -1,
    reaction: 'celebrate',
  }),
  warm: Object.freeze({
    label: '穩定回響',
    fansMultiplier: 1,
    revenueMultiplier: 1,
    reputationMultiplier: 1,
    marketMultiplier: 1,
    trustBonus: 0,
    fatigueBonus: 0,
    reaction: 'pleased',
  }),
  quiet: Object.freeze({
    label: '反應平淡',
    fansMultiplier: 0.55,
    revenueMultiplier: 0.68,
    reputationMultiplier: 0.65,
    marketMultiplier: 0.7,
    trustBonus: -0.7,
    fatigueBonus: 2,
    reaction: 'worried',
  }),
});

const PROJECT_LABELS = Object.freeze({
  promotion: '營業推廣',
  job: '外部通告',
  goods: '周邊企劃',
});

const DIRECTION_CONFIG = Object.freeze({
  promotion: Object.freeze({
    sns: direction({
      label: 'SNS 短片',
      description: '用一段自然短片接觸新觀眾。',
      effectHint: 'SNS飯、新規飯、媒體熱度',
      upfrontCost: 260000,
      grossRevenue: 0,
      fans: 520,
      trust: 0.2,
      reputation: 1.2,
      stamina: -6,
      fatigue: 5,
      fame: 1.8,
      mediaHeat: 6,
      merchPower: 0.3,
      salesMomentum: 1,
      formatKey: 'shortVideo',
      formatExp: 1.4,
      mediaExposure: 4,
      goodsUsage: 0,
      fitKeys: ['sns_skill', 'popularity', 'fan_service', 'visual_marketability'],
      segments: { sns: 0.55, newFans: 0.3, overseas: 0.15 },
      segmentTrust: 0.2,
      segmentRetention: 0.2,
      segmentWallet: 0,
      propCue: 'phone',
      unlockLabel: '本週 SNS 熱門通知',
      unlockType: 'phone',
    }),
    magazine: direction({
      label: '時尚雜誌',
      description: '用一輯清爽照片留下完整印象。',
      effectHint: '女飯、新規飯、知名度',
      upfrontCost: 420000,
      grossRevenue: 0,
      fans: 360,
      trust: 0.5,
      reputation: 1.6,
      stamina: -8,
      fatigue: 6,
      fame: 3,
      mediaHeat: 4,
      merchPower: 1,
      salesMomentum: 0.8,
      formatKey: 'magazine',
      formatExp: 1.8,
      mediaExposure: 5,
      goodsUsage: 0,
      fitKeys: ['visual_marketability', 'expression', 'commercial_value', 'professionalism'],
      segments: { female: 0.45, newFans: 0.35, veteran: 0.2 },
      segmentTrust: 0.35,
      segmentRetention: 0.25,
      segmentWallet: 0,
      propCue: 'newspaper',
      unlockLabel: '成員雜誌剪報',
      unlockType: 'newspaper',
    }),
    local_event: direction({
      label: '地區活動',
      description: '在近距離活動與街坊慢慢建立信任。',
      effectHint: '劇場派、神推、飯信任',
      upfrontCost: 190000,
      grossRevenue: 0,
      fans: 250,
      trust: 1.1,
      reputation: 0.7,
      stamina: -11,
      fatigue: 9,
      fame: 1.5,
      mediaHeat: 1.7,
      merchPower: 1.2,
      salesMomentum: 0.8,
      formatKey: 'generic',
      formatExp: 1.1,
      mediaExposure: 1.8,
      goodsUsage: 1,
      fitKeys: ['talk', 'fan_service', 'consistency', 'professionalism'],
      segments: { theater: 0.5, kamiOshi: 0.3, veteran: 0.2 },
      segmentTrust: 0.65,
      segmentRetention: 0.55,
      segmentWallet: 0,
      propCue: ['stage_lights', 'towel'],
      unlockLabel: '地區活動紀念照',
      unlockType: 'stage_lights',
    }),
  }),
  job: Object.freeze({
    tv_variety: direction({
      label: '電視綜藝',
      description: '用反應與談話力爭取大眾注意。',
      effectHint: '通告收入、大眾曝光、體力消耗',
      upfrontCost: 60000,
      grossRevenue: 650000,
      fans: 650,
      trust: 0.1,
      reputation: 2.2,
      stamina: -16,
      fatigue: 13,
      fame: 4,
      mediaHeat: 6,
      merchPower: 0.6,
      salesMomentum: 1.8,
      formatKey: 'tvVariety',
      formatExp: 2.2,
      mediaExposure: 7,
      goodsUsage: 0,
      fitKeys: ['variety_sense', 'talk', 'live_adaptability', 'professionalism'],
      segments: { newFans: 0.4, sns: 0.35, dd: 0.25 },
      segmentTrust: 0.1,
      segmentRetention: 0.15,
      segmentWallet: 0,
      propCue: 'stage_lights',
      unlockLabel: '電視錄影紀念卡',
      unlockType: 'stage_lights',
    }),
    radio: direction({
      label: '電台訪問',
      description: '用聲音與說話節奏陪伴熟悉的飯。',
      effectHint: '穩定收入、古參飯、神推',
      upfrontCost: 30000,
      grossRevenue: 310000,
      fans: 240,
      trust: 0.6,
      reputation: 1,
      stamina: -9,
      fatigue: 7,
      fame: 1.5,
      mediaHeat: 2.6,
      merchPower: 0.3,
      salesMomentum: 0.5,
      formatKey: 'radio',
      formatExp: 2,
      mediaExposure: 4.5,
      goodsUsage: 0,
      fitKeys: ['talk', 'consistency', 'fan_service', 'expression'],
      segments: { veteran: 0.35, kamiOshi: 0.35, theater: 0.3 },
      segmentTrust: 0.4,
      segmentRetention: 0.45,
      segmentWallet: 0,
      propCue: 'phone',
      unlockLabel: '電台節目錄音通知',
      unlockType: 'phone',
    }),
    fashion: direction({
      label: '服裝品牌拍攝',
      description: '讓成員以新造型出現在城市裡。',
      effectHint: '品牌收入、女飯、海外飯',
      upfrontCost: 80000,
      grossRevenue: 500000,
      fans: 450,
      trust: 0.2,
      reputation: 1.8,
      stamina: -13,
      fatigue: 10,
      fame: 3.4,
      mediaHeat: 4.2,
      merchPower: 2,
      salesMomentum: 1.8,
      formatKey: 'brand',
      formatExp: 2,
      mediaExposure: 5.5,
      goodsUsage: 1,
      fitKeys: ['visual_marketability', 'commercial_value', 'expression', 'professionalism'],
      segments: { female: 0.5, newFans: 0.3, overseas: 0.2 },
      segmentTrust: 0.2,
      segmentRetention: 0.25,
      segmentWallet: 0,
      propCue: 'tshirt',
      unlockLabel: '品牌拍攝樣衣',
      unlockType: 'tshirt',
    }),
  }),
  goods: Object.freeze({
    towel: direction({
      label: '成員推巾',
      description: '做一款劇場裡一眼認得的應援推巾。',
      effectHint: '周邊收入、劇場派、神推',
      upfrontCost: 400000,
      grossRevenue: 590000,
      fans: 160,
      trust: 0.7,
      reputation: 0.4,
      stamina: -4,
      fatigue: 3,
      fame: 0.7,
      mediaHeat: 0.4,
      merchPower: 5,
      salesMomentum: 4,
      formatKey: 'photo',
      formatExp: 0.5,
      mediaExposure: 0.5,
      goodsUsage: 6,
      fitKeys: ['fan_service', 'stage_presence', 'popularity', 'visual_marketability'],
      segments: { theater: 0.45, kamiOshi: 0.4, veteran: 0.15 },
      segmentTrust: 0.35,
      segmentRetention: 0.55,
      segmentWallet: -3,
      propCue: 'towel',
      unlockLabel: '第一款成員推巾',
      unlockType: 'towel',
    }),
    tshirt: direction({
      label: '紀念 T-shirt',
      description: '以日常也能穿的圖案延伸團體形象。',
      effectHint: '周邊收入、女飯、海外飯',
      upfrontCost: 620000,
      grossRevenue: 920000,
      fans: 270,
      trust: 0.2,
      reputation: 0.8,
      stamina: -6,
      fatigue: 5,
      fame: 1,
      mediaHeat: 1,
      merchPower: 6,
      salesMomentum: 5.5,
      formatKey: 'brand',
      formatExp: 0.8,
      mediaExposure: 1,
      goodsUsage: 8,
      fitKeys: ['visual_marketability', 'commercial_value', 'popularity', 'fan_service'],
      segments: { female: 0.35, dd: 0.35, overseas: 0.3 },
      segmentTrust: 0.1,
      segmentRetention: 0.25,
      segmentWallet: -5,
      propCue: 'tshirt',
      unlockLabel: '第一件紀念 T-shirt',
      unlockType: 'tshirt',
    }),
    photo_set: direction({
      label: '生寫真套裝',
      description: '用一組有故事感的照片收藏今週。',
      effectHint: '神推、新規飯、周邊力',
      upfrontCost: 520000,
      grossRevenue: 790000,
      fans: 340,
      trust: -0.2,
      reputation: 1,
      stamina: -9,
      fatigue: 7,
      fame: 2,
      mediaHeat: 2.2,
      merchPower: 6.5,
      salesMomentum: 5.2,
      formatKey: 'photo',
      formatExp: 1.4,
      mediaExposure: 2,
      goodsUsage: 9,
      fitKeys: ['expression', 'visual_marketability', 'fan_service', 'professionalism'],
      segments: { kamiOshi: 0.45, newFans: 0.3, sns: 0.25 },
      segmentTrust: -0.1,
      segmentRetention: 0.35,
      segmentWallet: -4.5,
      propCue: ['newspaper', 'phone'],
      unlockLabel: '第一套成員生寫真',
      unlockType: 'newspaper',
    }),
  }),
});

const PROJECTS = Object.freeze([
  Object.freeze({
    id: 'promotion',
    label: PROJECT_LABELS.promotion,
    description: '花一筆預算，把成員介紹給新觀眾。',
    effectHint: '曝光與飯圈擴張',
  }),
  Object.freeze({
    id: 'job',
    label: PROJECT_LABELS.job,
    description: '接受一個場外通告，換取收入與經驗。',
    effectHint: '收入、知名度與疲勞',
  }),
  Object.freeze({
    id: 'goods',
    label: PROJECT_LABELS.goods,
    description: '將本週回憶變成可以收藏的物件。',
    effectHint: '周邊力、收入與飯信任',
  }),
]);

const RESULT_STORIES = Object.freeze({
  promotion: Object.freeze({
    standout: Object.freeze({ headline: '宣傳畫面被新觀眾接力分享', detail: '原本只打算做一次曝光，最後連不熟悉團體的人也記住了她。' }),
    warm: Object.freeze({ headline: '一張好畫面留下了名字', detail: '話題沒有喧鬧爆發，但願意再看一次的人確實多了。' }),
    quiet: Object.freeze({ headline: '宣傳來得比預期安靜', detail: '重點沒有完全傳出去，團隊已記下下一次要改的地方。' }),
  }),
  job: Object.freeze({
    standout: Object.freeze({ headline: '收錄結束後收到下一次邀請', detail: '現場反應自然又穩定，工作人員主動留下了聯絡方式。' }),
    warm: Object.freeze({ headline: '通告安穩完成', detail: '成員守住自己的部分，也累積了一次可用的場外經驗。' }),
    quiet: Object.freeze({ headline: '鏡頭前還差半步', detail: '表現未算突出，但她把不熟悉的流程完整走完了。' }),
  }),
  goods: Object.freeze({
    standout: Object.freeze({ headline: '周邊在攤位前很快售罄', detail: '設計與成員氣質剛好對上，飯拿到實物後仍在互相分享。' }),
    warm: Object.freeze({ headline: '第一批周邊穩定售出', detail: '沒有搶購混亂，喜歡這件物品的人都好好帶走了一份。' }),
    quiet: Object.freeze({ headline: '貨架上還留下幾份', detail: '銷量未如預期，但團隊看清楚了飯真正想收藏的方向。' }),
  }),
});

const MEMBER_QUOTES = Object.freeze({
  standout: Object.freeze([
    '原來場外工作都可以令人記住我，我想再試多一步。',
    '見到大家真係拎住成品嗰刻，我先覺得今次企劃完成咗。',
  ]),
  warm: Object.freeze([
    '今日做得到嘅部分，我會好好記住。',
    '節奏幾舒服，下次我想再自然一點。',
  ]),
  quiet: Object.freeze([
    '未算做到最好，不過我知道下一次要改邊度。',
    '俾我整理一下，下一次我會更有準備。',
  ]),
});

export class CozyBusinessProposalError extends Error {
  constructor(validation) {
    super(validation?.errors?.[0] || 'The cozy business proposal is invalid.');
    this.name = 'CozyBusinessProposalError';
    this.validation = validation;
  }
}

/**
 * Create the Cozy V2 business adapter around an existing app runtime.
 *
 * Canonical plan:
 *   { project: 'promotion'|'job'|'goods', memberId, direction }
 */
export function createCozyBusinessFacade(runtime, options = {}) {
  assertRuntime(runtime);
  const seedOverride = options.seed;

  return Object.freeze({
    version: COZY_BUSINESS_FACADE_VERSION,

    hasActionAvailable() {
      return isBusinessActionAvailable(readRuntimeState(runtime));
    },

    getBoard() {
      return buildBusinessBoard(readRuntimeState(runtime));
    },

    previewProposal(plan = {}) {
      const state = readRuntimeState(runtime);
      const validation = validateBusinessProposal(state, plan);
      if (!validation.valid) return createInvalidPreview(validation);
      return buildProposalPreview(state, validation.plan, validation.warnings);
    },

    resolveProposal(plan = {}) {
      const state = readRuntimeState(runtime);
      const validation = validateBusinessProposal(state, plan);
      if (!validation.valid) throw new CozyBusinessProposalError(validation);

      const simulation = simulateBusinessProposal(state, validation.plan, seedOverride, validation.warnings);
      commitRuntimeState(runtime, simulation.nextState);
      return simulation.result;
    },
  });
}

export function normalizeBusinessProposal(plan = {}) {
  const source = plan && typeof plan === 'object' ? plan : {};
  return {
    project: clean(source.project ?? source.projectId ?? source.type).toLowerCase(),
    memberId: clean(source.memberId ?? source.focusMemberId),
    direction: clean(source.direction ?? source.directionId ?? source.optionId).toLowerCase(),
  };
}

export function validateBusinessProposal(gameState, plan = {}) {
  const normalized = normalizeBusinessProposal(plan);
  const issues = [];
  const warnings = [];
  const config = directionConfig(normalized.project, normalized.direction);

  if (!isProducerReady(gameState)) {
    issues.push(issue('PRODUCER_NOT_READY', 'producer', '請先完成製作人建檔。'));
  }
  if (businessActionUsedAtCurrentTick(gameState)) {
    issues.push(issue('BUSINESS_ACTION_ALREADY_USED', 'project', '本週已完成一項場外企劃。'));
  }
  if (!DIRECTION_CONFIG[normalized.project]) {
    issues.push(issue('INVALID_PROJECT', 'project', '請選擇一個商務分類。'));
  }
  if (DIRECTION_CONFIG[normalized.project] && !config) {
    issues.push(issue('INVALID_DIRECTION', 'direction', '請選擇這個分類內的有效方向。'));
  }
  if (!normalized.memberId) {
    issues.push(issue('MEMBER_REQUIRED', 'memberId', '請選擇一位焦點成員。'));
  }

  const member = normalized.memberId ? getMember(gameState, normalized.memberId) : null;
  if (normalized.memberId && !member) {
    issues.push(issue('MEMBER_NOT_FOUND', 'memberId', '找不到所選成員。'));
  } else if (member && !isSelectableMember(member)) {
    issues.push(issue('MEMBER_UNAVAILABLE', 'memberId', '這位成員目前不能參與場外企劃。'));
  }

  if (config && number(gameState?.global?.funds, 0) < config.upfrontCost) {
    issues.push(issue('INSUFFICIENT_FUNDS', 'project', `企劃需要先預留 ¥${formatNumber(config.upfrontCost)}。`));
  }
  if (member) {
    const stamina = clamp(number(member?.status?.stamina, 100), 0, 100);
    if (number(member?.status?.injuryDays, 0) > 0) {
      warnings.push('成員仍在休養，正式效果會較保守。');
    }
    if (stamina < 30) {
      warnings.push('成員體力偏低，完成後可能需要休息。');
    }
    if (config && stamina + config.stamina <= 15) {
      warnings.push('這項企劃會令成員接近體力下限。');
    }
  }

  return {
    valid: issues.length === 0,
    plan: normalized,
    issues,
    errors: issues.map((item) => item.message),
    warnings: uniqueStrings(warnings),
  };
}

export function buildBusinessBoard(gameState) {
  const tick = currentTick(gameState);
  const members = listMembers(gameState).filter(isSelectableMember);
  const recommendationsByProject = Object.fromEntries(
    PROJECTS.map((project) => [
      project.id,
      recommendMembers(members, project.id, 3),
    ])
  );
  const projects = PROJECTS.map((project) => ({
    ...project,
    recommendedMembers: recommendationsByProject[project.id].map((item) => clonePlain(item)),
    recommendedMemberIds: recommendationsByProject[project.id].map((item) => item.id),
    directions: Object.entries(DIRECTION_CONFIG[project.id]).map(([id, config]) => ({
      id,
      label: config.label,
      description: config.description,
      effectHint: config.effectHint,
      upfrontCost: config.upfrontCost,
      expectedGrossRevenue: config.grossRevenue,
      propCue: clonePlain(config.propCue),
    })),
  }));
  const directionsByProject = Object.fromEntries(
    projects.map((project) => [project.id, project.directions.map((item) => ({ ...item }))])
  );
  const focusMembers = uniqueRecommendedMembers(recommendationsByProject);
  const recommendedMembers = recommendationsByProject.promotion.map((item) => clonePlain(item));
  const defaultsByProject = Object.fromEntries(projects.map((project) => [project.id, {
    project: project.id,
    direction: project.directions[0]?.id ?? '',
    memberId: recommendationsByProject[project.id][0]?.id ?? '',
  }]));

  return {
    version: COZY_BUSINESS_FACADE_VERSION,
    tick,
    week: tick + 1,
    date: clean(gameState?.meta?.date),
    producerReady: isProducerReady(gameState),
    available: isBusinessActionAvailable(gameState),
    usedAtTick: readUsedAtTick(gameState),
    objective: isProducerReady(gameState)
      ? (businessActionUsedAtCurrentTick(gameState)
          ? { id: 'business-complete', title: '本週場外企劃已完成', detail: '下一週會再有一個新機會。' }
          : { id: 'choose-one-business-action', title: '今週只做好一項場外企劃', detail: '揀一個分類、一個方向同一位成員。' })
      : { id: 'complete-producer-setup', title: '先完成製作人建檔', detail: '完成建檔後才可以安排商務企劃。' },
    resources: boardResourceSnapshot(gameState),
    projects,
    projectOptions: projects,
    directionsByProject,
    focusMembers,
    focusMembersByProject: recommendationsByProject,
    recommendedMembers,
    recommendationsByProject,
    recommendedMembersByProject: recommendationsByProject,
    options: {
      projects,
      directionsByProject,
      focusMembers,
      focusMembersByProject: recommendationsByProject,
      recommendationsByProject,
    },
    defaults: { ...defaultsByProject.promotion },
    defaultsByProject,
  };
}

function buildProposalPreview(gameState, plan, validationWarnings = []) {
  const member = getMember(gameState, plan.memberId);
  const config = directionConfig(plan.project, plan.direction);
  const fit = memberDirectionFit(member, config);
  const expectedTier = fit >= 14 ? 'standout' : fit >= 9 ? 'warm' : 'quiet';
  const expectedOutcome = OUTCOMES[expectedTier];
  const before = resourceSnapshot(gameState, member);
  const estimate = calculateRequestedChanges(config, expectedOutcome);
  const estimatedAfter = projectSnapshot(before, estimate, config);
  const resourceChanges = buildResourceChanges(before, estimatedAfter, true);
  const range = buildEstimateRange(config, before);
  const memberName = displayMemberName(member);
  const propCue = clonePlain(config.propCue);
  const sceneCue = buildSceneCue({
    plan,
    member,
    reaction: 'neutral',
    propCue,
    headline: `${config.label}提案已整理`,
    eyebrow: `${PROJECT_LABELS[plan.project]}・提案確認`,
    preview: true,
  });

  return {
    version: COZY_BUSINESS_FACADE_VERSION,
    valid: true,
    errors: [],
    issues: [],
    warnings: uniqueStrings(validationWarnings),
    tick: currentTick(gameState),
    date: clean(gameState?.meta?.date),
    plan: { ...plan },
    headline: `${config.label}提案已整理`,
    summary: `${memberName} 會成為今週焦點；正式結果會在執行後揭曉。`,
    fit: {
      score: round1(fit),
      label: fit >= 14 ? '相當合適' : fit >= 9 ? '可以一試' : '需要照顧',
    },
    resourceChanges,
    estimatedResourceChanges: resourceChanges,
    estimateRange: range,
    metrics: buildDisplayMetrics(resourceChanges, true),
    memberMoment: null,
    unlocks: [],
    domainEvents: [],
    sceneCue,
    cue: sceneCue,
  };
}

function simulateBusinessProposal(sourceState, plan, seedOverride, validationWarnings = []) {
  const nextState = cloneGameState(sourceState);
  const member = getMember(nextState, plan.memberId);
  const config = directionConfig(plan.project, plan.direction);
  const tick = currentTick(nextState);
  const before = resourceSnapshot(nextState, member);
  const rng = createProposalRng(nextState, plan, seedOverride);
  const outcome = resolveOutcome(nextState, member, config, rng);
  const requested = calculateRequestedChanges(config, outcome);
  const story = RESULT_STORIES[plan.project][outcome.tier];

  applyGlobalChanges(nextState, requested);
  applyFanSegmentChanges(nextState, config, requested.fans, outcome);
  applyMemberChanges(member, config, outcome);
  normalizeTouchedState(nextState, member);

  const after = resourceSnapshot(nextState, member);
  const resourceChanges = buildResourceChanges(before, after, false);
  const warnings = [...validationWarnings];
  if (after.stamina <= 25) warnings.push('焦點成員體力已偏低，下一個安排宜留白休息。');
  if (plan.project === 'goods' && resourceChanges.funds < 0) warnings.push('今次周邊未能收回全部製作費。');

  const memberMoment = buildMemberMoment(member, plan, outcome, rng);
  const unlocks = buildUnlocks(nextState, plan, config, member, outcome);
  const sceneCue = buildSceneCue({
    plan,
    member,
    reaction: memberMoment.reaction,
    propCue: config.propCue,
    headline: story.headline,
    eyebrow: `${PROJECT_LABELS[plan.project]}・${outcome.label}`,
  });
  const summary = buildResultSummary(plan, config, member, outcome, resourceChanges);
  const domainEvents = buildDomainEvents({
    tick,
    date: clean(nextState?.meta?.date),
    plan,
    outcome,
    headline: story.headline,
    resourceChanges,
    memberMoment,
    unlocks,
    sceneCue,
  });
  const result = {
    version: COZY_BUSINESS_FACADE_VERSION,
    valid: true,
    tick,
    date: clean(nextState?.meta?.date),
    plan: { ...plan },
    outcome: outcome.tier,
    outcomeDetail: {
      tier: outcome.tier,
      label: outcome.label,
      score: outcome.score,
    },
    headline: story.headline,
    headlineDetail: story.detail,
    summary,
    resourceChanges,
    metrics: buildDisplayMetrics(resourceChanges, false),
    memberMoment,
    unlocks,
    warnings: uniqueStrings(warnings),
    domainEvents,
    sceneCue,
    cue: sceneCue,
  };

  result.compatibilityProjection = appendLegacyCompatibilityProjection(nextState, result, {
    config,
    member,
    outcome,
  });
  persistBusinessState(nextState, result);
  return { nextState, result };
}

function resolveOutcome(gameState, member, config, rng) {
  const fit = memberDirectionFit(member, config);
  const stamina = clamp(number(member?.status?.stamina, 100), 0, 100);
  const morale = clamp(number(member?.status?.morale, 80), 0, 100);
  const confidence = clamp(number(member?.status?.confidence, 70), 0, 100);
  const producerPr = clamp(number(gameState?.producer?.stats?.businessPr, 0), 0, 20);
  const injuryPenalty = number(member?.status?.injuryDays, 0) > 0 ? 13 : 0;
  const roll = rng.nextInt(-10, 10);
  const score = Math.round(clamp(
    48 +
      (fit - 10) * 2.2 +
      (stamina - 50) * 0.11 +
      (morale - 50) * 0.06 +
      (confidence - 50) * 0.05 +
      (producerPr - 10) * 0.75 +
      roll -
      injuryPenalty,
    15,
    95
  ));
  const tier = score >= 74 ? 'standout' : score >= 50 ? 'warm' : 'quiet';
  return {
    tier,
    score,
    fit: round1(fit),
    roll,
    ...OUTCOMES[tier],
  };
}

function calculateRequestedChanges(config, outcome) {
  return {
    funds: Math.round(config.grossRevenue * outcome.revenueMultiplier - config.upfrontCost),
    fans: Math.max(0, Math.round(config.fans * outcome.fansMultiplier)),
    trust: round1(config.trust + outcome.trustBonus),
    reputation: round1(config.reputation * outcome.reputationMultiplier),
    stamina: round1(config.stamina),
    fatigue: round1(config.fatigue + outcome.fatigueBonus),
    fame: round1(config.fame * outcome.marketMultiplier),
    mediaHeat: round1(config.mediaHeat * outcome.marketMultiplier),
    merchPower: round1(config.merchPower * outcome.marketMultiplier),
    salesMomentum: round1(config.salesMomentum * outcome.marketMultiplier),
    formatExp: round1(config.formatExp * outcome.marketMultiplier),
  };
}

function applyGlobalChanges(gameState, requested) {
  gameState.global = isObject(gameState.global) ? gameState.global : {};
  gameState.global.funds = clamp(
    Math.round(number(gameState.global.funds, 0) + requested.funds),
    0,
    MAX_FUNDS
  );
  gameState.global.fanTrust = round1(clamp(
    number(gameState.global.fanTrust, 0) + requested.trust,
    0,
    100
  ));
  gameState.global.reputation = round1(clamp(
    number(gameState.global.reputation, 0) + requested.reputation,
    0,
    100
  ));
}

function applyFanSegmentChanges(gameState, config, fanDelta, outcome) {
  gameState.fanbase = isObject(gameState.fanbase) ? gameState.fanbase : {};
  gameState.fanbase.segments = isObject(gameState.fanbase.segments) ? gameState.fanbase.segments : {};
  const segmentEntries = Object.entries(config.segments);
  const availableDelta = Math.min(
    Math.max(0, Math.round(fanDelta)),
    Math.max(0, MAX_FANS - totalFans(gameState))
  );
  let assigned = 0;

  segmentEntries.forEach(([key, weight], index) => {
    const segment = ensureSegment(gameState, key);
    const share = index === segmentEntries.length - 1
      ? availableDelta - assigned
      : Math.max(0, Math.round(availableDelta * number(weight, 0)));
    assigned += share;
    segment.size = Math.round(clamp(number(segment.size, 0) + share, 0, MAX_FANS));
    segment.trust = round1(clamp(
      number(segment.trust, 50) + config.segmentTrust + outcome.trustBonus * 0.35,
      0,
      100
    ));
    segment.retention = round1(clamp(
      number(segment.retention, 50) + config.segmentRetention + (outcome.tier === 'standout' ? 0.35 : 0),
      0,
      100
    ));
    segment.wallet = round1(clamp(
      number(segment.wallet, 100) + config.segmentWallet * outcome.marketMultiplier,
      0,
      200
    ));
  });
}

function applyMemberChanges(member, config, outcome) {
  member.status = isObject(member.status) ? member.status : {};
  member.market = isObject(member.market) ? member.market : {};
  member.market.formatExp = isObject(member.market.formatExp) ? member.market.formatExp : {};
  member.market.segmentAffinity = isObject(member.market.segmentAffinity) ? member.market.segmentAffinity : {};
  member.seasonal = isObject(member.seasonal) ? member.seasonal : {};

  const requested = calculateRequestedChanges(config, outcome);
  member.status.stamina = round1(clamp(number(member.status.stamina, 100) + requested.stamina, 0, 100));
  member.status.fatigue = round1(clamp(number(member.status.fatigue, 0) + requested.fatigue, 0, 100));
  member.status.hiddenFatigue = round1(clamp(
    number(member.status.hiddenFatigue, 0) + (requested.fatigue >= 12 ? 1.5 : requested.fatigue >= 8 ? 0.5 : -0.3),
    0,
    100
  ));
  member.status.morale = round1(clamp(
    number(member.status.morale, 80) + (outcome.tier === 'standout' ? 2 : outcome.tier === 'quiet' ? -1 : 0.5),
    0,
    100
  ));
  member.status.confidence = round1(clamp(
    number(member.status.confidence, 70) + (outcome.tier === 'standout' ? 2.5 : outcome.tier === 'quiet' ? -1.5 : 1),
    0,
    100
  ));

  member.market.fame = round1(clamp(number(member.market.fame, 0) + requested.fame, 0, 200));
  member.market.mediaHeat = round1(clamp(number(member.market.mediaHeat, 0) + requested.mediaHeat, 0, 200));
  member.market.merchPower = round1(clamp(number(member.market.merchPower, 0) + requested.merchPower, 0, 200));
  member.market.salesMomentum = round1(clamp(number(member.market.salesMomentum, 0) + requested.salesMomentum, 0, 200));
  member.market.formatExp[config.formatKey] = round1(clamp(
    number(member.market.formatExp[config.formatKey], 0) + requested.formatExp,
    0,
    100
  ));

  Object.keys(config.segments).forEach((key) => {
    member.market.segmentAffinity[key] = round1(clamp(
      number(member.market.segmentAffinity[key], 0) + 0.8 * outcome.marketMultiplier,
      0,
      200
    ));
  });

  member.seasonal.recentMediaExposure = round1(clamp(
    number(member.seasonal.recentMediaExposure, 0) + config.mediaExposure * outcome.marketMultiplier,
    0,
    100
  ));
  member.seasonal.recentGoodsUsage = round1(clamp(
    number(member.seasonal.recentGoodsUsage, 0) + config.goodsUsage * outcome.marketMultiplier,
    0,
    100
  ));
  member.seasonal.recentWorkload = round1(clamp(
    number(member.seasonal.recentWorkload, 0) + Math.max(0, -config.stamina),
    0,
    100
  ));
  member.seasonal.recentAppearances = Math.round(clamp(
    number(member.seasonal.recentAppearances, 0) + 1,
    0,
    100
  ));
}

function normalizeTouchedState(gameState, member) {
  normalizeGlobalState(gameState);
  gameState.global.funds = Math.round(clamp(gameState.global.funds, 0, MAX_FUNDS));
  gameState.global.fanTrust = round1(clamp(gameState.global.fanTrust, 0, 100));
  gameState.global.reputation = round1(clamp(gameState.global.reputation, 0, 100));

  Object.values(gameState?.fanbase?.segments ?? {}).forEach((segment) => {
    if (!isObject(segment)) return;
    segment.size = Math.round(clamp(segment.size, 0, MAX_FANS));
    segment.trust = round1(clamp(segment.trust, 0, 100));
    segment.retention = round1(clamp(segment.retention, 0, 100));
    segment.wallet = round1(clamp(segment.wallet, 0, 200));
  });

  member.status.stamina = round1(clamp(member.status.stamina, 0, 100));
  member.status.fatigue = round1(clamp(member.status.fatigue, 0, 100));
  member.status.hiddenFatigue = round1(clamp(member.status.hiddenFatigue, 0, 100));
  member.status.morale = round1(clamp(member.status.morale, 0, 100));
  member.status.confidence = round1(clamp(member.status.confidence, 0, 100));
  ['fame', 'mediaHeat', 'merchPower', 'salesMomentum'].forEach((key) => {
    member.market[key] = round1(clamp(member.market[key], 0, 200));
  });
}

function buildMemberMoment(member, plan, outcome, rng) {
  const reaction = outcome.tier === 'quiet' && plan.project === 'job'
    ? 'frustrated'
    : outcome.reaction;
  const quote = rng.pick(MEMBER_QUOTES[outcome.tier]);
  return {
    memberId: member.id,
    name: displayMemberName(member),
    imageUrl: memberImageUrl(member),
    reaction,
    avatar: reaction === 'celebrate' ? '✨' : reaction === 'pleased' ? '😊' : reaction === 'frustrated' ? '💭' : '🌱',
    quote,
    text: quote,
    message: quote,
    stamina: round1(member.status.stamina),
    fatigue: round1(member.status.fatigue),
    fame: round1(member.market.fame),
    mediaHeat: round1(member.market.mediaHeat),
    merchPower: round1(member.market.merchPower),
  };
}

function buildUnlocks(gameState, plan, config, member, outcome) {
  const existing = new Set(array(gameState?.flags?.cozyV2?.unlockedIds).map(clean));
  const id = `cozy-business-${plan.project}-${plan.direction}-${plan.memberId}`;
  if (existing.has(id)) return [];
  return [{
    id,
    type: plan.project === 'goods' ? 'goods' : plan.project === 'job' ? 'memory' : 'press',
    label: `${displayMemberName(member)}・${config.unlockLabel}`,
    assetHint: config.unlockType,
    rarity: outcome.tier === 'standout' ? 'shiny' : 'standard',
  }];
}

function buildSceneCue({ plan, member, reaction, propCue, headline, eyebrow, preview = false }) {
  const sceneKey = preview
    ? 'cozy-business-preview'
    : `cozy-business-${plan.project}-${plan.direction}`;
  return {
    sceneKey,
    headline,
    eyebrow,
    propCue: clonePlain(propCue),
    actor: {
      memberId: member.id,
      name: displayMemberName(member),
      imageUrl: memberImageUrl(member),
      reaction,
    },
    sceneId: sceneKey,
    actorId: member.id,
    expression: reaction,
    propIds: array(propCue).length ? [...propCue] : [propCue],
    dialogueKey: '',
  };
}

function buildDomainEvents(payload) {
  const key = `${payload.tick}:${payload.plan.project}:${payload.plan.direction}:${payload.plan.memberId}`;
  const events = [
    {
      id: `cozy-business:${key}`,
      type: 'cozy.business.resolved',
      tick: payload.tick,
      payload: {
        date: payload.date,
        plan: { ...payload.plan },
        outcome: payload.outcome.tier,
        headline: payload.headline,
      },
    },
    {
      id: `cozy-business-resources:${key}`,
      type: 'cozy.resources.changed',
      tick: payload.tick,
      payload: payload.resourceChanges,
    },
    {
      id: `cozy-business-member:${key}`,
      type: 'cozy.member.moment',
      tick: payload.tick,
      payload: payload.memberMoment,
    },
  ];
  payload.unlocks.forEach((unlock) => {
    events.push({
      id: `cozy-business-unlock:${key}:${unlock.id}`,
      type: 'cozy.unlock.granted',
      tick: payload.tick,
      payload: unlock,
    });
  });
  return events;
}

/**
 * Append a minimal archive projection for legacy read-only pages.
 *
 * These records describe a result that Cozy V2 has already settled. They are
 * never added to finance.pending, schedules, goods.activeProjects or any old
 * engine queue, so a later legacy phase cannot charge/pay the action again.
 */
function appendLegacyCompatibilityProjection(gameState, result, context = {}) {
  const config = context.config;
  const member = context.member;
  const outcome = context.outcome;
  const actionId = buildCompatibilityActionId(result);
  const metadata = {
    source: 'cozyV2',
    sourceId: actionId,
    facadeVersion: COZY_BUSINESS_FACADE_VERSION,
    compatibilityProjection: true,
    alreadyAppliedToGlobalFunds: true,
    tick: result.tick,
    date: result.date,
    project: result.plan.project,
    direction: result.plan.direction,
    memberId: result.plan.memberId,
  };
  const financeLedgerId = appendCompatibilityFinanceEntry(gameState, result, config, outcome, metadata);
  let promotionRoomLedgerId = null;
  let jobHistoryId = null;
  let goodsSalesLogId = null;

  if (result.plan.project === COZY_BUSINESS_PROJECT.PROMOTION) {
    promotionRoomLedgerId = appendCompatibilityPromotionEntry(
      gameState,
      result,
      config,
      member,
      outcome,
      metadata,
      financeLedgerId
    );
  } else if (result.plan.project === COZY_BUSINESS_PROJECT.JOB) {
    jobHistoryId = appendCompatibilityJobEntry(
      gameState,
      result,
      config,
      member,
      outcome,
      metadata,
      financeLedgerId
    );
  } else if (result.plan.project === COZY_BUSINESS_PROJECT.GOODS) {
    goodsSalesLogId = appendCompatibilityGoodsEntry(
      gameState,
      result,
      config,
      member,
      outcome,
      metadata,
      financeLedgerId
    );
  }

  return {
    source: 'cozyV2',
    id: actionId,
    tick: result.tick,
    date: result.date,
    entries: {
      promotionRoomLedgerId,
      jobHistoryId,
      goodsSalesLogId,
      financeLedgerId,
    },
  };
}

function appendCompatibilityFinanceEntry(gameState, result, config, outcome, metadata) {
  gameState.finance = isObject(gameState.finance) ? gameState.finance : {};
  gameState.finance.ledger = arrayOrCreate(gameState.finance.ledger);
  gameState.finance.pending = arrayOrCreate(gameState.finance.pending);
  gameState.finance.history = arrayOrCreate(gameState.finance.history);
  const actionId = metadata.sourceId;
  const id = `fin_${actionId}`;
  const dedupeKey = `${actionId}:settled-net`;
  const existing = gameState.finance.ledger.find((entry) =>
    clean(entry?.id) === id || clean(entry?.dedupeKey) === dedupeKey);
  if (existing) return clean(existing.id) || id;

  const appliedNetAmount = Math.round(number(result.resourceChanges?.funds, 0));
  const requestedNetAmount = Math.round(config.grossRevenue * outcome.revenueMultiplier - config.upfrontCost);
  const direction = requestedNetAmount < 0
    ? FINANCE_DIRECTION.outflow
    : FINANCE_DIRECTION.inflow;
  const stream = result.plan.project === COZY_BUSINESS_PROJECT.GOODS
    ? FINANCE_STREAM.goods
    : FINANCE_STREAM.misc;
  const settlementId = `settlement_${actionId}`;
  const entry = {
    schemaVersion: FINANCE_ENGINE_VERSION,
    id,
    status: FINANCE_ENTRY_STATUS.settled,
    direction,
    amount: Math.abs(appliedNetAmount),
    currency: FINANCE_CURRENCY,
    stream,
    category: `cozy_business_${result.plan.project}`,
    priority: 50,
    phase: 'cozy-business',
    description: `${PROJECT_LABELS[result.plan.project]}：${config.label}`,
    source: 'cozyV2',
    sourceType: 'cozyV2Business',
    sourceId: actionId,
    sourceLabel: config.label,
    tick: result.tick,
    date: result.date,
    dueTick: result.tick,
    dueDate: result.date,
    bookedAtTick: result.tick,
    bookedAtDate: result.date,
    bookedBy: 'cozyBusinessFacade',
    settledAtTick: result.tick,
    settledAtDate: result.date,
    settledBy: 'cozyBusinessFacade',
    settlementId,
    tags: ['cozyV2', 'business', result.plan.project, result.plan.direction],
    dedupeKey,
    metadata: {
      ...metadata,
      requestedNetAmount,
      appliedNetAmount,
      clampedByResourceBoundary: appliedNetAmount !== requestedNetAmount,
    },
    flags: {
      blockedCount: 0,
      lastBlockedReason: '',
      lastBlockedAtTick: null,
      recurring: false,
    },
  };
  gameState.finance.ledger.push(entry);
  refreshFinanceSummary(gameState);
  return id;
}

function appendCompatibilityPromotionEntry(gameState, result, config, member, outcome, metadata, financeLedgerId) {
  gameState.records = isObject(gameState.records) ? gameState.records : {};
  gameState.records.promotionRoomLedger = arrayOrCreate(gameState.records.promotionRoomLedger);
  const id = `${metadata.sourceId}:promotion-room`;
  const existing = gameState.records.promotionRoomLedger.find((entry) =>
    clean(entry?.id) === id || clean(entry?.metadata?.sourceId) === metadata.sourceId);
  if (existing) return clean(existing.id) || id;

  const chance = Math.round(clamp(outcome.score, 5, 95));
  const success = outcome.tier !== 'quiet';
  const projectedRoll = success
    ? Math.max(1, chance - 8)
    : Math.min(100, chance + 8);

  gameState.records.promotionRoomLedger.push({
    id,
    source: 'cozyV2',
    sourceId: metadata.sourceId,
    tick: result.tick,
    date: result.date,
    action: 'cozy_business_resolved',
    message: result.headline,
    memberId: member.id,
    memberName: displayMemberName(member),
    targetKey: result.plan.direction,
    targetLabel: config.label,
    tierKey: outcome.tier,
    tierLabel: outcome.label,
    fundsDelta: Math.round(number(result.resourceChanges?.funds, 0)),
    roll: projectedRoll,
    chance,
    success,
    criticalSuccess: outcome.tier === 'standout',
    scheduledEntryId: '',
    metadata: {
      ...metadata,
      financeLedgerId,
      archiveOnly: true,
      noScheduleCreated: true,
      cozyOutcomeRoll: Math.round(number(outcome.roll, 0)),
    },
  });
  return id;
}

function appendCompatibilityJobEntry(gameState, result, config, member, outcome, metadata, financeLedgerId) {
  gameState.records = isObject(gameState.records) ? gameState.records : {};
  gameState.records.jobHistory = arrayOrCreate(gameState.records.jobHistory);
  const id = `${metadata.sourceId}:job-history`;
  const existing = gameState.records.jobHistory.find((entry) =>
    clean(entry?.eventId ?? entry?.id) === id || clean(entry?.metadata?.sourceId) === metadata.sourceId);
  if (existing) return clean(existing.eventId ?? existing.id) || id;

  const costBooked = Math.max(0, Math.round(number(config.upfrontCost, 0)));
  const appliedNetAmount = Math.round(number(result.resourceChanges?.funds, 0));
  const revenueBooked = Math.max(0, costBooked + appliedNetAmount);
  const subtype = legacyJobSubtype(result.plan.direction);
  gameState.records.jobHistory.push({
    id,
    eventId: id,
    title: config.label,
    subtype,
    source: 'cozyV2',
    sourceId: metadata.sourceId,
    expectationTag: 'cozyV2',
    tick: result.tick,
    dateKey: result.date,
    status: 'completed',
    participantCount: 1,
    participantIds: [member.id],
    quality: round1(outcome.score),
    formatKey: config.formatKey,
    formatLabel: config.label,
    inviteScore: round1(outcome.fit),
    inviteTier: outcome.tier,
    inviteNotes: [],
    executionHeadline: result.headline,
    executionNotes: [result.headlineDetail].filter(Boolean),
    resultTag: outcome.tier,
    afterglowTier: outcome.tier,
    afterglowHeadline: result.headline,
    futureInviteLift: outcome.tier === 'standout' ? 2 : outcome.tier === 'warm' ? 0.8 : 0,
    formatExpGain: round1(config.formatExp * outcome.marketMultiplier),
    styleDemandKey: '',
    styleDemandLabel: '',
    styleTrendFit: 0,
    styleDominantQuadrant: '',
    revenueBooked,
    costBooked,
    queuedEntryIds: financeLedgerId ? [financeLedgerId] : [],
    metadata: {
      ...metadata,
      financeLedgerId,
      archiveOnly: true,
      noPendingJobCreated: true,
      requestedRevenueBooked: Math.round(config.grossRevenue * outcome.revenueMultiplier),
    },
  });
  return id;
}

function appendCompatibilityGoodsEntry(gameState, result, config, member, outcome, metadata, financeLedgerId) {
  gameState.goods = isObject(gameState.goods) ? gameState.goods : {};
  gameState.goods.salesLogs = arrayOrCreate(gameState.goods.salesLogs);
  const id = `${metadata.sourceId}:goods-sales`;
  const existing = gameState.goods.salesLogs.find((entry) =>
    clean(entry?.logId ?? entry?.id) === id || clean(entry?.metadata?.sourceId) === metadata.sourceId);
  if (existing) return clean(existing.logId ?? existing.id) || id;

  const goodsType = legacyGoodsType(result.plan.direction);
  const unitPrice = legacyGoodsUnitPrice(result.plan.direction);
  const costsBooked = Math.max(0, Math.round(number(config.upfrontCost, 0)));
  const appliedNetAmount = Math.round(number(result.resourceChanges?.funds, 0));
  const revenueBooked = Math.max(0, costsBooked + appliedNetAmount);
  const soldUnits = unitPrice > 0 ? Math.max(0, Math.round(revenueBooked / unitPrice)) : 0;
  gameState.goods.salesLogs.push({
    id,
    logId: id,
    source: 'cozyV2',
    sourceId: metadata.sourceId,
    type: goodsType,
    goodsType,
    projectId: metadata.sourceId,
    title: `${displayMemberName(member)}・${config.label}`,
    channel: 'cozyV2-direct',
    soldUnits,
    demandUnits: soldUnits,
    revenueBooked,
    costsBooked,
    unitPrice,
    remainingUnits: 0,
    issueFlags: outcome.tier === 'quiet' ? ['cozy_v2_soft_demand'] : [],
    tick: result.tick,
    date: result.date,
    createdAt: deterministicDateTime(result.date),
    metadata: {
      ...metadata,
      financeLedgerId,
      archiveOnly: true,
      abstractImmediateSettlement: true,
      noInventoryOrActiveProjectCreated: true,
      requestedRevenueBooked: Math.round(config.grossRevenue * outcome.revenueMultiplier),
    },
  });
  return id;
}

function buildCompatibilityActionId(result) {
  return [
    'cozy-v2-business',
    Math.max(0, Math.trunc(number(result?.tick, 0))),
    idToken(result?.plan?.project),
    idToken(result?.plan?.direction),
    idToken(result?.plan?.memberId),
  ].join('-');
}

function idToken(value) {
  const source = clean(value).toLowerCase();
  const token = source.replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return token || hashString(source).toString(36);
}

function legacyJobSubtype(directionId) {
  if (directionId === 'tv_variety') return 'tv';
  if (directionId === 'radio') return 'radio';
  if (directionId === 'fashion') return 'brand';
  return 'generic';
}

function legacyGoodsType(directionId) {
  if (directionId === 'tshirt') return 'apparel';
  if (directionId === 'photo_set') return 'photo_set';
  return 'generic';
}

function legacyGoodsUnitPrice(directionId) {
  if (directionId === 'tshirt') return 4200;
  if (directionId === 'photo_set') return 1400;
  return 2500;
}

function deterministicDateTime(dateValue) {
  const date = clean(dateValue);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00.000Z` : '';
}

function arrayOrCreate(value) {
  return Array.isArray(value) ? value : [];
}

function persistBusinessState(gameState, result) {
  gameState.flags = isObject(gameState.flags) ? gameState.flags : {};
  gameState.records = isObject(gameState.records) ? gameState.records : {};
  const previous = isObject(gameState.flags.cozyV2) ? gameState.flags.cozyV2 : {};
  const unlockedIds = uniqueStrings([
    ...array(previous.unlockedIds),
    ...result.unlocks.map((item) => item.id),
  ]);
  gameState.flags.cozyV2 = {
    ...previous,
    businessAdapterVersion: COZY_BUSINESS_FACADE_VERSION,
    businessActionUsedAtTick: result.tick,
    lastBusinessPlan: { ...result.plan },
    unlockedIds,
  };

  const log = array(gameState.records.cozyBusinessLog);
  log.push({
    tick: result.tick,
    date: result.date,
    plan: { ...result.plan },
    outcome: result.outcome,
    headline: result.headline,
    memberId: result.memberMoment.memberId,
    resourceChanges: compactResourceChanges(result.resourceChanges),
    unlockIds: result.unlocks.map((item) => item.id),
  });
  gameState.records.cozyBusinessLog = log.slice(-BUSINESS_LOG_LIMIT);
}

function buildResultSummary(plan, config, member, outcome, changes) {
  const fundsText = changes.funds >= 0
    ? `資金增加 ¥${formatNumber(changes.funds)}`
    : `使用 ¥${formatNumber(Math.abs(changes.funds))}`;
  return `${displayMemberName(member)} 的${config.label}得到「${outcome.label}」；${fundsText}，飯增加 ${formatNumber(changes.fans)}。`;
}

function createInvalidPreview(validation) {
  return {
    version: COZY_BUSINESS_FACADE_VERSION,
    valid: false,
    errors: [...validation.errors],
    issues: validation.issues.map((item) => ({ ...item })),
    warnings: [...validation.warnings],
    plan: { ...validation.plan },
    headline: '',
    summary: validation.errors[0] || '請先完成商務提案。',
    resourceChanges: null,
    estimatedResourceChanges: null,
    estimateRange: null,
    memberMoment: null,
    unlocks: [],
    domainEvents: [],
    sceneCue: null,
    cue: null,
  };
}

function resourceSnapshot(gameState, member) {
  return {
    funds: Math.round(clamp(number(gameState?.global?.funds, 0), 0, MAX_FUNDS)),
    fans: totalFans(gameState),
    trust: round1(clamp(number(gameState?.global?.fanTrust, 0), 0, 100)),
    reputation: round1(clamp(number(gameState?.global?.reputation, 0), 0, 100)),
    stamina: round1(clamp(number(member?.status?.stamina, 100), 0, 100)),
    fatigue: round1(clamp(number(member?.status?.fatigue, 0), 0, 100)),
    fame: round1(clamp(number(member?.market?.fame, 0), 0, 200)),
    mediaHeat: round1(clamp(number(member?.market?.mediaHeat, 0), 0, 200)),
    merchPower: round1(clamp(number(member?.market?.merchPower, 0), 0, 200)),
    salesMomentum: round1(clamp(number(member?.market?.salesMomentum, 0), 0, 200)),
  };
}

function boardResourceSnapshot(gameState) {
  return {
    funds: Math.round(clamp(number(gameState?.global?.funds, 0), 0, MAX_FUNDS)),
    fans: totalFans(gameState),
    trust: round1(clamp(number(gameState?.global?.fanTrust, 0), 0, 100)),
    reputation: round1(clamp(number(gameState?.global?.reputation, 0), 0, 100)),
  };
}

function projectSnapshot(before, requested, config) {
  return {
    funds: Math.round(clamp(before.funds + requested.funds, 0, MAX_FUNDS)),
    fans: Math.round(clamp(before.fans + requested.fans, 0, MAX_FANS)),
    trust: round1(clamp(before.trust + requested.trust, 0, 100)),
    reputation: round1(clamp(before.reputation + requested.reputation, 0, 100)),
    stamina: round1(clamp(before.stamina + requested.stamina, 0, 100)),
    fatigue: round1(clamp(before.fatigue + requested.fatigue, 0, 100)),
    fame: round1(clamp(before.fame + requested.fame, 0, 200)),
    mediaHeat: round1(clamp(before.mediaHeat + requested.mediaHeat, 0, 200)),
    merchPower: round1(clamp(before.merchPower + requested.merchPower, 0, 200)),
    salesMomentum: round1(clamp(before.salesMomentum + requested.salesMomentum, 0, 200)),
    upfrontCost: config.upfrontCost,
  };
}

function buildResourceChanges(before, after, estimated) {
  return {
    estimated,
    funds: after.funds - before.funds,
    fans: after.fans - before.fans,
    trust: round1(after.trust - before.trust),
    reputation: round1(after.reputation - before.reputation),
    stamina: round1(after.stamina - before.stamina),
    fatigue: round1(after.fatigue - before.fatigue),
    fame: round1(after.fame - before.fame),
    mediaHeat: round1(after.mediaHeat - before.mediaHeat),
    merchPower: round1(after.merchPower - before.merchPower),
    salesMomentum: round1(after.salesMomentum - before.salesMomentum),
    before,
    after,
  };
}

function buildDisplayMetrics(changes, estimated) {
  const prefix = estimated ? '預計' : '';
  return [
    {
      key: 'funds',
      label: `${prefix}資金變化`,
      value: formatSignedCurrency(changes.funds),
    },
    {
      key: 'fans',
      label: `${prefix}新增飯`,
      value: formatSignedNumber(changes.fans),
    },
    {
      key: 'stamina',
      label: `${prefix}體力變化`,
      value: formatSignedNumber(changes.stamina),
    },
  ];
}

function buildEstimateRange(config, before) {
  const quiet = calculateRequestedChanges(config, OUTCOMES.quiet);
  const standout = calculateRequestedChanges(config, OUTCOMES.standout);
  return {
    funds: clampRangeToState(before.funds, quiet.funds, standout.funds, 0, MAX_FUNDS),
    fans: clampRangeToState(before.fans, quiet.fans, standout.fans, 0, MAX_FANS),
    reputation: clampRangeToState(before.reputation, quiet.reputation, standout.reputation, 0, 100),
    stamina: clampRangeToState(before.stamina, quiet.stamina, standout.stamina, 0, 100),
    fatigue: clampRangeToState(before.fatigue, quiet.fatigue, standout.fatigue, 0, 100),
  };
}

function clampRangeToState(before, firstDelta, secondDelta, min, max) {
  const values = [firstDelta, secondDelta].map((delta) =>
    round1(clamp(before + delta, min, max) - before));
  return { min: Math.min(...values), max: Math.max(...values) };
}

function compactResourceChanges(changes) {
  return {
    funds: changes.funds,
    fans: changes.fans,
    trust: changes.trust,
    reputation: changes.reputation,
    stamina: changes.stamina,
    fatigue: changes.fatigue,
    fame: changes.fame,
    mediaHeat: changes.mediaHeat,
    merchPower: changes.merchPower,
  };
}

function recommendMembers(members, project = '', limit = 3) {
  return members
    .map((member) => {
      const projectScores = Object.fromEntries(PROJECTS.map((item) => {
        const fits = Object.values(DIRECTION_CONFIG[item.id]).map((config) => memberDirectionFit(member, config));
        return [item.id, round1(Math.max(...fits))];
      }));
      const consideredProjects = project ? [project] : PROJECTS.map((item) => item.id);
      const bestProject = consideredProjects
        .slice()
        .sort((left, right) => projectScores[right] - projectScores[left])[0];
      const directions = Object.entries(DIRECTION_CONFIG[bestProject]);
      const [bestDirection, bestConfig] = directions
        .slice()
        .sort((left, right) => memberDirectionFit(member, right[1]) - memberDirectionFit(member, left[1]))[0];
      const stamina = clamp(number(member?.status?.stamina, 100), 0, 100);
      const fatigue = clamp(number(member?.status?.fatigue, 0), 0, 100);
      const availabilityScore = stamina * 0.04 - fatigue * 0.025;
      const score = projectScores[bestProject] + availabilityScore;
      return {
        id: member.id,
        name: displayMemberName(member),
        imageUrl: memberImageUrl(member),
        energy: round1(stamina),
        fatigue: round1(fatigue),
        fame: round1(clamp(number(member?.market?.fame, 0), 0, 200)),
        score: round1(score),
        fit: projectScores,
        bestProject,
        bestDirection,
        recommendation: `${PROJECT_LABELS[bestProject]}・${bestConfig.label}`,
        recommendationLabel: `${PROJECT_LABELS[bestProject]}・${bestConfig.label}`,
      };
    })
    .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name, 'zh-HK'))
    .slice(0, Math.max(0, limit));
}

function uniqueRecommendedMembers(recommendationsByProject) {
  const seen = new Set();
  const result = [];
  PROJECTS.forEach((project) => {
    array(recommendationsByProject?.[project.id]).forEach((member) => {
      const id = clean(member?.id);
      if (!id || seen.has(id)) return;
      seen.add(id);
      result.push(clonePlain(member));
    });
  });
  return result;
}

function memberDirectionFit(member, config) {
  const attributes = config.fitKeys.map((key) => memberAttribute(member, key));
  const marketSupport = average([
    clamp(number(member?.market?.fame, 0), 0, 200) / 10,
    clamp(number(member?.market?.mediaHeat, 0), 0, 200) / 12,
    clamp(number(member?.market?.merchPower, 0), 0, 200) / 12,
  ]);
  return clamp(average(attributes) * 0.88 + marketSupport * 0.12, 1, 20);
}

function memberAttribute(member, key) {
  const aliases = {
    sns_skill: ['sns_skill', 'snsSkill'],
    fan_service: ['fan_service', 'fanService'],
    visual_marketability: ['visual_marketability', 'visualMarketability', 'visual'],
    commercial_value: ['commercial_value', 'commercialValue'],
    variety_sense: ['variety_sense', 'varietySense'],
    live_adaptability: ['live_adaptability', 'liveAdaptability'],
    stage_presence: ['stage_presence', 'stagePresence'],
  }[key] ?? [key];
  const raw = aliases
    .map((alias) => member?.attributes?.[alias])
    .find((value) => Number.isFinite(Number(value)));
  return clamp(number(raw, 10), 1, 20);
}

function directionConfig(project, directionId) {
  return DIRECTION_CONFIG[clean(project)]?.[clean(directionId)] ?? null;
}

function direction(config) {
  return Object.freeze({
    ...config,
    fitKeys: Object.freeze([...(config.fitKeys ?? [])]),
    segments: Object.freeze({ ...(config.segments ?? {}) }),
    propCue: Array.isArray(config.propCue) ? Object.freeze([...config.propCue]) : config.propCue,
  });
}

function isProducerReady(gameState) {
  return Boolean(
    clean(gameState?.producer?.name) &&
      clean(gameState?.producer?.backgroundId) &&
      gameState?.producer?.setup?.completed === true
  );
}

function isBusinessActionAvailable(gameState) {
  return isProducerReady(gameState) && !businessActionUsedAtCurrentTick(gameState);
}

function businessActionUsedAtCurrentTick(gameState) {
  const usedAtTick = readUsedAtTick(gameState);
  return usedAtTick !== null && usedAtTick === currentTick(gameState);
}

function readUsedAtTick(gameState) {
  const raw = gameState?.flags?.cozyV2?.businessActionUsedAtTick;
  if (raw === null || raw === undefined || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : null;
}

function currentTick(gameState) {
  return Math.max(0, Math.trunc(number(gameState?.meta?.tick, 0)));
}

function isSelectableMember(member) {
  if (!member?.id) return false;
  const status = clean(member?.profile?.status).toLowerCase();
  return !INVALID_MEMBER_STATUSES.has(status) && member?.status?.availabilityLock !== true;
}

function displayMemberName(member) {
  return clean(
    member?.profile?.name_zh_hk ||
      member?.profile?.name_ja ||
      member?.profile?.nickname ||
      member?.profile?.name_en ||
      member?.id
  );
}

function memberImageUrl(member) {
  return clean(
    member?.media?.portraitUrl ||
      member?.media?.avatarUrl ||
      member?.profile?.image
  );
}

function ensureSegment(gameState, key) {
  const current = gameState.fanbase.segments[key];
  if (isObject(current)) return current;
  const segment = {
    key,
    label: key,
    size: 0,
    wallet: 100,
    trust: 50,
    retention: 50,
    growthBias: 1,
  };
  gameState.fanbase.segments[key] = segment;
  return segment;
}

function totalFans(gameState) {
  return Math.round(clamp(
    Object.values(gameState?.fanbase?.segments ?? {}).reduce(
      (sum, segment) => sum + Math.max(0, number(segment?.size, 0)),
      0
    ),
    0,
    MAX_FANS
  ));
}

function createProposalRng(gameState, plan, seedOverride) {
  const baseSeed = seedOverride ?? gameState?.meta?.seed ?? 1;
  const seed = (seedToUint32(baseSeed) ^ hashString(`${plan.project}|${plan.direction}|${plan.memberId}`)) >>> 0;
  return createSeededRng(seed || 1, currentTick(gameState));
}

function seedToUint32(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? (Math.trunc(parsed) >>> 0) : hashString(clean(value));
}

function hashString(value) {
  let hash = 2166136261;
  const text = String(value ?? '');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function assertRuntime(runtime) {
  if (!runtime || typeof runtime !== 'object') {
    throw new TypeError('createCozyBusinessFacade(runtime) requires an app runtime.');
  }
  readRuntimeState(runtime);
  if (typeof runtime.setState !== 'function') {
    throw new TypeError('Cozy business facade requires runtime.setState(nextState).');
  }
}

function readRuntimeState(runtime) {
  const state = typeof runtime?.getState === 'function' ? runtime.getState() : runtime?.gameState;
  if (!state || typeof state !== 'object') {
    throw new TypeError('Cozy business facade requires a valid runtime GameState.');
  }
  return state;
}

function commitRuntimeState(runtime, nextState) {
  const result = runtime.setState(nextState);
  if (result && typeof result === 'object') return result;
  return readRuntimeState(runtime);
}

function issue(code, field, message) {
  return { code, field, message };
}

function clonePlain(value) {
  if (Array.isArray(value)) return value.map((item) => clonePlain(item));
  if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clonePlain(item)]));
  return value;
}

function uniqueStrings(values) {
  return [...new Set(array(values).map(clean).filter(Boolean))];
}

function average(values) {
  const valid = array(values).map((value) => number(value, 0));
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : 0;
}

function array(value) {
  return Array.isArray(value) ? value : [];
}

function isObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, number(value, min)));
}

function round1(value) {
  return Math.round(number(value, 0) * 10) / 10;
}

function formatNumber(value) {
  return Math.round(Math.abs(number(value, 0))).toLocaleString('zh-HK');
}

function formatSignedNumber(value) {
  const amount = round1(number(value, 0));
  return amount > 0 ? `+${amount}` : String(amount);
}

function formatSignedCurrency(value) {
  const amount = Math.round(number(value, 0));
  if (amount > 0) return `+¥${formatNumber(amount)}`;
  if (amount < 0) return `-¥${formatNumber(amount)}`;
  return '¥0';
}

export default {
  COZY_BUSINESS_FACADE_VERSION,
  COZY_BUSINESS_PROJECT,
  COZY_BUSINESS_DIRECTIONS,
  CozyBusinessProposalError,
  createCozyBusinessFacade,
  normalizeBusinessProposal,
  validateBusinessProposal,
  buildBusinessBoard,
};
