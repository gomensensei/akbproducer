/**
 * AKB48 Manager / AKB Producer
 * engine/crisisEngine.js
 *
 * Crisis vertical slice:
 * 1. 在 weekly tick 期間根據現況派發急件到 inbox
 * 2. 讓 inbox 可以即時對 crisis 作 accept / reject 決策
 * 3. 將 outcome 直接套用到共享 GameState，並寫入歷史
 */

import { memberBirthDate } from './memberAge.js';
import { getMember, listMembers } from '../state/gameState.js';
import { ensureScheduleState } from '../resolver/scheduleResolver.js';
import { applyFanEventImpact } from './fanbaseEngine.js';

export const CRISIS_ENGINE_VERSION = '0.1.0';
export const CRISIS_HISTORY_LIMIT = 180;
export const CRISIS_PENDING_LIMIT = 1;
export const CRISIS_EVENT_COOLDOWN_TICKS = 4;

const CRISIS_CATALOG_RAW = await loadCrisisCatalog();
export const CRISIS_EVENT_CATALOG = Object.freeze(normalizeCrisisCatalog(CRISIS_CATALOG_RAW));

export function runCrisisPhase(gameState, context = {}, report = {}) {
  ensureCrisisState(gameState);
  if (!report.stats || typeof report.stats !== 'object') report.stats = {};
  if (!Array.isArray(report.warnings)) report.warnings = [];

  const snapshot = buildCrisisSnapshot(gameState);
  const pending = getPendingCrisisEntries(gameState);
  const rng = resolveRng(context?.rng);
  const candidates = buildCrisisCandidates(gameState, snapshot, context, rng);

  let queuedEntry = null;
  let skippedByRoll = false;
  let selectedCandidate = null;

  if (pending.length < CRISIS_PENDING_LIMIT && candidates.length > 0) {
    selectedCandidate = weightedPick(
      candidates,
      candidates.map((item) => Math.max(0.01, num(item.score, 0))),
      rng
    );

    const triggerChance = clamp(0.18 + num(selectedCandidate?.score, 0) / 140, 0.15, 0.82);
    if (selectedCandidate && rng.chance(triggerChance)) {
      queuedEntry = queueCrisisEntry(gameState, selectedCandidate, context);
      if (queuedEntry) {
        if (!context.delta || typeof context.delta !== 'object') context.delta = {};
        if (!Array.isArray(context.delta.crisisTriggered)) context.delta.crisisTriggered = [];
        context.delta.crisisTriggered.push(`crisis:${selectedCandidate.event.id}`);
        report.warnings.push(`Crisis queued: ${queuedEntry.title}`);
      }
    } else {
      skippedByRoll = true;
    }
  }

  report.stats = {
    ...(report.stats || {}),
    pendingBeforeTick: pending.length,
    candidateCount: candidates.length,
    queuedCount: queuedEntry ? 1 : 0,
    skippedByRoll,
    queuedEventId: queuedEntry?.metadata?.crisis?.eventId ?? null,
    queuedPriority: num(queuedEntry?.priority, 0),
    topCandidateId: selectedCandidate?.event?.id ?? candidates[0]?.event?.id ?? null,
  };

  return {
    snapshot,
    pending,
    candidates,
    selectedCandidate,
    queuedEntry,
    skippedByRoll,
  };
}

export function isCrisisInboxEntry(entry = {}) {
  const raw = unwrapInboxEntry(entry);
  return clean(raw?.kind).toLowerCase() === 'crisis' || clean(raw?.metadata?.channelType).toLowerCase() === 'crisis';
}

export function acceptCrisisEntry(gameState, entry, options = {}) {
  return resolveCrisisDecision(gameState, entry, 'accepted', options);
}

export function rejectCrisisEntry(gameState, entry, options = {}) {
  return resolveCrisisDecision(gameState, entry, 'rejected', options);
}

export function ensureCrisisState(gameState) {
  if (!gameState || typeof gameState !== 'object') {
    throw new Error('ensureCrisisState() requires a valid gameState.');
  }

  ensureScheduleState(gameState);
  if (!gameState.records) gameState.records = {};
  if (!Array.isArray(gameState.records.crisisHistory)) gameState.records.crisisHistory = [];
  if (!gameState.flags) gameState.flags = {};
  if (!gameState.flags.crisisFlags || typeof gameState.flags.crisisFlags !== 'object') {
    gameState.flags.crisisFlags = {};
  }

  const flags = gameState.flags.crisisFlags;
  if (!flags.cooldowns || typeof flags.cooldowns !== 'object') flags.cooldowns = {};
  if (!flags.runtimeModifiers || typeof flags.runtimeModifiers !== 'object') {
    flags.runtimeModifiers = createEmptyRuntimeModifierState();
  } else {
    flags.runtimeModifiers = {
      ...createEmptyRuntimeModifierState(),
      ...flags.runtimeModifiers,
    };
  }

  return gameState;
}

function resolveCrisisDecision(gameState, entry, decision, options = {}) {
  ensureCrisisState(gameState);

  const raw = unwrapInboxEntry(entry);
  if (!isCrisisInboxEntry(raw)) return null;

  const crisisMeta = raw?.metadata?.crisis && typeof raw.metadata.crisis === 'object' ? raw.metadata.crisis : {};
  const decisionOptions = normalizeDecisionOptions(
    coerceArray(crisisMeta.options),
    {
      id: clean(crisisMeta.eventId) || clean(raw?.id),
      category: clean(crisisMeta.category),
      title: clean(raw?.title),
      description: clean(raw?.metadata?.offerSummary),
    },
    {
      score: num(crisisMeta.score, 0),
      primaryMemberId: clean(crisisMeta.primaryMemberId),
      affectedMemberIds: coerceArray(crisisMeta.affectedMemberIds).map((item) => clean(item)).filter(Boolean),
    }
  );

  const optionId = decision === 'accepted' ? clean(crisisMeta.acceptOptionId) : clean(crisisMeta.rejectOptionId);
  const option =
    decisionOptions.find((item) => clean(item.id) === optionId) ||
    decisionOptions[decision === 'accepted' ? 0 : 1] ||
    decisionOptions[0];

  const rng = resolveRng(options?.rng);
  const costSummary = applyOptionCost(gameState, raw, option);
  const outcome = resolveOutcome(gameState, raw, option, rng);
  const effectSummary = applyOutcomeEffects(gameState, raw, outcome);

  removeInboxEntry(gameState, raw.id);
  recordCrisisResolution(gameState, raw, {
    decision,
    option,
    outcome,
    costSummary,
    effectSummary,
  });

  return {
    decision,
    entry: raw,
    option,
    outcome,
    costSummary,
    effectSummary,
  };
}

