// Reproduce the three player routes from one unchanged browser checkpoint.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash, randomInt} from 'node:crypto';
import {once} from 'node:events';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {gzipSync, gunzipSync} from 'node:zlib';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir = path.resolve(process.env.LAST_SLOT_OUTPUT || 'output/last-slot');
const checkpointFile = process.env.LAST_SLOT_CHECKPOINT || path.join(dir, 'before-choice.json.gz');
const port = Number(process.env.LAST_SLOT_PORT || 4339);
const origin = 'http://127.0.0.1:' + port;
const action = (page, id) => page.locator('[data-v2-action="' + id + '"]:visible').first();
const picker = (page, key) => page.locator('[data-member-picker="' + key + '"]');
const output = (name, data) => writeFileSync(path.join(dir,name), JSON.stringify(data, null, 2));
const hash = text => createHash('sha256').update(text).digest('hex');
mkdirSync(dir, {recursive:true});

async function openDetails(details) {
  if (await details.evaluate(e=>e.tagName==='DETAILS' && !e.open)) await details.locator(':scope > summary').click();
}

async function pick(page, key, id) {
  const control=picker(page,key);
  await openDetails(control);
  await control.locator('[data-member-id="' + id + '"]:not([disabled]):not([data-unavailable])').click();
}

async function advanced(page, selector) {
  await openDetails(page.locator('[data-v2-advanced]'));
  const panel=await page.locator(selector).first().evaluate(el=>el.closest('[data-work-panel]')?.dataset.workPanel);
  assert.ok(panel,'Missing advanced panel for ' + selector);
  await page.locator('[data-advanced-choice]').selectOption(panel);
}

async function basicWeek(page, focusId) {
  await action(page,'start-plan').click();
  const control=picker(page,'focusMemberId');
  await openDetails(control);
  const button=focusId ? control.locator('[data-member-id="' + focusId + '"]') :
    control.locator('[data-member-id]:not([data-member-id=""]):not([disabled]):not([data-unavailable])').first();
  await button.click();
  await page.locator('[data-v2-plan-field="headlineActivityId"]').selectOption('light');
  await page.locator('[data-v2-plan-field="supportActionId"]').selectOption('routine');
}

async function readEpisode(page, titles, screenshot) {
  const episode=page.locator('.episode-screen[open]');
  const lines=[];
  while (await episode.count()) {
    const title=await episode.locator('h2').innerText();
    if (!titles.includes(title)) break;
    const body=await episode.locator('.episode-script p').innerText();
    const speaker=await episode.locator('[data-speaker]').innerText();
    await episode.evaluate(async el=>{
      const prop=el.querySelector('.episode-prop');
      if (prop.hidden && getComputedStyle(prop).display!=='none') throw Error('Hidden episode prop is visible');
      const backdrop=el.querySelector('.episode-backdrop');
      await Promise.all((prop.hidden?[backdrop]:[backdrop,prop]).map(image=>image.decode()));
    });
    lines.push({title,speaker,body});
    assert.ok(lines.length<18,'Episode failed to advance');
    if (lines.length===2 && screenshot) await episode.screenshot({path:screenshot});
    await episode.locator('[data-forward]').click();
  }
  return lines;
}

async function settleWeek(page, options={}) {
  await action(page,'preview-plan').click();
  try {
    await action(page,'resolve-week').click({timeout:10000});
    const exit=page.locator('.episode-screen [data-exit]');
    await exit.waitFor({timeout:20000});
    const lines=await readEpisode(page,options.titles ?? [],options.screenshot);
    if (await exit.isVisible()) await exit.click();
    return lines;
  } catch(error) {
    throw Error((await page.locator('body').innerText()).slice(-1800), {cause:error});
  }
}

