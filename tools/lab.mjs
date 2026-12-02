import { socialHeadFor } from '../social/sections.mjs';
import { labs } from '../data/personal-pages.mjs';

const origin = 'https://ttkk-tk.github.io';
const examples = {
  field: {
    query: '?x=14&y=38',
    zh: '把雨落在西坡的第 14 列、第 38 行。水经过 15 格，从西侧离开。',
    en: 'Drop rain on the western slope at column 14, row 38. Follow the 15-cell path west.',
  },
  prints: {
    query: '?a=330&gap=3&ink=indigo',
    zh: '打开 330° 靛蓝印样。13 层轮廓可以作为矢量路径下载。',
    en: 'Open the 330° indigo proof and export its 13 contour bands as vector paths.',
  },
  score: {
    query: '?line=ridge&scale=major&bpm=96&note=10',
    zh: '听默认剖面的第十个音，再点回高程图上的同一格。',
    en: 'Hear the tenth note in the default score and locate its source cell.',
  },
  routes: {
    query: '?off=DE',
    zh: '关掉 D–E，沿图找出两条都需要 12 毫秒的最短路。',
    en: 'Close D–E. Find two different routes that both take 12 ms.',
  },
  jitter: {
    query: '?a=35&b=95',
    zh: '切换 35 和 95 毫秒缓冲，听同一批音频分组在两次播放里的差别。',
    en: 'Compare 35 and 95 ms of buffer and hear the same packets played two ways.',
  },
  clocks: {
    query: '?truth=1',
    zh: '展开真实钟差 +12 毫秒，比较四轮约束的交集和它的中点。',
    en: 'Reveal the true +12 ms offset and compare it with the midpoint after four exchanges.',
  },
};
const collections = [
  {
    keys: ['field', 'prints', 'score'],
    zh: ['同一座山的三种读法', '57 × 57 个高程点，分别用来追一滴水、印一张画、写一段音乐。'],
    en: [
      'Three ways to read one mountain',
      'The same 57 × 57 heights become a water route, a printed relief and a musical score.',
    ],
  },
  {
    keys: ['routes', 'jitter', 'clocks'],
    zh: ['消息怎样抵达', '选一条路，等一段声音，用一来一回的消息对表。三件事都和时间有关。'],
    en: [
      'How messages arrive',
      'Choose a route, wait for an audio packet, then try to synchronize two clocks using round trips.',
    ],
  },
];
export function renderLab(lang) {
  const en = lang === 'en',
    suffix = en ? 'en/' : '',
    home = en ? '/en/' : '/';
  const title = en ? 'Interactive lab' : '互动实验室';
  const details = en ? 'Try this setup' : '试试这组条件';
  const cards = collections
    .map(
      (collection) =>
        `<section class="collection"><header><h2>${collection[lang][0]}<span>.</span></h2><p>${collection[lang][1]}</p>${collection.keys.includes('score') ? `<a class="try" href="/atlas/${suffix}">${en ? 'Compare all three on one sample card' : '在一张采样卡上对照三件作品'}</a>` : ''}</header><div class="lab-cards">${collection.keys
          .map((id) => {
            const lab = labs.find((l) => l.page.zh[2] === '/' + id + '/'),
              page = lab.page[lang];
            const picture =
              id === 'score' ? '/score/assets/cover.webp' : '/assets/personal/' + lab.image;
            return `<article><a class="image image-${id}" href="${page[2]}"><img src="${picture}" alt="${lab.alt[lang]}" width="600" height="600" loading="lazy"></a><div class="lab-detail"><span class="lab-category">${lab.tag[lang]}</span><h3><a href="${page[2]}">${page[0]}</a></h3><p>${examples[id][lang]}</p><a class="try" href="${page[2]}${examples[id].query}">${details}</a></div></article>`;
          })
          .join('\n')}</div></section>`
    )
    .join('\n');
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8">${socialHeadFor('/lab/', lang)}<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · TTKK-TK</title>
    <meta name="description" content="${en ? 'Six browser experiments in terrain, sound, printmaking and networks.' : '六个可以在浏览器里操作的实验，关于地形、声音、版画与网络。'}"><link rel="canonical" href="${origin}/lab/${suffix}"><link rel="alternate" hreflang="zh-CN" href="${origin}/lab/"><link rel="alternate" hreflang="en" href="${origin}/lab/en/"><link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/personal.css"><link rel="stylesheet" href="/lab/lab.css"></head>
    <body><a class="skip" href="#main">${en ? 'Skip to experiments' : '跳到实验'}</a><header class="mast"><div class="shell bar"><a class="brand" href="${home}"><img src="/mark.svg" width="34" height="34" alt="">TTKK-TK</a><nav><a href="${home}">${en ? 'Homepage' : '个人主页'}</a><a class="language" hreflang="${en ? 'zh-CN' : 'en'}" href="${en ? '/lab/' : '/lab/en/'}">${en ? '中文' : 'English'}</a></nav></div></header>
    <main class="shell lab-hub" id="main"><div class="lab-intro"><h1>${title}<span>.</span></h1><p>${en ? 'Each experiment opens with a sample you can change, replay or take apart.' : '每个实验都有一个能改的样例。可以从下面给出的条件开始，也可以自己试。'}</p></div>${cards}
    <section class="bench-link"><div><h2>${en ? 'Reproduce the results' : '亲手复算'}<span>.</span></h2><p>${en ? 'Check water routes, network paths, PCM samples and vector contours on this device. Compare the work against an independent calculation.' : '在自己的浏览器里重算水路、网络路径、音频采样和版画轮廓，逐项对照两种算法给出的结果。'}</p></div><a class="primary" href="/bench/${suffix}">${en ? 'Open the bench' : '打开复算台'}</a></section>
    </main></body></html>`;
}
