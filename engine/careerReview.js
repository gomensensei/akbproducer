import { careerLogs } from './seniorCareer.js';
import { getTwentyPointAbility } from './hardcoreEngine.js';

const format = new Intl.NumberFormat('zh-HK', {maximumFractionDigits:2});
const happened = status => status === 'held' || status === 'partial';
const activityNames = {technical:'技術',mental:'心理',physical:'體能',social:'社交'};

function nameOf(state, id) {
  const profile = state.members?.byId?.[id]?.profile;
  return profile?.name_zh_hk || profile?.name_ja ||
    state.records.hallOfFame?.find(entry => entry.memberId === id)?.memberName || String(id);
}

// Store only settled casts and the few fields needed by the book. The full live
// reports, calendar and tick logs have their own retention limits.
function stageRecords(state, tick) {
  const shows = new Map();
  const entries = state.schedules?.calendar ?? [];
  for (const live of state.records.liveHistory ?? []) {
    if ((tick !== undefined && live.tick !== tick) || !live.eventId || live.subtype !== 'theater' || !happened(live.status)) continue;
    shows.set(live.eventId, {id:live.eventId, title:live.title, date:live.dateKey, week:live.tick+1,
      cast:live.performerIds ?? [], attendance:live.attendance});
  }
  for (const entry of entries) {
    if ((tick !== undefined && entry.completedAtTick !== tick) || !entry.id || entry.subtype !== 'theater' || !happened(entry.liveSettlement?.status)) continue;
    const cast = entry.availableMemberIds ?? shows.get(entry.id)?.cast ?? [];
    const centerId = entry.centerId || entry.metadata?.centerId;
    shows.set(entry.id, {id:entry.id,title:entry.title,date:entry.dateKey,
      week:entry.metadata?.storyWeek ?? (entry.completedAtTick === undefined ? shows.get(entry.id)?.week : entry.completedAtTick+1),
      cast, centerId:cast.includes(centerId) ? centerId : undefined,
      attendance:entry.liveSettlement.attendance?.actualAttendance ?? shows.get(entry.id)?.attendance});
  }
  return [...shows.values()];
}

function priorArchive(state) {
  return {shows:stageRecords(state),focus:{},releaseDates:{}};
}

export function recordCareerWeek(draft, state) {
  const archive = state.records.careerArchive ??= priorArchive(draft.state);
  if (archive.lastWeek === state.meta.tick) return;
  archive.lastWeek = state.meta.tick;
  archive.shows.push(...stageRecords(state, draft.state.meta.tick));
  for (const single of state.records.singleHistory ?? []) {
    if (single.settledAtTick === draft.state.meta.tick) archive.releaseDates[single.id] = draft.state.meta.date;
  }

  const {memberId, focus} = draft.plan;
  const previous = draft.state.members.byId[memberId];
  const decision = [draft.activity.label, activityNames[focus], draft.support.label].filter(Boolean).join('、');
  const record = archive.focus[memberId] ??= {id:memberId, count:0, firstWeek:state.meta.tick,
    initialCA:getTwentyPointAbility(previous), firstDecision:decision};
  record.count++;
  record.lastWeek = state.meta.tick;
  record.lastDecision = decision;
}

function event(week,text) {
  return {week,text};
}

function replayOf(lesson) {
  return lesson?.eventId ? {mentorId:lesson.mentorId,juniorId:lesson.juniorId,eventId:lesson.eventId} : undefined;
}

function developmentChapter(state, archive) {
  const goals = state.records.mcDebuts ?? [];
  const goal = goals.findLast(g => g.status === 'completed') ?? goals.at(-1);
  if (goal?.events?.length) {
    const goalEvents = new Set(goal.events.map(e => e.eventId).filter(Boolean));
    const lesson = careerLogs(state.records).flatMap(log => log.lessons ?? [])
      .filter(l => goalEvents.has(l.eventId)).sort((a,b) => b.week-a.week)[0];
    return {title:goal.juniorName+'的首演約定',
      text:'你安排'+goal.mentorName+'陪'+goal.juniorName+'準備第一次獨立主持。'+
        (goal.status === 'completed' ? '佢最後親自接過支咪。' : '檔期完結時，佢仍未完成約定嘅首演。'),
      events:goal.events.map(e => event(e.week,e.text)),replay:replayOf(lesson)};
  }
  const member = Object.values(archive.focus).sort((a,b) => b.count-a.count || a.firstWeek-b.firstWeek)[0];
  if (member) {
    const name = nameOf(state, member.id);
    const performer = state.members.byId[member.id];
    const ca = getTwentyPointAbility(performer);
    const initialCA = Number.isFinite(member.initialCA) ? getTwentyPointAbility(performer, member.initialCA) : null;
    const scores = Number.isFinite(ca) && Number.isFinite(initialCA) ?
      '第 '+member.firstWeek+' 週練習前，佢嘅現有能力係 '+format.format(initialCA)+'/20，任期結束時係 '+format.format(ca)+'/20。' : '';
    const events = [event(member.firstWeek,'你為'+name+'安排'+member.firstDecision+'。')];
    if (member.lastWeek !== member.firstWeek) events.push(event(member.lastWeek,'你再次點名'+name+'，揀咗'+member.lastDecision+'。'));
    return {title:name+'的練習週記',text:'手帳記低你有 '+member.count+' 週揀咗'+name+'做焦點。'+scores,events};
  }
  const week = state.records.achievements?.weeks?.findLast(w => w.focus && w.decision);
  if (week) return {title:week.focus+'的練習週記',text:'成就手帳留低了這次安排。',
    events:[event(week.week,week.focus+'擔任焦點，你揀咗'+week.decision+'。')]};
  const lesson = careerLogs(state.records).flatMap(log => log.lessons ?? []).sort((a,b) => b.week-a.week)[0];
  if (lesson) return {title:lesson.juniorName+'的舞台經歷',text:'帶教手帳記低佢同前輩上台嘅一日。',
    events:[event(lesson.week,lesson.date+'《'+lesson.title+'》 · '+(lesson.role === 'soloMC' ? '獨立主持 MC' : '同台帶教'))],replay:replayOf(lesson)};
  return {title:'成員的練習週記',text:'這份存檔沒有留下焦點成員的個別安排。',events:[]};
}

