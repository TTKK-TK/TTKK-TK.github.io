import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readSharedCase } from '../bench/share.mjs';
import { serveSite } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer(serveSite);
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined });
  const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cases = [
    ['routes', '?from=C&to=E&off=AB,CF', 'routes', { from: 'C', to: 'E', closed: ['AB', 'CF'] }, 1],
    ['prints', '?a=30&gap=3&ink=clay', 'print', { angle: 30, gap: 3, ink: 'clay' }, 1],
    [
      'score',
      '?line=descent&scale=minor&bpm=129&note=9',
      'score',
      { line: 'descent', scale: 'minor', bpm: 129 },
      1,
    ],
    [
      'jitter',
      '?net=steady&a=50&b=120&p=77',
      'audio',
      { profile: 'steady', buffer: 50, packet: 77 },
      1,
    ],
    [
      'jitter',
      '?net=steady&a=50&b=120&p=77',
      'audio',
      { profile: 'steady', buffer: 120, packet: 77 },
      2,
    ],
  ];
  for (const lang of ['zh', 'en'])
    for (const [tool, query, id, input, button] of cases) {
      const locale = lang === 'en' ? 'en/' : '';
      await page.goto(base + '/' + tool + '/' + locale + query);
      const source = page.locator('#bench-' + button);
      await page.waitForFunction(
        ({ button, id }) =>
          new URL(document.getElementById('bench-' + button).href).searchParams.get('case') === id,
        { button, id },
      );
      let url = new URL(await source.getAttribute('href'), base);
      // The static link is immediately readable, and the running product then
      // replaces it with the exact current settings.
      for (
        let i = 0;
        i < 50 && JSON.stringify(readSharedCase(url.search)?.input) !== JSON.stringify(input);
        i++
      ) {
        await page.waitForTimeout(30);
        url = new URL(await source.getAttribute('href'), base);
      }
      assert.equal(url.origin, base);
      assert.deepEqual(readSharedCase(url.search), { id, input });
      await source.click();
      await page.waitForFunction(() => !document.getElementById('one').disabled);
      assert.equal(
        await page.locator('[data-case="' + id + '"]').getAttribute('aria-pressed'),
        'true',
      );
      await page.locator('#one').click();
      await page.waitForFunction(
        (id) => ['通过', 'Pass'].includes(document.getElementById('state-' + id).textContent),
        id,
      );
    }
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const fallback = await plain.newPage();
  await fallback.goto(base + '/field/en/');
  assert.match(await fallback.locator('#bench-1').innerText(), /small 5 × 5 grid/);
  assert.ok(await fallback.locator('.experiment-links a[href="/lab/en/"]').isVisible());
  await plain.close();
  assert.deepEqual(errors, []);
  console.log(
    'Ten bilingual round trips reproduced actual route, print, MIDI and A/B packet settings. The drainage reference clearly uses its separate 5 × 5 fixture.',
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
