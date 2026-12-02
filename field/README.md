# Follow a raindrop

[中文](https://ttkk-tk.github.io/field/) · [English](https://ttkk-tk.github.io/field/en/)

Both pages sample the homepage terrain at the same 57 × 57 grid points. Heights are linearly normalized to 0–100. Coordinates start at (1, 1) in the northwest. A URL such as `/field/en/?x=14&y=38` restores that drop.

## Routing

The perimeter is open. Priority flooding sets each cell's drainage height to the lowest water level at which a connected path reaches the perimeter. At each interior cell the model selects the steepest descent on the filled surface, using a distance of 1 or √2. Equally steep descents take the first neighbor in row-major order. On a flat, it follows the parent recorded by the flood. Flood ties use row-major order. Each step therefore decreases either the drainage height or, on a flat, the parent's flood visit rank. A drop ends at the first boundary cell.

The chart plots original ground against cumulative route distance, with raised spill levels dashed. Net drop is starting ground minus ending ground and may be negative for a drop placed in a closed hollow. A catchment counts every sample that exits at the same boundary cell, including that outlet. Travel time and discharge are outside this model.

| Start (column, row) | Outlet | Visited cells | Catchment cells |
| --- | --- | ---: | ---: |
| Summit (33, 26) | (11, 1) | 33 | 666 |
| West slope (14, 38) | (1, 45) | 15 | 179 |
| South slope (33, 41) | (46, 57) | 19 | 398 |

## Run the checks

```sh
node --test field/hydrology.test.mjs
node field/browser-smoke.mjs
```

The numerical tests require Node.js. The browser check uses Playwright with Chromium and starts the repository's local server on a free port. Set `PLAYWRIGHT_MODULE` or `BROWSER_BIN` for an existing installation. Set `FIELD_AXE_FILE` to an axe-core browser script for additional WCAG A/AA checks, or `FIELD_SCREENSHOTS` for desktop and mobile captures.
