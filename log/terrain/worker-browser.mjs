import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.TERRAIN_ENGINE||'chromium',assets=['/assets/personal-terrain.mjs','/log/terrain/worker.mjs','/log/terrain/runner.mjs','/log/terrain/reference.mjs'];
const served=[],external=[];
const server=createServer(async(req,res)=>{
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><html lang="en"><title>Isolated worker check</title></html>');return;}
  if(!assets.includes(req.url)){res.writeHead(404);res.end();return;}
  served.push(req.url);res.writeHead(200,{'Content-Type':'text/javascript'});res.end(await readFile(new URL('../..'+req.url,import.meta.url)));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;let browser;
try{
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const context=await browser.newContext();context.on('request',r=>{if(!r.url().startsWith(base+'/'))external.push(r.url());});
  const p=await context.newPage();await p.goto(base);
  assert.deepEqual(served,[]);
  await p.evaluate(()=>{
    window.worker=new Worker('/log/terrain/worker.mjs',{type:'module'});window.messages=[];
    worker.onmessage=event=>messages.push(event.data);
    window.startJob=(id,pairs)=>worker.postMessage({type:'start',runId:id,pairs});
  });
  const wait=async(id,type)=>{const result=await p.waitForFunction(([id,type])=>messages.find(m=>m.runId===id&&m.type===type),[id,type]);return result.jsonValue();};
  await p.evaluate(()=>startJob(1,13));assert.match((await wait(1,'error')).message,/1 and 12/);
  assert.deepEqual(new Set(served),new Set(assets));await context.setOffline(true);
  await p.evaluate(()=>{startJob(2,12);startJob(3,1);worker.postMessage({type:'cancel',runId:2});});
  await wait(2,'canceled');await wait(3,'error');
  await p.evaluate(()=>startJob(4,7));const {result}=await wait(4,'result');
  assert.equal(result.samples.length,7);assert.equal(result.warmupSamples.length,3);
  assert.equal(result.geometry.equal,true);assert.equal(result.geometry.before.ringSHA256,result.geometry.after.ringSHA256);
  assert.deepEqual([result.work.beforeVisits,result.work.afterVisits],[244608,7659]);
  const traces=await p.evaluate(()=>messages);
  assert.ok(!traces.some(m=>m.runId===2&&m.type==='result'));assert.deepEqual(external,[]);
  assert.deepEqual(traces.filter(m=>m.runId===4&&m.type==='progress').map(m=>[m.phase,m.done]),
    [['warmup',0],['warmup',1],['warmup',2],['warmup',3],...Array.from({length:8},(_,i)=>['measure',i]),['verify',0],['verify',1]]);
  console.log(JSON.stringify({engine,browserVersion:browser.version(),...result}));
}finally{await browser?.close();server.close();}
