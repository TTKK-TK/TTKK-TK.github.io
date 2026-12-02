import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {serveSite} from '../tools/serve.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.CLOCKS_ENGINE||'chromium',shots=process.env.CLOCKS_SCREENSHOTS;
const server=createServer(serveSite);await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;let browser;
async function fileFor(page,id){
  const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#'+id).click()]);assert.equal(await d.failure(),null);return readFile(await d.path(),'utf8');
}
function feasible(rows){
  const hits=[];for(let doubled=-1000;doubled<=1000;doubled++){
    if(rows.every(r=>2*r.t1<=2*r.t2-doubled&&2*r.t2-doubled<=2*r.t3-doubled&&2*r.t3-doubled<=2*r.t4))hits.push(doubled);
  }
  return hits;
}
try{
  if(shots)await mkdir(shots,{recursive:true});
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const context=await browser.newContext({viewport:{width:1280,height:910},...(engine==='chromium'?{permissions:['clipboard-read','clipboard-write']}:{})});
  const p=await context.newPage(),errors=[],requests=[];p.on('pageerror',e=>errors.push(e.message));context.on('request',r=>{if(/^https?:/i.test(r.url()))requests.push(r.url());});
  await p.goto(base+'/clocks/');await p.locator('#lab').waitFor();await p.evaluate(()=>document.fonts.ready);
  const val=id=>p.locator('#'+id).innerText();
  assert.equal(await val('joint'),'[+10, +30] ms');assert.match(await val('round-math'),/\[\+2, \+42\].*\+22 ms/);
  assert.deepEqual(await p.locator('.events strong').allInnerTexts(),['1000 ms','1042 ms','1047 ms','1045 ms']);assert.ok(await p.locator('#truth-summary').isHidden());
  if(shots)await p.screenshot({path:join(shots,'clocks-zh.png'),fullPage:true});
  const requestCount=requests.length;await context.setOffline(true);
  const first=JSON.parse(await fileFor(p,'json')),raw=await fileFor(p,'csv');
  const obs=raw.trim().split('\n').slice(1).map(line=>{const [id,t1,t2,t3,t4]=line.split(',').map(Number);return {id,t1,t2,t3,t4};});
  assert.deepEqual(obs,first.observations);const possibilities=feasible(obs);assert.deepEqual([possibilities[0],possibilities.at(-1)],[20,60]);
  await p.locator('#reveal').check();assert.match(await val('truth-summary'),/\+12 ms.*\+10 ms.*\+8 ms/);
  await p.locator('#offset').press('ArrowLeft');assert.equal(await val('out-offset'),'+11 ms');
  await p.locator('#count').selectOption('1');assert.equal(await val('joint'),'[+1, +41] ms');
  await p.locator('#mode').selectOption('sym');assert.ok(await p.locator('#reverse').isDisabled());
  assert.match(await val('truth-summary'),/中点误差 0 ms/);
  await p.locator('#mode').selectOption('zero');await p.locator('#work').press('Home');assert.ok(await p.locator('#forward').isDisabled());
  assert.deepEqual(await p.locator('.events strong').allInnerTexts(),['1000 ms','1011 ms','1011 ms','1000 ms']);
  assert.equal(await val('joint'),'[+11, +11] ms');assert.doesNotMatch(await p.locator('#timeline').innerHTML(),/NaN|Infinity/);
  await p.locator('#mode').selectOption('fault');assert.equal(await val('joint'),'无解 ∅');assert.match(await val('round-title'),/4/);
  await p.locator('#rounds button').first().press('Enter');assert.match(await val('round-title'),/1/);
  const bad=JSON.parse(await fileFor(p,'json'));assert.equal(bad.intersection.range,null);assert.deepEqual(feasible(bad.observations),[]);
  const csvFault=(await fileFor(p,'csv')).trim().split('\n').at(-1).split(',');assert.equal(csvFault.at(-1),'false');assert.equal(csvFault.at(-2),'');
  if(engine==='chromium'){await p.locator('#copy').click();await p.waitForFunction(()=>document.querySelector('#copy-status').textContent.includes('复制'));const shared=await p.evaluate(()=>navigator.clipboard.readText());assert.ok(shared.startsWith('https://ttkk-tk.github.io/clocks/?'));assert.ok(shared.includes('mode=fault'));assert.ok(p.url().startsWith(base));}
  assert.deepEqual(requests.slice(requestCount),[]);await context.setOffline(false);await p.locator('#lang').click();await p.locator('#lab').waitFor();
  assert.equal(await val('joint'),'No solution ∅');assert.equal(await p.locator('#offset').inputValue(),'11');
  await p.setViewportSize({width:320,height:700});await p.waitForFunction(()=>document.querySelector('#timeline').getAttribute('viewBox')==='0 0 355 191');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(shots)await p.screenshot({path:join(shots,'clocks-en-mobile.png'),fullPage:true});
  if(process.env.CLOCKS_AXE_FILE){await p.addScriptTag({path:process.env.CLOCKS_AXE_FILE});const issues=await p.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));assert.deepEqual(issues,[]);}
  const plain=await browser.newContext({javaScriptEnabled:false}),fallback=await plain.newPage();await fallback.goto(base+'/clocks/en/');assert.ok(await fallback.locator('noscript h2').isVisible());assert.match(await fallback.locator('noscript').innerText(),/1042 ms/);
  await plain.close();assert.deepEqual(errors,[]);console.log(engine+' verified four hand-derived readings, offline controls and downloads, half-ms enumeration from CSV/JSON, turnarounds, hidden truth, contradictions, sharing, keyboard and 320px.');
}finally{await browser?.close();server.close();}
