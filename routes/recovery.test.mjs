import test from 'node:test';
import assert from 'node:assert/strict';
import { links, nodeIds } from './model.mjs';
import { reconnections, toggleForecast } from './recovery.mjs';

const size = nodeIds.length;
const closure = (mask) => links.filter((_, i) => mask & (1 << i)).map((edge) => edge.id);

// Independent oracle: compute all-pairs distances for each network configuration
// once. Then reopen every subset of the unavailable edges, including none.
function distances(mask) {
  const cells = new Float64Array(size * size).fill(Infinity);
  for (let i = 0; i < size; i++) cells[i * size + i] = 0;
  links.forEach((edge, index) => {
    if (mask & (1 << index)) return;
    const a = nodeIds.indexOf(edge.a),
      b = nodeIds.indexOf(edge.b);
    cells[a * size + b] = cells[b * size + a] = edge.cost;
  });
  for (let k = 0; k < size; k++)
    for (let i = 0; i < size; i++)
      for (let j = 0; j < size; j++) {
        const pos = i * size + j;
        cells[pos] = Math.min(cells[pos], cells[i * size + k] + cells[k * size + j]);
      }
  return cells;
}

test('minimum reopen count, fastest delay and every optimal repair set agree with all subsets across 50,176 cases', () => {
  const all = 1 << links.length,
    matrices = Array.from({ length: all }, (_, i) => distances(i));
  const edgeSets = Array.from({ length: all }, (_, i) => closure(i));
  for (let mask = 0; mask < all; mask++) {
    const closed = edgeSets[mask],
      subsets = [0];
    for (let sub = mask; sub; sub = (sub - 1) & mask) subsets.push(sub);
    for (const [i, from] of nodeIds.entries())
      for (const [j, to] of nodeIds.entries()) {
        let count = Infinity,
          delay = Infinity;
        const choices = [];
        for (const restored of subsets) {
          const c = edgeSets[restored].length,
            d = matrices[mask ^ restored][i * size + j];
          if (!Number.isFinite(d) || c > count || (c === count && d > delay)) continue;
          if (c < count || d < delay) {
            count = c;
            delay = d;
            choices.length = 0;
          }
          choices.push(edgeSets[restored].join(','));
        }
        const actual = reconnections({ from, to, closed });
        assert.equal(actual.minimum, count);
        assert.equal(actual.delay, delay);
        assert.deepEqual(actual.plans.map((plan) => plan.edges.join(',')).sort(), choices.sort());
        for (const plan of actual.plans)
          for (const path of plan.paths) {
            assert.equal(path[0], from);
            assert.equal(path.at(-1), to);
            assert.equal(new Set(path).size, path.length);
            const used = path
              .slice(1)
              .map((end, k) => links.find((edge) => edge.id === [path[k], end].sort().join('')));
            assert.equal(
              used.reduce((sum, edge) => sum + edge.cost, 0),
              delay,
            );
            assert.deepEqual(
              used
                .map((edge) => edge.id)
                .filter((id) => closed.includes(id))
                .sort(),
              plan.edges,
            );
          }
      }
  }
});

test('changing one link reports independent scenarios while leaving the original conditions untouched', () => {
  const cut = Object.freeze({ from: 'A', to: 'G', closed: Object.freeze(['EG', 'FG']) });
  const result = toggleForecast(cut);
  assert.equal(result.length, 10);
  assert.deepEqual(
    result.find((row) => row.id === 'EG'),
    { id: 'EG', reopening: true, cost: 10, count: 1 },
  );
  assert.deepEqual(
    result.find((row) => row.id === 'FG'),
    { id: 'FG', reopening: true, cost: 12, count: 1 },
  );
  assert.equal(result.find((row) => row.id === 'DE').cost, Infinity);
  assert.deepEqual(reconnections(cut), {
    minimum: 1,
    delay: 10,
    plans: [{ edges: ['EG'], paths: [['A', 'B', 'D', 'E', 'G']] }],
  });
});
