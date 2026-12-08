/**
 * AKB48 Manager / AKB Producer
 * engine/styleTrendEngine.js
 *
 * Four-axis style / media trend system.
 * - Member archetype: cute vs cool, idol vs variety.
 * - Market trend: current wave + forecast wave.
 * - Cast evaluation: single / live / jobs gain or lose score based on fit.
 * - Growth hook: successful fit grants temporary training momentum.
 */

import { getMember, listMembers } from '../state/gameState.js';

export const STYLE_TREND_ENGINE_VERSION = '0.2.0';
export const STYLE_TREND_INTERVAL_WEEKS = 4;
export const STYLE_TREND_SIGNAL_WINDOW = 8;
export const STYLE_TREND_REPORT_LIMIT = 48;

export const STYLE_ARCHETYPE_MAP = Object.freeze({
  idol_cute: Object.freeze({
    key: 'idol_cute',
    shortLabel: '\u6b63\u5b97\u6d3e',
    label: '\u738b\u9053\u8207\u53ef\u611b',
    familyLabel: '\u6b63\u7d71\u5076\u50cf\u8def\u7dda',
    idol: 92,
    variety: 38,
    cute: 92,
    cool: 28,
  }),
  idol_cool: Object.freeze({
    key: 'idol_cool',
    shortLabel: '\u5be6\u529b\u7cfb',
    label: '\u738b\u9053\u8207\u51b7\u9177',
    familyLabel: '\u5be6\u529b\u5076\u50cf\u8def\u7dda',
    idol: 88,
    variety: 44,
    cute: 34,
    cool: 90,
  }),
  variety_cute: Object.freeze({
    key: 'variety_cute',
    shortLabel: '\u6b61\u6a02\u7d44',
    label: '\u7d9c\u85dd\u8207\u53ef\u611b',
    familyLabel: '\u7d9c\u85dd\u53ef\u611b\u8def\u7dda',
    idol: 58,
    variety: 92,
    cute: 88,
    cool: 30,
  }),
  variety_cool: Object.freeze({
    key: 'variety_cool',
    shortLabel: '\u51b7\u9762\u7b11\u5320',
    label: '\u7d9c\u85dd\u8207\u51b7\u9177',
    familyLabel: '\u7d9c\u85dd\u51b7\u9762\u8def\u7dda',
    idol: 52,
    variety: 92,
    cute: 34,
    cool: 88,
  }),
  balanced: Object.freeze({
    key: 'balanced',
    shortLabel: '\u67f1\u77f3\u7d1a',
    label: '\u5168\u80fd / \u5e73\u8861',
    familyLabel: '\u5e73\u8861\u6838\u5fc3',
    idol: 76,
    variety: 74,
    cute: 72,
    cool: 72,
  }),
});

export const STYLE_FIT_BANDS = Object.freeze([
  Object.freeze({ key: 'perfect', min: 90, label: '\u5b8c\u5168\u540c\u6b65', rewardMultiplier: 1.2, fanMultiplier: 1.18, growthMultiplier: 1.58, pressureMultiplier: 0.82 }),
  Object.freeze({ key: 'strong', min: 80, label: '\u5f37\u9069\u914d', rewardMultiplier: 1.12, fanMultiplier: 1.09, growthMultiplier: 1.36, pressureMultiplier: 0.9 }),
  Object.freeze({ key: 'aligned', min: 68, label: '\u9069\u914d', rewardMultiplier: 1.05, fanMultiplier: 1.04, growthMultiplier: 1.2, pressureMultiplier: 0.96 }),
  Object.freeze({ key: 'mixed', min: 56, label: '\u6df7\u5408', rewardMultiplier: 1, fanMultiplier: 1, growthMultiplier: 1, pressureMultiplier: 1 }),
  Object.freeze({ key: 'awkward', min: 44, label: '\u504f\u5f31', rewardMultiplier: 0.95, fanMultiplier: 0.93, growthMultiplier: 0.9, pressureMultiplier: 1.1 }),
  Object.freeze({ key: 'miscast', min: 0, label: '\u4e0d\u5408\u9069', rewardMultiplier: 0.88, fanMultiplier: 0.86, growthMultiplier: 0.8, pressureMultiplier: 1.22 }),
]);

const STYLE_ROTATION = Object.freeze([
  'idol_cute',
  'variety_cute',
  'idol_cool',
  'variety_cool',
]);

function manualArchetype(key, overrides = {}) {
  const template = STYLE_ARCHETYPE_MAP[key] || STYLE_ARCHETYPE_MAP.balanced;
  return Object.freeze({
    key: template.key,
    idol: round2(clamp(num(overrides.idol, template.idol), 0, 100)),
    variety: round2(clamp(num(overrides.variety, template.variety), 0, 100)),
    cute: round2(clamp(num(overrides.cute, template.cute), 0, 100)),
    cool: round2(clamp(num(overrides.cool, template.cool), 0, 100)),
    blendWeight: clamp(num(overrides.blendWeight, 0.9), 0.72, 1),
  });
}

