/**
 * AKB48 Manager / AKB Producer
 * engine/messageDeskEngine.js
 *
 * Event-driven report pool for:
 * - 媒體桌
 * - SNS 觀測
 * - 粉絲來信
 */

import { getMember } from '../state/gameState.js';
import { applyFanEventImpact } from './fanbaseEngine.js';

export const MESSAGE_DESK_ENGINE_VERSION = '0.1.0';
export const MESSAGE_DESK_HISTORY_LIMIT = 180;
export const MESSAGE_DESK_INBOX_LIMIT = 18;

export function ensureMessageDeskState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureMessageDeskState() requires a valid gameState.');
  }

  if (!gameState.records) gameState.records = {};
  if (!Array.isArray(gameState.records.intelMessages)) gameState.records.intelMessages = [];
  if (!Array.isArray(gameState.records.trendReports)) gameState.records.trendReports = [];

  if (!gameState.schedules) gameState.schedules = {};
  if (!Array.isArray(gameState.schedules.inbox)) gameState.schedules.inbox = [];

  return gameState.records.intelMessages;
}

export function runMessageDeskPass(gameState, context = {}, report = {}) {
  ensureMessageDeskState(gameState);

  const tick = Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
  const dateKey = clean(gameState?.meta?.date);
  const jobs = coerceArray(gameState?.records?.jobHistory).filter((entry) => num(entry?.tick, -1) === tick);
  const lives = coerceArray(gameState?.records?.liveHistory).filter((entry) => num(entry?.tick, -1) === tick);
  const incidents = coerceArray(gameState?.records?.liveIncidents).filter((entry) => num(entry?.tick, -1) === tick);
  const queuedIds = [];
  const delta = createDeskDelta();

  const mediaCandidate = buildMediaDeskCandidate(gameState, jobs, lives, incidents, tick, dateKey);
  const snsCandidate = buildSnsWatchCandidate(gameState, jobs, lives, incidents, tick, dateKey);
  const fanLetterCandidate = buildFanLetterCandidate(gameState, jobs, lives, incidents, tick, dateKey);
  const memberGratitudeCandidates = buildMemberGratitudeCandidates(gameState, jobs, lives, tick, dateKey);

  [mediaCandidate, snsCandidate, fanLetterCandidate, ...memberGratitudeCandidates].forEach((candidate) => {
    if (!candidate) return;
    const queued = publishDeskMessage(gameState, candidate);
    if (!queued) return;
    queuedIds.push(candidate.id);
    mergeDeskDelta(delta, queued.delta);
  });

  trimDeskInbox(gameState);

  report.stats = {
    ...(report.stats || {}),
    intelMessagesQueued: queuedIds.length,
    mediaDeskQueued: queuedIds.filter((id) => id.includes('_media_')).length,
    snsWatchQueued: queuedIds.filter((id) => id.includes('_sns_')).length,
    fanLettersQueued: queuedIds.filter((id) => id.includes('_fan_')).length,
    memberThanksQueued: queuedIds.filter((id) => id.includes('_member_thanks_')).length,
  };

  return {
    queuedIds,
    queuedCount: queuedIds.length,
    delta,
  };
}

export function publishDeskMessage(gameState, message = {}) {
  ensureMessageDeskState(gameState);
  const id = clean(message.id);
  if (!id) return null;
  if (hasDeskReference(gameState, id)) return null;

  const impact = message.impact && typeof message.impact === 'object' ? message.impact : {};
  const applied = applyDeskImpact(gameState, impact);
  const impactLabels = buildImpactLabels(impact, applied.memberNames);
  const recommendedMembers = uniqueStrings([
    ...(Array.isArray(message.recommendedMembers) ? message.recommendedMembers : []),
    ...applied.memberNames,
  ]);
  const sourceTags = normalizeStringList(message.sourceTags);
  const sourceTagPrimary = clean(message.sourceTagPrimary || sourceTags[0]);

  const entry = {
    id,
    kind: 'report',
    subtype: clean(message.subtype) || clean(message.channel) || 'report',
    source: clean(message.source) || 'desk',
    title: clean(message.title) || '營運訊息',
    dateKey: clean(message.dateKey || gameState?.meta?.date),
    notes: normalizeStringList(Array.isArray(message.notes) ? message.notes : []),
    metadata: {
      readOnly: true,
      channelType: 'desk',
      reportType: clean(message.channel) || clean(message.subtype) || 'report',
      channelLabel: resolveChannelLabel(message.channel || message.subtype),
      sourceLabel: clean(message.sourceLabel) || 'Desk',
      sourceTags,
      sourceTagPrimary,
      sentiment: clean(message.sentiment) || 'mixed',
      sourceEventId: clean(message.sourceEventId),
      sourceEventType: clean(message.sourceEventType),
      sourceEventTitle: clean(message.sourceEventTitle),
      currentTrendKey: clean(gameState?.trends?.style?.currentKey),
      currentTrendLabel: clean(gameState?.trends?.style?.currentLabel),
      forecastTrendKey: clean(gameState?.trends?.style?.forecastKey),
      forecastTrendLabel: clean(gameState?.trends?.style?.forecastLabel),
      confidence: round2(num(message.confidence, gameState?.trends?.style?.confidence, 0)),
      recommendedMembers,
      recommendedQuadrants: normalizeStringList(message.recommendedQuadrants),
      impactLabels,
      impactSummary: clonePlainObject(applied.summary),
    },
  };

  gameState.schedules.inbox.push(entry);
  gameState.records.intelMessages.push({
    id,
    tick: Math.max(0, Math.round(num(gameState?.meta?.tick, 0))),
    dateKey: entry.dateKey,
    channel: clean(message.channel) || clean(message.subtype) || 'report',
    channelLabel: resolveChannelLabel(message.channel || message.subtype),
    title: entry.title,
    source: entry.source,
    sourceLabel: entry.metadata.sourceLabel,
    sourceTags,
    sourceTagPrimary,
    subtype: entry.subtype,
    sourceEventId: entry.metadata.sourceEventId,
    sourceEventType: entry.metadata.sourceEventType,
    sourceEventTitle: entry.metadata.sourceEventTitle,
    sentiment: entry.metadata.sentiment,
    notes: [...entry.notes],
    recommendedMembers,
    impactLabels,
    impactSummary: clonePlainObject(applied.summary),
  });

  trimHistory(gameState.records.intelMessages, MESSAGE_DESK_HISTORY_LIMIT);

  return {
    id,
    delta: applied.delta,
    impactLabels,
  };
}

function buildMediaDeskCandidate(gameState, jobs, lives, incidents, tick, dateKey) {
  const candidates = [];
  jobs.forEach((entry) => {
    const subtype = clean(entry?.subtype).toLowerCase();
    if (!['tv', 'brand', 'radio', 'magazine'].includes(subtype) && num(entry?.inviteScore, 0) < 72) return;

    const quality = num(entry?.quality, 0);
    const futureInviteLift = num(entry?.futureInviteLift, 0);
    const positive = entry?.status !== 'cancelled' && (quality >= 82 || futureInviteLift >= 2 || clean(entry?.afterglowTier) === 'carry-over buzz');
    const negative = entry?.status === 'cancelled' || quality <= 55 || clean(entry?.afterglowTier) === 'awkward fade';
    if (!positive && !negative && quality < 70) return;

    const source = resolveScheduleSource(gameState, entry?.eventId);
    const memberNames = resolveEntryMemberNames(gameState, source?.memberIds);
    const formatLabel = clean(entry?.formatLabel || entry?.subtype || '外來工作');
    const sentiment = positive ? 'positive' : negative ? 'negative' : 'mixed';
    const flavor = buildMediaJobDeskFlavor(entry, sentiment, memberNames, formatLabel);
    const strength = clamp(Math.abs(quality - 68) * 0.05 + Math.abs(futureInviteLift) * 0.45 + num(entry?.inviteScore, 0) * 0.01, 0.8, 2.6);
    candidates.push({
      score: round2(strength + Math.max(0, num(entry?.inviteScore, 0) - 60) * 0.04),
      id: `desk_media_${tick}_${clean(entry?.eventId || entry?.title || 'job')}`,
      channel: 'media',
      subtype: 'media',
      source: 'desk:media',
      sourceLabel: '媒體桌',
      sourceEventId: clean(entry?.eventId),
      sourceEventType: 'job',
      sourceEventTitle: clean(entry?.title),
      sourceTags: flavor.sourceTags,
      dateKey,
      sentiment,
      confidence: 64 + strength * 10,
      title: flavor.title,
      notes: normalizeStringList([
        ...flavor.notes,
        clean(entry?.executionHeadline),
        clean(entry?.afterglowHeadline),
        memberNames.length ? `被點名成員：${memberNames.slice(0, 3).join(' / ')}` : '',
      ]),
      recommendedMembers: memberNames,
      impact: buildMediaImpact(sentiment, strength, source?.memberIds || [], {
        trust: sentiment === 'positive' ? 0.35 : sentiment === 'negative' ? -0.35 : 0,
        saturation: sentiment === 'negative' ? 0.8 : 0,
      }),
    });
  });

  lives.forEach((entry) => {
    const liveIncidents = incidents.filter((incident) => clean(incident?.eventId) === clean(entry?.eventId));
    const severity = resolveTopSeverity(liveIncidents);
    const positive =
      num(entry?.quality, 0) >= 88 ||
      liveIncidents.some((incident) => containsAny(clean(incident?.outcome), ['legendary', 'miracle', 'awakened', 'viral']));
    const negative =
      severity === 'major' ||
      liveIncidents.some((incident) => containsAny(clean(incident?.outcome), ['panic_stop', 'dead_air', 'collapse'])) ||
      num(entry?.quality, 0) <= 54;
    if (!positive && !negative && num(entry?.incidentCount, 0) === 0 && num(entry?.quality, 0) < 82) return;

    const source = resolveScheduleSource(gameState, entry?.eventId);
    const memberNames = resolveEntryMemberNames(gameState, source?.memberIds);
    const keyIncident = liveIncidents[0];
    const sentiment = positive ? 'positive' : negative ? 'negative' : 'mixed';
    const flavor = buildMediaLiveDeskFlavor(entry, sentiment, liveIncidents, memberNames);
    const strength = clamp(Math.abs(num(entry?.quality, 0) - 70) * 0.06 + num(entry?.incidentCount, 0) * 0.34, 0.8, 2.8);
    candidates.push({
      score: round2(strength + num(entry?.attendance, 0) * 0.0008),
      id: `desk_media_${tick}_${clean(entry?.eventId || entry?.title || 'live')}`,
      channel: 'media',
      subtype: 'media',
      source: 'desk:media',
      sourceLabel: '媒體桌',
      sourceEventId: clean(entry?.eventId),
      sourceEventType: 'live',
      sourceEventTitle: clean(entry?.title),
      sourceTags: flavor.sourceTags,
      dateKey,
      sentiment,
      confidence: 62 + strength * 10,
      title: flavor.title,
      notes: normalizeStringList([
        ...flavor.notes,
        clean(keyIncident?.message),
        memberNames.length ? `被提及成員：${memberNames.slice(0, 3).join(' / ')}` : '',
      ]),
      recommendedMembers: memberNames,
      impact: buildMediaImpact(sentiment, strength, source?.memberIds || [], {
        trust: sentiment === 'positive' ? 0.5 : sentiment === 'negative' ? -0.6 : 0,
        goodwill: sentiment === 'positive' ? 0.3 : sentiment === 'negative' ? -0.2 : 0,
      }),
    });
  });

  return pickHighestScore(candidates);
}

