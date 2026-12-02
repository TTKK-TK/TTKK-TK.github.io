import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);

async function localServer() {
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL("../../tools/serve.mjs", import.meta.url))],
    {
      env: { ...process.env, PORT: "0" },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const url = await new Promise((resolve, reject) => {
    let log = "";
    child.on("error", reject);
    child.once("exit", (code) =>
      reject(Error("Portfolio server exited with " + code)),
    );
    child.stdout.on("data", (chunk) => {
      log += chunk;
      const match = log.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) resolve(match[0]);
    });
  });
  return {
    url,
    async stop() {
      if (child.exitCode !== null) return;
      const stopped = once(child, "exit");
      child.kill();
      await stopped;
    },
  };
}
async function checkPage(page, url, feed, lang) {
  const response = await page.goto(url);
  assert.equal(response.status(), 200, url);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator("html").getAttribute("lang"), lang);
  assert.equal(await page.locator("h1").count(), 1);
  assert.equal(
    await page
      .locator('link[type="application/atom+xml"]')
      .getAttribute("href"),
    feed,
  );
  assert.equal(await page.locator('footer a[href="' + feed + '"]').count(), 1);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    url + " overflows",
  );
  await page
    .locator("img")
    .evaluateAll((items) => Promise.all(items.map((im) => im.decode())));
}
const extraCases = ["beats", "reflog", "self-time", "figures", "shift"];
async function checkChoices(page, base, feed, lang) {
  for (const key of extraCases) {
    await checkPage(page, base + key + "/", feed, lang);
    const choices = page.locator(".variant-input");
    for (let n = 0; n < (await choices.count()); n++) {
      const radio = choices.nth(n);
      const label = page.locator('label[for="' + (await radio.getAttribute("id")) + '"]');
      if (page.viewportSize().width <= 390) {
        const control = await radio.boundingBox();
        const caption = await label.boundingBox();
        assert.ok(caption.x >= control.x + control.width);
        assert.ok(Math.abs(control.y + control.height / 2 - caption.y - caption.height / 2) < 2);
      }
      await label.click();
      assert.ok(await radio.isChecked());
      assert.equal(await page.locator(".variant:visible").count(), 1);
      assert.ok((await page.locator(".v" + n).innerText()).trim().length > 20);
    }
    await choices.last().focus();
    await page.keyboard.press("ArrowLeft");
    assert.ok(await choices.nth((await choices.count()) - 2).isChecked());
  }
}

async function checkInteractive(page, root) {
  for (const dir of ["", "en/"]) {
    const base = root + "/notes/" + dir;
    const feed = "/notes/" + dir + "feed.xml";
    const lang = dir ? "en" : "zh-CN";
    await checkPage(page, base, feed, lang);
    assert.equal(
      await page.locator(".note-card").count(),
      3 + extraCases.length,
    );
    const xml = await page.request.get(root + feed);
    assert.equal(xml.status(), 200);
    const content = await xml.text();
    assert.equal(
      (content.match(/<entry>/g) || []).length,
      3 + extraCases.length,
    );
    await checkChoices(page, base, feed, lang);
    await checkPage(page, base + "saddle/", feed, lang);
    const slider = page.locator("#gate");
    await page.waitForFunction(() => !document.getElementById("gate").disabled);
    await slider.fill("16");
    assert.equal(await page.locator("#changes").textContent(), "0");
    await slider.fill("8");
    assert.equal(await page.locator("#changes").textContent(), "25");
    await slider.focus();
    await page.keyboard.press("ArrowUp");
    assert.equal(await page.locator("#height").textContent(), "9 m");

    await checkPage(page, base + "room/", feed, lang);
    for (const [v, m, p] of [
      ["base", "0", "3"],
      ["repair", "3", "12"],
    ]) {
      await page.locator('[data-version="' + v + '"]').click();
      assert.equal(await page.locator("#moves").textContent(), m);
      assert.equal(await page.locator("#penalty").textContent(), p);
      assert.ok(await page.locator('[data-schedule="' + v + '"]').isVisible());
    }
    await checkPage(page, base + "whistle/", feed, lang);
    const audio = page.locator("#clip");
    await page.click('[data-version="filtered"]');
    await page.waitForFunction(
      () => document.querySelector("audio").readyState >= 2,
    );
    assert.equal(await audio.evaluate((a) => a.duration), 2);
    await audio.evaluate(async (a) => {
      a.currentTime = 0.5;
      await a.play();
    });
    await page.click('[data-version="original"]');
    await page.waitForFunction(() => {
      const a = document.querySelector("audio");
      return !a.paused && a.currentTime >= 0.5;
    });
    assert.equal(
      await audio.evaluate((a) => new URL(a.currentSrc).pathname),
      "/notes/assets/whistle-original.wav",
    );
    await audio.evaluate((a) => a.pause());
  }
}
async function checkScriptFree(page, root) {
  for (const dir of ["", "en/"]) {
    const base = root + "/notes/" + dir,
      feed = "/notes/" + dir + "feed.xml",
      lang = dir ? "en" : "zh-CN";
    await checkChoices(page, base, feed, lang);
    for (const k of ["", "saddle/", "room/", "whistle/"]) {
      await checkPage(page, base + k, feed, lang);
      if (!k) continue;
      const fallback = page.locator(".fallback");
      assert.ok(await fallback.isVisible());
      assert.ok((await fallback.innerText()).trim().length > 15);
      assert.ok((await page.locator(".story section").count()) === 3);
      if (k === "saddle/") assert.match(await fallback.innerText(), /25/);
      if (k === "room/") assert.match(await fallback.innerText(), /12/);
      if (k === "whistle/") {
        const clips = page.locator("audio");
        assert.equal(await clips.count(), 2);
        for (const [i, v] of ["original", "filtered"].entries()) {
          const clip = clips.nth(i);
          assert.ok(await clip.isVisible());
          assert.equal(
            await clip.getAttribute("src"),
            "/notes/assets/whistle-" + v + ".wav",
          );
          // Drive the native media element; all scripts authored by the page remain disabled.
          await clip.evaluate(async (a) => {
            await a.play();
            a.pause();
          });
          assert.equal(await clip.evaluate((a) => a.duration), 2);
        }
      }
    }
  }
}
if (process.argv.length > 3)
  throw Error("Usage: node notes/tests/browser.mjs [base-url]");
const local = process.argv[2] ? null : await localServer();
const base = (process.argv[2] || local.url).replace(/\/$/, "");
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_BIN || undefined,
  });
  for (const width of [1280, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 820 } });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await checkInteractive(page, base);
    assert.deepEqual(errors, []);
    await page.close();
  }
  const plain = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 365, height: 800 },
  });
  await checkScriptFree(plain, base);
  console.log(
    "Field notes: all article routes, both feeds, both audio versions, interactive and script-free views passed.",
  );
} finally {
  await browser?.close();
  await local?.stop();
}
