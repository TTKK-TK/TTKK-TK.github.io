import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {realpath,lstat,open,readFile,unlink} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {render} from '../build.mjs';
import {renderFind} from '../find.mjs';
import {renderShowcase} from '../showcase.mjs';
import {ownerRecord,ownerProjectID,repositoryURL,validateOwnerProjects,ownerProjectViews,defaultOwnerCover} from '../owner-projects.mjs';
import {homeLock,homePaths,snapshotFiles,writeSet} from './files.mjs';
import {renderPersonal} from '../personal.mjs';
import {problem} from './proofs.mjs';

export const ownerPaths=['data/owner-projects.json','work/index.html','en/work/index.html','find/index.html','find/en/index.html','show/index.html','show/en/index.html'];
const editedPaths=[...ownerPaths,...homePaths];
export const maxCoverBytes=3*1024*1024;
const pngHead=Buffer.from([137,80,78,71,13,10,26,10]);
const digest=buffer=>createHash('sha256').update(buffer).digest('hex');
const crc=Uint32Array.from({length:256},(_,i)=>{let v=i;for(let j=0;j<8;j++)v=(v&1)?0xedb88320^(v>>>1):v>>>1;return v>>>0;});
export function cleanPNG(data){
  const fail=()=>{throw problem(400,'封面必须是浏览器转换过的有效 PNG，最长边不超过 1200 像素。');};
  if(!Buffer.isBuffer(data)||data.length>maxCoverBytes||!data.subarray(0,8).equals(pngHead))fail();
  const keep=[pngHead],compressed=[];let at=8,width,height,channels,ended=false;
  while(at+12<=data.length){
    const size=data.readUInt32BE(at),end=at+12+size;if(end>data.length)fail();
    const type=data.toString('ascii',at+4,at+8),body=data.subarray(at+8,end-4);
    let value=0xffffffff;for(const b of data.subarray(at+4,end-4))value=crc[(value^b)&255]^(value>>>8);
    if((value^0xffffffff)>>>0!==data.readUInt32BE(end-4))fail();
    if(at===8&&type!=='IHDR')fail();
    if(type==='IHDR'){
      if(at!==8||size!==13)fail();width=body.readUInt32BE(0);height=body.readUInt32BE(4);
      channels=({2:3,6:4})[body[9]];
      if(!width||!height||width>1200||height>1200||width*height>1000000||body[8]!==8||!channels||body[10]||body[11]||body[12])fail();
    }else if(type==='IDAT')compressed.push(body);
    else if(type==='IEND'){if(size||end!==data.length)fail();ended=true;}
    else if(type[0]===type[0].toUpperCase())fail();
    // Strip ancillary text, EXIF, profiles and other metadata. Retain RGB pixels only.
    if(['IHDR','IDAT','IEND'].includes(type))keep.push(data.subarray(at,end));
    at=end;if(ended)break;
  }
  if(!ended||!compressed.length)fail();
  const stride=1+width*channels,expected=height*stride;let raw;
  try{raw=inflateSync(Buffer.concat(compressed),{maxOutputLength:expected});}catch{fail();}
  if(raw.length!==expected)fail();for(let i=0;i<raw.length;i+=stride)if(raw[i]>4)fail();
  return Buffer.concat(keep);
}
function parse(bytes){return validateOwnerProjects(JSON.parse(bytes[0].toString('utf8')));}
export async function ownerState(root){
  const state=await snapshotFiles(root,editedPaths);return stateFor(parse(state.bytes),state.revision);
}
function stateFor(records,revision){
  return {records,revision,ids:Object.fromEntries(records.map(r=>[r.source,ownerProjectID(r)]))};
}
const linkConflict=message=>Object.assign(problem(409,message),{publicCode:'project-link-conflict'});
export function updateOwner(records,draft){
  let incoming;try{incoming=ownerRecord(draft?.record);}catch(e){throw problem(400,e.message);}
  // Only the previous disk record may supply a permanent link; never take it from a draft.
  delete incoming.permalink;
  const id=repositoryURL(incoming.source).id;
  const index=records.findIndex(r=>repositoryURL(r.source).id===id||ownerProjectID(r)===id);
  if(draft.mode==='new'){
    if(index>=0)throw linkConflict('这个仓库地址或永久链接已被现有作品使用。请更换地址，或从列表选择原作品。');
    return [...records,incoming];
  }
  if(draft.mode!=='edit'||typeof draft.id!=='string')throw problem(400,'项目编辑方式无效。');
  const original=records.findIndex(r=>ownerProjectID(r)===draft.id);
  if(original<0)throw problem(409,'原项目已经移除或改名。请对照最新数据后再保存。');
  if(index>=0&&index!==original)throw linkConflict('这个仓库地址或永久链接已用于另一件作品，请更换仓库地址。');
  if(id!==draft.id)incoming.permalink=draft.id;
  return records.map((r,i)=>i===original?incoming:r);
}
export function renderOwnerPages(records){
  return [render('zh',records),render('en',records),renderFind('zh',records),renderFind('en',records),renderShowcase('zh',records),renderShowcase('en',records)];
}
export function covers(root){
  const staged=new Map();let total=0;
  async function directory(){
    const actual=await realpath(root),where=join(actual,'assets','owner-projects'),resolved=await realpath(where);
    if(relative(actual,resolved)!==relative(actual,where))throw problem(403,'项目封面目录不能指向其他位置。');
    return resolved;
  }
  async function existing(name){
    const path=join(await directory(),name);
    const info=await lstat(path);
    if(!info.isFile()||info.isSymbolicLink()||info.size>maxCoverBytes)throw problem(403,'项目封面文件无效。');
    const b=await readFile(path);
    if(name!=='project-cover.png'&&digest(b)!==name.slice(0,-4))throw problem(422,'已保存的封面内容与文件标识不一致。');
    return b;
  }
  return {
    stage(raw){
      const bytes=cleanPNG(raw),hash=digest(bytes);
      if(!staged.has(hash)){staged.set(hash,bytes);total+=bytes.length;}
      while(staged.size>16||total>12*1024*1024){const key=staged.keys().next().value;total-=staged.get(key).length;staged.delete(key);}
      return '/assets/owner-projects/'+hash+'.png';
    },
    async get(name){
      if(!/^(?:project-cover|[a-f0-9]{64})\.png$/.test(name))throw problem(404,'没有这张项目封面。');
      return staged.get(name.slice(0,-4))||await existing(name);
    },
    async install(cover){
      if(!cover)return null;
      const name=cover.split('/').at(-1),hash=name.slice(0,-4);
      try{await existing(name);return null;}catch(e){if(e.code!=='ENOENT')throw e;}
      const bytes=staged.get(hash);if(!bytes)throw problem(422,'封面预览已失效，请重新选取图片。');
      const target=join(await directory(),name);let handle;
      try{handle=await open(target,'wx');}catch(e){if(e.code==='EEXIST'){await existing(name);return null;}throw e;}
      try{await handle.writeFile(bytes);}catch(e){await handle.close();await unlink(target);throw e;}
      await handle.close();return ()=>unlink(target);
    }
  };
}
export async function saveOwner(root,draft,expected,images){
  let records;
  const revision=await writeSet(root,editedPaths,homeLock,expected,({bytes})=>{
    records=updateOwner(parse(bytes),draft);
    const record=records.find(r=>r.source===repositoryURL(draft.record.source).source);
    const profileBytes=bytes[ownerPaths.length],profile=JSON.parse(profileBytes);
    const homes=[profileBytes,...['zh','en'].map(lang=>renderPersonal(lang,profile,records))];
    return {content:[JSON.stringify(records,null,2)+'\n',...renderOwnerPages(records),...homes],install:()=>images.install(record.cover)};
  });
  return stateFor(records,revision);
}
export function ownerPreview(record,lang){
  let view;try{[view]=ownerProjectViews(lang,[record]);}catch(e){throw problem(400,e.message);}
  return {view,hasCover:view.image!==defaultOwnerCover};
}
export async function inspectPublicRepo(input,fetcher){
  let key;try{key=repositoryURL(input);}catch(e){throw problem(400,e.message);}
  let response;try{response=await fetcher('https://api.github.com/repos/'+key.owner+'/'+key.repo,{method:'GET',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10000),headers:{Accept:'application/vnd.github+json','User-Agent':'TTKK-local-project-editor','X-GitHub-Api-Version':'2022-11-28'}});}
  catch{throw problem(502,'未取得 GitHub 公开信息。仍可按填写的仓库地址保存。');}
  if(!response.ok)throw problem(response.status===429||response.status===403?429:404,'未确认仓库公开状态。请检查地址，或继续离线填写。');
  const parts=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>256*1024)throw problem(502,'GitHub 仓库信息过大。');parts.push(chunk);}
  let info;try{info=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw problem(502,'GitHub 返回了无法读取的仓库信息。');}
  if(info?.private!==false||info.full_name?.toLowerCase()!==(key.owner+'/'+key.repo).toLowerCase())throw problem(422,'GitHub 返回的公开仓库与所填地址不匹配。');
  return {source:key.source,public:true};
}
