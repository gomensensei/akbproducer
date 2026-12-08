/**
 * AKB48 Manager / AKB Producer
 * resolver/scheduleResolver.js
 *
 * 職責：
 * 1. 將外部 schedule / inbox payload 正規化為 shared calendar entry
 * 2. 將 schedule 名單對接中央 member database
 * 3. 重建 schedules.upcomingLives / pendingJobs 與 member queues
 * 4. 輸出 blocked / unmatched / conflict summary，供 liveEngine / UI / inbox 使用
 *
 * 注意：
 * - 本檔是純 resolver，不碰 DOM
 * - 本檔不結算 live / job 業務結果，只處理排程與匹配
 * - 本檔不另開 fake schedule state，一律寫回 GameState.schedules
 */

import { getMember, listMembers } from '../state/gameState.js';
import { normalizeNameKey, normalizeTextCommon } from '../data/memberSchema.js';

export const SCHEDULE_RESOLVER_VERSION = '0.1.0';
export const DEFAULT_SCHEDULE_LOOKAHEAD_DAYS = 42;
export const DEFAULT_SCHEDULE_TIMEZONE = '+09:00';

export const SCHEDULE_KIND = Object.freeze({
  live: 'live',
  job: 'job',
  misc: 'misc',
});

export const SCHEDULE_SUBTYPE = Object.freeze({
  theater: 'theater',
  concert: 'concert',
  fanEvent: 'fanEvent',
  handshake: 'handshake',
  festival: 'festival',
  tv: 'tv',
  radio: 'radio',
  magazine: 'magazine',
  stream: 'stream',
  shortVideo: 'shortVideo',
  interview: 'interview',
  photo: 'photo',
  brand: 'brand',
  generic: 'generic',
});

export const SCHEDULE_STATUS = Object.freeze({
  draft: 'draft',
  scheduled: 'scheduled',
  completed: 'completed',
  cancelled: 'cancelled',
});

export const SCHEDULE_RESOLUTION_STATUS = Object.freeze({
  ready: 'ready',
  partial: 'partial',
  unmatched: 'unmatched',
  blocked: 'blocked',
  conflicted: 'conflicted',
  cancelled: 'cancelled',
  completed: 'completed',
});

const LIVE_HINTS = [
  '公演',
  '劇場',
  '剧场',
  'stage',
  'theater',
  'theatre',
  'concert',
  'live',
  'ライブ',
  'festival',
  'fes',
  '出演',
  'show',
];

const JOB_HINTS = [
  'tv',
  'radio',
  'magazine',
  'interview',
  'stream',
  'streaming',
  '配信',
  '生配信',
  'youtube',
  'tiktok',
  'tik tok',
  'shorts',
  'reels',
  'showroom',
  'podcast',
  'cm',
  'commercial',
  'photo',
  '撮影',
  '取材',
  'drama',
  'movie',
  'brand',
  'ambassador',
  'model',
  'web',
];

const LIVE_SUBTYPE_HINTS = Object.freeze({
  [SCHEDULE_SUBTYPE.theater]: ['公演', '劇場', '剧场', 'theater', 'theatre', 'stage'],
  [SCHEDULE_SUBTYPE.concert]: ['concert', 'live', 'ライブ', 'tour', 'hall', 'arena', 'budokan', 'zepp'],
  [SCHEDULE_SUBTYPE.festival]: ['festival', 'fes', 'summer sonic', 'rock in japan'],
  [SCHEDULE_SUBTYPE.handshake]: ['握手', 'お話し会', 'talk event', 'meet & greet', 'meetandgreet'],
  [SCHEDULE_SUBTYPE.fanEvent]: ['fan meeting', 'fan event', 'ファンミ', 'ファンイベント'],
});

const JOB_SUBTYPE_HINTS = Object.freeze({
  [SCHEDULE_SUBTYPE.tv]: ['tv', 'テレビ', '番組'],
  [SCHEDULE_SUBTYPE.radio]: ['radio', 'ラジオ'],
  [SCHEDULE_SUBTYPE.magazine]: ['magazine', '雑誌', 'グラビア'],
  [SCHEDULE_SUBTYPE.stream]: ['stream', 'streaming', '配信', 'showroom', 'youtube'],
  [SCHEDULE_SUBTYPE.shortVideo]: ['tiktok', 'tik tok', 'shorts', 'reels', 'short video'],
  [SCHEDULE_SUBTYPE.interview]: ['interview', '取材', 'インタビュー'],
  [SCHEDULE_SUBTYPE.photo]: ['photo', '撮影', '写真'],
  [SCHEDULE_SUBTYPE.brand]: ['brand', 'ambassador', 'campaign', 'cm', 'commercial', 'model'],
});

/**
 * schedule phase 主入口。
 * 供 tickEngine.handlers.schedule 直接調用。
 */
