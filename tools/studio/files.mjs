import {createHash,randomUUID} from 'node:crypto';
import {open,readFile,writeFile,rename,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {validateProfile} from '../profile.mjs';
import {defaultFeatured,featuredCatalog,resolveFeatured,renderPersonal} from '../personal.mjs';
import {validateOwnerProjects} from '../owner-projects.mjs';

export const homePaths=['data/profile.json','index.html','en/index.html'];
export const homeLock='site-home';
function problem(status,message){return Object.assign(new Error(message),{status});}

export async function snapshotFiles(root,paths,optional=[]) {
  const bytes=await Promise.all(paths.map(async file=>{
    try{return await readFile(join(root,file));}
    catch(error){if(error.code==='ENOENT'&&optional.includes(file))return null;throw error;}
  }));
  const hash=createHash('sha256');
  for(const buffer of bytes){
    if(!optional.length){hash.update(buffer).update('\0');continue;}
    // A missing optional output differs from an existing empty file.
    hash.update(String(buffer?.length??-1)+':');
    if(buffer)hash.update(buffer);
  }
  return {revision:hash.digest('hex'),bytes};
}
export async function snapshot(root){
  const state=await snapshotFiles(root,homePaths);
  return {...state,profile:validateProfile(JSON.parse(state.bytes[0].toString('utf8')))};
}
export async function currentOwners(root){
  let source;
  try{source=await readFile(join(root,'data/owner-projects.json'),'utf8');}
  catch(error){if(error.code==='ENOENT')return [];throw error;}
  return validateOwnerProjects(JSON.parse(source));
}
function catalogRevision(records){return createHash('sha256').update(JSON.stringify(records)).digest('hex');}
export async function featuredState(root){
  const [home,records]=await Promise.all([snapshot(root),currentOwners(root)]);
  const catalog=featuredCatalog(records),saved=JSON.parse(home.bytes[0]).featured;
  return {...resolveFeatured(saved,catalog),catalog,defaults:defaultFeatured,revision:home.revision+'.'+catalogRevision(records)};
}
export async function saveFeatured(root,ids,expected){
  const [homeRevision,ownersRevision]=String(expected).split('.');
  await writeSet(root,homePaths,homeLock,homeRevision,async({bytes})=>{
    const records=await currentOwners(root);
    if(catalogRevision(records)!==ownersRevision)throw problem(409,'项目目录已更新，请先对照最新作品再保存。');
    const chosen=resolveFeatured(ids,featuredCatalog(records),{strict:true}).ids;
    const profile=validateProfile(JSON.parse(bytes[0]));
    if(chosen.length!==defaultFeatured.length||chosen.some((id,i)=>id!==defaultFeatured[i]))profile.featured=chosen;
    return [JSON.stringify(profile,null,2)+'\n',...['zh','en'].map(lang=>renderPersonal(lang,profile,records))];
  });
  return featuredState(root);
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

export async function writeSet(root,paths,name,expected,render,optional=[]) {
  const lock=await reserve(root,name);
  const staged=[], replaced=[];
  let before,undoAttachment;
  try {
    before=await snapshotFiles(root,paths,optional);
    if(expected!==before.revision) throw problem(409,'已有其他修改。请先重新读取，再保存你的文字。');
    const rendered=await render(before);
    const content=Array.isArray(rendered)?rendered:rendered.content;
    for(let i=0;i<paths.length;i++){
      if(before.bytes[i]?.equals(Buffer.from(content[i])))continue;
      const target=join(root,paths[i]);
      const temp=target+'.'+randomUUID()+'.tmp';
      staged[i]=temp;
      await writeFile(temp,content[i],{flag:'wx'});
    }
    if((await snapshotFiles(root,paths,optional)).revision!==expected)throw problem(409,'文件在保存期间发生变化，本次没有写入。');
    if(rendered.install)undoAttachment=await rendered.install();
    for(let i=0;i<paths.length;i++){
      if(!staged[i])continue;
      await rename(staged[i],join(root,paths[i]));
      replaced.push(i);
    }
    return (await snapshotFiles(root,paths,optional)).revision;
  }catch(error){
    for(const i of replaced.reverse()){
      const path=join(root,paths[i]);
      if(before.bytes[i]===null)await rm(path,{force:true});
      else await writeFile(path,before.bytes[i]);
    }
    if(undoAttachment)await undoAttachment();
    throw error;
  }finally{
    await Promise.all(staged.map(file=>rm(file,{force:true})));
    await rm(lock,{force:true});
  }
}
export async function saveProfile(root,payload,expected){
  const profile=validateProfile(payload);
  return writeSet(root,homePaths,homeLock,expected,async({bytes})=>{
    const persisted=JSON.parse(bytes[0]),records=await currentOwners(root);
    if(Object.hasOwn(persisted,'featured'))profile.featured=persisted.featured;
    return [JSON.stringify(profile,null,2)+'\n',...['zh','en'].map(lang=>renderPersonal(lang,profile,records))];
  });
}
