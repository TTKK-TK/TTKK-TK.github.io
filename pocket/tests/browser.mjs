import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { setTimeout as delay } from "node:timers/promises";
import "../plan.js";

const C = globalThis.PocketPlan;
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const root = fileURLToPath(new URL("../../", import.meta.url));
const bytes = (p) => readFile(new URL("../" + p, import.meta.url));
const edition = JSON.parse(await bytes("edition.json"));
const historical = JSON.parse(
  gunzipSync(await bytes("tests/fixtures/published-v1.json.gz")),
);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evolved = structuredClone(edition),
  newStyle = Buffer.concat([
    await bytes("style.css"),
    Buffer.from("\n/* next verified edition */\n"),
  ]);
const rec = evolved.files.find((f) => f.path === "style.css");
evolved.bytes += newStyle.length - rec.bytes;
rec.bytes = newStyle.length;
rec.sha256 = sha(newStyle);
evolved.version = sha(JSON.stringify(evolved.files));
const legacyBytes = new Map();
for (const [key, body] of Object.entries(historical.historicBodies))
  legacyBytes.set(key, Buffer.from(body, "base64"));
for (const [key, path] of Object.entries(historical.currentByHash))
  legacyBytes.set(key, await bytes(path));
for (const [key, body] of legacyBytes) assert.equal(sha(body), key);
const types = {
  html: "text/html; charset=utf-8",
  mjs: "text/javascript",
  js: "text/javascript",
  json: "application/json",
  css: "text/css",
  svg: "image/svg+xml",
  wav: "audio/wav",
  webp: "image/webp",
  png: "image/png",
  woff2: "font/woff2",
  txt: "text/plain",
};
const server = spawn(process.execPath, ["tools/serve.mjs"], {
  cwd: root,
  env: { ...process.env, PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
  windowsHide: true,
});
let proxy,
  browser,
  mode = "new",
  requests = [];
const upstream = String(
  (
    await once(server.stdout, "data", { signal: AbortSignal.timeout(10000) })
  )[0],
).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
proxy = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, upstream).pathname;
    requests.push(path);
    if (mode === "offline") {
      res.destroy();
      return;
    }
    if (path.startsWith("/pocket/") && mode.startsWith("legacy")) {
      let key = path.slice("/pocket/".length);
      if (!key || key.endsWith("/")) key += "index.html";
      const ref = historical.editions[mode.slice(6)].paths[key];
      if (!ref) {
        res.writeHead(404).end();
        return;
      }
      res.setHeader(
        "Content-Type",
        types[key.split(".").at(-1)] || "application/octet-stream",
      );
      res.setHeader("Cache-Control", "no-store");
      res.end(legacyBytes.get(ref));
      return;
    }
    if (path === "/pocket/assets/figure-after.png" && mode === "bad-picture") {
      res.setHeader("Content-Type", "image/png");
      res.end("broken picture");
      return;
    }
    if (
      path === "/pocket/edition.json" &&
      ["bad-update", "updated"].includes(mode)
    ) {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(evolved));
      return;
    }
    if (
      path === "/pocket/style.css" &&
      ["bad-update", "updated"].includes(mode)
    ) {
      res.setHeader("Content-Type", "text/css");
      res.end(mode === "updated" ? newStyle : "damaged style");
      return;
    }
    const remote = await fetch(upstream + req.url, {
      headers: req.headers.range ? { Range: req.headers.range } : {},
    });
    res.statusCode = remote.status;
    for (const key of ["content-type", "content-range", "accept-ranges"]) {
      const val = remote.headers.get(key);
      if (val) res.setHeader(key, val);
    }
    res.setHeader("Cache-Control", "no-store");
    res.end(Buffer.from(await remote.arrayBuffer()));
  } catch {
    res.destroy();
  }
});
proxy.listen(0, "127.0.0.1");
await once(proxy, "listening");
const base = "http://127.0.0.1:" + proxy.address().port;
const status = async (p, text) => {
  try {
    await p.waitForFunction(
      (q) => document.querySelector("#status")?.textContent.includes(q),
      text,
      { timeout: 15000 },
    );
  } catch (e) {
    throw Error(
      "At " +
        p.url() +
        ", expected " +
        text +
        ", got " +
        (await p.locator("#status").innerText()),
      { cause: e },
    );
  }
};
async function select(p, slugs) {
  await p.locator(".pick-tools").waitFor();
  for (const s of C.slugs)
    await p.locator('[data-pick="' + s + '"]').setChecked(slugs.includes(s));
}
async function waitSave(p) {
  await p.waitForFunction(
    () =>
      document.querySelector("#save") &&
      !document.querySelector("#save").disabled,
  );
}
async function clickSave(p, needle) {
  await waitSave(p);
  await p.locator("#save").click();
  await status(p, needle);
}
async function state(p) {
  return p.evaluate(async () => {
    const r = await caches.match(
      new URL("/pocket/.saved-edition", location.origin),
      { cacheName: "ttkk-pocket-state-v1" },
    );
    return r ? await r.json() : null;
  });
}
async function inventory(p, s) {
  return p.evaluate(async (name) => {
    const c = await caches.open(name);
    return (await c.keys()).map((k) => new URL(k.url).pathname.slice(8)).sort();
  }, s.cache);
}
async function offline(ctx) {
  mode = "offline";
  await ctx.setOffline(true);
}
async function online(ctx) {
  mode = "new";
  await ctx.setOffline(false);
}
async function checkInstalled(p, slugs) {
  const s = await state(p);
  assert.deepEqual(s.slugs, C.normalize(slugs));
  assert.deepEqual(await inventory(p, s), C.paths(slugs));
  return s;
}
async function upgradeTest(count) {
  mode = "legacy" + count;
  const ctx = await browser.newContext(),
    p = await ctx.newPage();
  await p.goto(base + "/pocket/");
  await status(p, "没有保存");
  await p.locator("#save").click();
  await status(p, "已保存在此浏览器");
  const prior = await state(p);
  assert.equal(prior.count, count);
  assert.equal(prior.slugs, undefined);
  await offline(ctx);
  const old = await ctx.newPage();
  await old.goto(base + "/pocket/en/whistle/");
  assert.equal(await old.locator("html").getAttribute("lang"), "en");
  await old.close();
  await online(ctx);
  await p.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration("/pocket/");
    await r.update();
  });
  const deadline = Date.now() + 20000;
  for (;;) {
    const active = await p.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration("/pocket/");
      if (
        !reg?.active ||
        reg.active.state !== "activated" ||
        reg.waiting ||
        reg.installing
      )
        return false;
      return new Promise((resolve) => {
        const ch = new MessageChannel();
        const timer = setTimeout(() => {
          ch.port1.close();
          resolve(false);
        }, 500);
        ch.port1.onmessage = (e) => {
          clearTimeout(timer);
          ch.port1.close();
          resolve(e.data.protocol === 2);
        };
        reg.active.postMessage({ type: "status" }, [ch.port2]);
      });
    });
    if (active) break;
    if (Date.now() > deadline)
      throw Error("The replacement worker did not activate.");
    await delay(100);
  }
  await p.reload();
  await status(p, "原来保存的三篇");
  await select(p, ["figures"]);
  mode = "bad-picture";
  await clickSave(p, "上一次保存的副本仍在");
  assert.equal((await state(p)).cache, prior.cache);
  await offline(ctx);
  const old2 = await ctx.newPage();
  await old2.goto(base + "/pocket/room/");
  assert.match(await old2.locator("h1").innerText(), /三场课/);
  await old2.close();
  await online(ctx);
  await p.reload();
  await select(p, ["figures"]);
  await clickSave(p, "本机已保存 1 篇");
  const fresh = await checkInstalled(p, ["figures"]);
  assert.notEqual(fresh.cache, prior.cache);
  assert.equal(await p.evaluate((n) => caches.has(n), prior.cache), false);
  await offline(ctx);
  await p.goto(base + "/pocket/figures/");
  await p
    .locator(".doc-pair img")
    .first()
    .evaluate((i) => i.decode());
  await ctx.close();
  mode = "new";
}
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_BIN || undefined,
  });
  const ctx = await browser.newContext(),
    p = await ctx.newPage();
  await p.goto(base + "/pocket/");
  await status(p, "没有保存");
  await waitSave(p);
  assert.equal(
    await p.evaluate(
      async () => (await navigator.serviceWorker.getRegistrations()).length,
    ),
    0,
  );
  await select(p, ["reflog"]);
  const one = C.select(edition, ["reflog"]);
  assert.match(
    await p.locator("#edition-size").innerText(),
    new RegExp(one.bytes.toLocaleString("zh-CN")),
  );
  requests = [];
  await clickSave(p, "本机已保存 1 篇");
  await checkInstalled(p, ["reflog"]);
  assert.equal(
    requests.some(
      (v) => v.endsWith(".wav") || v.endsWith(".png") || v.endsWith(".webp"),
    ),
    false,
    "text-only install must not download media",
  );
  const tab = await ctx.newPage();
  await tab.goto(base + "/pocket/en/");
  await status(tab, "1 note");
  await offline(ctx);
  await tab.reload();
  await status(tab, "1 note");
  // This text also exists in the online state. Wait for Chromium's real
  // connectivity change and the corresponding directory repaint separately.
  await tab.waitForFunction(
    () => document.body.dataset.pocketConnection === "offline",
  );
  assert.equal(
    await tab
      .locator('[data-entry="whistle"] .note-card')
      .getAttribute("aria-disabled"),
    "true",
  );
  await tab.locator('[data-entry="reflog"] a').click();
  await tab.waitForURL("**/pocket/en/reflog/");
  await tab.goto(base + "/pocket/en/reflog");
  assert.match(tab.url(), /\/pocket\/en\/reflog\/$/);
  await tab.locator(".reading-action").click();
  await tab
    .locator(".reading-panel select")
    .first()
    .evaluate((el) => {
      el.value = "dark";
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
  assert.equal(
    await tab.locator("html").getAttribute("data-reading-theme"),
    "dark",
  );
  const absent = await tab.goto(base + "/pocket/en/figures/");
  assert.equal(absent.status(), 503);
  assert.match(
    await tab.locator("h1").innerText(),
    /not in the saved selection/,
  );
  await online(ctx);
  await tab.goto(base + "/pocket/en/");
  await status(tab, "1 note");
  await p.locator("#starter").click();
  await clickSave(p, "本机已保存 3 篇");
  await checkInstalled(p, C.starter);
  await status(tab, "3 notes");
  assert.equal(
    await tab.locator('[data-entry="room"]').getAttribute("data-local"),
    "true",
  );
  await select(tab, ["shift"]);
  await p.locator("#all").click();
  assert.ok(
    (await p.locator("#edition-size").innerText()).includes(
      edition.bytes.toLocaleString("zh-CN"),
    ),
  );
  await clickSave(p, "本机已保存 8 篇");
  const all = await checkInstalled(p, C.slugs);
  assert.equal(all.bytes, edition.bytes);
  await status(tab, "8 notes");
  assert.deepEqual(
    await tab
      .locator("[data-pick]:checked")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.pick)),
    ["shift"],
  );
  await offline(ctx);
  await p.close();
  const reader = await ctx.newPage();
  await reader.goto(base + "/pocket/");
  await status(reader, "8 篇");
  for (const lang of ["", "en/"])
    for (const slug of C.slugs) {
      await reader.goto(base + "/pocket/" + lang + slug + "/");
      assert.equal(await reader.locator("h1").count(), 1);
      await reader
        .locator("img")
        .evaluateAll((list) => Promise.all(list.map((i) => i.decode())));
    }
  await reader.goto(base + "/pocket/en/whistle/");
  await reader.locator('[data-version="filtered"]').click();
  await reader.locator("audio").evaluate(async (e) => {
    await e.play();
    e.pause();
  });
  assert.equal(await reader.locator("audio").evaluate((e) => e.duration), 2);
  const range = await reader.evaluate(async () => {
    const r = await fetch("/pocket/assets/whistle-filtered.wav", {
      headers: { Range: "bytes=0-11" },
    });
    return [r.status, await r.text()];
  });
  assert.equal(range[0], 206);
  assert.match(range[1], /^RIFF/);
  await online(ctx);
  await reader.goto(base + "/pocket/");
  await status(reader, "8 篇");
  mode = "bad-update";
  await clickSave(reader, "上一次保存的副本仍在");
  assert.equal((await state(reader)).cache, all.cache);
  mode = "updated";
  requests = [];
  await clickSave(reader, "本机已保存 8 篇");
  assert.equal((await state(reader)).version, evolved.version);
  assert.equal(
    requests.some((x) => x.endsWith(".wav")),
    false,
  );
  await offline(ctx);
  await select(reader, ["shift"]);
  await clickSave(reader, "本机已保存 1 篇");
  await checkInstalled(reader, ["shift"]);
  await select(reader, ["figures", "shift"]);
  assert.ok(await reader.locator("#save").isDisabled());
  await reader.locator("#clear").click();
  await status(reader, "已清除本机");
  assert.equal(await state(reader), null);
  assert.equal(
    await reader.evaluate(() =>
      JSON.parse(localStorage.getItem("ttkk-reading-v1")).saved.includes(
        "reflog",
      ),
    ),
    true,
  );
  await online(ctx);
  for (const path of ["/", "/notes/", "/ToneWeft/"]) {
    await tab.goto(base + path);
    assert.equal(
      await tab.evaluate(() => navigator.serviceWorker.controller?.scriptURL),
      undefined,
    );
  }
  await ctx.close();
  for (const n of [20, 21]) await upgradeTest(n);
  const no = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 750 },
  });
  await no.goto(base + "/pocket/");
  assert.equal(await no.locator(".book-row a").count(), 8);
  assert.equal(await no.locator("#save").isVisible(), false);
  assert.ok(
    await no.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await no.close();
  const limited = await browser.newContext(),
    q = await limited.newPage(),
    cdp = await limited.newCDPSession(q);
  await cdp.send("Storage.overrideQuotaForOrigin", {
    origin: base,
    quotaSize: 32768,
  });
  await q.goto(base + "/pocket/");
  await waitSave(q);
  await q.locator("#save").click();
  await status(q, "空间不足");
  assert.equal(await state(q), null);
  await limited.close();
  console.log(
    "Pocket verified: 1/3/8 selections, verified reuse, two native historical migrations, corrupt update rollback, language and tab changes, offline figures/audio/ranges, scope isolation, bookmarks, quota and script-free reading.",
  );
} finally {
  await browser?.close();
  proxy.closeAllConnections();
  proxy.close();
  server.kill();
}
