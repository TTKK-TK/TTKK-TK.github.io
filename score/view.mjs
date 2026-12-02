import { lines, size, scales } from "./model.mjs";

export const lineNames = {
  zh: {
    ridge: "主峰横切",
    meridian: "南北纵切",
    ascent: "西南至东北",
    descent: "西北至东南",
  },
  en: {
    ridge: "Across the crest",
    meridian: "North to south",
    ascent: "Southwest to northeast",
    descent: "Northwest to southeast",
  },
};
const syllable = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
const X = 36,
  W = 584,
  base = 158;
function fy(height) {
  return base - 1.24 * height;
}
function fmt(n) {
  return n.toFixed(2);
}
export function sheetSVG(score, lang) {
  const en = lang === "en",
    coord = (i) => X + (i * W) / (size - 1);
  const outline = score.profile
    .map((p, i) => (i ? "L" : "M") + fmt(coord(i)) + " " + fmt(fy(p.height)))
    .join(" ");
  const fill =
    outline + " L" + (X + W) + " " + base + " L" + X + " " + base + "Z";
  const grid = [0, 25, 50, 75, 100]
    .map(
      (h) =>
        '<path d="M' +
        X +
        " " +
        fy(h) +
        "H" +
        (X + W) +
        '"/><text x="29" y="' +
        (fy(h) + 3) +
        '" text-anchor="end">' +
        h +
        "</text>",
    )
    .join("");
  const points = score.events
    .map(
      (e, i) =>
        '<circle data-dot="' +
        i +
        '" cx="' +
        fmt(coord(e.cellIndex)) +
        '" cy="' +
        fmt(fy(e.height)) +
        '" r="3.3"/>',
    )
    .join("");
  const ribbons = [
    "#c3cd9a",
    "#abb988",
    "#8f9f70",
    "#778760",
    "#617957",
    "#43644e",
  ]
    .map(
      (color, k) =>
        '<rect x="' +
        X +
        '" y="' +
        fmt(base - 1.24 * (k + 1) * 16.67) +
        '" width="' +
        W +
        '" height="21.4" fill="' +
        color +
        '"/>',
    )
    .join("");
  const Y = 253,
    step = 4.4;
  const staff = [0, 1, 2, 3, 4]
    .map(
      (n) =>
        '<path d="M' + X + " " + (Y - n * 2 * step) + "H" + (X + W) + '"/>',
    )
    .join("");
  const bars = [0, 1, 2, 3, 4]
    .map(
      (n) =>
        '<path d="M' +
        (X + (n * W) / 4) +
        " " +
        (Y - 8 * step) +
        "V" +
        Y +
        '"/>' +
        (n < 4
          ? '<text x="' +
            (X + (n * W) / 4 + 4) +
            '" y="196">' +
            (n + 1) +
            "</text>"
          : ""),
    )
    .join("");
  const glyphs = score.events
    .map((e, i) => {
      const dia = 7 * Number(e.name.at(-1)) + syllable[e.name[0]],
        level = dia - 30;
      const y = Y - level * step,
        x = X + (e.tick * W) / score.ticks,
        width = (e.gateTicks * W) / score.ticks;
      const clears = [];
      if (level < 0) for (let k = -2; k >= level; k -= 2) clears.push(k);
      if (level > 8) for (let k = 10; k <= level; k += 2) clears.push(k);
      const ledger = clears
        .map(
          (k) =>
            '<path class="ledger" d="M' +
            fmt(x - 4) +
            " " +
            fmt(Y - k * step) +
            'h10"/>',
        )
        .join("");
      const flat = e.name.includes("♭")
        ? '<text class="accidental" x="' +
          fmt(x - 7) +
          '" y="' +
          fmt(y + 2) +
          '">♭</text>'
        : "";
      return (
        '<g data-note="' +
        i +
        '">' +
        ledger +
        flat +
        '<path class="gate" d="M' +
        fmt(x) +
        " " +
        fmt(y) +
        "h" +
        fmt(width) +
        '"/><circle class="head" cx="' +
        fmt(x + 1) +
        '" cy="' +
        fmt(y) +
        '" r="3.8"/></g>'
      );
    })
    .join("");
  return (
    '<svg class="sheet-plot" viewBox="0 0 640 279" role="img" aria-label="' +
    (en
      ? "Height along the transect and a pitch staff showing sixteen notes over four bars."
      : "上方是剖面高程，下方是四小节的十六个音，横条对应发音时长。") +
    '"><defs><clipPath id="hill-clip"><path d="' +
    fill +
    '"/></clipPath><pattern id="grain" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M3 2h1" stroke="#344731" stroke-width="1"/></pattern></defs><text class="axis-name" x="' +
    X +
    '" y="18">' +
    (en ? "RELATIVE HEIGHT" : "相对高程") +
    '</text><g class="guides">' +
    grid +
    '</g><g clip-path="url(#hill-clip)">' +
    ribbons +
    '<rect x="' +
    X +
    '" y="22" width="' +
    W +
    '" height="137" fill="url(#grain)" opacity=".33"/></g><path class="skyline" d="' +
    outline +
    '"/><g class="sample-dots">' +
    points +
    '</g><path class="section-cursor" id="section-cursor" d="M' +
    X +
    " 26V" +
    base +
    '"/><text class="axis-name" x="' +
    X +
    '" y="181">' +
    (en ? "PITCH / FOUR BARS" : "音高 / 四小节") +
    '</text><g class="stave">' +
    staff +
    bars +
    '</g><g class="notation">' +
    glyphs +
    '</g><path class="beat-cursor" id="beat-cursor" d="M' +
    X +
    ' 199V269"/></svg>'
  );
}
function mapXY(col, row) {
  return [col - 0.5, row - 0.5];
}
export function mapSVG(score, selected, lang) {
  const ends = lines[score.line].map(([x, y]) => mapXY(x, y)),
    e = score.events[selected],
    p = mapXY(e.col, e.row);
  const points = score.events
    .map(
      (e) =>
        '<circle cx="' +
        (e.col - 0.5) +
        '" cy="' +
        (e.row - 0.5) +
        '" r=".55"/>',
    )
    .join("");
  return (
    '<svg class="map-overlay" viewBox="0 0 57 57" role="img" aria-label="' +
    (lang === "en"
      ? "Sampled cells across the original terrain"
      : "原山体和取样路线") +
    '"><path class="map-under" d="M' +
    ends[0].join(" ") +
    "L" +
    ends[1].join(" ") +
    '"/><path class="map-line" d="M' +
    ends[0].join(" ") +
    "L" +
    ends[1].join(" ") +
    '"/><g class="map-beads">' +
    points +
    '</g><circle id="map-pin" class="map-pin" cx="' +
    p[0] +
    '" cy="' +
    p[1] +
    '" r="1.7"/></svg>'
  );
}
export function noteList(score, selected, lang, interactive) {
  return score.events
    .map((e, i) => {
      const number = String(i + 1).padStart(2, "0");
      if (!interactive)
        return "<li><span>" + number + "</span><b>" + e.name + "</b></li>";
      const text =
        number + " " + e.name + (lang === "en" ? " · Play note" : " · 试听");
      return (
        '<li><button type="button" data-key="' +
        i +
        '" tabindex="' +
        (i === selected ? "0" : "-1") +
        '" aria-label="' +
        text +
        '" aria-pressed="' +
        (i === selected) +
        '"><span>' +
        number +
        "</span><b>" +
        e.name +
        "</b></button></li>"
      );
    })
    .join("");
}
export function inspector(score, index, lang) {
  const e = score.events[index],
    en = lang === "en";
  return (
    '<span class="picked">' +
    (en ? "NOTE " : "第 ") +
    String(index + 1).padStart(2, "0") +
    (en ? "" : " 音") +
    ' / 16</span><strong class="pitch">' +
    e.name +
    "</strong><dl><div><dt>" +
    (en ? "Cell (column, row)" : "格子（列，行）") +
    "</dt><dd>(" +
    e.col +
    ", " +
    e.row +
    ")</dd></div><div><dt>" +
    (en ? "Relative height" : "相对高程") +
    "</dt><dd>" +
    fmt(e.height) +
    " / 100</dd></div><div><dt>" +
    (en ? "Scale position" : "音阶位置") +
    "</dt><dd>" +
    (e.degree + 1) +
    " / " +
    scales[score.scale].length +
    "</dd></div></dl>"
  );
}
export function cursorCoordinates(score, index, seconds) {
  return {
    section: X + (score.events[index].cellIndex * W) / (size - 1),
    beat: X + Math.max(0, Math.min(1, seconds / score.duration)) * W,
  };
}
