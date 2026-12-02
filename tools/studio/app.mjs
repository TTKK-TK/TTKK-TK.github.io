const config=JSON.parse(document.querySelector('#config').textContent);
let profile=config.profile, revision=config.revision, locale='zh', changed=false, timer=0, request=0, edits=0;
const get=id=>document.getElementById(id);
const fields={role:['名字上方的小标题',2],intro:['首页一句话介绍',2],bio:['关于我 · 第一段',4],bio2:['关于我 · 第二段',4]};
const headers={'Content-Type':'application/json','X-Studio-Key':config.key};
function display(){
  for(const field of Object.keys(fields)) get('input-'+field).value=profile[locale][field];
  preview();
}
async function preview(){
  const version=++request;
  try{
    const result=await fetch('/__studio/preview',{method:'POST',headers,body:JSON.stringify({profile,locale})});
    if(!result.ok) return;
    const html=await result.text();
    if(version===request) get('preview').srcdoc=html;
  }catch{get('status').textContent='本地预览暂时未连接。';}
}
for(const [name,[label,rows]] of Object.entries(fields)){
  const wrapper=document.createElement('label');wrapper.textContent=label;
  const area=document.createElement('textarea');area.id='input-'+name;area.required=true;
  area.rows=rows;area.maxLength=config.limits[name];
  area.addEventListener('input',()=>{
    profile[locale][name]=area.value;edits++;changed=true;get('status').textContent='有未保存的修改。';
    clearTimeout(timer);timer=setTimeout(preview,180);
  });
  wrapper.append(area);get('fields').append(wrapper);
}
get('language').addEventListener('change',event=>{locale=event.target.value;display();});
get('reload').addEventListener('click',()=>{
  if(changed&&!confirm('重新读取会丢弃这个窗口里尚未保存的文字。继续吗？')) return;
  changed=false;location.reload();
});
document.querySelector('form').addEventListener('submit',async event=>{
  event.preventDefault();get('save').disabled=true;const submitted=edits;
  try{
    const response=await fetch('/__studio/save',{method:'POST',headers,body:JSON.stringify({profile,revision})});
    const result=await response.json();if(!response.ok) throw Error(result.message);
    revision=result.revision;changed=edits!==submitted;
    get('status').textContent=changed?'上一版已保存。窗口里还有新的修改。':'已保存。中英文首页都已更新。';
  }catch(error){get('status').textContent=error.message;}
  finally{get('save').disabled=false;}
});
window.addEventListener('beforeunload',event=>{if(changed){event.preventDefault();event.returnValue='';}});
display();
