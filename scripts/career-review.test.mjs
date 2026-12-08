import assert from 'node:assert/strict';
import test from 'node:test';
import {buildCareerReview, recordCareerWeek} from '../engine/careerReview.js';
import {createFullWeekFacade} from '../engine/fullWeekFacade.js';

const members = {senior:'前輩',junior:'研究生',reserve:'替補'};
function state(tick=0) {
  return {
    producer:{name:'劇場製作人'},meta:{tick,date:'2026-07-01',difficulty:'casual'},flags:{runState:{locked:false}},
    records:{liveHistory:[],singleHistory:[]},schedules:{calendar:[]},
    members:{byId:Object.fromEntries(Object.entries(members).map(([id,name])=>[id,
      {id,profile:{name_ja:name},attributes:{current_ability:14}}]))},
  };
}
function live(id,tick,status,cast) {
  return {eventId:id,title:'公演 '+id,tick,status,subtype:'theater',dateKey:'2026-07-02',performerIds:cast};
}
const close = (s,outcome='completed',endingKey='casual_cap_reached') =>
  Object.assign(s.flags.runState,{locked:true,outcome,endingKey,resolvedAtTick:s.meta.tick,resolvedAtDate:s.meta.date});

test('weekly settlement retains early work through trimming and reads only the actual stage cast',()=>{
  const previous=state(0), s=structuredClone(previous); s.meta.tick++;
  s.records.liveHistory.push(live('opened',0,'held',['senior','reserve']),live('cancelled',0,'cancelled',['junior']));
  s.schedules.calendar=[{id:'opened',title:'劇場首夜',dateKey:'2026-07-02',completedAtTick:0,subtype:'theater',
    availableMemberIds:['senior','reserve'],requestedMemberIds:['senior','junior'],centerId:'junior',
    liveSettlement:{status:'held',attendance:{actualAttendance:231}}}];
  const draft={state:previous,plan:{memberId:'junior',focus:'social'},activity:{label:'集中加操'},support:{label:'全日休養'}};
  recordCareerWeek(draft,s);
  recordCareerWeek(draft,s);
  assert.equal(buildCareerReview(s),null);
  s.meta.tick=156; s.schedules.calendar=[]; s.records.liveHistory=[];
  s.members.byId.junior.attributes.current_ability=17.01;
  close(s);
  const review=buildCareerReview(s);
  assert.deepEqual(review.works.map(w=>w.title),['劇場首夜']);
  assert.deepEqual(review.works[0].cast.map(m=>m.id),['senior','reserve']);
  assert.equal(review.works[0].centerName,'');
  assert.match(review.development.text,/1 週.*14\/20.*17.01\/20/);
  assert.match(review.development.events[0].text,/集中加操、社交、全日休養/);
});

test('focus growth uses the same twenty-point scale as the Dome for legacy ratings and native overflow',()=>{
  for (const [attributes, grownTo, expected] of [
    [{CA:75, PA:100}, 85, /15\/20.*17\/20/],
    [{CA:19, PA:20}, 23, /19\/20.*20\/20/],
  ]) {
    const before = state(10);
    before.members.byId.junior.attributes = attributes;
    const after = structuredClone(before);
    after.meta.tick++;
    after.members.byId.junior.attributes.CA = grownTo;
    recordCareerWeek({state:before, plan:{memberId:'junior', focus:'social'},
      activity:{label:'練習'}, support:{label:'休息'}}, after);
    close(after);
    assert.match(buildCareerReview(after).development.text, expected);
    after.records.careerArchive.focus.junior.initialCA = attributes.CA;
    assert.match(buildCareerReview(after).development.text, expected);
  }
});