const MANUAL_MEMBER_ARCHETYPE = Object.freeze({
  '\u5ca9\u7acb\u6c99\u7a42': manualArchetype('balanced', { idol: 82, variety: 80, cute: 68, cool: 70 }),
  '\u798f\u5ca1\u8056\u83dc': manualArchetype('balanced', { idol: 80, variety: 78, cute: 66, cool: 72 }),
  '\u5411\u4e95\u5730\u7f8e\u97f3': manualArchetype('balanced', { idol: 84, variety: 82, cute: 72, cool: 72 }),
  '\u5c0f\u6817\u6709\u4ee5': manualArchetype('idol_cute', { idol: 96, variety: 42, cute: 97, cool: 24 }),
  '\u5009\u91ce\u5c3e\u6210\u7f8e': manualArchetype('variety_cool', { idol: 72, variety: 88, cute: 42, cool: 84 }),
  '\u4e0b\u5c3e\u307f\u3046': manualArchetype('idol_cool', { idol: 88, variety: 56, cute: 42, cool: 94 }),
  '\u9ad9\u6a4b\u5f69\u97f3': manualArchetype('idol_cute', { idol: 84, variety: 48, cute: 86, cool: 38 }),
  '\u6c38\u91ce\u82b9\u4f73': manualArchetype('variety_cool', { idol: 64, variety: 84, cute: 46, cool: 82 }),
  '\u6a4b\u672c\u967d\u83dc': manualArchetype('idol_cute', { idol: 85, variety: 52, cute: 90, cool: 34 }),
  '\u884c\u5929\u512a\u8389\u5948': manualArchetype('idol_cool', { idol: 80, variety: 50, cute: 58, cool: 82 }),
  '\u5343\u8449\u6075\u91cc': manualArchetype('variety_cute', { idol: 66, variety: 92, cute: 82, cool: 36 }),
  '\u9234\u6728\u304f\u308b\u307f': manualArchetype('variety_cool', { idol: 60, variety: 84, cute: 48, cool: 78 }),
  '\u7530\u53e3\u611b\u4f73': manualArchetype('variety_cool', { idol: 64, variety: 90, cute: 38, cool: 82 }),
  '\u9577\u53cb\u5f69\u6d77': manualArchetype('variety_cute', { idol: 70, variety: 76, cute: 76, cool: 52 }),
  '\u6b66\u85e4\u5c0f\u9e9f': manualArchetype('variety_cool', { idol: 60, variety: 82, cute: 50, cool: 78 }),
  '\u5c71\u5185\u745e\u8475': manualArchetype('idol_cute', { idol: 91, variety: 55, cute: 88, cool: 40 }),
  '\u9ed2\u9808\u9065\u9999': manualArchetype('balanced', { idol: 74, variety: 70, cute: 72, cool: 60 }),
  '\u5c71\u6839\u6dbc\u7fbd': manualArchetype('variety_cute', { idol: 64, variety: 86, cute: 78, cool: 44 }),
  '\u5927\u76db\u771f\u6b69': manualArchetype('variety_cute', { idol: 62, variety: 90, cute: 78, cool: 40 }),
  '\u5742\u5ddd\u967d\u9999': manualArchetype('variety_cute', { idol: 68, variety: 88, cute: 78, cool: 44 }),
  '\u5fb3\u6c38\u7f9a\u6d77': manualArchetype('variety_cute', { idol: 64, variety: 84, cute: 80, cool: 42 }),
  '\u592a\u7530\u6709\u7d00': manualArchetype('balanced', { idol: 76, variety: 68, cute: 62, cool: 72 }),
  '\u4f50\u85e4\u7dba\u661f': manualArchetype('idol_cute', { idol: 94, variety: 46, cute: 95, cool: 26 }),
  '\u6a4b\u672c\u6075\u7406\u5b50': manualArchetype('idol_cute', { idol: 84, variety: 54, cute: 86, cool: 42 }),
  '\u7560\u5c71\u5e0c\u7f8e': manualArchetype('idol_cute', { idol: 82, variety: 52, cute: 90, cool: 34 }),
  '\u5e73\u7530\u4f91\u5e0c': manualArchetype('idol_cool', { idol: 82, variety: 52, cute: 54, cool: 86 }),
  '\u5e03\u888b\u767e\u691b': manualArchetype('idol_cute', { idol: 89, variety: 50, cute: 94, cool: 30 }),
  '\u6b63\u92f3\u771f\u512a': manualArchetype('variety_cool', { idol: 64, variety: 82, cute: 44, cool: 80 }),
  '\u6c34\u5cf6\u7f8e\u7d50': manualArchetype('idol_cool', { idol: 85, variety: 54, cute: 40, cool: 92 }),
  '\u5c71\ufa11\u7a7a': manualArchetype('idol_cool', { idol: 80, variety: 56, cute: 44, cool: 88 }),
  '\u79cb\u5c71\u7531\u5948': manualArchetype('variety_cool', { idol: 70, variety: 76, cute: 54, cool: 72 }),
  '\u65b0\u4e95\u5f69\u6c38': manualArchetype('idol_cool', { idol: 84, variety: 60, cute: 34, cool: 93 }),
  '\u5de5\u85e4\u83ef\u7d14': manualArchetype('idol_cool', { idol: 82, variety: 54, cute: 46, cool: 88 }),
  '\u4e45\u4fdd\u59eb\u83dc\u4e43': manualArchetype('idol_cute', { idol: 82, variety: 50, cute: 88, cool: 36 }),
  '\u8feb\u7531\u82bd\u5b9f': manualArchetype('variety_cool', { idol: 62, variety: 88, cute: 40, cool: 80 }),
  '\u6210\u7530\u9999\u59eb\u5948': manualArchetype('idol_cool', { idol: 86, variety: 60, cute: 36, cool: 95 }),
  '\u516b\u6728\u611b\u6708': manualArchetype('idol_cute', { idol: 88, variety: 60, cute: 91, cool: 34 }),
  '\u5c71\u53e3\u7d50\u611b': manualArchetype('variety_cool', { idol: 68, variety: 84, cute: 44, cool: 84 }),
  '\u4f0a\u85e4\u767e\u82b1': manualArchetype('variety_cute', { idol: 72, variety: 90, cute: 76, cool: 46 }),
  '\u5965\u672c\u30ab\u30a4\u30ea': manualArchetype('variety_cool', { idol: 66, variety: 78, cute: 54, cool: 76 }),
  '\u5ddd\u6751\u7d50\u8863': manualArchetype('idol_cute', { idol: 86, variety: 58, cute: 88, cool: 40 }),
  '\u767d\u9ce5\u6c99\u601c': manualArchetype('idol_cool', { idol: 82, variety: 58, cute: 42, cool: 90 }),
  '\u82b1\u7530\u85cd\u8863': manualArchetype('variety_cute', { idol: 68, variety: 88, cute: 82, cool: 40 }),
  '\u5927\u8cc0\u5f69\u59eb': manualArchetype('variety_cute', { idol: 66, variety: 82, cute: 80, cool: 44 }),
  '\u8fd1\u85e4\u6c99\u6a39': manualArchetype('idol_cute', { idol: 83, variety: 50, cute: 89, cool: 32 }),
  '\u4e38\u5c71\u3072\u306a\u305f': manualArchetype('variety_cute', { idol: 68, variety: 80, cute: 82, cool: 46 }),
  '\u9ad9\u6a4b\u821e\u685c': manualArchetype('idol_cute', { idol: 82, variety: 48, cute: 88, cool: 34 }),
  '\u7530\u4e2d\u6c99\u53cb\u5229': manualArchetype('balanced', { idol: 72, variety: 74, cute: 76, cool: 56 }),
  '\u7267\u6238\u611b\u8309': manualArchetype('idol_cute', { idol: 80, variety: 54, cute: 86, cool: 40 }),
  '\u68ee\u5ddd\u512a': manualArchetype('variety_cool', { idol: 64, variety: 78, cute: 58, cool: 74 }),
  '\u6e21\u9089\u8475\u5fc3': manualArchetype('idol_cute', { idol: 79, variety: 56, cute: 84, cool: 42 }),
});

export function createDefaultStyleTrendState() {
  const current = STYLE_ARCHETYPE_MAP.idol_cute;
  const forecast = STYLE_ARCHETYPE_MAP.variety_cute;
  return {
    cycleIndex: 0,
    currentKey: current.key,
    currentLabel: current.label,
    forecastKey: forecast.key,
    forecastLabel: forecast.label,
    confidence: 58,
    lastEvaluatedTick: null,
    lastReportCycle: null,
    lastSignals: [],
    recommendedMemberIds: [],
    recommendedMembers: [],
    history: [],
  };
}

