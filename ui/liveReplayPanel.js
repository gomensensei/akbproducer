import { getMember, listMembers, touchGameState } from '../state/gameState.js';
import { rebuildScheduleIndexes } from '../resolver/scheduleResolver.js';
import {
  LIVE_TYPE_PROFILE,
  resolveLiveParticipants,
  evaluateLiveMemberAvailability,
  evaluateLiveStaffSupport,
  evaluateLiveViability,
} from '../engine/liveEngine.js';
import { getMedicalRecoveryPlan } from '../engine/medicalSupport.js';
import { getStyleTrendSnapshot, recommendTrendCast } from '../engine/styleTrendEngine.js';
import { ensureSimSceneStyles, renderSimScene } from './simScene.js';

export const LIVE_REPLAY_PANEL_VERSION = '0.4.0';
const STYLE_ID = 'akb-live-replay-panel-css';

export function ensureLiveReplayPanelStyles(documentRef = globalThis.document) {
  if (!documentRef?.head) return null;
  const existing = documentRef.getElementById(STYLE_ID);
  if (existing) return existing;

  const link = documentRef.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = new URL('./liveReplayPanel.css', import.meta.url).href;
  documentRef.head.appendChild(link);
  return link;
}

export function createLiveReplayPanel(options = {}) {
  const target = resolveElement(options.target ?? options.root, options.documentRef);
  if (!target) throw new Error('createLiveReplayPanel() requires a valid target/root element.');

  if (options.autoInjectStyles !== false) {
    ensureLiveReplayPanelStyles(target.ownerDocument ?? globalThis.document);
    ensureSimSceneStyles(target.ownerDocument ?? globalThis.document);
  }

  const state = {
    target,
    root: (target.ownerDocument ?? globalThis.document).createElement('section'),
    gameState: options.gameState ?? null,
    selectedEventId: clean(options.initialSelectedEventId),
    laneFilter: clean(options.initialLaneFilter) || 'all',
    advanceBlockers: normalizeBlockers(options.advanceBlockers),
    callbacks: {
      onStateMutated: options.onStateMutated,
      onNavigate: options.onNavigate,
    },
  };

  state.root.className = 'live-replay-panel-root';
  state.root.dataset.uiModule = 'live-replay-panel';
  state.target.replaceChildren(state.root);
  state.root.addEventListener('click', onClick);
  state.root.addEventListener('change', onChange);
  render();

  return {
    version: LIVE_REPLAY_PANEL_VERSION,
    root: state.root,
    update(nextGameState = state.gameState, nextOptions = {}) {
      state.gameState = nextGameState;
      if (nextOptions.initialSelectedEventId != null) state.selectedEventId = clean(nextOptions.initialSelectedEventId);
      if (nextOptions.initialLaneFilter != null) state.laneFilter = clean(nextOptions.initialLaneFilter) || 'all';
      state.advanceBlockers = normalizeBlockers(nextOptions.advanceBlockers ?? state.advanceBlockers);
      state.callbacks = {
        ...state.callbacks,
        onStateMutated: nextOptions.onStateMutated ?? state.callbacks.onStateMutated,
        onNavigate: nextOptions.onNavigate ?? state.callbacks.onNavigate,
      };
      render();
      return this;
    },
    setSelected(eventId) {
      state.selectedEventId = clean(eventId);
      render();
      return this;
    },
    destroy() {
      state.root.removeEventListener('click', onClick);
      state.root.removeEventListener('change', onChange);
      state.root.replaceChildren();
    },
  };

  function onClick(event) {
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !state.root.contains(trigger)) return;
    const action = clean(trigger.dataset.action);
    const eventId = clean(trigger.dataset.eventId);
    const memberId = clean(trigger.dataset.memberId);

    if (action === 'select-event') {
      state.selectedEventId = eventId;
      render();
      return;
    }

    if (action === 'open-medical-member') {
      openMemberLane(memberId, 'medical');
      return;
    }
    if (action === 'open-training-member') {
      openMemberLane(memberId, 'training');
      return;
    }

    if (!eventId) return;

    if (action === 'apply-current-recommendation') {
      applyRecommendation(eventId, 'current');
      return;
    }
    if (action === 'apply-forecast-recommendation') {
      applyRecommendation(eventId, 'forecast');
      return;
    }
    if (action === 'restore-original-cast') {
      restoreOriginalCast(eventId);
      return;
    }
    if (action === 'toggle-cast-member') {
      toggleCastMember(eventId, memberId);
      return;
    }
    if (action === 'set-center-member') {
      setCenterMember(eventId, memberId);
      return;
    }
    if (action === 'trim-blocked-cast') {
      trimBlockedCast(eventId);
      return;
    }
    if (action === 'open-planner') {
      state.callbacks.onNavigate?.('planner', {
        tab: 'planner',
        selectedEntryId: eventId,
      });
      return;
    }
  }

  function onChange(event) {
    const targetRef = event.target;
    if (targetRef?.name !== 'liveLaneFilter') return;
    state.laneFilter = clean(targetRef.value) || 'all';
    render();
  }

  function applyRecommendation(eventId, mode) {
    const snapshot = buildSnapshot(state.gameState, state.laneFilter);
    const selected = snapshot.entries.find((entry) => entry.id === eventId);
    const recommendation = mode === 'forecast' ? selected?.planning?.forecast : selected?.planning?.current;
    if (!selected || selected.lane !== 'upcoming' || !recommendation) return;

    mutateLiveEntry(
      eventId,
      {
        reason: 'live-cast-recommended',
        eventId,
        mode,
        recommendation,
      },
      (rawEntry) => {
        writeLiveCast(state.gameState, rawEntry, recommendation.castIds, {
          castSize: Math.max(num(rawEntry.castSize, 0), recommendation.castIds.length),
          centerId: recommendation.centerId,
          frontIds: recommendation.frontIds,
          styleDemand: recommendation.demand,
          policy: mode,
          source: `trend_${mode}`,
        });
      }
    );
  }

  function restoreOriginalCast(eventId) {
    const rawEntry = resolveLiveTargetEntry(state.gameState, eventId);
    const originalIds = normalizeIds(
      rawEntry?.metadata?.originalRequestedMemberIds?.length
        ? rawEntry.metadata.originalRequestedMemberIds
        : rawEntry?.metadata?.originalMemberIds
    );
    if (!rawEntry || !originalIds.length) return;

    mutateLiveEntry(
      eventId,
      {
        reason: 'live-cast-restored',
        eventId,
      },
      (entry) => {
        writeLiveCast(state.gameState, entry, originalIds, {
          castSize: Math.max(1, Math.round(num(entry?.metadata?.originalCastSize, originalIds.length, 1))),
          centerId: clean(entry?.metadata?.originalCenterId),
          frontIds: normalizeIds(entry?.metadata?.originalFrontIds),
          styleDemand: entry?.metadata?.originalStyleDemand ? clonePlain(entry.metadata.originalStyleDemand) : null,
          policy: 'restore',
          source: 'restore',
        });
      }
    );
  }

  function toggleCastMember(eventId, memberId) {
    if (!memberId) return;
    mutateLiveEntry(
      eventId,
      {
        reason: 'live-cast-manual-toggle',
        eventId,
        memberId,
      },
      (rawEntry) => {
        const currentIds = resolveRequestedCastIds(rawEntry);
        const nextIds = currentIds.includes(memberId)
          ? currentIds.filter((id) => id !== memberId)
          : [...currentIds, memberId];
        writeLiveCast(state.gameState, rawEntry, nextIds, {
          castSize: Math.max(num(rawEntry.castSize, currentIds.length, 1), nextIds.length),
          centerId: currentIds.includes(memberId) && clean(rawEntry.centerId) === memberId
            ? nextIds[0]
            : clean(rawEntry.centerId),
          frontIds: normalizeIds(rawEntry.frontIds).filter((id) => nextIds.includes(id)),
          source: 'manual_cast_toggle',
          policy: 'manual',
        });
      }
    );
  }

  function setCenterMember(eventId, memberId) {
    if (!memberId) return;
    mutateLiveEntry(
      eventId,
      {
        reason: 'live-cast-center-updated',
        eventId,
        memberId,
      },
      (rawEntry) => {
        const currentIds = resolveRequestedCastIds(rawEntry);
        const nextIds = currentIds.includes(memberId)
          ? currentIds
          : [memberId, ...currentIds];
        const frontIds = uniqueIds([memberId, ...normalizeIds(rawEntry.frontIds)])
          .filter((id) => nextIds.includes(id))
          .slice(0, Math.min(4, nextIds.length));
        writeLiveCast(state.gameState, rawEntry, nextIds, {
          castSize: Math.max(num(rawEntry.castSize, currentIds.length, 1), nextIds.length),
          centerId: memberId,
          frontIds,
          source: 'manual_center',
          policy: 'manual',
        });
      }
    );
  }

  function trimBlockedCast(eventId) {
    const rawEntry = resolveLiveTargetEntry(state.gameState, eventId);
    if (!rawEntry) return;
    const profile = resolveLiveProfile(rawEntry);
    const currentIds = resolveRequestedCastIds(rawEntry);
    const nextIds = currentIds.filter((candidateId) => {
      const member = getMember(state.gameState, candidateId);
      return member && evaluateLiveMemberAvailability(member, rawEntry, profile).available;
    });
    if (nextIds.length === currentIds.length) return;

    mutateLiveEntry(
      eventId,
      {
        reason: 'live-cast-trimmed',
        eventId,
        removedCount: currentIds.length - nextIds.length,
      },
      (entry) => {
        writeLiveCast(state.gameState, entry, nextIds, {
          castSize: Math.max(num(entry.castSize, currentIds.length, 1), nextIds.length),
          centerId: nextIds.includes(clean(entry.centerId)) ? clean(entry.centerId) : nextIds[0],
          frontIds: normalizeIds(entry.frontIds).filter((id) => nextIds.includes(id)),
          source: 'trim_blocked',
          policy: 'manual',
        });
      }
    );
  }

  function openMemberLane(memberId, lane) {
    const member = getMember(state.gameState, memberId);
    if (!member) return;
    if (lane === 'medical') {
      state.callbacks.onNavigate?.('medical', {
        tab: 'medical',
        search: clean(member?.displayName || member?.profile?.name_ja || memberId),
        filter: getMedicalRecoveryPlan(member) ? 'planned' : 'redline',
      });
      return;
    }
    if (lane === 'training') {
      state.callbacks.onNavigate?.('training', {
        tab: 'training',
        search: clean(member?.displayName || member?.profile?.name_ja || memberId),
        filter: num(member?.status?.hiddenFatigue, 0) >= 60 || num(member?.status?.stamina, 100) <= 35
          ? 'fatigued'
          : getMedicalRecoveryPlan(member)
            ? 'recovery'
            : 'all',
      });
    }
  }

  function mutateLiveEntry(eventId, detail, mutator) {
    const rawEntry = resolveLiveTargetEntry(state.gameState, eventId);
    if (!rawEntry || typeof mutator !== 'function') return;
    ensureOriginalCastSnapshot(rawEntry);
    mutator(rawEntry);
    rebuildScheduleIndexes(state.gameState, { referenceDate: state.gameState?.meta?.date });
    touchGameState(state.gameState);
    state.callbacks.onStateMutated?.(state.gameState, detail);
    render();
  }

  function render() {
    const snapshot = buildSnapshot(state.gameState, state.laneFilter);
    const blockers = state.advanceBlockers.filter((item) => item.tab === 'live');
    const blockedMessage = blockers[0]?.message || '';
    if (!snapshot.entries.some((entry) => entry.id === state.selectedEventId)) {
      state.selectedEventId = snapshot.entries[0]?.id || '';
    }
    const selected = snapshot.entries.find((entry) => entry.id === state.selectedEventId) || null;

    state.root.innerHTML = `
      <div class="live-replay-panel">
        <section class="live-replay-panel__hero apple-glass-3d hover-glow">
          <div>
            <span class="live-replay-panel__eyebrow">公演重播 + 排人室</span>
            <h2>公演板</h2>
            <p>${escapeHtml(snapshot.heroCopy)}</p>
          </div>
          <div class="live-replay-panel__hero-grid">
            ${renderStat('待上演公演', String(snapshot.upcomingCount))}
            ${renderStat('已結算公演', String(snapshot.settledCount))}
            ${renderStat('狀況總數', String(snapshot.totalIncidentCount))}
            ${renderStat('目前風格線', snapshot.currentTrendLabel)}
          </div>
        </section>

        <section class="live-replay-panel__toolbar apple-glass-3d">
          ${blockers.length ? `<div class="live-replay-panel__empty"><strong>本頁待處理</strong><p>${escapeHtml(blockedMessage)}</p></div>` : ''}
          <label class="live-replay-panel__field">
            <span>檢視分流</span>
            <select class="live-replay-panel__select" name="liveLaneFilter">
              <option value="all"${state.laneFilter === 'all' ? ' selected' : ''}>全部</option>
              <option value="upcoming"${state.laneFilter === 'upcoming' ? ' selected' : ''}>待上演 / 排人</option>
              <option value="settled"${state.laneFilter === 'settled' ? ' selected' : ''}>已結算 / 重播</option>
            </select>
          </label>
          <div class="live-replay-panel__summary-grid">
            ${renderSummaryCard('預測風格線', snapshot.forecastTrendLabel)}
            ${renderSummaryCard('傳說級救場', String(snapshot.legendaryCount))}
            ${renderSummaryCard('最近品質', snapshot.latestQuality)}
            ${renderSummaryCard('公演隊列', String(snapshot.upcomingCount + snapshot.settledCount))}
          </div>
        </section>

        <div class="live-replay-panel__layout">
          <aside class="live-replay-panel__rail apple-glass-3d">
            <div class="live-replay-panel__section-head">
              <div>
                <h3>公演隊列</h3>
                <p>未上演公演可按風向重新排人；已結算公演則保留完整重播與臨場狀況。</p>
              </div>
            </div>
            <div class="live-replay-panel__event-list">
              ${snapshot.entries.length ? snapshot.entries.map((entry) => renderEventCard(entry, entry.id === state.selectedEventId)).join('') : renderEmpty('目前尚未有公演項目。', '先排入劇場公演或完成一場結算，這裡才會出現內容。')}
            </div>
          </aside>

          <section class="live-replay-panel__detail apple-glass-3d">
${selected ? renderDetail(selected, blockers, state.gameState) : renderEmpty('尚未選取公演。', '隊列有內容後，可從左側挑選一場公演查看。')}
          </section>
        </div>
      </div>
    `;
  }
}

