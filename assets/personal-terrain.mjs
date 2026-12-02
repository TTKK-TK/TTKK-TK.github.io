// Orthographic relief built from the closed elevation contours of a seeded heightfield.
const RESOLUTION = 57;
const LEVELS = 38;
const FIRST_ANGLE = -0.66;
const PITCH = 0.55;
const STEP = Math.PI / 9;
const BASE = -0.145;
const TAU = Math.PI * 2;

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

function tint(rgb, factor) {
  return 'rgb(' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v * factor)))).join(' ') + ')';
}

function noise(x, y) {
  function lattice(i, j) {
    let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ 0x1e35a7bd;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  const i = Math.floor(x), j = Math.floor(y);
  const u = x - i, v = y - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const left = lattice(i, j) * (1 - b) + lattice(i, j + 1) * b;
  const right = lattice(i + 1, j) * (1 - b) + lattice(i + 1, j + 1) * b;
  return left * (1 - a) + right * a;
}

function heightAt(x, y) {
  const u = x + 0.20 * (noise(x * 2.2 + 3, y * 2.2) - 0.5);
  const v = y + 0.21 * (noise(x * 2.3 - 4, y * 2.3 + 8) - 0.5);
  function ridge(cx, cy, sx, sy, angle, height) {
    const dx = u - cx, dy = v - cy;
    const along = (dx * Math.cos(angle) + dy * Math.sin(angle)) / sx;
    const across = (dy * Math.cos(angle) - dx * Math.sin(angle)) / sy;
    return height * Math.exp(-along * along - Math.pow(Math.abs(across), 1.37));
  }
  const primary = ridge(0.17, -0.12, 0.82, 0.28, -0.72, 0.91);
  const shoulder = ridge(-0.54, -0.04, 0.62, 0.26, 0.56, 0.64);
  const spur = ridge(0.47, 0.16, 0.53, 0.22, 0.84, 0.53);
  const base = ridge(0.02, -0.06, 1.15, 0.77, -0.28, 0.23);
  const rough = 0.115 * (noise(3.5 * u, 3.5 * v) - 0.5)
    + 0.052 * (noise(7 * u + 4, 7 * v - 3) - 0.5);
  return Math.max(0.025, 0.065 + base + Math.max(primary, shoulder, spur)
    + 0.18 * Math.min(primary, shoulder + spur) + rough);
}

// A triangle crosses level z exactly when its minimum height is < z and its
// maximum is >= z. Find the last occupied level at each vertex once, then
// append triangles to just those layers in their original mesh order.
function indexTriangles(points, triangles, levels) {
  const bins = levels.map(() => []);
  const lastLevel = Int32Array.from(points, point => {
    const height = point[2];
    let lo = 0, hi = levels.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (levels[mid] <= height) lo = mid + 1;
      else hi = mid;
    }
    return lo - 1;
  });
  for (const triangle of triangles) {
    const [a, b, c] = triangle;
    const low = Math.min(lastLevel[a], lastLevel[b], lastLevel[c]);
    const high = Math.max(lastLevel[a], lastLevel[b], lastLevel[c]);
    for (let i = low + 1; i <= high; i++) bins[i].push(triangle);
  }
  return bins;
}

// Clip each crossing triangle against one waterline. Adjacent triangles share edge IDs,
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

let relief;
function makeRelief() {
  return relief ??= buildTerrainRelief();
}
export function buildTerrainRelief() {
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
  const levels = Array.from({length: LEVELS + 1}, (_, i) => i * spacing);
  const bins = indexTriangles(points, triangles, levels);
  for (let i = 0; i <= LEVELS; i++) {
    const lo = levels[i], hi = lo + spacing;
    layers.push({lo, hi, rings: contour(points, bins[i], border, lo), rgb: colorAt(i / LEVELS)});
  }
  return {layers, peak};
}

