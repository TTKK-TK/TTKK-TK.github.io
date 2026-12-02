# Jitter Studio / 迟到的音符

[中文](https://ttkk-tk.github.io/jitter/) · [English](https://ttkk-tk.github.io/jitter/en/)

Switchback is an original two-bar score of plucked notes and bass. Compare two playout buffers against the same fictional sequence of arrivals. The browser computes the source, PCM reconstruction and CSV locally. No network measurements, microphone, uploads, live transport, retransmission, clock drift, adaptive buffering or packet-loss concealment are involved.

## Worked example

| Buffer | On time | Late | Lost | Replaced music | WAV duration |
| --- | ---: | ---: | ---: | ---: | ---: |
| A · 35 ms | 64 | 53 | 3 | 2.240 s | 4.835 s |
| B · 95 ms | 103 | 14 | 3 | 0.680 s | 4.895 s |

Packet 3 is sent at 80 ms and arrives at 118 ms. It misses A's 115 ms deadline but meets B's 175 ms deadline. Packets 22, 55 and 103 never arrive in this profile. The longer wait recovers 39 packets and 1.560 seconds of music. URL parameters include `net` (`pulse` or `steady`), `a`, `b` (milliseconds), and `p` (packet number). For example, `/jitter/en/?net=steady&a=70&b=135&p=120`.

## Timing and sound

The 4.8-second prerecorded score uses 24,000 signed 16-bit mono samples per second. Packet 1 is emitted at 0 ms; every 40 ms another complete payload of 960 samples is available. The fixed xorshift32 seed is `0x314d9247`. Both channels see exactly the same send times, arrivals, reordering and loss markers. The pulse trace contains two synthetic delay bursts and three seeded losses; the steady trace has 13–26 ms one-way delay and no losses.

The playout deadline for a packet is its send time plus the chosen buffer. An arrival exactly on the deadline counts as on time. A timely packet is copied without changing a sample. A missed or lost packet contributes exactly 960 consecutive zeros. Silence at startup is encoded separately. Summed gap durations count only the missing payloads. A/B switching aligns the musical position after subtracting the different startup waits. Changing settings stops playback.

The primary transport writes the selected PCM into an AudioBuffer. Its meter reads the rendered waveform from an AnalyserNode. In engines without Web Audio, a native HTML audio element plays a same-origin WAV. The meter then displays the PCM envelope at the element's current time. The 56 network/delay settings have 26 distinct audible-packet masks. A single WAV serves equal masks and the player skips any excess initial silence. The downloaded WAV always includes precisely the chosen wait. Without JavaScript, the two default native recordings, counts, and CSV are available directly.

## Reproduce

```sh
node jitter/build-samples.mjs
node --test jitter/model.test.mjs
node jitter/browser-smoke.mjs
```

The reference test sorts independent arrival and deadline events, breaking simultaneous events in favor of arrival. It checks 28 buffer values under both profiles. A separate PCM test reads every sample in each packet, including startup and quiet musical passages. Every same-origin fallback file is compared byte-for-byte after trimming against the corresponding rendered PCM for all 56 settings.

The Playwright suite starts the repository's static server on a free port. It downloads and inspects both WAVs and the CSV, observes real Web Audio buffers and output levels or actual HTMLAudio playback clocks, switches tracks in sync, and tests pause, presets, custom buffers, packet inspection, shared URLs, narrow screens, and the static fallback. Optional environment variables are `PLAYWRIGHT_MODULE`, `BROWSER_BIN`, `JITTER_ENGINE` (`chromium`, `firefox`, or `webkit`), `JITTER_AXE_FILE` and `JITTER_SCREENSHOTS`.

Default recording SHA-256 values:

```text
52b607e9625299995a461b395d016a553fcaa0f0bb51fe15a72eeac029bba50c  default-a.wav
3426c86fec29eea5b6cf8bb35aef05372fcf585bf3d42e2ab401cd2a8f9342b8  default-b.wav
68f77ab864e4d9f6edb3adbfefd243193fe2373023055eb48596698e5709b091  default.csv
```
