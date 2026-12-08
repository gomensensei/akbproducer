import assert from 'node:assert/strict';
import test from 'node:test';
import {audienceStories} from '../engine/ensembleAudience.js';
import {businessStories} from '../engine/ensembleBusiness.js';
import {stageStories} from '../engine/ensembleStage.js';
import {journalEnsembleStories, nextEnsembleScene} from '../engine/ensembleStories.js';
import {recordWeeklyEpisode} from '../engine/weeklyEpisode.js';

function stateAt(week) {
  const cast = ['甲','乙','丙'].map((name, index) => ({
    id:String(index+1), profile:{name_ja:name,generationSort:17},
    status:{morale:60,stamina:60,loyalty:60}, attributes:{dance:10,vocal:10}, personality:{},
  }));
  return {
    meta:{tick:week,date:'2026-07-14',seed:39,maxWeeks:52}, records:{},
    members:{byId:Object.fromEntries(cast.map(m => [m.id,m])), allIds:cast.map(m => m.id)},
  };
}
function show(tick, eventId, overrides = {}) {
  return {tick,eventId,title:'RESET',dateKey:'2026-07-14',subtype:'theater',status:'held',
    attendance:36,performerIds:[],...overrides};
}
function draftFrom(state) {
  const before = structuredClone(state);
  before.meta.tick--;
  return {state:before,plan:{memberId:'1'}};
}
function next(state, ...chapters) {
  const archive = chapters.map(scene => ({week:scene.chapterWeek,scenes:[scene]}));
  return nextEnsembleScene(draftFrom(state),state,{},archive);
}
function words(scene) { return scene.lines.map(line => line.text).join('\n'); }
const byStory = new Map([...stageStories,...audienceStories,...businessStories].map(story => [story.id,story]));

test('only the settled week and the people who actually went on stage start a theatre story', () => {
  const state = stateAt(3);
  state.records.liveHistory = [
    show(1,'old'),show(3,'future'),show(2,'cancelled',{status:'cancelled'}),
    show(2,'concert',{subtype:'concert'}),
  ];
  state.records.singleHistory = [{id:'pending',title:'未出'}, {id:'old',title:'上一週',settledAtTick:1}];
  state.schedules = {calendar:[{id:'without-a-result',memberIds:['1','2']}]};
  assert.equal(next(state), null);
  const partial = show(2,'partial',{status:'partial'});
  delete partial.performerIds;
  state.records.liveHistory.push(partial);
  state.schedules.calendar.push({id:'partial',memberIds:['1','2'],availableMemberIds:['2','3']});
  const opening = next(state);
  assert.equal(opening.ensemble.id,'lunch-note');
  assert.deepEqual(opening.lines.slice(0,2).map(line => line.id).sort(),['2','3']);
  assert.equal(opening.memory.eventId,'partial');
  partial.performerIds = ['1','3'];
  assert.deepEqual(next(state).lines.slice(0,2).map(line => line.id).sort(),['1','3']);
  delete partial.performerIds;
  delete state.schedules.calendar.at(-1).availableMemberIds;
  assert.notEqual(next(state)?.ensemble.id,'lunch-note');
});

test('peers remember the actual bill, leave space for an empty week and have a crew epilogue after a departure', () => {
  const state = stateAt(1);
  state.records.liveHistory = [show(0,'opening',{performerIds:['1','2']})];
  const first = next(state);
  state.meta.tick = 2;
  state.records.liveHistory.push(show(1,'early',{performerIds:['1','2']}));
  assert.notEqual(next(state,first)?.ensemble.id,'lunch-note');
  state.meta.tick = 3;
  assert.equal(next(state,first),null);
  function withCast(ids, otherIds = []) {
    state.records.liveHistory = [show(2,'routine',{performerIds:otherIds}),
      show(2,'v2_full_week_live_player',{performerIds:ids})];
    return next(state,first);
  }
  const both = withCast(['1','2']);
  const writer = withCast(['1'],['2']);
  const partner = withCast(['2'],['1']);
  assert.match(words(both),/差啲又搶咗你/);
  assert.match(words(writer),/嗰段錄音/);
  assert.match(words(partner),/筷子/);
  assert.notEqual(withCast(['3'])?.ensemble.id,'lunch-note');
  state.members.allIds = ['1','3'];
  const left = withCast(['1','3']);
  assert.match(words(left),/信封/);
  assert.ok(left.lines.every(line => !line.id));
});

