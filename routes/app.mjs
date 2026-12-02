import {nodes,nodeIds,links,presets,normalize,readConditions,writeConditions,edgeId,legCosts,solve} from './model.mjs';
import {renderComparison} from './compare.mjs';
import {localBenchPath} from '../lab/bench-link.mjs';

const $=id=>document.getElementById(id), isEnglish=document.documentElement.lang==='en';
const t=(zh,en)=>isEnglish?en:zh, svgNS='http://www.w3.org/2000/svg';
const narrow=matchMedia('(max-width:520px)');
const smallLayout=[[32,162],[90,54],[90,270],[165,162],[240,54],[240,270],[298,162]];
let state=readConditions(location.search), result, step=0, selected=0;
const fmt=n=>Number.isFinite(n)?String(n):'∞';
function svg(tag,attrs,label) {
  const e=document.createElementNS(svgNS,tag);
  for(const [key,value] of Object.entries(attrs))e.setAttribute(key,String(value));
  if(label!==undefined)e.textContent=label;
  return e;
}
function button(label,action) {
  const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',action);return b;
}
function selectEdge(id) {
  const off=new Set(state.closed);
  if(off.has(id))off.delete(id);else off.add(id);
  apply({...state,closed:[...off]});
}
function placements() {
  return Object.fromEntries(nodes.map((n,i)=>[n.id,narrow.matches?{x:smallLayout[i][0],y:smallLayout[i][1]}:n]));
}
function drawGraph(){
  const coord=placements(),snapshot=result.steps[step],last=step===result.steps.length-1;
  const path=last?(result.paths[selected]||[]):[];
  const routeEdges=new Set(path.slice(1).map((n,i)=>edgeId(path[i],n)));
  const testing=new Set(last||!snapshot.node?[]:snapshot.updates.map(u=>edgeId(snapshot.node,u.next)));
  $('graph').setAttribute('viewBox',narrow.matches?'0 0 330 324':'0 0 608 300');
  const lines=[],weights=[],vertices=[];
  for(const link of links){
    const a=coord[link.a],b=coord[link.b],disabled=state.closed.includes(link.id);
    const cls=disabled?'down':routeEdges.has(link.id)?'route':testing.has(link.id)?'checking':'available';
    lines.push(svg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:'wire '+cls}));
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
    const g=svg('g',{class:'weight '+cls,transform:'translate('+x+' '+y+')','data-weight':link.id});
    g.append(svg('title',{},link.a+'–'+link.b+' · '+link.cost+' ms'),svg('rect',{x:-16,y:-12,width:32,height:24,rx:7}),svg('text',{y:5},String(link.cost)));
    g.addEventListener('click',()=>selectEdge(link.id));weights.push(g);
  }
  for(const id of nodeIds){
    const {x,y}=coord[id],settled=snapshot.settled.includes(id);
    const cls=path.includes(id)?' on-route':(settled?' settled':'');
    const g=svg('g',{transform:'translate('+x+' '+y+')',class:'node'+cls+(snapshot.node===id&&!last?' current':'')});
    if(id===state.from||id===state.to)g.append(svg('circle',{r:22,class:'terminal'}));
    g.append(svg('circle',{r:16,class:'station'}),svg('text',{y:5.6,class:'letter'},id));
    if(!last)g.append(svg('text',{y:35,class:'node-cost'},fmt(snapshot.distance[id])));
    vertices.push(g);
  }
  $('lines').replaceChildren(...lines);$('weights').replaceChildren(...weights);$('vertices').replaceChildren(...vertices);
  $('graph-desc').textContent=t('起点 ','From ')+state.from+t('，终点 ',' to ')+state.to+'. '+$('route-text').textContent+'. '+$('step-summary').textContent;
}
function updateTrace(){
  const snap=result.steps[step],final=step===result.steps.length-1;
  $('step-count').textContent=step+' / '+(result.steps.length-1);
  $('first').disabled=step===0;$('prev').disabled=step===0;$('next').disabled=final;
  const prefix=snap.node?t('确定 ','Settled ')+snap.node+' · '+fmt(snap.distance[snap.node])+' ms':t('从 ','Start at ')+state.from;
  const tail=final&&!result.paths.length?t('。剩余节点均不可达。','. No reachable unsettled node remains.'):final?t('。已确定终点。','. The destination is settled.'):!snap.node?t('，将起点代价记为 0。',' with cost zero.'):'';
  $('step-summary').textContent=prefix+tail;
  $('distances').replaceChildren(...nodeIds.map(id=>{
    const li=document.createElement('li'),node=document.createElement('strong'),cost=document.createElement('span'),status=document.createElement('small');
    node.textContent=id;cost.textContent=fmt(snap.distance[id]);
    const done=snap.settled.includes(id);li.className=done?'settled':'';
    status.textContent=done?t('确定','Settled'):Number.isFinite(snap.distance[id])?t('暂定','Tentative'):t('未到','Unseen');
    li.append(node,cost,status);return li;
  }));
  let entries=snap.updates.map(u=>{
    const equation=snap.distance[snap.node]+' + '+u.cost+' = '+u.candidate+' ms';
    const action=u.kind==='shorter'?t('更新','update')+' '+fmt(u.old)+' → '+u.candidate:
      u.kind==='equal'?t('同长，保留前驱','tie, retain predecessor'):t('保留','keep')+' '+fmt(u.old);
    return snap.node+' → '+u.next+' · '+equation+' · '+action;
  });
  if(!entries.length)entries=[!snap.node?t('等待选出第一个节点。','Waiting to settle the first node.'):snap.node===state.to?t('到达终点，结束计算。','Destination reached. The search stops.'):t('没有可更新的未定邻居。','No unsettled neighbor to update.')];
  $('updates').replaceChildren(...entries.map(label=>{const li=document.createElement('li');li.textContent=label;return li;}));
}
function updateResult(){
  const path=result.paths[selected]||[],finite=Number.isFinite(result.cost);
  $('latency').textContent=finite?String(result.cost):'∞';$('measure').hidden=!finite;
  $('route-text').textContent=finite?path.join(' → '):t('无可用路线','No route available');
  const costs=legCosts(path);
  $('sum').textContent=finite?(costs.length?costs.join(' + ')+' = '+result.cost+' ms':t('起点与终点相同，延迟为 0。','The endpoints match, so delay is zero.')):t('已关闭的链路将起终点隔开。','The closed links separate these endpoints.');
  $('ties').textContent=result.paths.length;$('hops').textContent=finite?String(path.length-1):'—';
  // Retain these buttons while switching alternatives, so keyboard focus stays on the selection.
  const alt=$('alternates'),old=Array.from(alt.children);
  if(old.length!==result.paths.length||result.paths.length<2){
    alt.replaceChildren(...(result.paths.length<2?[]:result.paths.map((_,i)=>button(t('路线 ','Route ')+(i+1),()=>{
      selected=i;step=result.steps.length-1;render();
    }))));
  }
  Array.from(alt.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(selected===i)));
}
function updateControls(){
  $('from').value=state.from;$('to').value=state.to;
  for(const link of links){
    const b=$('toggle-'+link.id),off=state.closed.includes(link.id);
    b.setAttribute('aria-pressed',String(!off));b.classList.toggle('down',off);
    b.querySelector('small').textContent=off?t('关闭','Closed'):t('可用','Open');
  }
  for(const b of document.querySelectorAll('[data-preset]')){
    b.setAttribute('aria-pressed',String(state.from==='A'&&state.to==='G'&&presets[b.dataset.preset].join(',')===state.closed.join(',')));
  }
  $('link-count').textContent=(links.length-state.closed.length)+' / '+links.length+' '+t('链路可用','links open');
}
function render(){updateResult();updateControls();updateTrace();drawGraph();$('announce').textContent=$('route-text').textContent+'. '+$('step-summary').textContent;}
function apply(next,store=true){
  state=normalize(next);result=solve(state);selected=0;step=result.steps.length-1;
  const local=new URL(location.href),other=new URL($('lang').href);
  local.search=writeConditions(state).toString();other.search=local.search;
  $('lang').href=other.href;$('share').href=local.href;
  $('bench-1').href=localBenchPath('routes',state);
  $('manual-share').hidden=true;$('copy-status').textContent='';
  if(store)history.replaceState(null,'',local.href);
  render();
  renderComparison(state,result,apply,isEnglish);
}
for(const id of ['from','to']){
  const selector=$(id);
  selector.replaceChildren(...nodeIds.map(n=>new Option(n,n)));
  selector.addEventListener('change',()=>apply({...state,[id]:selector.value}));
}
for(const link of links){
  const b=button('',()=>selectEdge(link.id));b.id='toggle-'+link.id;
  const label=document.createElement('strong'),cost=document.createElement('span'),status=document.createElement('small');
  label.textContent=link.a+'–'+link.b;cost.textContent=link.cost+' ms';b.append(label,cost,status);$('link-buttons').append(b);
}
for(const b of document.querySelectorAll('[data-preset]'))b.addEventListener('click',()=>apply({from:'A',to:'G',closed:presets[b.dataset.preset]}));
for(const [id,move] of [['first',()=>0],['prev',()=>step-1],['next',()=>step+1]]){
  $(id).addEventListener('click',()=>{step=Math.max(0,Math.min(result.steps.length-1,move()));render();});
}
narrow.addEventListener('change',drawGraph);
$('copy').addEventListener('click',async()=>{
  const href=$('share').href;
  try {
    await navigator.clipboard.writeText(href);
    $('copy-status').textContent=t('链接已复制。','Link copied.');
  } catch {
    const input=$('manual-share');input.hidden=false;input.value=href;input.focus();input.select();
    $('copy-status').textContent=t('已选中网址，可以复制。','URL selected for copying.');
  }
});
window.addEventListener('popstate',()=>apply(readConditions(location.search),false));
apply(state,false);$('lab').hidden=false;
