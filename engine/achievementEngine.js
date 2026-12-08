import { listMembers } from '../state/gameState.js';

export const ACHIEVEMENT_ENGINE_VERSION = '0.1.0';

export const ACHIEVEMENT_CATEGORIES = Object.freeze([
  { key: 'story', label: '故事進度' },
  { key: 'live', label: '劇場公演' },
  { key: 'jobs', label: '外來工作' },
  { key: 'members', label: '成員故事' },
  { key: 'single', label: '單曲賭局' },
  { key: 'finance', label: '財務 / 周邊' },
  { key: 'fanbase', label: '飯圈經營' },
]);

export const ACHIEVEMENT_DEFINITIONS = Object.freeze([
  achievement('first-week', '第一個週日', '完成第一次週結算。', 'story', 'bronze', 5, { stat: 'weeksPlayed', gte: 1 }),
  achievement('first-month', '四週之後', '把團隊帶過第一個月。', 'story', 'bronze', 5, { stat: 'weeksPlayed', gte: 4 }),
  achievement('quarter-turn', '十三週的答案', '撐過第 13 週，讓早期方針成形。', 'story', 'silver', 10, { stat: 'weeksPlayed', gte: 13 }),
  achievement('half-year-producer', '半年製作人', '完成 26 週營運。', 'story', 'silver', 10, { stat: 'weeksPlayed', gte: 26 }),
  achievement('final-stretch', '最後直路', '進入第 40 週後仍然繼續營運。', 'story', 'gold', 15, { stat: 'weeksPlayed', gte: 40 }),
  achievement('week-52-survivor', '一年主線', '完成 52 週主線週期。', 'story', 'gold', 20, { stat: 'weeksPlayed', gte: 52 }),
  achievement('clean-week', '平安收工', '有一週結算後沒有任何成員受傷。', 'story', 'bronze', 5, { stat: 'injuryFreeWeeks', gte: 1 }),
  achievement('three-clean-weeks', '穩定營運', '累積 3 週無傷結算。', 'story', 'silver', 10, { stat: 'injuryFreeWeeks', gte: 3 }),
  achievement('recovery-beat', '懂得收力', '累積完成 10 次恢復訓練。', 'story', 'bronze', 5, { stat: 'recoverySessions', gte: 10 }),
  achievement('comeback-season', '不是放棄，是養成', '累積完成 80 次恢復訓練。', 'story', 'gold', 15, { stat: 'recoverySessions', gte: 80 }),

  achievement('first-theater', '劇場燈亮起', '完成第一場劇場公演。', 'live', 'bronze', 5, { stat: 'theaterHeld', gte: 1 }),
  achievement('packed-house', '滿員近い夜', '任一場公演入場率達 95%。', 'live', 'silver', 10, { stat: 'maxAttendanceRate', gte: 0.95 }),
  achievement('steady-stage', '穩定的舞台底盤', '累積 5 場演出評分達 80 分的公演。', 'live', 'silver', 10, { stat: 'liveQuality80Count', gte: 5 }),
  achievement('breakout-stage', '神回的前兆', '一場公演的演出評分達 90 分。', 'live', 'silver', 10, { stat: 'liveQuality90Count', gte: 1 }),
  achievement('legendary-stage', '今晚會被講好耐', '一場公演的演出評分達 100 分。', 'live', 'gold', 20, { stat: 'liveQuality100Count', gte: 1 }),
  achievement('understudy-miracle', '代役奇蹟', '一位代役成員臨場演出，觸發「代役奇蹟」。', 'live', 'gold', 20, { stat: 'understudyMiracles', gte: 1 }),
  achievement('viral-mc', 'MC 一句入魂', '一次公演的 MC 片段在網上熱傳。', 'live', 'silver', 10, { stat: 'viralMcCount', gte: 1 }),
  achievement('theater-regular', '劇場派的信任', '累積完成 20 場劇場公演。', 'live', 'gold', 15, { stat: 'theaterHeld', gte: 20 }),
  achievement('stage-fortress', '舞台是主場', '累積完成 50 場現場演出。', 'live', 'platinum', 25, { stat: 'liveHeld', gte: 50 }),
  achievement('save-the-room', '救場不是事故', '累積 3 次正向救場事件。', 'live', 'gold', 15, { stat: 'liveSaveCount', gte: 3 }),

  achievement('first-job', '第一次外務', '完成第一個外來工作。', 'jobs', 'bronze', 5, { stat: 'jobsCompleted', gte: 1 }),
  achievement('clean-delivery', '可再邀約', '累積 5 個品質評分達 80 分的外務。', 'jobs', 'silver', 10, { stat: 'jobsQuality80Count', gte: 5 }),
  achievement('breakthrough-job', '棚內被記住', '一次外務的品質評分達 88 分。', 'jobs', 'silver', 10, { stat: 'jobsQuality88Count', gte: 1 }),
  achievement('tv-face', '電視安全牌', '完成 5 個電視通告。', 'jobs', 'silver', 10, { stat: 'tvCount', gte: 5 }),
  achievement('brand-trust', '品牌方點頭', '完成 3 個品牌通告。', 'jobs', 'silver', 10, { stat: 'brandCount', gte: 3 }),
  achievement('short-video-spark', '短片起火', '完成 5 個短片通告。', 'jobs', 'bronze', 5, { stat: 'shortVideoCount', gte: 5 }),
  achievement('format-master', '一條 lane 練成', '一位成員在同一類外務累積 10 點經驗。', 'jobs', 'gold', 15, { stat: 'maxFormatExp', gte: 10 }),
  achievement('repeat-booking', '下次請再來', '一次外務帶來至少 3 點再邀約加成。', 'jobs', 'gold', 15, { stat: 'futureInviteLiftMax', gte: 3 }),
  achievement('all-lanes', '多面營業', '完成 5 種不同類型的外務。', 'jobs', 'silver', 10, { stat: 'distinctJobSubtypes', gte: 5 }),
  achievement('workhorse-jobs', '外務週期成形', '累積完成 30 個外務。', 'jobs', 'gold', 15, { stat: 'jobsCompleted', gte: 30 }),

  achievement('first-thanks', '第一封多謝', '收到第一封成員感謝訊息。', 'members', 'bronze', 5, { stat: 'memberThanksCount', gte: 1 }),
  achievement('trusted-rotation', '她知道你有在用她', '累積收到 5 封成員感謝訊息。', 'members', 'silver', 10, { stat: 'memberThanksCount', gte: 5 }),
  achievement('oshi-growth', '有人開始被看見', '一位成員的知名度達 50。', 'members', 'silver', 10, { stat: 'membersFame50', gte: 1 }),
  achievement('star-making', '造星手感', '一位成員的知名度達 100。', 'members', 'gold', 20, { stat: 'membersFame100', gte: 1 }),
  achievement('morale-keeper', '難關下仍然有人心', '完成至少 10 週營運，士氣低落的成員不多於 3 人。', 'members', 'gold', 20, { all: [{ stat: 'weeksPlayed', gte: 10 }, { stat: 'lowMoraleCount', lte: 3 }] }),
  achievement('full-roster-start', '原班啟程', '帶著 50 人以上成員名單完成第一週。', 'members', 'bronze', 5, { all: [{ stat: 'weeksPlayed', gte: 1 }, { stat: 'memberCount', gte: 50 }] }),
  achievement('firm-director', '鐵手腕', '休息室出現溫度爭議時，決定統一設定。', 'story', 'silver', 10, { stat: 'firmDecisions', gte: 1 }),
  achievement('cashout-director', '極限榨取', '採用了高收益的畢業商業方案。', 'finance', 'silver', 10, { stat: 'cashoutDecisions', gte: 1 }),
  achievement('iron-will', '鐵之意志', '一位成員獲得「鐵之意志」。', 'members', 'gold', 15, { stat: 'membersWithIronWill', gte: 1 }),
  achievement('format-specialist', '專門職人', '一位成員在同一類外務累積 8 點經驗。', 'members', 'silver', 10, { stat: 'membersWithFormatExp8', gte: 1 }),
  achievement('twenty-on-stage', '二十人登台記憶', '至少 20 位成員曾經登台演出。', 'members', 'silver', 10, { stat: 'membersWithStageLive', gte: 20 }),
  achievement('fifty-stories', '不是 stat bundle', '成員合共留下 50 則舞台或外務紀錄。', 'members', 'gold', 15, { stat: 'memberStoryEntries', gte: 50 }),

  achievement('first-single', '第一張勝負單', '發行第一張單曲。', 'single', 'bronze', 10, { stat: 'singleCount', gte: 1 }),
  achievement('launch-ready', '發售前的信心', '一張單曲的預計銷量達 100,000 張。', 'single', 'silver', 10, { stat: 'projectedSalesMax', gte: 100000 }),
  achievement('hundred-k', '十萬枚', '一張單曲實際售出 100,000 張。', 'single', 'silver', 15, { stat: 'singleSalesMax', gte: 100000 }),
  achievement('half-million', '五十萬的牆', '一張單曲實際售出 500,000 張。', 'single', 'gold', 25, { stat: 'singleSalesMax', gte: 500000 }),
  achievement('trust-release', '沒有賣錯夢', '一張單曲的實際銷量達到發售前的預計銷量。', 'single', 'silver', 10, { stat: 'singleSuccessRatioMax', gte: 1 }),
  achievement('upset-hit', '逆風爆賣', '一張單曲的實際銷量達到預計銷量的 125%。', 'single', 'gold', 20, { stat: 'singleSuccessRatioMax', gte: 1.25 }),
  achievement('center-dynasty', 'Center 王朝', '同一成員擔任 3 次 Center。', 'single', 'gold', 20, { stat: 'centerRepeatMax', gte: 3 }),
  achievement('rotation-courage', '輪替的勇氣', '至少 5 位不同成員擔任過 Center。', 'single', 'gold', 20, { stat: 'uniqueCenterCount', gte: 5 }),

  achievement('first-profit-week', '現金流見綠', '一週結算的現金收入多於支出。', 'finance', 'bronze', 5, { stat: 'positiveCashflowWeeks', gte: 1 }),
  achievement('cash-cushion', '喘息資金', '現金達 30,000,000。', 'finance', 'silver', 10, { stat: 'funds', gte: 30000000 }),
  achievement('war-chest', '勝負金庫', '現金達 60,000,000。', 'finance', 'gold', 20, { stat: 'funds', gte: 60000000 }),
  achievement('first-goods', '第一波周邊', '第一個周邊企劃錄得銷售。', 'finance', 'bronze', 5, { stat: 'goodsProjectCount', gte: 1 }),
  achievement('sold-out', '完售的快感', '一批周邊商品全部售罄。', 'finance', 'silver', 10, { stat: 'goodsSelloutCount', gte: 1 }),
  achievement('merch-line', '周邊線成形', '周邊商品累積售出 5,000 件。', 'finance', 'gold', 15, { stat: 'goodsSoldUnits', gte: 5000 }),
  achievement('cashflow-comeback', '現金流逆轉', '曾低於 5,000,000 後，重新回到 20,000,000。', 'finance', 'gold', 25, { all: [{ stat: 'minFunds', lte: 5000000 }, { stat: 'funds', gte: 20000000 }] }),
  achievement('clean-ledger', '帳面乾淨', '第 8 週後沒有逾期待結算。', 'finance', 'silver', 10, { all: [{ stat: 'weeksPlayed', gte: 8 }, { stat: 'overdueFinanceCount', lte: 0 }] }),
  achievement('facility-builder', '基建開始有感', '設施總等級達 10。', 'finance', 'silver', 10, { stat: 'facilityTotalLevel', gte: 10 }),
  achievement('full-staff-room', '有人幫你頂住', '團隊聘有至少 5 位職員。', 'finance', 'silver', 10, { stat: 'staffCount', gte: 5 }),

  achievement('warm-fanbase', '暖場回來了', '粉絲對團隊的信任度達 80。', 'fanbase', 'silver', 10, { stat: 'fanTrust', gte: 80 }),
  achievement('overseas-gate', '海外窗口', '海外粉絲人數達 2,000。', 'fanbase', 'silver', 10, { stat: 'overseasFans', gte: 2000 }),
  achievement('veteran-core', '古參仍在', '資深粉絲的信任度達 85。', 'fanbase', 'gold', 15, { stat: 'veteranTrust', gte: 85 }),
  achievement('sns-wave', 'SNS 波來了', '透過社交平台應援的粉絲達 4,000 人。', 'fanbase', 'gold', 15, { stat: 'snsFans', gte: 4000 }),
  achievement('kami-oshi-bond', '神推的回信', '神推粉絲的信任度達 90。', 'fanbase', 'gold', 20, { stat: 'kamiOshiTrust', gte: 90 }),
]);

