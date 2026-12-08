import assert from 'node:assert/strict';
import test from 'node:test';
import {recordWeeklyEpisode} from '../engine/weeklyEpisode.js';
import {additionalWeeklySketches} from '../engine/additionalWeeklySketches.js';
import {journalScenePairs, nextWeeklySequel, rememberSketchOpening} from '../engine/weeklySketchSequels.js';

function opening(week,key,lead,partner) {
  return {week,date:'週末'+week,scenes:[{key,title:key,background:'21-dressing-room-b',
    lines:[{id:lead,name:lead,text:'第一句'},{id:partner,name:partner,text:'第二句'}]}]};
}
function cast(week,morale) {
  return {meta:{tick:week},members:{allIds:['甲','乙','丙'],byId:{
    '甲':{status:{morale}},'乙':{status:{morale:88}},'丙':{status:{morale:45}}}}};
}

test('radio remembers the first speaker and branches at the original lunch morale',()=>{
  const first=opening(6,'radio-lunch','甲','乙');
  first.scenes[0].lunchMorale=60;
  assert.equal(nextWeeklySequel([first],cast(8,90)),undefined);
  for (const [morale,phrase] of [[61,'炸雞'],[60,'首都高速'],[59,'仲亂']]) {
    const follow=nextWeeklySequel([first],cast(9,morale));
    assert.match(follow.lines[0].text,new RegExp(phrase));
    assert.deepEqual(follow.lines.map(l=>l.id),['甲','乙','甲']);
    const archive=JSON.parse(JSON.stringify([first,{week:9,date:'週末9',scenes:[follow]}]));
    const [pair]=journalScenePairs(archive);
    assert.deepEqual([pair.first,pair.sequel],[first.scenes[0],follow]);
    assert.deepEqual([pair.origin.week,pair.episode.week],[6,9]);
  }
  delete first.scenes[0].lunchMorale;
  assert.match(nextWeeklySequel([first],cast(9,99)).lines[0].text,/上次我哋兩個聽交通消息/);
});

test('follow-ups keep separate pairs and exclude departed members and crew stand-ins',()=>{
  const missed=opening(1,'bakery-tongs','甲',undefined);
  const left=opening(2,'radio-lunch','甲','丁');
  const first=opening(3,'piano-key','甲','乙');
  const other=opening(4,'piano-key','丙','乙');
  const archive=[missed,left,first,other];
  assert.equal(nextWeeklySequel(archive,cast(6,50)),undefined);
  const firstReturn=nextWeeklySequel(archive,cast(7,50));
  archive.push({week:7,scenes:[firstReturn]});
  assert.equal(nextWeeklySequel(archive,cast(8,50)),undefined);
  archive.push(opening(8,'ordinary','甲','乙'));
  const secondReturn=nextWeeklySequel(archive,cast(9,50));
  assert.equal(secondReturn.originWeek,4);
  archive.push({week:9,scenes:[secondReturn]},opening(10,'piano-key','甲','乙'));
  assert.equal(nextWeeklySequel(archive,cast(15,50)),undefined);
  const pairs=journalScenePairs(archive);
  assert.deepEqual(pairs.map(p=>[p.origin.week,p.episode.week,p.first.lines[0].id]),[[4,9,'丙'],[3,7,'甲']]);
  const bread=nextWeeklySequel([opening(2,'bakery-tongs','甲','乙')],cast(5,60));
  assert.match(bread.lines[0].text,/上次你夾咗兩下/);
  assert.equal(bread.lines[3].id,'乙');
});

test('a pre-update lunch uses the last saved week for its baseline and survives a busy settlement',()=>{
  const archive=[opening(6,'radio-lunch','甲','乙')];
  const state=cast(7,61);
  state.meta.seed=13;
  for (const [id,m] of Object.entries(state.members.byId)) {
    Object.assign(m,{id,profile:{name_ja:id},attributes:{}});
  }
  state.records={weeklyEpisodes:archive,hallOfFame:[]};
  const draft={state:structuredClone(state),plan:{memberId:'甲'}};
  draft.state.meta.tick=6;
  draft.state.members.byId['甲'].status.morale=65;
  recordWeeklyEpisode(draft,state,{});
  assert.equal(archive[0].scenes[0].lunchMorale,65);
  state.meta.tick=9;
  draft.state.meta.tick=8;
  const busy={seniorScene:{title:'安排',speaker:'甲',line:'知道喇。',mentorId:'甲'},
    assessmentScene:{title:'考察',speaker:'總監督',line:'今次輪到你。'},
    memberVoice:{key:'audience',id:'乙',title:'感受',name:'乙',text:'多謝大家。'},
    voiceReflection:{key:'ceiling',id:'丙',title:'覆談',name:'丙',text:'記得。'},
    everydayStory:{key:'holiday',title:'放假',lines:[{name:'甲',text:'食飯喇。'}]}};
  recordWeeklyEpisode(draft,state,busy);
  assert.equal(busy.weeklyEpisode.scenes.length,3);
  assert.ok(busy.weeklyEpisode.scenes.every(s=>s.originWeek==null));
  state.meta.tick=10;
  draft.state.meta.tick=9;
  const result={};
  recordWeeklyEpisode(draft,state,result);
  const sequel=result.weeklyEpisode.scenes.find(s=>s.originWeek===6);
  assert.match(sequel.lines[0].text,/仲亂/);
});

