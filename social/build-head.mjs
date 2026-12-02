import { readFile, writeFile } from "node:fs/promises";
import { renderSocialHead } from "./meta.mjs";
const catalog = JSON.parse(
  await readFile(new URL("./catalog.json", import.meta.url)),
);
const check = process.argv.includes("--check");
for (const [slug, record] of Object.entries(catalog))
  for (const lang of ["zh", "en"]) {
    const path = "/notes/" + (lang === "en" ? "en/" : "") + slug + "/";
    const target = new URL(".." + path + "index.html", import.meta.url);
    const html = await readFile(target, "utf8"),
      data = record[lang];
    const markup = renderSocialHead({
      lang,
      path,
      image: "/social/cards/" + slug + "-" + lang + ".jpg",
      title: data.title,
      description: data.description,
      alt: data.alt,
    });
    const block =
      "<!-- field-note share preview -->\n" +
      markup +
      "\n<!-- end field-note share preview -->\n";
    const close = html.indexOf("</head>");
    if (close < 0) throw Error("No static head in " + path);
    const head = html
      .slice(0, close)
      .replace(
        /<!-- field-note share preview -->[\s\S]*?<!-- end field-note share preview -->\n/g,
        "",
      );
    if (/<(?:meta)\s+(?:property=["']og:|name=["']twitter:)/i.test(head))
      throw Error("An existing preview needs reconciliation in " + path);
    const next = head + block + html.slice(close);
    if (check) {
      if (next !== html) throw Error("Regenerate social head: " + path);
    } else if (next !== html) await writeFile(target, next);
  }
console.log("Verified 16 localised static share heads.");
