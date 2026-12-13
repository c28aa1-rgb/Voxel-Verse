const path = require('node:path');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const loader = process.env.VOXEL_PLAYWRIGHT_PATH ? createRequire(path.join(path.resolve(process.env.VOXEL_PLAYWRIGHT_PATH), 'package.json')) : require;
const { chromium } = loader('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.VOXEL_CHROMIUM_PATH ? { executablePath: process.env.VOXEL_CHROMIUM_PATH } : {}) });
  try {
    fs.mkdirSync('playwright-results', { recursive: true });
    const context = await browser.newContext({ viewport: { width: 1000, height: 700 }, recordVideo: { dir: 'playwright-results', size: { width: 1000, height: 700 } } });
    const page = await context.newPage();
    await page.goto(`${process.env.VOXEL_TEST_URL || 'http://127.0.0.1:5173'}/?demo=1`);
    await page.locator('.kinetic-token.is-current').waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(12000);
    const video = page.video();
    await context.close();
    await video.saveAs('playwright-results/kinetic-poster-demo.webm');
    await video.delete();
    console.log('Saved playwright-results/kinetic-poster-demo.webm');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
