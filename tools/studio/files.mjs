import {createHash,randomUUID} from 'node:crypto';
import {open,readFile,writeFile,rename,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {validateProfile} from '../profile.mjs';
import {renderPersonal} from '../personal.mjs';

const files=['data/profile.json','index.html','en/index.html'];
function problem(status,message){return Object.assign(new Error(message),{status});}

export async function snapshot(root) {
  const bytes=await Promise.all(files.map(file=>readFile(join(root,file))));
  const hash=createHash('sha256');
  for (const buffer of bytes) { hash.update(buffer); hash.update('\0'); }
  return {profile:validateProfile(JSON.parse(bytes[0].toString('utf8'))),revision:hash.digest('hex'),bytes};
}
async function reserve(root) {
  const lock=join(root,'data','.profile-editor.lock');
  try {
    const handle=await open(lock,'wx');
    try {await handle.writeFile(String(process.pid));} finally {await handle.close();}
    return lock;
  } catch (error) {
    if(error.code!=='EEXIST') throw error;
    // A healthy writer releases the lock in finally. Reclaim a lock from a crashed editor.
    const info=await stat(lock).catch(()=>null);
    if(!info) return reserve(root);
    if(Date.now()-info.mtimeMs>10000){
      const pid=Number(await readFile(lock,'utf8').catch(()=>''));
      let alive=Number.isSafeInteger(pid)&&pid>0;
      if(alive){try{process.kill(pid,0);}catch(e){alive=e.code!=='ESRCH';}}
      if(!alive){await rm(lock,{force:true});return reserve(root);}
    }
    throw problem(409,'另一个窗口正在保存。请稍后重试。');
  }
}

export async function saveProfile(root, payload, expected) {
  const profile=validateProfile(payload);
  const lock=await reserve(root);
  const staged=[], replaced=[];
  let before;
  try {
    before=await snapshot(root);
    if(expected!==before.revision) throw problem(409,'已有其他修改。请先重新读取，再保存你的文字。');
    const content=[JSON.stringify(profile,null,2)+'\n',renderPersonal('zh',profile),renderPersonal('en',profile)];
    for(let i=0;i<files.length;i++){
      const target=join(root,files[i]);
      const temp=target+'.'+randomUUID()+'.tmp';
      staged.push(temp);
      await writeFile(temp,content[i],{flag:'wx'});
    }
    for(let i=0;i<files.length;i++){
      await rename(staged[i],join(root,files[i]));
      replaced.push(i);
    }
    return (await snapshot(root)).revision;
  }catch(error){
    for(const i of replaced.reverse()) await writeFile(join(root,files[i]),before.bytes[i]);
    throw error;
  }finally{
    await Promise.all(staged.map(file=>rm(file,{force:true})));
    await rm(lock,{force:true});
  }
}
