import { socialHeadFor } from '../social/sections.mjs';
const origin = 'https://ttkk-tk.github.io';
const github = 'https://github.com/TTKK-TK/TTKK-TK.github.io';
const escapeText=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function publicTime(release,en){
  if(!release.publishedAt)return '<time datetime="'+release.date+'">'+release.date+'</time>';
  const milliseconds=Date.parse(release.publishedAt)+(en?0:8*60*60*1000);
  const date=new Date(milliseconds).toISOString().slice(0,16).replace('T',' ');
  return '<time datetime="'+release.publishedAt+'">'+date+(en?' UTC':' 北京时间')+'</time>';
}
const platforms = [
  ['windows-x64', 'Windows x64', 'Portfolio.exe'],
  ['linux-x64', 'Linux x64', './Portfolio'],
  ['macos-arm64', 'macOS · Apple silicon', './Portfolio'],
];
function validateEntry(release) {
  if(release.publishedAt!==undefined&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(release.publishedAt)||!Number.isFinite(Date.parse(release.publishedAt))))throw Error('Invalid publication time');
  if(release.summary!==undefined&&!['zh','en'].every(lang=>typeof release.summary?.[lang]==='string'&&release.summary[lang].trim()&&release.summary[lang].length<=400))
    throw Error('Invalid release summary');
  if (
    !/^\d+\.\d+\.\d+$/.test(release.version) ||
    !/^\d+$/.test(release.run) ||
    !/^\d{4}-\d\d-\d\d$/.test(release.date)
  )
    throw Error('Invalid personal release identity');
  if (!/^[0-9a-f]{40}$/.test(release.siteCommit) || !Array.isArray(release.files) || release.files.length !== platforms.length ||
      !Number.isSafeInteger(release.labCount)||release.labCount<1||
      !Number.isSafeInteger(release.fileCount)||release.fileCount<1)
    throw Error('Incomplete personal release');
  for (const [platform] of platforms) {
    const files = release.files.filter((f) => f.platform === platform);
    if (
      files.length !== 1 ||
      !Number.isSafeInteger(files[0].bytes) ||
      files[0].bytes <= 0 ||
      !/^([a-f0-9]{64})$/.test(files[0].sha256)
    )
      throw Error('Invalid release file ' + platform);
  }
  return release;
}
export function validateStudioRelease(release) {
  const versions=new Set();
  if(!Array.isArray(release.previous))throw Error('Missing release archive');
  for(const entry of [release,...release.previous]){
    validateEntry(entry);
    if(versions.has(entry.version))throw Error('Duplicate personal release version');
    versions.add(entry.version);
  }
  return release;
}
export function renderStudioDownload(locale, release) {
  validateStudioRelease(release);
  const en = locale === 'en',
    suffix = en ? 'en/' : '';
  const t = en
    ? {
        title: 'The offline site',
        intro:
          `Run the personal website, ${release.labCount} interactive labs, eight project notes, two captioned films and eight tools locally. Word comparisons include their own Python runtime.`,
        home: 'Homepage',
        other: '中文',
        download: 'Download ZIP',
        launch: 'After extracting the whole ZIP, open',
        checksum: 'File size and SHA-256',
        checks: 'Three-platform launch tests',
        code: 'Site revision',
        release: 'Release on GitHub',
        verify: 'Check your download',
        explain: 'Choose the ZIP you downloaded. This browser checks its size and SHA-256 locally.',
        pick: 'Choose a ZIP',
        manual: 'Show checksum commands',
        files: 'Published checksums',
        sample: 'Package contents are fixed at the linked revision.',
        report: 'Verification result',
        start: 'Start the local server',
        instructions:
          'Keep the launcher window open during the demo. Close it or press Ctrl+C to stop the server.',
      }
    : {
        title: '整站离线演示版',
        intro:
          `个人主页、${release.labCount} 个互动实验、八篇项目手记、两部带字幕的录像和八个工具都在包里。Word 对照所需的 Python 也随包提供。`,
        home: '个人主页',
        other: 'English',
        download: '下载 ZIP',
        launch: '完整解压后打开',
        checksum: '文件大小和 SHA-256',
        checks: '三平台启动记录',
        code: '网站内容版本',
        release: '在 GitHub 查看发行版',
        verify: '核对刚下载的文件',
        explain: '选择下载好的 ZIP。浏览器会在本机核对文件大小和 SHA-256。',
        pick: '选择 ZIP 文件',
        manual: '用系统命令核对',
        files: '公开校验值',
        sample: '包内内容固定在这个版本。',
        report: '文件核对结果',
        start: '启动本地网站',
        instructions: '演示时保持启动器窗口打开。结束后关闭窗口，或按 Ctrl+C 停止本地服务。',
      };
  const tag = 'personal-v' + release.version,
    releaseURL = github + '/releases/tag/' + tag,
    base = github + '/releases/download/' + tag + '/';
  const knownFiles=[release,...release.previous].flatMap(entry=>
    entry.files.map(file=>({...file,version:entry.version,current:entry.version===release.version})));
  const archive=release.previous.length?`<details class="release-archive"><summary>${en?'Earlier site downloads':'早期整站版本'}</summary><ul>${release.previous.map(entry=>
    `<li><a href="${github}/releases/tag/personal-v${entry.version}">v${entry.version}</a> · ${publicTime(entry,en)} · ${entry.fileCount}${en?' files per ZIP':' 个文件／包'}${entry.summary?'<p>'+escapeText(entry.summary[locale])+'</p>':''}</li>`).join('')}</ul></details>`:'';
  const cards = platforms
    .map(([id, name, program]) => {
      const f = release.files.find((f) => f.platform === id);
      return `<article id="${id}"><h2>${name}</h2><p class="size">${(f.bytes / 1e6).toFixed(2)} MB</p><a class="primary" href="${base}TTKK-Site-Demo-${id}.zip">${t.download}</a><p>${t.launch} <code>${program}</code></p><details><summary>${t.checksum}</summary><p>${f.bytes.toLocaleString(en ? 'en-US' : 'zh-CN')} bytes</p><code class="hash">${f.sha256}</code></details></article>`;
    })
    .join('\n');
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8">${socialHeadFor('/download/studio/', locale)}<meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${t.title} · TTKK-TK</title><meta name="description" content="${t.intro}"><meta name="theme-color" content="#f8f9f4"><link rel="canonical" href="${origin}/download/studio/${suffix}"><link rel="alternate" hreflang="zh-CN" href="${origin}/download/studio/"><link rel="alternate" hreflang="en" href="${origin}/download/studio/en/"><link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/personal.css"><link rel="stylesheet" href="/download/studio/studio.css"></head>
    <body><a href="#main" class="skip">${en ? 'Skip to downloads' : '跳到下载'}</a><header class="mast"><div class="shell bar"><a class="brand" href="/${suffix}"><img src="/mark.svg" width="34" height="34" alt="">TTKK-TK</a><nav><a href="/${suffix}">${t.home}</a><a class="language" href="${en ? '/download/studio/' : '/download/studio/en/'}" hreflang="${en ? 'zh-CN' : 'en'}">${t.other}</a></nav></div></header>
    <main id="main" class="shell release"><div class="release-head"><p class="release-id">v${release.version} · ${publicTime(release,en)}</p><h1>${t.title}<span>.</span></h1><p>${t.intro}</p></div>
    <div class="packages">${cards}</div><p class="instructions">${t.instructions} ${en?'The bundled site and tools run offline. GitHub source pages and public QR links need a connection.':'包内网站和工具可以断网使用。浏览 GitHub 原文件、扫码打开公开网址时需要联网。'}</p>
    ${release.summary?`<details class="changes"><summary>${en?'What’s in version ':'这个版本收录了什么 · v'}${release.version}</summary><p>${escapeText(release.summary[locale])}</p></details>`:''}
    <p class="kit-choice"><a href="/download/${suffix}">${en?'Only need the eight tools? Get the smaller tools-only kit.':'只想运行八个工具？下载较小的工具合集。'}</a></p>
    <section class="verification"><h2>${t.verify}<span>.</span></h2><p>${t.explain}</p><label id="pick" hidden>${t.pick}<input id="archive-file" type="file" accept=".zip,application/zip"><span class="drop-hint">${en?'Or drop one ZIP here.':'也可以把一个 ZIP 拖到这里。'}</span></label><p id="chosen-archive" hidden></p><p id="file-status" role="status" aria-label="${t.report}"></p><a id="matched-release" hidden></a><div id="replacement-files" hidden></div>
    <details><summary>${t.manual}</summary><dl><dt>Windows PowerShell</dt><dd><code>Get-FileHash .\u005cTTKK-Site-Demo-windows-x64.zip -Algorithm SHA256</code></dd><dt>Linux</dt><dd><code>sha256sum TTKK-Site-Demo-linux-x64.zip</code></dd><dt>macOS</dt><dd><code>shasum -a 256 TTKK-Site-Demo-macos-arm64.zip</code></dd></dl></details></section>
    <p class="release-links"><a href="${releaseURL}">${t.release}</a><a href="${base}SHA256SUMS">${t.files}</a><a href="${github}/actions/runs/${release.run}">${t.checks}</a></p><p class="snapshot">${t.sample} <a href="${github}/commit/${release.siteCommit}">${t.code} ${release.siteCommit.slice(0, 7)}</a></p>
    ${archive}<p class="snapshot">${en?'More from the live site':'网页版还可以'} · <a href="/log/terrain/${suffix}">${en?'Run the terrain performance study':'复跑山体性能实测'}</a> · <a href="/pocket/${suffix}#books">${en?'Download the field notes as an EPUB':'单独下载手记电子书'}</a></p></main><script type="application/json" id="release-files">${JSON.stringify(knownFiles)}</script><script type="module" src="/download/studio/check-file.mjs"></script></body></html>`;
}
