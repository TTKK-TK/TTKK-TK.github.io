# Keyboard and layout checks

The browser check opens 17 portfolio pages at 1280 × 800, 320 × 780 and 740 × 360 CSS pixels. It covers both homepages, the project directory, search, résumé, logbook, four video guides, the field and routing labs, the pocket reader, an illustrated note and the custom 404 page.

The script runs axe-core's WCAG A and AA rules through 2.2, checks horizontal page overflow and requests reduced motion. In narrow and short landscape windows it uses Tab, Enter, Escape and Ctrl+K to open the mobile menu, move focus to a homepage section, search and clear a query, reach the portfolio PDF and logbook links, replay a video chapter, operate the labs and recover from a missing URL. Each keyboard target must show focus. At least one visible line fragment of a wrapped link must receive the pointer hit. The field's static route remains visible with reduced motion.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx playwright install chromium
node tools/accessibility-browser.mjs
```

Set `PLAYWRIGHT_MODULE`, `BROWSER_BIN` and `AXE_FILE` to use existing local installations. For an actual browser zoom check, set `ACCESSIBILITY_ZOOM=1` and point `BROWSER_BIN` to a full Chromium build that permits unpacked extensions, such as Chrome for Testing. A temporary extension and a fresh profile use the browser's tab zoom control; the test verifies a factor of 2 and the change in CSS viewport width. It repeats the route and keyboard checks at that setting. The accessibility tree and these browser exercises cover specific interactions. Screen-reader usability still benefits from testing with people and their chosen assistive technologies.

## Visit every sitemap page

The sitemap check opens every listed page at 320 × 720 and 844 × 360, with JavaScript on and off. It decodes the actual illustrations, SVGs and video posters that the browser found. It also checks page width and header/footer link hit targets. Project tables and code blocks can scroll inside their own containers.

The standard browser run also checks the Chinese and English directory and search filters with Windows-style forced colors at a 320-pixel viewport. A selected category has a double underline, so readers can distinguish it when the system overrides background colors. Keyboard focus retains a separate outer outline.

```sh
node tools/sitemap-browser.mjs https://ttkk-tk.github.io --report public-site.json
node tools/sitemap-browser.mjs https://ttkk-tk.github.io --route /en/ --route /en/work/ --text-scale 2
```

For the [recorded December 3 site revision](https://github.com/TTKK-TK/TTKK-TK.github.io/commit/bf222d1010b30ce7e6d4227eae6dbd6ac176b8c3), the Windows Chromium run covered 64 pages in 256 visits. It completed 972 image decodes and 776 header/footer hit checks. A second run checked eight selected pages with text enlarged to 200%, across both viewport dimensions and script settings. These are browser-emulated viewport measurements.
