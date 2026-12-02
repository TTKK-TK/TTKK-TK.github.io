import { projects, categories } from '../data/projects.mjs';
import { ownerProjectViews } from './owner-projects.mjs';
import {sourceRows} from './source-search.mjs';
import { labs } from '../data/personal-pages.mjs';
import { journalEntries } from './journal-index.mjs';
import { readFileSync } from 'node:fs';

const passages = JSON.parse(
  readFileSync(new URL('../data/note-passages.json', import.meta.url), 'utf8')
);

const origin = 'https://ttkk-tk.github.io';
const labels = {
  zh: {
    title: '站内搜索',
    home: '个人主页',
    other: 'English',
    projects: '工具',
    pages: '站内页面',
    search: '搜索',
    all: '全部',
    clear: '清除条件',
    zero: '没有找到，试试作品名或技术名。',
    placeholder: '例如：声音、WAV、课表',
    count: '个结果',
    hint: '按名称、问题或技术查找。',
    skip: '跳到搜索结果',
  },
  en: {
    title: 'Search the site',
    home: 'Homepage',
    other: '中文',
    projects: 'Tools',
    pages: 'Site pages',
    search: 'Search',
    all: 'All',
    clear: 'Clear filters',
    zero: 'No matches. Try a tool name or a technology.',
    placeholder: 'Try sound, WAV, or timetables',
    count: 'results',
    hint: 'Look up a name, question or technology.',
    skip: 'Skip to results',
  },
};
const sitePages = [
  {
    zh:['画同一座山，要查多少个三角形？','首页地形优化的原始用时、三角形检查次数与浏览器几何对照。','/log/terrain/'],
    en:['How many triangles does one mountain take?','Raw terrain benchmark timings, contour indexing and an in-browser geometry comparison.','/log/terrain/en/'],
  },
  {
    zh: [
      '读一段源码',
      '读 C、C++20、Go、Python、JavaScript 的五段实现和对应测试，查原文件与具体行。',
      '/code/',
    ],
    en: [
      'Inside the code',
      'Explore five actual C, C++20, Go, Python and JavaScript implementations alongside their tests.',
      '/code/en/',
    ],
  },
  {
    zh: [
      '整站离线演示版',
      '下载完整个人网站，在本机运行互动实验、手记和工具。用 SHA-256 核对当前或旧版 ZIP。',
      '/download/studio/',
    ],
    en: [
      'The offline site',
      'Run the site, labs, notes and tools offline. Check current and earlier ZIP downloads by SHA-256.',
      '/download/studio/en/',
    ],
  },
  {
    zh: ['山地采样卡', '在同一格读出相对高程、水路、版画切层和音高，可下载矢量卡片。', '/atlas/'],
    en: [
      'Terrain sample card',
      'Read one cell as a water route, a contour band and a musical pitch. Save its vector card.',
      '/atlas/en/',
    ],
  },
  {
    zh: ['互动实验室', '三种读同一座山的方式，以及三个路由、声音和对时实验。', '/lab/'],
    en: [
      'Interactive lab',
      'Three ways to read a mountain, plus experiments in routing, audio packets and clock synchronization.',
      '/lab/en/',
    ],
  },
  {
    zh: ['亲手复算', '重算水路、最短路、PCM 采样和 SVG 轮廓，读回 MIDI 音符，核对钟差，下载本次结果。', '/bench/'],
    en: [
      'Reproduction Bench',
      'Check drainage, routes, PCM, SVG, decoded MIDI notes and clock offsets against independent references.',
      '/bench/en/',
    ],
  },
  {
    zh: ['展示清单', '选择并排序作品，生成可逐件演示的分享地址。', '/show/'],
    en: [
      'Build a showcase',
      'Choose projects, change the order and share a guided presentation.',
      '/show/en/',
    ],
  },
  {
    zh: ['随身阅读册', '从八篇双语手记中挑选，按篇保存插图和音频。', '/pocket/'],
    en: [
      'Pocket reader',
      'Choose any of eight bilingual field notes and save their diagrams and audio for offline reading.',
      '/pocket/en/',
    ],
  },
  {
    zh: ['制作日志', '从公开提交查找作品的实现细节和历史版本。', '/log/'],
    en: [
      'Build log',
      'Trace the implementation through public commits and original tests.',
      '/log/en/',
    ],
  },
  {
    zh: ['作品一页纸', '浏览、打印或下载单页项目介绍 PDF。', '/brief/'],
    en: [
      'One-page portfolio',
      'Read, print or download the illustrated project brief as a PDF.',
      '/brief/en/',
    ],
  },
  ...labs.map((lab) => ({ ...lab.page, group: 'labs' })),
  ...journalEntries.map((note) => ({ ...note, group: 'notes' })),
  {
    zh: ['项目手记', '从八个可以亲手验证的例子读懂这些项目。', '/notes/'],
    en: ['Project notes', 'Explore eight reproducible examples behind the tools.', '/notes/en/'],
  },
  {
    zh: ['作品目录', '按用途浏览八个工具，查看演示和源码。', '/work/'],
    en: ['Project directory', 'Browse eight tools by subject, with demos and source.', '/en/work/'],
  },
  {
    zh: ['27 秒实操', '看三段真实操作，可切换中英字幕、按镜头重放。', '/tour/'],
    en: [
      '27-second tour',
      'Replay three real workflows by chapter with captions in English and Chinese.',
      '/tour/en/',
    ],
  },
  {
    zh: ['20 秒逛个人网站', '旋转山体，在西坡落雨，再切换维修前后的课表。', '/tour/site/'],
    en: [
      '20-second site walk',
      'Turn the terrain, place a raindrop on the western slope and compare timetables.',
      '/tour/en/site/',
    ],
  },
  {
    zh: ['复核记录', '查看项目的源码版本、测试和部署。', '/checks/'],
    en: ['Verification records', 'Inspect source revisions, tests and deployments.', '/checks/en/'],
  },
  {
    zh: ['下载离线合集', 'Windows、Linux 和 Apple 芯片 Mac 的可下载工具。', '/download/'],
    en: [
      'Offline downloads',
      'Download the tools for Windows, Linux or Apple silicon Macs.',
      '/download/en/',
    ],
  },
];
const escape = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
const languages = ['zh', 'en'];

