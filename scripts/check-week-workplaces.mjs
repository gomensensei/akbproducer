import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://127.0.0.1:4199/';
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', args: ['--no-proxy-server'] });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: {width, height: 900} });
    page.setDefaultTimeout(18000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
    await page.addInitScript(() => {
      window.sounds = [];
      window.Audio = class extends Audio {
        constructor(...args) {
          super(...args);
          this.addEventListener('playing', () => sounds.push(this.src.split('/').pop()));
        }
      };
    });
    const act = name => page.locator('[data-v2-action="' + name + '"]').first();
    async function resolveAndOpenCinema() {
      await act('resolve-week').click();
      const episodeExit = page.locator('.episode-screen [data-exit]');
      await episodeExit.or(page.locator('.week-cinema')).first().waitFor({timeout:90000});
      if (await episodeExit.isVisible()) {
        await episodeExit.click();
        await act('replay-week').click();
      }
    }
    const click = selector => page.locator(selector).first().click();
    const played = name => page.waitForFunction(sound => sounds.includes(sound + '.wav'), name);
    async function fit() {
      assert.ok(await page.evaluate(() => {
        const board = document.querySelector('[data-v2-content-board]');
        return document.documentElement.scrollWidth <= innerWidth && board.scrollWidth <= board.clientWidth + 1;
      }), 'horizontal overflow at ' + width);
    }
    try {
      await page.goto(new URL('legacy.html', base).href);
      await page.waitForURL('**/index.html?mode=full-week');
      await act('open-disclaimer').click();
      await page.locator('[data-v2-disclaimer]').check();
      await act('accept-disclaimer').click();
      while (await act('next-dialogue').isVisible()) await act('next-dialogue').click();
      await page.locator('[data-v2-producer-name]').fill('測試');
      await act('choose-playstyle').click();
      await act('submit-setup').click();
      await act('enter-shell-free').waitFor();
      await page.evaluate(async () => {
        const {upsertScheduleEntry} = await import('./resolver/scheduleResolver.js');
        upsertScheduleEntry(window.akbRuntimeV2.getState(), {
          id:'qa-existing-job', source:'booking', kind:'job', subtype:'tv', title:'已確認訪問',
          dateKey:'2026-07-02', memberIds:['1'], castSize:1, status:'scheduled',
        });
      });
      if (process.env.AKB_STAGE_REVIEW) await page.evaluate(async () => {
        const {runCrisisPhase,CRISIS_EVENT_CATALOG,ensureCrisisState} = await import('./engine/crisisEngine.js');
        const game = window.akbRuntimeV2.getState();
        ensureCrisisState(game);
        game.members.byId['1'].status.graduationRisk = 55;
        for (const event of CRISIS_EVENT_CATALOG) if (event.id !== 'CRS_BKS_007') game.flags.crisisFlags.cooldowns[event.id] = 1;
        runCrisisPhase(game,{rng:{next:()=>0,pick:rows=>rows[0],chance:()=>true}});
      });
      await act('enter-shell-free').click();
      await act('start-plan').waitFor();
      await click('.v2-brief-note [data-v2-action="open-pulse"]');
      await played('message-buzz');
      await click('[data-section="growth"]');
      await click('[data-tab="training"]');
      await played('practice-count');
      await act('management-plan').click();
      await click('[data-member-picker="focusMemberId"] > summary');
      await page.locator('[data-member-picker="focusMemberId"] [data-member-id]').nth(1).click();
      const advanced = page.locator('[data-v2-advanced]');
      if (!await advanced.evaluate(el => el.open)) await advanced.locator(':scope > summary').click();
      const menu = advanced.locator('[data-advanced-choice]');
      const panelIds = await menu.locator('option').evaluateAll(options => options.map(o => o.value).filter(Boolean));
      for (const panel of panelIds) {
        await menu.selectOption(panel);
        assert.equal(await advanced.locator(':scope > [data-work-panel]:visible').count(),1);
        await fit();
      }
      assert.ok(!panelIds.some(key => key.includes('招募')));
      const field = key => page.locator('[data-v2-plan-field="' + key + '"]');
      await field('headlineActivityId').selectOption('light');
      await field('supportActionId').selectOption('routine');
      await click('[data-section="business"]');
      await click('[data-tab="goods"]');
      await click('.v2-samples > summary');
      await click('[data-prop="photo"]');
      await played('photo-flick');
      assert.match(await page.locator('[data-prop="photo"] img').getAttribute('src'), /photo-back/);
      await fit();
      await page.screenshot({animations:'disabled', path: join(tmpdir(), 'akb-works-goods-' + width + '.png')});
      await act('toggle-sound').click();
      const count = await page.evaluate(() => sounds.length);
      await click('[data-prop="badge"]');
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => sounds.length), count);
      await act('toggle-sound').click();
      await act('sample-project').click();
      await click('[data-member-picker="goodsMember"] > summary');
      await page.locator('[data-member-picker="goodsMember"] [data-member-id]').nth(2).click();
      assert.equal(await page.locator('[data-v2-goods-plan]').isChecked(),true);
      await click('[data-section="business"]');
      await click('[data-tab="promotion"]');
      await played('studio-slate');
      if (await page.locator('[data-work="career"]').isVisible()) {
        await click('[data-work="career"]');
        await page.locator('[data-member-picker="career"] [data-member-id]').nth(1).waitFor();
        await click('[data-section="business"]');
      }
      await act('management-plan').click();
      await page.locator('[data-v2-content]').selectOption('YouTube');
      await click('[data-section="business"]');
      await click('[data-tab="live"]');
      await played('stage-call');
      await act('management-plan').click();
      const date = page.locator('[data-v2-live-date]');
      await date.selectOption({index: 1});
      await click('[data-member-picker="liveCast"] [data-size="16"]');
      const castPicker = page.locator('[data-member-picker="liveCast"]');
      const picked = () => castPicker.locator('[data-member-id][aria-pressed="true"]').evaluateAll(nodes => nodes.map(n => n.dataset.memberId));
      const firstCast = await picked();
      assert.ok(firstCast.includes('1'));
      await date.selectOption('2026-07-02');
      const available = await castPicker.locator('[data-member-id]:not([data-unavailable])').evaluateAll(nodes => nodes.map(n => n.dataset.memberId));
      const retained = firstCast.filter(id => available.includes(id));
      assert.ok(!retained.includes('1'));
      assert.deepEqual(await picked(),retained);
      await castPicker.locator('[data-size="16"]').click();
      assert.equal((await picked()).length,16);
      await date.selectOption('2026-07-01');
      if ((await picked()).length < 16) await castPicker.locator('[data-size="16"]').click();
      const selectedHost = () => castPicker.locator('[data-member-id][aria-pressed="true"]').nth(2).getAttribute('data-member-name');
      const host16 = await selectedHost();
      await page.locator('[data-setlist]').fill(['overture','初日','MC：'+host16,'未来の扉','アンコール','約束よ'].join('\n'));
      await act('save-show').click();
      await date.selectOption({index:1});
      await page.locator('[data-live-size]').selectOption('8');
      await click('[data-member-picker="liveCast"] [data-size="8"]');
      const host8 = await selectedHost();
      await page.locator('[data-setlist]').fill(['RESET','心の端のソファー','MC：'+host8,'引っ越しました','安可','草原の奇跡'].join('\n'));
      await click('[data-section="business"]');
      await click('[data-tab="single"]');
      await act('management-plan').click();
      await page.locator('[data-v2-single-title]').fill('テストの春');
      await click('[data-member-picker="singleCast"] [data-size="16"]');
      await click('[data-member-picker="singleCast"] [data-size="18"]');
      await click('[data-member-picker="singleCenter"] > summary');
      const center = page.locator('[data-member-picker="singleCenter"] [data-member-id]').nth(2);
      const centerName = await center.getAttribute('data-member-name');
      const firstCenter = await center.getAttribute('data-member-id');
      await center.click();
      await click('[data-section="growth"]');
      await click('[data-tab="facilities"]');
      await act('management-plan').click();
      await page.locator('[data-v2-facility]').nth(1).check();
      assert.equal(await field('headlineActivityId').inputValue(), 'light');
      assert.equal(await field('supportActionId').inputValue(), 'routine');
      await click('[data-section="members"]');
      const rosterMember = page.locator('[data-roster-key]').nth(1);
      await rosterMember.locator(':scope > summary').click();
      await rosterMember.locator('[data-v2-action="roster-focus"]').click();
      assert.equal(await field('headlineActivityId').inputValue(),'light');
      assert.equal(await field('supportActionId').inputValue(),'routine');
      assert.equal(await page.locator('[data-member-picker="singleCast"] [aria-pressed="true"]').count(),18);
      if (process.env.AKB_STAGE_REVIEW) {
        await click('[data-tab="pulse"]');
        const riskLink = page.locator('[data-v2-action="pulse-followup"][data-key="gradId"][data-id="1"]');
        const riskGroup = page.locator('details').filter({has:riskLink}).last();
        if (!await riskGroup.evaluate(panel => panel.open)) await riskGroup.locator(':scope > summary').click();
        await riskLink.click();
        assert.equal(await page.locator('[data-member-picker="gradId"] [data-member-id="1"]').getAttribute('aria-pressed'),'true');
        await click('[data-tab="pulse"]');
        await page.locator('[data-v2-action="pulse-followup"][data-key="crisis"]').filter({hasText:'冷氣溫度大戰'}).click();
        await page.locator('[data-work-panel]:visible [data-v2-crisis][value="rejected"]').check();
        assert.equal(await field('headlineActivityId').inputValue(),'light');
        assert.equal(await page.locator('[data-member-picker="singleCast"] [aria-pressed="true"]').count(),18);
      }
      // Seed inbound letters on an isolated save so all three decisions have deterministic coverage.
      await page.evaluate(() => {
        const game = window.akbRuntimeV2.getState();
        ['tvVariety','magazine','radio'].forEach((format,index) => game.schedules.inbox.push({
          id:'qa-' + format, title:'工作測試 ' + format, source:'externalInvite', kind:'job',
          subtype:['tv','magazine','radio'][index], memberIds:[game.members.allIds[index + 9]], castSize:1,
          dateKey:game.meta.date, status:'scheduled', metadata:{networkLabel:'編輯部',externalFormat:format,fee:50000},
        }));
      });
      await act('preview-plan').click();
      await act('resolve-week').waitFor({timeout: 90000});
      const show = page.locator('.v2-activity-comparison article').filter({hasText:'アンコール'}).first();
      assert.match(await show.innerText(), /overture.*MC.*アンコール/s);
      const members = await show.locator('[data-performer-id]').allTextContents();
      assert.equal(members.length, 16);
      assert.equal(await page.locator('.v2-activity-comparison article').filter({hasText:'RESET'}).first().locator('[data-performer-id]').count(),8);
      const single = page.locator('.v2-activity-comparison article').filter({hasText:'單曲企劃'}).first();
      assert.equal(await single.locator('[data-performer-id]').count(), 18);
      assert.match(await single.locator('li:has(.v2-center-mark)').innerText(), new RegExp(centerName));
      assert.ok(await page.locator('.v2-activity-comparison').getByText('設施升級', {exact:true}).count());
      assert.ok(await page.locator('.v2-activity-comparison').getByText('官方頻道拍攝', {exact:true}).count());
      const lineupIds = node => node.locator('[data-performer-id]').evaluateAll(items => items.map(el => el.dataset.performerId).sort());
      const albumOne = await lineupIds(single);
      let albumTwo, secondCenter;
      await fit();
      assert.match(await page.locator('.v2-content-board').textContent(), /襟章/);
      await resolveAndOpenCinema();
      const cinema = page.locator('.week-cinema');
      await cinema.locator('[data-actor]').first().waitFor();
      await cinema.locator('[data-pause]').click();
      await cinema.locator('[data-next]').click();
      assert.match(await cinema.locator('[data-title]').innerText(), /隊員訓練/);
      const groupOne = await cinema.locator('[data-actor]').evaluateAll(imgs => imgs.map(img => img.alt));
      await cinema.locator('[data-group]').click();
      assert.equal(await cinema.locator('[data-actor]').count(),6);
      assert.ok((await cinema.locator('[data-actor]').evaluateAll(imgs => imgs.map(img => img.alt))).every(name => !groupOne.includes(name)));
      if (process.env.AKB_SETLIST_REVIEW) {
        const shows = [[16,host16,'overture','初日','未来の扉','約束よ'],[8,host8,'RESET','心の端のソファー','引っ越しました','草原の奇跡']];
        for (const [count,host,first,second,third,encore] of shows) {
          const code = cinema.locator('[data-cue-code]'), title = cinema.locator('[data-cue-title]');
          const next = () => cinema.locator('[data-next]').click();
          for (let i=0; i<20 && !(await code.isVisible() && await code.textContent() === 'M1' && await title.textContent() === first); i++) await next();
          assert.equal(await title.textContent(),first);
          const cast = await cinema.locator('[data-position-rows] button').evaluateAll(buttons => buttons.map(b => b.dataset.member).sort());
          assert.equal(new Set(cast).size,count);
          let lastMarks;
          for (const [type,label] of [['M1',first],['M2',second],['MC',host],['M3',third],['ENCORE','觀眾安可呼聲'],['EN1',encore],['FIN','謝幕']]) {
            if (['M2','MC','ENCORE'].includes(type)) await cinema.locator('[data-pause]').click();
            if (type !== 'M1') await next();
            assert.equal(await code.textContent(),type);
            if (type === 'M2') {
              await page.waitForFunction(() => [...document.querySelectorAll('.week-ensemble img')].some(img =>
                img.getAnimations().some(animation => ['left','bottom'].includes(animation.transitionProperty))));
              await cinema.locator('[data-pause]').click();
            }
            if (type === 'MC') {
              await cinema.locator('.walking-to-mic').waitFor();
              await cinema.locator('.week-mic-stand').waitFor();
              await cinema.locator('img.on-mic').waitFor();
              assert.equal(await cinema.locator('img.on-mic').getAttribute('alt'),host);
              assert.equal(await cinema.locator('[data-position-rows] button.on-mic span').textContent(),host);
              await cinema.locator('[data-pause]').click();
            }
            if (type === 'ENCORE') {
              await played('encore-audience');
              assert.ok(await cinema.locator('.week-audience').evaluate(crowd => crowd.getAnimations({subtree:true}).length > 0));
              await cinema.locator('[data-pause]').click();
            }
            assert.ok((await title.textContent()).includes(label));
            assert.deepEqual(await cinema.locator('[data-actor]').evaluateAll(images => images.map(img => img.dataset.actor).sort()),cast);
            const marks = await cinema.locator('[data-pin]').evaluateAll(pins => Object.fromEntries(pins.map(p => [p.dataset.pin,[p.style.left,p.style.bottom,p.textContent]])));
            if (type === 'M1') {
              await cinema.locator('[data-pin]').first().click();
              assert.equal(await cinema.locator('[data-track-label]').isVisible(),true);
              assert.equal(await cinema.locator('[data-position-rows] [aria-pressed="true"]').count(),1);
            }
            if (lastMarks && type === 'M2') assert.ok(cast.every(id => marks[id][0] !== lastMarks[id][0] || marks[id][1] !== lastMarks[id][1]));
            if (lastMarks) assert.ok(cast.every(id => marks[id][2] === lastMarks[id][2]));
            lastMarks = marks;
            assert.ok(await cinema.evaluate(dialog => {
              const stage = dialog.querySelector('.week-stage').getBoundingClientRect();
              const labels = [...dialog.querySelectorAll('[data-pin]')].map(n => n.getBoundingClientRect());
              return dialog.scrollWidth <= dialog.clientWidth+1 && labels.every((a,i) =>
                a.left >= stage.left && a.right <= stage.right && a.top >= stage.top && a.bottom <= stage.bottom &&
                labels.slice(i+1).every(b => a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top));
            }),'overlapping or clipped position labels');
            if (type === 'M2') {
              const tracked = cinema.locator('[data-position-rows] [aria-pressed="true"]');
              assert.equal(await tracked.count(),1);
              await tracked.click();
              assert.equal(await cinema.locator('[data-track-label]').isVisible(),false);
            }
            if (type === 'M2' || type === 'MC') {
              await cinema.locator('[data-actor]').evaluateAll(images => Promise.all(images.map(image => image.decode())));
              await cinema.screenshot({path:join(tmpdir(),'setlist-'+count+'-'+width+'-'+type+'.png')});
            }
          }
        }
        assert.equal(await page.evaluate(() => sounds.filter(s => s === 'encore-audience.wav').length),2);
        await cinema.locator('[data-finish]').click();
        await page.reload();
        await act('replay-week').click();
        await cinema.locator('[data-actor]').first().waitFor();
        await cinema.locator('[data-pause]').click();
        for(let i=0;i<12 && await cinema.locator('[data-cue-title]').textContent() !== '初日';i++) await cinema.locator('[data-next]').click();
        assert.equal(await cinema.locator('[data-cue-title]').textContent(),'初日');
        assert.equal(await cinema.locator('[data-pin]').count(),16);
        assert.deepEqual(errors,[]);
        console.log(width+'px: both cast sizes, song order, moves, MC handoff, encore audio, names, pins and saved replay passed');
        continue;
      }
      for(let i=0;i<14 && await cinema.locator('[data-beat]').innerText() !== '全員走位';i++) await cinema.locator('[data-next]').click();
      assert.equal(await cinema.locator('[data-actor]').count(),16);
      assert.equal(await cinema.locator('[data-group]').isVisible(),false);
      await cinema.locator('[data-actor]').evaluateAll(images => Promise.all(images.map(img => img.decode())));
      await cinema.screenshot({path:join(tmpdir(),'week-stage-'+width+'.png')});
      await cinema.locator('[data-finish]').click();
      await act('next-briefing').waitFor({timeout: 90000});
      assert.match(await show.innerText(), /實際.*overture.*アンコール/s);
      assert.deepEqual(await show.locator('[data-performer-id]').allTextContents(), members);
      if (process.env.AKB_STAGE_REVIEW) {
        const crisis = page.locator('.v2-activity-comparison article').filter({hasText:'冷氣溫度大戰'});
        assert.equal(await crisis.locator('dd').nth(0).textContent(),await crisis.locator('dd').nth(1).textContent());
        assert.match(await crisis.innerText(),/22/);
        console.log(width + 'px: member and crisis deep links, matching outcome, stage blocking and groups verified');
        continue;
      }
      assert.equal(await single.locator('[data-performer-id]').count(), 18);
      assert.match(await single.locator('li:has(.v2-center-mark)').innerText(), new RegExp(centerName));
      await fit();
      await act('toggle-sound').click();
      await page.reload();
      await act('next-briefing').waitFor();
      assert.equal(await act('toggle-sound').getAttribute('aria-pressed'), 'false');
      await click('[data-section="business"]');
      await click('[data-tab="live"]');
      await page.locator('.v2-workplace-heading img').evaluate(img => img.decode());
      await page.screenshot({animations:'disabled', path: join(tmpdir(), 'akb-works-show-' + width + '.png')});
      const record = page.locator('.v2-management details').filter({hasText:'overture'}).first();
      await record.locator('summary').click();
      assert.match(await page.locator('.v2-management').innerText(), /overture.*MC.*アンコール/s);
      assert.equal(await record.locator('[data-performer-id]').count(), 16);
      for (let week = 2; week <= 17; week++) {
        await click('[data-section="hq"]');
        await act('next-briefing').click();
        await act('start-plan').click();
        await click('[data-member-picker="focusMemberId"] > summary');
        await page.locator('[data-member-picker="focusMemberId"] [data-member-id]').nth(1).click();
        await field('headlineActivityId').selectOption('light');
        await field('supportActionId').selectOption('routine');
        if (week === 6) {
          await click('[data-section="business"]');
          await click('[data-tab="single"]');
          await act('management-plan').click();
          const archive = page.locator('.v2-release-archive');
          await archive.locator(':scope > summary').click();
          await archive.locator('[data-release-id] > summary').click();
          assert.deepEqual(await lineupIds(archive),albumOne);
          await act('reuse-single-roster').click();
          assert.equal(await page.locator('[data-member-picker="singleCenter"] [aria-pressed="true"]').getAttribute('data-member-id'),firstCenter);
          const group = page.locator('[data-member-picker="singleCast"]');
          await group.locator('[data-v2-action="remove-member"][data-value="' + firstCenter + '"]').click();
          const fresh = group.locator('[data-member-id][aria-pressed="false"]').last();
          secondCenter = await fresh.getAttribute('data-member-id');
          assert.ok(!albumOne.includes(secondCenter));
          await fresh.click();
          await click('[data-member-picker="singleCenter"] > summary');
          await click('[data-member-picker="singleCenter"] [data-member-id="' + secondCenter + '"]');
          await page.locator('[data-v2-single-title]').fill('次のステージ');
          albumTwo = [...albumOne.filter(id => id !== firstCenter),secondCenter].sort();
        }
        if (week === 2) {
          await click('[data-tab="pulse"]');
          await click('[data-v2-action="pulse-followup"][data-id="qa-tvVariety"]');
          assert.equal(await page.locator('[data-offer="qa-tvVariety"]').isVisible(),true);
          assert.equal(await field('headlineActivityId').inputValue(),'light');
          for (const format of ['tvVariety','magazine','radio']) {
            await page.locator('[data-advanced-choice]').selectOption('qa-' + format);
            await page.locator('[data-offer="qa-' + format + '"]').selectOption(format === 'radio' ? 'rejected' : 'accepted');
          }
        }
        await act('preview-plan').click();
        await act('resolve-week').waitFor({timeout:90000});
        assert.deepEqual(await lineupIds(single),week < 6 ? albumOne : albumTwo);
        const expectedCenter = week < 6 ? firstCenter : secondCenter;
        assert.equal(await single.locator('[data-performer-id]:has(.v2-center-mark)').getAttribute('data-performer-id'),expectedCenter);
        await resolveAndOpenCinema();
        const film = page.locator('.week-cinema');
        await film.locator('[data-finish]').waitFor({timeout:90000});
        if (week === 2) {
          await film.locator('[data-actor]').first().waitFor();
          await film.locator('[data-pause]').click();
          const scenes = [];
          for (;;) {
            const title = await film.locator('[data-title]').innerText();
            if (title.includes('工作測試')) {
              assert.equal(await film.locator('[data-actor]').count(),1);
              scenes.push(title);
            }
            if (await film.locator('[data-next]').innerText() === '完成') break;
            await film.locator('[data-next]').click();
          }
          assert.deepEqual(scenes.sort(),['工作測試 magazine','工作測試 tvVariety']);
        }
        if (week === 3) {
          await film.locator('[data-pause]').click();
          for (let i=0; i<24 && !(await film.locator('[data-title]').innerText()).includes('MV'); i++) {
            if (await film.locator('[data-next]').innerText() === '完成') break;
            await film.locator('[data-next]').click();
          }
          assert.match(await film.locator('[data-title]').innerText(), /MV/);
          assert.equal(await film.locator('[data-actor]').count(),18);
        }
        await film.locator('[data-finish]').click();
        assert.deepEqual(await lineupIds(single),week < 6 ? albumOne : albumTwo);
        assert.equal(await single.locator('[data-performer-id]:has(.v2-center-mark)').getAttribute('data-performer-id'),expectedCenter);
        if (week === 3 || week === 8 || week === 15) {
          await page.reload();
          await act('next-briefing').waitFor();
          assert.deepEqual(await lineupIds(single),week < 6 ? albumOne : albumTwo);
        }
        await click('[data-section="business"]');
        await click('[data-tab="goods"]');
        assert.match(await page.locator('.v2-management').innerText(), /襟章/);
      }
      assert.match(await page.locator('.v2-management').innerText(), /已售 [1-9][\d,]* 件/);
      await page.reload();
      await click('[data-section="business"]');
      await click('[data-tab="goods"]');
      assert.match(await page.locator('.v2-management').innerText(), /已售 [1-9][\d,]* 件/);
      await click('[data-tab="single"]');
      const albums = page.locator('.v2-release-archive');
      await albums.locator(':scope > summary').click();
      for (const [title,members,expected] of [['テストの春',albumOne,firstCenter],['次のステージ',albumTwo,secondCenter]]) {
        const release = albums.locator('[data-release-id]').filter({hasText:title});
        await release.locator('summary').click();
        assert.deepEqual(await lineupIds(release),members);
        assert.equal(await release.locator('[data-performer-id]:has(.v2-center-mark)').getAttribute('data-performer-id'),expected);
        assert.match(await release.locator('summary').innerText(),/[1-9][\d,]* 張/);
      }
      assert.deepEqual(errors, []);
      console.log(width + 'px: 17 weeks passed: dated shows, ensemble and MV, work offers, goods sales and two released lineups after reload');
    } catch (error) {
      console.error(errors, (await page.locator('body').innerText()).slice(-3200));
      throw error;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
