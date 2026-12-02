import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { render, build } from '../tools/build.mjs';
import { projects, categories } from '../data/projects.mjs';
import {loadOwnerProjects} from '../tools/owner-projects.mjs';
import {journalEntries} from '../tools/journal-index.mjs';

test('both personal homepages, galleries and download pages match their generators', async () =>
  await build(true));

test('gallery links resolve at both nesting depths and keep matching languages', () => {
  const origin = 'https://ttkk-tk.github.io';
  for (const [locale, path, home, other, download, checks] of [
    ['zh', '/work/', '/', '/en/work/', '/download/', '/checks/'],
    ['en', '/en/work/', '/en/', '/work/', '/download/en/', '/checks/en/'],
  ]) {
    const html = render(locale);
    const page = new URL(path, origin);
    const resolve = (href) => new URL(href, page).href;
    const links = [...html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"/g)].map(match => resolve(match[1]));
    for (const target of [home, other, download, checks, locale === 'en' ? '/tour/en/' : '/tour/'])
      assert.ok(links.includes(origin + target), path + ' missing ' + target);
    assert.ok(html.includes('<link rel="canonical" href="' + page.href + '">'));
    for (const [lang, alternate] of [['zh-CN', '/work/'], ['en', '/en/work/']])
      assert.ok(html.includes('hreflang="' + lang + '" href="' + origin + alternate + '"'));
    const assets = [...html.matchAll(/<(?:img|script)\b[^>]*\bsrc="([^"]+)"/g)]
      .map(match => resolve(match[1]));
    for (const asset of ['/site.mjs', '/mark.svg', '/assets/basin.jpg', '/assets/depth.jpg'])
      assert.ok(assets.includes(origin + asset), path + ' missing ' + asset);
  }
});
test('each project has a real screenshot, its own source and method, and both localized pages', async () => {
  assert.equal(new Set(projects.map((p) => p.repo)).size, projects.length);
  const zh = render('zh'),
    en = render('en');
  for (const p of projects) {
    assert.ok(categories[p.category]);
    const bytes = await readFile(new URL('../assets/' + p.image + '.jpg', import.meta.url));
    assert.equal(bytes.readUInt16BE(0), 0xffd8);
    assert.ok(bytes.length >= 6000);
    for (const [locale, html] of [
      ['zh', zh],
      ['en', en],
    ]) {
      assert.ok(html.includes(p[locale].title));
      assert.ok(html.includes(p[locale].alt));
      assert.ok(html.includes('https://ttkk-tk.github.io/' + p.repo + '/' + p.path + '"'));
      assert.match(p.revision,/^[a-f0-9]{40}$/);
      assert.ok(html.includes('https://github.com/TTKK-TK/' + p.repo + '/blob/'+p.revision+'/'+p.evidence));
      assert.ok(html.includes('class="case-link" href="'+journalEntries.find(note=>note.repo===p.repo)[locale][2]+'"'));
    }
  }
});
test('all demos and verification links are present before JavaScript runs', () => {
  for (const lang of ['zh', 'en']) {
    const html = render(lang);
    assert.equal((html.match(/<article class="project"/g) || []).length, projects.length+loadOwnerProjects().length);
    assert.equal((html.match(/<th scope="row"/g) || []).length, projects.length);
    assert.match(html, /<noscript>/);
    assert.doesNotMatch(html, /<script[^>]*src="https?:/);
    const categoryTotals = Object.keys(categories).map(
      (k) => projects.filter((p) => p.category === k).length
    );
    assert.equal(
      categoryTotals.reduce((sum, n) => sum + n, 0),
      projects.length
    );
  }
});
