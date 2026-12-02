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
async function roundTrip(p,base,locale,query){
  const suffix=locale==='en'?'en/':'';
  await p.goto(base+'/clocks/'+suffix+'?'+query);await p.locator('#lab').waitFor();
  const original=JSON.parse(await fileFor(p,'json')),cfg=original.settings;
  const target=await p.locator('#recheck').evaluate(a=>a.href);
  assert.equal(new URL(target).origin,base);assert.equal(new URL(target).pathname,'/bench/'+suffix);
  await p.locator('#recheck').click();await p.waitForFunction(()=>!document.querySelector('#one').disabled);
  for(const k of ['mode','count','offset','forward','reverse','work'])assert.equal(await p.locator('#input-'+k).inputValue(),String(cfg[k]));
  assert.equal(await p.locator('#input-forward').isDisabled(),cfg.mode==='zero');
  assert.equal(await p.locator('#input-reverse').isDisabled(),['zero','sym'].includes(cfg.mode));
  await p.locator('#one').click();await p.waitForFunction(()=>!document.querySelector('#one').disabled);
  const record=JSON.parse(await fileFor(p,'download')),report=record.cases[0];
  assert.equal(record.completed,1);assert.equal(report.status,'pass');
  assert.deepEqual(report.evidence.observations,original.observations.map(({t1,t2,t3,t4})=>({t1,t2,t3,t4})));
  const candidates=feasible(original.observations);
  assert.deepEqual(report.comparisons.find(row=>row.key==='clockJoint').expected,candidates.length?[candidates[0]/2,candidates.at(-1)/2]:null);
  const back=new URL(await p.locator('#original').getAttribute('href'));
  assert.equal(back.origin,base);assert.deepEqual(Object.fromEntries(back.searchParams),{mode:cfg.mode,f:String(cfg.forward),r:String(cfg.reverse),p:String(cfg.work),n:String(cfg.count),z:String(cfg.offset)});
  await p.locator('#original').click();await p.locator('#lab').waitFor();
  assert.deepEqual(JSON.parse(await fileFor(p,'json')).observations,original.observations);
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
  for(const lang of ['zh','en']){
    const path=lang==='en'?'en/':'';
    await fallback.goto(base+'/clocks/'+path);
    assert.equal(await fallback.locator('#recheck').evaluate(a=>a.href),base+'/bench/'+path+'?case=clocks');
    assert.equal(await fallback.locator('.experiment-links a').last().evaluate(a=>a.href),base+'/lab/'+path);
    for(const q of ['mode=asym&f=0&r=80&p=24&n=4&z=-60','mode=sym&f=73&p=19&n=3&z=11','mode=zero&p=0&n=1&z=60','mode=fault&f=80&r=0&p=24&n=4&z=-60'])await roundTrip(p,base,lang,q);
  }
  await p.goto(base+'/bench/en/?case=clocks');await p.waitForFunction(()=>!document.querySelector('#one').disabled);
  await p.locator('#input-forward').press('End');await p.locator('#input-reverse').press('Home');await p.locator('#input-work').press('End');
  await p.locator('#input-mode').selectOption('sym');assert.equal(await p.locator('#input-reverse').inputValue(),'80');
  await p.locator('#input-mode').selectOption('zero');assert.equal(await p.locator('#input-forward').inputValue(),'0');
  await p.locator('#input-mode').selectOption('asym');assert.deepEqual(await Promise.all(['forward','reverse','work'].map(k=>p.locator('#input-'+k).inputValue())),['80','0','24']);
  await p.locator('#original').click();await p.locator('#lab').waitFor();assert.deepEqual(await p.locator('.events strong').allInnerTexts(),['1000 ms','1092 ms','1116 ms','1104 ms']);
  await p.goto(base+'/bench/en/?case=audio&profile=steady&buffer=150&packet=120');await p.locator('#original').click();
  await p.waitForFunction(()=>document.querySelector('#packet')?.value==='120');
  await plain.close();assert.deepEqual(errors,[]);console.log(engine+' verified hand-derived clock readings, downloadable conditions, eight bilingual clock/bench round trips, zero and symmetric controls, old links, and the selected audio packet.');
}finally{await browser?.close();server.close();}