function buildCrisisCandidates(gameState, snapshot, context = {}, rng = resolveRng()) {
  const tick = currentTick(gameState);
  const cooldowns = gameState?.flags?.crisisFlags?.cooldowns ?? {};

  return CRISIS_EVENT_CATALOG
    .map((event) => {
      const cooldownUntil = num(cooldowns[event.id], -1);
      if (cooldownUntil > tick) return null;

      const trigger = evaluateTrigger(event, snapshot, rng);
      if (!trigger || num(trigger.score, 0) < 16) return null;

      return {
        event,
        triggerType: clean(event?.triggerConditions?.type),
        score: round2(trigger.score),
        primaryMemberId: clean(trigger.primaryMemberId),
        affectedMemberIds: uniqueStrings(trigger.affectedMemberIds),
        reasonLines: uniqueStrings(trigger.reasonLines),
        severity: resolveSeverityLabel(trigger.score),
        currentTick: tick,
        currentDate: clean(gameState?.meta?.date),
      };
    })
    .filter(Boolean)
    .sort((left, right) => num(right.score, 0) - num(left.score, 0));
}

function evaluateTrigger(event, snapshot, rng) {
  const triggerType = clean(event?.triggerConditions?.type);
  const topMember = snapshot.topMembers[0] ?? null;
  const projectCenter = snapshot.projectCenter ?? topMember;
  const neglectedVeteran = snapshot.neglectedVeterans[0] ?? null;
  const topRiskMember = snapshot.topGraduationRiskMembers[0];
  const lowPopularityVeteran = snapshot.lowPopularityVeterans[0] ?? neglectedVeteran;
  const excludedPopular = snapshot.excludedPopularMembers[0] ?? null;
  const jobMember = snapshot.overworkedJobMembers[0] ?? snapshot.topMembers.find(member => snapshot.pendingJobs.some(job => job.memberIds?.includes(member.id)));

  switch (triggerType) {
    case 'live_understudy_needed': {
      const tired = new Set(snapshot.overworkedMembers.map(member => member.id));
      for (const bill of snapshot.upcomingLives.filter(show => show.subtype === 'theater')) {
        const absent = (bill.requestedMemberIds ?? bill.memberIds ?? []).find(id => tired.has(id));
        const colleague = bill.memberIds?.find(id => !tired.has(id));
        if (absent && colleague) {
          return {
            score: 38,
            primaryMemberId: colleague,
            affectedMemberIds: [colleague],
            reasonLines: [bill.dateKey + '《' + bill.title + '》原排陣容要試一次缺位走線。'],
          };
        }
      }
      return null;
    }

    case 'random_live_hazard':
    case 'equipment_failure': {
      const required = triggerType === 'random_live_hazard' ? 2 : 1;
      const bill = snapshot.upcomingLives.find(show => show.memberIds?.length >= required &&
        ['theater', 'concert', 'dome'].includes(show.subtype));
      if (!bill) return null;
      return {
        score: 20 + snapshot.upcomingLives.length * 3 + rng.next() * 5,
        primaryMemberId: bill.memberIds[0],
        affectedMemberIds: bill.memberIds.slice(0, required),
        reasonLines: [bill.dateKey + '《' + bill.title + '》要喺下一節綵排再對一次。'],
      };
    }

    case 'single_recording_phase':
      if (clean(snapshot.currentProject?.phase) !== 'recording') return null;
      return {
        score: 30 + resolvePressureScore(projectCenter) * 0.22,
        primaryMemberId: projectCenter?.id,
        affectedMemberIds: [projectCenter?.id],
        reasonLines: [
          `目前單曲正處於錄音期。`,
        ],
      };

    case 'single_production_whim':
      if (!snapshot.currentProject || !['planning', 'mv'].includes(clean(snapshot.currentProject?.phase))) return null;
      return {
        score: 23 + Math.max(0, num(snapshot.global?.boardTrust, 55) - 45) * 0.22 + rng.next() * 5,
        primaryMemberId: projectCenter?.id,
        affectedMemberIds: [projectCenter?.id],
        reasonLines: [
          `單曲企劃正處於 ${clean(snapshot.currentProject?.phase) || '規劃'} 階段。`,
          `製作組要趕喺定稿前覆攝影師。`,
        ],
      };

    case 'generation_gap_high':
      if (snapshot.veterans.length === 0 || snapshot.rookies.length === 0) return null;
      return {
        score:
          18 +
          Math.abs(snapshot.veteranAverageGeneration - snapshot.rookieAverageGeneration) * 0.8 +
          Math.max(0, 65 - snapshot.veteranAverageLoyalty) * 0.18 +
          Math.max(0, 70 - snapshot.rookieAverageMorale) * 0.14,
        primaryMemberId: snapshot.rookies[0]?.id,
        affectedMemberIds: [snapshot.veterans[0]?.id, snapshot.rookies[0]?.id],
        reasonLines: [
          '遲收工嗰組返嚟先發現冇熱飯，要對一對兩更留咗幾多盒。',
        ],
      };

    case 'veteran_neglected':
      if (!neglectedVeteran) return null;
      return {
        score: 22 + num(neglectedVeteran?.status?.graduationRisk, 0) * 0.28 + Math.max(0, 55 - num(neglectedVeteran?.status?.loyalty, 75)) * 0.25,
        primaryMemberId: neglectedVeteran.id,
        affectedMemberIds: [neglectedVeteran.id],
        reasonLines: [
          `${resolveMemberName(neglectedVeteran)} 同另一組收到重疊嘅化妝時段。`,
        ],
      };

    case 'random_backstage':
      return {
        score: 15 + snapshot.rookies.length * 1.4 + rng.next() * 9,
        primaryMemberId: snapshot.rookies[0]?.id || topMember?.id,
        affectedMemberIds: [snapshot.rookies[0]?.id || topMember?.id],
        reasonLines: [
          `休息室得一個遙控器，兩組都要用。`,
        ],
      };

    case 'member_birthday_working':
      for (const entry of [...snapshot.upcomingLives, ...snapshot.pendingJobs]) {
        if (!entry.dateKey) continue;
        const person = snapshot.topMembers.find(member => entry.memberIds?.includes(member.id) &&
          memberBirthDate(member)?.slice(5, 10) === entry.dateKey.slice(5, 10));
        if (person) {
          return {
            score: 27,
            primaryMemberId: person.id,
            affectedMemberIds: [person.id],
            reasonLines: [entry.dateKey + ' · ' + resolveMemberName(person) + '生日嗰日有工作安排。'],
          };
        }
      }
      return null;

    case 'random_flavor':
      return {
        score: 12 + Math.max(0, num(snapshot.global?.reputation, 65) - 55) * 0.12 + rng.next() * 11,
        primaryMemberId: topMember?.id,
        affectedMemberIds: [topMember?.id],
        reasonLines: [
          `夜更喺交更簿留低咗時間，等日更跟進。`,
        ],
      };

    case 'random_planning':
      if (!snapshot.currentProject && snapshot.upcomingLives.length === 0) return null;
      return {
        score: 16 + (snapshot.currentProject ? 6 : 0) + snapshot.upcomingLives.length * 1.6 + rng.next() * 7,
        primaryMemberId: projectCenter?.id,
        affectedMemberIds: [projectCenter?.id],
        reasonLines: [
          `宣傳片仲有兩條聲軌，今週要交剪接。`,
        ],
      };

    case 'handshake_high_dd_ratio':
      if (!snapshot.handshakeMember) return null;
      if ((!snapshot.handshakeQueueCount && snapshot.handshakeIntensity < 55) || snapshot.ddRatio < 0.16) return null;
      return {
        score: 22 + snapshot.handshakeIntensity * 0.18 + snapshot.ddRatio * 90,
        primaryMemberId: snapshot.handshakeMember.id,
        affectedMemberIds: [snapshot.handshakeMember.id],
        reasonLines: [
          `握手強度 ${round1(snapshot.handshakeIntensity)}，DD 比例 ${round1(snapshot.ddRatio * 100)}%。`,
        ],
      };

    case 'handshake_event':
      if (!snapshot.handshakeMember) return null;
      if (snapshot.handshakeIntensity < 35 && snapshot.handshakeQueueCount === 0) return null;
      return {
        score: 18 + snapshot.handshakeIntensity * 0.2 + snapshot.handshakeQueueCount * 4,
        primaryMemberId: snapshot.handshakeMember.id,
        affectedMemberIds: [snapshot.handshakeMember.id],
        reasonLines: [
          `見面時間有限，成員想揀一句自己講得出口嘅招呼。`,
        ],
      };

    case 'handshake_extreme_gap':
      if (!snapshot.handshakeMember) return null;
      if (snapshot.handshakeIntensity < 60 || snapshot.topGap < 8) return null;
      return {
        score: 24 + snapshot.topGap * 0.9 + snapshot.handshakeIntensity * 0.16,
        primaryMemberId: snapshot.handshakeMember.id,
        affectedMemberIds: [snapshot.handshakeMember.id],
        reasonLines: [
          `兩條列等候時間唔同，場務要交代清楚邊條列用邊張券。`,
        ],
      };

    case 'senbatsu_drop_popular':
      if (!excludedPopular) return null;
      return {
        score: 26 + memberHeatScore(excludedPopular) * 0.12 + num(excludedPopular?.status?.graduationRisk, 0) * 0.18,
        primaryMemberId: excludedPopular.id,
        affectedMemberIds: [excludedPopular.id],
        reasonLines: [
          `${resolveMemberName(excludedPopular)} 未入最近發行嘅表題曲名單。`,
        ],
      };

    case 'random_whale':
      if (!snapshot.hasGoodsProject) return null;
      return {
        score: 12 + Math.max(0, 65 - num(snapshot.global?.fanTrust, 72)) * 0.22 + rng.next() * 9,
        primaryMemberId: snapshot.topMembers[0]?.id,
        affectedMemberIds: [snapshot.topMembers[0]?.id],
        reasonLines: [
          `商品部想喺覆團購查詢之前，先確認散客可訂數量。`,
        ],
      };

    case 'fake_scandal': {
      const speaker = snapshot.interviewMember;
      if (!speaker) return null;
      return {
        score: 20 + memberHeatScore(speaker) * 0.34,
        primaryMemberId: speaker.id,
        affectedMemberIds: [speaker.id],
        reasonLines: [resolveMemberName(speaker) + '最近完成節目錄製，公關先同本人對清上下文。'],
      };
    }

    case 'job_injury_hazard':
      if (!jobMember) return null;
      return {
        score: 22 + snapshot.pendingJobs.length * 3 + resolveFatigueScore(jobMember) * 0.2,
        primaryMemberId: jobMember.id,
        affectedMemberIds: [jobMember.id],
        reasonLines: [
          `仍有 ${snapshot.pendingJobs.length} 件工作待處理，今次對稿要同已排工作嘅成員確認。`,
        ],
      };

    case 'top_member_graduation':
      if (!topRiskMember) return null;
      return {
        score: 28 + num(topRiskMember?.status?.graduationRisk, 0) * 0.34 + Math.max(0, 55 - num(topRiskMember?.status?.loyalty, 75)) * 0.32,
        primaryMemberId: topRiskMember.id,
        affectedMemberIds: [topRiskMember.id],
        reasonLines: [
          `${resolveMemberName(topRiskMember)} 嘅紀念冊仍然係內部樣本，日期未定。`,
        ],
      };

    case 'veteran_low_popularity':
      if (!lowPopularityVeteran) return null;
      return {
        score: 17 + Math.max(0, 42 - memberHeatScore(lowPopularityVeteran)) * 0.3 + Math.max(0, 60 - num(lowPopularityVeteran?.status?.morale, 80)) * 0.18,
        primaryMemberId: lowPopularityVeteran.id,
        affectedMemberIds: [lowPopularityVeteran.id],
        reasonLines: [
          `${resolveMemberName(lowPopularityVeteran)} 有份帶練習，財務想知下季應預幾多堂。`,
        ],
      };

    default:
      return null;
  }
}

