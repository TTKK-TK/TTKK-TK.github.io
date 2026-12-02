import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {renderPlate} from './plate.mjs';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PRINTS_ENGINE||'chromium', shots=process.env.PRINTS_SCREENSHOTS;
const server=spawn(process.execPath,['tools/serve.mjs'],{cwd:fileURLToPath(new URL('../',import.meta.url)),env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit'],windowsHide:true});
let browser;
try{
  if(shots)await mkdir(shots,{recursive:true});
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
  const base=String(line).match(/http:\/\/\S+/)[0];
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const context=await browser.newContext({viewport:{width:1280,height:940},...(engine==='chromium'?{permissions:['clipboard-read','clipboard-write']}:{})});
  const p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  p.on('request',r=>{if(!r.url().startsWith('blob:')&&new URL(r.url()).origin!==base)errors.push('unexpected '+r.url());});
  await p.goto(base+'/prints/');await p.locator('#settings').waitFor();
  const ready=()=>p.locator('#proof').evaluate(async img=>{await img.decode();return img.naturalWidth>0&&img.naturalHeight>0;});
  assert.ok(await ready());assert.equal(await p.locator('#caption').innerText(),'苔绿 · 315° · 20 层');
  if(shots)await p.screenshot({path:join(shots,'press-zh.png'),fullPage:true});
  await p.locator('#angle').press('ArrowRight');await p.locator('#gap').selectOption('3');await p.locator('[name=ink][value=indigo]').focus();await p.keyboard.press('Space');
  await p.waitForFunction(()=>document.querySelector('#caption').textContent.includes('330° · 13'));assert.ok(await ready());
  const selection={angle:330,gap:3,ink:'indigo'};
  async function download(id){
    const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#'+id).click()]);
    assert.equal(await d.failure(),null);
    return {name:d.suggestedFilename(),bytes:await readFile(await d.path())};
  }
  const svg=await download('svg-save');assert.equal(svg.name,'contour-press-indigo-330deg-13.svg');assert.equal(svg.bytes.toString(),renderPlate(selection));
  const png=await download('png-save');assert.equal(png.name,'contour-press-indigo-330deg-13.png');
  assert.equal(png.bytes.readUInt32BE(16),2480);assert.equal(png.bytes.readUInt32BE(20),3508);
  const chunks=[];for(let offset=8;offset<png.bytes.length;){const length=png.bytes.readUInt32BE(offset);chunks.push([png.bytes.toString('ascii',offset+4,offset+8),offset]);offset+=length+12;}
  const phys=chunks.filter(([kind])=>kind==='pHYs');assert.equal(phys.length,1);assert.equal(png.bytes.readUInt32BE(phys[0][1]+8),11811);
  const proof=await p.evaluate(async()=>{
    const preview=document.querySelector('#proof'),out=new Image();out.src=document.querySelector('#png-again').href;await Promise.all([preview.decode(),out.decode()]);
    function pixels(img){
      const c=document.createElement('canvas');c.width=210;c.height=297;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,c.width,c.height);return ctx.getImageData(0,0,c.width,c.height).data;
    }
    const a=pixels(preview),b=pixels(out);let delta=0,ink=0;
    for(let i=0;i<a.length;i+=4){for(let j=0;j<3;j++)delta+=Math.abs(a[i+j]-b[i+j]);if(b[i]<180)ink++;}
    return {delta:delta/(210*297*3),ink,width:out.naturalWidth,height:out.naturalHeight,paper:Array.from(b.slice(0,4))};
  });
  assert.equal(proof.width,2480);assert.equal(proof.height,3508);assert.ok(proof.delta<6,JSON.stringify(proof));assert.ok(proof.ink>7000);assert.deepEqual(proof.paper,[241,239,232,255]);
  assert.deepEqual((await download('png-again')).bytes,png.bytes);
  assert.deepEqual((await download('png-save')).bytes,png.bytes,'regenerating the PNG with identical settings in the same engine');
  if(engine==='chromium'){
    await p.locator('#copy').click();await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('已复制'));
    assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),await p.locator('#share').getAttribute('href'));
  }
  await p.locator('#lang').click();await p.locator('#settings').waitFor();assert.equal(await p.locator('#caption').innerText(),'Indigo · 330° · 13 bands');
  await p.reload();await p.locator('#settings').waitFor();assert.equal(await p.locator('#gap').inputValue(),'3');
  await p.setViewportSize({width:320,height:690});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(shots)await p.screenshot({path:join(shots,'press-en-mobile.png'),fullPage:true});
  if(process.env.PRINTS_AXE_FILE){await p.addScriptTag({path:process.env.PRINTS_AXE_FILE});const result=await p.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));assert.deepEqual(result,[]);}
  await p.locator('#reset').click();await p.waitForFunction(()=>document.querySelector('#caption').textContent==='Moss · 315° · 20 bands');
  const plain=await browser.newContext({javaScriptEnabled:false}),fallback=await plain.newPage();
  await fallback.goto(base+'/prints/en/');assert.ok(await fallback.locator('#proof').evaluate(img=>img.complete&&img.naturalWidth>0));
  assert.ok(await fallback.locator('#svg-save').isVisible());assert.ok(await fallback.locator('noscript p').isVisible());await plain.close();assert.deepEqual(errors,[]);
  console.log(engine+' exported '+png.bytes.length+' PNG bytes; decoded '+proof.width+'×'+proof.height+'; density 11811 px/m; preview/RGB mean absolute difference '+proof.delta.toFixed(2)+'. Verified vector bytes, controls, sharing, keyboard, mobile and no-script proof.');
}finally{await browser?.close();server.kill();}
