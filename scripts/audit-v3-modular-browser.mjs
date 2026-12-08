#!/usr/bin/env node

import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const reactions = ['neutral', 'pleased', 'worried'];
const outfits = ['handshake_tv', 'training', 'concert_music', 'theater', 'mv_other'];
const motionModes = ['no-preference', 'reduce'];
const outputRoot = path.resolve(process.argv[2] ?? 'artifact/v3-rig-audit/revised');
const url = process.argv[3] ?? 'http://127.0.0.1:4173/v3-avatar-preview.html';
const results = [];
const consoleErrors = [];

for (const directory of ['desktop-normal', 'desktop-reduce', 'mobile-390', 'mobile-360', 'mobile-320']) {
  await mkdir(path.join(outputRoot, directory), { recursive: true });
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
});
try {
  for (const motionMode of motionModes) {
    const context = await browser.newContext({
      viewport: { width: 1100, height: 1100 },
      deviceScaleFactor: 1,
      reducedMotion: motionMode,
    });
    const page = await context.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(`${motionMode}: ${message.text()}`);
    });
    page.on('pageerror', (error) => consoleErrors.push(`${motionMode}: ${error.message}`));

    const legacyUrl = new URL(url);
    legacyUrl.searchParams.set('legacy', '1');
    legacyUrl.searchParams.set('qa', `${motionMode}-${Date.now()}`);
    await page.goto(legacyUrl.href, { waitUntil: 'load' });
    await page.waitForSelector('[data-av3-modular-rig]');
    await waitForImages(page);

    for (const reaction of reactions) {
      await page.locator(`[data-avatar-reaction="${reaction}"]`).click();
      for (const outfit of outfits) {
        await page.locator(`[data-avatar-outfit="${outfit}"]`).click();
        await waitForImages(page);
        const state = await inspectState(page, reaction, outfit);
        const directory = motionMode === 'reduce' ? 'desktop-reduce' : 'desktop-normal';
        const screenshot = path.join(outputRoot, directory, `${reaction}-${outfit}.png`);
        await page.screenshot({ path: screenshot, fullPage: true, animations: 'disabled' });
        results.push({ viewportLabel: directory, reaction, outfit, screenshot, ...state });
      }
    }

    if (motionMode === 'no-preference') {
      await page.setViewportSize({ width: 390, height: 844 });
      for (const reaction of reactions) {
        await page.locator(`[data-avatar-reaction="${reaction}"]`).click();
        for (const outfit of outfits) {
          await page.locator(`[data-avatar-outfit="${outfit}"]`).click();
          await waitForImages(page);
          const state = await inspectState(page, reaction, outfit);
          const screenshot = path.join(outputRoot, 'mobile-390', `${reaction}-${outfit}.png`);
          await page.screenshot({ path: screenshot, fullPage: true, animations: 'disabled' });
          results.push({ viewportLabel: 'mobile-390', reaction, outfit, screenshot, ...state });
        }
      }

      for (const sample of [
        { directory: 'mobile-360', width: 360, height: 800, reaction: 'pleased', outfit: 'theater' },
        { directory: 'mobile-320', width: 320, height: 700, reaction: 'worried', outfit: 'mv_other' },
      ]) {
        await page.setViewportSize({ width: sample.width, height: sample.height });
        await page.locator(`[data-avatar-reaction="${sample.reaction}"]`).click();
        await page.locator(`[data-avatar-outfit="${sample.outfit}"]`).click();
        await waitForImages(page);
        const state = await inspectState(page, sample.reaction, sample.outfit);
        const screenshot = path.join(outputRoot, sample.directory, `${sample.reaction}-${sample.outfit}.png`);
        await page.screenshot({ path: screenshot, fullPage: true, animations: 'disabled' });
        results.push({ viewportLabel: sample.directory, reaction: sample.reaction, outfit: sample.outfit, screenshot, ...state });
      }
    }

    await context.close();
  }
} finally {
  await browser.close();
}

const audit = {
  url,
  generatedAt: new Date().toISOString(),
  screenshots: results.length,
  failures: results.flatMap((result) => result.failures.map((failure) => ({
    viewport: result.viewportLabel,
    reaction: result.reaction,
    outfit: result.outfit,
    failure,
  }))),
  consoleErrors,
  results,
};
await writeFile(path.join(outputRoot, 'audit.json'), `${JSON.stringify(audit, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({
  screenshots: audit.screenshots,
  failures: audit.failures.length,
  consoleErrors: audit.consoleErrors.length,
  outputRoot,
}, null, 2));
if (audit.failures.length > 0 || audit.consoleErrors.length > 0) process.exitCode = 1;

async function waitForImages(page) {
  // Picture/source swaps happen in one task while the old <img> can still be
  // complete. Give currentSrc two paints to settle before testing dimensions.
  await page.waitForTimeout(180);
  await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0));
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function inspectState(page, reaction, outfit) {
  return page.evaluate(({ reaction, outfit }) => {
    const rig = document.querySelector('[data-av3-modular-rig]');
    const live = document.querySelector('[data-av3-live]');
    const images = [...document.querySelectorAll('.av3-modular-rig img')];
    const failures = [];
    if (rig?.dataset.reaction !== reaction) failures.push(`reaction state is ${rig?.dataset.reaction ?? 'missing'}`);
    if (rig?.dataset.outfit !== outfit) failures.push(`outfit state is ${rig?.dataset.outfit ?? 'missing'}`);
    if (document.querySelectorAll('[data-modular-part]').length !== 20) failures.push('core part count is not 20');
    if (document.querySelectorAll('[data-modular-outfit-layer]').length !== 11) failures.push('outfit layer count is not 11');
    if (images.some((image) => !image.complete || image.naturalWidth !== 384 || image.naturalHeight !== 768)) {
      failures.push('one or more modular layers did not load as 384x768 images');
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) failures.push('horizontal overflow');
    const scene = document.querySelector('.av3-scene')?.getBoundingClientRect();
    if (!scene || scene.left < -0.5 || scene.right > innerWidth + 0.5) failures.push('scene leaves the viewport');
    return {
      failures,
      liveText: live?.textContent?.trim() ?? '',
      imageCount: images.length,
      viewport: { width: innerWidth, height: innerHeight },
      scrollWidth: document.documentElement.scrollWidth,
    };
  }, { reaction, outfit });
}
