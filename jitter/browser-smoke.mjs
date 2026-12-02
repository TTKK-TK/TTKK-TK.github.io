import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {experiment,wav,csv,samplesPerPacket,packetCount,rate,allowedBuffers,sampleAsset} from './model.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright'),engine=process.env.JITTER_ENGINE||'chromium',shots=process.env.JITTER_SCREENSHOTS;
const server=spawn(process.execPath,['tools/serve.mjs'],{cwd:fileURLToPath(new URL('../',import.meta.url)),env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit'],windowsHide:true});
let browser;
function checksum(samples){let h=2166136261;for(const v of samples)h=Math.imul(h^(v&65535),16777619);return h>>>0;}
try{
  if(shots)await mkdir(shots,{recursive:true});
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)}),base=String(line).match(/http:\/\/\S+/)[0];
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const context=await browser.newContext({viewport:{width:1280,height:900},...(engine==='chromium'?{permissions:['clipboard-read','clipboard-write']}:{})});
  // Observe the actual source uploaded to Web Audio. Always call through to the native method.
  await context.addInitScript(()=>{
    window.__sources=[];window.__native=[];
    if(!window.AudioBufferSourceNode){
      const original=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args){window.__native.push({el:this,src:this.src});return original.apply(this,args);};
      return;
    }
    const original=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      let hash=2166136261;for(const f of this.buffer.getChannelData(0))hash=Math.imul(hash^(Math.round(f*32768)&65535),16777619);
      window.__sources.push({length:this.buffer.length,rate:this.buffer.sampleRate,hash:hash>>>0,at:this.context.currentTime,offset:args[1]||0});
      return original.apply(this,args);
    };
  });
  const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});p.on('request',r=>{if(!r.url().startsWith('blob:')&&new URL(r.url()).origin!==base)errors.push('unexpected '+r.url());});
  await p.goto(base+'/jitter/');await p.locator('#lab').waitFor();const val=id=>p.locator('#'+id).innerText();
  const original=experiment();
  assert.equal(await val('late-a'),'53');assert.equal(await val('late-b'),'14');assert.equal(await val('gap-a'),'2.24 s');assert.match(await val('packet-info'),/118 ms.*115 ms.*175 ms/);
  if(shots)await p.screenshot({path:join(shots,'jitter-zh.png'),fullPage:true});
  async function readDownload(id){const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#'+id).click()]);assert.equal(await d.failure(),null);return readFile(await d.path());}
  for(const k of ['a','b']){
    const bytes=await readDownload('wav-'+k),result=original[k],pcm=k==='a'?original.pcmA:original.pcmB;
    assert.deepEqual(bytes,Buffer.from(wav(pcm)));
    assert.equal(bytes.readUInt32LE(24),rate);let zero=0;
    for(let i=0;i<packetCount;i++){const at=44+2*(result.bufferMs*rate/1000+i*samplesPerPacket);if(bytes.subarray(at,at+2*samplesPerPacket).every(b=>b===0))zero++;}
    assert.equal(zero,k==='a'?56:17);
  }
  assert.equal((await readDownload('csv')).toString(),csv(original.a,original.b));
  await p.locator('#play-a').click();await p.waitForFunction(()=>Number(document.querySelector('#level').dataset.peak)>.02,{},{timeout:12000});
  await p.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>.2);
  const webaudio=await p.evaluate(()=>Boolean(window.AudioContext||window.webkitAudioContext));
  const beforeSwitch=parseFloat(await val('clock'));
  await p.locator('#play-b').click();
  if(webaudio){
    await p.waitForFunction(()=>window.__sources.length>=2);const [a,b]=await p.evaluate(()=>window.__sources);
    assert.equal(a.hash,checksum(original.pcmA));assert.equal(b.hash,checksum(original.pcmB));assert.equal(a.rate,rate);assert.equal(b.rate,rate);
    assert.ok(Math.abs(b.offset-(b.at-a.at+0.060))<.04);
  }else{
    await p.waitForFunction(()=>window.__native[1]?.el.readyState>=2&&window.__native[1].el.currentTime>.1);
    const observed=await p.evaluate(()=>window.__native.map(n=>({src:n.src,time:n.el.currentTime,duration:n.el.duration})));
    assert.ok(observed[0].src.endsWith('default-a.wav'));assert.ok(observed[1].src.endsWith('default-b.wav'));
    assert.ok(observed[1].time>=beforeSwitch+.05);assert.ok(Math.abs(observed[1].duration-4.895)<.002);
  }
  await p.locator('#pause').click();assert.equal(await p.locator('#pause').isDisabled(),true);
  await p.locator('#play-b').click();await p.waitForFunction(()=>window.__sources.length>=3||window.__native.length>=3);await p.locator('#stop').click();
  assert.equal(await val('clock'),'0.00 / 4.80 s');
  await p.locator('[data-preset=safe]').click();assert.equal(await val('value-a'),'65 ms');assert.equal(await val('value-b'),'135 ms');
  await p.locator('#play-a').click();await p.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>.1);await p.locator('#stop').click();
  await p.locator('#buffer-a').press('ArrowRight');assert.equal(await val('value-a'),'70 ms');
  await p.locator('#profile').selectOption('steady');assert.equal(await val('late-a'),'0');assert.equal(await val('lost-a'),'0');
  await p.locator('#play-a').click();await p.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>.15);
  if(!webaudio){
    const now=await p.evaluate(()=>{const e=window.__native.at(-1);return {src:e.src,time:e.el.currentTime,clock:parseFloat(document.querySelector('#clock').textContent)};});
    assert.ok(now.src.endsWith('steady-150.wav'));assert.ok(Math.abs(now.time-now.clock-.15)<.07);
  }
  await p.locator('#stop').click();
  await p.locator('#packet').press('ArrowRight');assert.equal(await val('packet-id'),'4');
  const bb=await p.locator('#plot').boundingBox();await p.locator('#plot').click({position:{x:bb.width-1,y:bb.height/2}});assert.equal(await val('packet-id'),'120');
  if(engine==='chromium'){
    await p.locator('#copy').click();await p.waitForFunction(()=>document.querySelector('#copy-status').textContent.includes('复制'));
    assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),await p.locator('#share').getAttribute('href'));
  }
  await p.locator('#lang').click();await p.locator('#lab').waitFor();assert.equal(await val('packet-id'),'120');assert.equal(await val('value-a'),'70 ms');
  await p.reload();await p.locator('#lab').waitFor();assert.equal(await p.locator('#profile').inputValue(),'steady');
  await p.setViewportSize({width:320,height:680});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(shots)await p.screenshot({path:join(shots,'jitter-en-mobile.png'),fullPage:true});
  if(process.env.JITTER_AXE_FILE){await p.addScriptTag({path:process.env.JITTER_AXE_FILE});const out=await p.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));assert.deepEqual(out,[]);}
  const plain=await browser.newContext({javaScriptEnabled:false}),fallback=await plain.newPage();await fallback.goto(base+'/jitter/en/');
  assert.ok(await fallback.locator('noscript h2').isVisible());assert.equal(await fallback.locator('noscript audio[controls]').count(),2);
  const sample=await context.request.get(base+'/jitter/samples/default-a.wav',{headers:{Range:'bytes=0-43'}});
  assert.equal(sample.status(),206);assert.equal((await sample.body()).length,44);
  if(!webaudio){
    const files=new Set(['pulse','steady'].flatMap(mode=>allowedBuffers.map(ms=>sampleAsset(mode,ms).file)));
    for(const file of files){
      const header=await context.request.get(base+'/jitter/samples/'+file,{headers:{Range:'bytes=0-43'}});
      assert.equal(header.status(),206,file);assert.equal((await header.body()).toString('ascii',0,4),'RIFF',file);
    }
  }
  assert.deepEqual(errors,[]);await plain.close();
  console.log(engine+' played A/B using '+(webaudio?'Web Audio (PCM hashes and nonzero analyser output verified)':'native HTML audio (real source durations and advancing clocks verified)')+'. 56 and 17 all-zero packet spans were measured in the exported WAVs; switch offsets, CSV, controls, sharing, fallback and 320px passed.');
}finally{await browser?.close();server.kill();}
