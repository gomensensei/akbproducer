import { careerLogs, seniorOptions } from './seniorCareer.js';
import { theaterWeek } from './theaterProgram.js';

const seasonLength = 12;
export const debutTitle = '研究生第一次獨立 MC';

function lessons(records) {
  return careerLogs(records).flatMap(log => log.lessons ?? []);
}

function activeGoal(state) {
  const latest = state.records.mcDebuts?.at(-1);
  return latest?.status === 'active' ? latest : null;
}

export function debutBrief(state) {
  const goal = activeGoal(state);
  const week = state.meta.tick + 1;
  const deadline = goal?.deadline ?? week + seasonLength - 1;
  const options = seniorOptions(state);
  const experience = lessons(state.records);
  const soloists = new Set(experience.filter(row => row.role === 'soloMC').map(row => row.juniorId));
  const trainees = options.juniors.filter(({id}) => {
    const profile = state.members.byId[id].profile;
    return (profile.generationSort >= 20 || profile.sourceTags?.includes('researchStudent')) &&
      profile.membership !== 'regular' && !soloists.has(id);
  });
  const canStart = !state.flags.runState?.locked && deadline <= state.meta.maxWeeks && trainees.length > 0 && options.seniors.length > 0;
  if (!goal && !canStart) return null;
  const lesson = goal && experience.find(row => row.role === 'mentor' && row.juniorId === goal.juniorId && row.mentorId === goal.mentorId);
  return {week, deadline, goal, trainees, mentors:options.seniors, lesson};
}

export function normalizeDebutChoice(input) {
  return {
    action: String(input?.action || ''), trainee: String(input?.trainee || ''), mentor: String(input?.mentor || ''),
    week: Number(input?.week || 0), date: String(input?.date || ''),
  };
}

export function prepareDebut(state, input) {
  const active = activeGoal(state);
  if (!active && !input.action) return null;
  const brief = debutBrief(state);
  if (!brief) throw Error('目前沒有可開展的首演檔期。');
  const {week, deadline, lesson} = brief;
  let action = input.action;
  if (!active && action !== 'start') throw Error('請先開展首演目標。');
  if (active && action === 'start') throw Error('已有進行中的首演目標。');
  if (!['','start','switch','move','pause','practice','mentor','soloMC'].includes(action)) throw Error('請重新選擇首演安排。');
  const pairChange = action === 'start' || action === 'switch';
  let pair = active;
  if (pairChange) {
    const trainee = brief.trainees.find(m => m.id === input.trainee);
    const mentor = brief.mentors.find(m => m.id === input.mentor);
    if (!trainee || !mentor) throw Error('請選一位未曾獨立主持的研究生及一位現役前輩。');
    if (trainee.id === active?.juniorId && mentor.id === active?.mentorId) throw Error('請選擇新的帶教組合。');
    pair = {juniorId:trainee.id, juniorName:trainee.name, mentorId:mentor.id, mentorName:mentor.name};
  }
  let target = active?.target;
  if (action === 'start' || action === 'move') {
    target = input.week;
    if (!Number.isInteger(target) || target <= week || target > deadline) throw Error('請選擇今週之後、檔期內的首演週。');
    if (action === 'move' && target === active.target) throw Error('請選擇另一個首演週。');
  }
  const present = [pair.juniorId,pair.mentorId].every(id => state.members.allIds.includes(id));
  if (!action && target === week && lesson && present) action = 'soloMC';
  const stage = ['mentor','soloMC'].includes(action) ? action : '';
  if (stage && !present) throw Error('帶教組合有人已離隊，請更換人選。');
  if (stage === 'soloMC' && !lesson) throw Error('請先讓這對成員完成一次同台帶教。');
  let date = '';
  if (stage) {
    const program = theaterWeek(state.meta.date,state.meta.tick);
    date = input.date || program[3]?.date;
    if (!program.some(show => show.date === date)) throw Error('請從本週公演表選擇場次。');
  }
  const notes = {
    start:`約定第 ${target} 週首演，由${pair.mentorName}帶教。`, switch:`改由${pair.mentorName}帶教，第 ${target} 週首演。`,
    move:`首演由第 ${active?.target} 週改到第 ${target} 週。`, pause:'今週留給其他安排。',
    practice:'今週預留焦點訓練，練習說話同應對。',
    mentor:`${date} 與${pair.mentorName}同台練接咪。`, soloMC:`${date} 獨立主持，由${pair.mentorName}在場照應。`,
  };
  const note = notes[action] ?? (target === week ? '今週到約定首演，仍欠一次同台帶教。' : '');
  return {action, stage, date, target, deadline, juniorId:pair.juniorId, juniorName:pair.juniorName,
    mentorId:pair.mentorId, mentorName:pair.mentorName, note};
}

