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
