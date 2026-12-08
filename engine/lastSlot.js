import { careerLogs } from './seniorCareer.js';
import { getEligibleSingleMembers } from './singleEngine.js';
import { theaterWeek } from './theaterProgram.js';
import { evaluateLiveMemberAvailability } from './liveEngine.js';

const played = entry => ['held', 'partial'].includes(entry?.liveSettlement?.status);
const describe = member => ({
  id: member.id, name: member.profile.name_zh_hk || member.profile.name_ja || member.id,
  generation: Number(member.profile.generationSort),
});

function remember(sources, id, show, role) {
  if (show?.id && show.dateKey && (!sources[id] || sources[id].date <= show.dateKey)) {
    sources[id] = {eventId:show.id, date:show.dateKey, title:show.title, role};
  }
}

// Old checkpoints can still supply an explicit billed cast or a completed
// teaching scene. Routine staff casting and last-minute recalls are excluded.
function priorSources(state) {
  const sources = {};
  for (const show of state.schedules.calendar) {
    if (!show.id.startsWith('v2_full_week_live_') || !played(show)) continue;
    for (const id of show.requestedMemberIds ?? []) {
      if (show.availableMemberIds.includes(id)) remember(sources, id, show, 'cast');
    }
  }
  for (const career of careerLogs(state.records)) {
    for (const lesson of career.lessons ?? []) {
      remember(sources, lesson.juniorId,
        {id:lesson.eventId, dateKey:lesson.date, title:lesson.title}, lesson.role);
    }
  }
  return sources;
}

export function recordLastSlotSources(state, bookings, seniorBooking, seniorChoice, assessment) {
  if (state.records.lastSlotStory) return;
  if (!bookings.size && !seniorBooking?.eventId && !assessment) return;
  const sources = state.records.lastSlotSources ??= priorSources(state);
  const add = (eventId, ids, role) => {
    const show = state.schedules.calendar.find(entry => entry.id === eventId);
    if (!played(show)) return;
    for (const id of ids) {
      if (state.members.byId[id]?.profile.generationSort >= 17 && show.availableMemberIds.includes(id)) {
        remember(sources, id, show, role);
      }
    }
  };
  for (const [id, booking] of bookings) add(id, booking.liveCast, 'cast');
  if (seniorBooking && ['mentor','soloMC'].includes(seniorChoice)) {
    add(seniorBooking.eventId, [seniorBooking.juniorId], seniorChoice);
  }
  if (assessment && ['perform','encore'].includes(assessment.choice)) add(assessment.eventId, [assessment.memberId], 'cast');
}

export function lastSlotBrief(state) {
  const story = state.records.lastSlotStory ?? null;
  const eligible = getEligibleSingleMembers(state);
  const incumbents = eligible.map(describe);
  if (story || state.flags.runState?.locked) return {story, juniors:[], incumbents};
  const sources = state.records.lastSlotSources ?? priorSources(state);
  const projects = [state.singles?.currentProject, ...(state.singles?.queuedProjects ?? [])];
  const selected = new Set([
    ...state.records.singleHistory.flatMap(release => release.senbatsuIds ?? []),
    ...projects.flatMap(project => project?.lineup.senbatsuIds ?? []),
  ]);
  const juniors = eligible.filter(member => member.profile.generationSort >= 17 && sources[member.id] &&
    !selected.has(member.id) && !member.history?.singles?.some(credit => ['center','senbatsu'].includes(credit.role)))
    .map(member => ({...describe(member), source:sources[member.id]}))
    .sort((a,b) => b.source.date.localeCompare(a.source.date));
  return {story, juniors, incumbents};
}

export function normalizeLastSlot(input) {
  return {action:String(input?.action || ''), juniorId:String(input?.juniorId || ''),
    incumbentId:String(input?.incumbentId || ''), date:String(input?.date || '')};
}

