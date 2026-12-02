import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {serveSite} from './serve.mjs';
import {checkLongShowcase} from './showcase-long-export.mjs';

const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const jsQR=process.env.JSQR_MODULE||require.resolve('jsqr');
const root=process.env.SHOWCASE_EXPORT_DIR||await mkdtemp(join(tmpdir(),'showcase-check-'));await mkdir(root,{recursive:true});
const server=createServer(serveSite);await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
const sets=[['score'],['routes','field','jitter'],['framequarry','score','tracetrellis','jitter','slotmosaic','prints']];
function executable(cmd,args){
  const proc=spawnSync(cmd,args,{encoding:'utf8',windowsHide:true});if(proc.error)throw proc.error;
  assert.equal(proc.status,0,proc.stderr);return proc.stdout;
}
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
  const ctx=await browser.newContext({viewport:{width:1160,height:900},permissions:['clipboard-read','clipboard-write']});
  const page=await ctx.newPage(),scanner=await browser.newPage();await scanner.addScriptTag({path:jsQR});
  const errs=[];page.on('pageerror',e=>errs.push(e.message));
  async function scan(bytes,printed=false){
    return scanner.evaluate(async({data,printed})=>{
      const im=new Image();im.src='data:image/png;base64,'+data;await im.decode();
      const c=document.createElement('canvas');c.width=printed?Math.ceil(im.width*.51):im.width;c.height=printed?Math.ceil(im.height*.28):im.height;
      const context=c.getContext('2d',{willReadFrequently:true});context.drawImage(im,printed?-(im.width-c.width):0,0);
      const pixels=context.getImageData(0,0,c.width,c.height);return window.jsQR(pixels.data,c.width,c.height,{inversionAttempts:'dontInvert'})?.data??null;
    },{data:bytes.toString('base64'),printed});
  }
  async function save(id,path){
    const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#'+id).click()]);assert.equal(await d.failure(),null);
    await d.saveAs(path);return readFile(path);
  }
  const manifest=[];
  for(const lang of ['zh','en'])for(const picks of sets){
    const n=picks.length,step=n===1?1:n===3?2:4,name=lang+'-'+n;
    const local=new URL('/show/'+(lang==='en'?'en/':''),base);
    local.searchParams.set('pick',picks.join(','));local.searchParams.set('step',String(step));
    const canonical=new URL(local.pathname+local.search,'https://ttkk-tk.github.io').href;
    await page.goto(local.href);await page.locator('#viewer [data-takeaway]').click();
    assert.equal(await page.locator('#public-link').getAttribute('href'),canonical);
    assert.equal(new URL(page.url()).origin,base);
    const originals=await page.locator('#show-data').evaluate(el=>JSON.parse(el.textContent).records);
    const expected=picks.map(id=>originals.find(r=>r.id===id));
    for(const r of expected)assert.ok(r.evidence&&r.source.includes('/blob/')&&!r.source.includes('/blob/main/'));
    await page.locator('#copy-public').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),canonical);
    const png=await save('save-qr',join(root,name+'-qr.png'));assert.equal(await scan(png),canonical,name+' exported PNG scan');
    await page.locator('#make-poster').click();await page.locator('#poster-result').waitFor();
    const poster=await save('poster-file',join(root,name+'-poster.png'));
    assert.equal(poster.readUInt32BE(16),1080);
    assert.ok(poster.readUInt32BE(20)>500);
    assert.equal(await scan(poster),canonical,name+' poster scan');
    await page.locator('#poster-copy').click();
    const caption=await page.evaluate(()=>navigator.clipboard.readText());
    assert.ok(caption.endsWith(canonical));
    for(const [index,item] of expected.entries())assert.ok(caption.includes((index+1)+'. '+item.name));
    const dest=join(root,name+'.html'),html=(await save('save-book',dest)).toString('utf8');
    assert.doesNotMatch(html,/<script\b|src="(?:https?:|\/\/)|@import|<link\b|127\.0\.0\.1|localhost/i);
    const offline=await browser.newContext({javaScriptEnabled:false,offline:true}),file=await offline.newPage(),net=[];
    offline.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url());});await file.goto(pathToFileURL(dest).href);
    assert.equal(await file.locator('html').getAttribute('lang'),lang==='en'?'en':'zh-CN');
    assert.deepEqual(await file.locator('.folio-card').evaluateAll(els=>els.map(e=>e.dataset.item)),picks);
    const rows=file.locator('.folio-card');
    for(let i=0;i<n;i++){
      const row=rows.nth(i),record=expected[i];
      assert.equal(await row.locator('h2').innerText(),record.name);assert.equal(await row.locator('.folio-evidence').innerText(),record.evidence);
      assert.ok((await row.innerText()).includes(record.text));assert.equal(await row.locator('.folio-links a').first().getAttribute('href'),new URL(record.link,'https://ttkk-tk.github.io').href);
      assert.equal(await row.locator('.folio-links a').last().getAttribute('href'),record.source);
    }
    assert.ok(await file.locator('.folio-card img').evaluateAll(imgs=>imgs.every(im=>im.complete&&im.naturalWidth>0&&im.src.startsWith('data:image/'))));
    assert.deepEqual(net,[]);await offline.close();
    // Exercise the print control itself; PDF generation below uses Chromium's actual print backend.
    await page.evaluate(()=>{window.__printCalls=0;window.print=()=>{window.__printCalls++;};});
    await page.locator('#print-list').click();await page.waitForFunction(()=>window.__printCalls===1);
    await page.emulateMedia({media:'print'});const count=Math.ceil(n/3);
    assert.equal(await page.locator('#show-paper .folio-sheet').count(),count);
    const physical=await page.locator('#show-paper .folio-sheet').evaluateAll(els=>els.map(sheet=>{
      const box=sheet.getBoundingClientRect(),footer=sheet.querySelector('footer').getBoundingClientRect();
      return {h:box.height,footer:footer.bottom-box.top,order:[...sheet.querySelectorAll('.folio-card')].map(c=>c.dataset.item)};
    }));
    assert.deepEqual(physical.flatMap(r=>r.order),picks);assert.ok(physical.every(s=>s.footer<=s.h&&s.h>1050));
    const pdf=join(root,name+'.pdf');await page.pdf({path:pdf,preferCSSPageSize:true,printBackground:true});
    const info=executable(process.env.PDFINFO_BIN||'pdfinfo',[pdf]);assert.equal(Number(info.match(/Pages:\s+(\d+)/)?.[1]),count);
    const size=info.match(/Page size:\s+([\d.]+)\s+x\s+([\d.]+)/);assert.ok(size&&Math.abs(Number(size[1])-595.28)<2&&Math.abs(Number(size[2])-841.89)<2,'A4 media box');
    const prefix=join(root,name+'-raster');executable(process.env.PDFTOPPM_BIN||'pdftoppm',['-r','150','-png',pdf,prefix]);
    for(let k=1;k<=count;k++)assert.equal(await scan(await readFile(prefix+'-'+k+'.png'),true),canonical,name+' actual PDF page '+k);
    manifest.push({name,canonical,pages:count,projects:expected.map(r=>r.name)});await page.emulateMedia({media:'screen'});
  }
  await page.locator('#print-qr').uncheck();
  assert.equal(await page.locator('#show-paper .folio-qr').count(),0);assert.equal(await page.locator('#qr-preview svg').count(),1);
  const noQR=join(root,'without-qr.pdf');await page.pdf({path:noQR,preferCSSPageSize:true,printBackground:true});
  const prefix=join(root,'no-qr');executable(process.env.PDFTOPPM_BIN||'pdftoppm',['-f','1','-l','1','-r','150','-png',noQR,prefix]);
  assert.equal(await scan(await readFile(prefix+'-1.png'),true),null);
  const noQRBook=(await save('save-book',join(root,'without-qr.html'))).toString('utf8');assert.doesNotMatch(noQRBook,/<svg\b/);
  await page.setViewportSize({width:320,height:700});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await checkLongShowcase({browser,page,scanner,root,base,save,scan,executable});
  await writeFile(join(root,'scans.json'),JSON.stringify(manifest,null,2));assert.deepEqual(errs,[]);
  console.log('Independent jsQR decoded 6 QR PNGs, 6 sharing posters and all 8 rasterized A4 pages. Exact public URLs, bilingual descriptions, 1/3/6 items, script-free books and narrow layouts passed.');
  console.log('Six maximum-length personal projects in each language fit at 320px and on 12 printed A4 pages. Their on-screen, printed and half-resolution poster codes all decoded.');
}finally{await browser?.close();server.close();}
