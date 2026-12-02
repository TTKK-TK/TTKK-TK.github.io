import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ownerFixture,fixtureProject} from './fixtures/owner-studio.mjs';
import {defaultFeatured,featuredCatalog,renderFeatured,resolveFeatured,renderPersonal} from '../tools/personal.mjs';
import {loadProfile} from '../tools/profile.mjs';

const request=(f,op,body={})=>fetch(f.origin+'/__studio/'+op,{method:'POST',headers:f.headers,body:JSON.stringify(body)});
test('the presentation link follows the current homepage selection, including owner works',()=>{
  const records=[fixtureProject],ids=featuredCatalog(records);
  for(const selection of [defaultFeatured,['ToneWeft'],[ids.at(-1).id,'SlotMosaic','BasinSketch']]){
    for(const lang of ['zh','en']){
      const html=renderPersonal(lang,{...loadProfile(),featured:[...selection]},records);
      const href=html.match(/data-featured-sequence href="([^"]+)"/)[1].replaceAll('&amp;','&');
      const url=new URL(href,'https://ttkk-tk.github.io/'+(lang==='en'?'en/':''));
      assert.equal(url.pathname,lang==='en'?'/show/en/':'/show/');
      assert.equal(url.searchParams.get('pick'),selection.map(id=>id.toLowerCase()).join(','));
      assert.equal(url.searchParams.get('step'),'1');
    }
  }
});
async function json(f,op,body){
  const result=await request(f,op,body);assert.equal(result.status,200);return result.json();
}
const onDisk=(f,file)=>readFile(join(f.root,file),'utf8');

