import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const shots=process.env.ROUTES_SCREENSHOTS;
const server=spawn(process.execPath,['tools/serve.mjs'],{cwd:fileURLToPath(new URL('../',import.meta.url)),env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit'],windowsHide:true});
let browser;
try{
  if(shots)await mkdir(shots,{recursive:true});
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
  const base=String(line).match(/http:\/\/\S+/)[0];
  browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const context=await browser.newContext({viewport:{width:1280,height:920},permissions:['clipboard-read','clipboard-write']});
  const p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).origin!==base)errors.push('unexpected '+r.url());});
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await p.goto(base+'/routes/');await p.locator('#lab').waitFor();
  const val=id=>p.locator('#'+id).innerText(), click=id=>p.locator('#'+id).click();
  assert.equal(await val('latency'),'10');assert.equal(await val('sum'),'3 + 2 + 2 + 3 = 10 ms');
  assert.equal(await p.locator('#lines .route').count(),4);
  if(shots)await p.screenshot({path:join(shots,'routes-zh.png'),fullPage:true});
  await p.locator('[data-weight=EG]').click();assert.equal(await val('latency'),'12');
  assert.equal(await p.locator('#toggle-EG').getAttribute('aria-pressed'),'false');
  await p.locator('#toggle-EG').press('Enter');assert.equal(await val('latency'),'10');
  await p.locator('[data-preset=tie]').click();assert.equal(await val('ties'),'2');
  await p.locator('#alternates button').nth(1).press('Enter');assert.equal(await val('route-text'),'A → B → E → G');assert.equal(await val('hops'),'3');
  assert.ok(await p.locator('#alternates button').nth(1).evaluate(el=>el===document.activeElement));
  await click('first');assert.equal(await val('step-count'),'0 / 7');assert.equal(await p.locator('#distances li.settled').count(),0);
  await click('next');assert.equal(await p.locator('#distances li.settled').count(),1);assert.match(await val('updates'),/0 \+ 3 = 3 ms/);
  await p.locator('#next').press('Enter');assert.match(await val('step-summary'),/B · 3 ms/);
  await click('prev');assert.match(await val('step-summary'),/A · 0 ms/);
  await p.locator('[data-preset=cut]').click();assert.equal(await val('latency'),'∞');assert.equal(await val('ties'),'0');
  assert.equal(await p.locator('#lines .down').count(),2);
  await click('copy');await p.waitForFunction(()=>document.querySelector('#copy-status').textContent.includes('复制'));
  assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),await p.locator('#share').getAttribute('href'));
  await click('lang');await p.locator('#lab').waitFor();assert.equal(await val('route-text'),'No route available');
  assert.match(p.url(),/off=EG%2CFG/);
  await p.locator('#from').selectOption('G');assert.equal(await val('latency'),'0');assert.equal(await val('hops'),'0');
  await p.locator('#to').selectOption('B');assert.equal(await val('ties'),'0');
  await p.reload();await p.locator('#lab').waitFor();assert.equal(await p.locator('#from').inputValue(),'G');assert.equal(await p.locator('#to').inputValue(),'B');
  await p.locator('[data-preset=tie]').click();
  for(const width of [390,320]){
    await p.setViewportSize({width,height:710});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.waitForFunction(()=>document.querySelector('#graph').getAttribute('viewBox')==='0 0 330 324');
  }
  if(shots)await p.screenshot({path:join(shots,'routes-en-mobile.png'),fullPage:true});
  if(process.env.ROUTES_AXE_FILE){
    await p.addScriptTag({path:process.env.ROUTES_AXE_FILE});
    const findings=await p.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));
    assert.deepEqual(findings,[]);
  }
  const plain=await browser.newContext({javaScriptEnabled:false}),fallback=await plain.newPage();
  await fallback.goto(base+'/routes/en/');assert.ok(await fallback.locator('noscript .notice').isVisible());
  assert.match(await fallback.locator('noscript .notice').innerText(),/10 milliseconds/);
  assert.deepEqual(errors,[]);await plain.close();
  console.log('Verified link switching, endpoints, four examples, equal alternatives, Dijkstra steps, clipboard, shared bilingual URL, mobile, keyboard, local-only requests and no-script fallback.');
}finally{await browser?.close();server.kill();}
