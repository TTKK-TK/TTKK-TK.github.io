import { specimen, conditions, links } from './model.mjs';
import { copy } from './copy.mjs';
import { mapSVG, overlay, cardSVG } from './card.mjs';

const get = (id) => document.getElementById(id);
const en = document.documentElement.lang === 'en',
  t = copy[en ? 'en' : 'zh'];
let state = conditions(location.search),
  current,
  previousSVG,
  previousJSON;
function sync(write) {
  current = specimen(state);
  const s = current;
  get('line').value = s.line;
  get('point').value = s.note;
  get('number').value = s.note + ' / 16';
  get('prev').disabled = s.note === 1;
  get('next').disabled = s.note === 16;
  const live = get('map').querySelector('[data-overlay]');
  if (live) live.innerHTML = overlay(s);
  else get('map').innerHTML = mapSVG(s, en);
  get('coordinates').textContent = '(' + s.col + ', ' + s.row + ')';
  get('height').textContent = s.height.toFixed(2) + ' / 100';
  get('water').textContent =
    s.route.length + ' ' + t.cells + ' · ' + t.outlet + ' (' + s.outlet.join(', ') + ')';
  get('ink').textContent = s.band + ' / ' + s.bandCount + ' ' + t.band;
  get('pitch').textContent = s.name + ' · ' + s.frequency.toFixed(2) + ' Hz';
  const targets = links(s, en);
  for (const [id, href] of Object.entries(targets)) get('to-' + id).href = href;
  const audio = get('audition');
  audio.pause();
  audio.src = '/atlas/audio/' + s.pitch + '.wav';
  get('listen').textContent = '♪ ' + t.listen + ' · ' + s.name;
  const query = new URLSearchParams({ line: s.line, note: s.note }).toString();
  if (write) history.replaceState(null, '', '?' + query);
  get('lang').href = (en ? '/atlas/' : '/atlas/en/') + '?' + query;
  const stem = 'TTKK-terrain-' + s.line + '-' + s.note + '-x' + s.col + '-y' + s.row;
  if (previousSVG) URL.revokeObjectURL(previousSVG);
  if (previousJSON) URL.revokeObjectURL(previousJSON);
  previousSVG = URL.createObjectURL(new Blob([cardSVG(s, en)], { type: 'image/svg+xml' }));
  previousJSON = URL.createObjectURL(
    new Blob([JSON.stringify(s, null, 2) + '\n'], { type: 'application/json' })
  );
  get('svg').href = previousSVG;
  get('svg').download = stem + '.svg';
  get('json').href = previousJSON;
  get('json').download = stem + '.json';
  get('status').textContent = '';
  get('address').hidden = true;
}
get('line').addEventListener('change', (e) => {
  state = { ...state, line: e.target.value };
  sync(true);
});
get('point').addEventListener('input', (e) => {
  state = { ...state, note: Number(e.target.value) };
  sync(true);
});
function shift(delta) {
  state = { ...state, note: Math.max(1, Math.min(16, state.note + delta)) };
  sync(true);
}
get('prev').addEventListener('click', () => shift(-1));
get('next').addEventListener('click', () => shift(1));
get('map').addEventListener('click', (event) => {
  const svg = get('map').querySelector('svg'),
    matrix = svg?.getScreenCTM();
  if (!matrix) return;
  const cursor = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  let closest = 0,
    minimum = Infinity;
  current.samples.forEach((p, i) => {
    const distance = (p.col - 1 - cursor.x) ** 2 + (p.row - 1 - cursor.y) ** 2;
    if (distance < minimum) {
      minimum = distance;
      closest = i;
    }
  });
  state = { ...state, note: closest + 1 };
  sync(true);
});
get('share').addEventListener('click', async () => {
  const url = new URL(document.querySelector('link[rel=canonical]').href);
  url.search = new URLSearchParams({ line: state.line, note: state.note });
  try {
    await navigator.clipboard.writeText(url.href);
    get('status').textContent = t.copied;
  } catch {
    get('status').textContent = t.fallback;
    get('address').hidden = false;
    get('address').value = url.href;
    get('address').select();
  }
});
get('listen').addEventListener('click', async () => {
  try {
    get('audition').currentTime = 0;
    await get('audition').play();
  } catch {
    get('audition').hidden = false;
    get('listen').hidden = true;
  }
});
get('controls').hidden = false;
get('share').hidden = false;
get('listen').hidden = false;
get('audition').hidden = true;
sync(false);
window.addEventListener('popstate', () => {
  state = conditions(location.search);
  sync(false);
});
