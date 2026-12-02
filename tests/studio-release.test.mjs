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
  }
  const bad = structuredClone(release);
  bad.files[1] = bad.files[0];
  assert.throws(() => validateStudioRelease(bad));
});
