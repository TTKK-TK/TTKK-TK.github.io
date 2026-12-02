import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, writeFile, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serveSite } from '../serve.mjs';
import { chapterDocument } from './chapter.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const destination = process.env.BOOK_DIR || join(root, 'pocket', 'books');
const scratch = await mkdtemp(join(tmpdir(), 'ttkk-notes-book-'));
const editionTime = new Date(
  process.env.SOURCE_DATE_EPOCH === undefined
    ? Date.now()
    : Number(process.env.SOURCE_DATE_EPOCH) * 1000,
)
  .toISOString()
  .replace(/\.\d{3}Z$/, 'Z');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const slugs = ['saddle', 'whistle', 'room', 'beats', 'reflog', 'self-time', 'figures', 'shift'];
const server = createServer(serveSite);
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = 'http://127.0.0.1:' + server.address().port;
function command(program, args) {
  const p = spawnSync(program, args, { stdio: 'inherit', windowsHide: true });
  if (p.error) throw p.error;
  if (p.status !== 0) throw Error(program + ' exited with ' + p.status);
}
async function mkdirs(dir) {
  await Promise.all(
    ['chapters', 'media'].map((path) => mkdir(join(dir, path), { recursive: true })),
  );
}
let browser;
try {
  await mkdir(destination, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined });
  const page = await browser.newPage({
    viewport: { width: 960, height: 900 },
    deviceScaleFactor: 1,
  });
  await page.route('**/*', (route) => {
    const url = route.request().url();
    return url.startsWith(base + '/') || url.startsWith('data:') ? route.continue() : route.abort();
  });
  for (const lang of ['zh', 'en']) {
    const en = lang === 'en',
      dir = join(scratch, lang),
      media = join(dir, 'media'),
      titles = [];
    const wording = (zh, english) => (en ? english : zh);
    await mkdirs(dir);
    await copyFile(join(root, 'tools', 'note-book', 'book.css'), join(dir, 'book.css'));
    for (const version of ['original', 'filtered']) {
      command(process.env.FFMPEG_BIN || 'ffmpeg', [
        '-v',
        'error',
        '-nostdin',
        '-i',
        join(root, 'notes', 'assets', 'whistle-' + version + '.wav'),
        '-map_metadata',
        '-1',
        '-codec:a',
        'libmp3lame',
        '-b:a',
        '96k',
        '-y',
        join(media, 'whistle-' + version + '.mp3'),
      ]);
    }
    for (const slug of slugs) {
      await page.goto(base + '/notes/' + (en ? 'en/' : '') + slug + '/', {
        waitUntil: 'networkidle',
      });
      await page.evaluate(() => document.fonts.ready);
      const states = [],
        images = {};
      if (slug === 'saddle') {
        await page.waitForFunction(() => !document.getElementById('gate').disabled);
        for (const gate of [16, 12, 8]) {
          await page.locator('#gate').evaluate((el, value) => {
            el.value = value;
            el.dispatchEvent(new Event('input', { bubbles: true }));
          }, String(gate));
          const changed = await page.locator('#changes').innerText(),
            level = await page.locator('#level').innerText();
          const label = wording('东侧垭口 ' + gate + ' 米', 'Eastern saddle at ' + gate + ' m');
          const observation = wording(
            changed + ' 格改变出口，中央格的溢流面为 ' + level + '。',
            changed + ' cells change outlet. The center spills at ' + level + '.',
          );
          const image = 'saddle-' + gate + '.png';
          await page.locator('main .experiment svg').screenshot({ path: join(media, image) });
          states.push({
            label,
            image,
            alt: label + ' · ' + observation,
            observations: [observation],
          });
        }
      } else if (slug === 'room') {
        for (const version of ['base', 'repair']) {
          const button = page.locator('[data-version="' + version + '"]');
          await button.click();
          const panel = page.locator('[data-schedule="' + version + '"]');
          assert.ok(await panel.isVisible());
          const label = (await button.innerText()).trim(),
            moves = await page.locator('.room-caption>p').innerText();
          const lines = await page
            .locator('.course-list li')
            .evaluateAll((list) =>
              list.map((li) => [...li.children].map((el) => el.textContent.trim()).join(' · ')),
            );
          const image = 'room-' + version + '.png';
          await panel.screenshot({ path: join(media, image) });
          states.push({
            label,
            image,
            alt: label + ' · ' + moves,
            observations: [moves, ...lines],
          });
        }
      } else if (slug === 'whistle') {
        for (const version of ['original', 'filtered']) {
          const button = page.locator('[data-version="' + version + '"]');
          await button.click();
          await page.waitForFunction(
            (v) => document.getElementById('spectrum').src.includes(v),
            version,
          );
          await page.locator('#spectrum').evaluate((el) => el.decode());
          const label = (await button.innerText()).trim(),
            image = 'spectrum-' + version + '.png';
          await page.locator('.spectro').screenshot({ path: join(media, image) });
          states.push({
            label,
            image,
            alt: await page.locator('#spectrum').getAttribute('alt'),
            observations: [],
            audio: 'whistle-' + version + '.mp3',
          });
        }
      } else {
        const list = await page
          .locator('main .variants img')
          .evaluateAll((imgs) => [...new Set(imgs.map((img) => img.getAttribute('src')))]);
        for (const path of list) {
          const file = basename(path).replace(/\.webp$/, '.png');
          images[path] = file;
          if (path.endsWith('.png')) await copyFile(join(root, path.slice(1)), join(media, file));
          else {
            const encoded = await page.evaluate(async (path) => {
              const image = new Image();
              image.src = path;
              await image.decode();
              const canvas = document.createElement('canvas');
              canvas.width = image.naturalWidth;
              canvas.height = image.naturalHeight;
              canvas.getContext('2d').drawImage(image, 0, 0);
              return canvas.toDataURL('image/png').split(',')[1];
            }, path);
            await writeFile(join(media, file), Buffer.from(encoded, 'base64'));
          }
        }
      }
      const chapter = await page.evaluate(chapterDocument, { slug, lang, states, images });
      await writeFile(join(dir, 'chapters', slug + '.xhtml'), chapter.xml);
      titles.push({ slug, title: chapter.title });
    }
    await page.goto(base + '/');
    await page.setViewportSize({ width: 900, height: 1200 });
    await page.setContent(
      `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8"><link rel="stylesheet" href="${base}/personal.css"><style>*{box-sizing:border-box}html,body{margin:0;width:900px;height:1200px;background:#dce8ca;color:#213d2b}main{height:100%;padding:72px 65px 52px;display:flex;flex-direction:column;justify-content:space-between;border-top:21px solid #36553a}b{font-size:42px;letter-spacing:-.04em}h1{font-size:${en ? 104 : 106}px;line-height:1.04;letter-spacing:-.065em;margin:30px 0 15px;white-space:normal}p{font-size:34px}img{width:100%;height:520px;object-fit:contain;mix-blend-mode:multiply}footer{border-top:2px solid #83977c;font-size:24px;padding:18px 0 0}</style></head><body><main><div><b>TTKK-TK</b><h1>${en ? 'Project field notes' : '八篇项目手记'}</h1><p>${en ? 'Eight tools, eight worked examples' : '从一次改动，看程序怎样工作'}</p></div><img src="${base}/assets/personal/terrain-poster.webp" alt=""><footer>ttkk-tk.github.io · ${en ? 'English edition' : '中文版'}</footer></main></body></html>`,
      { waitUntil: 'networkidle' },
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      await document.images[0].decode();
    });
    await page.screenshot({ path: join(media, 'cover.jpg'), type: 'jpeg', quality: 88 });
    await page.setViewportSize({ width: 960, height: 900 });
    await writeFile(join(dir, 'chapters.json'), JSON.stringify(titles));
    command(process.env.PYTHON_BIN || 'python3', [
      join(root, 'tools', 'note-book', 'pack.py'),
      dir,
      lang,
      join(destination, 'TTKK-TK-notes-' + lang + '.epub'),
      editionTime,
    ]);
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  await rm(scratch, { recursive: true, force: true });
}