async function reveal(page, selector) {
  const control=page.locator(selector).first();
  if (await control.isVisible()) return control;
  if (await control.evaluate(el=>Boolean(el.closest('[data-work-panel]')))) {
    await advanced(page,selector);
  }
  const details=control.locator('xpath=ancestor::details');
  for (const item of await details.all()) {
    if (!(await item.evaluate(e=>e.open)) && await item.locator(':scope > summary').isVisible()) await openDetails(item);
  }
  return control;
}

const titles={opening:['走位紙上嘅鉛筆印'],afterShow:['散場之後'],release:['拆開第一隻碟','出門口之前']};

async function readState(page) {
  return page.evaluate(()=>{
    const state=globalThis.akbRuntimeV2.getState();
    const story=state.records.lastSlotStory;
    const show=story?.show.eventId && state.schedules.calendar.find(e=>e.id===story.show.eventId);
    const release=story?.projectId && state.records.singleHistory.find(entry=>entry.id===story.projectId);
    return {week:state.meta.tick,story,show:show && {id:show.id,date:show.dateKey,status:show.liveSettlement?.status,
      actual:show.availableMemberIds,requested:show.requestedMemberIds},release:release && {title:release.title,id:release.id,cast:release.senbatsuIds}};
  });
}

async function singleDraft(page,juniorId,incumbentId) {
  const singleTitle=await reveal(page,'[data-v2-single-title]');
  await singleTitle.fill('鉛筆印');
  const options=picker(page,'singleCast').locator('[data-member-id]:not([data-unavailable]):not([disabled])');
  const ids=await options.evaluateAll(buttons=>buttons.map(b=>b.dataset.memberId));
  assert.ok(ids.includes(incumbentId));
  const roster=[...ids.filter(id=>id!==juniorId && id!==incumbentId).slice(0,15), incumbentId];
  assert.equal(roster.length,16);
  for (const id of roster) await pick(page,'singleCast',id);
  await pick(page,'singleCenter',roster[0]);
  return roster;
}

async function checkRoutes(browser, serialized) {
  const results=[];
  for (const route of ['keep','trial','replace']) {
    const check=await playRoute(browser,serialized,route);
    results.push(check);
    output(route+'.json',check);
    console.log('Player route complete',route,check.week,check.story.outcome);
  }
  await writeEvidence(results);
}

async function writeEvidence(results) {
  const [first]=results;
  for (const row of results) {
    for (const key of ['juniorId','incumbentId','singleTitle','showWeek']) assert.equal(row.story[key],first.story[key]);
    assert.deepEqual(row.story.source,first.story.source);
    assert.deepEqual(row.story.draftCast,first.story.draftCast);
    assert.equal(row.story.show.eventId,first.story.show.eventId);
    assert.equal(row.story.show.slot,first.story.show.slot);
    assert.equal(row.story.show.date,first.story.show.date);
    assert.deepEqual(row.playbill.actual.slice(0,-1),first.playbill.actual.slice(0,-1));
    assert.equal(row.story.draftCast.at(-1),row.story.incumbentId);
    assert.deepEqual(row.story.release.senbatsuIds.slice(0,-1),first.story.draftCast.slice(0,-1));
    assert.equal(row.story.release.senbatsuIds.at(-1),row.story.selectedId);
    assert.equal(row.saveHash,first.saveHash);
    assert.equal(row.lines.afterShow.length,row.route==='replace'?5:4);
  }
  const letters=['A','B','C'];
  const keyFile=path.join(dir,'答案.json');
  let blind=[...results];
  if (existsSync(keyFile)) {
    const order=JSON.parse(readFileSync(keyFile));
    assert.deepEqual([...new Set(Object.values(order))].sort(),['keep','replace','trial']);
    blind=letters.map(label=>results.find(row=>row.route===order[label]));
  } else {
    do {
      for (let i=blind.length-1;i>0;i--) {
        const j=randomInt(i+1);
        [blind[i],blind[j]]=[blind[j],blind[i]];
      }
    } while (blind.every((row,i)=>row===results[i]));
  }
  writeFileSync(path.join(dir,'散場對白.md'),blind.map((result,i)=>{
    const bodies=result.lines.afterShow.map(line=>line.body);
    assert.ok(bodies.every(t=>!t.includes(result.story.juniorName) && !t.includes(result.story.incumbentName) && !/[0-9]/.test(t)));
    return '## '+letters[i]+'\n\n'+bodies.map(body=>'「'+body+'」').join('\n\n');
  }).join('\n\n')+'\n');
  output('答案.json',Object.fromEntries(blind.map((r,i)=>[letters[i],r.route])));
  console.log('Blind material ready',path.join(dir,'散場對白.md'));
  const {writeBlindPage}=await import('./last-slot-blind-page.mjs');
  await writeBlindPage(dir);
}

