const divider = document.querySelector('#divider'),
  stage = document.querySelector('.stage');
divider.hidden = false;
document.querySelector('.slide-hint').hidden = false;
divider.addEventListener('input', () => stage.style.setProperty('--split', divider.value + '%'));
const buttons = [...document.querySelectorAll('[data-filter]')],
  cards = [...document.querySelectorAll('.project')];
const query = document.querySelector('#query'),
  empty = document.querySelector('#empty'),
  match = document.querySelector('#match');
document.querySelector('.filters').hidden = false;
document.querySelector('.search').hidden = false;
let current = 'all';
const languageLink = document.querySelector('a.lang[hreflang]');
const alternate = languageLink?.getAttribute('href');
const share = document.getElementById('filter-share');
const feedback = document.getElementById('filter-feedback'),
  fallback = document.getElementById('filter-url');
const en = document.documentElement.lang === 'en';
const normalize = (s) => s.normalize('NFKC').toLocaleLowerCase().trim();
function parameters() {
  const params = new URLSearchParams();
  if (current !== 'all') params.set('category', current);
  if (query.value.trim()) params.set('q', query.value.trim());
  return params;
}
function currentProject() {
  try {
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    return el?.matches('.project') ? el : null;
  } catch {
    return null;
  }
}
function sync(method) {
  const params = parameters();
  const url = new URL(location.href);
  for (const key of ['category', 'q']) {
    if (params.has(key)) url.searchParams.set(key, params.get(key));
    else url.searchParams.delete(key);
  }
  if (currentProject()?.hidden) url.hash = '';
  if (method && url.href !== location.href) history[method](null, '', url);
  if (languageLink) {
    const other = new URL(alternate, location.href);
    other.search = params;
    const card = currentProject();
    other.hash = card && !card.hidden ? location.hash : params.size ? 'projects' : '';
    languageLink.href = other.href;
  }
  if (share) {
    share.hidden = !params.size;
    feedback.textContent = '';
    fallback.hidden = true;
  }
}
function show(method) {
  const terms = normalize(query.value).split(/\s+/).filter(Boolean);
  let count = 0;
  for (const card of cards) {
    const category = current === 'all' || card.dataset.category === current;
    const words = normalize(card.dataset.search);
    card.hidden = !(category && terms.every((t) => words.includes(t)));
    if (!card.hidden) count++;
  }
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.filter === current));
  empty.hidden = count !== 0;
  match.textContent = count + ' ' + match.dataset.unit;
  sync(method);
}
for (const b of buttons)
  b.addEventListener('click', () => {
    current = b.dataset.filter;
    show('pushState');
  });
query.addEventListener('input', () => show('replaceState'));
document.querySelector('#reset').addEventListener('click', () => {
  current = 'all';
  query.value = '';
  show('pushState');
  query.focus();
});
function revealProject(hash, rememberFilter = false) {
  let id;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return false;
  }
  const card = document.getElementById(id);
  if (!card?.matches('.project[hidden]')) return false;
  const target = new URL(location.href);
  target.searchParams.delete('category');
  target.searchParams.delete('q');
  target.hash = hash;
  history[rememberFilter ? 'pushState' : 'replaceState'](null, '', target);
  current = 'all';
  query.value = '';
  show();
  card.scrollIntoView();
  return true;
}
// Clear a restrictive filter only when it hides the specific bookmarked project.
for (const anchor of document.querySelectorAll('#verification a[href^="#project-"]')) {
  anchor.addEventListener('click', (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    if (revealProject(anchor.hash, true)) event.preventDefault();
  });
}
function readLocation() {
  const values = new URLSearchParams(location.search),
    category = values.get('category');
  current = buttons.some((b) => b.dataset.filter === category) ? category : 'all';
  query.value = (values.get('q') || '').slice(0, 160);
  show();
  revealProject(location.hash);
}
document.getElementById('copy-filter')?.addEventListener('click', async () => {
  const url = new URL(en ? '/en/work/' : '/work/', 'https://ttkk-tk.github.io');
  url.search = parameters();
  url.hash = 'projects';
  try {
    await navigator.clipboard.writeText(url.href);
    feedback.textContent = en ? 'Link copied.' : '链接已复制。';
  } catch {
    fallback.value = url.href;
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
    feedback.textContent = en ? 'Address selected for copying.' : '网址已选中，可以复制。';
  }
});
window.addEventListener('hashchange', () => {
  revealProject(location.hash);
  sync();
});
window.addEventListener('popstate', readLocation);
readLocation();
