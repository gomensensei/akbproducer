// node scripts/replay-dome-ui.mjs output/dome-challenge/rotation-919.json
// Set PLAYWRIGHT_MODULE to Playwright's entry point when it isn't installed locally.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {checkFinalJournal, checkMonthlyReview, checkRestoredReview, playCasualMonth} from './verify-dome-story.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const file=path.resolve(process.argv[2]);
assert.match(path.basename(file),/-\d+\.json$/,'Use a batch season JSON, e.g. roster-four-919.json');
const {weeks,seed,strategy}=JSON.parse(readFileSync(file));
assert.equal(weeks.length,52);
const verifyReview=process.argv.includes('--review');
const verifyStory=process.argv.includes('--story');
const storyDir=path.resolve('output/dome-story',strategy+'-'+seed);
if (verifyStory) mkdirSync(storyDir,{recursive:true});
const reviewDir=path.resolve('output/career-retrospective');
if (verifyReview) mkdirSync(reviewDir,{recursive:true});
const port=Number(process.env.DOME_TEST_PORT || 4287);
const origin='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['preview-server.mjs',String(port)],{windowsHide:true,stdio:['ignore','pipe','inherit']});
const ready=await Promise.race([once(server.stdout,'data').then(()=>true),once(server,'exit').then(()=>false)]);
assert.ok(ready,'Local preview server failed to start');
let browser;
try {
  browser=await chromium.launch({channel:process.env.DOME_BROWSER || 'msedge',headless:true});
  const context=await browser.newContext({viewport:{width:1180,height:860},reducedMotion:'reduce',timezoneId:'Asia/Hong_Kong'});
  const page=await context.newPage();
  page.setDefaultTimeout(25000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*', async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin) return route.abort();
    if(!url.pathname.endsWith('/ui/v2/bootstrapV2.js')) return route.continue();
    const response=await route.fetch({maxRetries:2}), code=await response.text();
    assert.equal(code.split('stateOptions: {').length,2);
    return route.fulfill({response,body:code.replace('stateOptions: {','stateOptions: {seed:'+seed+',')});
  });
  const act=(id)=>page.locator('[data-v2-action="'+id+'"]').first();
  const click=id=>act(id).click();
  await page.goto(origin);
  async function setup(name, story = false) {
    await click('open-disclaimer');
    await page.locator('[data-v2-disclaimer]').check();
    await click('accept-disclaimer');
    const dialogue = [];
    while(await act('next-dialogue').isVisible()) {
      dialogue.push(await page.locator('.v2-speech').innerText());
      if (story && dialogue.length===1) await page.screenshot({path:path.join(storyDir,'opening.png')});
      await click('next-dialogue');
    }
    if (story) {
      assert.match(dialogue.join('\n'),/東京巨蛋|東蛋/);
      writeFileSync(path.join(storyDir,'opening.json'),JSON.stringify(dialogue,null,2));
    }
    await page.locator('[data-v2-producer-name]').fill(name);
    await page.locator('[data-v2-action="choose-playstyle"][data-value="stage"]').click();
    await click('submit-setup');
    await click('enter-shell-free');
  }
  if(verifyReview || verifyStory) {
    await setup('休閒任期');
    if (verifyStory && !verifyReview) await playCasualMonth(page);
    await page.locator('[data-v2-action="navigate-tab"][data-tab="pulse"]').click();
  }
  await page.locator('[data-career-switch][href="?mode=dome"]').click();
  await setup('巨蛋',verifyStory);
  if (verifyStory) await page.locator('[data-dome-progress]').waitFor();
  const output={strategy,seed, weeks:[]};
  const reviews=[];
  for (const w of weeks) {
    await click('start-plan');
    // Large casts are entered through visible controls and the normal event handlers.
    // Never call the facade or write to the runtime, save or app in this replay.
    await page.evaluate(plan=>{
      function visible(selector) {
        const e=document.querySelector(selector);
        if (!e?.checkVisibility() || e.disabled) throw Error('Unavailable control: '+selector);
        return e;
      }
      function select(selector,value) {
        const e=visible(selector);
        if(!Array.from(e.options).some(o=>o.value===value && !o.disabled)) throw Error('Unavailable choice: '+selector+' '+value);
        e.value=value;
        e.dispatchEvent(new Event('change',{bubbles:true}));
      }
      function openDetails(selector) {
        const e=document.querySelector(selector);
        if (e.tagName==='DETAILS' && !e.open) visible(selector+' > summary').click();
      }
      function advance(selector) {
        openDetails('[data-v2-advanced]');
        const panel=document.querySelector(selector)?.closest('[data-work-panel]');
        if (!panel) throw Error('Missing work item: '+selector);
        select('[data-advanced-choice]',panel.dataset.workPanel);
      }
      function pick(key,ids) {
        const selector='[data-member-picker="'+key+'"]';
        for (const id of ids) {
          openDetails(selector);
          const e=visible(selector+' [data-member-id="'+id+'"]');
          if(e.hasAttribute('data-unavailable')) throw Error('Unavailable cast: '+id);
          e.click();
        }
      }
      pick('focusMemberId',[plan.memberId]);
      select('[data-v2-plan-field="headlineActivityId"]',plan.activity);
      select('[data-v2-plan-field="supportActionId"]',plan.support);
      advance('[data-v2-training-focus]');
      select('[data-v2-training-focus]',plan.focus);
      if (plan.hireCoach || plan.coachId) select('[data-v2-coach]',plan.hireCoach?'hire:'+plan.hireCoach:'staff:'+plan.coachId);
      if (plan.facilityKey) {
        advance('[data-v2-facility]');
        visible('[data-v2-facility][value="'+plan.facilityKey+'"]').click();
      }
      for (const [key,id] of Object.entries({careId:plan.careId,signId:plan.signId})) {
        if(id) { advance('[data-member-picker="'+key+'"]'); pick(key,[id]); }
      }
      if(plan.scan) {advance('[data-v2-scan]'); select('[data-v2-scan]',plan.scan);}
      if(plan.singleCast) {
        advance('[data-v2-single-title]');
        const title=visible('[data-v2-single-title]');
        title.value=plan.singleTitle;
        title.dispatchEvent(new Event('input',{bubbles:true}));
        pick('singleCast',plan.singleCast);
        pick('singleCenter',[plan.singleCenter]);
      }
      for (const show of plan.savedShows ?? []) {
        advance('[data-v2-live-date]');
        select('[data-v2-live-date]',show.liveDate);
        select('[data-live-size]',String(show.liveSize));
        pick('liveCast',show.liveCast);
        visible('[data-v2-action="save-show"]').click();
      }
    },w.plan);
    await click('preview-plan');
    await click('resolve-week');
    await page.waitForFunction(n=>globalThis.akbRuntimeV2?.getState().meta.tick===n,w.week);
    const settled=await page.evaluate(()=> {
      const s=globalThis.akbRuntimeV2.getState(), e=s.records.hardcore.latestEvaluation;
      return {week:s.meta.tick,difficulty:s.meta.difficulty,verdict:e.verdict,endingKey:e.endingKey,
        ids:e.lineup.memberIds,lineupSource:e.lineup.source,memberCa:e.lineup.memberIds.map(id=>Number(s.members.byId[id].attributes.current_ability.toFixed(4))),
        ca:e.squad.averageAbility,funds:e.funds,fanTrust:e.fanTrust,coreFans:e.coreFans,checks:e.checks};
    });
    const e=w.evaluation;
    // Historical reference seasons predate the stage skills condition.
    const legacyChecks=Object.fromEntries(Object.keys(e.checks).map(key=>[key,settled.checks[key]]));
    assert.deepEqual({...settled,checks:legacyChecks},{week:w.week,difficulty:'hardcore',verdict:e.verdict,endingKey:e.endingKey,ids:e.lineup.memberIds,lineupSource:e.lineup.source,memberCa:w.actual.map(m=>m.ca),
      ca:e.squad.averageAbility,funds:e.funds,fanTrust:e.fanTrust,coreFans:e.coreFans,checks:e.checks});
    output.weeks.push(settled);
    if(!verifyReview && !verifyStory) writeFileSync(file.replace(/\.json$/,'-ui.json'),JSON.stringify(output,null,2));
    if(verifyStory && w.week===4) await page.emulateMedia({reducedMotion:'no-preference'});
    await page.locator('.episode-screen [data-exit]').click();
    if (w.week%4===0) {
      if (verifyStory) {
        reviews.push(await checkMonthlyReview(page,w,storyDir));
        if (w.week===4) {
          await page.emulateMedia({reducedMotion:'reduce'});
          await checkRestoredReview(page,w,storyDir);
        }
      } else {
        const review = page.locator('[data-dome-review]');
        await review.locator('[data-dome-advance]').click();
      }
    } else if (verifyStory) {
      assert.equal(await page.locator('[data-dome-review]').count(),0,'Unexpected review in W'+w.week);
    }
    if(w.week===52) {
      if(verifyReview) {
        const {verifyDomeReview}=await import('./verify-dome-review.mjs');
        await verifyDomeReview(page,reviewDir,w);
      } else if (verifyStory) {
        await page.locator('[data-career-review]').waitFor();
        await checkFinalJournal(page,storyDir);
      } else await page.screenshot({path:file.replace(/\.json$/,'-week52.png')});
    } else await click('next-briefing');
    if(w.week===1 || w.week%5===0 || w.week===52) console.log('UI',w.week,settled.ca,settled.fanTrust);
  }
  assert.deepEqual(errors,[]);
  if (verifyStory) {
    assert.deepEqual(reviews.map(review=>review.week),Array.from({length:13},(_,i)=>(i+1)*4));
    writeFileSync(path.join(storyDir,'results.json'),JSON.stringify({strategy,seed,verdict:weeks.at(-1).evaluation.verdict,
      settled:output.weeks.length,reviews,restoredWeek4:true,casualWeek4:!verifyReview,pageErrors:errors},null,2));
  }
} finally {
  await browser?.close();
  server.kill();
}
