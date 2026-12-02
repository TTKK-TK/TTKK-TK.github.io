import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const notes = JSON.parse(
  await readFile(new URL("./renders.json", import.meta.url)),
).files;
const sections = JSON.parse(
  await readFile(new URL("./section-renders.json", import.meta.url)),
).files;
const records = [...notes, ...sections];
const custom = process.argv[2];
const app = custom
  ? null
  : spawn(
      process.execPath,
      [fileURLToPath(new URL("../tools/serve.mjs", import.meta.url))],
      {
        env: { ...process.env, PORT: "0" },
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
try {
  const base =
    custom ||
    String(
      (
        await once(app.stdout, "data", { signal: AbortSignal.timeout(10000) })
      )[0],
    ).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  for (const rec of records) {
    const slug = rec.file.slice(0, -7),
      path =
        rec.path || "/notes/" + (rec.locale === "en" ? "en/" : "") + slug + "/";
    const response = await fetch(new URL(path, base));
    assert.equal(response.status, 200, path);
    const html = await response.text();
    const announced = html.match(
      /<meta property="og:image" content="([^"]+)"/,
    )?.[1];
    const url = new URL(announced);
    assert.equal(
      url.href,
      "https://ttkk-tk.github.io/social/cards/" + rec.file,
    );
    const raw = await fetch(new URL(url.pathname, base));
    assert.equal(raw.status, 200, url.pathname);
    assert.match(raw.headers.get("content-type"), /^image\/jpeg/i);
    assert.equal(
      createHash("sha256")
        .update(Buffer.from(await raw.arrayBuffer()))
        .digest("hex"),
      rec.sha256,
    );
  }
  console.log(
    "Verified " +
      records.length +
      " static HTML pages and their first-party JPEG responses.",
  );
} finally {
  if (app && app.exitCode === null) {
    const exit = once(app, "exit");
    app.kill();
    await exit;
  }
}
