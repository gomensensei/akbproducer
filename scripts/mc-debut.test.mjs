import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createAppRuntime } from '../app.js';
import { createFullWeekFacade } from '../engine/fullWeekFacade.js';
import { debutBrief } from '../engine/mcDebut.js';

const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
async function career(save) {
  const runtime = await createAppRuntime({stateOptions:{canonicalMembers, difficulty:'casual', seed:20261204}});
  let facade = createFullWeekFacade(runtime,{save});
  await facade.setupProducer({name:'首演',playstyle:'stage'});
  const {trainees,mentors} = facade.getBriefing().mcDebut;
  function plan(mcDebut, fields = {}) {
    const focus = facade.getBriefing().focusMembers.find(m => ![trainees[0].id,mentors[0].id].includes(m.id));
    return {memberId:focus.id,activity:'light',support:'routine',mcDebut,...fields};
  }
  async function play(choice, fields) {
    const selected = plan(choice, fields);
    const preview = facade.previewPlan(selected);
    assert.ok(preview.valid,preview.errors?.join(' '));
    const result = await facade.resolveWeek(selected);
    assert.deepEqual(result.mcDebut,preview.mcForecast);
    return result;
  }
  return {runtime, get facade() {return facade;}, trainees, mentors, plan, play,
    start: {action:'start',trainee:trainees[0].id,mentor:mentors[0].id,week:8},
    restore() {
      runtime.setState(JSON.parse(JSON.stringify(runtime.getState())),true);
      facade = createFullWeekFacade(runtime,{save});
    }};
}

test('the named trainee debuts at the promised show, with her rehearsal retained after a reload and failed save', async () => {
  let fail = false;
  const c = await career({async write() {if (fail) throw Error('checkpoint unavailable');}});
  const {trainees:[trainee],mentors:[mentor]} = c;
  const first = c.plan(c.start);
  assert.ok(c.facade.previewPlan(first).valid);
  assert.equal(c.runtime.getState().records.mcDebuts,undefined);
  await assert.rejects(c.facade.resolveWeek({...first,mcDebut:{...c.start,week:4}}),/預覽/);
  fail = true;
  await assert.rejects(c.facade.resolveWeek(first),/checkpoint/);
  assert.equal(c.runtime.getState().records.mcDebuts,undefined);
  fail = false;
  await c.facade.resolveWeek(first);
  c.restore();
  await c.play({action:'practice'}, {memberId:trainee.id,focus:'social'});
  const b = c.facade.getBriefing();
  const date = b.liveDates.find(day => ![trainee.id,mentor.id].some(id => b.liveUnavailable[day].includes(id)));
  await c.play({action:'mentor',date});
  assert.equal(c.facade.getBriefing().mcDebut.lesson.date,date);
  for (let week=4;week<=7;week++) await c.play(undefined,{memberId:trainee.id,support:'full-rest'});
  const result = await c.play();
  const s = c.runtime.getState();
  const g = s.records.mcDebuts[0];
  assert.equal(g.status,'completed');
  assert.equal(g.practiceWeek,2);
  const performance = s.schedules.calendar.find(e => e.id === result.seniorScene.eventId);
  assert.equal(performance.metadata.voiceMcId,trainee.id);
  assert.ok(performance.availableMemberIds.includes(trainee.id));
  assert.ok(g.events.some(e => e.week === 8 && e.eventId === performance.id));
  c.restore();
  assert.ok(!c.facade.getBriefing().mcDebut.trainees.some(m => m.id === trainee.id));
  assert.equal(c.runtime.getState().records.mcDebuts.length,1);
});

test('a replacement and a postponed premiere keep the original deadline and archive an unfinished run', async () => {
  const c = await career();
  await c.play({...c.start,week:4});
  await c.play({action:'practice'},{memberId:c.trainees[0].id,focus:'social'});
  await c.play({action:'switch',trainee:c.trainees[1].id,mentor:c.mentors[0].id});
  assert.equal(c.runtime.getState().records.mcDebuts[0].practiceWeek,undefined);
  const tooLate = c.facade.previewPlan(c.plan({action:'move',week:13}));
  assert.ok(!tooLate.valid);
  await c.play({action:'move',week:8});
  for (let week=5;week<=12;week++) await c.play(week===8 ? {action:'pause'} : undefined);
  c.restore();
  const [record] = c.runtime.getState().records.mcDebuts;
  assert.equal(record.status,'closed');
  assert.equal(record.deadline,12);
  assert.equal(record.events.at(-1).week,12);
  assert.match(record.events.at(-1).text,/未趕及首演/);
  assert.ok(record.events.some(e => e.text.includes(c.trainees[0].name)));
  assert.ok(record.events.some(e => e.text.includes(c.trainees[1].name)));
  assert.ok(debutBrief(c.runtime.getState()).trainees.some(m => m.id === c.trainees[1].id));
});

test('a clashing offer identifies the date and an alternate show can be booked without changing the custom cast', async () => {
  const c = await career();
  await c.play(c.start);
  const b = c.facade.getBriefing();
  const date = b.liveDates[0];
  const trainee = c.trainees[0];
  c.runtime.getState().records.workOffers = [{id:'ad',title:'電台錄音',dateKey:date,memberIds:[trainee.id],metadata:{}}];
  const conflict = c.plan({action:'mentor',date},{offerChoices:{ad:'accepted'}});
  assert.match(c.facade.previewPlan(conflict).errors[0],/電台錄音.*撞期/);
  const custom = c.plan({action:'mentor',date},{liveDate:date,liveSize:8,liveCast:b.focusMembers.filter(m=>m.id!==trainee.id).slice(0,8).map(m=>m.id)});
  assert.match(c.facade.previewPlan(custom).errors[0],/自選陣容/);
  const other = b.liveDates[2];
  assert.ok(c.facade.previewPlan(c.plan({action:'mentor',date:other})).valid);
  assert.equal(c.runtime.getState().meta.tick,1);
});

test('a missed performance records the actual absence and keeps the next rehearsal available', async () => {
  const c = await career();
  await c.play(c.start);
  const trainee = c.trainees[0];
  c.runtime.getState().members.byId[trainee.id].status.injuryDays = 21;
  const report = await c.play({action:'mentor'});
  assert.equal(report.mcDebut.status,'active');
  assert.match(report.mcDebut.entries[0].text,/受傷|取消/);
  assert.equal(c.facade.getBriefing().mcDebut.lesson,undefined);
  assert.ok(!c.facade.previewPlan(c.plan({action:'soloMC'})).valid);
  c.runtime.getState().members.byId[trainee.id].status.injuryDays = 0;
  const brief = c.facade.getBriefing();
  const mentor = c.mentors[0];
  const day = brief.liveDates.find(d => !brief.liveUnavailable[d].some(id => [mentor.id,trainee.id].includes(id)));
  const others = brief.focusMembers.filter(m => !brief.liveUnavailable[day].includes(m.id) &&
    ![mentor.id,trainee.id].includes(m.id)).slice(0,6).map(m=>m.id);
  const cast = [...others,mentor.id,trainee.id];
  const retry = await c.play({action:'mentor',date:day},{liveDate:day,liveCast:cast,liveSize:8});
  assert.equal(retry.seniorScene.title,'同後輩練接咪');
  const entry = c.runtime.getState().schedules.calendar.find(e=>e.id===retry.seniorScene.eventId);
  assert.deepEqual(entry.requestedMemberIds,cast);
});
