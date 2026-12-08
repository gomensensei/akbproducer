import { theaterWeek } from './theaterProgram.js';
/**
 * AKB48 Manager / AKB Producer
 * engine/storyModeEngine.js
 *
 * Main-story pacing orchestration.
 * - Keep hardcore as the 52-week story mode and casual as the 156-week sandbox.
 * - Auto-seed weekly theater shows and single campaign support schedules.
 * - Generate inbound external invites through the shared inbox.
 * - Evaluate operations / fan expectations every 8 weeks.
 */

import { listMembers } from '../state/gameState.js';
import { applyFanEventImpact } from './fanbaseEngine.js';
import { scoreMemberForExternalWorkInvite } from './jobsEngine.js';
import { createHandshakePlan } from './handshakeTycoon.js';
import {
  refreshStyleTrendState,
  resolveStyleDemand,
} from './styleTrendEngine.js';
import {
  SCHEDULE_KIND,
  SCHEDULE_STATUS,
  SCHEDULE_SUBTYPE,
  ensureScheduleState,
} from '../resolver/scheduleResolver.js';

export const STORY_MODE_ENGINE_VERSION = '0.2.0';
export const STORY_MODE_WEEKLY_THEATER_TARGET = 5;
export const STORY_MODE_EXPECTATION_WINDOW_WEEKS = 8;
export const STORY_MODE_MAIN_WEEKS = 52;
export const STORY_MODE_CASUAL_WEEKS = 156;
export const STORY_MODE_SINGLE_CAMPAIGN_WEEKS = 12;
export const OWNED_CONTENT_SOURCE = 'ownedContent';
export const EXTERNAL_INVITE_SOURCE = 'externalInvite';
export const STORY_EVENT_HISTORY_LIMIT = 240;

const STORY_MODE_THEATER_CAST_SIZE = 16;
const STORY_MODE_THEATER_AUTO_WORKLOAD = 2.4;

const STORY_THEATER_TITLES = Object.freeze([
  'Team 公演',
  '研究生輪替公演',
  '晚場公演',
  '週末公演',
  '深夜加場公演',
]);

export function runStoryModeSetup(gameState, context = {}, report = {}) {
  const state = ensureStoryModeState(gameState);
  if (!report.stats || typeof report.stats !== 'object') report.stats = {};
  if (!Array.isArray(report.warnings)) report.warnings = [];

  const delta = {
    fanTrustChange: 0,
    goodwillChange: 0,
    reputationChange: 0,
    boardTrustChange: 0,
  };

  if (state.runState.locked) {
    report.stats.storyModeLocked = true;
    report.stats.storyModeOutcome = state.runState.outcome;
    report.stats.storyModeEndingKey = state.runState.endingKey;
    return { delta };
  }

  const styleTrend = refreshStyleTrendState(gameState, context);
  const theaterSeed = ensureWeeklyTheaterSchedule(gameState, context);
  const campaignSeed = seedSingleCampaignSupport(gameState, context);
  const ambientInvites = maybeGenerateAmbientExternalInvites(gameState, context);
  const expectations = refreshExpectationCycle(gameState, context);

  delta.fanTrustChange += round2(num(expectations.delta?.fanTrustChange));
  delta.goodwillChange += round2(num(expectations.delta?.goodwillChange));
  delta.reputationChange += round2(num(expectations.delta?.reputationChange));
  delta.boardTrustChange += round2(num(expectations.delta?.boardTrustChange));

  report.stats = {
    ...(report.stats || {}),
    difficulty: String(gameState?.meta?.difficulty || '').toLowerCase() || 'hardcore',
    maxWeeks: num(gameState?.meta?.maxWeeks, STORY_MODE_MAIN_WEEKS),
    weeklyTheaterSeeded: theaterSeed.seededCount,
    activeCampaigns: campaignSeed.activeCampaigns,
    campaignEventsSeeded: campaignSeed.eventCount,
    campaignInvitesSeeded: campaignSeed.inviteCount,
    ambientInvitesSeeded: ambientInvites.seededCount,
    styleTrendCurrent: styleTrend.snapshot?.currentLabel ?? null,
    styleTrendForecast: styleTrend.snapshot?.forecastLabel ?? null,
    styleTrendReportsQueued: styleTrend.reportsQueued?.length ?? 0,
    operationsExpectationCycle: expectations.operations?.cycleIndex ?? null,
    fansExpectationCycle: expectations.fans?.cycleIndex ?? null,
  };

  if (campaignSeed.warnings.length > 0) {
    report.warnings.push(...campaignSeed.warnings);
  }
  if (expectations.warnings.length > 0) {
    report.warnings.push(...expectations.warnings);
  }

  return {
    delta,
    theaterSeed,
    campaignSeed,
    ambientInvites,
    expectations,
  };
}

export function finalizeStoryModeRunState(gameState) {
  const state = ensureStoryModeState(gameState);
  if (state.runState.locked) return state.runState;

  const difficulty = normalizeDifficulty(gameState?.meta?.difficulty);
  const tick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));

  if (difficulty === 'hardcore') {
    const hardcore = gameState?.records?.hardcore;
    if (hardcore?.verdict === 'win' || hardcore?.verdict === 'loss') {
      const latest = hardcore.latestEvaluation ?? {};
      resolveRunState(state.runState, {
        outcome: hardcore.verdict === 'win' ? 'victory' : 'gameOver',
        endingKey: hardcore.endingKey || (hardcore.verdict === 'win' ? 'story_complete' : 'story_failed'),
        message: firstNonEmpty(
          Array.isArray(latest.reasons) ? latest.reasons[0] : '',
          hardcore.verdict === 'win'
            ? '第 52 週過關，東京巨蛋已鎖定。'
            : 'Hardcore 主線失敗。'
        ),
        tick,
        date: String(gameState?.meta?.date || ''),
      });
    }
    return state.runState;
  }

  if (tick >= num(gameState?.meta?.maxWeeks, STORY_MODE_CASUAL_WEEKS)) {
    resolveRunState(state.runState, {
      outcome: 'completed',
      endingKey: 'casual_cap_reached',
      message: `休閒模式已到達第 ${num(gameState?.meta?.maxWeeks, STORY_MODE_CASUAL_WEEKS)} 週。`,
      tick,
      date: String(gameState?.meta?.date || ''),
    });
  }

  return state.runState;
}

export function queueOwnedYoutubeEpisode(gameState, payload = {}) {
  return queueOwnedContentJob(gameState, {
    ...payload,
    subtype: SCHEDULE_SUBTYPE.stream,
    title: payload.title || '官方 YouTube 節目',
    visibility: payload.visibility ?? 62,
    workload: payload.workload ?? 1.6,
    mediaExposure: payload.mediaExposure ?? 1.8,
  });
}

export function queueOwnedTikTokDrop(gameState, payload = {}) {
  return queueOwnedContentJob(gameState, {
    ...payload,
    subtype: 'shortVideo',
    title: payload.title || '官方 TikTok 短片',
    visibility: payload.visibility ?? 68,
    workload: payload.workload ?? 1.1,
    mediaExposure: payload.mediaExposure ?? 2.4,
  });
}

export function queueOwnedContentJob(gameState, payload = {}) {
  ensureStoryModeState(gameState);

  const cast = normalizeIds(payload.memberIds ?? payload.castIds ?? []);
  if (cast.length === 0) {
    const defaultCast = pickOwnedContentCast(gameState, 3);
    cast.push(...defaultCast);
  }

  const dateKey = normalizeDateKey(payload.dateKey || payload.date || gameState?.meta?.date);
  const queueSize = Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox.length : 0;
  const eventId = String(
    payload.id ||
      `owned_${String(payload.subtype || SCHEDULE_SUBTYPE.stream)}_${Math.round(num(gameState?.meta?.tick, 0))}_${queueSize + 1}`
  );

  const entry = {
    id: eventId,
    kind: SCHEDULE_KIND.job,
    subtype: payload.subtype || SCHEDULE_SUBTYPE.stream,
    status: payload.status || SCHEDULE_STATUS.scheduled,
    source: OWNED_CONTENT_SOURCE,
    title: String(payload.title || '自家內容').trim(),
    dateKey,
    memberIds: cast,
    castSize: cast.length,
    visibility: num(payload.visibility, 58),
    workload: num(payload.workload, 1.5),
    mediaExposure: num(payload.mediaExposure, 1.8),
    tags: uniqueStrings(['owned', 'selfProduced', payload.subtype, ...(Array.isArray(payload.tags) ? payload.tags : [])]),
    metadata: {
      inviteOrigin: OWNED_CONTENT_SOURCE,
      rewardRate: round2(num(payload.rewardRate, payload.subtype === 'shortVideo' ? 0.2 : 0.8)),
      productionCost: round2(num(payload.productionCost, payload.subtype === 'shortVideo' ? 35000 : 120000)),
      sponsorValue: round2(num(payload.sponsorValue, 0)),
      expectationTag: payload.subtype === 'shortVideo' ? 'tiktok' : 'youtube',
      styleDemand: resolveStyleDemand(gameState, {
        domain: 'job',
        subtype: payload.subtype,
      }),
      ...(payload.metadata && typeof payload.metadata === 'object' ? clonePlain(payload.metadata) : {}),
    },
  };

  enqueueStoryScheduleEvent(gameState, entry, eventId);
  return entry;
}

