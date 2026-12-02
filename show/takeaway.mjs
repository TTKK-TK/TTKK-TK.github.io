import qrcode from './vendor/qrcode.mjs';

const publicSite='https://ttkk-tk.github.io';
const esc=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const words=(lang,zh,en)=>lang==='en'?en:zh;
export function publicShowURL(lang,items,step){
  if(!items.length)return null;
  const url=new URL(lang==='en'?'/show/en/':'/show/',publicSite);
  url.searchParams.set('pick',items.map(item=>item.id).join(','));
  url.searchParams.set('step',String(Math.max(0,Math.min(items.length-1,step??0))+1));
  return url.href;
}
function publicLink(value,record){
  const u=new URL(value,publicSite);
  const demo=u.origin===publicSite,source=u.origin==='https://github.com'&&u.pathname.startsWith('/TTKK-TK/');
  const ownerLink=record.id.startsWith('owner-') && [record.link,record.source,record.repository].includes(value) && u.protocol==='https:';
  if(!(demo||source||ownerLink)||u.username||u.password)throw Error('Unexpected public link');
  return u.href;
}
export function qrMatrix(value){
  const qr=qrcode(0,'M');qr.addData(value,'Byte');qr.make();
  const size=qr.getModuleCount();
  return Array.from({length:size},(_,r)=>Array.from({length:size},(_,c)=>qr.isDark(r,c)));
}
export function qrSvg(matrix,label){
  const side=matrix.length+8,runs=[];
  matrix.forEach((row,y)=>{
    for(let x=0;x<row.length;){
      if(!row[x]){x++;continue;}
      const start=x;while(x<row.length&&row[x])x++;
      runs.push('M'+(start+4)+' '+(y+4)+'h'+(x-start)+'v1h-'+(x-start)+'z');
    }
  });
  const density=side>64?' data-dense style="--qr-preview:'+side*2+'px;--qr-print:'+Math.max(34,side*.48)+'mm"':'';
  return '<svg xmlns="http://www.w3.org/2000/svg" class="folio-qr"'+density+' width="'+side+'" height="'+side+'" viewBox="0 0 '+side+' '+side+'" shape-rendering="crispEdges" role="img" aria-label="'+esc(label)+'"><rect width="'+side+'" height="'+side+'" fill="#fff"/><path d="'+runs.join('')+'" fill="#14271b"/></svg>';
}
export async function qrPng(matrix){
  const side=matrix.length+8,scale=Math.ceil(900/side),canvas=document.createElement('canvas');
  canvas.width=canvas.height=side*scale;const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas unavailable');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#14271b';
  matrix.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);}));
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG unavailable')),'image/png'));
}

