import {bookingOrder,validateSongParts,partCredit} from './songParts.js';
import {makePairFollow,followWeekReport} from './pairFollow.js';
import {marginBrief,validateMarginChoice,settleMarginStory} from './marginStory.js';
import { notebookBrief, notebookReplies, validateNotebookReply, settleNotebook } from './peerNotebook.js';
import { recordWeeklyEpisode } from './weeklyEpisode.js';
import {prepareQuarter,quarterWindow,releaseQuarterBill,settleQuarter} from './quarterShow.js';
import {evaluateLiveMemberAvailability} from './liveEngine.js';
import { buildCareerReview, recordCareerWeek } from './careerReview.js';
import { getDomeProgress, getDomeReviews, recordDomeReview } from './domeProgress.js';
import { debutBrief, normalizeDebutChoice, prepareDebut, settleDebut } from './mcDebut.js';
import { castLastSlotShow, lastSlotBrief, measureLastSlotAvailability, normalizeLastSlot, prepareLastSlot, recordLastSlotSources, settleLastSlot } from './lastSlot.js';
import { weekScenes } from './weekScenes.js';
import { theaterWeek, eveningBill } from './theaterProgram.js';
import { getFmAttributes, getRosterFmRating } from '../data/memberAttributeModel.js';
import { buildRecoveryEntry } from '../resolver/recoveryEntry.js';
import { reconcileAchievementTiming } from './achievementEngine.js';
import { recordWeeklyAchievements } from './weeklyAchievementJournal.js';
import { recordEverydayStory } from './everydayStories.js';
import { voiceReplyOptions, settleVoiceReplies } from './voiceReplies.js';
import { recordMemberVoice } from './memberVoices.js';
import { seniorBrief, seniorOptions, farewellLesson, planSeniorShow, settleSenior } from './seniorCareer.js';
import { assessmentActions, assessmentBrief, castAssessmentShow, settleAssessment, validAssessmentChoice } from './traineeAssessment.js';
import { STAFF_CANDIDATE_CATALOG, hireStaffCandidate } from './staffManagementEngine.js';
import { buildFacilitiesManagerOverview, upgradeFacility } from './facilitiesManagerEngine.js';
import { SCAN_PROFILE, graduationTerms, previewPersuasion, listGraduationRisks, persuadeGraduationRiskMember, approveGraduation, listRecruitCandidates, recruitCandidate, scanRecruitCandidates } from './recruitGraduationEngine.js';
import { calculateBurnoutRisk, evaluateBurnoutCascade, calculateCareerCrisis, calculateFanPressureRisk } from './conflictEngine.js';
import { applyDeepTissueTherapy } from './medicalCenterEngine.js';
const burnoutTier = { low: '低', medium: '中', high: '高', critical: '危急' };
import { isCrisisInboxEntry, acceptCrisisEntry, rejectCrisisEntry } from './crisisEngine.js';
import { getEligibleSingleMembers, queueSingleProject } from './singleEngine.js';
import { queueOwnedYoutubeEpisode, queueOwnedTikTokDrop } from './storyModeEngine.js';
import { cloneGameState, getMember } from '../state/gameState.js';
import {
  DEFAULT_SCHEDULE_TIMEZONE,
  SCHEDULE_KIND,
  evaluateMemberScheduleAvailability,
  isEntryActive,
  matchScheduleMembers,
  resolveScheduleDateParts,
  upsertScheduleEntry,
} from '../resolver/scheduleResolver.js';
import { buildCozyWeekBriefing, createCozyWeekFacade, normalizeCozyWeekPlan } from './cozyWeekFacade.js';
import {
  buildFullWeekGoodsRecap,
  describeFullWeekGoodsPreview,
  getFullWeekGoodsBrief,
  prepareFullWeekGoods,
} from './fullWeekGoods.js';
import { getMedicalRecoveryPlan } from './medicalSupport.js';
import { createTickContext, runPhase, runWeeklyTick, toIsoDate } from './tickEngine.js';
import { TRAINING_FOCUS, guessTechnicalCoachId } from './trainingEngine.js';

const SOURCE = 'v2_full_week';
const WEEK_DAYS = 7;
const ACTIVITIES = [
  { id: 'light', label: '輕量練習', description: '以較低強度練習，為演出保留體力。', icon: '🌱' },
  { id: 'normal', label: '常規練習', description: '按平常強度練習。', icon: '🎧' },
  { id: 'hard', label: '集中加操', description: '加強唱跳練習，體力消耗同受傷風險亦會提高。', icon: '🎵' },
];
const SUPPORTS = [
  { id: 'rest', label: '預留半日休息', description: '在本週週曆留一個空檔，讓成員額外恢復。', icon: '🌿' },
  { id: 'full-rest', label: '預留全日休養', description: '在同一天預留上午及下午兩個休養時段。', icon: '🌿' },
  { id: 'routine', label: '維持原定作息', description: '保留現有行程，按平常節奏恢復。', icon: '📅' },
];
const number = new Intl.NumberFormat('zh-HK', { maximumFractionDigits: 2 });

const singleStages = { planning: '選拔企劃', recording: '錄音', mv: 'MV 拍攝', promo: '宣傳', release: '發行', completed: '已完成' };

function playerSingle(state) {
  return [state.singles?.currentProject, ...(state.singles?.queuedProjects ?? [])]
    .find(project => project?.id.startsWith('v2_full_week_single_'));
}

function waitingSingleStage(state) {
  const nextWeek = Number(state.singles.cadence?.nextEligibleTick);
  return nextWeek > state.meta.tick ? '等候開工 · 最早第 ' + (nextWeek + 1) + ' 週開始製作' : '等候開工';
}

const followups = {
  career: { assess: calculateCareerCrisis, label: '發展受挫', action: '安排個人 YouTube 通告' },
  pressure: { assess: calculateFanPressureRisk, label: '曝光壓力', action: '預留半日減壓休息' },
};

function facilityWindow(state) {
  return weekDates(state).some(date => date.endsWith('-01'));
}
function flaggedGraduations(state) {
  return listGraduationRisks(state).filter(member => member.graduationRisk >= 50);
}
function followupMembers(state, assess) {
  return state.members.allIds.map(id => getMember(state, id)).map(member => ({ member, risk: assess(member) }))
    .filter(({ risk }) => risk.triggered && (assess !== calculateCareerCrisis || risk.riskScore >= 70))
    .sort((a, b) => b.risk.riskScore - a.risk.riskScore)
    .map(({ member, risk }) => ({ id: member.id, label: memberName(member), riskScore: risk.riskScore }));
}

function pendingOffers(state) {
  return (state.records.workOffers ?? []).filter(offer => offer.dateKey >= state.meta.date);
}
// Collect letters before the schedule resolver books the week's automatic entries.
function receiveOffers(state) {
  const mailbox = state.records.workOffers ??= [];
  const week = weekDates(state);
  state.schedules.inbox = state.schedules.inbox.filter(entry => {
    if (entry.source !== 'externalInvite' || entry.kind !== 'job') return true;
    if (!mailbox.some(offer => offer.id === entry.id)) {
      const date = new Date(entry.dateKey + 'T12:00:00Z');
      if (entry.dateKey <= week.at(-1)) date.setUTCDate(date.getUTCDate() + 7);
      const dateKey = date.toISOString().slice(0,10);
      const offer = {...entry,dateKey};
      for (const key of ['startsAt','endsAt']) {
        if (offer[key] && dateKey !== entry.dateKey) offer[key] = offer[key].replace(entry.dateKey,dateKey);
      }
      mailbox.push(offer);
    }
    return false;
  });
}
function memberFollowups(state) {
  return {
    offers: pendingOffers(state).map(row => ({id:row.id, title:row.title, date:row.dateKey, sender:row.metadata.networkLabel || row.metadata.sourceLabel,
      text:row.metadata.offerSummary || row.venue, fee:row.metadata.fee, cast:row.memberIds.map(id => state.members.byId[id] ? memberName(state.members.byId[id]) : id).join('、')})),
    followupGroups: Object.entries(followups).map(([key, config]) => ({ key, label: config.label, action: config.action, members: followupMembers(state, config.assess) })),
    burnoutMembers: evaluateBurnoutCascade(state).triggered.sort((a,b) => b.riskScore - a.riskScore).map(r => ({
      id: r.memberId, label: `${memberName(getMember(state,r.memberId))} · ${burnoutTier[r.riskTier]}風險 ${r.riskScore}`,
    })),
    crises: state.schedules.inbox.filter(isCrisisInboxEntry).map(entry => ({
      id: entry.id, title: entry.title, description: entry.metadata.offerSummary,
      accept: entry.metadata.crisis.acceptLabel, reject: entry.metadata.crisis.rejectLabel,
    })),
  };
}

function pastContentQuality(state, members) {
  const jobs = new Map((state.records.jobHistory ?? []).map(job => [job.eventId, job]));
  return Object.fromEntries(members.map(({ id }) => {
    const totals = {};
    const appearances = getMember(state, id).history?.externalJobs ?? [];
    for (const eventId of new Set(appearances.map(item => item.eventId))) {
      const job = jobs.get(eventId);
      if (!job || !['completed', 'partial'].includes(job.status) || !Number.isFinite(job.quality)) continue;
      const format = { youtube: 'YouTube', tiktok: 'TikTok' }[job.expectationTag];
      if (!format) continue;
      const summary = totals[format] ??= { count: 0, total: 0, recent: [] };
      summary.count++;
      summary.total += job.quality;
      summary.recent.push(job.quality);
      if (summary.recent.length > 3) summary.recent.shift();
    }
    return [id, totals];
  }));
}

function farewellText(style, revenue, trust, penalty) {
  const label = style === 'exploit' ? '商業紀念企劃' : '溫馨送別';
  return `${label}：送別收入 ¥${number.format(revenue)}，粉絲信任影響 ${withSign(trust)}，送別後永久信任上限 ${number.format(100 - penalty)}`;
}

function farewellQuote(state, memberId, style) {
  const terms = graduationTerms(state, getMember(state, memberId), style);
  return farewellText(style, terms.revenue, terms.fanImpact.trust, terms.penalty);
}