export function ensureStoryModeState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureStoryModeState() requires a valid gameState.');
  }

  if (!gameState.meta) gameState.meta = {};
  if (!gameState.records) gameState.records = {};
  if (!gameState.flags) gameState.flags = {};
  if (!gameState.flags.runState || typeof gameState.flags.runState !== 'object') {
    gameState.flags.runState = {
      resolved: false,
      outcome: null,
      endingKey: null,
      message: '',
      locked: false,
      resolvedAtTick: null,
      resolvedAtDate: '',
    };
  }

  if (!gameState.records.expectations || typeof gameState.records.expectations !== 'object') {
    gameState.records.expectations = {
      operations: { current: null, history: [] },
      fans: { current: null, history: [] },
    };
  }
  if (!gameState.records.expectations.operations) {
    gameState.records.expectations.operations = { current: null, history: [] };
  }
  if (!gameState.records.expectations.fans) {
    gameState.records.expectations.fans = { current: null, history: [] };
  }
  if (!Array.isArray(gameState.records.expectations.operations.history)) {
    gameState.records.expectations.operations.history = [];
  }
  if (!Array.isArray(gameState.records.expectations.fans.history)) {
    gameState.records.expectations.fans.history = [];
  }
  if (!Array.isArray(gameState.records.tickLogs)) {
    gameState.records.tickLogs = [];
  }

  ensureScheduleState(gameState);
  if (!Array.isArray(gameState.schedules.inviteLedger)) gameState.schedules.inviteLedger = [];
  if (!Array.isArray(gameState.schedules.generatedStoryEvents)) gameState.schedules.generatedStoryEvents = [];

  if (!gameState.singles || typeof gameState.singles !== 'object') {
    gameState.singles = {};
  }
  if (!gameState.singles.cadence || typeof gameState.singles.cadence !== 'object') {
    gameState.singles.cadence = {};
  }
  if (!('minReleaseGapWeeks' in gameState.singles.cadence)) gameState.singles.cadence.minReleaseGapWeeks = 12;
  if (!('campaignSupportWeeks' in gameState.singles.cadence)) gameState.singles.cadence.campaignSupportWeeks = 12;
  if (!('nextEligibleTick' in gameState.singles.cadence)) gameState.singles.cadence.nextEligibleTick = 0;
  if (!('lastReleaseTick' in gameState.singles.cadence)) gameState.singles.cadence.lastReleaseTick = null;
  if (!('blockedReason' in gameState.singles.cadence)) gameState.singles.cadence.blockedReason = '';

  gameState.meta.difficulty = normalizeDifficulty(gameState.meta.difficulty);
  gameState.meta.maxWeeks =
    gameState.meta.difficulty === 'casual' ? STORY_MODE_CASUAL_WEEKS : STORY_MODE_MAIN_WEEKS;
  gameState.meta.storyArc =
    gameState.meta.difficulty === 'casual' ? 'casualSandbox' : 'mainStory';

  return {
    runState: gameState.flags.runState,
    expectations: gameState.records.expectations,
  };
}

export function ensureWeeklyTheaterSchedule(gameState, context = {}) {
  const referenceDate = normalizeDateKey(context.referenceDate || gameState?.meta?.date);
  const seeded = [];
  const weekIndex = Math.floor(num(gameState?.meta?.tick, 0));

  theaterWeek(referenceDate, weekIndex).forEach((bill, slotIndex) => {
    const dateKey = bill.date;
    const eventId = `story_theater_${dateKey}_${slotIndex + 1}`;
    if (hasScheduleReference(gameState, eventId)) return;

    const cast = buildWeeklyTheaterCast(gameState, weekIndex, slotIndex, bill.size);
    if (cast.length === 0) return;

    const entry = {
      id: eventId,
      source: 'storyMode:autoTheater',
      kind: SCHEDULE_KIND.live,
      subtype: SCHEDULE_SUBTYPE.theater,
      status: SCHEDULE_STATUS.scheduled,
      title: bill.title,
      startsAt: dateKey + "T" + bill.time + ":00+09:00",
      venue: 'AKB48 劇場',
      dateKey,
      memberIds: cast,
      castSize: cast.length,
      scale: 3.6,
      ticketPush: 46 + slotIndex * 3,
      visibility: 24 + slotIndex * 2,
      workload: STORY_MODE_THEATER_AUTO_WORKLOAD,
      mediaExposure: 0.8,
      tags: ['storyMode', 'autoSchedule', 'theater'],
      metadata: {
        scheduleOrigin: 'staffAuto',
        storyWeek: weekIndex + 1, theaterRole: STORY_THEATER_TITLES[slotIndex], theaterSize: bill.size,
        styleDemand: resolveStyleDemand(gameState, {
          domain: 'live',
          subtype: SCHEDULE_SUBTYPE.theater,
        }),
      },
    };

    enqueueStoryScheduleEvent(gameState, entry, eventId);
    seeded.push(eventId);
  });

  return {
    seededCount: seeded.length,
    seededIds: seeded,
  };
}

function seedSingleCampaignSupport(gameState, context = {}) {
  const warnings = [];
  let eventCount = 0;
  let inviteCount = 0;

  cleanupExpiredCampaigns(gameState);
  const campaigns = Array.isArray(gameState?.schedules?.singleCampaigns)
    ? gameState.schedules.singleCampaigns
    : [];

  campaigns.forEach((campaign) => {
    normalizeCampaignRecord(gameState, campaign);
    if (campaign.supportSeeded) return;

    const support = buildCampaignSupportPayload(gameState, campaign);
    if (!support.lineupIds.length) {
      warnings.push(`Single campaign ${campaign.projectId} has no lineup for support scheduling yet.`);
      return;
    }

    support.events.forEach((entry) => {
      if (hasScheduleReference(gameState, entry.id)) return;
      enqueueStoryScheduleEvent(gameState, entry, entry.id);
      campaign.generatedEventIds.push(entry.id);
      eventCount += 1;
    });

    support.invites.forEach((entry) => {
      if (hasScheduleReference(gameState, entry.id) || hasInviteReference(gameState, entry.id)) return;
      enqueueStoryScheduleEvent(gameState, entry, entry.id);
      recordInviteLedger(gameState, entry.id, entry);
      campaign.generatedInviteIds.push(entry.id);
      inviteCount += 1;
    });

    campaign.supportSeeded = true;
  });

  return {
    activeCampaigns: campaigns.length,
    eventCount,
    inviteCount,
    warnings,
  };
}

export function updateSingleCampaignPlan(gameState, campaignId, updates = {}, context = {}) {
  ensureStoryModeState(gameState);
  const campaign = findSingleCampaign(gameState, campaignId);
  if (!campaign) return null;

  normalizeCampaignRecord(gameState, campaign);
  campaign.promoIntensity = clamp(num(updates.promoIntensity, campaign.promoIntensity, 55), 0, 100);
  campaign.handshakeIntensity = clamp(num(updates.handshakeIntensity, campaign.handshakeIntensity, 48), 0, 100);

  if (Array.isArray(updates.lineupMemberIds)) {
    campaign.lineupMemberIds = normalizeIds(updates.lineupMemberIds);
  }
  if (Array.isArray(updates.frontIds)) {
    const allowed = new Set(normalizeIds(campaign.lineupMemberIds));
    campaign.frontIds = normalizeIds(updates.frontIds)
      .filter((memberId) => allowed.size === 0 || allowed.has(memberId))
      .slice(0, 6);
  }
  if (updates.centerId != null) {
    const nextCenterId = String(updates.centerId || '').trim();
    if (!nextCenterId || normalizeIds(campaign.lineupMemberIds).includes(nextCenterId)) {
      campaign.centerId = nextCenterId;
    }
  }

  syncSingleProjectCampaignConfig(gameState, campaign);

  const reseed = context?.reseedSupport === false
    ? { eventCount: 0, inviteCount: 0, removedCount: 0, removedEventCount: 0, removedInviteCount: 0, campaign }
    : reseedCampaignSupport(gameState, campaign, context);

  return {
    campaign,
    reseed,
  };
}

export function queueCampaignPromoContent(gameState, campaignId, channel = 'youtube', options = {}) {
  ensureStoryModeState(gameState);
  const campaign = findSingleCampaign(gameState, campaignId);
  if (!campaign) return null;

  normalizeCampaignRecord(gameState, campaign);
  const lineupIds = normalizeIds(campaign.lineupMemberIds);
  const frontIds = normalizeIds(campaign.frontIds);
  const centerId = String(campaign.centerId || '').trim();
  const cast = uniqueStrings([centerId, ...frontIds, ...lineupIds]).slice(0, channel === 'tiktok' ? 3 : 4);
  const dateOffset = Math.max(0, Math.round(num(options.dateOffset, channel === 'tiktok' ? 2 : 4)));
  const dateKey = normalizeDateKey(options.dateKey || addDaysToDateKey(gameState?.meta?.date, dateOffset));

  const payload = {
    id: options.id,
    title: String(options.title || `${campaign.title} ${channel === 'tiktok' ? 'TikTok Hook' : 'YouTube Diary'}`).trim(),
    dateKey,
    memberIds: cast,
    visibility: num(options.visibility, channel === 'tiktok' ? 72 : 64),
    workload: num(options.workload, channel === 'tiktok' ? 1.1 : 1.7),
    mediaExposure: num(options.mediaExposure, channel === 'tiktok' ? 2.5 : 2.1),
    productionCost: num(options.productionCost, channel === 'tiktok' ? 45000 : 150000),
    rewardRate: num(options.rewardRate, channel === 'tiktok' ? 0.22 : 0.82),
    sponsorValue: num(options.sponsorValue, channel === 'tiktok' ? 0 : 120000),
    tags: ['singleCampaign', 'campaignPromo', channel],
    metadata: {
      campaignId: campaign.projectId,
      supportType: channel === 'tiktok' ? 'ownedTiktok' : 'ownedYoutube',
      sourceLabel: 'Campaign allocator',
    },
  };

  const entry = channel === 'tiktok'
    ? queueOwnedTikTokDrop(gameState, payload)
    : queueOwnedYoutubeEpisode(gameState, payload);

  campaign.ownedPromoJobIds = uniqueStrings([...(campaign.ownedPromoJobIds || []), entry.id]);

  return {
    campaign,
    entry,
  };
}

function cleanupExpiredCampaigns(gameState) {
  if (!Array.isArray(gameState?.schedules?.singleCampaigns)) return;
  const currentTick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));

  gameState.schedules.singleCampaigns = gameState.schedules.singleCampaigns.filter((campaign) => {
    normalizeCampaignRecord(gameState, campaign);
    if (campaign.phase !== 'completed') return true;
    return currentTick <= num(campaign.campaignEndsAtTick, currentTick);
  });
}

