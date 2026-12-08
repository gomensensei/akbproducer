import {traceRelease,pickShowDate,readShow,replayDate} from './persona-diagnostics.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createAppRuntime} from '../app.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';
import {runWeeklyTick,createTickContext} from '../engine/tickEngine.js';
import {upsertScheduleEntry} from '../resolver/scheduleResolver.js';
import {buildRecoveryEntry} from '../resolver/recoveryEntry.js';
import {getEligibleSingleMembers,calculateSenbatsuSelectionScore,queueSingleProject} from '../engine/singleEngine.js';
import {queueOwnedYoutubeEpisode,queueOwnedTikTokDrop} from '../engine/storyModeEngine.js';
import {getFullWeekGoodsBrief,prepareFullWeekGoods} from '../engine/fullWeekGoods.js';
import {hireStaffCandidate} from '../engine/staffManagementEngine.js';
import {upgradeFacility} from '../engine/facilitiesManagerEngine.js';
import {pitchPromotion} from '../engine/promotionRoomEngine.js';
import {negotiateMemberContract} from '../engine/contractNegotiationEngine.js';
import {isCrisisInboxEntry,acceptCrisisEntry,rejectCrisisEntry} from '../engine/crisisEngine.js';
import {applyDeepTissueTherapy} from '../engine/medicalCenterEngine.js';
import {scanRecruitCandidates,listRecruitCandidates,recruitCandidate,listGraduationRisks,approveGraduation,persuadeGraduationRiskMember} from '../engine/recruitGraduationEngine.js';

