import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {checkLongShowcase} from '../tools/showcase-long-export.mjs';

const publicSite = 'https://ttkk-tk.github.io';

async function checkAtlas({page, open, download}) {
  for (const lang of ['zh','en']) {
    const res = await page.request.get(new URL('/atlas/default-' + lang + '.svg', page.url()).href);
    assert.equal(res.status(), 200);
    assert.match(res.headers()['content-type'], /image\/svg\+xml/);
    await open(lang === 'zh' ? '/atlas/' : '/atlas/en/');
    for (const source of [await res.text(), (await download('svg')).toString('utf8')]) {
      const decoded = await page.evaluate(async svg => {
        const doc = new DOMParser().parseFromString(svg,'image/svg+xml');
        if (doc.querySelector('parsererror') || !doc.querySelector('path')) return false;
        const url = URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
        try {
          const image = new Image();
          image.src = url;
          await image.decode();
          return image.naturalWidth > 0 && image.naturalHeight > 0;
        } finally { URL.revokeObjectURL(url); }
      }, source);
      assert.ok(decoded, lang + ' standalone SVG');
    }
  }
}

async function checkFilms({page, open, site}) {
  for (const [route,file,duration] of [
    ['/tour/', 'tour/three-tools.mp4', 27],
    ['/tour/en/site/', 'tour/site/walk.mp4', 20],
  ]) {
    await open(route + '?format=mp4');
    const response = await page.request.get(new URL('/'+file,page.url()).href,{headers:{Range:'bytes=0-15'}});
    assert.equal(response.status(),206);
    assert.equal((await response.body()).subarray(4,8).toString(),'ftyp');
    const video = page.locator('video');
    if (await video.evaluate(v=>v.canPlayType('video/mp4; codecs="avc1.64001f"'))) {
      await page.waitForFunction(()=>document.querySelector('video').readyState >= 1);
      assert.equal(Math.round(await video.evaluate(v=>v.duration)),duration);
      assert.ok((await video.evaluate(v=>v.currentSrc)).endsWith('/'+file));
      await page.locator('.seek').nth(1).click();
      await page.waitForFunction(()=>{const v=document.querySelector('video');return !v.paused && v.currentTime>2 && v.readyState>=2;});
    } else {
      const frame = execFileSync('ffmpeg',['-v','error','-ss','1','-i',join(site,file),
        '-map','0:v:0','-frames:v','1','-f','framemd5','-'],{encoding:'utf8',windowsHide:true});
      assert.match(frame,/^0,.*[0-9a-f]{32}$/m,'Decode one real H.264 frame');
      console.log('Decoded a packaged H.264 frame with FFmpeg because this Chromium does not advertise AVC:', file);
    }
  }
}

async function checkRecord({browser, context, page, open, download, root}) {
  for (const lang of ['zh','en']) {
    await open(lang==='zh' ? '/bench/?case=water&gate=5' : '/bench/en/?case=water&gate=5');
    await page.waitForFunction(()=>!document.querySelector('#all').disabled);
    assert.equal(await page.locator('#input-gate').inputValue(),'5');
    const shared = new URL(await page.locator('#case-address').getAttribute('href'));
    assert.equal(shared.origin,publicSite);
    assert.equal(shared.searchParams.get('gate'),'5');
    assert.ok(await page.locator('#download-record').isDisabled());
    await context.setOffline(true);
    try {
      await page.locator('#all').click();
      await page.waitForFunction(()=>!document.querySelector('#all').disabled);
      const report = JSON.parse(await download('download'));
      assert.equal(report.cases.find(c=>c.caseId==='water').input.gate,5);
      const path = join(root,'bench-'+lang+'.html');
      await writeFile(path,await download('download-record'));
      const reader = await browser.newContext({javaScriptEnabled:false,offline:true,viewport:{width:320,height:640}});
      try {
        const doc = await reader.newPage();
        await doc.goto(pathToFileURL(path).href);
        assert.equal(await doc.locator('article[data-state=pass]').count(),6);
        assert.equal(await doc.locator('tr[data-match=true]').count(),33);
        assert.equal(await doc.locator('script,iframe,link').count(),0);
        assert.equal(await doc.locator('#case-water .replay').getAttribute('href'),shared.href);
        assert.ok(await doc.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        const pdf = await doc.pdf({preferCSSPageSize:true,printBackground:true});
        assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
      } finally { await reader.close(); }
    } finally { await context.setOffline(false); }
  }
}

async function checkSources({page, open}) {
  await open('/find/');
  await page.locator('#term').fill('filled[next] = z[next]');
  const line = page.locator('a[href$="#water-code-L122"]').first();
  await line.click();
  assert.equal(new URL(page.url()).hash,'#water-code-L122');
  assert.ok(await page.locator('#water').evaluate(el=>el.open));
  assert.match(await page.locator('#water-code-L122').innerText(),/filled\[next\]/);
  await page.locator('#other').click();
  assert.match(page.url(),/\/code\/en\/#water-code-L122$/);
  assert.ok(await page.locator('#water').evaluate(el=>el.open));
}

export async function checkCurrent(options) {
  const {page,site,open,download}=options;
  const root=await mkdtemp(join(tmpdir(),'portable-site-exports-'));
  try {
    await checkAtlas(options);
    await checkFilms(options);
    await checkRecord({...options,root});
    await checkSources(options);
    await open('/routes/');
    await page.locator('[data-preset=cut]').click();
    await page.locator('#repair-plans button').click();
    assert.equal(await page.locator('#latency').innerText(),'10');
    // Run the same maximum-length bilingual records as the dedicated showcase CI.
    // The page shell, modules, fonts and image are served by the extracted native package.
    const rasterize=process.platform==='linux'||Boolean(process.env.PORTABLE_PDFTOPPM_BIN);
    await checkLongShowcase({...options,root,base:new URL(options.base).origin,rasterize,
      loadShell:lang=>readFile(join(site,'show',lang==='en'?'en':'','index.html'),'utf8'),
      save:async(id,path)=>{const bytes=await download(id);await writeFile(path,bytes);return bytes;},
      executable:(cmd,args)=>execFileSync(cmd==='pdftoppm'?(process.env.PORTABLE_PDFTOPPM_BIN||cmd):cmd,
        args,{encoding:'utf8',windowsHide:true}),
    });
    console.log('PASS 1.2: native MP4s, four standalone SVG decodes, six-case reports and replay URLs in both languages, source-line search, network repair, 320px long posters and printable booklets.' +
      (rasterize?' Decoded the QR on all 12 printed long-case pages.':' Both six-sheet booklets generated as PDF; raster decoding runs on Linux.'));
  } finally { await rm(root,{recursive:true,force:true}); }
}
