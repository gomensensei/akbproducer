import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createAppRuntime } from '../app.js';
import { createFullWeekFacade } from '../engine/fullWeekFacade.js';
import { lastSlotBrief, normalizeLastSlot, prepareLastSlot, recordLastSlotSources, settleLastSlot } from '../engine/lastSlot.js';

function member(id, generationSort) {
  return {id, profile:{name_ja:id, generationSort, status:'active'}, history:{singles:[]}, status:{}};
}
const cast = ['a','b','c','d','v'];
const roster = [...cast.map(id => member(id,15)),member('j',20),member('r',19)];
function fresh() {
  return {meta:{tick:2,date:'2026-07-14'}, flags:{}, singles:{queuedProjects:[]},
    members:{allIds:roster.map(m => m.id),byId:Object.fromEntries(structuredClone(roster).map(m => [m.id,m]))},
    schedules:{calendar:[]}, records:{singleHistory:[]}};
}
function prior(state) {
  const show = {id:'v2_full_week_live_test',dateKey:'2026-07-08',title:'劇場公演',
    requestedMemberIds:['j','v'],availableMemberIds:['j','r'],liveSettlement:{status:'held'}};
  state.schedules.calendar.push(show);
  return show;
}
function open(state, action='trial') {
  const plan = {singleTitle:'試位單曲',singleCast:cast,singleCenter:'a',
    lastSlot:normalizeLastSlot({action,juniorId:'j',incumbentId:'v'})};
  const decision = prepareLastSlot(state,plan,false);
  const result = {};
  settleLastSlot(state,plan,decision,null,result);
  return result;
}
function aftershow(state, replaced=false, available=null, status='held') {
  state.meta.tick++;
  const story = state.records.lastSlotStory;
  const requestedId = replaced || story.nomination === 'keep' ? 'v' : 'j';
  const requestedMemberIds = [...cast.slice(0,-1),requestedId];
  const booking = {eventId:'show',date:story.show.date,title:'公演',slot:5,requestedId};
  state.schedules.calendar.push({id:'show',requestedMemberIds,availableMemberIds:available ?? requestedMemberIds,liveSettlement:{status}});
  const result = {};
  settleLastSlot(state,{}, {step:'aftershow',replacement:replaced},booking,result);
  return result.lastSlot.story;
}

test('only a named junior who actually performed and has never been selected is offered; old checkpoints can recover that evidence', () => {
  const state = fresh();
  const show = prior(state);
  assert.deepEqual(lastSlotBrief(state).juniors.map(m=>m.id),['j']);
  recordLastSlotSources(state,new Map([[show.id,{liveCast:['j','v']}]]));
  state.schedules.calendar = [];
  assert.equal(lastSlotBrief(state).juniors[0].source.eventId,show.id);
  state.records.singleHistory.push({senbatsuIds:['j']});
  assert.equal(lastSlotBrief(state).juniors.length,0);
  state.records.singleHistory = [];
  state.members.byId.j.history.singles.push({role:'center'});
  assert.equal(lastSlotBrief(state).juniors.length,0);
});

test('one blocking sheet distinguishes keeping, performing, explicitly replacing, unassigned performers and a cancelled show', () => {
  for (const [nomination,replaced,actual,status,outcome,who] of [
    ['keep',false,null,'held','kept','v'], ['trial',false,null,'held','performed','j'],
    ['trial',true,null,'partial','replaced','v'], ['trial',false,['a','b','c','d','r'],'held','missed',null],
    ['trial',false,[],'cancelled','cancelled',null],
  ]) {
    const state = fresh(); prior(state);
    const opening = open(state,nomination);
    const story = aftershow(state,replaced,actual,status);
    assert.equal(story.outcome,outcome);
    assert.equal(story.show.performerId,who);
    assert.equal(story.show.requestedId,nomination === 'keep' || replaced ? 'v' : 'j');
    assert.equal(opening.lastSlot.story.status,'booked');
    assert.equal(story.status,'selection');
  }
});

