import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

test('preview supports actual media seeking, canonical folders and helpful 404s', async (t) => {
  const root = new URL('../', import.meta.url);
  const server = spawn(process.execPath, ['tools/serve.mjs'], {
    cwd: fileURLToPath(root),
    env: { ...process.env, PORT: '0' },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(() => server.kill());
  const [msg] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) });
  const base = String(msg).match(/http:\/\/[^\s]+/)[0];
  const path = '/tour/three-tools.webm';
  const original = await readFile(new URL('.' + path, root));
  for (const [range, first, last] of [
    ['bytes=10-30', 10, 30],
    ['bytes=-5', original.length - 5, original.length - 1],
    ['bytes=100-', 100, original.length - 1],
  ]) {
    const response = await fetch(base + path, { headers: { range } });
    assert.equal(response.status, 206);
    assert.equal(
      response.headers.get('content-range'),
      `bytes ${first}-${last}/${original.length}`
    );
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), original.subarray(first, last + 1));
  }
  const outside = await fetch(base + path, {
    headers: { range: 'bytes=' + original.length + '-' },
  });
  assert.equal(outside.status, 416);
  assert.equal(outside.headers.get('content-range'), 'bytes */' + original.length);
  const head = await fetch(base + path, { method: 'HEAD' });
  assert.equal(head.headers.get('content-length'), String(original.length));
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  const headless = await fetch(base + '/work?q=FFT', { redirect: 'manual' });
  assert.equal(headless.status, 301);
  assert.equal(headless.headers.get('location'), '/work/?q=FFT');
  const absent = await fetch(base + '/this-page-does-not-exist');
  assert.equal(absent.status, 404);
  assert.match(await absent.text(), /TTKK-TK/);
});