export function runScheduleResolutionPhase(gameState, context = {}, report = {}) {
  if (!ensureScheduleState(gameState)) {
    if (!Array.isArray(report.warnings)) report.warnings = [];
    if (!report.stats || typeof report.stats !== 'object') report.stats = {};
    report.warnings.push('Schedule resolver skipped: invalid gameState.');
    report.stats = {
      ...report.stats,
      ingestedCount: 0,
      calendarCount: 0,
      liveCount: 0,
      jobCount: 0,
      matchedAssignments: 0,
      blockedAssignments: 0,
      unmatchedNames: 0,
      conflictedAssignments: 0,
    };
    return createEmptySchedulePhaseResult();
  }

  const referenceDate = normalizeDateKey(
    context?.referenceDate ??
      gameState?.meta?.date ??
      new Date().toISOString().slice(0, 10)
  );

  const ingested = ingestScheduleInbox(gameState, { referenceDate });
  const summary = rebuildScheduleIndexes(gameState, {
    referenceDate,
    lookaheadDays: normalizeLookaheadDays(context?.lookaheadDays),
  });

  gameState.schedules.lastResolution = {
    version: SCHEDULE_RESOLVER_VERSION,
    resolvedAt: new Date().toISOString(),
    referenceDate,
    ...summary,
  };

  report.stats = {
    ...(report.stats || {}),
    ingestedCount: ingested.length,
    calendarCount: summary.calendarCount,
    liveCount: summary.liveCount,
    jobCount: summary.jobCount,
    matchedAssignments: summary.matchedAssignmentCount,
    blockedAssignments: summary.blockedAssignmentCount,
    unmatchedNames: summary.unmatchedNameCount,
    conflictedAssignments: summary.conflictAssignmentCount,
  };

  if (summary.unmatchedNameCount > 0) {
    report.warnings = [...(report.warnings || []), `Schedule has ${summary.unmatchedNameCount} unmatched member names.`];
  }
  if (summary.blockedAssignmentCount > 0) {
    report.warnings = [...(report.warnings || []), `Schedule has ${summary.blockedAssignmentCount} blocked member assignments.`];
  }
  if (summary.conflictAssignmentCount > 0) {
    report.warnings = [...(report.warnings || []), `Schedule has ${summary.conflictAssignmentCount} same-day member conflicts.`];
  }

  return {
    ingested,
    summary,
    upcomingLives: gameState.schedules.upcomingLives,
    pendingJobs: gameState.schedules.pendingJobs,
  };
}

export function ensureScheduleState(gameState) {
  if (!gameState || typeof gameState !== 'object') return null;
  if (!gameState.schedules) gameState.schedules = {};

  if (!Array.isArray(gameState.schedules.inbox)) gameState.schedules.inbox = [];
  if (!Array.isArray(gameState.schedules.calendar)) gameState.schedules.calendar = [];
  if (!Array.isArray(gameState.schedules.pendingJobs)) gameState.schedules.pendingJobs = [];
  if (!Array.isArray(gameState.schedules.upcomingLives)) gameState.schedules.upcomingLives = [];
  if (!Array.isArray(gameState.schedules.singleCampaigns)) gameState.schedules.singleCampaigns = [];
  if (!Array.isArray(gameState.schedules.goodsProjects)) gameState.schedules.goodsProjects = [];
  if (!Array.isArray(gameState.schedules.staffTasks)) gameState.schedules.staffTasks = [];
  if (!Array.isArray(gameState.schedules.inviteLedger)) gameState.schedules.inviteLedger = [];
  if (!Array.isArray(gameState.schedules.generatedStoryEvents)) gameState.schedules.generatedStoryEvents = [];

  return gameState.schedules;
}

/**
 * 將 inbox 中的 raw schedule payload 匯入 calendar。
 * 支援：
 * - 直接 event object
 * - event array
 * - { type: 'scheduleImport', payload: [...] }
 */
export function ingestScheduleInbox(gameState, options = {}) {
  if (!ensureScheduleState(gameState)) return [];

  const ingested = [];
  const remaining = [];

  gameState.schedules.inbox.forEach((item) => {
    const events = extractScheduleEventsFromInboxItem(item, options);

    if (events.length === 0) {
      remaining.push(item);
      return;
    }

    events.forEach((event) => {
      ingested.push(upsertScheduleEntry(gameState, event, options));
    });
  });

  gameState.schedules.inbox = remaining;
  return ingested;
}

export function extractScheduleEventsFromInboxItem(item, options = {}) {
  if (item == null) return [];

  if (Array.isArray(item)) {
    return item.map((entry) => buildScheduleEntry(entry, options)).filter(Boolean);
  }

  if (item && typeof item === 'object') {
    if (Array.isArray(item.payload)) {
      return item.payload.map((entry) => buildScheduleEntry({
        ...entry,
        source: item.source ?? entry.source ?? 'inbox',
      }, options)).filter(Boolean);
    }

    if (item.payload && typeof item.payload === 'object' && isScheduleLike(item.payload)) {
      return [buildScheduleEntry({
        ...item.payload,
        source: item.source ?? item.payload.source ?? 'inbox',
      }, options)];
    }

    if (isScheduleLike(item)) {
      return [buildScheduleEntry(item, options)];
    }
  }

  return [];
}

export function importExternalSchedules(gameState, schedules = [], options = {}) {
  if (!ensureScheduleState(gameState)) return [];
  const imported = [];

  coerceArray(schedules).forEach((raw) => {
    const entry = buildScheduleEntry(raw, options);
    if (!entry) return;
    imported.push(upsertScheduleEntry(gameState, entry, options));
  });

  return imported;
}

