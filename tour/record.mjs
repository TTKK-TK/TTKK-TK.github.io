// Record the actual apps into a new output directory. See README.md.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {basename, dirname, join, resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
if(process.argv.length!==3)throw Error('Usage: node tour/record.mjs NEW_OUTPUT_DIRECTORY');
const output=resolve(process.argv[2]);
await mkdir(output);
const base=(process.env.TOUR_BASE_URL||'https://ttkk-tk.github.io/').replace(/\/?$/u,'/');
const frames=await mkdtemp(join(tmpdir(),'portfolio-reel-'));
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
const fps=8, viewport={width:1120,height:720};
let frame=0;
async function open(path){
  const p=await browser.newPage({viewport,deviceScaleFactor:1});
  p.setDefaultTimeout(20000);await p.goto(new URL(path,base).href);return p;
}
async function record(p,count,actions){
  await p.bringToFront();
  const start=performance.now();
  for(let i=0;i<count;i++){
    const delay=start+1000*i/fps-performance.now();if(delay>0)await sleep(delay);
    if(actions[i])await actions[i]();
    await p.screenshot({path:join(frames,String(frame++).padStart(4,'0')+'.png')});
  }
}
const click=(p,selector)=>p.locator(selector).click();
try{
  const slot=await open('SlotMosaic/');
  await slot.waitForFunction(()=>document.querySelector('#proof').textContent==='已证明最优'&&!document.querySelector('#tradeRun').disabled);
  assert.equal(await slot.locator('#moveCount').innerText(),'3 场');assert.equal(await slot.locator('#cost').innerText(),'12 分');
  const tone=await open('ToneWeft/');
  await tone.waitForFunction(()=>document.querySelector('#dbChange').textContent.includes('30.00'));
  assert.match(await tone.locator('#probeLoc').innerText(),/1500 Hz/);
  assert.match(await tone.locator('#dbA').innerText(),/[−-]14\.40 dBFS/);
  assert.match(await tone.locator('#dbB').innerText(),/[−-]44\.40 dBFS/);
  await tone.evaluate(()=>window.scrollTo(0,140));
  const basin=await open('BasinSketch/contrast/');
  await basin.waitForFunction(()=>document.querySelector('#moved').textContent==='25');
  await basin.locator('#gate').fill('16');await basin.waitForFunction(()=>document.querySelector('#moved').textContent==='0');
  await record(slot,76,{
    12:()=>slot.evaluate(()=>window.scrollTo({top:document.querySelector('#tradeoffs').getBoundingClientRect().top+scrollY-60,behavior:'smooth'})),
    25:()=>click(slot,'#tradeRun'),
    33:async()=>{await slot.waitForFunction(()=>document.querySelector('#tradeTitle').textContent.includes('12 分'));},
    44:()=>slot.locator('#tradePoints button').filter({hasText:'4 场 / 9 分'}).click(),
    47:async()=>{assert.match(await slot.locator('#tradeTitle').innerText(),/移动 4 场 · 偏好代价 9 分/);},
  });
  await record(tone,68,{
    14:()=>click(tone,'[data-view=after]'),
    25:()=>click(tone,'[data-view=before]'),
    33:()=>click(tone,'[data-view=after]'),
    42:()=>click(tone,'[data-audio=before]'),
    49:()=>click(tone,'[data-audio=after]'),
    54:async()=>{assert.match(await tone.locator('#dbChange').innerText(),/[−-]30\.00 dB/);},
  });
  const steps={12:()=>basin.locator('#gate').focus()};
  for(let j=0;j<8;j++)steps[16+j*2]=()=>basin.locator('#gate').press('ArrowLeft');
  steps[33]=async()=>{assert.equal(await basin.locator('#gate').inputValue(),'8');await basin.waitForFunction(()=>document.querySelector('#moved').textContent==='25');};
  steps[44]=()=>click(basin,'[data-mode=before]');steps[52]=()=>click(basin,'[data-mode=after]');steps[60]=()=>click(basin,'[data-mode=change]');
  await record(basin,72,steps);
  assert.equal(frame,216);
  const ffmpeg=process.env.FFMPEG_BIN||'ffmpeg';
  execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-framerate',String(fps),'-i',join(frames,'%04d.png'),'-an','-c:v','libvpx-vp9','-b:v','0','-crf','32','-row-mt','1','-cpu-used','5','-g','76','-pix_fmt','yuv420p',join(output,'three-tools.webm')],{stdio:'inherit'});
  execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-i',join(frames,'0000.png'),'-frames:v','1','-q:v','3',join(output,'poster.jpg')],{stdio:'inherit'});
  console.log('Recorded 216 browser frames at 8 fps (27.000 s).');
}finally{
  await browser.close();
  if(dirname(frames)===resolve(tmpdir())&&basename(frames).startsWith('portfolio-reel-'))await rm(frames,{recursive:true,force:true});
}
