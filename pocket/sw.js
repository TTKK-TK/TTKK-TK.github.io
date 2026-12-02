/* Keep the old storage namespace so an installed three-note pack remains readable. */
importScripts("./plan.js");
const C = self.PocketPlan;
const scope = new URL(self.registration.scope);
const metaCache = "ttkk-pocket-state-v1",
  prefix = "ttkk-pocket-copy-v1-";
const pointer = new URL(".saved-edition", scope).href;
async function saved() {
  const r = await caches.match(pointer, { cacheName: metaCache });
  if (!r) return null;
  const state = await r.json();
  if (!state.cache?.startsWith(prefix) || !(await caches.has(state.cache)))
    return null;
  return state;
}
function publicState(state) {
  return (
    state && {
      slugs: state.slugs || C.starter,
      legacy: !state.slugs,
      version: state.version,
      bytes: state.bytes,
      count: state.count,
      manifest: state.manifest || null,
    }
  );
}
async function clean(keep) {
  for (const name of await caches.keys())
    if (name.startsWith(prefix) && name !== keep) await caches.delete(name);
}
async function latest() {
  const r = await fetch(new URL("edition.json", scope), {
    cache: "no-store",
    redirect: "error",
  });
  if (!r.ok) throw Error("network");
  return C.validate(await r.json());
}
async function checked(r, file) {
  if (!r || !r.ok || r.status !== 200) return null;
  const b = await r.arrayBuffer();
  if (b.byteLength !== file.bytes || (await C.sha(b)) !== file.sha256)
    return null;
  const headers = new Headers({
    "Content-Type": r.headers.get("content-type") || "application/octet-stream",
    "Content-Length": String(b.byteLength),
  });
  return new Response(b, { headers });
}
async function writeSelection(port, slugs, localOnly) {
  const before = await saved(),
    wanted = C.normalize(slugs || before?.slugs || C.starter);
  if (
    localOnly &&
    (!before?.manifest || !wanted.every((s) => before.slugs.includes(s)))
  )
    throw Error("network");
  const edition = localOnly
      ? await C.validate(before.manifest)
      : await latest(),
    plan = C.select(edition, wanted);
  port.postMessage({ progress: 0, total: plan.bytes });
  const existing = before ? await caches.open(before.cache) : null;
  const same =
    before?.version === edition.version &&
    before.slugs?.join() === plan.slugs.join();
  if (same && (await existing.keys()).length === plan.files.length) {
    let valid = true;
    for (const f of plan.files) {
      if (!(await checked(await existing.match(new URL(f.path, scope)), f))) {
        valid = false;
        break;
      }
    }
    if (valid) return { state: publicState(before), same: true };
  }
  const name = prefix + crypto.randomUUID(),
    stage = await caches.open(name);
  let committed = false;
  try {
    let done = 0;
    for (const file of plan.files) {
      const url = new URL(file.path, scope);
      let valid = existing
        ? await checked(await existing.match(url), file)
        : null;
      if (!valid) {
        if (localOnly) throw Error("integrity");
        const r = await fetch(url, { cache: "no-store", redirect: "error" });
        if (!r.ok) throw Error("network");
        valid = await checked(r, file);
        if (!valid) throw Error("integrity");
      }
      await stage.put(url, valid);
      done += file.bytes;
      port.postMessage({ progress: done, total: plan.bytes });
    }
    const state = {
      cache: name,
      version: edition.version,
      bytes: done,
      count: plan.files.length,
      slugs: plan.slugs,
      manifest: edition,
    };
    const metadata = await caches.open(metaCache);
    await metadata.put(pointer, Response.json(state));
    committed = true;
    await clean(name).catch(() => {});
    return { state: publicState(state) };
  } finally {
    if (!committed) await caches.delete(name).catch(() => {});
  }
}
let pending = Promise.resolve();
function serial(action) {
  if (navigator.locks) return navigator.locks.request(metaCache, action);
  const next = pending.then(action, action);
  pending = next.catch(() => {});
  return next;
}
async function broadcast(originId) {
  const windows = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  for (const w of windows)
    if (w.id !== originId && w.url.startsWith(scope.href))
      w.postMessage({ type: "pocket-selection-changed" });
}
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("message", (event) => {
  const port = event.ports[0];
  if (
    scope.pathname !== "/pocket/" ||
    !port ||
    !event.source?.url?.startsWith(scope.href)
  )
    return;
  event.waitUntil(
    (async () => {
      try {
        let result;
        switch (event.data?.type) {
          case "status":
            result = { state: publicState(await saved()) };
            break;
          case "save":
            result = await serial(() =>
              writeSelection(
                port,
                event.data.slugs,
                event.data.localOnly === true,
              ),
            );
            break;
          case "clear":
            await serial(async () => {
              await caches.delete(metaCache);
              await clean(null);
            });
            result = { state: null };
            break;
          default:
            return;
        }
        port.postMessage({ ok: true, protocol: 2, ...result });
        if (event.data.type !== "status" && !result.same)
          await broadcast(event.source.id);
      } catch (e) {
        port.postMessage({
          ok: false,
          reason: e.name === "QuotaExceededError" ? "quota" : e.message,
        });
      }
    })(),
  );
});
async function ranged(response, range) {
  const size = Number(response.headers.get("Content-Length"));
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const invalid = () =>
    new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + size },
    });
  if (!match || (!match[1] && !match[2])) return invalid();
  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  const end =
    !match[1] || !match[2] ? size - 1 : Math.min(size - 1, Number(match[2]));
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start >= size ||
    end < start
  )
    return invalid();
  const headers = new Headers(response.headers);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response((await response.blob()).slice(start, end + 1), {
    status: 206,
    headers,
  });
}

