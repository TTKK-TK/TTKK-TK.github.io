import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {serveSite} from '../serve.mjs';
import {baseline,sha,source,terrainPath} from './reference.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.TERRAIN_ENGINE||'chromium',servers=[];
async function site(old){
  const pinned=old?source(terrainPath,true):null;
  const s=createServer((req,res)=>{
    if(old&&req.url==='/'+terrainPath){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(pinned);}
    else serveSite(req,res);
  });
  servers.push(s);await new Promise(r=>s.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+s.address().port;
}
let browser;
try{
  const before=await site(true),after=await site(false);
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  async function collect(url,width,forceFallback){
    const context=await browser.newContext({viewport:{width,height:850},deviceScaleFactor:1,reducedMotion:'reduce'});
    try{
      if(forceFallback)await context.addInitScript(()=>Object.defineProperty(window,'OffscreenCanvas',{value:undefined,configurable:true}));
      const p=await context.newPage(),errors=[],workerPaths=[];
      p.on('pageerror',error=>errors.push(error.message));p.on('worker',w=>workerPaths.push(new URL(w.url()).pathname));
      await p.goto(url);await p.evaluate(()=>document.fonts.ready);
      const canvas=p.locator('canvas[data-terrain]');await p.waitForFunction(()=>document.querySelector('canvas[data-terrain]')?.dataset.ready==='true');
      const records=[];
      async function at(angle){
        await p.waitForFunction(angle=>Number(document.querySelector('canvas[data-terrain]').dataset.angle)===angle,angle);
        const info=await canvas.evaluate(c=>{
          const bytes=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
          return {width:c.width,height:c.height,rgba:btoa(binary)};
        });
        const pixels=Buffer.from(info.rgba,'base64');
        assert.equal(pixels.length,info.width*info.height*4);assert.ok(pixels.some(c=>c>160));
        records.push({angle,width:info.width,height:info.height,pixels});
      }
      await at(0);await canvas.press('ArrowLeft');await at(-20);
      await canvas.press('ArrowLeft');await at(-40);await canvas.press('Home');await at(0);
      await canvas.press('ArrowRight');await at(20);await canvas.press('ArrowRight');await at(40);
      assert.ok(new Set(records.map(r=>sha(r.pixels))).size>=5,'five visibly distinct angles');
      if(forceFallback)assert.deepEqual(workerPaths,[]);
      assert.deepEqual(errors,[]);return {records,worker:workerPaths.includes('/assets/terrain-worker.mjs')};
    }finally{await context.close();}
  }
  const comparisons=[];
  for(const width of [1200,390])for(const forced of [false,true]){
    const a=await collect(before,width,forced),b=await collect(after,width,forced);assert.equal(a.worker,b.worker);
    const checks=a.records.map((record,i)=>{
      const next=b.records[i];assert.deepEqual([next.width,next.height,next.angle],[record.width,record.height,record.angle]);
      assert.equal(next.pixels.compare(record.pixels),0,engine+' '+width+' '+record.angle+' degrees; canvas RGBA changed');
      return {angle:next.angle,sha256:sha(next.pixels)};
    });
    comparisons.push({viewport:width,forcedMainThread:forced,workerObserved:b.worker,canvas:[b.records[0].width,b.records[0].height],cases:checks});
  }
  console.log(JSON.stringify({engine,version:browser.version(),baseline,comparisons},null,2));
}finally{await browser?.close();servers.forEach(s=>s.close());}
