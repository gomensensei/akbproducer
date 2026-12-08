/**
 * AKB48 Manager / AKB Producer
 * engine/conflictEngine.js
 *
 * 衝突、風險、化學反應核心。
 *
 * 本檔主要處理三條主線：
 * 1. Burnout / Injury / Hidden Fatigue 連鎖
 * 2. Career Crisis（少上陣、少曝光、被同期拉開）
 * 3. Lineup / Tactics 化學反應（Center 抗壓、護法支援、MC 黑洞、整體平衡）
 *
 * 注意：
 * - 本檔可直接掛入 tickEngine 的 conflict phase
 * - 亦可被 tacticsView / liveEngine 單獨調用，預判某隊陣型的風險
 */

import { getMember, listMembers } from '../state/gameState.js';

export const CONFLICT_ENGINE_VERSION = '0.1.0';

/**
 * 對外主入口：供 tickEngine phase 調用。
 */
export function runConflictPhase(gameState, context, report) {
  const burnout = evaluateBurnoutCascade(gameState);
  const career = evaluateCareerCrisis(gameState);
  const pressure = evaluateFanPressureAndSpotlight(gameState);

  applyConflictResolution(gameState, burnout, career, pressure);

  const delta = {
    moraleDrops: [],
    loyaltyDrops: [],
    injuredMembers: [],
    crisisTriggered: [],
  };

  burnout.triggered.forEach((item) => {
    if (item.effects.moraleLoss > 0) delta.moraleDrops.push(item.memberId);
    if (item.effects.injuryDays > 0) delta.injuredMembers.push(item.memberId);
    delta.crisisTriggered.push(`burnout:${item.memberId}:${item.riskTier}`);
  });

  career.triggered.forEach((item) => {
    if (item.effects.moraleLoss > 0) delta.moraleDrops.push(item.memberId);
    if (item.effects.loyaltyLoss > 0) delta.loyaltyDrops.push(item.memberId);
    delta.crisisTriggered.push(`career:${item.memberId}:${item.riskTier}`);
  });

  pressure.triggered.forEach((item) => {
    if (item.effects.moraleLoss > 0) delta.moraleDrops.push(item.memberId);
    delta.crisisTriggered.push(`pressure:${item.memberId}:${item.riskTier}`);
  });

  report.stats = {
    ...(report.stats || {}),
    burnoutHighRisk: burnout.summary.highRiskCount,
    burnoutTriggered: burnout.triggered.length,
    careerTriggered: career.triggered.length,
    pressureTriggered: pressure.triggered.length,
  };

  if (burnout.summary.highRiskCount > 0) {
    report.warnings.push(`${burnout.summary.highRiskCount} members are in high burnout danger.`);
  }
  if (career.triggered.length > 0) {
    report.warnings.push(`${career.triggered.length} members entered career frustration state.`);
  }

  return {
    burnout,
    career,
    pressure,
    delta,
  };
}

/**
 * 1. Burnout 連鎖
 *
 * 高風險條件例子：
 * - 顯性疲勞高
 * - hiddenFatigue 高
 * - soreness 高
 * - stamina 低
 * - 近期工作量過高
 * - traits 含 Fragile Talent / Injury Prone
 */
export function evaluateBurnoutCascade(gameState) {
  const results = [];
  const members = listMembers(gameState);

  members.forEach((member) => {
    const risk = calculateBurnoutRisk(member);
    results.push(risk);
  });

  const triggered = results.filter((r) => r.triggered);

  return {
    type: 'burnout',
    summary: {
      checkedCount: results.length,
      highRiskCount: results.filter((r) => r.riskTier === 'high').length,
      criticalCount: results.filter((r) => r.riskTier === 'critical').length,
    },
    all: results,
    triggered,
  };
}

