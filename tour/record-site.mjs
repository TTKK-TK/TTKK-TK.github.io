import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
if (process.argv.length !== 3)
  throw Error("Usage: node tour/record-site.mjs NEW_OUTPUT_DIRECTORY");
const output = resolve(process.argv[2]);
await mkdir(output);
const tmp = await mkdtemp(join(tmpdir(), "site-walk-"));
const base = (process.env.TOUR_BASE_URL || "https://ttkk-tk.github.io").replace(
  /\/$/,
  "",
);
let browser;
const fps = 10;
let frame = 0;

async function capture(page, seconds, actions) {
  const start = performance.now();
  for (let step = 0; step < fps * seconds; step++) {
    const left = start + (1000 * step) / fps - performance.now();
    if (left > 0) await delay(left);
    if (actions[step]) await actions[step]();
    await page.screenshot({
      path: join(tmp, String(frame).padStart(4, "0") + ".png"),
    });
    if (frame === 102)
      await page.screenshot({
        path: join(output, "poster.jpg"),
        type: "jpeg",
        quality: 85,
      });
    frame++;
  }
}
async function focusArea(page, selector, margin) {
  await page
    .locator(selector)
    .evaluate(
      (el, pad) =>
        scrollTo({
          top: el.getBoundingClientRect().top + scrollY - pad,
          behavior: "instant",
        }),
      margin,
    );
}

try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_BIN || undefined,
  });
  const page = await browser.newPage({
    viewport: { width: 1120, height: 720 },
    deviceScaleFactor: 1,
  });
  await page.goto(base + "/");
  await page.evaluate(() => document.fonts.ready);
  const terrain = page.locator("[data-terrain][data-ready=true]");
  await terrain.waitFor();
  const angle = await terrain.getAttribute("data-angle");
  await capture(page, 5, {
    15: () => page.locator("[data-terrain-rotate]").click(),
    27: async () =>
      assert.notEqual(await terrain.getAttribute("data-angle"), angle),
  });

  await page.locator(".field-link").click();
  await page.locator("#lab").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await focusArea(page, ".plate-title", 18);
  assert.equal(await page.locator("#edge").innerText(), "北侧出口");
  await capture(page, 8, {
    18: async () => {
      const map = page.locator("#map"),
        rect = await map.boundingBox();
      await map.click({
        position: { x: (13.5 * rect.width) / 57, y: (37.5 * rect.height) / 57 },
      });
      assert.equal(await page.locator("#edge").innerText(), "西侧出口");
      assert.equal(await page.locator("#area").innerText(), "179");
      console.log(
        "Field selection:",
        await page.locator("#coords").innerText(),
        await page.locator("#cells").innerText(),
        "cells",
      );
    },
    36: () => page.locator("#replay").click(),
  });
  // A direct scene cut skips navigation between two separate pages.
  await page.goto(base + "/notes/room/");
  await page.locator("[data-version=base]").click();
  assert.equal(await page.locator("#moves").innerText(), "0");
  await focusArea(page, "#experiment", 30);
  await page.mouse.move(5, 5);
  await capture(page, 7, {
    22: () => page.locator("[data-version=repair]").click(),
    35: async () => {
      assert.equal(await page.locator("#moves").innerText(), "3");
      assert.equal(await page.locator("#penalty").innerText(), "12");
    },
  });
  assert.equal(frame, 200);
  const movie = join(output, "walk.webm");
  execFileSync(
    process.env.FFMPEG_BIN || "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-framerate",
      String(fps),
      "-i",
      join(tmp, "%04d.png"),
      "-an",
      "-c:v",
      "libvpx-vp9",
      "-b:v",
      "0",
      "-crf",
      "30",
      "-row-mt",
      "1",
      "-cpu-used",
      "5",
      "-g",
      "50",
      "-pix_fmt",
      "yuv420p",
      movie,
    ],
    { stdio: "inherit" },
  );
  console.log(
    "Recorded 20 s, 200 real browser frames,",
    (await stat(movie)).size,
    "bytes.",
  );
} finally {
  await browser?.close();
  await rm(tmp, { recursive: true, force: true });
}
