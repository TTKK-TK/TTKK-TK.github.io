import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ownerFixture,fixtureProject} from './fixtures/owner-studio.mjs';
import {ownerProjectViews,validateOwnerProjects,repositoryURL} from '../tools/owner-projects.mjs';

const call=(f,op,payload={})=>fetch(f.origin+'/__studio/'+op,{method:'POST',headers:f.headers,body:JSON.stringify(payload)});
async function ok(f,op,body){const r=await call(f,op,body);assert.equal(r.status,200);return r.json();}
const withRepo=repo=>({...fixtureProject,source:'https://github.com/Temporary-Team/'+repo});
test('legacy slugs survive repository moves and returning to the original address without publishing new identifiers',async t=>{
  const f=await ownerFixture();t.after(()=>f.close());
  const initial=withRepo('First.Version'),id=repositoryURL(initial.source).id;
  const saved=await ok(f,'projects/save',{draft:{mode:'new',record:initial},revision:f.config.revision});
  assert.equal(saved.ids[initial.source],id);assert.ok(!Object.hasOwn(saved.records[0],'permalink'));
  const features=await ok(f,'featured/state');await ok(f,'featured/save',{ids:[id],revision:features.revision});
  let current=await ok(f,'projects/state');
  for(const repo of ['Second','Third', 'First.Version']){
    const record=withRepo(repo);
    current=await ok(f,'projects/save',{draft:{mode:'edit',id,record},revision:current.revision});
    for(const lang of ['zh','en']){
      const [view]=ownerProjectViews(lang,current.records);assert.equal(view.id,id);assert.equal(view.source,record.source);
    }
    assert.equal(current.ids[record.source],id);
    assert.deepEqual(JSON.parse(await readFile(join(f.root,'data/profile.json'),'utf8')).featured,[id]);
  }
  const noSpoof={...withRepo('Other'),permalink:id};
  current=await ok(f,'projects/save',{draft:{mode:'new',record:noSpoof},revision:current.revision});
  assert.equal(current.ids[noSpoof.source],repositoryURL(noSpoof.source).id);
});
test('a public identifier and an active source name cannot transfer between different projects',async t=>{
  const f=await ownerFixture();t.after(()=>f.close());
  const first=withRepo('One'),second=withRepo('Two'),newSource=withRepo('Three');
  let s=await ok(f,'projects/save',{draft:{mode:'new',record:first},revision:f.config.revision});
  const id=s.ids[first.source];s=await ok(f,'projects/save',{draft:{mode:'edit',id,record:newSource},revision:s.revision});
  s=await ok(f,'projects/save',{draft:{mode:'new',record:second},revision:s.revision});
  const other=s.ids[second.source];
  for(const draft of [{mode:'new',record:first},{mode:'new',record:newSource},
    {mode:'edit',id:other,record:first},{mode:'edit',id:other,record:newSource},{mode:'edit',id,record:second}]){
    const response=await call(f,'projects/save',{draft,revision:s.revision});assert.equal(response.status,409);assert.match((await response.json()).message,/永久链接|仓库/);
  }
  assert.equal((await ok(f,'projects/state')).revision,s.revision);
  for(const permalink of ['owner-../oops','owner-','owner-TTKK','owner-ttkk-tk~abc','__proto__','owner-a~x~y','owner-..',null])
    assert.throws(()=>validateOwnerProjects([{...first,permalink}]));
  assert.throws(()=>validateOwnerProjects([{...newSource,permalink:id},first]),/永久链接/);
  const views=ownerProjectViews('en',s.records);
  assert.equal(views.length,2);assert.equal(views[0].id,id);assert.equal(views[0].source,newSource.source);
});