export function createFullWeekFacade(runtime, { save = null } = {}) {
  const { isProducerReady } = createCozyWeekFacade(runtime);
  let approvedPreview = null;
  let saving = false;
  let lastResult = save?.restored?.result ?? null;

  async function commitCheckpoint(state, result) {
    saving = true;
    try {
      if (save) await save.write(state, result);
      runtime.setState(state, true);
      lastResult = result;
    } finally {
      saving = false;
    }
  }

  function scheduleAssignments(state, liveUnavailable, agenda) {
    const projected = cloneGameState(state);
    const context = createTickContext(projected, runtime.createTickOptions({ tickDays: WEEK_DAYS }));
    runPhase('preTick', projected, context);
    receiveOffers(projected);
    runPhase('schedule', projected, context);
    if (context.errors.length) throw new Error('未能讀取本週行程。');
    const assignments = {};
    const liveConflicts = {};
    for (const entry of projected.schedules.calendar.filter(isEntryActive)) {
      const ids = assignments[entry.dateKey] ??= new Set();
      for (const id of entry.memberIds) {
        ids.add(id);
        if (agenda && entry.dateKey) {
          const days=agenda[id]??={};
          (days[entry.dateKey]??=[]).push({title:entry.title,routine:entry.source==='storyMode:autoTheater'});
        }
        if (entry.source !== 'storyMode:autoTheater') (liveConflicts[entry.dateKey] ??= new Set()).add(id);
      }
    }
    if (liveUnavailable) {
      for (const dateKey of weekDates(state)) {
        liveUnavailable[dateKey] = projected.members.allIds.filter(id =>
          liveConflicts[dateKey]?.has(id) || !canTrain(getMember(projected, id)));
      }
    }
    return Object.fromEntries(Object.entries(assignments).map(([day, ids]) => [day, [...ids]]));
  }

  function prepare(rawPlan,projectedWeek={}) {
    const state = runtime.getState();
    const requested = normalizeFullWeekPlan(rawPlan);
    validateNotebookReply(state, requested.peerReply);
    validateMarginChoice(state, requested.marginChoice);
    const debut = prepareDebut(state, requested.mcDebut);
    if (debut?.action === 'practice' && (requested.memberId !== debut.juniorId || requested.focus !== 'social'))
      throw Error('首演口條練習需要把研究生設為今週焦點，並選擇社交訓練。');
    if (debut?.stage && requested.senior && (requested.senior !== debut.stage ||
      requested.mentorId !== debut.mentorId || requested.juniorId !== debut.juniorId)) {
      throw Error('今週另有前輩安排，請將首演目標選為「今週留給其他安排」，或調整前輩安排。');
    }
    const plan = debut?.stage ? {...requested, senior:debut.stage, mentorId:debut.mentorId, juniorId:debut.juniorId} : requested;
    const lastSlot = prepareLastSlot(state, plan, playerSingle(state));
    const voiceReply = plan.voiceReply && voiceReplyOptions(state).find(option => option.token === plan.voiceReply);
    if (plan.voiceReply && (!voiceReply || (voiceReply.key !== 'ceiling' && voiceReply.id !== plan.memberId) || (voiceReply.focus && voiceReply.focus !== plan.focus) ||
      (voiceReply.key === 'variety' && (plan.content !== 'YouTube' || plan.contentLead)))) throw Error('心聲安排同本週人選或項目有變，請重新選擇回應。');
    const senior = seniorBrief(state, plan.mentorId, plan.juniorId, true);
    if (voiceReply?.key === 'ceiling' && ((plan.gradAction && plan.gradId === voiceReply.id) ||
        (plan.senior === 'farewell' && senior?.id === voiceReply.id) ||
        (voiceReply.choice === 'farewell' && (plan.senior || plan.gradAction))))
      throw Error('請先選定今週嘅面談或畢業安排。');
    if (plan.senior && plan.gradAction && plan.gradAction !== 'persuade' &&
        state.records.memberVoices?.stories.some(s => s.id === plan.gradId && s.key === 'ceiling' && s.reply))
      throw Error('本週已有畢業公演，請將前輩安排改期。');
    if (plan.senior === 'soloMC' && (!senior?.juniorId || !plan.juniorId || !farewellLesson(state, senior))) throw Error('請選擇曾與這位前輩完成帶教的後輩主持 MC。');
    if (plan.senior && plan.juniorId && !senior?.juniorId) throw Error('所選後輩已離開可選名單。');
    if (plan.senior && plan.gradAction && plan.gradAction !== 'persuade' && seniorBrief(state, plan.gradId)) throw Error('本週請先選定一位前輩的安排。');
    if (plan.senior && (!senior || !['reduce','mentor','soloMC','farewell'].includes(plan.senior) ||
      (plan.senior === 'mentor' && !senior.juniorId) || (plan.gradAction && [senior.id, senior.juniorId].includes(plan.gradId)))) throw Error('資深成員安排與本週人選有衝突，請重新選擇。');
    if (plan.assessment && !validAssessmentChoice(assessmentBrief(state), plan.assessment)) throw Error('請重新選擇研究生考察安排。');
    if (plan.coachId && !state.staff?.allIds?.includes(plan.coachId)) throw new Error('教練已不在職，請重新選擇。');
    const activity = ACTIVITIES.find(({ id }) => id === plan.activity);
    const support = SUPPORTS.find(({ id }) => id === plan.support);
    if (!isProducerReady()) throw new Error('請先完成製作人建檔。');
    if (state.flags.runState?.locked) throw new Error('本次營運已結束。');
    if (!activity || !support) throw new Error('請選擇練習強度與休息安排。');

    const member = getMember(state, plan.memberId);
    if (!canTrain(member)) throw new Error('這位成員目前不能參與練習，請另選一位。');
    const liveDates = weekDates(state);
    const cast = plan.liveDate ? plan.liveCast.map(id => state.members.byId[id]) : [];
    const bookings = [...plan.savedShows, ...(plan.liveDate ? [plan] : [])];
    const program = theaterWeek(state.meta.date,state.meta.tick);
    const quarter=prepareQuarter(state,plan.quarter,bookings,program);
    if (quarter?.date && ['trial','final'].includes(quarter.action) &&
        (debut?.date===quarter.date || lastSlot?.bill?.date===quarter.date ||
        ['perform','recast','encore'].includes(plan.assessment) && program[1]?.date===quarter.date))
      throw Error('呢場已有首演、試位或考察安排，請為季度公演揀另一日。');
    const debutGoal=state.records.mcDebuts?.findLast(g=>g.status==='active');
    if (plan.debutRestDate && (!debutGoal || !program.some(s=>s.date===plan.debutRestDate) ||
        bookings.some(s=>s.liveDate===plan.debutRestDate) || debut?.date===plan.debutRestDate || quarter?.date===plan.debutRestDate))
      throw Error('讓出場次須選一場未有其他指定安排嘅例行公演。');
    if (debut?.stage) {
      const pairIds = [debut.juniorId,debut.mentorId];
      const offer = pendingOffers(state).find(o => plan.offerChoices[o.id] === 'accepted' &&
        o.dateKey === debut.date && o.memberIds.some(id => pairIds.includes(id)));
      if (offer) throw Error(`${debut.date} 的「${offer.title}」與首演目標撞期。可改公演場次、押後，或調整外務回覆。`);
      const booked = bookings.find(b => b.liveDate === debut.date);
      if (booked && !pairIds.every(id => booked.liveCast.includes(id)))
        throw Error('這場的自選陣容未包括兩位成員。請改場或調整出演名單。');
      if (['perform','recast','encore'].includes(plan.assessment) && program[1]?.date === debut.date)
        throw Error('這場已排研究生考察，請為首演目標選另一場。');
    }
    if (new Set(bookings.map(show => show.liveDate)).size !== bookings.length) throw Error('同一日只可編排一次。');
    for (const booking of bookings) {
      if (booking.parts?.length) validateSongParts(booking.parts,bookingOrder(booking,program.find(slot=>slot.date===booking.liveDate)),booking.liveCast);
      if (!program.some(slot => slot.date === booking.liveDate) || booking.liveCast.length !== booking.liveSize)
        throw Error('請選擇開演日期及正好 ' + booking.liveSize + ' 位出演成員。');
      for (const id of booking.liveCast) {
        const performer = state.members.byId[id];
        if (!performer || !canTrain(performer)) throw Error('所選成員目前未能出演。');
        if (state.schedules.calendar.some(entry => isEntryActive(entry) &&
          entry.source !== 'storyMode:autoTheater' && resolveScheduleDateParts(entry,state.meta.date).dateKey === booking.liveDate &&
          matchScheduleMembers(state,{memberIds:entry.requestedMemberIds ?? entry.memberIds, memberNames:entry.memberNames}).memberIds.includes(id)))
          throw Error(memberName(performer) + ' 當日已有行程，請改期或更換成員。');
      }
    }
    const bookedDays = id => [
      ...bookings.filter(show => show.liveCast.includes(id)).map(show => show.liveDate),
      ...(debut?.stage && [debut.juniorId,debut.mentorId].includes(id) ? [debut.date] : []),
      ...(lastSlot?.step === 'aftershow' && id === lastSlot.requestedId ? [lastSlot.bill.date] : []),
    ];
    if (plan.restDay && support.id!=='routine' && (!liveDates.includes(plan.restDay) || bookedDays(plan.memberId).includes(plan.restDay)))
      throw Error('所選休息日不在本週，或當日已點名演出，請改選日期。');
    const weeklyAssignments=()=>projectedWeek.assignments ??= scheduleAssignments(state);
    let restDate='';
    if (support.id!=='routine') {
      restDate=plan.restDay;
      if (!restDate) {
        const booked=new Set(bookedDays(plan.memberId));
        for (const [day,ids] of Object.entries(weeklyAssignments())) {
          // An edited bill replaces the routine cast for that date.
          if (ids.includes(plan.memberId) && !bookings.some(show=>show.liveDate===day)) booked.add(day);
        }
        restDate=findRestDate(state,plan.memberId,booked);
      }
    }
    if (support.id !== 'routine' && !restDate) {
      throw new Error('這位成員本週沒有可用的休息時段，請調整安排。');
    }

    const name = memberName(member);
    const model = plan.goodsMember ? state.members.byId[plan.goodsMember] : member;
    if (plan.startGoods && (!model || !state.members.allIds.includes(model.id))) throw Error('請重新選擇周邊成員。');
    const goods = prepareFullWeekGoods(state, plan.startGoods, model?.id, model && memberName(model), plan.goodsSample);
    if (plan.singleCenter && !plan.singleCast.includes(plan.singleCenter)) throw new Error('請從選拔名單選擇 C 位。');
    if (plan.singleCast.length || plan.singleTitle) {
      if (playerSingle(state)) throw new Error('已有單曲企劃製作中或等候開工。');
      const eligible = new Set(getEligibleSingleMembers(state).map(m => m.id));
      if (plan.singleCast.length < 5 || plan.singleCast.length > 24 || plan.singleCast.some(id => !eligible.has(id))) {
        throw new Error('請選擇 5 至 24 位可參與單曲製作的成員。');
      }
    }
    const pending = state.schedules.inbox.filter(isCrisisInboxEntry);
    for (const [id, choice] of Object.entries(plan.crisisChoices)) {
      if (!pending.some(entry => entry.id === id) || !['accepted', 'rejected'].includes(choice)) throw new Error('危機事件或選項已變更，請重新檢視。');
    }
    if (plan.facilityKey && !facilityWindow(state)) throw Error('設施只在有月初的營運週開放升級。');
    if ((plan.scan || plan.signId) && state.meta.tick < 26) throw Error('完成 26 週後開放研究生招募。');
    const facility = plan.facilityKey && buildFacilitiesManagerOverview(cloneGameState(state)).facilityCards.find(card => card.key === plan.facilityKey);
    if (plan.facilityKey && !facility?.affordable) throw new Error('設施未能升級，請檢查等級及資金。');
    const scan = plan.scan ? SCAN_PROFILE[plan.scan] : null;
    if (plan.scan && (!Object.hasOwn(SCAN_PROFILE, plan.scan) || state.global.funds < scan.cost)) throw new Error('招募方案無效或資金不足。');
    const candidate = plan.signId && listRecruitCandidates(state).find(c => c.id === plan.signId);
    if (plan.signId && !candidate) throw new Error('候選人已不在待簽名單，請重新選擇。');
    if (candidate && state.global.funds < candidate.recruitCost + (scan?.cost ?? 0)) throw new Error('資金不足以支付本週招募及簽約費。');
    const graduation = plan.gradAction && flaggedGraduations(state).find(risk => risk.id === plan.gradId);
    if (plan.gradAction) {
      if (!graduation || !['persuade', 'approve', 'exploit'].includes(plan.gradAction)) throw new Error('請重新選擇畢業跟進對象及方案。');
      if (plan.gradAction === 'persuade' && graduation.cannotPersuade) throw new Error('這位成員的合約不允許挽留。');
      if (plan.gradAction !== 'persuade' && [plan.memberId, plan.careId, plan.contentLead, plan.career, plan.pressure, ...bookings.flatMap(show => show.liveCast), ...plan.singleCast].includes(plan.gradId)) throw new Error('這位成員已有本週安排。請先更換人選，再批准畢業。');
    }
    let carePreview;
    if (plan.careId) {
      const target = state.members.byId[plan.careId];
      if (!target || !calculateBurnoutRisk(target).triggered) throw new Error('請重新選擇需跟進倦怠的成員。');
      const quote = applyDeepTissueTherapy(cloneGameState(state), target.id);
      if (!quote.ok) throw new Error(`理療需要 ¥${number.format(quote.requiredFunds)}，目前資金不足。`);
      carePreview = `${memberName(target)} · 深層理療 ¥${number.format(-quote.fundsDelta)}`;
    }
    const lead = plan.contentLead ? state.members.byId[plan.contentLead] : member;
    if (plan.contentLead && (!lead || !canTrain(lead) || !calculateFanPressureRisk(member).triggered || calculateFanPressureRisk(lead).triggered)) {
      throw new Error('請重新選擇可出演而曝光壓力較低的成員。');
    }
    let jobDate;
    if (plan.content) {
      const assignments = weeklyAssignments();
      jobDate = liveDates.find(day => !(lead.id === member.id && day === restDate) && !bookedDays(lead.id).includes(day) && !assignments[day]?.includes(lead.id));
      if (!jobDate) throw new Error('拍攝主角本週沒有空檔，請調整行程。');
    }
    const followupPlans = [];
    for (const [key, config] of Object.entries(followups)) {
      const id = plan[key];
      if (!id) continue;
      const target = state.members.byId[id];
      if (!target || !config.assess(target).triggered || (key === 'career' && config.assess(target).riskScore < 70)) throw new Error('成員的跟進需要已改變，請重新選擇。');
      const busy = weeklyAssignments();
      const sharedRest = key === 'pressure' && id === member.id && restDate;
      const day = sharedRest || liveDates.find(d => !busy[d]?.includes(id) &&
        !bookedDays(id).includes(d) &&
        !(lead.id === id && d === jobDate) && !(member.id === id && d === restDate) &&
        !followupPlans.some(item => item.id === id && item.day === d));
      if (!day) throw new Error(`${memberName(target)}本週沒有跟進空檔。`);
      followupPlans.push({ key, id, day, sharedRest, name: memberName(target), before: config.assess(target).riskScore });
    }
    return { state, projectedWeek, requested, plan, debut, lastSlot, bookings, quarter, voiceReply, activity, support, restDate, name, goods, cast, jobDate, lead, carePreview, followupPlans, scan, candidate, graduation, facility };
  }

  function simulateWeek(draft) {
    const { plan } = draft;
    const working = cloneGameState(draft.state);
    reconcileAchievementTiming(working);
    let coachId = plan.coachId || guessTechnicalCoachId(working);
    if (plan.hireCoach) {
      const hire = hireStaffCandidate(working, plan.hireCoach);
      if (!hire.ok) throw new Error('未能聘用教練，請檢查資金及職員名單。');
      coachId = hire.staff.id;
    }
    const farewellId = draft.voiceReply?.choice === 'farewell' ? draft.voiceReply.id :
      plan.gradAction && plan.gradAction !== 'persuade' && plan.gradId;
    const talked = farewellId && working.records.memberVoices?.stories.find(s => s.id === farewellId && s.key === 'ceiling' && s.reply);
    const graduating = farewellId && (seniorBrief(working, farewellId) || (talked && {id:farewellId,name:talked.name}));
    const senior = graduating || seniorBrief(working, plan.mentorId, plan.juniorId, true);
    const seniorGraduation = draft.graduation && plan.gradId === senior?.id && plan.gradAction !== 'persuade';
    const seniorChoice = seniorGraduation || draft.voiceReply?.choice === 'farewell' ? 'farewell' : plan.senior;
    const graduation = draft.graduation && !seniorGraduation && (plan.gradAction !== 'persuade'
      ? approveGraduation(working, plan.gradId, { style: plan.gradAction === 'exploit' ? 'exploit' : 'warm' })
      : persuadeGraduationRiskMember(working, plan.gradId));
    if (draft.graduation && !seniorGraduation && !graduation.ok) throw new Error('畢業跟進未能執行，請重新預覽。');
    const upgrade = draft.facility && upgradeFacility(working, plan.facilityKey);
    if (draft.facility && !upgrade.ok) throw new Error('設施升級未能完成，請重新檢查資金。');
    const scanResult = draft.scan && scanRecruitCandidates(working, { profileKey: plan.scan });
    if (draft.scan && !scanResult.ok) throw new Error('招募未能執行。');
    const signing = draft.candidate && recruitCandidate(working, draft.candidate.id);
    if (draft.candidate && !signing.ok) throw new Error('簽約未能完成，請重新檢查名單及資金。');
    for (const [id, decision] of Object.entries(plan.offerChoices)) {
      const entry = pendingOffers(working).find(offer => offer.id === id);
      if (!entry || !['accepted','rejected'].includes(decision)) throw Error('工作邀請已過期，請重新選擇。');
      if (decision === 'accepted') upsertScheduleEntry(working, entry);
      working.records.workOffers = working.records.workOffers.filter(offer => offer.id !== id);
    }
    working.records.workOffers = pendingOffers(working);
    const crisisRng = createTickContext(working).rng;
    for (const [id, choice] of Object.entries(plan.crisisChoices)) {
      const entry = working.schedules.inbox.find(item => item.id === id);
      const resolve = choice === 'accepted' ? acceptCrisisEntry : rejectCrisisEntry;
      resolve(working, entry, { rng: crisisRng });
    }
    if (draft.lastSlot?.step === 'selection') {
      const story = working.records.lastSlotStory;
      queueSingleProject(working, {
        id: 'v2_full_week_single_' + working.meta.tick, title:story.singleTitle,
        confirmedLineup:true, centerId:draft.lastSlot.cast.includes(story.centerId) ? story.centerId : '',
        senbatsuIds:draft.lastSlot.cast, targetSenbatsuSize:draft.lastSlot.cast.length,
      });
    } else if (plan.singleCast.length && draft.lastSlot?.step !== 'opening') queueSingleProject(working, {
      id: `v2_full_week_single_${working.meta.tick}`, title: plan.singleTitle || '新單曲',
      confirmedLineup: true, centerId: plan.singleCenter, senbatsuIds: plan.singleCast, targetSenbatsuSize: plan.singleCast.length,
    });
    let care;
    if (plan.careId) {
      const target = getMember(working, plan.careId);
      const before = target.status.fatigue;
      const treatment = applyDeepTissueTherapy(working, target.id);
      if (!treatment.ok) throw new Error('本週可用資金不足以支付理療。');
      care = { name: memberName(target), cost: -treatment.fundsDelta, before, after: target.status.fatigue };
    }
    const queueContent = plan.content === 'YouTube' ? queueOwnedYoutubeEpisode : queueOwnedTikTokDrop;
    const contentJob = draft.jobDate && queueContent(working, {
      id: `${SOURCE}_content_${working.meta.tick}`, memberIds: [draft.lead.id], dateKey: draft.jobDate,
      ...(draft.voiceReply?.key === 'variety' ? {title: draft.voiceReply.choice === 'host' ? '後台訪問・成員主持' : '後台訪問・成員做客',
        metadata:{externalFormat:'interview', interviewRole:draft.voiceReply.choice}} : {}),
    });
    if (draft.goods.project) working.schedules.goodsProjects.push(draft.goods.project);
    const bookedEntries = new Map();
    const member = getMember(working, plan.memberId);
    const queue = member.queues.scheduledTraining;
    const trainingId = `${SOURCE}_training_${working.meta.tick}_${member.id}`;
    queue.unshift({
      id: trainingId,
      soloPractice: draft.voiceReply?.key === 'ambition',
      isolatedSkill: draft.voiceReply?.key === 'ambition' || draft.voiceReply?.choice === 'split' ? draft.voiceReply.skill : undefined,
      active: true,
      source: SOURCE,
      focus: plan.focus,
      intensity: plan.activity,
      coachId,
      plannedAtTick: working.meta.tick,
      plannedAtDate: working.meta.date,
    });
    const fullRest = plan.support === 'full-rest';
    const fullDayEntries = fullRest ? ['am', 'pm'].map(slot => upsertScheduleEntry(working,
      buildRecoveryEntry(member.id, draft.name, draft.restDate, slot, true))) : [];
    const rest = fullRest ? fullDayEntries[1] : draft.restDate && upsertScheduleEntry(working, {
      id: `${SOURCE}_rest_${draft.restDate}_${member.id}`,
      kind: SCHEDULE_KIND.misc,
      subtype: 'recoveryblock',
      source: SOURCE,
      title: `${draft.name}・休養`,
      startsAt: `${draft.restDate}T14:00:00${DEFAULT_SCHEDULE_TIMEZONE}`,
      endsAt: `${draft.restDate}T18:00:00${DEFAULT_SCHEDULE_TIMEZONE}`,
      dateKey: draft.restDate,
      dateLabel: draft.restDate,
      memberIds: [member.id],
      metadata: { calendarMode: 'recovery', calendarSlot: 'pm' },
    });

    for (const item of draft.followupPlans) {
      const id = `${SOURCE}_${item.key}_${working.meta.tick}_${item.id}`;
      if (item.key === 'career') {
        item.entryId = queueOwnedYoutubeEpisode(working, { id, memberIds: [item.id], dateKey: item.day, title: '發展跟進・個人節目' }).id;
      } else {
        item.entryId = item.sharedRest ? rest.id : upsertScheduleEntry(working, {
          id, kind: SCHEDULE_KIND.misc, subtype: 'recoveryblock', source: SOURCE, title: '曝光壓力・半日休息',
          startsAt: `${item.day}T14:00:00${DEFAULT_SCHEDULE_TIMEZONE}`, endsAt: `${item.day}T18:00:00${DEFAULT_SCHEDULE_TIMEZONE}`,
          dateKey: item.day, memberIds: [item.id], metadata: { calendarMode: 'recovery', calendarSlot: 'pm' },
        }).id;
      }
    }
    let training;
    let trainingGroup;
    let trainingEffects;
    let scheduledRest = !rest;
    let beforeRecovery;
    let afterRecovery;
    let goodsOutcome;
    let conflicts;
    const abilityRows = [];
    const trackPhase = (label, handler) => (game, context, report) => {
      const member = getMember(game, plan.memberId);
      const before = rosterScores(member);
      const outcome = handler(game, context, report);
      abilityRows.push({ label, text: rosterChanges(before, rosterScores(getMember(game, plan.memberId))) });
      return outcome;
    };
    const legacyTraining = runtime.handlers.training;
    const legacyGoods = runtime.handlers.goods;
    const options = runtime.createTickOptions({
      tickDays: WEEK_DAYS,
      mutateOriginal: true,
      handlers: {
        conflict(game, context, report) {
          conflicts = runtime.handlers.conflict(game, context, report);
          return conflicts;
        },
        goods(game, context, report) {
          const result = legacyGoods(game, context, report);
          goodsOutcome = result?.outcomes?.find(({ projectId }) => projectId === draft.goods.id);
          return result;
        },
        live: trackPhase('公演', runtime.handlers.live),
        jobs: trackPhase('工作', runtime.handlers.jobs),
        training: trackPhase('訓練', (game, context, report) => {
          const trainee = getMember(game, plan.memberId);
          const attributesBefore = { ...getFmAttributes(trainee.attributes), confidence_proxy: trainee.status.confidence };
          const result = legacyTraining(game, context, report);
          trainingGroup = result?.outcomes?.filter(item => !item.isRecoverySession && item.memberId !== plan.memberId) ?? [];
          training = result?.outcomes?.find((item) => String(item.memberId) === plan.memberId && item.source === SOURCE);
          const trainedMember = getMember(game, plan.memberId);
          const skill = draft.voiceReply?.skill;
          trainingEffects = {
            practice: skill && {before:attributesBefore[skill], after:getFmAttributes(trainedMember.attributes)[skill]},
            staminaAfter: trainedMember.status.stamina,
            skillChanges: getSkillChanges(plan.focus, attributesBefore, { ...trainedMember.attributes, confidence_proxy: trainedMember.status.confidence }),
          };
          return result;
        }),
      },
      hooks: {
        ...runtime.tickDefaults.hooks,
        'after:preTick'(game, context, report) {
          runtime.tickDefaults.hooks?.['after:preTick']?.(game, context, report);
          receiveOffers(game);
          for (const booking of draft.bookings) {
            const bill = theaterWeek(game.meta.date, game.meta.tick).find(slot => slot.date === booking.liveDate);
            const entry = game.schedules.inbox.find(item => item.source === 'storyMode:autoTheater' && item.dateKey === bill.date);
            if (!entry) throw Error('本週演出表已變動，請重新預覽。');
            entry.id = SOURCE + '_live_' + game.meta.tick + '_' + bill.date;
            const quarterly=draft.quarter?.date===bill.date && ['trial','final'].includes(draft.quarter.action);
            entry.title = quarterly ? game.records.quarterShows.at(-1).title+(draft.quarter.action==='trial'?' · 試演':'') : booking.setlist ? '製作人特別場' : eveningBill(bill, booking.liveSize);
            entry.memberIds = [...booking.liveCast];
            entry.castSize = booking.liveSize;
            Object.assign(entry.metadata,{setlist:booking.setlist, printedSetlist:bookingOrder(booking,bill), songParts:booking.parts, theaterSize:booking.liveSize});
            bookedEntries.set(entry.id, booking);
          }
          context.assessmentCasting = castAssessmentShow(game, plan.assessment);
          context.seniorBooking = planSeniorShow(game, seniorChoice, senior, draft.debut?.date);
          context.lastSlotBooking = castLastSlotShow(game, draft.lastSlot,
            draft.bookings.some(booking => booking.liveDate === draft.lastSlot?.bill?.date),
            [context.assessmentCasting?.eventId, context.seniorBooking?.eventId]);
          if (draft.voiceReply?.key === 'audience') {
            const shows = game.schedules.inbox.filter(e => e.source === 'storyMode:autoTheater' && e.metadata?.storyWeek === game.meta.tick+1 &&
              e.id !== context.seniorBooking?.eventId && e.id !== context.assessmentCasting?.eventId && e.id !== context.lastSlotBooking?.eventId && !e.title.includes('研究生') &&
              e.dateKey !== draft.restDate && (!bookedEntries.has(e.id) || e.memberIds.includes(plan.memberId)));
            const show = shows[0];
            if (!show) throw Error('今週未有可安排謝幕 MC 嘅公演。');
            show.metadata.voiceMcId = plan.memberId;
            show.metadata.voiceMcReturn = draft.voiceReply.choice === 'mc-again';
            if (!show.memberIds.includes(plan.memberId)) show.memberIds = [plan.memberId,...show.memberIds.slice(0,-1)];
          }
          if (draft.quarter?.action==='rest') context.quarterReleased=releaseQuarterBill(game,game.records.quarterShows.at(-1),draft.quarter.date,
            new Set([...bookedEntries.keys(),context.seniorBooking?.eventId,context.lastSlotBooking?.eventId,context.assessmentCasting?.eventId]));
          if (plan.debutRestDate) {
            const g=game.records.mcDebuts.findLast(g=>g.status==='active');
            context.debutReleased=releaseQuarterBill(game,{pair:[g.juniorId,g.mentorId]},plan.debutRestDate,
              new Set([...bookedEntries.keys(),context.seniorBooking?.eventId,context.lastSlotBooking?.eventId,context.assessmentCasting?.eventId]));
          }
        },
        'after:schedule'(game, context, report) {
          runtime.tickDefaults.hooks?.['after:schedule']?.(game, context, report);
          measureLastSlotAvailability(game, context.lastSlotBooking);
          if (!rest) return;
          scheduledRest = (fullRest ? fullDayEntries : [rest]).every(block => {
            const entry = game.schedules.calendar.find(({ id }) => id === block.id);
            return entry && isEntryActive(entry) && entry.availableMemberIds.includes(plan.memberId) &&
              !entry.conflictedMemberIds.includes(plan.memberId);
          });
        },
        'before:fatigue'(game, context, report) {
          runtime.tickDefaults.hooks?.['before:fatigue']?.(game, context, report);
          beforeRecovery = getMember(game, plan.memberId).status.stamina;
        },
        'after:fatigue'(game, context, report) {
          runtime.tickDefaults.hooks?.['after:fatigue']?.(game, context, report);
          afterRecovery = getMember(game, plan.memberId).status.stamina;
        },
      },
    });
    const { gameState, context } = runWeeklyTick(working, options);
    if (context.errors.length || gameState.meta.tick !== draft.state.meta.tick + 1) {
      console.error('[AKB Producer] Full week settlement failed', context.errors);
      throw new Error('本週結算出錯，進度仍停留在本週。請再試一次。');
    }
    if (!training) throw new Error('成員的練習因狀態變動未能執行，請改選其他成員。');
    if (!scheduledRest) {
      const clashes=gameState.schedules.calendar.filter(e=>e.dateKey===draft.restDate && e.subtype!=='recoveryblock' &&
        (e.requestedMemberIds??e.memberIds??[]).includes(plan.memberId)).map(e=>e.title);
      throw new Error('休息時段與本週行程衝突：'+draft.restDate+' '+[...new Set(clashes)].join('、')+'。請改休息日或調整該場出演。');
    }

    const nextMember = getMember(gameState, plan.memberId);
    nextMember.queues.scheduledTraining = nextMember.queues.scheduledTraining.filter((item) => item?.id !== trainingId);
    const goodsRecap = buildFullWeekGoodsRecap(draft.goods, goodsOutcome, gameState, draft.state.meta.tick);
    const result = buildResult(draft, nextMember, gameState, context, {
      ...trainingEffects, training, beforeRecovery, afterRecovery, goodsRecap,
    });
    const single = context.reports.find(report => report.phase === 'single')?.stats;
    let released;
    if (single?.activeProjectId?.startsWith('v2_full_week_single_')) {
      const nextStage = single.phaseAfter === 'completed' ? '企劃已完成' : `下一階段：${singleStages[single.phaseAfter]}`;
      released = single.phaseAfter === 'completed' ? gameState.records.singleHistory.find(item => item.id === single.activeProjectId) : null;
      const lineup = released ?? gameState.singles.currentProject.lineup;
      const center = lineup.centerId;
      const centerText = center ? `C 位：${memberName(getMember(gameState, center))}。` : '';
      const salesText = released ? `實際銷量：${number.format(Math.round(released.actualSales))} 張。` : '';
      result.recap.push({ activity: '單曲企劃', performers: singleRoster(gameState, lineup), label: single.title, text: `本週完成${singleStages[single.phaseBefore]}。選拔 ${single.selectedCount} 人。${centerText}${nextStage}。${salesText}` });
    } else {
      const queued = playerSingle(gameState);
      if (queued) result.recap.push({ activity: '單曲企劃', performers: singleRoster(gameState, queued.lineup), label: queued.title, text: `已加入單曲排程，${waitingSingleStage(gameState)}。${queued.lineup.centerId ? '' : 'C 位待選。'}` });
    }
    for (const [id, decision] of Object.entries(plan.offerChoices)) {
      const offer = pendingOffers(draft.state).find(item => item.id === id);
      const job = gameState.records.jobHistory.find(item => item.eventId === id);
      const settled = job && gameState.schedules.calendar.find(entry => entry.id === id);
      const performers = decision === 'accepted' ? (settled?.memberIds ?? offer.memberIds).map(memberId => ({
        id:memberId, name:gameState.members.byId[memberId] ? memberName(gameState.members.byId[memberId]) : memberId,
      })) : [];
      const decisionText = decision === 'rejected' ? '已婉拒' : job ? '參與 ' + job.participantCount + ' 人 · 評分 ' + job.quality : '已接洽並排期';
      result.recap.push({activity:'工作邀請', crisisId:id, label:offer.title, performers,
        text:offer.dateKey + ' · ' + decisionText + (job ? ' · 入賬 ¥' + number.format(job.revenueBooked) : '')});
    }
    for (const id of Object.keys(plan.crisisChoices)) {
      const event = gameState.records.crisisHistory.find(item => item.id === id);
      const cost = event.costSummary?.fundsDelta;
      const labels = { funds: '營運資金', chemistry: '團隊默契', fanTrust: '粉絲信任', goodwill: '好感度', walletIndex: '消費意願', reputation: '聲譽', boardTrust: '董事會信任', liveQuality: '公演品質', liveQualityCap: '公演品質上限', singleQuality: '單曲品質', trainingEfficiency: '訓練效率', overhead: '營運開支', fameCap: '知名度上限', trending: '話題度', planningDebt: '企劃欠帳', marketingDebt: '宣傳欠帳' };
      const effects = [...event.effectSummary.global, ...event.effectSummary.runtimeModifiers]
        .filter(item => labels[item.key])
        .map(item => labels[item.key] + ' ' + withSign(item.value, item.key === 'funds' ? '¥' : ''));
      for (const item of event.effectSummary.targetMembers) {
        const target = getMember(gameState, item.memberId);
        const metric = { morale: '士氣', stamina: '體力', fatigue: '疲勞', hiddenFatigue: '累積疲勞', loyalty: '忠誠度', confidence: '信心' }[item.key] ?? item.key;
        effects.push(`${memberName(target)}${metric} ${withSign(item.value)}`);
      }
      result.recap.push({ activity: event.title, crisisId: id, label: event.title, text: [
        event.optionLabel + '。', event.outcomeText,
        cost ? `處理資金變化 ${withSign(cost, '¥')}。` : '',
        effects.length ? effects.join('、') + '。' : '',
      ].filter(Boolean).join(' ') });
    }
    for (const item of draft.followupPlans) {
      const risk = conflicts[item.key].all.find(r => r.memberId === item.id);
      let action;
      if (item.key === 'career') {
        const job = gameState.records.jobHistory.find(j => j.eventId === item.entryId);
        if (!job) throw new Error('未能確認個人通告結算。');
        action = '個人通告' + ({ completed: '完成', cancelled: '取消', partial: '部分完成' }[job.status] ?? job.status);
      } else {
        const entry = gameState.schedules.calendar.find(e => e.id === item.entryId);
        if (!entry?.availableMemberIds.includes(item.id) || entry.conflictedMemberIds.includes(item.id)) throw new Error('減壓休息未能落實，請調整本週安排。');
        action = '已安排半日減壓休息';
      }
      result.recap.unshift({ activity: followups[item.key].label, label: item.name + '・' + followups[item.key].label, text: `${item.day} ${action}。安排前 → 本週衝突結算：${item.before} → ${risk.riskScore}（${burnoutTier[risk.riskTier]}風險）。` });
    }
    const conflictGroups = [[conflicts.burnout, '倦怠'], [conflicts.career, '發展受挫'], [conflicts.pressure, '曝光壓力']];
    for (const [group, label] of conflictGroups) {
      if (group.triggered.length) result.recap.push({ label, text: group.triggered.map(r =>
        memberName(getMember(gameState, r.memberId))).join('、') });
    }
    if (care) {
      const risk = conflicts.burnout.all.find(r => r.memberId === plan.careId);
      result.recap.unshift({ label: care.name + '・深層理療', text: `已付 ¥${number.format(care.cost)}。理療前後疲勞 ${number.format(care.before)} → ${number.format(care.after)}。本週衝突結算：倦怠${burnoutTier[risk.riskTier]}風險（${risk.riskScore}）。` });
    }
    if (graduation) result.recap.unshift({ label: graduation.memberName + '・畢業跟進',
      text: plan.gradAction !== 'persuade'
        ? `已完成商定嘅最後活動，成員已記入名人堂。${farewellText(graduation.style, graduation.revenue, graduation.fanImpact.trust, graduation.permanentFanTrustPenalty)}。`
        : `挽留${graduation.success ? '成功' : '未成功'}，成員仍在現役名單。面談前後畢業風險 ${draft.graduation.graduationRisk} → ${graduation.after.graduationRisk}，忠誠度 ${draft.graduation.loyalty} → ${graduation.after.loyalty}。` });
    if (signing) result.recap.push({ label: signing.candidate.generation + '入團', text: `${signing.candidate.name}（${signing.candidate.id}）已入團，簽約費 ¥${number.format(-signing.fundsDelta)}。` });
    if (upgrade) result.recap.push({ activity: '設施升級', label: upgrade.facility.label, text: `已升至 Lv.${upgrade.facility.level} · 支出 ¥${number.format(upgrade.cost)} · 每週維護費增加 ¥${number.format(upgrade.weeklyUpkeepDelta)} · ${upgrade.facility.effect.label} ${upgrade.facility.effect.display}` });
    if (scanResult) result.recap.push({ label: scanResult.profile.label,
      text: `已付 ¥${number.format(-scanResult.fundsDelta)}，找到 ${scanResult.candidates.length} 位候選人：${scanResult.candidates.map(candidate => candidate.name).join('、')}。` });
    if (contentJob) {
      const job = gameState.records.jobHistory.find(item => item.eventId === contentJob.id);
      if (!job) throw new Error('未能取得拍攝通告的結算，請重新預覽。');
      const status = { completed: '完成', partial: '部分完成', cancelled: '取消' }[job.status] ?? job.status;
      result.recap.push({ activity: '官方頻道拍攝', label: job.title, text: `${job.dateKey} · ${memberName(draft.lead)}的通告${status}。參與 ${job.participantCount} 人，製作品質 ${number.format(job.quality)}。` });
    }
    for (const [eventId, booking] of bookedEntries) {
      const show = gameState.schedules.calendar.find(entry => entry.id === eventId);
      const settlement = show?.liveSettlement;
      if (!settlement) throw new Error('未能取得這場公演的結算，請重新預覽。');
      const parts=gameState.records.liveHistory.findLast(r=>r.eventId===eventId)?.songParts ?? [];
      const credits=parts.map(p=>'《'+p.title+'》'+partCredit(p,id=>memberName(getMember(gameState,id)))+(p.performed?'':'（未能同台完成）')).join('；');
      const status = { held: '已舉行', partial: '減員演出', cancelled: '已取消' }[settlement.status] ?? settlement.status;
      result.recap.unshift({ activity: '劇場公演', showDate:booking.liveDate, performers: show.memberIds.map(id => ({ id, name: memberName(getMember(gameState, id)) })), label: '你安排的公演', text: `《${show.title}》 ${booking.liveDate} · ${status}，出演 ${settlement.status === 'cancelled' ? 0 : show.memberIds.length} 人，入場 ${number.format(settlement.attendance.actualAttendance)} 人次。${credits}${booking.setlist && settlement.status !== 'cancelled' ? ' 曲順：' + booking.setlist.split('\n').join(' → ') : ''}` },
        ...booking.liveCast.map(id => getMember(draft.state,id)).map(before => ({
          label: memberName(before),
          text: `${show.memberIds.includes(before.id) && settlement.status !== 'cancelled' ? '已出演' : describeAbsence(settlement.blockedReasonsByMember?.[before.id], settlement.status)}。全週疲勞 ${number.format(before.status.fatigue)} → ${number.format(getMember(gameState, before.id).status.fatigue)}。`,
        })));
    }
    const jobIds = [contentJob?.id, ...draft.followupPlans.filter(item => item.key === 'career').map(item => item.entryId)].filter(Boolean);
    settleAssessment(gameState, result, context.assessmentCasting, plan.assessment);
    settleSenior(gameState, result, senior, seniorChoice, context.seniorBooking, seniorGraduation && plan.gradAction === 'exploit' ? 'exploit' : 'warm');
    settleDebut(gameState, draft.debut, context.seniorBooking, training, result, describeAbsence);
    recordLastSlotSources(gameState, bookedEntries, context.seniorBooking, seniorChoice, context.assessmentCasting);
    settleLastSlot(gameState, plan, draft.lastSlot, context.lastSlotBooking, result);
    settleQuarter(gameState,draft.quarter,context.quarterReleased??[],result);
    if (plan.debutRestDate) result.recap.unshift({activity:'首演前減場',label:plan.debutRestDate,
      text:context.debutReleased.length ? context.debutReleased.map(id=>memberName(getMember(draft.state,id))).join('、')+'已讓出該場例行演出。' : '該場沒有可調走的拍檔演出。'});
    for (const other of seniorOptions(draft.state).seniors) {
      if (other.id !== senior?.id && other.age >= 30) settleSenior(gameState, result, other, '', null);
    }
    return { abilityRows, gameState, context, result, training, trainingGroup, practice: trainingEffects.practice, contentEventId: contentJob?.id, skillChanges: trainingEffects.skillChanges,
      achievementEvidence: { liveId: bookedEntries.keys().next().value, jobIds, release: released, training } };
  }

  function compareCoaches({ state, requested:plan }) {
    const employed = state.staff.allIds.map(id => state.staff.byId[id]);
    const hiredCandidates = new Set(employed.map(staff => staff.profile?.candidateId));
    const automatic = state.staff.byId[guessTechnicalCoachId(state)];
    const options = [
      { label: `自動選擇（${automatic?.profile?.name || automatic?.id || '無教練'}）`, salary: automatic?.status?.salary ?? 0 },
      ...employed.map(staff => ({ label: staff.profile?.name || staff.id, coachId: staff.id, salary: staff.status?.salary ?? 0 })),
      ...STAFF_CANDIDATE_CATALOG.filter(c => !hiredCandidates.has(c.id)).map(c => ({
        label: c.name, hireCoach: c.id, fee: c.signingCost, salary: c.weeklySalary,
      })),
    ];
    return options.map(({ label, coachId = '', hireCoach = '', fee = 0, salary }) => {
      const row = { label, fee, salary, selected: plan.coachId === coachId && plan.hireCoach === hireCoach };
      try {
        const branch = prepare({ ...plan, coachId, hireCoach },draft.projectedWeek);
        const { training, skillChanges } = simulateWeek(branch);
        return { ...row, choice: hireCoach ? 'hire:' + hireCoach : coachId ? 'staff:' + coachId : '',
          text: `經驗 ${number.format(training.totalExpGain)} · ${skillChanges.join('、')}。風險 ${training.injuryRiskScore.toFixed(2)} 分，${training.injuryTriggered ? '預計受傷' : '預計無受傷'}。` };
      } catch (error) {
        return { ...row, text: error.message };
      }
    });
  }

  function compareInjuryRisk(draft) {
    const plan = draft.requested;
    const facilities = buildFacilitiesManagerOverview(cloneGameState(draft.state)).facilityCards;
    const rows = [];
    function compare(activity, support, facilityKey) {
      const selected = activity === plan.activity && support === plan.support && facilityKey === plan.facilityKey;
      const facility = facilities.find(card => card.key === facilityKey);
      const label = [ACTIVITIES.find(a => a.id === activity).label, SUPPORTS.find(s => s.id === support).label,
        facility ? (facility.isMaxed ? `${facility.label}已滿級` : `升級${facility.label} ¥${number.format(facility.nextCost)}（每週維護費 +¥${number.format(facility.weeklyUpkeepDelta)}）`) : '現有醫療室'].join(' · ');
      try {
        const branch = prepare({ ...plan, activity, support, facilityKey },draft.projectedWeek);
        const { training, gameState, skillChanges, result } = simulateWeek(branch);
        const status = getMember(gameState, plan.memberId).status;
        const coach = gameState.staff.byId[training.coachId];
        const hire = selected && STAFF_CANDIDATE_CATALOG.find(candidate => candidate.id === plan.hireCoach);
        const coachPreview = selected ? `${coach?.profile?.name ?? coach?.id ?? '無教練'} · 預計 ${number.format(training.totalExpGain)} 經驗。${skillChanges.join('、')}。${hire ? `簽約費 ¥${number.format(hire.signingCost)}，週薪 ¥${number.format(hire.weeklySalary)}。` : ''}` : '';
        const activities = selected ? activitySummaries(result) : [];
        if (selected) draft.followForecast=followWeekReport(branch,gameState,describeAbsence,result.recap);
        rows.push({ selected, label, coachPreview, activities, mcForecast: selected ? result.mcDebut : undefined, lastSlot: selected ? result.lastSlot : undefined, forecast: selected ? weeklyOutcomes(training, status, gameState.global.funds - draft.state.global.funds) : undefined, choice: { activity, support, facilityKey }, text: `風險 ${training.injuryRiskScore.toFixed(2)} 分，${training.injuryTriggered ? '預計受傷' : '預計無受傷'}。週末體力 ${number.format(status.stamina)}，疲勞 ${number.format(status.fatigue)}。` });
      } catch (error) {
        if (selected) throw error;
        rows.push({ selected, label, text: error.message });
      }
    }
    for (const activity of new Set([plan.activity, 'normal', 'hard'])) {
      for (const support of new Set([plan.support, 'routine', 'rest', 'full-rest'])) {
        compare(activity, support, plan.facilityKey === 'medicalRoom' ? '' : plan.facilityKey);
        if (facilityWindow(draft.state)) compare(activity, support, 'medicalRoom');
      }
    }
    return rows;
  }

  return {
    isProducerReady,
    async setupProducer(payload) {
      if (saving || isProducerReady()) throw new Error('製作人檔案已建立或正在儲存。');
      let state = runtime.getState();
      const setup = createCozyWeekFacade({
        getState: () => state,
        setState(next) {
          state = next;
          return state;
        },
      });
      const result = setup.setupProducer(payload);
      await commitCheckpoint(state, null);
      return result;
    },
    getPulse() {
      const state = runtime.getState();
      const project = playerSingle(state);
      return {
        locked: Boolean(state.flags.runState?.locked),
        ...memberFollowups(state),
        graduationRisks: flaggedGraduations(state),
        funds: state.global.funds,
        fans: totalFans(state),
        project: project && {
          title: project.title,
          stage: state.singles.currentProject?.id === project.id ? singleStages[project.phase] : waitingSingleStage(state),
        },
      };
    },
    getBusinessSingle() {
      const state = runtime.getState();
      const project = playerSingle(state);
      return project && {
        title: project.title, roster: singleRoster(state, project.lineup),
        stage: project === state.singles.currentProject ? singleStages[project.phase] : waitingSingleStage(state),
      };
    },
    getFacilities() {
      return buildFacilitiesManagerOverview(cloneGameState(runtime.getState()));
    },
    getGoods() {
      return getFullWeekGoodsBrief(runtime.getState());
    },
    getReleasedSingles() {
      const state = runtime.getState();
      return (state.records.singleHistory ?? []).map((release, index) => ({
        id: release.id,
        number: index + 1,
        title: release.title,
        sales: Number.isFinite(release.actualSales) ? number.format(Math.round(release.actualSales)) : null,
        roster: singleRoster(state, release),
      })).reverse();
    },
    async savePairFollow(ids,intent) {
      if (saving) throw Error('正在儲存，請稍候。');
      const state=runtime.getState();
      if (state.flags?.runState?.locked || state.meta.tick>=state.meta.maxWeeks) throw Error('任期已完結。');
      const next=cloneGameState(state);
      if (ids===null) delete next.records.pairFollow;
      else next.records.pairFollow=makePairFollow(state,ids,intent);
      await commitCheckpoint(next,lastResult);
    },
    getCareerReview() {
      return buildCareerReview(runtime.getState());
    },
    getLastSlotStory() {
      return runtime.getState().records.lastSlotStory ?? null;
    },
    getDomeProgress() {
      return getDomeProgress(runtime.getState());
    },
    getDomeReviews() {
      return getDomeReviews(runtime.getState());
    },
    async chooseCareerWork(id) {
      if (saving) throw new Error('正在儲存，請稍候。');
      const state = runtime.getState();
      const review = buildCareerReview(state);
      if (!review) throw new Error('任期結束後可以揀代表作。');
      if (!review.works.some(work => work.id === id)) throw new Error('請從這段任期已發行的單曲或已演出的公演中選擇。');
      if (id === review.selectedWorkId) return review;
      const next = cloneGameState(state);
      next.records.careerWorkId = id;
      await commitCheckpoint(next, lastResult);
      return buildCareerReview(next);
    },
    getBriefing() {
      const state = runtime.getState();
      const brief = buildCozyWeekBriefing(state);
      const locked = Boolean(state.flags.runState?.locked);
      const liveUnavailable = {};
      const agenda={};
      const liveAssignments = scheduleAssignments(state, liveUnavailable,agenda);
      const focusMembers = brief.focusMembers.filter(({ id }) => canTrain(getMember(state, id)));
      return {
        ...brief,
        focusMembers,
        quarter:quarterWindow(state), margin:marginBrief(state), peerNotebook:notebookBrief(state), agenda,
        readiness:Object.fromEntries(state.members.allIds.map(id=>{
          const m=state.members.byId[id];
          const reasons=evaluateLiveMemberAvailability(m).reasons.map(k=>absenceGuidance[k]?.[0]??k);
          return [id,{name:memberName(m),stamina:Math.round(m.status.stamina),reasons}];
        })),
        singleProject: playerSingle(state)?.title,
        contentQuality: pastContentQuality(state, focusMembers),
        contentRisks: Object.fromEntries(focusMembers.map(({ id }) => {
          const { riskScore, triggered } = calculateFanPressureRisk(getMember(state, id));
          return [id, { riskScore, triggered }];
        })),
        ...memberFollowups(state),
        graduationRisks: flaggedGraduations(state).map(r => ({ ...r, farewells: ['warm', 'exploit'].map(style => farewellQuote(state, r.id, style)), advice: r.cannotPersuade ? null : previewPersuasion(state, r) })),
        coaches: state.staff.allIds.map(id => ({ id, label: state.staff.byId[id].profile?.name || id })),
        coachMarket: STAFF_CANDIDATE_CATALOG.filter(c => !state.staff.allIds.some(id => state.staff.byId[id].profile?.candidateId === c.id))
          .map(c => ({ id: c.id, label: c.name, fee: c.signingCost, salary: c.weeklySalary, affordable: state.global.funds >= c.signingCost })),
        trainingFocuses: Object.values(TRAINING_FOCUS).map(({ key, label }) => ({ key, label })),
        facilities: facilityWindow(state) ? buildFacilitiesManagerOverview(cloneGameState(state)).facilityCards : [],
        recruitOpen: state.meta.tick >= 26,
        candidates: state.meta.tick >= 26 ? listRecruitCandidates(state) : [],
        singleMembers: getEligibleSingleMembers(state).map(m => ({ id: m.id, label: memberName(m) })),
        weekProgram: theaterWeek(state.meta.date, state.meta.tick),
        weekDates: weekDates(state),
        liveDates: theaterWeek(state.meta.date, state.meta.tick).map(slot => slot.date),
        assessment: assessmentBrief(state),
        mcDebut: debutBrief(state),
        lastSlot: lastSlotBrief(state),
        senior: seniorBrief(state),
        mentorOptions: seniorOptions(state),
        liveAssignments, liveUnavailable,
        locked,
        goods: getFullWeekGoodsBrief(state),
        title: locked ? '本次營運已結束' : '今週點樣練？',
        summary: locked
          ? '你已完成這段營運。'
          : focusMembers.length
            ? '為一位成員定下練習強度，再決定休息安排。'
            : '今週沒有可參與練習的成員。',
        note: '加操可以加快成長，但要留意體力。其他成員和活動照原定安排。',
        context: '週末會一併結算訓練、休養和團體營運。細節可以在週報展開。',
        activities: ACTIVITIES,
        supportActions: SUPPORTS,
      };
    },
    previewPlan(rawPlan) {
      approvedPreview = null;
      try {
        const draft = prepare(rawPlan);
        const senior = seniorBrief(draft.state, draft.plan.mentorId, draft.plan.juniorId, true);
        const successor = draft.plan.senior === 'farewell' && farewellLesson(draft.state, senior);
        const seniorOutcome = { soloMC:'獨立帶 MC · '+(senior?.juniorName ?? ''), reduce:'減少本週例行公演', mentor:'週末同台帶教 · '+(senior?.juniorName ?? ''),
          farewell: successor ? '畢業接咪 · '+getMember(draft.state,successor.juniorId).profile.name_ja : '畢業公演 · 親自道別' };
        const member = getMember(draft.state, draft.plan.memberId);
        const unavailable = {};
        if (draft.cast.length) scheduleAssignments(draft.state, unavailable);
        const conflicts = unavailable[draft.plan.liveDate] ?? [];
        const busy = draft.cast.filter(member => conflicts.includes(member.id)).map(memberName);
        const injuryComparison = compareInjuryRisk(draft);
        const selected = injuryComparison.find(row => row.selected);
        draft.forecast = selected.forecast;
        draft.activityForecast = selected.activities;
        approvedPreview = draft;
        return {
          valid: true, followWeek:draft.followForecast, mcForecast: selected.mcForecast, lastSlot: selected.lastSlot, activityForecast: draft.activityForecast, forecast: draft.forecast, injuryComparison, coachComparison: compareCoaches(draft),
          headline: `${draft.name}・${draft.activity.label}（${TRAINING_FOCUS[draft.plan.focus].label}）`,
          summary: draft.restDate ? `預留 ${draft.restDate} ${draft.plan.support === 'full-rest' ? '全日休養' : '下午休息'}。` : '維持原定作息。',
          note: '體力、成長與營運結果會在本週結束後確認。',
          metrics: [{ label: '目前體力', value: number.format(member.status.stamina) }],
          outcomes: [...(draft.plan.marginChoice ? [marginBrief(draft.state).labels[draft.plan.marginChoice]] : []), ...(draft.plan.peerReply ? [notebookReplies[draft.plan.peerReply]] : []), ...(draft.voiceReply ? [draft.voiceReply.name + ' · ' + draft.voiceReply.label] : []), ...(draft.plan.assessment ? [`${assessmentBrief(draft.state).name} · ${assessmentActions[draft.plan.assessment]}`] : []),
            ...(draft.plan.senior ? [`${senior.name} · ${seniorOutcome[draft.plan.senior]}`] : []),
            ...(draft.facility ? [facilityQuote(draft.facility)] : []), ...(draft.graduation ? [`${draft.graduation.name} · ${draft.plan.gradAction !== "persuade" ? farewellQuote(draft.state, draft.plan.gradId, draft.plan.gradAction === "exploit" ? "exploit" : "warm") + "。確認後離開現役名單" : "安排挽留面談，結果在週報公布"}`] : []), ...(draft.candidate ? [`簽約 ${draft.candidate.name}（${draft.candidate.id}）· ¥${number.format(draft.candidate.recruitCost)}`] : []), ...(draft.scan ? [`${draft.scan.label} · ¥${number.format(draft.scan.cost)}`] : []), ...draft.followupPlans.map(item => `${item.day} · ${item.name}：${followups[item.key].action}`), ...(draft.carePreview ? [draft.carePreview] : []), ...Object.entries(draft.plan.crisisChoices).map(([id, choice]) => {
            const event = draft.state.schedules.inbox.find(entry => entry.id === id);
            return `${event.title} · ${choice === 'accepted' ? event.metadata.crisis.acceptLabel : event.metadata.crisis.rejectLabel}`;
          }), ...(draft.plan.singleCast.length ? [`${draft.plan.singleTitle || "新單曲"} · 選拔：${draft.plan.singleCast.map(id => memberName(getMember(draft.state, id))).join("、")}`, `C 位：${draft.plan.singleCenter ? memberName(getMember(draft.state, draft.plan.singleCenter)) : "自動選擇"}`] : []), ...(draft.jobDate ? [`${draft.jobDate} · ${memberName(draft.lead)}拍攝官方 ${draft.plan.content}。`] : []), ...describeFullWeekGoodsPreview(draft.goods), ...(draft.cast.length ? [`${draft.plan.liveDate} ${theaterWeek(draft.state.meta.date, draft.state.meta.tick).find(slot => slot.date === draft.plan.liveDate)?.time} · ${draft.plan.liveSize} 人劇場公演：${draft.cast.map(memberName).join("、")}`, `已知撞期 ${busy.length} 人${busy.length ? "：" + busy.join("、") : ""}`] : [])],
          warnings: member.status.stamina < 30 || member.status.hiddenFatigue >= 60
            ? ['成員目前較疲累，請考慮減低練習強度或安排休息。']
            : [],
          cue: sceneCue(draft, 'cozy-plan-preview', 'focused'),
        };
      } catch (error) {
        return { valid: false, errors: [error.message] };
      }
    },
    async resolveWeek(rawPlan) {
      if (saving) throw new Error('本週結算正在儲存。');
      const draft = approvedPreview;
      const plan = normalizeFullWeekPlan(rawPlan);
      if (!draft || draft.state !== runtime.getState() || JSON.stringify(draft.requested) !== JSON.stringify(plan)) {
        throw new Error('請重新預覽這個安排，再開始本週。');
      }

      const { abilityRows, gameState, context, result, achievementEvidence, training, trainingGroup, contentEventId, practice } = simulateWeek(draft);
      recordWeeklyAchievements(draft, gameState, result, context.newAchievements, achievementEvidence);
      settleVoiceReplies(draft, gameState, result, training, contentEventId, practice, achievementEvidence.liveId);
      recordMemberVoice(draft, gameState, result, training, contentEventId);
      recordEverydayStory(draft, gameState, result);
      settleNotebook(draft, gameState, result);
      settleMarginStory(draft, gameState, result);
      recordWeeklyEpisode(draft, gameState, result, training);
      recordCareerWeek(draft, gameState);
      result.followWeek=followWeekReport(draft,gameState,describeAbsence,result.recap);
      const domeReview = recordDomeReview(draft.state, gameState);
      if (domeReview) result.domeReview = domeReview;
      const actuals = activitySummaries(result);
      result.activityComparison = draft.activityForecast.map(row => {
        const actual = actuals.find(item => item.key === row.key && item.crisisId === row.crisisId && item.showDate === row.showDate);
        return { ...row, actual: actual?.value ?? '未有結算紀錄', actualPerformers: actual?.performers };
      });
      const oldMail = new Set([...pendingOffers(draft.state), ...draft.state.schedules.inbox.filter(isCrisisInboxEntry)].map(item => item.id));
      result.incomingMail = [...pendingOffers(gameState), ...gameState.schedules.inbox.filter(isCrisisInboxEntry)]
        .filter(item => !oldMail.has(item.id)).map(item => ({
          id:item.id, title:item.title, sender:item.metadata?.networkLabel || item.metadata?.sourceLabel || item.sender || '後台聯絡',
        }));
      result.scenes = weekScenes(draft, gameState, training, result, trainingGroup);
      const focusMember = getMember(gameState, plan.memberId) ?? draft.state.members.byId[plan.memberId];
      result.abilityReport = { name: memberName(focusMember), rows: [...abilityRows, {
        label: '全週淨變化', text: rosterChanges(rosterScores(getMember(draft.state, plan.memberId)), rosterScores(focusMember)),
      }] };
      await commitCheckpoint(gameState, result);
      runtime.lastTickContext = context;
      runtime.lastTickReport = context.reports;
      approvedPreview = null;
      return result;
    },
  };
}

