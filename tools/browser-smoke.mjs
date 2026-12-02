import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { projects } from '../data/projects.mjs';
import { loadOwnerProjects } from './owner-projects.mjs';
const galleryCount=projects.length+loadOwnerProjects().length;
import { checkPersonal, checkPersonalWithoutScript } from './personal-browser.mjs';
import { checkFind } from './find-browser.mjs';
import { checkShowcase } from './showcase-browser.mjs';
import { checkLabHub } from './lab-browser.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
let base = process.env.PORTFOLIO_TEST_URL,
  server,
  browser;
try {
  if (!base) {
    server = spawn(process.execPath, ['tools/serve.mjs'], {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      env: { ...process.env, PORT: '0' },
      stdio: ['ignore', 'pipe', 'inherit'],
      windowsHide: true,
    });
    const [line] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) });
    base = String(line).match(/http:\/\/[^\s]+/)[0];
  }
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_BIN || undefined,
  });
  const errors = [],
    outgoing = [], failed = [];
  function monitor(context) {
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    context.on('request', request => {
      if (new URL(request.url()).origin !== new URL(base).origin) outgoing.push(request.url());
    });
    context.on('response', response => {
      if (response.status() >= 400) failed.push(response.status() + ' ' + response.url());
    });
  }
  const context = await browser.newContext({
    viewport: { width: 1440, height: 940 },
    deviceScaleFactor: 1,
  });
  monitor(context);
  const page = await context.newPage();
  await checkFind(page, base);
  await checkShowcase(page, base);
  await checkLabHub(page, base);
  const homeURL = new URL('/', base).href;
  const galleryURL = new URL('/work/', base).href;
  await checkPersonal(page, base);
  await page.goto(homeURL);
  await page.locator('main a[href="work/"]').first().click();
  await page.waitForURL(galleryURL);
  const cards = page.locator('.project:visible');
  assert.equal(await cards.count(), galleryCount);
  await page.locator('#divider').fill('79');
  assert.equal(await page.locator('.stage').evaluate((e) => e.style.getPropertyValue('--split')), '79%');
  await page.locator('[data-filter="media"]').click();
  assert.equal(await cards.count(), projects.filter(p=>p.category==='media').length);
  await page.locator('#query').fill('FFT');
  assert.equal(await cards.count(), 1);
  const filtered=page.url();
  assert.equal(new URL(filtered).searchParams.get('category'),'media');
  await page.reload();assert.equal(await page.locator('#query').inputValue(),'FFT');
  assert.equal(await cards.count(),1);
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.locator('#copy-filter').click();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://ttkk-tk.github.io/work/?category=media&q=FFT#projects');
  await page.locator('#query').fill('not-a-project');
  assert.ok(await page.locator('#empty').isVisible());
  await page.locator('#reset').click();
  assert.equal(await cards.count(), galleryCount);
  await page.locator('[data-filter="media"]').click();
  await page.locator('#query').fill('ToneWeft');
  await page.locator('#verification a[href="#project-BasinSketch"]').click();
  assert.ok(await page.locator('#project-BasinSketch').isVisible());
  assert.equal(new URL(page.url()).hash,'#project-BasinSketch');
  await page.goBack();await page.waitForFunction(()=>document.querySelector('#query').value==='ToneWeft');
  assert.equal(await cards.count(),1);
  assert.equal(await page.locator('[data-filter=media]').getAttribute('aria-pressed'),'true');
  await page.goForward();assert.ok(await page.locator('#project-BasinSketch').isVisible());
  await page.locator('a[hreflang="en"]').click();
  await page.waitForURL(url=>url.pathname==='/en/work/');
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await page.locator('a.brand').evaluate(a => new URL(a.href).pathname), '/en/');
  await page.locator('#query').fill('WAV');
  assert.ok(await page.locator('#project-ToneWeft').isVisible());
  await page.locator('a[hreflang="zh-CN"]').click();
  await page.waitForURL(url=>url.pathname==='/work/'&&url.searchParams.get('q')==='WAV');
  assert.equal(await page.locator('#query').inputValue(),'WAV');
  await page.locator('#query').fill('课表');assert.ok(await page.locator('#project-SlotMosaic').isVisible());
  await page.locator('a[hreflang="en"]').click();
  await page.waitForURL(url=>url.pathname==='/en/work/'&&url.searchParams.get('q')==='课表');
  assert.ok(await page.locator('#project-SlotMosaic').isVisible());
  await page.locator('a[hreflang="zh-CN"]').click();
  await page.waitForURL(url=>url.pathname==='/work/');
  await page.locator('#query').fill('');
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('[data-filter="model"]').click();
    assert.equal(await cards.count(), projects.filter(p=>p.category==='model').length);
    await page.locator('[data-filter="all"]').click();
  }
  await page.locator('a.brand').click();
  await page.waitForURL(homeURL);
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
  await context.close();
  const plain = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 799 },
  });
  monitor(plain);
  const noJS = await plain.newPage();
  await checkPersonalWithoutScript(noJS, base);
  // Exercise the native link on a script-free page with the keyboard. This
  // also avoids relying on pointer coordinates during smooth fragment scrolling.
  const directory = new URL('/en/work/', base).href;
  const tabStops = await noJS.locator('a[href], button, [tabindex="0"]').count();
  for (let i = 0; i < tabStops; i++) {
    await noJS.keyboard.press('Tab');
    if (await noJS.evaluate(() => document.activeElement?.href) === directory) break;
  }
  assert.equal(await noJS.evaluate(() => document.activeElement?.href), directory);
  await noJS.keyboard.press('Enter');
  await noJS.waitForURL('**/en/work/');
  assert.equal(await noJS.locator('.project:visible').count(), galleryCount);
  assert.equal(await noJS.locator('.filters').isVisible(), false);
  assert.ok(await noJS.locator('#verification table').isVisible());
  await plain.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(outgoing, []);
  assert.deepEqual(failed, []);
  console.log(
    'Both homepages and galleries passed: featured links, terrain controls, legacy bookmarks, filters, 320/390 px layouts and script-free navigation. No off-origin requests or HTTP errors.'
  );
} finally {
  await browser?.close();
  server?.kill();
}
