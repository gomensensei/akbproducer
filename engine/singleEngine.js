/**
 * AKB48 Manager / AKB Producer
 * engine/singleEngine.js
 *
 * 單曲製作與選拔引擎。
 *
 * 目標：
 * 1. 將 single project lifecycle 收口到同一份 shared GameState
 * 2. 實作企劃、選拔、Center、錄音、MV、宣傳、握手、發售週結算
 * 3. 將公平性、Center 壓力、落選反應、市場反應寫回 member / fanbase / global
 *
 * 設計原則：
 * - center 不是單看人氣，還要看壓力承受、舞台表現與公平觀感
 * - 高熱度 single 一定同時拉高 campaign saturation 與 member 壓力
 * - 落選與初選拔都要留下可累積後果，不是即時加減完就算
 */

import { getMember, listMembers } from '../state/gameState.js';
import { applyFanEventImpact, FAN_SEGMENT_KEYS } from './fanbaseEngine.js';
import { queueSingleFinanceSettlement } from './financeEngine.js';
import {
  evaluateCastStyleFit,
  grantStyleMomentum,
  resolveStyleDemand,
} from './styleTrendEngine.js';
import {
  createHandshakePlan,
  settleHandshakeTycoon,
} from './handshakeTycoon.js';
import { auditContractPromisesAfterSingle } from './contractNegotiationEngine.js';
import {
  applyLineupChemistrySelectionImpact,
  evaluateLineupChemistry,
} from './chemistryMatrixEngine.js';

export const SINGLE_ENGINE_VERSION = '0.1.0';

export const SINGLE_PHASE = Object.freeze({
  planning: 'planning',
  recording: 'recording',
  mv: 'mv',
  promo: 'promo',
  release: 'release',
  completed: 'completed',
});

const DEFAULT_PHASE_ORDER = Object.freeze([
  SINGLE_PHASE.planning,
  SINGLE_PHASE.recording,
  SINGLE_PHASE.mv,
  SINGLE_PHASE.promo,
  SINGLE_PHASE.release,
  SINGLE_PHASE.completed,
]);

export function runSinglePhase(gameState, context, report) {
  ensureSingleState(gameState);

  const activatedProject = activateNextSingleProject(gameState, context);
  const project = gameState?.singles?.currentProject || null;

  if (!project) {
    report.stats = {
      ...(report.stats || {}),
      activeProject: null,
      queuedProjects: gameState.singles.queuedProjects.length,
      nextEligibleTick: num(gameState?.singles?.cadence?.nextEligibleTick, 0),
      blockedReason: String(gameState?.singles?.cadence?.blockedReason || ''),
    };
    return {
      project: null,
      activatedProject,
      delta: { singlesAdvanced: 0 },
    };
  }

  const outcome = advanceSingleProject(gameState, project, context);
  const delta = {
    singlesAdvanced: outcome.advanced ? 1 : 0,
    fanTrustChange: round2(outcome.fanImpact.trust || 0),
    reputationChange: round2(outcome.fanImpact.reputation || 0),
    boardTrustChange: round2(outcome.fanImpact.boardTrust || 0),
    goodwillChange: round2(outcome.fanImpact.goodwill || 0),
    walletIndexChange: round2(outcome.fanImpact.wallet || 0),
    financePendingNetChange: round2(outcome.finance.netChange),
    financeEntriesQueued: outcome.finance.queuedEntries.length,
    moraleDrops: [...outcome.delta.moraleDrops],
    loyaltyDrops: [...outcome.delta.loyaltyDrops],
    crisisTriggered: [...outcome.delta.crisisTriggered],
  };

  report.stats = {
    ...(report.stats || {}),
    activeProjectId: project.id,
    phaseBefore: outcome.phaseBefore,
    phaseAfter: outcome.phaseAfter,
    title: project.title,
    selectedCount: project.lineup.senbatsuIds.length,
    fairnessRisk: round2(project.metrics.fairnessRisk),
    centerPressure: round2(project.metrics.centerPressure),
    projectedBuzz: round2(project.metrics.buzzScore),
    styleTrendFit: round2(project.metrics.styleTrendFit),
    projectedSales: round2(project.metrics.projectedSales),
    actualSales: round2(project.metrics.actualSales),
    queuedNetChange: round2(outcome.finance.netChange),
    financeEntriesQueued: outcome.finance.queuedEntries.length,
    handshakeRequired: Boolean(project.handshakePlan?.required),
    handshakeConfigured: Boolean(project.handshakePlan?.configured),
    handshakeOpsCost: round2(project.handshakeOutcome?.opsCost || 0),
    handshakeIncidentCount: round2(project.handshakeOutcome?.incidentCount || 0),
    handshakeDeadEyesCount: round2(project.handshakeOutcome?.deadEyesCount || 0),
  };

  if (project.metrics.fairnessRisk >= 60) {
    report.warnings.push('Single fairness risk is high.');
  }
  if (project.metrics.centerPressure >= 68) {
    report.warnings.push('Center pressure is entering a dangerous range.');
  }
  if (outcome.warnings.length > 0) {
    report.warnings.push(...outcome.warnings);
  }
  if (outcome.notes.length > 0) {
    report.stats.notes = [...outcome.notes];
  }

  return {
    activatedProject,
    project,
    outcome,
    delta,
  };
}

export function ensureSingleState(gameState) {
  if (!gameState.singles) {
    gameState.singles = {
      currentProject: null,
      queuedProjects: [],
      releaseLedger: [],
      history: [],
      cadence: {},
    };
  }

  if (!Array.isArray(gameState.singles.queuedProjects)) gameState.singles.queuedProjects = [];
  if (!Array.isArray(gameState.singles.releaseLedger)) gameState.singles.releaseLedger = [];
  if (!Array.isArray(gameState.singles.history)) gameState.singles.history = [];
  if (!gameState.singles.cadence || typeof gameState.singles.cadence !== 'object') {
    gameState.singles.cadence = {};
  }
  if (!('minReleaseGapWeeks' in gameState.singles.cadence)) gameState.singles.cadence.minReleaseGapWeeks = 12;
  if (!('campaignSupportWeeks' in gameState.singles.cadence)) gameState.singles.cadence.campaignSupportWeeks = 12;
  if (!('nextEligibleTick' in gameState.singles.cadence)) gameState.singles.cadence.nextEligibleTick = 0;
  if (!('lastReleaseTick' in gameState.singles.cadence)) gameState.singles.cadence.lastReleaseTick = null;
  if (!('blockedReason' in gameState.singles.cadence)) gameState.singles.cadence.blockedReason = '';

  return gameState.singles;
}

export function queueSingleProject(gameState, payload = {}) {
  ensureSingleState(gameState);
  const project = createSingleProject(gameState, payload);
  gameState.singles.queuedProjects.push(project);
  return project;
}