function normalizeFullWeekPlan(plan) {
return { ...normalizeCozyWeekPlan(plan), peerReply:String(plan?.peerReply ?? ''), marginChoice:String(plan?.marginChoice ?? ''), parts:structuredClone(plan?.parts ?? []), restDay:String(plan?.restDay??''), debutRestDate:String(plan?.debutRestDate??''), quarter:plan?.quarter?.action ? Object.fromEntries(['action','lead','partner','title','song','date'].map(k=>[k,String(plan.quarter[k]??'')])) : undefined, mcDebut: normalizeDebutChoice(plan?.mcDebut), lastSlot: normalizeLastSlot(plan?.lastSlot), savedShows: (plan?.savedShows ?? []).map(show => ({
    liveDate:String(show.liveDate), liveSize:show.liveSize === 8 ? 8 : 16,
    parts:structuredClone(show.parts ?? []), liveCast:[...new Set((show.liveCast ?? []).map(String))], setlist:String(show.setlist || '').trim().slice(0,600),
  })), voiceReply: String(plan?.voiceReply ?? ''), mentorId: String(plan?.mentorId ?? ''), juniorId: String(plan?.juniorId ?? ''), senior: String(plan?.senior ?? ''), assessment: String(plan?.assessment ?? ''), coachId: String(plan?.coachId ?? ''), hireCoach: String(plan?.hireCoach ?? ''), focus: Object.hasOwn(TRAINING_FOCUS, plan?.focus) ? plan.focus : 'technical', facilityKey: String(plan?.facilityKey ?? ''), gradAction: String(plan?.gradAction ?? ''), gradId: String(plan?.gradId ?? ''), signId: String(plan?.signId ?? ''), scan: String(plan?.scan ?? ''), contentLead: plan?.content ? String(plan.contentLead ?? '') : '', career: String(plan?.career ?? ''), pressure: String(plan?.pressure ?? ''), careId: String(plan?.careId ?? ''), offerChoices: {...plan?.offerChoices}, crisisChoices: { ...plan?.crisisChoices }, singleCenter: String(plan?.singleCenter ?? ''), singleCast: [...new Set((plan?.singleCast ?? []).map(String))], singleTitle: String(plan?.singleTitle ?? '').trim().slice(0,60), content: ['YouTube', 'TikTok'].includes(plan?.content) ? plan.content : '', setlist: plan?.liveDate ? String(plan.setlist ?? '').trim().slice(0,600) : '', liveSize: Number(plan?.liveSize) === 8 ? 8 : 16, liveDate: String(plan?.liveDate || ''), liveCast: plan?.liveDate ? [...new Set((plan.liveCast ?? []).map(String))] : [], goodsSample: String(plan?.goodsSample || "photo"), goodsMember: String(plan?.goodsMember || ""), startGoods: plan?.startGoods === true };
}