function buildCampaignSupportPayload(gameState, campaign) {
  const startDate = normalizeDateKey(campaign.campaignStartDate || gameState?.meta?.date);
  const centerId = String(campaign.centerId || '');
  const frontIds = normalizeIds(campaign.frontIds);
  const lineupIds = normalizeIds(campaign.lineupMemberIds);
  const promoIntensity = num(campaign.promoIntensity, 55);
  const visibilityBoost = clamp(num(campaign.promoIntensity, 55) * 0.22, 10, 28);
  const handshakeCast = lineupIds.length > 12 ? lineupIds.slice(0, 12) : lineupIds;
  const promoCast = frontIds.length > 0 ? uniqueStrings([centerId, ...frontIds]) : lineupIds.slice(0, 6);
  const campaignTalentPool = lineupIds.length > 0 ? lineupIds : promoCast;
  const handshakeDemand = resolveStyleDemand(gameState, {
    domain: 'live',
    subtype: SCHEDULE_SUBTYPE.handshake,
  });
  const releaseDemand = resolveStyleDemand(gameState, {
    domain: 'live',
    subtype: SCHEDULE_SUBTYPE.fanEvent,
  });
  const tvDemand = resolveStyleDemand(gameState, {
    domain: 'job',
    subtype: SCHEDULE_SUBTYPE.tv,
  });
  const travelDemand = resolveStyleDemand(gameState, {
    domain: 'job',
    subtype: SCHEDULE_SUBTYPE.tv,
    key: 'variety_cute',
  });
  const radioDemand = resolveStyleDemand(gameState, {
    domain: 'job',
    subtype: SCHEDULE_SUBTYPE.radio,
    key: 'variety_cool',
  });
  const magazineDemand = resolveStyleDemand(gameState, {
    domain: 'job',
    subtype: SCHEDULE_SUBTYPE.magazine,
    key: 'idol_cool',
  });

  const events = [];
  const invites = [];
  const handshakeWeekOffsets = [19, 20, 47, 48, 75, 76];
  const releaseEventOffsets = [7, 21, 49, 70];
  const tvInviteOffsets = [10, 24, 38, 66];
  const tvInviteCount = promoIntensity >= 72 ? 4 : 3;
  const radioInviteOffsets = promoIntensity >= 80 ? [18, 53] : promoIntensity >= 52 ? [18] : [];
  const magazineInviteOffsets = promoIntensity >= 82 ? [29, 60] : promoIntensity >= 58 ? [29] : [];
  const travelInviteOffsets = promoIntensity >= 68 ? [45] : [];

  handshakeWeekOffsets.forEach((offset, index) => {
    events.push({
      id: `campaign_handshake_${campaign.projectId}_${index + 1}`,
      source: 'storyMode:singleCampaign',
      kind: SCHEDULE_KIND.live,
      subtype: SCHEDULE_SUBTYPE.handshake,
      status: SCHEDULE_STATUS.scheduled,
      title: `${campaign.title} Handshake ${index + 1}`,
      venue: 'Makuhari Messe',
      dateKey: addDaysToDateKey(startDate, offset),
      memberIds: handshakeCast,
      castSize: handshakeCast.length,
      scale: 4.6,
      ticketPush: 74,
      visibility: 28 + visibilityBoost,
      workload: 3.9,
      mediaExposure: 1.1,
      tags: ['singleCampaign', 'handshake'],
      metadata: {
        campaignId: campaign.projectId,
        inviteOrigin: 'singleCampaign',
        supportType: 'handshake',
        styleDemand: handshakeDemand,
      },
    });
  });

  releaseEventOffsets.forEach((offset, index) => {
    events.push({
      id: `campaign_release_event_${campaign.projectId}_${index + 1}`,
      source: 'storyMode:singleCampaign',
      kind: SCHEDULE_KIND.live,
      subtype: SCHEDULE_SUBTYPE.fanEvent,
      status: SCHEDULE_STATUS.scheduled,
      title: `${campaign.title} Release Event ${index + 1}`,
      venue: 'Tower Records Stage',
      dateKey: addDaysToDateKey(startDate, offset),
      memberIds: promoCast,
      castSize: promoCast.length,
      scale: 3.8,
      ticketPush: 56,
      visibility: 36 + visibilityBoost,
      workload: 2.9,
      mediaExposure: 1.4,
      tags: ['singleCampaign', 'releaseEvent'],
      metadata: {
        campaignId: campaign.projectId,
        inviteOrigin: 'singleCampaign',
        supportType: 'releaseEvent',
        styleDemand: releaseDemand,
      },
    });
  });

  tvInviteOffsets.slice(0, tvInviteCount).forEach((offset, index) => {
    const cast = promoCast.length > 0
      ? promoCast
      : pickExternalInviteCast(gameState, 'tvVariety', {
          size: Math.min(4, Math.max(2, campaignTalentPool.length || 4)),
          poolIds: campaignTalentPool,
          preferredIds: [centerId, ...frontIds],
        });
    invites.push({
      id: `campaign_tv_invite_${campaign.projectId}_${index + 1}`,
      source: EXTERNAL_INVITE_SOURCE,
      kind: SCHEDULE_KIND.job,
      subtype: SCHEDULE_SUBTYPE.tv,
      status: SCHEDULE_STATUS.scheduled,
      title: `${campaign.title} 電視通告 ${index + 1}`,
      venue: '電視攝影棚',
      dateKey: addDaysToDateKey(startDate, offset),
      memberIds: cast,
      castSize: cast.length,
      visibility: 74 + visibilityBoost,
      workload: 2.8,
      mediaExposure: 2.6,
      priority: 72,
      tags: ['singleCampaign', 'externalInvite', 'tv'],
      metadata: {
        campaignId: campaign.projectId,
        inviteOrigin: EXTERNAL_INVITE_SOURCE,
        expectationTag: 'tv',
        sourceLabel: '電視台邀請',
        externalFormat: 'tvVariety',
        fee: round2(950000 + promoIntensity * 18000),
        styleDemand: tvDemand,
      },
    });
  });

  radioInviteOffsets.forEach((offset, index) => {
    const cast = pickExternalInviteCast(gameState, 'radio', {
      size: Math.min(2, Math.max(1, campaignTalentPool.length || 2)),
      poolIds: campaignTalentPool,
      preferredIds: [centerId, ...promoCast],
    });
    if (!cast.length) return;
    invites.push({
      id: `campaign_radio_invite_${campaign.projectId}_${index + 1}`,
      source: EXTERNAL_INVITE_SOURCE,
      kind: SCHEDULE_KIND.job,
      subtype: SCHEDULE_SUBTYPE.radio,
      status: SCHEDULE_STATUS.scheduled,
      title: `${campaign.title} 電台嘉賓 ${index + 1}`,
      venue: '電台錄音室',
      dateKey: addDaysToDateKey(startDate, offset),
      memberIds: cast,
      castSize: cast.length,
      visibility: 52 + visibilityBoost * 0.4,
      workload: 2.1,
      mediaExposure: 1.9,
      priority: 60,
      tags: ['singleCampaign', 'externalInvite', 'radio'],
      metadata: {
        campaignId: campaign.projectId,
        inviteOrigin: EXTERNAL_INVITE_SOURCE,
        expectationTag: 'radio',
        sourceLabel: '電台嘉賓邀請',
        externalFormat: 'radio',
        fee: round2(380000 + promoIntensity * 9000),
        styleDemand: radioDemand,
      },
    });
  });

  magazineInviteOffsets.forEach((offset, index) => {
    const cast = pickExternalInviteCast(gameState, 'magazine', {
      size: Math.min(2, Math.max(1, promoCast.length || 2)),
      poolIds: campaignTalentPool,
      preferredIds: [centerId, ...promoCast],
    });
    if (!cast.length) return;
    invites.push({
      id: `campaign_magazine_invite_${campaign.projectId}_${index + 1}`,
      source: EXTERNAL_INVITE_SOURCE,
      kind: SCHEDULE_KIND.job,
      subtype: SCHEDULE_SUBTYPE.magazine,
      status: SCHEDULE_STATUS.scheduled,
      title: `${campaign.title} 雜誌特集 ${index + 1}`,
      venue: '雜誌攝影棚',
      dateKey: addDaysToDateKey(startDate, offset),
      memberIds: cast,
      castSize: cast.length,
      visibility: 48 + visibilityBoost * 0.32,
      workload: 1.8,
      mediaExposure: 1.6,
      priority: 58,
      tags: ['singleCampaign', 'externalInvite', 'magazine'],
      metadata: {
        campaignId: campaign.projectId,
        inviteOrigin: EXTERNAL_INVITE_SOURCE,
        expectationTag: 'magazine',
        sourceLabel: '雜誌特集邀請',
        externalFormat: 'magazine',
        fee: round2(340000 + promoIntensity * 8000),
        styleDemand: magazineDemand,
      },
    });
  });

  travelInviteOffsets.forEach((offset, index) => {
    const cast = pickExternalInviteCast(gameState, 'tvTravel', {
      size: Math.min(2, Math.max(1, campaignTalentPool.length || 2)),
      poolIds: campaignTalentPool,
      preferredIds: [centerId, ...promoCast],
    });
    if (!cast.length) return;
    invites.push({
      id: `campaign_travel_invite_${campaign.projectId}_${index + 1}`,
      source: EXTERNAL_INVITE_SOURCE,
      kind: SCHEDULE_KIND.job,
      subtype: SCHEDULE_SUBTYPE.tv,
      status: SCHEDULE_STATUS.scheduled,
      title: `${campaign.title} 旅番特集 ${index + 1}`,
      venue: '外景拍攝',
      dateKey: addDaysToDateKey(startDate, offset),
      memberIds: cast,
      castSize: cast.length,
      visibility: 66 + visibilityBoost * 0.48,
      workload: 2.6,
      mediaExposure: 2.1,
      priority: 64,
      tags: ['singleCampaign', 'externalInvite', 'tv', 'travel'],
      metadata: {
        campaignId: campaign.projectId,
        inviteOrigin: EXTERNAL_INVITE_SOURCE,
        expectationTag: 'travel',
        sourceLabel: '旅番邀請',
        externalFormat: 'tvTravel',
        fee: round2(780000 + promoIntensity * 14000),
        styleDemand: travelDemand,
      },
    });
  });

  invites.forEach((entry, index) => {
    decorateInviteEntry(gameState, entry, {
      campaign,
      sequence: index + 1,
    });
  });

  return {
    centerId,
    lineupIds,
    events,
    invites,
  };
}

