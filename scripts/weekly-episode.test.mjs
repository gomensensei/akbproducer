import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import test from 'node:test';
import {additionalWeeklySketches} from '../engine/additionalWeeklySketches.js';
import {recordWeeklyEpisode} from '../engine/weeklyEpisode.js';
import {recordEverydayStory} from '../engine/everydayStories.js';

function fixture() {
  const member = {id:'1',profile:{name_ja:'成員甲'},status:{morale:60,stamina:60,loyalty:60},
    attributes:{dance:10,vocal:10},personality:{}};
  const state = {meta:{tick:1,seed:39,date:'2026-07-07'},records:{},members:{byId:{'1':member},allIds:['1']}};
  const draft = {state:structuredClone(state),plan:{memberId:'1'}};
  return {state,draft,member};
}

test('an ambient scene shares a veteran focus with quieter seniors and remembers its cast after reload',()=>{
  const {state,draft,member}=fixture();
  for(const [id,generation] of [['1',13],['2',15.1],['3',16],['4',21]]) {
    const m=structuredClone(member);
    m.id=id;
    m.profile={name_ja:'成員'+id,generationSort:generation};
    state.members.byId[id]=draft.state.members.byId[id]=m;
  }
  state.members.allIds=Object.keys(state.members.byId);
  state.records.weeklyEpisodes=[{week:1,scenes:[{lines:[{id:'1'}]}]}];
  state.meta.tick=2;
  recordEverydayStory(draft,state,{});
  const first=state.records.everydayStories[0];
  assert.equal(first.key,'supper');
  assert.deepEqual(new Set(first.lines.map(l=>l.id)),new Set(['2','3']));
  const restored=JSON.parse(JSON.stringify(state));
  restored.meta.tick=5;
  recordEverydayStory(draft,restored,{});
  const sequel=restored.records.everydayStories.at(-1);
  assert.equal(sequel.key,'supper-return');
  assert.equal(sequel.lines[1].id,first.preferences.sauceOnSide);

  state.meta.tick=3;
  draft.state.members.byId['1']=structuredClone(state.members.byId['1']);
  state.members.byId['1'].attributes.dance++;
  recordEverydayStory(draft,state,{});
  const progress=state.records.everydayStories.at(-1);
  assert.equal(progress.key,'progress');
  assert.equal(progress.lines[0].id,'1');
});

test('weekly sketches depend on the actual speaker, practice and change since the start of the week',()=>{
  function play(changed) {
    const {state,draft,member} = fixture();
    if (changed) {
      member.status.stamina -= 20;
      member.personality.mbtiType = 'INTJ';
      member.attributes.dance += 1;
    }
    const seen = new Set();
    for (let week=1;week<=90;week++) {
      state.meta.tick=week;
      const result={};
      recordWeeklyEpisode(draft,state,result,{memberId:'1',focus:'technical'});
      const {scenes} = result.weeklyEpisode;
      assert.ok(scenes.length>=1 && scenes.length<=3);
      assert.equal(new Set(scenes.map(s=>s.key)).size,scenes.length);
      for (const scene of scenes) {
        assert.ok(scene.lines.every(l=>l.name && l.text));
        assert.equal(scene.lines[0].id,'1');
        assert.ok(existsSync(new URL('../assets/scene-illustrations/flat/'+scene.background+'.png',import.meta.url)));
        seen.add(scene.key);
      }
    }
    return seen;
  }
  const unchanged=play(false), changed=play(true);
  for (const key of ['stamina-drop','introvert','planner','dance-gain']) {
    assert.equal(unchanged.has(key),false,key);
    assert.equal(changed.has(key),true,key);
  }
  for (const key of ['extrovert','loyalty-down','dance-loss','vocal-gain']) assert.equal(changed.has(key),false,key);
});

