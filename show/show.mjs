import {mountTakeaway} from './takeaway.mjs';
const {records,defaults,labels} = JSON.parse(document.querySelector('#show-data').textContent);
const byId = new Map(records.map(item=>[item.id,item]));
const get = id=>document.getElementById(id);
const inputs=[...document.querySelectorAll('.choices input')];
const alternate=get('other').getAttribute('href');
const limit=6;
let selected=[], step=null,missingTarget=false;
const unavailable=document.createElement('p');
unavailable.id='unavailable-project';unavailable.setAttribute('role','status');unavailable.hidden=true;
unavailable.textContent=document.documentElement.lang==='en'
  ? 'The project at this position is unavailable. Choose an available project to start the presentation.'
  : '这个展示位置的作品已不可用。可以从清单里仍可用的作品重新开始。';
get('heading').append(unavailable);
const updateTakeaway=mountTakeaway(document.documentElement.lang==='en'?'en':'zh');

function readLocation(){
  const query=new URLSearchParams(location.search);
  const requested=query.has('pick')?query.get('pick').split(','):[...defaults];
  selected=[...new Set(requested.filter(id=>byId.has(id)))].slice(0,limit);
  const number=Number(query.get('step'));
  const target=requested.length&&Number.isInteger(number)&&number>0?requested[Math.min(number,requested.length)-1]:null;
  const position=selected.indexOf(target);missingTarget=target!==null&&position<0;
  step=position<0?null:position;
}
function urlFor(path,active){
  const url=new URL(path,location.origin);
  url.searchParams.set('pick',selected.join(','));
  if(active!==null) url.searchParams.set('step',String(active+1));
  return url;
}
function writeLocation(push=false){
  const fn=push?'pushState':'replaceState';
  const url=urlFor(location.pathname,step);
  if(url.href!==location.href) history[fn](null,'',url);
}
function makeButton(label,action,disabled=false){
  const button=document.createElement('button');
  button.type='button'; button.textContent=label; button.disabled=disabled;
  button.addEventListener('click',action);
  return button;
}
function clearMessage(){
  get('message').textContent='';
  document.querySelector('.share-fallback').hidden=true;
}
function updateSelection(next, focus){
  selected=next; step=null;missingTarget=false;
  writeLocation();
  paint();
  if(focus) focus();
}
function selectPosition(next,focus=true){
  step=next;missingTarget=false;
  writeLocation(true);
  paint();
  if(focus){
    if(step===null) document.querySelector('[data-start]').focus();
    else get('current-title').focus({preventScroll:true});
  }
}
function focusAction(id,action){
  const buttons=[...get('order').querySelectorAll('[data-action="'+action+'"]')];
  const target=buttons.find(b=>b.dataset.item===id&&!b.disabled);
  (target||get('order').querySelector('button:not([disabled])')||inputs[0]).focus();
}
function editRow(id,index){
  const item=byId.get(id);
  const li=document.createElement('li');
  const name=document.createElement('strong'); name.textContent=item.name;
  const commands=document.createElement('div'); commands.className='row-commands';
  for(const [delta,label,symbol,key] of [[-1,labels.up,'↑','up'],[1,labels.down,'↓','down']]){
    const newIndex=index+delta;
    const btn=makeButton(symbol,()=>{
      const next=[...selected];
      [next[index],next[newIndex]]=[next[newIndex],next[index]];
      updateSelection(next,()=>focusAction(id,key));
    },newIndex<0||newIndex>=selected.length);
    btn.setAttribute('aria-label',label+' · '+item.name);btn.title=label;
    btn.dataset.item=id;btn.dataset.action=key;commands.append(btn);
  }
  const remove=makeButton(labels.remove,()=>{
    const next=selected.filter(v=>v!==id);
    updateSelection(next,()=>focusAction(next[Math.min(index,next.length-1)],'remove'));
  });
  remove.dataset.item=id;remove.dataset.action='remove';
  remove.setAttribute('aria-label',labels.remove+' · '+item.name);
  commands.append(remove);li.append(name,commands);
  return li;
}
function drawEditor(){
  get('count').textContent=selected.length+' / '+limit+' '+labels.status;
  for(const input of inputs) {
    input.checked=selected.includes(input.value);
    input.disabled=selected.length===limit&&!input.checked;
  }
  get('order').replaceChildren(...selected.map(editRow));
  if(!selected.length) get('count').textContent=labels.empty;
  document.querySelector('[data-start]').disabled=!selected.length;
}
function drawViewer(){
  const item=byId.get(selected[step]);
  get('progress').textContent=labels.step+' · '+(step+1)+' / '+selected.length;
  get('category').textContent=item.title;
  get('current-title').textContent=item.name;
  get('description').textContent=item.text;
  get('evidence').textContent=item.evidence;get('evidence').hidden=!item.evidence;
  get('picture').src=item.image;get('picture').alt=item.alt;
  get('demo').href=item.link; get('proof').href=item.source;
  get('proof').hidden=item.source===item.link;
  const repository=get('repository');
  repository.hidden=!item.repository||[item.link,item.source].includes(item.repository);
  if(repository.hidden)repository.removeAttribute('href');else repository.href=item.repository;
  get('proof').textContent=item.proofType==='source'?(document.documentElement.lang==='en'?'Project source':'项目源码'):labels.proof;
  get('previous').disabled=step===0;get('next').disabled=step===selected.length-1;
  get('steps').replaceChildren(...selected.map((id,i)=>{
    const li=document.createElement('li');
    const button=makeButton(String(i+1),()=>selectPosition(i));
    button.setAttribute('aria-label',(i+1)+' · '+byId.get(id).name);
    if(step===i) button.setAttribute('aria-current','step');
    li.append(button);return li;
  }));
}
function paint(){
  clearMessage();
  const other=urlFor(alternate,step);
  if(missingTarget)other.search=location.search;
  get('other').href=other.href;unavailable.hidden=!missingTarget;
  get('editor').hidden=step!==null;get('heading').hidden=step!==null;
  get('viewer').hidden=step===null;
  if(step===null) drawEditor(); else drawViewer();
  updateTakeaway(selected.map(id=>byId.get(id)),step);
}
for(const input of inputs) input.addEventListener('change',()=>{
  const next=input.checked?[...selected,input.value]:selected.filter(id=>id!==input.value);
  updateSelection(next.slice(0,limit));
});
for(const button of document.querySelectorAll('[data-preset]')) button.addEventListener('click',()=>updateSelection(button.dataset.preset.split(',')));
document.querySelector('[data-start]').addEventListener('click',()=>selectPosition(0));
document.querySelector('[data-edit]').addEventListener('click',()=>selectPosition(null));
get('previous').addEventListener('click',()=>selectPosition(step-1));
get('next').addEventListener('click',()=>selectPosition(step+1));
const full=document.querySelector('[data-full]');
if(document.fullscreenEnabled){
  full.hidden=false;
  full.addEventListener('click',async()=>{
    try{ if(document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch{ full.hidden=true; }
  });
}
window.addEventListener('keydown',event=>{
  if(step===null||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.target.matches('input,textarea,select')||event.target.closest('#takeaway')) return;
  if(event.key==='ArrowLeft'&&step>0){event.preventDefault();selectPosition(step-1);}
  if(event.key==='ArrowRight'&&step+1<selected.length){event.preventDefault();selectPosition(step+1);}
});
window.addEventListener('popstate',()=>{readLocation();paint();});
get('plain').hidden=true;
readLocation();paint();
