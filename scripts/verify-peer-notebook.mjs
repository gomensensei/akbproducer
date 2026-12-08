import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output=new URL('../output/peer-notebook/',import.meta.url);
const server=spawn(process.execPath,['preview-server.mjs','4357'],{windowsHide:true,stdio:['ignore','pipe','inherit']});
let browser;
try {
  assert.ok(await Promise.race([once(server.stdout,'data').then(()=>true),once(server,'exit').then(()=>false)]));
  browser=await chromium.launch({channel:'msedge',headless:true});
  for (const week of [62,76]) {
    const ctx=await browser.newContext({viewport:{width:1000,height:860}});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const snapshot=JSON.parse(gunzipSync(readFileSync(new URL('ui-week-'+week+'.json.gz',output))));
    await page.goto('http://127.0.0.1:4357/');
    await page.evaluate(async ({state,result})=>{
      const {openFullWeekSave}=await import('/ui/v2/fullWeekSave.js');
      const save=await openFullWeekSave();
      await save.write(state,result);
    },snapshot);
    await page.reload();
    const action=k=>page.locator('[data-v2-action="'+k+'"]:visible').first();
    if (week===62) {
      await action('next-briefing').click();
      await action('plan-peer-note').click();
      const focus=page.locator('[data-member-picker="focusMemberId"]');
      if (!(await focus.evaluate(el=>el.open))) await focus.locator('summary').click();
      await focus.locator('[data-member-id]:not([data-member-id=""]):not([disabled]):not([data-unavailable])').first().click();
      const field=k=>page.locator('[data-v2-plan-field="'+k+'"]');
      await field('headlineActivityId').selectOption('light');
      await field('supportActionId').selectOption('routine');
      const options=await field('peerReply').evaluate(el=>[...el.options].map(o=>({value:o.value,disabled:o.disabled,text:o.textContent})));
      assert.equal(options.find(o=>o.value==='crew').disabled,false,JSON.stringify(options));
      assert.equal(options.find(o=>o.value==='voice').disabled,true,JSON.stringify(options));
      await field('peerReply').selectOption('crew');
      await page.locator('[data-peer-notebook]').screenshot({path:fileURLToPath(new URL('週計劃.png',output))});
      await action('preview-plan').click();
      await action('resolve-week').click();
      await page.locator('.episode-screen[open] [data-exit]').click();
      await page.reload();
      const selected=await page.evaluate(async()=>{
        const {openFullWeekSave}=await import('/ui/v2/fullWeekSave.js');
        return (await openFullWeekSave()).restored.state.records.peerNotebook.reply;
      });
      assert.deepEqual(selected,{choice:'crew',week:63});
    } else {
      await page.locator('nav [data-tab="journal"]').click();
      const group=page.locator('[data-ensemble-journal]');
      await group.locator(':scope > summary').click();
      await group.locator('[data-story="center-peers"]').click();
      const dialog=page.locator('.episode-screen[open]');
      const expected=snapshot.state.records.weeklyEpisodes.flatMap(e=>e.scenes)
        .filter(s=>s.ensemble?.id==='center-peers').flatMap(s=>s.lines.map(l=>[s.title,l.text]));
      for (const [title,line] of expected) {
        assert.equal(await dialog.locator('h2').innerText(),title);
        assert.equal(await dialog.locator('.episode-script p').innerText(),line);
        if (line.startsWith('阿甘張紙')) await dialog.screenshot({path:fileURLToPath(new URL('再會.png',output))});
        await dialog.locator('[data-forward]').click();
      }
      await dialog.waitFor({state:'detached'});
    }
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log('Edge verified week',week);
  }
} finally {await browser?.close();server.kill();}
