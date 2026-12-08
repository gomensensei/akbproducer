import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { createAppRuntime } from '../app.js';
import { createFullWeekFacade } from '../engine/fullWeekFacade.js';
import { settleLiveEntry } from '../engine/liveEngine.js';

const canonicalMembers = JSON.parse(fs.readFileSync(new URL('../data/canonicalMembers.json', import.meta.url)));
for (const size of [8, 16]) {
  test(`${size}-person theater preserves its format from preview through settlement`, async () => {
    const runtime = await createAppRuntime({stateOptions:{canonicalMembers, seed:919, difficulty:'casual'}});
    const facade = createFullWeekFacade(runtime);
    await facade.setupProducer({name:'QA', playstyle:'stage'});
    const brief = facade.getBriefing();
    const day = brief.liveDates.find(d => brief.focusMembers.filter(m => !brief.liveUnavailable[d].includes(m.id)).length >= size);
    const ids = brief.focusMembers.filter(m => !brief.liveUnavailable[day].includes(m.id)).slice(0,size).map(m => m.id);
    const plan = {memberId:ids[0], activity:'light', support:'routine',liveSize:size,liveCast:ids,liveDate:day};
    const preview = facade.previewPlan(plan);
    assert.equal(preview.valid,true,preview.errors?.join(', '));
    await facade.resolveWeek(plan);
    const show = runtime.getState().records.liveHistory.find(x => x.eventId.includes('full_week_live'));
    assert.equal(show.minimumCast,size-1);
    assert.equal(show.performerCount,size);
  });

  test(`${size}-person bill keeps the named cast, including when an old save names a reserve`, async () => {
    const runtime = await createAppRuntime({stateOptions:{canonicalMembers, seed:101}});
    const state = runtime.getState();
    const ids = state.members.allIds;
    const cast = ids.slice(0,size);
    const entry = {id:'qa', kind:'live', subtype:'theater', dateKey:'2028-01-01',
      memberIds:cast, castSize:size, metadata:{reserveId:ids[size]}};
    state.members.byId[cast[0]].status.injuryDays = 3;
    const reduced = settleLiveEntry(state,entry);
    assert.equal(reduced.summary.status,'partial');
    assert.deepEqual(reduced.participants.performerIds,cast.slice(1));
    state.members.byId[cast[1]].queues.pendingEvents.push({eventId:'rest',subtype:'recoveryblock',dateKey:entry.dateKey});
    const cancelled = settleLiveEntry(state,entry);
    assert.equal(cancelled.summary.status,'cancelled');
    assert.equal(cancelled.attendance.actualAttendance,0);
    assert.equal(cancelled.finance.revenueBooked,0);
    assert.deepEqual(cancelled.memberImpact.performers,[]);
  });
}
