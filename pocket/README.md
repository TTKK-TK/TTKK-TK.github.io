# Pocket reader

[中文阅读册](https://ttkk-tk.github.io/pocket/) · [English reader](https://ttkk-tk.github.io/pocket/en/)

Choose **Save on this device** in an HTTPS browser or on localhost. Once the page reports that the pack is saved, bookmark either address. Reopen it in the same browser profile to read, change language, replay the elevation and timetable examples, and listen to the two whistle excerpts offline.

The displayed byte count is the sum of the verified response bodies. Browser-managed indexes and worker storage add some overhead. **Check for updates** compares the published manifest, then checks each length and SHA-256 before replacing the active edition. A failed download, mismatched checksum or storage error leaves the previous complete copy available. **Remove saved copy** removes this reader's managed caches. Browser settings can also clear or evict site data. Links to sources, full applications and online originals require a connection.

## Rebuild from the source notes

Run these commands from the repository root:

```sh
node pocket/build.mjs
node pocket/build.mjs --check
```

The generator takes the main content of the eight primary pages in `notes/`, adjusts reader links and copies the small set of local assets used by the three articles. Both languages use the same font, figures, audio and example data. Git can share identical blobs between the online and offline paths. Changes to the original articles or the reader require an updated checked-in `pocket/edition.json`.

## Test in a real browser

```sh
node pocket/tests/browser.mjs
```

This test uses Playwright and Chromium through the same `PLAYWRIGHT_MODULE` and optional `BROWSER_BIN` settings as the main portfolio. It starts the local site on a temporary port. A test proxy supplies one damaged update and one valid update. The test saves, closes the tab, disconnects Chromium, opens a fresh tab and reads both languages. It verifies image decoding, audio playback, partial audio responses, all three interactive examples and cache removal. An isolated browser is limited to 32 KiB to exercise storage failure.

The worker is installed only after an explicit save. Its registration scope is `/pocket/`, and it serves only the 20 named reading resources in that directory. The rest of the site and its independent GitHub Pages applications have separate navigation. The reader uses no account, third-party host or analytics.
