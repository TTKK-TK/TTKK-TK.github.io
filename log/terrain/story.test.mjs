import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderTerrainStory } from '../../tools/terrain-story.mjs';

test('the published plots and accessible raw tables contain every original timing in both languages', async () => {
  const data = JSON.parse(
    await readFile(
      new URL('../../tools/terrain-perf/sample-windows.json', import.meta.url),
      'utf8',
    ),
  );
  for (const lang of ['zh', 'en']) {
    const html = renderTerrainStory(lang);
    assert.equal((html.match(/<i style="--x:/g) || []).length, 94);
    const tables = [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map((match) => match[1]);
    for (const [index, key] of ['warmed', 'first'].entries()) {
      const pairs = [
        ...tables[index].matchAll(
          /<tr><th scope="row">(\d+)<\/th><td>([\d.]+)<\/td><td>([\d.]+)<\/td><\/tr>/g,
        ),
      ];
      const raw = data.rawMs[key];
      assert.equal(pairs.length, raw[0].length);
      for (const [i, row] of pairs.entries())
        assert.deepEqual(row.slice(1).map(Number), [i + 1, raw[0][i], raw[1][i]]);
    }
    assert.ok(html.includes('244,608') && html.includes('13,931') && html.includes('9,056'));
    assert.ok(
      html.includes(lang === 'en' ? 'All 72 before/after pixel comparisons' : '72 对全部相同'),
    );
  }
});
