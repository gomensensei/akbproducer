import assert from 'node:assert/strict';
import test from 'node:test';
import {evaluateHardcoreState, runHardcoreAdjudicator} from '../engine/hardcoreEngine.js';
import {getDomeProgress, getDomeReviews, recordDomeReview} from '../engine/domeProgress.js';

function state(tick = 52) {
  const ids = Array.from({length:16}, (_, i) => String(i + 1));
  const byId = Object.fromEntries(ids.map(id => [id, {id, profile:{name_ja:'成員'+id}, attributes:{
    potential_ability:20, current_ability:16, dance:15, vocal:15, stage_presence:15,
  }}]));
  return {
    meta:{tick, difficulty:'hardcore'}, global:{funds:50000000, fanTrust:80.01, boardTrust:40},
    fanbase:{segments:{veteran:{size:50000}, kamiOshi:{size:1}}}, members:{byId},
    records:{singleHistory:[{id:'released',title:'已推出',senbatsuIds:ids,centerId:'1'}]},
    singles:{queuedProjects:[{title:'下張企劃',lineup:{senbatsuIds:ids.slice(0,8)}}]},
  };
}

test('the five dome conditions use their stated boundaries and every stage skill matters', () => {
  const s = state();
  assert.equal(evaluateHardcoreState(s).verdict, 'win');
  for (const member of Object.values(s.members.byId)) {
    Object.assign(member.attributes, {dance:20, vocal:14.99, stage_presence:20});
  }
  let e = evaluateHardcoreState(s);
  assert.equal(e.verdict, 'loss');
  assert.equal(e.endingKey, 'week_52_failure');
  assert.deepEqual(e.checks, {funds:true, fanTrust:true, coreFans:true, squadPower:true, stageSkills:false});
  assert.equal(e.stageSkills.lowestAverage, 14.99);
  delete s.members.byId['1'].attributes.vocal;
  s.global.fanTrust = 80;
  s.fanbase.segments.kamiOshi.size = 0;
  e = evaluateHardcoreState(s);
  assert.equal(e.stageSkills.lowestAverage, null);
  assert.deepEqual(e.stageSkills.components.map(c => c.value), [20,null,20]);
  assert.equal(e.checks.fanTrust, false);
  assert.equal(e.checks.coreFans, false);
  s.global.fanTrust = 80.002;
  const trust = getDomeProgress(s).metrics.find(m => m.key === 'fanTrust');
  assert.equal(trust.met, true);
  assert.equal(trust.value, 80.002);
});

test('confirmed monthly records preserve the actual lineup and earlier values across reload', () => {
  const initial = state(0);
  const s = structuredClone(initial);
  for (let week = 1; week <= 8; week++) {
    const before = structuredClone(s);
    s.meta.tick = week;
    s.global.funds -= 50;
    if (week === 8) s.singles.currentProject = {title:'錄音中',lineup:{senbatsuIds:['3','2'],centerId:'2'}};
    runHardcoreAdjudicator(s);
    const review = recordDomeReview(before,s);
    if (week % 4) assert.equal(review, null);
    else {
      assert.equal(review.previous.week,week - 4);
      assert.deepEqual(recordDomeReview(before,s),review);
    }
  }
  const reviews = getDomeReviews(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(reviews.map(r => r.week),[4,8]);
  assert.equal(reviews[0].lineup.title,'已推出');
  assert.equal(reviews[0].lineup.checkedCount,16);
  assert.equal(reviews[0].previous.metrics[0].value,50000000);
  assert.equal(reviews[1].lineup.title,'錄音中');
  assert.deepEqual(reviews[1].lineup.members.map(m => m.name),['成員3','成員2']);
  assert.equal(reviews[1].metrics.find(m => m.key === 'squadPower').value,null);
  assert.equal(reviews[1].metrics.find(m => m.key === 'stageSkills').value,null);
  assert.equal(reviews[1].previous.lineup.checkedCount,16);
  assert.equal(reviews[1].previous.metrics[0].value,49999800);
});

test('concluded older careers keep their four-condition verdict and casual weeks do not receive a dome review',()=>{
  const s = state();
  runHardcoreAdjudicator(s);
  s.flags = {runState:{locked:true}};
  delete s.records.hardcore.latestEvaluation.checks.stageSkills;
  delete s.records.hardcore.latestEvaluation.stageSkills;
  s.members.byId['1'].attributes.vocal = 0;
  assert.equal(getDomeProgress(s).verdict,'win');
  assert.equal(getDomeProgress(s).metrics.length,4);
  assert.deepEqual(getDomeReviews(s),[]);
  const before = state(3);
  before.meta.difficulty = 'casual';
  const after = structuredClone(before);
  after.meta.tick++;
  assert.equal(recordDomeReview(before,after),null);
  assert.equal(getDomeProgress(after),null);
});

test('a post-adjudication member change cannot alter the recorded lineup or monthly stage review',()=>{
  const before = state(7);
  const s = state(8);
  runHardcoreAdjudicator(s);
  s.members.byId['1'].attributes.dance--;
  s.members.byId['1'].attributes.current_ability--;
  s.members.byId['1'].profile.name_ja = '另一個名字';
  s.records.singleHistory[0].title = '之後的單曲';
  const review = recordDomeReview(before,s);
  assert.equal(review.lineup.title,'已推出');
  assert.deepEqual(review.lineup.members[0],{id:'1',name:'成員1',ability:16,skills:{dance:15,vocal:15,stage_presence:15}});
  assert.equal(review.metrics.find(m=>m.key==='stageSkills').components[0].value,15);
  const saved = s.records.hardcore.latestEvaluation;
  saved.lineup.members[0].skills.dance = 12;
  assert.equal(getDomeReviews(s)[0].lineup.members[0].skills.dance,15);
});
