import { ppq } from "./model.mjs";

export const sampleRate = 24000;
const tau = 2 * Math.PI;
const bytes = (s) => [...s].map((c) => c.charCodeAt(0));
const be32 = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

function variable(n) {
  const data = [n & 127];
  n >>>= 7;
  while (n) {
    data.unshift((n & 127) | 128);
    n >>>= 7;
  }
  return data;
}
export function midi(score) {
  const track = [];
  const event = (delta, ...values) => track.push(...variable(delta), ...values);
  const title = bytes("Ridge Score");
  event(0, 255, 3, title.length, ...title);
  event(
    0,
    255,
    81,
    3,
    (score.usPerBeat >>> 16) & 255,
    (score.usPerBeat >>> 8) & 255,
    score.usPerBeat & 255,
  );
  event(0, 255, 88, 4, 4, 2, 24, 8);
  event(0, 192, 12); // General MIDI marimba on channel 1.
  let last = 0;
  for (const n of score.events) {
    event(n.tick - last, 144, n.pitch, n.velocity);
    event(n.gateTicks, 128, n.pitch, 0);
    last = n.tick + n.gateTicks;
  }
  event(score.ticks - last, 255, 47, 0);
  return Uint8Array.from([
    ...bytes("MThd"),
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    ppq >> 8,
    ppq & 255,
    ...bytes("MTrk"),
    ...be32(track.length),
    ...track,
  ]);
}
function strike(buffer, event, start, secondsPerTick) {
  const hz = 440 * Math.pow(2, (event.pitch - 69) / 12);
  const gate = event.gateTicks * secondsPerTick;
  const end = Math.min(
    buffer.length,
    start + Math.ceil((gate + 0.17) * sampleRate),
  );
  const velocity = event.velocity / 127;
  for (let i = start; i < end; i++) {
    const t = (i - start) / sampleRate;
    const attack = Math.min(1, t / 0.0045);
    const release = t < gate ? 1 : Math.exp(-39 * (t - gate));
    const phase = tau * hz * t;
    const body = 0.81 * Math.sin(phase) * Math.exp(-2.1 * t);
    const wood = 0.21 * Math.sin(phase * 2) * Math.exp(-5.8 * t);
    const ring = 0.09 * Math.sin(phase * 3) * Math.exp(-9.1 * t);
    const knock = 0.064 * Math.sin(phase * 4.12) * Math.exp(-32 * t);
    buffer[i] +=
      0.77 * velocity * attack * release * (body + wood + ring + knock);
  }
}
export function renderPCM(score, only = null) {
  if (
    only !== null &&
    (!Number.isInteger(only) || only < 0 || only >= score.events.length)
  )
    throw RangeError("Unknown note");
  const unit = score.usPerBeat / (1e6 * ppq),
    one = only !== null;
  const duration = one
    ? score.events[only].gateTicks * unit + 0.24
    : score.duration;
  const data = new Float32Array(Math.round(duration * sampleRate));
  const events = one ? [score.events[only]] : score.events;
  for (const e of events)
    strike(data, e, one ? 0 : Math.round(e.tick * unit * sampleRate), unit);
  // Short early reflections, traversed backwards so taps never feed back.
  const tap1 = Math.round(0.061 * sampleRate),
    tap2 = Math.round(0.109 * sampleRate);
  for (let i = data.length - 1; i >= 0; i--) {
    const a = i >= tap1 ? 0.105 * data[i - tap1] : 0,
      b = i >= tap2 ? 0.054 * data[i - tap2] : 0;
    const tail = Math.min(1, (data.length - i - 1) / (sampleRate * 0.012));
    data[i] = (data[i] + a + b) * tail;
  }
  return data;
}
export function wav(pcm) {
  const data = new Uint8Array(44 + pcm.length * 2),
    view = new DataView(data.buffer);
  const literal = (offset, s) => data.set(bytes(s), offset);
  literal(0, "RIFF");
  view.setUint32(4, data.length - 8, true);
  literal(8, "WAVE");
  literal(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  literal(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const x = Math.min(1, Math.max(-1, pcm[i]));
    view.setInt16(44 + 2 * i, Math.round(x * (x < 0 ? 32768 : 32767)), true);
  }
  return data;
}
