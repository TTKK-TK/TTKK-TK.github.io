import { projects } from '../data/projects.mjs';
import { field, labs, notes } from '../data/personal-pages.mjs';
import { htmlProfile, loadProfile } from './profile.mjs';
import { loadOwnerProjects,ownerProjectID,ownerProjectViews } from './owner-projects.mjs';

const origin = 'https://ttkk-tk.github.io';
const profile = 'https://github.com/TTKK-TK';
export const defaultFeatured = Object.freeze(['BasinSketch', 'ToneWeft', 'SlotMosaic']);

export function featuredCatalog(records){
  return [...projects.map(p=>({id:p.repo,zh:p.repo+' · '+p.zh.title,en:p.repo+' · '+p.en.title})),
    ...ownerProjectViews('zh',records).map((p,i)=>({id:p.id,zh:p.title,en:records[i].en.title}))];
}
export function resolveFeatured(saved,catalog,{strict=false}={}){
  const known=new Set(catalog.map(p=>p.id));
  const ids=Array.isArray(saved)?[...new Set(saved.filter(id=>known.has(id)))].slice(0,3):[];
  const valid=Array.isArray(saved)&&ids.length>0&&ids.length===saved.length;
  if(strict&&!valid)throw Object.assign(Error('请选择一至三件已保存的作品，每件只能出现一次。'),{status:400});
  return {ids:ids.length?ids:[...defaultFeatured],recovered:saved!==undefined&&!valid};
}
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const words = {
  zh: {
    lang: 'zh-CN',
    title: 'TTKK-TK · 个人网站',
    skip: '跳到正文',
    work: '作品',
    about: '关于我',
    language: 'English',
    home: '个人主页',
    greet: '你好，我是',
    browse: '看我的作品',
    tour: '看 27 秒演示',
    selected: '精选作品',
    all: '完整作品目录',
    specimen: '地形习作',
    rotate: '旋转',
    reset: '复位',
    drag: '拖动可以旋转。左右方向键每次转 20°，Home 键回到初始视角。',
    terrainAlt: '一块有山脊、河谷和岩层的合成地形',
    bioHead: '关于我',
    github: '去 GitHub 看源码',
    checks: '查看验证记录',
    offline: '整站离线版',
    top: '回到顶部',
    note: '这些作品使用 AI 辅助开发。',
    focus: [
      '改一格高程，看水流改道。',
      '圈出一声尖响，听听前后的差别。',
      '关闭一间教室，算出最少要挪几场课。',
    ],
    category: ['地形与水文', '声音与信号', '排程与优化'],
    imageAlt: [
      '近处沟谷伸向山脊，左侧的洼地四周被高地围住。',
      '《铜阶》的频谱，框内的细亮线是第 2 到第 5 秒的 1500 Hz 尖响。',
      '周一教室维修后的彩色课表，橙框标出改期的课程。',
    ],
    demos: '打开演示',
    details: '样例与方法',
  },
  en: {
    lang: 'en',
    title: 'TTKK-TK · Personal website',
    skip: 'Skip to content',
    work: 'Work',
    about: 'About',
    language: '中文',
    home: 'Homepage',
    greet: 'Hello, I’m',
    browse: 'Explore my work',
    tour: 'Watch the 27s tour',
    selected: 'Selected work',
    all: 'Full project directory',
    specimen: 'Terrain study',
    rotate: 'Rotate',
    reset: 'Reset',
    drag: 'Drag to rotate. The arrow keys turn 20° at a time. Home restores the initial view.',
    terrainAlt: 'A synthetic terrain block with ridges, valleys and layered rock',
    bioHead: 'About me',
    github: 'Find me on GitHub',
    checks: 'Verification records',
    offline: 'Download the offline site',
    top: 'Back to top',
    note: 'These projects were developed with AI assistance.',
    focus: [
      'Change one elevation and follow the water.',
      'Select a whistle, then listen to the difference.',
      'Close a classroom and find the fewest sessions to move.',
    ],
    category: ['Terrain & water', 'Sound & signal', 'Scheduling'],
    imageAlt: [
      'A relief view of a closed depression to the left of a ridge, with gullies on the near slope.',
      'A spectrogram of Copper Steps with the 1,500 Hz whistle selected between seconds two and five.',
      'A repaired Monday timetable with rescheduled classes outlined in orange.',
    ],
    demos: 'Try it',
    details: 'Sample & method',
  },
};

