import test from 'node:test';
import assert from 'node:assert/strict';
import { projects } from '../data/projects.mjs';
import { lostPage, pageSuggestion, projectSuggestion } from '../assets/recovery.mjs';

const pair = (cn, en) => ({
  'zh-CN': 'https://ttkk-tk.github.io' + cn,
  en: 'https://ttkk-tk.github.io' + en,
});
const examples = [
  pair('/notes/whistle/', '/notes/en/whistle/'),
  pair('/jitter/', '/jitter/en/'),
  pair('/work/', '/en/work/'),
];
test('recovery preserves locale, recognizes one typo and uses the most useful search term', () => {
  for (const [path, term, target] of [
    ['/en/notes/whistle/index.html', 'whistle', '/notes/en/whistle/'],
    ['/notes/en/whistl', 'whistl', '/notes/en/whistle/'],
    ['/notes/whistlle', 'whistlle', '/notes/whistle/'],
    ['/jitetr', 'jitetr', '/jitter/'],
    ['/work/en/index.html', 'work', '/en/work/'],
    ['/notes/entirely-new', 'entirely-new', undefined],
  ]) {
    const lost = lostPage(path);
    assert.equal(lost.term, term);
    assert.equal(pageSuggestion(lost, examples)?.path, target);
  }
  assert.equal(
    projectSuggestion(lostPage('/EN/projects/Tone_Weft/missing'), projects).path,
    '/ToneWeft/',
  );
  assert.equal(lostPage('/404.html').term, '');
  assert.equal(lostPage('/%2fsecret/index.html').term, '');
});
test('ambiguous near-matches and external sitemap destinations never become a suggestion', () => {
  const two = [
    pair('/notes/first/', '/notes/en/first/'),
    pair('/notes/frost/', '/notes/en/frost/'),
  ];
  assert.equal(pageSuggestion(lostPage('/notes/frst'), two), null);
  assert.equal(
    pageSuggestion(lostPage('/jiter/en/'), [
      { 'zh-CN': 'https://ttkk-tk.github.io/jitter/', en: 'https://example.com/jitter/' },
    ]),
    null,
  );
});
