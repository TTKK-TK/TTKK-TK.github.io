import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sections, socialHeadFor } from "./sections.mjs";
import { renderShowcase } from "../tools/showcase.mjs";

test("each published section and the local showcase editor use the same bilingual static previews", async () => {
  for (const { path } of Object.values(sections)) {
    for (const lang of ["zh", "en"]) {
      const route = path + (lang === "en" ? "en/" : "");
      const html = await readFile(
        new URL(".." + route + "index.html", import.meta.url),
        "utf8",
      );
      const markup = socialHeadFor(path, lang);
      assert.ok(html.slice(0, html.indexOf("</head>")).includes(markup), route);
      assert.ok(
        !html.slice(html.indexOf("</head>")).includes("/social/cards/"),
        route,
      );
      if (path === "/show/")
        assert.ok(renderShowcase(lang, []).includes(markup));
    }
  }
  assert.throws(() => socialHeadFor("/missing/", "zh"));
  assert.throws(() => socialHeadFor("/atlas/", "fr"));
});
