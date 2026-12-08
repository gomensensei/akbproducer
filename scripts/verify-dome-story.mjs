import assert from 'node:assert/strict';
import path from 'node:path';

const action = (page,id) => page.locator('[data-v2-action="'+id+'"]').first();
const report = page => page.locator('dialog[data-dome-review]');
const tab = (page,name) => page.locator('nav [data-v2-action="navigate-tab"][data-tab="'+name+'"]');
const value = async (dialog,key) => {
  const text=await dialog.locator('[data-dome-metric="'+key+'"] [data-dome-value]').innerText();
  const match=text.replace(/[,\s]/g,'').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
};

export async function playCasualMonth(page) {
  for(let week=1;week<=4;week++) {
    await action(page,'start-plan').click();
    const picker=page.locator('[data-member-picker="focusMemberId"]');
    if (!(await picker.evaluate(el=>el.open))) await picker.locator('summary').click();
    await picker.locator('[data-member-id]:not([data-member-id=""]):not([disabled]):not([data-unavailable])').first().click();
    await page.locator('[data-v2-plan-field="headlineActivityId"]').selectOption('light');
    await page.locator('[data-v2-plan-field="supportActionId"]').selectOption('routine');
    await action(page,'preview-plan').click();
    await action(page,'resolve-week').click();
    await page.locator('.episode-screen [data-exit]').click();
    await action(page,'next-briefing').waitFor();
    assert.equal(await report(page).count(),0);
    if (week<4) await action(page,'next-briefing').click();
  }
  assert.equal(await page.evaluate(()=>globalThis.akbRuntimeV2.getState().meta.tick),4);
}

export async function checkMonthlyReview(page,row,directory) {
  const {week,evaluation}=row;
  const dialog=report(page);
  await dialog.waitFor();
  assert.equal(await dialog.getAttribute('data-week'),String(week));
  const title=await dialog.locator('[data-dome-title]').innerText();
  assert.match(title,/距離踏上東蛋還有/);
  const advance=dialog.locator('[data-dome-advance]');
  const during=await dialog.getAttribute('data-dome-counting');
  if(week===4) {
    assert.equal(during,'true');
    const first=await value(dialog,'funds');
    await page.waitForFunction(n=>{
      const el=document.querySelector('[data-dome-metric="funds"] [data-dome-value]');
      return el && Number(el.textContent.replace(/[^\d.-]/g,''))!==n;
    },first);
    await advance.click();
  } else assert.equal(during,'false','Reduced motion should reveal values immediately');
  assert.equal(await dialog.getAttribute('data-dome-counting'),'false');
  const distance=await dialog.locator('[data-dome-distance]').innerText();
  if (week===52) assert.match(distance,evaluation.verdict==='win'?/檔期確認/:/未獲檔期/);
  else assert.equal(Number(distance.match(/\d+/)?.[0]),52-week);
  const metrics={};
  const stage=await page.evaluate(()=>{
    const state=globalThis.akbRuntimeV2.getState();
    const judged=state.records.hardcore.latestEvaluation;
    const members=judged.lineup.memberIds.map(id=>state.members.byId[id]);
    const keys=['dance','vocal','stage_presence'];
    return {judged:judged.stageSkills.components,atAdjudication:keys.map(key=>
      judged.lineup.members.reduce((sum,m)=>sum+m.skills[key],0)/judged.lineup.members.length),afterSettlement:keys.map(key=>
      members.reduce((sum,m)=>sum+Math.min(20,Math.max(0,m.attributes[key])),0)/members.length)};
  });
  assert.deepEqual(stage.judged.map(part=>part.value),stage.atAdjudication.map(mean=>Math.round(mean*100)/100));
  const expected={funds:evaluation.funds,squadPower:evaluation.squad.averageAbility,stageSkills:Math.min(...stage.judged.map(part=>part.value)),
    coreFans:evaluation.coreFans,fanTrust:evaluation.fanTrust};
  for (const [key,target] of Object.entries(expected)) {
    metrics[key]=await value(dialog,key);
    assert.equal(metrics[key],target,week+' '+key);
    const stat=dialog.locator('[data-dome-metric="'+key+'"]');
    const met=key==='stageSkills'?expected.stageSkills>=15:evaluation.checks[key];
    assert.equal(await stat.locator('[data-dome-gap]').innerText()==='已達標',met);
    if (week>4) assert.match(await stat.locator('[data-dome-change]').innerText(),/較上期/);
  }
  for (const part of stage.judged) {
    assert.equal(Number(await dialog.locator('[data-dome-component="'+part.key+'"] [data-dome-component-value]').innerText()),part.value);
  }
  const lineup=dialog.locator('[data-dome-lineup]');
  const summary= lineup.locator('summary');
  if (!(await lineup.evaluate(el=>el.open))) await summary.click();
  assert.deepEqual(await lineup.locator('[data-dome-member]').evaluateAll(nodes=>nodes.map(el=>el.dataset.domeMember)),evaluation.lineup.memberIds);
  const source=await dialog.locator('[data-dome-source]').innerText();
  assert.match(source,evaluation.lineup.source==='singles.currentProject'?/製作中單曲/:/最近發行單曲/);
  await summary.click();
  if([4,52].includes(week)) await page.screenshot({path:path.join(directory,'week-'+week+'.png')});
  await advance.click();
  await dialog.waitFor({state:'detached'});
  return {week,title,distance,metrics,stage,lineupSource:source};
}