export function createSingleProject(gameState, payload = {}) {
  const tick = Number(gameState?.meta?.tick ?? 0);
  const id = payload.id || `single_${tick}_${Math.floor(Math.random() * 100000)}`;
  const title = String(payload.title || `Single ${tick + 1}`).trim();
  const versionCount = clamp(num(payload.versionCount, 3), 1, 12);
  const handshakeIntensity = clamp(num(payload.handshakeIntensity, 48), 0, 100);
  const promoIntensity = clamp(num(payload.promoIntensity, 55), 0, 100);
  const targetSenbatsuSize = clamp(num(payload.targetSenbatsuSize, 16), 5, 24);
  const handshakePlanPayload = resolveHandshakePlanPayload(payload);
  const handshakePlan = createHandshakePlan(handshakePlanPayload.config, {
    handshakeIntensity,
    configured: handshakePlanPayload.configured,
  });

  return {
    id,
    title,
    phase: SINGLE_PHASE.planning,
    phaseIndex: 0,
    titleTheme: String(payload.titleTheme || payload.concept || 'mainstream'),
    releaseFormat: String(payload.releaseFormat || 'cd'),
    targetSenbatsuSize,
    versionCount,
    handshakeIntensity,
    promoIntensity,
    qualityTarget: clamp(num(payload.qualityTarget, 68), 30, 100),
    targetAudience: String(payload.targetAudience || 'broad'),
    phaseHistory: [],
    lineup: {
      confirmed: payload.confirmedLineup === true,
      senbatsuIds: Array.isArray(payload.senbatsuIds) ? payload.senbatsuIds.map(String) : [],
      underIds: Array.isArray(payload.underIds) ? payload.underIds.map(String) : [],
      centerId: payload.centerId ? String(payload.centerId) : '',
      frontIds: Array.isArray(payload.frontIds) ? payload.frontIds.map(String) : [],
      firstTimeIds: [],
      droppedIds: [],
      fairnessNotes: [],
    },
    metrics: {
      planningScore: 0,
      centerSuitability: 0,
      lineupStrength: 0,
      fairnessRisk: 0,
      centerPressure: 0,
      handshakeStrength: 0,
      buzzScore: 0,
      qualityScore: 0,
      styleTrendFit: 0,
      projectedSales: 0,
      actualSales: 0,
      trustBacklash: 0,
      centerControversy: 0,
    },
    finance: {
      baseCost: clamp(num(payload.baseCost, 4200000), 100000, 999999999),
      additionalCost: 0,
      bookedBaseCost: 0,
      bookedCost: 0,
      revenue: 0,
      netChange: 0,
      pendingEntryIds: [],
      bookedPhases: [],
    },
    marketHooks: {
      fanImpactApplied: false,
      releaseSettled: false,
    },
    handshakePlan,
    handshakeOutcome: null,
    styleDemand: null,
    styleEvaluation: null,
    notes: [],
    createdAtTick: tick,
    settledAtTick: null,
    campaignWindowWeeks: Math.max(
      12,
      Math.round(num(gameState?.singles?.cadence?.minReleaseGapWeeks, 12)),
      Math.round(num(gameState?.singles?.cadence?.campaignSupportWeeks, 12))
    ),
  };
}

export function activateNextSingleProject(gameState, context) {
  ensureSingleState(gameState);

  if (gameState.singles.currentProject) return null;
  if (gameState.singles.queuedProjects.length === 0) return null;

  const currentTick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  const currentDate = String(gameState?.meta?.date || '');
  const cadence = gameState.singles.cadence;
  if (currentTick < num(cadence.nextEligibleTick, 0)) {
    cadence.blockedReason = `Single cadence lock until tick ${Math.round(num(cadence.nextEligibleTick, 0))}.`;
    return null;
  }
  cadence.blockedReason = '';

  const next = gameState.singles.queuedProjects.shift();
  gameState.singles.currentProject = next;

  if (!Array.isArray(gameState.schedules?.singleCampaigns)) {
    gameState.schedules.singleCampaigns = [];
  }

  const campaignWeeks = Math.max(
    12,
    Math.round(num(cadence.minReleaseGapWeeks, 12)),
    Math.round(num(cadence.campaignSupportWeeks, next.campaignWindowWeeks, 12))
  );
  gameState.schedules.singleCampaigns.push({
    projectId: next.id,
    title: next.title,
    phase: next.phase,
    promoIntensity: next.promoIntensity,
    handshakeIntensity: next.handshakeIntensity,
    versionCount: next.versionCount,
    styleDemand: structuredCloneSafe(next.styleDemand),
    lineupMemberIds: [...(next.lineup?.senbatsuIds ?? [])],
    frontIds: [...(next.lineup?.frontIds ?? [])],
    centerId: next.lineup?.centerId || '',
    campaignStartTick: currentTick,
    campaignStartDate: currentDate,
    campaignEndsAtTick: currentTick + campaignWeeks - 1,
    supportSeeded: false,
    generatedEventIds: [],
    generatedInviteIds: [],
    ownedPromoJobIds: [],
    status: 'active',
  });

  cadence.lastActivatedTick = currentTick;
  cadence.nextEligibleTick = currentTick + campaignWeeks;
  next.campaignWindowWeeks = campaignWeeks;

  return next;
}