/**
 * 專門吸收 scraper / prototype 產物：
 * { id, date, title, members }
 */
export function importScrapedLiveSchedules(gameState, schedules = [], options = {}) {
  return importExternalSchedules(
    gameState,
    coerceArray(schedules).map((item) => ({
      ...item,
      kind: SCHEDULE_KIND.live,
      subtype: item.subtype ?? SCHEDULE_SUBTYPE.theater,
      source: item.source ?? 'akbBlog',
      memberNames: item.memberNames ?? item.members,
    })),
    options
  );
}

export function upsertScheduleEntry(gameState, rawEntry, options = {}) {
  if (!ensureScheduleState(gameState)) return null;

  const entry = buildScheduleEntry(rawEntry, options);
  const existingIndex = gameState.schedules.calendar.findIndex((item) => item.id === entry.id);

  if (existingIndex >= 0) {
    gameState.schedules.calendar[existingIndex] = entry;
  } else {
    gameState.schedules.calendar.push(entry);
  }

  return entry;
}

export function rebuildScheduleIndexes(gameState, options = {}) {
  if (!ensureScheduleState(gameState)) {
    return createEmptyScheduleSummary();
  }

  const referenceDate = normalizeDateKey(
    options.referenceDate ??
      gameState?.meta?.date ??
      new Date().toISOString().slice(0, 10)
  );
  const lookaheadDays = normalizeLookaheadDays(options.lookaheadDays);
  const windowEnd = addDaysToDateKey(referenceDate, lookaheadDays);
  const lookup = buildScheduleMemberLookup(gameState);

  let unmatchedNameCount = 0;
  let matchedAssignmentCount = 0;
  let blockedAssignmentCount = 0;

  const calendar = gameState.schedules.calendar
    .map((raw) => resolveScheduleEntry(gameState, raw, { referenceDate, lookup }))
    .sort(compareScheduleEntries);

  calendar.forEach((entry) => {
    unmatchedNameCount += entry.unmatchedNames.length;
    matchedAssignmentCount += entry.memberIds.length;
    blockedAssignmentCount += entry.blockedMemberIds.length;
  });

  gameState.schedules.calendar = calendar;
  gameState.schedules.upcomingLives = calendar.filter((entry) =>
    isEntryInWindow(entry, referenceDate, windowEnd) && entry.kind === SCHEDULE_KIND.live && isEntryActive(entry)
  );
  gameState.schedules.pendingJobs = calendar.filter((entry) =>
    isEntryInWindow(entry, referenceDate, windowEnd) && entry.kind === SCHEDULE_KIND.job && isEntryActive(entry)
  );

  const queueSummary = rebuildMemberScheduleQueues(gameState, calendar, {
    referenceDate,
    lookaheadDays,
  });

  return {
    calendarCount: calendar.length,
    liveCount: gameState.schedules.upcomingLives.length,
    jobCount: gameState.schedules.pendingJobs.length,
    matchedAssignmentCount,
    blockedAssignmentCount,
    unmatchedNameCount,
    conflictAssignmentCount: queueSummary.conflictAssignmentCount,
  };
}

export function resolveScheduleEntry(gameState, rawEntry = {}, options = {}) {
  const entry = buildScheduleEntry(rawEntry, options);
  const memberMatch = matchScheduleMembers(gameState, {
    memberIds: entry.requestedMemberIds,
    memberNames: entry.memberNames,
    lookup: options.lookup,
  });

  entry.memberIds = [...memberMatch.memberIds];
  entry.availableMemberIds = [...memberMatch.availableMemberIds];
  entry.blockedMemberIds = [...memberMatch.blockedMemberIds];
  entry.unmatchedNames = [...memberMatch.unmatchedNames];
  entry.castSize = Math.max(entry.castSize, entry.memberNames.length, entry.memberIds.length);
  entry.resolutionStatus = deriveResolutionStatus(entry);

  return entry;
}

