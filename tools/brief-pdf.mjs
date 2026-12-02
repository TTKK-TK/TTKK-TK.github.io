import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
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
  browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined });
  for (const lang of ['zh', 'en']) {
    const folder = lang === 'en' ? 'brief/en' : 'brief';
    const page = await browser.newPage({
      locale: lang === 'en' ? 'en-US' : 'zh-CN',
      viewport: { width: 1000, height: 1200 },
    });
    await page.goto(base + '/' + folder + '/', { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, (img) => img.decode()));
    });
    await page.pdf({
      path: join(root, folder, 'TTKK-TK-Portfolio.pdf'),
      printBackground: true,
      preferCSSPageSize: true,
      tagged: true,
      outline: true,
    });
    await page.close();
  }
} finally {
  await browser?.close();
  server.kill();
}
