import test from 'node:test';
import assert from 'node:assert/strict';
import {render} from '../tools/build.mjs';
import {renderFind} from '../tools/find.mjs';
import {renderShowcase} from '../tools/showcase.mjs';
import {renderSheets,publicShowURL} from '../show/takeaway.mjs';
import {defaultOwnerCover} from '../tools/owner-projects.mjs';

// This fixture is passed directly into the renderers and never saved in the owner catalog.
const source='https://github.com/test-collective/Sample.Drawing';
const demo='https://example.org/drawing?line=4&view=2';
const verification='https://example.org/drawing/measurements';
const fixture={
  source,demo,verification,
  zh:{title:'画布 <测试>',desc:'两条线 & 一个交点',tags:['几何']},
  en:{title:'Canvas <test>',desc:'Two lines & an intersection',tags:['geometry']},
};
function showcaseRecord(lang,record) {
  const html=renderShowcase(lang,[record]);
  const data=JSON.parse(html.match(/<script type="application\/json" id="show-data">([^<]+)<\/script>/)[1]);
  return data.records.find(item=>item.id==='owner-test-collective~sample.drawing');
}
for(const lang of ['zh','en']){
  test(lang+' owner projects appear in the static gallery, bilingual search and shareable presentation',()=>{
    const gallery=render(lang,[fixture]), search=renderFind(lang,[fixture]);
    for(const html of [gallery,search]){
      assert.ok(html.includes(lang==='en'?'Canvas &lt;test&gt;':'画布 &lt;测试&gt;'));
      assert.ok(html.includes('https://example.org/drawing?line=4&amp;view=2'));
      assert.ok(!html.includes(fixture[lang].title));
    }
    assert.ok(gallery.includes('id="project-owner-test-collective~sample.drawing"'));
    assert.ok(gallery.includes('href="'+source+'"'));
    assert.ok(gallery.includes('href="'+verification+'"'));
    assert.ok(gallery.includes(defaultOwnerCover));
    const keyword=search.match(/data-result="projects" data-keywords="([^"]+)"/)[1];
    assert.ok(keyword.includes('几何')&&keyword.includes('geometry'));
    const record=showcaseRecord(lang,fixture);
    assert.equal(record.name,fixture[lang].title);
    assert.equal(record.text,fixture[lang].desc);
    assert.equal(record.evidence,'');
    assert.equal(record.source,verification);
    assert.equal(record.link,demo);
    assert.equal(record.image,defaultOwnerCover);
    assert.equal(record.proofType,'verification');
    const url=new URL(publicShowURL(lang,[record],0));
    assert.equal(url.searchParams.get('pick'),record.id);
    const sheets=renderSheets({lang,items:[record],images:new Map([[record.id,defaultOwnerCover]]),withQR:false});
    assert.ok(sheets.includes('href="'+verification+'"'));
    assert.equal(sheets.split('href="'+source+'"').length-1,1);
    assert.ok(sheets.includes('line=4&amp;view=2'));
  });
  test(lang+' a source-only project uses its real repository without claiming an external demo or measurement',()=>{
    const input={...fixture,demo:null,verification:null};
    const record=showcaseRecord(lang,input);
    assert.equal(record.link,source);
    assert.equal(record.source,source);
    assert.equal(record.proofType,'source');
    const sheets=renderSheets({lang,items:[record],images:new Map([[record.id,defaultOwnerCover]]),withQR:false});
    assert.equal(sheets.split('href="'+source+'"').length-1,1);
    assert.ok(!sheets.includes('class="folio-evidence"'));
    assert.ok(!render(lang,[]).includes('id="project-'+record.id+'"'));
  });
}