export function buildScheduleEntry(raw = {}, options = {}) {
  if (raw && raw.schemaVersion === SCHEDULE_RESOLVER_VERSION) {
    return cloneValue(raw);
  }

  const referenceDate = normalizeDateKey(options.referenceDate);
  const title = firstNonEmpty(raw.title, raw.performance, raw['公演名'], raw.name, 'Untitled Schedule');
  const inferredKind = inferScheduleKind(raw);
  const kind = normalizeScheduleKind(raw.kind ?? raw.type ?? raw.category ?? inferredKind);
  const subtype = normalizeScheduleSubtype(raw.subtype ?? raw.channel ?? raw.format ?? inferScheduleSubtype(kind, raw, title), kind);
  const dateParts = resolveScheduleDateParts(raw, referenceDate);
  const memberNames = normalizeMemberNameList(raw.memberNames ?? raw.members ?? raw.cast ?? raw.lineup ?? raw.memberList);
  const requestedMemberIds = normalizeIdArray(raw.memberIds ?? raw.ids ?? raw.castIds ?? raw.member_refs);
  const castSize = Math.max(
    Math.round(num(raw.castSize, 0)),
    memberNames.length,
    requestedMemberIds.length
  );

  return {
    schemaVersion: SCHEDULE_RESOLVER_VERSION,
    id: String(raw.id || createScheduleId(kind, dateParts.dateKey, title)),
    externalRef: firstNonEmpty(raw.externalRef, raw.refId, raw.id, ''),
    source: firstNonEmpty(raw.source, raw.sourceType, 'manual'),
    kind,
    subtype,
    status: normalizeScheduleStatus(raw.status),
    resolutionStatus: SCHEDULE_RESOLUTION_STATUS.ready,
    title,
    venue: firstNonEmpty(raw.venue, raw.location, ''),
    dateLabel: firstNonEmpty(raw.dateLabel, raw.date, raw.displayDate, ''),
    dateKey: dateParts.dateKey,
    startsAt: dateParts.startsAt,
    endsAt: firstNonEmpty(raw.endsAt, raw.endAt, ''),
    memberNames,
    requestedMemberIds,
    memberIds: [],
    availableMemberIds: [],
    blockedMemberIds: [],
    conflictedMemberIds: [],
    unmatchedNames: [],
    castSize,
    scale: deriveScheduleScale(raw, kind, subtype, castSize, title),
    ticketPush: deriveTicketPush(raw, kind, subtype, castSize),
    visibility: deriveVisibility(raw, kind, subtype, castSize),
    workload: deriveWorkload(raw, kind, subtype),
    mediaExposure: deriveMediaExposure(raw, kind, subtype),
    priority: clamp(Math.round(num(raw.priority, 50)), 0, 100),
    notes: normalizeStringArray(raw.notes),
    tags: uniqueStrings([
      kind,
      subtype,
      ...normalizeStringArray(raw.tags),
    ].filter(Boolean)),
    metadata: {
      ...(raw.metadata && typeof raw.metadata === 'object' ? cloneValue(raw.metadata) : {}),
      importedAt: new Date().toISOString(),
      sourceLabel: firstNonEmpty(raw.sourceLabel, ''),
      rawDate: firstNonEmpty(raw.date, ''),
      matchMode: 'name',
    },
  };
}

export function matchScheduleMembers(gameState, payload = {}) {
  const lookup = payload.lookup ?? buildScheduleMemberLookup(gameState);
  const matchedIds = [];
  const unmatchedNames = [];

  normalizeIdArray(payload.memberIds).forEach((id) => {
    if (getMember(gameState, id)) matchedIds.push(String(id));
  });

  normalizeMemberNameList(payload.memberNames).forEach((name) => {
    const match = findBestScheduleMemberMatch(name, lookup);
    if (match) {
      matchedIds.push(match.memberId);
    } else {
      unmatchedNames.push(asCleanString(name));
    }
  });

  const uniqueIds = uniqueStrings(matchedIds);
  const availableMemberIds = [];
  const blockedMemberIds = [];

  uniqueIds.forEach((memberId) => {
    const availability = evaluateMemberScheduleAvailability(getMember(gameState, memberId));
    if (availability.available) {
      availableMemberIds.push(memberId);
    } else {
      blockedMemberIds.push(memberId);
    }
  });

  return {
    memberIds: uniqueIds,
    availableMemberIds,
    blockedMemberIds,
    unmatchedNames: uniqueStrings(unmatchedNames),
  };
}

export function buildScheduleMemberLookup(gameState) {
  const byNameKey = new Map();
  const primaryKeyByMemberId = new Map();
  const aliasKeys = [];

  listMembers(gameState).forEach((member) => {
    const memberId = String(member.id);
    const names = uniqueStrings([
      member?.profile?.name_ja,
      member?.profile?.name_en,
      member?.profile?.name_kana,
      member?.profile?.name_ko,
      member?.profile?.nickname,
      ...(member?.profile?.aliases ?? []),
      ...(member?.identity?.aliases ?? []),
    ]);

    names.forEach((value, index) => {
      const nameKey = normalizeNameKey(value);
      if (!nameKey) return;
      registerLookupValue(byNameKey, nameKey, memberId);
      aliasKeys.push({ key: nameKey, memberId });
      if (index === 0) primaryKeyByMemberId.set(memberId, nameKey);
    });
  });

  return {
    byNameKey,
    aliasKeys,
    primaryKeyByMemberId,
  };
}

export function findBestScheduleMemberMatch(name, lookup) {
  const key = normalizeNameKey(name);
  if (!key) return null;

  const exactCandidates = lookup.byNameKey.get(key) ?? [];
  if (exactCandidates.length === 1) {
    return { memberId: exactCandidates[0], mode: 'exact' };
  }

  if (exactCandidates.length > 1) {
    const primaryMatch = exactCandidates.find((memberId) => lookup.primaryKeyByMemberId.get(memberId) === key);
    if (primaryMatch) return { memberId: primaryMatch, mode: 'primary' };
  }

  if (key.length < 4) return null;

  const looseCandidates = uniqueStrings(
    lookup.aliasKeys
      .filter((item) => item.key.includes(key) || key.includes(item.key))
      .map((item) => item.memberId)
  );

  if (looseCandidates.length === 1) {
    return { memberId: looseCandidates[0], mode: 'loose' };
  }

  return null;
}

export function evaluateMemberScheduleAvailability(member) {
  if (!member) {
    return { available: false, reasons: ['missing'] };
  }

  const reasons = [];

  if (num(member?.status?.injuryDays, 0) > 0) reasons.push('injured');
  if (member?.status?.availabilityLock === true) reasons.push('locked');
  if (member?.profile?.status && member.profile.status !== 'active') reasons.push('inactive');

  return {
    available: reasons.length === 0,
    reasons,
  };
}