function maybeGenerateAmbientExternalInvites(gameState, context = {}) {
  const seededIds = [];
  const currentTick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  const reputation = num(gameState?.global?.reputation, 60);
  const averageFame = average(listMembers(gameState).map((member) => num(member?.market?.fame, 0)));
  const currentTrendKey = String(gameState?.trends?.style?.currentKey || '').trim().toLowerCase();

  if (currentTick <= 1) {
    return { seededCount: 0, seededIds };
  }

  const inviteEvery = 4;
  if (currentTick % inviteEvery !== 0) {
    return { seededCount: 0, seededIds };
  }

  const dateKey = addDaysToDateKey(normalizeDateKey(gameState?.meta?.date), 4);
  const chance = clamp((reputation - 48) / 100 + averageFame / 280, 0, 0.82);
  if (!rollChance(context, chance)) {
    return { seededCount: 0, seededIds };
  }

  const invitePlans = buildAmbientInvitePlans(gameState, {
    currentTick,
    dateKey,
    reputation,
    averageFame,
    currentTrendKey,
  });
  const selectedPlan = chooseWeightedValue(
    invitePlans.filter((plan) => {
      if (!plan?.entry?.id) return false;
      if (hasScheduleReference(gameState, plan.entry.id) || hasInviteReference(gameState, plan.entry.id)) return false;
      return true;
    }),
    (plan) => num(plan.weight, 0),
    context
  );

  if (!selectedPlan?.entry) {
    return { seededCount: 0, seededIds };
  }

  enqueueStoryScheduleEvent(gameState, selectedPlan.entry, selectedPlan.entry.id);
  recordInviteLedger(gameState, selectedPlan.entry.id, selectedPlan.entry);
  seededIds.push(selectedPlan.entry.id);

  return {
    seededCount: seededIds.length,
    seededIds,
  };
}

function refreshExpectationCycle(gameState, context = {}) {
  const warnings = [];
  const delta = {
    fanTrustChange: 0,
    goodwillChange: 0,
    reputationChange: 0,
    boardTrustChange: 0,
  };

  const expectations = gameState.records.expectations;
  const currentTick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  const cycleIndex = Math.floor(currentTick / STORY_MODE_EXPECTATION_WINDOW_WEEKS);

  if (expectations.operations.current?.cycleIndex !== cycleIndex) {
    const resolution = resolveExpectationWindow(gameState, expectations, warnings);
    delta.fanTrustChange += round2(num(resolution.delta?.fanTrustChange));
    delta.goodwillChange += round2(num(resolution.delta?.goodwillChange));
    delta.reputationChange += round2(num(resolution.delta?.reputationChange));
    delta.boardTrustChange += round2(num(resolution.delta?.boardTrustChange));
    expectations.operations.current = createOperationsExpectation(gameState, cycleIndex);
    expectations.fans.current = createFansExpectation(gameState, cycleIndex);
  } else if (!expectations.operations.current || !expectations.fans.current) {
    expectations.operations.current = createOperationsExpectation(gameState, cycleIndex);
    expectations.fans.current = createFansExpectation(gameState, cycleIndex);
  }

  return {
    operations: expectations.operations.current,
    fans: expectations.fans.current,
    delta,
    warnings,
  };
}

function resolveExpectationWindow(gameState, expectations, warnings = []) {
  const delta = {
    fanTrustChange: 0,
    goodwillChange: 0,
    reputationChange: 0,
    boardTrustChange: 0,
  };

  const operationWindow = expectations.operations.current;
  const fanWindow = expectations.fans.current;
  if (!operationWindow || !fanWindow) {
    return { delta };
  }

  const actual = collectExpectationWindowStats(
    gameState,
    num(operationWindow.startTick, 1),
    num(operationWindow.endTick, 8)
  );

  const resolvedOperations = finalizeExpectation(operationWindow, actual, 'operations');
  const resolvedFans = finalizeExpectation(fanWindow, actual, 'fans');

  expectations.operations.history.push(resolvedOperations);
  expectations.fans.history.push(resolvedFans);
  trimHistory(expectations.operations.history, 24);
  trimHistory(expectations.fans.history, 24);

  if (resolvedOperations.outcome === 'success') {
    applyFanEventImpact(gameState, { boardTrust: 2.6, goodwill: 0.9 });
    delta.boardTrustChange += 2.6;
    delta.goodwillChange += 0.9;
  } else if (resolvedOperations.outcome === 'mixed') {
    applyFanEventImpact(gameState, { boardTrust: 0.8, goodwill: 0.2 });
    delta.boardTrustChange += 0.8;
    delta.goodwillChange += 0.2;
  } else {
    applyFanEventImpact(gameState, { boardTrust: -2.2, goodwill: -0.8 });
    delta.boardTrustChange -= 2.2;
    delta.goodwillChange -= 0.8;
    warnings.push('Operations expectation cycle was missed. Board pressure is rising.');
  }

  if (resolvedFans.outcome === 'success') {
    applyFanEventImpact(gameState, { trust: 2.4, goodwill: 1.2, reputation: 0.8 });
    delta.fanTrustChange += 2.4;
    delta.goodwillChange += 1.2;
    delta.reputationChange += 0.8;
  } else if (resolvedFans.outcome === 'mixed') {
    applyFanEventImpact(gameState, { trust: 0.7, goodwill: 0.4 });
    delta.fanTrustChange += 0.7;
    delta.goodwillChange += 0.4;
  } else {
    applyFanEventImpact(gameState, { trust: -1.9, goodwill: -1.2, reputation: -0.4 });
    delta.fanTrustChange -= 1.9;
    delta.goodwillChange -= 1.2;
    delta.reputationChange -= 0.4;
    warnings.push('Fan expectation cycle was missed. Trust slipped during the handover.');
  }

  return { delta };
}

function collectExpectationWindowStats(gameState, startTick, endTick) {
  const tickLogs = Array.isArray(gameState?.records?.tickLogs) ? gameState.records.tickLogs : [];
  const windowLogs = tickLogs.filter((log) => num(log?.tick) >= startTick && num(log?.tick) <= endTick);
  const jobHistory = Array.isArray(gameState?.records?.jobHistory) ? gameState.records.jobHistory : [];

  let progressPoints = 0;
  let rookieProgressPoints = 0;
  let youtubeCount = 0;
  let tiktokCount = 0;
  let goodsRevenue = 0;
  let goodsQualityWeighted = 0;
  let goodsQualitySamples = 0;

  windowLogs.forEach((log) => {
    const trainingStats = getPhaseStats(log, 'training');
    const goodsStats = getPhaseStats(log, 'goods');
    const jobsStats = getPhaseStats(log, 'jobs');

    progressPoints += num(trainingStats.totalProgressPoints);
    rookieProgressPoints += num(trainingStats.rookieProgressPoints);
    youtubeCount += num(jobsStats.youtubeCount);
    tiktokCount += num(jobsStats.tiktokCount);
    goodsRevenue += num(goodsStats.revenueBooked);
    goodsQualityWeighted += num(goodsStats.avgDesignQuality) * Math.max(1, num(goodsStats.qualitySamples));
    goodsQualitySamples += Math.max(0, Math.round(num(goodsStats.qualitySamples)));
  });

  const historyJobs = jobHistory.filter((entry) => num(entry?.tick) >= startTick && num(entry?.tick) <= endTick);
  const fallbackYoutube = historyJobs.filter((entry) => entry?.expectationTag === 'youtube').length;
  const fallbackTiktok = historyJobs.filter((entry) => entry?.expectationTag === 'tiktok').length;

  return {
    progressPoints: round2(progressPoints),
    rookieProgressPoints: round2(rookieProgressPoints),
    youtubeCount: Math.max(youtubeCount, fallbackYoutube),
    tiktokCount: Math.max(tiktokCount, fallbackTiktok),
    goodsRevenue: round2(goodsRevenue),
    goodsQualityAverage:
      goodsQualitySamples > 0 ? round2(goodsQualityWeighted / goodsQualitySamples) : 0,
  };
}

function createOperationsExpectation(gameState, cycleIndex) {
  const memberCount = listMembers(gameState).length;
  const fanSize = sumFanSegments(gameState);
  const baseProgress = Math.max(24, Math.round(memberCount * 1.15));
  const youtubeTarget = fanSize >= 12000 ? 4 : 3;
  const goodsRevenueTarget = round2(Math.max(1200000, fanSize * 36 + num(gameState?.global?.reputation, 60) * 14000));

  return {
    cycleIndex,
    startTick: cycleIndex * STORY_MODE_EXPECTATION_WINDOW_WEEKS + 1,
    endTick: (cycleIndex + 1) * STORY_MODE_EXPECTATION_WINDOW_WEEKS,
    label: `Operations Expectation ${cycleIndex + 1}`,
    targets: {
      progressPoints: baseProgress,
      youtubeCount: youtubeTarget,
      goodsRevenue: goodsRevenueTarget,
    },
  };
}

function createFansExpectation(gameState, cycleIndex) {
  const rookieCount = countRookieCandidates(gameState);
  const goodsQualityTarget = num(gameState?.global?.fanTrust, 70) >= 78 ? 78 : 74;
  const tiktokTarget = rookieCount >= 10 ? 7 : 5;
  const rookieProgressTarget = Math.max(10, rookieCount * 2.6);

  return {
    cycleIndex,
    startTick: cycleIndex * STORY_MODE_EXPECTATION_WINDOW_WEEKS + 1,
    endTick: (cycleIndex + 1) * STORY_MODE_EXPECTATION_WINDOW_WEEKS,
    label: `Fan Expectation ${cycleIndex + 1}`,
    targets: {
      rookieProgressPoints: round2(rookieProgressTarget),
      tiktokCount: tiktokTarget,
      goodsQualityAverage: goodsQualityTarget,
    },
  };
}

