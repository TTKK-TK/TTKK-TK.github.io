import {projects} from '../data/projects.mjs';
import {ownerProjectViews} from './owner-projects.mjs';
import {labs} from '../data/personal-pages.mjs';

const site='https://ttkk-tk.github.io';
const owner='https://github.com/TTKK-TK';
const projectProof={
  SlotMosaic:'8d1b570dbed819f607910326279f6351d3dcd7a8',ToneWeft:'9d0df365f895b3e50107141caea7e8a90beb2e61',
  BasinSketch:'a859e129c8687128ffc8ff86b5e801ce69ca4a3f',FrameQuarry:'07acb2242dfcf43776cca34102e713db591e7650',
  QueueWeave:'bc401e8e96f303095fa7b13b6608f4ac6b8d346c',FolioDelta:'98c726362c6baa8f2f445c31173a00e04a6f5c99',
  BranchGlass:'922c76fec42617bb206ddd397bf03e3fd0cd0c78',TraceTrellis:'7decf8ad9466566cb815300611354c90c9cf46a7',
};
const languages={
  zh:{title:'展示清单',intro:'挑出想给别人看的作品，排好顺序。对方打开分享链接，就能一件件看下去。',home:'个人主页',other:'English',topics:'从一条路线开始',kinds:['算法与地形','声音和影像','开发工具'],choose:'可选作品',order:'展示顺序',start:'开始展示',copy:'复制展示链接',up:'向前移',down:'向后移',remove:'移除',open:'打开作品',proof:'查看依据',edit:'编辑清单',prev:'上一个',next:'下一个',full:'全屏',empty:'先选一件想展示的作品。',plain:'下面三个作品可以直接打开。启用浏览器脚本后还可以自选顺序、生成展示链接。',default:'推荐起点',status:'件已选',copied:'展示链接已复制。',fallback:'选中下方网址即可复制。',step:'展示进度',share:'展示网址',back:'返回',max:'最多可选六件。',skip:'跳到清单'},
  en:{title:'Build a showcase',intro:'Choose the work you want someone to see, set the order and send one link. They can follow it one project at a time.',home:'Homepage',other:'中文',topics:'Start with a route',kinds:['Algorithms & terrain','Sound & film','Developer tools'],choose:'Available work',order:'Your running order',start:'Start presenting',copy:'Copy showcase link',up:'Move earlier',down:'Move later',remove:'Remove',open:'Open the project',proof:'See the evidence',edit:'Edit selection',prev:'Previous',next:'Next',full:'Full screen',empty:'Choose a project to get started.',plain:'Open the three projects below directly. With JavaScript enabled you can choose the order and share your own showcase.',default:'Suggested starting points',status:'selected',copied:'Showcase link copied.',fallback:'Select and copy the address below.',step:'Presentation progress',share:'Showcase address',back:'Back',max:'Choose up to six.',skip:'Skip to the showcase'},
};

