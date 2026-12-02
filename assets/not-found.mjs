import {projects} from '../data/projects.mjs';

// Link only to published project entries; visitors may opt into the suggestion.
const parts = location.pathname.split('/').filter(Boolean);
const candidate = parts.find(part => !['en','work','projects'].includes(part.toLowerCase()));
if (candidate) {
  let word = '';
  try { word = decodeURIComponent(candidate).slice(0, 100).normalize('NFKC'); } catch {}
  const simplified = text => text.toLowerCase().replace(/[\s_-]/gu, '');
  const found = projects.find(item => simplified(item.repo) === simplified(word));
  if (found) {
    const link = document.querySelector('#suggest-link');
    link.href = '/' + found.repo + '/' + found.path;
    link.textContent = found.repo;
    document.querySelector('#suggest').hidden = false;
  }
  if (word) document.querySelector('#lookup-site').search = new URLSearchParams({q:word});
}