function canTrain(member) {
  return evaluateMemberScheduleAvailability(member).available && !getMedicalRecoveryPlan(member);
}

const absenceGuidance = {
  sameDayConflict: ['同日有其他行程', '改選另一日演出'],
  staminaTooLow: ['體力不足', '先安排休息'],
  fatigueTooHigh: ['疲勞過高', '先安排休息'],
  hiddenFatigueTooHigh: ['累積疲勞過高', '先安排休息'],
  injured: ['受傷', '安排休養，康復前由其他成員替演'],
  medicalRecovery: ['康復安排限制出演', '安排休養，康復前由其他成員替演'],
  locked: ['暫停參與行程', '改選可出演成員'],
  inactive: ['非活動中成員', '改選可出演成員'],
  missing: ['缺少成員資料', '改選可出演成員'],
};

function describeAbsence(codes = [], status) {
  const reasons = codes.map(code => absenceGuidance[code]).filter(Boolean);
  if (!reasons.length) return status === 'cancelled' ? '未出演：公演已取消' : '未出演：未有具體原因記錄';
  return `未出演：${reasons.map(([reason]) => reason).join('、')}。下次可${[...new Set(reasons.map(([, advice]) => advice))].join('，或')}`;
}

function weekDates(state) {
  const date = new Date(`${state.meta.date}T00:00:00`);
  return Array.from({ length: WEEK_DAYS }, () => {
    const day = toIsoDate(date);
    date.setDate(date.getDate() + 1);
    return day;
  });
}