function buildSnapshot(gameState, laneFilter) {
  const trend = getStyleTrendSnapshot(gameState);
  const calendar = Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [];
  const upcoming = normalizeUpcomingLives(gameState?.schedules?.upcomingLives);
  const history = Array.isArray(gameState?.records?.liveHistory) ? gameState.records.liveHistory : [];
  const incidentRecords = Array.isArray(gameState?.records?.liveIncidents) ? gameState.records.liveIncidents : [];

  const upcomingEntries = upcoming.map((entry) => finalizeUpcomingEntry(entry, gameState, trend));
  const settledEntries = history.slice().reverse().map((item, index) => {
    const entry = calendar.find((candidate) => clean(candidate.id) === clean(item.eventId)) || null;
    const settlement = entry?.liveSettlement ?? {};
    const performance = settlement.performance ?? {};
    const incidentSummary = performance.incidentSummary ?? {};
    const incidents = (Array.isArray(settlement.incidents) && settlement.incidents.length
      ? settlement.incidents
      : incidentRecords.filter((incident) => clean(incident.eventId) === clean(item.eventId))
    ).map(normalizeIncident);
    const baseQuality = round1(num(performance.baseQuality, item.quality, 0));
    const finalQuality = round1(num(performance.quality, item.quality, 0));
    const legendary = finalQuality >= 120 || incidents.some((incident) => incident.key === 'legendary_acappella');
    const finance = settlement.finance ?? {};
    const fanImpact = settlement.fanImpact ?? {};
    const qualityTimeline = buildQualityTimeline(baseQuality, incidents, finalQuality);
    const styleDemand = settlement.styleDemand ?? {};
    const styleEvaluation = settlement.styleEvaluation ?? {};

    return {
      id: clean(item.eventId) || `live_${index + 1}`,
      lane: 'settled',
      laneLabel: '已結算',
      title: clean(item.title) || `公演 ${index + 1}`,
      subtype: clean(item.subtype) || 'live',
      dateKey: clean(item.dateKey) || 'TBD',
      status: clean(item.status) || 'completed',
      statusLabel: clean(item.status) || 'completed',
      baseQuality,
      quality: finalQuality,
      styleDemandLabel: clean(styleDemand.label || item.styleDemandLabel),
      styleTrendFit: round1(num(styleEvaluation.score, item.styleTrendFit, performance.styleTrendFit, 0)),
      styleDominantQuadrant: clean(styleEvaluation.dominantLabel || item.styleDominantQuadrant),
      attendance: Math.round(num(settlement.attendance?.actualAttendance, item.attendance, 0)),
      capacity: Math.round(num(settlement.attendance?.capacity, 0)),
      attendanceRate: round1(num(settlement.attendance?.attendanceRate, 0) * (num(settlement.attendance?.attendanceRate, 0) <= 1 ? 100 : 1)),
      performerCount: Math.round(num(item.performerCount, entry?.memberIds?.length, 0)),
      blockedCount: Math.round(num(item.blockedCount, 0)),
      incidentCount: Math.round(num(item.incidentCount, incidents.length, 0)),
      incidents,
      incidentSummary: normalizeIncidentSummary(incidentSummary),
      qualityTimeline,
      legendary,
      finance: {
        revenue: Math.round(num(finance.revenueBooked, 0)),
        cost: Math.round(num(finance.costBooked, 0)),
        net: Math.round(num(finance.netChange, 0)),
      },
      fanImpact: {
        fanTrust: round1(num(fanImpact.trust, 0)),
        goodwill: round1(num(fanImpact.goodwill, 0)),
        reputation: round1(num(fanImpact.reputation, 0)),
      },
      summaryPills: buildSummaryPills({ quality: finalQuality, incidents, legendary, fanImpact }),
      diffRows: buildDiffRows(incidentSummary),
    };
  });

  const entries = [...upcomingEntries, ...settledEntries]
    .filter((entry) => laneFilter === 'all' || entry.lane === laneFilter)
    .sort(compareEntries);

  return {
    heroCopy: upcomingEntries.length
      ? '待上演公演現在已接上半自動風向推薦排人，而已結算公演仍保留 base -> incident -> final 的完整重播鏈。'
      : settledEntries.length
        ? '目前這塊板偏向重播用途：已結算公演仍保留完整臨場狀況與傳說級救場紀錄。'
        : '當公演被排進來後，這裡就會同時成為排人台與重播室，用來追蹤奇蹟、翻車與風格契合。',
    entries,
    upcomingCount: upcomingEntries.length,
    settledCount: settledEntries.length,
    currentTrendLabel: clean(trend.currentLabel) || '未提供',
    forecastTrendLabel: clean(trend.forecastLabel) || '未提供',
    totalIncidentCount: incidentRecords.length,
    legendaryCount: settledEntries.filter((entry) => entry.legendary).length,
    latestQuality: settledEntries[0] ? String(settledEntries[0].quality) : '未提供',
  };
}

