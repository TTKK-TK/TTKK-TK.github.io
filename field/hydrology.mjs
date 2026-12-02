import { terrainHeight, terrainResolution } from '../assets/personal-terrain.mjs';

// Flood the surface from the open perimeter. The heap's secondary key is the
// row-major cell index, so equal heights resolve identically on every run.
export function analyzeTerrain(input, width, height) {
  const count = width * height;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 ||
      count > 1_000_000 || input.length !== count) throw new RangeError('Invalid grid dimensions');
  const elevation = Float64Array.from(input);
  if (!elevation.every(Number.isFinite)) throw new RangeError('All elevations must be finite');
  const filled = new Float64Array(count), parent = new Int32Array(count).fill(-2);
  const heap = [], order = [];
  function first(a, b) { return filled[a] < filled[b] || (filled[a] === filled[b] && a < b); }
  function enqueue(i) {
    let at = heap.length;
    heap.push(i);
    while (at > 0) {
      const up = (at - 1) >> 1;
      if (!first(i, heap[up])) break;
      heap[at] = heap[up]; at = up;
    }
    heap[at] = i;
  }
  function dequeue() {
    const firstCell = heap[0], tail = heap.pop();
    if (heap.length) {
      let at = 0;
      while (at * 2 + 1 < heap.length) {
        let child = at * 2 + 1;
        if (child + 1 < heap.length && first(heap[child + 1], heap[child])) child++;
        if (!first(heap[child], tail)) break;
        heap[at] = heap[child]; at = child;
      }
      heap[at] = tail;
    }
    return firstCell;
  }
  function neighbors(i, visit) {
    const x = i % width, y = Math.floor(i / width);
    for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row++) {
      for (let col = Math.max(0, x - 1); col <= Math.min(width - 1, x + 1); col++) {
        if (row !== y || col !== x) visit(row * width + col, row !== y && col !== x);
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const col = i % width;
    if (i < width || i >= count - width || col === 0 || col === width - 1) {
      parent[i] = -1; filled[i] = elevation[i]; enqueue(i);
    }
  }
  while (heap.length) {
    const i = dequeue();
    order.push(i);
    neighbors(i, j => {
      if (parent[j] !== -2) return;
      parent[j] = i;
      filled[j] = Math.max(filled[i], elevation[j]);
      enqueue(j);
    });
  }
  const receiver = new Int32Array(count).fill(-1), outlet = new Int32Array(count);
  const catchment = new Uint32Array(count);
  for (const i of order) {
    if (parent[i] < 0) {
      outlet[i] = i;
    } else {
      let best = parent[i], slope = 0;
      neighbors(i, (j, diagonal) => {
        const candidate = (filled[i] - filled[j]) * (diagonal ? Math.SQRT1_2 : 1);
        // Visit cells in row-major order, preserving the first equally steep descent.
        if (candidate > slope) { slope = candidate; best = j; }
      });
      receiver[i] = best;
      outlet[i] = outlet[best];
    }
    catchment[outlet[i]]++;
  }
  return {width, height, elevation, filled, receiver, outlet, catchment};
}

export function createField() {
  const n = terrainResolution;
  const raw = Float64Array.from({length:n*n}, (_,i) =>
    terrainHeight(2*(i%n)/(n-1)-1, 2*Math.floor(i/n)/(n-1)-1));
  const min = Math.min(...raw), max = Math.max(...raw);
  return analyzeTerrain(raw.map(z => max === min ? 0 : 100*(z-min)/(max-min)), n, n);
}

export function followDrop(model, start) {
  if (!Number.isInteger(start) || start < 0 || start >= model.receiver.length) throw new RangeError('Invalid start');
  const cells = [start];
  let i = start, distance = 0;
  while (model.receiver[i] >= 0) {
    const j = model.receiver[i];
    distance += i % model.width !== j % model.width && Math.floor(i/model.width) !== Math.floor(j/model.width) ? Math.SQRT2 : 1;
    cells.push(j); i = j;
  }
  return {cells, outlet:i, catchment:model.catchment[i], distance,
    drop:model.elevation[start]-model.elevation[i]};
}