function buildCrisisSnapshot(gameState) {
  const members = listMembers(gameState);
  const currentProject = gameState?.singles?.currentProject ?? null;
  const projectMemberIds = getProjectMemberIds(currentProject);
  const released = gameState.records?.singleHistory?.findLast(row => row.senbatsuIds?.length &&
    row.settledAtTick <= currentTick(gameState) && currentTick(gameState)-row.settledAtTick <= 4);
  const releasedCast = new Set(released?.senbatsuIds);
  const projectMembers = projectMemberIds.map((id) => getMember(gameState, id)).filter(Boolean);
  const topMembers = [...members].sort((left, right) => memberHeatScore(right) - memberHeatScore(left));
  const veterans = members.filter((member) => isVeteran(member));
  const rookies = members.filter((member) => isRookie(member));
  const upcomingLives = coerceArray(gameState?.schedules?.upcomingLives);
  const pendingJobs = coerceArray(gameState?.schedules?.pendingJobs);
  const allScheduledMemberIds = new Set(
    uniqueStrings(
      upcomingLives.flatMap((entry) => coerceArray(entry?.memberIds))
        .concat(pendingJobs.flatMap((entry) => coerceArray(entry?.memberIds)))
    )
  );
  const overworkedMembers = [...members]
    .filter((member) => resolveFatigueScore(member) >= 52 || num(member?.status?.injuryDays, 0) > 0)
    .sort((left, right) => resolveFatigueScore(right) - resolveFatigueScore(left));
  const neglectedVeterans = [...veterans]
    .sort((left, right) => resolveNeglectScore(right) - resolveNeglectScore(left))
    .filter((member) => resolveNeglectScore(member) >= 28);
  const lowPopularityVeterans = [...veterans]
    .sort((left, right) => resolveLowPopularityVeteranScore(right) - resolveLowPopularityVeteranScore(left))
    .filter((member) => resolveLowPopularityVeteranScore(member) >= 18);
  const topGraduationRiskMembers = [...topMembers]
    .filter((member) => num(member?.status?.graduationRisk, 0) >= 30 || num(member?.status?.loyalty, 75) <= 55)
    .sort((left, right) => resolveTopMemberExitScore(right) - resolveTopMemberExitScore(left));
  const excludedPopularMembers = topMembers.filter(member => released && !releasedCast.has(member.id));
  const pendingJobMemberSet = new Set(uniqueStrings(pendingJobs.flatMap((entry) => coerceArray(entry?.memberIds))));
  const overworkedJobMembers = overworkedMembers.filter((member) => pendingJobMemberSet.has(member.id));
  const projectCenter = getMember(gameState, resolveProjectCenterId(currentProject)) ?? projectMembers[0] ?? topMembers[0] ?? null;
  const segmentTotal = sumFanSegments(gameState);
  const ddRatio = segmentTotal > 0 ? num(gameState?.fanbase?.segments?.dd?.size, 0) / segmentTotal : 0;
  const handshakeBookings = [...upcomingLives, ...pendingJobs].filter(entry => entry.subtype === 'handshake');
  const handshakeQueueCount = handshakeBookings.length;
  const handshakeIntensity = released?.handshakeOutcome?.lineupSize > 0 ? num(released.handshakeOutcome.intensity, 0) : 0;
  const handshakeCast = new Set(handshakeBookings.flatMap(entry => entry.memberIds ?? []));
  if (handshakeIntensity > 0) releasedCast.forEach(id => handshakeCast.add(id));
  const handshakeMembers = topMembers.filter(member => handshakeCast.has(member.id));
  const topGap = handshakeMembers.length >= 2 ? memberHeatScore(handshakeMembers[0]) - memberHeatScore(handshakeMembers[1]) : 0;
  const interview = gameState.records?.jobHistory?.findLast(row => row.subtype === 'tv' &&
    ['partial', 'completed'].includes(row.status) && row.memberIds?.length &&
    row.tick <= currentTick(gameState) && currentTick(gameState) - row.tick <= 4);
  return {
    global: gameState?.global ?? {},
    currentProject,
    projectMembers,
    projectCenter,
    topMembers,
    veterans,
    rookies,
    upcomingLives,
    pendingJobs,
    overworkedMembers,
    neglectedVeterans,
    lowPopularityVeterans,
    topGraduationRiskMembers,
    excludedPopularMembers,
    overworkedJobMembers,
    allScheduledMemberIds,
    ddRatio,
    handshakeIntensity,
    handshakeQueueCount,
    handshakeMember: handshakeMembers[0],
    interviewMember: interview && getMember(gameState, interview.memberIds[0]),
    hasGoodsProject: Boolean(gameState.goods?.activeProjects?.length),
    topGap,
    veteranAverageGeneration: average(veterans.map((member) => num(member?.profile?.generationSort, 18))),
    rookieAverageGeneration: average(rookies.map((member) => num(member?.profile?.generationSort, 18))),
    veteranAverageLoyalty: average(veterans.map((member) => num(member?.status?.loyalty, 75))),
    rookieAverageMorale: average(rookies.map((member) => num(member?.status?.morale, 80))),
  };
}

