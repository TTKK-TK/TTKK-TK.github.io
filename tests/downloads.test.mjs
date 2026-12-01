import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildDownloads,renderDownload} from '../tools/downloads.mjs';
const r=JSON.parse(await readFile(new URL('../data/downloads.json',import.meta.url),'utf8'));
test('both static download pages include three exact versioned URLs and their visible full digests',async()=>{
  await buildDownloads(true);
  for(const locale of ['zh','en']){
    const html=renderDownload(locale);
    for(const f of r.files){
      const url='https://github.com/TTKK-TK/TTKK-TK.github.io/releases/download/offline-v'+r.version+'/TTKK-Portfolio-'+f.platform+'.zip';
      assert.ok(html.includes('href="'+url+'"'));assert.ok(html.includes('<code class="digest">'+f.sha256+'</code>'));
    }
    assert.match(html,/SHA256SUMS/);assert.ok(html.includes(String(r.projectCount)));
  }
});
test('unverified or duplicate metadata cannot create a misleading download page',()=>{
  const bad=structuredClone(r);bad.files[1].sha256='missing';
  assert.throws(()=>renderDownload('zh',bad),/Invalid/);
  assert.throws(()=>renderDownload('en',{...r,files:[r.files[0],r.files[0],r.files[2]]}),/Invalid/);
  assert.throws(()=>renderDownload('en',{...r,files:r.files.slice(1)}),/required/);
});
