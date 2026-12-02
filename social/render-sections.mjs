/** Render offline with Chromium. Only repository assets, measurements and embedded fonts are used. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { sections } from "./sections.mjs";
import { sourceWalk } from "../data/source-walk.mjs";
import { defaults, terrainFixture } from "../bench/cases.mjs";
import { analyzeTerrain } from "../field/hydrology.mjs";
import { thresholdDrainage } from "../bench/reference.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFile(resolve(root, file));
const record = async (file) => JSON.parse(await read(file));
const text = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const image = async (file, mime = "image/webp") =>
  "data:" + mime + ";base64," + (await read(file)).toString("base64");
const bands = [
  "#dfe7c9",
  "#cbdba9",
  "#b2cd91",
  "#91b16e",
  "#728e57",
  "#587652",
  "#426749",
  "#37553b",
  "#294437",
  "#1c392d",
];
const baseCSS = `
@font-face{font-family:Latin;src:url(LATIN) format('truetype')}
@font-face{font-family:Chinese;src:url(CHINESE) format('opentype')}
*{box-sizing:border-box}html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{font-family:Latin,Chinese,sans-serif;font-weight:700;color:var(--ink);background:var(--bg)}
main{position:relative;display:grid;grid-template-columns:445px 1fr;width:100%;height:100%;padding:43px 42px 40px 50px;gap:24px}
.copy{display:flex;flex-direction:column;min-width:0}.identity{font-size:24px;letter-spacing:-.05em;display:flex;gap:13px;align-items:center}
.identity i{width:14px;height:14px;background:var(--accent);border:3px solid var(--ink);transform:rotate(45deg)}
.words{margin:auto 0}.words h1{font-size:78px;line-height:.99;letter-spacing:-.066em;margin:0;text-wrap:balance}.zh .words h1{font-size:78px;line-height:1.11;letter-spacing:-.06em}
.words p{font-size:26px;line-height:1.25;max-width:390px;margin:25px 0 0;color:var(--muted)}.zh .words p{font-size:26px}
.address{border-top:1px solid var(--rule);padding-top:15px;font-size:19px;letter-spacing:-.02em;color:var(--muted)}
.plate{background:var(--paper);position:relative;overflow:hidden;border-radius:5px;min-width:0}
.mosaic{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 1fr;gap:5px;height:100%;background:#f5f3db}
.mosaic img{height:100%;width:100%;min-width:0;min-height:0;object-fit:cover}
.sample-map{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sample-read{position:absolute;bottom:18px;left:19px;background:#203329;color:#f2f4d4;padding:9px 16px;font-size:23px}
.film{height:100%;display:grid;grid-template-rows:repeat(3,minmax(0,1fr));gap:5px;background:#172820}.frame{position:relative;overflow:hidden}
.frame img{width:100%;height:100%;object-fit:cover;object-position:center 48%}.frame b{position:absolute;bottom:12px;left:14px;font-size:22px;color:#fff3cf;background:#233a30;padding:3px 9px}
.source{height:100%;padding:40px 25px 32px;background:#182e29;color:#e8f2d9;display:flex;flex-direction:column;justify-content:center}
.source header{font-size:25px;padding:0 5px 16px;border-bottom:1px solid #667c6e;margin-bottom:15px}.source footer{font-size:18px;margin-top:19px;color:#bfceac}
.line{display:grid;grid-template-columns:2.2em 1fr;gap:.25em;line-height:1.46;padding:5px 7px;font-family:Latin,monospace;font-size:19px;overflow-wrap:anywhere}
.line small{color:#9aa991;font:inherit}.focus{background:#c5dc92;color:#253c25}.focus small{color:#4f683c}
.paper-stage{position:relative;display:grid;place-items:center;width:100%;height:100%;background:repeating-linear-gradient(122deg,#b3c5a8 0 1px,#c7d4ba 1px 14px)}
.paper-stage img{position:absolute;top:5%;left:50%;height:90%;width:auto;max-width:91%;object-fit:contain;background:white;box-shadow:8px 12px 0 #657e6460;transform:translateX(-50%) rotate(-3deg)}
.water{height:100%;display:flex;align-items:center;justify-content:center;gap:21px;background:#1a392f;color:#ecf0ce}.water-grid{display:grid;grid-template-columns:repeat(5,65px);grid-template-rows:repeat(5,65px);gap:3px}.water-grid i{font-size:30px;font-style:normal;display:grid;place-items:center}
.water-grid .center{outline:4px solid #de8350;outline-offset:-4px}.spill{display:grid;gap:7px;justify-items:start;max-width:123px;color:#c4d9ad;font-size:19px;line-height:1.13}.spill strong{font-size:100px;line-height:1;color:#fff3bd;letter-spacing:-.075em}
.studio{height:100%;display:grid;grid-template-rows:minmax(0,1fr) auto;background:#1f3a31;color:#ebedd7}.studio>img{width:100%;height:100%;object-fit:cover}
.terrain-work{height:100%;display:grid;grid-template-rows:minmax(0,1fr) auto;overflow:hidden;background:#dbe4cb}
.terrain-work img{width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply}
.visit-counts{background:#203b30;color:#f2f2d9;padding:13px 25px 22px;display:grid;gap:12px}
.visit-counts header{display:flex;align-items:baseline;justify-content:space-between;gap:15px;font-size:20px}
.visit-counts b{font-size:42px;line-height:1.1;letter-spacing:-.045em}
.visit-counts i{display:block;margin-top:3px;height:6px;background:#d8ad79}
.visit-counts div+div i{background:#b5ce85}
.hashes{padding:9px 25px 15px}.hashes header{font-size:16px;letter-spacing:.06em;color:#cfdeac}.hashes div{display:grid;grid-template-columns:135px 1fr 107px;align-items:center;gap:13px;padding:7px 0;border-bottom:1px solid #536657;font-size:17px}.hashes div:last-child{border:0}.hashes span{display:flex;height:16px;gap:2px}.hashes i{flex:1}.hashes code{font:16px Latin;letter-spacing:.035em}
`;
const colors = {
  "terrain-story": [
    "#eff0df",
    "#233c30",
    "#536953",
    "#bcc9b0",
    "#de9d62",
    "#dbe4cb",
  ],
  lab: ["#edf0de", "#1c3b30", "#4b6353", "#c1cead", "#bfcf72", "#ced9be"],
  atlas: ["#e9edda", "#1f3b2b", "#446448", "#b6c2a7", "#ba6b3d", "#d2dfb9"],
  show: ["#213b32", "#f7f0d5", "#cfddc0", "#567062", "#dfbd74", "#314b3d"],
  code: ["#e7edda", "#213f2e", "#4a6551", "#adbea4", "#abbd73", "#172e29"],
  brief: ["#f1eddf", "#313d31", "#5b695e", "#c6caba", "#d29d6b", "#ccd7bf"],
  bench: ["#eaf0d9", "#203d32", "#45624d", "#bbcab3", "#de8952", "#254134"],
  studio: ["#eff0df", "#263b32", "#526959", "#b9c7b4", "#d4a553", "#233d32"],
};
const suffix = (lang) => (lang === "en" ? "en/" : "");

async function artwork(key, lang) {
  const en = lang === "en";
  if (key === "terrain-story") {
    const study = await record("tools/terrain-perf/sample-windows.json");
    const { baseline, optimized } = study.counts;
    const before = baseline.indexTriangles + baseline.clipVisits;
    const after = optimized.indexTriangles + optimized.clipVisits;
    assert.equal(study.size.triangles * study.size.waterlines, before);
    assert.deepEqual([before, after], [244608, 13931]);
    const rows = [
      [en ? "Before · triangle visits" : "改动前 · 三角形检查", before],
      [en ? "Index + clip visits" : "改动后 · 索引与裁切", after],
    ];
    const bars = rows
      .map(
        ([label, n]) =>
          "<div><header>" +
          label +
          "<b>" +
          n.toLocaleString("en-US") +
          '</b></header><i style="width:' +
          (100 * n) / before +
          '%"></i></div>',
      )
      .join("");
    return (
      '<div class="terrain-work"><img src="' +
      (await image("assets/personal/terrain-poster.webp")) +
      '"><div class="visit-counts">' +
      bars +
      "</div></div>"
    );
  }
  if (key === "lab") {
    const files = [
      "lab-field",
      "lab-prints",
      "lab-score",
      "lab-routes",
      "lab-jitter",
      "lab-clocks",
    ];
    return (
      '<div class="mosaic">' +
      (
        await Promise.all(
          files.map(
            async (name) =>
              '<img src="' +
              (await image("assets/personal/" + name + ".webp")) +
              '">',
          ),
        )
      ).join("") +
      "</div>"
    );
  }
  if (key === "atlas") {
    const s = await record("atlas/default.json");
    assert.equal(s.col, 35);
    assert.equal(s.row, 26);
    assert.equal(s.height.toFixed(2), "95.87");
    return (
      '<img class="sample-map" src="' +
      (await image("atlas/default-map.svg", "image/svg+xml")) +
      '"><div class="sample-read">(' +
      s.col +
      ", " +
      s.row +
      ") · " +
      s.name +
      " · " +
      s.frequency.toFixed(2) +
      " Hz</div>"
    );
  }
  if (key === "show") {
    const names = ["BasinSketch", "ToneWeft", "SlotMosaic"];
    return (
      '<div class="film">' +
      (
        await Promise.all(
          names.map(
            async (name) =>
              '<div class="frame"><img src="' +
              (await image("assets/personal/" + name.toLowerCase() + ".webp")) +
              '"><b>' +
              name +
              "</b></div>",
          ),
        )
      ).join("") +
      "</div>"
    );
  }
  if (key === "code") {
    const entry = sourceWalk.find((s) => s.id === "routes"),
      [file, start, , focus] = entry.code;
    const { routes } = await record("data/code-excerpts.json");
    const lines = routes.code.lines
      .map((line, i) => ({ line: line.trim(), n: start + i }))
      .filter(({ n }) => n >= start + 1 && n <= focus);
    assert.ok(lines.at(-1).line.includes("parents[next].push(current)"));
    return (
      '<div class="source"><header>' +
      file +
      "</header>" +
      lines
        .map(
          ({ line, n }) =>
            '<div class="line ' +
            (n === focus ? "focus" : "") +
            '"><small>' +
            n +
            "</small><span>" +
            text(line) +
            "</span></div>",
        )
        .join("") +
      "<footer>JavaScript · " +
      entry.revision.slice(0, 7) +
      "</footer></div>"
    );
  }
  if (key === "brief") {
    const pdf = resolve(root, "brief", suffix(lang), "TTKK-TK-Portfolio.pdf");
    const png = execFileSync(
      process.env.PYTHON || "python",
      [resolve(root, "social/print-thumb.py"), pdf],
      { maxBuffer: 6 * 1024 * 1024 },
    );
    return (
      '<div class="paper-stage"><img src="data:image/png;base64,' +
      png.toString("base64") +
      '"></div>'
    );
  }
  if (key === "bench") {
    const grid = terrainFixture(defaults.water.gate);
    const level = analyzeTerrain(grid, 5, 5).filled[12],
      oracle = thresholdDrainage(grid, 5, 5, 12).filled[12];
    assert.equal(level, 4);
    assert.equal(oracle, level);
    return (
      '<div class="water"><div class="water-grid">' +
      grid
        .map(
          (v, i) =>
            '<i class="' +
            (i === 12 ? "center" : "") +
            '" style="background:' +
            bands[v] +
            ";color:" +
            (v > 5 ? "#f3f1cd" : "#243b2e") +
            '">' +
            v +
            "</i>",
        )
        .join("") +
      '</div><div class="spill">' +
      (en ? "Center spill level" : "中央溢水高度") +
      "<strong>" +
      level +
      "</strong></div></div>"
    );
  }
  const release = await record("social/studio-sample.json");
  const names = {
    "windows-x64": "Windows x64",
    "linux-x64": "Linux x64",
    "macos-arm64": "macOS ARM64",
  };
  const rows = release.files
    .map(({ platform, sha256 }) => {
      const bars = sha256
        .match(/../g)
        .map((byte) => {
          const value = parseInt(byte, 16) / 255;
          const color = [
            [166, 74],
            [205, 63],
            [145, 68],
          ].map(([base, span]) => base - Math.round(value * span));
          return '<i style="background:rgb(' + color.join(",") + ')"></i>';
        })
        .join("");
      return (
        "<div>" +
        names[platform] +
        "<span>" +
        bars +
        "</span><code>" +
        sha256.slice(0, 8) +
        "</code></div>"
      );
    })
    .join("");
  return (
    '<div class="studio"><img src="' +
    (await image("assets/personal/terrain-poster.webp")) +
    '"><div class="hashes"><header>' +
    (en ? "Historical sample · " : "历史样例 · ") +
    "SHA-256 · v" +
    release.version +
    "</header>" +
    rows +
    "</div></div>"
  );
}

async function main() {
  const check = process.argv.slice(2).includes("--check");
  const { chromium } = createRequire(import.meta.url)(
    process.env.PLAYWRIGHT_MODULE || "playwright",
  );
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_BIN || undefined,
  });
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.context().setOffline(true);
  try {
    const css = baseCSS
      .replace(
        "LATIN",
        await image("social/fonts/specimen-latin.ttf", "font/ttf"),
      )
      .replace(
        "CHINESE",
        await image("social/fonts/section-sc.otf", "font/otf"),
      );
    const records = [];
    for (const [key, section] of Object.entries(sections))
      for (const lang of ["zh", "en"]) {
        const art = await artwork(key, lang),
          [title, subtitle] = section[lang];
        const vars = ["bg", "ink", "muted", "rule", "accent", "paper"]
          .map((s, i) => "--" + s + ":" + colors[key][i])
          .join(";");
        await page.setContent(
          '<meta charset="utf-8"><style>' +
            css +
            '</style><body class="' +
            lang +
            '" style="' +
            vars +
            '"><main><div class="copy"><div class="identity"><i></i>TTKK-TK</div><div class="words"><h1>' +
            text(title) +
            "</h1><p>" +
            text(subtitle) +
            '</p></div><div class="address">ttkk-tk.github.io' +
            section.path +
            suffix(lang) +
            '</div></div><div class="plate">' +
            art +
            "</div></main>",
        );
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].map((i) => i.decode()));
        });
        assert.equal(
          await page.locator("main").evaluate((m) => m.scrollWidth),
          1200,
        );
        const bytes = await page.screenshot({ type: "jpeg", quality: 88 });
        const file = key + "-" + lang + ".jpg",
          path = resolve(root, "social/cards", file);
        if (check) assert.deepEqual(await readFile(path), bytes, file);
        else await writeFile(path, bytes);
        records.push({
          file,
          locale: lang,
          path: section.path + suffix(lang),
          bytes: bytes.length,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        });
      }
    const manifest =
      JSON.stringify({ width: 1200, height: 630, files: records }, null, 2) +
      "\n";
    if (check)
      assert.equal(
        (await read("social/section-renders.json")).toString(),
        manifest,
      );
    else
      await writeFile(resolve(root, "social/section-renders.json"), manifest);
    console.log(
      records.length +
        " section cards, " +
        records.reduce((n, r) => n + r.bytes, 0) +
        " bytes",
    );
  } finally {
    await browser.close();
  }
}
await main();
