import { createField, followDrop } from './hydrology.mjs';
import { paintTerrain, routePath, catchmentPath } from './map.mjs';

const $ = id => document.getElementById(id);
const en = document.documentElement.lang === 'en';
const text = (zh, english) => en ? english : zh;
const m = createField(), n = m.width;
const preset = {peak:m.elevation.indexOf(Math.max(...m.elevation)), west:37*n+13, south:40*n+32};
const map = $('map'), route = $('route'), traveler = $('traveler');
const moved = matchMedia('(prefers-reduced-motion: reduce)');
let active = -1, frame = 0;
function stopReplay() {
  cancelAnimationFrame(frame); frame = 0;
  traveler.setAttribute('visibility','hidden');
}
function coordinate(i) { return [i%n+1, Math.floor(i/n)+1]; }
function position(i) { return [i%n+.5, Math.floor(i/n)+.5]; }
function edgeName(i) {
  const [x,y]=coordinate(i), edges=[];
  if(y===1)edges.push(text('北','north'));
  if(y===m.height)edges.push(text('南','south'));
  if(x===1)edges.push(text('西','west'));
  if(x===n)edges.push(text('东','east'));
  return en ? edges.join('')[0].toUpperCase()+edges.join('').slice(1)+' outlet' : edges.join('')+'侧出口';
}
function requestedPoint() {
  const query = new URLSearchParams(location.search);
  const x=Number(query.get('x')), y=Number(query.get('y'));
  return Number.isInteger(x)&&Number.isInteger(y)&&x>=1&&x<=n&&y>=1&&y<=m.height ? (y-1)*n+x-1 : preset.peak;
}
function updateLinks(i,store) {
  const [x,y]=coordinate(i);
  const local=new URL(location.href), other=new URL($('lang').href);
  for(const url of [local,other]) {
    if(i===preset.peak){url.searchParams.delete('x');url.searchParams.delete('y');}
    else {url.searchParams.set('x',x);url.searchParams.set('y',y);}
  }
  $('lang').href=other.href;
  if(store)history.replaceState(null,'',local.href);
}
function updateProfile(result) {
  const ground=[], water=[];let traveled=0, prev=result.cells[0];
  for(const [i,cell] of result.cells.entries()) {
    if(i) {
      const [ax,ay]=position(prev),[bx,by]=position(cell);
      traveled+=Math.hypot(bx-ax,by-ay);
    }
    const x=result.distance ? (1+258*traveled/result.distance) : 1;
    ground.push([x,62-.60*m.elevation[cell]]);
    water.push([x,62-.60*m.filled[cell]]);
    prev=cell;
  }
  const line=points=>points.map(([x,y],i)=>(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)).join(' ');
  const last=ground.at(-1);
  $('profile-line').setAttribute('d',line(ground));
  $('profile-fill').setAttribute('d',line(ground)+' L'+last[0].toFixed(2)+' 62 H1Z');
  // Show each raised stretch with the immediately adjacent shared endpoints.
  let waterLine='';
  for(let i=1;i<water.length;i++) {
    if(water[i][1]<ground[i][1]-0.000001||water[i-1][1]<ground[i-1][1]-0.000001)
      waterLine+=line([water[i-1],water[i]])+' ';
  }
  $('profile-water').setAttribute('d',waterLine);
  $('profile-point').setAttribute('cx',ground[0][0]);$('profile-point').setAttribute('cy',ground[0][1]);
  const from=m.elevation[result.cells[0]].toFixed(1),to=m.elevation[result.outlet].toFixed(1);
  $('profile-desc').textContent=text('地面从 '+from+' 到 '+to+'，横轴按路径距离绘制。','Ground begins at '+from+' and ends at '+to+'. Horizontal position follows route distance.');
}
function choose(i,store=true) {
  stopReplay();active=i;const result=followDrop(m,i),path=routePath(result.cells,n);
  const [cx,cy]=position(i),[ox,oy]=position(result.outlet);
  route.setAttribute('d',path);$('route-shadow').setAttribute('d',path);
  $('source').setAttribute('cx',cx);$('source').setAttribute('cy',cy);
  $('outlet').setAttribute('transform','translate('+ox+' '+oy+')');
  $('basin').setAttribute('d',catchmentPath(m,result.outlet));
  const [x,y]=coordinate(i), [ex,ey]=coordinate(result.outlet);
  $('col').value=x;$('row').value=y;
  const edge=edgeName(result.outlet);
  $('edge').textContent=edge;
  $('coords').textContent=text('落点','From')+' ('+x+', '+y+')  →  '+text('出口','outlet')+' ('+ex+', '+ey+')';
  $('cells').textContent=result.cells.length;$('drop').textContent=result.drop.toFixed(1);$('area').textContent=result.catchment;
  $('replay').disabled=result.cells.length<2||moved.matches;
  updateProfile(result);updateLinks(i,store);
  document.querySelectorAll('[data-site]').forEach(button=>button.setAttribute('aria-pressed',String(preset[button.dataset.site]===i)));
  $('announce').textContent=$('coords').textContent+'. '+edge+'. '+(en?result.cells.length+' cells on the route.':'经过 '+result.cells.length+' 格。');
}
map.addEventListener('click',e=>{
  const box=map.getBoundingClientRect();
  const x=Math.max(0,Math.min(n-1,Math.floor(n*(e.clientX-box.left)/box.width)));
  const y=Math.max(0,Math.min(m.height-1,Math.floor(m.height*(e.clientY-box.top)/box.height)));
  choose(y*n+x);
});
map.addEventListener('keydown',e=>{
  const directions={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
  if(!Object.hasOwn(directions,e.key))return;
  e.preventDefault();
  const [dx,dy]=directions[e.key],[x,y]=coordinate(active);
  choose(Math.max(0,Math.min(m.height-1,y-1+dy))*n+Math.max(0,Math.min(n-1,x-1+dx)));
});
$('location').addEventListener('submit',e=>{
  e.preventDefault();const x=$('col').valueAsNumber,y=$('row').valueAsNumber;
  if(e.currentTarget.reportValidity())choose((y-1)*n+x-1);
});
document.querySelectorAll('[data-site]').forEach(button=>button.addEventListener('click',()=>choose(preset[button.dataset.site])));
$('catchment').addEventListener('change',e=>$('basin').setAttribute('visibility',e.target.checked?'visible':'hidden'));
$('replay').addEventListener('click',()=>{
  stopReplay();
  const len=route.getTotalLength(), start=performance.now();
  if(!len||moved.matches)return;
  traveler.setAttribute('visibility','visible');
  function advance(time) {
    const t=Math.min(1,(time-start)/1900), p=route.getPointAtLength(len*t);
    traveler.setAttribute('cx',p.x);traveler.setAttribute('cy',p.y);
    if(t<1)frame=requestAnimationFrame(advance);else stopReplay();
  }
  advance(start);
});
moved.addEventListener('change',()=>choose(active,false));
window.addEventListener('popstate',()=>choose(requestedPoint(),false));
paintTerrain($('relief'),m);
choose(requestedPoint(),false);
$('lab').hidden=false;
