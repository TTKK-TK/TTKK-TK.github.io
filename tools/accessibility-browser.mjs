import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const axe = process.env.AXE_FILE || require.resolve('axe-core/axe.min.js');
const routes = ['/', '/en/', '/work/', '/find/', '/find/en/', '/brief/', '/brief/en/', '/log/', '/tour/', '/tour/site/', '/tour/en/', '/tour/en/site/', '/field/', '/routes/', '/pocket/', '/notes/whistle/', '/404.html'];
const viewportModes = [
  {width:1280, height:800}, {width:320, height:780}, {width:740, height:360}
];
const server = spawn(process.execPath, ['tools/serve.mjs'], {
  cwd:fileURLToPath(new URL('../',import.meta.url)), env:{...process.env, PORT:'0'}, stdio:['ignore','pipe','inherit'], windowsHide:true
});
let browser;
const findings = [];
async function scanPage(page, route, viewport) {
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run(document, {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22a','wcag22aa']},resultTypes:['violations']});
    return result.violations.map(v => ({rule:v.id,nodes:v.nodes.map(n=>({target:n.target.join(' '),details:n.failureSummary}))}));
  });
  if (violations.length) findings.push({route,viewport,violations});
}
async function visibleKeyboardFocus(page) {
  return page.evaluate(() => {
    const node = document.activeElement;
    if (!node?.matches(':focus-visible')) return false;
    // Each wrapped line of an inline link has its own box. Line spacing is outside the link.
    return [...node.getClientRects()].some(rect => {
      const left = Math.max(rect.left,0), right = Math.min(rect.right,innerWidth);
      const top = Math.max(rect.top,0), bottom = Math.min(rect.bottom,innerHeight);
      if (right <= left || bottom <= top) return false;
      return node.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2));
    });
  });
}