export function calculateBurnoutRisk(member) {
  const stamina = num(member?.status?.stamina);
  const fatigue = num(member?.status?.fatigue);
  const hiddenFatigue = num(member?.status?.hiddenFatigue);
  const soreness = num(member?.status?.soreness);
  const morale = num(member?.status?.morale);
  const workload = num(member?.seasonal?.recentWorkload);
  const liveWeeks = num(member?.seasonal?.consecutiveLiveWeeks);
  const trainingWeeks = num(member?.seasonal?.consecutiveTrainingWeeks);

  const fragileTrait = hasAnyTrait(member, ['Fragile Talent', 'Injury Prone', 'Fragile', 'Overwork Risk']);
  const hardWorkerTrait = hasAnyTrait(member, ['Hard Worker', 'High Work Rate']);

  let score = 0;
  score += fatigue * 0.24;
  score += hiddenFatigue * 0.28;
  score += soreness * 0.18;
  score += clamp(100 - stamina, 0, 100) * 0.22;
  score += workload * 4;
  score += liveWeeks * 3;
  score += trainingWeeks * 2;

  if (morale <= 40) score += 8;
  if (fragileTrait) score += 14;
  if (hardWorkerTrait && workload >= 8) score += 4;

  const riskScore = round1(score);
  const riskTier = getBurnoutRiskTier(riskScore);
  const effects = getBurnoutEffects(riskTier, member, riskScore);

  return {
    memberId: member.id,
    memberName: member.profile?.name_ja || '',
    category: 'burnout',
    riskScore,
    riskTier,
    triggered: riskTier === 'high' || riskTier === 'critical',
    reasons: {
      stamina,
      fatigue,
      hiddenFatigue,
      soreness,
      morale,
      workload,
      liveWeeks,
      trainingWeeks,
      fragileTrait,
    },
    effects,
  };
}

export function getBurnoutRiskTier(score) {
  if (score >= 78) return 'critical';
  if (score >= 58) return 'high';
  if (score >= 38) return 'medium';
  return 'low';
}

export function getBurnoutEffects(riskTier, member, riskScore = 0) {
  switch (riskTier) {
    case 'critical':
      return {
        staminaLoss: 7,
        moraleLoss: 4,
        confidenceLoss: 2,
        injuryDays: 0,
        note: 'Critical burnout redline. Immediate rest keeps the story recoverable.',
      };
    case 'high':
      return {
        staminaLoss: 3,
        moraleLoss: 2,
        confidenceLoss: 1,
        injuryDays: 0,
        note: 'High burnout danger. A lighter week will turn this into a comeback beat.',
      };
    case 'medium':
      return {
        staminaLoss: 3,
        moraleLoss: 2,
        confidenceLoss: 1,
        injuryDays: 0,
        note: 'Accumulated fatigue detected.',
      };
    default:
      return {
        staminaLoss: 0,
        moraleLoss: 0,
        confidenceLoss: 0,
        injuryDays: 0,
        note: 'Stable.',
      };
  }
}

/**
 * 2. Career Crisis
 *
 * 關鍵想法：
 * - 高野心 + 少上陣 = loyalty 下跌快
 * - 高潛力 + 少曝光 = graduation risk 上升
 * - 新人少上陣是停滯，不一定即時想走
 * - 老將少上陣未必會爆，但會出現 role dissatisfaction
 */
export function evaluateCareerCrisis(gameState) {
  const members = listMembers(gameState);
  const results = [];

  members.forEach((member) => {
    const crisis = calculateCareerCrisis(member);
    results.push(crisis);
  });

  return {
    type: 'career',
    summary: {
      checkedCount: results.length,
      highRiskCount: results.filter((r) => r.riskTier === 'high').length,
      criticalCount: results.filter((r) => r.riskTier === 'critical').length,
    },
    all: results,
    triggered: results.filter((r) => r.triggered),
  };
}

export function calculateCareerCrisis(member) {
  const attrs = member.attributes || {};
  const ambition = num(attrs.ambition);
  const potential = num(attrs.potential_ability || attrs.potentialAbility || attrs.PA);
  const currentAbility = num(attrs.current_ability || attrs.currentAbility || attrs.CA);
  const popularity = num(attrs.popularity);
  const workRate = num(attrs.work_rate || attrs.workRate);
  const confidence = num(member?.status?.confidence);
  const morale = num(member?.status?.morale);
  const loyalty = num(member?.status?.loyalty);
  const spotlightHunger = num(member?.status?.spotlightHunger);
  const recentAppearances = num(member?.seasonal?.recentAppearances);
  const recentSingleExposure = num(member?.seasonal?.recentSingleExposure);
  const recentMediaExposure = num(member?.seasonal?.recentMediaExposure);
  const generationSort = num(member?.profile?.generationSort, 99);

  const isYoungCoreWindow = generationSort >= 17;
  const isVeteran = generationSort <= 15.3;

  let score = 0;
  score += clamp(100 - recentAppearances * 12, 0, 100) * 0.18;
  score += clamp(100 - recentSingleExposure * 20, 0, 100) * 0.16;
  score += clamp(100 - recentMediaExposure * 16, 0, 100) * 0.1;
  score += ambition * 0.18;
  score += potential * 0.16;
  score += spotlightHunger * 0.14;
  score += clamp(100 - confidence, 0, 100) * 0.08;

  if (morale <= 45) score += 8;
  if (loyalty <= 45) score += 10;
  if (workRate >= 15 && recentAppearances <= 1) score += 8;
  if (isYoungCoreWindow && potential >= 15 && recentAppearances <= 1) score += 10;
  if (isVeteran && currentAbility <= 12 && recentAppearances <= 1) score += 4;
  if (popularity >= 15 && recentAppearances <= 1) score += 5;

  const riskScore = round1(score);
  const riskTier = getCareerRiskTier(riskScore);
  const effects = getCareerCrisisEffects(riskTier, { isYoungCoreWindow, isVeteran, ambition, potential });

  return {
    memberId: member.id,
    memberName: member.profile?.name_ja || '',
    category: 'career',
    riskScore,
    riskTier,
    triggered: riskTier === 'high' || riskTier === 'critical',
    reasons: {
      ambition,
      potential,
      currentAbility,
      popularity,
      confidence,
      morale,
      loyalty,
      spotlightHunger,
      recentAppearances,
      recentSingleExposure,
      recentMediaExposure,
      isYoungCoreWindow,
      isVeteran,
    },
    effects,
  };
}

