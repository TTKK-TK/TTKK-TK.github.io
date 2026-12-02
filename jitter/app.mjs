import {fromQuery,toQuery,settings,packetCount,musicMs,network,evaluate,soundtrack,reconstruct,wav,csv,sampleAsset} from './model.mjs';
import {Audition,NativeAudition} from './transport.mjs';
import {localBenchPath} from '../lab/bench-link.mjs';

const $=id=>document.getElementById(id),en=document.documentElement.lang==='en',t=(zh,english)=>en?english:zh;
const narrow=matchMedia('(max-width:600px)'),svgNS='http://www.w3.org/2000/svg';
const statusText={onTime:t('按时','on time'),late:t('迟到','late'),lost:t('丢失','lost')};
const colors={onTime:'#88bd98',late:'#e9aa69',lost:'url(#missing-hatch)'};
const source=soundtrack();
let conf=fromQuery(location.search),run,urls=[],activePacket=initialPacket(),chartWidth=780,playLabel='';
function initialPacket(){const n=Number(new URLSearchParams(location.search).get('p'));return Number.isInteger(n)&&n>=1&&n<=packetCount?n:3;}
function mark(tag,attrs,label){const node=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));if(label!==undefined)node.textContent=label;return node;}
const xStart=34;
function xAt(relative){return xStart+relative*(chartWidth-xStart-14);}
function moveLine(id,x){const el=$(id);el.setAttribute('x1',x);el.setAttribute('x2',x);el.setAttribute('y1',9);el.setAttribute('y2',204);}
function updateAudio({track,playing,waiting,musicalMs,peak}){
  const name=track.toUpperCase();$('pause').disabled=!playing;
  $('level').style.transform='scaleX('+Math.min(1,peak*1.9)+')';
  $('level').dataset.peak=peak.toFixed(4);
  $('clock').textContent=(musicalMs/1000).toFixed(2)+' / 4.80 s';
  $('playhead').setAttribute('visibility',playing?'visible':'hidden');
  if(playing)moveLine('playhead',xAt(musicalMs/musicMs));
  let label;
  if(waiting)label=t('正在等待通道 ','Waiting for channel ')+name;
  else if(playing)label=t('正在试听 ','Playing ')+name+t('。点另一通道可对齐切换。','. Select the other track to switch in sync.');
  else if(musicalMs>=musicMs)label=t('播放完毕。','Playback complete.');
  else if(musicalMs>0)label=t('已暂停 · ','Paused · ')+name;
  else label=t('试听中切换 A/B 会对齐到同一个音符。','Switching A/B during playback keeps the musical position aligned.');
  if(label!==playLabel){$('play-status').textContent=label;playLabel=label;}
}
const nativeSample=track=>{const asset=sampleAsset(conf.profile,conf[track]);return {url:new URL('./samples/'+asset.file,import.meta.url).href,skip:asset.skipMs/1000};};
const audition=(window.AudioContext||window.webkitAudioContext)?new Audition(updateAudio):new NativeAudition(updateAudio,nativeSample);

