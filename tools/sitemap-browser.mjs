/**
 * Visit every public sitemap entry in Chromium, including script-free variants.
 * Usage: node tools/sitemap-browser.mjs [http(s)://site] [--report path.json] [--screens directory]
 * Optional: --route /example/ (repeatable) and --text-scale 2 for focused reflow checks.
 * The default starts the repository's local server. The report lists what decoded,
 * page and scroll-region widths, navigation/footer hit tests and any failures.
 * BROWSER_BIN and PLAYWRIGHT_MODULE may select a local installation.
 */
import { createServer } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { serveSite } from "./serve.mjs";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    report: { type: "string" },
    screens: { type: "string" },
    route: { type: "string", multiple: true },
    "text-scale": { type: "string", default: "1" },
  },
});
if (positionals.length > 1) throw Error("Provide at most one base URL.");
const textScale = Number(values["text-scale"]);
if (!Number.isFinite(textScale) || textScale < 1 || textScale > 2)
  throw Error("Text scale must be between 1 and 2.");
let server;
if (!positionals.length) {
  server = createServer(serveSite);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
}
const base = new URL(
  positionals[0] || "http://127.0.0.1:" + server.address().port,
);
if (
  !["https:", "http:"].includes(base.protocol) ||
  base.username ||
  base.password ||
  base.pathname !== "/" ||
  base.hash ||
  base.search
)
  throw Error("A site origin is required.");
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const views = [
  { id: "phone", width: 320, height: 720 },
  { id: "landscape", width: 844, height: 360 },
];
const evidence = {
  startedAt: new Date().toISOString(),
  base: base.origin,
  textScale,
  pages: [],
  visits: [],
};

