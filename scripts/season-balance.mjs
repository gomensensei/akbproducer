import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createAppRuntime } from '../app.js';
import { TICK_PHASES, runWeeklyTick, runPhase, createTickContext } from '../engine/tickEngine.js';
import { createFullWeekFacade } from '../engine/fullWeekFacade.js';
import { buildRecoveryEntry } from '../resolver/recoveryEntry.js';
import { evaluateLiveMemberAvailability, LIVE_TYPE_PROFILE } from "../engine/liveEngine.js";
import { isEntryActive, upsertScheduleEntry } from '../resolver/scheduleResolver.js';
import { queueSingleProject } from '../engine/singleEngine.js';
import { queueOwnedYoutubeEpisode, queueOwnedTikTokDrop } from '../engine/storyModeEngine.js';
import { prepareFullWeekGoods, getFullWeekGoodsBrief } from '../engine/fullWeekGoods.js';
import { hireStaffCandidate } from '../engine/staffManagementEngine.js';
import { upgradeFacility } from '../engine/facilitiesManagerEngine.js';
import { isCrisisInboxEntry, acceptCrisisEntry, rejectCrisisEntry } from '../engine/crisisEngine.js';

import { listGraduationRisks, approveGraduation, scanRecruitCandidates, listRecruitCandidates, recruitCandidate } from '../engine/recruitGraduationEngine.js';
import { applyDeepTissueTherapy } from '../engine/medicalCenterEngine.js';
import { calculateBurnoutRisk } from '../engine/conflictEngine.js';

