// Read the actual Standard MIDI File bytes. This benchmark expects a single
// track with metrical timing, as documented by the score exporter.
export function readMidi(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let position = 0;
  const byte = () => {
    if (position >= bytes.length) throw Error('Truncated MIDI');
    return bytes[position++];
  };
  const text = (n) => String.fromCharCode(...Array.from({ length: n }, byte));
  const number = (n) => {
    let value = 0;
    for (let i = 0; i < n; i++) value = value * 256 + byte();
    return value;
  };
  function variable() {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = byte();
      value = value * 128 + (b & 127);
      if (b < 128) return value;
    }
    throw Error('MIDI delta exceeds four bytes');
  }
  if (text(4) !== 'MThd' || number(4) !== 6) throw Error('Missing MIDI header');
  const format = number(2),
    tracks = number(2),
    division = number(2);
  if (tracks !== 1 || !division || division & 32768 || text(4) !== 'MTrk')
    throw Error('Expected one metrical track');
  const length = number(4),
    end = position + length;
  if (end !== view.byteLength) throw Error('Invalid MIDI track length');
  const notes = [],
    playing = new Map();
  let tick = 0,
    tempo = null,
    ended = false,
    running = null;
  while (position < end) {
    tick += variable();
    let status;
    if (bytes[position] < 128) {
      if (running === null) throw Error('Missing MIDI running status');
      status = running;
    } else status = byte();
    if (status === 255) {
      running = null;
      const type = byte(),
        size = variable();
      if (position + size > end) throw Error('Truncated MIDI metadata');
      if (type === 81) {
        if (size !== 3 || tempo !== null) throw Error('Expected a single tempo');
        tempo = number(3);
      } else if (type === 47) {
        if (size || position !== end) throw Error('Invalid end of MIDI track');
        ended = true;
      } else position += size;
      continue;
    }
    if (status < 128 || status >= 240) throw Error('Unexpected MIDI event');
    running = status;
    const group = status >> 4,
      channel = status & 15,
      key = byte();
    const value = group === 12 || group === 13 ? 0 : byte();
    if (key >= 128 || value >= 128) throw Error('Invalid MIDI data byte');
    const id = channel * 128 + key;
    if (group === 9 && value > 0) {
      if (playing.has(id)) throw Error('Overlapping strike of the same note');
      const note = { pitch: key, start: tick, end: null };
      notes.push(note);
      playing.set(id, note);
    } else if (group === 8 || (group === 9 && value === 0)) {
      const note = playing.get(id);
      if (!note) throw Error('Unpaired note off');
      note.end = tick;
      playing.delete(id);
    }
  }
  if (!ended || tempo === null || playing.size) throw Error('Incomplete MIDI track');
  return { format, tracks, division, tempo, notes, ticks: tick };
}

// Sample the whole source grid independently, following the four named straight
// transects. The score exporter, its pitch functions and its MIDI writer are
// never called by this reference.
export function referenceScore(input, grid, n) {
  const low = Math.min(...grid),
    high = Math.max(...grid);
  const scale =
    input.scale === 'minor'
      ? [60, 63, 65, 67, 70, 72, 75, 77, 79, 82, 84]
      : [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
  const starts = [0, 6, 8, 12, 16, 19, 22, 24, 32, 38, 40, 43, 48, 52, 54, 56].map(
    (sixteenth) => sixteenth * 120,
  );
  const pitches = starts.map((_, i) => {
    const pos = Math.round(((n - 1) * i) / 15);
    const [x, y] =
      input.line === 'ridge'
        ? [pos, 25]
        : input.line === 'meridian'
          ? [32, pos]
          : input.line === 'ascent'
            ? [pos, n - 1 - pos]
            : [pos, pos];
    const relative = (grid[y * n + x] - low) / (high - low);
    return scale[Math.round(relative * (scale.length - 1))];
  });
  return { pitches, starts, tempo: Math.round(60_000_000 / input.bpm), ticks: 4 * 4 * 480 };
}

export function enumerateOffsets(rows) {
  // Only integer offsets are needed for these millisecond timestamps. The two
  // outer differences bound the search; feasibility is tested by rebuilding
  // the entire send/receive/reply/return sequence on the local timeline.
  const radius =
    Math.max(...rows.flatMap((r) => [Math.abs(r.t2 - r.t1), Math.abs(r.t3 - r.t4)])) + 1;
  let surviving = Array.from({ length: 2 * radius + 1 }, (_, i) => i - radius);
  const candidates = [...surviving],
    individual = [],
    prefix = [],
    wire = [];
  const bounds = (values) => (values.length ? [values[0], values.at(-1)] : null);
  for (const r of rows) {
    const allowed = candidates.filter((offset) => {
      const received = r.t2 - offset,
        sent = r.t3 - offset;
      return r.t1 <= received && received <= sent && sent <= r.t4;
    });
    const set = new Set(allowed);
    surviving = surviving.filter((offset) => set.has(offset));
    individual.push(bounds(allowed));
    prefix.push(bounds(surviving));
    const offset = allowed[0];
    wire.push(offset === undefined ? null : r.t2 - offset - r.t1 + (r.t4 - (r.t3 - offset)));
  }
  const joint = bounds(surviving);
  return {
    individual,
    prefix,
    joint,
    wire,
    midpoint: joint ? (joint[0] + joint[1]) / 2 : null,
    radius,
  };
}
