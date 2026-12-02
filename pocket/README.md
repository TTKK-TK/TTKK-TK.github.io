# Pocket reader

[中文阅读册](https://ttkk-tk.github.io/pocket/) · [English reader](https://ttkk-tk.github.io/pocket/en/)

Choose any of the eight field notes, then select **Save selected notes**. The displayed total is the exact sum of the files for both languages. **Select starter three**, **Select all eight** and **Uncheck all** change the checkboxes. The device copy changes when the save finishes. You can bookmark either contents page and reopen it in the same browser profile.

The contents mark each article **Saved on device** or **Online only**. An unsaved entry is disabled while the browser reports it is offline. A direct link to an unavailable article instead provides a route back to the saved contents. Bookmarks and reading preferences use the same local settings as the online notes; removing the offline files preserves these preferences.

## What is saved

The [resource graph](plan.js) associates each article with both language pages and its exact dependencies. Every chosen set shares one font, stylesheet, reader code and contents. The two whistle excerpts are present only when the sound note is selected. The two original Word PNGs belong to the figure note, and the four-frame film strip belongs to the editing note.

| Selection in this edition | Distinct verified files | Response-body bytes |
| --- | ---: | ---: |
| Git recovery only | 12 | 120,307 |
| Original three notes | 22 | 629,988 |
| All eight notes | 35 | 754,719 |

## E-book editions

The [Chinese EPUB](https://ttkk-tk.github.io/pocket/books/TTKK-TK-notes-zh.epub) and [English EPUB](https://ttkk-tk.github.io/pocket/books/TTKK-TK-notes-en.epub) each contain all eight field notes. They include the original prose, reflowable tables, labelled comparison states, illustrations and two embedded listening excerpts. The EPUBs are separate downloads and are not counted in the browser-storage totals above. See the [book build and validation notes](../tools/note-book/README.md).

The totals exclude browser storage indexes, the update manifest and service-worker overhead. The interface computes counts from the current manifest. Online originals, full tool demos and source links still require a connection. Without JavaScript, all eight static articles can be read online in both languages.

## Updates and previous editions

A save checks the length and SHA-256 of every file before publishing the new cache pointer. Unchanged files may be copied from the previous cache after verification; a damaged copy is downloaded again. When a download, checksum or storage write fails, the active pointer still names the previous complete collection. Extra files disappear only after the replacement is ready. A saved selection may also be reduced without a connection, using its verified local manifest and files.

This worker keeps the historical storage namespace and understands saved, three-note editions with 20 or 21 files. An older browser can continue reading the old copy offline. Once online, reopening the contents after the new worker activates exposes the new selection controls. A valid replacement uses a new staging cache; installing the new worker alone does not remove the old files.

Registration covers only `/pocket/`. Other pages and applications have independent lifecycles. Other open reader tabs receive successful save/removal notifications. A tab with unsaved checkbox edits keeps those edits. Browser-managed eviction and clearing website data can still remove offline files.

## Rebuild and verify

```sh
node pocket/build.mjs
node pocket/build.mjs --check
node --test pocket/tests/plan.test.mjs
node pocket/tests/browser.mjs
```

The generator reads each original note under `notes/`. The [offline manifest](edition.json) covers all admitted resources, and each device installs only a selected subset. The planner tests inspect all 255 nonempty selections. The Chromium test starts the real preview server and runs a same-origin test proxy, with intentionally interrupted or damaged updates and a browser storage quota. It saves one, three and eight notes, verifies cache membership, closes and reopens tabs offline, tests both languages and real media ranges, trims a collection without a connection, and migrates two [actual historical editions](tests/fixtures/README.md). Existing Playwright and Chromium installs can be selected with `PLAYWRIGHT_MODULE` and `BROWSER_BIN`.
