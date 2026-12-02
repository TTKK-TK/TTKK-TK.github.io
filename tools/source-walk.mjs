import { socialHeadFor } from '../social/sections.mjs';
import { readFileSync } from 'node:fs';
import { sourceWalk } from '../data/source-walk.mjs';

const site = 'https://ttkk-tk.github.io';
const records = JSON.parse(
  readFileSync(new URL('../data/code-excerpts.json', import.meta.url), 'utf8')
);
const escape = (text) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

function excerpt(item, role, labels) {
  const [path, start, end, focus] = item[role];
  const link = `https://github.com/TTKK-TK/${item.repo}/blob/${item.revision}/${path}#L${start}-L${end}`;
  const raw = `https://raw.githubusercontent.com/TTKK-TK/${item.repo}/${item.revision}/${path}`;
  const lines = records[item.id][role].lines;
  if (lines.length !== end - start + 1) throw Error('Out-of-date code excerpt: ' + path);
  const markup = lines
    .map(
      (line, i) =>
        `<span id="${item.id}-${role}-L${start+i}" class="source-line${start + i === focus ? ' chosen' : ''}"><span class="ln" aria-hidden="true">${start + i}</span><span>${escape(line)}</span></span>`
    )
    .join('');
  return `<div class="excerpt-head"><span>${labels[role]}</span><div class="excerpt-links"><a href="${link}">${escape(path)} · ${start}–${end}</a><a href="${raw}" aria-label="${labels.raw} · ${escape(path)}">${labels.raw}</a></div></div><pre class="source-pre" tabindex="0" aria-label="${labels[role]} · ${escape(path)}"><code>${markup}</code></pre>`;
}
export function renderSourceWalk(lang) {
  const en = lang === 'en';
  const t = en
    ? {
        title: 'Inside the code',
        intro:
          'Five implementation decisions in five languages. Each excerpt is paired with its test and the exact file revision.',
        code: 'Implementation',
        test: 'Test',
        revision: 'Pinned revision',
        raw: 'Raw file',
        demo: 'Open the demo',
        home: 'Homepage',
        skip: 'Skip to the code',
        instruction: 'The tinted line is the one discussed in the text.',
        other: '中文',
      }
    : {
        title: '读一段源码',
        intro:
          '五种语言，五个具体决定。每段实现旁边都放了对应测试，点文件名可以打开当时的完整代码。',
        code: '实现',
        test: '测试',
        revision: '对应版本',
        raw: '原始文件',
        demo: '打开演示',
        home: '个人主页',
        skip: '跳到源码',
        instruction: '底色较亮的一行对应上方说明。',
        other: 'English',
      };
  const sections = sourceWalk
    .map((item, i) => {
      const [heading, body, check] = item[lang];
      const project = item.repo === 'TTKK-TK.github.io' ? 'Between Two Nodes' : item.repo;
      const demo = item.id === 'routes' && en ? '/routes/en/?off=DE' : item.demo;
      return `<details class="source-case" id="${item.id}" ${i === 0 ? 'open' : ''}><summary><span class="lang-code">${item.language}</span><span class="case-title">${escape(heading)}</span><span class="project-label">${project}</span></summary>
    <div class="case-body"><p>${escape(body)}</p>${excerpt(item, 'code', t)}<p>${escape(check)}</p>${excerpt(item, 'test', t)}
    <div class="source-links"><a href="${site}${demo}">${t.demo}</a><a href="https://github.com/TTKK-TK/${item.repo}/commit/${item.revision}">${t.revision} <code>${item.revision.slice(0, 7)}</code></a></div></div></details>`;
    })
    .join('\n');
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8">${socialHeadFor('/code/', lang)}<meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.title} · TTKK-TK</title><meta name="description" content="${t.intro}">
    <link rel="icon" href="/mark.svg"><link rel="canonical" href="${site}/code/${en ? 'en/' : ''}"><link rel="alternate" hreflang="zh-CN" href="${site}/code/"><link rel="alternate" hreflang="en" href="${site}/code/en/">
    <link rel="stylesheet" href="/personal.css"><link rel="stylesheet" href="/code/code.css"></head><body><a class="skip" href="#cases">${t.skip}</a><header class="mast"><div class="shell bar"><a class="brand" href="/${en ? 'en/' : ''}"><img src="/mark.svg" width="34" height="34" alt="">TTKK-TK</a><nav><a href="/${en ? 'en/' : ''}">${t.home}</a><a class="language" id="other" hreflang="${en ? 'zh-CN' : 'en'}" href="${en ? '/code/' : '/code/en/'}">${t.other}</a></nav></div></header>
    <main class="shell codebook"><h1>${t.title}<span>.</span></h1><p class="lede">${t.intro}</p>
    <nav class="jump" aria-label="${en ? 'Programming languages' : '编程语言'}">${sourceWalk.map((s) => `<a href="#${s.id}">${s.language}</a>`).join('')}</nav>
    <p class="hint">${t.instruction} <a href="/find/${en?'en/':''}?type=code&amp;focus=1">${en?'Search these files and code lines':'搜索文件名和代码行'}</a></p><div id="cases">${sections}</div></main><script type="module" src="/code/navigation.mjs"></script></body></html>`;
}