function plot(){
  chartWidth=narrow.matches?360:780;const w=chartWidth,items=[],y=ms=>135-ms*.75;
  $('plot').setAttribute('viewBox','0 0 '+w+' 231');
  const defs=mark('defs',{}),pat=mark('pattern',{id:'missing-hatch',patternUnits:'userSpaceOnUse',width:4,height:4});
  pat.append(mark('rect',{width:4,height:4,fill:'#885459'}),mark('path',{d:'M-1 1L1 -1 M0 4L4 0 M3 5L5 3',stroke:'#f8dfd5','stroke-width':1}));defs.append(pat);items.push(defs);
  for(const axis of [0,40,80,120,160])items.push(mark('line',{class:'tick',x1:xStart,y1:y(axis),x2:w-14,y2:y(axis)}),mark('text',{x:xStart-5,y:y(axis)+4,'text-anchor':'end'},axis));
  const cell=(w-xStart-14)/packetCount,center=i=>xAt((i+.5)/packetCount);
  const points=[];let start=true;
  run.packets.forEach((p,i)=>{
    if(p.arrivalMs===null){start=true;items.push(mark('text',{x:center(i),y:141,'text-anchor':'middle'},'×'));return;}
    points.push((start?'M':'L')+center(i).toFixed(2)+' '+y(p.arrivalMs-p.sendMs).toFixed(2));start=false;
  });
  items.push(mark('path',{d:points.join(' '),class:'trace'}));
  for(const k of ['a','b']){
    const val=conf[k],height=y(val);
    items.push(mark('line',{class:'threshold-'+k,x1:xStart,y1:height,x2:w-14,y2:height}));
    if(k==='a'&&conf.a===conf.b)continue;
    const label=conf.a===conf.b?'A/B':k.toUpperCase();
    const x=k==='a'?xStart+4:w-17;
    items.push(mark('text',{x,y:Math.max(10,height-3),'text-anchor':k==='a'?'start':'end',style:'font-weight:700;stroke:#16392f;stroke-width:2.5px;paint-order:stroke fill'},label+' '+val));
    }
  for(const [k,top] of [['a',155],['b',181]]){
    items.push(mark('text',{x:15,y:top+13,'text-anchor':'middle',style:'font-weight:750'},k.toUpperCase()));
    for(const [i,p] of run[k].rows.entries())items.push(mark('rect',{x:xAt(i/packetCount).toFixed(3),y:top,width:Math.max(1,cell-(narrow.matches?.18:.55)).toFixed(3),height:17,fill:colors[p.status]}));
  }
  for(const sec of [0,1.2,2.4,3.6,4.8])items.push(mark('text',{x:xAt(sec/4.8),y:220,'text-anchor':sec===0?'start':sec===4.8?'end':'middle'},sec.toFixed(1)+' s'));
  $('scope-lines').replaceChildren(...items);moveLine('cursor',center(activePacket-1));
  $('plot-desc').textContent=t('白线为单程延迟；A 与 B 是各自的截止线。','The white line is one-way delay. A and B mark their respective thresholds.')+' A '+conf.a+' ms, B '+conf.b+' ms. '+t('下方两行显示每个包是否进入录音。','The two lower rows show each packet’s fate.');
}
function inspect(){
  const i=activePacket-1,pa=run.a.rows[i],pb=run.b.rows[i];
  $('packet').value=activePacket;$('packet-id').textContent=activePacket;
  const when=pa.arrivalMs===null?t('未到达','no arrival'):t('到达 ','arrived ')+pa.arrivalMs+' ms';
  $('packet-info').textContent='#'+activePacket+' · '+t('发送 ','sent ')+pa.sendMs+' ms · '+when+' · A '+pa.deadlineMs+' ms ('+statusText[pa.status]+') · B '+pb.deadlineMs+' ms ('+statusText[pb.status]+')';
  moveLine('cursor',xAt((i+.5)/packetCount));
}
function links(store){
  $('bench-1').href=localBenchPath('audio',{profile:conf.profile,buffer:conf.a,packet:activePacket});
  $('bench-2').href=localBenchPath('audio',{profile:conf.profile,buffer:conf.b,packet:activePacket});
  const query=toQuery(conf);if(activePacket!==3)query.set('p',activePacket);
  const local=new URL(location.href),other=new URL($('lang').href);local.search=query.toString();other.search=local.search;
  $('lang').href=other.href;$('share').href=local.href;if(store)history.replaceState(null,'',local.href);
  $('manual').hidden=true;$('copy-status').textContent='';
}
function exportsForRun(){
  const old=urls;urls=[];
  for(const [id,bytes,type,filename] of [
    ['wav-a',wav(run.pcmA),'audio/wav','switchback-'+conf.profile+'-a'+conf.a+'ms.wav'],
    ['wav-b',wav(run.pcmB),'audio/wav','switchback-'+conf.profile+'-b'+conf.b+'ms.wav'],
    ['csv',csv(run.a,run.b),'text/csv;charset=utf-8','switchback-'+conf.profile+'-a'+conf.a+'-b'+conf.b+'.csv']]){
    const url=URL.createObjectURL(new Blob([bytes],{type}));urls.push(url);$(id).href=url;$(id).download=filename;
  }
  old.forEach(url=>URL.revokeObjectURL(url));
}
function apply(input,store=true){
  conf=settings(input);const packets=network(conf.profile),a=evaluate(packets,conf.a),b=evaluate(packets,conf.b);
  run={conf,packets,a,b,pcmA:reconstruct(source,a),pcmB:reconstruct(source,b)};
  $('profile').value=conf.profile;
  for(const k of ['a','b']){
    $('buffer-'+k).value=conf[k];$('value-'+k).textContent=conf[k]+' ms';
    $('gap-'+k).textContent=(run[k].gapMs/1000).toFixed(2)+' s';
    $('on-'+k).textContent=run[k].counts.onTime;$('late-'+k).textContent=run[k].counts.late;$('lost-'+k).textContent=run[k].counts.lost;
  }
  for(const b of document.querySelectorAll('[data-preset]')){const high=b.dataset.preset==='safe';b.setAttribute('aria-pressed',String(conf.a===(high?65:35)&&conf.b===(high?135:95)));}
  audition.load(run);plot();inspect();links(store);exportsForRun();
}
for(const k of ['a','b']){
  $('buffer-'+k).addEventListener('input',e=>apply({...conf,[k]:e.target.value}));
  $('play-'+k).addEventListener('click',async()=>{try{await audition.play(k);}catch{$('play-status').textContent=t('无法开启浏览器试听，可以下载 WAV 播放。','Browser audio could not start. Download the WAV to listen.');}});
}
$('pause').addEventListener('click',()=>audition.pause());$('stop').addEventListener('click',()=>audition.stop());
$('profile').addEventListener('change',e=>apply({...conf,profile:e.target.value}));
for(const b of document.querySelectorAll('[data-preset]'))b.addEventListener('click',()=>apply({...conf,...(b.dataset.preset==='safe'?{a:65,b:135}:{a:35,b:95})}));
$('packet').addEventListener('input',e=>{activePacket=Number(e.target.value);inspect();links(true);});
$('plot').addEventListener('click',e=>{
  const box=$('plot').getBoundingClientRect(),x=(e.clientX-box.left)*chartWidth/box.width;
  activePacket=Math.max(1,Math.min(packetCount,1+Math.floor((x-xStart)/(chartWidth-xStart-14)*packetCount)));inspect();links(true);
});
$('copy').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText($('share').href);$('copy-status').textContent=t('已复制','Copied');}
  catch{const input=$('manual');input.hidden=false;input.value=$('share').href;input.focus();input.select();$('copy-status').textContent=t('已选中网址','URL selected');}
});
narrow.addEventListener('change',plot);window.addEventListener('popstate',()=>{activePacket=initialPacket();apply(fromQuery(location.search),false);});
$('clock').setAttribute('aria-live','off');apply(conf,false);$('lab').hidden=false;