export function rebuildMemberScheduleQueues(gameState, calendar = [], options = {}) {
  const referenceDate = normalizeDateKey(options.referenceDate ?? gameState?.meta?.date);
  const lookaheadDays = normalizeLookaheadDays(options.lookaheadDays);
  const windowEnd = addDaysToDateKey(referenceDate, lookaheadDays);

  listMembers(gameState).forEach((member) => {
    ensureMemberQueues(member);
    member.queues.scheduledJobs = member.queues.scheduledJobs.filter((item) => item?.source !== 'scheduleResolver');
    member.queues.pendingEvents = member.queues.pendingEvents.filter((item) => item?.source !== 'scheduleResolver');
  });

  const assignmentsByMemberDay = new Map();

  calendar.forEach((entry) => {
    entry.conflictedMemberIds = [];

    if (!isEntryActive(entry) || !isEntryInWindow(entry, referenceDate, windowEnd)) return;

    entry.memberIds.forEach((memberId) => {
      const member = getMember(gameState, memberId);
      if (!member) return;

      ensureMemberQueues(member);

      const availability = evaluateMemberScheduleAvailability(member);
      const queueItem = createMemberQueueItem(entry, availability);

      member.queues.pendingEvents.push(queueItem);
      if (entry.kind === SCHEDULE_KIND.job) {
        member.queues.scheduledJobs.push(queueItem);
      }

      const dayKey = `${memberId}|${entry.dateKey || 'unknown'}`;
      if (!assignmentsByMemberDay.has(dayKey)) assignmentsByMemberDay.set(dayKey, []);
      assignmentsByMemberDay.get(dayKey).push(entry);
    });
  });

  let conflictAssignmentCount = 0;

  assignmentsByMemberDay.forEach((entries, compositeKey) => {
    if (entries.length <= 1) return;
    // The weekly calendar reserves a full recovery day as two complementary blocks.
    if (entries.length === 2 && entries.every(entry => entry.subtype === 'recoveryblock' &&
      entry.metadata?.fullDay === true) &&
      entries.some(entry => entry.metadata.calendarSlot === 'am') &&
      entries.some(entry => entry.metadata.calendarSlot === 'pm')) return;

    const [memberId] = compositeKey.split('|');
    conflictAssignmentCount += entries.length;

    entries.forEach((entry) => {
      entry.conflictedMemberIds = uniqueStrings([...entry.conflictedMemberIds, memberId]);
      entry.resolutionStatus = deriveResolutionStatus(entry);
    });
  });

  return { conflictAssignmentCount };
}

export function createMemberQueueItem(entry, availability = { available: true, reasons: [] }) {
  return {
    id: `sched_${entry.id}`,
    source: 'scheduleResolver',
    eventId: entry.id,
    kind: entry.kind,
    subtype: entry.subtype,
    title: entry.title,
    dateKey: entry.dateKey,
    startsAt: entry.startsAt,
    workload: entry.workload,
    visibility: entry.visibility,
    scale: entry.scale,
    blocked: !availability.available,
    blockedReasons: [...(availability.reasons || [])],
  };
}

export function deriveResolutionStatus(entry = {}) {
  if (entry.status === SCHEDULE_STATUS.cancelled) return SCHEDULE_RESOLUTION_STATUS.cancelled;
  if (entry.status === SCHEDULE_STATUS.completed) return SCHEDULE_RESOLUTION_STATUS.completed;
  if ((entry.conflictedMemberIds || []).length > 0) return SCHEDULE_RESOLUTION_STATUS.conflicted;
  if ((entry.memberIds || []).length === 0 && (entry.unmatchedNames || []).length > 0) return SCHEDULE_RESOLUTION_STATUS.unmatched;
  if ((entry.blockedMemberIds || []).length > 0 && (entry.availableMemberIds || []).length === 0) return SCHEDULE_RESOLUTION_STATUS.blocked;
  if ((entry.unmatchedNames || []).length > 0 || (entry.blockedMemberIds || []).length > 0) return SCHEDULE_RESOLUTION_STATUS.partial;
  return SCHEDULE_RESOLUTION_STATUS.ready;
}

export function normalizeScheduleKind(value) {
  const normalized = normalizeTextCommon(asCleanString(value)).toLowerCase();
  if (!normalized) return SCHEDULE_KIND.misc;
  if (['live', 'stage', 'theater', 'theatre', 'concert'].includes(normalized)) return SCHEDULE_KIND.live;
  if (['job', 'media', 'appearance', 'work'].includes(normalized)) return SCHEDULE_KIND.job;
  if (containsAny(normalized, ['公演', '劇場', '剧场', 'live', 'ライブ', 'concert', 'festival', '出演'])) {
    return SCHEDULE_KIND.live;
  }
  if (containsAny(normalized, ['tv', 'テレビ', 'radio', 'ラジオ', '配信', '取材', 'interview', 'magazine', 'cm', 'brand'])) {
    return SCHEDULE_KIND.job;
  }
  return SCHEDULE_KIND.misc;
}