export function getCareerRiskTier(score) {
  if (score >= 76) return 'critical';
  if (score >= 56) return 'high';
  if (score >= 36) return 'medium';
  return 'low';
}

export function getCareerCrisisEffects(riskTier, meta = {}) {
  const { isYoungCoreWindow = false, isVeteran = false } = meta;

  switch (riskTier) {
    case 'critical':
      return {
        moraleLoss: 7,
        confidenceLoss: 4,
        loyaltyLoss: isYoungCoreWindow ? 6 : 4,
        graduationRiskGain: isVeteran ? 7 : 10,
        spotlightHungerGain: 8,
        note: 'Serious career frustration detected.',
      };
    case 'high':
      return {
        moraleLoss: 4,
        confidenceLoss: 2,
        loyaltyLoss: isYoungCoreWindow ? 4 : 2,
        graduationRiskGain: isVeteran ? 4 : 6,
        spotlightHungerGain: 5,
        note: 'Player feels underused.',
      };
    case 'medium':
      return {
        moraleLoss: 2,
        confidenceLoss: 1,
        loyaltyLoss: 0,
        graduationRiskGain: 2,
        spotlightHungerGain: 3,
        note: 'Usage dissatisfaction is rising.',
      };
    default:
      return {
        moraleLoss: 0,
        confidenceLoss: 0,
        loyaltyLoss: 0,
        graduationRiskGain: 0,
        spotlightHungerGain: 0,
        note: 'Stable.',
      };
  }
}

/**
 * 3. Fan Pressure / Spotlight 反作用
 *
 * 高人氣、高期待、低信心、低 morale 的成員，容易出現壓力崩口。
 */
export function evaluateFanPressureAndSpotlight(gameState) {
  const members = listMembers(gameState);
  const results = [];

  members.forEach((member) => {
    const result = calculateFanPressureRisk(member);
    results.push(result);
  });

  return {
    type: 'pressure',
    summary: {
      checkedCount: results.length,
      highRiskCount: results.filter((r) => r.riskTier === 'high').length,
      criticalCount: results.filter((r) => r.riskTier === 'critical').length,
    },
    all: results,
    triggered: results.filter((r) => r.triggered),
  };
}

export function calculateFanPressureRisk(member) {
  const attrs = member.attributes || {};
  const popularity = num(attrs.popularity);
  const commercialValue = num(attrs.commercial_value || attrs.commercialValue);
  const pressure = num(attrs.pressure);
  const confidence = num(member?.status?.confidence);
  const morale = num(member?.status?.morale);
  const fanPressure = num(member?.status?.fanPressure);
  const fame = num(member?.market?.fame);
  const mediaHeat = num(member?.market?.mediaHeat);

  let score = 0;
  score += popularity * 0.24;
  score += commercialValue * 0.18;
  score += fame * 0.12;
  score += mediaHeat * 0.12;
  score += fanPressure * 0.18;
  score += clamp(100 - confidence, 0, 100) * 0.08;
  score += clamp(100 - morale, 0, 100) * 0.08;
  score += clamp(20 - pressure, 0, 20) * 1.2;

  const riskScore = round1(score);
  const riskTier = getPressureRiskTier(riskScore);
  const effects = getPressureRiskEffects(riskTier);

  return {
    memberId: member.id,
    memberName: member.profile?.name_ja || '',
    category: 'pressure',
    riskScore,
    riskTier,
    triggered: riskTier === 'high' || riskTier === 'critical',
    reasons: {
      popularity,
      commercialValue,
      pressure,
      confidence,
      morale,
      fanPressure,
      fame,
      mediaHeat,
    },
    effects,
  };
}

