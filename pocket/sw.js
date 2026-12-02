/* This worker is registered only after a save, with scope /pocket/. */
const scope = new URL(self.registration.scope);
const metaCache = 'ttkk-pocket-state-v1';
const prefix = 'ttkk-pocket-copy-v1-';
const pointer = new URL('.saved-edition', scope).href;
const expected = new Set([
  ...['', 'en/'].flatMap(lang => ['', 'saddle/', 'whistle/', 'room/'].map(slug => lang + slug + 'index.html')),
  'app.mjs','style.css','note.mjs','note.css','reading.mjs','assets/mark.svg','assets/bricolage-latin.woff2',
  'assets/bricolage-LICENSE.txt','assets/saddle.json',
  ...['original','filtered'].flatMap(kind => ['wav','webp'].map(ext => 'assets/whistle-' + kind + '.' + ext)),
]);
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('');
async function digest(bytes) { return hex(await crypto.subtle.digest('SHA-256', bytes)); }
async function saved() {
  const response = await caches.match(pointer, { cacheName: metaCache });
  if (!response) return null;
  const state = await response.json();
  if (!state.cache?.startsWith(prefix) || !await caches.has(state.cache)) return null;
  return state;
}
async function collect(keep) {
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name !== keep) await caches.delete(name);
  }
}
async function latest() {
  const response = await fetch(new URL('edition.json', scope), { cache:'no-store', redirect:'error' });
  if (!response.ok) throw Error('network');
  const edition = await response.json();
  if (!Array.isArray(edition.files) || edition.files.length !== expected.size) throw Error('manifest');
  const paths = new Set();
  let total = 0;
  for (const file of edition.files) {
    if (!expected.has(file.path) || paths.has(file.path) || !Number.isSafeInteger(file.bytes) ||
        file.bytes <= 0 || file.bytes > 4 * 1024 * 1024 || !/^[0-9a-f]{64}$/.test(file.sha256)) throw Error('manifest');
    paths.add(file.path); total += file.bytes;
  }
  if (total !== edition.bytes || total > 12 * 1024 * 1024 ||
      await digest(new TextEncoder().encode(JSON.stringify(edition.files))) !== edition.version) throw Error('manifest');
  return edition;
}
async function installEdition(port) {
  const before = await saved();
  const next = await latest();
  if (before?.version === next.version) {
    const previous = await caches.open(before.cache);
    if ((await previous.keys()).length === next.files.length) return { state:before, same:true };
  }
  const name = prefix + crypto.randomUUID();
  const stage = await caches.open(name);
  let committed = false;
  try {
    let bytes = 0;
    for (const file of next.files) {
      const url = new URL(file.path, scope);
      const response = await fetch(url, { cache:'no-store', redirect:'error' });
      if (!response.ok) throw Error('network');
      const body = await response.arrayBuffer();
      if (body.byteLength !== file.bytes || await digest(body) !== file.sha256) throw Error('integrity');
      // Fetch returns decoded bytes; keep a matching length even when the CDN compressed the input.
      const headers = new Headers({ 'Content-Type': response.headers.get('content-type') || 'application/octet-stream', 'Content-Length': String(body.byteLength) });
      await stage.put(url, new Response(body, { headers }));
      bytes += body.byteLength;
      port.postMessage({ progress:bytes, total:next.bytes });
    }
    const state = { version:next.version, bytes, count:next.files.length, cache:name };
    const metadata = await caches.open(metaCache);
    await metadata.put(pointer, Response.json(state));
    committed = true;
    // Cleanup occurs only after the pointer moved. A failed update retains the old complete edition.
    await collect(name).catch(() => {});
    return { state };
  } finally {
    if (!committed) await caches.delete(name).catch(() => {});
  }
}
let queue = Promise.resolve();
function serialize(task) {
  if (navigator.locks) return navigator.locks.request(metaCache, task);
  const next = queue.then(task, task);
  queue = next.catch(() => {});
  return next;
}
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  const port = event.ports[0];
  const client = event.source;
  if (scope.pathname !== '/pocket/' || !port || !client?.url || !client.url.startsWith(scope.href)) return;
  event.waitUntil((async () => {
    try {
      let result;
      switch (event.data?.type) {
        case 'status': result = {state: await saved()}; break;
        case 'save': result = await serialize(() => installEdition(port)); break;
        case 'clear':
          await serialize(async () => { await caches.delete(metaCache); await collect(null); });
          result = {state:null}; break;
        default: return;
      }
      port.postMessage({ok:true, ...result});
    } catch (error) {
      port.postMessage({ok:false, reason:error.name === 'QuotaExceededError' ? 'quota' : error.message});
    }
  })());
});

async function ranged(response, range) {
  const size = Number(response.headers.get('Content-Length'));
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const invalid = () => new Response(null, {status:416, headers:{'Content-Range':'bytes */' + size}});
  if (!match || (!match[1] && !match[2])) return invalid();
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = !match[1] || !match[2] ? size - 1 : Math.min(size - 1, Number(match[2]));
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start) return invalid();
  const headers = new Headers(response.headers);
  headers.set('Accept-Ranges','bytes');
  headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
  headers.set('Content-Length',String(end - start + 1));
  return new Response((await response.blob()).slice(start,end + 1), {status:206,headers});
}
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (scope.pathname !== '/pocket/' || request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  let key = url.pathname.slice(scope.pathname.length);
  if (!key || key.endsWith('/')) key += 'index.html';
  if (!expected.has(key)) return;
  event.respondWith((async () => {
    let response;
    try {
      const current = await saved();
      if (current) response = await caches.match(new URL(key, scope), {cacheName:current.cache});
    } catch { /* Online reading also works with storage disabled. */ }
    if (!response) return fetch(request);
    const range = request.headers.get('Range');
    return range && key.endsWith('.wav') ? ranged(response, range) : response;
  })());
});