function normalizeUpcomingLives(list = []) {
  return (Array.isArray(list) ? list : []).map((entry, index) => ({
    id: clean(entry.id) || `upcoming_live_${index + 1}`,
    title: clean(entry.title) || '待上演公演',
    subtype: clean(entry.subtype) || 'live',
    dateKey: clean(entry.dateKey),
    venue: clean(entry.venue),
    status: clean(entry.status) || 'scheduled',
    memberIds: normalizeIds(entry.memberIds),
    requestedCastSize: Math.max(1, Math.round(num(entry.castSize, entry.memberIds?.length, 1))),
    blockedMemberIds: normalizeIds(entry.blockedMemberIds),
    resolutionStatus: clean(entry.resolutionStatus || entry.status || 'scheduled'),
    styleDemandLabel: clean(entry.metadata?.styleDemand?.label),
  }));
}

function finalizeUpcomingEntry(entry, gameState, trend) {
  const profile = LIVE_TYPE_PROFILE[entry.subtype] || LIVE_TYPE_PROFILE.generic;
  const liveEntry = {
    ...entry,
    kind: 'live',
    castSize: entry.requestedCastSize,
    memberIds: [...entry.memberIds],
  };
  const participants = resolveLiveParticipants(gameState, liveEntry, profile);
  const staffSupport = evaluateLiveStaffSupport(gameState, liveEntry, participants);
  const viability = evaluateLiveViability(liveEntry, participants, profile, staffSupport);
  const current = buildLiveRecommendation(gameState, entry, clean(trend?.currentKey), entry.requestedCastSize, 'Current');
  const forecast = buildLiveRecommendation(gameState, entry, clean(trend?.forecastKey), entry.requestedCastSize, 'Forecast');
  const cast = resolveCastNames(gameState, entry.memberIds);
  const blocked = participants.blockedMembers.map((item) => clean(item.name || item.memberId)).filter(Boolean);

  return {
    id: entry.id,
    lane: 'upcoming',
    laneLabel: '待上演',
    title: entry.title,
    subtype: entry.subtype,
    dateKey: entry.dateKey || 'TBD',
    venue: entry.venue,
    status: entry.status,
    statusLabel: clean(viability.status) || entry.resolutionStatus,
    requestedCastSize: entry.requestedCastSize,
    performerCount: participants.performerIds.length,
    blockedCount: blocked.length,
    cast,
    memberIds: [...entry.memberIds],
    styleDemandLabel: entry.styleDemandLabel || current?.displayTrendLabel || '',
    styleTrendFit: current?.evaluation?.score != null ? round1(current.evaluation.score) : null,
    planning: {
      current,
      forecast,
      blockedNames: blocked,
      viabilityStatus: clean(viability.status) || 'scheduled',
      supportPenalty: round1(num(viability.supportPenalty, 0)),
      castRatio: round1(num(viability.castRatio, 0)),
    },
    steps: [
      {
        label: 'Cast locked for queue',
        detail: `${entry.dateKey || 'TBD'} / ${entry.venue || 'no venue'} / cast ${cast.length}`,
        tone: 'neutral',
      },
      {
        label: 'Availability check',
        detail: viability.warning || `${participants.performerIds.length} 名可上場 / ${blocked.length} 名待處理。`,
        tone: clean(viability.status) === 'held' ? 'positive' : clean(viability.status) === 'cancelled' ? 'negative' : 'neutral',
      },
    ],
  };
}

