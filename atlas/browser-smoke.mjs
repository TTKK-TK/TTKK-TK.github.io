import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { specimen } from './model.mjs';

const browserTypes = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const server = spawn(process.execPath, ['tools/serve.mjs'], {
  cwd: root,
  env: { ...process.env, PORT: '0' },
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  const [line] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) });
  const base = String(line).match(/http:\/\/[^\s]+/)[0];
  browser = await browserTypes[process.env.ATLAS_ENGINE || 'chromium'].launch({
    executablePath: process.env.BROWSER_BIN || undefined,
  });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  const failures = [];
  page.on('pageerror', (e) => failures.push(e.message));
  page.on('response', (res) => {
    if (res.status() >= 400) failures.push(res.url());
  });
  await page.goto(base + '/atlas/');
  await page.locator('#controls').waitFor();
  assert.equal(await page.locator('#height').innerText(), '95.87 / 100');
  await page.locator('#listen').click();
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.02);
  await page.locator('#line').selectOption('meridian');
  await page.locator('#point').fill('3');
  await page.locator('#next').press('Enter');
  await page.locator('#lang').click();
  await page.locator('#controls').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await page.locator('#point').inputValue(), '4');
  const current = specimen({ line: 'meridian', note: 4 });
  for (const id of ['svg', 'json']) {
    const wait = page.waitForEvent('download');
    await page.locator('#' + id).click();
    const file = await wait,
      bytes = await readFile(await file.path(), 'utf8');
    if (id === 'json') assert.deepEqual(JSON.parse(bytes), current);
    else {
      assert.ok(bytes.includes(current.name + ' · ' + current.frequency.toFixed(2) + ' Hz'));
      assert.ok(bytes.includes('width="210mm" height="148mm"'));
      assert.doesNotMatch(bytes, /<image\b/);
      assert.ok(await page.evaluate((source) => {
        const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
        return svg.documentElement.localName === 'svg' && !svg.querySelector('parsererror');
      }, bytes), 'Exported SVG must open in a standalone XML reader');
    }
  }
  const map = page.locator('#map svg');
  const box = await map.boundingBox();
  await map.click({ position: { x: box.width / 2, y: box.height * 0.85 } });
  assert.ok(Number(await page.locator('#point').inputValue()) > 10);
  await page.setViewportSize({ width: 320, height: 740 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1180, height: 840 });
  const minimumGap = await page.locator('.values dl').evaluate((list) => {
    // Enlarge the text independently of its surrounding grid, as in a user stylesheet.
    const text = [...list.querySelectorAll('dt, strong, small, a')];
    const sizes = text.map((element) => parseFloat(getComputedStyle(element).fontSize));
    text.forEach((element, i) => { element.style.fontSize = sizes[i] * 2 + 'px'; });
    return Math.min(...[...list.querySelectorAll('dt')].map((label) => {
      const range = document.createRange();
      range.selectNodeContents(label);
      const furthestWord = Math.max(...[...range.getClientRects()].map((rect) => rect.right));
      return label.nextElementSibling.getBoundingClientRect().left - furthestWord;
    }));
  });
  assert.ok(minimumGap >= 4, 'Enlarged English labels must leave space before their values');
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const basic = await plain.newPage();
  await basic.goto(base + '/atlas/');
  assert.equal(await basic.locator('#svg').getAttribute('href'), '/atlas/default-zh.svg');
  assert.ok(await basic.locator('#audition').isVisible());
  assert.ok(await basic.locator('#map img').evaluate(async (image) => {
    await image.decode();
    return image.naturalWidth > 0;
  }), 'The static terrain must decode when JavaScript is disabled');
  assert.deepEqual(failures, []);
  console.log(
    'Shared samples, actual audio playback, pointer and keyboard selection, card/JSON export and static fallback passed.'
  );
} finally {
  await browser?.close();
  server.kill();
}