function finalizeExpectation(window, actual, audience = 'operations') {
  const targets = window.targets || {};
  const entries =
    audience === 'operations'
      ? [
          ['progressPoints', actual.progressPoints, targets.progressPoints],
          ['youtubeCount', actual.youtubeCount, targets.youtubeCount],
          ['goodsRevenue', actual.goodsRevenue, targets.goodsRevenue],
        ]
      : [
          ['rookieProgressPoints', actual.rookieProgressPoints, targets.rookieProgressPoints],
          ['tiktokCount', actual.tiktokCount, targets.tiktokCount],
          ['goodsQualityAverage', actual.goodsQualityAverage, targets.goodsQualityAverage],
        ];

  const completion = entries.map(([key, value, target]) => ({
    key,
    actual: round2(num(value)),
    target: round2(num(target, 1)),
    ratio: target > 0 ? round2(num(value) / num(target, 1)) : 0,
  }));
  const averageRatio = average(completion.map((entry) => entry.ratio));

  return {
    ...window,
    resolvedAtTick: num(gameStateTickPlaceholder(window), window.endTick),
    actual: {
      progressPoints: round2(actual.progressPoints),
      rookieProgressPoints: round2(actual.rookieProgressPoints),
      youtubeCount: actual.youtubeCount,
      tiktokCount: actual.tiktokCount,
      goodsRevenue: round2(actual.goodsRevenue),
      goodsQualityAverage: round2(actual.goodsQualityAverage),
    },
    completion,
    averageRatio: round2(averageRatio),
    outcome:
      averageRatio >= 1
        ? 'success'
        : averageRatio >= 0.72
          ? 'mixed'
          : 'failed',
  };
}

function buildWeeklyTheaterCast(gameState, weekIndex, slotIndex, size) {
  const members = listMembers(gameState)
    .filter((member) => member?.profile?.status === 'active')
    .filter((member) => num(member?.status?.injuryDays, 0) <= 0)
    .filter((member) => member?.status?.availabilityLock !== true)
    .filter((member) => num(member.status.stamina, 100) > 14 && num(member.status.fatigue, 0) < 92);

  if (members.length === 0) return [];

  const ordered = members
    .map((member) => ({
      member,
      load: num(member?.seasonal?.recentAppearances, 0) + num(member?.seasonal?.recentWorkload, 0) * 0.25,
      energy: num(member?.status?.stamina, 100) - num(member?.status?.fatigue, 0) * 0.35,
    }))
    .sort((left, right) => {
      if (left.load !== right.load) return left.load - right.load;
      if (left.energy !== right.energy) return right.energy - left.energy;
      return String(left.member.id).localeCompare(String(right.member.id));
    });

  const rotation = (
    weekIndex * STORY_MODE_WEEKLY_THEATER_TARGET * STORY_MODE_THEATER_CAST_SIZE +
    slotIndex * STORY_MODE_THEATER_CAST_SIZE
  ) % ordered.length;
  const rotated = ordered.slice(rotation).concat(ordered.slice(0, rotation));
  // Draw up the week's bill with enough stamina for its later shows.
  // Availability is checked again on the day, against this named bill only.
  const ready = item => num(item.member.status.stamina, 100) >= 30;
  const bill = [...rotated.filter(ready), ...rotated.filter(item => !ready(item))];
  return bill.slice(0, size).map(item => item.member.id);
}

function pickBrandInviteCast(gameState) {
  return pickExternalInviteCast(gameState, 'brand', { size: 3 });
}

function pickExternalInviteCast(gameState, formatKey, options = {}) {
  const poolIds = normalizeIds(options.poolIds);
  const poolSet = poolIds.length > 0 ? new Set(poolIds) : null;
  const preferredIds = new Set(normalizeIds(options.preferredIds));
  const size = Math.max(1, Math.round(num(options.size, 3)));

  return listMembers(gameState)
    .filter((member) => member?.profile?.status === 'active')
    .filter((member) => num(member?.status?.injuryDays, 0) <= 0)
    .filter((member) => member?.status?.availabilityLock !== true)
    .filter((member) => !poolSet || poolSet.has(member.id))
    .sort((left, right) => {
      const inviteEntry = {
        subtype: resolveSubtypeForExternalFormat(formatKey),
        visibility: 72,
        metadata: {
          externalFormat: formatKey,
        },
      };
      const leftScore =
        scoreMemberForExternalWorkInvite(left, inviteEntry, formatKey) +
        (preferredIds.has(left.id) ? 8 : 0);
      const rightScore =
        scoreMemberForExternalWorkInvite(right, inviteEntry, formatKey) +
        (preferredIds.has(right.id) ? 8 : 0);
      return rightScore - leftScore;
    })
    .slice(0, size)
    .map((member) => member.id);
}

function resolveSubtypeForExternalFormat(formatKey = '') {
  if (formatKey === 'radio') return SCHEDULE_SUBTYPE.radio;
  if (formatKey === 'magazine') return SCHEDULE_SUBTYPE.magazine;
  if (formatKey === 'shortVideo') return SCHEDULE_SUBTYPE.shortVideo;
  if (formatKey === 'stream') return SCHEDULE_SUBTYPE.stream;
  if (formatKey === 'interview') return SCHEDULE_SUBTYPE.interview;
  if (formatKey === 'photo') return SCHEDULE_SUBTYPE.photo;
  if (formatKey === 'brand' || formatKey === 'sports') return SCHEDULE_SUBTYPE.brand;
  return SCHEDULE_SUBTYPE.tv;
}

function buildAmbientInvitePlans(gameState, options = {}) {
  const currentTick = Math.max(0, Math.round(num(options.currentTick, 0)));
  const reputation = num(options.reputation, 60);
  const averageFame = num(options.averageFame, 0);
  const dateKey = firstNonEmpty(options.dateKey, gameState?.meta?.date);
  const currentTrendKey = String(options.currentTrendKey || '').toLowerCase();
  const trendBoostVariety = currentTrendKey.includes('variety') ? 0.26 : 0;
  const trendBoostIdol = currentTrendKey.includes('idol') ? 0.22 : 0;
  const trendBoostCute = currentTrendKey.includes('cute') ? 0.16 : 0;
  const trendBoostCool = currentTrendKey.includes('cool') ? 0.16 : 0;
  const activeCount = listMembers(gameState)
    .filter((member) => member?.profile?.status === 'active')
    .filter((member) => num(member?.status?.injuryDays, 0) <= 0)
    .length;

  const plans = [];
  const pushPlan = (entry, weight) => {
    if (!entry || !entry.memberIds?.length) return;
    plans.push({ entry, weight: round2(weight) });
  };

  pushPlan(
    buildAmbientInviteEntry(gameState, {
      currentTick,
      dateKey,
      formatKey: 'tvVariety',
      subtype: SCHEDULE_SUBTYPE.tv,
      title: 'Variety Panel Offer',
      venue: 'TV Studio',
      castSize: 3,
      visibility: 76,
      workload: 2.9,
      mediaExposure: 2.5,
      priority: 74,
      tags: ['externalInvite', 'tv', 'variety'],
      expectationTag: 'tv',
      sourceLabel: 'Variety Offer',
      fee: round2(920000 + reputation * 16000),
      styleDemand: resolveStyleDemand(gameState, { domain: 'job', subtype: SCHEDULE_SUBTYPE.tv, key: 'variety_cute' }),
    }),
    1.22 + trendBoostVariety + trendBoostCute + reputation / 260
  );

  pushPlan(
    buildAmbientInviteEntry(gameState, {
      currentTick,
      dateKey,
      formatKey: 'tvTravel',
      subtype: SCHEDULE_SUBTYPE.tv,
      title: 'Travel Shoot Offer',
      venue: 'Location Shoot',
      castSize: 2,
      visibility: 68,
      workload: 2.7,
      mediaExposure: 2.1,
      priority: 66,
      tags: ['externalInvite', 'tv', 'travel'],
      expectationTag: 'travel',
      sourceLabel: 'Travel Program Offer',
      fee: round2(760000 + reputation * 12000),
      styleDemand: resolveStyleDemand(gameState, { domain: 'job', subtype: SCHEDULE_SUBTYPE.tv, key: 'variety_cute' }),
    }),
    0.92 + trendBoostVariety + trendBoostCute * 0.7 + reputation / 320
  );

  pushPlan(
    buildAmbientInviteEntry(gameState, {
      currentTick,
      dateKey,
      formatKey: 'radio',
      subtype: SCHEDULE_SUBTYPE.radio,
      title: 'Radio Guest Offer',
      venue: 'Radio Booth',
      castSize: 2,
      visibility: 52,
      workload: 2.1,
      mediaExposure: 1.8,
      priority: 58,
      tags: ['externalInvite', 'radio'],
      expectationTag: 'radio',
      sourceLabel: 'Radio Guest Offer',
      fee: round2(360000 + reputation * 9000),
      styleDemand: resolveStyleDemand(gameState, { domain: 'job', subtype: SCHEDULE_SUBTYPE.radio, key: 'variety_cool' }),
    }),
    0.96 + trendBoostVariety + trendBoostCool * 0.45 + reputation / 360
  );

  pushPlan(
    buildAmbientInviteEntry(gameState, {
      currentTick,
      dateKey,
      formatKey: 'magazine',
      subtype: SCHEDULE_SUBTYPE.magazine,
      title: 'Magazine Feature Offer',
      venue: 'Editorial Studio',
      castSize: 2,
      visibility: 48,
      workload: 1.8,
      mediaExposure: 1.5,
      priority: 56,
      tags: ['externalInvite', 'magazine'],
      expectationTag: 'magazine',
      sourceLabel: 'Magazine Feature Offer',
      fee: round2(340000 + reputation * 8000),
      styleDemand: resolveStyleDemand(gameState, { domain: 'job', subtype: SCHEDULE_SUBTYPE.magazine, key: 'idol_cool' }),
    }),
    0.98 + trendBoostIdol + trendBoostCool + reputation / 380
  );

  pushPlan(
    buildAmbientInviteEntry(gameState, {
      currentTick,
      dateKey,
      formatKey: 'brand',
      subtype: SCHEDULE_SUBTYPE.brand,
      title: 'Brand Tie-in Offer',
      venue: 'Agency Studio',
      castSize: 3,
      visibility: 72,
      workload: 2.4,
      mediaExposure: 2.2,
      priority: 70,
      tags: ['externalInvite', 'brand'],
      expectationTag: 'brand',
      sourceLabel: 'Brand Offer',
      fee: round2(2200000 + reputation * 18000),
      styleDemand: resolveStyleDemand(gameState, { domain: 'job', subtype: SCHEDULE_SUBTYPE.brand }),
    }),
    1.12 + trendBoostIdol + trendBoostCool * 0.8 + reputation / 220
  );

  if (activeCount >= 10 && currentTick % 8 === 0) {
    pushPlan(
      buildAmbientInviteEntry(gameState, {
        currentTick,
        dateKey,
        formatKey: 'sports',
        subtype: SCHEDULE_SUBTYPE.brand,
        title: 'Sports Collaboration Offer',
        venue: 'Arena Event',
        castSize: Math.min(12, Math.max(8, Math.floor(activeCount * 0.28))),
        visibility: 70,
        workload: 3.1,
        mediaExposure: 2.4,
        priority: 68,
        tags: ['externalInvite', 'sports'],
        expectationTag: 'sports',
        sourceLabel: 'Sports Collaboration Offer',
        fee: round2(1500000 + reputation * 14000 + averageFame * 2500),
        styleDemand: resolveStyleDemand(gameState, { domain: 'job', subtype: SCHEDULE_SUBTYPE.brand, key: 'balanced' }),
      }),
      0.78 + trendBoostVariety * 0.4 + trendBoostCool * 0.3 + reputation / 340
    );
  }

  return plans;
}

