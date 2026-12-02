const width = 1080;
const margin = 64;
const font = 'Bricolage, "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';

function wrap(context, text, space, locale) {
  const segments = typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter(locale, {granularity:'word'}).segment(text)].map(x => x.segment)
    : [...text];
  const lines=[];
  let line='';
  for(const segment of segments){
    if(line && context.measureText(line+segment).width>space){
      lines.push(line.trimEnd());line='';
    }
    if(!line && !segment.trim()) continue;
    if(context.measureText(segment).width<=space){line+=segment;continue;}
    for(const letter of segment){
      if(line&&context.measureText(line+letter).width>space){lines.push(line);line='';}
      line+=letter;
    }
  }
  if(line.trim()) lines.push(line.trimEnd());
  return lines;
}

function stampQR(context,matrix,left,top,maxSize){
  const side=matrix.length+8, scale=Math.floor(maxSize/side);
  context.fillStyle='#fff';context.fillRect(left,top,scale*side,scale*side);
  context.fillStyle='#152a1e';
  matrix.forEach((row,y)=>row.forEach((dark,x)=>{
    if(dark) context.fillRect(left+(x+4)*scale,top+(y+4)*scale,scale,scale);
  }));
}

async function decodeThumbnail(url){
  const image=new Image();
  image.src=url;
  await image.decode();
  return image;
}
export async function showcasePoster({items,lang,step,images,matrix}){
  if(!items.length||items.length>6)throw Error('Expected one to six projects');
  const en=lang==='en';
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('Canvas unavailable');
  await document.fonts.ready;
  const pictures=await Promise.all(items.map(item=>decodeThumbnail(images.get(item.id))));
  const textX=margin+242;
  const available=width-margin-textX;
  const rows=items.map(item=>{
    ctx.font='720 42px '+font;
    const title=wrap(ctx,item.name,available,lang);
    ctx.font='440 28px '+font;
    const evidence=wrap(ctx,item.evidence||item.text,available,lang);
    return {title,evidence,height:Math.max(212,68+title.length*48+evidence.length*39+24)};
  });
  const header=225;
  const footer=270;
  canvas.width=width;canvas.height=header+footer+rows.reduce((sum,row)=>sum+row.height,0);
  ctx.fillStyle='#f8f8f0';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#193426';ctx.fillRect(0,0,width,header);
  ctx.fillStyle='#d3e98f';ctx.font='730 32px '+font;ctx.fillText('TTKK-TK',margin,62);
  ctx.fillStyle='#f5f8e9';ctx.font='740 69px '+font;
  ctx.fillText(en?'Selected work':'我的展示清单',margin,157);
  ctx.textAlign='right';ctx.font='550 26px '+font;
  ctx.fillText(en?items.length+(items.length===1?' project':' projects'):items.length+' 件作品',width-margin,160);
  ctx.textAlign='left';
  let y=header;
  rows.forEach((row,i)=>{
    const item=items[i],picture=pictures[i];
    const box={x:margin,y:y+(row.height-156)/2,w:207,h:156};
    ctx.fillStyle='#e4eadc';ctx.fillRect(box.x,box.y,box.w,box.h);
    const zoom=Math.min(box.w/picture.naturalWidth,box.h/picture.naturalHeight);
    const w=picture.naturalWidth*zoom,h=picture.naturalHeight*zoom;
    ctx.drawImage(picture,box.x+(box.w-w)/2,box.y+(box.h-h)/2,w,h);
    ctx.fillStyle='#4a644d';ctx.font='600 23px '+font;
    ctx.fillText(String(i+1).padStart(2,'0')+'  /  '+item.title,textX,y+42,available);
    let baseline=y+95;
    ctx.fillStyle='#1d3626';ctx.font='720 42px '+font;
    for(const text of row.title){ctx.fillText(text,textX,baseline);baseline+=48;}
    ctx.fillStyle='#344f3b';ctx.font='440 28px '+font;baseline-=7;
    for(const text of row.evidence){ctx.fillText(text,textX,baseline);baseline+=39;}
    y+=row.height;
    ctx.strokeStyle='#b8c6b1';ctx.beginPath();ctx.moveTo(margin,y);ctx.lineTo(width-margin,y);ctx.stroke();
  });
  ctx.fillStyle='#e8eddf';ctx.fillRect(0,y,width,footer);
  stampQR(ctx,matrix,margin,Math.round(y+32),205);
  const labelX=margin+240;
  ctx.fillStyle='#263f2d';ctx.font='700 34px '+font;
  ctx.fillText(en?'Scan to open the showcase':'扫码打开这份展示清单',labelX,y+89);
  ctx.font='500 26px '+font;ctx.fillStyle='#466049';
  ctx.fillText(en?'Starts on project '+((step??0)+1):'从第 '+((step??0)+1)+' 件作品开始',labelX,y+145);
  ctx.font='600 25px '+font;ctx.fillText('ttkk-tk.github.io',labelX,y+193);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG export failed')),'image/png'));
}
export function posterDescription(items,lang,url){
  return ['TTKK-TK · '+(lang==='en'?'Selected work':'自选展示清单'),
    ...items.map((item,i)=>(i+1)+'. '+item.name+' — '+(item.evidence||item.text)),url].join('\n');
}
