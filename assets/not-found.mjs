import { projects } from '../data/projects.mjs';
import { lostPage, pageSuggestion, projectSuggestion } from './recovery.mjs';

const lost = lostPage(location.pathname);
const get = (id) => document.getElementById(id);
if (lost.en) {
  document.documentElement.lang = 'en';
  get('missing-title').firstChild.textContent = 'Page not found';
  get('missing-intro').textContent = 'Search for the page by name, or return to the homepage.';
  get('other-message').lang = 'zh-CN';
  get('other-message').textContent = '未找到这个页面，可以搜索作品或返回主页。';
  get('lookup-site').href = '/find/en/';
  get('lookup-site').textContent = 'Search the site';
  get('missing-home').href = '/en/';
  get('missing-home').textContent = 'Homepage';
  get('missing-brand').href = '/en/';
  get('missing-alternate').href = '/';
  get('missing-alternate').lang = 'zh-CN';
  get('missing-alternate').textContent = '中文首页';
  get('suggest-label').textContent = 'Did you mean ';
}
if (lost.term) get('lookup-site').search = new URLSearchParams({ q: lost.term });
function show(suggestion) {
  if (!suggestion) return;
  get('suggest-link').href = suggestion.path;
  get('suggest-link').textContent = suggestion.label;
  get('suggest').hidden = false;
}
const known = projectSuggestion(lost, projects);
if (known) show(known);
else if (lost.term) {
  try {
    const response = await fetch('/sitemap.xml');
    if (response.ok) {
      const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
      const groups = Array.from(xml.getElementsByTagNameNS('*', 'url'), (node) =>
        Object.fromEntries(
          Array.from(node.getElementsByTagNameNS('*', 'link'), (link) => [
            link.getAttribute('hreflang'),
            link.getAttribute('href'),
          ]),
        ),
      );
      show(pageSuggestion(lost, groups));
    }
  } catch {
    /* The search link also works if the sitemap cannot be read. */
  }
}
