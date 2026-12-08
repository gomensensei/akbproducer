// Play a complete casual career using weekly planner actions and save the real
// penultimate week for interactive ending checks. No writes to player saves.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { registerHooks } from 'node:module';
import { createAppRuntime } from '../app.js';

// Batch mode follows the selected preview and its normal settlement. The
// independent browser run still evaluates every available alternative.
if (process.argv.includes('--selected-preview')) {
  registerHooks({load(url,context,next) {
    const loaded=next(url,context);
    if (!url.endsWith('/engine/fullWeekFacade.js')) return loaded;
    const source=Buffer.from(loaded.source).toString();
    const start=source.indexOf('    for (const activity of new Set([plan.activity');
    const end=source.indexOf('    return rows;',start);
    assert.ok(start>=0 && end>start && source.includes('coachComparison: compareCoaches(draft)'));
    return {...loaded,source:(source.slice(0,start)+'    compare(plan.activity, plan.support, plan.facilityKey);\n'+source.slice(end))
      .replace('coachComparison: compareCoaches(draft)','coachComparison: []')};
  }});
}
const {createFullWeekFacade}=await import('../engine/fullWeekFacade.js');

const seed = 20261204;
const canonicalMembers = JSON.parse(readFileSync(new URL('../data/canonicalMembers.json', import.meta.url)));
const runtime = await createAppRuntime({stateOptions:{canonicalMembers, difficulty:'casual', seed}});
const facade = createFullWeekFacade(runtime);
await facade.setupProducer({name:'月野', playstyle:'talent'});
const initial = facade.getBriefing();
const junior = initial.mcDebut.trainees[0];
const mentor = initial.mcDebut.mentors[0];
const pair = [junior.id, mentor.id];
const output = new URL('../output/career-retrospective/', import.meta.url);
mkdirSync(output, {recursive:true});
const checkpoint = new URL('trainee-week155.json.gz',output);
const played = {seed, producer:'月野', playstyle:'talent', junior, mentor, weeks:[]};

function signaturePlan(brief, includeMentor) {
  const names = includeMentor ? pair : [junior.id];
  const slot = brief.weekProgram.find(show=>show.date!==brief.weekDates.at(-1) && names.every(id=>!brief.liveUnavailable[show.date].includes(id)) &&
    brief.focusMembers.filter(m=>!brief.liveUnavailable[show.date].includes(m.id)).length>=8);
  if (!slot) return {};
  const others = brief.focusMembers.filter(m=>!names.includes(m.id) && !brief.liveUnavailable[slot.date].includes(m.id));
  return {liveDate:slot.date, liveCast:[...names,...others.slice(0,8-names.length).map(m=>m.id)],liveSize:8,
    setlist:['幕が上がる朝','MC：'+junior.name,'今日の声','安可','明日の約束'].join('\n')};
}

for (let week=1; week<=156; week++) {
  const brief = facade.getBriefing();
  assert.equal(brief.week,week);
  const other = brief.focusMembers.find(m=>!pair.includes(m.id));
  const trainee = brief.focusMembers.find(m=>m.id===junior.id);
  const focus = week>=11 && trainee && (trainee.energy>=40 || week%4===0) ? junior : other;
  const plan = {memberId:focus.id,activity:week%4===0?'normal':'light',support:'routine',focus:'social'};
  if (week===1) plan.mcDebut={action:'start',trainee:junior.id,mentor:mentor.id,week:4};
  if (week===2) Object.assign(plan,{memberId:junior.id,mcDebut:{action:'practice'}});
  if (week===3) plan.mcDebut={action:'mentor',date:brief.liveDates.find(day=>pair.every(id=>!brief.liveUnavailable[day].includes(id)))};
  if (week===4) plan.mcDebut={action:'move',week:8};
  if (week===6) Object.assign(plan,{memberId:junior.id,mcDebut:{action:'practice'}});
  if (week===9) Object.assign(plan,signaturePlan(brief,true));
  if (week===12) Object.assign(plan,{senior:'farewell',mentorId:mentor.id,juniorId:junior.id});
  if ([53,105,145].includes(week) && trainee) Object.assign(plan,signaturePlan(brief,false));
  if (week>12 && week<156 && focus.id===junior.id) {
    plan.support='full-rest';
    if (brief.burnoutMembers.some(m=>m.id===junior.id)) plan.careId=junior.id;
  }
  if (week===18 && brief.singleMembers.some(m=>m.id===junior.id)) {
    plan.singleTitle='幕が上がる朝';
    plan.singleCenter=junior.id;
    plan.singleCast=[junior.id,...brief.singleMembers.filter(m=>m.id!==junior.id).slice(0,7).map(m=>m.id)];
  }
  let preview=facade.previewPlan(plan);
  if (!preview.valid && plan.support==='full-rest' && preview.errors.some(error=>error.includes('休息時段'))) {
    plan.support='routine';
    preview=facade.previewPlan(plan);
  }
  if (!preview.valid && week>9 && plan.liveDate) {
    for (const key of ['liveCast','liveDate','setlist','liveSize']) delete plan[key];
    preview=facade.previewPlan(plan);
  }
  assert.ok(preview.valid, 'W'+week+' '+preview.errors?.join(' '));
  const result=await facade.resolveWeek(plan);
  const state=runtime.getState();
  assert.equal(state.meta.tick,week);
  const row = {week, plan, juniorCa:Number(state.members.byId[junior.id].attributes.current_ability.toFixed(2))};
  if (result.mcDebut?.entries?.length) row.debut=result.mcDebut.entries;
  if (result.seniorScene) {
    const {title,eventId,speaker,line}=result.seniorScene;
    row.seniorScene={title,eventId,speaker,line};
  }
  if (plan.liveDate) {
    const show=state.schedules.calendar.find(e=>e.dateKey===plan.liveDate && e.metadata?.setlist===plan.setlist);
    assert.ok(show?.liveSettlement);
    row.performance={id:show.id,title:show.title,date:show.dateKey,status:show.liveSettlement.status,cast:show.memberIds};
    if (week===9) assert.ok(row.performance.cast.includes(junior.id));
  }
  played.weeks.push(row);
  if (week===12 || (week%13===0 || week>=143) && week<156) {
    writeFileSync(new URL('trainee-career.json',output),JSON.stringify(played,null,2));
  }
  if (week===8) assert.equal(state.records.mcDebuts[0].status,'completed',JSON.stringify(state.records.mcDebuts[0]));
  if (week===12) assert.equal(state.records.hallOfFame.find(e=>e.memberId===mentor.id)?.farewell?.successorId,junior.id);
  if (week===155) writeFileSync(checkpoint,gzipSync(JSON.stringify({state,result}),{level:3}));
  if (week===156) {
    assert.equal(state.meta.difficulty,'casual');
    assert.equal(state.flags.runState.locked,true);
    played.ending=state.flags.runState;
    played.debutHistory=state.records.mcDebuts[0];
    played.farewell=state.records.hallOfFame.find(e=>e.memberId===mentor.id)?.farewell;
    played.release=state.records.singleHistory.find(e=>e.title==='幕が上がる朝');
    assert.equal(played.release?.centerId,junior.id);
    if (facade.getCareerReview) played.review=facade.getCareerReview();
    writeFileSync(new URL('trainee-career.json',output),JSON.stringify(played,null,2));
  }
  if (week%13===0 || week===8) console.log('Trainee career', week, state.meta.date, row.juniorCa);
}