test('actual release credits and a show trial are independent, and a different release cannot close this story', () => {
  const state = fresh(); prior(state); open(state); aftershow(state);
  const choice = {lastSlot:normalizeLastSlot({action:'select-incumbent'}), singleCast:[]};
  const decision = prepareLastSlot(state,choice,false);
  assert.deepEqual(decision.cast,cast);
  state.meta.tick++;
  settleLastSlot(state,choice,decision,null,{});
  const story = state.records.lastSlotStory;
  state.records.singleHistory.push({id:'other',settledAtTick:3,senbatsuIds:['j']});
  settleLastSlot(state,{},null,null,{});
  assert.equal(story.status,'producing');
  state.meta.tick++;
  state.records.singleHistory.push({id:story.projectId,title:story.singleTitle,settledAtTick:4,senbatsuIds:cast});
  const result = {};
  settleLastSlot(state,{},null,null,result);
  assert.equal(result.lastSlot.scene,'release');
  assert.equal(story.release.week,5);
  assert.equal(story.outcome,'performed');
  assert.ok(story.release.senbatsuIds.includes('v'));
  assert.ok(!story.release.senbatsuIds.includes('j'));
  const next = {};
  settleLastSlot(state,{},null,null,next);
  assert.deepEqual(next,{});
});

test('the full-week path holds a named draft, restores the booked date, and binds the choice to its real settled show', async () => {
  const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
  const runtime = await createAppRuntime({stateOptions:{canonicalMembers,difficulty:'hardcore',seed:919}});
  let facade = createFullWeekFacade(runtime);
  await facade.setupProducer({name:'選拔',playstyle:'stage'});
  const brief = facade.getBriefing();
  const junior = brief.mcDebut.trainees[0], incumbent = brief.mcDebut.mentors[0];
  const focus = brief.focusMembers.find(m => ![junior.id,incumbent.id].includes(m.id));
  async function play(extra) {
    const plan = {memberId:focus.id,activity:'light',support:'routine',...extra};
    const preview = facade.previewPlan(plan);
    assert.ok(preview.valid,preview.errors?.join(' '));
    const result = await facade.resolveWeek(plan);
    assert.deepEqual(result.lastSlot,preview.lastSlot);
    return result;
  }
  await play({senior:'mentor',mentorId:incumbent.id,juniorId:junior.id});
  const eligible = facade.getBriefing();
  assert.equal(eligible.lastSlot.juniors.find(m => m.id === junior.id)?.source.role,'mentor');
  const draftCast = [...eligible.singleMembers.filter(m => ![junior.id,incumbent.id].includes(m.id)).slice(0,6).map(m=>m.id),incumbent.id];
  const opening = await play({singleTitle:'側台',singleCast:draftCast,
    lastSlot:{action:'trial',juniorId:junior.id,incumbentId:incumbent.id}});
  assert.equal(facade.getBusinessSingle(),undefined);
  runtime.setState(JSON.parse(JSON.stringify(runtime.getState())),true);
  facade = createFullWeekFacade(runtime);
  assert.deepEqual(facade.getLastSlotStory(),opening.lastSlot.story);
  const after = await play({lastSlot:{action:'replace'}});
  const {show,outcome} = after.lastSlot.story;
  const actual = runtime.getState().schedules.calendar.find(entry => entry.id === show.eventId);
  assert.deepEqual(show.actualIds,actual.availableMemberIds);
  assert.equal(show.date,opening.lastSlot.story.show.date);
  assert.equal(show.requestedIds[show.slot-1],incumbent.id);
  assert.equal(outcome,'replaced');
  assert.equal(show.performerId,incumbent.id);
  assert.ok(!show.actualIds.includes(junior.id));
  const signing = await play({lastSlot:{action:'select-junior'}});
  assert.equal(signing.lastSlot.story.selectedId,junior.id);
  assert.ok(facade.getBusinessSingle().roster.some(member => member.id === junior.id));
});
