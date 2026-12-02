# Field-note share cards

Each of the eight notes has an English and a Chinese 1,200 × 630 JPEG. Every card includes the author's name, the site's domain, an observed result and a graphic made from the corresponding fixture. The sixteen files occupy 1,446,299 bytes. Social metadata is in the static document head, so a reader or crawler can resolve the image without executing JavaScript.

## Sources of the eight graphics

| Note | Source and check |
| --- | --- |
| BasinSketch | Draw all 77 cells from the published outlet arrays. Mark the 25 cells whose outlet changes when the eastern pass drops from 16 to 8 m. |
| ToneWeft | Compare the actual original and filtered spectra. Read the stereo PCM excerpts, project 4,800 left-channel samples onto 1,500 Hz and recover the 29.84 dB drop. |
| SlotMosaic | Parse the actual column and duration of each of the three class bars in the original and repaired HTML diagrams. Compare the two timetables. |
| FrameQuarry | Use the four actual film frames from the note. Subtract the raw frame indices from the 160 ms preview to obtain +2, −2 and +3 frames at 24 fps. |
| BranchGlass | Draw the four fixture commit IDs and their real branch pointers after checkout. Both lost commits are reachable through the rescue branch. |
| TraceTrellis | Plot the two recorded spans and their immediate children against the same 55 ms axis. The baseline parent contributes 0.538 ms of self time. |
| FolioDelta | Place the original 96 × 48 Word PNGs side by side. Read the orange-column pixels to verify 25 → 33 and check the hashes of the original files. |
| QueueWeave | Draw the actual A02 and A11 time intervals across their desk closures. The two wrap-up periods sum to 17 desk-minutes. Each row has a labelled local time window. |

The source digests, observed metrics, class-bar positions, renderer versions and the SHA-256 of every image are in [renders.json](renders.json). The local build fonts are renamed subsets of Noto Sans SC Bold 2.002 and the site's existing Bricolage Grotesque. The typefaces, their [OFL notice](fonts/LICENSE.txt) and [optional subset builder](fonts/subset.py) are build inputs. The published graphic routes only serve finished JPEGs.

## Build and verify

```sh
python social/render.py
node social/build-head.mjs
python social/test_preview.py
node --test social/meta.test.mjs
node social/check-served.mjs
```

The image renderer requires Pillow. Exact byte regeneration used Pillow 13.0.0, FreeType 2.14.3 and libjpeg-turbo 3.2.0. Run `python social/render.py --check` in a matching environment. The independent Python checks use the standard library and read JPEG frame dimensions directly.

`node social/build-head.mjs --check` verifies that the checked-in HTML already contains the expected tags. `node social/check-served.mjs` starts a loopback server, reads the sixteen pages as plain HTML, then checks the MIME and checksum of each advertised image. Pass an explicit base URL to verify a deployed site.

## Reuse the metadata function

```js
import {renderSocialHead} from './social/meta.mjs';

const html = renderSocialHead({
  lang: 'en',
  title: 'Three tools in 27 seconds',
  description: 'A recorded walk through three working tools.',
  path: '/tour/en/',
  image: '/tour/poster.jpg',
  alt: 'The original three-tool screen recording.',
  width: 1120,
  height: 720,
  type: 'website',
  mime: 'image/jpeg',
});
```

Insert the returned markup into the static head at build time. The function escapes supplied text, makes canonical site addresses absolute and emits Open Graph, locale and Twitter large-image fields.

## Site sections and the terrain performance study

The lab, terrain sample card, showcase, code walkthrough, one-page portfolio, reproduction bench and offline download page each have a Chinese and an English JPEG. Six page generators call `socialHeadFor(path, lang)` directly. The two hand-authored bench pages use `node social/build-head.mjs`. Ordinary page images and the Pocket cache use their own assets.

The lab and showcase use the original covers. Atlas uses its actual default SVG and coordinates. The brief reproduces the committed one-page PDF in each language. The code card reads the pinned JavaScript excerpt and highlights its equal-cost predecessor. The bench draws all 25 actual input elevations and checks the center against both algorithms. The download card shows the first eight hexadecimal digits of each archive digest and a color bar for each byte. Its three [v1.0.0 fingerprints](https://github.com/TTKK-TK/TTKK-TK.github.io/blob/fa2579ad72eed6c08ec01ab86d36fc5225445eb2/data/personal-release.json) are labelled on the image.

The terrain study adds a bilingual article card based on [the recorded benchmark](../tools/terrain-perf/sample-windows.json). Both horizontal bars use the same baseline of 244,608 triangle visits on a 57 × 57 grid at 39 levels. The shorter bar adds 6,272 index visits and 7,659 clip visits. The logged first-build and warmed-up timings are separate measurements in the article.

```sh
node social/render-sections.mjs
node social/build-head.mjs
node tools/build.mjs
python social/test_preview.py
node --test social/sections.test.mjs
node social/check-served.mjs
```

The section renderer uses Playwright Chromium, Pillow and pypdfium2. Set `BROWSER_BIN`, `PLAYWRIGHT_MODULE` or `PYTHON` to use a particular local installation. Rendering is offline. Run `node social/render-sections.mjs --check` in the same rendering environment for a byte comparison. [The manifest](section-renders.json) records the route, language, size and SHA-256 of every JPEG. The new CJK build font is an OFL-licensed subset of Noto Sans SC, with a separate family name. Rebuild it with `python social/fonts/subset.py --sections-only --cjk /path/to/NotoSansSC-Bold.otf` when its character inventory changes.

For a normal site release, leave the historical download specimen pinned and update the live release metadata in the site's regular release process. The image and both alt texts label this specimen as historical. If replacing it, change the immutable source, three digests and version in `social/studio-sample.json` together, check them against the release checksums, then update the two alt texts in `sections.json`. Run the build and checks above. After Pages has deployed, run `node social/check-served.mjs https://ttkk-tk.github.io` to read the public HTML, content types and exact image bytes. Third-party sites may cache a previously fetched preview; the live HTML and JPEG are the values verified here.