export async function checkRestoredReview(page,row,directory) {
  await page.reload();
  await action(page,'next-briefing').waitFor();
  assert.equal(await report(page).count(),0);
  await tab(page,'journal').click();
  const replay=page.locator('[data-v2-action="replay-dome-review"][data-week="'+row.week+'"]');
  const archive=page.locator('details').filter({has:replay}).last();
  if (!(await archive.evaluate(el=>el.open))) await archive.locator(':scope > summary').click();
  await replay.click();
  const dialog=report(page);
  await dialog.waitFor();
  assert.equal(await dialog.getAttribute('data-dome-counting'),'false');
  assert.equal(await value(dialog,'funds'),row.evaluation.funds);
  await page.setViewportSize({width:390,height:844});
  const width=await dialog.evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth,width:innerWidth}));
  assert.ok(width.scroll<=width.width && width.client<=width.width);
  await page.screenshot({path:path.join(directory,'week-4-mobile.png')});
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.ok(await replay.evaluate(el=>el===document.activeElement));
  await page.setViewportSize({width:1180,height:860});
  await tab(page,'briefing').click();
}

export async function checkFinalJournal(page,directory) {
  await page.reload();
  await tab(page,'journal').click();
  const archiveLinks=page.locator('[data-v2-action="replay-dome-review"][data-week]');
  assert.equal(await archiveLinks.count(),13);
  const replay=page.locator('[data-v2-action="replay-dome-review"][data-week="52"]');
  const archive=page.locator('details').filter({has:replay}).last();
  if (!(await archive.evaluate(el=>el.open))) await archive.locator(':scope > summary').click();
  await replay.click();
  const dialog=report(page);
  await dialog.waitFor();
  const snapshot=await page.evaluate(()=>globalThis.akbCozyFacade.getDomeReviews().find(row=>row.week===52));
  const note=await dialog.locator('[data-dome-note]').innerText();
  if (snapshot.verdict==='win') {
    assert.ok(note.includes(snapshot.lineup.members[0].name));
    assert.match(note,/第一首歌嘅前奏/);
  } else assert.ok(note.includes(snapshot.lineup.title));
  await page.screenshot({path:path.join(directory,'week-52-journal.png')});
  await dialog.locator('[data-dome-advance]').click();
  await dialog.waitFor({state:'detached'});
  return note;
}
