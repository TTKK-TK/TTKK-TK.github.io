# Build the field-note EPUBs

The Chinese and English books each use their eight original notes as chapter sources. The exporter visits the local website with Chromium, reads every real experiment state used for the static figures, and preserves the narrative and evidence links. The two listening copies are MP3s encoded from the original two-second WAV excerpts. The measurement descriptions still refer to the source WAV.

Use the repository's locked Playwright version, its installed Chromium, Python 3.9 or later, and FFmpeg with the MP3 encoder. From the repository root:

```sh
npm ci
npx playwright install chromium
node tools/note-book/build.mjs
python tools/note-book/check.py
```

The build writes `pocket/books/TTKK-TK-notes-zh.epub` and `pocket/books/TTKK-TK-notes-en.epub`. Set `BROWSER_BIN`, `PYTHON_BIN` or `FFMPEG_BIN` when using installed executables at custom paths. For a new destination use `BOOK_DIR`. Both editions share the actual build timestamp; `SOURCE_DATE_EPOCH` can fix that timestamp for repeat builds. The screenshots use the real browser and its available fonts.

The standard-library check verifies the container, spine, table of contents, eight chapter documents, 56 headings and paragraphs from each language's source notes, local media, image descriptions and audio controls. For an independent format check, pass each book to EPUBCheck. [W3C EPUB 3.3](https://www.w3.org/TR/epub-33/) · [Official EPUBCheck](https://www.w3.org/publishing/epubcheck/)