function queueCrisisEntry(gameState, candidate, context = {}) {
  ensureCrisisState(gameState);

  const dateKey = clean(gameState?.meta?.date);
  const tick = currentTick(gameState);
  const event = candidate.event;
  const options = normalizeDecisionOptions(event.options, event, candidate);
  const pendingIds = new Set(getPendingCrisisEntries(gameState).map((entry) => clean(entry?.metadata?.crisis?.eventId || entry?.id)));
  if (pendingIds.has(event.id)) return null;

  const entryId = `crisis_${tick}_${clean(event.id) || Date.now()}`;
  const primaryOption = options[0] ?? createSyntheticAcceptOption(event);
  const rejectOption = options[1] ?? createSyntheticRejectOption(event);
  const priority = Math.max(68, Math.min(95, Math.round(68 + num(candidate.score, 0) * 0.36)));
  const metadata = {
    channelType: 'crisis',
    sourceLabel: clean(event.sender) || '危機處理室',
    sourceTags: uniqueStrings([
      clean(event.category),
      clean(candidate.triggerType),
      '危機',
    ]),
    sourceTagPrimary: 'urgent',
    offerSummary: clean(event.description),
    offerBullets: uniqueStrings(options.map((item) => clean(item.label))),
    timingNote: '今週跟進 · 優先程度 ' + (candidate.severity || '中'),
    riskNote: candidate.reasonLines.join(' / '),
    deadlineLabel: '本週內',
    decisionHint: '請於本週回覆，結果會記入營運紀錄。',
    inboxOnly: true,
    crisis: {
      eventId: clean(event.id),
      triggerType: clean(candidate.triggerType),
      category: clean(event.category),
      categoryLabel: formatCrisisCategory(clean(event.category)),
      generatedAtTick: tick,
      generatedAtDate: dateKey,
      score: round2(candidate.score),
      severity: clean(candidate.severity),
      primaryMemberId: clean(candidate.primaryMemberId),
      affectedMemberIds: uniqueStrings(candidate.affectedMemberIds),
      reasonLines: uniqueStrings(candidate.reasonLines),
      acceptOptionId: clean(primaryOption?.id),
      rejectOptionId: clean(rejectOption?.id),
      acceptLabel: clean(primaryOption?.label),
      rejectLabel: clean(rejectOption?.label),
      options: clonePlain(options),
    },
  };

  const entry = {
    id: entryId,
    kind: 'crisis',
    subtype: 'urgent',
    source: 'crisisEngine',
    title: clean(event.title) || '未命名危機',
    dateKey,
    priority,
    memberIds: uniqueStrings(candidate.affectedMemberIds),
    notes: uniqueStrings(candidate.reasonLines),
    metadata,
  };

  gameState.schedules.inbox.push(entry);
  gameState.flags.crisisFlags.cooldowns[event.id] = tick + (event.id === 'CRS_BKS_007' ? 12 : CRISIS_EVENT_COOLDOWN_TICKS);
  recordQueuedCrisis(gameState, entry);
  trimCrisisHistory(gameState);
  return entry;
}

function recordQueuedCrisis(gameState, entry) {
  const crisisMeta = entry?.metadata?.crisis ?? {};
  gameState.records.crisisHistory.push({
    id: clean(entry?.id),
    eventId: clean(crisisMeta.eventId),
    title: clean(entry?.title),
    status: 'queued',
    priority: num(entry?.priority, 0),
    category: clean(crisisMeta.category),
    triggerType: clean(crisisMeta.triggerType),
    generatedAtTick: num(crisisMeta.generatedAtTick, currentTick(gameState)),
    generatedAtDate: clean(crisisMeta.generatedAtDate || gameState?.meta?.date),
    primaryMemberId: clean(crisisMeta.primaryMemberId),
    affectedMemberIds: uniqueStrings(crisisMeta.affectedMemberIds),
    reasonLines: uniqueStrings(crisisMeta.reasonLines),
  });
}