function legacyChapter(state, works) {
  const hall = state.records.hallOfFame?.findLast(h => h.farewell?.successorId && h.farewell.eventId);
  if (hall) {
    const successor = nameOf(state,hall.farewell.successorId);
    const log = careerLogs(state.records).find(l => l.memberId === hall.memberId);
    const scene = log?.scenes?.find(s => s.eventId === hall.farewell.eventId && s.title === '畢業公演');
    return {title:successor+'接過支咪',text:hall.farewell.date+'，'+hall.memberName+'在畢業公演將支咪交畀'+successor+'。',
      events:hall.farewell.line ? [event(scene?.week ?? hall.tick,hall.farewell.line)] : [],
      replay:scene ? {mentorId:hall.memberId,eventId:hall.farewell.eventId} : undefined};
  }
  const lesson = careerLogs(state.records).flatMap(log => log.lessons ?? []).sort((a,b) =>
    b.week-a.week || String(b.date).localeCompare(String(a.date)))[0];
  if (lesson) {
    const mentor = nameOf(state,lesson.mentorId);
    const latestTogether = works.filter(w => w.kind === 'live' && w.date > lesson.date &&
      w.cast.some(m => m.id === lesson.mentorId) && w.cast.some(m => m.id === lesson.juniorId))
      .sort((a,b) => String(b.date).localeCompare(String(a.date)))[0];
    if (latestTogether) return {title:mentor+'與'+lesson.juniorName+'最後一次同台',
      text:'兩個人從接咪練習走到《'+latestTogether.title+'》，嗰晚嘅出演名單上仲有佢哋兩個嘅名。',
      events:[event(lesson.week,lesson.date+' · 《'+lesson.title+'》 · '+(lesson.role==='soloMC'?'獨立主持 MC':'同台帶教')),
        event(latestTogether.week,latestTogether.date+' · 《'+latestTogether.title+'》 · 同場出演')],replay:replayOf(lesson)};
    return {title:mentor+'與'+lesson.juniorName+'的最後一次同台紀錄',
      text:lesson.role === 'soloMC' ? lesson.juniorName+'獨立主持嗰段 MC，'+mentor+'在台側陪住佢。' :
        mentor+'帶住'+lesson.juniorName+'，一齊喺劇場練接咪。',
      events:[event(lesson.week,lesson.date+' · 《'+lesson.title+'》')],replay:replayOf(lesson)};
  }
  const show = works.filter(w => w.kind === 'live' && w.cast.length).sort((a,b) =>
    b.week-a.week || String(b.date).localeCompare(String(a.date)))[0];
  if (show) return {title:'留在劇場的陣容',text:show.cast.map(m=>m.name).join('、')+'一齊演完呢場公演。',
    events:[event(show.week,show.date+' · 《'+show.title+'》')]};
  return {title:'任期最後一頁',text:'手帳沒有留下同台帶教或交棒的紀錄。',events:[]};
}

function worksFrom(state,archive) {
  const castOf = ids => (ids ?? []).map(id => ({id,name:nameOf(state,id)}));
  const singles = (state.records.singleHistory ?? []).map(single => ({
    id:'single:'+single.id,kind:'single',title:single.title,week:single.settledAtTick+1,
    date:archive.releaseDates[single.id] ?? single.settledAtDate ?? '',
    cast:castOf(single.senbatsuIds),centerName:single.centerId ? nameOf(state,single.centerId) : '',
    detail:Number.isFinite(single.actualSales) ? '發行銷量 '+format.format(Math.round(single.actualSales))+' 張' : '已發行',
  }));
  const shows = archive.shows.map(show => ({id:'live:'+show.id,kind:'live',week:show.week,
    date:show.date,title:show.title,cast:castOf(show.cast),centerName:show.centerId ? nameOf(state,show.centerId) : '',
    detail:Number.isFinite(show.attendance) ? '入場 '+format.format(show.attendance)+' 人' : '已演出'}));
  const personal = w => w.kind === 'single' || w.id.startsWith('live:v2_full_week_live_');
  return [...singles,...shows].sort((a,b) =>
    Number(personal(b))-Number(personal(a)) || b.week-a.week || String(b.date).localeCompare(String(a.date)));
}

