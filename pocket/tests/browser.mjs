import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const edition = JSON.parse(await readFile(new URL('../edition.json', import.meta.url)));
const style = (await readFile(new URL('../style.css', import.meta.url), 'utf8')) + '\n/* test edition */\n';
const hash = data => createHash('sha256').update(data).digest('hex');
const next = structuredClone(edition);
const changed = next.files.find(file => file.path === 'style.css');
next.bytes += Buffer.byteLength(style) - changed.bytes;
changed.bytes = Buffer.byteLength(style); changed.sha256 = hash(style);
next.version = hash(JSON.stringify(next.files));
const server = spawn(process.execPath, ['tools/serve.mjs'], {cwd:root, env:{...process.env,PORT:'0'}, stdio:['ignore','pipe','inherit'], windowsHide:true});
let browser, proxy, mode = 'original';
const temporary = async () => {
  const [output] = await once(server.stdout, 'data', { signal:AbortSignal.timeout(10000) });
  const upstream = String(output).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  // Keep the real public routes and MIME types. Replace only the update manifest
  // and stylesheet to reproduce an interrupted and subsequently repaired rollout.
  proxy = createServer(async (req,res) => {
    try {
      if (mode !== 'original' && req.url === '/pocket/edition.json') {
        res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(next)); return;
      }
      if (mode !== 'original' && req.url === '/pocket/style.css') {
        res.setHeader('Content-Type','text/css'); res.end(mode === 'damaged' ? 'partial' : style); return;
      }
      const upstreamResponse = await fetch(upstream + req.url, {
        headers: req.headers.range ? {range:req.headers.range} : {}, method:req.method
      });
      res.writeHead(upstreamResponse.status, Object.fromEntries(upstreamResponse.headers));
      res.end(Buffer.from(await upstreamResponse.arrayBuffer()));
    } catch { res.writeHead(502); res.end(); }
  });
  proxy.listen(0,'127.0.0.1');
  await once(proxy,'listening');
  return 'http://127.0.0.1:' + proxy.address().port;
};
async function waitStatus(page, text) {
  await page.waitForFunction(text => document.querySelector('#status')?.textContent.includes(text), text);
}
async function save(page, message) {
  await page.locator('#save').click();
  await waitStatus(page,message);
}
try {
  const base = await temporary();
  browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_BIN || undefined});
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(base + '/pocket/');
  await waitStatus(page,'没有保存');
  assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  const css = await page.request.get(base + '/pocket/edition.json');
  assert.equal((await css.json()).bytes, edition.bytes);
  await save(page, '已保存在此浏览器');
  const originalSize = await page.locator('#edition-size').innerText();
  assert.ok(originalSize.includes(edition.bytes.toLocaleString('zh-CN')));
  const outside = await context.newPage();
  for (const path of ['/', '/notes/', '/ToneWeft/']) {
    await outside.goto(base + path);
    assert.equal(await outside.evaluate(() => navigator.serviceWorker.controller?.scriptURL), undefined);
    assert.equal(await outside.evaluate(async () => (await navigator.serviceWorker.getRegistration(location.href))?.scope), undefined);
  }
  await outside.close();
  assert.deepEqual(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(r => r.scope)), [base + '/pocket/']);
  mode = 'damaged';
  await save(page,'上一次保存的副本仍在');
  assert.equal(await page.locator('#edition-size').innerText(),originalSize);
  await page.close();
  await context.setOffline(true);
  const book = await context.newPage();
  await book.goto(base + '/pocket/');
  await waitStatus(book,'已保存在此浏览器');
  await book.locator('a.note-card[href="/pocket/saddle/"]').click();
  await book.locator('#gate').fill('8');
  assert.equal(await book.locator('#changes').innerText(),'25');
  await book.locator('a[hreflang="en"]').click();
  assert.ok(book.url().endsWith('/pocket/en/saddle/'));
  await book.goto(base + '/pocket/en/whistle/');
  for (const version of ['original', 'filtered']) {
    await book.locator('[data-version="' + version + '"]').click();
    // The source article deliberately uses preload="none". Start playback
    // before requiring metadata, as a visitor pressing the native control does.
    await book.locator('#clip').evaluate(a => a.play());
    await book.waitForFunction(version => document.querySelector('#clip').currentSrc.includes(version) &&
      document.querySelector('#spectrum').naturalWidth > 0 && document.querySelector('#clip').readyState >= 1, version);
    await book.waitForFunction(() => document.querySelector('#clip').currentTime > 0.05);
    await book.locator('#clip').evaluate(a => a.pause());
  }
  const range = await book.evaluate(async () => {
    const url = '/pocket/assets/whistle-filtered.wav';
    const valid = await fetch(url, {headers:{Range:'bytes=10-19'}});
    const invalid = await fetch(url,{headers:{Range:'bytes=99999999-'}});
    return [valid.status,(await valid.arrayBuffer()).byteLength,valid.headers.get('Content-Range'),invalid.status];
  });
  assert.deepEqual(range,[206,10,'bytes 10-19/' + edition.files.find(f => f.path.endsWith('filtered.wav')).bytes,416]);
  await book.goto(base + '/pocket/en/room/');
  await book.locator('[data-version="base"]').click();
  assert.equal(await book.locator('#moves').innerText(),'0');
  await book.locator('[data-version="repair"]').click();
  assert.equal(await book.locator('#moves').innerText(),'3');
  await context.setOffline(false);
  mode = 'updated';
  await save(book,'Saved in this browser');
  assert.ok((await book.locator('#edition-size').innerText()).includes(next.bytes.toLocaleString('en')));
  await save(book,'up to date');
  await book.locator('#clear').click();
  await waitStatus(book,'removed');
  assert.deepEqual(await book.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('ttkk-pocket-'))),[]);
  await book.reload(); await waitStatus(book,'no saved copy');
  for (const unavailable of ['worker','storage']) {
    const isolated = await browser.newContext();
    await isolated.addInitScript(kind => {
      if (kind === 'worker') delete Navigator.prototype.serviceWorker;
      else Object.defineProperty(navigator.serviceWorker,'getRegistration',{value:() => Promise.reject(new DOMException('blocked','SecurityError'))});
    },unavailable);
    const tab = await isolated.newPage(); await tab.goto(base + '/pocket/en/');
    await waitStatus(tab,unavailable === 'worker' ? 'unavailable' : 'did not allow');
    assert.ok(await tab.locator('nav a[href="/notes/en/"]').isVisible());
    assert.ok(await tab.locator('#save').isHidden());
    await isolated.close();
  }
  const limited = await browser.newContext();
  const quotaPage = await limited.newPage();
  await quotaPage.goto(base + '/pocket/en/');
  const cdp = await limited.newCDPSession(quotaPage);
  await cdp.send('Storage.overrideQuotaForOrigin', {origin:base, quotaSize:32768});
  await save(quotaPage,'storage is unavailable or full');
  assert.ok(await quotaPage.locator('#clear').isHidden());
  assert.deepEqual(await quotaPage.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('ttkk-pocket-copy-'))),[]);
  await limited.close();
  await context.close();
  console.log('Pocket reader: explicit save, scope isolation, failed update rollback, offline reopening, two languages, real audio playback/ranges, update and removal passed.');
} finally {
  await browser?.close();
  if (proxy) { proxy.closeAllConnections(); proxy.close(); }
  server.kill();
}