function recordCrisisResolution(gameState, entry, resolution = {}) {
  const targetId = clean(entry?.id);
  const history = gameState?.records?.crisisHistory ?? [];
  let record = history.find((item) => clean(item?.id) === targetId);

  if (!record) {
    record = {
      id: targetId,
      eventId: clean(entry?.metadata?.crisis?.eventId),
      title: clean(entry?.title),
      status: 'queued',
    };
    history.push(record);
  }

  const option = resolution.option ?? {};
  const outcome = resolution.outcome ?? {};
  record.status = clean(resolution.decision) || 'resolved';
  record.decision = clean(resolution.decision);
  record.optionId = clean(option?.id);
  record.optionLabel = clean(option?.label);
  record.outcomeText = clean(outcome?.resultText);
  record.resolvedAtTick = currentTick(gameState);
  record.resolvedAtDate = clean(gameState?.meta?.date);
  record.costSummary = clonePlain(resolution.costSummary ?? {});
  record.effectSummary = clonePlain(resolution.effectSummary ?? {});
  record.check = clonePlain(outcome?.checkInfo ?? null);

  trimCrisisHistory(gameState);
}

function applyOptionCost(gameState, entry, option = {}) {
  const summary = {
    fundsDelta: 0,
    runtimeModifiers: {},
    memberEffects: [],
  };

  const rawOutcomes = coerceArray(option?.outcomes);
  const explicitFundsEffect = rawOutcomes.some((item) => Object.prototype.hasOwnProperty.call(item?.effects ?? {}, 'funds'));
  if (num(option?.cost, 0) !== 0 && !explicitFundsEffect) {
    const nextFunds = Math.max(0, round2(num(gameState?.global?.funds, 0) - num(option.cost, 0)));
    summary.fundsDelta = round2(nextFunds - num(gameState?.global?.funds, 0));
    gameState.global.funds = nextFunds;
  }

  const costPoints = option?.costPoints && typeof option.costPoints === 'object' ? option.costPoints : null;
  if (!costPoints) return summary;

  const type = clean(costPoints.type).toLowerCase();
  const value = num(costPoints.value, 0);
  const primaryTarget = resolvePrimaryTarget(gameState, entry);
  const modifiers = ensureRuntimeModifiers(gameState);

  if (type === 'stamina' && primaryTarget) {
    const next = clamp(num(primaryTarget?.status?.stamina, 100) - value, 0, 100);
    primaryTarget.status.stamina = next;
    summary.memberEffects.push({
      memberId: primaryTarget.id,
      key: 'stamina',
      value: round2(-value),
    });
    return summary;
  }

  if (type === 'upkeep_increase') {
    modifiers.overhead = round2(num(modifiers.overhead, 0) + value);
    summary.runtimeModifiers.overhead = round2(value);
    return summary;
  }

  if (type === 'planning') {
    modifiers.planningDebt = round2(num(modifiers.planningDebt, 0) + value);
    summary.runtimeModifiers.planningDebt = round2(value);
    return summary;
  }

  if (type === 'marketing') {
    modifiers.marketingDebt = round2(num(modifiers.marketingDebt, 0) + value);
    summary.runtimeModifiers.marketingDebt = round2(value);
  }

  return summary;
}

function resolveOutcome(gameState, entry, option = {}, rng = resolveRng()) {
  const outcomes = coerceArray(option?.outcomes);
  const normalizedOutcomes = outcomes.length > 0
    ? outcomes.map((item) => ({ ...item }))
    : [{
        chance: 1,
        resultText: '局勢暫時被你穩住，但仍留下餘波。',
        effects: {},
      }];

  const evaluated = normalizedOutcomes.map((outcome) => {
    const checkInfo = outcome?.check ? buildCheckInfo(gameState, entry, outcome.check) : null;
    const baseWeight = Math.max(0.01, num(outcome?.chance, 0.5));
    const modifier = checkInfo ? resolveCheckModifier(checkInfo) : 1;
    return {
      outcome,
      weight: round4(baseWeight * modifier),
      checkInfo,
    };
  });

  const selected = weightedPick(
    evaluated,
    evaluated.map((item) => Math.max(0.01, num(item.weight, 0))),
    rng
  ) ?? evaluated[0];

  return {
    ...clonePlain(selected?.outcome ?? {}),
    checkInfo: selected?.checkInfo ?? null,
    resolvedWeight: round4(selected?.weight ?? 0),
  };
}

