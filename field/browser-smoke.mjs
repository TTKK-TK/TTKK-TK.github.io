import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const screenshots=process.env.FIELD_SCREENSHOTS;
const server=spawn(process.execPath,['tools/serve.mjs'],{cwd:fileURLToPath(new URL('../',import.meta.url)),env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit'],windowsHide:true});
let browser;
try {
  if(screenshots)await mkdir(screenshots,{recursive:true});
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
  const base=String(line).match(/http:\/\/\S+/)[0];
  browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const page=await browser.newPage({viewport:{width:1280,height:920}}), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  const html=id=>page.locator('#'+id).innerText();
  await page.goto(base+'/field/');await page.locator('#lab').waitFor();
  assert.equal(await html('edge'),'北侧出口');assert.equal(await html('cells'),'33');assert.equal(await html('area'),'666');assert.equal(await html('drop'),'95.7');
  assert.ok((await page.locator('#profile-desc').textContent()).includes('100.0'));
  if(screenshots)await page.screenshot({path:join(screenshots,'field-zh.png'),fullPage:true});
  await page.locator('#replay').click();await page.waitForFunction(()=>document.querySelector('#traveler').getAttribute('visibility')==='visible');
  await page.waitForFunction(()=>document.querySelector('#traveler').getAttribute('visibility')==='hidden');
  await page.locator('[data-site=west]').click();assert.equal(await html('edge'),'西侧出口');assert.equal(await html('area'),'179');
  await page.locator('#catchment').uncheck();assert.equal(await page.locator('#basin').getAttribute('visibility'),'hidden');
  await page.locator('[data-site=south]').click();assert.equal(await html('edge'),'南侧出口');assert.equal(await html('area'),'398');
  await page.locator('#lang').click();await page.locator('#lab').waitFor();
  assert.equal(await html('edge'),'South outlet');assert.match(await html('coords'),/33, 41/);
  await page.locator('#map').press('ArrowLeft');assert.match(await html('coords'),/32, 41/);
  await page.reload();await page.locator('#lab').waitFor();assert.match(await html('coords'),/32, 41/);
  const rect=await page.locator('#map').boundingBox();
  await page.locator('#map').click({position:{x:rect.width-2,y:rect.height-2}});
  assert.equal(await html('cells'),'1');assert.equal(await html('edge'),'Southeast outlet');assert.ok(await page.locator('#replay').isDisabled());
  await page.locator('summary').click();await page.locator('#col').fill('33');await page.locator('#row').fill('26');
  await page.getByRole('button',{name:'Place drop',exact:true}).click();
  assert.equal(await html('cells'),'33');assert.equal(await page.locator('[data-site=peak]').getAttribute('aria-pressed'),'true');
  await page.locator('#row').fill('70');await page.getByRole('button',{name:'Place drop',exact:true}).click();assert.equal(await html('cells'),'33');
  assert.equal(await page.locator('#row').evaluate(el=>el.validity.valid),false);
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('#replay').disabled);
  await page.setViewportSize({width:320,height:650});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.FIELD_AXE_FILE) {
    await page.addScriptTag({path:process.env.FIELD_AXE_FILE});
    const failures=await page.evaluate(async()=>{
      const result=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
      return result.violations.map(v=>[v.id,v.nodes.map(node=>node.target)]);
    });
    assert.deepEqual(failures,[],'automated accessibility checks');
  }
  if(screenshots)await page.screenshot({path:join(screenshots,'field-en-mobile.png'),fullPage:true});
  const disabled=await browser.newContext({javaScriptEnabled:false}), plain=await disabled.newPage();
  await plain.goto(base+'/field/en/');
  const fallback=plain.locator('noscript .notice');
  assert.ok(await fallback.isVisible());assert.match(await fallback.textContent(),/interactive map needs JavaScript/);
  assert.ok(await plain.getByRole('heading',{name:'How the route is calculated'}).isVisible());
  assert.deepEqual(errors,[]);await disabled.close();
  console.log('Verified both languages, route geometry, catchment, animation, keyboard, clicks, deep links, form bounds, reduced motion, 320px and no-JavaScript fallback.');
} finally {await browser?.close();server.kill();}