export function ensureStyleTrendState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureStyleTrendState() requires a valid gameState.');
  }

  if (!gameState.trends || typeof gameState.trends !== 'object') {
    gameState.trends = {};
  }
  if (!gameState.trends.style || typeof gameState.trends.style !== 'object') {
    gameState.trends.style = createDefaultStyleTrendState();
  }
  if (!Array.isArray(gameState.trends.style.history)) {
    gameState.trends.style.history = [];
  }

  if (!gameState.records || typeof gameState.records !== 'object') {
    gameState.records = {};
  }
  if (!Array.isArray(gameState.records.trendReports)) {
    gameState.records.trendReports = [];
  }

  if (!gameState.schedules || typeof gameState.schedules !== 'object') {
    gameState.schedules = {};
  }
  if (!Array.isArray(gameState.schedules.inbox)) {
    gameState.schedules.inbox = [];
  }

  return gameState.trends.style;
}

export function getStyleTrendSnapshot(gameState) {
  const trendState = ensureStyleTrendState(gameState);
  return clonePlain(trendState);
}

export function getStyleDemandTemplate(key = 'idol_cute') {
  return createStyleDemand({ key });
}

export function getMemberStyleArchetype(member) {
  const derivedAxes = deriveMemberStyleAxes(member);
  const manualProfile = resolveManualArchetypeProfile(member);
  const blendedAxes = manualProfile
    ? blendAxes(manualProfile, derivedAxes, num(manualProfile.blendWeight, 0.9))
    : derivedAxes;
  const key = clean(manualProfile?.key) || determineArchetypeKey(blendedAxes);
  const template = STYLE_ARCHETYPE_MAP[key] || STYLE_ARCHETYPE_MAP.balanced;

  return {
    ...template,
    idol: round2(blendedAxes.idol),
    variety: round2(blendedAxes.variety),
    cute: round2(blendedAxes.cute),
    cool: round2(blendedAxes.cool),
    displayLabel: `${template.shortLabel} / ${template.label}`,
    memberId: String(member?.id || ''),
    manual: Boolean(manualProfile),
  };
}

export function resolveStyleDemand(gameState, options = {}) {
  ensureStyleTrendState(gameState);

  const currentTrendKey = clean(gameState?.trends?.style?.currentKey) || 'idol_cute';
  const trendKey = clean(options?.trendKey || options?.trendKeyOverride || options?.demand?.trendKey) || currentTrendKey;
  const explicitKey = clean(options?.styleKey || options?.key || options?.demandKey);
  const baseKey =
    explicitKey ||
    clean(options?.demand?.sourceKey) ||
    resolveDemandKeyFromContext({
      domain: options.domain,
      subtype: options.subtype,
      titleTheme: options.titleTheme,
      targetAudience: options.targetAudience,
    }) ||
    trendKey;

  const baseAxes = STYLE_ARCHETYPE_MAP[baseKey] || STYLE_ARCHETYPE_MAP.idol_cute;
  const trendAxes = STYLE_ARCHETYPE_MAP[trendKey] || STYLE_ARCHETYPE_MAP[currentTrendKey] || STYLE_ARCHETYPE_MAP.idol_cute;
  const strictKey = options.strictKey === true || clean(options.mode).toLowerCase() === 'strict';
  const blendWeight = strictKey ? 1 : explicitKey ? 0.78 : 0.6;
  const blendedAxes = strictKey ? { ...baseAxes } : blendAxes(baseAxes, trendAxes, blendWeight);
  const key = determineArchetypeKey(blendedAxes);
  const template = STYLE_ARCHETYPE_MAP[key] || STYLE_ARCHETYPE_MAP.idol_cute;

  return {
    key,
    sourceKey: baseKey,
    trendKey,
    label: template.label,
    shortLabel: template.shortLabel,
    familyLabel: template.familyLabel,
    idol: round2(blendedAxes.idol),
    variety: round2(blendedAxes.variety),
    cute: round2(blendedAxes.cute),
    cool: round2(blendedAxes.cool),
  };
}

export function evaluateCastStyleFit(gameState, memberIds = [], demand = {}, options = {}) {
  ensureStyleTrendState(gameState);
  const resolvedDemand =
    demand && typeof demand === 'object' && ('idol' in demand || 'variety' in demand || 'cute' in demand || 'cool' in demand)
      ? normalizeDemand(demand, gameState)
      : resolveStyleDemand(gameState, demand || {});

  const uniqueIds = uniqueStrings(memberIds);
  const centerId = clean(options.centerId);
  const frontSet = new Set(uniqueStrings(options.frontIds));
  const memberReports = uniqueIds
    .map((memberId) => getMember(gameState, memberId))
    .filter(Boolean)
    .map((member) => {
      const archetype = getMemberStyleArchetype(member);
      const rawFit = scoreArchetypeFit(archetype, resolvedDemand);
      const fit =
        member.id === centerId
          ? rawFit + 4.5
          : frontSet.has(member.id)
            ? rawFit + 2.2
            : rawFit;
      return {
        memberId: member.id,
        name: resolveMemberName(member),
        fit: round2(clamp(fit, 0, 100)),
        rawFit: round2(rawFit),
        archetypeKey: archetype.key,
        archetypeLabel: archetype.label,
      };
    })
    .sort((left, right) => right.fit - left.fit);

  const composition = createZeroComposition();
  memberReports.forEach((report) => {
    if (composition[report.archetypeKey] != null) {
      composition[report.archetypeKey] += 1;
    } else {
      composition.balanced += 1;
    }
  });

  const dominantQuadrant = resolveDominantQuadrant(composition);
  const averageFit = average(memberReports.map((item) => item.fit));
  const matchedCount = memberReports.filter((item) => item.fit >= 68).length;
  const strongMatchCount = memberReports.filter((item) => item.fit >= 80).length;
  const matchedRatio = matchedCount / Math.max(1, memberReports.length);
  const strongRatio = strongMatchCount / Math.max(1, memberReports.length);
  const alignmentBonus =
    dominantQuadrant === resolvedDemand.key
      ? 6.2
      : dominantQuadrant === 'balanced'
        ? 2.8
        : composition[resolvedDemand.key] > 1
          ? 1.4
          : 0;
  const mismatchPenalty =
    matchedRatio < 0.2
      ? 6.4
      : dominantQuadrant !== resolvedDemand.key && matchedRatio < 0.34
        ? 4.4
        : strongRatio < 0.16 && averageFit < 62
          ? 2.2
        : 0;
  const centeredFit = centerId ? (memberReports.find((item) => item.memberId === centerId)?.fit ?? 0) : 0;
  const curveBase = curveStyleEvaluationScore(averageFit);
  const finalScore = clamp(
    curveBase + matchedRatio * 9.2 + strongRatio * 6.2 + alignmentBonus + Math.max(0, centeredFit - 74) * 0.1 - mismatchPenalty,
    24,
    100
  );
  const topMatches = memberReports.slice(0, 5).map((item) => item.name);
  const envelope = resolveStyleFitEnvelope(finalScore);

  return {
    demandKey: resolvedDemand.key,
    demandLabel: resolvedDemand.label,
    demand: resolvedDemand,
    score: round2(finalScore),
    averageFit: round2(averageFit),
    dominantQuadrant,
    dominantLabel: (STYLE_ARCHETYPE_MAP[dominantQuadrant] || STYLE_ARCHETYPE_MAP.balanced).label,
    matchedCount,
    strongMatchCount,
    matchedRatio: round2(matchedRatio),
    memberCount: memberReports.length,
    composition,
    topMatches,
    memberReports,
    scoreBand: envelope.key,
    scoreBandLabel: envelope.label,
    rewardMultiplier: envelope.rewardMultiplier,
    fanMultiplier: envelope.fanMultiplier,
    growthMultiplier: envelope.growthMultiplier,
    pressureMultiplier: envelope.pressureMultiplier,
    notes: buildStyleEvaluationNotes(finalScore, resolvedDemand, dominantQuadrant, topMatches),
  };
}