export function ensureAchievementState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureAchievementState() requires a valid gameState.');
  }
  if (!gameState.records) gameState.records = {};
  if (!gameState.records.achievements || typeof gameState.records.achievements !== 'object') {
    gameState.records.achievements = {};
  }
  if (!Array.isArray(gameState.records.achievements.unlocked)) {
    gameState.records.achievements.unlocked = [];
  }
  if (!Array.isArray(gameState.records.achievements.notifications)) {
    gameState.records.achievements.notifications = [];
  }
  return gameState.records.achievements;
}

// Older saves ran the pass at the start-of-week tick, before the log existed.
// Catch up against the last committed state without emitting this week's rewards.
export function reconcileAchievementTiming(gameState) {
  const state = ensureAchievementState(gameState);
  if (state.settlementVersion === 1) return;
  if (gameState.meta?.tick > 0) {
    const unlockedAt = gameState.records.tickLogs?.at(-1)?.createdAt ?? gameState.meta.updatedAt;
    runAchievementPass(gameState, {}, {}, { notify: false, unlockedAt });
  }
  state.settlementVersion = 1;
}

export function runAchievementPass(gameState, context = {}, report = {}, { notify = true, unlockedAt = new Date().toISOString() } = {}) {
  const state = ensureAchievementState(gameState);
  const unlockedIds = new Set(state.unlocked.map((entry) => clean(entry?.id)).filter(Boolean));
  const snapshot = buildAchievementCollectionSnapshot(gameState);
  const newlyUnlocked = [];

  snapshot.achievements.forEach((entry) => {
    if (!entry.unlocked || unlockedIds.has(entry.id)) return;
    const definition = ACHIEVEMENT_DEFINITIONS.find((item) => item.id === entry.id);
    if (!definition) return;
    const unlock = {
      id: definition.id,
      title: definition.title,
      category: definition.category,
      tier: definition.tier,
      points: definition.points,
      unlockedAtTick: Math.max(0, Math.round(num(gameState?.meta?.tick, 0))),
      unlockedAtDate: clean(gameState?.meta?.date),
      unlockedAt,
    };
    state.unlocked.push(unlock);
    if (notify) state.notifications.push(unlock);
    newlyUnlocked.push(unlock);
    unlockedIds.add(definition.id);
  });

  if (state.notifications.length > 24) {
    state.notifications = state.notifications.slice(-24);
  }

  if (report?.stats && typeof report.stats === 'object') {
    report.stats.achievementsUnlocked = newlyUnlocked.length;
    report.stats.achievementTotalUnlocked = state.unlocked.length;
  }

  return {
    unlocked: newlyUnlocked,
    unlockedCount: newlyUnlocked.length,
    totalUnlocked: state.unlocked.length,
    delta: {},
  };
}

