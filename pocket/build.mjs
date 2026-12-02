import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import "./plan.js";
const plan = globalThis.PocketPlan,
  dir = fileURLToPath(new URL("./", import.meta.url)),
  site = dirname(dir.replace(/[\\/]$/, ""));
const check = process.argv.includes("--check"),
  files = [];
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function put(path, content) {
  const bytes = Buffer.from(content),
    target = join(dir, path);
  if (check) {
    if (!(await readFile(target)).equals(bytes))
      throw Error("Regenerate pocket/" + path);
  } else {
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);
  }
  return bytes;
}
async function add(path, content) {
  const b =
    content === undefined
      ? await readFile(join(dir, path))
      : await put(path, content);
  files.push({ path, bytes: b.length, sha256: hash(b) });
}
const repos = [
  "BasinSketch",
  "ToneWeft",
  "SlotMosaic",
  "FrameQuarry",
  "BranchGlass",
  "TraceTrellis",
  "FolioDelta",
  "QueueWeave",
];
for (const lang of ["zh", "en"]) {
  const en = lang === "en",
    t = (z, e) => (en ? e : z),
    prefix = en ? "en/" : "",
    locale = en ? "en" : "zh-CN";
  const title = t("随身阅读册", "Pocket reader");
  const pages = new Map();
  for (const slug of plan.slugs) {
    const text = await readFile(
      join(site, "notes", prefix, slug, "index.html"),
      "utf8",
    );
    const heading = text
      .match(/<h1(?:\s[^>]*)?>([\s\S]*?)<\/h1>/)?.[1]
      .replace(/<[^>]*>/g, "")
      .trim();
    let main = text.match(/<main\b[\s\S]*?<\/main>/)?.[0];
    if (!heading || !main) throw Error("Missing source article " + slug);
    main = main
      .replaceAll('"/notes/assets/', '"/pocket/assets/')
      .replace(
        /"(\/notes\/(?:en\/)?(?:[a-z-]+\/)?)"/g,
        (_, href) => '"' + href.replace("/notes/", "/pocket/") + '"',
      );
    pages.set(slug, { heading, main });
  }
  const cards = plan.slugs
    .map((slug, i) => {
      const name = pages.get(slug).heading;
      return (
        '<li class="book-row" data-entry="' +
        slug +
        '"><label class="pick-label" hidden><input type="checkbox" data-pick="' +
        slug +
        '" ' +
        (plan.starter.includes(slug) ? "checked" : "") +
        '><span class="pocket-sr">' +
        t("选择离线保存", "Select for offline saving") +
        " · " +
        name +
        '</span></label><a class="note-card" href="/pocket/' +
        prefix +
        slug +
        '/"><small>' +
        repos[i] +
        "</small><strong>" +
        name +
        '</strong><span class="availability">' +
        t("在线阅读", "Read online") +
        "</span></a></li>"
      );
    })
    .join("\n");
  const offlineInfo = t(
    "字节数是所选文件正文的总和。中英文一起保存，共用文件只算一次。浏览器另占少量管理空间。",
    "The size counts response bodies once across both languages. Browser storage indexes add a little overhead.",
  );
  const lead = t(
    "挑几篇带走。用同一浏览器重开这个网址，断网也可以读已保存的文章。",
    "Choose the notes to take with you. Reopen this address in the same browser to read the saved articles offline.",
  );
  const saveControls =
    '<section class="reader" id="selection" aria-label="' +
    t("离线保存", "Offline saving") +
    '"><p>' +
    offlineInfo +
    '</p><div class="pick-tools" hidden><button type="button" id="starter">' +
    t("选起步三篇", "Select starter three") +
    '</button><button type="button" id="all">' +
    t("全选八篇", "Select all eight") +
    '</button><button type="button" id="none">' +
    t("取消勾选", "Uncheck all") +
    '</button></div><div class="reader-controls"><button type="button" id="save" hidden>' +
    t("保存所选文章", "Save selected notes") +
    '</button><button type="button" id="clear" hidden>' +
    t("清除本机副本", "Remove saved copy") +
    '</button><output id="edition-size" aria-live="polite"></output></div><p role="status" id="status"></p><noscript><p>' +
    t(
      "以下八篇均可在线阅读。启用 JavaScript 后可以选择和保存离线副本。",
      "All eight articles below can be read online. Enable JavaScript to choose and save an offline copy.",
    ) +
    "</p></noscript></section>";
  for (const slug of ["", ...plan.slugs]) {
    const route = prefix + (slug ? slug + "/" : ""),
      other = (en ? "" : "en/") + (slug ? slug + "/" : ""),
      root = "/pocket/" + prefix;
    const heading = slug ? pages.get(slug).heading : title;
    const listIntro =
      '<div class="index-intro"><h1>' +
      title +
      "<em>.</em></h1><p>" +
      lead +
      "</p></div>";
    const main = slug
      ? pages.get(slug).main
      : '<main id="main" class="shell index pocket-index">' +
        listIntro +
        saveControls +
        '<section class="ebook-download" id="books"><h2>'+t('把八篇装进电子书','Read all eight as an e-book')+'</h2><p>'+
        t('每本收齐八篇，含前后对照、原图和两段试听。联网下载一次，之后可以用支持 EPUB 的阅读器断网打开。',
          'Each book includes all eight notes, their comparison states, illustrations and two audio excerpts. Download once while online and open it offline in an EPUB reader.')+
        '</p><div><a download href="/pocket/books/TTKK-TK-notes-'+lang+'.epub">'+t('下载中文 EPUB','Download English EPUB')+
        '</a><a download href="/pocket/books/TTKK-TK-notes-'+(en?'zh':'en')+'.epub">'+t('English EPUB','中文 EPUB')+'</a></div></section>'+
        '<section class="library"><h2>' +
        t("阅读目录", "Contents") +
        '</h2><ul class="book-list">' +
        cards +
        "</ul></section></main>";
    const manage =
      '<aside class="shell article-save"><p id="article-state" role="status"></p><a href="' +
      root +
      '#selection">' +
      t("管理本机阅读册", "Manage the on-device selection") +
      " ↗</a></aside>";
    const html =
      '<!doctype html>\n<html lang="' +
      locale +
      '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
      heading +
      ' · TTKK-TK</title><meta name="theme-color" content="#f8f9f4"><link rel="canonical" href="https://ttkk-tk.github.io/pocket/' +
      route +
      '"><link rel="alternate" hreflang="zh-CN" href="https://ttkk-tk.github.io/pocket/' +
      (slug ? slug + "/" : "") +
      '"><link rel="alternate" hreflang="en" href="https://ttkk-tk.github.io/pocket/en/' +
      (slug ? slug + "/" : "") +
      '"><link rel="icon" href="/pocket/assets/mark.svg"><link rel="stylesheet" href="/pocket/note.css"><link rel="stylesheet" href="/pocket/style.css?picker=2"></head>\n<body data-pocket="' +
      slug +
      '"><a class="skip" href="#main">' +
      t("跳到正文", "Skip to content") +
      '</a><header class="mast"><div class="shell"><a class="brand" href="' +
      root +
      '"><img src="/pocket/assets/mark.svg" width="30" height="30" alt="">' +
      title +
      '</a><nav aria-label="' +
      t("阅读导航", "Reader navigation") +
      '"><a href="/notes/' +
      route +
      '">' +
      t("在线原文", "Online original") +
      ' ↗</a><a class="lang" hreflang="' +
      (en ? "zh-CN" : "en") +
      '" href="/pocket/' +
      other +
      '">' +
      t("English", "中文") +
      "</a></nav></div></header>" +
      main +
      (slug ? manage : "") +
      '<footer class="base"><div class="shell"><a href="' +
      root +
      '">' +
      t("阅读目录", "Contents") +
      "</a><p>" +
      t(
        "演示、源码及在线原文需要联网。阅读设置与收藏保存在同一浏览器。",
        "Demos, source links and online originals need a connection. Reading preferences and bookmarks stay in this browser.",
      ) +
      '</p></div></footer><script type="module" src="/pocket/select.mjs"></script><script type="module" src="/pocket/reading.mjs"></script>' +
      (plan.starter.includes(slug)
        ? '<script type="module" src="/pocket/note.mjs"></script>'
        : "") +
      "</body></html>\n";
    await add(route + "index.html", html);
  }
}
for (const name of [
  "saddle.json",
  "whistle-original.wav",
  "whistle-filtered.wav",
  "whistle-original.webp",
  "whistle-filtered.webp",
  "horizons.webp",
  "figure-before.png",
  "figure-after.png",
])
  await add("assets/" + name, await readFile(join(site, "notes/assets", name)));
