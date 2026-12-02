import {localBenchPath} from '../lab/bench-link.mjs';
import {defaults,fromQuery,toQuery,renderPlate,selectLayers,settings,inks} from './plate.mjs';
import {makePrintPng} from './png.mjs';

const $=id=>document.getElementById(id),english=document.documentElement.lang==='en';
const text=(zh,en)=>english?en:zh;
const colors={moss:text('苔绿','Moss'),indigo:text('靛蓝','Indigo'),clay:text('陶红','Clay')};
let state=fromQuery(location.search),svg='',proofUrl='',pngUrl='',pending=0,running=false;
const filename=s=>'contour-press-'+s.ink+'-'+s.angle+'deg-'+(selectLayers(s.gap).length-1);
function draw(){
  pending=0;const current=state,count=selectLayers(current.gap).length-1;
  svg=renderPlate(current);
  const previous=proofUrl;proofUrl=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  $('proof').src=proofUrl;$('svg-save').href=proofUrl;$('svg-save').download=filename(current)+'.svg';
  if(previous)URL.revokeObjectURL(previous);
  const caption=colors[current.ink]+' · '+current.angle+'° · '+count+text(' 层',' bands');
  $('caption').textContent=caption;$('proof').alt=text('地形等高线版画。','Terrain contour print. ')+caption;
}
function apply(input,record=true){
  state=settings(input);$('angle').value=state.angle;$('angle-out').textContent=state.angle+'°';
  $('gap').value=state.gap;
  for(const radio of document.querySelectorAll('[name=ink]'))radio.checked=radio.value===state.ink;
  const local=new URL(location.href),other=new URL($('lang').href);local.search=toQuery(state).toString();other.search=local.search;
  $('lang').href=other.href;$('share').href=local.href;
  $('bench-1').href=localBenchPath('print',state);
  if(record)history.replaceState(null,'',local.href);
  if(!running)$('status').textContent='';
  $('manual').hidden=true;
  if(!pending)pending=requestAnimationFrame(draw);
}
function flush(){if(pending){cancelAnimationFrame(pending);draw();}}
$('angle').addEventListener('input',e=>apply({...state,angle:e.target.value}));
$('gap').addEventListener('change',e=>apply({...state,gap:e.target.value}));
for(const radio of document.querySelectorAll('[name=ink]'))radio.addEventListener('change',()=>apply({...state,ink:radio.value}));
$('settings').addEventListener('submit',e=>e.preventDefault());
$('reset').addEventListener('click',()=>apply(defaults));
$('svg-save').addEventListener('click',flush);
$('copy').addEventListener('click',async()=>{
  const link=$('share').href;
  try{await navigator.clipboard.writeText(link);$('status').textContent=text('参数链接已复制。','Settings link copied.');}
  catch{const input=$('manual');input.value=link;input.hidden=false;input.focus();input.select();$('status').textContent=text('已选中网址，可以复制。','URL selected for copying.');}
});
$('png-save').addEventListener('click',async()=>{
  if(running)return;flush();const capture=state,source=svg;
  running=true;$('png-save').disabled=true;$('status').textContent=text('正在生成 300 dpi PNG…','Rendering the 300 dpi PNG…');
  try{
    const png=await makePrintPng(source,inks[capture.ink].paper),old=pngUrl;pngUrl=URL.createObjectURL(png);
    const a=$('png-again');a.href=pngUrl;a.download=filename(capture)+'.png';a.hidden=false;a.click();
    if(old)URL.revokeObjectURL(old);
    $('status').textContent=text('已生成','Ready')+' · '+colors[capture.ink]+' · '+capture.angle+'° · 2480 × 3508 px';
  }catch{$('status').textContent=text('浏览器未能生成 PNG。当前版画仍可下载为 SVG。','This browser could not render the PNG. The current plate is still available as SVG.');}
  finally{running=false;$('png-save').disabled=false;}
});
window.addEventListener('popstate',()=>apply(fromQuery(location.search),false));
apply(state,false);flush();
for(const id of ['settings','png-save','sharing'])$(id).hidden=false;
