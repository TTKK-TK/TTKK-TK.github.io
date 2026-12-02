import {createHash,randomUUID} from 'node:crypto';
import {open,readFile,writeFile,rename,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {validateProfile} from '../profile.mjs';
import {renderPersonal} from '../personal.mjs';

const files=['data/profile.json','index.html','en/index.html'];
function problem(status,message){return Object.assign(new Error(message),{status});}

export async function snapshotFiles(root,paths) {
  const bytes=await Promise.all(paths.map(file=>readFile(join(root,file))));
  const hash=createHash('sha256');
  for (const buffer of bytes) { hash.update(buffer); hash.update('\0'); }
  return {revision:hash.digest('hex'),bytes};
}
export async function snapshot(root){
  const state=await snapshotFiles(root,files);
  return {...state,profile:validateProfile(JSON.parse(state.bytes[0].toString('utf8')))};
}
async function reserve(root,name) {
  const lock=join(root,'data','.'+name+'-editor.lock');
  try {
    const handle=await open(lock,'wx');
    try {await handle.writeFile(String(process.pid));} finally {await handle.close();}
    return lock;
  } catch (error) {
    if(error.code!=='EEXIST') throw error;
    // A healthy writer releases the lock in finally. Reclaim a lock from a crashed editor.
    const info=await stat(lock).catch(()=>null);
    if(!info) return reserve(root,name);
    if(Date.now()-info.mtimeMs>10000){
      const pid=Number(await readFile(lock,'utf8').catch(()=>''));
      let alive=Number.isSafeInteger(pid)&&pid>0;
      if(alive){try{process.kill(pid,0);}catch(e){alive=e.code!=='ESRCH';}}
      if(!alive){await rm(lock,{force:true});return reserve(root,name);}
    }
    throw problem(409,'另一个窗口正在保存。请稍后重试。');
  }
}

export async function writeSet(root,paths,name,expected,render) {
  const lock=await reserve(root,name);
  const staged=[], replaced=[];
  let before,undoAttachment;
  try {
    before=await snapshotFiles(root,paths);
    if(expected!==before.revision) throw problem(409,'已有其他修改。请先重新读取，再保存你的文字。');
    const rendered=await render(before);
    const content=Array.isArray(rendered)?rendered:rendered.content;
    for(let i=0;i<paths.length;i++){
      const target=join(root,paths[i]);
      const temp=target+'.'+randomUUID()+'.tmp';
      staged.push(temp);
      await writeFile(temp,content[i],{flag:'wx'});
    }
    if((await snapshotFiles(root,paths)).revision!==expected)throw problem(409,'文件在保存期间发生变化，本次没有写入。');
    if(rendered.install)undoAttachment=await rendered.install();
    for(let i=0;i<paths.length;i++){
      await rename(staged[i],join(root,paths[i]));
      replaced.push(i);
    }
    return (await snapshotFiles(root,paths)).revision;
  }catch(error){
    for(const i of replaced.reverse()) await writeFile(join(root,paths[i]),before.bytes[i]);
    if(undoAttachment)await undoAttachment();
    throw error;
  }finally{
    await Promise.all(staged.map(file=>rm(file,{force:true})));
    await rm(lock,{force:true});
  }
}
export async function saveProfile(root,payload,expected){
  const profile=validateProfile(payload);
  return writeSet(root,files,'profile',expected,()=>[JSON.stringify(profile,null,2)+'\n',renderPersonal('zh',profile),renderPersonal('en',profile)]);
}