export function grantStyleMomentum(gameState, memberIds = [], evaluation = null, source = {}) {
  if (!evaluation || num(evaluation.score, 0) < 68) {
    return [];
  }

  const tick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  const envelope = resolveStyleFitEnvelope(evaluation.score);
  const durationWeeks = num(evaluation.score, 0) >= 90 ? 8 : num(evaluation.score, 0) >= 80 ? 6 : 4;
  const baseMultiplier = clamp(num(envelope.growthMultiplier, 1), 1.08, 1.58);
  const boosted = [];

  uniqueStrings(memberIds).forEach((memberId) => {
    const member = getMember(gameState, memberId);
    if (!member) return;
    const memberFit =
      evaluation.memberReports?.find((item) => item.memberId === member.id)?.fit ??
      evaluation.score;
    if (num(memberFit, 0) < 70) return;

    if (!member.gameplay || typeof member.gameplay !== 'object') {
      member.gameplay = {};
    }

    const multiplier = clamp(baseMultiplier + Math.max(0, num(memberFit, 0) - 82) / 115, 1.08, 1.68);
    member.gameplay.styleMomentum = {
      sourceType: clean(source.sourceType || source.domain || 'styleMomentum'),
      sourceId: clean(source.sourceId || source.eventId || source.projectId),
      archetypeKey: clean(evaluation.demandKey || evaluation.demand?.key || evaluation.dominantQuadrant),
      demandLabel: clean(evaluation.demandLabel),
      expMultiplier: round2(multiplier),
      grantedAtTick: tick,
      activeUntilTick: tick + durationWeeks,
      fitScore: round2(memberFit),
      scoreBand: clean(envelope.key),
    };
    boosted.push({
      memberId: member.id,
      name: resolveMemberName(member),
      expMultiplier: round2(multiplier),
      activeUntilTick: tick + durationWeeks,
    });
  });

  return boosted;
}

export function resolveStyleMomentumExpMultiplier(member, gameState) {
  const momentum = member?.gameplay?.styleMomentum;
  if (!momentum || typeof momentum !== 'object') return 1;

  const currentTick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  if (num(momentum.activeUntilTick, -1) < currentTick) {
    return 1;
  }

  return clamp(num(momentum.expMultiplier, 1), 1, 2);
}

export function resolveStyleFitEnvelope(score) {
  const safeScore = clamp(num(score, 0), 0, 100);
  return STYLE_FIT_BANDS.find((band) => safeScore >= band.min) || STYLE_FIT_BANDS[STYLE_FIT_BANDS.length - 1];
}

export function recommendTrendCast(gameState, options = {}) {
  ensureStyleTrendState(gameState);
  const demand =
    options.demand && typeof options.demand === 'object' && ('idol' in options.demand || 'variety' in options.demand || 'cute' in options.demand || 'cool' in options.demand)
      ? normalizeDemand(options.demand, gameState)
      : resolveStyleDemand(gameState, options);
  const castSize = clamp(Math.round(num(options.castSize, options.memberCount, options.limit, options.defaultSize, 6)), 1, 24);
  const ranked = rankCastCandidates(gameState, demand, {
    domain: clean(options.domain).toLowerCase() || 'general',
    limit: Math.max(castSize + 6, num(options.limit, castSize + 6)),
    includeUnavailable: options.includeUnavailable === true,
    memberFilter: options.memberFilter,
    preferredIds: options.preferredIds,
  });
  const selected = ranked.slice(0, castSize);
  const castIds = selected.map((item) => item.memberId);
  const centerId = selected.slice().sort((left, right) => right.centerScore - left.centerScore)[0]?.memberId || '';
  const frontIds = selected
    .slice()
    .sort((left, right) => right.frontScore - left.frontScore)
    .slice(0, Math.min(4, castSize))
    .map((item) => item.memberId);
  const evaluation = evaluateCastStyleFit(gameState, castIds, demand, { centerId, frontIds });

  return {
    demand,
    trendKey: clean(options.trendKey || options.trendKeyOverride || demand.trendKey),
    castIds,
    centerId,
    frontIds,
    evaluation,
    recommendedMembers: selected,
    bench: ranked.slice(castSize, castSize + 6),
  };
}

export function refreshStyleTrendState(gameState, context = {}) {
  const trendState = ensureStyleTrendState(gameState);
  const tick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  const cycleIndex = Math.floor(tick / STYLE_TREND_INTERVAL_WEEKS);
  const previousCycle = num(trendState.cycleIndex, 0);
  const signals = collectStyleSignals(gameState, tick);
  const marketBias = buildMarketBias(gameState, cycleIndex);
  const weights = createZeroWeightMap();

  STYLE_ROTATION.forEach((key, index) => {
    const rotationWeight = index === cycleIndex % STYLE_ROTATION.length ? 22 : 8;
    weights[key] += rotationWeight;
  });
  Object.entries(marketBias).forEach(([key, value]) => {
    weights[key] += num(value, 0);
  });
  signals.forEach((signal) => {
    if (weights[signal.key] == null) return;
    weights[signal.key] += num(signal.weight, 0);
  });

  const currentKey = resolveTopWeightedKey(weights, STYLE_ROTATION[cycleIndex % STYLE_ROTATION.length]);
  const forecastWeights = { ...weights };
  forecastWeights[currentKey] *= 0.72;
  forecastWeights[STYLE_ROTATION[(cycleIndex + 1) % STYLE_ROTATION.length]] += 12;
  const forecastKey = resolveTopWeightedKey(
    forecastWeights,
    STYLE_ROTATION[(cycleIndex + 1) % STYLE_ROTATION.length]
  );

  const current = STYLE_ARCHETYPE_MAP[currentKey] || STYLE_ARCHETYPE_MAP.idol_cute;
  const forecast = STYLE_ARCHETYPE_MAP[forecastKey] || STYLE_ARCHETYPE_MAP.variety_cute;
  const confidence = clamp(54 + Math.max(0, weights[currentKey] - forecastWeights[forecastKey] * 0.4), 50, 92);
  const recommended = rankRecommendedMembers(gameState, createStyleDemand({ key: forecastKey }), 6);

  trendState.cycleIndex = cycleIndex;
  trendState.currentKey = current.key;
  trendState.currentLabel = current.label;
  trendState.forecastKey = forecast.key;
  trendState.forecastLabel = forecast.label;
  trendState.confidence = round2(confidence);
  trendState.lastEvaluatedTick = tick;
  trendState.lastSignals = signals.slice(0, 8).map((signal) => ({
    source: signal.source,
    key: signal.key,
    weight: round2(signal.weight),
    note: signal.note,
  }));
  trendState.recommendedMemberIds = recommended.map((item) => item.memberId);
  trendState.recommendedMembers = recommended.map((item) => item.name);

  trendState.history.push({
    tick,
    cycleIndex,
    currentKey: current.key,
    forecastKey: forecast.key,
    confidence: round2(confidence),
  });
  trimHistory(trendState.history, STYLE_TREND_REPORT_LIMIT);

  const reportsQueued =
    previousCycle !== cycleIndex || trendState.lastReportCycle == null
      ? queueTrendReports(gameState, trendState, signals)
      : [];
  if (reportsQueued.length > 0) {
    trendState.lastReportCycle = cycleIndex;
  }

  return {
    snapshot: clonePlain(trendState),
    reportsQueued,
    currentDemand: createStyleDemand({ key: current.key }),
    forecastDemand: createStyleDemand({ key: forecast.key }),
  };
}

