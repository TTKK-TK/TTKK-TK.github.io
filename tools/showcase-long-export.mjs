import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ownerLimits,ownerProjectViews} from './owner-projects.mjs';
import {renderShowcase} from './showcase.mjs';

function sized(start,body,end,count){
  return (start+body.repeat(count)).slice(0,count-end.length)+end;
}

// Intercept only the two generated HTML responses in this isolated page. No fixture is saved to the site.
function longProjects(){
  return Array.from({length:6},(_,i)=>{
    const account=('test'+i+'-').padEnd(39,'x'),repo=('fixture-'+i+'-').padEnd(100,'s');
    const tags=lang=>i%2===0?Array.from({length:ownerLimits.tags},(_,j)=>
      sized(String(j)+'-',lang==='en'?'wide-label-':'测试标签','',ownerLimits.tag)): [];
    return {source:'https://github.com/'+account+'/'+repo,
      zh:{title:sized('样例'+i,'长标题','ENDT'+i,ownerLimits.title),tags:tags('zh'),
        desc:sized('测量'+i,'高程图中的临时采样点和河流模型','ENDD'+i,ownerLimits.desc)},
      en:{title:sized('Project '+i+' ','Long instrument title ','ENDT'+i,ownerLimits.title),tags:tags('en'),
        desc:sized('Instrument '+i+' '+('Identifier').repeat(22)+' ',' An observed interval between events. ','ENDD'+i,ownerLimits.desc)}};
  });
}

