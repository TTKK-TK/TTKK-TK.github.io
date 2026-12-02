# Keyboard and layout checks

The browser check opens 17 portfolio pages at 1280 × 800, 320 × 780 and 740 × 360 CSS pixels. It covers both homepages, the project directory, search, résumé, logbook, four video guides, the field and routing labs, the pocket reader, an illustrated note and the custom 404 page.

The script runs axe-core's WCAG A and AA rules through 2.2, checks horizontal page overflow and requests reduced motion. In narrow and short landscape windows it uses Tab, Enter, Escape and Ctrl+K to open the mobile menu, move focus to a homepage section, search and clear a query, reach the résumé PDF and logbook links, replay a video chapter, operate both labs and recover from a missing URL. Each keyboard target must show keyboard focus and its visible center must be unobscured. The field's static route remains visible while motion reduction disables animated replay.

```sh
npm install --no-save --package-lock=false playwright@1.62.1 axe-core@4.14.1
npx playwright install chromium
node tools/accessibility-browser.mjs
```

Set `PLAYWRIGHT_MODULE`, `BROWSER_BIN` and `AXE_FILE` to use existing local installations. For an actual browser zoom check, set `ACCESSIBILITY_ZOOM=1` and point `BROWSER_BIN` to a full Chromium build that permits unpacked extensions, such as Chrome for Testing. A temporary extension and a fresh profile use the browser's tab zoom control; the test verifies a factor of 2 and the change in CSS viewport width. It repeats the route and keyboard checks at that setting. The accessibility tree and these browser exercises cover specific interactions. Screen-reader usability still benefits from testing with people and their chosen assistive technologies.