export function advanceSingleProject(gameState, project, context) {
  const phaseBefore = project.phase;
  const notes = [];
  const warnings = [];
  const delta = {
    moraleDrops: [],
    loyaltyDrops: [],
    crisisTriggered: [],
  };
  const fanImpact = {};
  const finance = {
    costBooked: 0,
    baseCostPortion: 0,
    revenueBooked: 0,
    netChange: 0,
    queuedEntries: [],
  };
  let advanced = false;

  switch (project.phase) {
    case SINGLE_PHASE.planning: {
      const planning = resolvePlanningStage(gameState, project, context);
      notes.push(...planning.notes);
      delta.moraleDrops.push(...planning.delta.moraleDrops);
      delta.loyaltyDrops.push(...planning.delta.loyaltyDrops);
      advanced = moveProjectToNextPhase(project);
      break;
    }
    case SINGLE_PHASE.recording: {
      const recording = settleProductionStage(gameState, project, context, 'recording');
      notes.push(...recording.notes);
      finance.costBooked += recording.costBooked;
      finance.baseCostPortion += recording.baseCostPortion;
      finance.netChange -= recording.costBooked;
      advanced = moveProjectToNextPhase(project);
      break;
    }
    case SINGLE_PHASE.mv: {
      const mv = settleProductionStage(gameState, project, context, 'mv');
      notes.push(...mv.notes);
      finance.costBooked += mv.costBooked;
      finance.baseCostPortion += mv.baseCostPortion;
      finance.netChange -= mv.costBooked;
      advanced = moveProjectToNextPhase(project);
      break;
    }
    case SINGLE_PHASE.promo: {
      const promo = settlePromoStage(gameState, project, context);
      notes.push(...promo.notes);
      finance.costBooked += promo.costBooked;
      finance.baseCostPortion += promo.baseCostPortion;
      finance.netChange -= promo.costBooked;
      fanImpact.trust = promo.fanImpact.trust;
      fanImpact.goodwill = promo.fanImpact.goodwill;
      fanImpact.wallet = promo.fanImpact.wallet;
      fanImpact.reputation = promo.fanImpact.reputation;
      fanImpact.boardTrust = promo.fanImpact.boardTrust;
      advanced = moveProjectToNextPhase(project);
      break;
    }
    case SINGLE_PHASE.release: {
      const release = settleReleaseStage(gameState, project, context);
      notes.push(...release.notes);
      warnings.push(...(release.warnings || []));
      Object.assign(fanImpact, release.fanImpact);
      finance.revenueBooked += release.finance.revenueBooked;
      finance.costBooked += release.finance.costBooked;
      finance.baseCostPortion += release.finance.baseCostPortion;
      finance.netChange += release.finance.netChange;
      delta.moraleDrops.push(...release.delta.moraleDrops);
      delta.loyaltyDrops.push(...release.delta.loyaltyDrops);
      delta.crisisTriggered.push(...release.delta.crisisTriggered);
      advanced = moveProjectToNextPhase(project);
      break;
    }
    default:
      break;
  }

  if (finance.costBooked > 0 || finance.revenueBooked > 0) {
    const queuedEntries = queueSinglePhaseFinanceEntries(gameState, project, finance, context);
    finance.queuedEntries.push(...queuedEntries);
    project.finance.bookedBaseCost = round2(project.finance.bookedBaseCost + finance.baseCostPortion);
    project.finance.bookedCost = round2(project.finance.bookedCost + finance.costBooked);
    project.finance.revenue = round2(project.finance.revenue + finance.revenueBooked);
    project.finance.netChange = round2(project.finance.netChange + finance.netChange);
    project.finance.pendingEntryIds = uniqueStrings([
      ...project.finance.pendingEntryIds,
      ...queuedEntries.map((entry) => entry.id),
    ]);
    project.finance.bookedPhases = uniqueStrings([
      ...project.finance.bookedPhases,
      phaseBefore,
    ]);
  }

  updateSingleCampaignSchedule(gameState, project);

  if (phaseBefore === SINGLE_PHASE.release && project.phase === SINGLE_PHASE.completed) {
    syncLatestSingleReleaseLedger(gameState, project);
    finalizeCompletedSingle(gameState, project);
  }

  return {
    phaseBefore,
    phaseAfter: project.phase,
    advanced,
    notes,
    warnings,
    delta,
    fanImpact,
    finance,
  };
}

export function resolvePlanningStage(gameState, project, context) {
  const members = getEligibleSingleMembers(gameState);
  // A booked single keeps its credits during the release gap. Temporary absences
  // affect work on the day, but must not silently reopen the producer's selection.
  if (project.lineup.confirmed ?? project.id.startsWith('v2_full_week_single_')) {
    const eligible = new Set(members.map(member => member.id));
    for (const id of new Set(project.lineup.senbatsuIds)) {
      const credited = getMember(gameState,id);
      if (credited && !eligible.has(id)) members.push(credited);
    }
  }
  const previousProject = getPreviousCompletedSingle(gameState);
  const previousSenbatsu = new Set(previousProject?.lineup?.senbatsuIds ?? []);

  const scoredMembers = members
    .map((member) => ({
      memberId: member.id,
      member,
      selectionScore: calculateSenbatsuSelectionScore(member),
    }))
    .sort((a, b) => b.selectionScore - a.selectionScore);

  const lineupSeed = resolvePlannedLineup(project, scoredMembers);
  const selected = lineupSeed.selected;
  const selectedIds = lineupSeed.selectedIds;
  const underIds = lineupSeed.underIds;

  const centerCandidates = selected
    .map((item) => ({
      ...item,
      centerScore: calculateCenterSuitability(item.member, selectedIds, gameState),
    }))
    .sort((a, b) => b.centerScore - a.centerScore);

  const seededCenter = clean(project.lineup.centerId);
  const center =
    centerCandidates.find((item) => item.memberId === seededCenter) ||
    centerCandidates[0] ||
    null;
  const seededFrontIds = uniqueStrings(project.lineup.frontIds).filter((memberId) => selectedIds.includes(memberId));
  const frontIds = seededFrontIds.length > 0
    ? uniqueStrings([center?.memberId || '', ...seededFrontIds]).filter((memberId) => selectedIds.includes(memberId)).slice(0, Math.min(5, centerCandidates.length))
    : centerCandidates.slice(0, Math.min(5, centerCandidates.length)).map((item) => item.memberId);

  project.lineup.senbatsuIds = selectedIds;
  project.lineup.underIds = underIds;
  project.lineup.centerId = center?.memberId || '';
  project.lineup.frontIds = frontIds;
  project.lineup.firstTimeIds = selectedIds.filter((id) => !previousSenbatsu.has(id));
  project.lineup.droppedIds = [...previousSenbatsu].filter((id) => !selectedIds.includes(id));

  project.metrics.lineupStrength = calculateLineupStrength(gameState, selectedIds);
  project.metrics.centerSuitability = round2(center?.centerScore ?? 0);
  project.metrics.fairnessRisk = round2(calculateSingleFairnessRisk(gameState, project, previousProject));
  project.metrics.centerPressure = round2(calculateCenterPressure(gameState, project));
  project.metrics.centerControversy = round2(calculateCenterControversy(gameState, project));
  project.metrics.handshakeStrength = round2(calculateLineupHandshakeStrength(gameState, selectedIds));
  project.styleDemand = resolveStyleDemand(gameState, {
    domain: 'single',
    titleTheme: project.titleTheme,
    targetAudience: project.targetAudience,
  });
  project.styleEvaluation = evaluateCastStyleFit(gameState, selectedIds, project.styleDemand, {
    centerId: project.lineup.centerId,
    frontIds,
  });
  project.metrics.styleTrendFit = round2(project.styleEvaluation.score);
  project.chemistryEvaluation = evaluateLineupChemistry(gameState, project.lineup);
  project.metrics.chemistryScore = round2(project.chemistryEvaluation.harmonyScore);
  project.metrics.backstageRisk = round2(project.chemistryEvaluation.backstageRisk);
  project.metrics.mentorSynergy = round2(project.chemistryEvaluation.mentorSynergy);
  project.metrics.topicSpark = round2(project.chemistryEvaluation.topicSpark);
  project.metrics.chemistryPerformanceBonus = round2(project.chemistryEvaluation.performanceBonus);
  project.metrics.qualityScore = round2(clampRange(
    calculateProductionQuality(gameState, project, 'planning') + project.chemistryEvaluation.performanceBonus,
    0,
    100
  ));
  project.metrics.buzzScore = round2(clampRange(
    calculateSingleBuzz(gameState, project) + project.chemistryEvaluation.topicSpark * 0.18,
    0,
    200
  ));
  project.metrics.forecastWalletFactor = clamp(num(gameState.global?.fanWalletIndex, 100) / 100, 0.55, 1.3);
  project.metrics.projectedSales = round2(calculateProjectedSingleSales(gameState, project));
  project.metrics.trustBacklash = round2(
    project.metrics.fairnessRisk * 0.22 +
      project.metrics.centerControversy * 0.18 +
      project.metrics.backstageRisk * 0.05
  );

  const fairnessNotes = [];
  if (project.metrics.fairnessRisk >= 40) fairnessNotes.push('Lineup fairness concern is building.');
  if (project.metrics.centerControversy >= 45) fairnessNotes.push('Center choice may provoke backlash.');
  if (project.metrics.styleTrendFit >= 82) fairnessNotes.push(`Lineup is perfectly aligned with ${project.styleDemand.label}.`);
  if (project.metrics.styleTrendFit <= 58) fairnessNotes.push(`Lineup is fighting the current ${project.styleDemand.label} wave.`);
  fairnessNotes.push(...project.chemistryEvaluation.notes);
  project.lineup.fairnessNotes = fairnessNotes;

  const selectionImpact = applySingleSelectionImpact(gameState, project, previousProject, project.styleEvaluation);

  return {
    notes: [
      `Planning resolved for ${project.title}.`,
      center ? `Center selected: ${center.member.profile?.name_ja || center.memberId}.` : 'No valid center found.',
      `Trend fit: ${round2(project.metrics.styleTrendFit)} / ${project.styleDemand.label}.`,
      `Chemistry score: ${round2(project.metrics.chemistryScore)} / backstage risk ${round2(project.metrics.backstageRisk)}.`,
      ...fairnessNotes,
    ],
    delta: selectionImpact,
  };
}