function queueTrendReports(gameState, trendState, signals) {
  const cycleIndex = Math.max(0, Math.round(num(trendState.cycleIndex, 0)));
  const currentLabel = clean(trendState.currentLabel);
  const forecastLabel = clean(trendState.forecastLabel);
  const recommendedMembers = Array.isArray(trendState.recommendedMembers) ? trendState.recommendedMembers : [];
  const topSignal = signals[0];
  const dateKey = clean(gameState?.meta?.date);
  const reports = [
    {
      id: `trend_media_${cycleIndex}`,
      kind: 'report',
      subtype: 'media',
      source: 'trendDesk:media',
      title: `媒體桌 / \u7576\u524d\u4e3b\u65cb\u5f8b\uff1a${currentLabel}`,
      dateKey,
      notes: [
        `\u7576\u524d\u5e02\u5834\u4e3b\u65cb\u5f8b\uff1a${currentLabel}`,
        `\u4e0b\u4e00\u6ce2\u50be\u5411\uff1a${forecastLabel}`,
        topSignal ? `\u672c\u8f2a\u6700\u5f37\u8a0a\u865f\uff1a${topSignal.note}` : '\u672c\u8f2a\u6c92\u6709\u51fa\u73fe\u8db3\u4ee5\u58d3\u5012\u5176\u4ed6\u8c61\u9650\u7684\u55ae\u4e00\u8a0a\u865f\u3002',
      ],
      metadata: {
        readOnly: true,
        channelType: 'trend',
        sourceLabel: '媒體桌',
        reportType: 'media',
        currentTrendKey: trendState.currentKey,
        currentTrendLabel: currentLabel,
        forecastTrendKey: trendState.forecastKey,
        forecastTrendLabel: forecastLabel,
        confidence: round2(trendState.confidence),
        recommendedQuadrants: [currentLabel, forecastLabel],
        recommendedMembers,
      },
    },
    {
      id: `trend_sns_${cycleIndex}`,
      kind: 'report',
      subtype: 'sns',
      source: 'trendDesk:sns',
      title: '\u793e\u7fa4\u89c0\u6e2c / \u4e0b\u8f2a\u71b1\u9ede\u9810\u8b66',
      dateKey,
      notes: [
        `\u793e\u7fa4\u73fe\u5728\u4ecd\u504f\u5411\u8ffd\u9010 ${currentLabel} \u7684\u56de\u61c9\u6a21\u677f\u3002`,
        `\u4f46\u4e0b\u4e00\u8f2a\u6700\u6709\u6a5f\u6703\u5347\u6eab\u7684\u662f ${forecastLabel}\u3002`,
        recommendedMembers.length
          ? `\u53ef\u512a\u5148\u6e2c\u8a66\u7684\u6210\u54e1\uff1a${recommendedMembers.slice(0, 4).join(' / ')}`
          : '\u672c\u8f2a\u66ab\u6642\u672a\u6709\u660e\u986f\u9ad8\u512a\u5148\u6e2c\u8a66\u540d\u55ae\u3002',
      ],
      metadata: {
        readOnly: true,
        channelType: 'trend',
        sourceLabel: '\u793e\u7fa4\u89c0\u6e2c',
        reportType: 'sns',
        currentTrendKey: trendState.currentKey,
        currentTrendLabel: currentLabel,
        forecastTrendKey: trendState.forecastKey,
        forecastTrendLabel: forecastLabel,
        confidence: round2(trendState.confidence),
        recommendedQuadrants: [forecastLabel],
        recommendedMembers,
      },
    },
  ];

  const queued = [];
  reports.forEach((entry) => {
    if (hasInboxReference(gameState, entry.id)) return;
    gameState.schedules.inbox.push(entry);
    gameState.records.trendReports.push({
      id: entry.id,
      tick: Math.max(0, Math.round(num(gameState?.meta?.tick, 0))),
      dateKey,
      subtype: entry.subtype,
      currentTrendKey: trendState.currentKey,
      forecastTrendKey: trendState.forecastKey,
      confidence: round2(trendState.confidence),
    });
    queued.push(entry.id);
  });

  trimHistory(gameState.records.trendReports, STYLE_TREND_REPORT_LIMIT);
  return queued;
}

