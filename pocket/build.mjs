import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('./', import.meta.url));
const site = dirname(directory.replace(/[\\/]$/, ''));
const check = process.argv.includes('--check');
const notes = ['saddle', 'whistle', 'room'];
const files = [];
const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex');
async function output(path, content) {
  const file = join(directory, path);
  const bytes = Buffer.from(content);
  if (check) {
    if (!(await readFile(file)).equals(bytes)) throw Error('Regenerate pocket/' + path);
  } else {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  return bytes;
}
async function add(path, content) {
  const bytes = content === undefined ? await readFile(join(directory, path)) : await output(path, content);
  files.push({ path, bytes: bytes.length, sha256: fingerprint(bytes) });
}
const copy = {
  zh: {
    title: '随身阅读册', lang: 'zh-CN', other: 'English', index: '阅读目录', online: '在线原文',
    lead: '把三篇手记的中英文、插图和两段音频存到这台设备。断网后，用同一浏览器打开这个网址。',
    save: '保存到本机', clear: '清除本机副本', ready: '正在读取本机状态…',
    noScript: '本页可以在线阅读。请启用 JavaScript 后保存离线副本。',
    foot: '演示与源码链接需要联网。浏览器清除网站数据后，可重新保存。',
    skip: '跳到正文', name: '阅读册保存选项',
  },
  en: {
    title: 'Pocket reader', lang: 'en', other: '中文', index: 'Contents', online: 'Online original',
    lead: 'Keep three field notes in both languages, their illustrations and two audio clips on this device. Reopen this address in the same browser when offline.',
    save: 'Save on this device', clear: 'Remove saved copy', ready: 'Checking this device…',
    noScript: 'You can read this page online. Turn on JavaScript to save an offline copy.',
    foot: 'Live demos and source links need a connection. Save again if your browser clears site data.',
    skip: 'Skip to content', name: 'Offline reading options',
  },
};
for (const locale of ['zh', 'en']) {
  const t = copy[locale], english = locale === 'en';
  const prefix = english ? 'en/' : '';
  for (const slug of ['', ...notes]) {
    const tail = slug ? slug + '/' : '';
    const path = prefix + tail;
    const original = await readFile(join(site, 'notes', path, 'index.html'), 'utf8');
    let main = original.match(/<main\b[\s\S]*?<\/main>/)?.[0];
    if (!main) throw Error('Missing main in ' + path);
    if (!slug) {
      const included = new Set();
      main = main.replace(/<a\b[^>]*\bclass="note-card"[^>]*>[\s\S]*?<\/a\s*>/g, card => {
        const href = card.match(/\bhref="([^"]+)"/)?.[1];
        const name = notes.find(note => href === '/notes/' + prefix + note + '/');
        if (!name) return '';
        included.add(name);
        return card;
      });
      if (included.size !== notes.length) throw Error('Cannot locate the three original note cards in ' + path);
      main = main.replace(/<h1>[\s\S]*?<\/h1>/, '<h1>' + t.title + '<em>.</em></h1>');
      main = main.replace(/^[ \t]+\r?\n/gm, '');
    }
    main = main.replace(/"(\/notes\/(?:en\/)?(?:(?:saddle|whistle|room)\/)?)"/g,
      (_, href) => '"' + href.replace('/notes/', '/pocket/') + '"')
      .replaceAll('"/notes/assets/', '"/pocket/assets/');
    const title = slug ? original.match(/<title>([^<]+)<\/title>/)[1] : t.title + ' · TTKK-TK';
    const controls = `<section class="shell reader" aria-label="${t.name}">
      <p>${t.lead}</p><div class="reader-controls"><button id="save" type="button" hidden>${t.save}</button>
      <button id="clear" type="button" hidden>${t.clear}</button><span id="edition-size"></span></div>
      <p id="status" role="status" aria-live="polite"></p><noscript><p>${t.noScript}</p></noscript></section>`;
    const html = `<!doctype html>
<html lang="${t.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="theme-color" content="#f8f9f4">
<link rel="canonical" href="https://ttkk-tk.github.io/pocket/${path}"><link rel="alternate" hreflang="zh-CN" href="https://ttkk-tk.github.io/pocket/${tail}"><link rel="alternate" hreflang="en" href="https://ttkk-tk.github.io/pocket/en/${tail}">
<link rel="icon" href="/pocket/assets/mark.svg"><link rel="stylesheet" href="/pocket/note.css"><link rel="stylesheet" href="/pocket/style.css"></head>
<body><a class="skip" href="#main">${t.skip}</a><header class="mast"><div class="shell">
<a class="brand" href="/pocket/${prefix}"><img src="/pocket/assets/mark.svg" width="30" height="30" alt="">${t.title}</a>
<nav><a href="/notes/${path}">${t.online} ↗</a><a class="lang" hreflang="${english ? 'zh-CN' : 'en'}" href="/pocket/${english ? '' : 'en/'}${tail}">${t.other}</a></nav>
</div></header>${slug ? '' : controls}${main}${slug ? controls : ''}
<footer class="base"><div class="shell"><a href="/pocket/${prefix}">${t.index}</a><p>${t.foot}</p><a href="/notes/${path}">${t.online} ↗</a></div></footer>
<script type="module" src="/pocket/app.mjs"></script><script type="module" src="/pocket/reading.mjs"></script>${slug ? '<script type="module" src="/pocket/note.mjs"></script>' : ''}</body></html>
`;
    await add(path + 'index.html', html);
  }
}
for (const name of ['saddle.json', 'whistle-original.wav', 'whistle-filtered.wav', 'whistle-original.webp', 'whistle-filtered.webp']) {
  await add('assets/' + name, await readFile(join(site, 'notes', 'assets', name)));
}
for (const [source, name] of [['mark.svg', 'mark.svg'], ['assets/personal/bricolage-latin.woff2', 'bricolage-latin.woff2'], ['assets/personal/bricolage-LICENSE.txt', 'bricolage-LICENSE.txt']]) {
  await add('assets/' + name, await readFile(join(site, source)));
}
await add('note.css', (await readFile(join(site, 'notes/note.css'), 'utf8')).replaceAll('/assets/personal/', '/pocket/assets/'));
await add('note.mjs', (await readFile(join(site, 'notes/note.mjs'), 'utf8')).replaceAll('/notes/assets/', '/pocket/assets/'));
await add('reading.mjs', await readFile(join(site,'notes/reading.mjs')));
await add('style.css');
await add('app.mjs');
files.sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
const edition = { version: fingerprint(JSON.stringify(files)), bytes: files.reduce((n, file) => n + file.bytes, 0), files };
await output('edition.json', JSON.stringify(edition, null, 2) + '\n');
console.log(`Pocket reader: ${files.length} files, ${edition.bytes} bytes, ${edition.version.slice(0,12)}`);