async function playRoute(browser, serialized, route) {
  const ctx=await browser.newContext({viewport:{width:1200,height:860},reducedMotion:'reduce',timezoneId:'Asia/Hong_Kong'});
  const page=await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const lines={};
  const junior=JSON.parse(readFileSync(path.join(path.dirname(checkpointFile),'before-choice.json.meta'))).junior;
  const field=key=>'[data-last-slot-field="'+key+'"]';
  const select=async(key,value)=>(await reveal(page,field(key))).selectOption(value);
  const steps=[];
  try {
    await restore(page,serialized);
    await basicWeek(page);
    const incumbent='3';
    const draft=await singleDraft(page,junior.id,incumbent);
    assert.ok(draft.includes(incumbent));
    await select('juniorId',junior.id);
    await select('incumbentId',incumbent);
    await select('action',route==='keep'?'keep':'trial');
    await page.screenshot({path:path.join(dir,'draft-'+route+'.png')});
    lines.opening=await settleWeek(page,{titles:titles.opening});
    assert.equal(lines.opening.length,4);
    let current=await readState(page);
    assert.equal(current.story.status,'booked');
    assert.equal(current.story.juniorId,junior.id);
    assert.equal(current.story.incumbentId,incumbent);
    steps.push({week:current.week,action:current.story.nomination,date:current.story.show.date});
    if (route==='replace') {
      await page.reload();
      assert.deepEqual((await readStateAfterLoad(page)).story,current.story,'Nomination survives a reload before the substitution');
    }
    await action(page,'next-briefing').click();
    await basicWeek(page);
    const dateField=await reveal(page,field('date'));
    const date=await dateField.locator('option').evaluateAll(opts=>opts.find(o=>!o.disabled && !o.textContent.includes('未能出席'))?.value);
    assert.ok(date);
    await dateField.selectOption(date);
    if (route==='replace') await select('action','replace');
    lines.afterShow=await settleWeek(page,{titles:titles.afterShow,screenshot:path.join(dir,'after-show-'+route+'.png')});
    current=await readState(page);
    assert.equal(current.story.status,'selection');
    assert.equal(current.story.outcome,{keep:'kept',trial:'performed',replace:'replaced'}[route]);
    const performer=route==='trial'?junior.id:incumbent;
    assert.equal(current.story.show.performerId,performer);
    assert.equal(current.show.requested[current.story.show.slot-1],performer);
    assert.equal(current.story.replacement,route==='replace');
    assert.ok(current.show.actual.includes(performer));
    assert.ok(!current.show.actual.includes(performer===junior.id?incumbent:junior.id));
    assert.ok(['held','partial'].includes(current.show.status));
    assert.deepEqual(current.story.show.actualIds,current.show.actual);
    const playbill=current.show;
    steps.push({week:current.week,action:route==='replace'?'replace':'honour-booking',performer});
    await action(page,'next-briefing').click();
    await basicWeek(page);
    const selection=route==='trial'?'select-junior':'select-incumbent';
    await select('action',selection);
    await settleWeek(page);
    current=await readState(page);
    assert.equal(current.story.selectedId,performer);
    steps.push({week:current.week,action:selection});
    while (current.story.status==='producing' && current.week<30) {
      await action(page,'next-briefing').click();
      await basicWeek(page);
      const release=await settleWeek(page,{titles:titles.release,screenshot:path.join(dir,'release-'+route+'.png')});
      current=await readState(page);
      if (release.length) lines.release=release;
    }
    assert.equal(current.story.status,'completed');
    assert.equal(current.story.release.week,current.week);
    assert.deepEqual(current.story.release.senbatsuIds,current.release.cast);
    assert.ok(current.release.cast.includes(performer));
    assert.ok(!current.release.cast.includes(performer===junior.id?incumbent:junior.id));
    assert.equal(lines.release.length,4,'Must watch both members following real release');
    steps.push({week:current.week,action:'release'});
    await page.reload();
    await page.locator('nav [data-v2-action="navigate-tab"][data-tab="journal"]').click();
    const journal=page.locator('[data-last-slot-journal]');
    await openDetails(journal);
    await journal.screenshot({path:path.join(dir,'journal-'+route+'.png')});
    if (route==='trial') await page.setViewportSize({width:390,height:844});
    for (const phase of ['opening','afterShow','release']) {
      const link=journal.locator('[data-v2-action="replay-last-slot"][data-phase="'+phase+'"]');
      await link.click();
      const dialog=page.locator('.episode-screen[open]');
      await dialog.waitFor();
      const mobile=route==='trial' && phase==='afterShow';
      if (mobile) assert.ok(await dialog.evaluate(el=>el.scrollWidth<=innerWidth && el.scrollHeight<=innerHeight));
      const replay=await readEpisode(page,titles[phase],mobile?path.join(dir,'after-show-mobile.png'):undefined);
      assert.deepEqual(replay,lines[phase],'Journal changed the played dialogue '+phase);
      await dialog.waitFor({state:'detached'});
    }
    const final=await readState(page);
    assert.deepEqual(final.story,current.story);
    assert.deepEqual(errors,[]);
    return {route,saveHash:hash(serialized),week:current.week,steps,story:current.story,playbill,release:current.release,lines,journalReload:true,pageErrors:errors};
  } catch(error) {
    console.error(route, (await page.locator('body').innerText()).slice(-1100));
    throw error;
  } finally { await ctx.close(); }
}