function findRestDate(state, memberId, liveDates) {
  const reserved = new Set(state.schedules.calendar
    .filter(isEntryActive)
    .filter((entry) => matchScheduleMembers(state, {
      memberIds: entry.requestedMemberIds ?? entry.memberIds,
      memberNames: entry.memberNames,
    }).memberIds.includes(memberId))
    .map((entry) => resolveScheduleDateParts(entry, state.meta.date).dateKey));
  for (const date of liveDates) reserved.add(date);
  const date = new Date(`${state.meta.date}T00:00:00`);
  date.setDate(date.getDate() + WEEK_DAYS - 1);
  for (let day = 0; day < WEEK_DAYS; day += 1) {
    const dateKey = toIsoDate(date);
    if (!reserved.has(dateKey)) return dateKey;
    date.setDate(date.getDate() - 1);
  }
  return '';
}

function singleRoster(state, lineup) {
  return (lineup.senbatsuIds ?? []).map(id => {
    const member = getMember(state, id);
    return { id, name: member ? memberName(member) : String(id), isCenter: id === lineup.centerId };
  });
}

function activitySummaries(result) {
  return result.recap.filter(row => row.activity).map(row => ({
    key: row.activity,
    ...(row.crisisId ? { crisisId: row.crisisId } : {}),
    ...(row.showDate ? {showDate:row.showDate} : {}),
    ...(row.performers ? { performers: row.performers } : {}),
    value: (row.crisisId && row.activity !== '工作邀請') || row.activity === '劇場公演' ? row.text : `${row.label} · ${row.text}`,
  }));
}

