import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createAppRuntime } from '../app.js';
import { ACHIEVEMENT_DEFINITIONS, reconcileAchievementTiming } from '../engine/achievementEngine.js';
import { createFullWeekFacade } from '../engine/fullWeekFacade.js';

const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json', import.meta.url)));

async function career(save) {
  const runtime = await createAppRuntime({ stateOptions: { canonicalMembers, difficulty: 'casual', seed: 20261201 } });
  const facade = createFullWeekFacade(runtime, { save });
  await facade.setupProducer({ name: '測試', playstyle: 'stage' });
  return { runtime, facade };
}

function plan(facade, extras = {}) {
  return { memberId: facade.getBriefing().focusMembers[0].id, activity: 'light', support: 'routine', ...extras };
}

function preview(facade, selected) {
  const forecast = facade.previewPlan(selected);
  assert.equal(forecast.valid, true, forecast.errors?.join('、'));
}

test('settled week, log, journal and saved result agree through week five', async () => {
  const { runtime, facade } = await career();
  for (let week = 1; week <= 5; week++) {
    const selected = plan(facade, week === 1 ? { content: 'YouTube' } : {});
    const before = structuredClone(runtime.getState().records.achievements);
    preview(facade, selected);
    assert.deepEqual(runtime.getState().records.achievements, before);
    const result = await facade.resolveWeek(selected);
    const { achievements, tickLogs } = runtime.getState().records;
    const unlocked = runtime.lastTickContext.newAchievements;
    const ids = unlocked.map(entry => entry.id);
    assert.ok(unlocked.every(entry => entry.unlockedAtTick === week));
    const stats = tickLogs.at(-1).phaseReports.find(row => row.phase === 'postTick').stats;
    assert.equal(stats.achievementsUnlocked, ids.length);
    assert.equal(stats.achievementTotalUnlocked, achievements.unlocked.length);
    const group = achievements.weeks.find(entry => entry.week === week);
    assert.equal(result.achievementWeek, group?.week);
    assert.deepEqual(group?.ids ?? [], ids);
    assert.equal(new Set(achievements.weeks.flatMap(entry => entry.ids)).size, achievements.unlocked.length);
    if (week === 1) {
      for (const id of ['first-week', 'first-job', 'first-profit-week']) assert.ok(ids.includes(id), id);
      assert.equal(group.highlight.id, 'first-job');
      assert.match(group.highlight.reason, /YouTube/);
    }
    assert.equal(ids.includes('first-month'), week === 4);
  }
});

test('the same opening highlights rest or a producer-booked performance according to the plan', async () => {
  for (const action of ['rest', 'live']) {
    const { runtime, facade } = await career();
    const brief = facade.getBriefing();
    const selected = plan(facade, { support: 'rest' });
    if (action === 'live') {
      selected.liveDate = brief.liveDates.find(day => brief.focusMembers.filter(m => !brief.liveUnavailable[day].includes(m.id)).length >= 16);
      selected.liveCast = brief.focusMembers.filter(m => !brief.liveUnavailable[selected.liveDate].includes(m.id)).slice(0, 16).map(m => m.id);
    }
    preview(facade, selected);
    await facade.resolveWeek(selected);
    const { highlight, ids } = runtime.getState().records.achievements.weeks[0];
    assert.ok(ids.includes('first-theater'));
    if (action === 'rest') assert.equal(highlight.id, 'clean-week');
    else {
      assert.ok(['packed-house', 'first-theater', 'breakout-stage', 'legendary-stage', 'understudy-miracle', 'viral-mc'].includes(highlight.id), highlight.id);
      assert.match(highlight.reason, /劇場公演/);
    }
  }
});

test('old checkpoint silently catches up once and keeps the old awards out of the next report', async () => {
  const { runtime, facade } = await career();
  const first = plan(facade);
  preview(facade, first);
  await facade.resolveWeek(first);
  const state = structuredClone(runtime.getState());
  const old = state.records.achievements;
  delete old.weeks;
  delete old.settlementVersion;
  old.unlocked = old.unlocked.filter(row => row.id !== 'first-week');
  old.notifications = old.notifications.filter(row => row.id !== 'first-week');
  const original = structuredClone(old.unlocked);
  const notifications = structuredClone(old.notifications);
  reconcileAchievementTiming(state);
  reconcileAchievementTiming(state);
  assert.deepEqual(old.unlocked.filter(row => row.id !== 'first-week'), original);
  assert.equal(old.unlocked.filter(row => row.id === 'first-week').length, 1);
  assert.equal(old.unlocked.find(row => row.id === 'first-week').unlockedAt, state.records.tickLogs.at(-1).createdAt);
  assert.deepEqual(old.notifications, notifications);
  runtime.setState(state, true);
  const next = plan(facade);
  preview(facade, next);
  await facade.resolveWeek(next);
  assert.ok(runtime.getState().records.achievements.weeks.every(week => !week.ids.includes('first-week')));
});

test('failed checkpoint can be retried once, and a week with no unlock has no highlight', async () => {
  let fail = false;
  const { runtime, facade } = await career({ async write() { if (fail) throw Error('checkpoint failed'); } });
  const selected = plan(facade);
  preview(facade, selected);
  const before = structuredClone(runtime.getState().records.achievements);
  fail = true;
  await assert.rejects(facade.resolveWeek(selected), /checkpoint failed/);
  assert.equal(runtime.getState().meta.tick, 0);
  assert.deepEqual(runtime.getState().records.achievements, before);
  fail = false;
  await facade.resolveWeek(selected);
  assert.equal(runtime.getState().records.achievements.weeks.length, 1);
  await assert.rejects(facade.resolveWeek(selected));
  const complete = structuredClone(runtime.getState());
  complete.records.achievements.unlocked = ACHIEVEMENT_DEFINITIONS.map(({ id, title }) => ({ id, title }));
  runtime.setState(complete, true);
  const next = plan(facade);
  preview(facade, next);
  assert.equal((await facade.resolveWeek(next)).achievementWeek, undefined);
  assert.deepEqual(runtime.lastTickContext.newAchievements, []);
  assert.equal(runtime.getState().records.achievements.weeks.length, 1);
});
