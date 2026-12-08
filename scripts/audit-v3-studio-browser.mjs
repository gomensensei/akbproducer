import {unitSongs,unitLooks} from '../ui/v3/unitCatalogue.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const url=process.argv[2]??'http://127.0.0.1:4173/v3-avatar-preview.html';
const out='artifact/v3-roster/', errors=[], visits=[];
try{
  const page=await browser.newPage({viewport:{width:1180,height:800},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(url);
  const roster=page.locator('[data-member]'), rig=page.locator('[data-character]');
  await roster.waitFor();
  assert.equal(await roster.locator('option').count(),49);
  assert.equal(await roster.locator('optgroup[label="22期生"] option').count(),4);
  const stageMenu=page.locator('[data-show]');
  assert.equal(await stageMenu.locator('option:not([disabled])').count(),6);
  assert.equal(await page.locator('.studio-wardrobe button').count(),32);
  for(const [show,id] of [['69','mirai_check'],['76','theater_mt_opening'],['73','reset_stripe']]){
    await stageMenu.selectOption(show);
    assert.equal(await page.locator(`[data-outfit="${id}"]`).getAttribute('aria-pressed'),'true');
    assert.equal(await stageMenu.inputValue(),show);
  }
  const decoration=rig.locator('#outfitHairAccessory');
  await page.locator('[data-outfit="theater"]').click();
  const feather=await decoration.innerHTML();
  assert.ok(feather.includes('<path'));
  await page.locator('[data-outfit="concert_music"]').click();
  assert.ok((await decoration.innerHTML()).includes('<path'));
  assert.notEqual(await decoration.innerHTML(),feather);
  await page.locator('[data-accessory]').uncheck();
  assert.equal(await decoration.innerHTML(),'');
  await page.locator('[data-accessory]').check();
  await page.locator('[data-outfit="mv_other"]').click();
  assert.equal(await decoration.innerHTML(),'');
  assert.ok(await page.locator('[data-accessory]').isDisabled());
  await page.locator('[data-outfit="theater"]').click();
  assert.equal(await decoration.innerHTML(),feather);
  const songMenu=page.locator('[data-unit-song]'),variantMenu=page.locator('[data-unit-look]');
  for(const song of unitSongs){
    await songMenu.selectOption(song.key);
    assert.equal(await variantMenu.locator('option').count(),song.looks.length);
    for(const id of song.looks){
      await variantMenu.selectOption(id);
      assert.ok((await page.locator('[data-costume-name]').textContent()).includes(song.label));
      if(unitLooks[id].evidence){
        const links=await page.locator('[data-unit-evidence] a').evaluateAll(nodes=>nodes.map(n=>n.href));
        assert.deepEqual(links,unitLooks[id].evidence.refs.map(([,url])=>new URL(url).href));
      }
      assert.equal(await decoration.locator('path,ellipse').count()>0,!!unitLooks[id].hat);
      if(unitLooks[id].hat){
        const old=await rig.locator('#hairFront').innerHTML();
        await page.locator('[data-accessory]').uncheck();
        assert.equal(await decoration.innerHTML(),'');
        assert.equal(await rig.locator('#hairFront').innerHTML(),old);
        await page.locator('[data-accessory]').check();
      }
    }
  }
  await songMenu.selectOption('resistance');
  for(const [member,id] of [['14','u73_resistance_2'],['10','u73_resistance_3']]){
    await roster.selectOption(member);
    assert.equal(await variantMenu.inputValue(),id);
    assert.match(await page.locator('[data-unit-credit]').innerText(),/本人有此款記錄/);
  }
  await songMenu.selectOption('wimbledon');
  await roster.selectOption('1');
  assert.equal(await variantMenu.inputValue(),'u74_wimbledon_1');
  await variantMenu.selectOption('u74_wimbledon_3');
  assert.ok((await page.locator('[data-unit-credit]').innerText()).startsWith('試穿'));
  await songMenu.selectOption('reply');
  await roster.selectOption('54');
  assert.ok((await page.locator('[data-unit-credit]').innerText()).includes('本人有此款記錄'));
  await page.locator('[data-outfit="theater"]').click();
  const newAccessories=new Set();
  for(const id of ['theater_popstar','theater_mt','mv_sukiish']){
    await page.locator(`[data-outfit="${id}"]`).click();
    newAccessories.add(await decoration.innerHTML());
    assert.ok(await decoration.locator('path').count()>0);
    await page.locator('[data-accessory]').uncheck();
    assert.equal(await decoration.innerHTML(),'');
    assert.equal(await rig.locator('#wingsAndTrain').count(),id==='theater_mt'?1:0);
    await page.locator('[data-accessory]').check();
  }
  assert.equal(newAccessories.size,3);
  await page.locator('[data-outfit="theater_mt_opening"]').click();
  assert.equal(await rig.locator('#wingsAndTrain').count(),0);
  assert.ok(await page.locator('[data-accessory]').isDisabled());
  assert.equal(await decoration.innerHTML(),'');
  await page.locator('[data-action="wave"]').click();
  await page.locator('[data-progress]').fill('550');
  assert.ok(await rig.locator('#wavingForearm path[fill="#d1ae61"]').count()>=3);
  const promGroups={'#f39b60':[25,38,46],'#e77aa4':[24,30,42],'#75c8de':[5,8,33],
    '#40ac96':[6,20,34],'#818acb':[14,18,32,40]};
  const roomLooks=new Set();
  for(const [color,ids] of Object.entries(promGroups))for(const id of ids){
    await roster.selectOption(String(id));
    await page.locator('[data-outfit="mv_sukiish"]').click();
    assert.equal(await rig.locator('#skirt path').first().getAttribute('fill'),color);
    await page.locator('[data-outfit="mv_sukiish_room"]').click();
    roomLooks.add(await rig.locator('#skirt').innerHTML()+await rig.locator('#bodice').innerHTML());
  }
  assert.equal(roomLooks.size,16);
  for(const id of await roster.locator('option').evaluateAll(os=>os.map(o=>o.value))){
    await roster.selectOption(id);
    const name=await roster.locator('option:checked').innerText();
    assert.equal(await page.locator('[data-name]').innerText(),name);
    assert.ok(await rig.locator('#hairFront path').count()>1);
    visits.push([id,name]);
  }
  for(const key of ['reaction','outfit','action']){
    const controls=page.locator(`button[data-${key}]`);
    for(const button of await controls.all()){
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'),'true');
      assert.equal(await controls.evaluateAll(bs=>bs.filter(b=>b.getAttribute('aria-pressed')==='true').length),1);
    }
  }
  await roster.selectOption('54');
  await page.locator('[data-action="nod"]').click();
  await page.locator('[data-progress]').fill('0');
  const readPose=()=>rig.evaluate(svg=>[
    svg.querySelector('#head').getAttribute('transform'),
    svg.querySelector('#hairFront path').getAttribute('d'),
    svg.querySelector('#nose').getAttribute('transform'),
    svg.querySelector('#mouth').getAttribute('transform'),
  ]);
  const upright=await readPose();
  await page.locator('[data-progress]').fill('380');
  const down=await readPose();
  assert.ok(upright[0].includes('scale('));
  assert.equal(upright[0].match(/scale\([^)]+\)/)[0],down[0].match(/scale\([^)]+\)/)[0]);
  for(const i of [1,2,3])assert.notEqual(upright[i],down[i]);
  await page.locator('[data-progress]').fill('1000');
  assert.deepEqual(await readPose(),upright);
  await page.locator('[data-reaction="pleased"]').click();
  await page.locator('[data-outfit="theater"]').click(); await page.locator('[data-accessory]').check();
  assert.ok(await rig.locator('#outfitHairAccessory path').count()>0);
  await page.locator('[data-outfit="training"]').click();
  assert.equal(await rig.locator('#outfitHairAccessory > *').count(),0);
  await page.locator('[data-outfit="theater"]').click();
  await page.locator('[data-action="wave"]').click();
  assert.equal(await page.evaluate(()=>akbAvatarStudio.getState().playing),false);
  await page.locator('[data-progress]').fill('600');
  assert.equal(await page.evaluate(()=>akbAvatarStudio.getState().progress),.6);
  await page.locator('[data-play]').click();
  await page.waitForFunction(()=>akbAvatarStudio.getState().progress!==.6);
  await page.locator('[data-play]').click();
  const before=await page.evaluate(()=>akbAvatarStudio.getState().progress);
  await page.waitForTimeout(140);
  assert.equal(await page.evaluate(()=>akbAvatarStudio.getState().progress),before);
  await page.locator('[data-progress]').fill('590');
  assert.ok(await rig.locator('#wavingForearm path').count()>0);
  await page.screenshot({path:out+'studio-desktop.png',fullPage:true});
  for(const width of [390,320]){
    await page.setViewportSize({width,height:800});
    await roster.selectOption('56');await page.locator('[data-outfit="training"]').click();
    await page.locator('[data-action="blink"]').click();await page.locator('[data-progress]').fill('500');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:out+`studio-${width}.png`,fullPage:true});
  }
  await page.goto(url+'?outfit=training&member=40');
  await rig.locator('#surname path').waitFor();
  assert.equal(await roster.inputValue(),'40');
  const ito=await rig.locator('#surname path').getAttribute('d');
  await roster.selectOption('54');
  assert.notEqual(await rig.locator('#surname path').getAttribute('d'),ito);
  await page.locator('[data-action="wave"]').click();
  await page.locator('[data-progress]').fill('550');
  assert.ok(await rig.locator('#wavingForearm path').count()>=5);
  await page.goto(url+'?legacy=1');await page.locator('[data-av3-modular-rig]').waitFor();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(url);await page.waitForFunction(()=>globalThis.akbAvatarStudio?.getState().progress>.01);
  assert.deepEqual(errors,[]);
  await writeFile(out+'browser-audit.json',JSON.stringify({url,members:visits.length,generation22:visits.slice(-4),viewports:[1180,390,320],normalMotion:true,reducedMotion:true,legacyPreview:true,errors},null,2));
  console.log('Verified 49 options, 22nd generation, outfit headwear, all controls, playback, reduced motion, 3 viewports and legacy preview.');
}finally{await browser.close();}
