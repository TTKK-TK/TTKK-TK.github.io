// Historical contour traversal from e23c46f259d7385f63b22c30158b40e7f269994a.
// Each timed call builds its own mesh, peak, layers and contours. Both builds use
// the same seeded height function, and neither reads or populates the display cache.
import {terrainHeight as heightAt} from '../../assets/personal-terrain.mjs';
export const baselineRevision='e23c46f259d7385f63b22c30158b40e7f269994a';
const RESOLUTION=57, LEVELS=38, BASE=-0.145;

const palette = [
  [0,     [33, 94, 70]],
  [0.16,  [44, 113, 73]],
  [0.35,  [73, 142, 75]],
  [0.55,  [113, 165, 75]],
  [0.76,  [170, 189, 83]],
  [1,     [216, 215, 115]],
];

function colorAt(fraction) {
  const hi = palette.findIndex(([t]) => t >= fraction);
  if (hi <= 0) return palette[hi === 0 ? 0 : palette.length - 1][1];
  const [start, a] = palette[hi - 1], [end, b] = palette[hi];
  return a.map((v, i) => v + (b[i] - v) * (fraction - start) / (end - start));
}

// Clip each triangle against one waterline. Adjacent triangles share edge IDs,
// so their intersections join exactly, including along the square cut boundary.
function contour(points, triangles, border, level) {
  const n = points.length, vertices = new Map(), next = new Map();
  function corner(i) {
    const key = -1 - i;
    if (!vertices.has(key)) vertices.set(key, points[i]);
    return key;
  }
  function crossing(i, j) {
    const key = Math.min(i, j) * n + Math.max(i, j);
    if (!vertices.has(key)) {
      const a = points[i], b = points[j], f = (level - a[2]) / (b[2] - a[2]);
      vertices.set(key, [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
    }
    return key;
  }
  for (const [i, j, k] of triangles) {
    const a = points[i][2] >= level, b = points[j][2] >= level, c = points[k][2] >= level;
    if (a === b && b === c) continue;
    let entry, exit;
    if (a !== b) { if (a) exit = crossing(i, j); else entry = crossing(i, j); }
    if (b !== c) { if (b) exit = crossing(j, k); else entry = crossing(j, k); }
    if (c !== a) { if (c) exit = crossing(k, i); else entry = crossing(k, i); }
    next.set(exit, entry);
  }
  for (const [i, j] of border) {
    const a = points[i][2] >= level, b = points[j][2] >= level;
    if (a || b) next.set(a ? corner(i) : crossing(i, j), b ? corner(j) : crossing(i, j));
  }
  const rings = [];
  while (next.size) {
    let key = next.keys().next().value;
    const ring = [];
    while (next.has(key)) {
      ring.push(vertices.get(key));
      const following = next.get(key);
      next.delete(key);
      key = following;
    }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}

export function buildBefore() {
  const n = RESOLUTION, points = [], triangles = [], border = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = 2 * i / (n - 1) - 1, y = 2 * j / (n - 1) - 1;
      points.push([x, y, heightAt(x, y)]);
      if (i === n - 1 || j === n - 1) continue;
      const a = j * n + i, b = a + 1, d = a + n, c = d + 1;
      if ((i + j) % 2) triangles.push([a, b, d], [b, c, d]);
      else triangles.push([a, b, c], [a, c, d]);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    border.push([i, i + 1], [i * n + n - 1, (i + 1) * n + n - 1],
      [n * n - 1 - i, n * n - 2 - i], [(i + 1) * n, i * n]);
  }
  const square = [[[-1, -1], [1, -1], [1, 1], [-1, 1]]];
  const layers = [
    {lo: BASE, hi: -0.095, rings: square, rgb: [39, 75, 63]},
    {lo: -0.095, hi: -0.080, rings: square, rgb: [77, 108, 83]},
    {lo: -0.080, hi: -0.027, rings: square, rgb: [44, 84, 65]},
    {lo: -0.027, hi: 0, rings: square, rgb: [82, 117, 75]},
  ];
  const peak = Math.max(...points.map(p => p[2]));
  const spacing = peak / (LEVELS + 0.45);
  for (let i = 0; i <= LEVELS; i++) {
    const lo = i * spacing, hi = lo + spacing;
    layers.push({lo, hi, rings: contour(points, triangles, border, lo), rgb: colorAt(i / LEVELS)});
  }
  return {layers, peak};
}
