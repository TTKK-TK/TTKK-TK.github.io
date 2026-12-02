import { readFileSync } from 'node:fs';
import { renderSocialHead } from '../social/meta.mjs';

const site = 'https://ttkk-tk.github.io';
const github = 'https://github.com/TTKK-TK/TTKK-TK.github.io';
const study = 'd3df3593ae3c9cedfda207bd55fb4fa97d5cbcec';
const measured = JSON.parse(
  readFileSync(new URL('./terrain-perf/sample-windows.json', import.meta.url), 'utf8'),
);
const pixels = JSON.parse(
  readFileSync(new URL('./terrain-perf/sample-pixels.json', import.meta.url), 'utf8'),
);
const count = (value) => value.toLocaleString('en-US');

function strip(values, median, domain, label, index) {
  // Pack nearby timings into deterministic lanes; preserve the measured x axis.
  const lanes = [];
  const dots = [...values]
    .sort((a, b) => a - b)
    .map((ms) => {
      const at = (100 * ms) / domain;
      let lane = lanes.findIndex((previous) => at - previous > 2.7);
      if (lane === -1) lane = lanes.length;
      lanes[lane] = at;
      return `<i style="--x:${at.toFixed(4)}%;--lane:${lane}" title="${ms.toFixed(3)} ms"></i>`;
    })
    .join('');
  return `<div class="strip-row series-${index}"><div class="strip-label">${label}<b>${median.toFixed(3)} ms</b></div><div class="strip-track" style="--lanes:${lanes.length}"><span class="median" style="left:${((100 * median) / domain).toFixed(4)}%"></span>${dots}</div></div>`;
}

function timingFigure(lang, type) {
  const en = lang === 'en',
    warm = type === 'warmed';
  const pair = measured.rawMs[type],
    stats = warm ? measured.warmed.ms : measured.firstBuild.ms;
  const domain = warm ? 12 : 45;
  const labels = en ? ['Before', 'After'] : ['改动前', '改动后'];
  const title = warm
    ? en
      ? 'After warm-up'
      : '引擎预热后'
    : en
      ? 'First build in a fresh process'
      : '新进程的第一次构建';
  const detail = warm
    ? en
      ? 'Ten warm-ups per side, followed by 40 pairs with alternating order. Every timed build starts with empty geometry.'
      : '每种实现先预热 10 次，再交替先后顺序测 40 对。每次计时都重新生成几何。'
    : en
      ? 'Seven new Node processes per side. Timing starts after the module has loaded and ends when the geometry is ready.'
      : '每种实现各开七个新 Node 进程。模块载入完毕后开始计时，山体几何生成即停止。';
  const rows = pair[0]
    .map(
      (value, i) =>
        `<tr><th scope="row">${i + 1}</th><td>${value.toFixed(3)}</td><td>${pair[1][i].toFixed(3)}</td></tr>`,
    )
    .join('');
  return `<article class="sample"><h3>${title}</h3><p>${detail}</p><div class="strips" aria-hidden="true">${strip(pair[0], stats.baseline.median, domain, labels[0], 0)}${strip(pair[1], stats.optimized.median, domain, labels[1], 1)}
    <div class="scale"><span>0 ms</span><span>${domain / 3} ms</span><span>${(2 * domain) / 3} ms</span><span>${domain} ms</span></div></div>
    <p class="summary-readout">${en ? 'Median' : '中位数'} · ${stats.baseline.median.toFixed(3)} → ${stats.optimized.median.toFixed(3)} ms</p>
    <details><summary>${en ? 'See all timings' : '查看全部用时'} (${pair[0].length} ${en ? 'pairs' : '对'})</summary><table><thead><tr><th scope="col">${en ? 'Pair' : '序号'}</th><th scope="col">${labels[0]} / ms</th><th scope="col">${labels[1]} / ms</th></tr></thead><tbody>${rows}</tbody></table></details></article>`;
}

