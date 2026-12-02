import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {serveSite} from '../tools/serve.mjs';
import {parseCommit,proofStore} from '../tools/studio/proofs.mjs';
import {renderLogFeed,renderLogbook,safeLogPath} from '../tools/logbook.mjs';
import {studioFixture} from './fixtures/log-studio.mjs';

const text={zh:['临时核对 <1>','确认 & 保留真实提交。'],en:['Temporary <proof>','Keep the exact file & revision.']};
async function proof(f){
  const r=await f.post('inspect-local',{url:f.url});assert.equal(r.status,200);const p=await r.json();
  const dir=await (await f.post('list',{token:p.token,directory:'tests'})).json();assert.deepEqual(dir.entries,[{kind:'file',name:'检查 #1.mjs',path:'tests/检查 #1.mjs'}]);return p;
}
test('fixed commit metadata, tracked file picker, bilingual preview and isolated atomic save',async t=>{
  const f=await studioFixture();t.after(()=>f.close());const p=await proof(f);
  assert.equal(p.sha,f.sha);assert.equal(p.author,'Studio Fixture Author');assert.equal(p.date,'2024-05-07T00:30:45+08:00');assert.equal(p.source,'local');
  await writeFile(join(f.repo,'tests','untracked.txt'),'local only'); // changed working files cannot enter the Git tree
  const draft={...text,mode:'new',token:p.token,file:'tests/检查 #1.mjs',date:'2000-01-01',updated:'1999-12-01T00:00:00Z',author:'unverified',repo:'Other',sha:'bad'};
  const rejected=await f.post('save',{revision:f.config.revision,draft:{...draft,file:'tests/untracked.txt'}});assert.equal(rejected.status,422);
  assert.equal((await f.post('list',{token:p.token,directory:'../'})).status,400);
  for(const locale of ['zh','en']){
    const r=await f.post('preview',{draft,locale});assert.equal(r.status,200);
    const html=await r.text();assert.ok(html.includes(encodeURIComponent('检查 #1.mjs')));assert.ok(html.includes('Studio Fixture Author'));
    assert.ok(html.includes(locale==='en'?'Temporary &lt;proof&gt;':'临时核对 &lt;1&gt;'));
  }
  assert.deepEqual(await f.data(),[]);
  const start=Date.now(),result=await f.post('save',{draft,revision:f.config.revision});assert.equal(result.status,200);
  const ack=await result.json(),[entry]=await f.data();assert.notEqual(ack.revision,f.config.revision);assert.deepEqual(ack.entries,[entry]);
  assert.ok(start<=Date.parse(entry.updated)&&Date.parse(entry.updated)<=Date.now());
  assert.equal(entry.updated,new Date(entry.updated).toISOString());
  assert.deepEqual(entry,{repo:'StudioFixture',sha:f.sha,date:p.date,author:p.author,file:'tests/检查 #1.mjs',updated:entry.updated,...text});
  for(const [lang,path] of [['zh','log/'],['en','log/en/']]){
    assert.equal(await readFile(join(f.root,path,'index.html'),'utf8'),renderLogbook(lang,[entry]));
    const atom=await fetch(f.origin+'/'+path+'feed.xml');assert.match(atom.headers.get('content-type'),/^application\/atom\+xml/);
    assert.equal(await atom.text(),renderLogFeed(lang,[entry]));
  }
  assert.equal(f.git('rev-parse','HEAD'),f.sha);
  assert.equal((await f.post('save',{draft,revision:f.config.revision})).status,409);
});
test('edits preserve reference metadata; stale revision and foreign requests perform no write',async t=>{
  const f=await studioFixture();t.after(()=>f.close());const p=await proof(f);
  const first=await (await f.post('save',{draft:{...text,mode:'new',token:p.token,file:'tests/检查 #1.mjs'},revision:f.config.revision})).json();
  const draft={...text,mode:'edit',sha:f.sha,author:'changed',date:'bad',repo:'bad',file:'injected',en:['A second title','Edited body']};
  for(const hdr of [{...f.headers,Origin:'null'},{...f.headers,'X-Studio-Key':'other'}])assert.equal((await f.post('save',{draft,revision:first.revision},hdr)).status,403);
  const saved=await (await f.post('save',{draft,revision:first.revision})).json();assert.notEqual(saved.revision,first.revision);
  const entry=(await f.data())[0];assert.equal(entry.file,'tests/检查 #1.mjs');assert.equal(entry.date,p.date);assert.equal(entry.author,p.author);assert.equal(entry.repo,'StudioFixture');assert.deepEqual(entry.en,draft.en);
  await writeFile(join(f.root,'log','index.html'),'independent concurrent change');assert.equal((await f.post('save',{draft,revision:saved.revision})).status,409);
  assert.equal(await readFile(join(f.root,'log','index.html'),'utf8'),'independent concurrent change');assert.deepEqual(await f.data(),[entry]);
  assert.equal((await f.post('save',{draft:{...draft,en:['','']},revision:(await (await f.post('state',{})).json()).revision})).status,400);
});
test('only the fixed owner and full commit are accepted; directory names cannot substitute for origin',async t=>{
  const f=await studioFixture();t.after(()=>f.close());
  for(const url of [f.url.replace('TTKK-TK','Other'),f.url.replace('github.com','elsewhere.invalid'),f.url+'?q=1',f.url.slice(0,-10),f.url.replace('/commit/','/tree/'),f.url.replace('https://','https://x@')])assert.throws(()=>parseCommit(url));
  f.git('remote','set-url','origin','https://github.com/Other/StudioFixture.git');assert.equal((await f.post('inspect-local',{url:f.url})).status,403);
  assert.equal(safeLogPath('../readme.md'),false);assert.equal(safeLogPath('tests/检查 #1.mjs'),true);
});
test('anonymous GitHub fallback accepts only matching public Git objects and caches selected tree membership',async t=>{
  const calls=[];let fixture,publicRepo=true;
  const rootTree='1'.repeat(40),testTree='2'.repeat(40),fileOid='3'.repeat(40);
  const f=await studioFixture(async(url,opts)=>{
    calls.push(String(url));assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.equal(opts.method,'GET');
    assert.ok(!Object.keys(opts.headers).some(k=>['authorization','cookie'].includes(k.toLowerCase())));
    const path=new URL(url);assert.equal(path.origin,'https://api.github.com');const endpoint=path.pathname.replace('/repos/TTKK-TK/StudioFixture','');
    const result=endpoint===''?{private:!publicRepo,full_name:'TTKK-TK/StudioFixture'}:endpoint==='/git/commits/'+fixture.sha?{sha:fixture.sha,tree:{sha:rootTree},author:{name:'Public Fixture',date:'2024-05-06T16:30:45Z'}}:
      endpoint==='/git/trees/'+rootTree?{sha:rootTree,truncated:false,tree:[{type:'tree',mode:'040000',path:'tests',sha:testTree},{type:'blob',mode:'120000',path:'link',sha:fileOid}]}:
      endpoint==='/git/trees/'+testTree?{sha:testTree,truncated:false,tree:[{type:'blob',mode:'100644',path:'test.js',sha:fileOid}]}:null;
    return new Response(JSON.stringify(result),{status:result?200:404,headers:{'Content-Type':'application/json'}});
  });fixture=f;t.after(()=>f.close());await proof(f);assert.equal(calls.length,0);
  const remote=await (await f.post('inspect-public',{url:f.url})).json();assert.equal(remote.source,'github');assert.equal(remote.author,'Public Fixture');assert.deepEqual(remote.page.entries.map(e=>e.name),['tests']);
  await f.post('list',{token:remote.token,directory:'tests'});const n=calls.length;
  const draft={...text,mode:'new',token:remote.token,file:'tests/test.js'};assert.equal((await f.post('preview',{draft})).status,200);
  await f.post('list',{token:remote.token,directory:'tests'});assert.equal(calls.length,n);
  publicRepo=false;assert.equal((await f.post('inspect-public',{url:f.url})).status,403);
});
test('published site never serves local write endpoints',async t=>{
  const server=createServer(serveSite);await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  const base='http://127.0.0.1:'+server.address().port;
  for(const path of ['/__studio/','/__studio/log/','/__studio/log/save','/tools/studio/log.mjs'])assert.equal((await fetch(base+path)).status,404);
});