export function renderShowcase(lang,ownerRecords){
  const en=lang==='en', t=languages[lang], locale=en?'en':'zh-CN', home=en?'/en/':'/';
  const html=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const records=[
    ...ownerProjectViews(lang,ownerRecords).map(p=>({
      id:p.id,name:p.title,title:p.tech||p.owner+'/'+p.repo,text:p.desc,evidence:'',
      link:p.url,source:p.verification||p.source,repository:p.source,proofType:p.verification?'verification':'source',image:p.image,alt:p.imageAlt,
    })),
    ...projects.map(p=>({id:p.repo.toLowerCase(),name:p.repo,title:p[lang].title,text:p[lang].desc,evidence:p[lang].measure,link:site+'/'+p.repo+'/'+p.path,source:owner+'/'+p.repo+'/blob/'+projectProof[p.repo]+'/'+p.evidence,image:'/assets/'+p.image+'.jpg',alt:p[lang].alt})),
    ...labs.map(l=>{
      const id=l.page.zh[2].split('/')[1];
      const {revision,path}=l.evidence;
      return {id,name:l.page[lang][0],title:l.tag[lang],text:l.page[lang][1],evidence:l.evidence[lang],link:l.page[lang][2],source:owner+'/TTKK-TK.github.io/blob/'+revision+'/'+path,image:'/assets/personal/'+l.image,alt:l.alt[lang]};
    }),
  ];
  const options=records.map(({id,name,title})=>`<label class="pick"><input type="checkbox" value="${id}"><span><strong>${html(name)}</strong><small>${html(title)}</small></span></label>`).join('\n');
  const defaults=['field','routes','slotmosaic'];
  const plain=defaults.map(id=>{const record=records.find(r=>r.id===id);return `<li><a href="${record.link}">${html(record.name)}</a> · ${html(record.text)}</li>`}).join('');
  const payload=JSON.stringify({labels:t,records,defaults}).replaceAll('<','\\u003c');
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${t.title} · TTKK-TK</title><meta name="description" content="${t.intro}"><link rel="icon" href="/mark.svg"><link rel="canonical" href="${site}/show/${en?'en/':''}"><link rel="alternate" hreflang="zh-CN" href="${site}/show/"><link rel="alternate" hreflang="en" href="${site}/show/en/">
  <link rel="stylesheet" href="/personal.css"><link rel="stylesheet" href="/show/show.css"></head><body>
  <a href="#main" class="skip">${t.skip}</a><header class="mast"><div class="shell bar"><a class="brand" href="${home}"><img src="/mark.svg" width="34" height="34" alt="">TTKK-TK</a><nav><a href="${home}">${t.home}</a><a class="language" id="other" hreflang="${en?'zh-CN':'en'}" href="${en?'/show/':'/show/en/'}">${t.other}</a></nav></div></header>
  <main id="main" class="shell show"><div id="heading"><h1>${t.title}<span>.</span></h1><p>${t.intro}</p></div>
  <section id="plain"><h2>${t.default}</h2><p>${t.plain}</p><ol>${plain}</ol></section>
  <div id="editor" hidden><div class="preset-bar"><span>${t.topics}</span>${[['field,routes,slotmosaic'],['toneweft,framequarry'],['branchglass,tracetrellis,foliodelta']].map(([ids],i)=>`<button type="button" data-preset="${ids}">${t.kinds[i]}</button>`).join('')}</div>
    <div class="pick-layout"><fieldset><legend>${t.choose}</legend><p>${t.max}</p><div class="choices">${options}</div></fieldset>
    <section class="order"><h2>${t.order}</h2><p id="count"></p><ol id="order"></ol><div class="commands"><button class="primary" data-start>${t.start}</button><button class="quiet" data-takeaway>${en?'Take the list with you':'带走清单'}</button></div></section></div></div>
  <section id="viewer" hidden><div class="viewer-top"><span id="progress"></span><div><button class="quiet" data-edit>${t.edit}</button> <button class="quiet" data-full hidden>${t.full}</button></div></div>
  <article class="slide"><div class="slide-picture"><img alt="" id="picture"></div><div class="slide-copy"><span id="category"></span><h1 id="current-title" tabindex="-1"></h1><p id="description"></p><p id="evidence"></p><div class="commands"><a class="primary" id="demo" target="_blank" rel="noopener">${t.open}</a><a class="quiet" id="proof" target="_blank" rel="noopener">${t.proof}</a><a class="quiet" id="repository" target="_blank" rel="noopener" hidden>${en?'Project source':'项目源码'}</a></div></div></article>
  <div class="pager"><button class="quiet" id="previous">${t.prev}</button><ol id="steps" aria-label="${t.step}"></ol><button class="quiet" id="next">${t.next}</button></div><button class="copy-plain" data-takeaway>${en?'Take the list with you':'带走清单'}</button></section>
  <details id="takeaway" class="takeaway" hidden><summary>${en?'Take the list with you':'带走清单'}</summary><div class="takeaway-grid"><div class="qr-box" id="qr-preview"></div><div><p id="take-summary"></p><div class="commands"><button class="quiet" type="button" id="copy-public">${en?'Copy public link':'复制公开链接'}</button><button class="quiet" type="button" id="save-qr">${en?'Save QR as PNG':'保存二维码 PNG'}</button><button class="quiet" type="button" id="make-poster">${en?'Create poster PNG':'生成作品海报'}</button><button class="quiet" type="button" id="save-book">${en?'Download offline HTML':'下载离线 HTML'}</button><button class="quiet" type="button" id="print-list">${en?'Print A4':'打印 A4'}</button></div><label class="print-choice"><input id="print-qr" type="checkbox" checked>${en?'Include QR on the printed pages and booklet':'在打印页和展示册中附二维码'}</label><div id="poster-result" hidden><img id="poster-image" alt=""><div class="commands"><a class="quiet" id="poster-file" download>${en?'Save poster PNG':'下载海报 PNG'}</a><button type="button" class="quiet" id="poster-copy">${en?'Copy image description':'复制图片说明'}</button></div><textarea id="poster-description" readonly hidden aria-label="${en?'Image description':'图片说明'}"></textarea></div><p class="take-address"><a id="public-link"></a></p><p class="message" role="status" id="message"></p><label class="share-fallback" hidden>${t.share}<input readonly id="share-url"></label></div></div></details>
  </main><script type="application/json" id="show-data">${payload}</script><script type="module" src="/show/show.mjs"></script></body></html>`;
}