export function settleProductionStage(gameState, project, context, stageKey = 'recording') {
  const memberIds = project.lineup.senbatsuIds;
  const scale = stageKey === 'mv' ? 1.2 : 1;
  const notes = [];

  memberIds.forEach((memberId) => {
    const member = getMember(gameState, memberId);
    if (!member) return;

    const intensity = stageKey === 'mv' ? 2.8 : 2.1;
    member.seasonal.recentWorkload = num(member.seasonal.recentWorkload) + intensity;
    member.seasonal.recentAppearances = num(member.seasonal.recentAppearances) + 1;
    member.seasonal.recentSingleExposure = num(member.seasonal.recentSingleExposure) + (stageKey === 'mv' ? 3 : 2);
    member.status.fatigue = clamp100(member.status.fatigue + 4 * scale);
    member.status.hiddenFatigue = clamp100(member.status.hiddenFatigue + 2.5 * scale);
    member.status.soreness = clamp100(member.status.soreness + 2.2 * scale);
    member.status.stamina = clamp100(member.status.stamina - 4.5 * scale);
  });

  const center = getMember(gameState, project.lineup.centerId);
  if (center) {
    center.status.fanPressure = clamp100(center.status.fanPressure + (stageKey === 'mv' ? 8 : 5));
    center.status.spotlightHunger = clamp100(center.status.spotlightHunger - 4);
    center.status.confidence = clamp100(center.status.confidence + 2);
  }

  const qualityGain = stageKey === 'mv' ? 8 : 6;
  project.metrics.qualityScore = round2(clamp100(project.metrics.qualityScore + qualityGain));

  const baseCostPortion = round2(project.finance.baseCost * (stageKey === 'mv' ? 0.34 : 0.22));
  const costBooked = baseCostPortion;
  project.finance.additionalCost = round2(project.finance.additionalCost + costBooked);
  notes.push(`${stageKey.toUpperCase()} stage executed.`);

  return {
    notes,
    costBooked,
    baseCostPortion,
  };
}

export function settlePromoStage(gameState, project, context) {
  const selectedMembers = project.lineup.senbatsuIds
    .map((memberId) => getMember(gameState, memberId))
    .filter(Boolean);

  selectedMembers.forEach((member) => {
    member.seasonal.recentSingleExposure = num(member.seasonal.recentSingleExposure) + 3;
    member.seasonal.recentMediaExposure = num(member.seasonal.recentMediaExposure) + 2;
    member.market.fame = clampRange(member.market.fame + 4, 0, 200);
    member.market.mediaHeat = clampRange(member.market.mediaHeat + 5, 0, 200);
    member.status.fanPressure = clamp100(member.status.fanPressure + 3);
    member.status.stamina = clamp100(member.status.stamina - 2);
  });

  const promoPressure = round2(project.promoIntensity * 0.08 + project.versionCount * 1.4);

  const fanImpact = {
    trust: round2(-project.metrics.fairnessRisk * 0.035),
    goodwill: round2(project.metrics.buzzScore * 0.025 - project.metrics.fairnessRisk * 0.02),
    wallet: round2(-(project.promoIntensity * 0.03 + project.versionCount * 0.7)),
    reputation: round2(project.metrics.buzzScore * 0.03),
    boardTrust: round2(project.metrics.buzzScore * 0.015 - project.metrics.fairnessRisk * 0.012),
  };

  applyFanEventImpact(gameState, {
    trust: fanImpact.trust,
    goodwill: fanImpact.goodwill,
    wallet: fanImpact.wallet,
    saturation: promoPressure,
    reputation: fanImpact.reputation,
    boardTrust: fanImpact.boardTrust,
  });

  const baseCostPortion = round2(project.finance.baseCost * 0.18);
  const extraCostPortion = round2(project.promoIntensity * 16000 + project.versionCount * 28000);
  const costBooked = round2(baseCostPortion + extraCostPortion);
  project.finance.additionalCost = round2(project.finance.additionalCost + costBooked);
  project.metrics.buzzScore = round2(clampRange(project.metrics.buzzScore + project.promoIntensity * 0.12, 0, 200));

  return {
    notes: ['Promo and handshake campaign launched.'],
    fanImpact,
    costBooked,
    baseCostPortion,
  };
}

export function settleReleaseStage(gameState, project, context) {
  const actualSales = round2(calculateActualSingleSales(gameState, project, context));
  const trustBacklash = round2(Math.max(0, project.metrics.fairnessRisk * 0.24 + project.metrics.centerControversy * 0.16 - project.metrics.buzzScore * 0.08));
  project.metrics.actualSales = actualSales;
  project.metrics.trustBacklash = trustBacklash;
  const handshakeSettlement = settleHandshakeTycoon(gameState, project, context);

  const unitRevenue = 1550;
  const grossRevenue = round2(actualSales * unitRevenue);
  const extraCost = round2(project.handshakeIntensity * 24000 + project.versionCount * 55000);
  const remainingBaseCost = round2(Math.max(0, project.finance.baseCost - num(project.finance.bookedBaseCost)));
  const totalCost = round2(remainingBaseCost + extraCost + handshakeSettlement.opsCost);
  const netChange = round2(grossRevenue - totalCost);

  const fanImpact = mergeFanImpactPayload(
    calculateReleaseFanImpact(gameState, project, actualSales, trustBacklash),
    handshakeSettlement.fanImpact
  );
  applyFanEventImpact(gameState, fanImpact);

  project.marketHooks.fanImpactApplied = true;
  project.marketHooks.releaseSettled = true;
  project.settledAtTick = Number(gameState?.meta?.tick ?? 0);
  if (gameState?.singles?.cadence) {
    gameState.singles.cadence.lastReleaseTick = project.settledAtTick;
  }
  project.handshakeOutcome = structuredCloneSafe(handshakeSettlement.summary);
  project.finance.additionalCost = round2(
    project.finance.additionalCost + extraCost + handshakeSettlement.opsCost
  );

  updateSingleReleaseRecords(gameState, project, {
    actualSales,
    grossRevenue,
    totalCost,
    netChange,
    handshakeOpsCost: handshakeSettlement.opsCost,
    handshakeOutcome: handshakeSettlement.summary,
  });

  return {
    notes: [
      'Release week settled.',
      `Actual sales: ${Math.round(actualSales)} units.`,
      ...handshakeSettlement.notes,
    ],
    warnings: [...handshakeSettlement.warnings],
    fanImpact,
    finance: {
      revenueBooked: grossRevenue,
      costBooked: totalCost,
      baseCostPortion: remainingBaseCost,
      netChange,
    },
    delta: {
      moraleDrops: [...handshakeSettlement.delta.moraleDrops],
      loyaltyDrops: [...handshakeSettlement.delta.loyaltyDrops],
      crisisTriggered: [...handshakeSettlement.delta.crisisTriggered],
    },
  };
}

