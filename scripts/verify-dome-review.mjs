import assert from 'node:assert/strict';
import path from 'node:path';
import {writeFileSync} from 'node:fs';

// Called after a complete browser season. Use only visible controls to choose
// the single, reopen the review and switch between the two local careers.
export async function verifyDomeReview(page, directory, finalWeek) {
  const action = id => page.locator('[data-v2-action="' + id + '"]').first();
  const tab = id => page.locator('[data-v2-action="navigate-tab"][data-tab="' + id + '"]').first();
  const panel = page.locator('[data-career-review]');
  const selected = panel.locator('[data-career-selected]');
  const readReview = () => page.evaluate(() => globalThis.akbCozyFacade.getCareerReview());
  await panel.waitFor();
  const released = finalWeek.evaluation.latestSingle;
  const review = await readReview();
  assert.equal(review.week,52);
  assert.equal(review.outcome,'win');
  assert.equal(review.mode,'hardcore');
  const single = review.works.find(work => work.kind === 'single' && work.title === released.title);
  assert.ok(single);
  assert.deepEqual(new Set(single.cast.map(member=>member.id)),new Set(finalWeek.evaluation.lineup.memberIds));
  assert.ok(!review.works.some(work=>work.kind==='single' && work.title.includes('第49週')));
  const plannedShows = review.works.filter(work => work.id.startsWith('live:v2_full_week_live_'));
  const summary = await panel.locator('.v2-career-summary').innerText();
  assert.ok(summary.includes(released.title));
  assert.ok(summary.includes(finalWeek.evaluation.squad.averageAbility+'/20'));
  assert.ok(summary.includes(plannedShows.length+' 場'));
  const visibleChapter = await panel.locator('[data-career-development]').innerText();
  assert.ok(visibleChapter.includes(review.development.title) && review.development.events.length);
  await action('career-week-report').click();
  await action('open-career-review').click();
  await panel.getByRole('heading',{name:review.title,exact:true}).waitFor();
  await panel.locator('[data-career-search]').fill(released.title);
  await panel.locator('[data-career-work]').selectOption(single.id);
  await action('save-career-work').click();
  await selected.getByText('《'+single.title+'》',{exact:true}).waitFor();
  const chosen = await readReview();
  assert.equal(chosen.selectedWorkId,single.id);
  await panel.locator('[data-career-outcome]').scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(directory,'dome-review.png'),fullPage:true});
  await action('close-career-review').click();
  await action('open-career-review').click();
  await selected.getByText('《'+single.title+'》',{exact:true}).waitFor();
  await page.reload();
  await tab('journal').click();
  await action('open-career-review').click();
  await selected.getByText('《'+single.title+'》',{exact:true}).waitFor();
  assert.deepEqual(await readReview(),chosen);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await panel.locator('[data-career-outcome]').scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(directory,'dome-review-mobile.png'),fullPage:true});
  await tab('pulse').click();
  await page.locator('[data-career-switch]').click();
  await page.waitForFunction(()=>globalThis.akbRuntimeV2?.getState().producer?.name==='休閒任期');
  assert.deepEqual(await page.evaluate(()=>{
    const s=globalThis.akbRuntimeV2.getState();
    return [s.meta.difficulty,s.meta.tick,globalThis.akbCozyFacade.getCareerReview()];
  }),['casual',0,null]);
  await tab('pulse').click();
  await page.locator('[data-career-switch]').click();
  await page.waitForFunction(()=>globalThis.akbRuntimeV2?.getState().meta.tick===52);
  await tab('journal').click();
  await action('open-career-review').click();
  await selected.getByText('《'+single.title+'》',{exact:true}).waitFor();
  const {works,...chapters}=chosen;
  writeFileSync(path.join(directory,'dome-career.json'),JSON.stringify({
    ...chapters,selectedWork:single,availableWorks:works.length,openingSeed:await page.evaluate(()=>globalThis.akbRuntimeV2.getState().meta.seed),
    settledWeeks:52,selectionAverage:finalWeek.evaluation.squad.averageAbility,
    heldPlayerShows:plannedShows.length,journalAfterReload:true,separateCasualSave:true,
  },null,2));
}