function unavailable(key) {
  const en = key.startsWith("en/"),
    folder = en ? "/pocket/en/" : "/pocket/";
  const msg = en
    ? "This note is not in the saved selection."
    : "这篇文章没有保存在本机。";
  const html =
    '<!doctype html><html lang="' +
    (en ? "en" : "zh-CN") +
    '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    msg +
    "</title><main><h1>" +
    msg +
    '</h1><a href="' +
    folder +
    '">' +
    (en ? "Open saved contents" : "打开本机阅读目录") +
    "</a></main></html>";
  return new Response(html, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
self.addEventListener("fetch", (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (
    scope.pathname !== "/pocket/" ||
    request.method !== "GET" ||
    url.origin !== scope.origin ||
    !url.pathname.startsWith(scope.pathname)
  )
    return;
  let key = url.pathname.slice(scope.pathname.length);
  if (
    request.mode === "navigate" &&
    (key === "en" ||
      C.slugs.includes(key) ||
      (key.startsWith("en/") && C.slugs.includes(key.slice(3))))
  ) {
    url.pathname += "/";
    event.respondWith(Response.redirect(url, 308));
    return;
  }
  if (!key || key.endsWith("/")) key += "index.html";
  if (!C.all.has(key) && key !== "app.mjs") return;
  event.respondWith(
    (async () => {
      let state;
      try {
        state = await saved();
      } catch {
        /* Network-only reading can work with browser storage disabled. */
      }
      if (
        state &&
        !state.slugs &&
        (key === "index.html" ||
          key === "en/index.html" ||
          url.searchParams.has("picker"))
      ) {
        // Online, expose the new selection UI. Offline, the complete old book is still intact.
        try {
          const next = await fetch(new URL(key, scope), {
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(3000),
          });
          if (next.ok) return next;
        } catch {}
      }
      const lookup = (s) =>
        s ? caches.match(new URL(key, scope), { cacheName: s.cache }) : null;
      let cached = await lookup(state);
      if (state && !cached) {
        const after = await saved();
        if (after?.cache !== state.cache) cached = await lookup(after);
      }
      if (cached) {
        const range = request.headers.get("Range");
        return range && key.endsWith(".wav") ? ranged(cached, range) : cached;
      }
      try {
        return await fetch(request);
      } catch (e) {
        if (key.endsWith("/index.html")) return unavailable(key);
        throw e;
      }
    })(),
  );
});
