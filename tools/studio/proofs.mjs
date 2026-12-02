import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {realpath} from 'node:fs/promises';
import {dirname,join,relative,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {safeLogPath} from '../logbook.mjs';

const exec=promisify(execFile),oid=/^[0-9a-f]{40}$/;
export const problem=(status,message)=>Object.assign(new Error(message),{status});
export function parseCommit(value){
  const m=typeof value==='string'&&/^https:\/\/github\.com\/TTKK-TK\/([A-Za-z0-9][A-Za-z0-9_.-]{0,99})\/commit\/([0-9a-fA-F]{40})\/?$/.exec(value.trim());
  if(!m||m[1].endsWith('.')||m[1].toLowerCase().endsWith('.git'))throw problem(400,'请粘贴 TTKK-TK 公开仓库的完整提交链接，末尾是 40 位 SHA。');
  return {repo:m[1],sha:m[2].toLowerCase()};
}
function authored(value,name){
  const time=Date.parse(value);
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)||!Number.isFinite(time)||typeof name!=='string'||!name.trim()||/[\x00-\x1f\x7f]/.test(name))throw problem(422,'Git 对象缺少有效的作者或作者时间。');
  return {author:name,date:new Date(time+8*3600000).toISOString().slice(0,19)+'+08:00'};
}
function trustedOrigin(value,repo){
  const end='TTKK-TK/'+repo;
  return [end,end+'.git'].some(path=>['https://github.com/'+path,'git@github.com:'+path,'ssh://git@github.com/'+path].includes(value));
}
async function git(cwd,args){
  // Fixed, read-only plumbing; remove caller Git/SSH/token variables and disable transports and lazy-fetch.
  const env={PATH:process.env.PATH,SystemRoot:process.env.SystemRoot||'',TEMP:process.env.TEMP||'',TMP:process.env.TMP||'',
    GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1',
    GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0',LC_ALL:'C'};
  try{
    const {stdout}=await exec('git',['--no-replace-objects','-C',cwd,'-c','core.fsmonitor=false',...args],
      {env,encoding:'buffer',maxBuffer:8*1024*1024,timeout:10000,windowsHide:true});
    return stdout.toString('utf8');
  }catch{throw problem(422,'本机未能读取这个 Git 对象。确认仓库和完整 SHA 后重试；已公开的提交也能通过下方 GitHub 按钮读取。');}
}
async function localProof(root,key){
  const actualRoot=await realpath(root),workspace=dirname(actualRoot);
  const candidate=key.repo==='TTKK-TK.github.io'?actualRoot:join(workspace,key.repo);
  let cwd;
  try{cwd=await realpath(candidate);}catch{throw problem(404,'同一工作区未找到这个本机仓库。可以手动选择从 GitHub 读取。');}
  if(relative(workspace,dirname(cwd))!=='')throw problem(403,'这个目录不在网站所在的工作区中。');
  const top=(await git(cwd,['rev-parse','--show-toplevel'])).trim();
  if(relative(cwd,await realpath(resolve(top)))!=='')throw problem(403,'该目录不是所选仓库的根目录。');
  const origins=(await git(cwd,['config','--local','--no-includes','--get-all','remote.origin.url'])).trim().split(/\r?\n/);
  if(origins.length!==1||!trustedOrigin(origins[0],key.repo))throw problem(403,'本机 origin 与提交链接的 GitHub 仓库不一致。');
  const raw=await git(cwd,['show','--no-patch','--no-show-signature','--format=%H%x00%T%x00%aI%x00%an',key.sha,'--']);
  const [sha,tree,date,name]=raw.replace(/\r?\n$/,'').split('\0');
  if(sha!==key.sha||!oid.test(tree))throw problem(422,'该 SHA 不是相符的提交对象。');
  const readTree=async id=>{
    const rawTree=await git(cwd,['ls-tree','-z',id]);
    return rawTree.split('\0').filter(Boolean).map(record=>{
      const tab=record.indexOf('\t'),[mode,type,sha]=record.slice(0,tab).split(' ');
      return {mode,type,sha,path:record.slice(tab+1)};
    });
  };
  return {...key,...authored(date,name),tree,source:'local',readTree};
}
async function publicProof(key,fetcher){
  const api='https://api.github.com/repos/TTKK-TK/'+key.repo;
  async function read(suffix){
    let response;
    try{response=await fetcher(api+suffix,{method:'GET',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000),
      headers:{Accept:'application/vnd.github+json','User-Agent':'TTKK-public-log-editor','X-GitHub-Api-Version':'2022-11-28'}});}
    catch{throw problem(502,'GitHub 暂时无法连接；文字保留在当前窗口。');}
    if(!response.ok){
      const limited=response.status===403||response.status===429;
      throw problem(limited?429:response.status===404?404:502,limited?'GitHub 匿名读取受限，稍后重试或改用本机仓库。':'GitHub 没有返回这个公开仓库、提交或目录。');
    }
    const parts=[];let bytes=0;
    for await(const part of response.body){bytes+=part.length;if(bytes>8*1024*1024)throw problem(422,'GitHub 返回的单个目录过大，请改用本机仓库。');parts.push(part);}
    try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw problem(502,'GitHub 返回了无法读取的内容。');}
  }
  const meta=await read('');
  if(meta?.private!==false||meta.full_name!=='TTKK-TK/'+key.repo)throw problem(403,'公开仓库身份与链接不一致。');
  const commit=await read('/git/commits/'+key.sha),tree=commit?.tree?.sha;
  if(commit?.sha!==key.sha||!oid.test(tree))throw problem(422,'GitHub 返回的提交对象不匹配。');
  const readTree=async id=>{
    const obj=await read('/git/trees/'+id);
    if(obj?.sha!==id||!Array.isArray(obj.tree)||obj.truncated)throw problem(422,'目录无法完整核对，请改用本机仓库。');
    return obj.tree;
  };
  return {...key,...authored(commit.author?.date,commit.author?.name),tree,source:'github',readTree};
}
export function proofStore(root,fetcher=globalThis.fetch){
  const sessions=new Map();
  function get(token){
    const p=sessions.get(token);if(!p)throw problem(410,'本次核对记录已失效，请重新核对提交。');return p;
  }
  async function directory(p,path){
    if(path!==''&&!safeLogPath(path))throw problem(400,'目录路径无效。');
    if(p.pages.has(path))return p.pages.get(path);
    const id=p.dirs.get(path);if(!id)throw problem(404,'固定提交中没有这个目录。');
    const entries=[];
    for(const e of await p.readTree(id)){
      if(!oid.test(e.sha)||typeof e.path!=='string'||e.path.includes('/')||e.path.includes('\uFFFD')||!safeLogPath(e.path))continue;
      const full=path?path+'/'+e.path:e.path;
      if(e.type==='tree'&&e.mode==='040000'){p.dirs.set(full,e.sha);entries.push({kind:'dir',name:e.path,path:full});}
      else if(e.type==='blob'&&['100644','100755'].includes(e.mode)){p.files.add(full);entries.push({kind:'file',name:e.path,path:full});}
    }
    entries.sort((a,b)=>a.kind===b.kind?(a.name<b.name?-1:a.name>b.name?1:0):a.kind==='dir'?-1:1);
    const page={path,entries};p.pages.set(path,page);return page;
  }
  return {
    async inspect(value,source){
      const key=parseCommit(value),p=source==='github'?await publicProof(key,fetcher):await localProof(root,key);
      p.dirs=new Map([['',p.tree]]);p.files=new Set();p.pages=new Map();
      const page=await directory(p,'');const token=randomUUID();sessions.set(token,p);
      if(sessions.size>32)sessions.delete(sessions.keys().next().value);
      return {token,repo:p.repo,sha:p.sha,date:p.date,author:p.author,source:p.source,page};
    },
    async list(token,path){return directory(get(token),path);},
    entry(token,path){
      const p=get(token);if(!p.files.has(path))throw problem(422,'请从已核对的提交目录里选择一个常规文件。');
      return {repo:p.repo,sha:p.sha,date:p.date,author:p.author,file:path};
    }
  };
}