test('the original three keep their original bilingual copy and images when reordered; all eight have real local pictures',async()=>{
  const all=featuredCatalog([]);assert.equal(all.length,8);
  for(const lang of ['zh','en']){
    const cards=defaultFeatured.map(id=>renderFeatured(lang,[id],[]));
    assert.equal(renderFeatured(lang,[...defaultFeatured].reverse(),[]),[...cards].reverse().join('\n'));
    assert.match(cards[0],/assets\/personal\/basinsketch\.webp/);
    for(const choice of all){
      const card=renderFeatured(lang,[choice.id],[]);
      const image=card.match(/src="(?:\.\/|\.\.\/)(assets\/[^"]+)"/)[1];
      assert.ok((await readFile(new URL('../'+image,import.meta.url))).length>1000);
      assert.match(card,/\/blob\/[0-9a-f]{40}\//);
    }
  }
  for(const bad of [null,[],['none'],['ToneWeft','ToneWeft'],[...defaultFeatured,'FolioDelta']]){
    assert.throws(()=>resolveFeatured(bad,all,{strict:true}),/一至三件/);
  }
  assert.deepEqual(resolveFeatured(['missing','ToneWeft','ToneWeft'],all),{ids:['ToneWeft'],recovered:true});
});
test('a stored owner entry can become a featured card; rename, translated copy and both public home files change together',async t=>{
  const f=await ownerFixture();t.after(()=>f.close());
  const state=await json(f,'featured/state');assert.deepEqual(state.ids,defaultFeatured);assert.equal(state.catalog.length,8);
  const owner=await json(f,'projects/save',{revision:f.config.revision,draft:{mode:'new',record:fixtureProject}});
  const oldID=owner.ids[fixtureProject.source];
  assert.equal((await request(f,'featured/save',{ids:['ToneWeft'],revision:state.revision})).status,409);
  const fresh=await json(f,'featured/state');
  const selected=await json(f,'featured/save',{revision:fresh.revision,ids:[oldID,'FrameQuarry']});
  assert.equal(selected.catalog.length,9);
  for(const [lang,path] of [['zh','/'],['en','/en/']]){
    const publicHTML=await(await fetch(f.origin+path)).text();
    assert.equal(publicHTML,await onDisk(f,path.slice(1)+'index.html'));
    assert.ok(publicHTML.includes(fixtureProject[lang].title));
    assert.ok(publicHTML.indexOf('id="project-'+oldID+'"')<publicHTML.indexOf('id="project-FrameQuarry"'));
    assert.match(publicHTML,/assets\/owner-projects\/project-cover\.png/);
    const ownerCard=publicHTML.match(new RegExp('<article class="work-card" id="project-'+oldID+'"[\\s\\S]*?</article>'))[0];
    assert.equal((ownerCard.match(/<div class="card-links"><a /g)||[]).length,1);assert.doesNotMatch(ownerCard,/验证资料|Verification|Try it|打开演示/);
  }
  const changed=structuredClone(fixtureProject);changed.source='https://github.com/Example-Team/Example-Now';
  const rawCover=await readFile(join(f.root,'assets/owner-projects/project-cover.png'));
  const staged=await f.upload(rawCover);assert.equal(staged.status,200);changed.cover=(await staged.json()).cover;
  changed.en.imageAlt='Temporary uploaded cover';changed.zh.imageAlt='临时上传的封面';
  changed.zh.title='更新 & 标题';changed.en.title='Edited <title>';changed.demo='https://example.org/demo';changed.verification='https://example.org/checks';
  const ownerState=await json(f,'projects/state');
  const moved=await json(f,'projects/save',{revision:ownerState.revision,draft:{mode:'edit',id:oldID,record:changed}});
  const id=moved.ids[changed.source],profile=JSON.parse(await onDisk(f,'data/profile.json'));
  assert.deepEqual(profile.featured,[id,'FrameQuarry']);
  assert.ok((await onDisk(f,'index.html')).includes('更新 &amp; 标题'));assert.match(await onDisk(f,'en/index.html'),/Edited &lt;title&gt;/);
  for(const link of [changed.demo,changed.source,changed.verification])assert.ok((await onDisk(f,'en/index.html')).includes(link));
  assert.ok((await onDisk(f,'en/index.html')).includes(changed.cover.slice(1)));
  assert.match(await onDisk(f,'en/index.html'),/Temporary uploaded cover/);
  assert.equal((await fetch(f.origin+changed.cover)).status,200);
  assert.equal((await request(f,'featured/save',{revision:selected.revision,ids:['SlotMosaic']})).status,409);
  const freshProfile=await(await fetch(f.origin+'/__studio/')).text();
  const editor=JSON.parse(freshProfile.match(/<script id="config" type="application\/json">([^<]+)<\/script>/)[1]);
  editor.profile.en.intro='New introduction';
  await json(f,'save',{profile:editor.profile,revision:editor.revision});
  assert.deepEqual(JSON.parse(await onDisk(f,'data/profile.json')).featured,[id,'FrameQuarry']);
  assert.match(await onDisk(f,'en/index.html'),/New introduction/);
  assert.equal(loadProfile(join(f.root,'data/profile.json')).featured[0],id);
});
test('legacy files, a manually removed selection and simultaneous writers preserve valid home pages',async t=>{
  const f=await ownerFixture();t.after(()=>f.close());
  const filename=join(f.root,'data/profile.json'),old=JSON.parse(await onDisk(f,'data/profile.json'));
  await writeFile(filename,JSON.stringify({...old,featured:['gone','gone']}));
  const state=await json(f,'featured/state');assert.ok(state.recovered);assert.deepEqual(state.ids,defaultFeatured);
  for(const ids of [[],['missing'],['ToneWeft','ToneWeft']])assert.equal((await request(f,'featured/save',{ids,revision:state.revision})).status,400);
  const responses=await Promise.all(['QueueWeave','TraceTrellis'].map(id=>request(f,'featured/save',{ids:[id],revision:state.revision})));
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  const winner=await json(f,'featured/state');
  assert.equal(winner.ids.length,1);
  for(const name of ['index.html','en/index.html'])assert.ok((await onDisk(f,name)).includes('id="project-'+winner.ids[0]+'"'));
  await json(f,'featured/save',{ids:[...defaultFeatured],revision:winner.revision});
  assert.deepEqual(JSON.parse(await onDisk(f,'data/profile.json')),old);
});