const folioCSS=`
.folio-sheet{box-sizing:border-box;background:#fcfcf6;color:#1e3226;width:min(100%,820px);padding:clamp(20px,5vw,56px);margin:1.2rem auto;font:15px/1.48 "Segoe UI","Microsoft YaHei","PingFang SC",Arial,sans-serif}.folio-sheet *{box-sizing:border-box}.folio-head,.folio-footer,.folio-links{display:flex;align-items:center;justify-content:space-between;gap:1rem}.folio-head{padding-bottom:1rem;border-bottom:2px solid #38533c}.folio-head p,.folio-sheet h1,.folio-sheet h2,.folio-sheet p{margin:0}.folio-head h1{font-size:clamp(26px,5vw,44px);line-height:1.12;letter-spacing:-.045em;margin:.25rem 0}.folio-head p,.folio-footer,.folio-sub{color:#455b47}.folio-brand{font-size:.85em;font-weight:700;letter-spacing:.03em}.folio-qr{width:112px;height:112px;max-width:100%;flex:none}.folio-items{padding:0;margin:0;list-style:none}.folio-card{display:grid;grid-template-columns:minmax(140px,32%) minmax(0,1fr);align-items:center;gap:1rem;padding:1.05rem 0;border-bottom:1px solid #c4cfc0;break-inside:avoid}.folio-card img{display:block;width:100%;aspect-ratio:1.72;object-fit:contain;background:#eef1e8;border:1px solid #d0d8c9}.folio-sub{font-size:.78em}.folio-card h2{font-size:1.3em;line-height:1.2;margin:.15rem 0 .35rem;overflow-wrap:anywhere}.folio-evidence{border-left:2px solid #76915e;padding-left:.5rem;margin-top:.45rem!important;color:#38523b}.folio-links{justify-content:flex-start;flex-wrap:wrap;gap:.5rem 1rem;font-size:.84em;margin-top:.5rem}.folio-sheet a{color:#234c35;text-underline-offset:.18em}.folio-footer{font-size:.73em;align-items:flex-start;margin-top:1rem}.folio-footer a{overflow-wrap:anywhere;max-width:82%}.folio-footer span{white-space:nowrap}.folio-sheet[data-cards="1"] .folio-card{grid-template-columns:1fr}.folio-sheet[data-cards="1"] .folio-card img{max-height:300px}
@media screen and (max-width:550px){.folio-sheet{margin:.4rem auto}.folio-head .folio-qr{width:78px;height:78px}.folio-card{grid-template-columns:1fr;gap:.55rem}.folio-card img{max-height:185px}}
@page{size:A4 portrait;margin:0}
@media print{html,body{margin:0!important;padding:0!important;background:white!important}.folio-sheet{width:210mm;height:296.6mm;max-width:none;margin:0!important;padding:13mm 15mm 12mm;background:white;color:#172c1f;font:10.5pt/1.37 "Segoe UI","Microsoft YaHei","PingFang SC",Arial,sans-serif;display:flex;flex-direction:column;break-after:page;page-break-after:always;box-shadow:none;border:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}.folio-sheet:last-child{break-after:auto;page-break-after:auto}.folio-head{padding:0 0 5mm;gap:6mm;min-height:24mm}.folio-head h1{font-size:24pt;margin:1.5mm 0}.folio-head .folio-qr{width:34mm;height:34mm}.folio-items{flex:1}.folio-card{grid-template-columns:49mm minmax(0,1fr);padding:5mm 0;gap:6mm;min-height:49mm}.folio-card img{width:49mm;max-height:40mm;object-fit:contain}.folio-card h2{font-size:15pt}.folio-sheet[data-cards="1"] .folio-card{display:block}.folio-sheet[data-cards="1"] .folio-card img{width:100%;height:77mm;max-height:77mm;object-fit:contain;margin:3mm 0 7mm}.folio-footer{border-top:1px solid #aebba8;padding-top:3mm;margin-top:4mm}.folio-sheet a{color:#172e22}.folio-links{font-size:9pt}}
.folio-card>div{min-width:0;overflow-wrap:anywhere}
.folio-footer .short-address{display:none}
.folio-footer a span{white-space:normal}
@media screen{.folio-head:has([data-dense]){flex-wrap:wrap}.folio-head .folio-qr[data-dense]{width:var(--qr-preview);height:auto}}
@media print{
  .folio-head:has([data-dense]),.folio-sheet[data-long] .folio-footer{flex-shrink:0}
  .folio-head .folio-qr[data-dense]{width:var(--qr-print);height:var(--qr-print)}
  .folio-footer .short-address{display:inline}
  .folio-footer .short-address+.full-address{display:none}
  .folio-sheet[data-long] .folio-card{padding:3mm 0}
  .folio-sheet[data-long] .folio-card img{width:52mm;height:27mm;max-height:27mm;margin:2mm 0 4mm}
}
`;

// Long owner copy gets the full text width of one sheet. Short entries stay in groups of three.
function printGroups(items){
  const groups=[];
  for(const item of items){
    const long=item.id.startsWith('owner-')&&(item.text.length>180||item.name.length>48||item.title.length>76);
    let group=groups.at(-1);
    if(!group||long||group.long||group.items.length===3){group={items:[],long};groups.push(group);}
    group.items.push(item);
  }
  return groups;
}

