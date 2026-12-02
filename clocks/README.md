# Between Two Clocks / 两只钟之间

[中文](https://ttkk-tk.github.io/clocks/) · [English](https://ttkk-tk.github.io/clocks/en/)

Observe one to four deterministic timestamp exchanges. Choose symmetric, asymmetric, zero-delay or deliberately conflicting records. Adjust the first outbound, return and peer turnaround times. Reveal the simulated offset to compare it with a single-exchange or joint midpoint. The horizontal timeline places events by the numeric readings of each clock. Clocks with different offsets can give an arrow a negative horizontal displacement.

“Check these conditions independently” opens the local Reproduction Bench with the same scenario, outward and return delays, peer processing time, exchange count and simulated offset. The selected display row and the truth overlay affect presentation only. Opening the original clock experiment from the bench reproduces the same four timestamps for every exchange. With JavaScript disabled, the link opens the original default case.

## Model

Define θ as peer time B minus local time A at the same instant. Clocks advance at equal rates, θ is constant, processing and both link delays are nonnegative, and timestamps identify send and receive events. Times are integer milliseconds in this simulation. From A’s viewpoint, causal event order requires:

```text
t1 ≤ t2 − θ ≤ t3 − θ ≤ t4
t3 − t4 ≤ θ ≤ t2 − t1
```

Thus lower = t3−t4 and upper = t2−t1, with both endpoints included. Subtract peer turnaround t3−t2 from the local RTT t4−t1 to get the width. For correct observations, the single-exchange midpoint equals θ + (outbound−return)/2. Midpoints can fall at a half millisecond. The JSON field `midpoint2` represents twice the midpoint as an integer. These four timestamp names and midpoint/RTT relationships follow the on-wire calculation in [RFC 5905, section 8](https://www.rfc-editor.org/rfc/rfc5905.html#section-8).

After several exchanges, take the largest lower bound and the smallest upper bound. A crossed pair is a certificate of inconsistency. The JSON identifies the first rounds supplying those bounds. A local timestamp reversal, a peer timestamp reversal, or a processing interval longer than the local RTT is separately identified as an individually inconsistent observation.

## Reproducible cases

| Default exchange | t1 | t2 | t3 | t4 | Inclusive range | Midpoint |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| 1 | 1000 | 1042 | 1047 | 1045 | [2, 42] | 22 |
| 2 | 1300 | 1330 | 1339 | 1364 | [−25, 30] | 2.5 |
| 3 | 1600 | 1652 | 1652 | 1642 | [10, 52] | 31 |
| 4 | 1900 | 1937 | 1950 | 1953 | [−3, 37] | 17 |

The true offset is +12 ms. The four-round intersection is [+10,+30] ms and its midpoint is +20 ms. In the fault preset, both recorded peer timestamps in round four are shifted by +200 ms. Its lower bound becomes +197 ms, which exceeds the second round's upper bound of +30 ms. The individual rounds remain internally well ordered; their combined intersection is empty.

Starting local send times are 1000, 1300, 1600, 1900 ms. For asymmetric paths, the outbound variations are [0, −12, +10, −5] ms and return variations are [0, +27, −8, +5] ms. Symmetric mode assigns the outbound delay to both legs; zero mode sets both legs to zero. Peer processing variations are [0, +4, −5, +8] ms. Every adjusted duration is floored at zero. The page reads no network clock, operating-system time, device identifier or permission-protected API to produce observations. Its optional clipboard action follows an explicit button press.

## Save and verify

CSV includes t1–t4, processing, link RTT, individual estimates and cumulative intersections. A contradictory prefix has empty range fields and `prefix_feasible=false`. JSON retains both the raw observation records and generating conditions, including the true offset even when the on-screen answer is hidden. Public share links carry the settings, selected round and reveal state. For example, `/clocks/en/?mode=fault&i=4&truth=1`.

```sh
node --test clocks/model.test.mjs
node clocks/browser-smoke.mjs
```

The independent checker enumerates candidate offsets by half milliseconds and tests the raw four-event causal order after translating B times to A. It exercises every prefix of 180 four-round scenarios, hand calculations, inclusive endpoints, zero delays, different turnarounds, malformed timestamps and physically incompatible observations. The same reference independently parses downloaded CSV and JSON. Browser tests cover offline operation, navigation, truth visibility, exports, keyboard controls and a 320-pixel phone viewport.

The browser suite accepts `CLOCKS_ENGINE=chromium|firefox|webkit`, `PLAYWRIGHT_MODULE`, `BROWSER_BIN`, `CLOCKS_AXE_FILE` and `CLOCKS_SCREENSHOTS`.