export function settleDebut(state, decision, booking, training, result, describeAbsence) {
  if (!decision) return;
  const week = state.meta.tick;
  const {action, juniorId, juniorName, mentorId, mentorName, target, deadline} = decision;
  let goal = activeGoal(state);
  if (action === 'start') {
    goal = {start:week, deadline, status:'active', events:[]};
    (state.records.mcDebuts ??= []).push(goal);
  }
  if (goal.juniorId !== juniorId) delete goal.practiceWeek;
  Object.assign(goal,{juniorId,juniorName,mentorId,mentorName,target});
  const entries = [];
  function record(text, evidence) {
    const event = {week, text, ...evidence};
    goal.events.push(event);
    entries.push(event);
  }
  if (['start','move','pause','switch'].includes(action)) record(juniorName+' · '+decision.note);
  const speakingPractice = training?.memberId === juniorId && training.focus === 'social' &&
    !training.isRecoverySession && training.totalExpGain > 0;
  if (speakingPractice && !goal.practiceWeek) {
    goal.practiceWeek = week;
    record(juniorName+'第一次用焦點訓練練習說話同應對。');
  } else if (action === 'practice') {
    record(juniorName+(speakingPractice ? '再次完成口條練習。' : '今週未能完成口條練習。'));
  }
  const experience = lessons(state.records).filter(l => l.week === week && l.juniorId === juniorId);
  const lesson = experience.find(l => l.mentorId === mentorId && l.role === 'mentor');
  const solo = experience.find(l => l.role === 'soloMC');
  if (lesson) record(`${juniorName}同${mentorName}在《${lesson.title}》完成同台帶教。`, {date:lesson.date,eventId:lesson.eventId});
  if (solo) {
    goal.status = 'completed';
    const actualMentor = state.members.byId[solo.mentorId]?.profile.name_ja ?? mentorName;
    record(`${juniorName}在《${solo.title}》第一次自己帶完 MC，${actualMentor}在台側。`,{date:solo.date,eventId:solo.eventId});
    if (goal.practiceWeek) record(`由第 ${goal.practiceWeek} 週試講，到今日將下一首歌親口介紹畀觀眾。`);
  } else if (decision.stage && !lesson && booking) {
    const show = state.schedules.calendar.find(e => e.id === booking.eventId);
    const settled = show?.liveSettlement;
    const missing = [[juniorId,juniorName],[mentorId,mentorName]].filter(([id]) => !show?.availableMemberIds?.includes(id));
    const why = settled?.status === 'cancelled' ? '公演取消' :
      missing.map(([id,name]) => name+' '+describeAbsence(settled?.blockedReasonsByMember?.[id],settled?.status)).join('；');
    record(`${juniorName}今場未能完成${decision.stage === 'soloMC' ? '獨立 MC' : '帶教'}。${why || '原定組合未能同台'}。`,{date:booking.date,eventId:booking.eventId});
  } else if (week === goal.target && !action) {
    record(juniorName+' · '+(lesson ? '今週完成帶教，可以再排首演。' : decision.note));
  }
  if (!solo) {
    const departed = [[juniorId,juniorName],[mentorId,mentorName]].find(([id]) => !state.members.allIds.includes(id));
    if (departed || week >= deadline || state.flags.runState?.locked) {
      goal.status = 'closed';
      record(departed ? departed[1]+'已離隊，這次首演約定在此收結。' :
        `${week >= deadline ? '十二週檔期完結' : '製作人任期完結'}，${juniorName}未趕及首演。`);
    }
  }
  if (entries.length) result.mcDebut = {juniorName, status:goal.status, target, deadline, entries};
}