export function normalizeScheduleSubtype(value, kind = SCHEDULE_KIND.misc) {
  const normalized = normalizeTextCommon(asCleanString(value)).toLowerCase();
  if (!normalized) {
    return kind === SCHEDULE_KIND.live || kind === SCHEDULE_KIND.job
      ? SCHEDULE_SUBTYPE.generic
      : '';
  }

  const directMatch = Object.values(SCHEDULE_SUBTYPE).find(
    (subtype) => normalizeTextCommon(asCleanString(subtype)).toLowerCase() === normalized
  );
  if (directMatch) return directMatch;

  if (kind === SCHEDULE_KIND.live) {
    for (const [subtype, keywords] of Object.entries(LIVE_SUBTYPE_HINTS)) {
      if (containsAny(normalized, keywords)) return subtype;
    }
  }

  if (kind === SCHEDULE_KIND.job) {
    for (const [subtype, keywords] of Object.entries(JOB_SUBTYPE_HINTS)) {
      if (containsAny(normalized, keywords)) return subtype;
    }
  }

  return normalized;
}

export function normalizeScheduleStatus(value) {
  const normalized = asCleanString(value).toLowerCase();
  if (!normalized) return SCHEDULE_STATUS.scheduled;
  if (['cancelled', 'canceled', '中止'].includes(normalized)) return SCHEDULE_STATUS.cancelled;
  if (['completed', 'done', 'finished', 'ended'].includes(normalized)) return SCHEDULE_STATUS.completed;
  if (['draft', 'idea'].includes(normalized)) return SCHEDULE_STATUS.draft;
  return SCHEDULE_STATUS.scheduled;
}

export function resolveScheduleDateParts(raw = {}, referenceDate = '') {
  const explicitDateKey = normalizeDateKey(raw.dateKey ?? raw.day ?? raw.startsAt ?? raw.startAt);
  const idDateKey = deriveDateKeyFromId(raw.id);
  const referenceKey = normalizeDateKey(referenceDate);
  const rawDate = firstNonEmpty(raw.date, raw.dateLabel, raw.displayDate, '');
  const localized = parseLocalizedDateLabel(rawDate, referenceKey);
  const dateKey = explicitDateKey || idDateKey || localized.dateKey || referenceKey || '';
  const timeLabel = firstNonEmpty(raw.time, raw.startTime, localized.timeLabel, '');
  const startsAt = dateKey && timeLabel
    ? `${dateKey}T${normalizeTimeLabel(timeLabel)}:00${DEFAULT_SCHEDULE_TIMEZONE}`
    : firstNonEmpty(raw.startsAt, raw.startAt, '');

  return {
    dateKey,
    timeLabel,
    startsAt,
  };
}

export function parseLocalizedDateLabel(value, referenceDate = '') {
  const label = asCleanString(value);
  if (!label) return { dateKey: '', timeLabel: '' };

  const match = label.match(/(\d{1,2})月(\d{1,2})日(?:(?:\([^)]+\))|(?:（[^）]+）))?\s*(\d{1,2}:\d{2})?/);
  if (!match) return { dateKey: '', timeLabel: '' };

  const referenceYear = Number((referenceDate || '').slice(0, 4)) || new Date().getFullYear();
  const month = pad2(match[1]);
  const day = pad2(match[2]);
  let year = referenceYear;

  if (referenceDate) {
    const candidate = `${referenceYear}-${month}-${day}`;
    if (candidate < referenceDate && Number(month) < Number(referenceDate.slice(5, 7)) - 6) {
      year += 1;
    }
  }

  return {
    dateKey: `${year}-${month}-${day}`,
    timeLabel: normalizeTimeLabel(match[3] || ''),
  };
}

