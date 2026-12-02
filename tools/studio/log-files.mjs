import {renderLogFeed,renderLogbook,validateLogbook} from '../logbook.mjs';
import {snapshotFiles,writeSet} from './files.mjs';
import {problem} from './proofs.mjs';

const feeds=['log/feed.xml','log/en/feed.xml'];
const files=['data/logbook.json','log/index.html','log/en/index.html',...feeds];
export const logLimits={title:120,body:1800};
function parse(bytes){return validateLogbook(JSON.parse(bytes[0].toString('utf8')));}
const editorText=value=>value.trim().replace(/\r\n?/g,'\n');
export async function logState(root){
  const {bytes,revision}=await snapshotFiles(root,files,feeds);return {entries:parse(bytes),revision};
}
function bilingual(input){
  const result={};
  for(const locale of ['zh','en']){
    const list=input?.[locale];if(!Array.isArray(list)||list.length!==2)throw problem(400,'请填写中英文标题和短文。');
    result[locale]=list.map((s,i)=>{
      const limit=i?logLimits.body:logLimits.title;
      if(typeof s!=='string'||!s.trim()||[...s].length>limit||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s))throw problem(400,'两种语言的标题和短文都须填写，标题最多 120 字，短文最多 1800 字。');
      return editorText(s);
    });
  }
  return result;
}
export function applyDraft(entries,draft,proofs,updated){
  const copy=bilingual(draft);
  const stamp=updated?{updated}:{};
  if(draft.mode==='edit'){
    const at=entries.findIndex(e=>e.sha===draft.sha);
    if(at<0)throw problem(409,'这条日志已被移除。当前文字保留，请读取最新记录。');
    const old=entries[at];
    for(const lang of ['zh','en']){
      copy[lang]=copy[lang].map((value,i)=>value===editorText(old[lang][i])?old[lang][i]:value);
    }
    if(['zh','en'].every(lang=>copy[lang].every((value,i)=>value===old[lang][i])))return entries;
    return entries.map((entry,i)=>i===at?{...entry,...copy,...stamp}:entry);
  }
  if(draft.mode!=='new')throw problem(400,'记录模式无效。');
  const source=proofs.entry(draft.token,draft.file);
  if(entries.some(e=>e.sha===source.sha))throw problem(409,'这个提交已经有日志。可打开现有记录修改文字。');
  return [{...source,...copy,...stamp},...entries];
}
export function formatLogbook(entries){
  const json=JSON.stringify;
  return '[\n'+entries.map(e=>{
    const meta=Object.entries(e).filter(([k])=>!['zh','en'].includes(k)).map(([k,v])=>json(k)+': '+json(v)).join(', ');
    return '  {\n    '+meta+',\n    "zh": ['+e.zh.map(v=>json(v)).join(', ')+'],\n    "en": ['+e.en.map(v=>json(v)).join(', ')+']\n  }';
  }).join(',\n')+'\n]\n';
}
export async function saveLog(root,draft,expected,proofs){
  let entries;
  const revision=await writeSet(root,files,'logbook',expected,({bytes})=>{
    const original=parse(bytes);
    const changed=applyDraft(original,draft,proofs,new Date().toISOString());
    entries=validateLogbook(changed);
    return [changed===original?bytes[0]:formatLogbook(entries),renderLogbook('zh',entries),renderLogbook('en',entries),
      renderLogFeed('zh',entries),renderLogFeed('en',entries)];
  },feeds);
  return {revision,entries};
}
