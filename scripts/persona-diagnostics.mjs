import assert from 'node:assert/strict';
import {createTickContext,runPhase,runWeeklyTick} from '../engine/tickEngine.js';
import {isEntryActive} from '../resolver/scheduleResolver.js';

export function traceRelease(handler, args, rows) {
  const [state, context] = args;
  const project = state.singles.currentProject;
  if (project?.phase !== 'release') return handler(...args);
  const expected = project.metrics.projectedSales;
  const wallet = state.global.fanWalletIndex;
  const priorBacklash = project.metrics.trustBacklash;
  const original = context.rng.next;
  let firstRoll;
  context.rng.next = function() {
    const roll = original.call(this);
    firstRoll ??= roll;
    return roll;
  };
  let result;
  try { result = handler(...args); } finally { context.rng.next = original; }
  const volatility = 0.9 + 0.24 * firstRoll;
  const backlashFactor = 1 - Math.max(0,Math.min(0.42,priorBacklash/220));
  const walletFactor = Number.isFinite(project.metrics.forecastWalletFactor) ? 1 : Math.max(0.55,Math.min(1.3,wallet/100));
  const actual = project.metrics.actualSales;
  assert.equal(Math.round(expected*volatility*backlashFactor*walletFactor*100)/100,actual);
  rows.push({id:project.id,week:state.meta.tick+1,expected,actual,forecastWalletFactor:project.metrics.forecastWalletFactor,wallet,walletFactor,priorBacklash,backlashFactor,
    finalBacklash:project.metrics.trustBacklash,firstRoll,volatility,withoutWallet:volatility*backlashFactor,
    bestRollRatio:1.14*walletFactor*backlashFactor});
  return result;
}

export function pickShowDate(state,runtime,eventId,oshi,day) {
  const preview=structuredClone(state);
  preview.schedules.calendar=preview.schedules.calendar.filter(e=>e.id!==eventId);
  const ctx=createTickContext(preview,runtime.createTickOptions({tickDays:7}));
  runPhase('preTick',preview,ctx);
  runPhase('schedule',preview,ctx);
  assert.deepEqual(ctx.errors,[]);
  // Nearest free day; retain the fixed day if tied or all seven days are booked.
  const booked = new Set(preview.schedules.calendar.filter(e=>isEntryActive(e) &&
    (e.memberIds.includes(oshi)||e.requestedMemberIds?.includes(oshi))).map(e=>e.dateKey));
  return [2,1,3,0,4,5,6].map(day).find(d=>!booked.has(d)) ?? day(2);
}

export function readShow(state,eventId,oshi) {
  const e=state.schedules.calendar.find(e=>e.id===eventId);
  const trace=state.records.liveHistory.find(row=>row.eventId===eventId);
  const settlement=e.liveSettlement;
  assert.ok(settlement && trace);
  assert.equal(trace.status,settlement.status);
  assert.equal(trace.performerCount,e.memberIds.length);
  assert.ok(settlement.status==='cancelled'||e.memberIds.length>=e.metadata.theaterSize);
  const requested=e.requestedMemberIds.includes(oshi);
  const appeared=e.memberIds.includes(oshi)&&settlement.status!=='cancelled';
  return {date:e.dateKey,size:e.metadata.theaterSize,cast:e.requestedMemberIds,actual:e.memberIds,requested,appeared,
    status:settlement.status,reasons:settlement.blockedReasonsByMember[oshi]??[],calls:settlement.emergencyCalls};
}

export function replayDate(state,runtime,eventId,oshi,date) {
  const fork=structuredClone(state);
  fork.schedules.calendar.find(e=>e.id===eventId).dateKey=date;
  const {context}=runWeeklyTick(fork,runtime.createTickOptions({tickDays:7,mutateOriginal:true}));
  assert.deepEqual(context.errors,[]);
  return readShow(fork,eventId,oshi);
}
