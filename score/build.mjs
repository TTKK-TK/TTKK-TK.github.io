// Generate the script-free score and the two standard default downloads.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compose, defaults, heightAtCell, size } from "./model.mjs";
import { midi, renderPCM, wav } from "./sound.mjs";
import { sheetSVG, mapSVG, noteList, inspector, lineNames } from "./view.mjs";

const home = dirname(fileURLToPath(import.meta.url)),
  check = process.argv.includes("--check"),
  base = "/score/";
const original = compose();
async function output(name, data) {
  const dest = join(home, name),
    body = Buffer.from(data);
  if (check) {
    if (!(await readFile(dest)).equals(body)) throw Error("Regenerate " + name);
    return;
  }
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, body);
}
function terrainBitmap() {
  const rgb = [
    [38, 65, 56],
    [47, 77, 61],
    [66, 93, 64],
    [88, 111, 70],
    [113, 129, 76],
    [151, 150, 86],
    [183, 171, 100],
    [210, 196, 132],
  ];
  const rows = Buffer.alloc(size * (1 + 3 * size));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const z = heightAtCell(x + 1, y + 1);
      const west = heightAtCell(Math.max(1, x), y + 1),
        north = heightAtCell(x + 1, Math.max(1, y));
      const shade = Math.max(
        0.84,
        Math.min(1.14, 1 + (west + north - 2 * z) * 0.007),
      );
      const color =
        rgb[Math.min(rgb.length - 1, Math.floor((z * rgb.length) / 100))];
      for (let c = 0; c < 3; c++)
        rows[y * (1 + 3 * size) + 1 + 3 * x + c] = Math.min(
          255,
          Math.round(color[c] * shade),
        );
    }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  function chunk(tag, data) {
    const name = Buffer.from(tag),
      len = Buffer.alloc(4),
      crc = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    let n = 0xffffffff;
    for (const b of Buffer.concat([name, data])) {
      n ^= b;
      for (let bit = 0; bit < 8; bit++)
        n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
    }
    crc.writeUInt32BE((n ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, name, data, crc]);
  }
  // One uncompressed DEFLATE block avoids platform-dependent compressor output.
  const block = Buffer.alloc(7),
    adler = Buffer.alloc(4);
  let a = 1,
    b = 0;
  block.set([0x78, 0x01, 0x01]);
  block.writeUInt16LE(rows.length, 3);
  block.writeUInt16LE(0xffff - rows.length, 5);
  for (const value of rows) {
    a = (a + value) % 65521;
    b = (b + a) % 65521;
  }
  adler.writeUInt32BE((b * 65536 + a) >>> 0);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", Buffer.concat([block, rows, adler])),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function page(lang) {
  const en = lang === "en",
    t = (zh, english) => (en ? english : zh),
    title = t("山脊谱", "Ridge Score"),
    site = "https://ttkk-tk.github.io",
    url = base + (en ? "en/" : "");
  const desc = t(
    "沿一条山脊取十六个高度，写成四小节的曲子。点一个音，看它落在山的哪一格。",
    "Take sixteen heights along a ridge and turn them into four bars of music. Pick a note to find its cell on the mountain.",
  );
  const preset = t("默认曲 · 主峰横切", "Default piece · Across the crest");
  return `<!doctype html><html lang="${t("zh-CN", "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · TTKK-TK</title><meta name="description" content="${desc}"><meta name="theme-color" content="#f6f3e9"><link rel="canonical" href="${site + url}"><link rel="alternate" hreflang="zh-CN" href="${site}/score/"><link rel="alternate" hreflang="en" href="${site}/score/en/"><link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/score/score.css"><meta property="og:image" content="${site}/score/assets/cover.webp"></head>
<body><a class="skip" href="#instrument">${t("跳到乐器", "Skip to the instrument")}</a><header class="mast"><div class="shell"><a class="brand" href="${t("/", "/en/")}"><img src="/mark.svg" width="30" height="30" alt="">TTKK-TK</a><nav aria-label="${t("站点导航", "Site navigation")}"><a href="${t("/", "/en/")}">${t("个人主页", "Home")}</a><a href="${t("/field/", "/field/en/")}">${t("落雨实验", "Rain field")}</a><a class="lang" href="${t("/score/en/", "/score/")}" id="language" hreflang="${t("en", "zh-CN")}">${t("English", "中文")}</a></nav></div></header>
<main class="shell" id="instrument"><section class="intro"><div><p class="author">TTKK-TK <span>/</span> ${t("地形作曲", "Terrain composition")}</p><h1>${title}<b aria-hidden="true">.</b></h1><p class="lead">${desc}</p></div><div class="edition"><span>16</span><b>${t("个取样点", "sampled cells")}</b><i aria-hidden="true"></i><span>4</span><b>${t("小节", "bars")}</b></div></section>
<div class="controls" id="controls" hidden><div class="transport"><button type="button" id="play" class="play">▶ <span>${t("播放全曲", "Play piece")}</span></button><button type="button" id="stop" class="stop" disabled>${t("停止", "Stop")}</button><output id="clock" aria-label="${t("播放进度", "Playback position")}">0.0 / 10.0 s</output></div>
<div class="settings"><label>${t("剖面", "Transect")}<select id="line">${Object.entries(
    lineNames[lang],
  )
    .map(([v, n]) => '<option value="' + v + '">' + n + "</option>")
    .join(
      "",
    )}</select></label><label>${t("音阶", "Scale")}<select id="scale"><option value="major">${t("C 大调五声", "C major pentatonic")}</option><option value="minor">${t("C 小调五声", "C minor pentatonic")}</option></select></label><label class="tempo">${t("速度", "Tempo")}<input type="number" id="bpm" value="96" min="60" max="144" step="1" aria-describedby="tempo-limits"><span id="tempo-limits">60–144 BPM</span></label></div></div>
<section class="instrument" aria-labelledby="line-title"><div class="score-main"><div class="sheet-heading"><div><p class="label">${t("地形剖面与曲谱", "Transect and score")}</p><h2 id="line-title">${lineNames[lang].ridge}</h2></div><span class="meter" id="meter">4/4 · 96 BPM</span></div><div id="sheet">${sheetSVG(original, lang)}</div>
<div class="keys-head"><h3>${t("音列", "Note sequence")}</h3><span class="hint" id="note-help" hidden>${t("点音符试听，方向键换音。", "Play a note. Use the arrow keys to move.")}</span></div><ol id="keys" class="keys" aria-label="${t("十六个音符", "Sixteen notes")}">${noteList(original, 0, lang, false)}</ol></div>
<aside class="map-side"><div class="map-heading"><h3>${t("山体取样图", "Sampling map")}</h3><span>57 × 57</span></div><div class="map"><img src="/score/assets/terrain.png" width="57" height="57" alt=""><div id="map-svg">${mapSVG(original, 0, lang)}</div></div><div id="inspector" class="inspector">${inspector(original, 0, lang)}</div></aside></section>
<noscript><div class="fallback"><p>${t("这里可以试听或下载默认曲。上方音列从左到右就是它的十六个取样点。", "Listen to or download the default piece. The sixteen notes above follow the sampled cells from left to right.")}</p><audio controls preload="metadata" src="/score/assets/default.wav" aria-label="${preset}"></audio></div></noscript>
<div class="downloads"><a href="/score/assets/default.mid" id="save-midi" download="ridge-score.mid">${t("导出 MIDI", "Export MIDI")} ↓</a><a href="/score/assets/default.wav" id="save-wav" download="ridge-score.wav">${t("导出 WAV", "Export WAV")} ↓</a><a id="share" href="${url}" hidden>${t("此曲链接", "Link to this piece")} ↗</a><button id="copy" hidden type="button">${t("复制链接", "Copy link")}</button><span id="status" role="status"></span></div>
<section class="method"><h2>${t("高度怎样变成音？", "How does height become pitch?")}</h2><div><p>${t("沿剖面等距取 16 个位置，落在最近的格子上。用整座山的最高点和最低点，把高程换算成 0–100 的相对值；这是合成地形，没有米或海拔单位。", "Sixteen equally spaced positions snap to the nearest grid cells along the line. The minimum and maximum of the entire synthetic mountain set the 0–100 relative-height scale. The values have no altitude unit.")}</p><p>${t("将相对高程除以 10，再四舍五入到 0–10，依次对应跨两个八度的 11 个五声音阶音。选大调时，第 35 列、第 26 行的高度 95.87 会落在最高的 C6。", "Divide relative height by ten and round to the nearest integer from 0 to 10. This chooses one of eleven pentatonic notes over two octaves. In the major scale, the height of 95.87 at column 35, row 26 selects the highest note, C6.")}</p><p>${t("四小节的节奏和重音是为这件作品写的。WAV 使用本地合成的木质拨音，MIDI 记录同一组音高、力度和发音时长，播放音色由接收它的乐器决定。", "The rhythm and accents were written for this piece. WAV uses a local wooden-pluck synthesizer. MIDI saves the same pitches, velocities and note lengths; the receiving instrument supplies its own sound.")}</p><a href="https://github.com/TTKK-TK/TTKK-TK.github.io/blob/main/score/model.mjs">${t("查看取样与作曲代码", "Inspect the sampler and composition")} ↗</a></div></section>
</main><footer class="shell foot"><span>TTKK-TK / ${title}</span><a href="${t("/", "/en/")}">${t("返回个人主页", "Back to home")} ↗</a></footer><script type="module" src="/score/score.mjs"></script></body></html>\n`;
}
await output("assets/terrain.png", terrainBitmap());
await output("assets/default.mid", midi(original));
await output("assets/default.wav", wav(renderPCM(original)));
await output("index.html", page("zh").replaceAll("><", ">\n<"));
await output("en/index.html", page("en").replaceAll("><", ">\n<"));
