import { bands } from './model.mjs';
import { terrainResolution } from '../assets/personal-terrain.mjs';

const span = terrainResolution - 1;
const inks = [
  '#d9e0c5',
  '#c2cdac',
  '#b0bd97',
  '#9cab7f',
  '#8ca374',
  '#799668',
  '#66895d',
  '#547a53',
  '#436b4c',
  '#355d45',
  '#28523e',
  '#214537',
  '#193a30',
];
let reliefPaths;
function contours() {
  if (!reliefPaths) {
    reliefPaths = bands()
      .map((layer, i) => {
        const d = layer.rings
          .map(
            (ring) =>
              ring
                .map(
                  ([u, v], j) =>
                    (j ? 'L' : 'M') +
                    (((u + 1) * span) / 2).toFixed(2) +
                    ' ' +
                    (((v + 1) * span) / 2).toFixed(2)
                )
                .join('') + 'Z'
          )
          .join('');
        return `<path fill="${inks[i]}" fill-rule="evenodd" stroke="#415e41" stroke-width=".06" d="${d}"/>`;
      })
      .join('');
  }
  return reliefPaths;
}
export function overlay(s) {
  const points = (list) => list.map(([x, y]) => x - 1 + ',' + (y - 1)).join(' ');
  const route = points(s.route),
    track = points(s.samples.map((p) => [p.col, p.row]));
  return `<polyline points="${track}" stroke="#2a3027" stroke-width=".24" stroke-dasharray=".7 .5" fill="none"/>
  <polyline points="${route}" stroke="#283e39" stroke-width=".9" stroke-linejoin="round" fill="none"/><polyline points="${route}" stroke="#e3fff4" stroke-width=".44" stroke-linejoin="round" fill="none"/>
  ${s.samples.map((p, i) => `<circle cx="${p.col - 1}" cy="${p.row - 1}" r=".45" fill="#fcf8dc" stroke="#34472f" stroke-width=".2" data-note="${i + 1}"/>`).join('')}
  <rect x="${s.outlet[0] - 1.6}" y="${s.outlet[1] - 1.6}" width="1.2" height="1.2" fill="#d8f8ef" stroke="#1d3930" stroke-width=".25"/>
  <circle cx="${s.col - 1}" cy="${s.row - 1}" r="1.04" stroke="#fff8e9" stroke-width=".33" fill="#a63e25"/> `;
}
export function mapSVG(s, en = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1.5 -1.5 59 59" role="img" aria-label="${en ? 'Contour map, sample and drainage path' : '等高线、所选采样点与水路'}"><rect x="-1.5" y="-1.5" width="59" height="59" fill="#e5e5ce"/><g>${contours()}</g><g data-overlay="">${overlay(s)}</g></svg>`;
}
export function cardSVG(s, en = false) {
  const heading = en ? 'Terrain sample' : '山地采样卡';
  const t = en
    ? [
        'Relative height',
        'Water route',
        'Print band',
        'Musical note',
        'cells',
        'outlet',
        'One cell on a 57 × 57 synthetic terrain.',
      ]
    : [
        '相对高程',
        '水路',
        '版画切层',
        '音符',
        '格',
        '出口',
        '同一块 57 × 57 合成地形上的一个采样点。',
      ];
  const rows = [
    [t[0], s.height.toFixed(2) + ' / 100'],
    [t[1], s.route.length + ' ' + t[4] + ' · ' + t[5] + ' (' + s.outlet.join(', ') + ')'],
    [t[2], s.band + ' / ' + s.bandCount],
    [t[3], s.name + ' · ' + s.frequency.toFixed(2) + ' Hz'],
  ];
  const map = mapSVG(s, en).replace('<svg ', '<svg x="38" y="132" width="420" height="420" ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="148mm" viewBox="0 0 840 592" role="img" aria-labelledby="title desc">
  <title id="title">${heading} · TTKK-TK</title><desc id="desc">${t[6]} (${s.col}, ${s.row}). ${s.name}.</desc>
  <rect width="840" height="592" fill="#f7f4e9"/><g font-family="system-ui,sans-serif" fill="#21392d">
  <text x="38" y="45" font-size="18" font-weight="700">TTKK-TK</text><text x="800" y="45" text-anchor="end" font-size="15">ttkk-tk.github.io/atlas/</text>
  <path d="M38 61H802" stroke="#82967c"/><text x="38" y="110" font-size="40" font-weight="700">${heading}</text>${map}
  <text x="496" y="162" font-size="27">(${s.col}, ${s.row})</text>
  ${rows.map(([name, value], i) => `<g transform="translate(496,${193 + 85 * i})"><text font-size="15" fill="#516550">${name}</text><text y="32" font-size="${i === 1 ? 20 : 26}" font-weight="650">${value}</text><path d="M0 47H303" stroke="#cad2bd"/></g>`).join('')}
  <text x="496" y="546" font-size="13">TTKK terrain · ${s.line} · ${s.note}/16</text></g></svg>`;
}
