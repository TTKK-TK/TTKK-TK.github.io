import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,rename,mkdir,rm,rmdir,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {studioFixture} from './fixtures/log-studio.mjs';
import {renderLogFeed,renderLogbook} from '../tools/logbook.mjs';
import {snapshotFiles,writeSet} from '../tools/studio/files.mjs';

const feeds=['log/feed.xml','log/en/feed.xml'],files=['data/logbook.json','log/index.html','log/en/index.html',...feeds];
const state=async f=>(await f.post('state',{})).json();
async function save(f,draft,revision){const r=await f.post('save',{draft,revision});assert.equal(r.status,200);return r.json();}
async function assertFiles(f,entries){
  for(const [lang,dir] of [['zh','log/'],['en','log/en/']]){
    assert.equal(await readFile(join(f.root,dir,'index.html'),'utf8'),renderLogbook(lang,entries));
    const r=await fetch(f.origin+'/'+dir+'feed.xml');assert.equal(r.status,200);
    assert.match(r.headers.get('content-type'),/^application\/atom\+xml/);assert.equal(await r.text(),renderLogFeed(lang,entries));
  }
}
test('an old checkout creates missing feeds at save, preserves legacy JSON bytes on no-op, and timestamps only actual edits',async t=>{
  const f=await studioFixture(undefined,{legacyFeeds:true});t.after(()=>f.close());
  const proof=await(await f.post('inspect-local',{url:f.url})).json(),entry={
    repo:proof.repo,sha:proof.sha,date:proof.date,author:proof.author,file:'tests/检查 #1.mjs',
    zh:['临时旧条目','旧的短文\r\n换行'],en:['Legacy fixture','Old copy & original author']};
  const json=JSON.stringify([entry],null,3)+'\r\n',path=join(f.root,files[0]);
  await writeFile(path,json);
  const before=await state(f),draft={mode:'edit',sha:entry.sha,zh:entry.zh,en:entry.en,updated:'1971-01-01T00:00:00Z'};
  assert.equal((await f.post('preview',{locale:'en',draft})).status,200);
  for(const name of feeds)await assert.rejects(readFile(join(f.root,name)),{code:'ENOENT'});
  const disk=await save(f,draft,before.revision);
  assert.deepEqual(disk.entries,[entry]);assert.equal(await readFile(path,'utf8'),json);
  await assertFiles(f,disk.entries);
  assert.ok(renderLogFeed('en',disk.entries).includes('<updated>'+entry.date+'</updated>'));
  const identical=await save(f,{...draft,zh:[entry.zh[0]+' ',entry.zh[1].replace('\r\n','\n')]},disk.revision);
  assert.equal(identical.revision,disk.revision);assert.equal(await readFile(path,'utf8'),json);
  const start=Date.now();
  const changed=await save(f,{...draft,en:['Revised fixture','Edited <only> in English']},identical.revision);
  const [next]=changed.entries;
  assert.ok(start<=Date.parse(next.updated)&&Date.parse(next.updated)<=Date.now());assert.equal(next.updated,new Date(next.updated).toISOString());
  assert.deepEqual([next.author,next.date,next.file,next.sha,next.zh],[entry.author,entry.date,entry.file,entry.sha,entry.zh]);
  await assertFiles(f,[next]);
  const final=await save(f,{...draft,en:next.en},changed.revision);
  assert.equal(final.entries[0].updated,next.updated);assert.equal(final.revision,changed.revision);
});
test('an older editor sees a conflict if another process creates just one absent feed, even a zero-byte file',async t=>{
  const f=await studioFixture(undefined,{legacyFeeds:true});t.after(()=>f.close());
  const before=await state(f),proof=await(await f.post('inspect-local',{url:f.url})).json();
  const original=await readFile(join(f.root,files[0]));
  await writeFile(join(f.root,feeds[1]),'');
  const result=await f.post('save',{revision:before.revision,draft:{mode:'new',token:proof.token,file:'docs/readme.md',zh:['测试','临时文本'],en:['Title','Body']}});
  assert.equal(result.status,409);
  assert.deepEqual(await readFile(join(f.root,files[0])),original);assert.equal((await readFile(join(f.root,feeds[1]))).length,0);
  await assert.rejects(readFile(join(f.root,feeds[0])),{code:'ENOENT'});
  assert.notEqual((await state(f)).revision,before.revision);
});
test('a failing final replace rolls back JSON, both localized pages and a freshly created output',async t=>{
  const f=await studioFixture(undefined,{legacyFeeds:true});t.after(()=>f.close());
  const final=join(f.root,feeds[1]),backup=final+'.saved';
  await writeFile(final,'previous English feed');
  const before=await snapshotFiles(f.root,files,feeds);
  // Insert a real non-empty directory at the last destination after all five files have
  // been staged. This makes rename fail on Windows and POSIX after four actual writes.
  await assert.rejects(writeSet(f.root,files,'logbook',before.revision,()=>({
    content:files.map(path=>'temporary new value '+path),
    install:async()=>{
      await rename(final,backup);await mkdir(final);await writeFile(join(final,'guard'),'fixture');
      return async()=>{await rm(join(final,'guard'));await rmdir(final);await rename(backup,final);};
    }
  }),feeds),e=>['EISDIR','ENOTEMPTY','EPERM','EACCES'].includes(e.code));
  const after=await snapshotFiles(f.root,files,feeds);
  assert.equal(after.revision,before.revision);assert.deepEqual(after.bytes,before.bytes);
  for(const dir of ['data','log','log/en'])assert.ok(!(await readdir(join(f.root,dir))).some(p=>/\.tmp$|\.lock$|\.saved$/.test(p)));
});
