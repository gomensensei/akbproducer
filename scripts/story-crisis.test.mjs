import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createAppRuntime } from '../app.js';
import { CRISIS_EVENT_CATALOG, acceptCrisisEntry, rejectCrisisEntry, runCrisisPhase } from '../engine/crisisEngine.js';

const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json', import.meta.url)));
const rng = { next: () => 0.5, pick: items => items[0], chance: () => false };
async function fixture() {
  const runtime = await createAppRuntime({ stateOptions: { canonicalMembers, seed: 919 } });
  const state = runtime.getState();
  state.schedules.upcomingLives = [];
  state.schedules.pendingJobs = [];
  return state;
}
function candidate(state, type) {
  return runCrisisPhase(state, { rng }).candidates.find(row => row.triggerType === type);
}

test('birthday needs the named member on a booking on that day', async () => {
  const state = await fixture();
  const [a, b] = state.members.allIds;
  state.members.byId[a].profile.birthDate = '2000-06-11';
  state.members.byId[b].profile.birthDate = '2000-06-14';
  const job = { dateKey: '2026-06-11', memberIds: [b] };
  state.schedules.pendingJobs.push(job);
  assert.equal(candidate(state, 'member_birthday_working'), undefined);
  job.memberIds = [a];
  assert.equal(candidate(state, 'member_birthday_working').primaryMemberId, a);
  job.dateKey = '2026-06-12';
  assert.equal(candidate(state, 'member_birthday_working'), undefined);
});

test('rehearsal follows one named bill, with no standby assigned from another show', async () => {
  const state = await fixture();
  const [a,b,c] = state.members.allIds;
  state.members.byId[a].status.injuryDays = 4;
  const bill = { subtype:'theater', title:'試演', dateKey:'2026-06-11', memberIds:[b,c] };
  state.schedules.upcomingLives.push(bill, { ...bill, dateKey:'2026-06-12', memberIds:[a] });
  assert.equal(candidate(state, 'live_understudy_needed'), undefined);
  bill.memberIds = [a,b];
  assert.deepEqual(candidate(state, 'live_understudy_needed').affectedMemberIds, [b]);
});

test('publicity and fan stories follow the people actually recorded for that work', async () => {
  const state = await fixture();
  const [a,b] = state.members.allIds;
  const tick = state.meta.tick;
  state.singles.currentProject = { phase:'promo', handshakeIntensity:95, lineup:{senbatsuIds:[a]} };
  assert.equal(candidate(state, 'senbatsu_drop_popular'), undefined);
  assert.equal(candidate(state, 'handshake_event'), undefined);
  assert.equal(candidate(state, 'fake_scandal'), undefined);
  state.records.singleHistory.push({ settledAtTick:tick, senbatsuIds:[b], handshakeOutcome:{lineupSize:1,intensity:90} });
  assert.equal(candidate(state, 'handshake_event').primaryMemberId, b);
  const letter = candidate(state, 'senbatsu_drop_popular');
  assert.ok(letter);
  assert.notEqual(letter.primaryMemberId, b);
  state.records.jobHistory.push({ subtype:'tv',status:'cancelled',tick,memberIds:[a] });
  assert.equal(candidate(state, 'fake_scandal'), undefined);
  state.records.jobHistory.push({ subtype:'tv',status:'completed',tick,memberIds:[b] });
  assert.equal(candidate(state, 'fake_scandal').primaryMemberId,b);
  state.meta.tick = tick + 5;
  for (const type of ['handshake_event','fake_scandal','senbatsu_drop_popular']) assert.equal(candidate(state,type),undefined);
});

test('all 20 inbox stories keep their own two replies and write each selected ending into history', async () => {
  assert.equal(new Set(CRISIS_EVENT_CATALOG.map(event => event.id)).size, 20);
  const original = await fixture();
  for (const event of CRISIS_EVENT_CATALOG) {
    assert.equal(event.options.length, 2, event.id);
    assert.notEqual(event.options[0].label, event.options[1].label);
    for (const [index, decide] of [acceptCrisisEntry, rejectCrisisEntry].entries()) {
      const state = structuredClone(original);
      const entry = { id:event.id, kind:'crisis', title:event.title, metadata:{crisis:{
        eventId:event.id, options:event.options, acceptOptionId:event.options[0].id,
        rejectOptionId:event.options[1].id, primaryMemberId:state.members.allIds[0],
        affectedMemberIds:[state.members.allIds[0]]
      }}};
      decide(state, entry, {rng});
      const result = state.records.crisisHistory.at(-1);
      assert.equal(result.optionLabel,event.options[index].label);
      assert.ok(event.options[index].outcomes.some(o => o.resultText === result.outcomeText),event.id);
    }
  }
});