function buildLiveRecommendation(gameState, entry, trendKey, castSize, label) {
  if (!trendKey) return null;
  const recommendation = recommendTrendCast(gameState, {
    domain: 'live',
    subtype: entry.subtype,
    trendKey,
    castSize,
    preferredIds: entry.memberIds,
  });
  return {
    ...recommendation,
    label,
    displayTrendLabel: recommendation.demand?.label || label,
    castNames: recommendation.recommendedMembers.map((item) => item.name),
    centerName: resolveMemberName(gameState, recommendation.centerId),
  };
}

function resolveLiveTargetEntry(gameState, eventId) {
  const calendar = Array.isArray(gameState?.schedules?.calendar) ? gameState.schedules.calendar : [];
  return calendar.find((entry) => clean(entry?.id) === clean(eventId)) || null;
}

function compareEntries(left, right) {
  const laneOrder = { upcoming: 0, settled: 1 };
  const laneDelta = (laneOrder[left.lane] ?? 99) - (laneOrder[right.lane] ?? 99);
  if (laneDelta !== 0) return laneDelta;
  return clean(right.dateKey).localeCompare(clean(left.dateKey)) || clean(left.title).localeCompare(clean(right.title));
}

function buildBookingSnapshot(gameState, entry = {}) {
  const fallback = {
    requestedCount: Math.max(1, Math.round(num(entry?.requestedCastSize, 1))),
    selectedCount: normalizeIds(entry?.memberIds).length,
    minimumCast: 1,
    blockedCount: 0,
    currentCast: [],
    availableBench: [],
    centerName: '',
    viabilityLabel: 'scheduled',
    reserveCopy: 'No live state loaded.',
  };
  if (!gameState) return fallback;

  const rawEntry = resolveLiveTargetEntry(gameState, entry.id) ?? entry;
  const profile = resolveLiveProfile(rawEntry);
  const currentIds = resolveRequestedCastIds(rawEntry);
  const currentSet = new Set(currentIds);
  const centerId = clean(rawEntry.centerId || rawEntry?.metadata?.centerId);
  const frontSet = new Set(normalizeIds(rawEntry.frontIds || rawEntry?.metadata?.frontIds));
  const currentRecommendationSet = new Set(normalizeIds(entry?.planning?.current?.castIds));
  const forecastRecommendationSet = new Set(normalizeIds(entry?.planning?.forecast?.castIds));
  const requestedCount = Math.max(Math.round(num(rawEntry.castSize, currentIds.length, entry?.requestedCastSize, 1)), currentIds.length);
  const liveEntry = {
    ...rawEntry,
    kind: 'live',
    castSize: requestedCount,
    memberIds: [...currentIds],
  };
  const participants = resolveLiveParticipants(gameState, liveEntry, profile);
  const staffSupport = evaluateLiveStaffSupport(gameState, liveEntry, participants);
  const viability = evaluateLiveViability(liveEntry, participants, profile, staffSupport);
  const memberMap = new Map();

  listMembers(gameState).forEach((member) => {
    const availability = evaluateLiveMemberAvailability(member, liveEntry, profile);
    const memberId = clean(member?.id);
    const stamina = round1(num(member?.status?.stamina, 100));
    const hiddenFatigue = round1(num(member?.status?.hiddenFatigue, 0));
    const injuryDays = Math.max(0, Math.round(num(member?.status?.injuryDays, 0)));
    const inCast = currentSet.has(memberId);
    const currentRecommended = currentRecommendationSet.has(memberId);
    const forecastRecommended = forecastRecommendationSet.has(memberId);
    const needsMedical = availability.reasons.some((reason) =>
      ['injured', 'locked', 'medicalRecovery', 'staminaTooLow', 'fatigueTooHigh', 'hiddenFatigueTooHigh'].includes(reason)
    );
    const needsTraining = !needsMedical && (hiddenFatigue >= 60 || stamina <= 35);
    const tags = [
      inCast ? 'In Cast' : '',
      centerId === memberId ? '中心位' : '',
      frontSet.has(memberId) ? 'Front' : '',
      currentRecommended ? 'Current Rec' : '',
      forecastRecommended ? 'Forecast Rec' : '',
      getMedicalRecoveryPlan(member) ? 'Recovery' : '',
      !availability.available ? formatAvailabilityLabel(availability.reasons[0]) : '',
    ].filter(Boolean);

    memberMap.set(memberId, {
      id: memberId,
      name: resolveMemberName(gameState, memberId),
      subtitle: [
        clean(member?.profile?.generation),
        availability.available ? 'ready' : formatAvailabilityReasons(availability.reasons),
      ].filter(Boolean).join(' / '),
      available: availability.available,
      statusLabel: availability.available ? '可上場' : formatAvailabilityLabel(availability.reasons[0]),
      reasons: [...availability.reasons],
      inCast,
      isCenter: centerId === memberId,
      currentRecommended,
      forecastRecommended,
      needsMedical,
      needsTraining,
      tags,
      stamina,
      hiddenFatigue,
      injuryDays,
    });
  });

  const currentCast = currentIds.map((memberId) => memberMap.get(memberId)).filter(Boolean);
  const availableBench = [...memberMap.values()]
    .filter((member) => !member.inCast)
    .sort(compareBookingMembers)
    .slice(0, 10);

  return {
    requestedCount,
    selectedCount: currentIds.length,
    minimumCast: resolveUiMinimumCast(profile, requestedCount),
    blockedCount: currentCast.filter((member) => !member.available).length,
    currentCast,
    availableBench,
    centerName: resolveMemberName(gameState, centerId),
    viabilityLabel: clean(viability.status) || 'scheduled',
    reserveCopy: currentCast.some((member) => !member.available)
      ? '名單內仍有待處理成員，請先替換或送往保健室／練習室。'
      : 'Reserve pool is sorted toward available and trend-friendly members first.',
  };
}

function compareBookingMembers(left, right) {
  return Number(right.available) - Number(left.available) ||
    Number(right.currentRecommended) - Number(left.currentRecommended) ||
    Number(right.forecastRecommended) - Number(left.forecastRecommended) ||
    (left.hiddenFatigue - right.hiddenFatigue) ||
    (right.stamina - left.stamina) ||
    left.name.localeCompare(right.name);
}

