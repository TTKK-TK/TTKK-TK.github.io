import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { verifyFile } from '../download/studio/check-file.mjs';
import { renderStudioDownload, validateStudioRelease } from '../tools/studio-download.mjs';

test('the browser checks actual bytes, independent of a renamed ZIP', async () => {
  const bytes = Buffer.from('example portfolio archive');
  const files = [
    {
      platform: 'example',
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    },
  ];
  const good = new File([bytes], 'renamed.zip');
  assert.equal((await verifyFile(good, files)).platform, 'example');
  const previous=files.map(file=>({...file,version:'1.0.0',current:false}));
  const seen=await verifyFile(good,previous);assert.equal(seen.state,'previous');assert.equal(seen.version,'1.0.0');
  assert.equal(
    (await verifyFile(new File([Buffer.alloc(bytes.length)], 'same.zip'), files)).state,
    'different'
  );
  assert.equal((await verifyFile(new File(['short'], 'wrong.zip'), files)).state, 'size');
});
test('both download pages name the exact public assets, source and native verification run', async () => {
  const release = JSON.parse(
    await readFile(new URL('../data/personal-release.json', import.meta.url), 'utf8')
  );
  for (const lang of ['zh', 'en']) {
    const html = renderStudioDownload(lang, release);
    for (const f of release.files) {
      assert.ok(
        html.includes(
          '/releases/download/personal-v' +
            release.version +
            '/TTKK-Site-Demo-' +
            f.platform +
            '.zip'
        )
      );
      assert.ok(html.includes(f.sha256));
    }
    assert.ok(html.includes('/actions/runs/' + release.run));
    assert.ok(html.includes('/commit/' + release.siteCommit));
    if(release.publishedAt){
      assert.ok(html.includes('datetime="'+release.publishedAt+'"'));
      const expected=new Date(Date.parse(release.publishedAt)+(lang==='zh'?28800000:0)).toISOString().slice(0,16).replace('T',' ');
      assert.ok(html.includes(expected+(lang==='zh'?' 北京时间':' UTC')));
    }
  }
  const bad = structuredClone(release);
  bad.files[1] = bad.files[0];
  assert.throws(() => validateStudioRelease(bad));
  assert.throws(()=>validateStudioRelease({...release,previous:[release]}));
  if(release.previous.length){
    const html=renderStudioDownload('en',release);
    for(const old of release.previous){
      assert.ok(html.includes('/releases/tag/personal-v'+old.version));
      for(const file of old.files)assert.ok(html.includes(file.sha256));
    }
  }
});
