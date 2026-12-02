import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {ownerProjectViews,ownerRecord,repositoryURL,optionalPublicURL,validateOwnerProjects} from '../tools/owner-projects.mjs';
import {cleanPNG,ownerPaths,renderOwnerPages} from '../tools/studio/project-files.mjs';
import {ownerFixture,fixtureProject} from './fixtures/owner-studio.mjs';

function chunk(type,body){
  const all=Buffer.alloc(body.length+12);all.writeUInt32BE(body.length);all.write(type,4,'ascii');body.copy(all,8);
  let v=0xffffffff;for(const b of all.subarray(4,-4)){v^=b;for(let bit=0;bit<8;bit++)v=(v&1)?0xedb88320^(v>>>1):v>>>1;}
  all.writeUInt32BE((v^0xffffffff)>>>0,all.length-4);return all;
}
function testImage(withNote=false){
  const hdr=Buffer.alloc(13);hdr.writeUInt32BE(2);hdr.writeUInt32BE(1,4);hdr[8]=8;hdr[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),
    ...(withNote?[chunk('tEXt',Buffer.from('Comment\0private-fixture-note'))]:[]),
    chunk('IDAT',deflateSync(Buffer.from([0,41,85,67,255,211,225,193,255]))),chunk('IEND',Buffer.alloc(0))]);
}
test('new bilingual views preserve real links and empty optional fields without a made-up measurement',()=>{
  const raw=ownerRecord(fixtureProject),[view]=ownerProjectViews('en',[raw]);
  assert.equal(view.id,'owner-example-team~temporary-example');assert.equal(view.url,raw.source);assert.equal(view.demo,null);assert.equal(view.verification,null);
  assert.equal(view.image,'/assets/owner-projects/project-cover.png');assert.equal(view.imageAlt,'Typographic project cover');assert.equal(view.tech,'JavaScript · Testing');
  const without=ownerRecord({...raw,zh:{title:'另一项',desc:'保留简介'},en:{title:'Another',desc:'Retain the description'}});
  assert.equal(ownerProjectViews('zh',[without])[0].tech,'');
  assert.equal(repositoryURL('https://github.com/TTKK-TK/Own-Repo.git/').id,'owner-own-repo');
  for(const url of ['https://example.org/user/repo','https://github.com/p/r/tree/main','https://a@github.com/p/r','https://github.com/p/r?token=value'])assert.throws(()=>repositoryURL(url));
  for(const url of ['http://example.com','https://user:pass@example.com','https://127.0.0.1','https://localhost/path'])assert.throws(()=>optionalPublicURL(url));
  assert.throws(()=>ownerRecord({...raw,source:'https://github.com/TTKK-TK/SlotMosaic'}));assert.throws(()=>validateOwnerProjects([raw,raw]));
});
test('staged covers are valid decoded PNG pixels; private metadata is discarded and no original filename is stored',async t=>{
  const f=await ownerFixture();t.after(()=>f.close());
  const original=testImage(true),clean=testImage(),hash=createHash('sha256').update(cleanPNG(clean)).digest('hex');
  assert.deepEqual(cleanPNG(original),clean);const corrupt=Buffer.from(clean);corrupt[40]^=1;assert.throws(()=>cleanPNG(corrupt));
  assert.equal((await f.upload(Buffer.from('<svg/>'))).status,400);
  assert.equal((await f.upload(original,{...f.headers,Origin:'null','Content-Type':'image/png'})).status,403);
  const result=await f.upload(original);assert.equal(result.status,200);const {cover}=await result.json();assert.equal(cover,'/assets/owner-projects/'+hash+'.png');
  assert.deepEqual(await readdir(join(f.root,'assets','owner-projects')),['project-cover.png']);
  const preview=await fetch(f.origin+cover);assert.deepEqual(Buffer.from(await preview.arrayBuffer()),clean);
  const input={...fixtureProject,cover,zh:{...fixtureProject.zh,imageAlt:'两格绿色示例'},en:{...fixtureProject.en,imageAlt:'Two green fixture pixels'}};
  const response=await f.post('save',{draft:{mode:'new',record:input},revision:f.config.revision});assert.equal(response.status,200);
  const saved=await response.json();assert.equal(saved.records[0].cover,cover);assert.deepEqual(await readFile(join(f.root,cover.slice(1))),clean);
  assert.deepEqual(await f.records(),saved.records);
});
test('offline new entries and edits regenerate six pages together; a stale writer cannot overwrite newer files',async t=>{
  const calls=[];const f=await ownerFixture((...args)=>{calls.push(args);throw Error('Unexpected network');});t.after(()=>f.close());
  const raw=structuredClone(fixtureProject),before=f.config.revision;
  const p=await (await f.post('preview',{record:raw,locale:'zh'})).json();assert.equal(p.view.title,raw.zh.title);assert.deepEqual(await f.records(),[]);
  const first=await (await f.post('save',{draft:{mode:'new',record:raw},revision:before})).json();
  const id=first.ids[raw.source];assert.ok(id);const expected=renderOwnerPages(first.records);
  for(let n=0;n<6;n++){
    const file=ownerPaths[n+1],html=await readFile(join(f.root,file),'utf8');
    assert.equal(html,expected[n]);assert.ok(html.includes(n%2?raw.en.title:raw.zh.title));assert.ok(html.includes(raw.source));
  }
  const changed={...raw,demo:'https://demo.example.org/test',verification:'https://example.org/report',zh:{...raw.zh,title:'修改后的临时标题'}};
  assert.equal((await f.post('save',{draft:{mode:'edit',id,record:changed},revision:before})).status,409);
  const result=await f.post('save',{draft:{mode:'edit',id,record:changed},revision:first.revision});assert.equal(result.status,200);const second=await result.json();
  assert.equal(second.records[0].verification,changed.verification);assert.equal((await f.records())[0].zh.title,changed.zh.title);
  await writeFile(join(f.root,'find/index.html'),'concurrent external change');
  assert.equal((await f.post('save',{draft:{mode:'edit',id,record:raw},revision:second.revision})).status,409);
  assert.equal(await readFile(join(f.root,'find/index.html'),'utf8'),'concurrent external change');
  assert.equal((await f.post('save',{draft:{mode:'new',record:{...raw,cover:'/assets/owner-projects/'+'0'.repeat(64)+'.png'}},revision:before})).status,409);
  assert.deepEqual(calls,[]);assert.equal((await f.post('state',{}, {...f.headers,'X-Studio-Key':'incorrect'})).status,403);
});
test('a missing staged file aborts the entire save; only the explicit check action can call anonymous GitHub',async t=>{
  const calls=[];const f=await ownerFixture(async(url,options)=>{
    calls.push({url,options});return new Response(JSON.stringify({full_name:'Example-Team/Temporary-Example',private:false}),{status:200});
  });t.after(()=>f.close());
  const missing={...fixtureProject,cover:'/assets/owner-projects/'+'a'.repeat(64)+'.png'};
  const result=await f.post('save',{draft:{mode:'new',record:missing},revision:f.config.revision});assert.equal(result.status,422);assert.deepEqual(await f.records(),[]);
  assert.equal((await (await f.post('state',{})).json()).revision,f.config.revision);assert.equal(calls.length,0);
  assert.equal((await f.post('check',{source:'https://example.org/team/repo'})).status,400);assert.equal(calls.length,0);
  const validated=await (await f.post('check',{source:fixtureProject.source})).json();assert.equal(validated.public,true);
  assert.equal(calls[0].url,'https://api.github.com/repos/Example-Team/Temporary-Example');assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.redirect,'error');
  assert.ok(!Object.keys(calls[0].options.headers).some(k=>['authorization','cookie'].includes(k.toLowerCase())));
});