function weeklyOutcomes(training, status, fundsDelta) {
  return [
    { label: '練習經驗', value: withSign(training.totalExpGain) },
    { label: '週末體力', value: number.format(status.stamina) },
    { label: '週末疲勞', value: number.format(status.fatigue) },
    { label: '訓練受傷', value: training.injuryTriggered ? '受傷' : '無受傷' },
    { label: '全週資金變動', value: withSign(fundsDelta, '¥') },
  ];
}

function buildResult(draft, member, next, context, effects) {
  const { training, skillChanges, staminaAfter, beforeRecovery, afterRecovery, goodsRecap } = effects;
  const before = getMember(draft.state, member.id);
  const stamina = member.status.stamina;
  const staminaDelta = stamina - before.status.stamina;
  const fatigueDelta = member.status.fatigue - before.status.fatigue;
  const fundsDelta = next.global.funds - draft.state.global.funds;
  const fansDelta = totalFans(next) - totalFans(draft.state);
  const finance = context.reports.find(({ phase }) => phase === 'finance').stats;
  const restLabel = draft.restDate ? `${draft.restDate} 已安排${draft.plan.support === 'full-rest' ? '全日休養' : '半日休息'}。` : '維持原定作息。';
  const injuryNote = `受傷風險 ${training.injuryRiskScore.toFixed(2)} 分，${training.injuryTriggered ? '已受傷' : '無受傷'}。`;
  const recap = [
    { label: '練習', text: `${draft.activity.label}（${TRAINING_FOCUS[training.focus]?.label ?? training.focus}）· ${next.staff.byId[training.coachId]?.profile?.name ?? training.coachId ?? '無教練'}，獲得 ${number.format(training.totalExpGain)} 經驗。練習後體力 ${number.format(staminaAfter)}。${injuryNote}` },
    { label: '能力', text: `${skillChanges.join('、')}。` },
    { label: '休息與疲勞', text: `${restLabel} 疲勞結算前後，體力由 ${number.format(beforeRecovery)} 變為 ${number.format(afterRecovery)}。全週疲勞 ${withSign(fatigueDelta)}。` },
    { label: '團體營運', text: `本週資金 ${withSign(fundsDelta, '¥')}，粉絲 ${withSign(fansDelta)}。帳目已結算收入 ¥${number.format(finance.inflow)}、支出 ¥${number.format(finance.outflow)}。${finance.blockedEntries ? `另有 ${finance.blockedEntries} 項支出未能付款。` : ''}` },
  ];

  const stats = Object.fromEntries(context.reports.map(report => [report.phase, report.stats]));
  if (stats.live?.processedLives > 0) {
    const live = stats.live;
    recap.push({ label: '公演', text: `完整舉行 ${live.heldLives} 場，部分完成 ${live.partialLives} 場，取消 ${live.cancelledLives} 場。共 ${number.format(live.totalAttendance)} 人次入場。` });
  }
  if (stats.jobs?.dueJobs > 0) {
    const jobs = stats.jobs;
    recap.push({ label: '工作通告', text: `本週到期 ${jobs.dueJobs} 項，完成 ${jobs.completedJobs} 項，部分完成 ${jobs.partialJobs} 項，取消 ${jobs.cancelledJobs} 項。` });
  }
  if (Number.isFinite(stats.fanbase?.avgTrust)) {
    recap.push({ label: '粉絲反應', text: `各粉絲群平均信任度 ${number.format(stats.fanbase.avgTrust)}，平均留存度 ${number.format(stats.fanbase.avgRetention)}。` });
  }
  if (stats.conflict?.burnoutHighRisk > 0) {
    recap.push({ label: '成員壓力', text: `團內有 ${stats.conflict.burnoutHighRisk} 位成員處於高倦怠風險。` });
  }
  if (stats.crisis?.queuedCount > 0) {
    recap.push({ label: '危機事件', text: `本週新增 ${stats.crisis.queuedCount} 宗危機事件待處理。` });
  }

  return {
    comparison: draft.forecast ? weeklyOutcomes(training, member.status, fundsDelta).map((row, index) => ({
      ...draft.forecast[index], actual: row.value,
    })) : [],
    success: !training.injuryTriggered,
    eyebrow: `第 ${next.meta.tick} 週結算`,
    headline: `${draft.name}・練習週報`,
    summary: injuryNote || (stamina < 30 ? '今週完成練習，體力偏低，下週可以留多啲時間休息。' : '今週已完成練習，以下係能力同體力嘅變化。'),
    metrics: [
      { label: '練習經驗', value: withSign(training.totalExpGain) },
      { label: '體力', value: `${number.format(stamina)}（${withSign(staminaDelta)}）` },
      { label: '營運資金', value: withSign(fundsDelta, '¥') },
    ],
    recap,
    goodsRecap,
    cue: sceneCue(draft, 'cozy-training-steady', training.injuryTriggered ? 'worried' : 'neutral'),
  };
}