function buildAmbientInviteEntry(gameState, options = {}) {
  const formatKey = String(options.formatKey || 'generic').trim();
  const subtype = options.subtype || resolveSubtypeForExternalFormat(formatKey);
  const cast = pickExternalInviteCast(gameState, formatKey, {
    size: num(options.castSize, 3),
    poolIds: options.poolIds,
    preferredIds: options.preferredIds,
  });
  if (!cast.length) return null;

  const entry = {
    id: `ambient_${formatKey}_invite_${Math.max(0, Math.round(num(options.currentTick, 0)))}`,
    source: EXTERNAL_INVITE_SOURCE,
    kind: SCHEDULE_KIND.job,
    subtype,
    status: SCHEDULE_STATUS.scheduled,
    title: String(options.title || 'External Invite'),
    venue: String(options.venue || ''),
    dateKey: String(options.dateKey || ''),
    memberIds: cast,
    castSize: cast.length,
    visibility: round2(num(options.visibility, 50)),
    workload: round2(num(options.workload, 2.4)),
    mediaExposure: round2(num(options.mediaExposure, 1.8)),
    priority: round2(num(options.priority, 60)),
    tags: Array.isArray(options.tags) ? options.tags : ['externalInvite'],
    metadata: {
      inviteOrigin: EXTERNAL_INVITE_SOURCE,
      expectationTag: String(options.expectationTag || formatKey),
      sourceLabel: String(options.sourceLabel || 'External Offer'),
      externalFormat: formatKey,
      fee: round2(num(options.fee, 0)),
      styleDemand: options.styleDemand ?? resolveStyleDemand(gameState, { domain: 'job', subtype }),
    },
  };

  return decorateInviteEntry(gameState, entry, options);
}

function decorateInviteEntry(gameState, entry = {}, options = {}) {
  const metadata = entry?.metadata && typeof entry.metadata === 'object' ? entry.metadata : {};
  const formatKey = firstNonEmpty(metadata.externalFormat, options.formatKey, 'generic');
  const castNames = resolveInviteMemberNames(gameState, entry.memberIds);
  const flavor = buildInviteFlavorMetadata(formatKey, entry, {
    ...options,
    castNames,
  });

  entry.notes = uniqueStrings([...(Array.isArray(entry.notes) ? entry.notes : []), ...(flavor.offerBullets || []).slice(0, 2)]);
  entry.metadata = {
    ...metadata,
    networkLabel: flavor.networkLabel,
    offerSummary: flavor.offerSummary,
    offerBullets: flavor.offerBullets,
    editorialAsk: flavor.editorialAsk,
    audienceHook: flavor.audienceHook,
    timingNote: flavor.timingNote,
    riskNote: flavor.riskNote,
    deadlineLabel: flavor.deadlineLabel,
    decisionHint: flavor.decisionHint,
    castPreview: castNames.slice(0, 4),
  };

  return entry;
}