export function finalizeCompletedSingle(gameState, project) {
  if (project.phase !== SINGLE_PHASE.completed) return project;

  if (gameState.singles.currentProject?.id === project.id) {
    gameState.singles.currentProject = null;
  }

  gameState.singles.history.push(structuredCloneSafe(project));
  gameState.records.singleHistory.push({
    id: project.id,
    title: project.title,
    centerId: project.lineup.centerId,
    senbatsuIds: [...project.lineup.senbatsuIds],
    fairnessRisk: project.metrics.fairnessRisk,
    centerPressure: project.metrics.centerPressure,
    projectedSales: project.metrics.projectedSales,
    actualSales: project.metrics.actualSales,
    styleDemandKey: clean(project.styleDemand?.key),
    styleDemandLabel: clean(project.styleDemand?.label),
    styleTrendFit: round2(project.metrics.styleTrendFit),
    chemistryScore: round2(project.metrics.chemistryScore),
    backstageRisk: round2(project.metrics.backstageRisk),
    mentorSynergy: round2(project.metrics.mentorSynergy),
    topicSpark: round2(project.metrics.topicSpark),
    chemistryEvaluation: structuredCloneSafe(project.chemistryEvaluation),
    styleDominantQuadrant: clean(project.styleEvaluation?.dominantQuadrant),
    settledAtTick: project.settledAtTick,
    handshakeIntensity: project.handshakeIntensity,
    handshakePlan: structuredCloneSafe(project.handshakePlan),
    handshakeOutcome: structuredCloneSafe(project.handshakeOutcome),
  });

  gameState.records.centers.push({
    memberId: project.lineup.centerId,
    singleId: project.id,
    title: project.title,
    settledAtTick: project.settledAtTick,
    controversy: project.metrics.centerControversy,
  });

  auditContractPromisesAfterSingle(gameState, project);

  return project;
}

export function getEligibleSingleMembers(gameState) {
  return listMembers(gameState)
    .filter((member) => member?.profile?.status !== 'graduated')
    .filter((member) => num(member?.status?.injuryDays) <= 0)
    .filter((member) => member?.status?.availabilityLock !== true);
}

export function calculateSenbatsuSelectionScore(member) {
  const a = member.attributes || {};
  const s = member.status || {};
  const m = member.market || {};

  const popularity = num(a.popularity, 10);
  const stagePresence = num(a.stage_presence || a.stagePresence, 10);
  const dance = num(a.dance, 10);
  const vocal = num(a.vocal, 10);
  const professionalism = num(a.professionalism, 10);
  const consistency = num(a.consistency, 10);
  const pressure = num(a.pressure, 10);
  const fame = num(m.fame, 0);
  const fatiguePenalty = num(s.fatigue) * 0.08 + num(s.hiddenFatigue) * 0.1;
  const moraleMod = 0.8 + clamp100(num(s.morale, 80)) / 200;

  const score =
    popularity * 0.24 +
    stagePresence * 0.18 +
    dance * 0.1 +
    vocal * 0.1 +
    professionalism * 0.14 +
    consistency * 0.12 +
    pressure * 0.08 +
    fame * 0.06 -
    fatiguePenalty;

  return round2(score * moraleMod);
}

export function calculateCenterSuitability(member, selectedIds = [], gameState) {
  const a = member.attributes || {};
  const s = member.status || {};
  const m = member.market || {};
  const popularity = num(a.popularity, 10);
  const pressure = num(a.pressure, 10);
  const stagePresence = num(a.stage_presence || a.stagePresence, 10);
  const professionalism = num(a.professionalism, 10);
  const consistency = num(a.consistency, 10);
  const fame = num(m.fame, 0);
  const morale = num(s.morale, 80);
  const currentFanPressure = num(s.fanPressure, 0);

  const fairnessFit = calculateCenterFairnessFit(member, selectedIds, gameState);

  const score =
    popularity * 0.24 +
    pressure * 0.2 +
    stagePresence * 0.2 +
    professionalism * 0.14 +
    consistency * 0.1 +
    fame * 0.08 +
    fairnessFit * 0.12 -
    currentFanPressure * 0.08 +
    morale * 0.03;

  return round2(score);
}

export function calculateCenterFairnessFit(member, selectedIds = [], gameState) {
  const selectedMembers = selectedIds
    .map((memberId) => getMember(gameState, memberId))
    .filter(Boolean);

  if (selectedMembers.length === 0) return 10;

  const memberPopularity = num(member?.attributes?.popularity, 10);
  const avgPopularity = average(selectedMembers.map((item) => num(item?.attributes?.popularity, 10)));
  const gap = Math.abs(memberPopularity - avgPopularity);

  if (gap <= 1.5) return 14;
  if (gap <= 3.5) return 11;
  if (gap <= 6) return 8;
  return 5;
}

export function calculateLineupStrength(gameState, memberIds = []) {
  const members = memberIds.map((memberId) => getMember(gameState, memberId)).filter(Boolean);
  if (members.length === 0) return 0;

  return round2(average(members.map((member) => calculateSenbatsuSelectionScore(member))));
}

function resolvePlannedLineup(project, scoredMembers = []) {
  const scoredById = new Map(scoredMembers.map((item) => [item.memberId, item]));
  const selectedIds = [];
  uniqueStrings(project?.lineup?.senbatsuIds).forEach((memberId) => {
    if (!scoredById.has(memberId)) return;
    if (!selectedIds.includes(memberId)) selectedIds.push(memberId);
  });

  scoredMembers.forEach((item) => {
    if (selectedIds.length >= project.targetSenbatsuSize) return;
    if (!selectedIds.includes(item.memberId)) selectedIds.push(item.memberId);
  });

  const selected = selectedIds
    .slice(0, project.targetSenbatsuSize)
    .map((memberId) => scoredById.get(memberId))
    .filter(Boolean);

  const underIds = [];
  uniqueStrings(project?.lineup?.underIds).forEach((memberId) => {
    if (!scoredById.has(memberId)) return;
    if (selectedIds.includes(memberId)) return;
    if (!underIds.includes(memberId)) underIds.push(memberId);
  });
  scoredMembers.forEach((item) => {
    if (underIds.length >= 8) return;
    if (selectedIds.includes(item.memberId)) return;
    if (!underIds.includes(item.memberId)) underIds.push(item.memberId);
  });

  return {
    selected,
    selectedIds: selected.map((item) => item.memberId),
    underIds,
  };
}

