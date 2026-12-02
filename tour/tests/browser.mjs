import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);

async function startServer() {
  const proc = spawn(
    process.execPath,
    [fileURLToPath(new URL("../../tools/serve.mjs", import.meta.url))],
    {
      env: { ...process.env, PORT: "0" },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const url = await new Promise((resolve, reject) => {
    let log = "";
    proc.once("error", reject);
    proc.once("exit", (code) => reject(Error("Server exited with " + code)));
    proc.stdout.on("data", (message) => {
      log += message;
      const match = log.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) resolve(match[0]);
    });
  });
  return {
    url,
    async close() {
      if (proc.exitCode !== null) return;
      const stopped = once(proc, "exit");
      proc.kill();
      await stopped;
    },
  };
}

async function readPage(page, base, locale, site) {
  const prefix = "/tour/" + (locale === "en" ? "en/" : "");
  const path = prefix + (site ? "site/" : "");
  const duration = site ? 20 : 27;
  const response = await page.goto(base + path);
  assert.equal(response.status(), 200);
  assert.equal(await page.locator("html").getAttribute("lang"), locale);
  assert.equal(await page.locator("h1").count(), 1);
  assert.equal(await page.locator(".chapters li").count(), 3);
  assert.equal(await page.locator(".lines li").count(), 12);
  assert.equal(await page.locator(".chapter-links a").count(), 6);
  assert.equal(
    await page.locator("track[default]").getAttribute("srclang"),
    locale === "en" ? "en" : "zh",
  );
  assert.equal(
    await page.locator(".language").getAttribute("href"),
    "/tour/" + (locale === "en" ? "" : "en/") + (site ? "site/" : ""),
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.waitForFunction(
    () => document.querySelector("video").readyState >= 1,
  );
  const media = await page
    .locator("video")
    .evaluate((v) => [
      v.duration,
      v.videoWidth,
      v.videoHeight,
      v.textTracks.length,
    ]);
  assert.deepEqual(media, [duration, 1120, 720, 2]);
  return duration;
}

async function inspectTracks(page, duration) {
  await page.locator("video").evaluate((v) => {
    for (const t of v.textTracks) t.mode = "hidden";
  });
  // A script-disabled page can stop ticking requestAnimationFrame when idle.
  // Poll native track state from Node; this does not execute page-authored scripts.
  const deadline = Date.now() + 12000;
  while (
    !(await page
      .locator("video")
      .evaluate((v) =>
        Array.from(v.textTracks).every((t) => t.cues?.length === 6),
      ))
  ) {
    if (Date.now() > deadline)
      throw Error("Timed captions failed to load at " + page.url());
    await delay(50);
  }
  const tracks = await page
    .locator("video")
    .evaluate((v) =>
      [...v.textTracks].map((track) => [
        track.language,
        [...track.cues].map((c) => [c.startTime, c.endTime, c.text]),
      ]),
    );
  for (const [language, cues] of tracks) {
    assert.equal(cues[0][0], 0);
    assert.equal(cues.at(-1)[1], duration);
    let next = 0;
    for (const [a, b, msg] of cues) {
      assert.equal(a, next);
      assert.ok(b > a);
      assert.ok((language === "en" ? /[a-z]/i : /[\u3400-\u9fff]/).test(msg));
      next = b;
    }
  }
  assert.deepEqual(
    tracks[0][1].map((x) => x.slice(0, 2)),
    tracks[1][1].map((x) => x.slice(0, 2)),
  );
}
async function playSegments(page) {
  const video = page.locator("#film");
  const scenes = page.locator(".seek");
  for (const i of [2, 0, 1]) {
    const button = scenes.nth(i),
      start = Number(await button.getAttribute("data-start"));
    await button.focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction((t) => {
      const v = document.querySelector("video");
      return !v.paused && v.currentTime >= t && v.currentTime < t + 1.5;
    }, start);
    assert.equal(
      await video.evaluate((v) => v === document.activeElement),
      true,
    );
  }
  const stop = Number(await scenes.nth(1).getAttribute("data-end"));
  await video.evaluate((v) => {
    v.playbackRate = 8;
  });
  await page.waitForFunction((b) => {
    const v = document.querySelector("video");
    return v.paused && Math.abs(v.currentTime - b) < 0.08;
  }, stop);
  await video.evaluate((v) => {
    v.playbackRate = 1;
  });
  await page.locator("details summary").click();
  const cue = page.locator("details .cue").nth(3);
  await cue.click();
  const start = Number(await cue.getAttribute("data-start"));
  await page.waitForFunction((t) => {
    const v = document.querySelector("video");
    return !v.paused && v.currentTime >= t && v.currentTime < t + 1;
  }, start);
  await video.evaluate((v) => v.pause());
}

if (process.argv.length > 3)
  throw Error("Usage: node tour/tests/browser.mjs [base-url]");
const server = process.argv[2] ? null : await startServer();
const base = (process.argv[2] || server.url).replace(/\/$/, "");
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_BIN || undefined,
  });
  for (const enabled of [true, false]) {
    const p = await browser.newPage({
      javaScriptEnabled: enabled,
      viewport: enabled
        ? { width: 1280, height: 850 }
        : { width: 320, height: 760 },
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.status() + " " + r.url());
    });
    for (const locale of ["zh-CN", "en"])
      for (const site of [false, true]) {
        const duration = await readPage(p, base, locale, site);
        await inspectTracks(p, duration);
        if (enabled) {
          await playSegments(p);
        } else {
          await p.locator("details summary").focus();
          await p.keyboard.press("Enter");
          assert.ok(await p.locator("details .lines").isVisible());
          assert.equal(await p.locator(".cue").count(), 12);
          for (const link of await p.locator(".seek,.cue").all()) {
            assert.match(
              await link.getAttribute("href"),
              /\.webm#t=[\d.]+,[\d.]+$/,
            );
          }
          await p.locator("video").evaluate(async (v) => {
            await v.play();
            v.pause();
          });
        }
      }
    if (enabled) {
      for (const [route, duration] of [["/tour/", 27], ["/tour/en/site/", 20]]) {
        await p.goto(base + route + "?format=mp4");
        const video = p.locator("video");
        const hasAVC = await video.evaluate(v => v.canPlayType('video/mp4; codecs="avc1.64001f"'));
        if (hasAVC) {
          await p.waitForFunction(() => document.querySelector("video").readyState >= 1);
          assert.ok((await video.evaluate(v => v.currentSrc)).endsWith(".mp4"));
          assert.equal(Math.round(await video.evaluate(v => v.duration)), duration);
          await p.locator(".seek").nth(1).click();
          await p.waitForFunction(() => !document.querySelector("video").paused && document.querySelector("video").currentTime > 2);
        }
      }
    }
    assert.deepEqual(errors, []);
    await p.close();
  }
  console.log(
    "Four tour pages passed with real VP9 playback, two timed tracks, segment replay, keyboard control, and script-free mobile transcripts.",
  );
} finally {
  await browser?.close();
  await server?.close();
}