function normalizeIncident(incident = {}) {
  const modifiers = incident?.modifiers && typeof incident.modifiers === 'object' ? incident.modifiers : {};
  return {
    key: clean(incident.type || incident.key || incident.id) || 'incident',
    label: clean(incident.label || incident.title || incident.type || incident.key) || 'Incident',
    outcome: clean(incident.outcome || incident.result || incident.tone) || 'neutral',
    severity: clean(incident.severity) || 'minor',
    summary: clean(incident.summary || incident.message || incident.description || incident.note) || 'No summary recorded.',
    subject: clean(incident.targetMemberName || incident.memberName || incident.targetMemberId || incident.memberId || incident.subject || ''),
    qualityDelta: round1(num(modifiers.qualityDelta, incident.performanceDelta, incident.qualityDelta, 0)),
    modifiers: {
      trust: round1(num(modifiers.trustBonus, 0) - num(modifiers.trustPenalty, 0)),
      goodwill: round1(num(modifiers.goodwillBonus, 0) - num(modifiers.goodwillPenalty, 0)),
      reputation: round1(num(modifiers.reputationBonus, 0) - num(modifiers.reputationPenalty, 0)),
      morale: round1(num(modifiers.moraleBonus, 0) - num(modifiers.moralePenalty, 0)),
      confidence: round1(num(modifiers.confidenceBonus, 0) - num(modifiers.confidencePenalty, 0)),
      loyalty: round1(num(modifiers.loyaltyDelta, 0)),
      attendance: round1(num(modifiers.attendanceBonus, 0) - num(modifiers.attendancePenalty, 0)),
    },
  };
}

function normalizeIncidentSummary(summary = {}) {
  return {
    qualityDelta: round1(num(summary.qualityDelta, 0)),
    trustDelta: round1(num(summary.trustBonus, 0) - num(summary.trustPenalty, 0)),
    goodwillDelta: round1(num(summary.goodwillBonus, 0) - num(summary.goodwillPenalty, 0)),
    reputationDelta: round1(num(summary.reputationBonus, 0) - num(summary.reputationPenalty, 0)),
    moraleDelta: round1(num(summary.moraleBonus, 0) - num(summary.moralePenalty, 0)),
    confidenceDelta: round1(num(summary.confidenceBonus, 0) - num(summary.confidencePenalty, 0)),
    attendanceDelta: round1(num(summary.attendanceBonus, 0) - num(summary.attendancePenalty, 0)),
    costMultiplierDelta: round1(num(summary.costMultiplierDelta, 0)),
  };
}

function buildDiffRows(summary = {}) {
  const rows = [
    { label: '品質', value: round1(num(summary.qualityDelta, 0)), scale: 20 },
    { label: '粉絲信任', value: round1(num(summary.trustBonus, 0) - num(summary.trustPenalty, 0)), scale: 6 },
    { label: '好感', value: round1(num(summary.goodwillBonus, 0) - num(summary.goodwillPenalty, 0)), scale: 6 },
    { label: '評價', value: round1(num(summary.reputationBonus, 0) - num(summary.reputationPenalty, 0)), scale: 6 },
    { label: '士氣', value: round1(num(summary.moraleBonus, 0) - num(summary.moralePenalty, 0)), scale: 6 },
    { label: '入場', value: round1(num(summary.attendanceBonus, 0) - num(summary.attendancePenalty, 0)), scale: 10 },
  ];
  return rows.filter((row) => Math.abs(row.value) > 0);
}

function buildQualityTimeline(baseQuality, incidents, finalQuality) {
  const track = [{ label: '基礎', value: round1(baseQuality), delta: 0 }];
  let running = round1(baseQuality);
  incidents.forEach((incident, index) => {
    running = round1(running + incident.qualityDelta);
    track.push({
      label: incident.label || `狀況 ${index + 1}`,
      value: running,
      delta: incident.qualityDelta,
      severity: incident.severity,
    });
  });
  if (track[track.length - 1]?.value !== round1(finalQuality)) {
    track.push({ label: 'Final', value: round1(finalQuality), delta: round1(finalQuality - track[track.length - 1].value) });
  } else {
    track[track.length - 1].label = 'Final';
  }
  return track;
}

function buildSummaryPills({ quality, incidents, legendary, fanImpact }) {
  const pills = [];
  if (legendary) pills.push('Legendary');
  if (quality >= 100) pills.push('Above target');
  if (incidents.some((incident) => incident.outcome === 'success' || incident.qualityDelta > 0)) pills.push('Clutch save');
  if (incidents.some((incident) => incident.outcome === 'failure' || incident.qualityDelta < 0)) pills.push('Incident hit');
  if (num(fanImpact?.fanTrust, 0) > 0) pills.push(`Trust +${round1(num(fanImpact.fanTrust, 0))}`);
  return pills.slice(0, 4);
}

function renderEventCard(entry, active) {
  const primaryValue = entry.lane === 'upcoming' ? String(entry.performerCount) : String(entry.quality);
  const primaryLabel = entry.lane === 'upcoming' ? 'Ready' : 'Final';
  const secondaryValue = entry.lane === 'upcoming' ? String(entry.blockedCount) : String(entry.incidentCount);
  const secondaryLabel = entry.lane === 'upcoming' ? '??' : '???';
  return `
    <button type="button" class="live-replay-panel__event-card ${active ? 'is-active' : ''}" data-action="select-event" data-event-id="${escapeHtml(entry.id)}">
      <div class="live-replay-panel__event-top">
        <div>
          <h3>${escapeHtml(entry.title)}</h3>
          <p>${escapeHtml(entry.dateKey)} / ${escapeHtml(entry.subtype)} / ${escapeHtml(entry.laneLabel)}</p>
        </div>
        <span class="live-replay-panel__badge is-${escapeHtml(entry.lane)}${entry.legendary ? ' is-legendary' : ''}">${escapeHtml(entry.statusLabel || entry.status)}</span>
      </div>
      <div class="live-replay-panel__mini-grid">
        ${renderStat(primaryLabel, primaryValue)}
        ${renderStat(secondaryLabel, secondaryValue)}
        ${renderStat('風格契合', entry.styleTrendFit != null ? String(entry.styleTrendFit) : '未提供')}
      </div>
    </button>
  `;
}

function renderDetail(entry, blockers = [], gameState = null) {
return entry.lane === 'upcoming' ? renderUpcomingDetail(entry, blockers, gameState) : renderSettledDetail(entry);
}

function renderUpcomingDetail(entry, blockers = [], gameState = null) {
  const liveBlockers = blockers.filter((item) => item.tab === 'live');
  const booking = buildBookingSnapshot(gameState, entry);
  return     `
    <div class="live-replay-panel__detail-shell">
      <div class="live-replay-panel__detail-head">
        <div>
          <span class="live-replay-panel__eyebrow">${escapeHtml(entry.laneLabel)} / ${escapeHtml(entry.subtype)} / ${escapeHtml(entry.dateKey)}</span>
          <h3>${escapeHtml(entry.title)}</h3>
          <p>${escapeHtml(entry.venue || '場地未定')} / ${entry.performerCount} 名可上場 / ${entry.blockedCount} 名待處理。</p>
        </div>
        <span class="live-replay-panel__badge is-upcoming">${escapeHtml(entry.statusLabel)}</span>
      </div>

      ${liveBlockers.length ? `<article class="live-replay-panel__timeline-panel"><h4>本頁待處理</h4><div class="live-replay-panel__trace-list">${liveBlockers.map((blocker) => renderEmpty(blocker.label || '待處理', blocker.message || '')).join('')}</div></article>` : ''}

      <article class="live-replay-panel__timeline-panel live-replay-panel__timeline-panel--scene">
        <h4>進場 loading</h4>
        ${renderSimScene({ kind: 'loading', label: '劇場公演進場 / 開演倒數' })}
      </article>

      <div class="live-replay-panel__stat-grid">
        ${renderStat('需求人數', String(entry.requestedCastSize))}
        ${renderStat('目前可上場', String(entry.performerCount))}
        ${renderStat('待處理', String(entry.blockedCount))}
        ${renderStat('風格線', entry.styleDemandLabel || '未提供')}
        ${renderStat('當前契合', entry.planning?.current?.evaluation?.score != null ? String(round1(entry.planning.current.evaluation.score)) : '未提供')}
        ${renderStat('預測契合', entry.planning?.forecast?.evaluation?.score != null ? String(round1(entry.planning.forecast.evaluation.score)) : '未提供')}
      </div>

      ${renderUpcomingPlanning(entry, liveBlockers)}
      ${renderBookingResolver(entry, booking)}

      <article class="live-replay-panel__timeline-panel">
        <h4>可出場檢查</h4>
        <div class="live-replay-panel__trace-list">
          ${entry.steps.map(renderTraceStep).join('')}
        </div>
      </article>

      <article class="live-replay-panel__timeline-panel">
        <h4>目前編成</h4>
        <div class="live-replay-panel__chip-row">
          ${entry.cast.length ? entry.cast.map((member) => `<span class="live-replay-panel__chip">${escapeHtml(member)}</span>`).join('') : '<span class="live-replay-panel__chip">尚未編入成員</span>'}
        </div>
      </article>

      <article class="live-replay-panel__timeline-panel">
        <h4>受阻成員</h4>
        <div class="live-replay-panel__chip-row">
          ${entry.planning?.blockedNames?.length ? entry.planning.blockedNames.map((member) => `<span class="live-replay-panel__chip">${escapeHtml(member)}</span>`).join('') : '<span class="live-replay-panel__chip">目前沒有受阻成員</span>'}
        </div>
      </article>
    </div>
  `;
}

