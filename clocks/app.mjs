import {defaults,fromQuery,toQuery,experiment,asRecord,asCSV} from './model.mjs';
import {caseURL} from '../bench/share.mjs';

const $=id=>document.getElementById(id),en=document.documentElement.lang==='en',t=(zh,english)=>en?english:zh;
const NS='http://www.w3.org/2000/svg',small=matchMedia('(max-width:600px)'),lime='#d8e898',aqua='#a1dae1';
let run,urls=[];
const sign=n=>n>0?'+'+n:String(n).replace('-','−');
const span=r=>'['+sign(r.lo)+', '+sign(r.hi)+']';
function mark(tag,attrs={},label){
  const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(label!==undefined)el.textContent=label;return el;
}
function axis(values,width,left,right){
  let min=Math.min(...values),max=Math.max(...values);
  if(min===max){min-=2;max+=2;}
  const target=(max-min)/(small.matches?4:6),unit=10**Math.floor(Math.log10(target));
  const step=Math.max(1,[1,2,5,10].map(n=>n*unit).find(n=>n>=target)||unit*10);
  const lo=Math.floor(min/step)*step,hi=Math.ceil(max/step)*step;
  const ticks=[];for(let k=lo;k<=hi;k+=step)ticks.push(k);
  return {x:v=>left+(v-lo)/(hi-lo)*(width-left-right),ticks,lo,hi};
}
function timeline(){
  const c=run.config,i=c.round-1,r=run.rows[i],m=run.exchanges[i],w=small.matches?355:740,H=191;
  const a=axis([r.t1,r.t2,r.t3,r.t4],w,42,24),els=[],top=51,bottom=125;
  $('timeline').setAttribute('viewBox','0 0 '+w+' '+H);
  const defs=mark('defs');
  for(const [id,color] of [['out-tip',lime],['back-tip',aqua]]){
    const tip=mark('marker',{id,viewBox:'0 0 8 8',refX:7,refY:4,markerWidth:5,markerHeight:5,orient:'auto'});tip.append(mark('path',{d:'M0 0L8 4L0 8z',fill:color}));defs.append(tip);
  }els.push(defs);
  for(const tick of a.ticks){
    const x=a.x(tick);els.push(mark('line',{class:'grid',x1:x,x2:x,y1:17,y2:153}),mark('text',{class:'axis',x,y:179,'text-anchor':'middle'},tick));
  }
  els.push(mark('text',{class:'clock-label',x:10,y:top+6},'A'),mark('text',{class:'clock-label',x:10,y:bottom+6},'B'));
  for(const y of [top,bottom])els.push(mark('line',{x1:33,y1:y,x2:w-13,y2:y,stroke:'#8cae97','stroke-width':1.5}));
  const x1=a.x(r.t1),x2=a.x(r.t2),x3=a.x(r.t3),x4=a.x(r.t4);
  const bow=Math.abs(x2-x1)<15?-13:0,arc=Math.abs(x4-x3)<15?13:0;
  els.push(mark('path',{d:'M'+x1+' '+(top+5)+' C'+(x1+bow)+' 78 '+(x2+bow)+' 95 '+x2+' '+(bottom-7),fill:'none',stroke:lime,'stroke-width':2.4,'marker-end':'url(#out-tip)'}),
    mark('path',{d:'M'+x3+' '+(bottom-5)+' C'+(x3+arc)+' 99 '+(x4+arc)+' 78 '+x4+' '+(top+7),fill:'none',stroke:aqua,'stroke-width':2.4,'stroke-dasharray':'6 3','marker-end':'url(#back-tip)'}));
  for(const [x,y,key,dy,color] of [[x1,top,'t1',-10,lime],[x4,top,'t4',20,aqua],[x2,bottom,'t2',21,lime],[x3,bottom,'t3',-9,aqua]]){
    els.push(mark('circle',{cx:x,cy:y,r:4.2,fill:color,stroke:'#1a392f','stroke-width':1.2}),mark('text',{class:'event-label',x,y:y+dy,fill:color,'text-anchor':'middle'},key));
  }
  $('timeline-data').replaceChildren(...els);
  $('round-title').textContent=t('第 '+c.round+' 轮交换','Exchange '+c.round);
  $('timeline-desc').textContent='A '+r.t1+' → B '+r.t2+'; B '+r.t3+' → A '+r.t4+' ms. '+t('单轮区间 ','Single interval ')+span(m.range)+' ms.';
  $('round-math').textContent=t('本轮 ','This round ')+span(m.range)+' ms · '+t('中点 ','midpoint ')+sign(m.range.midpoint2/2)+' ms';
  for(const k of ['t1','t2','t3','t4'])$('time-'+k).textContent=r[k]+' ms';
}
function drawBounds(){
  const {config:c,exchanges,intersection:j}=run,w=small.matches?355:740;
  const values=exchanges.flatMap(r=>[r.lo,r.hi]);if(c.reveal)values.push(c.offset);
  const left=small.matches?44:70,a=axis(values,w,left,21),last=24+c.count*26,H=last+43,els=[];
  $('bounds').setAttribute('viewBox','0 0 '+w+' '+H);
  for(const tick of a.ticks){
    const x=a.x(tick);els.push(mark('line',{class:'guide',x1:x,x2:x,y1:9,y2:last+9}),mark('text',{class:'tick',x,y:last+28,'text-anchor':'middle'},sign(tick)));
  }
  exchanges.forEach((r,i)=>{
    const y=23+i*26,chosen=i===c.round-1,stroke=chosen?'#325f47':'#78917a';
    els.push(mark('text',{class:'label',x:5,y:y+4},'#'+(i+1)),mark('line',{x1:a.x(r.lo),x2:a.x(r.hi),y1:y,y2:y,stroke,'stroke-width':chosen?5:3.4,'stroke-linecap':'round'}));
    for(const v of [r.lo,r.hi])els.push(mark('circle',{cx:a.x(v),cy:y,r:3.7,fill:stroke}));
  });
  els.push(mark('text',{class:'label',x:5,y:last+4},t('交集','Joint')));
  if(j.range){
    const x1=a.x(j.low),x2=a.x(j.high);
    els.push(mark('line',{x1,x2,y1:last,y2:last,stroke:'#40703e','stroke-width':8,'stroke-linecap':'round'}));
    const center=a.x(j.range.midpoint2/2);
    els.push(mark('path',{d:'M'+center+' '+(last-6)+'l5 6 -5 6 -5 -6z',fill:'#ebf3a7',stroke:'#2b5735','stroke-width':1.3}));
  }else els.push(mark('text',{x:left,y:last+4,fill:'#80513b','font-size':12},t('∅  无共同区间','∅  No common interval')));
  if(c.reveal){
    const pos=a.x(c.offset);els.push(mark('line',{x1:pos,x2:pos,y1:7,y2:last+10,stroke:'#a55c32','stroke-dasharray':'4 3','stroke-width':1.8}));
  }
  $('bounds-data').replaceChildren(...els);$('bounds-desc').textContent=exchanges.map((r,i)=>'#'+(i+1)+' '+span(r.range)).join('; ')+'. '+t('交集 ','Joint ')+(j.range?span(j.range):'∅')+' ms.';
}
function details(){
  const {config:c,rows,exchanges,intersection:j}=run,one=exchanges[c.round-1],model=rows[c.round-1];
  $('joint').textContent=j.range?span(j.range)+' ms':t('无解 ∅','No solution ∅');
  $('joint').parentElement.classList.toggle('conflict',!j.range);
  $('midpoint').textContent=j.range?t('交集中点 ','Joint midpoint ')+sign(j.range.midpoint2/2)+' ms · '+t('宽度 ','width ')+j.range.width+' ms':t('这些读数不容许一个共同的固定钟差。','No single fixed offset fits these readings.');
  $('certificate').textContent=j.range?t('下限来自第 '+j.lowAt+' 轮，上限来自第 '+j.highAt+' 轮。','Round '+j.lowAt+' supplies the lower bound; round '+j.highAt+' supplies the upper bound.'):
    t('第 '+j.lowAt+' 轮下限 '+sign(j.low)+' ms，高于第 '+j.highAt+' 轮上限 '+sign(j.high)+' ms。','Round '+j.lowAt+' lower bound '+sign(j.low)+' ms exceeds round '+j.highAt+' upper bound '+sign(j.high)+' ms.');
  $('truth-summary').hidden=!c.reveal;$('truth-key').hidden=!c.reveal;
  const observedBias=one.range.midpoint2/2-c.offset;
  $('truth-summary').textContent=t('真实钟差 ','True offset ')+sign(c.offset)+' ms · '+t('第 '+c.round+' 轮中点误差 ','round '+c.round+' midpoint error ')+sign(observedBias)+' ms'+
    (j.range?t(' · 交集中点误差 ',' · joint midpoint error ')+sign(j.range.midpoint2/2-c.offset)+' ms':'')+
    (model.stampError?t('（本轮读数含 +200 ms 抄录误差）。',' (includes a +200 ms recording fault).'):'.');
  $('rows').replaceChildren(...rows.map((r,i)=>{
    const tr=document.createElement('tr'),v=exchanges[i];if(r.id===c.round)tr.className='selected';
    for(const [index,value] of [r.id,r.t1,r.t2,r.t3,r.t4,v.processing,v.wireRTT,span(v.range),sign(v.range.midpoint2/2)].entries()){
      const cell=document.createElement(index?'td':'th');if(!index)cell.scope='row';cell.textContent=value;tr.append(cell);
    }
    return tr;
  }));
}
function syncControls(){
  const c=run.config;$('mode').value=c.mode;$('count').value=c.count;$('reveal').checked=c.reveal;$('truth-controls').hidden=!c.reveal;
  for(const k of ['forward','reverse','work','offset']){$(k).value=c[k];$('out-'+k).textContent=(k==='offset'?sign(c[k]):String(c[k]))+' ms';}
  $('forward').disabled=c.mode==='zero';$('reverse').disabled=c.mode==='sym'||c.mode==='zero';
  $('scenario-note').textContent=c.mode==='fault'?t('第四轮 B 的两条记录同时抄高 200 ms。','Both peer timestamps in round 4 are deliberately recorded 200 ms too high.'):
    c.mode==='zero'?t('每轮去程、回程都为 0；B 仍可花时间处理。','Both links take zero time in every round. B can still take time to reply.'):
    c.mode==='sym'?t('每一轮去程等于回程；各轮延迟会改变。','Outbound and return times match within each round and vary between rounds.'):
    t('后续各轮按固定序列改变去程、回程和处理时长。','Later rounds use fixed variations in both link delays and turnaround time.');
  const box=$('rounds');
  if(box.children.length!==c.count){
    box.replaceChildren(...run.rows.map(r=>{const b=document.createElement('button');b.type='button';b.textContent='#'+r.id;b.setAttribute('aria-label',t('查看第 '+r.id+' 轮','Inspect round '+r.id));b.addEventListener('click',()=>apply({...run.config,round:r.id}));return b;}));
  }
  Array.from(box.children).forEach((el,i)=>el.setAttribute('aria-pressed',String(i+1===c.round)));
}
function exportLinks(){
  const prior=urls;urls=[];
  for(const [key,data,type] of [['csv',asCSV(run),'text/csv;charset=utf-8'],['json',JSON.stringify(asRecord(run),null,2)+'\n','application/json']]){
    const url=URL.createObjectURL(new Blob([data],{type}));urls.push(url);$(key).href=url;$(key).download='two-clocks-'+run.config.mode+'-'+run.config.count+'.'+key;
  }
  prior.forEach(url=>URL.revokeObjectURL(url));
}
function apply(raw,store=true){
  run=experiment(raw);syncControls();timeline();drawBounds();details();exportLinks();
  const check=caseURL(en?'en':'zh','clocks',run.config);
  $('recheck').setAttribute('href',(en?'../../bench/en/':'../bench/')+check.search);
  const q=toQuery(run.config).toString(),local=new URL(location.href),other=new URL($('lang').href);
  local.search=q;other.search=q;$('lang').href=other.href;
  const fixed=new URL(en?'https://ttkk-tk.github.io/clocks/en/':'https://ttkk-tk.github.io/clocks/');fixed.search=q;$('share').href=fixed.href;
  if(store)history.replaceState(null,'',local.href);$('manual').hidden=true;$('copy-status').textContent='';
}
$('mode').addEventListener('change',e=>{
  const mode=e.target.value,extra=mode==='sym'?{forward:20,reverse:20}:mode==='zero'?{forward:0,reverse:0}:{forward:30,reverse:10};
  apply({...run.config,...extra,mode,count:mode==='fault'?4:run.config.count,round:mode==='fault'?4:1});
});
for(const id of ['forward','reverse','work','offset'])$(id).addEventListener('input',e=>apply({...run.config,[id]:Number(e.target.value)}));
$('count').addEventListener('change',e=>apply({...run.config,count:Number(e.target.value)}));
$('reveal').addEventListener('change',e=>apply({...run.config,reveal:e.target.checked}));
$('copy').addEventListener('click',async()=>{
  const href=$('share').href;try{await navigator.clipboard.writeText(href);$('copy-status').textContent=t('公开条件链接已复制。','Public settings link copied.');}
  catch{const el=$('manual');el.value=href;el.hidden=false;el.focus();el.select();$('copy-status').textContent=t('已选中网址，可以复制。','Address selected for copying.');}
});
small.addEventListener('change',()=>{timeline();drawBounds();});window.addEventListener('popstate',()=>apply(fromQuery(location.search),false));
apply(fromQuery(location.search),false);$('lab').hidden=false;
