import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {renderStudioDownload} from '../tools/studio-download.mjs';
import {serveSite} from '../tools/serve.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.STUDIO_ENGINE||'chromium';
const official=JSON.parse(await readFile(new URL('../data/personal-release.json',import.meta.url),'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const releaseBase='https://github.com/TTKK-TK/TTKK-TK.github.io/releases/';
const releaseURL=version=>releaseBase+'tag/personal-v'+version;
const assetURL=(version,platform)=>releaseBase+'download/personal-v'+version+'/TTKK-Site-Demo-'+platform+'.zip';

// Minimal valid ZIPs: zero entries and a distinct end-of-central-directory archive comment.
function zip(comment){
  const content=Buffer.from(comment,'utf8'),header=Buffer.alloc(22);
  header.writeUInt32LE(0x06054b50,0);header.writeUInt16LE(content.length,20);
  return Buffer.concat([header,content]);
}
const current=zip('temporary-01'),previous=zip('temporary-02'),changed=zip('temporary-03');
const fixture=structuredClone(official);
fixture.files[0]={...fixture.files[0],bytes:current.length,sha256:sha(current)};
fixture.previous[0].files[1]={...fixture.previous[0].files[1],bytes:previous.length,sha256:sha(previous)};
// Optional first argument is a downloaded release ZIP. The default run is self-contained.
const optionalArchive=process.argv[2];
let realMatch;
if(optionalArchive){
  const bytes=await readFile(optionalArchive),hash=sha(bytes);
  for(const release of [official,...official.previous]){
    const file=release.files.find(f=>f.bytes===bytes.length&&f.sha256===hash);
    if(file)realMatch={version:release.version,platform:file.platform,prior:release!==official};
  }
  assert.ok(realMatch,'Optional ZIP must match a published archive byte for byte');
}
const server=createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost');
  if(u.searchParams.has('fixture')&&['/download/studio/','/download/studio/en/'].includes(u.pathname)){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(renderStudioDownload(u.pathname.endsWith('/en/')?'en':'zh',fixture));return;
  }
  return serveSite(req,res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
async function result(page,state){
  await page.locator('#file-status[data-result="'+state+'"]').waitFor();
  const recovery=page.locator('#replacement-files'),match=page.locator('#matched-release');
  assert.equal(await match.isVisible(),['match','previous'].includes(state),'release record visibility for '+state);
  assert.equal(await recovery.isVisible(),state==='different','candidate visibility for '+state);
  if(state!=='different')assert.equal(await recovery.locator('a').count(),0);
  if(!['match','previous'].includes(state))assert.equal(await match.getAttribute('href'),null);
}
// Each dispatch uses a native DataTransfer, containing real File objects and a native FileList.
async function drop(page,entries=[],text=null,fromDisk=false){
  const input=entries.map(([name,bytes])=>({name,bytes:Array.from(bytes)}));
  return page.evaluate(({input,text,fromDisk})=>{
    const dt=new DataTransfer();
    for(const file of input)dt.items.add(new File([Uint8Array.from(file.bytes)],file.name,{type:'application/zip'}));
    if(text!==null)dt.setData('text/plain',text);
    if(fromDisk)dt.items.add(new File([document.getElementById('local-test-source').files[0]],'renamed-release.zip',{type:'application/zip'}));
    const target=document.querySelector('#pick'),stopped={};
    for(const type of ['dragenter','dragover','drop']){
      const event=new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:dt});
      target.dispatchEvent(event);stopped[type]=event.defaultPrevented;
    }
    return stopped;
  },{input,text,fromDisk});
}
try{
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const ctx=await browser.newContext({viewport:{width:320,height:760}});
  await ctx.addInitScript(()=>{
    const native=SubtleCrypto.prototype.digest;
    window.hashCalls=0;
    SubtleCrypto.prototype.digest=async function(...args){
      window.hashCalls++;
      if(window.failTestHash){window.failTestHash=false;throw new Error('Test-only read failure');}
      const real=await native.apply(this,args);
      if(window.pauseTestHash){window.pauseTestHash=false;await new Promise(done=>{window.finishTestHash=done;});window.releasedTestHash=true;}
      return real;
    };
  });
  const page=await ctx.newPage(),failures=[];page.on('pageerror',e=>failures.push(e.message));
  for(const lang of ['zh','en']){
    await page.goto(base+'/download/studio/'+(lang==='en'?'en/':'')+'?fixture=1',{waitUntil:'networkidle'});
    await page.locator('#pick').waitFor();const requests=[];const observe=r=>requests.push(r.method()+' '+r.url());ctx.on('request',observe);
    const r=await drop(page,[['renamed-fixture.dat',current]]);
    assert.ok(r.dragover&&r.drop,'a file dragover and drop must cancel browser navigation');await result(page,'match');
    assert.equal(await page.locator('#matched-release').getAttribute('href'),releaseURL(fixture.version));
    const live=await page.locator('#file-status').innerText(),hashCount=await page.evaluate(()=>window.hashCalls);
    const text=await drop(page,[],'ordinary selected text');assert.equal(text.drop,false);assert.equal(text.dragover,false);
    assert.equal(await page.locator('#file-status').innerText(),live);assert.equal(await page.evaluate(()=>window.hashCalls),hashCount);
    await drop(page,[['one.zip',current],['two.zip',previous]]);await result(page,'multiple');assert.equal(await page.evaluate(()=>window.hashCalls),hashCount);
    await drop(page,[['unknown.zip',Buffer.from('tiny')]]);await result(page,'size');assert.equal(await page.evaluate(()=>window.hashCalls),hashCount);
    await drop(page,[['renamed-old.zip',previous]]);await result(page,'previous');
    assert.equal(await page.locator('#matched-release').getAttribute('href'),releaseURL(fixture.previous[0].version));
    await drop(page,[['changed.zip',changed]]);await result(page,'different');
    assert.ok((await page.locator('#file-status').innerText()).includes(sha(changed)));
    assert.deepEqual(await page.locator('#replacement-files a').evaluateAll(as=>as.map(a=>a.href).sort()),
      [assetURL(fixture.version,fixture.files[0].platform),assetURL(fixture.previous[0].version,fixture.previous[0].files[1].platform)].sort());
    assert.match(await page.locator('#replacement-files').innerText(),lang==='en'?/same file size|candidate/i:/大小相同|候选/);
    await page.evaluate(()=>{window.pauseTestHash=true;});await drop(page,[['slow.zip',current]]);
    await page.waitForFunction(()=>typeof window.finishTestHash==='function');
    await page.locator('#archive-file').setInputFiles({name:'new-choice.zip',mimeType:'application/zip',buffer:previous});
    await result(page,'previous');await page.evaluate(()=>window.finishTestHash());
    await page.waitForFunction(()=>window.releasedTestHash===true);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await result(page,'previous');assert.equal(await page.locator('#matched-release').getAttribute('href'),releaseURL(fixture.previous[0].version));
    await page.evaluate(()=>{window.failTestHash=true;});await drop(page,[['unreadable.zip',current]]);await result(page,'error');
    await drop(page,[['recovered.zip',current]]);await result(page,'match');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    assert.deepEqual(requests,[],'all checksum and drag/drop branches have zero HTTP(S) traffic');ctx.off('request',observe);
  }
  if(optionalArchive){
    await page.goto(base+'/download/studio/',{waitUntil:'networkidle'});await page.locator('#pick').waitFor();
    const requests=[];ctx.on('request',r=>requests.push(r.url()));
    await page.evaluate(()=>{const input=document.createElement('input');input.type='file';input.id='local-test-source';input.hidden=true;document.body.append(input);});
    await page.locator('#local-test-source').setInputFiles(resolve(optionalArchive));
    await drop(page,[],null,true);await result(page,realMatch.prior?'previous':'match');
    assert.equal(await page.locator('#matched-release').getAttribute('href'),releaseURL(realMatch.version));
    assert.ok((await page.locator('#file-status').innerText()).includes(realMatch.platform));
    assert.deepEqual(requests,[]);console.log('Renamed official v'+realMatch.version+' '+realMatch.platform+' ZIP verified by drag and drop.');
  }
  assert.deepEqual(failures,[]);console.log(engine+' passed: bilingual DataTransfer file drops, text, multi-file, SHA mismatch candidates, old/current archives, error recovery, late hash vs newer file selection and no outbound requests.');
}finally{await browser?.close();server.close();}