async function readStateAfterLoad(page) {
  await action(page,'next-briefing').waitFor();
  return readState(page);
}

async function readSaved(page) {
  return page.evaluate(async()=>{
    const db=await new Promise((res,rej)=>{
      const request=indexedDB.open('akb-producer-full-week',1);
      request.onsuccess=()=>res(request.result);
      request.onerror=()=>rej(request.error);
    });
    try {
      return await new Promise((res,rej)=>{
        const request=db.transaction('checkpoints','readonly').objectStore('checkpoints').get('career');
        request.onsuccess=()=>res(JSON.stringify(request.result));
        request.onerror=()=>rej(request.error);
      });
    } finally {db.close();}
  });
}

async function restore(page, serialized) {
  await page.route('**/local-qa-restore',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>QA checkpoint</title>'}));
  await page.goto(origin+'/local-qa-restore');
  await page.evaluate(async text=>{
    const db=await new Promise((res,rej)=>{
      const req=indexedDB.open('akb-producer-full-week',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('checkpoints');
      req.onsuccess=()=>res(req.result);
      req.onerror=()=>rej(req.error);
    });
    try {
      await new Promise((res,rej)=>{
        const tx=db.transaction('checkpoints','readwrite');
        tx.oncomplete=res;
        tx.onabort=()=>rej(tx.error);
        tx.objectStore('checkpoints').put(JSON.parse(text),'career');
      });
    } finally { db.close(); }
  },serialized);
  assert.equal(hash(await readSaved(page)),hash(serialized),'The entire restored checkpoint must be byte-identical');
  await page.goto(origin);
  await action(page,'next-briefing').click();
}

async function makeCheckpoint(browser) {
  const ctx=await browser.newContext({viewport:{width:1200,height:860},reducedMotion:'reduce'});
  try {
    const page=await ctx.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(origin);
    await action(page,'open-disclaimer').click();
    await page.locator('[data-v2-disclaimer]').check();
    await action(page,'accept-disclaimer').click();
    while(await action(page,'next-dialogue').isVisible()) await action(page,'next-dialogue').click();
    await page.locator('[data-v2-producer-name]').fill('走位紙');
    await page.locator('[data-v2-action="choose-playstyle"][data-value="talent"]').click();
    await action(page,'submit-setup').click();
    await action(page,'enter-shell-free').click();
    const prep=await page.evaluate(()=>{
      const b=globalThis.akbCozyFacade.getBriefing();
      const junior=b.mcDebut.trainees.find(m=>b.singleMembers.some(s=>s.id===m.id));
      const mentor=b.mcDebut.mentors[0];
      const available=e=>!b.liveUnavailable[e.date].includes(junior.id) && !b.liveUnavailable[e.date].includes(mentor.id);
      const bill=b.weekProgram.find(e=>available(e) && e.size===8) ?? b.weekProgram.find(available);
      const regulars=b.focusMembers.filter(m=>![junior.id,mentor.id].includes(m.id) && !b.liveUnavailable[bill.date].includes(m.id));
      return {junior,mentor,cast:[mentor.id,junior.id,...regulars.slice(0,6).map(m=>m.id)],bill,
        focus:b.focusMembers.find(m=>![...regulars.slice(0,6),junior,mentor].some(booked=>booked.id===m.id)).id};
    });
    await basicWeek(page,prep.focus);
    await advanced(page,'[data-v2-live-date]');
    await page.locator('[data-v2-live-date]').selectOption(prep.bill.date);
    await page.locator('[data-live-size]').selectOption('8');
    for (const id of prep.cast) await pick(page,'liveCast',id);
    await page.locator('[data-setlist]').fill('近い呼吸\nもう一度');
    await settleWeek(page);
    await action(page,'next-briefing').waitFor();
    const serialized=await readSaved(page);
    const saved=JSON.parse(serialized).current.state;
    assert.equal(saved.meta.tick,1);
    const show=saved.schedules.calendar.find(entry=>entry.dateKey===prep.bill.date && entry.metadata?.setlist==='近い呼吸\nもう一度');
    assert.ok(show?.availableMemberIds?.includes(prep.junior.id) && show?.liveSettlement,'W1 nomination must actually perform');
    writeFileSync(checkpointFile,gzipSync(serialized,{level:6}));
    output('before-choice.json.meta',{sha256:hash(serialized),week:saved.meta.tick,seed:saved.meta.seed,
      junior:prep.junior,nominatedCast:prep.cast,actualCast:show.availableMemberIds,date:show.dateKey,eventId:show.id});
    console.log('Saved W1 theater appearance and complete checkpoint',prep.junior.name,hash(serialized));
    return serialized;
  } finally {await ctx.close();}
}

if (process.argv.includes('--rebuild-evidence')) {
  await writeEvidence(['keep','trial','replace'].map(route=>JSON.parse(readFileSync(path.join(dir,route+'.json')))));
  process.exit(0);
}

const server=spawn(process.execPath,['preview-server.mjs',String(port)],{windowsHide:true,stdio:['ignore','pipe','inherit']});
const ready=await Promise.race([once(server.stdout,'data').then(()=>true),once(server,'exit').then(()=>false)]);
assert.ok(ready,'Local preview did not start');
let browser;
try {
  browser=await chromium.launch({channel:process.env.LAST_SLOT_BROWSER || 'msedge',headless:true});
  const serialized=existsSync(checkpointFile) ? gunzipSync(readFileSync(checkpointFile)).toString() : await makeCheckpoint(browser);
  if (!process.argv.includes('--prepare-only')) await checkRoutes(browser,serialized);
} finally {await browser?.close(); server.kill();}
