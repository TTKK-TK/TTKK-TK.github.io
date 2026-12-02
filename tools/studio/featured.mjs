const initial=JSON.parse(document.querySelector('#config').textContent);
const get=id=>document.getElementById(id);
let state=initial,ids=[...state.ids],dirty=state.recovered,pending=null,previewTicket=0,busy=false;

async function request(action,payload){
  const response=await fetch('/__studio/featured/'+action,{method:'POST',
    headers:{'Content-Type':'application/json','X-Studio-Key':initial.key},body:JSON.stringify(payload)});
  if(!response.ok){
    const data=await response.json();
    throw Object.assign(Error(data.message),{status:response.status});
  }
  return action==='preview'?response.text():response.json();
}
function name(id,lang='zh'){
  return state.catalog.find(p=>p.id===id)?.[lang]||'已移除的项目 · '+id;
}
async function preview(){
  const serial=++previewTicket;
  if(!ids.length||ids.some(id=>!state.catalog.some(p=>p.id===id))){get('preview').srcdoc='';return;}
  try{
    const doc=await request('preview',{ids,locale:get('language').value});
    if(serial===previewTicket)get('preview').srcdoc=doc;
  }catch(error){if(serial===previewTicket)get('status').textContent=error.message;}
}
function change(next,focus){
  ids=next;dirty=true;get('status').textContent='顺序已调整，尚未保存。';paint();
  if(focus&&get(focus)&&!get(focus).disabled)get(focus).focus();
  else get('candidate').focus();
}
function action(text,id,disabled,run,label){
  const b=document.createElement('button');b.type='button';b.className='studio-quiet';b.id=id;
  b.textContent=text;b.disabled=disabled||busy;b.setAttribute('aria-label',label);b.addEventListener('click',run);return b;
}
function paint(){
  const chosen=get('chosen');chosen.replaceChildren();
  ids.forEach((id,index)=>{
    const row=document.createElement('li'),title=document.createElement('strong'),controls=document.createElement('span');
    title.textContent=name(id);controls.className='feature-actions';
    for(const [delta,label,word] of [[-1,'上移','up'],[1,'下移','down']]){
      const target=index+delta;
      controls.append(action(label,word+'-'+index,target<0||target>=ids.length,()=>{
        const next=[...ids];[next[index],next[target]]=[next[target],next[index]];
        const canRepeat=target+delta>=0&&target+delta<ids.length;
        change(next,(canRepeat?word:delta<0?'down':'up')+'-'+target);
      },label+' '+name(id)));
    }
    controls.append(action('移除','remove-'+index,false,()=>change(ids.filter(x=>x!==id),'remove-'+Math.min(index,ids.length-2)),'移除 '+name(id)));
    row.append(title,controls);chosen.append(row);
  });
  const select=get('candidate');select.replaceChildren();
  for(const p of state.catalog.filter(p=>!ids.includes(p.id)))select.add(new Option(p.zh,p.id));
  get('add').disabled=busy||ids.length>=3||!select.options.length;
  get('save').disabled=busy||!ids.length||!!pending||ids.some(id=>!state.catalog.some(p=>p.id===id));
  get('restore').disabled=busy;preview();
}
get('add').addEventListener('click',()=>{const id=get('candidate').value;if(id&&!ids.includes(id)&&ids.length<3)change([...ids,id],'remove-'+ids.length);});
get('restore').addEventListener('click',()=>change([...state.defaults],'save'));
get('language').addEventListener('change',preview);
get('save').addEventListener('click',async()=>{
  if(busy)return;busy=true;paint();
  try{
    state=await request('save',{ids,revision:state.revision});ids=[...state.ids];dirty=false;
    get('status').textContent='已保存，中英文首页已更新。';
  }catch(error){
    get('status').textContent=error.message;
    if(error.status===409){
      try{
        pending=await request('state',{});
        get('disk').textContent='磁盘上的顺序：'+pending.ids.map(id=>pending.catalog.find(p=>p.id===id)?.zh||id).join(' → ');
        get('conflict').hidden=false;
      }catch(e){get('status').textContent=e.message;}
    }
  }finally{busy=false;paint();}
});
function resolveConflict(adopt){
  if(!pending)return;state=pending;pending=null;if(adopt)ids=[...state.ids];
  dirty=!adopt;get('conflict').hidden=true;
  get('status').textContent=adopt?'已读取最新顺序。':'草稿已保留。若有已移除的作品，先换成目录中的作品，再保存。';
  paint();get('candidate').focus();
}
get('rebase').addEventListener('click',()=>resolveConflict(false));
get('use-disk').addEventListener('click',()=>resolveConflict(true));
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
paint();if(state.recovered)get('status').textContent='原清单含不可用的作品，已在预览中恢复可用顺序。请检查后保存。';
