import { readFileSync } from 'node:fs';

const topics = {
  BasinSketch: 'saddle',
  ToneWeft: 'whistle',
  SlotMosaic: 'room',
  FrameQuarry: 'beats',
  BranchGlass: 'reflog',
  TraceTrellis: 'self-time',
  FolioDelta: 'figures',
  QueueWeave: 'shift',
};
function listing(slug, english) {
  const url = '/notes/' + (english ? 'en/' : '') + slug + '/';
  const html = readFileSync(new URL('..' + url + 'index.html', import.meta.url), 'utf8');
  const title = /<title>([^<]+?) · TTKK-TK<\/title>/.exec(html)?.[1];
  const description = /<meta\b[^>]*name="description"[^>]*content="([^"]+)"/.exec(html)?.[1];
  if (!title || !description) throw Error('Missing article metadata at ' + url);
  const decode = (text) =>
    text
      .replaceAll('&quot;', '"')
      .replaceAll('&#39;', "'")
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&amp;', '&');
  return [decode(title), decode(description), url];
}
export const journalEntries = Object.entries(topics).map(([repo, slug]) => ({
  repo,
  zh: listing(slug, false),
  en: listing(slug, true),
}));