function renderUpcomingPlanning(entry) {
  const planning = entry.planning;
  return `
    <article class="live-replay-panel__timeline-panel live-replay-panel__timeline-panel--planner">
      <div class="live-replay-panel__planner-head">
        <div>
          <h4>風向排人</h4>
          <p>保留原本公演時段，再按當前或下一波風向調整名單。</p>
        </div>
        <div class="live-replay-panel__planner-actions">
          <button type="button" class="live-replay-panel__button" data-action="apply-current-recommendation" data-event-id="${escapeHtml(entry.id)}">套用當前</button>
          <button type="button" class="live-replay-panel__button" data-action="apply-forecast-recommendation" data-event-id="${escapeHtml(entry.id)}">套用預測</button>
          <button type="button" class="live-replay-panel__button" data-tone="secondary" data-action="restore-original-cast" data-event-id="${escapeHtml(entry.id)}">還原</button>
        </div>
      </div>
      <div class="live-replay-panel__summary-grid live-replay-panel__summary-grid--detail">
        ${renderSummaryCard('可行度', planning?.viabilityStatus || '已排程')}
        ${renderSummaryCard('名單比例', planning?.castRatio ? String(planning.castRatio) : '未提供')}
        ${renderSummaryCard('支援扣分', signed(planning?.supportPenalty || 0))}
        ${renderSummaryCard('預測風向', planning?.forecast?.displayTrendLabel || '未提供')}
      </div>
      <div class="live-replay-panel__recommend-grid">
        ${renderRecommendationCard(planning?.current, 'current')}
        ${renderRecommendationCard(planning?.forecast, 'forecast')}
      </div>
    </article>
  `;
}