for (const [from, name] of [
  ["mark.svg", "mark.svg"],
  ["assets/personal/bricolage-latin.woff2", "bricolage-latin.woff2"],
  ["assets/personal/bricolage-LICENSE.txt", "bricolage-LICENSE.txt"],
])
  await add("assets/" + name, await readFile(join(site, from)));
await add(
  "note.css",
  (await readFile(join(site, "notes/note.css"), "utf8")).replaceAll(
    "/assets/personal/",
    "/pocket/assets/",
  ),
);
await add(
  "note.mjs",
  (await readFile(join(site, "notes/note.mjs"), "utf8")).replaceAll(
    "/notes/assets/",
    "/pocket/assets/",
  ),
);
await add("reading.mjs", await readFile(join(site, "notes/reading.mjs")));
for (const n of ["select.mjs", "plan.js", "style.css"]) await add(n);
files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
const edition = {
  format: 2,
  version: hash(JSON.stringify(files)),
  bytes: files.reduce((n, f) => n + f.bytes, 0),
  files,
};
await plan.validate(edition);
await put("edition.json", JSON.stringify(edition, null, 2) + "\n");
console.log(
  "Pocket reader:",
  files.length,
  "admitted files;",
  plan.select(edition, plan.starter).bytes,
  "starter bytes;",
  edition.bytes,
  "complete bytes",
);