function enlargeText(scale) {
  const elements = [...document.body.querySelectorAll("*")].filter(
    (el) =>
      el instanceof HTMLElement &&
      !el.matches("script,style,noscript,option") &&
      (el.matches("input,button,select,textarea,summary") ||
        [...el.childNodes].some(
          (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim(),
        )),
  );
  const sizes = elements.map((el) => parseFloat(getComputedStyle(el).fontSize));
  elements.forEach((el, i) =>
    el.style.setProperty("font-size", sizes[i] * scale + "px", "important"),
  );
}

// This probe also runs through Playwright's isolated evaluation in JavaScript-disabled
// contexts. It reads the DOM and uses the native image decoder without enabling page scripts.
async function pageAssets() {
  const results = [],
    problems = [],
    sources = new Map();
  function remember(address, kind) {
    if (!address || address === "none") return;
    let u;
    try {
      u = new URL(address, document.baseURI);
    } catch {
      return;
    }
    if (
      u.origin === location.origin &&
      u.pathname === location.pathname &&
      u.hash
    ) {
      if (!document.getElementById(decodeURIComponent(u.hash.slice(1))))
        problems.push({
          kind,
          source: u.hash,
          error: "Missing local SVG target",
        });
      return;
    }
    if (!["http:", "https:", "data:", "blob:"].includes(u.protocol)) return;
    if (!sources.has(u.href)) sources.set(u.href, new Set());
    sources.get(u.href).add(kind);
  }
  function cssURLs(string, kind) {
    for (const match of string.matchAll(
      /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi,
    ))
      remember(match[1] ?? match[2] ?? match[3], kind);
  }
  function sourceName(s) {
    if (s.startsWith("data:"))
      return s.split(",")[0] + " (" + s.length + " chars)";
    if (s.startsWith("blob:")) return "generated blob";
    const u = new URL(s, document.baseURI);
    return u.origin === location.origin
      ? u.pathname + u.hash
      : u.origin + u.pathname;
  }
  async function decode(image, kind, label) {
    let timeout;
    try {
      await Promise.race([
        image.decode(),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(Error("Decoder timed out")), 10000);
        }),
      ]);
      if (!image.naturalWidth || !image.naturalHeight)
        throw Error("Empty decoded image");
      results.push({
        kind,
        source: label,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    } catch (err) {
      problems.push({
        kind,
        source: label,
        error: err.name + " · " + err.message,
      });
    } finally {
      clearTimeout(timeout);
    }
  }
  const natural = [];
  for (const im of document.images) {
    const src = im.currentSrc || im.getAttribute("src");
    if (!src) continue;
    // Lazy images outside the initial viewport are deliberately requested.
    if (im.loading === "lazy") im.loading = "eager";
    natural.push(decode(im, "img", sourceName(src)));
  }
  for (const el of document.querySelectorAll("video[poster]"))
    remember(el.poster, "video poster");
  for (const el of document.querySelectorAll(
    'object[type="image/svg+xml"],embed[type="image/svg+xml"]',
  ))
    remember(el.data || el.src, "embedded SVG");
  for (const el of document.querySelectorAll('link[rel~="icon"]')) {
    const m = el.href.match(/\.svg(?:[?#]|$)|^data:image\/svg/i);
    if (m) remember(el.href, "SVG icon");
  }
  const props = [
    "backgroundImage",
    "maskImage",
    "borderImageSource",
    "listStyleImage",
    "content",
  ];
  for (const el of document.querySelectorAll("body,body *")) {
    if (!(el instanceof HTMLElement) || !el.getClientRects().length) continue;
    const styles = [getComputedStyle(el)];
    for (const pseudo of ["::before", "::after"]) {
      const style = getComputedStyle(el, pseudo);
      if (style.content !== "none" && style.content !== "normal")
        styles.push(style);
    }
    for (const style of styles)
      for (const prop of props) {
        const val = style[prop];
        if (val?.includes("url(")) cssURLs(val, "CSS image");
      }
  }
  for (const el of document.querySelectorAll("svg image,svg use")) {
    const href =
      el.getAttribute("href") ||
      el.getAttributeNS("http://www.w3.org/1999/xlink", "href");
    remember(href, "SVG reference");
  }
  for (const el of document.querySelectorAll(
    'svg [fill*="url("],svg [stroke*="url("],svg [filter*="url("],svg [clip-path*="url("],svg [mask*="url("],svg [marker-start*="url("],svg [marker-mid*="url("],svg [marker-end*="url("]',
  )) {
    for (const attr of el.attributes)
      if (attr.value.includes("url("))
        cssURLs(attr.value, "SVG paint reference");
  }
  const inline = [...document.querySelectorAll("svg")].filter(
    (svg) => !svg.ownerSVGElement,
  );
  const serializer = new XMLSerializer();
  for (const [i, svg] of inline.entries()) {
    // Standalone image SVGs disable external children. Their references are
    // checked separately above; serialization catches broken root artwork.
    const serialized = serializer.serializeToString(svg);
    const blob = URL.createObjectURL(
      new Blob([serialized], { type: "image/svg+xml" }),
    );
    const image = new Image();
    image.src = blob;
    natural.push(
      decode(image, "inline SVG", svg.id || "inline " + (i + 1)).finally(() =>
        URL.revokeObjectURL(blob),
      ),
    );
  }
  for (const [src, kinds] of sources) {
    const image = new Image();
    image.src = src;
    natural.push(decode(image, [...kinds].join(", "), sourceName(src)));
  }
  await Promise.all(natural);
  return { results, problems };
}

function layoutProbe() {
  const visible = (el) =>
    el.checkVisibility({ visibilityProperty: true }) &&
    el.getBoundingClientRect().width > 0 &&
    el.getBoundingClientRect().height > 0;
  const width = document.documentElement.clientWidth;
  const widthOfPage = document.documentElement.scrollWidth;
  const outer = [];
  const localScroll = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (!(el instanceof HTMLElement) || !visible(el)) continue;
    if (
      el.clientWidth > 10 &&
      el.scrollWidth > el.clientWidth + 3 &&
      ["auto", "scroll"].includes(getComputedStyle(el).overflowX)
    ) {
      localScroll.push({
        tag: el.localName,
        id: el.id,
        extra: el.scrollWidth - el.clientWidth,
      });
    }
    if (widthOfPage <= width + 1 || outer.length >= 8) continue;
    const bounds = el.getBoundingClientRect();
    if (bounds.right > width + 1 && bounds.left >= -1 && el.clientWidth > 0)
      outer.push({
        tag: el.localName,
        id: el.id,
        className: el.className,
        edge: Math.ceil(bounds.right),
      });
  }
  const targets = [];
  const selectors = "a[href],button:not([disabled]),summary";
  const zones = [
    [
      "navigation",
      document.querySelector("header") || document.querySelector("main nav"),
    ],
    ["footer", [...document.querySelectorAll("footer")].at(-1)],
  ];
  for (const [kind, zone] of zones) {
    if (!zone) continue;
    const controls = [...zone.querySelectorAll(selectors)].filter(
      (e) => visible(e) && e.tabIndex >= 0,
    );
    const sample = [...new Set([controls[0], controls.at(-1)].filter(Boolean))];
    for (const el of sample) {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      // A wrapped inline link has multiple line boxes. The middle of the
      // rectangle enclosing all of them can be empty space between two words.
      const hits = [...el.getClientRects()]
        .filter((r) => r.width > 0 && r.height > 0)
        .map((r) => {
          const x = Math.max(0, Math.min(innerWidth - 1, r.x + r.width / 2)),
            y = Math.max(0, Math.min(innerHeight - 1, r.y + r.height / 2));
          return document.elementFromPoint(x, y);
        });
      targets.push({
        kind,
        label: (
          el.textContent.trim() ||
          el.getAttribute("aria-label") ||
          el.title
        ).slice(0, 80),
        reachable: hits.some((hit) => hit && el.contains(hit)),
        hit: hits.map((hit) => hit?.tagName || null),
      });
    }
  }
  return { width, pageWidth: widthOfPage, outer, localScroll, targets };
}

let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.BROWSER_BIN || undefined,
  });
  const discovery = await browser.newPage();
  const response = await discovery.request.get(
    new URL("/sitemap.xml", base).href,
  );
  if (!response.ok())
    throw Error("Could not read sitemap: " + response.status());
  const inventory = await discovery.evaluate(
    (xml) => {
      const tree = new DOMParser().parseFromString(xml, "application/xml");
      if (tree.querySelector("parsererror")) throw Error("Malformed sitemap");
      return [...tree.getElementsByTagNameNS("*", "loc")].map(
        (n) => new URL(n.textContent).pathname,
      );
    },
    await response.text(),
  );
  await discovery.close();
  if (!inventory.length || new Set(inventory).size !== inventory.length)
    throw Error("Empty or repeated sitemap routes");
  const routes = values.route?.length ? [...new Set(values.route)] : inventory;
  if (routes.some((r) => !inventory.includes(r)))
    throw Error("Every requested route must appear in the sitemap.");
  evidence.pages = routes;
  if (values.screens) await mkdir(values.screens, { recursive: true });
  // Four isolated browser contexts share no state between viewport/script modes.
  await Promise.all(
    views.flatMap((view) =>
      [true, false].map(async (scripts) => {
        const ctx = await browser.newContext({
          javaScriptEnabled: scripts,
          viewport: { width: view.width, height: view.height },
          reducedMotion: "reduce",
          serviceWorkers: "block",
        });
        for (const route of routes) {
          const page = await ctx.newPage();
          const visit = {
            route,
            view: view.id,
            scripts,
            status: null,
            issues: [],
          };
          try {
            page.on("pageerror", (err) =>
              visit.issues.push("Page script: " + err.message),
            );
            const resp = await page.goto(new URL(route, base).href, {
              waitUntil: "load",
              timeout: 30000,
            });
            visit.status = resp?.status();
            if (visit.status !== 200) visit.issues.push("HTTP " + visit.status);
            await page.evaluate(() => document.fonts.ready);
            if (textScale !== 1) await page.evaluate(enlargeText, textScale);
            const assets = await page.evaluate(pageAssets);
            visit.assets = assets.results;
            visit.issues.push(
              ...assets.problems.map(
                (p) => p.kind + " " + p.source + " : " + p.error,
              ),
            );
            visit.layout = await page.evaluate(layoutProbe);
            if (route === "/en/work/" || route === "/work/") {
              const table = page.locator(".evidence-table");
              if (
                (await table.count()) &&
                (await table.evaluate(
                  (el) => el.scrollWidth > el.clientWidth + 3,
                ))
              ) {
                await table.focus();
                await table.press("ArrowRight");
                await page.waitForFunction(
                  () =>
                    document.querySelector(".evidence-table").scrollLeft > 0,
                  undefined,
                  { timeout: 3000 },
                );
                visit.layout.tableKeyboardScroll = await table.evaluate(
                  (el) => el.scrollLeft,
                );
              }
            }
            if (visit.layout.pageWidth > visit.layout.width + 1)
              visit.issues.push("Document horizontal overflow");
            for (const target of visit.layout.targets)
              if (!target.reachable)
                visit.issues.push(
                  "Obscured " + target.kind + " control: " + target.label,
                );
          } catch (e) {
            visit.issues.push(String(e.message));
          }
          if (visit.issues.length && values.screens) {
            await page
              .screenshot({
                path: join(
                  values.screens,
                  (route.split("/").filter(Boolean).join("-") || "home") +
                    "-" +
                    view.id +
                    "-" +
                    (scripts ? "js" : "plain") +
                    ".png",
                ),
              })
              .catch(() => {});
          }
          await page.close();
          evidence.visits.push(visit);
          if (visit.issues.length)
            console.warn(
              route,
              view.id,
              scripts ? "JS" : "no JS",
              visit.issues.slice(0, 3).join(" | "),
            );
          if (evidence.visits.length % 40 === 0)
            console.log(
              "Visited " + evidence.visits.length + " / " + routes.length * 4,
            );
        }
        await ctx.close();
      }),
    ),
  );
  evidence.visits.sort(
    (a, b) =>
      a.route.localeCompare(b.route) ||
      a.view.localeCompare(b.view) ||
      Number(a.scripts) - Number(b.scripts),
  );
  evidence.finishedAt = new Date().toISOString();
  const issues = evidence.visits.filter((v) => v.issues.length);
  console.log(
    routes.length +
      " pages; " +
      evidence.visits.length +
      " visits; " +
      issues.length +
      " visits need attention.",
  );
  if (issues.length) process.exitCode = 1;
} finally {
  if (values.report)
    await writeFile(values.report, JSON.stringify(evidence, null, 2) + "\n");
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
}