export function getPressureRiskTier(score) {
  if (score >= 68) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 32) return 'medium';
  return 'low';
}

export function getPressureRiskEffects(riskTier) {
  switch (riskTier) {
    case 'critical':
      return {
        moraleLoss: 6,
        confidenceLoss: 5,
        fanPressureGain: 8,
        note: 'High expectation overload.',
      };
    case 'high':
      return {
        moraleLoss: 3,
        confidenceLoss: 3,
        fanPressureGain: 5,
        note: 'Pressure is affecting stability.',
      };
    case 'medium':
      return {
        moraleLoss: 1,
        confidenceLoss: 1,
        fanPressureGain: 2,
        note: 'Moderate outside pressure.',
      };
    default:
      return {
        moraleLoss: 0,
        confidenceLoss: 0,
        fanPressureGain: 0,
        note: 'Stable.',
      };
  }
}

/**
 * 將各種 conflict effect 套回 state。
 */
export function applyConflictResolution(gameState, burnout, career, pressure) {
  const buckets = [burnout?.triggered || [], career?.triggered || [], pressure?.triggered || []];

  buckets.flat().forEach((item) => {
    const member = getMember(gameState, item.memberId);
    if (!member?.status) return;

    const effects = item.effects || {};

    member.status.stamina = clamp(member.status.stamina - num(effects.staminaLoss), 0, 100);
    member.status.morale = clamp(member.status.morale - num(effects.moraleLoss), 0, 100);
    member.status.confidence = clamp(member.status.confidence - num(effects.confidenceLoss), 0, 100);
    member.status.loyalty = clamp(member.status.loyalty - num(effects.loyaltyLoss), 0, 100);
    member.status.graduationRisk = clamp(member.status.graduationRisk + num(effects.graduationRiskGain), 0, 100);
    member.status.spotlightHunger = clamp(member.status.spotlightHunger + num(effects.spotlightHungerGain), 0, 100);
    member.status.fanPressure = clamp(member.status.fanPressure + num(effects.fanPressureGain), 0, 100);

    if (num(effects.injuryDays) > 0) {
      member.status.injuryDays = Math.max(member.status.injuryDays || 0, num(effects.injuryDays));
      member.status.currentCondition = 'injured';
      pushUniqueHistory(member, 'injuries', {
        type: 'burnout',
        days: num(effects.injuryDays),
        note: effects.note || '',
      });
    }

    if (effects.note) {
      appendStatusNote(member, effects.note);
    }
  });
}

/**
 * 陣型 / 化學反應評估
 *
 * lineup schema 建議：
 * {
 *   centerId: '39',
 *   guardianIds: ['4', '6'],
 *   mcIds: ['20', '3'],
 *   memberIds: ['...']
 * }
 */
export function evaluateLineupChemistry(lineup, gameState) {
  const memberIds = Array.isArray(lineup?.memberIds) ? lineup.memberIds.map(String) : [];
  const members = memberIds
    .map((id) => getMember(gameState, id))
    .filter(Boolean);

  const centerMember = lineup?.centerId ? getMember(gameState, String(lineup.centerId)) : null;
  const guardians = Array.isArray(lineup?.guardianIds)
    ? lineup.guardianIds.map((id) => getMember(gameState, String(id))).filter(Boolean)
    : [];
  const mcMembers = Array.isArray(lineup?.mcIds)
    ? lineup.mcIds.map((id) => getMember(gameState, String(id))).filter(Boolean)
    : [];

  const centerCheck = evaluateCenterPressure(centerMember, guardians);
  const mcCheck = evaluateMcBlackhole(mcMembers.length > 0 ? mcMembers : members);
  const balanceCheck = evaluateLineupBalance(members);
  const synergyCheck = evaluateBondSynergy(members);

  const totalScore = round1(
    centerCheck.score * 0.3 +
      mcCheck.score * 0.2 +
      balanceCheck.score * 0.3 +
      synergyCheck.score * 0.2
  );

  return {
    score: totalScore,
    grade: gradeLineup(totalScore),
    centerCheck,
    mcCheck,
    balanceCheck,
    synergyCheck,
    warnings: [
      ...centerCheck.warnings,
      ...mcCheck.warnings,
      ...balanceCheck.warnings,
      ...synergyCheck.warnings,
    ],
  };
}

