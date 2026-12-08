import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const {chromium} = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://127.0.0.1:4196/';
const output = new URL('../output/playwright/theater-props/', import.meta.url);
await mkdir(output, {recursive: true});
const browser = await chromium.launch({channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true});
const errors = [], heard = new Set();
const room = new URL('theater-props.html', base).href;
const layouts = {foyer: 5, backstage: 4, event: 5, lobby: 4};
const screenshot = (page, name) => page.screenshot({path: fileURLToPath(new URL(name + '.png', output)), fullPage: true});
try {
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({viewport: {width, height: 900}, reducedMotion: 'reduce'});
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url() + ' ' + r.status()); });
    await page.addInitScript(() => {
      window.played = [];
      window.Audio = class extends Audio {
        constructor(...args) {
          super(...args);
          this.addEventListener('playing', () => window.played.push(this.src.split('/').pop()));
          this.addEventListener('error', () => window.played.push('error:' + this.src));
        }
      };
    });
    await page.goto(room);
    for (const [scene, count] of Object.entries(layouts)) {
      await page.locator('nav a[href="#' + scene + '"]').click();
      await page.locator('#tabletop[data-scene="' + scene + '"]').waitFor();
      const props = page.locator('#tabletop button');
      assert.equal(await props.count(), count);
      for (const button of await props.all()) {
        await button.scrollIntoViewIfNeeded();
        assert.equal(await button.evaluate(el => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return hit?.closest('button') === el;
        }), true, 'Obscured prop ' + await button.getAttribute('data-prop'));
        assert.ok(await button.evaluate(el => {
          const image = el.querySelector('img').getBoundingClientRect();
          const board = el.parentElement.getBoundingClientRect();
          return image.top >= board.top && image.bottom <= board.bottom + 1
            && image.left >= board.left - 1 && image.right <= board.right + 1;
        }), 'Sprite outside scene: ' + await button.getAttribute('data-prop'));
        const key = await button.getAttribute('data-prop');
        const steps = ['handshake', 'letter', 'silverLight'].includes(key) ? 3 : 2;
        for (let i = 0; i < steps; i++) {
          const events = await page.evaluate(() => played.length);
          await (i === 0 ? button : page.locator('#action')).click();
          await page.waitForFunction(before => played.length > before, events);
          await page.locator('#close-up img').evaluate(img => img.decode());
          assert.equal(await page.locator('.selected').getAttribute('data-prop'), key);
        }
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    const sounds = await page.evaluate(() => played);
    assert.ok(sounds.every(s => s.endsWith('.wav') && !s.startsWith('error:')));
    for (const s of sounds) heard.add(s);
    await page.goto(room + '#event');
    await page.locator('[data-prop="uchiwa"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#close-up img')?.src.endsWith('/uchiwa-back.png'));
    await page.locator('nav a[href="#lobby"]').click();
    await page.locator('[data-prop="silverLight"]').click();
    await page.locator('nav a[href="#event"]').click();
    await page.locator('#tabletop[data-scene="event"]').waitFor();
    assert.ok((await page.locator('#close-up img').getAttribute('src')).endsWith('/uchiwa-back.png'));
    await page.locator('#sound').click();
    const soundCount = await page.evaluate(() => played.length);
    await page.locator('#action').click();
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => played.length), soundCount);
    await page.reload();
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
    await page.locator('#sound').click();
    await page.locator('#tabletop img').first().evaluate(img => img.decode());
    if (width !== 320) await screenshot(page, 'event-' + width);
    if (width === 1440) {
      for (const scene of ['lobby', 'foyer', 'backstage']) {
        await page.locator('nav a[href="#' + scene + '"]').click();
        await page.locator('#tabletop[data-scene="' + scene + '"]').waitFor();
        await page.waitForLoadState('networkidle');
        await screenshot(page, scene + '-' + width);
      }
    }
    await page.close();
    console.log(width + 'px: passed all four scenes');
  }
  assert.equal(heard.size, 16);
  assert.deepEqual(errors, []);
  const local = await browser.newPage();
  await local.goto(new URL('../theater-props.html#event', import.meta.url).href);
  const badge = local.locator('[data-prop="badge"]');
  for (const [roll, sprite] of [[.1, 'badge-yellow'], [.9, 'badge-blue']]) {
    await local.evaluate(value => { Math.random = () => value; }, roll);
    await badge.click();
    await local.locator('#close-up img').evaluate(img => img.decode());
    assert.ok((await local.locator('#close-up img').getAttribute('src')).endsWith(sprite + '.png'));
    await badge.click();
  }
  await local.close();
  console.log('18 props, 16 playable WAVs, keyboard, mute and offline badge variants passed.');
} finally {
  await browser.close();
}
