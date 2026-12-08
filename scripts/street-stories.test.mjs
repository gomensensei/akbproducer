import test from 'node:test';
import assert from 'node:assert/strict';
import {streetChapters} from '../engine/streetStories.js';
import {journalEnsembleStories} from '../engine/ensembleStories.js';

const create = weeks => ({meta:{maxWeeks:weeks},records:{singleHistory:[],liveHistory:[]},goods:{salesLogs:[]}});
function visit(state,archive,week) {
  Object.assign(state.meta,{tick:week,date:'2026-12-07'});
  const scenes=streetChapters(state,archive);
  archive.push({week,scenes});
  return scenes;
}
const show = (tick,extra={}) => ({tick,subtype:'theater',status:'held',eventId:'v2_full_week_live_'+tick,attendance:58,setlist:'安可：試音',...extra});
const sale = (tick,extra={}) => ({tick,title:'毛巾',goodsType:'apparel',projectId:'v2_full_week_photo_0_1',soldUnits:1,...extra});

test('long career archives both appointments and crosses actual song and merchandise histories independently',()=>{
  const s=create(156),archive=[];
  visit(s,archive,27);visit(s,archive,45);
  s.records.singleHistory.push({id:'old',title:'舊碟',settledAtTick:36},{id:'v2_full_week_single_35',title:'試音',settledAtTick:40});
  assert.equal(visit(s,archive,73)[0].memory.song,'試音');
  s.goods.salesLogs.push(sale(44),sale(50,{soldUnits:0}),sale(56,{projectId:'test'}),sale(57,{goodsType:'generic',title:'襟章'}));
  assert.deepEqual(visit(s,archive,102)[0].memory,{kind:'pocket',item:'襟章'});
  s.records.liveHistory.push(show(72),show(75,{status:'cancelled'}),show(76,{attendance:0}),show(77,{setlist:'MC：試音'}),show(78,{eventId:'other'}));
  const fork=structuredClone(archive);
  assert.equal(visit(s,archive,121)[0].memory.ending,'lesson');
  s.records.liveHistory.push(show(119,{status:'partial'}));
  assert.equal(visit(s,fork,121)[0].memory.ending,'live');
  assert.match(visit(s,archive,151)[0].lines.at(-1).text,/摺凳/);
  assert.match(visit(s,fork,151)[0].lines.at(-1).text,/《試音》/);
  assert.equal(fork.at(-1).scenes[0].title,'一號籌');
  assert.deepEqual(streetChapters(s,fork),[]);
  assert.deepEqual(journalEnsembleStories(fork).map(story=>story.scenes.map(scene=>scene.chapterWeek)),[[27,73,121],[45,102,151]]);
});

test('older careers only promise reachable chapters and never refer to an unseen neighbour ending',()=>{
  const s=create(52),archive=[];
  assert.deepEqual(visit(s,archive,44).map(c=>c.ensemble.id),['street-sewing']);
  assert.match(archive[0].scenes[0].journalHint,/第 46 週/);
  assert.deepEqual(visit(s,archive,45),[]);
  assert.equal(visit(s,archive,46)[0].memory.kind,'apron');
  assert.match(visit(s,archive,48)[0].lines.at(-1).text,/我都想坐低/);
  assert.deepEqual(visit(s,[],49),[]);
});
