// Compare legal full-week plans from identical hardcore starts. Only unselected
// preview alternatives are omitted in batch mode. Recheck the winner in the UI.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { createAppRuntime } from '../app.js';
import { getEligibleSingleMembers } from '../engine/singleEngine.js';

const [strategy = 'strong', seedArg = '919'] = process.argv.slice(2);
const seed = Number(seedArg);
const folder = new URL('../output/dome-challenge/', import.meta.url);
mkdirSync(folder, {recursive:true});
const rotation = {medical:true, protect:16};
const late = {...rotation, singles:'late'};
const strong = {...late, protect:20, focus:'condition'};
const routes = {
  routine:{routine:true}, studio:{}, relief:{protect:16, originalSize:true},
  recovery:{medical:true}, specialist:{medical:true, focus:'potential'}, scout:{medical:true, scout:true},
  rotation, late, finale:late, strong,
  medical:{...rotation, medicalFirst:true}, 'late-med':{...late, medicalFirst:true},
  steady:{...rotation, pr:true}, company:{...rotation, pr:true, manager:true},
  spotlight:{...rotation, coreShow:true}, ensemble:{...rotation, coreShow:true, pr:true},
  spotcare:{...rotation, coreShow:true, pr:true, manager:true},
  'late-team':{...rotation, secondTeam:true}, 'final-only':{...rotation, singles:'final'},
  shield:{...late, protect:22}, selective:{...late, protect:18}, pool:{...late, protect:30},
  fresh:{...late, protect:22, scout:true}, lightcoach:{...late, gentle:true},
  energy:{...late, focus:'condition'}, deep:{...strong, protect:25},
  'all-dates':{...late, allDates:true},
  two:{...strong, shows:2}, three:{...strong, shows:3}, four:{...strong, shows:4},
  'roster-two':{...strong, rosterDisplay:true, shows:2},
  'roster-three':{...strong, rosterDisplay:true, shows:3},
  'roster-four':{...strong, rosterDisplay:true, shows:4},
  'roster-full':{...strong, rosterDisplay:true},
};
if (!Object.hasOwn(routes,strategy)) throw Error('Unknown route');
const policy=routes[strategy];
registerHooks({load(url, ctx, next) {
  const mod = next(url,ctx);
  if (!url.endsWith('/engine/fullWeekFacade.js')) return mod;
  const source = Buffer.from(mod.source).toString();
  const start = source.indexOf('    for (const activity of new Set([plan.activity');
  const end = source.indexOf('    return rows;',start);
  if (start < 0 || end < 0 || !source.includes('coachComparison: compareCoaches(draft)')) throw Error('Recheck preview implementation');
  return {...mod, source:(source.slice(0,start) + '    compare(plan.activity, plan.support, plan.facilityKey);\n' + source.slice(end)).replace('coachComparison: compareCoaches(draft)','coachComparison: []')};
}});
const {createFullWeekFacade} = await import('../engine/fullWeekFacade.js');
const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
const runtime = await createAppRuntime({stateOptions:{canonicalMembers,difficulty:'hardcore',seed}});
const facade = createFullWeekFacade(runtime);
await facade.setupProducer({name:'巨蛋',playstyle:'stage'});
const round = n => Number(n.toFixed(4));
function ranked(state, ids) {
  return ids.map(id => state.members.byId[id]).map(m => ({
    id:m.id, name:m.profile.name_ja, ca:round(m.attributes.current_ability), pa:m.attributes.potential_ability
  })).sort((a,b) => b.ca-a.ca || b.pa-a.pa || Number(a.id)-Number(b.id));
}
const mean = rows => round(rows.reduce((sum,m)=>sum+m.ca,0)/rows.length);
const start = runtime.getState();
const initial = ranked(start,getEligibleSingleMembers(start).map(m=>m.id));
const output = {strategy,seed,initial, weeks:[]};
const focused = {};
for (let week=1; week<=52; week++) {
  const s=runtime.getState(), b=facade.getBriefing();
  // Match the whole numbers printed by the V2 roster when choosing between members.
  const members=policy.rosterDisplay?b.focusMembers.map(m=>({...m,
    energy:Math.round(s.members.byId[m.id].status.stamina),
    morale:Math.round(s.members.byId[m.id].status.morale)})):b.focusMembers;
  const eligible=ranked(s,b.singleMembers.map(m=>m.id));
  const available=new Set(members.map(m=>m.id));
  const core=eligible.slice(0,16);
  const trained=core.filter(m=>available.has(m.id)).sort((a,b)=>(focused[a.id]??0)-(focused[b.id]??0) || b.pa-a.pa || b.ca-a.ca);
  const medical=policy.medical;
  if (policy.focus==='potential') trained.sort((a,b)=>b.pa-a.pa || b.ca-a.ca);
  if (policy.focus==='condition') {
    const score=m=>{const f=members.find(o=>o.id===m.id);return f.energy+f.morale*0.5;};
    trained.sort((a,b)=>score(b)-score(a));
  }
  const focus=trained[0] ?? members[0];
  const routine=policy.routine;
  const plan={memberId:focus.id,activity:routine?'normal':'hard',support:routine?'routine':'full-rest',focus:routine?'technical':'social'};
  if (!routine) {
    if (week===1) plan.hireCoach=medical?'aoi_recovery_physio':'inferno_choreographer';
    else if (medical && week===2) plan.hireCoach='kayano_director';
    else plan.coachId=medical?'staff_kayano_director':'staff_inferno_choreographer';
    if (medical) {
      const tired = b.burnoutMembers.find(m=>m.id===focus.id) ?? b.burnoutMembers.find(m=>core.some(c=>c.id===m.id));
      if(tired) plan.careId=tired.id;
    }
    if (policy.pr && week===3) plan.hireCoach='sora_pr_lead';
    if (policy.manager && week===4) plan.hireCoach='nami_stage_manager';
    if (policy.gentle && week>2) plan.coachId='staff_aoi_recovery_physio';
    const facilities=policy.medicalFirst?['medicalRoom','rehearsalRoom']:['rehearsalRoom','medicalRoom'];
    const facility=facilities.find(key=>b.facilities.some(f=>f.key===key && f.affordable && !f.isMaxed));
    if (facility) plan.facilityKey=facility;
  }
  const earlySingles=policy.singles==='late' ? week===1 || week>=44 :
    policy.singles==='final' ? week>=45 : true;
  if (!b.singleProject && core.length===16 && earlySingles) {
    plan.singleCast=(policy.secondTeam && week<38?eligible.slice(-16):core).map(m=>m.id);
    plan.singleTitle='東京巨蛋・第'+week+'週';
    plan.singleCenter=plan.singleCast[0];
  }
  if (policy.scout && b.recruitOpen) {
    plan.scan='elite';
    const candidate=b.candidates.filter(c=>c.currentAbility>=11).sort((a,b)=>b.currentAbility-a.currentAbility||b.potentialAbility-a.potentialAbility)[0];
    if(candidate) plan.signId=candidate.id;
  }
  if (policy.protect) {
    const coreIds=new Set(eligible.slice(0,policy.protect).map(m=>m.id));
    const bookings={};
    plan.savedShows=[];
    let bills=b.weekProgram.filter(bill=>policy.allDates||bill.date!==b.weekDates.at(-1));
    if(policy.shows) bills=bills.sort((a,b)=>b.size-a.size).slice(0,policy.shows).sort((a,b)=>a.date.localeCompare(b.date));
    for (const bill of bills) {
      const blocked=new Set(b.liveUnavailable[bill.date]);
      const includeCoreSlot=policy.coreShow && bill===b.weekProgram[0];
      const cast=members.filter(m=>!blocked.has(m.id)).sort((a,b)=>
        (includeCoreSlot?-1:1)*(Number(coreIds.has(a.id))-Number(coreIds.has(b.id))) || (bookings[a.id]??0)-(bookings[b.id]??0) || b.energy-a.energy);
      const size=policy.originalSize?bill.size:8;
      if (cast.length<size) continue;
      const liveCast=cast.slice(0,size).map(m=>m.id);
      for(const id of liveCast) bookings[id]=(bookings[id]??0)+1;
      plan.savedShows.push({liveDate:bill.date,liveSize:size,liveCast});
    }
  }
  let preview=facade.previewPlan(plan);
  if (!preview.valid && preview.errors.some(msg=>msg.includes('休息時段'))) {
    plan.support='routine';
    preview=facade.previewPlan(plan);
  }
  if (!preview.valid && plan.savedShows?.length) {
    const proposed=plan.savedShows;
    plan.savedShows=[];
    preview=facade.previewPlan(plan);
    for (const show of proposed) {
      plan.savedShows.push(show);
      const trial=facade.previewPlan(plan);
      if (!trial.valid) plan.savedShows.pop();
    }
    preview=facade.previewPlan(plan);
  }
  if (!preview.valid && plan.support!=='routine' && preview.errors.some(msg=>msg.includes('休息時段'))) {
    plan.support='routine';
    preview=facade.previewPlan(plan);
  }
  if (!preview.valid) throw Error('Week '+week+' '+preview.errors);
  await facade.resolveWeek(plan);
  focused[focus.id]=(focused[focus.id]??0)+1;
  const end=runtime.getState(), e=end.records.hardcore.latestEvaluation;
  const pool=ranked(end,getEligibleSingleMembers(end).map(m=>m.id));
  const all=ranked(end,end.members.allIds);
  const ids=e.lineup.memberIds;
  const row={week,plan,focusName:focus.name, conditionBefore:Object.fromEntries(['stamina','morale','loyalty','fatigue','hiddenFatigue'].map(k=>[k,s.members.byId[focus.id].status[k]])),before:eligible.find(m=>m.id===focus.id)?.ca,after:all.find(m=>m.id===focus.id)?.ca,
    evaluation:e,topEligible:pool.slice(0,16),eligibleMean:mean(pool.slice(0,16)),topAllMean:mean(all.slice(0,16)),
    actual:ids.map(id=>all.find(m=>m.id===id)), releases:end.records.singleHistory.length};
  output.weeks.push(row);
  writeFileSync(new URL(strategy+'-'+seed+'.json',folder),JSON.stringify(output));
  if (week%5===0 || e.verdict || week===1) console.log(strategy,seed,week,e.squad.averageAbility,row.eligibleMean,e.fanTrust,e.funds,e.verdict??'');
  if(e.verdict) break;
}
