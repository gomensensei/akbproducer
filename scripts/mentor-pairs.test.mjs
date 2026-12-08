import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAppRuntime } from '../app.js';
import { createFullWeekFacade } from '../engine/fullWeekFacade.js';
import { careerLogs } from '../engine/seniorCareer.js';

test('two mentors share a junior without sharing lessons or successors', async () => {
  const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
  const r = await createAppRuntime({stateOptions:{canonicalMembers,difficulty:'casual',seed:20261201}});
  let f = createFullWeekFacade(r);
  await f.setupProducer({name:'接咪',playstyle:'stage'});
  const {seniors,juniors} = f.getBriefing().mentorOptions;
  const [a,b] = seniors;
  const [x,y] = juniors.filter(m=>r.getState().members.byId[m.id].profile.generation==='20期生');
  async function play(mentor, junior, action) {
    for(let attempt=0;attempt<10;attempt++) {
      const plan = {mentorId:mentor.id,juniorId:junior.id,senior:action,activity:'light',support:'routine',
        memberId:f.getBriefing().focusMembers.find(m=>![a.id,b.id,x.id,y.id].includes(m.id)).id};
      const preview = f.previewPlan(plan);
      assert.ok(preview.valid, preview.errors?.join('、'));
      await assert.rejects(f.resolveWeek({...plan,juniorId:junior.id===x.id?y.id:x.id}));
      const result = await f.resolveWeek(plan);
      r.setState(structuredClone(r.getState()),true);
      f=createFullWeekFacade(r);
      if (['同後輩練接咪','第一次自己撐場','獨立主持 MC','畢業公演'].includes(result.seniorScene.title)) return;
    }
    assert.fail('booked pair never appeared together');
  }
  await play(a,x,'mentor');
  const invalid = f.previewPlan({activity:'light',support:'routine',memberId:a.id,mentorId:b.id,juniorId:x.id,senior:'soloMC'});
  assert.equal(invalid.valid,false);
  await play(a,x,'mentor');
  await play(a,x,'soloMC');
  await play(a,x,'soloMC');
  await play(b,x,'mentor');
  await play(a,y,'mentor');
  const logs = careerLogs(r.getState().records);
  const lesson = (mentor,junior) => logs.find(l=>l.memberId===mentor.id).lessons.find(l=>l.juniorId===junior.id);
  const ax=lesson(a,x), bx=lesson(b,x);
  assert.notEqual(ax.eventId,bx.eventId);
  assert.ok(lesson(a,y));
  await play(b,x,'farewell');
  await play(a,x,'farewell'); // Explicitly choose the earlier pupil, not the last one taught.
  for (const [mentor, expected] of [[a,ax],[b,bx]]) {
    const hall=r.getState().records.hallOfFame.find(h=>h.memberId===mentor.id);
    assert.equal(hall.farewell.firstEventId,expected.eventId);
    const solo = logs.find(l=>l.memberId===mentor.id).lessons.find(l=>l.juniorId===x.id && l.role==='soloMC');
    assert.equal(hall.farewell.firstSoloEventId,solo?.eventId);
    assert.equal(hall.farewell.line.includes('第一次自己撐住成段 MC'),Boolean(solo));
    if (solo) assert.ok(hall.farewell.line.includes(solo.date));
    assert.equal(hall.farewell.successorId,x.id);
    assert.ok(hall.farewell.line.includes(expected.date));
    assert.ok(hall.farewell.line.includes(mentor.name));
    assert.ok(!hall.farewell.line.includes('正式成員身份'));
    assert.equal(careerLogs(r.getState().records).find(l=>l.memberId===mentor.id).scenes.at(-1).line,hall.farewell.line);
  }
});