function applyOutcomeEffects(gameState, entry, outcome = {}) {
  const effects = outcome?.effects && typeof outcome.effects === 'object' ? outcome.effects : {};
  const summary = {
    global: [],
    targetMembers: [],
    groupedMembers: [],
    runtimeModifiers: [],
    segments: [],
    traits: [],
    unsupported: [],
  };

  const primaryTarget = resolvePrimaryTarget(gameState, entry);
  const modifiers = ensureRuntimeModifiers(gameState);
  const segmentImpact = {
    trust: 0,
    goodwill: 0,
    wallet: 0,
    reputation: 0,
    boardTrust: 0,
    segmentTrust: {},
    segmentRetention: {},
    segmentSize: {},
  };

  Object.entries(effects).forEach(([rawKey, rawValue]) => {
    const key = clean(rawKey);
    const value = num(rawValue, rawValue);

    if (key === 'funds') {
      const nextFunds = Math.max(0, round2(num(gameState?.global?.funds, 0) + num(rawValue, 0)));
      gameState.global.funds = nextFunds;
      summary.global.push({ key, value: num(rawValue, 0) });
      return;
    }

    if (key === 'fanTrust') {
      segmentImpact.trust += num(rawValue, 0);
      return;
    }
    if (key === 'goodwill') {
      segmentImpact.goodwill += num(rawValue, 0);
      return;
    }
    if (key === 'reputation') {
      segmentImpact.reputation += num(rawValue, 0);
      return;
    }
    if (key === 'boardTrust') {
      segmentImpact.boardTrust += num(rawValue, 0);
      return;
    }
    if (key === 'walletIndex') {
      segmentImpact.wallet += num(rawValue, 0);
      return;
    }

    const segmentMatch = matchSegmentEffectKey(key);
    if (segmentMatch) {
      const bucket =
        segmentMatch.metric === 'trust'
          ? segmentImpact.segmentTrust
          : segmentMatch.metric === 'retention'
            ? segmentImpact.segmentRetention
            : segmentImpact.segmentSize;
      bucket[segmentMatch.segment] = num(bucket[segmentMatch.segment], 0) + num(rawValue, 0);
      summary.segments.push({
        segment: segmentMatch.segment,
        metric: segmentMatch.metric,
        value: num(rawValue, 0),
      });
      return;
    }

    if (key === 'chemistry' || key === 'liveQuality' || key === 'liveQualityCap' || key === 'singleQuality' || key === 'trainingEfficiency' || key === 'overhead' || key === 'fameCap' || key === 'trending') {
      modifiers[key] = round2(num(modifiers[key], 0) + num(rawValue, 0));
      summary.runtimeModifiers.push({ key, value: num(rawValue, 0) });
      if (key === 'trending' && primaryTarget?.market) {
        primaryTarget.market.mediaHeat = clamp(num(primaryTarget.market.mediaHeat, 0) + num(rawValue, 0) * 0.35, 0, 200);
      }
      return;
    }

    if (key === 'addTrait') {
      if (!primaryTarget) {
        summary.unsupported.push({ key, value: rawValue, reason: 'No primary target member.' });
        return;
      }
      if (!Array.isArray(primaryTarget.traits)) primaryTarget.traits = [];
      if (!primaryTarget.traits.includes(String(rawValue))) {
        primaryTarget.traits.push(String(rawValue));
      }
      summary.traits.push({ memberId: primaryTarget.id, trait: String(rawValue) });
      return;
    }

    if (key === 'currentAbility') {
      if (!primaryTarget) {
        summary.unsupported.push({ key, value: rawValue, reason: 'No primary target member.' });
        return;
      }
      const applied = applyMemberAttributeDelta(primaryTarget, 'currentAbility', num(rawValue, 0));
      summary.targetMembers.push({ memberId: primaryTarget.id, key, value: applied });
      return;
    }

    if (key === 'professionalism') {
      if (!primaryTarget) {
        summary.unsupported.push({ key, value: rawValue, reason: 'No primary target member.' });
        return;
      }
      const applied = applyMemberAttributeDelta(primaryTarget, 'professionalism', num(rawValue, 0));
      summary.targetMembers.push({ memberId: primaryTarget.id, key, value: applied });
      return;
    }

    if (['morale', 'confidence', 'loyalty', 'graduationRisk', 'hiddenFatigue', 'fanPressure', 'stamina'].includes(key)) {
      if (!primaryTarget) {
        summary.unsupported.push({ key, value: rawValue, reason: 'No primary target member.' });
        return;
      }
      const applied = applyMemberStatusDelta(primaryTarget, key, num(rawValue, 0));
      summary.targetMembers.push({ memberId: primaryTarget.id, key, value: applied });
      return;
    }

    if (['fame', 'salesMomentum', 'merchPower', 'mediaHeat'].includes(key)) {
      if (!primaryTarget) {
        summary.unsupported.push({ key, value: rawValue, reason: 'No primary target member.' });
        return;
      }
      const applied = applyMemberMarketDelta(primaryTarget, key, num(rawValue, 0));
      summary.targetMembers.push({ memberId: primaryTarget.id, key, value: applied });
      return;
    }

    if (key === 'veteranLoyalty') {
      const veteranMembers = listMembers(gameState).filter((member) => isVeteran(member));
      const applied = veteranMembers.map((member) => ({
        memberId: member.id,
        value: applyMemberStatusDelta(member, 'loyalty', num(rawValue, 0)),
      }));
      summary.groupedMembers.push({ key, applied });
      return;
    }

    if (key === 'veteranMorale') {
      const veteranMembers = listMembers(gameState).filter((member) => isVeteran(member));
      const applied = veteranMembers.map((member) => ({
        memberId: member.id,
        value: applyMemberStatusDelta(member, 'morale', num(rawValue, 0)),
      }));
      summary.groupedMembers.push({ key, applied });
      return;
    }

    if (key === 'rookieMorale') {
      const rookieMembers = listMembers(gameState).filter((member) => isRookie(member));
      const applied = rookieMembers.map((member) => ({
        memberId: member.id,
        value: applyMemberStatusDelta(member, 'morale', num(rawValue, 0)),
      }));
      summary.groupedMembers.push({ key, applied });
      return;
    }

    if (key === 'rookieGraduationRisk') {
      const rookieMembers = listMembers(gameState).filter((member) => isRookie(member));
      const applied = rookieMembers.map((member) => ({
        memberId: member.id,
        value: applyMemberStatusDelta(member, 'graduationRisk', num(rawValue, 0)),
      }));
      summary.groupedMembers.push({ key, applied });
      return;
    }

    if (key === 'underMorale') {
      const underMembers = resolveUnderMembers(gameState, primaryTarget?.id);
      const applied = underMembers.map((member) => ({
        memberId: member.id,
        value: applyMemberStatusDelta(member, 'morale', num(rawValue, 0)),
      }));
      summary.groupedMembers.push({ key, applied });
      return;
    }

    summary.unsupported.push({
      key,
      value: rawValue,
      reason: 'Effect key is not mapped yet.',
    });
  });

  if (
    segmentImpact.trust !== 0 ||
    segmentImpact.goodwill !== 0 ||
    segmentImpact.wallet !== 0 ||
    segmentImpact.reputation !== 0 ||
    segmentImpact.boardTrust !== 0 ||
    Object.keys(segmentImpact.segmentTrust).length > 0 ||
    Object.keys(segmentImpact.segmentRetention).length > 0 ||
    Object.keys(segmentImpact.segmentSize).length > 0
  ) {
    applyFanEventImpact(gameState, segmentImpact);
    if (segmentImpact.trust) summary.global.push({ key: 'fanTrust', value: segmentImpact.trust });
    if (segmentImpact.goodwill) summary.global.push({ key: 'goodwill', value: segmentImpact.goodwill });
    if (segmentImpact.wallet) summary.global.push({ key: 'walletIndex', value: segmentImpact.wallet });
    if (segmentImpact.reputation) summary.global.push({ key: 'reputation', value: segmentImpact.reputation });
    if (segmentImpact.boardTrust) summary.global.push({ key: 'boardTrust', value: segmentImpact.boardTrust });
  }

  return summary;
}

function applyMemberStatusDelta(member, key, delta) {
  if (!member?.status) member.status = {};
  const current = num(member.status[key], 0);
  const next = clamp(current + num(delta, 0), 0, 100);
  member.status[key] = next;
  return round2(next - current);
}

function applyMemberMarketDelta(member, key, delta) {
  if (!member?.market) member.market = {};
  const current = num(member.market[key], 0);
  const next = clamp(current + num(delta, 0), 0, 200);
  member.market[key] = next;
  return round2(next - current);
}

function applyMemberAttributeDelta(member, metricKey, delta) {
  if (!member?.attributes) member.attributes = {};
  const key = resolveAttributeStorageKey(member.attributes, metricKey);
  const current = num(member.attributes[key], 0);
  const max = metricKey === 'currentAbility' ? 30 : 20;
  const next = clamp(current + num(delta, 0), 0, max);
  member.attributes[key] = next;
  return round2(next - current);
}

function buildCheckInfo(gameState, entry, check = {}) {
  const attribute = clean(check.attribute);
  const threshold = num(check.threshold, 0);
  const targetMember = resolvePrimaryTarget(gameState, entry);
  const value = resolveCheckValue(gameState, targetMember, attribute);
  return {
    attribute,
    threshold,
    value,
    delta: round2(value - threshold),
  };
}

function resolveCheckModifier(checkInfo = {}) {
  const delta = num(checkInfo.delta, 0);
  if (delta >= 0) return 1 + delta * 0.12;
  return clamp(1 + delta * 0.08, 0.2, 1);
}

