# Reproduction Bench / 亲手复算

[中文](https://ttkk-tk.github.io/bench/) · [English](https://ttkk-tk.github.io/bench/en/) · [Published CI records](https://ttkk-tk.github.io/checks/en/)

Choose a gate height, network endpoints and closures, an audio packet/buffer, or print settings. The module worker runs the same product modules used by the interactive tools and a separate reference implementation for each case. Nothing is marked as passed on page load. After the page and worker are ready, computations, cancellation, replay and JSON exports work without network access. Reports contain inputs, source module paths and measurements. They contain no device identifiers, cookies or timing telemetry.

| Case | Product | Independent procedure | Default observation |
| --- | --- | --- | --- |
| Drainage | Priority flood on a 5 × 5 raw elevation grid | Raise a uniform threshold through distinct elevations. Search each cell's connected component for an open edge. Check path continuity and permissible outlet. | The center spills at 4; total increase across 25 cells is 16. |
| Routes | Seven-node weighted Dijkstra implementation | Enumerate every simple path with an explicit stack; sum link weights, then retain all cheapest routes. | With D–E closed, A to G has 2 shortest routes, each 12 ms, among 7 simple routes. |
| Audio | Actual PCM WAV generated from the seeded arrival trace | Independently order arrival and deadline events, parse RIFF chunks, and compare all 16-bit samples against the shared source or zero. | Packet 3 arrives at 118 ms against its 115 ms deadline. Its 960 samples are zero. The recording has 56 silent packet spans. |
| Print | Actual A4 SVG export | Project the shared contour rings with an independent matrix; parse cap vertices; inspect local references, cap uses, width/height, and viewBox. | The default Moss print has 21 cap paths including the base and 4,570 checked vertices. |

The drainage reference permits ties between outlets; it checks admissibility without prescribing a single plateau direction. The audio reference uses the same original score and arrival trace, and includes the original and rendered WAV hashes. It does not judge listening quality. The print tolerance is 0.00501 SVG units per axis because coordinates are exported to two decimals. Cap vertices are verified individually; wall and glyph references are checked structurally. SHA-256 identifies the exact file. Screen appearance and physical ink are outside that comparison.

## JSON and replay

A version-1 `ttkk-reproduction-bench` file stores the four inputs, completed cases, observed/expected comparisons, and the evidence actually computed for those cases. A difference is a completed computation. An error means a comparison could not complete. Unrun/canceled cases have no fabricated results; changing a condition clears the old result for that case. Failed comparisons and their values can be exported.

Loading a JSON file or pasting its contents restores only validated inputs; the bench ignores previously claimed passes and differences and requires a new calculation. The paste option also works on browser ports whose network-offline mode disables file reads. Each case is bounded. Cancellation is cooperative at phase boundaries; the page remains interactive while the worker runs.

## Checks

```sh
node --test bench/checks.test.mjs
node bench/browser-smoke.mjs
```

The numerical tests exercise false-result detection with controlled changes to a height, a route list, two audio samples, a cap coordinate and rendered SVG references. The browser suite runs all checks after loading the site and disabling networking. It tests cancel, report download/import, fresh reruns, phone width, keyboard input and the no-script explanation. An isolated HTTP server then changes only the routing solver's returned cost by +1 ms. The displayed comparison and downloaded JSON must both show 13 vs 12 ms. This altered module exists only in that test server's memory.

Playwright is optional outside the browser tests. Set `BENCH_ENGINE` to `chromium`, `firefox`, or `webkit`; `PLAYWRIGHT_MODULE`, `BROWSER_BIN`, `BENCH_AXE_FILE` and `BENCH_SCREENSHOTS` can point to local installations or a scratch capture directory.