const roster=JSON.parse(fs.readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
const profiles=[
 // Specialty, training focus, theater interval, media interval, single interval, risk appetite.
 ['劇場職人','theatre_utility live_adaptability','technical',2,5,16,1],
 ['舞蹈教頭','dance positioning_flexibility','technical',1,4,12,2],
 ['歌唱監製','vocal consistency','technical',3,4,8,1],
 ['綜藝玩家','talk variety_sense','social',5,1,16,2],
 ['短片創作者','sns_skill expression','social',4,1,12,1],
 ['長線育成派','potential potential_ability','physical',5,5,20,0],
 ['穩健管家','attendance_rate professionalism','physical',6,4,16,0],
 ['單曲進取派','senbatsu_fit stage_presence','technical',4,3,6,2],
 ['周邊商人','commercial_value visual_marketability','social',5,2,12,1],
 ['粉絲交流派','fan_service popularity','social',3,2,12,0],
 ['團隊隊長','teamwork leadership','mental',2,3,16,0],
 ['高壓挑戰者','pressure_resilience ambition','mental',1,2,8,2],
 ['健康優先派','stamina attendance_rate','physical',4,5,16,0],
 ['小隊策劃人','unit_song_fit positioning_flexibility','technical',2,4,10,1],
 ['形象製作人','visual expression','social',4,2,10,1],
 ['即興舞台派','live_adaptability stage_presence','mental',2,2,14,2]
].map(([name,skills,focus,live,media,single,risk])=>({name,skills:skills.split(' '),focus,live,media,single,risk}));
const keys='dance vocal expression stage_presence live_adaptability professionalism pressure_resilience consistency ambition fan_service sns_skill talk variety_sense positioning_flexibility senbatsu_fit unit_song_fit stamina attendance_rate injury_risk popularity commercial_value potential current_ability potential_ability visual visual_marketability teamwork leadership theatre_utility'.split(' ');
const axes=['idol','variety','cute','cool'].map(k=>'style_axes_'+k);
function score(m,specialties) {
 const a=m.attributes;
 const base=keys.reduce((n,k)=>n+(k==='injury_risk'?20-a[k]:a[k]),0)/keys.length;
 const style=axes.reduce((n,k)=>n+a[k]/5,0)/axes.length;
 return base + style*0.15 + specialties.reduce((n,k)=>n+a[k],0)*2/specialties.length;
}
function rank(pool,skills) {
 return [...pool].sort((a,b)=>score(b,skills)-score(a,skills)||a.id.localeCompare(b.id));
}
const handlerNames='training schedule single finance fanbase conflict jobs live goods crisis'.split(' ');
const adaptive=process.argv.includes('--adaptive');
const finale=process.argv.includes('--finale');
const audit=process.argv.includes('--audit');
const follow=process.argv.includes('--follow-date');
const cohort=adaptive?'adaptive':'seasons';
const path=new URL(process.argv.includes('--wallet-run')?'../artifact/persona-wallet-season.jsonl':audit?`../artifact/audit-${cohort}${follow?'-follow':''}.jsonl`:finale?'../artifact/persona-finale.jsonl':adaptive?'../artifact/persona-adaptive.jsonl':'../artifact/persona-seasons.jsonl',import.meta.url);
const nominationTrial=process.argv.includes('--nomination-trial');
const recruitTrial=nominationTrial||process.argv.includes('--recruit-trial');
const squadTrial=recruitTrial||process.argv.includes('--squad-trial');
const reference=squadTrial?fs.readFileSync(new URL('../artifact/persona-wallet-season.jsonl',import.meta.url),'utf8').trim().split('\n').map(line=>JSON.parse(line)):[];
const lineupAudit=process.argv.includes('--lineup-audit');
const recruitKey=(seed,name)=>JSON.stringify([seed,name]);
const routes=new Set();
if(recruitTrial){
 const evidence=fs.readFileSync(new URL('../artifact/persona-lineup-evidence.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse);
 for(let i=0;i<evidence.length;i+=2){
  const a=evidence[i],b=evidence[i+1];
  if([...a.lastPlanning.selected,...b.lastPlanning.selected].some(id=>id.startsWith('research_')&&a.lastPlanning.selected.includes(id)!==b.lastPlanning.selected.includes(id)))routes.add(recruitKey(a.seed,a.player));
 }
 assert.equal(routes.size,11);
}
const output=fs.createWriteStream(nominationTrial?new URL('../artifact/recruit23-nomination-trial.jsonl',import.meta.url):recruitTrial?new URL('../artifact/recruit23-trial.jsonl',import.meta.url):lineupAudit?new URL('../artifact/persona-lineup-evidence.jsonl',import.meta.url):squadTrial?new URL('../artifact/persona-squad-trial.jsonl',import.meta.url):path);
for(const seed of [919,1021]){
 const runtime=await createAppRuntime({stateOptions:{canonicalMembers:roster,seed,difficulty:'hardcore'}});
 await createFullWeekFacade(runtime).setupProducer({name:'Season QA',playstyle:'storyteller'});
 const opening=structuredClone(runtime.getState());
 const openingMembers=opening.members.allIds.map(id=>opening.members.byId[id]).filter(m=>m.profile.status==='active');
 for(const m of openingMembers) assert.ok([...keys,...axes].every(k=>Number.isFinite(m.attributes[k])),m.id);
 const claimed=new Set();
 for(const [index,p] of profiles.entries()){
  const prior=reference.find(r=>r.seed===seed&&r.profile.name===p.name);
  const oshi=recruitTrial?opening.members.byId[prior.oshi]:rank(openingMembers.filter(m=>!claimed.has(m.id)),p.skills)[0];
  claimed.add(oshi.id);
  if(squadTrial&&!(prior.checks.funds&&prior.checks.fanTrust&&prior.checks.coreFans&&!prior.checks.squadPower))continue;
  if(recruitTrial&&!routes.has(recruitKey(seed,p.name)))continue;
  const controls=[];
  const rotationPlan=[];
  for(const arm of nominationTrial?[0,1,2]:squadTrial?[0,1]:[0]){
  const rotate=arm>0, reselect=arm===2;
  const frozenNominations=new Map();
  const s=structuredClone(opening);
  runtime.setState(s,true);
  const allocations=new Map();
  let growthRows,lastPlanning;
  const signedAttrs=new Map(),selections=[];
  const weeks=[];
  const coach=hireStaffCandidate(s,p.risk===2?'inferno_choreographer':'aoi_recovery_physio');
  assert.ok(coach.ok);
  const releaseAudit=[],showAudit=[];
  const counts=Object.fromEntries(handlerNames.map(k=>[k,0]));
  const handlers=Object.fromEntries(handlerNames.map(k=>[k,(...args)=>{counts[k]++;
  if((lineupAudit||recruitTrial)&&k==='single'){
   const planned=s.singles.currentProject??s.singles.queuedProjects[0];
   if(planned?.phase==='planning'){
    const nominees=[...planned.lineup.senbatsuIds];
    const ranks=getEligibleSingleMembers(s).map(m=>({id:m.id,score:calculateSenbatsuSelectionScore(m)})).sort((a,b)=>b.score-a.score);
    const status=Object.fromEntries(s.members.allIds.map(id=>{const m=s.members.byId[id];return [id,{injury:m.status.injuryDays,lock:m.status.availabilityLock,status:m.profile.status}]}));
    const noGrowth=recruitTrial?ranks.filter(r=>signedAttrs.has(r.id)).map(({id})=>({id,score:calculateSenbatsuSelectionScore({...s.members.byId[id],attributes:signedAttrs.get(id)})})):[];
    const result=runtime.handlers[k](...args);
    if(result.outcome?.phaseBefore==='planning')lastPlanning={week:s.meta.tick+1,id:planned.id,nominees,ranks,status,selected:[...result.project.lineup.senbatsuIds]};
    if(recruitTrial&&result.outcome?.phaseBefore==='planning'){
     const seats=result.project.targetSenbatsuSize;
     const fill=(retained,ranked)=>[...new Set([...retained,...ranked.map(r=>r.id)])].slice(0,seats);
     const retained=nominees.filter(id=>ranks.some(r=>r.id===id));
     const healed=nominees.filter(id=>retained.includes(id)||(!id.startsWith('research_')&&status[id]?.injury>0&&!status[id].lock&&status[id].status!=='graduated'));
     assert.deepEqual(fill(retained,ranks),lastPlanning.selected);
     selections.push({...lastPlanning,withoutSeniorInjuries:fill(healed,ranks),withoutOwnGrowth:noGrowth.map(({id,score})=>{
      const ranked=ranks.map(row=>row.id===id?{id,score}:row);
      const ids=s.members.allIds;
      ranked.sort((a,b)=>b.score-a.score||ids.indexOf(a.id)-ids.indexOf(b.id));
      const frozenCast=frozenNominations.get(planned.id)?.get(id)??nominees;
      const frozenRetained=frozenCast.filter(m=>ranks.some(row=>row.id===m));
      return {id,score,selected:fill(frozenRetained,ranked).includes(id)};
     })});
    }
    return result;
   }
  }
  if(squadTrial&&k==='training'){
   const ca=m=>m.attributes.current_ability;
   const before=new Map(s.members.allIds.map(id=>[id,{...s.members.byId[id].attributes}]));
   const result=runtime.handlers[k](...args);
   growthRows=result.outcomes.map(o=>({id:o.memberId,exp:o.totalExpGain,skills:Object.keys({...o.primaryGains,...o.secondaryGains}).reduce((sum,k)=>sum+(s.members.byId[o.memberId].attributes[k]??10)-(before.get(o.memberId)[k]??10),0),ca:ca(s.members.byId[o.memberId])-before.get(o.memberId).current_ability}));
   assert.equal(new Set(growthRows.map(o=>o.id)).size,growthRows.length);
   return result;
  }if(audit&&!adaptive&&k==='single')return traceRelease(runtime.handlers[k],args,releaseAudit);return runtime.handlers[k](...args)}]));
  for(let w=0;w<52&&!s.flags.runState?.locked;w++){
   const day=n=>new Date(Date.parse(s.meta.date+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
   const available=s.members.allIds.map(id=>s.members.byId[id]).filter(m=>m.profile.status==='active'&&!m.status.availabilityLock&&!m.status.injuryDays);
   const ranked=rank(available,p.skills);
   const ready=ranked.filter(m=>m.status.stamina>=[45,25,0][p.risk]);
   const fixed=rotate?controls[w]:null;
   const lead=rotate?s.members.byId[fixed.lead]:ready.find(m=>m.id===oshi.id)??ready[0]??ranked[0];
   const actions={};
   function record(key,res){actions[key]={ok:res?.ok??false,reason:res?.reason,outcome:res?.outcome,accepted:res?.accepted};}
   if(w%16===0)record('facility',upgradeFacility(s,index===8?'warehouse':p.risk===2?'rehearsalRoom':'medicalRoom'));
   const choices={lead:lead?.id};
   let trainee=lead;
   if(lead){
    const trainingId='persona_training_'+w;
    const tired=fixed?.tired??(lead.status.stamina<35);
    choices.tired=tired;
    if(rotate&&recruitTrial){
     const recruits=available.filter(m=>signedAttrs.has(m.id)).sort((a,b)=>(allocations.get(a.id)??0)-(allocations.get(b.id)??0));
     if(w%4!==0&&recruits.length){
      trainee=recruits[0];allocations.set(trainee.id,(allocations.get(trainee.id)??0)+1);
     }
    }else if(rotate){
     const pool=fixed.single??s.records.hardcore?.latestEvaluation?.lineup.memberIds??[];
     const eligible=available.filter(m=>pool.includes(m.id)).sort((a,b)=>(allocations.get(a.id)??0)-(allocations.get(b.id)??0)||pool.indexOf(a.id)-pool.indexOf(b.id));
     trainee=(w%4===0?available.find(m=>m.id===oshi.id):null)??eligible[0]??ready[0]??lead;
     allocations.set(trainee.id,(allocations.get(trainee.id)??0)+1);
    }
    if(nominationTrial&&rotate){
     if(reselect)trainee=s.members.byId[rotationPlan[w]];
     else rotationPlan.push(trainee.id);
    }
    trainee.queues.scheduledTraining.unshift({id:trainingId,active:true,intensity:tired&&p.risk<2?'light':['light','normal','hard'][p.risk],focus:p.focus,coachId:coach.staff.id});
    const rests=p.risk===0||tired?['am','pm']:p.risk===1?['pm']:[];
    for(const slot of rests) upsertScheduleEntry(s,buildRecoveryEntry(lead.id,lead.profile.name_ja,day(6),slot,rests.length===2));
    if(tired&&p.risk===0&&w%3===0)record('therapy',applyDeepTissueTherapy(s,lead.id));
    if(w%p.live===0){
     const size=p.live<=2||p.risk===2?16:8;
     const cast=fixed?.live??[lead,...ranked.filter(m=>m.id!==lead.id)].slice(0,size).map(m=>m.id);
     upsertScheduleEntry(s,{id:'persona_live_'+w,kind:'live',subtype:'theater',title:p.name,dateKey:day(2),castSize:size,metadata:{theaterSize:size},memberIds:cast});
     actions.live=cast;choices.live=cast;
    }
    if(w%p.media===0){
     const queue=(index===4||Math.floor(w/p.media)%2===1)?queueOwnedTikTokDrop:queueOwnedYoutubeEpisode;
     queue(s,{id:'persona_job_'+w,dateKey:day(3),memberIds:[lead.id]});actions.media=lead.id;
    }
    const pauseSingles=adaptive && s.records.hardcore?.latestEvaluation?.consecutiveSingleBombs>0;
    const releaseWeek=finale ? w===44 : !pauseSingles && w%p.single===0;
    if(releaseWeek&&!s.singles.currentProject&&!s.singles.queuedProjects.length){
     const support=rank(available.filter(m=>m.id!==lead.id),['senbatsu_fit',...p.skills]);
     if(finale) support.sort((a,b)=>b.attributes.current_ability-a.attributes.current_ability);
     let cast=fixed?.single??[lead,...support].slice(0,16).map(m=>m.id);
     if(recruitTrial){
      // Nominations in both arms replay the control manager's decisions.
      const nominate=pool=>{
       const ordered=rank(pool,p.skills);
       const fit=ordered.filter(m=>m.status.stamina>=[45,25,0][p.risk]);
       const center=fit.find(m=>m.id===oshi.id)??fit[0]??ordered[0];
       return [center,...rank(pool.filter(m=>m.id!==center.id),['senbatsu_fit',...p.skills])].slice(0,16).map(m=>m.id);
      };
      if(rotate) choices.nomination=fixed.nomination;
      else {
       assert.deepEqual(nominate(available),cast);
       const healthySeniors=s.members.allIds.map(id=>s.members.byId[id]).filter(m=>m.profile.status==='active'&&!m.status.availabilityLock&&(!m.status.injuryDays||!m.id.startsWith('research_')));
       choices.nomination={fitSeniors:nominate(healthySeniors),frozen:cast.filter(id=>signedAttrs.has(id)).filter(id=>nominate(available.map(m=>m.id===id?{...m,attributes:signedAttrs.get(id)}:m)).includes(id))};
      }
     }
     if(reselect){
      // Preserve the booked lead when eligible. Break equal CA by current engine selection score.
      const nominateCurrent=pool=>{
       const center=pool.find(m=>m.id===lead.id);
       const others=pool.filter(m=>m.id!==center?.id).sort((a,b)=>b.attributes.current_ability-a.attributes.current_ability||
        calculateSenbatsuSelectionScore(b)-calculateSenbatsuSelectionScore(a)||a.id.localeCompare(b.id));
       return (center?[center,...others]:others).slice(0,16).map(m=>m.id);
      };
      cast=nominateCurrent(available);
      const frozen=new Map();
      for(const m of available.filter(m=>signedAttrs.has(m.id))){
       frozen.set(m.id,nominateCurrent(available.map(other=>other===m?{...m,attributes:signedAttrs.get(m.id)}:other)));
      }
      frozenNominations.set('persona_single_'+w,frozen);
     }
     queueSingleProject(s,{id:'persona_single_'+w,title:p.name,senbatsuIds:cast,centerId:lead.id,targetSenbatsuSize:16});actions.single=cast;choices.single=cast;
    }
    const cost=getFullWeekGoodsBrief(s).cost;
    if(cost&&s.global.funds>=cost&&w%(index===8?2:8)===0){
     s.schedules.goodsProjects.push(prepareFullWeekGoods(s,true,lead.id,lead.profile.name_ja).project); actions.goods=lead.id;
    }
    if(w%10===1)record('pitch',pitchPromotion(s,{memberId:lead.id,targetKey:['localGovernment','fashionMagazine','mainstreamTv'][p.risk],tierKey:['lean','standard','premium'][p.risk]}));
    if(w%20===4)record('contract',negotiateMemberContract(s,lead.id,['raiseBaseSalary','revenueShare','promiseCenter'][p.risk]));
   }
   if(w%12===5){
    record('scan',scanRecruitCandidates(s,{profileKey:'national'}));
    const candidate=rotate?listRecruitCandidates(s).find(m=>m.id===fixed.candidate):listRecruitCandidates(s)[0];choices.candidate=candidate?.id;
    if(candidate){
     record('sign',recruitCandidate(s,candidate.id));
     if(recruitTrial&&actions.sign.ok)signedAttrs.set(candidate.memberId,{...s.members.byId[candidate.memberId].attributes});
    }
    const risk=rotate?(fixed.risk?{id:fixed.risk}:null):listGraduationRisks(s).find(m=>m.id!==lead?.id&&m.id!==oshi.id);
    choices.risk=risk?.id;
    if(risk){const retain=p.risk<2;record(retain?'retain':'farewell',retain?persuadeGraduationRiskMember(s,risk.id):approveGraduation(s,risk.id,{style:index===11?'exploit':'warm'}));}
   }
   const inbox=s.schedules.inbox.filter(isCrisisInboxEntry);
   const rng=createTickContext(s).rng;
   actions.crises=inbox.map(e=>(p.risk===2||p.risk===1&&w%2?acceptCrisisEntry:rejectCrisisEntry)(s,e,{rng})?.decision).filter(Boolean);
   choices.goods=actions.goods;choices.acceptCrises=Boolean(p.risk===2||p.risk===1&&w%2);
   if(squadTrial){
    if(!rotate) controls.push(choices);
    else if(reselect){
     assert.equal(Boolean(choices.single),Boolean(fixed.single));
     assert.deepEqual({...choices,single:fixed.single},fixed);
    }else assert.deepEqual(choices,fixed);
   }
   const eventId='persona_live_'+w;
   let alternative,chosenDate;
   if(audit&&adaptive&&actions.live){
    chosenDate=pickShowDate(s,runtime,eventId,oshi.id,day);
    if(follow) s.schedules.calendar.find(e=>e.id===eventId).dateKey=chosenDate;
    else if(chosenDate!==day(2)) alternative=replayDate(s,runtime,eventId,oshi.id,chosenDate);
   }
   const {context}=runWeeklyTick(s,runtime.createTickOptions({tickDays:7,mutateOriginal:true,handlers}));
   assert.deepEqual(context.errors,[]);assert.equal(s.meta.tick,w+1);
   if(trainee)trainee.queues.scheduledTraining=trainee.queues.scheduledTraining.filter(q=>q.id!=='persona_training_'+w);
   const show=s.schedules.calendar.find(e=>e.id==='persona_live_'+w);
   if(audit&&adaptive&&show){
    const settled=readShow(s,eventId,oshi.id);
    if(alternative) assert.deepEqual(settled.cast,alternative.cast);
    showAudit.push({week:w+1,chosenDate,settled,alternative:alternative??settled});
   }
   const job=s.records.jobHistory?.find(e=>e.eventId==='persona_job_'+w);
   weeks.push({...(squadTrial?{training: growthRows,trainee:trainee.id}:{}),week:w+1,lead:lead?.id,actions,trust:s.global.fanTrust,funds:s.global.funds,oshiStamina:s.members.byId[oshi.id]?.status.stamina,
    live:show&&{ids:show.memberIds,status:show.liveSettlement?.status,quality:show.liveSettlement?.performance?.quality,calls:show.liveSettlement?.emergencyCalls},job:job&&{status:job.status,count:job.participantCount,quality:job.quality},
    releases:s.records.singleHistory?.filter(e=>e.id.startsWith('persona_single_')&&!weeks.some(old=>old.releases?.some(v=>v.id===e.id))).map(e=>({id:e.id,center:e.centerId,sales:e.actualSales,expected:e.projectedSales}))});
  }
  assert.ok(Object.values(counts).every(n=>n===weeks.length));
  assert.ok(s.flags.runState?.endingKey);
  if(squadTrial&&!recruitTrial&&!rotate){
   
   assert.deepEqual(weeks.map(({training,trainee,...week})=>JSON.parse(JSON.stringify(week))),prior.weeks);
   assert.deepEqual(s.records.hardcore.latestEvaluation.squad,prior.squad);
  }
  if(recruitTrial){
   assert.equal(weeks.length,52);
   if(nominationTrial&&!rotate)continue;
   const end=s.records.hardcore.latestEvaluation;
   assert.deepEqual(selections.at(-1).selected,end.lineup.memberIds);
   output.write(JSON.stringify({seed,player:p.name,rotate,reselect,selections,finalIds:end.lineup.memberIds,power:end.squad.averageAbility,ending:s.flags.runState.endingKey,checks:end.checks,nominationChecks:Object.fromEntries(controls.flatMap((c,w)=>c.single?[[`persona_single_${w}`,c.nomination]]:[])),weeks:weeks.map(w=>({week:w.week,trainee:w.trainee,training:w.training.filter(r=>signedAttrs.has(r.id))})),names:Object.fromEntries(s.members.allIds.map(id=>[id,s.members.byId[id].profile.name_ja]))})+'\n');
   continue;
  }
  if(lineupAudit){
   assert.deepEqual(lastPlanning.selected,s.records.hardcore.latestEvaluation.lineup.memberIds);
   const members=Object.fromEntries(s.members.allIds.map(id=>{const m=s.members.byId[id];return [id,{name:m.profile.name_ja,ca:m.attributes.current_ability,pa:m.attributes.potential_ability}]}));
   output.write(JSON.stringify({seed,player:p.name,rotate,lastPlanning,members,power:s.records.hardcore.latestEvaluation.squad.averageAbility})+'\n');
   continue;
  }
  output.write(JSON.stringify({...(squadTrial?{rotate,finalIds:s.records.hardcore.latestEvaluation.lineup.memberIds}:{}),...(audit?{releaseAudit,showAudit}:{}),seed,profile:p,oshi:oshi.id,name:oshi.profile.name_ja,openingStats:oshi.attributes,counts,weeks,ending:s.flags.runState.endingKey,squad:s.records.hardcore?.latestEvaluation?.squad,checks:s.records.hardcore?.latestEvaluation?.checks})+'\n');
 }
}
}
output.end();