export function deriveDateKeyFromId(value) {
  const raw = asCleanString(value);
  const match = raw.match(/^(\d{4})(\d{2})(\d{2})_/);
  if (!match) return '';
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function inferScheduleKind(raw = {}) {
  const text = collectScheduleText(raw);
  if (containsAny(text, LIVE_HINTS)) return SCHEDULE_KIND.live;
  if (containsAny(text, JOB_HINTS)) return SCHEDULE_KIND.job;
  return SCHEDULE_KIND.misc;
}

export function inferScheduleSubtype(kind, raw = {}, title = '') {
  const text = normalizeTextCommon(`${title} ${firstNonEmpty(raw.subtype, raw.category, raw.channel, raw.date, '')}`).toLowerCase();

  if (kind === SCHEDULE_KIND.live) {
    for (const [subtype, keywords] of Object.entries(LIVE_SUBTYPE_HINTS)) {
      if (containsAny(text, keywords)) return subtype;
    }
    return SCHEDULE_SUBTYPE.generic;
  }

  if (kind === SCHEDULE_KIND.job) {
    for (const [subtype, keywords] of Object.entries(JOB_SUBTYPE_HINTS)) {
      if (containsAny(text, keywords)) return subtype;
    }
    return SCHEDULE_SUBTYPE.generic;
  }

  return '';
}

export function deriveScheduleScale(raw, kind, subtype, castSize, title = '') {
  if (kind !== SCHEDULE_KIND.live) return 1;
  if (raw.scale != null) return round2(clamp(num(raw.scale), 1, 12));

  let base = 3;
  if (subtype === SCHEDULE_SUBTYPE.theater) base = 3.2;
  if (subtype === SCHEDULE_SUBTYPE.fanEvent) base = 4.2;
  if (subtype === SCHEDULE_SUBTYPE.handshake) base = 4.8;
  if (subtype === SCHEDULE_SUBTYPE.concert) base = 6.2;
  if (subtype === SCHEDULE_SUBTYPE.festival) base = 7;

  const normalizedTitle = normalizeTextCommon(title).toLowerCase();
  if (containsAny(normalizedTitle, ['arena', 'budokan', 'hall', 'zepp'])) base += 1.5;

  return round2(clamp(base + castSize * 0.12, 1, 12));
}

export function deriveTicketPush(raw, kind, subtype, castSize) {
  if (kind !== SCHEDULE_KIND.live) return 0;
  if (raw.ticketPush != null) return round2(clamp(num(raw.ticketPush), 0, 100));

  let base = 32;
  if (subtype === SCHEDULE_SUBTYPE.theater) base = 42;
  if (subtype === SCHEDULE_SUBTYPE.fanEvent) base = 48;
  if (subtype === SCHEDULE_SUBTYPE.handshake) base = 72;
  if (subtype === SCHEDULE_SUBTYPE.concert) base = 58;
  if (subtype === SCHEDULE_SUBTYPE.festival) base = 64;

  return round2(clamp(base + castSize * 1.3, 0, 100));
}

export function deriveVisibility(raw, kind, subtype, castSize) {
  if (kind !== SCHEDULE_KIND.job) return 0;
  if (raw.visibility != null) return round2(clamp(num(raw.visibility), 0, 100));

  let base = 38;
  if (subtype === SCHEDULE_SUBTYPE.tv) base = 82;
  if (subtype === SCHEDULE_SUBTYPE.radio) base = 48;
  if (subtype === SCHEDULE_SUBTYPE.magazine) base = 44;
  if (subtype === SCHEDULE_SUBTYPE.stream) base = 58;
  if (subtype === SCHEDULE_SUBTYPE.shortVideo) base = 66;
  if (subtype === SCHEDULE_SUBTYPE.interview) base = 34;
  if (subtype === SCHEDULE_SUBTYPE.photo) base = 36;
  if (subtype === SCHEDULE_SUBTYPE.brand) base = 68;

  return round2(clamp(base + castSize * 1.1, 0, 100));
}

export function deriveWorkload(raw, kind, subtype) {
  if (raw.workload != null) return round2(clamp(num(raw.workload), 0, 12));

  if (kind === SCHEDULE_KIND.live) {
    if (subtype === SCHEDULE_SUBTYPE.theater) return 3;
    if (subtype === SCHEDULE_SUBTYPE.handshake) return 3.8;
    if (subtype === SCHEDULE_SUBTYPE.concert || subtype === SCHEDULE_SUBTYPE.festival) return 4.5;
    return 3.4;
  }

  if (kind === SCHEDULE_KIND.job) {
    if (subtype === SCHEDULE_SUBTYPE.tv || subtype === SCHEDULE_SUBTYPE.brand) return 2.6;
    if (subtype === SCHEDULE_SUBTYPE.stream) return 1.8;
    if (subtype === SCHEDULE_SUBTYPE.shortVideo) return 1.1;
    return 2;
  }

  return 1;
}

export function deriveMediaExposure(raw, kind, subtype) {
  if (raw.mediaExposure != null) return round2(clamp(num(raw.mediaExposure), 0, 10));

  if (kind === SCHEDULE_KIND.job) {
    if (subtype === SCHEDULE_SUBTYPE.tv || subtype === SCHEDULE_SUBTYPE.brand) return 2.4;
    if (subtype === SCHEDULE_SUBTYPE.stream) return 1.8;
    if (subtype === SCHEDULE_SUBTYPE.shortVideo) return 2.7;
    if (subtype === SCHEDULE_SUBTYPE.radio) return 1.2;
    return 1;
  }

  if (kind === SCHEDULE_KIND.live) {
    if (subtype === SCHEDULE_SUBTYPE.concert || subtype === SCHEDULE_SUBTYPE.festival) return 1.2;
    return 0.8;
  }

  return 0;
}

export function isEntryActive(entry = {}) {
  return entry.status !== SCHEDULE_STATUS.cancelled && entry.status !== SCHEDULE_STATUS.completed;
}

export function isEntryInWindow(entry = {}, startDate = '', endDate = '') {
  if (!entry.dateKey) return false;
  if (!startDate || !endDate) return true;
  return entry.dateKey >= startDate && entry.dateKey <= endDate;
}

function compareScheduleEntries(a, b) {
  return String(a.dateKey || '').localeCompare(String(b.dateKey || '')) ||
    String(a.startsAt || '').localeCompare(String(b.startsAt || '')) ||
    String(a.title || '').localeCompare(String(b.title || ''));
}

function createEmptyScheduleSummary() {
  return {
    calendarCount: 0,
    liveCount: 0,
    jobCount: 0,
    matchedAssignmentCount: 0,
    blockedAssignmentCount: 0,
    unmatchedNameCount: 0,
    conflictAssignmentCount: 0,
  };
}

function createEmptySchedulePhaseResult() {
  return {
    ingested: [],
    summary: createEmptyScheduleSummary(),
    upcomingLives: [],
    pendingJobs: [],
  };
}

function ensureMemberQueues(member) {
  if (!member.queues) member.queues = {};
  if (!Array.isArray(member.queues.scheduledJobs)) member.queues.scheduledJobs = [];
  if (!Array.isArray(member.queues.scheduledTraining)) member.queues.scheduledTraining = [];
  if (!Array.isArray(member.queues.pendingEvents)) member.queues.pendingEvents = [];
  return member.queues;
}

function createScheduleId(kind, dateKey, title) {
  const safeDate = normalizeDateKey(dateKey).replace(/-/g, '') || 'undated';
  const titleKey = normalizeNameKey(title).slice(0, 24) || 'event';
  return `${safeDate}_${kind}_${titleKey}`;
}

function isScheduleLike(value) {
  if (!value || typeof value !== 'object') return false;
  if (String(value.kind || '').trim().toLowerCase() === 'report') return false;
  if (String(value.kind || '').trim().toLowerCase() === 'crisis') return false;
  if (value.metadata && typeof value.metadata === 'object' && value.metadata.readOnly === true) return false;
  if (value.metadata && typeof value.metadata === 'object' && value.metadata.inboxOnly === true) return false;
  return Boolean(
    value.id ||
      value.title ||
      value.performance ||
      value['公演名'] ||
      value.date ||
      value.startsAt ||
      value.members ||
      value.memberNames
  );
}

function collectScheduleText(raw = {}) {
  return normalizeTextCommon(
    [
      raw.kind,
      raw.type,
      raw.category,
      raw.subtype,
      raw.channel,
      raw.title,
      raw.performance,
      raw['公演名'],
      raw.name,
    ]
      .filter(Boolean)
      .join(' ')
  ).toLowerCase();
}

function normalizeDateKey(value) {
  const raw = asCleanString(value);
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (/^\d{8}$/.test(raw)) return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) return raw.slice(0, 10);
  return '';
}

