import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {serveSite} from '../tools/serve.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.BENCH_ENGINE||'chromium',shots=process.env.BENCH_SCREENSHOTS;
const servers=[];let browser;
async function local(modified=false){
  const source=modified?await readFile(new URL('../routes/model.mjs',import.meta.url),'utf8'):'';
  const injected=source.replace('cost:distance[to],paths','cost:distance[to]+1,paths');
  if(modified)assert.notEqual(injected,source);
  const server=createServer((req,res)=>{
    if(modified&&req.url==='/routes/model.mjs'){
      // Isolated deliberately incorrect in-memory product, confined to this test server.
      res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(injected);
    }else serveSite(req,res);
  });
  servers.push(server);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));return 'http://127.0.0.1:'+server.address().port;
}
async function download(page){
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#download').click()]);
  assert.equal(await file.failure(),null);return JSON.parse(await readFile(await file.path(),'utf8'));
}
try{
  if(shots)await mkdir(shots,{recursive:true});
  const base=await local();browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const context=await browser.newContext({viewport:{width:1280,height:900}}),p=await context.newPage(),errors=[],requested=[];
  context.on('request',r=>{if(!r.url().startsWith('blob:'))requested.push(r.url());});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/bench/');await p.waitForFunction(()=>!document.querySelector('#all').disabled);
  assert.equal(await p.locator('#state-water').innerText(),'尚未运行');assert.ok(await p.locator('#download').isDisabled());
  await p.evaluate(()=>{const el=document.querySelector('#activity');window.__log=[];new MutationObserver(()=>window.__log.push(el.textContent)).observe(el,{childList:true,subtree:true});});
  const count=requested.length;
  await context.setOffline(true);
  await p.evaluate(()=>{document.querySelector('#all').click();document.querySelector('#cancel').click();});
  await p.waitForFunction(()=>document.querySelector('#activity').textContent.includes('已停止'));
  await p.locator('#all').click();await p.waitForFunction(()=>document.querySelector('#state-print').textContent==='通过'&&!document.querySelector('#all').disabled);
  const first=await download(p);assert.equal(first.completed,6);assert.ok(first.cases.every(c=>c.status==='pass'));
  assert.equal(first.cases.reduce((n,r)=>n+r.comparisons.length,0),33);assert.ok(await p.evaluate(()=>window.__log.some(s=>s.includes('独立复算'))));
  if(shots)await p.screenshot({path:join(shots,'bench-zh.png'),fullPage:true});
  await p.locator('#input-gate').press('ArrowRight');assert.equal(await p.locator('#state-water').innerText(),'尚未运行');
  await p.locator('#one').click();await p.waitForFunction(()=>document.querySelector('#state-water').textContent==='通过'&&!document.querySelector('#one').disabled);
  const changed=await download(p);const water=changed.cases.find(c=>c.caseId==='water');
  assert.equal(water.input.gate,5);assert.equal(water.comparisons.find(c=>c.key==='spill').actual,5);
  await p.locator('[data-case=score]').click();assert.match(await p.locator('.computed').innerText(),/16 个音符/);
  await p.locator('#input-scale').selectOption('minor');await p.locator('#one').click();
  await p.waitForFunction(()=>document.querySelector('#state-score').textContent==='通过'&&!document.querySelector('#one').disabled);
  assert.equal(new URL(await p.locator('#original').getAttribute('href')).searchParams.get('scale'),'minor');
  if(shots)await p.locator('.work').screenshot({path:join(shots,'decoded-midi.png')});
  await p.locator('[data-case=clocks]').click();assert.match(await p.locator('.record-table').innerText(),/\[10, 30\]/);
  await p.locator('#input-mode').selectOption('fault');await p.locator('#one').click();
  await p.waitForFunction(()=>document.querySelector('#state-clocks').textContent==='通过'&&!document.querySelector('#one').disabled);
  assert.match(await p.locator('.record-table').innerText(),/无可行区间/);
  assert.equal(new URL(await p.locator('#original').getAttribute('href')).searchParams.get('mode'),'fault');
  if(shots)await p.locator('.work').screenshot({path:join(shots,'clock-fault.png')});
  await p.locator('[data-case=audio]').press('Enter');assert.ok(await p.locator('.computed').innerText().then(s=>s.includes('118 ms')));
  await p.setViewportSize({width:320,height:690});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(shots)await p.screenshot({path:join(shots,'bench-mobile.png'),fullPage:true});
  const tampered=structuredClone(changed);tampered.cases[0].status='difference';tampered.inputs.routes.closed=['EG','FG'];
  if(engine==='webkit'){
    // This Windows port's network-offline emulation also blocks FileReader.
    // The local paste path remains functional with the network fully disabled.
    await p.locator('.paste summary').click();await p.locator('#pasted').fill(JSON.stringify(tampered));await p.locator('#restore').click();
  }else await p.locator('#file').setInputFiles({name:'experiment.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(tampered))});
  await p.waitForFunction(()=>document.querySelector('#file-status').textContent.length>0);
  assert.match(await p.locator('#file-status').innerText(),/已载入/);
  assert.equal(await p.locator('#state-routes').innerText(),'尚未运行');assert.ok(await p.locator('#download').isDisabled());
  await p.locator('[data-case=routes]').click();await p.locator('#one').click();
  await p.waitForFunction(()=>document.querySelector('#state-routes').textContent==='通过'&&!document.querySelector('#one').disabled);
  const rerun=await download(p);assert.equal(rerun.completed,1);assert.equal(rerun.cases[0].comparisons.find(c=>c.key==='routeCost').actual,null);
  if(engine==='webkit'){await p.locator('#pasted').fill('{bad');await p.locator('#restore').click();}
  else await p.locator('#file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{bad')});
  await p.waitForFunction(()=>document.querySelector('#file-status').textContent.includes('无法载入'));
  assert.equal(requested.length,count,'no further network requests while running, canceling, importing, and exporting');
  await context.setOffline(false);await p.locator('.lang').click();await p.waitForFunction(()=>!document.querySelector('#all').disabled);
  assert.equal(new URL(p.url()).searchParams.get('case'),'routes');
  assert.ok(await p.locator('[data-case=routes]').getAttribute('aria-pressed')==='true');
  assert.equal(await p.locator('#state-routes').innerText(),'Not run');
  assert.deepEqual(await p.locator('#fields input:checked').evaluateAll(nodes=>nodes.map(n=>n.value)),['EG','FG']);
  const publicCase=await p.locator('#case-address').getAttribute('href');
  assert.equal(new URL(publicCase).origin,'https://ttkk-tk.github.io');
  if(engine==='chromium'){
    await context.grantPermissions(['clipboard-read','clipboard-write']);
    await p.locator('#copy-case').click();
    assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),publicCase);
  }
  await p.locator('#file').setInputFiles({name:'record.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(first))});
  await p.waitForFunction(()=>document.querySelector('#file-status').textContent.includes('Inputs loaded.'));
  await p.locator('[data-case=print]').click();await p.locator('#one').click();await p.waitForFunction(()=>document.querySelector('#state-print').textContent==='Pass'&&!document.querySelector('#one').disabled);
  assert.match(await p.locator('.computed').innerText(),/4570.*a4d14cda/);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.BENCH_AXE_FILE){await p.addScriptTag({path:process.env.BENCH_AXE_FILE});const findings=await p.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));assert.deepEqual(findings,[]);}
  const broken=await local(true),p2=await context.newPage();
  await p2.goto(broken+'/bench/en/');await p2.waitForFunction(()=>!document.querySelector('#all').disabled);
  await p2.locator('[data-case=routes]').click();await p2.locator('#one').click();
  await p2.waitForFunction(()=>document.querySelector('#state-routes').textContent==='Difference'&&!document.querySelector('#one').disabled);
  const diff=await download(p2),bad=diff.cases[0].comparisons.find(c=>c.key==='routeCost');
  assert.deepEqual([bad.actual,bad.expected,bad.match],[13,12,false]);assert.equal(await p2.locator('.record-table .bad').count(),1);
  const noJS=await browser.newContext({javaScriptEnabled:false}),fallback=await noJS.newPage();
  await fallback.goto(base+'/bench/en/');assert.ok(await fallback.locator('noscript h2').isVisible());assert.ok(await fallback.locator('#lab').isHidden());
  await noJS.close();assert.deepEqual(errors,[]);
  console.log(engine+' recomputed all 33 comparisons with networking disabled. Verified the score and clock cases, cancellation, 13 vs 12 divergence, editable inputs, report round-trip, mobile and no-JS fallback.');
}finally{await browser?.close();servers.forEach(s=>s.close());}
