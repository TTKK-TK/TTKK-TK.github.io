import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { serveSite } from '../../tools/serve.mjs';

const engines = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer(serveSite);
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  const engine = process.env.STORY_ENGINE || 'chromium';
  browser = await engines[engine].launch({ executablePath: process.env.BROWSER_BIN || undefined });
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const errors = [],
    requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(base + '/log/terrain/');
  assert.equal(await page.locator('.strip-track i').count(), 94);
  assert.ok(
    !requests.some((url) => url.endsWith('/worker.mjs')),
    'No benchmark before a visitor starts it',
  );
  await page.evaluate(() => {
    document.getElementById('run').click();
    document.getElementById('cancel').click();
  });
  assert.match(await page.locator('#status').innerText(), /已停止/);
  assert.ok(await page.locator('#result').isHidden());
  await page.locator('#pairs').selectOption('3');
  await page.locator('#run').press('Enter');
  await page.locator('#result .save-data').waitFor();
  assert.match(await page.locator('#result').innerText(), /相同的有序坐标/);
  await page.locator('#result summary').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.save-data').click(),
  ]);
  const saved = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(saved.samples.length, 3);
  assert.equal(saved.geometry.equal, true);
  assert.equal(saved.geometry.before.ringSHA256, saved.geometry.after.ringSHA256);
  assert.equal(saved.geometry.after.vertices, 9056);
  assert.equal(saved.work.beforeVisits, 244608);
  assert.equal(saved.work.afterVisits + saved.work.indexedTriangles, 13931);
  assert.deepEqual(
    saved.samples.map((s) => s.order[0]),
    ['before', 'after', 'before'],
  );
  await page.setViewportSize({ width: 320, height: 708 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('header [hreflang]').click();
  assert.equal(new URL(page.url()).pathname, '/log/terrain/en/');
  assert.ok(await page.locator('#result').isHidden());
  assert.ok(await page.locator('#run').isEnabled());
  const noJS = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 700 },
  });
  const plain = await noJS.newPage();
  await plain.goto(base + '/log/terrain/en/');
  await plain.locator('.sample summary').first().click();
  assert.equal(await plain.locator('.sample').first().locator('tbody tr').count(), 40);
  assert.ok(await plain.locator('.sample td').first().isVisible());
  assert.ok(await plain.locator('#controls').isHidden());
  await noJS.close();
  assert.deepEqual(errors, []);
  assert.ok(requests.every((url) => url.startsWith(base) || url.startsWith('blob:')));
  console.log(
    engine +
      ' verified the 94 recorded observations, opt-in benchmark, canceled run, exported three-pair timings, exact ordered geometry, mobile, English navigation, and script-free raw table.',
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
