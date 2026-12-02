const input = document.querySelector('#term');
const scopes = [...document.querySelectorAll('[data-scope]')];
const status = document.querySelector('[role="status"]');
const clear = document.querySelector('#clear');
const normalize = (text) => text.normalize('NFKC').toLowerCase().trim();
const passages = JSON.parse(document.querySelector('#passages').textContent);
const records = [...document.querySelectorAll('[data-result]')].map((node, index) => {
  const link = node.querySelector('a'),
    href = link.getAttribute('href');
  const parts = (passages[href] || []).map((part) => ({
    ...part,
    key: normalize(part.title + ' ' + part.text),
  }));
  const title = normalize(node.querySelector('strong').textContent);
  return {
    node,
    link,
    href,
    parts,
    title,
    index,
    words: normalize(node.dataset.keywords),
    group: node.dataset.result,
  };
});
const alternate = document.querySelector('nav [hreflang]');
const alternatePath = alternate.getAttribute('href');
let scope = 'all';

function excerpt(part, terms) {
  const snippet = document.createElement('span');
  snippet.className = 'excerpt';
  const heading = document.createElement('b');
  heading.textContent = part.title;
  snippet.append(heading);
  const content = part.text.normalize('NFKC');
  const escaped = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(escaped.join('|'), 'igu');
  const first = content.search(pattern);
  const start = Math.max(0, first - 32);
  const slice = content.slice(start, start + 140);
  if (start) snippet.append('…');
  let offset = 0;
  for (const match of slice.matchAll(pattern)) {
    snippet.append(slice.slice(offset, match.index));
    const hit = document.createElement('mark');
    hit.textContent = match[0];
    snippet.append(hit);
    offset = match.index + match[0].length;
  }
  snippet.append(slice.slice(offset));
  if (start + slice.length < content.length) snippet.append('…');
  return snippet;
}
function show(updateUrl) {
  const terms = normalize(input.value).split(/\s+/u).filter(Boolean);
  let count = 0;
  const ordered = [];
  for (const record of records) {
    const { node, link, href, title, parts, words, group } = record;
    link.querySelector('.excerpt')?.remove();
    link.setAttribute('href', href);
    const matchesScope = scope === 'all' || scope === group;
    const matched =
      matchesScope &&
      terms.every((term) => words.includes(term) || parts.some((part) => part.key.includes(term)));
    node.hidden = !matched;
    let score = 0;
    if (matched) {
      count++;
      if (terms.length) {
        const phrase = terms.join(' ');
        score =
          (title === phrase ? 100 : 0) +
          (title.startsWith(phrase) ? 30 : 0) +
          terms.filter((term) => title.includes(term)).length * 6;
        const ranked = parts
          .map((part) => ({ part, hits: terms.filter((term) => part.key.includes(term)).length }))
          .sort((a, b) => b.hits - a.hits);
        const best = ranked[0];
        if (best?.hits && !title.includes(phrase)) {
          link.setAttribute('href', href.split('#')[0] + '#' + best.part.id);
          link.append(excerpt(best.part, terms));
          score += best.hits * 2;
        }
        score += terms.filter((term) => words.includes(term)).length;
      }
    }
    ordered.push({ record, score });
  }
  const ranked = ordered
    .sort((a, b) => b.score - a.score || a.record.index - b.record.index)
    .map((item) => item.record.node);
  const results = document.querySelector('#results');
  for (let i = 0; i < ranked.length; i++) {
    if (results.children[i] !== ranked[i])
      results.insertBefore(ranked[i], results.children[i] || null);
  }
  for (const button of scopes)
    button.setAttribute('aria-pressed', String(button.dataset.scope === scope));
  clear.hidden = !terms.length && scope === 'all';
  document.querySelector('#nothing').hidden = count > 0;
  status.textContent = count + ' ' + status.dataset.unit;
  const params = new URLSearchParams();
  if (input.value.trim()) params.set('q', input.value.trim());
  if (scope !== 'all') params.set('type', scope);
  const suffix = params.size ? '?' + params.toString() : '';
  alternate.href = alternatePath + suffix;
  if (updateUrl) history.replaceState(null, '', location.pathname + suffix);
}
function load() {
  const params = new URLSearchParams(location.search);
  input.value = (params.get('q') || '').slice(0, input.maxLength);
  scope = scopes.some((b) => b.dataset.scope === params.get('type')) ? params.get('type') : 'all';
  show(false);
}
load();
document.querySelector('#lookup').hidden = false;
if (new URLSearchParams(location.search).has('focus')) input.focus({ preventScroll: true });
input.addEventListener('input', () => show(true));
document.querySelector('#lookup').addEventListener('submit', (event) => {
  event.preventDefault();
  show(true);
});
for (const button of scopes)
  button.addEventListener('click', () => {
    scope = button.dataset.scope;
    show(true);
  });
clear.addEventListener('click', () => {
  input.value = '';
  scope = 'all';
  show(true);
  input.focus();
});
window.addEventListener('popstate', load);
