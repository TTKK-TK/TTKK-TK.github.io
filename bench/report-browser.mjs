import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {serveSite} from '../tools/serve.mjs';
import {exportRecord,ids,edgeIds} from './cases.mjs';
import {readSharedCase} from './share.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.BENCH_ENGINE||'chromium';
const root=process.env.BENCH_REPORT_DIR||await mkdtemp(join(tmpdir(),'bench-report-'));await mkdir(root,{recursive:true});
const settings={water:{gate:9},routes:{from:'G',to:'A',closed:edgeIds},audio:{profile:'steady',buffer:150,packet:120},
  print:{angle:345,gap:1,ink:'clay'},score:{line:'descent',scale:'minor',bpm:144},clocks:{mode:'fault',count:4,offset:-60,forward:0,reverse:80,work:24}};
let browser;const servers=[];
async function origin(altered=false){
  const changed=new Map();
  if(altered){
    for(const [module,needle,replace] of [
      ['routes/model.mjs','cost:distance[to],paths','cost:distance[to]+1,paths'],
      ['jitter/model.mjs','export function network(profile=\'pulse\'){',"export function network(profile='pulse'){throw Error('Isolated PCM fixture failure');"]
    ]){
      const source=await readFile(new URL('../'+module,import.meta.url),'utf8');assert.ok(source.includes(needle));changed.set('/'+module,source.replace(needle,replace));
    }
  }
  const server=createServer((req,res)=>{
    if(changed.has(req.url)){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(changed.get(req.url));}else serveSite(req,res);
  });
  servers.push(server);await new Promise(r=>server.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+server.address().port;
}
async function take(page,name){
  const target=join(root,name+'.html');
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#download-record').click()]);
  assert.equal(await download.failure(),null);await download.saveAs(target);return target;
}
async function readOffline(path,check){
  // Windows WebKit's offline emulator blocks file:// as well. Deny actual HTTP(S) requests
  // for every engine, and add the engine's offline emulation where file navigation is supported.
  const ctx=await browser.newContext({offline:engine!=='webkit',javaScriptEnabled:false,viewport:{width:320,height:780}});
  await ctx.route(/^https?:\/\//,route=>route.abort());
  const p=await ctx.newPage(),requests=[];ctx.on('request',r=>{if(/^https?:/i.test(r.url()))requests.push(r.url());});
  try{
    await p.goto(pathToFileURL(path).href);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.equal(await p.locator('script,link,img,iframe').count(),0);
    await check(p);
    if(engine==='chromium'){
      const pdf=path.replace(/\.html$/,'.pdf');await p.pdf({path:pdf,preferCSSPageSize:true,printBackground:true});
      assert.ok((await readFile(pdf)).subarray(0,5).equals(Buffer.from('%PDF-')));
    }
    assert.deepEqual(requests,[]);
  }finally{await ctx.close();}
}
try{
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const base=await origin(),testOrigin=await origin(true);
  const ctx=await browser.newContext(),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  for(const lang of ['zh','en']){
    await ctx.setOffline(false);
    await p.goto(base+'/bench/'+(lang==='en'?'en/':''));await p.waitForFunction(()=>!document.querySelector('#all').disabled);
    assert.ok(await p.locator('#download-record').isDisabled());
    await ctx.setOffline(true);
    const forged=exportRecord(settings,{water:{caseId:'water',status:'pass',message:'not a local calculation'}});
    await p.locator('.paste summary').click();await p.locator('#pasted').fill(JSON.stringify(forged));await p.locator('#restore').click();
    assert.ok(await p.locator('#download-record').isDisabled());
    await p.locator('#all').click();await p.waitForFunction(()=>!document.querySelector('#all').disabled);
    const file=await take(p,'full-'+lang);
    await readOffline(file,async doc=>{
      assert.equal(await doc.locator('[data-state=pass]').count(),6);
      assert.equal(await doc.locator('tr[data-match=true]').count(),33);
      for(const id of ids){
        const address=new URL(await doc.locator('#case-'+id+' a.replay').getAttribute('href'));
        assert.equal(address.origin,'https://ttkk-tk.github.io');assert.deepEqual(readSharedCase(address.search).input,settings[id]);
      }
      const dense=doc.locator('#case-print .datum').filter({hasText:'perPath'});
      assert.equal(await dense.locator('li').count(),40);
      assert.match(await dense.locator('li').last().innerText(),/c39/);
      const body=await doc.locator('body').innerText();assert.doesNotMatch(body,/not a local calculation/);
      await doc.locator('#case-audio').scrollIntoViewIfNeeded();
      await doc.screenshot({path:join(root,'mobile-'+lang+'.png')});
    });
    await p.evaluate(()=>{document.querySelector('#all').click();document.querySelector('#cancel').click();});
    await p.waitForFunction(()=>!document.querySelector('#all').disabled);
    const stopped=await take(p,'canceled-'+lang);
    await readOffline(stopped,async doc=>{
      const canceled=doc.locator('[data-state=canceled]');assert.ok(await canceled.count()>0);
      assert.equal(await canceled.locator('[data-match]').count(),0);
    });
  }
  await ctx.setOffline(false);await p.goto(testOrigin+'/bench/en/');await p.waitForFunction(()=>!document.querySelector('#all').disabled);
  for(const id of ['routes','audio']){
    await p.locator('[data-case='+id+']').click();await p.locator('#one').click();await p.waitForFunction(()=>!document.querySelector('#one').disabled);
  }
  const diff=await take(p,'difference-en');
  await readOffline(diff,async doc=>{
    assert.equal(await doc.locator('[data-state=difference]').count(),1);assert.equal(await doc.locator('[data-state=error]').count(),1);
    assert.equal(await doc.locator('[data-state=idle]').count(),4);
    assert.deepEqual(await doc.locator('[data-check=routeCost] td code').allTextContents(),['13','12']);
    assert.match(await doc.locator('#case-audio .notice').innerText(),/Isolated PCM fixture failure/);
  });
  assert.deepEqual(errors,[]);console.log(engine+' verified offline bilingual HTML, 33 actual comparisons, 40 vector paths, cancellation, ignored imported passes and actual 13/12 difference plus worker error. Files: '+root);
}finally{await browser?.close();for(const server of servers)server.close();}
