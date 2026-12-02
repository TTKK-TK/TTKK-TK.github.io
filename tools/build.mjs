import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { projects, categories } from '../data/projects.mjs';
import { ownerProjectViews } from './owner-projects.mjs';
import { journalEntries } from './journal-index.mjs';
import { renderFind } from './find.mjs';
import { sitemap } from './sitemap.mjs';
import { renderBrief } from './brief.mjs';
import { renderLogbook,renderLogFeed } from './logbook.mjs';
import { renderShowcase } from './showcase.mjs';
import { renderLab } from './lab.mjs';
import { renderAtlas, buildAtlasAssets } from './atlas.mjs';
import { renderStudioDownload } from './studio-download.mjs';
import { renderSourceWalk } from './source-walk.mjs';
import {buildDownloads} from './downloads.mjs';
import { renderPersonal } from './personal.mjs';
import { renderTerrainStory } from './terrain-story.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const github = 'https://github.com/TTKK-TK/',
  live = 'https://ttkk-tk.github.io/';
const escape = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const copy = {
  zh: {
    lang: 'zh-CN',
    title: 'TTKK-TK 作品集',
    intro: '在浏览器里剪片、辨音、看水流。选一件作品打开，或者从源码看它怎样实现。',
    work: '作品',
    methods: '怎样验证',
    other: 'English',
    profile: 'GitHub 主页',
    browse: '浏览全部作品',
    terrain: '原始高程',
    depth: '洼地填深',
    slider: '移动分隔线，对照原始高程与洼地填深',
    hero: '拖动分隔线，看同一块地形的地面和洼深。',
    live: '打开演示',
    source: '源码',
    proof: '验证方法',
    all: '全部',
    filter: '按用途筛选',
    search: '查找作品',
    placeholder: '搜索名称或技术',
    zero: '没有匹配的作品。',
    clear: '清除筛选',
    count: '件作品',
    workHead: '作品目录',
    note: '这些项目使用 AI 辅助开发。数值来自各仓库公开的样例或测试，截图取自实际运行的页面。',
    foot: '回到顶部',
    how: '从结果回到代码',
    howText: '下表列出了八件工具的实测结果。点开右侧链接，可以找到样例、运行方法或测试代码。',
    feature: '打开流域地形台',
    languageLink: '../en/work/',
    home: '个人主页',
  },
  en: {
    lang: 'en',
    title: 'Tools by TTKK-TK',
    intro:
      'Edit video and sound, follow water across a terrain, and inspect software behavior. Open a project or explore the code that makes it work.',
    work: 'Projects',
    methods: 'Verification',
    other: '中文',
    profile: 'GitHub profile',
    browse: 'Browse the projects',
    terrain: 'Elevation',
    depth: 'Fill depth',
    slider: 'Move the divider to compare elevation with fill depth',
    hero: 'Slide between two layers of the same terrain.',
    live: 'Try the demo',
    source: 'Source',
    proof: 'Verification',
    all: 'All',
    filter: 'Filter by category',
    search: 'Find a project',
    placeholder: 'Search names or technologies',
    zero: 'No matching projects.',
    clear: 'Clear filters',
    count: 'projects',
    workHead: 'Project directory',
    note: 'These projects were developed with AI assistance. Measurements come from the published fixtures or tests. The images show the actual applications.',
    foot: 'Back to top',
    how: 'From a result to its source',
    howText:
      'Each link leads to the fixture, reproduction steps, implementation or test behind the result. Measurements apply to the conditions described there.',
    feature: 'Open BasinSketch',
    languageLink: '../../work/',
    home: 'Personal homepage',
  },
};
export function render(locale, ownerRecords) {
  const l = copy[locale],
    p = locale === 'en' ? '../../' : '../',
    path = locale === 'en' ? 'en/work/' : 'work/';
  const additions = ownerProjectViews(locale, ownerRecords);
  const otherLanguage=locale==='en'?'zh':'en';
  const translated=new Map(ownerProjectViews(otherLanguage,ownerRecords).map(item=>[item.id,item]));
  const ownerLabel = locale === 'en' ? 'Personal projects' : '个人项目';
  const ownerCards = additions.map(item => {
    const name=escape(item.title), repo=escape(item.owner+'/'+item.repo);
    const demo=item.demo ? `<a href="${escape(item.demo)}">${l.live}</a>` : '';
    const evidence=item.verification ? `<a href="${escape(item.verification)}">${l.proof}</a>` : '';
    const tags=item.tech ? `<div class="tech">${escape(item.tech)}</div>` : '';
    const alternate=translated.get(item.id);
    const searchable=escape([item.owner,item.repo,item.title,item.desc,item.tech,ownerLabel,alternate.title,alternate.desc,alternate.tech].join(' '));
    return `<article class="project" data-category="owner" data-search="${searchable}" id="project-${escape(item.id)}"><a class="shot" href="${escape(item.url)}"><img src="${item.image}" alt="${escape(item.imageAlt)}" loading="lazy" decoding="async"></a><div class="cardbody"><div class="cardhead"><span class="repo">${repo}</span><span class="category">${ownerLabel}</span></div><h3>${name}</h3><p>${escape(item.desc)}</p>${tags}<div class="cardlinks">${demo}<a href="${escape(item.source)}">${l.source}</a>${evidence}</div></div></article>`;
  }).join('\n');
  const img = (name, alt) =>
    '<img src="' +
    p +
    'assets/' +
    name +
    '.jpg" alt="' +
    escape(alt) +
    '" loading="lazy" decoding="async">';
  const links = projects
    .map((o) => {
      const t = o[locale],
        source = github + o.repo,
        url = live + o.repo + '/' + o.path;
      const words = [o.repo, t.title, t.desc, t.measure, categories[o.category][locale], o.tech,
        o[otherLanguage].title,o[otherLanguage].desc,o[otherLanguage].measure,categories[o.category][otherLanguage]].join(
        ' '
      );
      return (
        '<article class="project" data-category="' +
        o.category +
        '" data-search="' +
        escape(words) +
        '" id="project-' +
        o.repo +
        '">' +
        '<a class="shot ' +
        o.image +
        '" href="' +
        url +
        '" aria-label="' +
        escape(l.live + ' · ' + o.repo) +
        '">' +
        img(o.image, t.alt) +
        '</a>' +
        '<div class="cardbody"><div class="cardhead"><span class="repo">' +
        o.repo +
        '</span><span class="category">' +
        categories[o.category][locale] +
        '</span></div>' +
        '<h3>' +
        escape(t.title) +
        '</h3><p>' +
        escape(t.desc) +
        '</p><div class="tech">' +
        escape(o.tech) +
        '</div>' +
        '<div class="cardlinks"><a href="' +
        url +
        '">' +
        l.live +
        ' ↗</a><a href="' +
        source +
        '">' +
        l.source +
        '</a><a class="case-link" href="'+journalEntries.find(note=>note.repo===o.repo)[locale][2]+'">'+
        (locale==='en'?'Project note':'项目手记')+'</a></div></div></article>'
      );
    })
    .join('\n');
  const methods = projects
    .map(
      (o) =>
        '<tr><th scope="row"><a href="#project-' +
        o.repo +
        '">' +
        o.repo +
        '</a></th><td>' +
        escape(o[locale].measure) +
        '</td>' +
        '<td><a aria-label="' +
        escape(l.proof + ' · ' + o.repo) +
        '" href="' +
        github +
        o.repo +
        '/blob/' + o.revision + '/' +
        o.evidence +
        '">' +
        l.proof +
        ' ↗</a></td></tr>'
    )
    .join('\n');
  return (
    '<!doctype html>\n<html lang="' +
    l.lang +
    '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f5f3ea">' +
    '<title>' +
    l.title +
    '</title><meta name="description" content="' +
    escape(l.intro) +
    '"><link rel="canonical" href="' +
    live +
    path +
    '"><link rel="alternate" hreflang="zh-CN" href="' +
    live +
    'work/"><link rel="alternate" hreflang="en" href="' +
    live +
    'en/work/">' +
    '<meta property="og:title" content="' +
    l.title +
    '"><meta property="og:description" content="' +
    escape(l.intro) +
    '"><meta property="og:image" content="' +
    live +
    'assets/basin.jpg"><meta property="og:type" content="website">' +
    '<link rel="icon" href="' +
    p +
    'mark.svg"><link rel="stylesheet" href="' +
    p +
    'style.css"></head><body id="top">' +
    '<header><div class="inner nav"><a class="brand" href="../" aria-label="TTKK-TK · ' + l.home + '" title="' + l.home + '"><img src="' +
    p +
    'mark.svg" alt="">TTKK-TK</a><nav><a href="#projects">' +
    l.work +
    '</a><a href="#verification">' +
    l.methods +
    '</a><a class="lang" hreflang="' +
    (locale === 'en' ? 'zh-CN' : 'en') +
    '" href="' +
    l.languageLink +
    '">' +
    l.other +
    '</a><a class="git" href="https://github.com/TTKK-TK">GitHub ↗</a></nav></div></header>' +
    '<main class="inner"><section class="hero"><div class="hero-copy"><h1>' +
    l.title +
    '</h1><p>' +
    escape(l.intro) +
    '</p><div class="hero-actions"><a class="cta" href="#projects">' +
    l.browse +
    ' ↓</a><a class="offline-link" href="'+p+'show/'+(locale==='en'?'en/':'')+'">'+(locale==='en'?'Build a showcase':'挑几件作品一起分享')+'</a><a class="offline-link" href="'+p+(locale==='en'?'download/en/':'download/')+'">' +
    (locale==='en'?'Download the offline kit':'下载离线版') + ' ↗</a><a class="offline-link" href="'+p+'tour/'+(locale==='en'?'en/':'')+'">'+
    (locale==='en'?'Watch the 27-second tour':'看 27 秒实操')+' ▷</a></div></div>' +
    '<figure class="showcase"><div class="stage"><img class="under" src="' +
    p +
    'assets/depth.jpg" width="822" height="466" alt="' +
    escape(l.depth) +
    '"><div class="clip"><img src="' +
    p +
    'assets/basin.jpg" width="822" height="466" alt="' +
    escape(l.terrain) +
    '"></div>' +
    '<span class="separator" aria-hidden="true"><i>↔</i></span><div class="maplabels" aria-hidden="true"><span>' +
    l.terrain +
    '</span><span>' +
    l.depth +
    '</span></div><input type="range" min="0" max="100" value="56" id="divider" aria-label="' +
    l.slider +
    '" hidden></div>' +
    '<figcaption><div><strong>BasinSketch</strong><p class="slide-hint" hidden>' +
    l.hero +
    '</p><noscript><p>' +
    l.terrain +
    ' / ' +
    l.depth +
    '</p></noscript></div><a href="' +
    live +
    'BasinSketch/" aria-label="' +
    l.feature +
    '">↗</a></figcaption></figure></section>' +
    '<section id="projects"><div class="sectionhead"><h2>' +
    l.workHead +
    '</h2><label class="search" hidden><span>' +
    l.search +
    '</span><input id="query" type="search" maxlength="160" placeholder="' +
    l.placeholder +
    '"></label></div>' +
    '<div class="filters" aria-label="' +
    l.filter +
    '" hidden><button data-filter="all" aria-pressed="true">' +
    l.all +
    ' <small>' +
    (projects.length+additions.length) +
    '</small></button>' +
    Object.entries(categories)
      .map(
        ([k, v]) =>
          '<button data-filter="' +
          k +
          '" aria-pressed="false">' +
          v[locale] +
          ' <small>' +
          projects.filter((x) => x.category === k).length +
          '</small></button>'
      )
      .join('') +
    (additions.length ? `<button data-filter="owner" aria-pressed="false">${ownerLabel} <small>${additions.length}</small></button>` : '') +
    '</div><noscript><p>'+(locale==='en'?'The full directory is shown here. Enable JavaScript to filter it.':'当前显示完整目录。启用 JavaScript 后可以筛选作品。')+'</p></noscript><div id="filter-share" hidden><button id="copy-filter" type="button">'+(locale==='en'?'Copy this filtered directory':'复制当前筛选链接')+'</button><span id="filter-feedback" role="status"></span><input id="filter-url" readonly hidden aria-label="'+(locale==='en'?'Public directory link':'公开作品目录链接')+'"></div><div class="grid">' + ownerCards +
    links +
    '</div><p id="empty" hidden>' +
    l.zero +
    ' <button id="reset">' +
    l.clear +
    '</button></p><span id="match" class="sr" role="status" data-unit="' +
    l.count +
    '"></span></section>' +
    '<section id="verification"><div class="sectionhead"><h2>' +
    l.how +
    '</h2><a class="offline-link" href="'+p+(locale==='en'?'checks/en/':'checks/')+'">'+
    (locale==='en'?'Build and deployment records':'查看提交、测试与部署记录')+' ↗</a></div><p class="explain">' +
    l.howText +
    '</p><div class="evidence-table" role="region" tabindex="0" aria-label="' +
    (locale === 'en' ? 'Project verification table' : '作品验证方法表') +
    '"><table><tbody>' +
    methods +
    '</tbody></table></div></section>' +
    '<footer><div><strong>TTKK-TK</strong><p>' +
    l.note +
    '</p></div><a href="#top">' +
    l.foot +
    ' ↑</a></footer></main><script type="module" src="' +
    p +
    'site.mjs"></script></body></html>\n'
  );
}
export async function build(check = false) {
  await buildDownloads(check);
  const studioRelease=JSON.parse(await readFile(join(root,'data','personal-release.json'),'utf8'));
  await buildAtlasAssets(check);
  const mapPath = join(root, 'sitemap.xml');
  if (check) {
    if (await readFile(mapPath, 'utf8') !== sitemap()) throw Error('Out-of-date sitemap.xml');
  } else {
    await writeFile(mapPath, sitemap());
  }
  for (const locale of ['zh', 'en']) {
    const languageDir = locale === 'en' ? join(root, 'en') : root;
    for (const [dir, html,filename='index.html'] of [
      [languageDir, renderPersonal(locale)],
      [join(languageDir, 'work'), render(locale)],
      [join(root, 'find', locale === 'en' ? 'en' : ''), renderFind(locale)],
      [join(root, 'brief', locale === 'en' ? 'en' : ''), renderBrief(locale)],
      [join(root, 'log', locale === 'en' ? 'en' : ''), renderLogbook(locale)],
      [join(root, 'log', locale === 'en' ? 'en' : ''), renderLogFeed(locale),'feed.xml'],
      [join(root, 'log','terrain',locale==='en'?'en':''),renderTerrainStory(locale)],
      [join(root, 'show', locale === 'en' ? 'en' : ''), renderShowcase(locale)],
      [join(root, 'lab', locale === 'en' ? 'en' : ''), renderLab(locale)],
      [join(root, 'atlas', locale === 'en' ? 'en' : ''), renderAtlas(locale)],
      [join(root,'download','studio',locale === 'en' ? 'en' : ''),renderStudioDownload(locale,studioRelease)],
      [join(root,'code',locale === 'en' ? 'en' : ''),renderSourceWalk(locale)],
    ]) {
      const file = join(dir, filename);
      if (check) {
        if ((await readFile(file, 'utf8')) !== html)
          throw Error('Out-of-date ' + file + '. Run node tools/build.mjs.');
      } else {
        await mkdir(dir, { recursive: true });
        await writeFile(file, html);
      }
    }
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await build(process.argv.includes('--check'));