export function calculateSingleFairnessRisk(gameState, project, previousProject = null) {
  const selectedMembers = project.lineup.senbatsuIds
    .map((memberId) => getMember(gameState, memberId))
    .filter(Boolean);

  if (selectedMembers.length === 0) return 0;

  const popularityScores = selectedMembers.map((member) => num(member?.attributes?.popularity, 10));
  const avgSelectedPopularity = average(popularityScores);
  const center = getMember(gameState, project.lineup.centerId);
  const centerPopularity = num(center?.attributes?.popularity, avgSelectedPopularity);
  const centerGap = Math.max(0, avgSelectedPopularity - centerPopularity);
  const repeatedCenterRisk =
    previousProject && previousProject.lineup?.centerId && previousProject.lineup.centerId === project.lineup.centerId
      ? 10
      : 0;

  const droppedImpact = project.lineup.droppedIds.reduce((sum, memberId) => {
    const member = getMember(gameState, memberId);
    return sum + Math.max(0, num(member?.attributes?.ambition, 10) - 8) * 0.8;
  }, 0);

  return round2(
    centerGap * 4.8 +
      repeatedCenterRisk +
      droppedImpact * 0.7 +
      Math.max(0, project.targetSenbatsuSize - 16) * 1.6
  );
}

export function calculateCenterPressure(gameState, project) {
  const center = getMember(gameState, project.lineup.centerId);
  if (!center) return 0;

  const pressureTolerance = num(center?.attributes?.pressure, 10);
  const currentFanPressure = num(center?.status?.fanPressure, 0);
  const spotlightHunger = num(center?.status?.spotlightHunger, 0);
  const fairnessRisk = num(project?.metrics?.fairnessRisk, 0);
  const promoIntensity = num(project?.promoIntensity, 50);

  return round2(
    promoIntensity * 0.34 +
      fairnessRisk * 0.28 +
      currentFanPressure * 0.24 -
      pressureTolerance * 1.9 -
      spotlightHunger * 0.12
  );
}

export function calculateCenterControversy(gameState, project) {
  const center = getMember(gameState, project.lineup.centerId);
  if (!center) return 0;

  const popularity = num(center?.attributes?.popularity, 10);
  const lineupAvgPopularity = average(
    project.lineup.senbatsuIds
      .map((memberId) => getMember(gameState, memberId))
      .filter(Boolean)
      .map((member) => num(member?.attributes?.popularity, 10))
  );

  return round2(Math.max(0, lineupAvgPopularity - popularity) * 4.4 + num(project?.metrics?.fairnessRisk, 0) * 0.2);
}

export function calculateLineupHandshakeStrength(gameState, memberIds = []) {
  const members = memberIds.map((memberId) => getMember(gameState, memberId)).filter(Boolean);
  if (members.length === 0) return 0;

  return round2(average(members.map((member) => calculateMemberHandshakePower(member))));
}

export function calculateMemberHandshakePower(member) {
  const a = member.attributes || {};
  return round2(
    num(a.fan_service || a.fanService, 10) * 0.5 +
      num(a.popularity, 10) * 0.3 +
      num(a.talk, 10) * 0.2
  );
}

export function calculateProductionQuality(gameState, project, stageKey = 'planning') {
  const selectedMembers = project.lineup.senbatsuIds
    .map((memberId) => getMember(gameState, memberId))
    .filter(Boolean);

  const avgProfessionalism = average(selectedMembers.map((member) => num(member?.attributes?.professionalism, 10)));
  const avgConsistency = average(selectedMembers.map((member) => num(member?.attributes?.consistency, 10)));
  const avgStagePresence = average(selectedMembers.map((member) => num(member?.attributes?.stage_presence || member?.attributes?.stagePresence, 10)));
  const producerPlanning = num(gameState?.producer?.planning, 10);
  const producerBranding = num(gameState?.producer?.branding, 10);
  const styleFit = num(project?.metrics?.styleTrendFit, 60);

  let score = avgProfessionalism * 2.2 + avgConsistency * 1.8 + avgStagePresence * 1.4;
  score += producerPlanning * 1.2 + producerBranding * 0.9;
  score += styleFit * 0.42;
  if (stageKey === 'planning') score += project.qualityTarget * 0.24;

  return clamp(score / 1.4, 0, 100);
}

export function calculateSingleBuzz(gameState, project) {
  const lineupStrength = num(project?.metrics?.lineupStrength, 0);
  const centerSuitability = num(project?.metrics?.centerSuitability, 0);
  const promoIntensity = num(project?.promoIntensity, 0);
  const handshakeStrength = num(project?.metrics?.handshakeStrength, 0);
  const styleFit = num(project?.metrics?.styleTrendFit, 60);
  const industryHeat = num(gameState?.global?.industryHeat, 50);
  const saturationPenalty = num(gameState?.global?.campaignSaturation, 0) * 0.22;

  return round2(
    lineupStrength * 1.05 +
      centerSuitability * 0.88 +
      promoIntensity * 0.46 +
      handshakeStrength * 0.74 +
      styleFit * 0.48 +
      industryHeat * 0.32 -
      saturationPenalty
  );
}

export function calculateProjectedSingleSales(gameState, project) {
  const buzz = num(project?.metrics?.buzzScore, 0);
  const quality = num(project?.metrics?.qualityScore, 0);
  const handshake = num(project?.metrics?.handshakeStrength, 0);
  const styleFit = num(project?.metrics?.styleTrendFit, 60);
  const trust = num(gameState?.global?.fanTrust, 70);
  const walletIndex = num(gameState?.global?.fanWalletIndex, 100);
  const fanSize = sumFanSegmentSizes(gameState);

  return round2(
    (fanSize * 1.9 +
      buzz * 95 +
      quality * 72 +
      handshake * 88 +
      styleFit * 54 +
      trust * 54 +
      walletIndex * 28 +
      project.versionCount * 680) * clamp(walletIndex / 100, 0.55, 1.3)
  );
}

export function calculateActualSingleSales(gameState, project, context) {
  const projected = num(project?.metrics?.projectedSales, 0);
  const rng = context?.rng;
  const roll = rng && typeof rng.next === 'function' ? rng.next() : Math.random();
  const volatility = 0.9 + roll * 0.24;
  const backlashPenalty = 1 - clamp(num(project?.metrics?.trustBacklash, 0) / 220, 0, 0.42);
  // Older in-flight projects still carry an unadjusted forecast.
  const walletPenalty = Number.isFinite(project.metrics?.forecastWalletFactor) ? 1 : clamp(num(gameState?.global?.fanWalletIndex, 100) / 100, 0.55, 1.3);

  return round2(projected * volatility * backlashPenalty * walletPenalty);
}