function resolveCheckValue(gameState, member, attribute) {
  const normalized = clean(attribute).toLowerCase();

  const producer = gameState?.producer?.stats ?? {};
  const producerMap = {
    planning: num(producer.planningCreativity, 10),
    businesspr: num(producer.businessPr, 10),
    manmanagement: num(producer.manManagement, 10),
    coaching: num(producer.coaching, 10),
    spotting: num(producer.spotting, 10),
    songcraft: num(producer.songcraft, 10),
  };

  if (Object.prototype.hasOwnProperty.call(producerMap, normalized)) {
    return producerMap[normalized];
  }

  const attributes = member?.attributes ?? {};
  const aliases = {
    adaptability: ['adaptability'],
    teamwork: ['teamwork', 'coordination'],
    vocal: ['vocal'],
    pressure: ['pressure_resilience', 'pressure'],
    talk: ['talk', 'variety'],
    fanservice: ['fan_service', 'fanService', 'service'],
    professionalism: ['professionalism', 'consistency'],
  }[normalized.replace(/[_\s]/g, '')] ?? [normalized];

  for (const key of aliases) {
    if (attributes[key] != null) return num(attributes[key], 10);
  }

  return 10;
}

function resolvePrimaryTarget(gameState, entry = {}) {
  const raw = unwrapInboxEntry(entry);
  const crisis = raw?.metadata?.crisis ?? {};
  const explicitId = clean(
    crisis.primaryMemberId ||
      coerceArray(crisis.affectedMemberIds)[0] ||
      coerceArray(raw?.memberIds)[0]
  );
  return explicitId ? getMember(gameState, explicitId) : null;
}

function removeInboxEntry(gameState, entryId) {
  ensureScheduleState(gameState);
  const targetId = clean(entryId);
  gameState.schedules.inbox = gameState.schedules.inbox.filter((item) => clean(item?.id) !== targetId);
}

function getPendingCrisisEntries(gameState) {
  return coerceArray(gameState?.schedules?.inbox).filter((entry) => isCrisisInboxEntry(entry));
}

function ensureRuntimeModifiers(gameState) {
  ensureCrisisState(gameState);
  return gameState.flags.crisisFlags.runtimeModifiers;
}

function createEmptyRuntimeModifierState() {
  return {
    chemistry: 0,
    liveQuality: 0,
    liveQualityCap: 0,
    singleQuality: 0,
    trainingEfficiency: 0,
    overhead: 0,
    fameCap: 0,
    trending: 0,
    planningDebt: 0,
    marketingDebt: 0,
  };
}

function normalizeDecisionOptions(options = [], event = {}, candidate = {}) {
  const normalized = coerceArray(options)
    .map((item, index) => normalizeDecisionOption(item, event, index))
    .filter(Boolean);

  if (normalized.length === 0) {
    normalized.push(createSyntheticAcceptOption(event));
  }
  if (normalized.length === 1) {
    normalized.push(createSyntheticRejectOption(event, candidate));
  }

  return normalized.slice(0, 2);
}

function normalizeDecisionOption(option = {}, event = {}, index = 0) {
  const id = clean(option?.id) || `${clean(event?.id) || 'crisis'}_opt_${index + 1}`;
  return {
    id,
    label: clean(option?.label) || (index === 0 ? '放手一搏' : '保守止損'),
    cost: num(option?.cost, 0),
    costPoints: option?.costPoints && typeof option.costPoints === 'object' ? clonePlain(option.costPoints) : null,
    outcomes: coerceArray(option?.outcomes).map((outcome) => ({
      chance: num(outcome?.chance, 0.5),
      check: outcome?.check && typeof outcome.check === 'object' ? clonePlain(outcome.check) : null,
      resultText: clean(outcome?.resultText),
      effects: clonePlain(outcome?.effects ?? {}),
    })),
  };
}

function createSyntheticAcceptOption(event = {}) {
  return {
    id: `${clean(event?.id) || 'crisis'}_synthetic_accept`,
    label: '頂住風險硬處理',
    cost: 0,
    costPoints: null,
    outcomes: [{
      chance: 1,
      resultText: '你選擇硬吃風險，局面被暫時頂住，但團隊仍承受明顯壓力。',
      effects: {
        morale: -4,
        confidence: -2,
        fanTrust: -2,
      },
    }],
  };
}

function createSyntheticRejectOption(event = {}, candidate = {}) {
  const category = clean(event?.category).toLowerCase();
  const effects = {
    theater: { liveQuality: -8, fanTrust: -2 },
    single: { singleQuality: -6, morale: -3 },
    backstage: { morale: -3, chemistry: -3 },
    fanbase: { fanTrust: -4, goodwill: -2 },
    industry: { reputation: -3, mediaHeat: -4 },
    board: { boardTrust: -4, morale: -2 },
  }[category] ?? { morale: -3, fanTrust: -2 };

  return {
    id: `${clean(event?.id) || 'crisis'}_synthetic_reject`,
    label: '保守止損',
    cost: 0,
    costPoints: null,
    outcomes: [{
      chance: 1,
      resultText: `你用保守方式止損，${clean(candidate?.severity) === '高' ? '成功避免全面爆炸，但代價仍然落在團隊身上。' : '成功把傷害壓到可控範圍。'}`,
      effects,
    }],
  };
}

function normalizeCrisisCatalog(raw = {}) {
  const events = coerceArray(raw?.events).map((event) => ({
    id: clean(event?.id),
    category: clean(event?.category),
    sender: clean(event?.sender),
    title: clean(event?.title),
    description: clean(event?.description),
    triggerConditions: clonePlain(event?.triggerConditions ?? {}),
    options: coerceArray(event?.options).map((option) => normalizeDecisionOption(option, event)),
  })).filter((event) => event.id && event.title);

  return events;
}