function buildSnsWatchCandidate(gameState, jobs, lives, incidents, tick, dateKey) {
  const candidates = [];

  jobs.forEach((entry) => {
    const subtype = clean(entry?.subtype).toLowerCase();
    const quality = num(entry?.quality, 0);
    const styleFit = num(entry?.styleTrendFit, 0);
    const positive =
      clean(entry?.resultTag) === 'breakthrough' ||
      subtype === 'shortvideo' ||
      subtype === 'stream' ||
      (quality >= 82 && styleFit >= 74);
    const negative =
      entry?.status === 'cancelled' ||
      clean(entry?.resultTag) === 'awkward' ||
      quality <= 54;
    if (!positive && !negative && quality < 76) return;

    const source = resolveScheduleSource(gameState, entry?.eventId);
    const memberNames = resolveEntryMemberNames(gameState, source?.memberIds);
    const sentiment = positive ? 'positive' : negative ? 'negative' : 'mixed';
    const flavor = buildSnsJobDeskFlavor(entry, sentiment, memberNames);
    const strength = clamp(
      Math.abs(quality - 68) * 0.05 +
      Math.abs(styleFit - 64) * 0.03 +
      (subtype === 'shortvideo' || subtype === 'stream' ? 0.65 : 0),
      0.8,
      2.8
    );
    candidates.push({
      score: round2(strength + num(entry?.futureInviteLift, 0) * 0.2),
      id: `desk_sns_${tick}_${clean(entry?.eventId || entry?.title || 'job')}`,
      channel: 'sns',
      subtype: 'sns',
      source: 'desk:sns',
      sourceLabel: 'SNS 觀測',
      sourceEventId: clean(entry?.eventId),
      sourceEventType: 'job',
      sourceEventTitle: clean(entry?.title),
      sourceTags: flavor.sourceTags,
      dateKey,
      sentiment,
      confidence: 60 + strength * 11,
      title: flavor.title,
      notes: normalizeStringList([
        ...flavor.notes,
        clean(entry?.executionHeadline),
        memberNames.length ? `熱點成員：${memberNames.slice(0, 3).join(' / ')}` : '',
      ]),
      recommendedMembers: memberNames,
      impact: buildSnsImpact(sentiment, strength, source?.memberIds || [], subtype),
    });
  });

  lives.forEach((entry) => {
    const liveIncidents = incidents.filter((incident) => clean(incident?.eventId) === clean(entry?.eventId));
    const positive =
      liveIncidents.some((incident) => containsAny(clean(incident?.outcome), ['viral', 'legendary', 'miracle', 'awakened'])) ||
      num(entry?.quality, 0) >= 86;
    const negative =
      liveIncidents.some((incident) => containsAny(clean(incident?.outcome), ['dead_air', 'panic_stop', 'collapse'])) ||
      resolveTopSeverity(liveIncidents) === 'major';
    if (!positive && !negative && num(entry?.incidentCount, 0) === 0) return;

    const source = resolveScheduleSource(gameState, entry?.eventId);
    const memberNames = resolveEntryMemberNames(gameState, source?.memberIds);
    const keyIncident = liveIncidents[0];
    const sentiment = positive ? 'positive' : negative ? 'negative' : 'mixed';
    const flavor = buildSnsLiveDeskFlavor(entry, sentiment, liveIncidents, memberNames);
    const strength = clamp(num(entry?.incidentCount, 0) * 0.45 + Math.abs(num(entry?.quality, 0) - 70) * 0.04, 0.8, 3.1);
    candidates.push({
      score: round2(strength + num(entry?.attendance, 0) * 0.0006),
      id: `desk_sns_${tick}_${clean(entry?.eventId || entry?.title || 'live')}`,
      channel: 'sns',
      subtype: 'sns',
      source: 'desk:sns',
      sourceLabel: 'SNS 觀測',
      sourceEventId: clean(entry?.eventId),
      sourceEventType: 'live',
      sourceEventTitle: clean(entry?.title),
      sourceTags: flavor.sourceTags,
      dateKey,
      sentiment,
      confidence: 60 + strength * 10,
      title: flavor.title,
      notes: normalizeStringList([
        ...flavor.notes,
        clean(keyIncident?.message),
        memberNames.length ? `被截圖點名：${memberNames.slice(0, 3).join(' / ')}` : '',
      ]),
      recommendedMembers: memberNames,
      impact: buildSnsImpact(sentiment, strength, source?.memberIds || [], 'live'),
    });
  });

  return pickHighestScore(candidates);
}

function buildFanLetterCandidate(gameState, jobs, lives, incidents, tick, dateKey) {
  const weeklyPressure = clonePlainObject(gameState?.fanbase?.lastWeeklyPressure || {});
  const mood = clean(gameState?.fanbase?.mood || 'stable');
  const hottestJob = pickHighestScore(
    jobs.map((entry) => ({
      sourceType: 'job',
      entry,
      score: num(entry?.quality, 0) + Math.abs(num(entry?.futureInviteLift, 0)) * 10,
    }))
  );
  const hottestLive = pickHighestScore(
    lives.map((entry) => ({
      sourceType: 'live',
      entry,
      score: num(entry?.quality, 0) + num(entry?.incidentCount, 0) * 10,
    }))
  );
  const leadSource = pickHighestScore([hottestJob, hottestLive].filter(Boolean));
  const leadEntry = leadSource?.entry || null;
  const leadSchedule = resolveScheduleSource(gameState, leadEntry?.eventId);
  const memberIds = leadSchedule?.memberIds || [];
  const memberNames = resolveEntryMemberNames(gameState, memberIds);
  const negative =
    num(weeklyPressure.trustDamage, 0) >= 14 ||
    num(weeklyPressure.extractionPressure, 0) >= 70 ||
    ['tense', 'cynical'].includes(mood) ||
    num(leadEntry?.quality, 0) <= 55;
  const positive =
    !negative &&
    (
      num(weeklyPressure.trustDamage, 0) <= 8 ||
      ['booming', 'warm'].includes(mood) ||
      num(leadEntry?.quality, 0) >= 82
    );

  if (!positive && !negative && !leadEntry && num(weeklyPressure.trustDamage, 0) < 10) {
    return null;
  }

  const sentiment = positive ? 'positive' : negative ? 'negative' : 'mixed';
  const strength = clamp(
    Math.abs(num(weeklyPressure.trustDamage, 0) - 10) * 0.08 +
    Math.abs(num(weeklyPressure.extractionPressure, 0) - 52) * 0.03 +
    (leadEntry ? Math.abs(num(leadEntry?.quality, 68) - 68) * 0.03 : 0),
    0.8,
    2.6
  );
  const flavor = buildFanLetterFlavor(sentiment, leadSource?.sourceType, leadEntry, weeklyPressure, mood, memberNames);
  const notes = normalizeStringList([
    ...flavor.notes,
    leadEntry ? `被最多提到的是《${clean(leadEntry?.title) || '本週活動'}》的後續感受。` : '',
    memberNames.length
      ? `${sentiment === 'negative' ? '被心疼點名' : sentiment === 'positive' ? '被點名支持' : '討論中心'}：${memberNames.slice(0, 3).join(' / ')}`
      : '',
  ]);

  return {
    id: `desk_fan_${tick}`,
    channel: 'fanLetter',
    subtype: 'fanLetter',
    source: 'desk:fanLetter',
    sourceLabel: '粉絲來信',
    sourceEventId: clean(leadEntry?.eventId),
    sourceEventType: clean(leadSource?.sourceType),
    sourceEventTitle: clean(leadEntry?.title),
    sourceTags: flavor.sourceTags,
    dateKey,
    sentiment,
    confidence: 58 + strength * 12,
    title: flavor.title,
    notes,
    recommendedMembers: memberNames,
    impact: buildFanLetterImpact(sentiment, strength, memberIds, weeklyPressure),
  };
}

