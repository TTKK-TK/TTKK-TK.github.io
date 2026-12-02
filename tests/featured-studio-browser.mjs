import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {mkdir,readFile} from 'node:fs/promises';
import {ownerFixture,fixtureProject} from './fixtures/owner-studio.mjs';
import {checkPersonal} from '../tools/personal-browser.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.STUDIO_ENGINE||'chromium';
const f=await ownerFixture();
let browser;
try{
  const response=await f.post('save',{revision:f.config.revision,draft:{mode:'new',record:fixtureProject}});
  assert.equal(response.status,200);
  const {ids}=await response.json(),id=ids[fixtureProject.source];
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const context=await browser.newContext({viewport:{width:1160,height:840}});
  const page=await context.newPage(),other=await context.newPage(),outbound=[],errors=[];
  context.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==f.origin)outbound.push(r.url());});
  for(const tab of [page,other])tab.on('pageerror',e=>errors.push(e.message));
  await page.goto(f.origin+'/__studio/');await page.getByRole('link',{name:'首页精选',exact:true}).click();
  await other.goto(page.url());
  const cards=page.frameLocator('#preview').locator('.work-card');
  const previewTitle=(p,title)=>p.frameLocator('#preview').getByRole('heading',{name:title,exact:true}).waitFor();
  const defaults=['BasinSketch','ToneWeft','SlotMosaic'];
  await previewTitle(page,'BasinSketch');assert.deepEqual(await cards.locator('h3').allTextContents(),defaults);
  assert.equal(await page.locator('#add').isDisabled(),true);
  await page.locator('#remove-2').click();await page.locator('#candidate').selectOption(id);await page.locator('#add').click();
  await page.locator('#up-2').focus();await page.keyboard.press('Enter');await page.locator('#up-1').click();
  await page.locator('#language').selectOption('en');await previewTitle(page,fixtureProject.en.title);
  assert.deepEqual(await cards.locator('h3').allTextContents(),[fixtureProject.en.title,'BasinSketch','ToneWeft']);
  assert.equal(await cards.first().locator('.card-links a').count(),1);
  assert.equal(await cards.first().locator('img').evaluate(im=>im.decode().then(()=>im.naturalWidth>0)),true);
  assert.ok(!(await readFile(join(f.root,'index.html'),'utf8')).includes('<article class="work-card" id="project-'+id+'"'));
  await page.locator('#save').click();await page.getByText('已保存，中英文首页已更新。',{exact:true}).waitFor();
  const publicTab=await context.newPage();
  for(const [path,lang] of [['/','zh'],['/en/','en']]){
    await publicTab.goto(f.origin+path+'#projects');
    assert.deepEqual(await publicTab.locator('#projects .work-card h3').allTextContents(),[fixtureProject[lang].title,'BasinSketch','ToneWeft']);
  }
  await checkPersonal(publicTab,f.origin,{profile:{featured:[id,'BasinSketch','ToneWeft']},records:[fixtureProject]});
  await publicTab.goto(f.origin+'/en/#projects');
  await other.locator('#remove-0').click();await other.locator('#save').click();await other.locator('#conflict').waitFor();
  assert.ok((await other.locator('#disk').innerText()).includes(fixtureProject.zh.title));
  await other.locator('#rebase').click();assert.equal(await other.locator('#chosen li').count(),2);
  await other.locator('#remove-0').click();await other.locator('#save').click();await other.getByText('已保存，中英文首页已更新。',{exact:true}).waitFor();
  await publicTab.reload();assert.deepEqual(await publicTab.locator('#projects .work-card h3').allTextContents(),['SlotMosaic']);
  await page.locator('#restore').click();await page.locator('#save').click();await page.locator('#conflict').waitFor();
  await page.locator('#use-disk').click();assert.equal(await page.locator('#chosen li').count(),1);
  await page.setViewportSize({width:320,height:750});
  await page.locator('#remove-0').click();assert.ok(await page.locator('#save').isDisabled());
  await page.locator('#candidate').selectOption(id);await page.locator('#add').click();
  await previewTitle(page,fixtureProject.en.title);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(await cards.first().evaluate(el=>el.ownerDocument.documentElement.scrollWidth<=el.ownerDocument.defaultView.innerWidth));
  if(process.env.STUDIO_SCREENSHOT_DIR){
    await mkdir(process.env.STUDIO_SCREENSHOT_DIR,{recursive:true});
    await page.screenshot({path:join(process.env.STUDIO_SCREENSHOT_DIR,'featured-'+engine+'-mobile.png'),fullPage:true});
  }
  await page.locator('#restore').click();await page.locator('#save').click();await page.getByText('已保存，中英文首页已更新。',{exact:true}).waitFor();
  await publicTab.reload();assert.deepEqual(await publicTab.locator('#projects .work-card h3').allTextContents(),defaults);
  assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);await context.close();
  console.log(engine+' verified initial/default, keyboard reordering, real embedded art, one/three works, bilingual public homes, conflict choices, restoration and 320px layouts.');
}finally{await browser?.close();await f.close();}
