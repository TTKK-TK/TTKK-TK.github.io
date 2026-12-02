import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {ownerFixture,fixtureProject} from './fixtures/owner-studio.mjs';
import {projects} from '../data/projects.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright'),engine=process.env.STUDIO_ENGINE||'chromium';
const f=await ownerFixture();let browser;
try{
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const ctx=await browser.newContext(),editor=await ctx.newPage(),visitor=await ctx.newPage();
  const outbound=[];ctx.on('request',r=>{if(/^https?:/i.test(r.url())&&!r.url().startsWith(f.origin+'/'))outbound.push(r.url());});
  await editor.goto(f.origin+'/__studio/projects/');
  await editor.locator('#source').fill(fixtureProject.source);
  for(const lang of ['zh','en'])for(const field of ['title','desc'])await editor.locator('#'+lang+'-'+field).fill(fixtureProject[lang][field]);
  const save=async()=>{
    await editor.waitForFunction(()=>!document.querySelector('#project-save').disabled);
    await editor.locator('#project-save').click();
    await editor.getByText(/已保存到本机，中英作品目录/).waitFor();
  };
  await save();const id=await editor.locator('#project-entry').inputValue();
  const anchor='#project-'+id,newRepo='https://github.com/New-Team/New-Example';
  const select=async ids=>{
    const post=async(op,data={})=>{const r=await fetch(f.origin+'/__studio/featured/'+op,{method:'POST',headers:f.headers,body:JSON.stringify(data)});assert.equal(r.status,200);return r.json();};
    await post('save',{ids,revision:(await post('state')).revision});
  };
  const urlOf=(lang,ids,step)=>{
    const url=new URL('/show/'+(lang==='en'?'en/':''),f.origin);
    url.searchParams.set('pick',ids.join(','));url.searchParams.set('step',String(step));return url.href;
  };
  const originals=Object.fromEntries(['zh','en'].map(lang=>[lang,urlOf(lang,['score',id,'routes'],2)]));
  async function reopen(featured,source){
    for(const lang of ['zh','en']){
      const prefix=lang==='en'?'/en/':'/',target=f.origin+(featured?prefix:prefix+'work/')+anchor;
      await visitor.goto('about:blank');await visitor.goto(f.origin+prefix+anchor);
      await visitor.waitForURL(target);const card=visitor.locator('[id="'+anchor.slice(1)+'"]');
      assert.equal(await card.locator('h3').innerText(),fixtureProject[lang].title);
      assert.ok((await card.locator('a').evaluateAll(as=>as.map(a=>a.href))).includes(source));
      await visitor.goto(f.origin+prefix+'work/'+anchor);await visitor.locator('[id="'+anchor.slice(1)+'"]').waitFor();
      await visitor.goto(originals[lang]);await visitor.locator('#viewer').waitFor();
      assert.equal(await visitor.locator('#current-title').innerText(),fixtureProject[lang].title);
      assert.equal(await visitor.locator('#demo').getAttribute('href'),source);
      await visitor.locator('[data-edit]').click();
      const order=await visitor.locator('#order [data-action=remove]').evaluateAll(rows=>rows.map(row=>row.dataset.item));
      assert.deepEqual(order,['score',id,'routes']);
      const simple=new URL(originals[lang]);simple.searchParams.set('pick',id);simple.searchParams.delete('step');
      await visitor.goto(simple.href);await visitor.locator('#editor').waitFor();
      assert.deepEqual(await visitor.locator('#order [data-action=remove]').evaluateAll(rows=>rows.map(row=>row.dataset.item)),[id]);
    }
  }
  await select([id,'FrameQuarry']);await reopen(true,fixtureProject.source);
  await select(['ToneWeft']);await reopen(false,fixtureProject.source);
  const noScript=await browser.newContext({javaScriptEnabled:false}),file=await noScript.newPage();
  for(const prefix of ['/','/en/']){
    await file.goto(f.origin+prefix+anchor);
    const link=file.locator('a[id="'+anchor.slice(1)+'"]');
    assert.equal(await link.getAttribute('href'),'work/'+anchor);
    await link.focus();await file.keyboard.press('Enter');await file.waitForURL(f.origin+prefix+'work/'+anchor);
    assert.equal(await file.locator('[id="'+anchor.slice(1)+'"] h3').count(),1);
  }
  await noScript.close();
  await editor.reload();await editor.locator('#project-entry').selectOption(id);
  await editor.locator('#source').fill(newRepo);await save();
  assert.equal(await editor.locator('#project-entry').inputValue(),id);
  assert.equal(await editor.locator('#source').inputValue(),newRepo);
  await reopen(false,newRepo);await select([id,'ToneWeft']);await reopen(true,newRepo);
  for(const lang of ['zh','en']){
    const prefix=lang==='en'?'/en/':'/';
    await visitor.goto(urlOf(lang,['score','owner-not-saved','routes'],2));
    await visitor.locator('#unavailable-project').waitFor();assert.ok(await visitor.locator('#viewer').isHidden());
    await visitor.locator('#other').click();await visitor.locator('#unavailable-project').waitFor();
    await visitor.goto(urlOf(lang,['owner-not-saved',id,'routes'],2));await visitor.locator('#viewer').waitFor();
    assert.equal(await visitor.locator('#current-title').innerText(),fixtureProject[lang].title);
    await visitor.goto(urlOf(lang,[id,id,'routes'],2));await visitor.locator('#viewer').waitFor();
    assert.equal(await visitor.locator('#current-title').innerText(),fixtureProject[lang].title);
    await visitor.goto(f.origin+prefix+'#project-owner-not-saved');assert.equal(new URL(visitor.url()).pathname,prefix);
    assert.equal(await visitor.locator('[id="project-owner-not-saved"]').count(),0);
    for(const p of projects){
      const hash='#project-'+p.repo;
      await visitor.goto(f.origin+prefix+hash);
      await visitor.waitForURL(f.origin+prefix+(p.repo==='ToneWeft'?'':'work/')+hash);
      assert.equal(await visitor.locator(hash+' h3').count(),1);
    }
    await visitor.goto(f.origin+prefix+'work/');
    await visitor.locator('#query').fill('unmatched-filter-input');
    await visitor.evaluate(hash=>{location.hash=hash;},anchor);
    await visitor.locator('[id="'+anchor.slice(1)+'"]').waitFor();
    assert.equal(await visitor.locator('#query').inputValue(),'');
  }
  await editor.reload();await editor.locator('#project-entry').selectOption('');
  await editor.locator('#source').fill(fixtureProject.source);
  for(const lang of ['zh','en'])for(const field of ['title','desc'])await editor.locator('#'+lang+'-'+field).fill('Collision test');
  await editor.waitForFunction(()=>!document.querySelector('#project-save').disabled);await editor.locator('#project-save').click();
  await editor.getByText(/永久链接已被现有作品使用/).waitFor();assert.ok(await editor.locator('#project-conflict').isHidden());
  assert.equal(await editor.locator('#project-entry').inputValue(),'');assert.equal((await f.records()).length,1);
  assert.deepEqual(outbound,[]);console.log(engine+' verified original shared links before removal and after repository transfer, two languages, all 16 built-in bookmark visits, stable editor selection and reserved ID conflicts.');
}finally{await browser?.close();await f.close();}
