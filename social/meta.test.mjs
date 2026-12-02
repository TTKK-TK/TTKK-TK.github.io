import test from "node:test";
import assert from "node:assert/strict";
import { renderSocialHead } from "./meta.mjs";
const values = {
  lang: "en",
  title: "A & B",
  description: 'Page "description".',
  path: "/notes/room/",
  image: "/social/cards/room-en.jpg",
  alt: "A before-and-after chart.",
};
test("returns crawler-readable, escaped and absolute same-site tags", () => {
  const result = renderSocialHead(values);
  assert.match(result, /property="og:title" content="A &amp; B"/);
  assert.match(
    result,
    /name="twitter:description" content="Page &quot;description&quot;\."/,
  );
  assert.match(
    result,
    /content="https:\/\/ttkk-tk\.github\.io\/social\/cards\/room-en\.jpg"/,
  );
  assert.match(result, /content="summary_large_image"/);
});
test("supports website previews and validates language, addresses and dimensions", () => {
  assert.match(
    renderSocialHead({ ...values, type: "website", lang: "zh" }),
    /property="og:locale" content="zh_CN"/,
  );
  for (const change of [
    { path: "https://example.net/" },
    { lang: "invalid" },
    { alt: "" },
    { width: 0 },
    { image: "/x.jpg#fragment" },
  ]) {
    assert.throws(() => renderSocialHead({ ...values, ...change }));
  }
});