function buildMemberGratitudeCandidates(gameState, jobs, lives, tick, dateKey) {
  const candidates = [];

  jobs.forEach((entry) => {
    const quality = num(entry?.quality, 0);
    const futureInviteLift = num(entry?.futureInviteLift, 0);
    if (entry?.status === 'cancelled' || (quality < 86 && futureInviteLift < 2.2)) return;
    const memberIds = resolveLeadMemberIds(gameState, entry, 2);
    memberIds.forEach((memberId, index) => {
      const member = getMember(gameState, memberId);
      if (!isMemberAbleToSendThanks(member)) return;
      const strength = clamp((quality - 72) * 0.06 + Math.max(0, futureInviteLift) * 0.35 - index * 0.18, 0.85, 2.4);
      candidates.push(buildMemberGratitudeMessage({
        gameState,
        member,
        entry,
        tick,
        dateKey,
        sourceKind: 'job',
        reason: 'high-score-job',
        score: quality + futureInviteLift * 12 - index,
        strength,
      }));
    });
  });

  lives.forEach((entry) => {
    const quality = num(entry?.quality, 0);
    if (entry?.status === 'cancelled' || quality < 88) return;
    const memberIds = resolveLeadMemberIds(gameState, entry, 2);
    memberIds.forEach((memberId, index) => {
      const member = getMember(gameState, memberId);
      if (!isMemberAbleToSendThanks(member)) return;
      const strength = clamp((quality - 74) * 0.055 + num(entry?.attendance?.fillRate, 0.72) * 0.6 - index * 0.18, 0.85, 2.5);
      candidates.push(buildMemberGratitudeMessage({
        gameState,
        member,
        entry,
        tick,
        dateKey,
        sourceKind: 'live',
        reason: 'high-score-live',
        score: quality + num(entry?.attendance?.actualAttendance, 0) * 0.002 - index,
        strength,
      }));
    });
  });

  coerceArray(gameState?.members?.allIds).forEach((memberId) => {
    const member = getMember(gameState, memberId);
    if (!isMemberAbleToSendThanks(member)) return;
    const recent = countRecentMemberAppearances(member, tick, 4);
    const morale = num(member?.status?.morale, 80);
    const pressure = num(member?.status?.fanPressure, 0);
    if (recent.total < 4 || morale < 55 || pressure >= 72) return;
    candidates.push(buildMemberGratitudeMessage({
      gameState,
      member,
      entry: recent.latestEntry,
      tick,
      dateKey,
      sourceKind: recent.live >= recent.job ? 'live' : 'job',
      reason: 'trusted-rotation',
      score: 78 + recent.total * 4 + morale * 0.08,
      strength: clamp(0.9 + recent.total * 0.18, 0.9, 2.1),
    }));
  });

  const seen = new Set();
  return candidates
    .filter(Boolean)
    .sort((left, right) => num(right?.score, 0) - num(left?.score, 0))
    .filter((candidate) => {
      const key = clean(candidate?.recommendedMembers?.[0] || candidate?.metadata?.memberId || candidate?.id);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 2);
}

function buildMemberGratitudeMessage({ gameState, member, entry = {}, tick = 0, dateKey = '', sourceKind = 'live', reason = 'thanks', score = 0, strength = 1 } = {}) {
  const memberId = clean(member?.id);
  if (!memberId) return null;
  const memberName = resolveMemberName(member);
  const sourceTitle = clean(entry?.title) || (sourceKind === 'job' ? '外來工作' : '劇場公演');
  const flavor = buildMemberGratitudeFlavor({
    memberName,
    sourceTitle,
    sourceKind,
    reason,
    quality: num(entry?.quality, 0),
  });

  return {
    score: round2(score),
    id: `desk_member_thanks_${tick}_${memberId}_${reason}`,
    channel: 'memberNote',
    subtype: 'memberNote',
    source: 'member:gratitude',
    sourceLabel: '成員訊息',
    sourceEventId: clean(entry?.eventId),
    sourceEventType: sourceKind,
    sourceEventTitle: sourceTitle,
    sourceTags: flavor.sourceTags,
    dateKey,
    sentiment: 'positive',
    confidence: 88,
    title: `成員訊息 / ${memberName} 傳來謝意`,
    notes: flavor.notes,
    recommendedMembers: [memberName],
    impact: buildMemberGratitudeImpact(memberId, strength),
  };
}

function buildMediaJobDeskFlavor(entry = {}, sentiment = 'mixed', memberNames = [], formatLabel = '') {
  const titleSource = clean(entry?.title) || '外來工作';
  const formatKey = resolveDeskFormatKey(entry);
  const label = clean(formatLabel || entry?.formatLabel || entry?.subtype || '外來工作');
  const seed = `${clean(entry?.eventId)}|${formatKey}|${sentiment}|media-job`;
  const bank = {
    tvVariety: {
      positive: [
        '棚內工作人員認為你們有剪輯點，不會被當成純宣傳過場。',
        '製作端記住的是接梗速度與表情反應，綜藝生存感有出來。',
        '收工回報偏熱，覺得這組 cast 有機會成為可再邀約的安全牌。',
      ],
      mixed: [
        '畫面有落到，但目前仍像一次性宣傳，未形成「非叫不可」的印象。',
        '節目端覺得完成度尚可，不過笑點與節奏仍偏靠主持救場。',
        '現場氣氛有起色，但製作端還在觀望這種綜藝 fit 能否複製。',
      ],
      negative: [
        '棚內回饋認為反應偏慢，一剪下去很容易只剩報名字功能。',
        '製作端擔心畫面雖然漂亮，但梗接不起來，綜藝存在感不夠。',
        '今次被記住的不是人氣，而是場子熱不起來的尷尬感。',
      ],
    },
    tvTravel: {
      positive: [
        '地方窗口覺得外景感自然，整條片有讓人想繼續看下去的舒服度。',
        '外景 team 特別提到鏡頭外也穩，旅番節奏沒有因移動而鬆掉。',
        '節目組喜歡這種不硬背台詞的旅行感，認為有回訪價值。',
      ],
      mixed: [
        '整體外景氣氛平穩，但還未到會被節目組主動回想起的程度。',
        '合作方覺得畫面舒服，只是旅途中的即興感仍未完全打開。',
        '地方窗口評價中性，認為這次算穩，但暫時未見到很強的旅番記憶點。',
      ],
      negative: [
        '外景 team 覺得後段疲態太明顯，整條片的舒服感被拖薄了。',
        '地方合作方感到對白太像念稿，旅番最需要的自然感沒有完全立住。',
        '收工評語偏冷，認為一累就掉線，難做成能反覆使用的外景班底。',
      ],
    },
    radio: {
      positive: [
        'side booth 回報 free talk 有聲音記憶點，唔似只來宣傳一句歌名。',
        '電台方認為聊天節奏穩，聽感比預期更像可養成固定來賓。',
        '主持端給的評語偏暖，覺得說話層次與聲線都留得住。',
      ],
      mixed: [
        '收錄過程順利，但仍偏向安全宣傳局，未有特別強的人設鉤子。',
        '電台方覺得整體穩定，只是自由聊天段落還未完全打開。',
        '這次聽感不差，但仍未到讓聽眾想主動回帶重聽的程度。',
      ],
      negative: [
        'side booth 認為 talk 內容太像制式宣傳，聽完記不住人。',
        '電台最怕 dead air，今次被點出的是節奏停頓太多。',
        '對方覺得收錄勉強過關，但要再邀約前會先保留觀望。',
      ],
    },
    magazine: {
      positive: [
        '編輯部評語偏暖，覺得版面感與文字氣質是對得上的。',
        '攝影組特別提到表情切換有做出層次，不只是拍得靚。',
        '這次被記住的是「有紙本存在感」，對雜誌端來說很加分。',
      ],
      mixed: [
        '頁面完成度尚可，但目前仍像一次普通露出，未升到特寫待遇。',
        '編輯部覺得畫面乾淨，只是 mood 切換還不夠明確。',
        '今次照片可用，然而還未到讓編輯下次優先想起的程度。',
      ],
      negative: [
        '編輯端覺得表情管理不夠撐住 editorial，要救版面比較辛苦。',
        '拍攝現場被點出的問題是 consistency 漂，特寫鏡頭容易露餡。',
        '這類失手不會很吵，但雜誌端已明顯把你們從優先名單往後放。',
      ],
    },
    brand: {
      positive: [
        '品牌窗口認為現場很穩，這組 cast 有商務安全感。',
        '合作方看中的不是單次人氣，而是你們真的能把品牌調性穿進去。',
        '商務端回報偏熱，覺得這次有機會從一次性露出走向續談。',
      ],
      mixed: [
        '品牌方覺得表現合格，但仍在衡量是否值得投入第二輪素材。',
        '這次合作算穩，不過還未建立到「就是這組人」的品牌綁定感。',
        '商務端沒有明顯不滿，只是對長線續約仍採取保守觀望。',
      ],
      negative: [
        '合作方顧慮點不是人氣，而是整體品牌感與可控性還未夠穩。',
        '商務端覺得 social cut 對味度不足，投放效率感被打折。',
        '這種工作一旦留下不穩印象，後面整條品牌線都會一起變保守。',
      ],
    },
    sports: {
      positive: [
        '現場合作方很滿意暖場反應，覺得你們有把大型場子的空氣撐起來。',
        '主辦端評語偏熱，認為這批 cast 站出去有隊伍感，不像散兵遊勇。',
        '這次被記住的是集體存在感與互動力，對季節性合作很加分。',
      ],
      mixed: [
        '主辦端覺得整體完成度中上，但隊伍感仍未完全凝成一股氣。',
        '現場互動沒有出事，只是還未到能讓運動場觀眾主動記住的程度。',
        '大型合作撐得住，但還欠一點會被回訪的熱量。',
      ],
      negative: [
        '合作方覺得隊形與應對偏鬆，一忙起來就看得出誰在放空。',
        '大型場面最怕集體存在感不足，今次被點出的正是這一點。',
        '主辦端認為互動段落帶不起場，工商感太重，現場氣氛沒有被炒熱。',
      ],
    },
    generic: {
      positive: [
        `${label} / 製作端反應偏熱，覺得這次不是一次性用完即棄的露出。`,
        `${label} / 收工回饋認為你們留下了可複製的好印象。`,
      ],
      mixed: [
        `${label} / 整體評價中性偏觀望，尚未形成明確的再邀約訊號。`,
        `${label} / 這次算穩，但還差一點點才會被主動記住。`,
      ],
      negative: [
        `${label} / 製作端顧慮上升，認為工作 fit 仍未完全對味。`,
        `${label} / 今次留下的是吃力感，不是自然的合作感。`,
      ],
    },
  };
  const profile = bank[formatKey] || bank.generic;

  return {
    title:
      sentiment === 'positive'
        ? `媒體桌 / 《${titleSource}》被列入 ${label} 再邀約觀察名單`
        : sentiment === 'negative'
          ? `媒體桌 / 《${titleSource}》在 ${label} 端留下顧慮`
          : `媒體桌 / 《${titleSource}》的 ${label} 收工評估`,
    sourceTags: uniqueStrings([
      resolveMediaJobSourceTag(formatKey),
      sentiment === 'positive' ? '再邀約觀察' : sentiment === 'negative' ? '風險備忘' : '觀望評語',
      '收工回報',
    ]),
    notes: [
      pickDeskVariant(seed, profile[sentiment] || profile.mixed, 0),
      memberNames.length && sentiment === 'positive'
        ? '如果想把這條工作線變常駐，下一次最好沿用相近氣質的班底。'
        : memberNames.length && sentiment === 'negative'
          ? '建議把這次當成 lane fit 提醒，而不是單純怪運氣。'
          : '目前仍屬觀察名單，需要下一次再證明這種 format fit。'
    ],
  };
}

function buildMediaLiveDeskFlavor(entry = {}, sentiment = 'mixed', incidents = [], memberNames = []) {
  const titleSource = clean(entry?.title) || '公演';
  const angle = resolveLiveDeskAngle(incidents, sentiment);
  const seed = `${clean(entry?.eventId)}|${angle}|${sentiment}|media-live`;
  const bank = {
    legendary: {
      positive: [
        '舞台端把這場直接列成「會被人轉述」的神回級現場。',
        '製作側記住的不是事故本身，而是你們把事故反轉成名場面的能力。',
        '現場評語認為這次已經超出普通穩定演出，屬於會被拿來當案例的處理。',
      ],
    },
    breakthrough: {
      positive: [
        '工作端特別點名有人在壓力位撐住全場，舞台抗壓被記住了。',
        '這場的記憶點是臨場硬扛成功，公演可信度明顯升了一截。',
        '評語偏熱，認為你們不只完成，還做出了值得再提的瞬間。',
      ],
      mixed: [
        '雖然有波動，但舞台端覺得至少有人有把局面拉回來。',
        '這場不是完美，而是靠現場應變把失分控制在可接受範圍。',
        '外界對這場的結論偏向「有驚無險」，仍在看你們能否穩定複製。',
      ],
    },
    damage: {
      negative: [
        '舞台端的擔心不只是一個失誤，而是整體排練與風險管理是否到位。',
        '這次被記住的是事故本身，後續舞台信任需要慢慢補回。',
        '評語偏冷，認為現場一出事就看得出團隊保險做得不夠厚。',
      ],
      mixed: [
        '外界知道你們有撐完，但事故陰影仍比舞台亮點更先被記住。',
        '這場算是勉強 hold 住，離重新建立穩定印象還差一段路。',
        '現場沒有完全崩，但風險感已經被記下來。',
      ],
    },
    steady: {
      positive: [
        '舞台評語認為今次現場處理能力有記憶點。',
        '整體完成度被視作可穩定複製的水準。',
      ],
      mixed: [
        '整體完成度尚可，但外界仍在觀望是否能穩定複製。',
        '這場算穩，不過還未到會被主動談起的程度。',
      ],
      negative: [
        '現場失誤雖小，但已足夠讓舞台端拉高警戒。',
        '整體氣氛沒有垮掉，只是穩定印象被打了一個折扣。',
      ],
    },
  };
  const profile = bank[angle] || bank.steady;

  return {
    title:
      sentiment === 'positive'
        ? `媒體桌 / 《${titleSource}》舞台評價升溫`
        : sentiment === 'negative'
          ? `媒體桌 / 《${titleSource}》舞台事故被點名`
          : `媒體桌 / 《${titleSource}》舞台評語`,
    sourceTags: uniqueStrings([
      resolveMediaLiveSourceTag(angle),
      sentiment === 'positive' ? '現場升溫' : sentiment === 'negative' ? '事故追蹤' : '舞台複盤',
      '劇場後台線',
    ]),
    notes: [
      pickDeskVariant(seed, profile[sentiment] || profile.mixed || profile.positive || profile.negative, 0),
      memberNames.length && sentiment === 'positive'
        ? '若想把這種舞台評價吃到底，下一場最好維持相近骨幹與救場配置。'
        : memberNames.length && sentiment === 'negative'
          ? '這次會被當成營運與排練配置的提醒，不只是某一個人的失手。'
          : '目前的舞台聲量還在發酵，下一場是否穩住會直接影響後續口碑。'
    ],
  };
}

function buildSnsJobDeskFlavor(entry = {}, sentiment = 'mixed', memberNames = []) {
  const titleSource = clean(entry?.title) || '工作';
  const formatKey = resolveDeskFormatKey(entry);
  const seed = `${clean(entry?.eventId)}|${formatKey}|${sentiment}|sns-job`;
  const bank = {
    tvVariety: {
      positive: [
        '二次剪輯圈開始截吐槽與反應鏡頭，短片擴散速度明顯高過平常。',
        '社群正在把這次棚內對答剪成短 clip，路人留言也開始跟上來。',
        '最吃香的是有來有往的聊天火花，不是單張美照。',
      ],
      mixed: [
        '有討論度，但暫時仍停在粉圈內部，未完全穿出去。',
        '片段有人剪，但主旋律還未形成，偏向零散反應。',
        'SNS 有回聲，只是目前仍像短暫話題而非持續擴散。',
      ],
      negative: [
        '留言開始集中在尷尬停頓與反應偏慢，負面二剪有機會先跑出來。',
        '社群把焦點放在「唔夠綜藝」這件事，對路人第一印象不太利。',
        '今次最容易被截出的不是亮點，而是場面冷掉的片段。',
      ],
    },
    tvTravel: {
      positive: [
        '外景試吃與散步片段被當成療癒 cut，溫和路人緣正在堆起來。',
        '社群喜歡的是自然感，留言多半在說「看起來很舒服」。',
        '這次 travel clip 不是爆炸式熱搜，而是慢慢吸到一批對味觀眾。',
      ],
      mixed: [
        '畫面舒服，但目前仍以既有粉絲互傳為主，尚未大幅出圈。',
        'SNS 對外景氣氛有好感，只是還未出現真正的代表性片段。',
        '這種 format 的優勢是耐看，現在還在慢慢累積。',
      ],
      negative: [
        '社群開始截後段疲態，原本最重要的舒服感被削弱。',
        '留言覺得像照稿介紹景點，缺少真正旅途感。',
        '如果外景 clip 只剩任務感，travel 線會很難養成固定觀眾。',
      ],
    },
    radio: {
      positive: [
        '語錄截圖與短音檔正在轉傳，聽眾對聲音與說話節奏反應唔錯。',
        '社群開始整理金句，這對電台工作是很健康的二次傳播。',
        '雖然不是最大聲，但留言質地偏黏，明顯吸到核心飯。',
      ],
      mixed: [
        '有聽眾討論，但仍偏向節目粉內循環，尚未長出明顯金句。',
        '反應不差，只是暫時未見到會被大量截圖轉發的段落。',
        '電台的熱度曲線本來就慢，現在還在觀察累積。',
      ],
      negative: [
        'SNS 開始拿 dead air 與尷尬停頓開玩笑，對核心飯以外不太友善。',
        '聽眾反應集中在「宣傳味太重」，人設與故事沒有真正留下來。',
        '如果電台工作只剩廣告感，後續 fanTrust 很容易被慢慢磨掉。',
      ],
    },
    magazine: {
      positive: [
        '掃圖、behind 花絮與造型截圖開始流動，審美向討論明顯升溫。',
        '社群對今次的畫面完成度很買單，開始出現「這個人很有質感」的評語。',
        '這種擴散不一定最快，但對女飯與品牌圈辨識度很補。',
      ],
      mixed: [
        '社群有分享圖片，但討論仍偏表面，未形成更深的角色印象。',
        '畫面被讚穩，可是還沒有一張真正成為代表圖。',
        '這次像是安靜地加分，還未變成明顯話題。',
      ],
      negative: [
        '留言開始放大表情管理與狀態落差，圖片越靜態越藏不住問題。',
        '社群對版面完成度有點失望，覺得沒有把應有氣質拍出來。',
        '雜誌線一旦被說「唔襯」，負評雖不吵卻會很傷長線印象。',
      ],
    },
    brand: {
      positive: [
        '品牌 cut 被當成「這次終於有商業感」來轉，反應比純廣告友善。',
        '社群對這波合作的接受度不錯，留言多在講對味與質感。',
        '如果品牌貼合度高，這類內容很容易同時補到現金流與體面感。',
      ],
      mixed: [
        '反應中規中矩，大家知道有合作，但暫時未出現特別強的共鳴點。',
        '品牌內容被看見了，只是仍停在普通工商而非想主動分享的素材。',
        '現在屬於安全曝光，但未到會自帶擴散的程度。',
      ],
      negative: [
        '社群把焦點放在「太硬的工商感」，品牌好感沒有成功轉成團體好感。',
        '如果合作 tone 不對味，留言很快就會變成質疑營運審美。',
        '這類 cut 一旦被覺得失真，品牌方與粉絲兩邊都會掉分。',
      ],
    },
    sports: {
      positive: [
        '球場暖場片段與 cheering cut 正在擴散，路過觀眾反應比預期熱。',
        '現場互動被剪成熱血短片，對新客層很有吸附力。',
        '這種 clip 很適合把平時不追偶像的人也帶進來看一眼。',
      ],
      mixed: [
        '現場畫面有人傳，但討論度仍停在活動當日，尚未延續發酵。',
        '有觀眾覺得氣氛不錯，不過還未有真正破圈的那一下。',
        '社群知道這次合作存在，只是暫時未轉成更長尾的話題。',
      ],
      negative: [
        '互動段落如果帶不起來，SNS 很快就會把它視作冷冰冰工商活動。',
        '留言開始質疑集體存在感不足，覺得畫面裡大家像各做各。',
        '大型活動的失溫感會被放大，尤其在短 clip 上更明顯。',
      ],
    },
    generic: {
      positive: ['社群對這次出鏡反應偏熱，擴散速度高過平常。'],
      mixed: ['社群有討論度，但未形成明確主旋律。'],
      negative: ['留言區開始質疑狀態與安排，需留意後續 fanTrust。'],
    },
  };
  const profile = bank[formatKey] || bank.generic;

  return {
    title:
      sentiment === 'positive'
        ? `SNS 觀測 / 《${titleSource}》片段擴散`
        : sentiment === 'negative'
          ? `SNS 觀測 / 《${titleSource}》留言風向轉差`
          : `SNS 觀測 / 《${titleSource}》社群回聲`,
    sourceTags: uniqueStrings([
      resolveSnsJobSourceTag(formatKey),
      sentiment === 'positive' ? '擴散升溫' : sentiment === 'negative' ? '負評預警' : '風向觀望',
      '社群監測',
    ]),
    notes: [
      pickDeskVariant(seed, profile[sentiment] || profile.mixed, 0),
      memberNames.length && sentiment === 'positive'
        ? '正向片段若能接住，最容易把路人和 SNS 派一起拉進討論。'
        : memberNames.length && sentiment === 'negative'
          ? '負面留言未必即死，但會先傷到最容易轉發的那群人。'
          : '現在仍屬可塑階段，下一波內容很可能決定社群怎樣定義這次露出。'
    ],
  };
}

function buildSnsLiveDeskFlavor(entry = {}, sentiment = 'mixed', incidents = [], memberNames = []) {
  const titleSource = clean(entry?.title) || '公演';
  const angle = resolveLiveDeskAngle(incidents, sentiment);
  const seed = `${clean(entry?.eventId)}|${angle}|${sentiment}|sns-live`;
  const bank = {
    legendary: {
      positive: [
        '現場神回片段正在被當成「今晚劇場發生咩事」瘋傳，已經不只限於粉圈。',
        'SNS 把這場視作會反覆重播的傳說 cut，路人也開始被拉進來。',
        '這種 clip 會直接重寫外界對劇場公演的想像。',
      ],
    },
    breakthrough: {
      positive: [
        '救場、代役或臨場硬扛的片段正在擴散，留言多半在誇「撐得住」。',
        '被傳開的是逆風時刻的處理，不是單純漂亮鏡頭。',
        '這類成長型 clip 很容易吸到新規飯與古參共鳴。',
      ],
      mixed: [
        '片段開始流動，但大家對這場的定性仍在「驚險」與「精彩」之間擺盪。',
        '社群承認有人有救回來，只是仍有一部分人在放大瑕疵。',
        '現場討論升溫了，但要看後續是否有更多正面剪輯壓過疑慮。',
      ],
    },
    damage: {
      negative: [
        '事故片段已被截出來，SNS 派最先受到衝擊，耐性會明顯下降。',
        '這類負面 short 很吃擴散速度，若不補正向片段，風向會先被定型。',
        '社群現在記住的是事故與僵住，不是整場公演的其他亮點。',
      ],
      mixed: [
        '雖然有負面 cut，但仍有人在幫忙補充現場其實有撐住的部分。',
        '討論有點兩極：有人只見事故，有人則覺得整體尚算 hold 到。',
        '這種時候最怕真空，若沒有後續正面素材，風向會慢慢滑冷。',
      ],
    },
    steady: {
      positive: ['正向口碑正在把劇場派之外的路人帶進討論。'],
      mixed: ['雖然未爆紅，但社群已有二次傳播苗頭。'],
      negative: ['負面剪輯正在擴散，SNS 派的耐性會先受到衝擊。'],
    },
  };
  const profile = bank[angle] || bank.steady;

  return {
    title:
      sentiment === 'positive'
        ? `SNS 觀測 / 《${titleSource}》現場 clip 開始擴散`
        : sentiment === 'negative'
          ? `SNS 觀測 / 《${titleSource}》事故片段被截出來`
          : `SNS 觀測 / 《${titleSource}》現場討論升溫`,
    sourceTags: uniqueStrings([
      resolveSnsLiveSourceTag(angle),
      sentiment === 'positive' ? '正向二剪' : sentiment === 'negative' ? '事故截圖圈' : '討論升溫',
      '現場 clip 監測',
    ]),
    notes: [
      pickDeskVariant(seed, profile[sentiment] || profile.mixed || profile.positive || profile.negative, 0),
      memberNames.length && sentiment === 'positive'
        ? '如果想把這場變成長尾口碑，最好盡快補更多正向角度的現場素材。'
        : memberNames.length && sentiment === 'negative'
          ? '這類負面 clip 會先傷 SNS 派與新規飯，後續修復速度很關鍵。'
          : '現場討論正在成形，下一次公演的表現會直接影響大家如何定義這場。'
    ],
  };
}

function buildFanLetterFlavor(sentiment = 'mixed', sourceType = '', leadEntry = null, weeklyPressure = {}, mood = '', memberNames = []) {
  const leadKind = clean(sourceType || '').toLowerCase();
  const formatKey = resolveDeskFormatKey(leadEntry);
  const pressureHigh = num(weeklyPressure.extractionPressure, 0) >= 70;
  const trustDamaged = num(weeklyPressure.trustDamage, 0) >= 14;
  const moodKey = clean(mood).toLowerCase();
  const angle = resolveFanLetterDeskAngle(sentiment, leadKind, pressureHigh, trustDamaged, moodKey);

  const seed = `${clean(leadEntry?.eventId)}|${formatKey}|${sentiment}|${angle}|fan-letter`;
  const bank = {
    afterLive: {
      positive: [
        '暖信多半在說「今晚有被接住」，劇場派的情緒回流很明顯。',
        '不少來信把現場的某個瞬間當成繼續追下去的理由，這種支持感很珍貴。',
        '粉絲不是只在誇演出分數，而是在講這場讓她們重新相信公演的心情。',
      ],
    },
    afterWork: {
      positive: [
        '來信裡反覆提到這次外部曝光讓人感到被看見，團外窗口有成功補到信心。',
        '粉絲感受到這週的安排不是硬塞曝光，而是真的讓成員在對的 lane 發光。',
        '暖信語氣偏向「終於看到這個人被好好使用」，對信任修復很有幫助。',
      ],
    },
    warmth: {
      positive: [
        '來信整體語氣偏暖，粉絲感受到這週的安排有被接住。',
        '支持者不是單純報喜，而是在說營運終於有聽到她們在乎的點。',
        '這種暖流不一定最大聲，但對 veteran 與 kamiOshi 很補。',
      ],
    },
    extraction: {
      negative: [
        '多封來信直接提到「太像榨取」，錢包壓力已經變成情緒問題。',
        '粉絲的不滿不只在花錢，而是在覺得自己和成員都被逼得太緊。',
        '當來信開始出現「想休坑一下」這種語氣，代表 extraction 壓力已經越線。',
      ],
    },
    fairness: {
      negative: [
        '信箱裡開始出現失望與擔心，粉絲對安排公平感與狀態管理有疑問。',
        '被提得最多的不是單一事故，而是「為何總是這樣排」的累積不滿。',
        '這種不滿會慢慢侵蝕信任，唔係靠下一次宣傳就能立刻洗掉。',
      ],
    },
    watching: {
      mixed: [
        '來信內容兩極，有人覺得值得繼續追，有人仍在觀望。',
        '粉絲沒有完全退，但明顯在等你們下一步怎樣回應這週的後續。',
        '這種信號不算壞，只是代表信任還未真正落地。',
      ],
      positive: [
        '本週有一批溫柔支持信進來，但整體仍處於慢慢回暖的階段。',
        '粉絲願意繼續看下去，只是還在等待更穩定的正向累積。',
      ],
      negative: [
        '來信開始帶著保留與疲憊，未到爆炸，但信任已經在鬆動。',
        '雖然不是全面炎上，卻看得出有人正在把推活熱情往下收。',
      ],
    },
  };
  const profile = bank[angle] || bank.watching;

  return {
    title:
      sentiment === 'positive'
        ? angle === 'afterLive'
          ? '粉絲來信 / 劇場暖信回流'
          : angle === 'afterWork'
            ? '粉絲來信 / 外部曝光後的支持來信'
            : '粉絲來信 / 本週暖信摘要'
        : sentiment === 'negative'
          ? angle === 'extraction'
            ? '粉絲來信 / 本週榨取感抱怨'
            : '粉絲來信 / 本週失望與擔心'
          : '粉絲來信 / 本週來信摘要',
    sourceTags: uniqueStrings([
      resolveFanLetterSourceTag(angle),
      sentiment === 'positive' ? '支持回函' : sentiment === 'negative' ? '情緒警報' : '觀望來信',
      leadKind === 'live' ? '劇場派收信' : leadKind === 'job' ? '外部曝光回信' : ['warm', 'booming'].includes(moodKey) ? '核心飯回流' : '粉圈心情',
    ]),
    notes: [
      pickDeskVariant(seed, profile[sentiment] || profile.mixed || profile.positive || profile.negative, 0),
      memberNames.length && sentiment === 'positive'
        ? '這類來信會直接壓低成員的 fanPressure，亦是留住核心飯的重要緩衝。'
        : memberNames.length && sentiment === 'negative'
          ? '若不盡快補回被理解感，這種情緒很容易先傷到 loyalty 與留坑率。'
          : '這批來信的重點不是數量，而是它們正在提示粉絲心情往哪邊移動。'
    ],
  };
}

function buildMemberGratitudeFlavor({ memberName = '', sourceTitle = '', sourceKind = 'live', reason = 'thanks', quality = 0 } = {}) {
  const isJob = clean(sourceKind).toLowerCase() === 'job';
  const seed = `${memberName}|${sourceTitle}|${sourceKind}|${reason}|member-thanks`;
  const banks = {
    'high-score-live': [
      `製作人，今日《${sourceTitle}》我真係覺得自己有做到。多謝你放心畀我企上去。`,
      `剛落台還在喘，但我想先講聲多謝。今次被安排到《${sourceTitle}》，我有感覺到自己被相信。`,
      `今日場內反應好暖。多謝你把我放在需要我嘅位置，我會記住呢一場。`,
    ],
    'high-score-job': [
      `製作人，今次《${sourceTitle}》收工後 staff 有同我講做得好。多謝你幫我揀中呢條 lane。`,
      `外面嘅工作原來可以咁有手感。多謝你畀我去試，我下次想做得再穩一點。`,
      `今日不是單純曝光，而是有被看見。多謝你安排《${sourceTitle}》畀我。`,
    ],
    'trusted-rotation': [
      `最近好多次都被你派上場，我有感覺到你在用我。辛苦你排陣，我會撐住呢份信任。`,
      `多謝你最近一直畀我機會。雖然有啲攰，但我知道自己正在累積真正的經驗。`,
      `我知道每個位置都有人想要，所以更想同你講聲多謝。被持續派上陣，對我好重要。`,
    ],
  };
  const note = pickDeskVariant(seed, banks[reason] || banks['trusted-rotation'], 0);
  const followUp =
    reason === 'trusted-rotation'
      ? '這不是無壓力的感謝，而是「我知道你有在用我」的記憶點。'
      : quality >= 92
        ? '這場高評分會變成成員對製作人的信任記憶。'
        : '正向回饋會讓難關不只留下傷害，也留下完成後的滿足感。';

  return {
    sourceTags: uniqueStrings([
      '成員私訊',
      isJob ? '外務感謝' : '劇場感謝',
      reason === 'trusted-rotation' ? '被信任的輪替' : '高評分後回信',
    ]),
    notes: [note, followUp],
  };
}

function buildMemberGratitudeImpact(memberId, strength = 1) {
  return {
    fanEvent: {
      goodwill: round2(0.08 * strength),
    },
    memberEffects: [{
      memberId,
      status: {
        morale: round2(0.95 * strength),
        confidence: round2(0.65 * strength),
        loyalty: round2(0.5 * strength),
        fanPressure: round2(-0.35 * strength),
      },
    }],
  };
}

function resolveLeadMemberIds(gameState, entry = {}, limit = 2) {
  const source = resolveScheduleSource(gameState, entry?.eventId);
  return uniqueStrings([
    ...(source?.centerId ? [source.centerId] : []),
    ...(source?.frontIds || []),
    ...(source?.memberIds || []),
    ...(source?.availableMemberIds || []),
    ...(entry?.memberIds || []),
  ]).slice(0, Math.max(1, Math.round(num(limit, 2))));
}

function isMemberAbleToSendThanks(member = {}) {
  if (!member) return false;
  if (clean(member?.profile?.status || 'active') !== 'active') return false;
  if (num(member?.status?.injuryDays, 0) > 0) return false;
  if (num(member?.status?.morale, 80) < 48) return false;
  if (num(member?.status?.stamina, 100) < 18) return false;
  return true;
}

function countRecentMemberAppearances(member = {}, tick = 0, windowTicks = 4) {
  const lowerTick = Math.max(0, Math.round(num(tick, 0) - Math.max(1, Math.round(num(windowTicks, 4))) + 1));
  const liveEntries = coerceArray(member?.history?.stageLives).filter((entry) => num(entry?.tick, -1) >= lowerTick);
  const jobEntries = coerceArray(member?.history?.externalJobs).filter((entry) => num(entry?.tick, -1) >= lowerTick);
  const latestEntry = [...liveEntries, ...jobEntries]
    .slice()
    .sort((left, right) => num(right?.tick, 0) - num(left?.tick, 0))[0] || null;

  return {
    live: liveEntries.length,
    job: jobEntries.length,
    total: liveEntries.length + jobEntries.length,
    latestEntry,
  };
}

function resolveMemberName(member = {}) {
  return clean(member?.profile?.nickname || member?.profile?.name_ja || member?.profile?.name || member?.id || '成員');
}

function resolveMediaJobSourceTag(formatKey = '') {
  if (formatKey === 'tvVariety') return '棚內綜藝 desk';
  if (formatKey === 'tvTravel') return '旅番外景組';
  if (formatKey === 'radio') return '主持 side booth';
  if (formatKey === 'magazine') return '編輯部';
  if (formatKey === 'brand') return '商務 casting';
  if (formatKey === 'sports') return '場館合作窗口';
  return '外來工作窗口';
}

function resolveMediaLiveSourceTag(angle = 'steady') {
  if (angle === 'legendary') return '舞監神回 memo';
  if (angle === 'breakthrough') return '救場評語';
  if (angle === 'damage') return '事故複盤';
  return '現場舞監 memo';
}

function resolveSnsJobSourceTag(formatKey = '') {
  if (formatKey === 'tvVariety') return '二剪監測';
  if (formatKey === 'tvTravel') return '旅番截圖圈';
  if (formatKey === 'radio') return '語錄搬運';
  if (formatKey === 'magazine') return '掃圖 / 造型圈';
  if (formatKey === 'brand') return '工商接受度';
  if (formatKey === 'sports') return '場館 clip 圈';
  return '社群監測';
}

function resolveSnsLiveSourceTag(angle = 'steady') {
  if (angle === 'legendary') return '神回轉傳';
  if (angle === 'breakthrough') return '救場 clip';
  if (angle === 'damage') return '事故片擴散';
  return '現場討論串';
}

function resolveFanLetterDeskAngle(sentiment = 'mixed', leadKind = '', pressureHigh = false, trustDamaged = false, moodKey = '') {
  if (sentiment === 'negative' && pressureHigh) return 'extraction';
  if (sentiment === 'negative' && trustDamaged) return 'fairness';
  if (sentiment === 'positive' && leadKind === 'live') return 'afterLive';
  if (sentiment === 'positive' && leadKind === 'job') return 'afterWork';
  if (sentiment === 'positive' && ['warm', 'booming'].includes(moodKey)) return 'warmth';
  return 'watching';
}

function resolveFanLetterSourceTag(angle = 'watching') {
  if (angle === 'afterLive') return '劇場派來信';
  if (angle === 'afterWork') return '曝光後回信';
  if (angle === 'warmth') return '暖信摘要';
  if (angle === 'extraction') return '榨取感抱怨';
  if (angle === 'fairness') return '安排公平感';
  return '觀望回函';
}

function resolveDeskFormatKey(entry = {}) {
  return clean(entry?.formatKey || entry?.metadata?.externalFormat || '').replace(/\s+/g, '');
}

function resolveLiveDeskAngle(incidents = [], sentiment = 'mixed') {
  const outcomes = coerceArray(incidents).map((incident) => clean(incident?.outcome).toLowerCase());
  if (outcomes.some((outcome) => outcome === 'legendary_acappella')) return 'legendary';
  if (outcomes.some((outcome) => ['awakened', 'viral_clip', 'breakout'].includes(outcome))) return 'breakthrough';
  if (outcomes.some((outcome) => ['salvaged', 'held_together', 'played_through'].includes(outcome))) {
    return sentiment === 'negative' ? 'damage' : 'breakthrough';
  }
  if (outcomes.some((outcome) => ['panic_stop', 'dead_air', 'cold_silence', 'collapsed', 'backstage_leak'].includes(outcome))) {
    return 'damage';
  }
  return 'steady';
}

function pickDeskVariant(seed = '', values = [], offset = 0) {
  const list = coerceArray(values).map((value) => clean(value)).filter(Boolean);
  if (list.length === 0) return '';
  const hash = [...clean(seed)].reduce((sum, char, index) => sum + char.charCodeAt(0) * (index + 11), 0);
  return list[(hash + Math.max(0, Math.round(num(offset, 0)))) % list.length];
}

function buildMediaImpact(sentiment, strength, memberIds = [], overrides = {}) {
  const positive = sentiment === 'positive';
  const negative = sentiment === 'negative';
  return {
    fanEvent: {
      trust: round2(num(overrides.trust) + (positive ? 0.25 * strength : negative ? -0.25 * strength : 0)),
      goodwill: round2(num(overrides.goodwill) + (positive ? 0.18 * strength : negative ? -0.12 * strength : 0)),
      reputation: round2(positive ? 0.95 * strength : negative ? -0.92 * strength : 0.18 * strength),
      boardTrust: round2(positive ? 0.42 * strength : negative ? -0.34 * strength : 0.08 * strength),
      saturation: round2(num(overrides.saturation) + (negative ? 0.35 * strength : 0)),
    },
    industryHeat: round2(positive ? 1.25 * strength : negative ? 0.2 * strength : 0.42 * strength),
    memberEffects: memberIds.slice(0, 4).map((memberId, index) => ({
      memberId,
      market: {
        fame: round2((positive ? 0.65 : negative ? -0.18 : 0.22) * Math.max(0.8, strength - index * 0.12)),
        mediaHeat: round2((positive ? 1.4 : negative ? -0.35 : 0.55) * Math.max(0.8, strength - index * 0.12)),
      },
      status: {
        confidence: round2((positive ? 0.7 : negative ? -0.5 : 0.15) * Math.max(0.8, strength - index * 0.12)),
      },
    })),
  };
}

function buildSnsImpact(sentiment, strength, memberIds = [], sourceKind = 'generic') {
  const positive = sentiment === 'positive';
  const negative = sentiment === 'negative';
  const snsLift = positive ? Math.round(90 * strength) : negative ? -Math.round(70 * strength) : Math.round(26 * strength);
  const newFanLift = positive ? Math.round(72 * strength) : negative ? -Math.round(36 * strength) : Math.round(20 * strength);
  const femaleLift = positive ? Math.round(38 * strength) : negative ? -Math.round(16 * strength) : Math.round(10 * strength);
  const saturationShift =
    sourceKind === 'shortvideo' || sourceKind === 'stream'
      ? positive ? -0.9 * strength : negative ? 0.75 * strength : 0
      : positive ? -0.55 * strength : negative ? 0.55 * strength : 0;

  return {
    fanEvent: {
      trust: round2(positive ? 0.72 * strength : negative ? -0.7 * strength : 0.16 * strength),
      goodwill: round2(positive ? 0.56 * strength : negative ? -0.46 * strength : 0.14 * strength),
      reputation: round2(positive ? 0.36 * strength : negative ? -0.28 * strength : 0.08 * strength),
      saturation: round2(saturationShift),
      segmentSize: {
        sns: snsLift,
        newFans: newFanLift,
        female: femaleLift,
      },
      segmentTrust: {
        sns: round2(positive ? 0.48 * strength : negative ? -0.68 * strength : 0.14 * strength),
        newFans: round2(positive ? 0.32 * strength : negative ? -0.4 * strength : 0.08 * strength),
      },
      segmentRetention: {
        sns: round2(positive ? 0.35 * strength : negative ? -0.7 * strength : 0.06 * strength),
        dd: round2(negative ? -0.28 * strength : 0),
      },
    },
    industryHeat: round2(positive ? 0.9 * strength : negative ? 0.22 * strength : 0.3 * strength),
    memberEffects: memberIds.slice(0, 4).map((memberId, index) => ({
      memberId,
      market: {
        fame: round2((positive ? 0.95 : negative ? -0.22 : 0.2) * Math.max(0.8, strength - index * 0.1)),
        mediaHeat: round2((positive ? 2.2 : negative ? -0.45 : 0.55) * Math.max(0.8, strength - index * 0.1)),
        segmentAffinity: {
          sns: round2((positive ? 1.15 : negative ? -0.55 : 0.24) * Math.max(0.8, strength - index * 0.1)),
          newFans: round2((positive ? 0.9 : negative ? -0.34 : 0.18) * Math.max(0.8, strength - index * 0.1)),
          female: round2((positive ? 0.55 : negative ? -0.16 : 0.12) * Math.max(0.8, strength - index * 0.1)),
        },
      },
      status: {
        confidence: round2((positive ? 0.82 : negative ? -0.56 : 0.1) * Math.max(0.8, strength - index * 0.1)),
      },
    })),
  };
}

function buildFanLetterImpact(sentiment, strength, memberIds = [], weeklyPressure = {}) {
  const positive = sentiment === 'positive';
  const negative = sentiment === 'negative';
  const memberEffects = memberIds.slice(0, 4).map((memberId, index) => ({
    memberId,
    status: {
      morale: round2((positive ? 2.2 : negative ? -1.8 : 0.4) * Math.max(0.75, strength - index * 0.08)),
      confidence: round2((positive ? 1.7 : negative ? -1.4 : 0.25) * Math.max(0.75, strength - index * 0.08)),
      loyalty: round2((positive ? 0.75 : negative ? -0.42 : 0.12) * Math.max(0.75, strength - index * 0.08)),
      fanPressure: round2((positive ? -1.6 : negative ? 2.1 : 0.35) * Math.max(0.75, strength - index * 0.08)),
      graduationRisk: round2((positive ? -0.55 : negative ? 0.82 : 0.15) * Math.max(0.75, strength - index * 0.08)),
    },
  }));

  return {
    fanEvent: {
      trust: round2(positive ? 0.26 * strength : negative ? -0.28 * strength : 0.08 * strength),
      goodwill: round2(positive ? 0.34 * strength : negative ? -0.18 * strength : 0.1 * strength),
      segmentTrust: {
        kamiOshi: round2(positive ? 0.36 * strength : negative ? -0.42 * strength : 0.12 * strength),
        veteran: round2(positive ? 0.24 * strength : negative ? -0.32 * strength : 0.08 * strength),
      },
      segmentRetention: {
        kamiOshi: round2(positive ? 0.3 * strength : negative ? -0.48 * strength : 0.06 * strength),
        veteran: round2(positive ? 0.18 * strength : negative ? -0.34 * strength : 0.04 * strength),
      },
      saturation: round2(negative && num(weeklyPressure.extractionPressure, 0) >= 70 ? 0.45 * strength : 0),
    },
    memberEffects,
  };
}

function applyDeskImpact(gameState, impact = {}) {
  const delta = createDeskDelta();
  const fanEvent = impact?.fanEvent && typeof impact.fanEvent === 'object' ? impact.fanEvent : {};
  applyFanEventImpact(gameState, fanEvent);

  delta.fanTrustChange += round2(num(fanEvent.trust, 0));
  delta.goodwillChange += round2(num(fanEvent.goodwill, 0));
  delta.reputationChange += round2(num(fanEvent.reputation, 0));
  delta.boardTrustChange += round2(num(fanEvent.boardTrust, 0));
  delta.walletIndexChange += round2(num(fanEvent.wallet, 0));

  if (!gameState.global) gameState.global = {};
  gameState.global.industryHeat = clamp(num(gameState?.global?.industryHeat, 50) + num(impact?.industryHeat, 0), 0, 100);
  delta.industryHeatChange += round2(num(impact?.industryHeat, 0));

  const memberNames = [];
  coerceArray(impact?.memberEffects).forEach((effect) => {
    const member = getMember(gameState, effect?.memberId);
    if (!member) return;
    memberNames.push(clean(member?.profile?.name_ja || member.id));

    if (effect.status && typeof effect.status === 'object') {
      member.status.morale = clamp(num(member?.status?.morale, 80) + num(effect.status.morale, 0), 0, 100);
      member.status.confidence = clamp(num(member?.status?.confidence, 70) + num(effect.status.confidence, 0), 0, 100);
      member.status.loyalty = clamp(num(member?.status?.loyalty, 75) + num(effect.status.loyalty, 0), 0, 100);
      member.status.fanPressure = clamp(num(member?.status?.fanPressure, 0) + num(effect.status.fanPressure, 0), 0, 100);
      member.status.graduationRisk = clamp(num(member?.status?.graduationRisk, 0) + num(effect.status.graduationRisk, 0), 0, 100);
    }

    if (effect.market && typeof effect.market === 'object') {
      member.market.fame = clamp(num(member?.market?.fame, 0) + num(effect.market.fame, 0), 0, 100);
      member.market.mediaHeat = clamp(num(member?.market?.mediaHeat, 0) + num(effect.market.mediaHeat, 0), 0, 100);
      const segmentAffinity = effect.market.segmentAffinity && typeof effect.market.segmentAffinity === 'object'
        ? effect.market.segmentAffinity
        : {};
      Object.entries(segmentAffinity).forEach(([key, value]) => {
        if (!member.market.segmentAffinity || typeof member.market.segmentAffinity !== 'object') {
          member.market.segmentAffinity = {};
        }
        member.market.segmentAffinity[key] = round2(num(member.market.segmentAffinity[key], 0) + num(value, 0));
      });
    }
  });

  return {
    delta,
    memberNames: uniqueStrings(memberNames),
    summary: {
      fanTrustChange: round2(num(fanEvent.trust, 0)),
      goodwillChange: round2(num(fanEvent.goodwill, 0)),
      reputationChange: round2(num(fanEvent.reputation, 0)),
      boardTrustChange: round2(num(fanEvent.boardTrust, 0)),
      walletIndexChange: round2(num(fanEvent.wallet, 0)),
      industryHeatChange: round2(num(impact?.industryHeat, 0)),
      memberCount: uniqueStrings(memberNames).length,
    },
  };
}

function resolveScheduleSource(gameState, eventId) {
  return coerceArray(gameState?.schedules?.calendar).find((entry) => clean(entry?.id) === clean(eventId)) || null;
}

function resolveEntryMemberNames(gameState, memberIds = []) {
  return uniqueStrings(
    coerceArray(memberIds)
      .map((memberId) => {
        const member = getMember(gameState, memberId);
        return clean(member?.profile?.name_ja || member?.profile?.nickname || member?.id || memberId);
      })
      .filter(Boolean)
  );
}

function buildImpactLabels(impact = {}, memberNames = []) {
  const labels = [];
  const fanEvent = impact?.fanEvent && typeof impact.fanEvent === 'object' ? impact.fanEvent : {};
  pushImpactLabel(labels, num(fanEvent.trust, 0), '粉絲信任');
  pushImpactLabel(labels, num(fanEvent.goodwill, 0), '好感度');
  pushImpactLabel(labels, num(fanEvent.reputation, 0), '聲望');
  pushImpactLabel(labels, num(fanEvent.boardTrust, 0), '董事會信任');
  pushImpactLabel(labels, num(impact?.industryHeat, 0), '業界熱度');

  const segmentSize = fanEvent.segmentSize && typeof fanEvent.segmentSize === 'object' ? fanEvent.segmentSize : {};
  [['sns', 'SNS派'], ['newFans', '新規飯'], ['female', '女飯'], ['kamiOshi', '神推']].forEach(([key, label]) => {
    if (Math.abs(num(segmentSize[key], 0)) >= 1) {
      labels.push(`${label} ${num(segmentSize[key], 0) > 0 ? '+' : ''}${Math.round(num(segmentSize[key], 0))}`);
    }
  });

  if (memberNames.length) {
    labels.push(`影響成員：${memberNames.slice(0, 3).join(' / ')}`);
  }

  return labels.slice(0, 5);
}

function pushImpactLabel(target, value, label) {
  if (Math.abs(num(value, 0)) < 0.05) return;
  target.push(`${label} ${num(value, 0) > 0 ? '+' : ''}${formatSigned(value)}`);
}

function trimDeskInbox(gameState) {
  const inbox = coerceArray(gameState?.schedules?.inbox);
  const deskReports = inbox
    .filter((entry) => clean(entry?.kind) === 'report')
    .filter((entry) => clean(entry?.metadata?.channelType) === 'desk')
    .slice()
    .sort((left, right) => clean(right?.dateKey).localeCompare(clean(left?.dateKey)) || clean(right?.id).localeCompare(clean(left?.id)));
  const keepIds = new Set(deskReports.slice(0, MESSAGE_DESK_INBOX_LIMIT).map((entry) => clean(entry?.id)));
  gameState.schedules.inbox = inbox.filter((entry) => {
    if (clean(entry?.kind) !== 'report') return true;
    if (clean(entry?.metadata?.channelType) !== 'desk') return true;
    return keepIds.has(clean(entry?.id));
  });
}

function hasDeskReference(gameState, id) {
  const target = clean(id);
  if (!target) return false;
  if (coerceArray(gameState?.records?.intelMessages).some((entry) => clean(entry?.id) === target)) return true;
  return coerceArray(gameState?.schedules?.inbox).some((entry) => clean(entry?.id) === target);
}

function resolveTopSeverity(incidents = []) {
  const order = { major: 3, moderate: 2, minor: 1 };
  return coerceArray(incidents)
    .slice()
    .sort((left, right) => (order[clean(right?.severity)] || 0) - (order[clean(left?.severity)] || 0))[0]?.severity || '';
}

function resolveChannelLabel(channel) {
  const key = clean(channel).toLowerCase();
  if (key === 'media') return '媒體桌';
  if (key === 'sns') return 'SNS 觀測';
  if (key === 'fanletter') return '粉絲來信';
  if (key === 'membernote') return '成員訊息';
  return clean(channel) || 'Desk';
}

function pickHighestScore(values = []) {
  return coerceArray(values)
    .slice()
    .sort((left, right) => num(right?.score, 0) - num(left?.score, 0))[0] || null;
}

function containsAny(text, patterns = []) {
  const source = clean(text).toLowerCase();
  return patterns.some((pattern) => source.includes(clean(pattern).toLowerCase()));
}

function createDeskDelta() {
  return {
    fanTrustChange: 0,
    goodwillChange: 0,
    reputationChange: 0,
    boardTrustChange: 0,
    walletIndexChange: 0,
    industryHeatChange: 0,
  };
}

function mergeDeskDelta(base, incoming = {}) {
  Object.entries(incoming).forEach(([key, value]) => {
    if (typeof value === 'number') base[key] = round2(num(base[key], 0) + num(value, 0));
  });
  return base;
}

function normalizeStringList(value) {
  return uniqueStrings((Array.isArray(value) ? value : [value]).map((item) => clean(item)).filter(Boolean));
}

function clonePlainObject(value) {
  if (!value || typeof value !== 'object') return {};
  return JSON.parse(JSON.stringify(value));
}

function coerceArray(value) {
  return Array.isArray(value) ? value : [];
}

function uniqueStrings(values = []) {
  return [...new Set(coerceArray(values).map((value) => clean(value)).filter(Boolean))];
}

function trimHistory(list, limit) {
  if (!Array.isArray(list)) return;
  if (list.length > limit) list.splice(0, list.length - limit);
}

function formatSigned(value) {
  return round2(num(value, 0)).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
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

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value)));
}

export default {
  MESSAGE_DESK_ENGINE_VERSION,
  MESSAGE_DESK_HISTORY_LIMIT,
  MESSAGE_DESK_INBOX_LIMIT,
  ensureMessageDeskState,
  runMessageDeskPass,
  publishDeskMessage,
};