async function loadCrisisCatalog() {
  const url = new URL('../ui/crisis_events.json', import.meta.url);

  if (isNodeRuntime()) {
    const { readFile } = await import('node:fs/promises');
    const payload = await readFile(url, 'utf8');
    return JSON.parse(payload);
  }

  try {
    const module = await import(url.href, { with: { type: 'json' } });
    return module?.default ?? module;
  } catch (error) {
    if (typeof fetch !== 'function') throw error;
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load crisis catalog: ${response.status}`);
  }
  return response.json();
}

function isNodeRuntime() {
  return Boolean(globalThis?.process?.versions?.node);
}

function matchSegmentEffectKey(key) {
  const normalized = clean(key);
  const knownSegments = ['veteran', 'newFans', 'theater', 'sns', 'kamiOshi', 'dd', 'overseas', 'female'];

  for (const segment of knownSegments) {
    if (!normalized.startsWith(segment)) continue;
    const suffix = normalized.slice(segment.length).toLowerCase();
    if (suffix === 'trust') return { segment, metric: 'trust' };
    if (suffix === 'retention') return { segment, metric: 'retention' };
    if (suffix === 'size') return { segment, metric: 'size' };
  }

  return null;
}

function resolveAttributeStorageKey(attributes = {}, metricKey = '') {
  if (metricKey === 'currentAbility') {
    if ('current_ability' in attributes) return 'current_ability';
    if ('currentAbility' in attributes) return 'currentAbility';
    if ('CA' in attributes) return 'CA';
    return 'currentAbility';
  }

  if (metricKey === 'professionalism') {
    if ('professionalism' in attributes) return 'professionalism';
    return 'professionalism';
  }

  return metricKey;
}

function resolveUnderMembers(gameState, primaryTargetId = '') {
  const topIds = new Set(listMembers(gameState)
    .sort((left, right) => memberHeatScore(right) - memberHeatScore(left))
    .slice(0, 4)
    .map((member) => member.id));

  return listMembers(gameState).filter((member) => member.id !== primaryTargetId && !topIds.has(member.id));
}

function resolveSeverityLabel(score) {
  if (score >= 52) return '高';
  if (score >= 34) return '中';
  return '低';
}

function formatCrisisCategory(value) {
  const normalized = clean(value).toLowerCase();
  if (normalized === 'theater') return '劇場';
  if (normalized === 'single') return '單曲';
  if (normalized === 'backstage') return '後台';
  if (normalized === 'fanbase') return '飯圈';
  if (normalized === 'industry') return '業界';
  if (normalized === 'board') return '董事會';
  return clean(value) || '危機';
}

function resolveProjectCenterId(project = {}) {
  return clean(
    project?.lineup?.centerId ||
      project?.centerId ||
      project?.selection?.centerId ||
      project?.selectedCenterId
  );
}

function getProjectMemberIds(project = {}) {
  return uniqueStrings(
    coerceArray(project?.lineup?.senbatsuIds)
      .concat(coerceArray(project?.lineup?.memberIds))
      .concat(coerceArray(project?.selectedMemberIds))
      .concat(coerceArray(project?.memberIds))
  );
}

function resolveFatigueScore(member = {}) {
  return round2(
    num(member?.status?.hiddenFatigue, 0) * 0.42 +
      num(member?.status?.fatigue, 0) * 0.24 +
      num(member?.status?.soreness, 0) * 0.16 +
      Math.max(0, 100 - num(member?.status?.stamina, 100)) * 0.18 +
      num(member?.status?.injuryDays, 0) * 2.5
  );
}

function resolvePressureScore(member = {}) {
  return round2(
    num(member?.status?.fanPressure, 0) * 0.34 +
      num(member?.market?.mediaHeat, 0) * 0.24 +
      Math.max(0, 100 - num(member?.status?.confidence, 70)) * 0.18 +
      Math.max(0, 100 - num(member?.status?.morale, 80)) * 0.16 +
      num(member?.status?.graduationRisk, 0) * 0.08
  );
}

function resolveNeglectScore(member = {}) {
  return round2(
    num(member?.status?.graduationRisk, 0) * 0.46 +
      Math.max(0, 100 - num(member?.status?.loyalty, 75)) * 0.28 +
      Math.max(0, 100 - num(member?.status?.morale, 80)) * 0.14 +
      Math.max(0, 48 - memberHeatScore(member)) * 0.22
  );
}

function resolveLowPopularityVeteranScore(member = {}) {
  return round2(
    Math.max(0, 38 - memberHeatScore(member)) * 0.6 +
      Math.max(0, 100 - num(member?.status?.morale, 80)) * 0.16 +
      Math.max(0, 100 - num(member?.status?.loyalty, 75)) * 0.14
  );
}

function resolveTopMemberExitScore(member = {}) {
  return round2(
    memberHeatScore(member) * 0.28 +
      num(member?.status?.graduationRisk, 0) * 0.42 +
      Math.max(0, 100 - num(member?.status?.loyalty, 75)) * 0.24
  );
}

function memberHeatScore(member = {}) {
  return round2(
    num(member?.market?.fame, 0) * 0.42 +
      num(member?.market?.salesMomentum, 0) * 0.18 +
      num(member?.market?.mediaHeat, 0) * 0.18 +
      num(member?.attributes?.popularity, 10) * 1.4 +
      num(member?.status?.fanPressure, 0) * 0.08
  );
}

function isVeteran(member = {}) {
  return num(member?.profile?.generationSort, 99) <= 16;
}

function isRookie(member = {}) {
  return num(member?.profile?.generationSort, 0) >= 18;
}

function sumFanSegments(gameState) {
  const segments = gameState?.fanbase?.segments ?? {};
  return Object.values(segments).reduce((sum, segment) => sum + num(segment?.size, 0), 0);
}

function resolveMemberName(member = {}) {
  return clean(member?.profile?.name_zh_hk || member?.profile?.name_ja || member?.profile?.nickname || member?.id);
}

function trimCrisisHistory(gameState) {
  if (!Array.isArray(gameState?.records?.crisisHistory)) return;
  if (gameState.records.crisisHistory.length > CRISIS_HISTORY_LIMIT) {
    gameState.records.crisisHistory = gameState.records.crisisHistory.slice(-CRISIS_HISTORY_LIMIT);
  }
}

function unwrapInboxEntry(entry = {}) {
  return entry?.entry && typeof entry.entry === 'object' ? entry.entry : entry;
}

function weightedPick(items = [], weights = [], rng = resolveRng()) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const normalizedWeights = items.map((_, index) => Math.max(0, num(weights[index], 0)));
  const total = normalizedWeights.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return rng.pick(items);

  let cursor = rng.next() * total;
  for (let index = 0; index < items.length; index += 1) {
    cursor -= normalizedWeights[index];
    if (cursor <= 0) return items[index];
  }
  return items[items.length - 1];
}

function resolveRng(rng) {
  if (rng && typeof rng.next === 'function' && typeof rng.pick === 'function' && typeof rng.chance === 'function') {
    return rng;
  }

  return {
    next() {
      return Math.random();
    },
    pick(list = []) {
      if (!Array.isArray(list) || list.length === 0) return null;
      return list[Math.floor(this.next() * list.length)];
    },
    chance(probability) {
      return this.next() < clamp(num(probability, 0), 0, 1);
    },
  };
}

function currentTick(gameState) {
  return Math.max(0, Math.round(num(gameState?.meta?.tick, 0)));
}

function average(values = []) {
  const list = coerceArray(values).map((value) => num(value, NaN)).filter(Number.isFinite);
  if (list.length === 0) return 0;
  return list.reduce((sum, value) => sum + value, 0) / list.length;
}

function uniqueStrings(values = []) {
  return [...new Set(coerceArray(values).map((value) => clean(value)).filter(Boolean))];
}

function coerceArray(value) {
  return Array.isArray(value) ? value : value == null ? [] : [value];
}

function clonePlain(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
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

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, num(value, min)));
}

function round1(value) {
  return Math.round(num(value, 0) * 10) / 10;
}

function round2(value) {
  return Math.round(num(value, 0) * 100) / 100;
}

function round4(value) {
  return Math.round(num(value, 0) * 10000) / 10000;
}

export default {
  CRISIS_ENGINE_VERSION,
  CRISIS_EVENT_CATALOG,
  ensureCrisisState,
  runCrisisPhase,
  isCrisisInboxEntry,
  acceptCrisisEntry,
  rejectCrisisEntry,
};