function draw(ctx, width, height, angle, model) {
  ctx.clearRect(0, 0, width, height);
  const ca = Math.cos(angle), sa = Math.sin(angle), sp = Math.sin(PITCH), cp = Math.cos(PITCH);
  const scale = Math.min(width / 3.04, height / 2.15);
  const ox = width / 2, oy = height / 2 + scale * 0.17;
  function project(x, y, z) {
    return [ox + (x * ca - y * sa) * scale, oy + ((x * sa + y * ca) * sp - z * cp) * scale];
  }

  // A translucent contact shadow gives depth while the canvas itself stays clear.
  ctx.save();
  const foot = project(0.06, 0.04, BASE - 0.12);
  ctx.translate(foot[0], foot[1]);
  ctx.scale(scale * 1.38, scale * 0.54);
  const shadow = ctx.createRadialGradient(0, 0, 0.14, 0, 0, 1);
  shadow.addColorStop(0, 'rgba(26,60,44,.18)');
  shadow.addColorStop(0.63, 'rgba(26,60,44,.10)');
  shadow.addColorStop(1, 'rgba(26,60,44,0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();

  for (const {lo, hi, rings, rgb} of model.layers) {
    const cap = new Path2D(), walls = Array.from({length: 9}, () => new Path2D());
    const drop = (hi - lo) * cp * scale;
    for (const ring of rings) {
      const end = ring[ring.length - 1];
      let [px, py] = project(end[0], end[1], hi);
      cap.moveTo(px, py);
      let last = end;
      for (const point of ring) {
        const [x, y] = project(point[0], point[1], hi);
        cap.lineTo(x, y);
        const dx = point[0] - last[0], dy = point[1] - last[1];
        // CCW exterior: the right-hand normal is (dy,-dx).
        if (dy * sa - dx * ca > 0) {
          const length = Math.hypot(dx, dy);
          const sideLight = (0.22 * dy + 0.98 * dx) / length;
          const bucket = Math.max(0, Math.min(8, Math.round(4 + 4 * sideLight)));
          const wall = walls[bucket];
          wall.moveTo(px, py); wall.lineTo(x, y);
          wall.lineTo(x, y + drop + 0.22); wall.lineTo(px, py + drop + 0.22);
          wall.closePath();
        }
        last = point; px = x; py = y;
      }
      cap.closePath();
    }
    for (let i = 0; i < walls.length; i++) {
      ctx.fillStyle = tint(rgb, 0.48 + i * 0.051);
      ctx.fill(walls[i]);
    }
    const light = ctx.createLinearGradient(ox - scale, 0, ox + scale, 0);
    light.addColorStop(0, tint(rgb, 1.055));
    light.addColorStop(1, tint(rgb, 0.91));
    ctx.fillStyle = light;
    ctx.fill(cap, 'evenodd');
    ctx.lineWidth = Math.min(0.68, scale * 0.0024);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(218,238,162,.26)';
    ctx.stroke(cap);
  }
}

const installed = new WeakMap();
export function mountTerrain(canvas) {
  if (installed.has(canvas)) return installed.get(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let worker = null, busy = false, pending = false;
  let angle = FIRST_ANGLE, frame = 0, motion = 0, drag = null;
  // Accumulate keyboard turns from the requested pose, even while the previous turn is animating.
  let targetAngle = FIRST_ANGLE;
  const orientation = canvas.closest('figure')?.querySelector('[data-terrain-orientation]');
  function describeOrientation() {
    if (!orientation) return;
    const degrees = Math.round((targetAngle - FIRST_ANGLE) * 180 / Math.PI);
    const signed = ((degrees + 180) % 360 + 360) % 360 - 180;
    const en = canvas.ownerDocument.documentElement.lang === 'en';
    let text;
    if (signed === 0) text = en ? 'Initial view, 0°.' : '初始视角，0°。';
    else if (signed === -180) text = en ? 'Opposite the initial view, 180°.' : '与初始视角相反，180°。';
    else {
      const direction = signed < 0 ? (en ? 'left' : '左') : (en ? 'right' : '右');
      text = en ? Math.abs(signed) + '° ' + direction + ' of the initial view.' :
        '比初始视角向' + direction + ' ' + Math.abs(signed) + '°。';
    }
    if (orientation.textContent !== text) orientation.textContent = text;
  }
  let cssWidth = 0, cssHeight = 0, ratio = 1;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const options = {signal: listeners.signal};
  if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0;
  if (!canvas.hasAttribute('role')) canvas.setAttribute('role', 'img');
  if (!canvas.hasAttribute('aria-label')) canvas.setAttribute('aria-label', '立体地形切片。拖动或用左右方向键旋转。');
  if (!canvas.style.touchAction) canvas.style.touchAction = 'pan-y';
  function markFrame(drawnAngle) {
    canvas.dataset.ready = 'true';
    canvas.dataset.angle = String(Math.round((drawnAngle - FIRST_ANGLE) * 180 / Math.PI * 100) / 100);
  }
  function useMainThread() {
    worker?.terminate();
    worker = null; busy = false; pending = false;
    requestDraw();
  }
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    try {
      worker = new Worker(new URL('./terrain-worker.mjs', import.meta.url), {type:'module'});
      worker.onerror = error => { error.preventDefault(); useMainThread(); };
      worker.onmessage = ({data}) => {
        if (data.fallback) { useMainThread(); return; }
        const {image, angle:drawnAngle} = data;
        busy = false;
        if (canvas.width === image.width && canvas.height === image.height) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, 0, 0);
          markFrame(drawnAngle);
        }
        image.close();
        if (pending) { pending = false; requestDraw(); }
      };
    } catch {
      worker = null;
    }
  }
  function render() {
    frame = 0;
    const rect = canvas.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, 1800 / Math.max(rect.width, rect.height));
    if (cssWidth !== rect.width || cssHeight !== rect.height || dpr !== ratio) {
      cssWidth = rect.width; cssHeight = rect.height; ratio = dpr;
      canvas.width = Math.max(1, Math.round(cssWidth * ratio));
      canvas.height = Math.max(1, Math.round(cssHeight * ratio));
    }
    if (worker) {
      // Keep only the most recent requested pose while the previous frame paints.
      if (busy) { pending = true; return; }
      busy = true;
      worker.postMessage({angle, width:cssWidth, height:cssHeight, pixelsX:canvas.width, pixelsY:canvas.height});
      return;
    }
    ctx.setTransform(canvas.width / cssWidth, 0, 0, canvas.height / cssHeight, 0, 0);
    draw(ctx, cssWidth, cssHeight, angle, makeRelief());
    markFrame(angle);
  }
  function requestDraw() {
    if (!listeners.signal.aborted && !frame) frame = requestAnimationFrame(render);
  }
  function stopMotion() { cancelAnimationFrame(motion); motion = 0; }
  function turn(target) {
    stopMotion();
    targetAngle=target;
    const from = angle, delta = (target - from) % TAU;
    const shortest = delta > Math.PI ? delta - TAU : delta < -Math.PI ? delta + TAU : delta;
    if (reduced.matches || Math.abs(shortest) < 0.001) {
      angle = target; requestDraw(); describeOrientation(); return;
    }
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / 240);
      angle = t >= 1 ? target : from + shortest * (1 - (1 - t) ** 3);
      if (t < 1) motion = requestAnimationFrame(step);
      else {motion = 0;describeOrientation();}
      requestDraw();
    }
    motion = requestAnimationFrame(step);
  }
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    stopMotion();
    targetAngle=angle;
    drag = {id: e.pointerId, x: e.clientX, angle};
    canvas.setPointerCapture(e.pointerId);
  }, options);
  canvas.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    angle = drag.angle + (e.clientX - drag.x) * 4.2 / Math.max(200, cssWidth);
    targetAngle=angle;
    requestDraw();
  }, options);
  function release(e) {
    if (drag && drag.id === e.pointerId) {drag = null;describeOrientation();}
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, release, options);
  canvas.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home') return;
    e.preventDefault();
    turn(e.key === 'Home' ? FIRST_ANGLE : targetAngle + (e.key === 'ArrowLeft' ? -STEP : STEP));
  }, options);
  const scope = canvas.closest('[data-terrain-scene]') || document;
  for (const button of scope.querySelectorAll('[data-terrain-reset]')) {
    button.addEventListener('click', () => turn(FIRST_ANGLE), options);
  }
  for (const button of scope.querySelectorAll('[data-terrain-rotate]')) {
    const dir = ['left', '-1'].includes(button.dataset.terrainRotate) ? -1 : 1;
    button.addEventListener('click', () => turn(targetAngle + dir * STEP), options);
  }
  const observer = new ResizeObserver(requestDraw);
  observer.observe(canvas);
  window.addEventListener('resize', requestDraw, options);
  requestDraw();
  const instance = {destroy() {
    listeners.abort(); observer.disconnect(); stopMotion(); cancelAnimationFrame(frame); worker?.terminate();
    installed.delete(canvas); delete canvas.dataset.ready;
  }};
  installed.set(canvas, instance);
  return instance;
}

function initialize() {
  for (const canvas of document.querySelectorAll('canvas[data-terrain]')) mountTerrain(canvas);
}

export { RESOLUTION as terrainResolution, heightAt as terrainHeight, makeRelief as terrainRelief, draw as drawTerrain };
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, {once: true});
  else initialize();
}