test('the end of an ongoing mentorship uses the last held shared appearance; the handoff uses the real farewell',()=>{
  const s=state(156);
  close(s);
  const lesson={role:'soloMC',mentorId:'senior',juniorId:'junior',juniorName:'研究生',eventId:'debut',title:'初舞台',week:8,date:'2026-08-25'};
  s.records.seniorCareers={senior:{name:'前輩',memberId:'senior',lessons:[lesson],scenes:[]}};
  s.records.mcDebuts=[{status:'completed',juniorId:'junior',juniorName:'研究生',mentorName:'前輩',events:[
    {week:3,text:'首演押後至第 8 週。'},{week:8,text:'自己帶完 MC。',eventId:'debut'}]}];
  s.records.liveHistory=[{...live('last',154,'partial',['senior','junior']),dateKey:'2029-06-15'},
    {...live('cancelled-later',155,'cancelled',['senior','junior']),dateKey:'2029-06-23'}];
  const review=buildCareerReview(s);
  assert.deepEqual(review.development.replay,{mentorId:'senior',juniorId:'junior',eventId:'debut'});
  assert.match(review.development.events[0].text,/押後/);
  assert.equal(review.legacy.events.at(-1).week,155);
  assert.match(review.legacy.events.at(-1).text,/公演 last/);
  s.records.hallOfFame=[{memberId:'senior',memberName:'前輩',tick:156,farewell:{date:'2029-06-24',line:'下一句交畀你。',eventId:'farewell',successorId:'junior'}}];
  s.records.seniorCareers.senior.scenes.push({title:'畢業公演',week:156,eventId:'farewell'});
  const final=buildCareerReview(s);
  assert.equal(final.legacy.title,'研究生接過支咪');
  assert.equal(final.legacy.replay.eventId,'farewell');
});

test('old locked saves use stored evidence, report early loss, and save a representative work transactionally', async()=>{
  let current=state(5);
  current.meta.difficulty='hardcore';
  close(current,'gameOver','bankruptcy');
  current.records.singleHistory.push({id:'released',title:'實際發行',centerId:'junior',senbatsuIds:['junior'],actualSales:1234,settledAtTick:3});
  current.singles={currentProject:{id:'queued',title:'尚未推出',lineup:{senbatsuIds:['senior']}}};
  current.records.liveHistory.push(live('old',1,'held',['senior']));
  current.records.weeklyEpisodes=[{week:3,date:'2026-07-25'}];
  const result={headline:'任期最後一週',recap:[]};
  const runtime={getState:()=>current,setState:s=>{current=s;}};
  let rejectWrite=true, latest;
  const save={restored:{result},async write(state,weekResult){
    if(rejectWrite) throw Error('存檔失敗');
    latest={state:structuredClone(state),result:structuredClone(weekResult)};
  }};
  const facade=createFullWeekFacade(runtime,{save});
  assert.match(facade.getCareerReview().summary,/資金耗盡/);
  const view=facade.getCareerReview();
  assert.deepEqual(view.works.map(w=>w.id),['single:released','live:old']);
  assert.equal(view.works[0].week,4);
  assert.equal(view.works[0].date,'');
  assert.equal(view.works[0].centerName,'研究生');
  assert.equal(current.records.careerArchive,undefined);
  await assert.rejects(facade.chooseCareerWork('single:queued'));
  await assert.rejects(facade.chooseCareerWork('live:old'),/存檔失敗/);
  assert.equal(facade.getCareerReview().selectedWorkId,'');
  rejectWrite=false;
  await facade.chooseCareerWork('live:old');
  assert.deepEqual(latest.result,result);
  const restored=createFullWeekFacade({getState:()=>latest.state,setState(){}},{save:{restored:latest}});
  assert.equal(restored.getCareerReview().selectedWorkId,'live:old');
});

test('a casual review connects the soloist to her own released single, and a failed dome review names the missed target',()=>{
  const s=state(156);
  close(s);
  s.records.mcDebuts=[{juniorId:'junior',juniorName:'研究生',mentorName:'前輩',status:'completed',
    events:[{week:8,text:'研究生完成首演。'}]}];
  s.records.singleHistory=[
    {id:'other',title:'別人的主打',centerId:'reserve',settledAtTick:13},
    {id:'hers',title:'我的舞台',centerId:'junior',settledAtTick:19},
  ];
  assert.match(buildCareerReview(s).summary,/研究生.*獨立主持.*我的舞台.*C 位/);
  s.records.singleHistory.pop();
  assert.doesNotMatch(buildCareerReview(s).summary,/別人的主打|C 位/);
  s.meta.difficulty='hardcore';
  s.meta.tick=52;
  close(s,'gameOver','week_52_failure');
  s.records.hardcore={latestEvaluation:{checks:{funds:true,fanTrust:true,coreFans:true,squadPower:false},
    squad:{checkedCount:16,averageAbility:15.9}}};
  const review=buildCareerReview(s);
  assert.equal(review.outcome,'loss');
  assert.match(review.summary,/選拔實力未達巨蛋條件.*15.9\/20/);
});
