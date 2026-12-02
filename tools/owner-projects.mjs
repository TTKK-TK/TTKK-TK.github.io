import {readFileSync} from 'node:fs';
import {projects} from '../data/projects.mjs';

export const defaultOwnerCover='/assets/owner-projects/project-cover.png';
const placeholders=new Set(projects.map(p=>('ttkk-tk/'+p.repo).toLowerCase()));
export const ownerLimits={title:100,desc:800,tag:40,tags:12,imageAlt:240};
export function repositoryURL(value){
  if(typeof value!=='string')throw Error('请填写完整的 GitHub 仓库地址。');
  const m=/^https:\/\/github\.com\/([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)\/([A-Za-z0-9_.-]{1,100})\/?$/i.exec(value.trim());
  if(!m||m[1].length>39||m[2]==='.'||m[2]==='..')throw Error('仓库地址应为 https://github.com/账户/仓库，不含分支、子路径或凭据。');
  const owner=m[1],repo=m[2].replace(/\.git$/i,'');
  if(!repo||repo==='.'||repo==='..')throw Error('GitHub 仓库名无效。');
  return {owner,repo,source:'https://github.com/'+owner+'/'+repo,
    id:'owner-'+(owner.toLowerCase()==='ttkk-tk'?repo.toLowerCase():owner.toLowerCase()+'~'+repo.toLowerCase())};
}
// A project's address on this site belongs to the work, even if its Git repository moves.
export function ownerProjectID(record){return record.permalink??repositoryURL(record.source).id;}
function validPermalink(value){
  if(typeof value!=='string'||!value.startsWith('owner-')||value.length>146)return false;
  const parts=value.slice(6).split('~');
  if(parts.length>2)return false;
  const [owner,repo]=parts.length===2?parts:['TTKK-TK',parts[0]];
  try{return repositoryURL('https://github.com/'+owner+'/'+repo).id===value;}catch{return false;}
}
export function optionalPublicURL(value){
  if(value===undefined||value===null||value==='')return null;
  if(typeof value!=='string'||value.length>2048||/[\s\x00-\x1f\x7f\\]/.test(value))throw Error('演示与验证链接请使用公开 HTTPS 网址。');
  let url;try{url=new URL(value);}catch{throw Error('演示与验证链接须为完整 HTTPS 网址。');}
  const h=url.hostname.toLowerCase();
  if(url.protocol!=='https:'||url.username||url.password||!h||h==='localhost'||h.endsWith('.localhost')||h.endsWith('.local')||
      /^127\.|^0\.|^10\.|^192\.168\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\./.test(h)||h==='[::1]'||h==='[::]')
    throw Error('请使用公开 HTTPS 网址，不要填写本机地址或账号密码。');
  return url.href;
}
function plain(value,max,empty=false){
  if(empty&&(value===undefined||value===null))return '';
  if(typeof value!=='string'||(!empty&&!value.trim())||[...value].length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value))throw Error('请检查中英文项目名称、简介、标签和封面说明的长度。');
  return value.trim();
}
export function ownerRecord(input){
  const ref=repositoryURL(input?.source);
  if(placeholders.has((ref.owner+'/'+ref.repo).toLowerCase()))throw Error('这个仓库已在固定作品目录中，请选择一个新的个人项目。');
  const cover=input.cover??null;
  if(cover!==null&&(typeof cover!=='string'||!/^\/assets\/owner-projects\/[a-f0-9]{64}\.png$/.test(cover)))throw Error('请使用本机编辑器选取的项目封面。');
  const result={source:ref.source,demo:optionalPublicURL(input.demo),verification:optionalPublicURL(input.verification),cover};
  if(Object.hasOwn(input,'permalink')){
    if(!validPermalink(input.permalink))throw Error('项目的永久链接标识格式无效。');
    result.permalink=input.permalink;
  }
  for(const lang of ['zh','en']){
    const info=input[lang]||{},tags=info.tags??[];
    if(!Array.isArray(tags)||tags.length>ownerLimits.tags)throw Error('每种语言最多可填 12 个标签。');
    result[lang]={title:plain(info.title,ownerLimits.title),desc:plain(info.desc,ownerLimits.desc),tags:[...new Set(tags.map(s=>plain(s,ownerLimits.tag)))],
      imageAlt:plain(info.imageAlt,ownerLimits.imageAlt,true)};
  }
  return result;
}
export function validateOwnerProjects(input){
  if(!Array.isArray(input))throw Error('个人项目数据格式无效。');
  const seen=new Set();return input.map(raw=>{
    const record=ownerRecord(raw);
    for(const id of new Set([repositoryURL(record.source).id,ownerProjectID(record)])){
      if(seen.has(id))throw Error('这个仓库地址或永久链接已属于清单里的另一件作品。');
      seen.add(id);
    }
    return record;
  });
}
export function loadOwnerProjects(file=new URL('../data/owner-projects.json',import.meta.url)){
  return validateOwnerProjects(JSON.parse(readFileSync(file,'utf8')));
}
export function ownerProjectViews(lang,records=loadOwnerProjects()){
  const locale=lang==='en'?'en':'zh';
  return validateOwnerProjects(records).map(record=>{
    const {owner,repo,source}=repositoryURL(record.source),id=ownerProjectID(record),info=record[locale];
    return {id,owner,repo,source,title:info.title,desc:info.desc,tech:info.tags.join(' · '),tags:info.tags,url:record.demo||source,
      demo:record.demo,verification:record.verification,image:record.cover||defaultOwnerCover,
      imageAlt:record.cover?(info.imageAlt||(locale==='en'?'Cover for '+info.title:info.title+'的项目封面')):(locale==='en'?'Typographic project cover':'文字式项目封面')};
  });
}
