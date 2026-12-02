import { labs } from '../data/personal-pages.mjs';
import { journalEntries } from './journal-index.mjs';

const origin = 'https://ttkk-tk.github.io';
const paired = [
  ['/', '/en/'],
  ['/work/', '/en/work/'],
  ['/find/', '/find/en/'],
  ['/brief/', '/brief/en/'],
  ['/log/', '/log/en/'],
  ['/log/terrain/', '/log/terrain/en/'],
  ['/pocket/', '/pocket/en/'],
  ['/show/', '/show/en/'],
  ['/lab/', '/lab/en/'],
  ['/bench/', '/bench/en/'],
  ['/atlas/', '/atlas/en/'],
  ['/download/studio/', '/download/studio/en/'],
  ['/code/', '/code/en/'],
  ['/checks/', '/checks/en/'],
  ['/download/', '/download/en/'],
  ...labs.map(({ page }) => [page.zh[2], page.en[2]]),
  ['/notes/', '/notes/en/'],
  ['/tour/', '/tour/en/'],
  ['/tour/site/', '/tour/en/site/'],
  ...journalEntries.map((note) => [note.zh[2], note.en[2]]),
];

export function sitemap() {
  const entries = paired.flatMap((pair) => {
    const alternates = pair
      .map(
        (path, i) =>
          `    <xhtml:link rel="alternate" hreflang="${i ? 'en' : 'zh-CN'}" href="${origin}${path}"/>`
      )
      .join('\n');
    return pair.map((path) => `  <url>\n    <loc>${origin}${path}</loc>\n${alternates}\n  </url>`);
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`;
}
