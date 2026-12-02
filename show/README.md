# Showcase takeaways

[展示清单](https://ttkk-tk.github.io/show/) · [Build a showcase](https://ttkk-tk.github.io/show/en/)

The editor and presenter use one selection array. “Take the list with you” reads its order, language and selected slide. An editor link starts at slide 1; a presenter link starts at the current slide. Copied links and QR codes always use the public portfolio origin. The running showcase and its language/navigation controls retain the origin from which they were opened.

QR generation uses the unmodified ES module from Kazuhiko Arase's MIT-licensed `qrcode-generator@2.0.4`. The npm tarball was checked against the registry SHA-512 integrity string. The module SHA-256 is `ea91d7118a5395289170da848b7c6758b996163bfbccf312591ab65a4911b7c0`. The license is included in [vendor/qrcode-LICENSE.txt](vendor/qrcode-LICENSE.txt). [Upstream revision](https://github.com/kazuhikoarase/qrcode-generator/tree/83b7e8fe3fddd3b0368dbafd6ce56995bd25e3c8)

The QR uses error correction level M and a four-module white quiet zone. The downloaded PNG uses integer-sized modules. A4 printing groups up to three short works per page. A personal project with a long title, description or label gets its own sheet. The optional vector QR normally prints at 34 mm and grows for denser addresses. A long address prints as a clickable short label carrying the full selection URL. The downloaded HTML embeds the chosen thumbnails, styling, text and links. It opens as a local file with scripting disabled.

## Recheck exports

The full export test requires Playwright Chromium, the independent `jsqr@1.4.0` decoder, and Poppler's `pdfinfo` and `pdftoppm` commands:

```sh
node tools/showcase-export-browser.mjs
```

It opens Chinese and English lists with 1, 3 and 6 works, scans the downloaded PNGs and the rasterized pages of the actual A4 PDFs, and checks the exact public origin, language, selection order and slide number. The test then opens each downloaded booklet with network access and scripting disabled, verifies every thumbnail and text entry, and checks printing with the QR turned off. Use `PLAYWRIGHT_MODULE`, `BROWSER_BIN`, `JSQR_MODULE`, `PDFINFO_BIN`, `PDFTOPPM_BIN` or `SHOWCASE_EXPORT_DIR` to supply existing local tools or a scratch output directory.

The same command also generates six temporary personal projects in memory with 100-character titles, 800-character descriptions, and long repository names. It checks the 320 px slides and offline booklets, reads the actual poster drawing positions and decodes the QR after halving the PNG. Each of the twelve printed pages (six per language) must contain its complete item and a decodable code. Test files and screenshots go in the scratch directory.
