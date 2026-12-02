# Terrain contour construction

The shared 57 × 57 relief has 3,249 grid vertices, 6,272 triangles, 224 perimeter edges and 39 terrain levels (plus four base slabs). A triangle intersects a level precisely when **min height < level ≤ max height**. The builder finds each vertex's last occupied level with an upper-bound binary search, then walks the triangles once in their original order. A triangle is appended to every bucket strictly above its lowest vertex's band, up to and including its highest band. Each contour receives the same ordered crossing triangles as before. The boundary and ring-stitching passes retain their traversal order.

## Measured work

| Single fresh geometry build | Before | After |
| --- | ---: | ---: |
| Mesh triangles inspected to build buckets | 0 | 6,272 |
| Vertex/level comparisons in the new binary search | 0 | 17,678 |
| Triangle visits in the clipper | 244,608 | 7,659 |
| Crossing triangles processed in the clipper | 7,659 | 7,659 |
| Perimeter edge visits | 8,736 | 8,736 |

Clipper visits fell 96.87%. Counting the new mesh pass alongside the clipper gives 13,931 triangle visits, a 94.30% reduction. Temporary storage includes an Int32 index for each vertex (12,996 bytes), 39 buckets, and 7,659 references to the existing triangle records. Array and reference overhead depends on the JS engine. The cached result contains the original layers and peak. Rotation reuses this cached geometry.

## Wall-clock sample

The committed [sample and raw observations](sample-windows.json) compare the working implementation with [the pinned baseline revision](https://github.com/TTKK-TK/TTKK-TK.github.io/commit/e23c46f259d7385f63b22c30158b40e7f269994a). The actual terrain module bytes in each run are also hashed in that file. One run used Windows x64, Node 24.19.0, and an Intel Core i5-10310U. All measured constructions were sequential.

| Geometry construction | Baseline median | Optimized median | Baseline p10–p90 | Optimized p10–p90 |
| --- | ---: | ---: | ---: | ---: |
| First construction, seven new Node processes per side | 39.266 ms | 18.389 ms | 37.661–40.542 ms | 17.756–19.311 ms |
| Warm JS code, freshly rebuilt geometry, 40 paired observations | 6.124 ms | 4.006 ms | 5.460–7.162 ms | 3.311–5.586 ms |

The warmed median fell 34.6% on this machine. The isolated first-construction median fell 53.2%. Timers start after module loading and stop when the relief is ready. The warmed run resets only the in-memory geometry cache, warms each implementation ten times, and alternates A/B order. Fresh-process measurements exclude process startup. Stage profiling and visit counters run separately from the timed uninstrumented builds. In the original stage profile the contour phase took 6.726 ms versus 1.379 ms for mesh construction. In the new profile the contour phase took 1.905 ms and level preparation, including indexing, took 0.704 ms. Stage and complete-build medians come from distinct samples.

## Exact output checks

The unchanged mesh contains 43 layers, 48 rings and 9,056 ring vertices. The ordered binary ring SHA-256 is `3832ec5d878408a674a780b6f302aa5aa928865b29ea2ebeb194678494c9bd1e`; list lengths and every Float64 coordinate, including an available third coordinate on boundary points, participate. The full serialized model hash is recorded as well. Three print outputs are compared byte-for-byte using the old renderer, lettering and terrain from the pinned revision against today's normal print entry point:

| Edition | Bytes | SVG SHA-256 |
| --- | ---: | --- |
| Moss · 315° · interval 2 | 164,155 | `a4d14cda1391b190138688927eb15e3ba45d6abf2cec413520c922720260ed9e` |
| Indigo · 330° · interval 3 | 120,524 | `1ae138f023413bad17ad59c8cda242a48139c8919a3957269ee98e0e8ced0ae8` |
| Clay · 45° · interval 1 | 319,200 | `948cbe58db7c639c104930d3c775e7d7604bf18c5d803821a40df7741c806436` |

The [browser sample](sample-pixels.json) contains 72 matching before/after captures from the normal homepage. Each pair uses the same browser, viewport and keyboard sequence (0°, −20°, −40°, Home, +20°, +40° relative to the initial pose). The script compares the complete uncompressed canvas RGBA buffers. It runs at viewport widths 1200 and 390 with ordinary feature detection and again forcing the main-thread fallback. Chromium 158 and Firefox 153 used the worker in the ordinary pass; this Windows WebKit 26.5 build took the fallback. Fingerprints apply to the recorded browser and capture sequence.

## Reproduce

```sh
node --test tests/terrain-geometry.test.mjs
node tools/terrain-perf/benchmark.mjs --samples
node tools/terrain-perf/browser.mjs
```

The first command compares every raw coordinate and the entire ordered model with an independent exhaustive mesh walk on the same JavaScript runtime. A second historical fingerprint rounds numeric fields to a billionth of a model unit before hashing: different math libraries may return slightly different last bits for the height field. The three SVG fingerprints still compare exact exported bytes. The test includes exact, near-equal and flat thresholds and works in a shallow checkout.

The two revision-comparison tools require Git history containing the pinned baseline. They read that revision without switching the working tree. The benchmark fixes sample counts and uses a single build at a time. The browser script requires Playwright; use `TERRAIN_ENGINE`, `PLAYWRIGHT_MODULE` and `BROWSER_BIN` to choose an installed engine. Run `node --test` to exercise the drainage, print, score, atlas and reproduction models together.
