const { createRequire } = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const loader = process.env.VOXEL_PLAYWRIGHT_PATH ? createRequire(path.join(path.resolve(process.env.VOXEL_PLAYWRIGHT_PATH), 'package.json')) : require;
const { chromium } = loader('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.VOXEL_CHROMIUM_PATH ? { executablePath: process.env.VOXEL_CHROMIUM_PATH } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${process.env.VOXEL_TEST_URL || 'http://127.0.0.1:5173'}/?demo=1`);
    await page.getByText('DESIGN PREVIEW · ORIGINAL DEMO').waitFor();
    await page.locator('.kinetic-token.is-current').waitFor();
    const firstWord = await page.locator('.kinetic-token.is-current text').last().textContent();
    await page.waitForFunction(word => [...document.querySelectorAll('.kinetic-token.is-current text')].some(node => node.textContent !== word), firstWord);
    assert.equal((await page.locator('.kinetic-token.is-current text').last().textContent()).trim().split(/\s+/).length, 1);
    await page.waitForFunction(() => document.querySelector('.kinetic-phrase')?.querySelectorAll('.kinetic-token').length >= 2);
    assert.ok(await page.locator('.kinetic-token').count() >= 2, 'sung words accumulate into a phrase');
    fs.mkdirSync('playwright-results', { recursive: true });
    await page.screenshot({ path: 'playwright-results/kinetic-poster.png' });
    await page.locator('.preset-button').click();
    await page.getByRole('region', { name: 'Overlay settings' }).waitFor();
    for (const [name, selector] of [['Kinetic Karaoke', '.preset-karaoke .word'], ['Neon Cyber', '.preset-neon'], ['Minimal Subtitle', '.subtitle-stage p'], ['Apple Music Blur', '.preset-apple']]) {
      await page.getByRole('region', { name: 'Overlay settings' }).getByRole('button', { name, exact: true }).click();
      await page.locator(selector).first().waitFor();
    }
    const offset = page.getByRole('slider', { name: 'Lyric timing offset' });
    await offset.fill('1.2');
    assert.equal(await page.locator('output').textContent(), '+1.2s');
    await page.getByRole('button', { name: 'Desktop', exact: true }).click();
    assert.equal(await page.locator('.app.mode-desktop').count(), 1);
    await page.getByRole('button', { name: 'Overlay', exact: true }).click();
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    fs.mkdirSync('playwright-results', { recursive: true });
    await page.screenshot({ path: 'playwright-results/settings.png' });
    await page.getByRole('button', { name: 'Close settings' }).click();
    await page.getByRole('button', { name: 'Pause demo' }).click();
    const firstTime = await page.locator('.track-time').textContent();
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('.track-time').textContent(), firstTime, 'paused clock stays frozen');
    await page.waitForTimeout(4200);
    await page.locator('.lyrics-wrap').waitFor({ state: 'detached', timeout: 2000 });
    await page.getByRole('button', { name: 'Play demo' }).click();
    await page.locator('.lyrics-wrap').waitFor();
    await page.getByRole('button', { name: 'Lock overlay', exact: true }).click();
    assert.equal(await page.locator('.app.locked').count(), 1);
    await page.getByRole('button', { name: 'Unlock overlay', exact: true }).click();
    await page.screenshot({ path: 'playwright-results/overlay.png' });
    await page.setViewportSize({ width: 600, height: 650 });
    await page.locator('.preset-button').click();
    const rect = await page.locator('.settings-panel').boundingBox();
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= 600 && rect.y + rect.height <= 650);
    assert.deepEqual(errors, [], 'no browser runtime errors');
    console.log('PASS: four presets, timing offset, modes, pause/resume, auto-hide, lock, responsive controls; no runtime errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