async function tabTo(page, selector) {
  const count = await page.locator('a[href], button, input, summary, select, [tabindex]').count();
  for (let i = 0; i <= count + 8; i++) {
    if (await page.evaluate(selector => document.activeElement?.matches(selector),selector)) {
      assert.ok(await visibleKeyboardFocus(page),selector + ' keyboard focus obscured at ' + page.url());
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw Error('Unreachable by Tab: ' + page.url() + ' ' + selector);
}
async function keyboardChecks(page, base) {
  await page.goto(base + '/');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('href'),'#main');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/#main');
  await page.keyboard.press('Tab');
  assert.ok(await page.locator(':focus').evaluate(node => !!node.closest('main')));
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior),'auto');
  await page.goto(base + '/en/');
  await tabTo(page,'.compact-menu summary');
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('.compact-menu').evaluate(node => node.open));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator(':focus').evaluate(node => node.tagName),'SUMMARY');
  assert.equal(await page.locator('.compact-menu').evaluate(node => node.open),false);
  await page.keyboard.press('Enter');
  await tabTo(page,'.compact-menu a[href="#experiments"]');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/#experiments');
  assert.equal(await page.locator(':focus').getAttribute('id'),'experiments');
  assert.equal(await page.locator('.compact-menu').evaluate(node => node.open),false);
  await page.keyboard.press('Control+k');
  await page.waitForURL('**/find/en/?focus=1');
  await page.keyboard.type('WAV');
  assert.ok((await page.locator('[data-result]:visible').allInnerTexts()).some(text => text.includes('ToneWeft')));
  await tabTo(page,'#clear'); await page.keyboard.press('Enter');
  assert.equal(await page.locator(':focus').getAttribute('id'),'term');
  assert.equal(await page.locator('#term').inputValue(),'');
  await page.goto(base + '/brief/en/');
  await tabTo(page,'a[href$=".pdf"]');
  const pdf = await page.locator(':focus').evaluate(node => node.href);
  const response = await page.request.head(pdf);
  assert.equal(response.status(),200); assert.match(response.headers()['content-type'],/pdf/);
  await page.goto(base + '/log/en/');
  await tabTo(page,'a[href^="#entry-"]');
  // A full-screen overlay must still cause a failure, even when a title has several visible line boxes.
  const overlay = await page.addStyleTag({content:'body::after{content:"";position:fixed;inset:0;z-index:2147483647;background:white;pointer-events:auto}'});
  assert.equal(await visibleKeyboardFocus(page),false,'an overlay completely covers the focused entry link');
  await overlay.evaluate(el=>el.remove());
  assert.ok(await visibleKeyboardFocus(page));
  await page.keyboard.press('Enter');
  assert.match(new URL(page.url()).hash,/^#entry-/);
  await page.goto(base + '/tour/en/');
  await tabTo(page,'.seek'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#film').currentTime > 0);
  await page.goto(base + '/field/en/');
  await tabTo(page,'[data-site="west"]'); await page.keyboard.press('Enter');
  assert.equal(await page.locator('#area').innerText(),'179');
  assert.ok(await page.locator('#replay').isDisabled());
  assert.equal(await page.locator('#traveler').getAttribute('visibility'),'hidden');
  await page.goto(base + '/routes/en/');
  await tabTo(page,'[data-preset="cut"]'); await page.keyboard.press('Enter');
  await tabTo(page,'#share');
  assert.ok((await page.locator(':focus').getAttribute('href')).includes('?'));
  assert.equal((await page.goto(base + '/missing-directory-example')).status(),404);
  await tabTo(page,'#lookup-site'); await page.keyboard.press('Enter');
  await page.waitForURL('**/find/**');
}
async function actualZoom(base) {
  // A disposable Chromium extension calls the browser's real zoom command.
  // No CSS zoom, emulated scale factor, user profile or external permission is used.
  const extension = await mkdtemp(join(tmpdir(),'portfolio-zoom-'));
  let context;
  try {
    await writeFile(join(extension,'manifest.json'), JSON.stringify({manifest_version:3,name:'Local zoom check',version:'1',permissions:['tabs'],background:{service_worker:'zoom.js'}}));
    await writeFile(join(extension,'zoom.js'),'chrome.runtime.onInstalled.addListener(() => {});');
    context = await chromium.launchPersistentContext('', {
      headless:true, executablePath:process.env.BROWSER_BIN || undefined, viewport:null, reducedMotion:'reduce',
      ignoreDefaultArgs:['--disable-extensions'], args:['--window-size=1280,900','--disable-extensions-except=' + extension,'--load-extension=' + extension],
    });
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker',{timeout:10000});
    const page = context.pages()[0] ?? await context.newPage();
    await page.goto(base);
    const original = await page.evaluate(() => innerWidth);
    const value = await worker.evaluate(async origin => {
      const tab = (await chrome.tabs.query({})).find(tab => tab.url?.startsWith(origin));
      await chrome.tabs.setZoom(tab.id,2);
      return chrome.tabs.getZoom(tab.id);
    },base);
    assert.equal(value,2);
    await page.waitForFunction(before => innerWidth <= before * .55,original);
    for (const route of routes) {
      await page.goto(base + route); await page.evaluate(() => document.fonts.ready);
      const [width,scrollWidth] = await page.evaluate(() => [innerWidth,document.documentElement.scrollWidth]);
      assert.ok(width <= original * .55 && scrollWidth <= width + 1,route + ' at 200%: ' + scrollWidth + '/' + width);
    }
    await keyboardChecks(page,base);
    console.log('Real Chromium tab zoom: 200% across ' + routes.length + ' routes, CSS viewport ' + original + ' to ' + await page.evaluate(() => innerWidth) + ' px.');
  } finally { await context?.close(); await rm(extension,{recursive:true,force:true}); }
}
try {
  const [line] = await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
  const base = String(line).match(/http:\/\/\S+/)[0];
  browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_BIN || undefined});
  await Promise.all(viewportModes.map(async viewport => {
    const page = await browser.newPage({viewport,reducedMotion:'reduce'});
    for (const route of routes) {
      const response = await page.goto(base + route);
      assert.equal(response.status(),200,route);
      await page.evaluate(() => document.fonts.ready);
      const dimensions = await page.evaluate(() => [innerWidth,document.documentElement.scrollWidth]);
      if (dimensions[1] > dimensions[0] + 1) findings.push({route,viewport,overflow:dimensions});
      await page.addScriptTag({path:axe});
      await scanPage(page,route,viewport);
      if (route === '/' && viewport.width <= 760) {
        await tabTo(page,'.compact-menu summary');
        await page.keyboard.press('Enter');
        await scanPage(page,'/ (expanded menu)',viewport);
      }
    }
    if (viewport.width <= 760) await keyboardChecks(page,base);
    await page.close();
  }));
  const contrast=await browser.newPage({viewport:{width:320,height:780},forcedColors:'active'});
  for(const [route,button] of [['/work/','[data-filter="media"]'],['/en/work/','[data-filter="model"]'],['/find/','[data-scope="code"]'],['/find/en/','[data-scope="labs"]']]){
    await contrast.goto(base+route);
    const choice=contrast.locator(button);await choice.press('Enter');
    assert.equal(await choice.getAttribute('aria-pressed'),'true');
    assert.ok(await choice.evaluate(el=>{
      const css=getComputedStyle(el);
      return css.textDecorationStyle==='double'&&css.textDecorationLine.includes('underline')&&el===document.activeElement;
    }),route+' selected option needs a visible shape in forced colors');
    assert.ok(await contrast.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await contrast.close();
  if (process.env.ACCESSIBILITY_ZOOM === '1') await actualZoom(base);
  if (findings.length) {console.error(JSON.stringify(findings)); process.exitCode=1;}
  else console.log(routes.length + ' routes × desktop, 320px and 740×360 landscape; reduced motion, axe WCAG A/AA, reflow and keyboard navigation passed.');
} finally { await browser?.close(); server.kill(); }