function renderBookingResolver(entry, booking) {
  return `
    <article class="live-replay-panel__timeline-panel live-replay-panel__timeline-panel--booking">
      <div class="live-replay-panel__planner-head">
        <div>
          <h4>名單調整</h4>
          <p>公演結算前先替換待處理成員、鎖定中心位，並把高風險個案交給保健室或練習室。</p>
        </div>
        <div class="live-replay-panel__planner-actions">
          <button type="button" class="live-replay-panel__button" data-action="trim-blocked-cast" data-event-id="${escapeHtml(entry.id)}">移除待處理成員</button>
          <button type="button" class="live-replay-panel__button" data-tone="secondary" data-action="open-planner" data-event-id="${escapeHtml(entry.id)}">打開一週安排</button>
        </div>
      </div>

      <div class="live-replay-panel__summary-grid live-replay-panel__summary-grid--detail">
        ${renderSummaryCard('已選成員', `${booking.selectedCount} / ${booking.requestedCount}`)}
        ${renderSummaryCard('最低人數', String(booking.minimumCast))}
        ${renderSummaryCard('待處理成員', String(booking.blockedCount))}
        ${renderSummaryCard('候補人數', String(booking.availableBench.length))}
      </div>

      <div class="live-replay-panel__booking-columns">
        <div class="live-replay-panel__booking-column">
          <div class="live-replay-panel__section-head">
            <div>
              <h4>目前名單</h4>
              <p>${escapeHtml(booking.centerName ? `中心位：${booking.centerName}` : '尚未鎖定中心位。')}</p>
            </div>
            <span class="live-replay-panel__badge">${escapeHtml(booking.viabilityLabel)}</span>
          </div>
          <div class="live-replay-panel__booking-grid">
            ${booking.currentCast.length
                ? booking.currentCast.map((member) => renderBookingMemberCard(entry.id, member, true)).join('')
                : renderEmpty('尚未選成員。', '可以從候補名單加入，或者套用上方風向推薦。')}
          </div>
        </div>

        <div class="live-replay-panel__booking-column">
          <div class="live-replay-panel__section-head">
            <div>
              <h4>候補名單</h4>
              <p>${escapeHtml(booking.reserveCopy)}</p>
            </div>
          </div>
          <div class="live-replay-panel__booking-grid">
            ${booking.availableBench.length
              ? booking.availableBench.map((member) => renderBookingMemberCard(entry.id, member, false)).join('')
              : renderEmpty('暫時沒有候補。', '目前名單已滿，或者其他成員都未能上場。')}
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderBookingMemberCard(eventId, member, inCast) {
  return `
    <article class="live-replay-panel__booking-card ${member.available ? '' : 'is-risk'}${member.isCenter ? ' is-center' : ''}">
      <div class="live-replay-panel__planner-top">
        <div>
          <strong>${escapeHtml(member.name)}</strong>
          <p>${escapeHtml(member.subtitle)}</p>
        </div>
        <span class="live-replay-panel__badge ${member.available ? 'is-upcoming' : 'is-forecast'}">${escapeHtml(member.statusLabel)}</span>
      </div>

      <div class="live-replay-panel__chip-row">
        ${member.tags.map((tag) => `<span class="live-replay-panel__chip">${escapeHtml(tag)}</span>`).join('')}
      </div>

      <div class="live-replay-panel__mini-grid">
        ${renderStat('體力', String(member.stamina))}
        ${renderStat('疲勞', String(member.hiddenFatigue))}
        ${renderStat('傷病', String(member.injuryDays))}
      </div>

      <div class="live-replay-panel__planner-actions">
        <button type="button" class="live-replay-panel__button" data-action="toggle-cast-member" data-event-id="${escapeHtml(eventId)}" data-member-id="${escapeHtml(member.id)}">${escapeHtml(inCast ? '移除' : '加入')}</button>
        <button type="button" class="live-replay-panel__button" data-tone="secondary" data-action="set-center-member" data-event-id="${escapeHtml(eventId)}" data-member-id="${escapeHtml(member.id)}">設為中心位</button>
        ${member.needsMedical ? `<button type="button" class="live-replay-panel__button" data-tone="secondary" data-action="open-medical-member" data-member-id="${escapeHtml(member.id)}">保健室</button>` : ''}
        ${member.needsTraining ? `<button type="button" class="live-replay-panel__button" data-tone="secondary" data-action="open-training-member" data-member-id="${escapeHtml(member.id)}">練習室</button>` : ''}
      </div>
    </article>
  `;
}

function renderRecommendationCard(recommendation, mode) {
  if (!recommendation) {
    return `<div class="live-replay-panel__recommend-card">${renderEmpty('目前沒有推薦編成', '這條風格線暫時無法生成可用的公演排人建議。')}</div>`;
  }
  return     `
    <div class="live-replay-panel__recommend-card ${mode === 'forecast' ? 'is-forecast' : 'is-current'}">
      <div class="live-replay-panel__planner-top">
        <div>
          <strong>${escapeHtml(mode === 'forecast' ? '預測風格線' : '當前風格線')}</strong>
          <p>${escapeHtml(recommendation.displayTrendLabel)}</p>
        </div>
        <span class="live-replay-panel__badge is-${escapeHtml(mode)}">契合 ${escapeHtml(String(round1(recommendation.evaluation.score)))}</span>
      </div>
      <div class="live-replay-panel__chip-row">
        ${recommendation.castNames.length ? recommendation.castNames.map((member) => `<span class="live-replay-panel__chip">${escapeHtml(member)}</span>`).join('') : '<span class="live-replay-panel__chip">沒有推薦成員</span>'}
      </div>
      <p class="live-replay-panel__planner-copy">中心位：${escapeHtml(recommendation.centerName || '未提供')} / ${escapeHtml(recommendation.evaluation.notes?.[0] || '這組編成會更貼近目前選定的公演風格線。')}</p>
    </div>
  `;
}

function renderSettledDetail(entry) {
  return `
    <div class="live-replay-panel__detail-shell">
      <div class="live-replay-panel__detail-head">
        <div>
          <span class="live-replay-panel__eyebrow">${escapeHtml(entry.subtype)} / ${escapeHtml(entry.dateKey)}</span>
          <h3>${escapeHtml(entry.title)}</h3>
          <p>${escapeHtml(entry.status)} / ${entry.performerCount} 名上場 / ${entry.blockedCount} 名待處理。</p>
        </div>
        <div class="live-replay-panel__pill-row">
          ${entry.summaryPills.map((pill) => `<span class="live-replay-panel__pill">${escapeHtml(pill)}</span>`).join('')}
        </div>
      </div>

      <article class="live-replay-panel__timeline-panel live-replay-panel__timeline-panel--scene">
        <h4>舞台重播</h4>
        ${renderSimScene({ kind: 'stage', label: entry.legendary ? '傳說級公演重播' : '劇場公演重播' })}
      </article>

      <div class="live-replay-panel__stat-grid">
        ${renderStat('基礎品質', String(entry.baseQuality))}
        ${renderStat('最終品質', String(entry.quality))}
        ${renderStat('風向', entry.styleDemandLabel || '未提供')}
        ${renderStat('適配', entry.styleTrendFit ? String(entry.styleTrendFit) : '未提供')}
        ${renderStat('入場', entry.attendance.toLocaleString('en-US'))}
        ${renderStat('入場率', `${entry.attendanceRate}%`)}
        ${renderStat('收支', formatYen(entry.finance.net))}
        ${renderStat('信任變化', signed(entry.fanImpact.fanTrust))}
      </div>

      <article class="live-replay-panel__timeline-panel">
        <h4>品質變化</h4>
        <div class="live-replay-panel__timeline-strip">
          ${entry.qualityTimeline.map(renderTimelineStep).join('')}
        </div>
      </article>

      <article class="live-replay-panel__timeline-panel">
        <h4>Incident diff</h4>
        <div class="live-replay-panel__diff-grid">
          ${entry.diffRows.length ? entry.diffRows.map(renderDiffRow).join('') : renderEmpty('No aggregate diff recorded.', 'This show resolved without any incident delta worth charting.')}
        </div>
      </article>

      <div class="live-replay-panel__incident-stack">
        ${entry.incidents.length ? entry.incidents.map(renderIncidentCard).join('') : renderEmpty('No incident cards recorded.', 'This live settled cleanly without any special replay event.')}
      </div>
    </div>
  `;
}

function renderTraceStep(step) {
  return `
    <div class="live-replay-panel__trace-step is-${escapeHtml(step.tone || 'neutral')}">
      <strong>${escapeHtml(step.label)}</strong>
      <p>${escapeHtml(step.detail)}</p>
    </div>
  `;
}

function renderTimelineStep(step) {
  const width = `${Math.max(8, Math.min(100, round1(step.value / 150 * 100)))}%`;
  const toneClass = step.delta > 0 ? 'is-positive' : step.delta < 0 ? 'is-negative' : '';
  return `
    <div class="live-replay-panel__timeline-step ${toneClass}">
      <div class="live-replay-panel__timeline-top">
        <strong>${escapeHtml(step.label)}</strong>
        <span>${escapeHtml(signed(step.delta))}</span>
      </div>
      <div class="live-replay-panel__timeline-bar"><span style="width:${width}"></span></div>
      <p>${escapeHtml(String(step.value))}</p>
    </div>
  `;
}

function renderDiffRow(row) {
  const magnitude = Math.min(100, Math.max(8, Math.round(Math.abs(row.value) / row.scale * 100)));
  const toneClass = row.value > 0 ? 'is-positive' : 'is-negative';
  return `
    <div class="live-replay-panel__diff-row ${toneClass}">
      <span>${escapeHtml(row.label)}</span>
      <div class="live-replay-panel__diff-bar"><span style="width:${magnitude}%"></span></div>
      <strong>${escapeHtml(signed(row.value))}</strong>
    </div>
  `;
}

function renderIncidentCard(incident) {
  const toneClass = incident.qualityDelta > 0 || incident.outcome === 'success'
    ? 'is-positive'
    : incident.qualityDelta < 0 || incident.outcome === 'failure'
      ? 'is-negative'
      : '';
  const subtitle = [incident.subject, `${incident.severity}`, signed(incident.qualityDelta)].filter(Boolean).join(' / ');
  const modifierChips = [
    incident.modifiers.trust ? `信任 ${signed(incident.modifiers.trust)}` : '',
    incident.modifiers.goodwill ? `好感 ${signed(incident.modifiers.goodwill)}` : '',
    incident.modifiers.reputation ? `評價 ${signed(incident.modifiers.reputation)}` : '',
    incident.modifiers.morale ? `士氣 ${signed(incident.modifiers.morale)}` : '',
    incident.modifiers.attendance ? `入場 ${signed(incident.modifiers.attendance)}` : '',
  ].filter(Boolean);
  return `
    <article class="live-replay-panel__incident-card ${toneClass}">
      <div class="live-replay-panel__incident-head">
        <div>
          <h4>${escapeHtml(incident.label)}</h4>
          <p>${escapeHtml(subtitle || incident.outcome)}</p>
        </div>
        <span class="live-replay-panel__badge">${escapeHtml(incident.outcome)}</span>
      </div>
      <p>${escapeHtml(incident.summary)}</p>
      ${modifierChips.length ? `<div class="live-replay-panel__chip-row">${modifierChips.map((chip) => `<span class="live-replay-panel__chip">${escapeHtml(chip)}</span>`).join('')}</div>` : ''}
    </article>
  `;
}

function renderStat(label, value) {
  return `<div class="live-replay-panel__stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderSummaryCard(label, value) {
  return `<div class="live-replay-panel__summary-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function renderEmpty(title, note) {
  return `<div class="live-replay-panel__empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(note)}</p></div>`;
}