export function calculateReleaseFanImpact(gameState, project, actualSales, trustBacklash) {
  const projectedSales = Math.max(1, num(project?.metrics?.projectedSales, 1));
  const successRatio = actualSales / projectedSales;
  const reputation = round2((successRatio - 1) * 12 + num(project?.metrics?.buzzScore, 0) * 0.018);
  const trust = round2((successRatio - 1) * 8 - trustBacklash * 0.08);
  const goodwill = round2((successRatio - 1) * 7 + num(project?.metrics?.qualityScore, 0) * 0.02 - trustBacklash * 0.05);
  const wallet = round2(-(project.versionCount * 1.2 + project.handshakeIntensity * 0.05));
  const boardTrust = round2(reputation * 0.5 + trust * 0.3);

  const segmentTrust = createSegmentDeltaMap();
  const segmentWallet = createSegmentDeltaMap();
  const segmentRetention = createSegmentDeltaMap();
  const segmentSize = createSegmentDeltaMap();

  segmentTrust.kamiOshi = round2(trust * 1.1);
  segmentTrust.veteran = round2(trust * 0.8);
  segmentTrust.newFans = round2(trust * 0.6 + reputation * 0.18);
  segmentTrust.sns = round2(trust * 0.5 + reputation * 0.2);

  segmentWallet.kamiOshi = round2(wallet * 1.25);
  segmentWallet.dd = round2(wallet * 0.95);
  segmentWallet.veteran = round2(wallet * 0.85);

  segmentRetention.kamiOshi = round2(goodwill * 0.22 - trustBacklash * 0.06);
  segmentRetention.veteran = round2(goodwill * 0.15 - trustBacklash * 0.04);
  segmentRetention.sns = round2(reputation * 0.08);

  segmentSize.newFans = round2(reputation * 3.2 + Math.max(0, successRatio - 1) * 90);
  segmentSize.sns = round2(reputation * 2.8 + num(project?.promoIntensity, 0) * 0.8);
  segmentSize.overseas = round2(reputation * 1.4);

  return {
    trust,
    goodwill,
    wallet,
    saturation: round2(-8),
    reputation,
    boardTrust,
    segmentTrust,
    segmentWallet,
    segmentRetention,
    segmentSize,
  };
}

export function applySingleSelectionImpact(gameState, project, previousProject = null, styleEvaluation = null) {
  const selectedIds = new Set(project.lineup.senbatsuIds);
  const previousIds = new Set(previousProject?.lineup?.senbatsuIds ?? []);
  const delta = {
    moraleDrops: [],
    loyaltyDrops: [],
    confidenceBoosts: [],
    mentorBoosts: [],
    chemistryNotes: [],
  };

  listMembers(gameState).forEach((member) => {
    const isSelected = selectedIds.has(member.id);
    const wasSelectedBefore = previousIds.has(member.id);

    if (isSelected) {
      const isFirstTime = !wasSelectedBefore;
      member.market.fame = clampRange(num(member.market.fame) + (isFirstTime ? 8 : 4), 0, 200);
      member.market.salesMomentum = clampRange(num(member.market.salesMomentum) + 6, 0, 200);
      member.status.morale = clamp100(num(member.status.morale) + (isFirstTime ? 5 : 2));
      member.status.confidence = clamp100(num(member.status.confidence) + (isFirstTime ? 4 : 2));
      member.status.fanPressure = clamp100(num(member.status.fanPressure) + (isFirstTime ? 9 : 4));
      member.history.singles.push({
        singleId: project.id,
        title: project.title,
        role: member.id === project.lineup.centerId ? 'center' : 'senbatsu',
        tick: Number(gameState?.meta?.tick ?? 0),
      });
      return;
    }

    if (wasSelectedBefore) {
      const ambition = num(member?.attributes?.ambition, 10);
      const moraleLoss = ambition >= 14 ? 7 : ambition >= 10 ? 4 : 2;
      const loyaltyLoss = ambition >= 14 ? 5 : ambition >= 10 ? 3 : 1;
      member.status.morale = clamp100(num(member.status.morale) - moraleLoss);
      member.status.loyalty = clamp100(num(member.status.loyalty) - loyaltyLoss);
      member.status.graduationRisk = clamp100(num(member.status.graduationRisk) + moraleLoss * 0.8);
      member.status.spotlightHunger = clamp100(num(member.status.spotlightHunger) + 6);
      delta.moraleDrops.push(member.id);
      delta.loyaltyDrops.push(member.id);
    }
  });

  const center = getMember(gameState, project.lineup.centerId);
  if (center) {
    center.status.fanPressure = clamp100(num(center.status.fanPressure) + 12);
    center.status.confidence = clamp100(num(center.status.confidence) + 5);
    center.market.fame = clampRange(num(center.market.fame) + 10, 0, 200);
  }

  grantStyleMomentum(gameState, project.lineup.senbatsuIds, styleEvaluation, {
    sourceType: 'single_selection',
    projectId: project.id,
  });

  const chemistryImpact = applyLineupChemistrySelectionImpact(gameState, project, project.chemistryEvaluation);
  delta.moraleDrops = uniqueStrings([...delta.moraleDrops, ...chemistryImpact.moraleDrops]);
  delta.loyaltyDrops = uniqueStrings([...delta.loyaltyDrops, ...chemistryImpact.loyaltyDrops]);
  delta.confidenceBoosts = uniqueStrings([...chemistryImpact.confidenceBoosts]);
  delta.mentorBoosts = [...chemistryImpact.mentorBoosts];
  delta.chemistryNotes = [...chemistryImpact.chemistryNotes];

  return delta;
}

export function moveProjectToNextPhase(project) {
  const currentIndex = DEFAULT_PHASE_ORDER.indexOf(project.phase);
  if (currentIndex === -1 || currentIndex >= DEFAULT_PHASE_ORDER.length - 1) return false;

  project.phaseHistory.push({
    phase: project.phase,
    completedAt: new Date().toISOString(),
  });
  project.phaseIndex = currentIndex + 1;
  project.phase = DEFAULT_PHASE_ORDER[project.phaseIndex];
  return true;
}

export function queueSinglePhaseFinanceEntries(gameState, project, financePayload, context = {}) {
  if (!project || !financePayload) return [];

  const lastPhaseHistory = Array.isArray(project.phaseHistory) && project.phaseHistory.length > 0
    ? project.phaseHistory[project.phaseHistory.length - 1]
    : null;
  const phaseKey = String(lastPhaseHistory?.phase || project.phase || '').trim();
  if (!phaseKey) return [];
  if (Array.isArray(project.finance?.bookedPhases) && project.finance.bookedPhases.includes(phaseKey)) {
    return [];
  }

  return queueSingleFinanceSettlement(
    gameState,
    project,
    {
      phase: phaseKey,
      costBooked: round2(financePayload.costBooked),
      revenueBooked: round2(financePayload.revenueBooked),
      netChange: round2(financePayload.netChange),
      metadata: {
        singleId: project.id,
        title: project.title,
        phase: phaseKey,
        queuedAtTick: Number(gameState?.meta?.tick ?? 0),
      },
    },
    {
      context,
      phase: phaseKey,
      bookedBy: 'singleEngine',
      dedupeBase: `single:${project.id}:${phaseKey}`,
    }
  );
}