export async function checkLongShowcase({browser,page,scanner,root,base,save,scan,executable,loadShell,rasterize=true}){
  const projects=longProjects();
  const ids=ownerProjectViews('en',projects).map(p=>p.id);
  await page.setViewportSize({width:320,height:750});
  await page.route(/\/show\/(?:en\/)?\?pick=/,async route=>{
    const lang=new URL(route.request().url()).pathname.includes('/en/')?'en':'zh';
    let html=renderShowcase(lang,projects);
    if(loadShell){
      const dataTag=/<script\b[^>]*\bid="show-data"[^>]*>[\s\S]*?<\/script>/;
      const shell=await loadShell(lang);
      assert.match(shell,dataTag);
      const fixture=html.match(dataTag);
      assert.ok(fixture);
      html=shell.replace(dataTag,()=>fixture[0]);
    }
    return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
  });
  // Record the actual poster draw calls, including text metrics, while executing the native canvas implementation.
  await page.addInitScript(()=>{
    window.posterInk=[];
    const fill=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,maxWidth){
      if(this.canvas.width===1080){
        const width=this.measureText(text).width;
        const left=this.textAlign==='right'?x-width:x;
        window.posterInk.push({text,left,right:left+width,y,height:this.canvas.height,maxWidth});
      }
      return fill.apply(this,arguments);
    };
  });
  for(const lang of ['zh','en']){
    const local=new URL('/show/'+(lang==='en'?'en/':''),base);
    local.searchParams.set('pick',ids.join(','));local.searchParams.set('step','4');
    const expected=new URL(local.pathname+local.search,'https://ttkk-tk.github.io').href;
    const dest=name=>join(root,'long-'+lang+'-'+name);
    await page.goto(local.href);
    await page.locator('#current-title').waitFor();
    const geometry=await page.evaluate(()=>{
      const slide=document.querySelector('.slide'),box=slide.getBoundingClientRect();
      const rects=['#category','#current-title','#description'].flatMap(id=>{
        const range=document.createRange();range.selectNodeContents(document.querySelector(id));
        return [...range.getClientRects()].map(r=>[r.left,r.right]);
      });
      return {viewport:innerWidth,width:document.documentElement.scrollWidth,visible:slide.clientWidth,
        contents:slide.scrollWidth,inside:rects.every(([l,r])=>l>=box.left&&r<=box.right+1)};
    });
    assert.ok(geometry.width<=geometry.viewport&&geometry.contents<=geometry.visible+1&&geometry.inside,JSON.stringify(geometry));
    await page.locator('#current-title').scrollIntoViewIfNeeded();
    await page.screenshot({path:dest('mobile.png')});
    await page.locator('#viewer [data-takeaway]').click();
    const preview=await page.locator('#qr-preview svg').screenshot({path:dest('preview.png')});
    assert.equal(await scan(preview),expected);
    const book=dest('book.html');await save('save-book',book);
    const offline=await browser.newContext({javaScriptEnabled:false,offline:true,viewport:{width:320,height:750}});
    try{
      const doc=await offline.newPage();await doc.goto(pathToFileURL(book).href);
      const cards=doc.locator('.folio-card');
      assert.equal(await cards.count(),6);
      for(const [index,record] of projects.entries()){
        const card=cards.nth(index);
        assert.equal(await card.locator('h2').textContent(),record[lang].title);
        assert.equal(await card.locator('h2+p').textContent(),record[lang].desc);
        assert.equal(await card.locator('a').count(),1);
        assert.equal(await card.locator('a').getAttribute('href'),record.source);
      }
      assert.ok(await doc.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }finally{await offline.close();}
    await page.locator('#make-poster').click();await page.locator('#poster-result').waitFor();
    const poster=await save('poster-file',dest('poster.png'));
    const ink=await page.evaluate(()=>window.posterInk);
    assert.ok(ink.length>20&&ink.every(t=>t.left>=-1&&t.right<=1081&&t.y>0&&t.y<t.height&&t.maxWidth===undefined),'poster glyph runs fit without forced horizontal compression');
    const painted=ink.map(x=>x.text.replace(/\s/g,'')).join('');
    for(const record of projects)for(const field of ['title','desc']){
      assert.ok(painted.includes(record[lang][field].replace(/\s/g,'')),'complete poster '+field);
    }
    // Share at half resolution: inspect the final 700 source pixels and decode the actual downloaded pixels.
    const thumbnailCode=await scanner.evaluate(async b64=>{
      const im=new Image();im.src='data:image/png;base64,'+b64;await im.decode();
      const c=document.createElement('canvas');c.width=im.width/2;c.height=350;
      const ctx=c.getContext('2d');ctx.drawImage(im,0,im.height-700,im.width,700,0,0,c.width,c.height);
      const pixels=ctx.getImageData(0,0,c.width,c.height);
      return window.jsQR(pixels.data,c.width,c.height,{inversionAttempts:'dontInvert'})?.data;
    },poster.toString('base64'));
    assert.equal(thumbnailCode,expected,'half-size poster QR');
    await page.emulateMedia({media:'print'});
    const sheets=await page.locator('#show-paper .folio-sheet').evaluateAll(els=>els.map(s=>{
      const box=s.getBoundingClientRect(),footer=s.querySelector('footer').getBoundingClientRect();
      const qr=s.querySelector('.folio-qr').getBoundingClientRect();
      const range=document.createRange();range.selectNodeContents(s.querySelector('.folio-card>div'));
      return {id:s.querySelector('.folio-card').dataset.item,normal:s.scrollHeight<=Math.ceil(box.height)&&qr.top>=box.top&&qr.bottom<footer.top,
        inside:[...range.getClientRects()].every(r=>r.left>=box.left&&r.right<=box.right+1&&r.bottom<footer.top&&r.top>=box.top)};
    }));
    assert.deepEqual(sheets.map(r=>r.id),ids);assert.ok(sheets.every(r=>r.normal&&r.inside),'sheet text fits inside physical A4 before footer');
    const pdf=dest('book.pdf');await page.pdf({path:pdf,preferCSSPageSize:true,printBackground:true});
    assert.equal((await readFile(pdf)).subarray(0,5).toString(),'%PDF-');
    if(rasterize){
      const info=executable(process.env.PDFINFO_BIN||'pdfinfo',[pdf]);assert.match(info,/Pages:\s+6\b/);
      const prefix=dest('page');executable(process.env.PDFTOPPM_BIN||'pdftoppm',['-r','150','-png',pdf,prefix]);
      for(let n=1;n<=6;n++)assert.equal(await scan(await readFile(prefix+'-'+n+'.png'),true),expected,'physical '+lang+' page '+n);
    }
    await page.emulateMedia({media:'screen'});
  }
}
