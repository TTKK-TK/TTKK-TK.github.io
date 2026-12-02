import { socialHeadFor } from '../social/sections.mjs';
import { projects } from '../data/projects.mjs';
import { notes } from '../data/personal-pages.mjs';

const origin = 'https://ttkk-tk.github.io';
const github = 'https://github.com/TTKK-TK';
const info = {
  zh: {
    heading: '作品一页纸',
    home: '个人主页',
    other: 'English',
    pdf: '下载单页 PDF',
    print: '打印',
    tag: '创意编程 · 浏览器工具',
    intro: '用小工具看清一个具体问题。这里选了三个可以在浏览器里重做的例子。',
    featured: '三个项目',
    more: '另外五件作品',
    try: '在线体验',
    note: '读手记',
    source: '源码',
    foot: '扫码打开个人网站',
    ai: '这些项目使用 AI 辅助开发，数值取自各项目的公开样例。',
    desc: [
      '在 11 × 7 格的样例中，把东垭口从 16 米挖到 8 米，25 格改向东出口。可逐格对照前后两张图。',
      '在原创短曲《铜阶》里框选 1500 Hz 尖响。目标衰减 30 dB，导出的左声道在 3.25–3.45 秒实测降低 29.84 dB。',
      '5 间教室中的一间临时停用一节，16 场活动里至少要挪 3 场。把上限压到 2 场，独立求解器确认无解。',
    ],
  },
  en: {
    heading: 'The one-page portfolio',
    home: 'Homepage',
    other: '中文',
    pdf: 'Download one-page PDF',
    print: 'Print',
    tag: 'Creative coding · Browser tools',
    intro:
      'Small tools for specific questions. Try these three examples in a browser, then verify the results.',
    featured: 'Three projects',
    more: 'Five more tools',
    try: 'Try it',
    note: 'Read the note',
    source: 'Source',
    foot: 'Scan to open the website',
    ai: 'Developed with AI assistance. Figures refer to the published project samples.',
    desc: [
      'On an 11 × 7 grid, lowering the eastern saddle from 16 to 8 metres redirects 25 cells to the eastern outlet. Compare the two maps cell by cell.',
      'Select the 1,500 Hz whistle in Copper Steps. With a nominal 30 dB cut, the exported left channel measures 29.84 dB lower over 3.25–3.45 seconds.',
      'Close one room for one period in a 16-session, five-room timetable. At least three sessions must move. An independent solver rules out two moves.',
    ],
  },
};

export function renderBrief(locale) {
  const en = locale === 'en';
  const t = info[locale];
  const page = '/brief/' + (en ? 'en/' : '');
  const home = origin + (en ? '/en/' : '/');
  const highlighted = new Set(notes.map((n) => n.repo));
  const cards = notes
    .map((note, i) => {
      const p = projects.find((project) => project.repo === note.repo);
      const demo = origin + '/' + p.repo + '/' + p.path;
      return `<article><img src="/assets/personal/${p.repo.toLowerCase()}.webp" width="760" height="440" alt="${p[locale].title}"><div><h3>${p.repo}</h3><p>${t.desc[i]}</p><div class="brief-links"><a href="${demo}">${t.try}</a><a href="${origin}${note[locale][2]}">${t.note}</a><a href="${github}/${p.repo}">${t.source}</a></div></div></article>`;
    })
    .join('\n');
  const remaining = projects
    .filter((p) => !highlighted.has(p.repo))
    .map(
      (p) =>
        `<li><a href="${origin}/${p.repo}/${p.path}"><b>${p.repo}</b> <span>${p[locale].title}</span></a></li>`
    )
    .join('\n');
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8">${socialHeadFor('/brief/', locale)}<meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${t.heading} · TTKK-TK</title><meta name="description" content="${t.intro}"><link rel="icon" href="/mark.svg"><link rel="canonical" href="${origin}${page}">
  <link rel="alternate" hreflang="zh-CN" href="${origin}/brief/"><link rel="alternate" hreflang="en" href="${origin}/brief/en/">
  <link rel="stylesheet" href="/personal.css"><link rel="stylesheet" href="/brief/brief.css"></head><body>
  <header class="mast"><div class="shell bar"><a class="brand" href="${home}"><img src="/mark.svg" width="34" height="34" alt="">TTKK-TK</a>
    <nav><a href="${home}">${t.home}</a><a class="language" hreflang="${en ? 'zh-CN' : 'en'}" href="${en ? '/brief/' : '/brief/en/'}">${t.other}</a></nav></div></header>
  <main class="brief"><div class="brief-top"><div><span class="brief-role">${t.tag}</span><h1>TTKK-TK<span>.</span></h1><h2>${t.heading}</h2></div><img src="/assets/personal/terrain-poster.webp" class="brief-terrain" width="800" height="520" alt=""></div>
    <p class="brief-intro">${t.intro}</p><div class="brief-actions"><a class="primary" href="${page}TTKK-TK-Portfolio.pdf" download>${t.pdf}</a><button type="button" hidden>${t.print}</button></div>
    <section class="brief-projects"><h2>${t.featured}</h2>${cards}</section>
    <section class="brief-more"><h2>${t.more}</h2><ul>${remaining}</ul></section>
    <footer class="brief-footer"><div><p><a href="${home}">${home.replace('https://', '')}</a> &nbsp;·&nbsp; <a href="${github}">github.com/TTKK-TK</a></p><p>${t.ai}</p></div><a href="${home}" class="qr"><img src="/brief/home-${locale}.png" width="148" height="148" alt="${t.foot}"></a></footer>
  </main><script type="module" src="/brief/print.mjs"></script></body></html>`;
}