export function updateSingleCampaignSchedule(gameState, project) {
  const campaigns = Array.isArray(gameState?.schedules?.singleCampaigns)
    ? gameState.schedules.singleCampaigns
    : [];

  const existing = campaigns.find((item) => item.projectId === project.id);
  if (!existing) return;

  existing.phase = project.phase;
  existing.fairnessRisk = project.metrics.fairnessRisk;
  existing.centerPressure = project.metrics.centerPressure;
  existing.projectedSales = project.metrics.projectedSales;
  existing.actualSales = project.metrics.actualSales;
  existing.styleDemand = structuredCloneSafe(project.styleDemand);
  existing.styleTrendFit = round2(project.metrics.styleTrendFit);
  existing.chemistryScore = round2(project.metrics.chemistryScore);
  existing.backstageRisk = round2(project.metrics.backstageRisk);
  existing.mentorSynergy = round2(project.metrics.mentorSynergy);
  existing.topicSpark = round2(project.metrics.topicSpark);
  existing.financePendingEntryIds = [...(project.finance?.pendingEntryIds ?? [])];
  existing.lineupMemberIds = [...(project.lineup?.senbatsuIds ?? [])];
  existing.frontIds = [...(project.lineup?.frontIds ?? [])];
  existing.centerId = project.lineup?.centerId || '';
  existing.status = project.phase === SINGLE_PHASE.completed ? 'campaignTail' : 'active';
}

export function updateSingleReleaseRecords(gameState, project, settlement) {
  gameState.singles.releaseLedger.push({
    singleId: project.id,
    title: project.title,
    tick: Number(gameState?.meta?.tick ?? 0),
    centerId: project.lineup.centerId,
    actualSales: settlement.actualSales,
    grossRevenue: settlement.grossRevenue,
    totalCost: settlement.totalCost,
    netChange: settlement.netChange,
    styleDemand: structuredCloneSafe(project.styleDemand),
    styleTrendFit: round2(project.metrics.styleTrendFit),
    handshakeIntensity: project.handshakeIntensity,
    handshakeOpsCost: settlement.handshakeOpsCost || 0,
    handshakePlan: structuredCloneSafe(project.handshakePlan),
    handshakeOutcome: structuredCloneSafe(settlement.handshakeOutcome || project.handshakeOutcome),
    pendingEntryIds: [...(project.finance?.pendingEntryIds ?? [])],
  });
}

export function syncLatestSingleReleaseLedger(gameState, project) {
  const ledger = Array.isArray(gameState?.singles?.releaseLedger) ? gameState.singles.releaseLedger : [];
  if (ledger.length === 0) return null;

  const latest = ledger[ledger.length - 1];
  if (latest.singleId !== project.id) return latest;

  latest.pendingEntryIds = [...(project.finance?.pendingEntryIds ?? [])];
  return latest;
}

export function getPreviousCompletedSingle(gameState) {
  const history = Array.isArray(gameState?.singles?.history) ? gameState.singles.history : [];
  return history.length > 0 ? history[history.length - 1] : null;
}

export function createSegmentDeltaMap() {
  const result = {};
  FAN_SEGMENT_KEYS.forEach((key) => {
    result[key] = 0;
  });
  return result;
}

export function sumFanSegmentSizes(gameState) {
  return FAN_SEGMENT_KEYS.reduce((sum, key) => {
    return sum + num(gameState?.fanbase?.segments?.[key]?.size, 0);
  }, 0);
}

function average(list = []) {
  const valid = list.filter((value) => Number.isFinite(Number(value)));
  if (valid.length === 0) return 0;
  return valid.reduce((sum, value) => sum + Number(value), 0) / valid.length;
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value)));
}

function clamp100(value) {
  return clamp(value, 0, 100);
}

function clampRange(value, min, max) {
  return clamp(value, min, max);
}

function structuredCloneSafe(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function uniqueStrings(values = []) {
  return [...new Set((Array.isArray(values) ? values : [values]).map((value) => String(value ?? '').trim()).filter(Boolean))];
}

function resolveHandshakePlanPayload(payload = {}) {
  const candidates = [
    payload.handshakePlan,
    payload.handshakeOps,
    payload.welfareBudget,
  ];
  const explicit = candidates.find((item) => item && typeof item === 'object' && !Array.isArray(item));
  return {
    configured: Boolean(explicit),
    config: explicit || {},
  };
}

function mergeFanImpactPayload(base = {}, patch = {}) {
  return {
    trust: round2(num(base.trust) + num(patch.trust)),
    goodwill: round2(num(base.goodwill) + num(patch.goodwill)),
    wallet: round2(num(base.wallet) + num(patch.wallet)),
    saturation: round2(num(base.saturation) + num(patch.saturation)),
    reputation: round2(num(base.reputation) + num(patch.reputation)),
    boardTrust: round2(num(base.boardTrust) + num(patch.boardTrust)),
    segmentTrust: mergeSegmentDeltaMaps(base.segmentTrust, patch.segmentTrust),
    segmentWallet: mergeSegmentDeltaMaps(base.segmentWallet, patch.segmentWallet),
    segmentRetention: mergeSegmentDeltaMaps(base.segmentRetention, patch.segmentRetention),
    segmentSize: mergeSegmentDeltaMaps(base.segmentSize, patch.segmentSize),
  };
}

function mergeSegmentDeltaMaps(left = {}, right = {}) {
  const result = createSegmentDeltaMap();
  Object.keys(result).forEach((key) => {
    result[key] = round2(num(left?.[key]) + num(right?.[key]));
  });
  return result;
}

export default {
  SINGLE_ENGINE_VERSION,
  SINGLE_PHASE,
  runSinglePhase,
  ensureSingleState,
  queueSingleProject,
  createSingleProject,
  activateNextSingleProject,
  advanceSingleProject,
  resolvePlanningStage,
  settleProductionStage,
  settlePromoStage,
  settleReleaseStage,
  finalizeCompletedSingle,
  getEligibleSingleMembers,
  calculateSenbatsuSelectionScore,
  calculateCenterSuitability,
  calculateCenterFairnessFit,
  calculateLineupStrength,
  calculateSingleFairnessRisk,
  calculateCenterPressure,
  calculateCenterControversy,
  calculateLineupHandshakeStrength,
  calculateMemberHandshakePower,
  calculateProductionQuality,
  calculateSingleBuzz,
  calculateProjectedSingleSales,
  calculateActualSingleSales,
  calculateReleaseFanImpact,
  applySingleSelectionImpact,
  moveProjectToNextPhase,
  queueSinglePhaseFinanceEntries,
  updateSingleCampaignSchedule,
  updateSingleReleaseRecords,
  syncLatestSingleReleaseLedger,
  getPreviousCompletedSingle,
  createSegmentDeltaMap,
  sumFanSegmentSizes,
};

