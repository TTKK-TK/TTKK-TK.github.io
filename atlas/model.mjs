import { terrainHeight, terrainResolution } from '../assets/personal-terrain.mjs';
import { createField, followDrop } from '../field/hydrology.mjs';
import { selectLayers } from '../prints/plate.mjs';
import { compose, defaults as scoreDefaults, lines } from '../score/model.mjs';

export const initial = { line: 'ridge', note: 10 };
const n = terrainResolution;
const scores = new Map();
let field, levels;
export function conditions(query = '') {
  const p = new URLSearchParams(query),
    line = p.get('line'),
    input = p.get('note');
  const note = /^\d{1,2}$/.test(input || '') ? Number(input) : 0;
  return {
    line: Object.hasOwn(lines, line) ? line : initial.line,
    note: note >= 1 && note <= 16 ? note : initial.note,
  };
}
function scoreFor(line) {
  if (!scores.has(line)) scores.set(line, compose({ ...scoreDefaults, line }));
  return scores.get(line);
}
export function bands() {
  levels ??= selectLayers(3).filter((layer) => !layer.base);
  return levels;
}
export function specimen({ line, note }) {
  if (!Object.hasOwn(lines, line) || !Number.isInteger(note) || note < 1 || note > 16)
    throw RangeError('Unknown sample');
  field ??= createField();
  const score = scoreFor(line);
  const event = score.events[note - 1];
  const { col, row } = event;
  const raw = terrainHeight((2 * (col - 1)) / (n - 1) - 1, (2 * (row - 1)) / (n - 1) - 1);
  const band = bands().findIndex((layer) => raw >= layer.lo && raw < layer.hi);
  if (band < 0) throw Error('Height outside the relief');
  const cell = (row - 1) * n + col - 1;
  const route = followDrop(field, cell);
  const coordinate = (index) => [(index % n) + 1, Math.floor(index / n) + 1];
  return {
    line,
    note,
    col,
    row,
    raw,
    height: event.height,
    band: band + 1,
    bandCount: bands().length,
    pitch: event.pitch,
    name: event.name,
    bar: event.bar,
    frequency: 440 * 2 ** ((event.pitch - 69) / 12),
    route: route.cells.map(coordinate),
    outlet: coordinate(route.outlet),
    catchment: route.catchment,
    drop: route.drop,
    samples: score.events.map((e) => ({ col: e.col, row: e.row, name: e.name })),
  };
}
export function links(s, en = false) {
  const locale = en ? 'en/' : '';
  return {
    water: `/field/${locale}?x=${s.col}&y=${s.row}`,
    print: `/prints/${locale}?a=330&gap=3&ink=indigo`,
    music: `/score/${locale}?line=${s.line}&scale=major&bpm=96&note=${s.note}`,
  };
}
