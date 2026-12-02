"""Independently read the checked-in default MIDI and PCM using Python's standard library."""

from array import array
from cmath import exp
from math import pi
from pathlib import Path
import struct
import sys
import wave

ASSETS = Path(__file__).resolve().parent / "assets"
PITCH = [67, 72, 74, 72, 72, 69, 72, 76, 81, 84, 79, 74, 69, 67, 64, 62]
BEATS = [1.5, 0.5, 1, 1, 0.75, 0.75, 0.5, 2, 1.5, 0.5, 0.75, 1.25, 1, 0.5, 0.5, 2]


def events(blob):
    assert blob[:4] == b"MThd"
    length, format_id, tracks, division = struct.unpack_from(">IHHH", blob, 4)
    assert (length, format_id, tracks, division) == (6, 0, 1, 480)
    assert (
        blob[14:18] == b"MTrk"
        and struct.unpack_from(">I", blob, 18)[0] == len(blob) - 22
    )
    i = 22

    def vlq():
        nonlocal i
        total = 0
        for _ in range(4):
            b = blob[i]
            i += 1
            total = 128 * total + (b & 127)
            if not b & 128:
                return total
        raise ValueError("Invalid MIDI variable-length quantity")

    tick = 0
    result = []
    while i < len(blob):
        tick += vlq()
        status = blob[i]
        i += 1
        if status == 255:
            kind = blob[i]
            i += 1
            n = vlq()
            value = blob[i : i + n]
            i += n
            result.append((tick, kind, value))
        else:
            n = 1 if status >> 4 == 12 else 2
            result.append((tick, status, blob[i : i + n]))
            i += n
    return result


def main():
    parsed = events((ASSETS / "default.mid").read_bytes())
    assert (0, 81, bytes.fromhex("098968")) in parsed  # 625,000 µs per quarter note
    assert (0, 88, bytes([4, 2, 24, 8])) in parsed and (0, 192, bytes([12])) in parsed
    on = [(at, data[0]) for at, kind, data in parsed if kind == 144]
    off = [(at, data[0]) for at, kind, data in parsed if kind == 128]
    assert [n for _, n in on] == PITCH and [n for _, n in off] == PITCH
    assert [at for at, _ in on] == [int(sum(BEATS[:i]) * 480) for i in range(16)]
    ends = [at for at, _ in on[1:]] + [7680]
    assert all(a < c < b for (a, _), (c, _), b in zip(on, off, ends))
    assert parsed[-1] == (7680, 47, b"")
    with wave.open(str(ASSETS / "default.wav"), "rb") as f:
        assert (
            f.getnchannels(),
            f.getsampwidth(),
            f.getframerate(),
            f.getnframes(),
        ) == (1, 2, 24000, 240000)
        samples = array("h", f.readframes(f.getnframes()))
    if sys.byteorder != "little":
        samples.byteswap()
    assert samples[0] == samples[-1] == 0 and max(map(abs, samples)) < 32767
    for at, note in on:
        start = round(at / 480 * 0.625 * 24000) + 720
        window = samples[start : start + 3600]

        def amplitude(m):
            frequency = 440 * 2 ** ((m - 69) / 12)
            return abs(
                sum(
                    a * exp(-2j * pi * frequency * i / 24000)
                    for i, a in enumerate(window)
                )
            )

        assert amplitude(note) > 4 * max(amplitude(note - 1), amplitude(note + 1)), note
    print(
        "Verified MIDI format 0, 480 PPQ, 16 timed note pairs, 96 BPM and all 16 audible fundamental pitches in 10 s of PCM16."
    )


if __name__ == "__main__":
    main()
