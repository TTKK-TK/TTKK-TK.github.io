const get=id=>document.getElementById(id),initial=JSON.parse(get('config').textContent);
const headers={'X-Studio-Key':initial.key,'Content-Type':'application/json'};
let disk=initial,editing='',cover=null,dirty=false,saving=false,uploading=false,preview=null,latest=null,conflictID='',timer=0,version=0,imageVersion=0,repoCheck=0;
const textIds=['source','demo','verification','zh-title','zh-desc','zh-tags','zh-alt','en-title','en-desc','en-tags','en-alt'];
async function post(op,value,type='application/json'){
  const reply=await fetch('/__studio/projects/'+op,{method:'POST',headers:{...headers,'Content-Type':type},body:type==='application/json'?JSON.stringify(value):value});
  const data=await reply.json();if(!reply.ok)throw Object.assign(Error(data.message),{status:reply.status});return data;
}
function draftRecord(){
  const data={source:get('source').value.trim(),demo:get('demo').value.trim(),verification:get('verification').value.trim(),cover};
  for(const lang of ['zh','en'])data[lang]={title:get(lang+'-title').value,desc:get(lang+'-desc').value,
    tags:get(lang+'-tags').value.split(/[,，]/).map(s=>s.trim()).filter(Boolean),imageAlt:get(lang+'-alt').value};
  return data;
}
function populate(){
  const target=get('project-entry');target.replaceChildren(new Option('新增项目',''));
  for(const r of disk.records)target.add(new Option(r.zh.title+' · '+new URL(r.source).pathname.slice(1),disk.ids[r.source]));
  target.value=editing;
}
function imageTools(){get('cover-options').hidden=!cover;}
function clearCard(){
  get('project-title').textContent='个人项目';get('project-desc').textContent='填写仓库、两种语言的项目名和简介后，可预览并保存。';
  get('project-tags').textContent='';get('project-links').replaceChildren();get('project-image').src=cover||'/assets/owner-projects/project-cover.png';
  get('project-image').alt='项目封面预览';
}
function showCard(v,lang){
  get('project-title').textContent=v.title;get('project-desc').textContent=v.desc;get('project-tags').textContent=v.tech;
  const pic=get('project-image');pic.src=v.image;pic.alt=v.imageAlt;
  const target=get('project-links'),seen=new Set();target.replaceChildren();
  for(const [href,zh,en] of [[v.source,'源码仓库','Repository'],[v.demo,'演示','Demo'],[v.verification,'公开验证资料','Evidence']])if(href&&!seen.has(href)){
    seen.add(href);
    const a=document.createElement('a');a.href=href;a.textContent=lang==='en'?en:zh;a.target='_blank';a.rel='noopener noreferrer';target.append(a);
  }
}
function schedule(mark=true){
  if(mark)dirty=true;version++;preview=null;get('project-save').disabled=true;clearTimeout(timer);imageTools();
  const record=draftRecord(),lang=get('project-lang').value;
  if(!record.source||!['zh','en'].every(l=>record[l].title.trim()&&record[l].desc.trim())){clearCard();get('project-status').textContent='请填写仓库和中英文名称、简介。演示、验证资料、标签和封面均可留空。';return;}
  if(latest){get('project-status').textContent='草稿仍在，请先对照磁盘版本。';return;}
  const ticket=version;timer=setTimeout(async()=>{
    try{
      const validated=await post('preview',{record,locale:lang});if(ticket!==version)return;
      preview=validated.view;showCard(preview,lang);get('project-save').disabled=!dirty||saving||uploading;
      get('project-status').textContent=dirty?'预览已更新，可保存到本机。':'正在查看已保存的项目。';
    }catch(e){if(ticket===version){clearCard();get('project-status').textContent=e.message;}}
  },150);
}
function enter(id){
  editing=id;const active=disk.records.find(r=>disk.ids[r.source]===id);
  get('source').value=active?.source||'';get('demo').value=active?.demo||'';get('verification').value=active?.verification||'';
  for(const lang of ['zh','en']){
    get(lang+'-title').value=active?.[lang].title||'';get(lang+'-desc').value=active?.[lang].desc||'';
    get(lang+'-tags').value=active?.[lang].tags.join(', ')||'';get(lang+'-alt').value=active?.[lang].imageAlt||'';
  }
  cover=active?.cover||null;dirty=false;latest=null;imageVersion++;repoCheck++;uploading=false;
  get('project-conflict').hidden=true;get('remote-status').textContent='可离线填写。点此按钮才会匿名查询所填仓库。';
  get('cover-file').value='';get('cover-status').textContent=cover?'正在使用上次保存的图片。':'当前使用“Project”文字封面。';populate();schedule(false);
}
get('project-entry').addEventListener('change',e=>{
  const choice=e.target.value;if(dirty&&!confirm('切换会丢弃当前未保存的项目草稿，继续吗？')){e.target.value=editing;return;}enter(choice);
});
textIds.forEach(id=>get(id).addEventListener('input',()=>{if(id==='source'){repoCheck++;get('remote-status').textContent='当前地址尚未在线核对，可继续离线填写。';}schedule();}));
for(const lang of ['zh','en'])for(const [k,limit] of [['title',initial.limits.title],['desc',initial.limits.desc],['alt',initial.limits.imageAlt]])get(lang+'-'+k).maxLength=limit;
get('project-lang').addEventListener('change',()=>schedule(false));
get('inspect').addEventListener('click',async()=>{
  const ticket=++repoCheck,url=get('source').value.trim();get('remote-status').textContent='正在匿名读取 GitHub 仓库信息…';
  try{const data=await post('check',{source:url});if(ticket===repoCheck)get('remote-status').textContent='GitHub 本次返回了公开仓库：'+data.source;}
  catch(e){if(ticket===repoCheck)get('remote-status').textContent=e.message;}
});
async function pngFromChoice(file){
  if(file.size>16*1024*1024)throw Error('请选择不超过 16 MiB 的 PNG、JPEG 或 WebP 图片。');
  const head=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const png=head[0]===137&&head[1]===80&&head[2]===78&&head[3]===71;
  const jpeg=head[0]===255&&head[1]===216&&head[2]===255;
  const webp=String.fromCharCode(...head.slice(0,4))==='RIFF'&&String.fromCharCode(...head.slice(8,12))==='WEBP';
  if(!png&&!jpeg&&!webp)throw Error('请选择真正的 PNG、JPEG 或 WebP 图片。');
  const src=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('无法读取选中的图片。'));r.readAsDataURL(file);});
  const im=new Image();im.src=src;await im.decode();const ratio=Math.min(1,1200/im.naturalWidth,800/im.naturalHeight);
  if(!(ratio>0)||im.naturalWidth*im.naturalHeight>60000000)throw Error('请先把图片缩小到 6000 万像素以内。');
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*ratio));c.height=Math.max(1,Math.round(im.naturalHeight*ratio));
  const ctx=c.getContext('2d');if(!ctx)throw Error('当前浏览器无法转换图片。');
  ctx.drawImage(im,0,0,c.width,c.height);
  const blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('无法转换 PNG。')),'image/png'));
  return {blob,width:c.width,height:c.height};
}
get('cover-file').addEventListener('change',async e=>{
  const file=e.target.files[0];if(!file)return;
  const ticket=++imageVersion;uploading=true;get('project-save').disabled=true;get('cover-status').textContent='正在这台电脑上缩小图片…';
  try{
    const {blob,width,height}=await pngFromChoice(file);if(ticket!==imageVersion)return;
    const result=await post('upload',blob,'image/png');if(ticket!==imageVersion)return;
    cover=result.cover;get('cover-status').textContent='已准备 '+width+' × '+height+' 像素图片，保存项目后才会写入仓库。';schedule();
  }catch(err){if(ticket===imageVersion)get('cover-status').textContent=err.message||'无法使用这张图片。';}
  finally{if(ticket===imageVersion){uploading=false;e.target.value='';get('project-save').disabled=!preview||!dirty||saving;}}
});
get('remove-cover').addEventListener('click',()=>{imageVersion++;uploading=false;cover=null;get('cover-file').value='';get('cover-status').textContent='已改用文字封面。';schedule();});
async function compareDisk(id){
  conflictID=id;
  latest=await post('state',{});const target=latest.records.find(r=>latest.ids[r.source]===id||latest.ids[r.source]===editing);
  get('disk-project').textContent=target?target.source+'\n'+target.zh.title+'\n'+target.zh.desc+'\n\n'+target.en.title+'\n'+target.en.desc:'磁盘上还没有这个仓库，其他项目会保留。';
  get('project-conflict').hidden=false;get('project-save').disabled=true;get('project-status').textContent='磁盘数据已变，输入框和封面选择仍保留。';
}
get('resolve-project').addEventListener('click',()=>{
  if(!latest)return;
  const target=latest.records.find(r=>latest.ids[r.source]===editing)||latest.records.find(r=>latest.ids[r.source]===conflictID);
  disk=latest;latest=null;editing=target?disk.ids[target.source]:'';get('project-conflict').hidden=true;populate();schedule();
});
get('project-form').addEventListener('submit',async e=>{
  e.preventDefault();if(!preview||!dirty||saving||uploading||latest)return;
  const accepted=preview,id=accepted.id,draft={mode:editing?'edit':'new',id:editing,record:draftRecord()};
  saving=true;get('project-form').inert=true;get('project-entry').disabled=true;get('project-lang').disabled=true;
  try{
    disk=await post('save',{draft,revision:disk.revision});enter(id);
    clearTimeout(timer);get('project-status').textContent='已保存到本机，中英作品目录、全站搜索和展示清单均已更新。';
    showCard(accepted,get('project-lang').value);
  }catch(err){
    if(err.status===409){try{await compareDisk(id);}catch(retry){get('project-status').textContent=retry.message;}}
    else get('project-status').textContent=err.message;
  }finally{saving=false;get('project-form').inert=false;get('project-entry').disabled=false;get('project-lang').disabled=false;get('project-save').disabled=!dirty||!preview||Boolean(latest);}
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
enter('');