function resolveCastNames(gameState, memberIds = []) {
  return normalizeIds(memberIds)
    .map((memberId) => resolveMemberName(gameState, memberId))
    .filter(Boolean);
}

function resolveRequestedCastIds(entry = {}) {
  const requestedIds = normalizeIds(entry?.requestedMemberIds);
  const memberIds = normalizeIds(entry?.memberIds);
  if (!requestedIds.length) return memberIds;
  if (!memberIds.length) return requestedIds;
  return requestedIds.join('|') === memberIds.join('|') ? requestedIds : memberIds;
}

function ensureOriginalCastSnapshot(entry = {}) {
  if (!entry.metadata || typeof entry.metadata !== 'object') entry.metadata = {};
  const requestedIds = resolveRequestedCastIds(entry);
  if (!Array.isArray(entry.metadata.originalRequestedMemberIds)) {
    entry.metadata.originalRequestedMemberIds = [...requestedIds];
  }
  if (!Array.isArray(entry.metadata.originalMemberIds)) {
    entry.metadata.originalMemberIds = [...requestedIds];
  }
  if (!Array.isArray(entry.metadata.originalMemberNames)) {
    entry.metadata.originalMemberNames = normalizeNameList(entry.memberNames);
  }
  if (entry.metadata.originalCastSize == null) {
    entry.metadata.originalCastSize = Math.max(1, Math.round(num(entry.castSize, requestedIds.length, 1)));
  }
  if (entry.metadata.originalCenterId == null) {
    entry.metadata.originalCenterId = clean(entry.centerId || entry.metadata.centerId);
  }
  if (!Array.isArray(entry.metadata.originalFrontIds)) {
    entry.metadata.originalFrontIds = normalizeIds(entry.frontIds || entry.metadata.frontIds);
  }
  if (entry.metadata.originalStyleDemand == null && entry.metadata.styleDemand) {
    entry.metadata.originalStyleDemand = clonePlain(entry.metadata.styleDemand);
  }
}

function writeLiveCast(gameState, entry, memberIds, options = {}) {
  if (!entry.metadata || typeof entry.metadata !== 'object') entry.metadata = {};
  const nextIds = uniqueIds(memberIds);
  const currentCastSize = Math.max(1, Math.round(num(entry.castSize, nextIds.length, 1)));
  const nextCastSize = Math.max(
    Math.round(num(options.castSize, currentCastSize)),
    nextIds.length,
    nextIds.length ? 1 : 0
  );
  const requestedNames = nextIds.map((memberId) => resolveMemberName(gameState, memberId)).filter(Boolean);
  const centerId = nextIds.includes(clean(options.centerId))
    ? clean(options.centerId)
    : nextIds.includes(clean(entry.centerId))
      ? clean(entry.centerId)
      : nextIds[0] || '';
  const frontIds = uniqueIds(
    options.frontIds?.length
      ? options.frontIds
      : buildFrontIds(nextIds, centerId, entry.frontIds || entry.metadata.frontIds)
  ).filter((memberId) => nextIds.includes(memberId)).slice(0, Math.min(4, nextIds.length));

  entry.requestedMemberIds = [...nextIds];
  entry.memberIds = [...nextIds];
  entry.memberNames = requestedNames;
  entry.castSize = nextCastSize;
  entry.centerId = centerId;
  entry.frontIds = [...frontIds];
  entry.metadata.centerId = centerId;
  entry.metadata.frontIds = [...frontIds];
  entry.metadata.liveCastSource = clean(options.source) || 'manual';
  entry.metadata.styleTrendPolicy = clean(options.policy) || 'manual';
  entry.metadata.lastCastEditedAt = new Date().toISOString();

  if (options.styleDemand === null) {
    delete entry.metadata.styleDemand;
  } else if (options.styleDemand) {
    entry.metadata.styleDemand = clonePlain(options.styleDemand);
  }
}

function buildFrontIds(memberIds = [], centerId = '', existing = []) {
  const ids = uniqueIds([centerId, ...normalizeIds(existing), ...normalizeIds(memberIds)]);
  return ids.filter(Boolean).slice(0, Math.min(4, normalizeIds(memberIds).length));
}

function resolveLiveProfile(entry = {}) {
  return LIVE_TYPE_PROFILE[clean(entry?.subtype)] || LIVE_TYPE_PROFILE.generic;
}

function resolveUiMinimumCast(profile = LIVE_TYPE_PROFILE.generic, requestedCount = 0) {
  const minimum = Math.max(1, Math.round(num(profile?.minCast, 1)));
  const requested = Math.max(1, Math.round(num(requestedCount, minimum)));
  return Math.min(requested, minimum);
}

function formatAvailabilityLabel(reason) {
  switch (clean(reason)) {
    case 'injured':
      return 'Injured';
    case 'locked':
      return 'Locked';
    case 'inactive':
      return 'Inactive';
    case 'staminaTooLow':
      return '體力低';
    case 'fatigueTooHigh':
      return '疲勞高';
    case 'hiddenFatigueTooHigh':
      return '隱性疲勞高';
    case 'medicalRecovery':
      return 'Recovery';
    case 'sameDayConflict':
      return '撞期';
    default:
      return clean(reason) || '待處理';
  }
}

function formatAvailabilityReasons(reasons = []) {
  const labels = uniqueIds((Array.isArray(reasons) ? reasons : []).map(formatAvailabilityLabel));
  return labels.length ? labels.slice(0, 2).join(' / ') : 'ready';
}

function normalizeNameList(value) {
  return (Array.isArray(value) ? value : [value])
    .map((item) => clean(item))
    .filter(Boolean);
}

function resolveMemberName(gameState, memberId) {
  const member = getMember(gameState, memberId);
  return clean(member?.profile?.name_ja || member?.displayName || member?.profile?.nickname || memberId);
}

function normalizeIds(value) {
  return (Array.isArray(value) ? value : [value])
    .map((item) => {
      if (typeof item === 'string' || typeof item === 'number') return clean(item);
      if (item && typeof item === 'object') return clean(item.memberId || item.id || item.value);
      return '';
    })
    .filter(Boolean);
}

function uniqueIds(value) {
  return [...new Set(normalizeIds(value))];
}

function clonePlain(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function normalizeBlockers(value) {
  return (Array.isArray(value) ? value : [])
    .map((item) => ({
      id: clean(item?.id),
      tab: clean(item?.targetTab || item?.tab),
      label: clean(item?.label),
      message: clean(item?.message),
    }))
    .filter((item) => item.id || item.tab || item.label || item.message);
}

function signed(value) {
  const amount = round1(num(value, 0));
  if (!amount) return '0';
  return amount > 0 ? `+${amount}` : String(amount);
}

function formatYen(value) {
  return `JPY ${Math.round(num(value, 0)).toLocaleString('en-US')}`;
}

function resolveElement(target, documentRef = globalThis.document) {
  if (target?.replaceChildren) return target;
  if (typeof target === 'string' && documentRef?.querySelector) return documentRef.querySelector(target);
  return null;
}

function clean(value) {
  return String(value ?? '').trim();
}

function num(...values) {
  for (const value of values) {
    if (value === null && values.length === 1) return null;
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return 0;
}

function round1(value) {
  return Math.round(num(value, 0) * 10) / 10;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default {
  LIVE_REPLAY_PANEL_VERSION,
  ensureLiveReplayPanelStyles,
  createLiveReplayPanel,
};
