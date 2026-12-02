import {readFileSync} from 'node:fs';

const origin='https://ttkk-tk.github.io';
// Creation of the original logbook. Provides an honest date for an empty feed.
const inception='2026-12-03T01:21:00+08:00';
const source=new URL('../data/logbook.json',import.meta.url);
const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function safeLogPath(path){
  return typeof path==='string'&&path.length>0&&path.length<=4096&&!/[\\\x00-\x1f\x7f]/.test(path)&&path.split('/').every(s=>s&&s!=='.'&&s!=='..'&&s.toLowerCase()!=='.git');
}
export function validateLogbook(records){
  if(!Array.isArray(records))throw Error('Invalid logbook data');
  const seen=new Set();
  for(const entry of records) {
    if(typeof entry?.repo!=='string'||!/^\w[\w.-]+$/.test(entry.repo)||! /^[a-f0-9]{40}$/.test(entry.sha)||seen.has(entry.sha)) throw Error('Invalid logbook commit');
    if(!safeLogPath(entry.file))throw Error('Invalid logbook path');
    if(entry.author!==undefined&&(typeof entry.author!=='string'||!entry.author.trim()||/[\x00-\x1f\x7f]/.test(entry.author)))throw Error('Invalid Git author');
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/.test(entry.date)||!Number.isFinite(Date.parse(entry.date))) throw Error('Invalid logbook date');
    if(entry.updated!==undefined&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(entry.updated)||!Number.isFinite(Date.parse(entry.updated))))throw Error('Invalid logbook update time');
    if(!['zh','en'].every(lang=>Array.isArray(entry[lang])&&entry[lang].length===2&&entry[lang].every(s=>typeof s==='string'&&s.trim()))) throw Error('Incomplete bilingual logbook entry');
    seen.add(entry.sha);
  }
  return records;
}

export function renderLogFeed(lang,input=JSON.parse(readFileSync(source,'utf8'))) {
  const en=lang==='en',edition=origin+'/log/'+(en?'en/':''),title='TTKK-TK · '+(en?'Build log':'制作日志');
  const updated=e=>e.updated||e.date;
  const rows=[...validateLogbook(input)].sort((a,b)=>Date.parse(updated(b))-Date.parse(updated(a))||a.sha.localeCompare(b.sha));
  const entries=rows.map(e=>{
    const href=edition+'#entry-'+e.sha;
    const blob='https://github.com/TTKK-TK/'+e.repo+'/blob/'+e.sha+'/'+e.file.split('/').map(encodeURIComponent).join('/');
    return `  <entry><id>${href}</id><title>${escape(e[lang][0])}</title><updated>${updated(e)}</updated>
    <link rel="alternate" type="text/html" href="${href}"/><link rel="related" type="text/html" href="${escape(blob)}"/>
    <category term="${escape(e.repo)}"/><summary>${escape(e[lang][1])}</summary></entry>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${en?'en':'zh-CN'}">
  <id>${edition}feed.xml</id><title>${title}</title><updated>${rows.length?updated(rows[0]):inception}</updated>
  <link rel="self" type="application/atom+xml" href="${edition}feed.xml"/><link rel="alternate" type="text/html" href="${edition}"/>
  <author><name>TTKK-TK</name><uri>${origin}/</uri></author>
${entries}
</feed>\n`;
}
export function renderLogbook(lang,input=JSON.parse(readFileSync(source,'utf8'))) {
  const records=validateLogbook(input);
  const en=lang==='en';
  const t=en?{title:'Build log',intro:'Open the file from the day a tool changed, alongside the commit that changed it.',code:'Open the file',revision:'Commit',home:'Homepage',other:'中文',tz:'Times in UTC+8',self:'Link to entry'}:
    {title:'制作日志',intro:'顺着一次改动，查看当时的文件和对应的提交。',code:'查看当时的文件',revision:'提交',home:'个人主页',other:'English',tz:'北京时间',self:'此条链接'};
  const groups=new Map();
  const originalBookmarks=new Map(records.map(e=>[e.sha.slice(0,7),e.sha]));
  for(const entry of [...records].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))){
    const day=entry.date.slice(0,10);
    if(!groups.has(day)) groups.set(day,[]);
    groups.get(day).push(entry);
  }
  const sections=[...groups].map(([day,entries])=>`<section class="log-day"><h2><time datetime="${day}">${day}</time></h2><ol>${entries.map(e=>{
    const base='https://github.com/TTKK-TK/'+e.repo;
    const id='entry-'+e.sha;
    const short=e.sha.slice(0,7),bookmark=originalBookmarks.get(short)===e.sha?'<span id="entry-'+short+'"></span>':'';
    return `<li id="${id}">${bookmark}<div class="log-meta"><time datetime="${e.date}">${e.date.slice(11,16)}</time><span>${escape(e.repo)}</span>${e.author?'<span>'+escape(e.author)+'</span>':''}</div><h3><a href="#${id}" title="${t.self}">${escape(e[lang][0])}</a></h3><p>${escape(e[lang][1])}</p><div class="log-links"><a href="${base}/blob/${e.sha}/${e.file.split('/').map(encodeURIComponent).join('/')}">${t.code}</a><a href="${base}/commit/${e.sha}">${t.revision} <code>${e.sha.slice(0,7)}</code></a></div></li>`;
  }).join('\n')}</ol></section>`).join('\n');
  const home=en?'/en/':'/';
  return `<!doctype html><html lang="${en?'en':'zh-CN'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${t.title} · TTKK-TK</title><meta name="description" content="${t.intro}"><link rel="icon" href="/mark.svg"><link rel="canonical" href="${origin}/log/${en?'en/':''}"><link rel="alternate" hreflang="zh-CN" href="${origin}/log/"><link rel="alternate" hreflang="en" href="${origin}/log/en/">
    <link rel="alternate" type="application/atom+xml" title="${t.title} · Atom" href="/log/${en?'en/':''}feed.xml"><link rel="stylesheet" href="/personal.css"><link rel="stylesheet" href="/log/log.css"></head><body>
    <a href="#log" class="skip">${en?'Skip to entries':'跳到记录'}</a><header class="mast"><div class="shell bar"><a class="brand" href="${home}"><img src="/mark.svg" width="34" height="34" alt="">TTKK-TK</a><nav><a href="${home}">${t.home}</a><a class="language" hreflang="${en?'zh-CN':'en'}" href="${en?'/log/':'/log/en/'}">${t.other}</a></nav></div></header>
    <main id="log" class="shell logbook"><h1>${t.title}<span>.</span></h1><p class="log-intro">${t.intro}</p><p><a href="/log/terrain/${en?'en/':''}">${en?'Read the terrain optimization study':'读首页地形的性能实测'} →</a> · <a href="/log/${en?'en/':''}feed.xml">${en?'Subscribe via Atom':'订阅制作日志（Atom）'}</a></p><p class="tz">${t.tz}</p>${sections}</main></body></html>`;
}