test('the audience and lighting desk remember only explicit song cues, including named encores', () => {
  const lighting = byStory.get('left-ear'), sisters = byStory.get('ticket-sketch');
  const context = (eventId,setlist) => ({shows:[show(0,eventId,{setlist})]});
  for (const directions of [[], ' ', ['MC：打氣','安可','ENCORE']]) {
    assert.equal(lighting.open(context('open',directions)),null);
    assert.equal(sisters.open(context('open',directions)).memory.song,undefined);
  }
  const opening = context('open','MC 1：打氣\n安可：最後班車');
  const desk = lighting.open(opening), sketch = sisters.open(opening);
  assert.equal(desk.memory.song,'最後班車');
  assert.equal(sketch.memory.song,'最後班車');
  assert.equal(lighting.follow(opening,desk),null);
  assert.equal(sisters.follow(opening,sketch),null);
  const repeated = context('return',['EN1. 最後班車']);
  assert.match(words(lighting.follow(repeated,desk)),/有返《最後班車》/);
  assert.match(words(sisters.follow(repeated,sketch)),/又唱《最後班車》/);
  const changed = context('return',['MC：最後班車','告別街角']);
  assert.match(words(lighting.follow(changed,desk)),/頭一首係《告別街角》/);
  assert.doesNotMatch(words(sisters.follow(changed,sketch)),/又唱/);
  assert.match(words(lighting.follow(context('return',[]),desk)),/閂門嗰聲/);
});

test('the street notices attendance changes against its first house and never casts a member as staff', () => {
  const street = byStory.get('shop-queue');
  const first = street.open({shows:[show(0,'open')]});
  assert.equal(street.follow({shows:[show(2,'open'),show(2,'closed',{attendance:0})]},first),null);
  for (const [attendance, wording] of [[37,/多過上次/],[35,/少過上次/],[36,/企去街口望/]]) {
    const ending = street.follow({shows:[show(2,'return',{attendance})]},first);
    assert.match(words(ending),wording);
    assert.ok(ending.lines.every(line => !line.id));
  }
});

test('a released single takes its launch week, then the sound desk checks exact titles on actual intervening shows', () => {
  const state = stateAt(3);
  state.records.singleHistory = [{id:'prior',title:'舊歌',settledAtTick:1},
    {id:'single',title:'LAST',settledAtTick:2}];
  state.records.liveHistory = [show(2,'launch',{performerIds:['1','2'],setlist:['LAST']})];
  const first = next(state);
  assert.equal(first.ensemble.id,'playback-breath');
  assert.deepEqual(first.memory,{singleId:'single',title:'LAST'});
  state.meta.tick = 5;
  state.records.liveHistory.push(show(3,'spoken',{setlist:'MC：LAST\n安可\nLAST NIGHT'}),
    show(3,'cancelled',{status:'cancelled',setlist:'LAST'}), show(5,'future',{setlist:'LAST'}),
    show(4,'another venue',{subtype:'concert',setlist:'LAST'}));
  assert.equal(next(state,first).key,'playback-desk');
  state.records.liveHistory.push(show(3,'partial',{title:'街角公演',status:'partial',setlist:'EN1. ＬＡＳＴ'}));
  const ending = next(state,first);
  assert.equal(ending.key,'playback-live');
  assert.match(words(ending),/《街角公演》/);
  assert.notEqual(next(state,first,ending)?.ensemble.id,'playback-breath');
  first.memory.title = '全員走位';
  state.records.liveHistory = [show(4,'default',{setlist:[]})];
  assert.equal(next(state,first).key,'playback-desk');
});

