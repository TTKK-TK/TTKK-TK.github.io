import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { compose } from "./model.mjs";
import { midi, renderPCM, wav } from "./sound.mjs";

const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const server = process.argv[2]
  ? null
  : spawn(
      process.execPath,
      [fileURLToPath(new URL("../tools/serve.mjs", import.meta.url))],
      {
        env: { ...process.env, PORT: "0" },
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
let browser;
try {
  const base = (
    process.argv[2] ||
    String((await once(server.stdout, "data"))[0]).match(
      /http:\/\/127\.0\.0\.1:\d+/,
    )[0]
  ).replace(/\/$/, "");
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_BIN || undefined,
  });
  const p = await browser.newPage({
    viewport: { width: 1280, height: 860 },
    acceptDownloads: true,
  });
  const errors = [],
    foreign = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    const url = new URL(r.url());
    if (
      ["http:", "https:"].includes(url.protocol) &&
      url.origin !== new URL(base).origin
    )
      foreign.push(r.url());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  // Observe the real, unmodified media elements and their native playback clock.
  await p.addInitScript(() => {
    const NativeAudio = window.Audio;
    window.scoreTestMedia = [];
    function ObserveAudio(...args) {
      const media = new NativeAudio(...args);
      window.scoreTestMedia.push(media);
      return media;
    }
    ObserveAudio.prototype = NativeAudio.prototype;
    window.Audio = ObserveAudio;
  });
  await p.goto(base + "/score/");
  await p.locator("#controls").waitFor();
  await p.evaluate(() => document.fonts.ready);
  assert.equal(await p.locator("#keys button").count(), 16);
  assert.equal(
    await p.evaluate(() => window.scoreTestMedia.every((m) => m.paused)),
    true,
  );
  await p.locator('[data-key="9"]').click();
  await p.waitForFunction(() => window.scoreTestMedia[1].currentTime > 0.055);
  assert.match(await p.locator("#inspector").innerText(), /95\.87/);
  assert.match(await p.locator("#inspector").innerText(), /C6/);
  assert.match(p.url(), /note=10/);
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.locator(":focus").getAttribute("data-key"), "10");
  await p.keyboard.press("Home");
  assert.equal(await p.locator(":focus").getAttribute("data-key"), "0");
  await p.locator("#play").click();
  await p.waitForFunction(() => window.scoreTestMedia[0].currentTime > 1.15);
  assert.equal(await p.evaluate(() => window.scoreTestMedia[0].duration), 10);
  assert.notEqual(
    await p.locator("#beat-cursor").getAttribute("d"),
    "M36 199V269",
  );
  await p.locator("#stop").click();
  assert.equal(
    await p.evaluate(() => window.scoreTestMedia.every((m) => m.paused)),
    true,
  );
  await p.locator("#line").selectOption("ascent");
  await p.locator("#scale").selectOption("minor");
  await p.locator("#bpm").fill("120");
  await p.locator("#bpm").press("Tab");
  await p.locator('[data-key="6"]').click();
  const q = await p.locator("#share").getAttribute("href");
  assert.match(q, /line=ascent.*scale=minor.*bpm=120.*note=7/);
  await p.locator("#language").click();
  await p.locator("#controls").waitFor();
  assert.equal(await p.locator("html").getAttribute("lang"), "en");
  assert.equal(await p.locator("#bpm").inputValue(), "120");
  const expected = compose({ line: "ascent", scale: "minor", bpm: 120 });
  for (const [id, data] of [
    ["save-midi", midi(expected)],
    ["save-wav", wav(renderPCM(expected))],
  ]) {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      p.locator("#" + id).click(),
    ]);
    assert.deepEqual(await readFile(await d.path()), Buffer.from(data));
  }
  await p.locator("#play").click();
  await p.waitForFunction(() => window.scoreTestMedia[0].currentTime > 0.12);
  assert.equal(await p.evaluate(() => window.scoreTestMedia[0].duration), 8);
  await p.locator("#line").selectOption("meridian");
  assert.equal(
    await p.evaluate(() => window.scoreTestMedia.every((m) => m.paused)),
    true,
  );
  for (const w of [390, 320]) {
    await p.setViewportSize({ width: w, height: 770 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.ok(await p.locator("#keys button").first().isVisible());
  }
  for (const dir of ["", "en/"]) {
    const no = await browser.newPage({
      javaScriptEnabled: false,
      viewport: { width: 320, height: 760 },
    });
    await no.goto(base + "/score/" + dir);
    const a = no.locator("audio");
    assert.ok(await a.isVisible());
    assert.ok(await no.locator("#sheet svg").isVisible());
    assert.equal(await no.locator("#keys li").count(), 16);
    assert.equal(await no.locator("#controls").isVisible(), false);
    await a.evaluate(async (el) => {
      await el.play();
      el.pause();
    });
    assert.equal(await a.evaluate((el) => el.duration), 10);
    assert.ok(await no.locator("#save-midi").isVisible());
    assert.ok(await no.locator("#save-wav").isVisible());
    assert.ok(
      await no.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await no.close();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(foreign, []);
  console.log(
    "Ridge Score passed native full and single-note playback, keyboard, live cursor, stop, exact MIDI/WAV exports, shared bilingual state, narrow screens and script-free audio.",
  );
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const end = once(server, "exit");
    server.kill();
    await end;
  }
}
