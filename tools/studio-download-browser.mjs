import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { serveSite } from './serve.mjs';

// Supply one or more version=directory arguments containing the released ZIPs.
// STUDIO_CHECK_BASE optionally verifies the deployed page instead of localhost.
const release = JSON.parse(
  await readFile(new URL('../data/personal-release.json', import.meta.url)),
);
const entries = [release, ...release.previous];
const folders = process.argv.slice(2).map((arg) => {
  const split = arg.indexOf('='),
    version = arg.slice(0, split),
    folder = arg.slice(split + 1);
  const entry = entries.find((candidate) => candidate.version === version);
  if (split < 1 || !entry || !folder) throw Error('Expected a published version=directory.');
  return { entry, folder };
});
if (!folders.length) throw Error('Supply a directory of real release ZIPs, e.g. 1.1.0=./release.');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
let server, browser;
try {
  let base = process.env.STUDIO_CHECK_BASE;
  if (!base) {
    server = createServer(serveSite);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    base = 'http://127.0.0.1:' + server.address().port;
  }
  browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined });
  const page = await browser.newPage({ viewport: { width: 390, height: 820 } });
  let checked = 0;
  for (const lang of ['zh', 'en']) {
    await page.goto(new URL('/download/studio/' + (lang === 'en' ? 'en/' : ''), base).href, {
      waitUntil: 'networkidle',
    });
    const status = page.locator('#file-status'),
      input = page.locator('#archive-file');
    const releaseName = await page.locator('.release-id').innerText();
    assert.ok(
      releaseName.includes('v' + release.version),
      'Public page is not on the expected release',
    );
    const requests = [],
      observe = (req) => {
        if (/^https?:/.test(req.url())) requests.push(req.url());
      };
    page.on('request', observe);
    for (const { entry, folder } of folders)
      for (const file of entry.files) {
        const name = 'TTKK-Site-Demo-' + file.platform + '.zip';
        await input.setInputFiles(join(folder, name));
        const kind = entry.version === release.version ? 'match' : 'previous';
        await page.waitForFunction(
          ({ kind, version, platform }) => {
            const node = document.getElementById('file-status');
            return (
              node.dataset.result === kind &&
              node.textContent.includes(version) &&
              node.textContent.includes(platform)
            );
          },
          { kind, version: 'v' + entry.version, platform: file.platform },
        );
        checked++;
        assert.equal(await page.locator('#matched-release').getAttribute('href'),
          'https://github.com/TTKK-TK/TTKK-TK.github.io/releases/tag/personal-v'+entry.version);
      }
    await input.setInputFiles({
      name: 'wrong.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from('not a released archive'),
    });
    await page.waitForFunction(
      () => document.getElementById('file-status').dataset.result === 'size',
    );
    assert.ok(await page.locator('#matched-release').isHidden());
    const first = release.files[0];
    await input.setInputFiles({
      name: 'same-size.zip',
      mimeType: 'application/zip',
      buffer: Buffer.alloc(first.bytes),
    });
    await page.waitForFunction(
      () => document.getElementById('file-status').dataset.result === 'different',
    );
    assert.match(await status.innerText(), /[a-f0-9]{64}/);
    assert.deepEqual(requests, [], 'File verification should not make an HTTP request');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    page.off('request', observe);
  }
  console.log(
    'Verified ' +
      checked +
      ' real ZIP selections across both languages, old/current versions, wrong length, same-length mismatch and zero outbound requests during file checks.',
  );
} finally {
  await browser?.close();
  server?.close();
}