export function renderTerrainStory(lang) {
  const en = lang === 'en',
    t = (zh, english) => (en ? english : zh);
  const dir = '/log/terrain/',
    url = dir + (en ? 'en/' : '');
  const title = t('画同一座山，要查多少个三角形？', 'How many triangles does one mountain take?');
  const desc = t(
    '同一座 57 × 57 的山体，将三角形检查从 244,608 次降到 13,931 次。查看原始测量，或用自己的浏览器再跑一次。',
    'Building the same 57 × 57 relief took 13,931 triangle visits after the change, down from 244,608. Inspect the measurements or rerun the comparison in your browser.',
  );
  const old = measured.counts.baseline.clipVisits,
    newer = measured.counts.optimized;
  const now = newer.indexTriangles + newer.clipVisits;
  const relief = measured.geometry;
  const pixelPairs = pixels.results.reduce(
    (total, b) => total + b.experiments.reduce((sum, e) => sum + e.rgbaSHA256.length, 0),
    0,
  );
  const body = `<div class="story-hero"><div class="shell story-lead"><div><a class="back" href="/log/${en ? 'en/' : ''}">← ${t('制作日志', 'Build log')}</a><h1>${title}</h1><p>${desc}</p></div>
    <img src="/assets/personal/terrain-poster.webp" alt="${t('首页的分层地形，等高层绕山脊闭合。', 'The homepage relief with closed contour layers wrapping its ridges.')}" width="800" height="520"></div></div>
  <article class="shell narrative"><section aria-labelledby="change"><h2 id="change">${t('只把会穿过这一层的三角形送进来', 'Send each layer only the triangles it crosses')}</h2>
    <p>${t('山体由 6,272 个三角形拼成，地表有 39 层。旧实现画每一层都要检查全部三角形。新实现先读一遍网格，记下每个三角形会穿过哪些高度，再按原顺序交给那些层。', 'The terrain has 6,272 triangles and 39 surface levels. The old builder checked every triangle at every level. The new builder walks the mesh once, assigns triangles to the levels they actually cross, and preserves their original order in each level.')}</p>
    <div class="comparison"><div><span>${t('改动前', 'Before')}</span><strong>${count(old)}</strong><small>6,272 × 39</small></div><div><span>${t('改动后', 'After')}</span><strong>${count(now)}</strong><small>${t('6,272 次分桶 + 7,659 次裁切检查', '6,272 indexing visits + 7,659 clipping visits')}</small></div></div>
    <p class="detail">${t('这两列只统计访问三角形的次数。新做的 17,678 次顶点与层高比较单列；两种实现另外都检查了 8,736 次边界。', 'The columns count triangle visits. The new index also makes 17,678 vertex-to-level comparisons. Both implementations make 8,736 boundary visits.')}</p></section>
  <section aria-labelledby="timings"><h2 id="timings">${t('这台电脑快了多少', 'What changed on the recorded machine')}</h2><p>${t('Windows x64，Intel Core i5-10310U，Node 24.19.0。每个圆点是一次实际测量，竖线是中位数。两张图各用自己的毫秒刻度。', 'Windows x64, Intel Core i5-10310U, Node 24.19.0. Each dot is one observation. The vertical line marks the median. Each plot has its own millisecond scale.')}</p>
    <div class="figures">${timingFigure(lang, 'warmed')}${timingFigure(lang, 'first')}</div></section>
  <section aria-labelledby="same"><h2 id="same">${t('怎么确认还是原来那座山', 'Checking that the relief stayed the same')}</h2><p>${t('检查逐层比对了 ' + relief.layers + ' 层、' + relief.rings + ' 个闭合环和 ' + count(relief.vertices) + ' 个有序顶点，包含底座。三张导出的 SVG 字节完全相同。', 'The check covered ' + relief.layers + ' layers including the base, ' + relief.rings + ' closed rings and ' + count(relief.vertices) + ' ordered vertices. Three exported SVG editions were byte-identical.')}</p>
    <p>${t('另外，在 Chromium、Firefox 和 WebKit 里分别旋转首页山体。各浏览器内部的改动前后截图逐像素比较，' + pixelPairs + ' 对全部相同。', 'The homepage was also rotated in Chromium, Firefox and WebKit. All ' + pixelPairs + ' before/after pixel comparisons matched within their respective browsers.')}</p>
    <p class="evidence-links"><a href="/tools/terrain-perf/sample-windows.json">${t('下载原始测量 JSON', 'Original timing observations (JSON)')}</a><a href="${github}/blob/${study}/tools/terrain-perf/sample-pixels.json">${t('逐像素记录', 'Pixel comparison record')}</a><a href="${github}/commit/${study}">${t('查看实际代码改动', 'View the implementation change')}</a></p></section>
  <section class="local-run" aria-labelledby="local"><h2 id="local">${t('用你的浏览器复跑', 'Rerun it in your browser')}</h2><p>${t('先预热三对，再在后台线程交替重建两种山体。只计几何构建用时，画图和校验在计时范围之外。换一台机器或再跑一次，中位数都可能变化。', 'Three warm-up pairs precede the timed rebuilds. A background worker alternates the order. The timer measures geometry construction. Drawing and fingerprinting are outside the measured interval. Medians can change across devices and repeated runs.')}</p>
    <div id="controls" hidden><label>${t('正式测量', 'Measured pairs')} <select id="pairs"><option>3</option><option selected>7</option><option>12</option></select></label>
    <button type="button" id="run">${t('开始在本机测量', 'Run on this device')}</button><button type="button" id="cancel" hidden>${t('停止', 'Stop')}</button></div>
    <noscript><p>${t('启用 JavaScript 可以在本机测量。前面的图表和原始读数可以直接查看。', 'Enable JavaScript to run a local comparison. The recorded charts and raw measurements above are available here.')}</p></noscript>
    <p id="status" role="status"></p><div id="result" hidden></div></section></article>`;
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · TTKK-TK</title><meta name="description" content="${desc}"><link rel="canonical" href="${site}${url}"><link rel="alternate" hreflang="zh-CN" href="${site}${dir}"><link rel="alternate" hreflang="en" href="${site}${dir}en/"><link rel="icon" href="/mark.svg">
  ${renderSocialHead({ lang, title, description: desc, path: url, image: '/assets/personal/share-' + lang + '.jpg', alt: t('TTKK-TK 首页上的等高线山体', 'The contour relief on the TTKK-TK homepage') })}
  <link rel="stylesheet" href="/personal.css"><link rel="stylesheet" href="/log/terrain/story.css"></head><body><a class="skip" href="#main">${t('跳到正文', 'Skip to the study')}</a><header class="mast"><div class="shell bar"><a class="brand" href="/${en ? 'en/' : ''}"><img src="/mark.svg" width="34" height="34" alt="">TTKK-TK</a><nav><a href="/log/${en ? 'en/' : ''}">${t('制作日志', 'Build log')}</a><a class="language" href="${dir}${en ? '' : 'en/'}" hreflang="${en ? 'zh-CN' : 'en'}">${t('English', '中文')}</a></nav></div></header>
  <main id="main">${body}</main><script type="module" src="/log/terrain/story.mjs"></script></body></html>\n`;
}
