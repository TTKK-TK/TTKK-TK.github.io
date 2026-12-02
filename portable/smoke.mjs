import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
if (process.argv.length !== 4)
  throw Error(
    "Usage: node portable/smoke.mjs EXTRACTED_LAUNCHER EXTRACTED_SITE_DIRECTORY",
  );
const executable = resolve(process.argv[2]),
  site = resolve(process.argv[3]);
const source = JSON.parse(
  await readFile(join(site, "..", "SOURCES.json"), "utf8"),
);
const server = spawn(executable, ["--no-browser"], {
  stdio: ["ignore", "pipe", "pipe"],
});
const denied = createServer((_req, res) => res.writeHead(403).end());
function handleDisconnect(error) {
  if (!["ECONNRESET", "EPIPE"].includes(error.code)) throw error;
}
denied.on("clientError", (error, socket) => {
  socket.destroy();
  handleDisconnect(error);
});
denied.on("connect", (_req, socket) => {
  socket.on("error", handleDisconnect);
  socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
});
let browser,
  active = "/";
try {
  const [output] = await once(server.stdout, "data", {
    signal: AbortSignal.timeout(10000),
  });
  const url = new URL(output.toString().trim());
  assert.equal(url.hostname, "127.0.0.1");
  denied.listen(0, "127.0.0.1");
  await once(denied, "listening");
  browser = await chromium.launch({
    executablePath: process.env.BROWSER_BIN || undefined,
    headless: true,
    proxy: {
      server: "http://127.0.0.1:" + denied.address().port,
      bypass: "127.0.0.1,localhost",
    },
    args: [
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1",
    ],
  });
  const c = await browser.newContext({
    viewport: { width: 1240, height: 850 },
    acceptDownloads: true,
  });
  const blocked = [],
    errors = [];
  await c.route("**/*", (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (["blob:", "data:"].includes(u.protocol)) return route.continue();
    if (u.origin !== url.origin || !["GET", "HEAD"].includes(req.method())) {
      blocked.push(req.url());
      return route.abort();
    }
    return route.continue();
  });
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(active + ": " + e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  async function open(path) {
    active = path;
    const res = await p.goto(new URL(path, url).href);
    assert.equal(res?.status(), 200, path);
    return p;
  }
  async function text(id, part) {
    await p.waitForFunction(
      ([id, t]) => document.getElementById(id)?.textContent.includes(t),
      [id, part],
      { timeout: 60000 },
    );
  }
  await open("/");
  await p.locator('[data-terrain][data-ready="true"]').waitFor();
  const before = await p.locator("[data-terrain]").getAttribute("data-angle");
  await p.locator("[data-terrain-rotate]").click();
  await p.waitForFunction(
    (a) => document.querySelector("[data-terrain]").dataset.angle !== a,
    before,
  );
  await open("/en/");
  assert.equal(await p.locator("html").getAttribute("lang"), "en");
  await open("/work/");
  const hrefs = await p
    .locator(".project a.shot")
    .evaluateAll((as) => as.map((a) => a.href));
  assert.equal(hrefs.length, 8);
  assert.ok(hrefs.every((h) => new URL(h).origin === url.origin));
  await open("/field/?x=14&y=38");
  await text("edge", "西侧出口");
  await text("area", "179");
  await open("/routes/");
  await p.locator("[data-preset=tie]").click();
  await text("ties", "2");
  await open("/prints/");
  await text("caption", "315°");
  await p.locator("#settings").waitFor();
  await open("/show/?pick=slotmosaic&step=1");
  assert.equal(await p.locator("#demo").getAttribute("href"), "/SlotMosaic/");
  await open("/find/");
  await open("/checks/");
  assert.equal(await p.locator("[data-refresh]:visible").count(), 0);
  await open("/notes/");
  assert.equal(await p.locator(".note-card").count(), 8);
  await open("/notes/en/figures/");
  let image = p.locator(".doc-pair img").first();
  await image.evaluate((im) => im.decode());
  assert.equal(await image.evaluate((im) => im.naturalWidth), 96);
  await open("/notes/whistle/");
  await p.locator("[data-version=filtered]").click();
  await p.waitForFunction(
    () => document.querySelector("audio").readyState >= 2,
  );
  assert.equal(await p.locator("audio").evaluate((a) => a.duration), 2);
  for (const [path, duration] of [
    ["/tour/", 27],
    ["/tour/en/site/", 20],
  ]) {
    await open(path);
    await p.locator(".seek").nth(1).click();
    await p.waitForFunction(() => {
      const v = document.querySelector("video");
      return !v.paused && v.currentTime >= 5;
    });
    assert.equal(
      await p.locator("video").evaluate((v) => v.duration),
      duration,
    );
    await p.locator("video").evaluate((v) => {
      for (const t of v.textTracks) t.mode = "hidden";
    });
    await p.waitForFunction(() =>
      Array.from(document.querySelector("video").textTracks).every(
        (t) => t.cues?.length === 6,
      ),
    );
  }
  await open("/pocket/");
  await open("/brief/en/");
  const pdf = await c.request.get(
    new URL("/brief/en/TTKK-TK-Portfolio.pdf", url).href,
  );
  assert.equal((await pdf.body()).subarray(0, 4).toString(), "%PDF");
  for (const name of source.personal_site.optional_features)
    await open("/" + name + "/");
  if (source.personal_site.optional_features.includes("jitter")) {
    await open("/jitter/");
    await p.locator("#profile").selectOption("steady");
    await text("late-a", "0");
    await p.locator("#play-a").click();
    await p.waitForFunction(
      () => parseFloat(document.querySelector("#clock").textContent) > 0.15,
    );
    await p.locator("#stop").click();
    const manifest = JSON.parse(
      await readFile(join(site, "..", "CONTENTS.json"), "utf8"),
    );
    const audio = manifest.website_files.filter(
      (f) => f.path.startsWith("jitter/samples/") && f.path.endsWith(".wav"),
    );
    assert.equal(audio.length, 26);
    for (const entry of audio) {
      const res = await c.request.get(new URL("/" + entry.path, url).href, {
        headers: { Range: "bytes=0-11" },
      });
      assert.equal(res.status(), 206);
      const header = await res.body();
      assert.equal(header.toString("ascii", 0, 4), "RIFF");
      assert.equal(header.toString("ascii", 8, 12), "WAVE");
    }
  }
  await open("/SlotMosaic/");
  await text("moveCount", "3 场");
  await open("/ToneWeft/");
  await text("dbChange", "30.00");
  await open("/BasinSketch/");
  await text("extent", "110");
  await open("/FrameQuarry/cues/");
  await p.locator("#preview").click();
  await text("matchCount", "3 / 3");
  await open("/BranchGlass/recovery/");
  await p.locator("#accident").click();
  assert.ok((await p.locator("#graph li").count()) > 0);
  await open("/QueueWeave/shifts/");
  await p.waitForFunction(
    () => document.querySelectorAll("#tickets tr").length === 13,
  );
  await open("/TraceTrellis/");
  await text("status", "两份记录已读取");
  await open("/FolioDelta/workbench/");
  async function upload(a, b) {
    await p
      .locator("#before")
      .setInputFiles(join(site, "FolioDelta/examples", a));
    await p
      .locator("#after")
      .setInputFiles(join(site, "FolioDelta/examples", b));
    await p.locator("#go").click();
  }
  await upload("figures/figure-before.docx", "figures/figure-after.docx");
  await p.locator("#result").waitFor({ state: "visible", timeout: 90000 });
  let dl = p.waitForEvent("download");
  await p.locator("#downloadJSON").click();
  const comparison = JSON.parse(
    await readFile(await (await dl).path(), "utf8"),
  );
  assert.equal(comparison.summary.modified, 2);
  const old = await p.locator("#downloadWord").getAttribute("href");
  await upload("before.docx", "after.docx");
  await p.waitForFunction(
    (prior) => {
      const href = document.querySelector("#downloadWord").href;
      return href.startsWith("blob:") && href !== prior;
    },
    old,
    { timeout: 90000 },
  );
  dl = p.waitForEvent("download");
  await p.locator("#downloadWord").click();
  assert.deepEqual(
    await readFile(await (await dl).path()),
    await readFile(join(site, "FolioDelta/examples/review.docx")),
  );
  if (["1.1", "1.2"].includes(source.personal_site.edition)) {
    const { checkExpanded } = await import("./smoke-1.1.mjs");
    await checkExpanded({
      browser,
      context: c,
      page: p,
      base: url,
      site,
      open,
      edition: source.personal_site.edition,
    });
  }
  assert.deepEqual(blocked, []);
  assert.deepEqual(errors, []);
  console.log(
    "PASS offline: native launcher, personal site, two captioned films, eight notes and tools, and two local Word comparisons. " +
      source.personal_site.commit,
  );
} catch (e) {
  throw new Error("Offline demo failed at " + active, { cause: e });
} finally {
  await browser?.close();
  denied.close();
  if (server.exitCode === null) {
    const done = once(server, "exit");
    server.kill();
    await done;
  }
}