const members = JSON.parse(fs.readFileSync(new URL('../data/canonicalMembers.json', import.meta.url)));
const seeds = (process.argv[2] || '101,303,606').split(',').map(Number);
const difficulty = process.argv[3] || 'casual';
const singlePolicy = process.argv[4] || 'repeat';
const theaterSize = process.env.THEATER_SIZE === '8' ? 8 : 16;
const handlers = ['training','schedule','single','finance','fanbase','conflict','jobs','live','goods','crisis'];
const castingStarts = new Map();
const controlSchedules = new Map();
function chooseCast(state, strategy, groups, pool = state.members.allIds) {
  const chosen = [];
  for (const [count,skills] of groups) {
    const keys = strategy === 'ability' ? ['current_ability'] : skills;
    const score = id => keys.reduce((v,k)=>v+(state.members.byId[id].attributes[k] ?? 0),0);
    chosen.push(...pool.filter(id=>!chosen.includes(id)).sort((a,b)=>score(b)-score(a)).slice(0,count));
  }
  return chosen;
}
async function season(seed, intensity, slots, busy, policy = singlePolicy, variant = 'baseline', trace, casting) {
  const singlePolicy = policy;
  const liveOnly = casting?.startsWith('live-');
  const controlKey = JSON.stringify([seed,intensity,slots,busy,policy,variant]);
  if (liveOnly && casting === 'live-ability') controlSchedules.set(controlKey,[]);
  const schedule = controlSchedules.get(controlKey);
  let week;
  const r = await createAppRuntime({stateOptions:{canonicalMembers:members, seed, difficulty}});
  await createFullWeekFacade(r).setupProducer({name:'Season QA', playstyle:'storyteller'});
  if (casting) {
    if (!castingStarts.has(seed)) castingStarts.set(seed, structuredClone(r.getState()));
    r.setState(structuredClone(castingStarts.get(seed)),true);
  }
  const s = r.getState();
  const startingOrder = [...s.members.allIds].sort((a,b)=>s.members.byId[b].attributes.current_ability-s.members.byId[a].attributes.current_ability);
  let id = '5';
  const investInTraining = singlePolicy === 'taper' || (['balanced','renew'].includes(singlePolicy) ? !busy : busy);
  const coach = investInTraining ? 'inferno_choreographer' : 'aoi_recovery_physio';
  const hired = hireStaffCandidate(s, coach);
  assert(hired.ok);
  assert(upgradeFacility(s, investInTraining ? 'rehearsalRoom' : 'medicalRoom').ok);
  const counts = Object.fromEntries(handlers.map(k => [k,0]));
  const metrics = {weeks:0, injuries:0, injuryDays:0, lowWeeks:0, exp:0, shows:0, jobs:0, singles:0, goods:0, crises:0, hires:0, farewells:0, therapies:0};
  const observed = Object.fromEntries(handlers.map(k => [k,(...args) => {
    counts[k]++;
    const before = s.global.fanTrust;
    const result = r.handlers[k](...args);
    if (trace) {
      week.delta[k] = +(s.global.fanTrust-before).toFixed(3);
      if (['live','jobs','single','crisis'].includes(k)) week.records[k] = {...args[2].stats};
    }
    if (k === 'training') {
      const session = result.outcomes.find(o => o.memberId === id && o.source === 'season_test');
      if (session) {
        metrics.exp += session.totalExpGain;
        metrics.injuries += Number(session.injuryTriggered);
        if (session.injuryTriggered) metrics.injuryDays += session.injuryDays;
      }
    }
    return result;
  }]));
  for (let w=0; w<52 && !s.flags.runState?.locked; w++) {
    week = {week:w+1,start:s.global.fanTrust,delta:{},records:{},decisions:[]};
    const shareWork = ['rotate','balanced','renew','taper'].includes(singlePolicy);
    const showcase = singlePolicy === 'showcase' || shareWork;
    const cast = showcase
      ? [...s.members.allIds].sort((a,b) => s.members.byId[b].attributes.current_ability - s.members.byId[a].attributes.current_ability).slice(0,16)
      : s.members.allIds.slice(0,12);
    if (showcase) id = cast[w % cast.length];
    const supportCast = shareWork
      ? s.members.allIds.filter(i => !cast.includes(i)).sort((a,b) => s.members.byId[b].status.stamina - s.members.byId[a].status.stamina).slice(0,12)
      : cast;
    const lead = shareWork ? supportCast[0] : id;
    if (casting) id = startingOrder[w % 16];
    const control = liveOnly ? schedule[w] : null;
    const liveDay = new Date(Date.parse(s.meta.date+'T00:00:00Z')+2*86400000).toISOString().slice(0,10);
    const exclusions = {};
    let calendarState=s;
    if (casting === 'live-screened') {
      // Use the same pre-tick schedule projection as the full-week planning screen.
      calendarState=structuredClone(s);
      const context=createTickContext(calendarState,r.createTickOptions({tickDays:7}));
      runPhase('preTick',calendarState,context);
      runPhase('schedule',calendarState,context);
      assert.deepEqual(context.errors,[]);
    }
    const pool = casting !== 'live-screened' ? s.members.allIds : s.members.allIds.filter(key=>{
      const e = {id:'season_show_'+w,subtype:'theater',dateKey:liveDay};
      const reasons = evaluateLiveMemberAvailability(calendarState.members.byId[key],e,LIVE_TYPE_PROFILE.theater).reasons;
      if (calendarState.schedules.calendar.some(other=>isEntryActive(other) && other.dateKey===liveDay &&
          (other.requestedMemberIds??other.memberIds??[]).includes(key)) || control.rest[key]===liveDay) reasons.push('sameDayConflict');
      if (reasons.length) exclusions[key]=[...new Set(reasons)];
      return !reasons.length;
    });
    const liveCast = casting ? chooseCast(s,liveOnly ? casting.slice(5) : casting,[[liveOnly ? theaterSize * 3 / 8 : 4,['dance','stage_presence']],[liveOnly ? theaterSize * 3 / 8 : 4,['vocal','expression']],[liveOnly ? theaterSize / 4 : 4,['talk','teamwork','fan_service']]],pool) : supportCast;
    const shootLead = control?.shootLead ?? (casting ? chooseCast(s,liveOnly ? 'ability' : casting,[[1,w%2 ? ['talk','variety_sense','fan_service'] : ['sns_skill','expression','dance']]])[0] : lead);
    const singleCast = control?.singleCast ?? (casting ? chooseCast(s,liveOnly ? 'ability' : casting,[[4,['stage_presence','popularity','pressure']],[4,['vocal','consistency']],[4,['dance','professionalism']],[4,['expression','senbatsu_fit']]]) : cast);
    const member = s.members.byId[id];
    if (singlePolicy === 'renew') {
      if (calculateBurnoutRisk(member).triggered && applyDeepTissueTherapy(s,id).ok) metrics.therapies++;
      if (w % 8 === 7) {
        const atRisk = listGraduationRisks(s).find(m => !cast.includes(m.id) && !supportCast.includes(m.id));
        if (atRisk && approveGraduation(s,atRisk.id,{style:'warm'}).ok) metrics.farewells++;
        if (scanRecruitCandidates(s,{profileKey:'national'}).ok) {
          const candidate = listRecruitCandidates(s)[0];
          if (candidate && recruitCandidate(s,candidate.id).ok) metrics.hires++;
        }
      }
    }
    const date = s.meta.date;
    const day = n => new Date(Date.parse(date+'T00:00:00Z') + n*86400000).toISOString().slice(0,10);
    const queue = member.queues.scheduledTraining;
    const taskId = 'season_'+w;
    queue.unshift({id:taskId, active:true, source:'season_test', intensity, focus:'technical', coachId:hired.staff.id});
    for (const slot of slots===2 ? ['am','pm'] : slots===1 ? ['pm'] : []) {
      upsertScheduleEntry(s,buildRecoveryEntry(id,member.profile.name_ja,day(6),slot,slots===2));
    }
    const promote = singlePolicy !== 'taper' || w < 16;
    if ((variant === 'weekly-live' ? true : promote && w%(busy?2:6)===0)) {
      upsertScheduleEntry(s,{id:'season_show_'+w,kind:'live',subtype:'theater',...(liveOnly ? {castSize:theaterSize,metadata:{theaterSize}} : {}),title:'劇場公演',dateKey:day(2),startsAt:day(2)+'T18:00:00+09:00',endsAt:day(2)+'T20:00:00+09:00',memberIds:variant === 'weekly-live' ? [...s.members.allIds].sort((a,b)=>s.members.byId[b].status.stamina-s.members.byId[a].status.stamina).slice(0,16) : liveCast});
      metrics.shows++;
    }
    if (['weekly-media','pace-media'].includes(variant) || promote && w%(busy?1:3)===0) {
      (w%2 ? queueOwnedYoutubeEpisode : queueOwnedTikTokDrop)(s,{id:'season_job_'+w,memberIds:[shootLead],dateKey:day(3)});
      metrics.jobs++;
    }
    if ((showcase ? w === 44 : (singlePolicy !== 'one' || !metrics.singles) && w%(busy?8:16)===0) && !s.singles.currentProject && !s.singles.queuedProjects.length) {
      queueSingleProject(s,{id:'season_single_'+w,title:'季度單曲',senbatsuIds:singleCast,centerId:casting ? singleCast[0] : id,targetSenbatsuSize:singleCast.length});
      metrics.singles++;
    }
    if (promote && w%(busy?6:12)===0 && getFullWeekGoodsBrief(s).cost && s.global.funds>=getFullWeekGoodsBrief(s).cost) {
      s.schedules.goodsProjects.push(prepareFullWeekGoods(s,true,casting ? startingOrder[16] : lead,s.members.byId[casting ? startingOrder[16] : lead].profile.name_ja).project);
      metrics.goods++;
    }
    if (['recast','pace','pace-media'].includes(variant)) {
      // Reassign existing performances before the tick, using visible stamina and fatigue.
      const booked = new Map();
      const planned = s.schedules.calendar.filter(e => e.kind === 'live' && e.dateKey >= date && e.dateKey <= day(6));
      for (const e of planned) {
        const used = booked.get(e.dateKey) || new Set();
        const ids = s.members.allIds.filter(key => !used.has(key) && !s.members.byId[key].status.availabilityLock &&
          !s.members.byId[key].status.injuryDays).sort((a,b) => {
          const score = key => s.members.byId[key].status.stamina - s.members.byId[key].status.fatigue;
          return score(b)-score(a);
        }).slice(0,Math.max(8,e.castSize || 8));
        if (ids.length < 8) continue;
        upsertScheduleEntry(s,{...e,memberIds:ids,requestedMemberIds:ids,memberNames:[],requestedMemberNames:[]});
        ids.forEach(key=>used.add(key)); booked.set(e.dateKey,used);
      }
      if (variant !== 'recast') {
        for (const key of s.members.allIds.filter(key=>key!==id && s.members.byId[key].status.stamina<65)) {
          s.members.byId[key].queues.scheduledTraining.unshift({id:'pace_'+w+'_'+key,active:true,source:'season_pacing',intensity:'light',focus:'physical',plannedAtTick:w});
        }
      }
    }
    const rest = {};
    if (['rest-cast','medical','both'].includes(variant)) {
      if (variant !== 'rest-cast' && w % 4 === 0) upgradeFacility(s,'medicalRoom');
      if (variant !== 'medical') for (const key of s.members.allIds.filter(key=>key!==id)) {
        const restDate = control ? control.rest[key] : Array.from({length:7},(_,n)=>day(6-n)).find(d=>!s.schedules.calendar.some(e=>
          e.dateKey===d && (e.requestedMemberIds??e.memberIds??[]).includes(key)));
        if (restDate) rest[key]=restDate;
        if (restDate) for (const slot of ['am','pm']) upsertScheduleEntry(s,buildRecoveryEntry(key,s.members.byId[key].profile.name_ja,restDate,slot,true));
      }
    }
    if (liveOnly) {
      const fixed={shootLead,singleCast,rest,trainee:id};
      if (control) assert.deepEqual(fixed,control); else schedule.push(fixed);
      week.fixed=fixed;
      week.exclusions=exclusions;
    }
    const rng = createTickContext(s).rng;
    for (const entry of s.schedules.inbox.filter(isCrisisInboxEntry)) {
      const before = s.global.fanTrust;
      const result = ((variant === 'reverse' ? !busy : busy) ? acceptCrisisEntry : rejectCrisisEntry)(s,entry,{rng});
      if (result?.decision) { metrics.crises++; week.decisions.push([entry.title,result.decision,+(s.global.fanTrust-before).toFixed(3)]); }
    }
    const hooks = {};
    if (trace) {
      week.beforeTick=s.global.fanTrust;
      week.phases={};
      for (const phase of TICK_PHASES) {
        let start;
        hooks['before:'+phase]=game=>{start=game.global.fanTrust;};
        hooks['after:'+phase]=game=>{week.phases[phase]=+(game.global.fanTrust-start).toFixed(4);};
      }
    }
    const {context} = runWeeklyTick(s,r.createTickOptions({tickDays:7,mutateOriginal:true,handlers:observed,hooks}));
    assert.deepEqual(context.errors,[]);
    assert.equal(s.meta.tick,w+1);
    member.queues.scheduledTraining = member.queues.scheduledTraining.filter(x=>x.id!==taskId);
    assert(Number.isFinite(s.global.funds) && Number.isFinite(member.status.stamina));
    if (casting) {
      const records = s.records;
      week.castAudit = {
        live:records.liveHistory.filter(e=>e.tick===w && e.eventId.startsWith('season_show_')).map(e=>({quality:e.quality,status:e.status,performers:e.performerCount,ids:liveCast,calls:s.schedules.calendar.find(x=>x.id===e.eventId)?.liveSettlement?.emergencyCalls,actual:s.schedules.calendar.find(x=>x.id===e.eventId)?.memberIds,reasons:s.schedules.calendar.find(x=>x.id===e.eventId)?.liveSettlement?.blockedReasonsByMember})),
        jobs:records.jobHistory.filter(e=>e.tick===w && e.eventId.startsWith('season_job_')).map(e=>({quality:e.quality,status:e.status,performers:e.participantCount,id:shootLead,format:e.subtype})),
        releases:records.singleHistory.filter(e=>e.id.startsWith('season_single_') && !metrics.releasedIds?.includes(e.id)).map(e=>({id:e.id,ids:e.senbatsuIds,center:e.centerId,sales:e.actualSales})),
      };
      metrics.releasedIds = records.singleHistory.map(e=>e.id);
    }
    if (trace) trace({...week,end:s.global.fanTrust});
    if (variant.startsWith('pace')) for (const key of s.members.allIds) {
      const queues=s.members.byId[key].queues;
      queues.scheduledTraining=queues.scheduledTraining.filter(item=>item.source!=='season_pacing');
    }
    metrics.weeks++;
    metrics.lowWeeks += Number(member.status.stamina<=2);
  }
  assert(Object.values(counts).every(n=>n===metrics.weeks));
  return {difficulty,singlePolicy,seed,intensity,slots,busy,...metrics,exp:+metrics.exp.toFixed(2),cash:s.global.funds,stamina:s.members.byId[id].status.stamina,squad:s.records.hardcore?.latestEvaluation?.squad, fanTrust:s.global.fanTrust, checks:s.records.hardcore?.latestEvaluation?.checks, ending:s.flags.runState?.endingKey || null};
}
if (process.env.SEASON_CASES) {
  for (const config of JSON.parse(fs.readFileSync(process.env.SEASON_CASES,'utf8'))) {
    const {seed,intensity,slots,busy,policy,variant}=config;
    const weeks=[];
    const result=await season(seed,intensity,slots,busy,policy,variant,row=>weeks.push(row),config.casting);
    console.log(JSON.stringify({config,result,weeks}));
  }
} else for (const seed of seeds) for (const intensity of ['light','normal','hard']) for (const slots of [0,1,2]) for (const busy of [false,true]) {
  console.log(JSON.stringify(await season(seed,intensity,slots,busy)));
}