function normalizeLookaheadDays(value) {
  const days = Math.round(num(value, DEFAULT_SCHEDULE_LOOKAHEAD_DAYS));
  return clamp(days, 7, 180);
}

function addDaysToDateKey(dateKey, days) {
  if (!dateKey) return '';
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Math.round(num(days, 0)));
  return date.toISOString().slice(0, 10);
}

function normalizeTimeLabel(value) {
  const raw = asCleanString(value);
  const match = raw.match(/(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return `${pad2(match[1])}:${match[2]}`;
}

function normalizeMemberNameList(value) {
  return normalizeStringArray(splitListLike(value));
}

function normalizeIdArray(value) {
  return normalizeStringArray(splitListLike(value));
}

function splitListLike(value) {
  if (Array.isArray(value)) return value;
  const raw = asCleanString(value);
  if (!raw) return [];
  return raw.split(/\r?\n|,|，|、|\/|／|\|/);
}

function coerceArray(value) {
  if (Array.isArray(value)) return value;
  if (value == null) return [];
  return [value];
}

function registerLookupValue(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  const bucket = map.get(key);
  if (!bucket.includes(value)) bucket.push(value);
}

function containsAny(source, keywords = []) {
  if (!source) return false;
  return keywords.some((keyword) => source.includes(normalizeTextCommon(keyword).toLowerCase()));
}

function cloneValue(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

function uniqueStrings(values = []) {
  return [...new Set(normalizeStringArray(values))];
}

function normalizeStringArray(values = []) {
  return coerceArray(values)
    .map((value) => asCleanString(value))
    .filter(Boolean);
}

function firstNonEmpty(...values) {
  return values.map((value) => asCleanString(value)).find(Boolean) ?? '';
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function asCleanString(value) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value)));
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

export default {
  SCHEDULE_RESOLVER_VERSION,
  DEFAULT_SCHEDULE_LOOKAHEAD_DAYS,
  DEFAULT_SCHEDULE_TIMEZONE,
  SCHEDULE_KIND,
  SCHEDULE_SUBTYPE,
  SCHEDULE_STATUS,
  SCHEDULE_RESOLUTION_STATUS,
  runScheduleResolutionPhase,
  ensureScheduleState,
  ingestScheduleInbox,
  extractScheduleEventsFromInboxItem,
  importExternalSchedules,
  importScrapedLiveSchedules,
  upsertScheduleEntry,
  rebuildScheduleIndexes,
  resolveScheduleEntry,
  buildScheduleEntry,
  matchScheduleMembers,
  buildScheduleMemberLookup,
  findBestScheduleMemberMatch,
  evaluateMemberScheduleAvailability,
  rebuildMemberScheduleQueues,
  createMemberQueueItem,
  deriveResolutionStatus,
  normalizeScheduleKind,
  normalizeScheduleSubtype,
  normalizeScheduleStatus,
  resolveScheduleDateParts,
  parseLocalizedDateLabel,
  deriveDateKeyFromId,
  inferScheduleKind,
  inferScheduleSubtype,
  deriveScheduleScale,
  deriveTicketPush,
  deriveVisibility,
  deriveWorkload,
  deriveMediaExposure,
  isEntryActive,
  isEntryInWindow,
};

