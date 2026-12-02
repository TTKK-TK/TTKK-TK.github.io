import test from 'node:test';
import assert from 'node:assert/strict';
import { conditions, initial, links, specimen, bands } from './model.mjs';
import { cardSVG } from './card.mjs';
import { createField } from '../field/hydrology.mjs';
import { heightAtCell, lines } from '../score/model.mjs';

test('all 64 sampled positions agree across ground, drainage, print band and score', () => {
  const grid = createField(),
    selected = bands();
  for (const line of Object.keys(lines))
    for (let note = 1; note <= 16; note++) {
      const s = specimen({ line, note }),
        index = (s.row - 1) * grid.width + s.col - 1;
      assert.ok(Math.abs(s.height - grid.elevation[index]) < 1e-10);
      assert.equal(s.height, heightAtCell(s.col, s.row));
      assert.deepEqual(s.route[0], [s.col, s.row]);
      assert.deepEqual(s.outlet, [
        (grid.outlet[index] % grid.width) + 1,
        Math.floor(grid.outlet[index] / grid.width) + 1,
      ]);
      const lower = selected.filter((layer) => layer.lo <= s.raw).length;
      assert.equal(s.band, lower);
      const expected = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84][Math.round(s.height / 10)];
      assert.equal(s.pitch, expected);
      for (const en of [false, true]) {
        const urls = links(s, en);
        assert.match(urls.water, new RegExp('x=' + s.col + '&y=' + s.row + '$'));
        assert.match(urls.music, new RegExp('note=' + note + '$'));
      }
    }
});
test('a fixed sample differs from its neighbour on the summit', () => {
  const s = specimen(initial);
  assert.deepEqual(
    [s.col, s.row, s.name, s.route.length, s.outlet, s.catchment, s.band],
    [35, 26, 'C6', 32, [46, 57], 398, 13]
  );
  const grid = createField(),
    out = grid.outlet[(26 - 1) * 57 + 33 - 1];
  assert.deepEqual([(out % 57) + 1, Math.floor(out / 57) + 1], [11, 1]);
  assert.equal(cardSVG(s, true), cardSVG(specimen(conditions('?note=10&line=ridge')), true));
  assert.deepEqual(conditions('?line=unknown&note=500'), initial);
});
