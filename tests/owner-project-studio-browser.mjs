import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ownerFixture,fixtureProject} from './fixtures/owner-studio.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright'),engine=process.env.STUDIO_ENGINE||'chromium';
const f=await ownerFixture();let browser;
try{
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const ctx=await browser.newContext({viewport:{width:1240,height:885}}),p=await ctx.newPage(),outgoing=[],errors=[];
  ctx.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==f.origin)outgoing.push(r.url());});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(f.origin+'/__studio/');await p.getByRole('link',{name:'添加自己的项目'}).click();
  await p.locator('#source').fill(fixtureProject.source);
  for(const lang of ['zh','en'])for(const field of ['title','desc'])await p.locator('#'+lang+'-'+field).fill(fixtureProject[lang][field]);
  await p.locator('#project-lang').selectOption('en');await p.waitForFunction(()=>!document.querySelector('#project-save').disabled);
  assert.equal(await p.locator('#project-title').innerText(),fixtureProject.en.title);
  assert.equal(await p.locator('#project-links a').count(),1);assert.equal(await p.locator('#project-image').getAttribute('alt'),'Typographic project cover');
  assert.deepEqual(await f.records(),[]);
  await p.locator('#project-save').click();await p.waitForFunction(()=>document.querySelector('#project-status').textContent.includes('已保存到本机'));
  const stored=(await f.records())[0];assert.equal(stored.cover,null);assert.equal(stored.verification,null);
  const id=await p.locator('#project-entry').inputValue(),show=await ctx.newPage();
  async function exportedCover(tag,src,alt){
    const url=new URL('/show/en/',f.origin);url.searchParams.set('pick',id);url.searchParams.set('step','1');
    await show.goto(url.href);await show.locator('#viewer [data-takeaway]').click();
    assert.equal(await show.locator('#current-title').innerText(),fixtureProject.en.title);
    assert.equal(await show.locator('#picture').getAttribute('src'),src);
    const [file]=await Promise.all([show.waitForEvent('download'),show.locator('#save-book').click()]);
    const dest=join(f.root,'book-'+tag+'.html');await file.saveAs(dest);const body=await readFile(dest,'utf8');
    assert.ok(body.includes('data:image/png;base64,'));assert.ok(body.includes(fixtureProject.en.title));assert.ok(body.includes(fixtureProject.source));
    const offline=await browser.newContext({javaScriptEnabled:false}),tab=await offline.newPage(),network=[];
    offline.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
    await tab.goto(pathToFileURL(dest).href);const cover=tab.locator('.folio-card img');
    assert.equal(await cover.getAttribute('alt'),alt);assert.ok(await cover.evaluate(img=>img.complete&&img.naturalWidth>0));assert.deepEqual(network,[]);await offline.close();
  }
  await exportedCover('default','/assets/owner-projects/project-cover.png','Typographic project cover');
  const other=await ctx.newPage();await other.goto(f.origin+'/__studio/projects/');await other.locator('#project-entry').selectOption(id);
  // The selected image is generated only in this temporary browser fixture.
  const photo=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=1400;c.height=700;const x=c.getContext('2d');x.fillStyle='#386c5d';x.fillRect(0,0,1400,700);x.fillStyle='#f2dc8e';x.fillRect(75,80,560,320);return c.toDataURL('image/png').split(',')[1];});
  await p.locator('#cover-file').setInputFiles({name:'isolated-cover.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')});
  await p.waitForFunction(()=>document.querySelector('#cover-status').textContent.includes('1200 × 600'));
  await p.locator('#demo').fill('https://demo.example.org/project');await p.locator('#verification').fill('https://example.org/proof');
  await p.locator('#zh-alt').fill('临时青绿色封面');await p.locator('#en-alt').fill('Teal and yellow test cover');await p.locator('#zh-tags').fill('JS，图像');await p.locator('#en-tags').fill('JS, Image');
  await p.locator('#zh-desc').fill('第一个窗口的封面与草稿。');await p.waitForFunction(()=>!document.querySelector('#project-save').disabled);
  await other.locator('#zh-desc').fill('先保存的第二个窗口。');await other.waitForFunction(()=>!document.querySelector('#project-save').disabled);
  await other.locator('#project-save').click();await other.waitForFunction(()=>document.querySelector('#project-status').textContent.includes('已保存到本机'));
  await p.locator('#project-save').click();await p.locator('#project-conflict').waitFor();assert.equal(await p.locator('#zh-desc').inputValue(),'第一个窗口的封面与草稿。');
  assert.match(await p.locator('#disk-project').innerText(),/第二个窗口/);assert.equal((await f.records())[0].cover,null);
  await p.locator('#resolve-project').click();await p.waitForFunction(()=>!document.querySelector('#project-save').disabled);
  await p.locator('#project-save').click();await p.waitForFunction(()=>document.querySelector('#project-status').textContent.includes('已保存到本机'));
  const uploaded=(await f.records())[0];assert.match(uploaded.cover,/\/[a-f0-9]{64}\.png$/);assert.deepEqual(uploaded.en.tags,['JS','Image']);
  const image=await ctx.request.get(f.origin+uploaded.cover);assert.equal(image.status(),200);const bits=await image.body();assert.equal(bits.readUInt32BE(16),1200);assert.equal(bits.readUInt32BE(20),600);
  await exportedCover('upload',uploaded.cover,'Teal and yellow test cover');
  for(const path of ['/work/','/en/work/','/find/','/find/en/','/show/','/show/en/']){
    const page=await ctx.request.get(f.origin+path);assert.equal(page.status(),200);const html=await page.text();
    assert.ok(html.includes(path.includes('/en/')?fixtureProject.en.title:fixtureProject.zh.title));assert.ok(html.includes('https://demo.example.org/project'),path);
  }
  await p.setViewportSize({width:320,height:680});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.STUDIO_AXE_FILE){
    await p.addScriptTag({path:process.env.STUDIO_AXE_FILE});
    const issues=await p.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));
    assert.deepEqual(issues,[]);
  }
  if(process.env.STUDIO_SCREENSHOTS){await mkdir(process.env.STUDIO_SCREENSHOTS,{recursive:true});await p.screenshot({path:join(process.env.STUDIO_SCREENSHOTS,'owner-project-mobile.png'),fullPage:true});}
  await p.locator('#remove-cover').click();await p.waitForFunction(()=>!document.querySelector('#project-save').disabled);
  assert.ok((await p.locator('#project-image').getAttribute('src')).endsWith('project-cover.png'));
  assert.equal((await f.records())[0].cover,uploaded.cover,'unsaved selection remains a preview');
  assert.deepEqual(outgoing,[]);assert.deepEqual(errors,[]);
  console.log(engine+' verified optional fields, same launcher, fallback/real PNG, both script-free exported booklets, six updated pages, keyboard/mobile and conflict-preserving saves in a temporary checkout.');
}finally{await browser?.close();await f.close();}