function entries(locale, ownerRecords) {
  const items = projects.map((p) => ({
    group: 'projects',
    title: p.repo,
    sub: p[locale].title,
    info: p[locale].desc,
    url: origin + '/' + p.repo + '/' + p.path,
    aliases: [
      p.tech,
      ...languages.flatMap((l) => [p[l].title, p[l].desc, p[l].measure, categories[p.category][l]]),
    ].join(' '),
  }));
  for (const page of sitePages) {
    const [title, info, url] = page[locale];
    items.push({
      group: page.group || 'pages',
      title,
      info,
      url,
      sub: page.repo || '',
      aliases: [page.repo || '', ...languages.flatMap((l) => page[l].slice(0, 2))].join(' '),
    });
  }
  const otherLanguage = new Map(ownerProjectViews(locale==='en'?'zh':'en',ownerRecords).map(item=>[item.id,item]));
  const additions=ownerProjectViews(locale,ownerRecords).map(item=>({
    group:'projects',title:item.title,sub:item.owner+'/'+item.repo,info:item.desc,url:item.url,
    aliases:[item.title,item.owner,item.repo,item.desc,item.tech,otherLanguage.get(item.id).title,
      otherLanguage.get(item.id).desc,otherLanguage.get(item.id).tech].join(' '),
  }));
  return [...additions,...items,...sourceRows(locale)];
}

export function renderFind(locale, ownerRecords) {
  const en = locale === 'en';
  const lang = en ? 'en' : 'zh-CN';
  const t = { ...labels[locale], labs: en ? 'Experiments' : '实验', notes: en ? 'Notes' : '手记',code:en?'Source code':'源码' };
  const path = '/find/' + (en ? 'en/' : '');
  const localized = entries(locale, ownerRecords);
  const searchable = Object.fromEntries(
    localized
      .filter((item) => item.parts||Object.hasOwn(passages, item.url))
      .map((item) => [item.url, item.parts||passages[item.url]])
  );
  const rows = localized
    .map(
      (
        item
      ) => `<li data-result="${item.group}" data-keywords="${escape(item.title + ' ' + item.aliases)}">
    <a href="${escape(item.url)}"><span class="entry"><strong>${escape(item.title)}</strong>${item.sub ? ' <span>' + escape(item.sub) + '</span>' : ''}</span><span class="desc">${escape(item.info)}</span><small>${escape(t[item.group])}</small></a></li>`
    )
    .join('\n');
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${t.title} · TTKK-TK</title><meta name="description" content="${t.hint}">
  <link rel="canonical" href="${origin}${path}"><link rel="alternate" hreflang="zh-CN" href="${origin}/find/"><link rel="alternate" hreflang="en" href="${origin}/find/en/">
  <link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/personal.css"><link rel="stylesheet" href="/find/search.css"></head>
  <body id="top"><a href="#results" class="skip">${t.skip}</a><header class="mast"><div class="shell bar"><a class="brand" href="${en ? '/en/' : '/'}" aria-label="TTKK-TK · ${t.home}"><img src="/mark.svg" width="34" height="34" alt="">TTKK-TK</a><nav><a href="${en ? '/en/' : '/'}">${t.home}</a><a class="language" hreflang="${en ? 'zh-CN' : 'en'}" href="${en ? '/find/' : '/find/en/'}">${t.other}</a></nav></div></header>
  <main class="search-page shell"><h1>${t.title}<span>.</span></h1><p class="search-intro">${t.hint}</p>
  <form id="lookup" role="search" hidden><label class="sr" for="term">${t.search}</label><div class="searchbox"><i class="magnifier" aria-hidden="true"></i><input type="search" id="term" name="q" placeholder="${t.placeholder}" autocomplete="off" maxlength="180"><button id="clear" type="button" hidden>${t.clear}</button></div>
  <div class="scopes" aria-label="${t.title}">${['all', 'projects', 'labs', 'notes', 'code', 'pages'].map((key) => `<button type="button" data-scope="${key}" aria-pressed="${key === 'all'}">${t[key]}</button>`).join('')}</div></form>
  <p class="result-count" role="status" data-unit="${t.count}"></p><ul id="results" tabindex="-1">${rows}</ul><p id="nothing" hidden>${t.zero}</p>
  </main><script type="application/json" id="passages">${JSON.stringify(searchable).replaceAll('<', '\\u003c')}</script><script type="module" src="/find/search.mjs"></script></body></html>
`;
}
