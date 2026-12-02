import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { serveSite } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = createServer(serveSite);
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = process.env.RECOVERY_CHECK_BASE || 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined });
  const page = await browser.newPage({ viewport: { width: 320, height: 740 } });
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  for (const [input, target, term, lang] of [
    ['/notes/en/whistl/', '/notes/en/whistle/', 'whistl', 'en'],
    ['/en/notes/saddle/', '/notes/en/saddle/', 'saddle', 'en'],
    ['/jitetr/', '/jitter/', 'jitetr', 'zh-CN'],
    ['/projects/Branch_Glass/missing', '/BranchGlass/bisect/index.html', 'missing', 'zh-CN'],
  ]) {
    const response = await page.goto(new URL(input, base).href);
    assert.equal(response.status(), 404);
    await page.locator('#suggest-link').waitFor();
    assert.equal(new URL(page.url()).pathname, input);
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    const link = new URL(await page.locator('#lookup-site').getAttribute('href'), base);
    assert.equal(link.searchParams.get('q'), term);
    assert.equal(link.pathname, lang === 'en' ? '/find/en/' : '/find/');
    assert.equal(
      new URL(await page.locator('#suggest-link').getAttribute('href'), base).pathname,
      target,
    );
    if (input === '/notes/en/whistl/') {
      await page.locator('#suggest-link').press('Enter');
      assert.equal(new URL(page.url()).pathname, target);
      assert.match(await page.locator('h1').innerText(), /whistle/i);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.route('**/sitemap.xml', (route) => route.abort());
  await page.goto(new URL('/notes/en/unrecorded-title/', base).href);
  assert.ok(await page.locator('#suggest').isHidden());
  assert.equal(
    new URL(await page.locator('#lookup-site').getAttribute('href'), base).searchParams.get('q'),
    'unrecorded-title',
  );
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const other = await plain.newPage();
  assert.equal((await other.goto(new URL('/no-such-index/', base).href)).status(), 404);
  assert.ok(await other.locator('#other-message').isVisible());
  assert.ok(await other.locator('#lookup-site').isVisible());
  await plain.close();
  assert.deepEqual(problems, []);
  console.log(
    'Verified genuine 404 status, localized recovery from typos, moved language prefixes, old tool links, Enter navigation, missing sitemap and script-free fallback.',
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