function rosterScores(member) {
  const rating = getRosterFmRating(member);
  return new Map([['CA', rating.currentAbility], ['PA', rating.potentialAbility],
    ...rating.groups.flatMap(group => group.fields.map(field => [field.label, field.value]))]);
}

function formatAbilityDelta(hundredths) {
  const arrow = hundredths < 0 ? '↓' : hundredths >= 10 ? '↑↑' : '↑';
  const whole = Math.floor(Math.abs(hundredths) / 100);
  return whole ? `${arrow} ${hundredths < 0 ? '−' : '+'}${whole}` : arrow;
}

function rosterChanges(before, after) {
  const changes = [];
  for (const [label, score] of after) {
    if (!Number.isFinite(score) || !Number.isFinite(before.get(label))) continue;
    const delta = Math.round(score * 100) - Math.round(before.get(label) * 100);
    if (delta) changes.push(label + ' ' + formatAbilityDelta(delta));
  }
  return changes.join('、') || '能力持平';
}

const skillLabels = {
  dance: '舞蹈', vocal: '歌唱', expression: '表情', stage_presence: '舞台表現',
  pressure: '抗壓', consistency: '穩定性', professionalism: '專業度', confidence_proxy: '信心',
  fan_service: '粉絲互動', talk: '談話', variety_sense: '綜藝感', sns_skill: '社交媒體',
  commercial_value: '商業價值', teamwork: '團隊合作',
  leadership: '領導力', work_rate: '工作投入', adaptability: '適應力',
  stamina: '體能', availability: '出勤能力', recovery: '恢復力',
};