function renderOriginal(repo, index, locale) {
  const item = projects.find((project) => project.repo === repo);
  const t = words[locale];
  const prefix = locale === 'en' ? '../' : './';
  const demo = origin + '/' + repo + '/' + item.path;
  return `<article class="work-card" id="project-${repo}">
    <a class="project-image ${item.image}" href="${demo}" aria-label="${t.demos} · ${repo}"><img width="760" height="440" loading="lazy" src="${prefix}assets/personal/${repo.toLowerCase()}.webp" alt="${t.imageAlt[index]}"></a>
    <div class="card-copy"><span class="category">${t.category[index]}</span>
      <h3><a href="${demo}">${repo}</a></h3><p>${t.focus[index]}</p>
      <div class="card-links"><a href="${demo}">${t.demos}</a><a href="${profile}/${repo}/blob/${item.revision}/${item.evidence}">${t.details}</a></div>
    </div></article>`;
}

export function renderFeatured(locale,ids,records){
  const en=locale==='en',prefix=en?'../':'./',t=words[locale];
  const owners=new Map(ownerProjectViews(locale,records).map(p=>[p.id,p]));
  return ids.map(id=>{
    const index=defaultFeatured.indexOf(id);
    if(index>=0)return renderOriginal(id,index,locale);
    const built=projects.find(p=>p.repo===id),owner=owners.get(id);
    const title=built?built.repo:owner.title,description=built?built[locale].desc:owner.desc;
    const image=prefix+(built?'assets/'+built.image+'.jpg':owner.image.slice(1));
    const alt=built?built[locale].alt:owner.imageAlt,category=built?built[locale].title:owner.tech||(en?'Personal project':'个人项目');
    const url=built?origin+'/'+built.repo+'/'+built.path:owner.url;
    const links=new Map();
    links.set(url,built||owner.demo?t.demos:(en?'Source repository':'源码仓库'));
    if(built)links.set(profile+'/'+id+'/blob/'+built.revision+'/'+built.evidence,t.details);
    else{
      if(owner.demo&&owner.source!==url)links.set(owner.source,en?'Source repository':'源码仓库');
      if(owner.verification&&!links.has(owner.verification))links.set(owner.verification,en?'Verification':'验证资料');
    }
    return `<article class="work-card" id="project-${esc(id)}" style="overflow-wrap:anywhere">
    <a class="project-image" href="${esc(url)}" aria-label="${esc(links.get(url)+' · '+title)}"><img width="760" height="440" loading="lazy" src="${esc(image)}" alt="${esc(alt)}"></a>
    <div class="card-copy"><span class="category">${esc(category)}</span><h3><a href="${esc(url)}">${esc(title)}</a></h3><p>${esc(description)}</p>
      <div class="card-links">${[...links].map(([href,label])=>'<a href="'+esc(href)+'">'+esc(label)+'</a>').join('')}</div></div></article>`;
  }).join('\n');
}
export function renderPersonal(locale, profileData = loadProfile(), ownerRecords = loadOwnerProjects()) {
  const {ids}=resolveFeatured(profileData.featured,featuredCatalog(ownerRecords));
  const bookmarkData=ownerRecords.length?' data-owner-bookmarks="'+esc(ownerRecords.map(ownerProjectID).join(' '))+'"':'';
  const unfeatured=ownerProjectViews(locale,ownerRecords).filter(p=>!ids.includes(p.id));
  const fallbackLinks=unfeatured.length?'<noscript><ul style="overflow-wrap:anywhere">'+unfeatured.map(p=>'<li><a id="project-'+esc(p.id)+'" href="work/#project-'+esc(p.id)+'">'+esc(p.title)+'</a></li>').join('')+'</ul></noscript>':'';
  const t = { ...words[locale], ...htmlProfile(profileData, locale) };
  const en = locale === 'en';
  const root = en ? '../' : './';
  const page = origin + (en ? '/en/' : '/');
  const journalPath = '/notes/' + (en ? 'en/' : '');
  const journal = en ? 'Project notes' : '项目手记';
  const experiment = en ? 'Experiments' : '互动实验';
  const menu = en ? 'Menu' : '导航';
  const sections = [
    ['projects', t.work],
    ['experiments', en ? 'Lab' : '实验'],
    ['notes', en ? 'Notes' : '手记'],
    ['about', t.about],
  ];
  const sectionLinks = sections.map(([id, label]) => `<a href="#${id}">${label}</a>`).join('');
  const highlightedLabPaths = ['/routes/', '/prints/', '/jitter/', '/score/'];
  const labRows = labs
    .filter((lab) => highlightedLabPaths.includes(lab.page.zh[2]))
    .map(
      ({ page, tag, image, alt }) =>
        `<a class="lab-card" href="${page[locale][2]}"><div class="lab-image"><img loading="lazy" src="${root}assets/personal/${image}" alt="${alt[locale]}"></div><div class="lab-copy"><span>${tag[locale]}</span><h3>${page[locale][0]}</h3><p>${page[locale][1]}</p></div></a>`
    )
    .join('\n');
  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: 'TTKK-TK',
    url: origin + '/',
    sameAs: [profile],
  };
  const noteRows = notes
    .map(
      (note) =>
        `<li><a href="${note[locale][2]}"><span class="note-name">${note.repo}</span><strong>${note[locale][0]}</strong><span class="note-value">${note.metric} <small>${note.unit[locale]}</small></span></a></li>`
    )
    .join('\n');
  return `<!doctype html>
<html lang="${t.lang}"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#f8f9f4"><title>${t.title}</title><meta name="description" content="${t.intro}">
  <link rel="canonical" href="${page}"><link rel="alternate" hreflang="zh-CN" href="${origin}/"><link rel="alternate" hreflang="en" href="${origin}/en/">
  <meta property="og:type" content="website"><meta property="og:title" content="${t.title}"><meta property="og:description" content="${t.intro}"><meta property="og:url" content="${page}"><meta property="og:image" content="${origin}/assets/personal/share-${locale}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="TTKK-TK · ${t.terrainAlt}"><meta name="twitter:card" content="summary_large_image">
  <link rel="alternate" type="application/atom+xml" title="TTKK-TK · ${journal}" href="${journalPath}feed.xml">
  <link rel="alternate" type="application/atom+xml" title="TTKK-TK · ${en?'Build log':'制作日志'}" href="/log/${en?'en/':''}feed.xml">
  <link rel="icon" href="${root}mark.svg"><link rel="stylesheet" href="${root}personal.css"><script type="application/ld+json">${JSON.stringify(person)}</script>
</head><body id="top">
<a class="skip" href="#main">${t.skip}</a>
<header class="mast"><div class="shell bar"><a class="brand" href="${en ? '../en/' : './'}" aria-label="TTKK-TK · ${t.home}"><img src="${root}mark.svg" width="34" height="34" alt=""><span>TTKK-TK</span></a>
  <nav aria-label="${en ? 'Main menu' : '主导航'}"><div class="wide-links">${sectionLinks}<a href="${profile}">GitHub</a></div><details class="compact-menu"><summary>${menu}</summary><div>${sectionLinks}<a href="${profile}">GitHub</a></div></details><a class="find" href="${root}find/${en ? 'en/' : ''}" title="${en ? 'Search the site' : '站内搜索'} (Ctrl / ⌘ K)" aria-label="${en ? 'Search the site' : '站内搜索'}" data-find><i class="magnifier" aria-hidden="true"></i></a><a class="language" href="${en ? '../' : 'en/'}" hreflang="${en ? 'zh-CN' : 'en'}">${t.language}</a></nav>
</div></header>
<main id="main">
  <section class="hero" aria-labelledby="identity"><div class="shell hero-layout">
    <div class="hero-text"><p class="role"><span aria-hidden="true"></span>${t.role}</p>
      <p class="hello">${t.greet}</p><h1 id="identity">TTKK-TK<span>.</span></h1><p class="intro">${t.intro}</p>
      <div class="actions"><a class="primary" href="#projects">${t.browse}</a><a class="tour" href="${root}tour/${en ? 'en/' : ''}"><span class="play" aria-hidden="true"></span>${t.tour}</a></div>
    </div>
    <figure class="specimen"><div class="field"><div class="corners" aria-hidden="true"></div>
      <img class="terrain-fallback" src="${root}assets/personal/terrain-poster.webp" srcset="${root}assets/personal/terrain-poster-384.webp 384w, ${root}assets/personal/terrain-poster.webp 532w" sizes="(max-width: 760px) min(90vw, 580px), min(44.32vw, 645px)" width="532" height="345" fetchpriority="high" alt="${t.terrainAlt}">
      <canvas data-terrain tabindex="0" role="img" aria-label="${t.terrainAlt}" aria-describedby="terrain-help terrain-orientation" hidden></canvas>
    </div><figcaption><a class="field-link" href="${field[locale][2]}"><i aria-hidden="true">∿</i> ${en ? 'Drop rain on this terrain' : '在这座山上落一滴雨'}</a><span class="terrain-tools" hidden><button type="button" data-terrain-rotate>${t.rotate}</button><span aria-hidden="true">/</span><button type="button" data-terrain-reset>${t.reset}</button></span></figcaption>
    <span class="sr" id="terrain-help" hidden>${t.drag}</span><span class="sr" id="terrain-orientation" data-terrain-orientation role="status" aria-atomic="true" hidden>${en?'Initial view, 0°.':'初始视角，0°。'}</span></figure>
  </div></section>
  <section class="shell work" id="projects" aria-labelledby="work-title"><div class="section-head"><h2 id="work-title">${t.selected}<b aria-hidden="true">.</b></h2><div class="work-jumps"><a class="all" href="${root}show/${en ? 'en/' : ''}">${en ? 'Build a showcase' : '自选展示清单'}</a><a class="all" href="work/">${t.all}</a></div></div>
  <div class="cards"${bookmarkData}>${renderFeatured(locale,ids,ownerRecords)}</div>${fallbackLinks}
  <p class="feature-sequence"><a class="all" data-featured-sequence href="${root}show/${en?'en/':''}?pick=${encodeURIComponent(ids.map(id=>id.toLowerCase()).join(','))}&amp;step=1">${en?(ids.length===1?'Present this featured project':'View these '+ids.length+' projects in order'):(ids.length===1?'打开这件作品的展示页':'按顺序看这 '+ids.length+' 件作品')} →</a></p></section>
  <section class="experiments" id="experiments"><div class="shell"><div class="section-head"><h2>${experiment}<b aria-hidden="true">.</b></h2><div class="work-jumps"><a class="all" href="/bench/${en ? 'en/' : ''}">${en ? 'Run the checks' : '亲手复算'}</a><a class="all" href="/lab/${en ? 'en/' : ''}">${en ? 'All experiments' : '全部实验'}</a></div></div><div class="lab-list">${labRows}</div></div></section>
  <section class="journal" id="notes"><div class="shell journal-layout">
    <div><h2>${journal}<b aria-hidden="true">.</b></h2><p>${en ? 'A single edit, and what changed after it.' : '每篇挑一个改动，看看结果差在哪儿。'}</p><div class="journal-links"><a class="all" href="${journalPath}">${en ? 'Browse the notes' : '浏览手记'}</a><a class="all" href="/pocket/${en ? 'en/' : ''}">${en ? 'Choose notes for offline reading' : '选手记，断网读'}</a></div></div>
    <ul>${noteRows}</ul></div></section>
  <section class="about-section" id="about"><div class="shell about-layout"><div><h2>${t.bioHead}<b aria-hidden="true">.</b></h2>
    <div class="about-links"><a class="profile" href="/code/${en ? 'en/' : ''}">${en ? 'Inside the code' : '读一段源码'}</a><a class="profile" href="${profile}">${t.github}</a><a class="profile" href="/brief/${en ? 'en/' : ''}">${en ? 'One-page portfolio' : '作品一页纸'}</a><a class="profile" href="/log/${en ? 'en/' : ''}">${en ? 'Build log' : '制作日志'}</a></div></div><div class="bio"><p>${t.bio}</p><p>${t.bio2}</p><p><a class="all" href="/log/terrain/${en?'en/':''}">${en?'How the homepage relief was optimized':'看首页山体的性能实测'} →</a></p></div></div></section>
</main>
<footer class="shell"><div class="footrow"><span class="signature">TTKK-TK<span>.</span></span><nav aria-label="${en ? 'Resources' : '更多入口'}"><a id="verification" href="${root}checks/${en ? 'en/' : ''}">${t.checks}</a><a href="${root}download/studio/${en ? 'en/' : ''}">${t.offline}</a><a href="#top">${t.top}</a></nav></div><p>${t.note}</p></footer>
<script type="module" src="${root}assets/personal.mjs"></script></body></html>
`;
}