export function prepareLastSlot(state, plan, hasSingle) {
  const choice = plan.lastSlot;
  const story = state.records.lastSlotStory;
  if (!story && !choice.action) return null;
  if (['completed','closed','producing'].includes(story?.status)) {
    if (choice.action) throw Error('今次試位已經定案。');
    return null;
  }
  if (!story) {
    if (hasSingle || !['keep','trial'].includes(choice.action)) throw Error('請在籌備新單曲時選擇試位安排。');
    const {juniors,incumbents} = lastSlotBrief(state);
    const junior = juniors.find(member => member.id === choice.juniorId);
    const incumbent = incumbents.find(member => member.id === choice.incumbentId);
    if (!junior || !incumbent || junior.generation <= incumbent.generation ||
        !plan.singleCast.includes(incumbent.id) || plan.singleCast.includes(junior.id) || plan.singleCenter === incumbent.id) {
      throw Error('請在單曲草案選一位較早入團的原位成員，並從曾被點名出演、未入選過的後輩中選擇試位人選。原位須留給 C 位以外的成員。');
    }
    return {step:'opening', junior, incumbent, nomination:choice.action};
  }
  if (plan.singleCast.length || plan.singleTitle) throw Error('已有試位中的單曲草案，請先完成最後一位選拔。');
  if (story.status === 'booked') {
    if (choice.action && !(choice.action === 'replace' && story.nomination === 'trial')) throw Error('請重新選擇提交出演名單前的試位安排。');
    const date = choice.date || story.show.date;
    const bill = theaterWeek(state.meta.date, state.meta.tick).find(show => show.date === date);
    if (!bill || bill.title !== story.show.title) throw Error('請選同一套已排練演目嘅場次。');
    return {step:'aftershow', bill, replacement:choice.action === 'replace',
      requestedId:story.nomination === 'keep' || choice.action === 'replace' ? story.incumbentId : story.juniorId};
  }
  if (!choice.action) return null;
  if (!['select-junior','select-incumbent'].includes(choice.action) || hasSingle) throw Error('請重新選擇這張單曲的最後一個選拔位。');
  const selectedId = choice.action === 'select-junior' ? story.juniorId : story.incumbentId;
  const members = getEligibleSingleMembers(state);
  if (!members.some(member => member.id === selectedId)) throw Error('這位成員現在未能參與單曲製作，可以等候或改選另一位。');
  const cast = story.draftCast.map(id => id === story.incumbentId ? selectedId : id)
    .filter(id => state.members.allIds.includes(id));
  if (cast.length < 5) throw Error('草案現役成員不足五人，這張單曲未能開工。');
  return {step:'selection', selectedId, cast};
}

// Bind the scene to one actual bill. The ordered slot is the last mark on its
// blocking sheet. Existing custom casts are honoured, including their order.
export function castLastSlotShow(state, decision, manual, reservedIds) {
  if (decision?.step !== 'aftershow') return null;
  const story = state.records.lastSlotStory;
  const show = state.schedules.inbox.find(entry => entry.source === 'storyMode:autoTheater' &&
    entry.dateKey === decision.bill.date && entry.metadata?.storyWeek === state.meta.tick + 1);
  if (!show || reservedIds.includes(show.id)) throw Error('這一場已有其他演出安排，請改選另一場試位。');
  const requested = decision.requestedId;
  const standby = requested === story.juniorId ? story.incumbentId : story.juniorId;
  const size = show.memberIds.length;
  if (manual && show.title !== decision.bill.title) throw Error('呢場另排咗特別演目，請選返已排練嗰套公演。');
  if (manual && (show.memberIds.at(-1) !== requested || show.memberIds.includes(standby))) {
    throw Error('自選公演的最後一位與試位安排不同，請調整這場的出演次序，或選另一日試位。');
  }
  if (!manual) {
    const otherIds = [...new Set(show.memberIds)]
      .filter(id => id !== requested && id !== standby && state.members.allIds.includes(id));
    show.memberIds = [...otherIds.slice(0, size-1), requested];
  }

  return {date:show.dateKey, title:show.title, eventId:show.id, slot:show.memberIds.length, requestedId:requested};
}

