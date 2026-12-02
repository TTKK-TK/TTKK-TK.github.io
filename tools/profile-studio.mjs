import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {fieldLimits,validateProfile} from './profile.mjs';
import {renderPersonal,featuredCatalog,resolveFeatured,renderFeatured} from './personal.mjs';
import {serveSite} from './serve.mjs';
import {saveProfile,snapshot,featuredState,saveFeatured,currentOwners} from './studio/files.mjs';
import {logLimits,logState,applyDraft,saveLog} from './studio/log-files.mjs';
import {proofStore} from './studio/proofs.mjs';
import {renderLogbook} from './logbook.mjs';
import {ownerLimits} from './owner-projects.mjs';
import {ownerState,saveOwner,ownerPreview,covers,maxCoverBytes,inspectPublicRepo} from './studio/project-files.mjs';

const checkout=fileURLToPath(new URL('../',import.meta.url));
const resources={
  '/__studio/app.mjs':['app.mjs','text/javascript'],
  '/__studio/log.mjs':['log.mjs','text/javascript'],
  '/__studio/projects.mjs':['projects.mjs','text/javascript'],
  '/__studio/featured.mjs':['featured.mjs','text/javascript'],
  '/__studio/style.css':['style.css','text/css'],
};
const maxBytes=64000;
function reply(res,status,type,body) {
  res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'});
  res.end(body);
}
async function jsonBody(req) {
  let size=0;
  const parts=[];
  for await(const part of req){
    size+=part.length;
    if(size>maxBytes) throw Object.assign(Error('文字太长，暂时无法保存。'),{status:413});
    parts.push(part);
  }
  try {return JSON.parse(Buffer.concat(parts).toString('utf8'));}
  catch {throw Object.assign(Error('内容格式不正确，请重新读取。'),{status:400});}
}
async function coverBody(req){
  const chunks=[];let size=0;for await(const b of req){size+=b.length;if(size>maxCoverBytes)throw Object.assign(Error('封面转换后超过 3 MiB。'),{status:413});chunks.push(b);}
  return Buffer.concat(chunks);
}
export function createStudio(root=checkout,{fetcher=globalThis.fetch}={}) {
  const key=randomBytes(24).toString('hex');
  const proofs=proofStore(root,fetcher);
  const logOps=['state','inspect-local','inspect-public','list','preview','save'].map(s=>'/__studio/log/'+s);
  const images=covers(root),projectOps=['state','check','upload','preview','save'].map(s=>'/__studio/projects/'+s);
  const featureOps=['state','preview','save'].map(op=>'/__studio/featured/'+op);
  const generated=new Map(['/','/en/','/log/','/log/en/','/work/','/en/work/','/find/','/find/en/','/show/','/show/en/'].map(p=>[p,p.slice(1)+'index.html']));
  for(const path of ['/log/feed.xml','/log/en/feed.xml'])generated.set(path,path.slice(1));
  const server=createServer(async(req,res)=>{
    const host='127.0.0.1:'+server.address().port;
    const origin='http://'+host;
    if(req.headers.host!==host){reply(res,403,'text/plain','请使用启动窗口中的本机地址。');return;}
    const path=new URL(req.url,origin).pathname;
    if(!path.startsWith('/__studio')){
      if((req.method==='GET'||req.method==='HEAD')&&generated.has(path)){
        try{reply(res,200,path.endsWith('.xml')?'application/atom+xml':'text/html',await readFile(join(root,generated.get(path))));}
        catch{reply(res,404,'text/plain','没有找到本机页面。');}
        return;
      }
      const cover=/^\/assets\/owner-projects\/((?:project-cover|[a-f0-9]{64})\.png)$/.exec(path);
      if((req.method==='GET'||req.method==='HEAD')&&cover){
        try{const bytes=await images.get(cover[1]);res.writeHead(200,{'Content-Type':'image/png','Content-Length':bytes.length,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:bytes);}
        catch{reply(res,404,'text/plain','没有找到项目封面。');}
        return;
      }
      await serveSite(req,res);return;
    }
    try{
      if(req.method==='GET' && path==='/__studio/'){
        const {profile,revision}=await snapshot(root);
        const template=await readFile(new URL('./studio/index.html',import.meta.url),'utf8');
        const value=JSON.stringify({key,profile,revision,limits:fieldLimits}).replaceAll('<','\\u003c');
        reply(res,200,'text/html',template.replace('__CONFIG__',()=>value));return;
      }
      if(req.method==='GET' && Object.hasOwn(resources,path)){
        const [file,type]=resources[path];
        reply(res,200,type,await readFile(new URL('./studio/'+file,import.meta.url)));return;
      }
      if(req.method==='GET'&&path==='/__studio/log/'){
        const state=await logState(root),template=await readFile(new URL('./studio/log.html',import.meta.url),'utf8');
        const value=JSON.stringify({key,...state,limits:logLimits}).replaceAll('<','\\u003c');
        reply(res,200,'text/html',template.replace('__CONFIG__',()=>value));return;
      }
      if(req.method==='GET'&&path==='/__studio/projects/'){
        const state=await ownerState(root),template=await readFile(new URL('./studio/projects.html',import.meta.url),'utf8');
        const value=JSON.stringify({key,...state,limits:ownerLimits}).replaceAll('<','\\u003c');
        reply(res,200,'text/html',template.replace('__CONFIG__',()=>value));return;
      }
      if(req.method==='GET'&&path==='/__studio/featured/'){
        const state=await featuredState(root),template=await readFile(new URL('./studio/featured.html',import.meta.url),'utf8');
        const value=JSON.stringify({key,...state}).replaceAll('<','\\u003c');
        reply(res,200,'text/html',template.replace('__CONFIG__',()=>value));return;
      }
      if(req.method!=='POST'||!['/__studio/preview','/__studio/save',...logOps,...projectOps,...featureOps].includes(path)){
        reply(res,404,'text/plain','没有这个编辑入口。');return;
      }
      const upload=path==='/__studio/projects/upload';
      if(req.headers.origin!==origin || req.headers['x-studio-key']!==key || req.headers['content-type']?.split(';')[0] !==(upload?'image/png':'application/json')){
        reply(res,403,'application/json',JSON.stringify({message:'请在当前编辑器窗口中保存。'}));return;
      }
      if(upload){reply(res,200,'application/json',JSON.stringify({cover:images.stage(await coverBody(req))}));return;}
      const payload=await jsonBody(req);
      if(featureOps.includes(path)){
        const op=path.split('/').at(-1),send=data=>reply(res,200,'application/json',JSON.stringify(data));
        if(op==='state'){send(await featuredState(root));return;}
        if(op==='save'){send(await saveFeatured(root,payload?.ids,payload?.revision));return;}
        const records=await currentOwners(root),lang=payload?.locale==='en'?'en':'zh';
        const chosen=resolveFeatured(payload?.ids,featuredCatalog(records),{strict:true}).ids;
        const base=origin+(lang==='en'?'/en/':'/');
        const html='<!doctype html><html lang="'+(lang==='en'?'en':'zh-CN')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="'+base+'"><link rel="stylesheet" href="/personal.css"><title>首页精选预览</title></head><body><main class="shell work"><div class="cards">'+renderFeatured(lang,chosen,records)+'</div></main></body></html>';
        reply(res,200,'text/html',html);return;
      }
      if(projectOps.includes(path)){
        const op=path.split('/').at(-1),send=data=>reply(res,200,'application/json',JSON.stringify(data));
        if(op==='state'){send(await ownerState(root));return;}
        if(op==='check'){send(await inspectPublicRepo(payload?.source,fetcher));return;}
        if(op==='preview'){send(ownerPreview(payload?.record,payload?.locale==='en'?'en':'zh'));return;}
        send(await saveOwner(root,payload?.draft,payload?.revision,images));return;
      }
      if(logOps.includes(path)){
        const op=path.split('/').at(-1),send=data=>reply(res,200,'application/json',JSON.stringify(data));
        if(op==='state'){send(await logState(root));return;}
        if(op==='inspect-local'||op==='inspect-public'){send(await proofs.inspect(payload?.url,op==='inspect-local'?'local':'github'));return;}
        if(op==='list'){send(await proofs.list(payload?.token,payload?.directory));return;}
        if(op==='preview'){
          const entries=applyDraft((await logState(root)).entries,payload?.draft,proofs),lang=payload.locale==='en'?'en':'zh';
          const base=origin+(lang==='en'?'/log/en/':'/log/');
          reply(res,200,'text/html',renderLogbook(lang,entries).replace('<head>','<head><base href="'+base+'">'));return;
        }
        send(await saveLog(root,payload?.draft,payload?.revision,proofs));return;
      }
      let profile;
      try{profile=validateProfile(payload?.profile);}catch(e){throw Object.assign(e,{status:400});}
      if(path==='/__studio/preview'){
        const locale=payload.locale==='en'?'en':'zh';
        const base=origin+(locale==='en'?'/en/':'/');
        const [disk,records]=await Promise.all([snapshot(root),currentOwners(root)]);
        const saved=JSON.parse(disk.bytes[0]);
        const html=renderPersonal(locale,{...profile,featured:saved.featured},records).replace('<head>','<head><base href="'+base+'">');
        reply(res,200,'text/html',html);return;
      }
      const revision=await saveProfile(root,profile,payload.revision);
      reply(res,200,'application/json',JSON.stringify({revision}));
    }catch(error){
      const status=error.status||500;
      reply(res,status,'application/json',JSON.stringify({message:status===500?'本机文件暂时无法读取或保存。':error.message,code:error.publicCode}));
    }
  });
  return server;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const server=createStudio();
  server.listen(0,'127.0.0.1',()=>{
    const url='http://127.0.0.1:'+server.address().port+'/__studio/';
    console.log('编辑我的个人网站  '+url+'\n关闭这个窗口即可结束本地编辑。');
    if(!process.argv.includes('--open')) return;
    const command=process.platform==='win32'?'rundll32.exe':process.platform==='darwin'?'open':'xdg-open';
    const args=process.platform==='win32'?['url.dll,FileProtocolHandler',url]:[url];
    const opener=spawn(command,args,{stdio:'ignore',windowsHide:true});
    opener.on('error',()=>console.log('请在浏览器中打开上方本机地址。'));
    opener.unref();
  });
}
