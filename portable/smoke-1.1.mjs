import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);

export async function checkExpanded({
  browser,
  context,
  page: p,
  base,
  site,
  open,
  edition = "1.1",
}) {
  const publicSite = "https://ttkk-tk.github.io";
  async function download(id) {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      p.locator("#" + id).click(),
    ]);
    assert.equal(await d.failure(), null, id);
    return readFile(await d.path());
  }
  async function evidence(name, bytes) {
    if (!process.env.PORTABLE_EVIDENCE_DIR) return;
    await mkdir(process.env.PORTABLE_EVIDENCE_DIR, { recursive: true });
    await writeFile(join(process.env.PORTABLE_EVIDENCE_DIR, name), bytes);
  }
  await open("/lab/en/");
  const exhibitLinks = await p
    .locator("main a")
    .evaluateAll((nodes) => nodes.map((n) => new URL(n.href).pathname));
  for (const lab of ["field", "routes", "prints", "jitter", "score", "clocks"])
    assert.ok(
      exhibitLinks.some((path) => path.startsWith("/" + lab + "/")),
      lab,
    );
  await open("/field/?x=14&y=38");
  await p.locator("#replay").click();
  await p.waitForFunction(
    () =>
      document.querySelector("#traveler")?.getAttribute("visibility") ===
      "visible",
  );
  await open("/routes/");
  await p.locator("[data-preset=tie]").click();
  await p.locator("#first").click();
  await p.locator("#next").click();
  assert.equal(await p.locator("#distances li.settled").count(), 1);
  await open("/prints/");
  await p.locator("#angle").press("ArrowRight");
  await p.locator("#gap").selectOption("3");
  await p.waitForFunction(() =>
    document.querySelector("#caption").textContent.includes("330° · 13"),
  );
  const plate = await download("svg-save");
  assert.match(plate.toString(), /<svg\b/);
  await open("/clocks/");
  await p.waitForFunction(() =>
    document.querySelector("#joint").textContent.includes("+10"),
  );
  await p.locator("#count").selectOption("1");
  assert.equal(
    await p.locator("#share").evaluate((n) => new URL(n.href).origin),
    publicSite,
  );
  await open("/score/en/?line=ridge&scale=major&bpm=96&note=10");
  await p.locator("#controls").waitFor();
  assert.match(await p.locator("#inspector").innerText(), /95\.87/);
  await p.locator("#play").click();
  await p.waitForFunction(
    () => parseFloat(document.querySelector("#clock").value) > 0.1,
  );
  await p.locator("#stop").click();
  assert.deepEqual(
    await download("save-midi"),
    await readFile(join(site, "score/assets/default.mid")),
  );
  const sound = await download("save-wav");
  assert.deepEqual(
    sound,
    await readFile(join(site, "score/assets/default.wav")),
  );
  await open("/atlas/");
  await p.locator("#controls").waitFor();
  assert.equal(await p.locator("#height").innerText(), "95.87 / 100");
  await p.locator("#listen").click();
  await p.waitForFunction(
    () => document.querySelector("audio").currentTime > 0.02,
  );
  const sample = JSON.parse(await download("json"));
  assert.deepEqual([sample.col, sample.row, sample.pitch], [35, 26, 84]);
  const svg = (await download("svg")).toString();
  assert.match(svg, /210mm/);
  assert.match(svg, /C6/);
  await open("/bench/");
  await p.locator("#all").click();
  await p.waitForFunction(
    () =>
      document.querySelector("#state-print").textContent === "通过" &&
      !document.querySelector("#all").disabled,
  );
  const report = JSON.parse(await download("download"));
  const expanded = edition === "1.2";
  assert.equal(report.completed, expanded ? 6 : 4);
  assert.equal(
    report.cases.reduce((a, c) => a + c.comparisons.length, 0),
    expanded ? 33 : 22,
  );
  assert.ok(report.cases.every((c) => c.status === "pass"));
  await evidence("bench.json", JSON.stringify(report, null, 2));
  for (const dir of ["", "en/"]) {
    await open("/code/" + dir + "#shifts");
    assert.ok(await p.locator("#shifts").evaluate((el) => el.open));
    assert.ok((await p.locator("#shifts pre").count()) > 0);
    await open("/download/studio/" + dir);
    assert.match(
      await p.locator('[data-local-edition="' + edition + '"]').innerText(),
      new RegExp(edition.replace(".", "\\.")),
    );
  }
  await open("/pocket/");
  await p.locator("#all").click();
  await p.waitForFunction(() => !document.querySelector("#save").disabled);
  await p.locator("#save").click();
  await p.waitForFunction(
    () => document.querySelector("#status").textContent.includes("8 篇"),
    undefined,
    { timeout: 60000 },
  );
  const stored = await p.evaluate(async () => {
    const r = await caches.match(
      new URL("/pocket/.saved-edition", location.origin),
      { cacheName: "ttkk-pocket-state-v1" },
    );
    return r.json();
  });
  assert.equal(stored.slugs.length, 8);
  assert.equal(stored.count, 35);
  await context.setOffline(true);
  try {
    await open("/pocket/en/figures/");
    await p
      .locator(".doc-pair img")
      .first()
      .evaluate((i) => i.decode());
    await open("/pocket/en/whistle/");
    await p.locator('[data-version="filtered"]').click();
    assert.equal(
      await p.locator("audio").evaluate(async (a) => {
        await a.play();
        a.pause();
        return a.duration;
      }),
      2,
    );
  } finally {
    await context.setOffline(false);
  }

  const scanner = await browser.newPage();
  try {
    await scanner.addScriptTag({
      path: process.env.JSQR_MODULE || require.resolve("jsqr"),
    });
    async function scan(png) {
      return scanner.evaluate(async (encoded) => {
        const image = new Image();
        image.src = "data:image/png;base64," + encoded;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0);
        return window.jsQR(
          ctx.getImageData(0, 0, canvas.width, canvas.height).data,
          canvas.width,
          canvas.height,
        )?.data;
      }, png.toString("base64"));
    }
    const route = "/show/en/?pick=slotmosaic%2Cscore%2Cfield&step=2",
      canonical = publicSite + route;
    await open(route);
    assert.equal(
      await p.locator("#demo").evaluate((a) => a.href),
      new URL("/score/en/", base).href,
    );
    const [actualDemo] = await Promise.all([
      context.waitForEvent("page"),
      p.locator("#demo").click(),
    ]);
    await actualDemo.waitForLoadState("domcontentloaded");
    assert.equal(actualDemo.url(), new URL("/score/en/", base).href);
    await actualDemo.locator("#controls").waitFor();
    await actualDemo.close();
    await p.locator("#viewer [data-takeaway]").click();
    const png = await download("save-qr");
    assert.equal(await scan(png), canonical);
    await evidence("presentation-qr.png", png);
    const handout = await download("save-book"),
      html = handout.toString("utf8");
    assert.doesNotMatch(
      html,
      /<script\b|src="(?:https?:|\/\/)|@import|<link\b|127\.0\.0\.1|localhost/i,
    );
    const reader = await browser.newPage({ javaScriptEnabled: false });
    await reader.setContent(html);
    assert.equal(await reader.locator(".folio-card").count(), 3);
    for (const link of await reader
      .locator(".folio-links a")
      .evaluateAll((as) => as.map((a) => a.href)))
      assert.ok(
        [publicSite, "https://github.com"].includes(new URL(link).origin),
        link,
      );
    await reader
      .locator("img")
      .evaluateAll((images) => Promise.all(images.map((i) => i.decode())));
    const svgSource = await reader
      .locator("svg.folio-qr")
      .first()
      .evaluate((el) => el.outerHTML);
    const exportedAddress = await scanner.evaluate(async (xml) => {
      const image = new Image();
      image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 490;
      const drawing = canvas.getContext("2d");
      drawing.imageSmoothingEnabled = false;
      drawing.drawImage(image, 0, 0, 490, 490);
      return window.jsQR(drawing.getImageData(0, 0, 490, 490).data, 490, 490)
        ?.data;
    }, svgSource);
    assert.equal(exportedAddress, canonical);
    await reader.close();
    await evidence("presentation.html", handout);
    await p.evaluate(() => {
      window.__printCalls = 0;
      window.print = () => window.__printCalls++;
    });
    await p.locator("#print-list").click();
    await p.waitForFunction(() => window.__printCalls === 1);
    await p.emulateMedia({ media: "print" });
    assert.equal(await p.locator("#show-paper .folio-sheet").count(), 1);
    const pdf = await p.pdf({ preferCSSPageSize: true, printBackground: true });
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
    await evidence("presentation.pdf", pdf);
    if (
      process.env.PORTABLE_PDFTOPPM_BIN &&
      process.env.PORTABLE_EVIDENCE_DIR
    ) {
      const folder = process.env.PORTABLE_EVIDENCE_DIR;
      execFileSync(
        process.env.PORTABLE_PDFTOPPM_BIN,
        [
          "-f",
          "1",
          "-l",
          "1",
          "-r",
          "168",
          "-png",
          join(folder, "presentation.pdf"),
          join(folder, "printed"),
        ],
        { windowsHide: true },
      );
      assert.equal(
        await scan(await readFile(join(folder, "printed-1.png"))),
        canonical,
      );
      await evidence(
        "decoded.txt",
        canonical +
          "\nVerified from downloaded PNG, standalone HTML SVG and rendered PDF page.\n",
      );
    }
    await p.emulateMedia({ media: "screen" });
    if (expanded) {
      const { checkCurrent } = await import("./smoke-1.2.mjs");
      await checkCurrent({ browser, context, page: p, base, site, open, download, scanner, scan });
    }
  } finally {
    await scanner.close();
  }
  console.log(
    "PASS expanded " + edition + ": six experiments, atlas SVG/JSON/audio, " + (expanded ? 33 : 22) + " worker comparisons, bilingual source guides, eight-note CacheStorage, public QR scan and standalone HTML/printed PDF.",
  );
}
