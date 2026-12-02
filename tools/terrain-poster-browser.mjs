/** Check cold-load source selection on both homepages. An optional argument selects the deployed origin.
 * The 384 × 249 image is a Lanczos reduction of the original RGBA WebP, encoded
 * with Pillow quality 88, method 6 and the unchanged sRGB profile.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { serveSite } from "./serve.mjs";

const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const files = {
  small: ["terrain-poster-384.webp", 384, 249],
  original: ["terrain-poster.webp", 532, 345],
};
const bytes = new Map();
for (const [name] of Object.values(files)) {
  bytes.set(
    name,
    await readFile(new URL("../assets/personal/" + name, import.meta.url)),
  );
}
const matchPoster = (url) => bytes.has(new URL(url).pathname.split("/").pop());
let server, browser;
try {
  if (!process.argv[2]) {
    server = createServer(serveSite);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  }
  const base = process.argv[2] || "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({
    executablePath: process.env.BROWSER_BIN || undefined,
  });
  for (const route of ["/", "/en/"]) {
    for (const [width, dpr, scripts, expected] of [
      [320, 1, true, "small"],
      [320, 2, true, "original"],
      [390, 1, true, "small"],
      [390, 2, true, "original"],
      [1440, 1, true, "original"],
      [1440, 2, true, "original"],
      [390, 1, false, "small"],
      [1440, 1, false, "original"],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        deviceScaleFactor: dpr,
        javaScriptEnabled: scripts,
        serviceWorkers: "block",
        reducedMotion: "reduce",
      });
      try {
        const page = await context.newPage(),
          requests = [],
          responses = [];
        page.on("request", (request) => {
          if (matchPoster(request.url())) requests.push(request.url());
        });
        page.on("response", (response) => {
          if (matchPoster(response.url())) responses.push(response);
        });
        await page.goto(new URL(route, base).href);
        const state = await page
          .locator(".terrain-fallback")
          .evaluate(async (img) => {
            await img.decode();
            return {
              source: img.currentSrc,
              slot: Number(img.getBoundingClientRect().width.toFixed(2)),
              density: devicePixelRatio,
              bodyBytes: performance.getEntriesByName(
                img.currentSrc,
                "resource",
              )[0]?.encodedBodySize,
              shown: img.checkVisibility({
                opacityProperty: true,
                visibilityProperty: true,
              }),
            };
          });
        const [name, pixelWidth, pixelHeight] = files[expected];
        assert.equal(state.density, dpr);
        assert.equal(
          new URL(state.source).pathname,
          "/assets/personal/" + name,
        );
        assert.deepEqual(
          requests,
          [state.source],
          "Each cold navigation should fetch just one mountain poster",
        );
        assert.equal(responses.length, 1);
        assert.equal(responses[0].status(), 200);
        const body = await responses[0].body();
        assert.ok(
          body.equals(bytes.get(name)),
          "The served image must be the checked-in variant",
        );
        assert.equal(state.bodyBytes, body.length);
        if (!scripts)
          assert.ok(
            state.shown,
            "The static mountain must remain visible without page scripts",
          );
        const size = await page.evaluate(
          async (values) => {
            const bitmap = await createImageBitmap(
              new Blob([new Uint8Array(values)], { type: "image/webp" }),
            );
            const dimensions = [bitmap.width, bitmap.height];
            bitmap.close();
            return dimensions;
          },
          [...body],
        );
        assert.deepEqual(size, [pixelWidth, pixelHeight]);
        console.log(
          JSON.stringify({
            route,
            width,
            dpr,
            scripts,
            slot: state.slot,
            name,
            bytes: body.length,
            dimensions: size,
          }),
        );
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
}