function collectStyleSignals(gameState, currentTick) {
  const cutoffTick = Math.max(0, currentTick - STYLE_TREND_SIGNAL_WINDOW + 1);
  const signals = [];

  coerceArray(gameState?.records?.singleHistory).forEach((entry) => {
    const tick = num(entry?.settledAtTick, -1);
    if (tick < cutoffTick) return;
    const key = clean(entry?.styleDemandKey || entry?.styleDominantQuadrant || inferStyleKeyFromSingle(entry));
    if (!key || !STYLE_ARCHETYPE_MAP[key]) return;
    const ratio = Math.max(0.55, num(entry?.actualSales, 0) / Math.max(1, num(entry?.projectedSales, 1)));
    signals.push({
      source: 'single',
      key,
      weight: round2(6 + ratio * 8 + num(entry?.styleTrendFit, 0) * 0.04),
      note: `${clean(entry?.title) || 'Single'} \u7684\u56de\u61c9\u6700\u504f\u5411 ${STYLE_ARCHETYPE_MAP[key].label}\u3002`,
    });
  });

  coerceArray(gameState?.records?.jobHistory).forEach((entry) => {
    const tick = num(entry?.tick, -1);
    if (tick < cutoffTick) return;
    const key = clean(entry?.styleDemandKey || entry?.styleDominantQuadrant || inferStyleKeyFromJob(entry));
    if (!key || !STYLE_ARCHETYPE_MAP[key]) return;
    signals.push({
      source: 'job',
      key,
      weight: round2(3 + num(entry?.quality, 0) * 0.06 + num(entry?.styleTrendFit, 0) * 0.03),
      note: `${clean(entry?.title) || '\u5de5\u4f5c'} \u7684\u6700\u4f73\u56de\u61c9\u4f86\u81ea ${STYLE_ARCHETYPE_MAP[key].shortLabel}\u3002`,
    });
  });

  coerceArray(gameState?.records?.liveHistory).forEach((entry) => {
    const tick = num(entry?.tick, -1);
    if (tick < cutoffTick) return;
    const key = clean(entry?.styleDemandKey || entry?.styleDominantQuadrant || inferStyleKeyFromLive(entry));
    if (!key || !STYLE_ARCHETYPE_MAP[key]) return;
    signals.push({
      source: 'live',
      key,
      weight: round2(4 + num(entry?.quality, 0) * 0.07 + num(entry?.attendance, 0) * 0.002),
      note: `${clean(entry?.title) || 'Live'} \u7528 ${STYLE_ARCHETYPE_MAP[key].label} \u53bb\u5305\u88dd\u6642\u53cd\u61c9\u6700\u5f37\u3002`,
    });
  });

  return signals.sort((left, right) => right.weight - left.weight);
}

function buildMarketBias(gameState, cycleIndex) {
  const fanTrust = num(gameState?.global?.fanTrust, 70);
  const reputation = num(gameState?.global?.reputation, 65);
  const saturation = num(gameState?.global?.campaignSaturation, 0);
  const wallet = num(gameState?.global?.fanWalletIndex, 100);
  const snsSize = num(gameState?.fanbase?.segments?.sns?.size, 0);
  const femaleSize = num(gameState?.fanbase?.segments?.female?.size, 0);
  const newFanSize = num(gameState?.fanbase?.segments?.newFans?.size, 0);

  return {
    idol_cute: round2((fanTrust * 0.08 + newFanSize * 0.0015) - saturation * 0.05),
    idol_cool: round2((reputation * 0.09 + femaleSize * 0.0016) + Math.max(0, wallet - 90) * 0.04),
    variety_cute: round2((snsSize * 0.0018 + fanTrust * 0.05) + (cycleIndex % 2 === 1 ? 2.4 : 0)),
    variety_cool: round2((reputation * 0.07 + snsSize * 0.0014) + Math.max(0, saturation - 6) * 0.08),
  };
}

function rankRecommendedMembers(gameState, demand, limit = 5) {
  return rankCastCandidates(gameState, demand, {
    domain: 'general',
    limit,
    includeUnavailable: false,
  }).map((item) => ({
    memberId: item.memberId,
    name: item.name,
    score: item.score,
  }));
}

function deriveMemberStyleAxes(member) {
  const attributes = member?.attributes || member?.raw?.attributes || {};
  return {
    idol: clamp(
      num(attributes.fan_service, attributes.fanService, 58) * 0.26 +
        num(attributes.expression, 56) * 0.16 +
        num(attributes.stage_presence, attributes.stagePresence, 58) * 0.18 +
        num(attributes.popularity, 52) * 0.16 +
        num(attributes.visual_marketability, attributes.visual, 54) * 0.12 +
        num(attributes.professionalism, 56) * 0.12,
      0,
      100
    ),
    variety: clamp(
      num(attributes.talk, 54) * 0.32 +
        num(attributes.variety_sense, attributes.varietySense, 52) * 0.3 +
        num(attributes.sns_skill, attributes.snsSkill, 50) * 0.16 +
        num(attributes.teamwork, 54) * 0.1 +
        num(attributes.fan_service, attributes.fanService, 56) * 0.12,
      0,
      100
    ),
    cute: clamp(
      num(attributes.fan_service, attributes.fanService, 58) * 0.3 +
        num(attributes.expression, 56) * 0.18 +
        num(attributes.visual_marketability, attributes.visual, 54) * 0.22 +
        num(attributes.sns_skill, attributes.snsSkill, 50) * 0.08 +
        num(attributes.popularity, 52) * 0.1 +
        num(attributes.talk, 52) * 0.12,
      0,
      100
    ),
    cool: clamp(
      num(attributes.stage_presence, attributes.stagePresence, 58) * 0.24 +
        num(attributes.dance, 56) * 0.22 +
        num(attributes.professionalism, 56) * 0.18 +
        num(attributes.consistency, 54) * 0.18 +
        num(attributes.visual_marketability, attributes.visual, 54) * 0.1 +
        num(attributes.vocal, 52) * 0.08,
      0,
      100
    ),
  };
}

