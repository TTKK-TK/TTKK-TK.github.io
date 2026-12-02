import { cleanInput, defaults, ids } from './cases.mjs';

const origin = 'https://ttkk-tk.github.io';
const fields = {
  water: { gate: 'gate' },
  routes: { from: 'from', to: 'to', closed: 'off' },
  audio: { profile: 'profile', buffer: 'buffer', packet: 'packet' },
  print: { angle: 'angle', gap: 'gap', ink: 'ink' },
  score: { line: 'line', scale: 'scale', bpm: 'bpm' },
  clocks: { mode: 'mode', count: 'rounds', offset: 'offset', forward: 'forward', reverse: 'reverse', work: 'work' },
};

export function readSharedCase(query) {
  const params = new URLSearchParams(query),
    id = params.get('case');
  if (!ids.includes(id)) return null;
  const values = structuredClone(defaults[id]);
  for (const [key, name] of Object.entries(fields[id])) {
    if (!params.has(name)) continue;
    const raw = params.get(name);
    if (Array.isArray(values[key])) values[key] = raw ? raw.split(',') : [];
    else if (typeof values[key] === 'number') {
      if (!/^-?\d{1,4}$/.test(raw)) return null;
      values[key] = Number(raw);
    } else values[key] = raw;
  }
  try {
    return { id, input: cleanInput(id, values) };
  } catch {
    return null;
  }
}

export function caseURL(lang, id, input) {
  if (!ids.includes(id)) throw Error('Unknown benchmark');
  const values = cleanInput(id, input),
    url = new URL(lang === 'en' ? '/bench/en/' : '/bench/', origin);
  url.searchParams.set('case', id);
  for (const [key, name] of Object.entries(fields[id])) {
    if(id==='clocks'&&((values.mode==='zero'&&key==='forward')||(['zero','sym'].includes(values.mode)&&key==='reverse')))continue;
    const value = values[key],
      baseline = defaults[id][key];
    if (JSON.stringify(value) !== JSON.stringify(baseline))
      url.searchParams.set(name, Array.isArray(value) ? value.join(',') : String(value));
  }
  return url;
}
