import test from "node:test";
import assert from "node:assert/strict";
import {
  terrainHeight,
  terrainResolution,
} from "../assets/personal-terrain.mjs";
import {
  compose,
  defaults,
  eventAt,
  fromQuery,
  lines,
  ppq,
  queryFor,
  scales,
} from "./model.mjs";
import { midi, renderPCM, sampleRate, wav } from "./sound.mjs";

test("coordinates and pitches agree with the homepage heightfield on every transect", () => {
  const n = terrainResolution;
  const raw = Array.from({ length: n * n }, (_, i) =>
    terrainHeight(
      ((i % n) * 2) / (n - 1) - 1,
      (Math.floor(i / n) * 2) / (n - 1) - 1,
    ),
  );
  const lo = Math.min(...raw),
    hi = Math.max(...raw);
  for (const line of Object.keys(lines))
    for (const scale of Object.keys(scales)) {
      const s = compose({ ...defaults, line, scale });
      assert.equal(s.profile.length, 57);
      assert.equal(s.events.length, 16);
      const coords = new Set();
      for (const event of s.events) {
        const i = (event.row - 1) * n + event.col - 1;
        const normalized = ((raw[i] - lo) / (hi - lo)) * 100;
        assert.ok(Math.abs(normalized - event.height) < 1e-11);
        assert.equal(event.pitch, scales[scale][Math.round(normalized / 10)]);
        coords.add(i);
      }
      assert.equal(coords.size, 16);
    }
});
test("each four-beat bar preserves the authored rhythm and its source pitches", () => {
  const s = compose();
  assert.deepEqual(
    s.events.map((n) => n.pitch),
    [67, 72, 74, 72, 72, 69, 72, 76, 81, 84, 79, 74, 69, 67, 64, 62],
  );
  assert.deepEqual(
    [s.events[9].col, s.events[9].row, s.events[9].height.toFixed(2)],
    [35, 26, "95.87"],
  );
  for (const b of [1, 2, 3, 4])
    assert.equal(
      s.events.filter((n) => n.bar === b).reduce((sum, n) => sum + n.ticks, 0),
      4 * ppq,
    );
  assert.equal(s.duration, 10);
  assert.equal(eventAt(s, 10), 15);
  for (const n of s.events) assert.ok(n.gateTicks > 0 && n.gateTicks < n.ticks);
});
test("share links validate and preserve the complete instrument settings", () => {
  const custom = { line: "ascent", scale: "minor", bpm: 121, note: 15 };
  assert.deepEqual(fromQuery(queryFor(custom)), custom);
  assert.deepEqual(
    fromQuery("line=__proto__&scale=x&bpm=999&note=-1"),
    defaults,
  );
  assert.equal(fromQuery("bpm=60&note=16").note, 15);
  assert.throws(() => compose({ ...defaults, bpm: Infinity }));
  assert.throws(() => compose({ ...defaults, scale: "constructor" }));
});
test("bounded PCM and MIDI exports use the same underlying performance", () => {
  const s = compose({ ...defaults, line: "descent", bpm: 117, scale: "minor" });
  const pcm = renderPCM(s),
    partial = renderPCM(s, 4),
    bytes = wav(pcm),
    smf = midi(s);
  assert.equal(pcm.length, Math.round(s.duration * sampleRate));
  assert.ok(partial.length < pcm.length);
  let peak = 0;
  for (const sample of pcm) {
    assert.ok(Number.isFinite(sample));
    peak = Math.max(peak, Math.abs(sample));
  }
  assert.ok(peak > 0.2 && peak < 1);
  assert.ok(pcm[0] === 0 && pcm.at(-1) === 0);
  assert.equal(Buffer.from(bytes).readUInt32LE(40), 2 * pcm.length);
  assert.equal(Buffer.from(smf).toString("ascii", 0, 4), "MThd");
  assert.throws(() => renderPCM(s, 16));
});