/**
 * Center 抗壓檢查 + 護法加成。
 */
export function evaluateCenterPressure(centerMember, guardians = []) {
  if (!centerMember) {
    return {
      score: 30,
      warnings: ['No center assigned.'],
      supportBonus: 0,
      pressurePenalty: 0,
    };
  }

  const attrs = centerMember.attributes || {};
  const centerPressure = num(attrs.pressure);
  const stagePresence = num(attrs.stage_presence || attrs.stagePresence);
  const consistency = num(attrs.consistency);
  const confidence = num(centerMember?.status?.confidence);

  const rawCore = centerPressure * 0.4 + stagePresence * 0.35 + consistency * 0.25;
  const confidencePenalty = confidence < 50 ? (50 - confidence) * 0.35 : 0;
  const supportBonus = guardians.reduce((sum, guardian) => sum + calculateGuardianSupport(guardian), 0);

  const score = clamp(round1(rawCore * 4 + supportBonus - confidencePenalty), 0, 100);
  const warnings = [];

  if (centerPressure <= 11) warnings.push('Center pressure handling is weak.');
  if (confidence < 45) warnings.push('Center confidence is unstable.');
  if (supportBonus <= 4 && centerPressure <= 12) warnings.push('Center lacks experienced side support.');

  return {
    score,
    warnings,
    supportBonus: round1(supportBonus),
    pressurePenalty: round1(confidencePenalty),
    centerId: centerMember.id,
  };
}

export function calculateGuardianSupport(member) {
  if (!member) return 0;
  const attrs = member.attributes || {};
  const leadership = num(attrs.leadership);
  const professionalism = num(attrs.professionalism);
  const teamwork = num(attrs.teamwork);
  const generationSort = num(member?.profile?.generationSort, 99);
  const veteranBonus = generationSort <= 16 ? 2.5 : generationSort <= 17 ? 1.2 : 0;

  return leadership * 0.35 + professionalism * 0.25 + teamwork * 0.2 + veteranBonus;
}

/**
 * MC 黑洞：整隊 talk / variety 太低時，公演整體評價會被拖落。
 */
export function evaluateMcBlackhole(members = []) {
  if (!Array.isArray(members) || members.length === 0) {
    return {
      score: 35,
      warnings: ['No MC-capable members selected.'],
      avgTalk: 0,
      avgVariety: 0,
    };
  }

  const talks = members.map((m) => num(m?.attributes?.talk));
  const varieties = members.map((m) => num(m?.attributes?.variety_sense || m?.attributes?.varietySense));
  const avgTalk = average(talks);
  const avgVariety = average(varieties);
  const score = clamp(round1(avgTalk * 3.2 + avgVariety * 2.6), 0, 100);

  const warnings = [];
  if (avgTalk < 10.5) warnings.push('MC black hole risk: overall talk level is too low.');
  if (avgVariety < 10) warnings.push('Variety reaction is weak.');

  return {
    score,
    warnings,
    avgTalk: round1(avgTalk),
    avgVariety: round1(avgVariety),
  };
}

/**
 * 陣容平衡：不要全隊只得人氣或只得劇場人。
 */
export function evaluateLineupBalance(members = []) {
  if (!Array.isArray(members) || members.length === 0) {
    return {
      score: 20,
      warnings: ['Empty lineup.'],
      avgPerformance: 0,
      avgMental: 0,
      avgMarket: 0,
    };
  }

  const performance = average(
    members.map((m) => {
      const a = m.attributes || {};
      return average([
        num(a.dance),
        num(a.vocal),
        num(a.expression),
        num(a.stage_presence || a.stagePresence),
      ]);
    })
  );

  const mental = average(
    members.map((m) => {
      const a = m.attributes || {};
      return average([
        num(a.consistency),
        num(a.pressure),
        num(a.professionalism),
        num(a.teamwork),
      ]);
    })
  );

  const market = average(
    members.map((m) => {
      const a = m.attributes || {};
      return average([
        num(a.popularity),
        num(a.commercial_value || a.commercialValue),
        num(a.fan_service || a.fanService),
      ]);
    })
  );

  const deviation = Math.abs(performance - mental) + Math.abs(mental - market) + Math.abs(performance - market);
  const score = clamp(round1(100 - deviation * 3.4), 0, 100);
  const warnings = [];

  if (deviation >= 18) warnings.push('Lineup composition is skewed.');
  if (market >= performance + 4) warnings.push('Too market-heavy, stage quality may drop.');
  if (performance >= market + 4) warnings.push('Too performance-heavy, public pull may weaken.');

  return {
    score,
    warnings,
    avgPerformance: round1(performance),
    avgMental: round1(mental),
    avgMarket: round1(market),
  };
}

