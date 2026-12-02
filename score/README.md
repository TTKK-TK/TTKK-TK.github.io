# Ridge Score · 山脊谱

[Play the instrument in English](https://ttkk-tk.github.io/score/en/) · [中文版](https://ttkk-tk.github.io/score/)

Pick a transect and select one of its sixteen notes. The profile highlights the source cell, the map locates it in the 57 × 57 terrain, and the inspector shows the measured relative height, scale position and resulting pitch. Play the four-bar piece or audition notes individually. Arrow keys move between notes, Home and End jump to either end, and the Stop button silences both playback modes.

## The default composition

The default west-to-east transect crosses grid row 26. Each version uses the exact `terrainHeight` and `terrainResolution` exported by the [home terrain renderer](../assets/personal-terrain.mjs). All cells use the same minimum and maximum over the entire synthetic mountain. The heights have no physical altitude unit.

| Bar | Default notes | Duration of the four slots in quarter-note beats |
| --- | --- | --- |
| 1 | G4 C5 D5 C5 | 1½, ½, 1, 1 |
| 2 | C5 A4 C5 E5 | ¾, ¾, ½, 2 |
| 3 | A5 C6 G5 D5 | 1½, ½, ¾, 1¼ |
| 4 | A4 G4 E4 D4 | 1, ½, ½, 2 |

The sampler divides the transect into fifteen equal intervals and rounds each point to its nearest grid cell. Rounding `relativeHeight / 10` produces an index from 0 to 10. The default scale maps these indices to C4, D4, E4, G4, A4, C5, D5, E5, G5, A5 and C6. The tenth sampled cell at column 35, row 26 measures 95.87 on this scale and sounds as C6. Minor mode uses C, E♭, F, G and B♭ over two octaves, as specified in [model.mjs](model.mjs).

The four phrases have authored rhythms, accents and gate lengths. The top profile is spaced by position on the terrain. The staff is spaced by musical time. Each short horizontal mark shows a note gate; the synthesized attack, decay and two early reflections continue briefly after release.

## Files and playback

At 96 BPM the default piece lasts 10 seconds. [The WAV](assets/default.wav) contains 240,000 mono PCM16 frames at 24 kHz. [The MIDI](assets/default.mid) is a Type 0 standard MIDI file with 480 ticks per quarter, a tempo event, a 4/4 time signature, a General MIDI marimba program and all sixteen note-on/off pairs. WAV uses the local synthesizer. MIDI can sound different on other instruments.

Line, scale, tempo and selected note travel in the share URL. The interface makes local Blob downloads for edited scores. Without JavaScript, both languages retain the default profile, written pitch sequence, an ordinary audio player and both original download links.

```sh
node score/build.mjs --check
node --test score/model.test.mjs
python score/verify_audio.py
node score/browser-smoke.mjs
```

The independent Python check parses MIDI chunk lengths, variable-time events, pitches, gates and tempo. It then reads the PCM file with the standard library, measures each of the sixteen actual fundamentals against both adjacent semitones and checks the duration. The browser test runs the real media elements and compares edited downloads with the model outputs. It supports existing Playwright and Chromium installs through `PLAYWRIGHT_MODULE` and `BROWSER_BIN`.
