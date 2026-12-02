import test from 'node:test';
import assert from 'node:assert/strict';
import { caseURL, readSharedCase } from './share.mjs';
import { defaults } from './cases.mjs';

test('all six share links round-trip defaults and changes in either language', () => {
  const changes = {
    water: { gate: 0 },
    routes: { from: 'G', to: 'C', closed: [] },
    audio: { profile: 'steady', buffer: 150, packet: 120 },
    print: { angle: 345, gap: 3, ink: 'clay' },
    score: { line: 'ascent', scale: 'minor', bpm: 144 },
    clocks: { mode: 'fault', count: 3, offset: -60, forward:0,reverse:80,work:24 },
  };
  for (const lang of ['zh', 'en'])
    for (const [id, options] of Object.entries(changes))
      for (const input of [options, defaults[id]]) {
        const link = caseURL(lang, id, input);
        assert.equal(link.origin, 'https://ttkk-tk.github.io');
        assert.equal(link.pathname, lang === 'en' ? '/bench/en/' : '/bench/');
        assert.deepEqual(readSharedCase(link.search), { id, input });
        assert.deepEqual(readSharedCase(link.search + '&status=pass&completed=6'), { id, input });
        if (input === defaults[id]) assert.equal(link.search, '?case=' + id);
      }
});
test('malformed or unsupported shared conditions restore no inputs', () => {
  for (const q of [
    '',
    '?case=other',
    '?case=score&bpm=10000',
    '?case=clocks&offset=x',
    '?case=routes&off=XX',
    '?case=audio&buffer=151',
  ])
    assert.equal(readSharedCase(q), null);
});
