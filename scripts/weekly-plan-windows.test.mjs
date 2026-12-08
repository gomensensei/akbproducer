import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createAppRuntime } from '../app.js';
import { createFullWeekFacade } from '../engine/fullWeekFacade.js';

const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json',import.meta.url)));
test('month opening, 26 completed weeks and graduation threshold govern the weekly choices', async () => {
  const runtime = await createAppRuntime({stateOptions:{canonicalMembers}});
  const facade = createFullWeekFacade(runtime);
  await facade.setupProducer({name:'測試',playstyle:'stage'});
  const state = runtime.getState();
  const [below,atThreshold] = state.members.allIds;
  state.members.byId[below].status.graduationRisk = 49;
  state.members.byId[atThreshold].status.graduationRisk = 50;
  let brief = facade.getBriefing();
  assert.ok(brief.facilities.length);
  assert.ok(!brief.graduationRisks.some(row => row.id === below));
  assert.ok(brief.graduationRisks.some(row => row.id === atThreshold));
  const dates = [
    [25,'2026-12-22',false,false], [26,'2026-12-29',true,true], [27,'2027-01-05',false,true],
  ];
  for (const [week,date,facility,recruit] of dates) {
    state.meta.date = date;
    state.meta.tick = week;
    brief = facade.getBriefing();
    assert.equal(Boolean(brief.facilities.length),facility);
    assert.equal(brief.recruitOpen,recruit);
    assert.ok(!brief.followupGroups.find(group => group.key === 'career').members.some(row => row.riskScore < 70));
  }
});