export function renderSheets({items,lang,step,images,withQR=true,matrix}){
  if(items.length<1||items.length>6)throw Error('Select one to six projects');
  const t=(zh,en)=>words(lang,zh,en),share=publicShowURL(lang,items,step),current=Math.min(items.length-1,Math.max(0,step??0))+1;
  const qr=withQR?qrSvg(matrix||qrMatrix(share),t('扫码打开当前展示','Scan to open this showcase')):'';
  const footerLink=share.length>250
    ? '<span class="short-address">ttkk-tk.github.io/show/ · '+t('打开这份清单','Open this selection')+'</span><span class="full-address">'+esc(share)+'</span>'
    : esc(share);
  const groups=printGroups(items),pages=groups.length,html=[];
  let start=0;
  for(const [i,{items:group,long}] of groups.entries()){
    const cards=group.map((r,j)=>{
      const pic=images.get(r.id);if(!pic)throw Error('Missing thumbnail');
      const evidence=r.evidence?'<p class="folio-evidence">'+esc(r.evidence)+'</p>':'';
      const proofLabel=r.proofType==='source'?t('项目源码','Project source'):t('验证依据','Evidence');
      const proof=r.source!==r.link?'<a href="'+esc(publicLink(r.source,r))+'">'+proofLabel+'</a>':'';
      const repository=r.repository&&![r.link,r.source].includes(r.repository)
        ? '<a href="'+esc(publicLink(r.repository,r))+'">'+t('项目源码','Project source')+'</a>' : '';
      return '<li class="folio-card" data-item="'+esc(r.id)+'"><img src="'+esc(pic)+'" alt="'+esc(r.alt)+'"><div><p class="folio-sub">'+(start+j+1)+' / '+items.length+' · '+esc(r.title)+'</p><h2>'+esc(r.name)+'</h2><p>'+esc(r.text)+'</p>'+evidence+'<div class="folio-links"><a href="'+esc(publicLink(r.link,r))+'">'+t('打开作品','Open project')+'</a>'+proof+repository+'</div></div></li>';
    }).join('');
    html.push('<section class="folio-sheet" data-cards="'+group.length+'"'+(long?' data-long':'')+'><header class="folio-head"><div><p class="folio-brand">TTKK-TK</p><h1>'+t('自选作品展示册','Selected work')+'</h1><p>'+t('共 '+items.length+' 件作品，线上演示从第 '+current+' 件开始。',items.length+(items.length===1?' project':' projects')+' · The presentation opens at item '+current+'.')+'</p></div>'+qr+'</header><ol class="folio-items" start="'+(start+1)+'">'+cards+'</ol><footer class="folio-footer"><a href="'+esc(share)+'">'+footerLink+'</a><span>'+t('第 '+(i+1)+' / '+pages+' 页','Page '+(i+1)+' / '+pages)+'</span></footer></section>');
    start+=group.length;
  }
  return html.join('');
}
export function renderOfflineBook(options){
  for(const item of options.items)if(!/^data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/]+=*$/.test(options.images.get(item.id)||''))throw Error('Offline images must be embedded');
  const lang=options.lang==='en'?'en':'zh-CN',title=words(lang,'自选作品展示册','Selected work');
  return '<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+title+' · TTKK-TK</title><style>body{margin:0;background:#e5e9df}'+folioCSS+'</style></head><body><main>'+renderSheets(options)+'</main></body></html>\n';
}
const cache=new Map();
function embeddedImage(path){
  const url=new URL(path,location.origin);
  const galleryImage=/^\/assets\/(?:personal\/)?[\w-]+\.(?:jpe?g|webp|png)$/.test(url.pathname);
  const ownerImage=/^\/assets\/owner-projects\/(?:project-cover|[a-f0-9]{64})\.png$/.test(url.pathname);
  if(url.origin!==location.origin||!(galleryImage||ownerImage))throw Error('Unavailable local thumbnail');
  if(!cache.has(url.href)){
    const job=(async()=>{
      const res=await fetch(url.href,{cache:'force-cache',credentials:'same-origin'});if(!res.ok)throw Error('Thumbnail HTTP '+res.status);
      const type=url.pathname.endsWith('.webp')?'image/webp':url.pathname.endsWith('.png')?'image/png':'image/jpeg';
      const bytes=await res.arrayBuffer();if(!bytes.byteLength||bytes.byteLength>2*1024*1024)throw Error('Invalid thumbnail');
      return new Promise((yes,no)=>{const reader=new FileReader();reader.onload=()=>yes(String(reader.result));reader.onerror=()=>no(reader.error);reader.readAsDataURL(new Blob([bytes],{type}));});
    })().catch(error=>{cache.delete(url.href);throw error;});
    cache.set(url.href,job);
  }
  return cache.get(url.href);
}
function download(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

export function mountTakeaway(lang){
  const get=id=>document.getElementById(id),t=(zh,en)=>words(lang,zh,en),panel=get('takeaway');
  let current=null,matrix=[],key='',serial=0,posterURL='';
  const style=document.createElement('style');style.textContent=folioCSS;document.head.append(style);
  const sheets=document.createElement('div');sheets.id='show-paper';document.body.append(sheets);
  function paper(){
    if(!current?.items.length){sheets.replaceChildren();return;}
    const images=new Map(current.items.map(r=>[r.id,r.image]));
    sheets.innerHTML=renderSheets({...current,images,withQR:get('print-qr').checked,matrix});
  }
  function update(items,step){
    const next=publicShowURL(lang,items,step)||'';
    if(current&&next===key)return;
    serial++;key=next;current={items:[...items],lang,step};
    if(posterURL){URL.revokeObjectURL(posterURL);posterURL='';}
    get('poster-result').hidden=true;
    get('poster-image').removeAttribute('src');
    panel.hidden=!items.length;
    for(const button of document.querySelectorAll('[data-takeaway]'))button.disabled=!items.length;
    get('message').textContent='';document.querySelector('.share-fallback').hidden=true;
    if(!items.length){panel.open=false;sheets.replaceChildren();get('qr-preview').replaceChildren();return;}
    matrix=qrMatrix(next);get('qr-preview').innerHTML=qrSvg(matrix,t('公开展示二维码','Public showcase QR code'));
    get('public-link').href=next;get('public-link').textContent=next;
    get('take-summary').textContent=t('共 '+items.length+' 件，扫码从第 '+((step??0)+1)+' 件开始。',items.length+(items.length===1?' project':' projects')+' · Scan to begin at item '+((step??0)+1)+'.');
    paper();
  }
  const message=text=>{get('message').textContent=text;};
  for(const b of document.querySelectorAll('[data-takeaway]'))b.addEventListener('click',()=>{
    panel.open=true;panel.querySelector('summary').focus();panel.scrollIntoView({block:'nearest'});
  });
  get('copy-public').addEventListener('click',async()=>{
    const address=key;
    try{await navigator.clipboard.writeText(address);message(t('公开链接已复制。','Public link copied.'));}
    catch{document.querySelector('.share-fallback').hidden=false;get('share-url').value=address;get('share-url').focus();get('share-url').select();message(t('已选中网址，可以复制。','Address selected for copying.'));}
  });
  get('save-qr').addEventListener('click',async()=>{
    try{const active=current;const png=await qrPng(matrix);download(png,'TTKK-showcase-'+lang+'-'+active.items.length+'-qr.png');message(t('二维码 PNG 已生成。','QR PNG generated.'));}
    catch{message(t('二维码未能生成，请重试。','The QR image could not be generated. Try again.'));}
  });
  get('save-book').addEventListener('click',async()=>{
    const button=get('save-book'),active=current,stamp=serial,code=matrix,include=get('print-qr').checked;
    button.disabled=true;message(t('正在嵌入所选作品的缩略图…','Embedding the selected thumbnails…'));
    try{
      const images=new Map(await Promise.all(active.items.map(async r=>[r.id,await embeddedImage(r.image)])));
      if(stamp!==serial){message(t('清单已改变，请再次导出。','The selection changed. Export the updated list.'));return;}
      const html=renderOfflineBook({...active,images,withQR:include,matrix:code});
      download(new Blob([html],{type:'text/html;charset=utf-8'}),'TTKK-showcase-'+lang+'-'+active.items.length+'.html');
      message(t('离线展示册已生成。','Offline booklet generated.'));
    }catch{message(t('未能读取所选缩略图，请重新打开清单后再试。','A selected thumbnail could not be read. Reopen the list and try again.'));}
    finally{button.disabled=false;}
  });
  get('print-qr').addEventListener('change',paper);
  get('make-poster').addEventListener('click',async()=>{
    const button=get('make-poster'),active=current,stamp=serial,code=matrix;
    button.disabled=true;
    try{
      const {showcasePoster,posterDescription}=await import('./poster.mjs');
      const images=new Map(await Promise.all(active.items.map(async item=>[item.id,await embeddedImage(item.image)])));
      const blob=await showcasePoster({...active,images,matrix:code});
      if(stamp!==serial){message(t('清单已改变，请再次生成。','The selection changed. Generate the new poster.'));return;}
      if(posterURL)URL.revokeObjectURL(posterURL);
      posterURL=URL.createObjectURL(blob);
      const description=posterDescription(active.items,lang,publicShowURL(lang,active.items,active.step));
      get('poster-image').src=posterURL;
      get('poster-image').alt=description.split('\n').slice(0,-1).join(' ');
      get('poster-file').href=posterURL;
      get('poster-file').download='TTKK-showcase-'+lang+'-'+active.items.length+'.png';
      get('poster-description').value=description;
      get('poster-description').hidden=true;
      get('poster-result').hidden=false;
      message(t('海报已生成，可以保存或复制图片说明。','Poster ready. Save the image or copy its description.'));
    }catch{message(t('海报未能生成，请确认缩略图可以打开后重试。','The poster could not be generated. Check the thumbnails and try again.'));}
    finally{button.disabled=false;}
  });
  get('poster-copy').addEventListener('click',async()=>{
    const field=get('poster-description');
    try{await navigator.clipboard.writeText(field.value);message(t('图片说明已复制。','Image description copied.'));}
    catch{field.hidden=false;field.focus();field.select();}
  });
  get('print-list').addEventListener('click',async()=>{
    try{await Promise.all([...sheets.querySelectorAll('img')].map(img=>img.decode()));window.print();}
    catch{message(t('打印图片尚未完整载入，请重试。','The print images did not load completely. Try again.'));}
  });
  return update;
}
