import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Read only after all three players have finished. Keep the answers separate
// from the later interpretation of what they meant.
const dir = new URL('../output/first-eight/',import.meta.url);
for (const seat of ['A','B','C']) {
  const run=JSON.parse(readFileSync(new URL('AI-'+seat+'.json',dir),'utf8'));
  assert.equal(run.seat,seat);
  assert.equal(run.mode,'dome');
  assert.equal(run.seed,919);
  assert.deepEqual(run.weeks.map(w=>w.week),[1,2,3,4,5,6,7,8]);
  assert.ok(run.goal.trim() && run.reflection.trim());
  console.log('\n'+seat+' · '+run.goal);
  for (const w of run.weeks.slice(4)) {
    const p=w.plan;
    console.log('W'+w.week,w.focus,p.activity,p.focus,p.support,
      [p.liveDate,p.singleTitle,p.content,p.senior,p.mcDebut?.action,p.hireCoach,p.facilityKey,p.startGoods && '周邊'].filter(Boolean).join(' / '));
  }
  console.log(run.reflection);
}
