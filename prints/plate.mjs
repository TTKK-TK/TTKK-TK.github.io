import {terrainRelief,terrainResolution} from '../assets/personal-terrain.mjs';
import {em,glyphs,fontLicense} from './lettering.mjs';

export const inks=Object.freeze({
  moss:{paper:'#f6f2dc',ink:'#244e39',name:'Moss'},
  indigo:{paper:'#f1efe8',ink:'#293d72',name:'Indigo'},
  clay:{paper:'#f6ead8',ink:'#8c392b',name:'Clay'},
});
export const defaults=Object.freeze({angle:315,gap:2,ink:'moss'});
export const paper=Object.freeze({width:840,height:1188,pixelWidth:2480,pixelHeight:3508});
export function settings(input={}){
  const raw=input.angle;
  const angle=raw===null||raw===undefined||String(raw).trim()===''?NaN:Number(raw);
  const gap=Number(input.gap);
  return {angle:Number.isFinite(angle)?((Math.round(angle/15)*15%360)+360)%360:defaults.angle,
    gap:[1,2,3].includes(gap)?gap:defaults.gap,ink:Object.hasOwn(inks,input.ink)?input.ink:defaults.ink};
}
export function fromQuery(query){
  const p=new URLSearchParams(query);
  return settings({angle:p.get('a'),gap:p.get('gap'),ink:p.get('ink')});
}
export function toQuery(input){
  const s=settings(input),p=new URLSearchParams();
  if(s.angle!==defaults.angle)p.set('a',s.angle);
  if(s.gap!==defaults.gap)p.set('gap',s.gap);
  if(s.ink!==defaults.ink)p.set('ink',s.ink);
  return p;
}
const escapeXml=s=>String(s).replace(/[<>&"]/g,ch=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[ch]);
const fmt=x=>Number(x.toFixed(2));
function tone(paperColor,inkColor,t){
  return '#'+[1,3,5].map(i=>{
    const a=parseInt(paperColor.slice(i,i+2),16),b=parseInt(inkColor.slice(i,i+2),16);
    return Math.round(a*(1-t)+b*t).toString(16).padStart(2,'0');
  }).join('');
}
// Coarser editions retain measured contour footprints. The top of each printed
// slab meets the next selected plane; the final slab always reaches the original summit.
export function selectLayers(gap){
  const all=terrainRelief().layers,terrain=all.filter(l=>l.lo>=0);
  const selected=terrain.filter((_,index)=>index%gap===0);
  const base={lo:all[0].lo,hi:0,rings:all[0].rings,base:true};
  return [base,...selected.map((l,i)=>({lo:l.lo,hi:selected[i+1]?.lo??terrain.at(-1).hi,rings:l.rings,base:false}))];
}

function camera(angle,levels){
  const az=angle*Math.PI/180,co=Math.cos(az),si=Math.sin(az);
  const pitch=.58,up=Math.cos(pitch),flat=Math.sin(pitch);
  const project=(p,z)=>[p[0]*co-p[1]*si,(p[0]*si+p[1]*co)*flat-z*up];
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
  for(const layer of levels)for(const ring of layer.rings)for(const p of ring){
    const [x,y]=project(p,layer.hi);
    xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);
    ymin=Math.min(ymin,y);ymax=Math.max(ymax,y+(layer.hi-layer.lo)*up);
  }
  const scale=Math.min(694/(xmax-xmin),548/(ymax-ymin));
  const cx=420-(xmin+xmax)*scale/2,cy=548-(ymin+ymax)*scale/2;
  return {co,si,drop:(hi,lo)=>(hi-lo)*up*scale,point:(p,z)=>{const [x,y]=project(p,z);return [cx+x*scale,cy+y*scale];}};
}
function sequence(points){
  return points.map(p=>fmt(p[0])+' '+fmt(p[1])).join(' ');
}
function artwork(levels,view,swatch){
  const blend=t=>tone(swatch.paper,swatch.ink,t);
  const defs=[],output=[];
  for(const [index,layer] of levels.entries()){
    const footprints=[],walls=[[],[],[],[]],drop=view.drop(layer.hi,layer.lo);
    const fraction=index/(levels.length-1);
    for(const ring of layer.rings){
      const xy=ring.map(p=>view.point(p,layer.hi));
      footprints.push('M'+sequence(xy)+'Z');
      let run=[],bucket=-1;
      function finish(){
        if(run.length<2)return;
        const lower=run.slice().reverse().map(([x,y])=>[x,y+drop]);
        walls[bucket].push('M'+sequence([...run,...lower])+'Z');run=[];
      }
      for(let k=0;k<ring.length;k++){
        const j=(k+1)%ring.length,dx=ring[j][0]-ring[k][0],dy=ring[j][1]-ring[k][1];
        const len=Math.hypot(dx,dy);
        if(!len)continue;
        // CCW boundaries have their outward normal to the right.
        const visible=dy*view.si-dx*view.co>0;
        const light=(dy*.65+dx*.76)/len;
        const next=visible?Math.min(3,Math.max(0,Math.floor((light+1)*2))):-1;
        if(next!==bucket){finish();bucket=next;}
        if(bucket>=0){if(!run.length)run.push(xy[k]);run.push(xy[j]);}
      }
      finish();
    }
    for(const [bucket,pieces] of walls.entries())if(pieces.length){
      const id='w'+index+'-'+bucket;
      defs.push('<path id="'+id+'" d="'+pieces.join('')+'"/>');
      const darkness=layer.base?.83+(.13-.045*bucket):.65+.21*(1-fraction)-.115*bucket;
      output.push('<use href="#'+id+'" fill="'+blend(darkness)+'" stroke="'+blend(darkness)+'" stroke-width=".28" stroke-linejoin="round"/>');
      if(bucket<2)output.push('<use href="#'+id+'" fill="url(#hatch)" opacity=".34"/>');
    }
    const id='c'+index,face=layer.base?.65:.14+.40*(1-fraction);
    defs.push('<path id="'+id+'" d="'+footprints.join('')+'"/>');
    output.push('<use href="#'+id+'" fill="'+blend(face)+'" fill-rule="evenodd" stroke="'+blend(.76-.18*fraction)+'" stroke-width=".79" stroke-linejoin="round"/>');
  }
  return {defs:defs.join(''),body:output.join('')};
}

// All type is outlined from the site's OFL-licensed Bricolage. SVG consumers
// need neither installed fonts nor network access. One outline is reused per letter.
export function renderPlate(input={}){
  const state=settings(input),swatch=inks[state.ink],levels=selectLayers(state.gap);
  const art=artwork(levels,camera(state.angle,levels),swatch),used=new Set();
  function label(str,x,y,size,{anchor='start',tracking=0}={}){
    const chars=[...str],adv=ch=>glyphs[ch][0]*size/em;
    const width=chars.reduce((sum,ch)=>sum+adv(ch),0)+Math.max(0,chars.length-1)*tracking;
    let offset=anchor==='end'?x-width:anchor==='middle'?x-width/2:x;
    const paths=[];
    for(const ch of chars){
      used.add(ch);
      if(ch!==' ')paths.push('<use href="#g'+ch.codePointAt(0)+'" transform="translate('+fmt(offset)+' '+y+') scale('+size/em+' '+(-size/em)+')"/>');
      offset+=adv(ch)+tracking;
    }
    return '<g aria-label="'+escapeXml(str)+'">'+paths.join('')+'</g>';
  }
  const count=levels.length-1, ink=swatch.ink,p=swatch.paper;
  const labels=[
    label('TTKK-TK',62,75,20,{tracking:.4}),label('TERRAIN STUDY / 01',778,75,14,{anchor:'end',tracking:1.8}),
    label('Contour Press',58,185,87,{tracking:-3.4}),
    label('AZIMUTH',62,955,15,{tracking:1.4}),label('CONTOURS',323,955,15,{tracking:1.4}),label('INK',580,955,15,{tracking:1.4}),
    label(String(state.angle)+'°',60,1012,49,{tracking:-1.7}),
    label(String(count),321,1012,49,{tracking:-1.7}),label(swatch.name,578,1012,49,{tracking:-1.7}),
    label('GRID  '+terrainResolution+' × '+terrainResolution,62,1120,17,{tracking:.5}),
    label('A4  /  210 × 297 mm',778,1120,16,{anchor:'end',tracking:.3}),
  ].join('');
  const glyphDefs=[...used].filter(ch=>ch!==' ').sort().map(ch=>'<path id="g'+ch.codePointAt(0)+'" d="'+glyphs[ch][1]+'"/>').join('');
  const marks=[[62,242],[778,242],[62,858],[778,858]].map(([x,y])=>'M'+(x-5)+' '+y+'h10M'+x+' '+(y-5)+'v10').join('');
  const strip=Array.from({length:9},(_,i)=>'<rect x="'+(349+i*16)+'" y="1107" width="14" height="11" fill="'+tone(p,ink,(i+1)/9)+'"/>').join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 840 1188" role="img" aria-labelledby="plate-title plate-desc">'+
   '<title id="plate-title">Contour Press — '+swatch.name+'</title><desc id="plate-desc">Orthographic print of the 57 by 57 homepage terrain. Azimuth '+state.angle+' degrees, '+count+' contour bands.</desc>'+
   '<metadata>'+escapeXml(fontLicense)+'</metadata><defs><pattern id="hatch" patternUnits="userSpaceOnUse" width="4.4" height="4.4" patternTransform="rotate(28)"><path d="M0 0V4.4" stroke="'+p+'" stroke-width="1"/></pattern>'+glyphDefs+art.defs+'</defs>'+
   '<rect width="840" height="1188" fill="'+p+'"/><g fill="'+ink+'">'+labels+'</g>'+
   '<path d="M62 99H778M62 912H778M62 1060H778" stroke="'+ink+'" stroke-width="1.3"/>'+
   '<path d="'+marks+'" stroke="'+ink+'" stroke-width="1" opacity=".65"/>'+
   '<g id="terrain">'+art.body+'</g>'+strip+'</svg>\n';
}