test('the counter sign is tied to a completed merchandise sale and updates only for that product', () => {
  const state = stateAt(3);
  const sale = {tick:2, projectId:'poster',title:'公演海報',unitPrice:1400,soldUnits:1,remainingUnits:8,channel:'onSite'};
  state.goods = {inventory:[{...sale}],salesLogs:[{...sale,soldUnits:0},{...sale,channel:'draft'},
    {...sale,unitPrice:0},{...sale,tick:5}]};
  assert.equal(next(state), null);
  state.goods.salesLogs.push(sale);
  const first = next(state);
  assert.equal(first.ensemble.id,'counter-sign');
  assert.equal(first.memory.projectId,'poster');
  assert.match(words(first),/公演海報.*1,400/);
  state.meta.tick = 5;
  state.goods.salesLogs.push({...sale,tick:3,remainingUnits:0,projectId:'other'},
    {...sale,tick:4,unitPrice:800,soldUnits:0},{...sale,tick:5,remainingUnits:0});
  assert.doesNotMatch(words(next(state,first)),/賣晒|賣過 800/);
  state.goods.salesLogs.push({...sale,tick:4,unitPrice:800,channel:'clearance'});
  assert.match(words(next(state,first)),/賣過 800/);
  state.goods.salesLogs.push({...sale,tick:4,remainingUnits:0});
  assert.match(words(next(state,first)),/賣晒/);
});

test('weekly recording resumes from a pre-story save and the journal keeps the exact opening through reload and roster changes', () => {
  let state = stateAt(3);
  state.records.weeklyEpisodes = [{week:1,date:'2026-07-01',scenes:[{key:'legacy',title:'舊週報',lines:[]}]}];
  assert.deepEqual(journalEnsembleStories(state.records.weeklyEpisodes),[]);
  state.records.liveHistory = [show(2,'open',{performerIds:['1','2']})];
  recordWeeklyEpisode(draftFrom(state),state,{});
  const original = structuredClone(journalEnsembleStories(state.records.weeklyEpisodes)[0].scenes[0]);
  assert.equal(original.ensemble.part,1);
  state = JSON.parse(JSON.stringify(state));
  state.members.byId['1'].profile.name_ja = '新顯示名';
  state.meta.tick = 4;
  recordWeeklyEpisode(draftFrom(state),state,{});
  state.meta.tick = 5;
  state.records.liveHistory.push(show(4,'return',{performerIds:['1','2']}));
  recordWeeklyEpisode(draftFrom(state),state,{});
  const [saved] = journalEnsembleStories(JSON.parse(JSON.stringify(state.records.weeklyEpisodes)));
  assert.deepEqual(saved.scenes.map(scene => [scene.ensemble.part,scene.chapterWeek]),[[1,3],[2,5]]);
  assert.deepEqual(saved.scenes[0],original);
  assert.deepEqual(new Set(saved.scenes[1].lines.map(line => line.name)), new Set(['甲','乙']));
  assert.equal(state.records.weeklyEpisodes[0].scenes[0].key,'legacy');
});

test('the final settlement can finish a story but cannot open an unfinished one', () => {
  for (const maxWeeks of [52,156]) {
    const state = stateAt(maxWeeks-2);
    state.meta.maxWeeks = maxWeeks;
    state.records.liveHistory = [show(maxWeeks-3,'open',{performerIds:['1','2']})];
    const first = next(state);
    state.meta.tick = maxWeeks;
    state.flags = {runState:{locked:true}};
    state.records.liveHistory.push(show(maxWeeks-1,'final',{performerIds:['1','2']}));
    assert.equal(next(state),null);
    assert.equal(next(state,first).ensemble.part,2);
  }
});

test('the handshake story needs a settled lane, remembers the reception choice, and plays only once',()=>{
  for (const guidance of ['none','balanced']) {
    const state=stateAt(3);
    const single={settledAtTick:2,title:'回信',handshakeOutcome:{intensity:50,laneGuidance:guidance,lineupSize:0}};
    state.records.singleHistory=[single];
    const play=()=>{const result={};recordWeeklyEpisode(draftFrom(state),state,result);return result.weeklyEpisode.scenes;};
    assert.ok(!play().some(s=>s.key==='handshake-greeting'));
    single.handshakeOutcome.lineupSize=8;
    const heard=play().find(s=>s.key==='handshake-greeting');
    assert.match(words(heard),guidance==='balanced' ? /部次牌/ : /排錯列/);
    assert.match(heard.detail,/回信/);
    assert.ok(!play().some(s=>s.key==='handshake-greeting'));
  }
});