test('a busy week keeps the actual dialogue and returns the selected three scenes after serialization',()=>{
  const {state,draft}=fixture();
  state.records.traineeAssessment={name:'成員甲',memberId:'1'};
  const result={
    seniorScene:{title:'減少公演',mentorId:'1',speaker:'成員甲',line:'今個星期少咗一場。'},
    assessmentScene:{title:'考察',speaker:'總監督',line:'我記得嗰日你畀佢上台。'},
    memberVoice:{id:'1',key:'audience',title:'尾排',name:'成員甲',text:'有人揮手。'},
    everydayStory:{key:'supper',title:'可樂餅',background:'22-akihabara-exterior',lines:[{id:'1',name:'成員甲',text:'唔該走醬。'}]},
  };
  recordWeeklyEpisode(draft,state,result);
  const episode=structuredClone(result.weeklyEpisode);
  assert.equal(episode.scenes.length,3);
  assert.deepEqual(episode.scenes.map(s=>s.lines[0].text),['今個星期少咗一場。','我記得嗰日你畀佢上台。','有人揮手。']);
  state.meta.tick++;
  recordWeeklyEpisode(draft,state,{});
  assert.deepEqual(JSON.parse(JSON.stringify(state.records.weeklyEpisodes))[0],JSON.parse(JSON.stringify(episode)));
});

test('the crew can close the theater on a week the last member leaves',()=>{
  const {state,draft}=fixture();
  state.members.allIds=[];
  const result={};
  recordWeeklyEpisode(draft,state,result);
  assert.ok(result.weeklyEpisode.scenes.length>=1 && result.weeklyEpisode.scenes.length<=3);
  assert.ok(result.weeklyEpisode.scenes.every(s=>s.lines[0].name==='劇場職員'));
});

test('all thirty additional weekly stories can be selected with their speaker, dialogue and artwork intact',()=>{
  const catalog = new Map(additionalWeeklySketches.map(scene=>[scene.key,scene]));
  assert.equal(catalog.size,30);
  const seen = new Set();
  for (const improving of [true,false]) {
    const {state,draft,member} = fixture();
    const other = structuredClone(member);
    other.id = '2';
    other.profile.name_ja = '成員乙';
    state.members.byId[other.id] = other;
    state.members.allIds.push(other.id);
    draft.state.members.byId[other.id] = structuredClone(other);
    Object.assign(member.attributes,{vocal:15,talk:15,expression:15});
    Object.assign(member.status, improving ? {stamina:75,morale:69,loyalty:65} : {stamina:35,morale:53,loyalty:50});
    member.personality.mbtiType = improving ? 'INTJ' : 'ESFP';
    draft.plan.support = improving ? 'full-rest' : 'routine';
    draft.restDate = improving ? '2026-07-08' : '';
    state.goods={inventory:[{projectId:'g1',remainingUnits:7,totalProduced:10}],salesLogs:[]};
    for (let week=1;week<=180;week++) {
      state.meta.tick=week;
      draft.state.meta.tick=week-1;
      state.goods.salesLogs=[{tick:week-1,projectId:'g1'}];
      member.history={stageLives:[{tick:week-1,impact:{moraleChange:2}}]};
      const result={};
      recordWeeklyEpisode(draft,state,result,{memberId:member.id,focus:'technical'});
      for (const scene of result.weeklyEpisode.scenes) {
        const original=catalog.get(scene.key);
        if (!original) continue;
        seen.add(scene.key);
        assert.deepEqual(scene.lines.map(line=>line.text),original.dialogue);
        const [lead,partner]=scene.lines;
        assert.notEqual(lead.id,partner.id);
        if (original.when) assert.equal(lead.id,member.id,scene.key);
        for (const [i,line] of scene.lines.entries()) assert.equal(line.id,i%2 ? partner.id : lead.id);
        assert.equal(scene.prop,original.prop);
        assert.ok(existsSync(new URL('../assets/scene-illustrations/flat/'+scene.background+'.png',import.meta.url)));
        if (scene.prop) assert.ok(existsSync(new URL('../assets/theater-props/sprites/'+scene.prop+'.png',import.meta.url)));
      }
    }
  }
  assert.deepEqual([...catalog.keys()].filter(key=>!seen.has(key)),[]);
});
