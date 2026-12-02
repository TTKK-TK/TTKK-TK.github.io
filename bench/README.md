# Reproduction Bench / 亲手复算

[中文](https://ttkk-tk.github.io/bench/) · [English](https://ttkk-tk.github.io/bench/en/) · [Published CI records](https://ttkk-tk.github.io/checks/en/)

Choose a terrain gate, network route, audio buffer, print edition, musical transect or simulated clock exchange. The module worker runs the original product and an independent check on the chosen inputs. After the page and worker are ready, computation, cancellation, replay and JSON export work offline.

| Case | Product | Independent procedure | Default observation |
| --- | --- | --- | --- |
| Drainage | Priority flood on a 5 × 5 raw elevation grid | Raise a uniform threshold through distinct elevations. Search each cell's connected component for an open edge. Check path continuity and permissible outlet. | The center spills at 4; total increase across 25 cells is 16. |
| Routes | Seven-node weighted Dijkstra implementation | Enumerate every simple path with an explicit stack; sum link weights, then retain all cheapest routes. | With D–E closed, A to G has 2 shortest routes, each 12 ms, among 7 simple routes. |
| Audio | Actual PCM WAV generated from the seeded arrival trace | Independently order arrival and deadline events, parse RIFF chunks, and compare all 16-bit samples against the shared source or zero. | Packet 3 arrives at 118 ms against its 115 ms deadline. Its 960 samples are zero. The recording has 56 silent packet spans. |
| Print | Actual A4 SVG export | Project the shared contour rings with an independent matrix; parse cap vertices; inspect local references, cap uses, width/height, and viewBox. | The default Moss print has 21 cap paths including the base and 4,570 checked vertices. |
| Score | Actual single-track MIDI export | Decode the note events and tempo. Sample the height field at sixteen positions and independently apply the reference scale and four-bar rhythm. | Note 10 is MIDI 84 (C6), the tempo is 625,000 microseconds per beat, and the track ends at tick 7,680. |
| Clocks | Four-timestamp interval intersection | Move the peer timestamps onto the local timeline for each candidate integer offset. Keep candidates consistent with all observed event orders. | The four default exchanges allow offsets from +10 to +30 ms. The feasible interval's midpoint is +20 ms. |

The drainage reference permits ties between outlets; it checks admissibility without prescribing a single plateau direction. The audio reference uses the same original score and arrival trace, and includes the original and rendered WAV hashes. It does not judge listening quality. The print tolerance is 0.00501 SVG units per axis because coordinates are exported to two decimals. Cap vertices are verified individually; wall and glyph references are checked structurally. SHA-256 identifies the exact file. Screen appearance and physical ink are outside that comparison.

## JSON and replay

A version-2 `ttkk-reproduction-bench` file stores the six inputs, completed cases, and each pair of measured and expected values. Version-1 reports reopen with their original four inputs and default settings for the two newer experiments. Importing restores the input settings. Replaying the cases calculates fresh results. Changing an input clears that case's previous result.

Each case also has a public link to its current inputs. For example, [try the shifted fourth clock exchange](https://ttkk-tk.github.io/bench/en/?case=clocks&mode=fault). Opening a shared URL or switching languages restores the selected case and its settings. The visitor can then run a fresh comparison.

The clock case also carries the first outbound and return delays (0–80 ms) and peer processing time (0–24 ms). Older version-2 records and links without these fields still start from 30, 10 and 5 ms. Symmetric mode sets the return delay equal to the outbound delay, and zero-delay mode sets both to zero. The clock experiment and bench link to one another on the same origin, including the offline launcher. For audio, the return link preserves the selected packet number.

Loading a JSON file or pasting its contents restores only validated inputs; the bench ignores previously claimed passes and differences and requires a new calculation. The paste option also works on browser ports whose network-offline mode disables file reads. Each case is bounded. Cancellation is cooperative at phase boundaries; the page remains interactive while the worker runs.

## Checks

The HTML experiment record saves the measurements returned by the current browser session. It lists every case's inputs and public replay link, each observed and reference value, status, original computation details, and the export time in UTC. Unrun or canceled cases have no comparison rows. Changing inputs or restoring a JSON file clears prior measurements for the affected cases. The HTML file has no scripts, remote images, fonts or style dependencies. Open it directly or use the browser's Print command for A4.

```sh
node --test bench/checks.test.mjs
node bench/browser-smoke.mjs
node --test bench/report.test.mjs
node bench/report-browser.mjs
```

The numerical tests exercise false-result detection with controlled changes to a height, a route list, two audio samples, a cap coordinate and rendered SVG references. The browser suite runs all checks after loading the site and disabling networking. It tests cancel, report download/import, fresh reruns, phone width, keyboard input and the no-script explanation. An isolated HTTP server then changes only the routing solver's returned cost by +1 ms. The displayed comparison and downloaded JSON must both show 13 vs 12 ms. This altered module exists only in that test server's memory.

Playwright is optional outside the browser tests. Set `BENCH_ENGINE` to `chromium`, `firefox`, or `webkit`; `PLAYWRIGHT_MODULE`, `BROWSER_BIN`, `BENCH_AXE_FILE` and `BENCH_SCREENSHOTS` can point to local installations or a scratch capture directory.

Set `BENCH_REPORT_DIR` to retain the downloaded reports and 320 px screenshots. The Chromium run prints five actual PDFs, including full reports in both languages, cancellations and a deliberately incorrect route result. With `pypdf` installed, run `python bench/verify_report_pdf.py PATH_TO_BENCH_REPORT_DIR` to reopen all five PDFs and find the HTML's original numeric and structured values on A4 pages. The browser test uses temporary altered modules for the discrepancy and failure; the production source and public page contain no sample passes or fabricated records.