function buildInviteFlavorMetadata(formatKey = 'generic', entry = {}, options = {}) {
  const metadata = entry?.metadata && typeof entry.metadata === 'object' ? entry.metadata : {};
  const castNames = Array.isArray(options.castNames) ? options.castNames : [];
  const seed = [
    formatKey,
    entry?.title,
    entry?.dateKey,
    metadata.sourceLabel,
    options?.campaign?.projectId,
  ].map((value) => String(value ?? '')).join('|');
  const featured = castNames.slice(0, 2).join(' / ') || '指定成員';
  const timingBase = options?.campaign
    ? `${clean(options.campaign.title || 'Single campaign')} 宣傳窗內的外部曝光。`
    : '這封邀約屬於外來工作窗口，錯過就未必會補發。';

  const bank = {
    tvVariety: {
      networkLabel: ['深夜綜藝組', '棚內談話節目組', '話題企劃 desk'],
      summary: [
        `節目組想要一組能即場接梗、又唔會失控的成員去撐住對談段落。`,
        `對方不是單純要人氣面孔，而是要能把氣氛帶熱的安全牌 cast。`,
        `這是一封典型的棚內綜藝 offer：要有反應、有節奏，仲要識得留住鏡頭。`,
      ],
      ask: [
        `希望 ${featured} 能在第一段自我介紹就把場子開起來，之後再交棒畀主持。`,
        '節目組特別要求開場反應快，遇到突發吐槽時不能完全失語。',
        '收錄不是純宣傳，對方更想要可剪成短 clip 的聊天火花。',
      ],
      hook: [
        '主受眾是路人觀眾與 SNS 二次剪輯圈，爆到就會帶新規飯。',
        '如果反應夠快，這種 format 最容易養成「下次再叫你」的固定綜藝位。',
        '節目很吃來賓之間的化學反應，這次的重點是留下可流傳的名場面。',
      ],
      risk: [
        '如果整體反應偏慢，剪輯會把你們當成過場宣傳，存在感會被壓薄。',
        '怕靜場，所以被派出去的人不能只靠外表撐鏡頭。',
        '這類錄影對臨場節奏要求高，失手時觀眾會直接說「不綜藝」。',
      ],
      bullets: [
        '要反應快',
        '要留到剪輯點',
        '主攻新規與 SNS 擴散',
      ],
    },
    tvTravel: {
      networkLabel: ['旅番外景組', '地方觀光特輯 desk', 'location shoot team'],
      summary: [
        '對方要的不是爆笑，而是能在外景裡自然聊天、撐住長鏡頭的舒服感。',
        '這封 travel offer 偏向地方觀光宣傳，講求親和力與耐拍度。',
        '節目組想要有觀眾緣的外景拍檔，最好能讓路人看完會想查你是誰。',
      ],
      ask: [
        `希望 ${featured} 在邊走邊拍時仍保持自然對話，不要只剩介紹台詞。`,
        '行程會有移動與試吃段落，要求鏡頭前的情緒維持穩定。',
        '對方希望把旅途感做得真實，反應要像真的玩得開心而不是背稿。',
      ],
      hook: [
        '這類節目容易帶女性粉、地方粉與溫和路人緣。',
        '旅番不一定即爆，但做得好會很穩地累積「很舒服」的印象分。',
        '如果外景感夠自然，節目組會把你們當成可反覆使用的旅行班底。',
      ],
      risk: [
        '外景最怕人一累就掛機，一旦表情掉線，整條片會變得很乾。',
        '講話太制式的話，地方合作方會覺得你們只是來念稿。',
        '體力與耐性不夠時，travel format 很容易露出疲態。',
      ],
      bullets: [
        '重親和感',
        '耐長鏡頭',
        '女性粉與地方緣',
      ],
    },
    radio: {
      networkLabel: ['深夜電台 desk', '地方 radio 編成', '主持 side booth'],
      summary: [
        '電台方想要會說話、懂接主持節奏的聲音型來賓，而不是只來報歌名。',
        'Radio offer 的價值不在一次曝光，而在能否讓聽眾願意下次繼續留頻。',
        '這類通告最重視講話層次與聲線穩定度，沒有畫面可救場。',
      ],
      ask: [
        `希望 ${featured} 至少有人能主動把話題接回來，不要全程等主持救。`,
        '節目組會留一段自由聊天，想看來賓是否有自己的節奏與聲音記憶點。',
        '除了單曲宣傳，對方還想要能講出性格與日常的小段落。',
      ],
      hook: [
        '電台雖然不華麗，但很適合養忠誠度高的 veteran 與 kamiOshi。',
        '如果做得穩，這種 slot 容易慢慢變成固定 guest 位。',
        'Radio 成功不是瞬間爆紅，而是讓人想每週習慣性收聽。',
      ],
      risk: [
        '聲音一乾、節奏一停，dead air 會比綜藝更明顯。',
        '如果講話只剩宣傳句，聽眾對人設不會有記憶點。',
        '這種場不靠鏡頭美感，完全是 talk 與穩定度考驗。',
      ],
      bullets: [
        '純聲音作戰',
        '主養核心飯',
        '要撐住 free talk',
      ],
    },
    magazine: {
      networkLabel: ['編輯部 desk', '女性誌企劃 desk', 'fashion editorial lane'],
      summary: [
        '編輯部想要的是有版面感、又能配合文字主題的成員，而不只是拍得靚。',
        '這封 magazine offer 很看重畫面氣質與表情管理，整體氛圍要乾淨俐落。',
        '今次不是硬賣團體名，而是要做出「這個人值得被記住」的紙本存在感。',
      ],
      ask: [
        `希望 ${featured} 能在短時間內切出幾種不同 mood，讓編輯有得揀。`,
        '對方要的不只是封面靚，而是文字訪談與照片氣質要互相對得上。',
        '拍攝會留幾組 close-up，要求表情控制穩，不能每張都同一個樣。',
      ],
      hook: [
        '這類曝光最適合慢慢堆女性粉、品牌感與「好像很有質感」的印象。',
        '如果頁面完成度高，之後品牌合作的門檻會一起降。',
        '紙本曝光不一定即時爆，但對商業價值和長線印象很補。',
      ],
      risk: [
        '如果表情管理撐不起 editorial 要求，整個版面會變得很空。',
        '雜誌對 consistency 很殘酷，拍攝狀態一飄就很易被看穿。',
        '這類拍攝失手時不會很吵，但會默默失去下一次機會。',
      ],
      bullets: [
        '版面感優先',
        '文字與照片要對味',
        '慢補商業價值',
      ],
    },
    brand: {
      networkLabel: ['品牌窗口', 'agency casting desk', '商業合作 lane'],
      summary: [
        '品牌方不是單看人氣，而是看這組人能否讓合作顯得安全又值得投資。',
        '這封品牌合作偏商業判斷，最重要是形象穩定與可控性。',
        '對方需要能代表品牌調性的 cast，曝光價值跟風險評估是一體兩面。',
      ],
      ask: [
        `希望 ${featured} 能把品牌 tone 穿進去，而不是只把商品拿在手上。`,
        '拍攝會有幾個社群延伸素材，要求鏡頭前的專業度和品牌安全感。',
        '對方想測試你們是否能成為長線合作樣板，不只是一槍過活動。',
      ],
      hook: [
        '成功的 brand tie-up 會同時補現金流與品牌 trust。',
        '這種合作如果做得對，之後邀約會從一次性變成可續約線。',
        '比起即時 fan 反應，這類通告更重視商務圈怎樣重新看你們。',
      ],
      risk: [
        '品牌最怕不可控，一旦現場狀態飄，之後整條商務線都會變保守。',
        '這類合作回報高，但對 professionalism 的要求亦最高。',
        '如果 social cut 沒有品牌感，合作方會覺得這次投放不值。',
      ],
      bullets: [
        '現金流高',
        '品牌安全感最重要',
        '有機會變長線合作',
      ],
    },
    sports: {
      networkLabel: ['體育合作 desk', 'arena event window', 'community tie-up team'],
      summary: [
        '對方想要一批能撐現場氣氛、又不會在大型合作場面掉鏈子的成員。',
        'Sports collaboration 講求現場互動感、體力與整隊存在感。',
        '這類合作比起單人突出，更重視整批人是否像一個有精神的隊伍。',
      ],
      ask: [
        `希望 ${featured} 帶頭把場內氣氛撐起來，不能只是站台拍手。`,
        '合作方會安排觀眾互動與暖場段落，要有人能把體育場的空氣炒熱。',
        '人數多時更考 teamwork，對方怕的是大家各做各。 ',
      ],
      hook: [
        '做好會吸到平時不看偶像的現場客與家庭客。',
        '這種合作很適合擴新客層，特別是路過觀眾與地方活動客。',
        '如果現場反應夠好，之後可能會變季節性固定合作。 ',
      ],
      risk: [
        '大型合作最怕隊形鬆散，一亂就會被看成「只會站台」。',
        '這種場體力消耗高，後段掉電會很明顯。',
        '如果互動段落接不起來，現場會立刻變成很冷的工商感。',
      ],
      bullets: [
        '多人 teamwork 場',
        '吸新客層',
        '後段體力不能掉',
      ],
    },
    generic: {
      networkLabel: ['外來工作 desk'],
      summary: ['這是一封需要你衡量曝光、風險與當週體力的外來邀約。'],
      ask: ['對方希望你們準時、穩定、留下可複製的好印象。'],
      hook: ['做得穩雖未必爆，但會慢慢打開後續窗口。'],
      risk: ['如果只是硬接而沒有對味，這種曝光很容易浪費。'],
      bullets: ['外來曝光', '看體力與對味度', '以穩為先'],
    },
  }[formatKey] || null;

  const profile = bank || {
    networkLabel: ['外來工作 desk'],
    summary: ['這是一封需要你衡量曝光、風險與當週體力的外來邀約。'],
    ask: ['對方希望你們準時、穩定、留下可複製的好印象。'],
    hook: ['做得穩雖未必爆，但會慢慢打開後續窗口。'],
    risk: ['如果只是硬接而沒有對味，這種曝光很容易浪費。'],
    bullets: ['外來曝光', '看體力與對味度', '以穩為先'],
  };

  const variantIndex = pickVariantIndex(seed, Math.max(
    profile.networkLabel.length,
    profile.summary.length,
    profile.ask.length,
    profile.hook.length,
    profile.risk.length
  ));

  const networkLabel = profile.networkLabel[variantIndex % profile.networkLabel.length];
  const offerSummary = profile.summary[variantIndex % profile.summary.length];
  const editorialAsk = profile.ask[variantIndex % profile.ask.length];
  const audienceHook = profile.hook[variantIndex % profile.hook.length];
  const riskNote = profile.risk[variantIndex % profile.risk.length];
  const deadlineLabel = options?.campaign ? '宣傳窗關閉前回覆' : '建議本週內決定';
  const timingNote = `${timingBase}${options?.campaign ? ' 如果今次接得準，會直接補 campaign 熱度。' : ' 時機拖太久，對方很可能轉投別團。'} `;
  const decisionHint = castNames.length
    ? `${featured} 現在是對方最想見到的名單焦點，但仍要先看本週體力與日程壓力。`
    : '這封邀約應該先看 format fit，再看你是否願意為曝光換取排程壓力。';

  return {
    networkLabel,
    offerSummary,
    offerBullets: uniqueStrings(profile.bullets),
    editorialAsk,
    audienceHook,
    timingNote: timingNote.trim(),
    riskNote,
    deadlineLabel,
    decisionHint,
  };
}

function resolveInviteMemberNames(gameState, memberIds = []) {
  const memberMap = new Map(listMembers(gameState).map((member) => [String(member.id), member]));
  return uniqueStrings(
    normalizeIds(memberIds).map((memberId) => memberMap.get(String(memberId))?.profile?.name_ja || String(memberId))
  );
}

function pickVariantIndex(seed = '', length = 1) {
  const safeLength = Math.max(1, Math.round(num(length, 1)));
  let hash = 0;
  const source = String(seed || '');
  for (let index = 0; index < source.length; index += 1) {
    hash = (hash * 31 + source.charCodeAt(index)) % 2147483647;
  }
  return Math.abs(hash) % safeLength;
}

function chooseWeightedValue(values = [], weightGetter = (value) => value?.weight, context = {}) {
  const items = (Array.isArray(values) ? values : [])
    .map((value) => ({ value, weight: Math.max(0, num(weightGetter(value), 0)) }))
    .filter((item) => item.weight > 0);
  if (items.length === 0) return null;

  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  const rng = context?.rng;
  const roll = rng && typeof rng.next === 'function' ? rng.next() : Math.random();
  let threshold = roll * totalWeight;
  for (const item of items) {
    threshold -= item.weight;
    if (threshold <= 0) return item.value;
  }
  return items[items.length - 1]?.value ?? null;
}

function pickOwnedContentCast(gameState, size = 3) {
  return listMembers(gameState)
    .filter((member) => member?.profile?.status === 'active')
    .filter((member) => num(member?.status?.injuryDays, 0) <= 0)
    .sort((left, right) => {
      const leftScore =
        num(left?.attributes?.sns_skill, 10) * 0.45 +
        num(left?.attributes?.talk, 10) * 0.25 +
        num(left?.market?.mediaHeat, 0) * 0.18 +
        num(left?.status?.morale, 80) * 0.08;
      const rightScore =
        num(right?.attributes?.sns_skill, 10) * 0.45 +
        num(right?.attributes?.talk, 10) * 0.25 +
        num(right?.market?.mediaHeat, 0) * 0.18 +
        num(right?.status?.morale, 80) * 0.08;
      return rightScore - leftScore;
    })
    .slice(0, Math.max(1, Math.round(num(size, 3))))
    .map((member) => member.id);
}

function findSingleCampaign(gameState, campaignId) {
  const target = String(campaignId || '').trim();
  if (!target) return null;
  const campaigns = Array.isArray(gameState?.schedules?.singleCampaigns) ? gameState.schedules.singleCampaigns : [];
  return campaigns.find((campaign) => String(campaign?.projectId || campaign?.id || '').trim() === target) || null;
}

function syncSingleProjectCampaignConfig(gameState, campaign = {}) {
  const targetId = String(campaign?.projectId || '').trim();
  if (!targetId) return;

  const currentProject = gameState?.singles?.currentProject;
  const queuedProjects = Array.isArray(gameState?.singles?.queuedProjects) ? gameState.singles.queuedProjects : [];
  const projects = [
    currentProject?.id === targetId ? currentProject : null,
    ...queuedProjects.filter((project) => String(project?.id || '').trim() === targetId),
  ].filter(Boolean);

  projects.forEach((project) => {
    project.promoIntensity = clamp(num(campaign.promoIntensity, project.promoIntensity, 55), 0, 100);
    project.handshakeIntensity = clamp(num(campaign.handshakeIntensity, project.handshakeIntensity, 48), 0, 100);

    if (!project.lineup || typeof project.lineup !== 'object') project.lineup = {};
    project.lineup.senbatsuIds = [...normalizeIds(campaign.lineupMemberIds)];
    project.lineup.frontIds = [...normalizeIds(campaign.frontIds)];
    project.lineup.centerId = String(campaign.centerId || '').trim();
    project.handshakePlan = createHandshakePlan(project.handshakePlan, {
      handshakeIntensity: project.handshakeIntensity,
      configured: Boolean(project.handshakePlan?.configured),
    });
  });
}

