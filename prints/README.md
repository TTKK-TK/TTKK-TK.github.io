# Contour Press

[中文](https://ttkk-tk.github.io/prints/) · [English](https://ttkk-tk.github.io/prints/en/)

The edition reuses the homepage's closed elevation rings directly from `terrainRelief()`. Azimuth changes the orthographic view in 15° increments. Intervals retain every original contour, every second contour, or every third contour (39, 20, or 13 bands). The upper surface of each retained slab meets the next retained elevation. The inks pair Moss, Indigo, and Clay with their own paper. For example, `/prints/en/?a=330&gap=3&ink=indigo` recreates a 13-band Indigo impression.

## Artwork and printing

SVG files specify A4 at 210 × 297 mm. Faces, walls, hatching, and typography are vector geometry. No raster image, installed font, or external resource is required to display a downloaded artwork. The type uses outlined Bricolage Grotesque, with its SIL Open Font License inside every SVG. Shapes can be edited in a vector editor; lettering consists of glyph outlines.

PNG exports rasterize that same SVG at 2480 × 3508 pixels, use the selected paper as an opaque background, and store 11,811 pixels per metre on both axes, equivalent to 300 dpi. At print time choose A4 and actual size. RGB values depend on the selected ink palette; physical ink and paper depend on the printer. Different browser engines may antialias and compress the PNG differently.

The default 315°, 20-band Moss proof is served as `proof.svg` even when scripting is disabled. Its SHA-256 is `a4d14cda1391b190138688927eb15e3ba45d6abf2cec413520c922720260ed9e`.

## Reproduce the proof and tests

From the repository root:

```sh
node --input-type=module -e "import {writeFileSync} from 'node:fs'; import {renderPlate} from './prints/plate.mjs'; writeFileSync('prints/proof.svg',renderPlate());"
node --test prints/plate.test.mjs
node prints/browser-smoke.mjs
```

The Node suite independently interpolates the original triangular heightfield, compares the retained contours and canonical SVG, checks condition round-trips and PNG chunk integrity. The browser suite downloads both formats, verifies the SVG bytes and PNG dimensions and density, decodes the real image, compares its colors to the artwork preview and repeats the PNG export. It also tests a 320 px layout, keyboard controls, the bilingual sharing URL, and the static proof.

With Playwright installed, the browser suite starts its own local server. Set `PRINTS_ENGINE` to `chromium`, `firefox`, or `webkit`, and optionally set `PLAYWRIGHT_MODULE`, `BROWSER_BIN`, `PRINTS_AXE_FILE`, or `PRINTS_SCREENSHOTS`. To regenerate the outlined alphabet from the bundled WOFF2, run `python prints/build-lettering.py` with fontTools and Brotli installed.