function domeSummary(state, archive, endingKey) {
  const immediate = {bankruptcy:'營運資金耗盡，董事會提早結束任期。',board_dismissal:'董事會信任跌至零，任期提早結束。',
    double_single_bomb:'連續兩張單曲銷量低於預測八成，任期提早結束。'};
  if (immediate[endingKey]) return immediate[endingKey];
  const evaluation = state.records.hardcore?.latestEvaluation;
  if (!evaluation) return '東京巨蛋挑戰已經結算。';
  const missed = {funds:'營運資金',fanTrust:'粉絲信任',coreFans:'核心粉絲人數',squadPower:'選拔實力',stageSkills:'選拔舞台三項'};
  const targets = Object.keys(missed).filter(k => evaluation.checks?.[k] === false).map(k => missed[k]);
  const title = evaluation.lineup?.title ?? (evaluation.lineup?.source === 'singles.currentProject' ? state.singles?.currentProject?.title :
    evaluation.lineup?.source === 'records.singleHistory' ? evaluation.latestSingle?.title : '');
  const lineup = evaluation.squad?.checkedCount === 16 ? (title ? '《'+title+'》嘅' : '最後判定嘅')+'16 人選拔平均能力為 '+format.format(evaluation.squad.averageAbility)+'/20。' :
    '今次判定有 '+(evaluation.squad?.checkedCount ?? 0)+' 位選拔成員具備能力紀錄。';
  const booked = archive.shows.filter(s => s.id.startsWith('v2_full_week_live_')).length;
  const stage = evaluation.stageSkills?.components?.map(row => row.label+' '+(row.value == null ? '未齊紀錄' : format.format(row.value)+'/20')).join('、');
  const allMet = evaluation.checks?.stageSkills === undefined ? '四項巨蛋條件全部達成。' : '五項巨蛋條件全部達成。';
  return (targets.length ? targets.join('、')+'未達巨蛋條件。' : allMet)+lineup+
    (stage ? '選拔舞台平均為'+stage+'。' : '')+
    (booked ? '手帳記低 '+booked+' 場由你編排並完成演出嘅劇場公演。' : '');
}

function casualSummary(state, archive) {
  const graduate = state.records.mcDebuts?.findLast(goal => goal.status === 'completed');
  const releases = state.records.singleHistory ?? [];
  const centerRelease = graduate && releases.find(single => single.centerId === graduate.juniorId);
  if (centerRelease) {
    return '喺劇場，' + graduate.juniorName + '接過支咪獨立主持。喺單曲《' +
      centerRelease.title + '》嘅選拔名單上，佢個名寫喺 C 位。';
  }
  if (graduate) return '當初約定上台嘅' + graduate.juniorName + '，最後喺劇場完成咗第一次獨立主持。';
  const latest = releases.at(-1);
  if (latest?.centerId) return '任內發行咗 ' + releases.length + ' 張單曲。到《' + latest.title + '》，站喺 C 位嘅係' + nameOf(state, latest.centerId) + '。';
  const planned = archive.shows.filter(show => show.id.startsWith('v2_full_week_live_'));
  if (planned.length) return '手帳記低你編排過 ' + planned.length + ' 場劇場演出，亦留低咗每晚實際上台嘅陣容。';
  return '第 ' + state.meta.tick + ' 週，製作人任期完結。';
}

export function buildCareerReview(state) {
  const run = state.flags?.runState;
  if (!run?.locked) return null;
  const archive = state.records.careerArchive ?? priorArchive(state);
  const hard = state.meta.difficulty === 'hardcore';
  const outcome = hard ? (run.outcome === 'victory' ? 'win' : 'loss') : 'completed';
  const works = worksFrom(state,archive);
  return {week:run.resolvedAtTick ?? state.meta.tick,date:run.resolvedAtDate || state.meta.date,mode:hard?'hardcore':'casual',outcome,
    producerName:state.producer?.name ?? '',endingKey:run.endingKey,
    title:hard ? (outcome === 'win' ? '走到東京巨蛋' : '東京巨蛋挑戰落幕') : '這一任的 AKB48',
    summary:hard ? domeSummary(state,archive,run.endingKey) : casualSummary(state,archive),
    development:developmentChapter(state,archive),legacy:legacyChapter(state,works),
    works,selectedWorkId:state.records.careerWorkId || ''};
}
