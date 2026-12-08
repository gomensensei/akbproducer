import test from 'node:test';
import assert from 'node:assert/strict';
import {sharedCastChapters} from '../engine/sharedCastSchedule.js';
import {modularCastScene} from '../engine/sharedCastStories.js';

function career(term,pin) {
  const members=['13期生','15期生','八隊','16期生','19期生','20期生','21期生','22期生','ドラフト2期生']
    .map((gen,i)=>({id:String(i),profile:{name_ja:'成員'+i,generation:gen,generationGroup:gen==='ドラフト2期生'?'ドラフト':gen}}));
  const state={members:{allIds:members.map(m=>m.id),byId:Object.fromEntries(members.map(m=>[m.id,m]))},
    records:{weeklyEpisodes:[]},meta:{maxWeeks:term}};
  if(pin)state.records.pairFollow={pair:pin.map(id=>({id}))};
  function play(week) {
    state.meta.tick=week;
    const chapters=sharedCastChapters(state,state.records.weeklyEpisodes,{state},[],modularCastScene);
    state.records.weeklyEpisodes.push({week,scenes:chapters});
    return chapters;
  }
  return {state,play};
}
test('a pair followed outside target generations gets a complete dated thread and can reverse roles',()=>{
  const {state,play}=career(52,['1','0']);
  const first=play(38).find(s=>s.sharedSchedule.leadId==='1');
  assert.ok(first);assert.equal(first.sharedSchedule.partnerId,'0');
  assert.equal(first.sharedSchedule.nextWeek,41);
  state.records.pairFollow={pair:[{id:'0'},{id:'1'}]};
  const reversed=play(39).find(s=>s.sharedSchedule.leadId==='0');
  assert.ok(reversed);assert.notEqual(reversed.ensemble.id,first.ensemble.id);
  const returns=[];
  for(let w=40;w<=52;w++)returns.push(...play(w));
  for(const opened of [first,reversed]){
    const rest=returns.filter(s=>s.ensemble.id===opened.ensemble.id);
    assert.deepEqual(rest.map(s=>s.chapterWeek),[opened.chapterWeek+3,opened.chapterWeek+6]);
    assert.equal(rest[1].memory.ended,true);
  }
});
test('an old save starts at the present week and never impersonates a departed partner',()=>{
  const {state,play}=career(156,['1','0']);
  const arrivals=play(130);
  assert.ok(arrivals.length<=2);
  const first=arrivals.find(s=>s.sharedSchedule.leadId==='1');
  state.members.allIds=state.members.allIds.filter(id=>id!=='0');
  delete state.members.byId['0'];
  for(let w=131;w<=156;w++)for(const s of play(w)){
    assert.notEqual(s.ensemble.id,first.ensemble.id);
    assert.ok(!s.lines.some(l=>l.id==='0'));
  }
});