export function buildAchievementCollectionSnapshot(gameState, options = {}) {
  const state = ensureAchievementState(gameState);
  const stats = buildAchievementStats(gameState);
  const unlockedById = new Map(state.unlocked.map((entry) => [clean(entry?.id), entry]));
  const filter = clean(options.filter || 'all');
  const query = clean(options.query).toLowerCase();

  const achievements = ACHIEVEMENT_DEFINITIONS.map((definition) => {
    const unlockedRecord = unlockedById.get(definition.id) || null;
    const unlocked = Boolean(unlockedRecord) || evaluateCondition(definition.condition, stats);
    const progress = calculateProgress(definition.condition, stats);
    return {
      ...definition,
      unlocked,
      progress,
      progressPercent: Math.round(progress * 100),
      unlockedAtTick: unlockedRecord?.unlockedAtTick ?? null,
      unlockedAtDate: unlockedRecord?.unlockedAtDate ?? '',
    };
  });

  const visibleAchievements = achievements.filter((entry) => {
    if (filter === 'unlocked' && !entry.unlocked) return false;
    if (filter === 'locked' && entry.unlocked) return false;
    if (filter !== 'all' && filter !== 'unlocked' && filter !== 'locked' && entry.category !== filter) return false;
    if (query) {
      const haystack = `${entry.title} ${entry.description} ${entry.categoryLabel}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const unlockedCount = achievements.filter((entry) => entry.unlocked).length;
  const totalPoints = achievements.reduce((sum, entry) => sum + (entry.unlocked ? num(entry.points, 0) : 0), 0);

  return {
    version: ACHIEVEMENT_ENGINE_VERSION,
    categories: ACHIEVEMENT_CATEGORIES,
    achievements,
    visibleAchievements,
    unlockedCount,
    totalCount: achievements.length,
    completionPercent: achievements.length ? Math.round((unlockedCount / achievements.length) * 100) : 0,
    totalPoints,
    stats,
  };
}

export function buildAchievementStats(gameState) {
  const records = gameState?.records ?? {};
  const members = listMembers(gameState);
  const tickLogs = coerceArray(records.tickLogs);
  const liveHistory = coerceArray(records.liveHistory);
  const liveIncidents = coerceArray(records.liveIncidents);
  const jobHistory = coerceArray(records.jobHistory);
  const singles = coerceArray(records.singleHistory);
  const goodsLogs = coerceArray(gameState?.goods?.salesLogs);
  const facilities = gameState?.facilities && typeof gameState.facilities === 'object' ? gameState.facilities : {};
  const fanSegments = gameState?.fanbase?.segments ?? {};
  const centerCounts = countBy(singles.map((entry) => clean(entry?.centerId || entry?.centerMemberId)));
  const singleRatios = singles.map((entry) => num(entry?.actualSales, 0) / Math.max(1, num(entry?.projectedSales, 0))).filter(Number.isFinite);
  const fundsFromLogs = tickLogs.map((entry) => num(entry?.consequenceSummary?.metrics?.fundsAfter, NaN)).filter(Number.isFinite);
  const liveAttendance = coerceArray(records.liveAttendance);

  const memberStoryEntries = members.reduce((sum, member) =>
    sum + coerceArray(member?.history?.stageLives).length + coerceArray(member?.history?.externalJobs).length,
  0);

  return {
    firmDecisions: (records.crisisHistory ?? []).filter(row => row.eventId === 'CRS_BKS_007' && row.optionId === 'opt_2').length,
    cashoutDecisions: (gameState.flags?.recruitGraduation?.exploitGraduations ?? 0) + (records.crisisHistory ?? []).filter(row => row.eventId === 'CRS_BRD_019' && row.optionId === 'opt_1').length,
    weeksPlayed: Math.max(num(gameState?.meta?.tick, 0), tickLogs.length),
    funds: num(gameState?.global?.funds, 0),
    minFunds: Math.min(num(gameState?.global?.funds, 0), ...(fundsFromLogs.length ? fundsFromLogs : [num(gameState?.global?.funds, 0)])),
    fanTrust: num(gameState?.global?.fanTrust, 0),
    boardTrust: num(gameState?.global?.boardTrust, 0),
    reputation: num(gameState?.global?.reputation, 0),
    memberCount: members.length,
    staffCount: coerceArray(gameState?.staff?.allIds).length,
    facilityTotalLevel: Object.values(facilities).reduce((sum, value) => sum + num(value, 0), 0),
    overdueFinanceCount: num(gameState?.finance?.summary?.overdueCount, 0),
    positiveCashflowWeeks: tickLogs.filter((entry) => num(entry?.consequenceSummary?.metrics?.netCashflow, 0) > 0).length,
    injuryFreeWeeks: tickLogs.filter((entry) => num(entry?.consequenceSummary?.metrics?.injuryCount, 0) === 0).length,
    recoverySessions: sumPhaseStat(tickLogs, 'training', 'recoverySessions'),
    lowMoraleCount: members.filter((member) => num(member?.status?.morale, 80) <= 35).length,

    liveHeld: liveHistory.filter((entry) => ['held', 'partial'].includes(clean(entry?.status))).length,
    theaterHeld: liveHistory.filter((entry) => clean(entry?.subtype) === 'theater' && ['held', 'partial'].includes(clean(entry?.status))).length,
    maxAttendanceRate: max(liveAttendance.map((entry) => num(entry?.attendanceRate, 0))),
    liveQuality80Count: liveHistory.filter((entry) => num(entry?.quality, 0) >= 80).length,
    liveQuality90Count: liveHistory.filter((entry) => num(entry?.quality, 0) >= 90).length,
    liveQuality100Count: liveHistory.filter((entry) => num(entry?.quality, 0) >= 100).length,
    understudyMiracles: liveIncidents.filter((entry) => clean(entry?.type) === 'understudy_miracle').length,
    viralMcCount: liveIncidents.filter((entry) => clean(entry?.outcome) === 'viral_clip').length,
    liveSaveCount: liveIncidents.filter((entry) => ['salvaged', 'held_together', 'played_through', 'legendary_acappella', 'breakout', 'awakened'].includes(clean(entry?.outcome))).length,

    jobsCompleted: jobHistory.filter((entry) => ['completed', 'partial'].includes(clean(entry?.status))).length,
    jobsQuality80Count: jobHistory.filter((entry) => num(entry?.quality, 0) >= 80).length,
    jobsQuality88Count: jobHistory.filter((entry) => num(entry?.quality, 0) >= 88).length,
    tvCount: jobHistory.filter((entry) => clean(entry?.subtype) === 'tv').length,
    brandCount: jobHistory.filter((entry) => clean(entry?.subtype) === 'brand').length,
    shortVideoCount: jobHistory.filter((entry) => clean(entry?.subtype).toLowerCase() === 'shortvideo').length,
    distinctJobSubtypes: new Set(jobHistory.map((entry) => clean(entry?.subtype)).filter(Boolean)).size,
    futureInviteLiftMax: max(jobHistory.map((entry) => num(entry?.futureInviteLift, 0))),

    memberThanksCount: coerceArray(records.intelMessages).filter((entry) => clean(entry?.channel).toLowerCase() === 'membernote').length,
    membersFame50: members.filter((member) => num(member?.market?.fame, 0) >= 50).length,
    membersFame100: members.filter((member) => num(member?.market?.fame, 0) >= 100).length,
    membersWithIronWill: members.filter((member) => coerceArray(member?.traits).includes('Iron Will')).length,
    membersWithFormatExp8: members.filter((member) => max(Object.values(member?.market?.formatExp ?? {}).map((value) => num(value, 0))) >= 8).length,
    maxFormatExp: max(members.flatMap((member) => Object.values(member?.market?.formatExp ?? {}).map((value) => num(value, 0)))),
    membersWithStageLive: members.filter((member) => coerceArray(member?.history?.stageLives).length > 0).length,
    memberStoryEntries,

    singleCount: singles.length,
    projectedSalesMax: max(singles.map((entry) => num(entry?.projectedSales, 0))),
    singleSalesMax: max(singles.map((entry) => num(entry?.actualSales, 0))),
    singleSuccessRatioMax: max(singleRatios),
    centerRepeatMax: max([...centerCounts.values()]),
    uniqueCenterCount: centerCounts.size,

    goodsProjectCount: new Set(goodsLogs.map((entry) => clean(entry?.projectId)).filter(Boolean)).size,
    goodsSelloutCount: goodsLogs.filter((entry) => num(entry?.remainingUnits, 1) <= 0 && num(entry?.soldUnits, 0) > 0).length,
    goodsSoldUnits: goodsLogs.reduce((sum, entry) => sum + num(entry?.soldUnits, 0), 0),

    overseasFans: num(fanSegments?.overseas?.size, 0),
    veteranTrust: num(fanSegments?.veteran?.trust, 0),
    snsFans: num(fanSegments?.sns?.size, 0),
    kamiOshiTrust: num(fanSegments?.kamiOshi?.trust, 0),
  };
}

function achievement(id, title, description, category, tier, points, condition) {
  const categoryLabel = ACHIEVEMENT_CATEGORIES.find((item) => item.key === category)?.label || category;
  return Object.freeze({
    id,
    title,
    description,
    category,
    categoryLabel,
    tier,
    points,
    condition,
  });
}

function evaluateCondition(condition = {}, stats = {}) {
  if (Array.isArray(condition.all)) return condition.all.every((item) => evaluateCondition(item, stats));
  if (Array.isArray(condition.any)) return condition.any.some((item) => evaluateCondition(item, stats));
  const value = num(resolvePath(stats, condition.stat), 0);
  if ('gte' in condition && value < num(condition.gte, 0)) return false;
  if ('lte' in condition && value > num(condition.lte, 0)) return false;
  if ('eq' in condition && value !== num(condition.eq, 0)) return false;
  return true;
}

function calculateProgress(condition = {}, stats = {}) {
  if (Array.isArray(condition.all)) {
    if (condition.all.length === 0) return 0;
    return clamp(condition.all.reduce((sum, item) => sum + calculateProgress(item, stats), 0) / condition.all.length, 0, 1);
  }
  if (Array.isArray(condition.any)) {
    return clamp(Math.max(0, ...condition.any.map((item) => calculateProgress(item, stats))), 0, 1);
  }
  const value = num(resolvePath(stats, condition.stat), 0);
  if ('gte' in condition) return clamp(value / Math.max(1, num(condition.gte, 1)), 0, 1);
  if ('lte' in condition) return value <= num(condition.lte, 0) ? 1 : 0;
  if ('eq' in condition) return value === num(condition.eq, 0) ? 1 : 0;
  return evaluateCondition(condition, stats) ? 1 : 0;
}

function resolvePath(source = {}, path = '') {
  return clean(path).split('.').filter(Boolean).reduce((value, key) => value?.[key], source);
}

function sumPhaseStat(tickLogs = [], phase = '', stat = '') {
  return tickLogs.reduce((sum, entry) => {
    const report = coerceArray(entry?.phaseReports).find((item) => clean(item?.phase) === phase);
    return sum + num(report?.stats?.[stat], 0);
  }, 0);
}

function countBy(values = []) {
  const map = new Map();
  values.filter(Boolean).forEach((value) => {
    map.set(value, (map.get(value) || 0) + 1);
  });
  return map;
}

function max(values = []) {
  const numeric = coerceArray(values).map((value) => num(value, NaN)).filter(Number.isFinite);
  return numeric.length ? Math.max(...numeric) : 0;
}

function coerceArray(value) {
  return Array.isArray(value) ? value : [];
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, maxValue) {
  return Math.max(min, Math.min(maxValue, num(value, min)));
}

export default {
  ACHIEVEMENT_ENGINE_VERSION,
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_DEFINITIONS,
  ensureAchievementState,
  runAchievementPass,
  buildAchievementCollectionSnapshot,
  buildAchievementStats,
};
