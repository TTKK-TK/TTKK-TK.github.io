const input = document.querySelector('#term');
const scopes = [...document.querySelectorAll('[data-scope]')];
const status = document.querySelector('[role="status"]');
const clear = document.querySelector('#clear');
const normalize = text => text.normalize('NFKC').toLowerCase().trim();
const records = [...document.querySelectorAll('[data-result]')].map(node => ({
  node, words:normalize(node.dataset.keywords), group:node.dataset.result,
}));
const alternate = document.querySelector('nav [hreflang]');
const alternatePath = alternate.getAttribute('href');
let scope = 'all';

function show(updateUrl) {
  const terms = normalize(input.value).split(/\s+/u).filter(Boolean);
  let count = 0;
  for (const {node, words, group} of records) {
    node.hidden = (scope !== 'all' && scope !== group) || !terms.every(term => words.includes(term));
    if (!node.hidden) count++;
  }
  for (const button of scopes) button.setAttribute('aria-pressed', String(button.dataset.scope === scope));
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
  scope = scopes.some(b => b.dataset.scope === params.get('type')) ? params.get('type') : 'all';
  show(false);
}
load();
document.querySelector('#lookup').hidden = false;
if (new URLSearchParams(location.search).has('focus')) input.focus({ preventScroll:true });
input.addEventListener('input', () => show(true));
document.querySelector('#lookup').addEventListener('submit', event => { event.preventDefault(); show(true); });
for (const button of scopes) button.addEventListener('click', () => { scope = button.dataset.scope; show(true); });
clear.addEventListener('click', () => { input.value = ''; scope = 'all'; show(true); input.focus(); });
window.addEventListener('popstate', load);
