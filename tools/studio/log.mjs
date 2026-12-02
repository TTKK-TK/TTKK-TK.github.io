const el=id=>document.getElementById(id),config=JSON.parse(el('config').textContent);
const headers={'Content-Type':'application/json','X-Studio-Key':config.key};
let entries=config.entries,revision=config.revision,editing='',proof=null,file='',directory='',dirty=false,saving=false;
let generation=0,lookupVersion=0,timer=0,previewOK=false,latest=null;
const textFields=['zh-title','zh-body','en-title','en-body'];
async function post(action,data,html=false){
  const response=await fetch('/__studio/log/'+action,{method:'POST',headers,body:JSON.stringify(data)});
  if(!response.ok){const info=await response.json();throw Object.assign(Error(info.message),{status:response.status});}
  return html?response.text():response.json();
}
function options(){
  const menu=el('entry');menu.replaceChildren(new Option('新增一条日志',''));
  for(const e of [...entries].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)))menu.add(new Option(e.date.slice(0,10)+' · '+e.repo+' · '+e.zh[0],e.sha));
  menu.value=editing;
}
function meta(){
  const data=editing?entries.find(e=>e.sha===editing):proof;
  el('evidence-box').hidden=!data;el('picker').hidden=Boolean(editing)||!proof;el('lookup').hidden=Boolean(editing);
  if(!data)return;
  el('metadata').textContent=data.repo+' · '+data.sha.slice(0,12)+' · 作者 '+(data.author||'（旧记录未保存）')+' · '+data.date.replace('T',' ').replace('+08:00',' 北京时间');
  el('file-current').textContent='依据文件：'+(editing?data.file:file||'尚未选择');
}
function showPage(page){
  directory=page.path;el('directory').textContent=directory||'仓库根目录';el('up').disabled=!directory;
  const dirs=page.entries.filter(e=>e.kind==='dir'),files=page.entries.filter(e=>e.kind==='file');
  el('folders').replaceChildren(new Option(dirs.length?'选择一个子目录':'当前目录没有子目录',''),...dirs.map(e=>new Option(e.name,e.path)));
  el('files').replaceChildren(new Option(files.length?'选择一个文件':'当前目录没有常规文件',''),...files.map(e=>new Option(e.name,e.path)));
  el('folders').disabled=!dirs.length;el('files').disabled=!files.length;if(files.some(e=>e.path===file))el('files').value=file;
}
function draft(){
  return {mode:editing?'edit':'new',sha:editing||undefined,token:proof?.token,file,
    zh:[el('zh-title').value,el('zh-body').value],en:[el('en-title').value,el('en-body').value]};
}
function canPreview(){return (editing||(proof&&file))&&textFields.every(id=>el(id).value.trim());}
function schedule({mark=true}={}){
  dirty=dirty||mark;generation++;previewOK=false;el('save').disabled=true;clearTimeout(timer);
  if(!canPreview()){el('preview').removeAttribute('srcdoc');el('status').textContent='选择依据文件并填好两种文字后可预览。';return;}
  if(latest){el('status').textContent='草稿已保留，请先对照磁盘版本。';return;}
  const version=generation;el('status').textContent='正在更新本机预览…';
  timer=setTimeout(async()=>{
    try{
      const html=await post('preview',{draft:draft(),locale:el('language').value},true);
      if(generation!==version)return;el('preview').srcdoc=html;previewOK=true;el('save').disabled=saving||!dirty;
      el('status').textContent=dirty?'预览已更新，可保存到本机。':'正在查看已保存的记录。';
    }catch(e){
      if(generation!==version)return;
      if(e.status===409){try{await compareDisk();}catch(err){el('status').textContent=err.message;}}
      else el('status').textContent=e.message;
    }
  },160);
}
el('preview').addEventListener('load',()=>{
  const sha=editing||proof?.sha;if(!sha)return;
  const frame=el('preview'),entry=frame.contentDocument?.getElementById('entry-'+sha.slice(0,7));
  if(entry)frame.contentWindow.scrollTo(0,Math.max(0,entry.offsetTop-30));
});
function enter(sha){
  editing=sha;proof=null;file='';directory='';lookupVersion++;latest=null;dirty=false;el('conflict').hidden=true;
  const record=entries.find(r=>r.sha===sha);for(const lang of ['zh','en']){
    el(lang+'-title').value=record?.[lang][0]||'';el(lang+'-body').value=record?.[lang][1]||'';
  }
  el('commit-url').value='';el('lookup-status').textContent=editing?'沿用这条记录原有的提交、日期和依据文件；此处只修改文字。':'';
  options();meta();schedule({mark:false});
}
el('entry').addEventListener('change',e=>{
  const next=e.target.value;
  if(dirty&&!confirm('切换记录将丢弃当前未保存的草稿。继续吗？')){e.target.value=editing;return;}
  enter(next);
});
el('commit-url').addEventListener('input',()=>{lookupVersion++;proof=null;file='';meta();el('lookup-status').textContent='';schedule();});
async function inspect(source){
  const version=++lookupVersion;proof=null;file='';meta();schedule({mark:false});
  el('lookup-status').textContent=source==='local'?'正在读取本机 Git 对象…':'正在匿名读取 GitHub 公开记录…';
  try{
    const info=await post('inspect-'+source,{url:el('commit-url').value});if(lookupVersion!==version)return;
    proof=info;showPage(info.page);meta();el('lookup-status').textContent=info.source==='local'?'已用本机 origin 和固定 Git 对象核对。当前公开可见性没有联网查询。':'已从 GitHub 匿名核对公开仓库和固定提交。';
  }catch(e){if(lookupVersion===version)el('lookup-status').textContent=e.message;}
}
el('local').addEventListener('click',()=>inspect('local'));el('public').addEventListener('click',()=>inspect('public'));
async function browse(path){
  if(!proof)return;const token=proof.token,turn=++lookupVersion;
  try{const page=await post('list',{token,directory:path});if(lookupVersion===turn&&proof?.token===token){showPage(page);el('lookup-status').textContent=proof.source==='local'?'正在选择本机 Git 树中的文件。':'正在选择 GitHub 公开提交中的文件。';}}
  catch(e){if(lookupVersion===turn)el('lookup-status').textContent=e.message;}
}
el('folders').addEventListener('change',e=>{if(e.target.value)browse(e.target.value);});
el('up').addEventListener('click',()=>browse(directory.split('/').slice(0,-1).join('/')));
el('files').addEventListener('change',e=>{file=e.target.value;meta();schedule();});
for(const id of textFields){el(id).maxLength=id.endsWith('title')?config.limits.title:config.limits.body;el(id).addEventListener('input',()=>schedule());}
el('language').addEventListener('change',()=>schedule({mark:false}));
async function compareDisk(){
  latest=await post('state',{});const sha=editing||proof?.sha,theirs=latest.entries.find(e=>e.sha===sha);
  el('disk-version').textContent=theirs?theirs.repo+' · '+theirs.sha.slice(0,12)+'\n'+theirs.zh.join('\n')+'\n\n'+theirs.en.join('\n'):'磁盘上还没有这条提交。加载最新列表会保留其他窗口的修改。';
  el('conflict').hidden=false;el('save').disabled=true;el('status').textContent='磁盘版本已经改变。输入框中的文字没有被覆盖。';
}
el('resolve').addEventListener('click',()=>{
  if(!latest)return;
  const target=editing||proof?.sha,record=latest.entries.find(e=>e.sha===target);
  if(editing&&!record){el('status').textContent='原记录已被移除。可先复制本稿，再切换为新增并重新核对提交。';return;}
  entries=latest.entries;revision=latest.revision;latest=null;el('conflict').hidden=true;
  if(record){editing=record.sha;proof=null;file='';}options();meta();schedule();
});
el('draft').addEventListener('submit',async e=>{
  e.preventDefault();if(!previewOK||saving||latest)return;
  const version=generation,target=editing||proof.sha,submitted=draft();
  saving=true;el('save').disabled=true;el('entry').disabled=true;el('language').disabled=true;
  for(const id of ['draft','lookup','picker'])el(id).inert=true;
  try{
    const saved=await post('save',{revision,draft:submitted});
    entries=saved.entries;revision=saved.revision;editing=target;proof=null;file='';options();meta();
    dirty=generation!==version;el('status').textContent=dirty?'上一版已保存，当前窗口还有新修改。':'已保存到本机。中英文日志页和订阅文件都已同步。';
  }catch(err){
    if(err.status===409){try{await compareDisk();}catch(e){el('status').textContent=e.message;}}
    else el('status').textContent=err.message;
  }finally{
    saving=false;el('entry').disabled=false;el('language').disabled=false;
    for(const id of ['draft','lookup','picker'])el(id).inert=false;
    el('save').disabled=!dirty||!previewOK||Boolean(latest);
  }
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
enter('');
