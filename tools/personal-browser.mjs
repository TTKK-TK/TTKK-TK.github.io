import assert from 'node:assert/strict';
import { projects } from '../data/projects.mjs';
import { loadOwnerProjects, ownerProjectViews } from './owner-projects.mjs';
import { loadProfile } from './profile.mjs';
import { featuredCatalog,resolveFeatured } from './personal.mjs';

const live = 'https://ttkk-tk.github.io';
const owner = 'https://github.com/TTKK-TK';

async function checkHome(page, base, path, language, ids, records) {
  const home = new URL(path, base).href;
  await page.goto(home);
  assert.equal(await page.locator('html').getAttribute('lang'), language);
  assert.match(await page.locator('h1').innerText(), /TTKK-TK/);
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), live + path);
  const icon = await page.locator('link[rel="icon"]').evaluate(link => link.href);
  assert.equal(new URL(icon).origin, new URL(home).origin);
  const response = await page.request.get(icon);
  assert.equal(response.status(), 200);
  assert.match(response.headers()['content-type'], /image\/svg\+xml/i);
  const hrefs = await page.locator('a[href]').evaluateAll(links => links.map(link => link.href));
  const localeSuffix = language === 'en' ? 'en/' : '';
  for (const localPath of [path + 'work/', '/tour/' + localeSuffix, '/checks/' + localeSuffix, '/download/studio/' + localeSuffix])
    assert.ok(hrefs.includes(new URL(localPath, base).href), home + ' missing ' + localPath);
  assert.ok(hrefs.includes(owner));
  assert.deepEqual(await page.locator('#projects .work-card').evaluateAll(cards=>cards.map(card=>card.id)),ids.map(id=>'project-'+id));
  const custom=new Map(ownerProjectViews(language==='en'?'en':'zh',records).map(p=>[p.id,p]));
  for (const repo of ids) {
    const card = page.locator('[id="project-'+repo+'"]');
    const image = card.locator('img');
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(image => image.decode());
    assert.ok((await image.getAttribute('alt')).trim(), repo + ' lacks image description');
    const model = projects.find(project => project.repo === repo);
    const links = await card.locator('a').evaluateAll(items => items.map(link => link.href));
    if(model){
      assert.ok(links.includes(live + '/' + repo + '/' + model.path), repo + ' demo link');
      assert.ok(links.includes(owner + '/' + repo + '/blob/' + model.revision + '/' + model.evidence), repo + ' source link');
    }else{
      const p=custom.get(repo);
      assert.equal(await card.locator('h3').innerText(),p.title);
      assert.deepEqual(new Set(links),new Set([p.url,p.source,p.verification].filter(Boolean)));
    }
  }
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 840 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), home + ' overflows at ' + width);
  }
}

async function checkTerrain(page) {
  const canvas = page.locator('canvas[data-terrain][data-ready="true"]');
  await canvas.waitFor({ state: 'visible' });
  const original = await canvas.getAttribute('data-angle');
  await canvas.focus();
  for(let i=0;i<3;i++)await page.keyboard.press('ArrowRight');
  await page.waitForFunction(()=>document.querySelector('[data-terrain]').dataset.angle==='60');
  assert.match(await page.locator('[data-terrain-orientation]').textContent(),/60°/);
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(()=>document.querySelector('[data-terrain]').dataset.angle==='40');
  assert.match(await page.locator('[data-terrain-orientation]').textContent(),/40°/);
  await page.keyboard.press('Home');
  await page.waitForFunction(angle => document.querySelector('[data-terrain]').dataset.angle === angle, original);
  await page.locator('[data-terrain-rotate]').click();
  await page.waitForFunction(angle => document.querySelector('[data-terrain]').dataset.angle !== angle, original);
  await page.locator('[data-terrain-reset]').click();
  await page.waitForFunction(angle => document.querySelector('[data-terrain]').dataset.angle === angle, original);
  assert.match(await page.locator('[data-terrain-orientation]').textContent(),/0°/);
}

export async function checkPersonal(page, base,{profile=loadProfile(),records=loadOwnerProjects()}={}) {
  const {ids}=resolveFeatured(profile.featured,featuredCatalog(records));
  await checkHome(page, base, '/', 'zh-CN',ids,records);
  await checkTerrain(page);
  await page.locator('header a[hreflang="en"]').click();
  await page.waitForURL(new URL('/en/', base).href);
  await checkHome(page, base, '/en/', 'en',ids,records);
  await checkTerrain(page);

  // Old project bookmarks either land on a featured card or on the full directory.
  for (const languagePath of ['/', '/en/']) {
    const inGallery=projects.find(p=>!ids.includes(p.repo)).repo;
    for (const [name, expectedPath] of [[ids[0],languagePath],[inGallery,languagePath+'work/']]) {
      const hash = '#project-' + name;
      await page.goto(new URL(languagePath + hash, base).href, { waitUntil: 'commit' });
      await page.waitForURL(new URL(expectedPath + hash, base).href);
      assert.ok(await page.locator('[id="'+hash.slice(1)+'"]').isVisible());
    }
    for (const hash of ['#projects', '#verification']) {
      await page.goto(new URL(languagePath + hash, base).href);
      assert.ok(await page.locator(hash).isVisible());
    }
  }
  await page.setViewportSize({ width: 1440, height: 940 });
}

export async function checkPersonalWithoutScript(page, base) {
  await page.goto(new URL('/en/', base).href);
  assert.ok(await page.locator('.terrain-fallback').isVisible());
  assert.equal(await page.locator('.terrain-fallback').evaluate(image => image.naturalWidth > 0), true);
  assert.equal(await page.locator('canvas[data-terrain]').isVisible(), false);
  assert.equal(await page.locator('[data-terrain-rotate]').isVisible(), false);
  assert.ok(await page.locator('[data-terrain-orientation]').isHidden());
  assert.ok(await page.locator('#terrain-help').isHidden());
  await page.keyboard.press('Tab');
  const target = await page.locator(':focus').getAttribute('href');
  assert.match(target, /^#[\w-]+$/);
  await page.keyboard.press('Enter');
  assert.equal(new URL(page.url()).hash, target);
  assert.ok(await page.locator(target).isVisible());
}
