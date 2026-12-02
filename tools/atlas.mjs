import { socialHeadFor } from '../social/sections.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { specimen, initial, links } from '../atlas/model.mjs';
import { mapSVG, cardSVG } from '../atlas/card.mjs';
import { copy } from '../atlas/copy.mjs';
import { compose, scales, ppq } from '../score/model.mjs';
import { renderPCM, wav } from '../score/sound.mjs';

const base = new URL('../atlas/', import.meta.url);
const site = 'https://ttkk-tk.github.io';
const sample = specimen(initial);
export function renderAtlas(locale) {
  const en = locale === 'en',
    s = en ? 'en/' : '',
    t = copy[locale],
    l = links(sample, en);
  const options = Object.entries(t.lines)
    .map(([key, name]) => `<option value="${key}">${name}</option>`)
    .join('');
  return `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8">${socialHeadFor('/atlas/', locale)}<meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.page} · TTKK-TK</title>
    <meta name="description" content="${t.intro}"><link rel="icon" href="/mark.svg"><link rel="canonical" href="${site}/atlas/${s}"><link rel="alternate" hreflang="zh-CN" href="${site}/atlas/"><link rel="alternate" hreflang="en" href="${site}/atlas/en/"><link rel="stylesheet" href="/personal.css"><link rel="stylesheet" href="/atlas/atlas.css"></head>
    <body><a href="#main" class="skip">${en ? 'Skip to the sample' : '跳到样点'}</a><header class="mast"><div class="shell bar"><a class="brand" href="/${s}"><img src="/mark.svg" width="34" height="34" alt="">TTKK-TK</a><nav><a href="/lab/${s}">${t.lab}</a><a id="lang" class="language" hreflang="${en ? 'zh-CN' : 'en'}" href="${en ? '/atlas/' : '/atlas/en/'}">${t.other}</a></nav></div></header>
    <main class="shell atlas" id="main"><div class="heading"><h1>${t.page}<span>.</span></h1><p>${t.intro}</p></div>
    <div class="sample-controls" id="controls" hidden><label>${t.line}<select id="line">${options}</select></label>
    <label class="range">${t.note} <output id="number" for="point">10 / 16</output><input type="range" id="point" min="1" max="16" value="10"></label>
    <div><button id="prev" type="button">${t.previous}</button> <button id="next" type="button">${t.next}</button></div></div>
    <div class="sample-layout"><figure><div id="map"><img src="/atlas/default-map.svg" width="600" height="600" alt="${t.legend}"></div><figcaption>${t.legend}</figcaption></figure>
    <div class="values"><div class="place"><span>${t.position}</span><h2 id="coordinates">(35, 26)</h2></div>
    <dl><div><dt>${t.height}</dt><dd><strong id="height">${sample.height.toFixed(2)} / 100</strong><small>${t.heightHint}</small></dd></div>
    <div><dt>${t.water}</dt><dd><strong id="water">${sample.route.length} ${t.cells} · ${t.outlet} (${sample.outlet.join(', ')})</strong><a id="to-water" href="${l.water}">${t.waterLink}</a></dd></div>
    <div><dt>${t.ink}</dt><dd><strong id="ink">${sample.band} / ${sample.bandCount} ${t.band}</strong><a id="to-print" href="${l.print}">${t.inkLink}</a></dd></div>
    <div><dt>${t.sound}</dt><dd><strong id="pitch">${sample.name} · ${sample.frequency.toFixed(2)} Hz</strong><a id="to-music" href="${l.music}">${t.soundLink}</a></dd></div></dl>
    <button id="listen" class="listen" hidden type="button">${t.listen}</button><audio id="audition" aria-label="${t.listen}" controls preload="none" src="/atlas/audio/${sample.pitch}.wav"></audio><p class="quiet-copy">${t.pitchHint}</p></div></div>
    <div class="take"><a class="primary" id="svg" href="/atlas/default-${locale}.svg" download>${t.save}</a><a id="json" href="/atlas/default.json" download>${t.json}</a><button id="share" hidden>${t.share}</button></div><p id="status" role="status"></p><input id="address" readonly hidden aria-label="${t.share}">
    <section class="meaning"><h2>${t.details}</h2><p>${t.method}</p><p>${t.example} <a href="?line=ridge&amp;note=10">${t.origin}</a></p></section></main><script type="module" src="/atlas/atlas.mjs"></script></body></html>`;
}

export async function buildAtlasAssets(check = false) {
  async function put(name, data) {
    const path = new URL(name, base);
    const expected = Buffer.from(data);
    if (check) {
      if (!(await readFile(path)).equals(expected)) throw Error('Regenerate atlas/' + name);
    } else await writeFile(path, expected);
  }
  if (!check) await mkdir(new URL('audio/', base), { recursive: true });
  await put('default-map.svg', mapSVG(sample));
  for (const lang of ['zh', 'en'])
    await put('default-' + lang + '.svg', cardSVG(sample, lang === 'en'));
  await put('default.json', JSON.stringify(sample, null, 2) + '\n');
  const melody = compose();
  for (const pitch of scales.major) {
    const event = {
      ...melody.events[0],
      pitch,
      tick: 0,
      ticks: ppq / 2,
      gateTicks: Math.round(ppq * 0.44),
      velocity: 80,
    };
    const tone = { ...melody, events: [event] };
    await put('audio/' + pitch + '.wav', wav(renderPCM(tone, 0)));
  }
}