function resolveManualArchetypeProfile(member) {
  const names = [
    member?.profile?.canonicalKey,
    member?.profile?.name_ja,
    member?.profile?.nickname,
    member?.displayName,
    member?.raw?.profile?.canonicalKey,
    member?.raw?.profile?.name_ja,
    member?.raw?.displayName,
  ]
    .map(collapseName)
    .filter(Boolean);

  for (const name of names) {
    if (MANUAL_MEMBER_ARCHETYPE[name]) return MANUAL_MEMBER_ARCHETYPE[name];
  }
  return null;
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

function normalizeDemand(demand = {}, gameState = null) {
  const resolvedKey = clean(demand.key) && STYLE_ARCHETYPE_MAP[clean(demand.key)]
    ? clean(demand.key)
    : determineArchetypeKey(demand);
  const template = STYLE_ARCHETYPE_MAP[resolvedKey] || STYLE_ARCHETYPE_MAP.idol_cute;
  const safe = {
    key: template.key,
    label: template.label,
    shortLabel: template.shortLabel,
    familyLabel: template.familyLabel,
    idol: round2(clamp(num(demand.idol, template.idol), 0, 100)),
    variety: round2(clamp(num(demand.variety, template.variety), 0, 100)),
    cute: round2(clamp(num(demand.cute, template.cute), 0, 100)),
    cool: round2(clamp(num(demand.cool, template.cool), 0, 100)),
  };
  if (gameState) {
    safe.trendKey = clean(demand.trendKey || gameState?.trends?.style?.currentKey) || 'idol_cute';
    safe.sourceKey = clean(demand.sourceKey) || safe.key;
  }
  return safe;
}

function createStyleDemand(seed = {}) {
  const key = clean(seed.key) || 'idol_cute';
  const template = STYLE_ARCHETYPE_MAP[key] || STYLE_ARCHETYPE_MAP.idol_cute;
  return {
    key: template.key,
    sourceKey: template.key,
    trendKey: template.key,
    label: template.label,
    shortLabel: template.shortLabel,
    familyLabel: template.familyLabel,
    idol: template.idol,
    variety: template.variety,
    cute: template.cute,
    cool: template.cool,
  };
}

function resolveDemandKeyFromContext(options = {}) {
  const domain = clean(options.domain).toLowerCase();
  const subtype = clean(options.subtype).toLowerCase();
  const titleTheme = clean(options.titleTheme).toLowerCase();
  const targetAudience = clean(options.targetAudience).toLowerCase();

  if (domain === 'single') {
    if (titleTheme === 'experimental') return 'variety_cool';
    if (titleTheme === 'drama') return 'idol_cool';
    if (titleTheme === 'underdog') return 'variety_cute';
    if (targetAudience === 'sns') return 'variety_cute';
    if (targetAudience === 'global') return 'idol_cool';
    if (targetAudience === 'theater') return 'variety_cool';
    return 'idol_cute';
  }

  if (domain === 'job') {
    if (subtype === 'brand') return 'idol_cool';
    if (subtype === 'tv') return 'variety_cute';
    if (subtype === 'radio') return 'variety_cool';
    if (subtype === 'magazine') return 'idol_cool';
    if (subtype === 'shortvideo') return 'variety_cool';
    if (subtype === 'stream') return 'variety_cute';
    return 'balanced';
  }

  if (domain === 'live') {
    if (subtype === 'handshake') return 'idol_cute';
    if (subtype === 'fanevent') return 'variety_cute';
    if (subtype === 'concert') return 'idol_cool';
    if (subtype === 'theater') return 'balanced';
    return 'balanced';
  }

  return '';
}

function scoreArchetypeFit(archetype, demand) {
  const distance =
    Math.abs(num(archetype.idol, 0) - num(demand.idol, 0)) * 0.27 +
    Math.abs(num(archetype.variety, 0) - num(demand.variety, 0)) * 0.27 +
    Math.abs(num(archetype.cute, 0) - num(demand.cute, 0)) * 0.22 +
    Math.abs(num(archetype.cool, 0) - num(demand.cool, 0)) * 0.24;
  const raw = clamp(100 - distance, 0, 100);
  if (raw < 36) return clamp(20 + raw * 0.58, 0, 100);
  if (raw < 56) return clamp(40.88 + (raw - 36) * 0.92, 0, 100);
  if (raw < 74) return clamp(59.28 + (raw - 56) * 1.08, 0, 100);
  return clamp(78.72 + (raw - 74) * 0.9, 0, 100);
}

function curveStyleEvaluationScore(averageFit) {
  const fit = clamp(num(averageFit, 0), 0, 100);
  if (fit < 50) return 24 + fit * 0.48;
  if (fit < 64) return 48 + (fit - 50) * 0.9;
  if (fit < 80) return 60.6 + (fit - 64) * 1.26;
  return 80.76 + (fit - 80) * 0.88;
}

function rankCastCandidates(gameState, demand, options = {}) {
  const domain = clean(options.domain).toLowerCase() || 'general';
  const includeUnavailable = options.includeUnavailable === true;
  const preferredIds = new Set(uniqueStrings(options.preferredIds));
  const memberFilter = typeof options.memberFilter === 'function' ? options.memberFilter : null;
  const limit = Math.max(1, Math.round(num(options.limit, 8)));
  const weights = resolveCastRankingWeights(domain);

  return listMembers(gameState)
    .filter((member) => !memberFilter || memberFilter(member) !== false)
    .map((member) => {
      const archetype = getMemberStyleArchetype(member);
      const styleFit = scoreArchetypeFit(archetype, demand);
      const readiness = scoreMemberReadiness(member, domain);
      const growth = scoreMemberGrowthPotential(member);
      const stageCommand = scoreStageCommand(member);
      const momentum = scoreStyleMomentum(member, demand, gameState);
      const availability = isMemberCastable(member, domain);
      const preferredBoost = preferredIds.has(member.id) ? 2.4 : 0;
      const score = round2(
        styleFit * weights.style +
          readiness * weights.readiness +
          growth * weights.growth +
          stageCommand * weights.stage +
          momentum * weights.momentum +
          preferredBoost +
          (availability ? 0 : -18)
      );
      const centerScore = round2(
        styleFit * 0.54 +
          readiness * 0.12 +
          growth * 0.05 +
          stageCommand * 0.22 +
          momentum * 0.07 +
          preferredBoost
      );
      const frontScore = round2(
        styleFit * 0.6 +
          readiness * 0.14 +
          stageCommand * 0.18 +
          momentum * 0.05 +
          preferredBoost
      );
      return {
        memberId: member.id,
        name: resolveMemberName(member),
        archetypeKey: archetype.key,
        archetypeLabel: archetype.label,
        score,
        styleFit: round2(styleFit),
        readiness: round2(readiness),
        growth: round2(growth),
        stageCommand: round2(stageCommand),
        momentum: round2(momentum),
        availability,
        centerScore,
        frontScore,
      };
    })
    .filter((candidate) => includeUnavailable || candidate.availability)
    .sort((left, right) => right.score - left.score || right.styleFit - left.styleFit || right.readiness - left.readiness)
    .slice(0, limit);
}

function resolveCastRankingWeights(domain = 'general') {
  if (domain === 'live') {
    return {
      style: 0.6,
      readiness: 0.18,
      growth: 0.04,
      stage: 0.12,
      momentum: 0.06,
    };
  }

  if (domain === 'job') {
    return {
      style: 0.56,
      readiness: 0.14,
      growth: 0.1,
      stage: 0.14,
      momentum: 0.06,
    };
  }

  return {
    style: 0.62,
    readiness: 0.16,
    growth: 0.08,
    stage: 0.08,
    momentum: 0.06,
  };
}

function scoreMemberReadiness(member, domain = 'general') {
  const stamina = num(member?.status?.stamina, 100);
  const fatigue = num(member?.status?.fatigue, 0);
  const hiddenFatigue = num(member?.status?.hiddenFatigue, 0);
  const morale = num(member?.status?.morale, 75);
  const confidence = num(member?.status?.confidence, 70);
  const injuryDays = num(member?.status?.injuryDays, 0);
  const pressure = num(member?.status?.fanPressure, 0);
  const workloadBias = domain === 'live' ? 1.18 : domain === 'job' ? 0.92 : 1;
  const raw =
    stamina * 0.34 +
    morale * 0.2 +
    confidence * 0.16 +
    Math.max(0, 100 - fatigue) * 0.16 +
    Math.max(0, 100 - hiddenFatigue) * 0.1 +
    Math.max(0, 100 - pressure) * 0.04 -
    injuryDays * 8 * workloadBias;
  return clamp(raw, 0, 100);
}

function scoreMemberGrowthPotential(member) {
  const attributes = member?.attributes || {};
  const currentAbility = num(attributes.current_ability, attributes.currentAbility, 10);
  const potential = num(attributes.potential, currentAbility + 2);
  const ambition = num(attributes.ambition, 50);
  return clamp((potential - currentAbility) * 4 + ambition * 0.36 + num(member?.market?.fame, 0) * 0.06, 0, 100);
}

function scoreStageCommand(member) {
  const attributes = member?.attributes || {};
  return clamp(
    num(attributes.stage_presence, attributes.stagePresence, 50) * 0.42 +
      num(attributes.professionalism, 50) * 0.22 +
      num(attributes.teamwork, 50) * 0.14 +
      num(attributes.talk, 50) * 0.08 +
      num(attributes.vocal, 50) * 0.08 +
      num(attributes.dance, 50) * 0.06,
    0,
    100
  );
}

function scoreStyleMomentum(member, demand = {}, gameState = null) {
  const momentum = member?.gameplay?.styleMomentum;
  if (!momentum || typeof momentum !== 'object') return 0;
  const currentTick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  if (num(momentum.activeUntilTick, currentTick) < currentTick) return 0;

  const demandKey = clean(demand.key || demand.sourceKey);
  const sourceKey = clean(momentum.archetypeKey);
  const fitScore = clamp(num(momentum.fitScore, 0), 0, 100);
  if (!sourceKey) return 0;

  if (sourceKey === demandKey) {
    return clamp(8 + fitScore * 0.12, 0, 22);
  }

  const demandTemplate = STYLE_ARCHETYPE_MAP[demandKey];
  const sourceTemplate = STYLE_ARCHETYPE_MAP[sourceKey];
  if (!demandTemplate || !sourceTemplate) {
    return clamp(4 + fitScore * 0.05, 0, 10);
  }

  const overlap = scoreArchetypeFit(sourceTemplate, demandTemplate);
  return clamp(2 + overlap * 0.08 + fitScore * 0.03, 0, 14);
}

function isMemberCastable(member, domain = 'general') {
  if (!member || member?.profile?.status !== 'active') return false;
  if (member?.status?.availabilityLock === true) return false;
  if (num(member?.status?.injuryDays, 0) > 0) return false;

  const stamina = num(member?.status?.stamina, 100);
  const fatigue = num(member?.status?.fatigue, 0);
  const hiddenFatigue = num(member?.status?.hiddenFatigue, 0);
  if (domain === 'live') {
    return stamina > 24 && fatigue < 80 && hiddenFatigue < 86;
  }
  if (domain === 'job') {
    return stamina > 20 && fatigue < 84 && hiddenFatigue < 90;
  }
  return stamina > 16 && fatigue < 88 && hiddenFatigue < 92;
}

function buildStyleEvaluationNotes(score, demand, dominantQuadrant, topMatches) {
  const notes = [];
  if (num(score, 0) >= 90) {
    notes.push(`人選與${clean(demand.label)}完全同步。`);
  } else if (num(score, 0) >= 78) {
    notes.push(`人選可以穩穩落在${clean(demand.label)}路線內。`);
  } else if (num(score, 0) < 54) {
    notes.push(`人選正在逆著目前${clean(demand.label)}風向。`);
  } else {
    notes.push(`人選可用，但只係局部貼近${clean(demand.label)}路線。`);
  }
  if (dominantQuadrant && dominantQuadrant !== clean(demand.key)) {
    notes.push(`人選氣質偏向 ${STYLE_ARCHETYPE_MAP[dominantQuadrant]?.label || dominantQuadrant}。`);
  }
  if (Array.isArray(topMatches) && topMatches.length > 0) {
    notes.push(`Best-fit names: ${topMatches.slice(0, 3).join(' / ')}.`);
  }
  return notes;
}

function createZeroWeightMap() {
  return {
    idol_cute: 0,
    idol_cool: 0,
    variety_cute: 0,
    variety_cool: 0,
  };
}

function createZeroComposition() {
  return {
    idol_cute: 0,
    idol_cool: 0,
    variety_cute: 0,
    variety_cool: 0,
    balanced: 0,
  };
}

function resolveDominantQuadrant(composition = {}) {
  const pairs = Object.entries(composition);
  if (pairs.length === 0) return 'balanced';
  pairs.sort((left, right) => right[1] - left[1]);
  return clean(pairs[0]?.[0]) || 'balanced';
}

function resolveTopWeightedKey(weights = {}, fallback = 'idol_cute') {
  const pairs = Object.entries(weights);
  if (pairs.length === 0) return fallback;
  pairs.sort((left, right) => right[1] - left[1]);
  return clean(pairs[0]?.[0]) || fallback;
}

function blendAxes(primary, secondary, primaryWeight = 0.7) {
  const weight = clamp(num(primaryWeight, 0.7), 0, 1);
  const secondaryWeight = 1 - weight;
  return {
    idol: num(primary?.idol, 70) * weight + num(secondary?.idol, 70) * secondaryWeight,
    variety: num(primary?.variety, 70) * weight + num(secondary?.variety, 70) * secondaryWeight,
    cute: num(primary?.cute, 70) * weight + num(secondary?.cute, 70) * secondaryWeight,
    cool: num(primary?.cool, 70) * weight + num(secondary?.cool, 70) * secondaryWeight,
  };
}

function inferStyleKeyFromSingle(entry = {}) {
  return resolveDemandKeyFromContext({
    domain: 'single',
    titleTheme: entry?.titleTheme,
    targetAudience: entry?.targetAudience,
  });
}

function inferStyleKeyFromJob(entry = {}) {
  return resolveDemandKeyFromContext({
    domain: 'job',
    subtype: entry?.subtype,
  });
}

function inferStyleKeyFromLive(entry = {}) {
  return resolveDemandKeyFromContext({
    domain: 'live',
    subtype: entry?.subtype,
  });
}

function hasInboxReference(gameState, entryId) {
  const target = clean(entryId);
  return coerceArray(gameState?.schedules?.inbox).some((entry) => clean(entry?.id) === target);
}

function collapseName(value) {
  return String(value ?? '')
    .replace(/[\s・･\u3000]/g, '')
    .trim();
}

function resolveMemberName(member) {
  return clean(
    member?.displayName ||
      member?.profile?.name_ja ||
      member?.profile?.nickname ||
      member?.id
  );
}

function clonePlain(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function trimHistory(list, limit) {
  if (!Array.isArray(list)) return;
  if (list.length > limit) {
    list.splice(0, list.length - limit);
  }
}

function uniqueStrings(values = []) {
  return [...new Set(coerceArray(values).map((value) => clean(value)).filter(Boolean))];
}

function coerceArray(value) {
  return Array.isArray(value) ? value : [];
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function average(values = []) {
  const valid = coerceArray(values).map((value) => Number(value)).filter(Number.isFinite);
  if (valid.length === 0) return 0;
  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value)));
}

export default {
  STYLE_TREND_ENGINE_VERSION,
  STYLE_ARCHETYPE_MAP,
  createDefaultStyleTrendState,
  ensureStyleTrendState,
  getStyleTrendSnapshot,
  getStyleDemandTemplate,
  getMemberStyleArchetype,
  resolveStyleDemand,
  evaluateCastStyleFit,
  resolveStyleFitEnvelope,
  recommendTrendCast,
  grantStyleMomentum,
  resolveStyleMomentumExpMultiplier,
  refreshStyleTrendState,
};