function reseedCampaignSupport(gameState, campaign = {}, context = {}) {
  normalizeCampaignRecord(gameState, campaign);
  const removed = clearCampaignSupportEntries(gameState, campaign);
  const support = buildCampaignSupportPayload(gameState, campaign);

  support.events.forEach((entry) => {
    enqueueStoryScheduleEvent(gameState, entry, entry.id);
    campaign.generatedEventIds.push(entry.id);
  });

  support.invites.forEach((entry) => {
    enqueueStoryScheduleEvent(gameState, entry, entry.id);
    recordInviteLedger(gameState, entry.id, entry);
    campaign.generatedInviteIds.push(entry.id);
  });

  campaign.supportSeeded = true;

  return {
    campaign,
    removedCount: removed.removedCount,
    removedEventCount: removed.removedEventCount,
    removedInviteCount: removed.removedInviteCount,
    eventCount: support.events.length,
    inviteCount: support.invites.length,
    context,
  };
}

function clearCampaignSupportEntries(gameState, campaign = {}) {
  const targetIds = new Set(uniqueStrings([
    ...(campaign.generatedEventIds || []),
    ...(campaign.generatedInviteIds || []),
  ]));

  if (targetIds.size === 0) {
    campaign.generatedEventIds = [];
    campaign.generatedInviteIds = [];
    campaign.supportSeeded = false;
    return {
      removedCount: 0,
      removedEventCount: 0,
      removedInviteCount: 0,
    };
  }

  const beforeInbox = Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox.length : 0;
  const beforeCalendar = Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar.length : 0;
  const beforeGenerated = Array.isArray(gameState?.schedules?.generatedStoryEvents) ? gameState.schedules.generatedStoryEvents.length : 0;
  const beforeLedger = Array.isArray(gameState?.schedules?.inviteLedger) ? gameState.schedules.inviteLedger.length : 0;

  gameState.schedules.inbox = (Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox : [])
    .filter((entry) => !targetIds.has(String(entry?.id || '').trim()));
  gameState.schedules.calendar = (Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [])
    .filter((entry) => !targetIds.has(String(entry?.id || '').trim()));
  gameState.schedules.generatedStoryEvents = (Array.isArray(gameState?.schedules?.generatedStoryEvents) ? gameState.schedules.generatedStoryEvents : [])
    .filter((entry) => !targetIds.has(String(entry?.id || '').trim()));
  gameState.schedules.inviteLedger = (Array.isArray(gameState?.schedules?.inviteLedger) ? gameState.schedules.inviteLedger : [])
    .filter((entry) => !targetIds.has(String(entry?.id || '').trim()));

  const removedInbox = beforeInbox - gameState.schedules.inbox.length;
  const removedCalendar = beforeCalendar - gameState.schedules.calendar.length;
  const removedGenerated = beforeGenerated - gameState.schedules.generatedStoryEvents.length;
  const removedLedger = beforeLedger - gameState.schedules.inviteLedger.length;

  campaign.generatedEventIds = [];
  campaign.generatedInviteIds = [];
  campaign.supportSeeded = false;

  return {
    removedCount: removedInbox + removedCalendar,
    removedEventCount: removedGenerated,
    removedInviteCount: removedLedger,
  };
}

function normalizeCampaignRecord(gameState, campaign = {}) {
  const currentTick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  const supportWeeks = Math.max(12, Math.round(num(gameState?.singles?.cadence?.campaignSupportWeeks, 12)));

  if (!('campaignStartTick' in campaign)) campaign.campaignStartTick = currentTick;
  if (!('campaignStartDate' in campaign)) campaign.campaignStartDate = String(gameState?.meta?.date || '');
  if (!('campaignEndsAtTick' in campaign)) {
    campaign.campaignEndsAtTick = num(campaign.campaignStartTick, currentTick) + supportWeeks - 1;
  }
  if (!Array.isArray(campaign.lineupMemberIds)) campaign.lineupMemberIds = [];
  if (!Array.isArray(campaign.frontIds)) campaign.frontIds = [];
  if (!Array.isArray(campaign.generatedEventIds)) campaign.generatedEventIds = [];
  if (!Array.isArray(campaign.generatedInviteIds)) campaign.generatedInviteIds = [];
  if (!Array.isArray(campaign.ownedPromoJobIds)) campaign.ownedPromoJobIds = [];
  if (!('supportSeeded' in campaign)) campaign.supportSeeded = false;
  if (!('status' in campaign)) campaign.status = 'active';
}

function enqueueStoryScheduleEvent(gameState, entry, ledgerKey = '') {
  ensureScheduleState(gameState);
  gameState.schedules.inbox.push(entry);
  if (ledgerKey) {
    gameState.schedules.generatedStoryEvents.push({
      id: String(ledgerKey),
      tick: Math.max(0, Math.round(num(gameState?.meta?.tick, 0))),
      date: String(gameState?.meta?.date || ''),
    });
    trimHistory(gameState.schedules.generatedStoryEvents, STORY_EVENT_HISTORY_LIMIT);
  }
}

function recordInviteLedger(gameState, inviteId, entry = {}) {
  gameState.schedules.inviteLedger.push({
    id: String(inviteId),
    tick: Math.max(0, Math.round(num(gameState?.meta?.tick, 0))),
    date: String(gameState?.meta?.date || ''),
    source: String(entry.source || ''),
    subtype: String(entry.subtype || ''),
    title: String(entry.title || ''),
  });
  trimHistory(gameState.schedules.inviteLedger, STORY_EVENT_HISTORY_LIMIT);
}

function hasScheduleReference(gameState, eventId) {
  const target = String(eventId || '').trim();
  if (!target) return false;

  const inbox = Array.isArray(gameState?.schedules?.inbox) ? gameState.schedules.inbox : [];
  const calendar = Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [];

  if (calendar.some((entry) => String(entry?.id || '') === target)) return true;

  return inbox.some((entry) => {
    if (String(entry?.id || '') === target) return true;
    if (entry?.payload && !Array.isArray(entry.payload)) {
      return String(entry.payload.id || '') === target;
    }
    if (Array.isArray(entry?.payload)) {
      return entry.payload.some((child) => String(child?.id || '') === target);
    }
    return false;
  });
}

function hasInviteReference(gameState, inviteId) {
  const ledger = Array.isArray(gameState?.schedules?.inviteLedger) ? gameState.schedules.inviteLedger : [];
  return ledger.some((entry) => String(entry?.id || '') === String(inviteId || '').trim());
}

function getPhaseStats(logEntry, phase) {
  const reports = Array.isArray(logEntry?.phaseReports) ? logEntry.phaseReports : [];
  return reports.find((report) => report?.phase === phase)?.stats ?? {};
}

function resolveRunState(runState, payload = {}) {
  runState.resolved = true;
  runState.locked = true;
  runState.outcome = payload.outcome || 'completed';
  runState.endingKey = payload.endingKey || '';
  runState.message = String(payload.message || '').trim();
  runState.resolvedAtTick = Math.max(0, Math.round(num(payload.tick, 0)));
  runState.resolvedAtDate = String(payload.date || '').trim();
}

function clean(value) {
  return String(value ?? '').trim();
}

function normalizeDifficulty(value) {
  const normalized = String(value || 'hardcore').trim().toLowerCase();
  return normalized === 'casual' ? 'casual' : 'hardcore';
}

function countRookieCandidates(gameState) {
  return listMembers(gameState).filter((member) => isRookieCandidate(member)).length;
}

function isRookieCandidate(member) {
  const generationSort = num(member?.profile?.generationSort, 99);
  const fame = num(member?.market?.fame, 0);
  const popularity = num(member?.attributes?.popularity, 10);
  return generationSort >= 17 || (fame <= 18 && popularity <= 12);
}

function rollChance(context, probability) {
  const rng = context?.rng;
  const safeProbability = clamp(probability, 0, 1);
  if (rng && typeof rng.chance === 'function') {
    return rng.chance(safeProbability);
  }
  return Math.random() < safeProbability;
}

function sumFanSegments(gameState) {
  const segments = gameState?.fanbase?.segments || {};
  return Object.values(segments).reduce((sum, segment) => sum + num(segment?.size, 0), 0);
}

function gameStateTickPlaceholder(window) {
  return window?.endTick ?? null;
}

function trimHistory(list, limit) {
  if (!Array.isArray(list)) return;
  if (list.length > limit) {
    list.splice(0, list.length - limit);
  }
}

function clonePlain(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function normalizeIds(values = []) {
  return uniqueStrings(Array.isArray(values) ? values : [values]);
}

function uniqueStrings(values = []) {
  return [...new Set((Array.isArray(values) ? values : []).map((value) => String(value ?? '').trim()).filter(Boolean))];
}

function firstNonEmpty(...values) {
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (text) return text;
  }
  return '';
}

function addDaysToDateKey(dateKey, days = 0) {
  const safeDate = normalizeDateKey(dateKey);
  if (!safeDate) return '';
  const [year, month, day] = safeDate.split('-').map((value) => Number(value));
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + Math.round(num(days, 0)));
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

function normalizeDateKey(value) {
  const source = String(value || '').trim();
  if (!source) return '';
  const match = source.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(source);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

function average(values = []) {
  const valid = values.filter((value) => Number.isFinite(Number(value)));
  if (valid.length === 0) return 0;
  return valid.reduce((sum, value) => sum + Number(value), 0) / valid.length;
}

function num(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value)));
}

export default {
  STORY_MODE_ENGINE_VERSION,
  STORY_MODE_WEEKLY_THEATER_TARGET,
  STORY_MODE_EXPECTATION_WINDOW_WEEKS,
  STORY_MODE_MAIN_WEEKS,
  STORY_MODE_CASUAL_WEEKS,
  STORY_MODE_SINGLE_CAMPAIGN_WEEKS,
  OWNED_CONTENT_SOURCE,
  EXTERNAL_INVITE_SOURCE,
  runStoryModeSetup,
  finalizeStoryModeRunState,
  queueOwnedYoutubeEpisode,
  queueOwnedTikTokDrop,
  queueOwnedContentJob,
  updateSingleCampaignPlan,
  queueCampaignPromoContent,
  ensureStoryModeState,
};