test('each of the thirty opening sketches leads to its own playable, dated pair after saving',()=>{
  const titles=new Set();
  const keys=new Set();
  for (const sketch of additionalWeeklySketches) {
    const first=opening(5,sketch.key,'甲','乙');
    Object.assign(first.scenes[0],{title:sketch.title,prop:sketch.prop,background:sketch.background});
    const restored=JSON.parse(JSON.stringify(first));
    const sequel=nextWeeklySequel([restored],cast(9,65));
    assert.ok(sequel,sketch.key);
    assert.equal(sequel.background,sketch.background);
    assert.equal(sequel.prop,sketch.prop);
    assert.ok(sequel.lines.length>=3 && sequel.lines.every(line=>line.text.trim().length>0));
    assert.deepEqual(sequel.lines.map(l=>l.id),sequel.lines.map((l,i)=>i%2?'乙':'甲'));
    const archived=JSON.parse(JSON.stringify([restored,{week:9,date:'後續當日',scenes:[sequel]}]));
    const [pair]=journalScenePairs(archived);
    assert.equal(pair.origin.date,first.date);
    assert.equal(pair.episode.date,'後續當日');
    assert.deepEqual(pair.sequel,sequel);
    titles.add(sequel.title);
    keys.add(sequel.key);
  }
  assert.equal(keys.size,30);
  assert.equal(titles.size,30);
});

test('new ability and wellbeing branches compare the original speaker with her own opening value',()=>{
  for (const [key,stat] of [['one-elbow','dance'],['hummed-harmony','vocal'],['mirror-cover','expression'],
    ['laces-bench','stamina'],['alarm-break','stamina'],['receipt-smile','morale'],
    ['door-nameplate','loyalty'],['unsealed-envelope','loyalty']]) {
    const first=opening(1,key,'甲','乙');
    const state=cast(5,60);
    const member=state.members.byId['甲'];
    const values=['dance','vocal','expression'].includes(stat) ? (member.attributes={}) : member.status;
    values[stat]=10;
    rememberSketchOpening(first.scenes[0],member);
    const steady=nextWeeklySequel([first],state);
    values[stat]=11;
    rememberSketchOpening(first.scenes[0],member);
    assert.equal(first.scenes[0].openingValue,10,key);
    assert.notDeepEqual(nextWeeklySequel([first],state).lines,steady.lines,key);
  }
});

test('show memories use subsequent appearances by the speaker and stock memories follow the same product',()=>{
  const state=cast(8,60), member=state.members.byId['甲'];
  member.history={stageLives:[{tick:3,dateKey:'原場日期',title:'原場'}]};
  for (const key of ['applause-gap','folded-fan']) {
    const first=opening(4,key,'甲','乙');
    assert.doesNotMatch(nextWeeklySequel([first],state).lines[0].text,/原場/);
    member.history.stageLives.push({tick:6,dateKey:'2026-07-21',title:'再見劇場'});
    assert.match(nextWeeklySequel([first],state).lines[0].text,/再見劇場/);
    member.history.stageLives.pop();
  }
  const first=opening(4,'counter-display','甲','乙');
  rememberSketchOpening(first.scenes[0],member,{projectId:'A',soldUnits:12});
  state.goods={inventory:[{projectId:'B',title:'第二款',soldUnits:100}]};
  assert.doesNotMatch(nextWeeklySequel([first],state).lines[0].text,/第二款|又賣咗/);
  state.goods.inventory.push({projectId:'A',title:'紀念章',soldUnits:17});
  assert.match(nextWeeklySequel([first],state).lines[0].text,/紀念章.*又賣咗 5 件/);
});

test('an overdue pair can return after another sequel without repeating the completed pair',()=>{
  const bread=opening(1,'bakery-tongs','甲','乙');
  const sleeve=opening(2,'cup-sleeve','丙','乙');
  const breadReturn=nextWeeklySequel([bread,sleeve],cast(8,50));
  const next=nextWeeklySequel([bread,sleeve,{week:8,scenes:[breadReturn]}],cast(9,50));
  assert.equal(next.originKey,'cup-sleeve');
  assert.equal(next.originWeek,2);
});