function getSkillChanges(focus, before, after) {
  const { primary, secondary } = TRAINING_FOCUS[focus];
  const changes = [];
  for (const key of [...primary, ...secondary]) {
    const hundredths = Math.round(((after[key] ?? 0) - (before[key] ?? 10)) * 100);
    if (hundredths) changes.push(`${skillLabels[key]} ${formatAbilityDelta(hundredths)}`);
  }
  return changes.length ? changes : ['能力持平'];
}

function sceneCue(draft, sceneId, expression) {
  return { sceneId, actorId: draft.plan.memberId, expression, propIds: ['headphones'] };
}

function memberName(member) {
  return member.profile.name_zh_hk || member.profile.name_ja || member.id;
}

function totalFans(state) {
  return Object.values(state.fanbase.segments).reduce((total, segment) => total + Number(segment.size || 0), 0);
}

function withSign(value, unit = '') {
  const rounded = Math.round(value * 100) / 100;
  return `${rounded < 0 ? '−' : rounded > 0 ? '+' : ''}${unit}${number.format(Math.abs(rounded))}`;
}

function facilityQuote(card) {
  return `${card.label} Lv.${card.level} → Lv.${card.level + 1} · ¥${number.format(card.nextCost)} · 每週維護費增加 ¥${number.format(card.weeklyUpkeepDelta)} · ${card.effect.label} ${card.effect.display} → ${card.nextEffect.display}`;
}
