import {
  terrainHeight,
  terrainResolution,
} from "../assets/personal-terrain.mjs";

export const size = terrainResolution;
export const ppq = 480;
export const defaults = Object.freeze({
  line: "ridge",
  scale: "major",
  bpm: 96,
  note: 0,
});
export const lines = Object.freeze({
  ridge: [
    [1, 26],
    [size, 26],
  ],
  meridian: [
    [33, 1],
    [33, size],
  ],
  ascent: [
    [1, size],
    [size, 1],
  ],
  descent: [
    [1, 1],
    [size, size],
  ],
});
export const scales = Object.freeze({
  major: [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84],
  minor: [60, 63, 65, 67, 70, 72, 75, 77, 79, 82, 84],
});
// Four independent four-beat phrases. Pitch alone comes from relative height.
const rhythm = [
  1.5, 0.5, 1, 1, 0.75, 0.75, 0.5, 2, 1.5, 0.5, 0.75, 1.25, 1, 0.5, 0.5, 2,
];
const velocities = [
  86, 60, 74, 65, 81, 62, 72, 69, 87, 61, 75, 68, 82, 61, 67, 76,
];
const gates = [
  0.84, 0.7, 0.82, 0.84, 0.79, 0.76, 0.68, 0.89, 0.86, 0.71, 0.79, 0.85, 0.84,
  0.72, 0.68, 0.83,
];
const names = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const heights = Float64Array.from({ length: size * size }, (_, i) =>
  terrainHeight(
    (2 * (i % size)) / (size - 1) - 1,
    (2 * Math.floor(i / size)) / (size - 1) - 1,
  ),
);
const lo = Math.min(...heights),
  hi = Math.max(...heights);
export function heightAtCell(col, row) {
  if (
    !Number.isInteger(col) ||
    !Number.isInteger(row) ||
    Math.min(col, row) < 1 ||
    Math.max(col, row) > size
  )
    throw RangeError("Cell outside terrain");
  return (100 * (heights[(row - 1) * size + col - 1] - lo)) / (hi - lo);
}
export function pitchName(pitch) {
  return names[pitch % 12] + (Math.floor(pitch / 12) - 1);
}
export function fromQuery(search = "") {
  const p = new URLSearchParams(search);
  function integer(name, low, high, fallback) {
    const value = p.get(name);
    if (!/^\d{1,3}$/.test(value || "")) return fallback;
    const n = Number(value);
    return n >= low && n <= high ? n : fallback;
  }
  return {
    line: Object.hasOwn(lines, p.get("line")) ? p.get("line") : defaults.line,
    scale: Object.hasOwn(scales, p.get("scale"))
      ? p.get("scale")
      : defaults.scale,
    bpm: integer("bpm", 60, 144, defaults.bpm),
    note: integer("note", 1, 16, 1) - 1,
  };
}
export function queryFor(c) {
  return new URLSearchParams({
    line: c.line,
    scale: c.scale,
    bpm: String(c.bpm),
    note: String(c.note + 1),
  }).toString();
}
export function compose(config = defaults) {
  const { line, scale, bpm } = config;
  if (
    !Object.hasOwn(lines, line) ||
    !Object.hasOwn(scales, scale) ||
    !Number.isInteger(bpm) ||
    bpm < 60 ||
    bpm > 144
  )
    throw RangeError("Invalid score settings");
  const [[x1, y1], [x2, y2]] = lines[line];
  const profile = Array.from({ length: size }, (_, i) => {
    const f = i / (size - 1),
      col = Math.round(x1 + (x2 - x1) * f),
      row = Math.round(y1 + (y2 - y1) * f);
    return { col, row, height: heightAtCell(col, row) };
  });
  let tick = 0;
  const events = rhythm.map((length, i) => {
    const cellIndex = Math.round((i * (size - 1)) / 15),
      cell = profile[cellIndex];
    const degree = Math.round((cell.height * (scales[scale].length - 1)) / 100),
      pitch = scales[scale][degree];
    const ticks = Math.round(length * ppq);
    const event = {
      ...cell,
      cellIndex,
      degree,
      pitch,
      name: pitchName(pitch),
      velocity: velocities[i],
      tick,
      gateTicks: Math.round(ticks * gates[i]),
      ticks,
      bar: Math.floor(tick / (4 * ppq)) + 1,
    };
    tick += ticks;
    return event;
  });
  // The MIDI tempo field is an integer count of microseconds per quarter note.
  const usPerBeat = Math.round(60000000 / bpm);
  return {
    line,
    scale,
    bpm,
    profile,
    events,
    usPerBeat,
    ticks: tick,
    duration: (tick * usPerBeat) / (ppq * 1e6),
  };
}
export function eventAt(score, seconds) {
  const tick = (seconds * ppq * 1e6) / score.usPerBeat;
  let i = 0;
  while (i + 1 < score.events.length && score.events[i + 1].tick <= tick) i++;
  return i;
}
