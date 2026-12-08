import assert from 'node:assert/strict';
import test from 'node:test';
import {nextCenterPeers} from '../engine/centerPeers.js';
import {journalEnsembleStories} from '../engine/ensembleStories.js';

function career(maxWeeks) {
  const members = ['早','甲','乙'].map((id,i) => ({id,profile:{name_ja:id,generation:i?'17期生':'16期生',generationSort:i?17:16}}));
  const state = {meta:{tick:0,maxWeeks},members:{allIds:members.map(m=>m.id),byId:Object.fromEntries(members.map(m=>[m.id,m]))},
    records:{singleHistory:[],liveHistory:[]}};
  let archive = [];
  function settle(week) {
    state.meta.tick = week;
    const scene = nextCenterPeers(state,journalEnsembleStories(archive));
    if (scene) archive = JSON.parse(JSON.stringify([...archive,{week,scenes:[scene]}]));
    return scene;
  }
  return {state,settle};
}

test('both terms span middle and late weeks, remain replayable and finish without bookings', () => {
  for (const [maxWeeks,expected] of [[52,[16,22,29,36,44]],[156,[28,50,76,103,132]]]) {
    const {settle} = career(maxWeeks);
    const scenes = Array.from({length:maxWeeks},(_,i)=>settle(i+1)).filter(Boolean);
    assert.deepEqual(scenes.map(s=>s.chapterWeek),expected);
    assert.deepEqual(scenes[0].memory.pair.map(p=>p.id),['甲','乙']);
    assert.equal(scenes.at(-1).memory.ended,true);
    assert.match(scenes.at(-1).lines.at(-2).text,/拖鞋/);
  }
});

test('uses released selection and actual duo performance, then remembers a later transfer of center', () => {
  const {settle,state} = career(52);
  settle(16); settle(22);
  const record = {id:'v2_full_week_single_22',title:'紙門',centerId:'乙',senbatsuIds:['乙'],settledAtTick:26};
  state.records.singleHistory.push(record);
  const list = settle(29);
  assert.equal(list.memory.release.centerId,'乙');
  assert.match(list.lines[1].text,/櫥窗/);
  const bill = {eventId:'v2_full_week_live_30',tick:30,subtype:'theater',status:'partial',performerIds:['甲','乙'],setlist:'先唱\nEN1. 紙門'};
  state.records.liveHistory.push(bill,{...bill,status:'cancelled',setlist:'紙門'},
    {...bill,performerIds:['甲'],setlist:'紙門'});
  assert.match(settle(36).lines[0].text,/催/);
  state.records.singleHistory.push({...record,id:'v2_full_week_single_35',centerId:'甲',settledAtTick:39});
  state.records.liveHistory.push({...bill,tick:41,setlist:'MC：紙門\n另一首'});
  const last = settle(44);
  assert.equal(last.memory.release.title,'紙門');
  assert.match(last.lines[2].text,/封面換我/);
  assert.match(last.lines.at(-2).text,/衫袋/);
});

test('a member leaving closes their archived story without replacing them', () => {
  const {state,settle} = career(52);
  settle(16);
  state.members.allIds = ['早','甲'];
  assert.ok(settle(22).lines.every(l=>!l.id));
  assert.equal(settle(29),null);
});