/**
 * bonds / mentors / same-gen cohesion。
 */
export function evaluateBondSynergy(members = []) {
  if (!Array.isArray(members) || members.length === 0) {
    return {
      score: 20,
      warnings: ['No synergy data.'],
      sameGenPairs: 0,
      mentorLinks: 0,
      rivalConflicts: 0,
    };
  }

  let sameGenPairs = 0;
  let mentorLinks = 0;
  let rivalConflicts = 0;

  for (let i = 0; i < members.length; i += 1) {
    for (let j = i + 1; j < members.length; j += 1) {
      const a = members[i];
      const b = members[j];

      if (String(a.profile?.generationSort) === String(b.profile?.generationSort)) {
        sameGenPairs += 1;
      }

      if (a.relations?.mentors?.includes?.(b.id) || b.relations?.mentors?.includes?.(a.id)) {
        mentorLinks += 1;
      }

      if (a.relations?.rivals?.[b.id] || b.relations?.rivals?.[a.id]) {
        rivalConflicts += 1;
      }
    }
  }

  const score = clamp(round1(48 + sameGenPairs * 1.6 + mentorLinks * 4 - rivalConflicts * 6), 0, 100);
  const warnings = [];
  if (rivalConflicts >= 2) warnings.push('Lineup contains internal rivalry friction.');
  if (mentorLinks === 0 && sameGenPairs === 0) warnings.push('Lineup has weak natural chemistry.');

  return {
    score,
    warnings,
    sameGenPairs,
    mentorLinks,
    rivalConflicts,
  };
}

export function gradeLineup(score) {
  if (score >= 85) return 'S';
  if (score >= 75) return 'A';
  if (score >= 65) return 'B';
  if (score >= 50) return 'C';
  return 'D';
}

/**
 * 小工具
 */
function hasAnyTrait(member, candidateTraits = []) {
  const traits = [
    ...(Array.isArray(member?.traits) ? member.traits : []),
    ...(Array.isArray(member?.tags) ? member.tags : []),
  ].map((item) => String(item).toLowerCase());

  return candidateTraits.some((trait) => traits.includes(String(trait).toLowerCase()));
}

function appendStatusNote(member, note) {
  if (!member?.status) return;
  if (!Array.isArray(member.status.notes)) member.status.notes = [];
  member.status.notes.push(note);
  if (member.status.notes.length > 12) {
    member.status.notes = member.status.notes.slice(-12);
  }
}

function pushUniqueHistory(member, bucketKey, entry) {
  if (!member?.history) return;
  if (!Array.isArray(member.history[bucketKey])) member.history[bucketKey] = [];
  member.history[bucketKey].push({
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (member.history[bucketKey].length > 30) {
    member.history[bucketKey] = member.history[bucketKey].slice(-30);
  }
}

function average(list = []) {
  const valid = list.filter((v) => Number.isFinite(Number(v)));
  if (valid.length === 0) return 0;
  return valid.reduce((sum, value) => sum + Number(value), 0) / valid.length;
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value)));
}

function round1(value) {
  return Math.round(num(value) * 10) / 10;
}

function randomInRangeByMember(member, min, max) {
  const idSeed = String(member?.id ?? '0')
    .split('')
    .reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const span = Math.max(0, max - min);
  return min + (idSeed % (span + 1));
}

export default {
  CONFLICT_ENGINE_VERSION,
  runConflictPhase,
  evaluateBurnoutCascade,
  calculateBurnoutRisk,
  getBurnoutRiskTier,
  getBurnoutEffects,
  evaluateCareerCrisis,
  calculateCareerCrisis,
  getCareerRiskTier,
  getCareerCrisisEffects,
  evaluateFanPressureAndSpotlight,
  calculateFanPressureRisk,
  getPressureRiskTier,
  getPressureRiskEffects,
  applyConflictResolution,
  evaluateLineupChemistry,
  evaluateCenterPressure,
  calculateGuardianSupport,
  evaluateMcBlackhole,
  evaluateLineupBalance,
  evaluateBondSynergy,
  gradeLineup,
};