export function measureLastSlotAvailability(state, booking) {
  if (!booking) return;
  const show = state.schedules.calendar.find(item => item.id === booking.eventId);
  const junior = state.members.byId[state.records.lastSlotStory.juniorId];
  booking.juniorAvailable = Boolean(show && junior && evaluateLiveMemberAvailability(junior, show).available &&
    !state.schedules.calendar.some(item => item.id !== show.id && item.dateKey === show.dateKey &&
      !['cancelled','rejected'].includes(item.status) && item.memberIds?.includes(junior.id)));
}

export function settleLastSlot(state, plan, decision, booking, result) {
  const records = state.records;
  const week = state.meta.tick;
  let story = records.lastSlotStory;
  let scene;
  if (decision?.step === 'opening') {
    const {junior, incumbent, nomination} = decision;
    const next = theaterWeek(state.meta.date, week)[0];
    story = records.lastSlotStory = {
      status:'booked', openingWeek:week, juniorId:junior.id, juniorName:junior.name,
      incumbentId:incumbent.id, incumbentName:incumbent.name, source:{...junior.source},
      singleTitle:plan.singleTitle || '新單曲', centerId:plan.singleCenter, draftCast:[...plan.singleCast],
      nomination, replacement:false, show:{date:next.date, title:next.title, slot:next.size},
    };
    scene = 'opening';
  } else if (decision?.step === 'aftershow') {
    const show = state.schedules.calendar.find(entry => entry.id === booking?.eventId);
    if (!show?.liveSettlement) throw Error('試位場次未有正式公演紀錄，請重新預覽。');
    const actualIds = played(show) ? [...show.availableMemberIds] : [];
    const requestedIds = show.requestedMemberIds ?? [];
    const performerId = actualIds.includes(booking.requestedId) ? booking.requestedId : null;
    const performer = state.members.byId[performerId];
    story.show = {...booking, status:show.liveSettlement.status, actualIds, performerId,
      requestedIds:[...requestedIds], performerName:performer ? describe(performer).name : '',
      reasons:show.liveSettlement.blockedReasonsByMember?.[booking.requestedId] ?? []};
    story.replacement = decision.replacement;
    story.decisionTiming = 'before-bill';
    story.outcome = !played(show) ? 'cancelled' : performerId !== booking.requestedId ? 'missed' :
      performerId === story.juniorId ? 'performed' : decision.replacement ? 'replaced' : 'kept';
    story.status = 'selection';
    story.showWeek = week;
    scene = 'aftershow';
  } else if (decision?.step === 'selection') {
    story.status = 'producing';
    story.selectedId = decision.selectedId;
    story.projectId = 'v2_full_week_single_' + (week-1);
    story.selectionWeek = week;
    scene = 'selection';
  }
  if (!story || ['completed','closed'].includes(story.status)) return;
  const release = story.projectId && records.singleHistory.find(row => row.id === story.projectId);
  if (release) {
    story.release = {id:release.id, title:release.title, week:release.settledAtTick+1, senbatsuIds:[...release.senbatsuIds]};
    story.releaseWeek = story.release.week;
    story.status = 'completed';
    scene = 'release';
  } else {
    const departed = [story.juniorId,story.incumbentId].every(id => !state.members.allIds.includes(id));
    const shortCast = story.draftCast.filter(id => id !== story.incumbentId && state.members.allIds.includes(id)).length < 4;
    if (state.flags.runState?.locked || (story.status !== 'producing' && (departed || shortCast))) {
      story.status = 'closed';
      story.closeReason = state.flags.runState?.locked ? 'tenure' : 'roster';
      story.closeWeek = week;
      scene = 'closed';
    }
  }
  if (scene) result.lastSlot = {scene, story:structuredClone(story)};
}
