"""Render sixteen localised field-note cards entirely from local images, samples and fonts."""

import argparse
from cmath import exp
from functools import lru_cache
from hashlib import sha256
from io import BytesIO
import json
from math import log10, pi
from pathlib import Path
import re
import struct
import wave
from PIL import (
    Image,
    ImageDraw,
    ImageFont,
    ImageOps,
    features,
    __version__ as pillow_version,
)

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ASSETS = ROOT / "notes" / "assets"
CAT = json.loads((HERE / "catalog.json").read_text(encoding="utf-8"))
DATA = json.loads((ASSETS / "case-readings.json").read_text(encoding="utf-8"))
SADDLE = json.loads((ASSETS / "saddle.json").read_text(encoding="utf-8"))
SIZE = (1200, 630)
STYLE = {
    "saddle": ("#f2f3df", "#253f33", "#48673e", "#e0e6ca", "#59743e"),
    "whistle": ("#181b29", "#f9eac6", "#e6b48b", "#252739", "#efb67a"),
    "room": ("#f4efe3", "#383244", "#6b526c", "#e8e1dd", "#856986"),
    "beats": ("#19252c", "#fff2db", "#e5ab8d", "#29383a", "#e59b77"),
    "reflog": ("#15392f", "#f0efca", "#bfd99a", "#234a3c", "#cfde8a"),
    "self-time": ("#172b35", "#f3f1d6", "#a7d2c6", "#213d44", "#a2d6bd"),
    "figures": ("#f2efdf", "#283e33", "#75633d", "#e4e4ce", "#997252"),
    "shift": ("#f2f1dc", "#293d36", "#5e674d", "#e3e7ce", "#647b51"),
}
ICONS = {
    "zh": {
        "west": "西",
        "east": "东",
        "original": "原稿",
        "revised": "修订稿",
        "original_audio": "原音",
        "filtered": "处理后",
        "baseline": "基线",
        "candidate": "候选",
        "monday": "周一",
        "tuesday": "周二",
        "before": "原排课",
        "repair": "维修后",
        "ridge": "北坡",
        "ferry": "码头",
        "shelter": "松亭",
        "radio": "电台",
        "desk": "柜台",
        "wrap": "收尾",
        "frame": "帧",
        "brand": "项目手记",
        "figure": "图 1",
        "minutes": "分钟",
        "original_frame": "原帧",
        "fitted": "对齐帧",
    },
    "en": {
        "west": "W",
        "east": "E",
        "original": "Original",
        "revised": "Revised",
        "original_audio": "Original",
        "filtered": "Filtered",
        "baseline": "Baseline",
        "candidate": "Candidate",
        "monday": "Mon",
        "tuesday": "Tue",
        "before": "Original",
        "repair": "Repaired",
        "ridge": "Ridge",
        "ferry": "Ferry",
        "shelter": "Shelter",
        "radio": "Radio",
        "desk": "Desk",
        "wrap": "Wrap-up",
        "frame": "frames",
        "brand": "FIELD NOTES",
        "figure": "Figure 1",
        "minutes": "min",
        "original_frame": "Original",
        "fitted": "Aligned",
    },
}


@lru_cache(maxsize=200)
def font(size, cjk=False):
    return ImageFont.truetype(
        str(HERE / "fonts" / ("specimen-sc.otf" if cjk else "specimen-latin.ttf")), size
    )


def choose(text, sz):
    return font(sz, any(ord(c) > 0x2FFF or c in "→−" for c in str(text)))


def words(d, x, y, s, sz, color, align="la", limit=None):
    s = str(s)
    while sz > 12 and limit and d.textlength(s, font=choose(s, sz)) > limit:
        sz -= 1
    d.text((x, y), s, font=choose(s, sz), fill=color, anchor=align, stroke_width=0)


def blend(a, b, amount):
    a = tuple(int(a[i : i + 2], 16) for i in (1, 3, 5))
    b = tuple(int(b[i : i + 2], 16) for i in (1, 3, 5))
    return tuple(round(x + (y - x) * amount) for x, y in zip(a, b))


def hatch(d, box, color, spacing=12):
    x0, y0, x1, y1 = box
    for offset in range(-(y1 - y0), x1 - x0 + 1, spacing):
        low = max(0, -offset)
        hi = min(y1 - y0, x1 - x0 - offset)
        if hi > low:
            d.line(
                (x0 + offset + low, y1 - low, x0 + offset + hi, y1 - hi),
                fill=color,
                width=2,
            )


def panel(draw, im, k, lang):
    bg, ink, muted, paper, accent = STYLE[k]
    w = ICONS[lang]
    # Local coordinates; all panels use a 532 × 450 data viewport.
    draw.rounded_rectangle((0, 0, 531, 449), radius=18, fill=paper)
    if k == "saddle":
        labels = SADDLE["states"]["8"]["labels"]
        old = SADDLE["states"]["16"]["labels"]
        changed = sum(a != b for a, b in zip(labels, old))
        assert changed == 25
        x, y, cell = 26, 69, 44
        for i, label in enumerate(labels):
            col = i % 11
            row = i // 11
            left = x + col * cell
            top = y + row * cell
            color = {"w": "#85a865", "e": "#67a4a4", ".": "#c8d1b5"}[label]
            draw.rounded_rectangle(
                (left, top, left + 40, top + 40), radius=4, fill=color
            )
            if label != old[i]:
                draw.ellipse((left + 17, top + 17, left + 23, top + 23), fill="#315955")
            if i == 41:
                hatch(draw, (left + 2, top + 2, left + 38, top + 38), "#3a4d3c", 9)
        for ix, key in [(0, "west"), (10, "east")]:
            cx = x + ix * cell + 20
            cy = y + 3 * cell + 20
            draw.ellipse((cx - 14, cy - 14, cx + 14, cy + 14), fill="#2c4939")
            words(draw, cx, cy, w[key], 17, "#fff8db", "mm")
        words(draw, 26, 19, "11 × 7", 31, ink)
        words(draw, 504, 23, "10 m", 26, muted, "ra")
        words(draw, 26, 388, "16 m", 30, muted)
        words(draw, 145, 388, "→", 30, ink)
        words(draw, 214, 388, "8 m", 30, ink)
    elif k == "whistle":
        for i, (kind, label) in enumerate(
            [("original", w["original_audio"]), ("filtered", w["filtered"])]
        ):
            img = Image.open(ASSETS / ("whistle-" + kind + ".webp")).convert("RGB")
            x, y, width, height = 23, 58 + i * 196, 486, 125
            words(draw, 23, y - 40, label, 25, ink)
            im.paste(img.resize((width, height), Image.Resampling.LANCZOS), (x, y))
            draw.rectangle(
                (
                    x + width * 0.25,
                    y + height * 0.20,
                    x + width * 0.625,
                    y + height * 0.30,
                ),
                outline="#ffdfa0",
                width=2,
            )
        words(draw, 23, 403, "0 s", 23, muted)
        words(draw, 507, 403, "8 s", 23, muted, "ra")
    elif k == "room":
        for v, (mode, title) in enumerate(
            [("base", w["before"]), ("repair", w["repair"])]
        ):
            data = schedules()[mode]
            y = 57 + v * 194
            x = 23
            cw = 60
            rh = 30
            words(draw, x, y - 42, title, 25, ink)
            words(draw, x + 155, y - 42, w["monday"], 23, muted, "ma")
            words(draw, x + 385, y - 42, w["tuesday"], 23, muted, "ma")
            for r in range(3):
                for c in range(8):
                    draw.rounded_rectangle(
                        (
                            x + c * cw,
                            y + r * (rh + 3),
                            x + c * cw + cw - 3,
                            y + r * (rh + 3) + rh,
                        ),
                        radius=3,
                        fill="#d7d2c9",
                    )
            if mode == "repair":
                hatch(draw, (x + cw, y, x + 2 * cw - 4, y + 3 * rh + 5), "#a36b53", 11)
            for r, (start, span) in enumerate(data):
                left = x + (start - 1) * cw
                top = y + r * (rh + 3)
                draw.rounded_rectangle(
                    (left, top, left + span * cw - 3, top + rh),
                    radius=3,
                    fill=["#afc383", "#b9a8c8", "#d99b6c"][r],
                )
                words(
                    draw,
                    left + (span * cw - 3) / 2,
                    top + rh / 2,
                    chr(65 + r),
                    22,
                    "#30382f",
                    "mm",
                )
            draw.line(
                (x + 4 * cw - 2, y - 3, x + 4 * cw - 2, y + 3 * rh + 8),
                fill="#7d786e",
                width=2,
            )
        words(draw, 23, 391, "A / B / C", 25, muted)
    elif k == "beats":
        strip = Image.open(ASSETS / "horizons.webp").convert("RGB")
        sw = strip.width // 4
        for i in range(4):
            x = 16 + (i % 2) * 253
            y = 22 + (i // 2) * 145
            frame = strip.crop((i * sw, 0, (i + 1) * sw, strip.height))
            im.paste(
                ImageOps.fit(frame, (247, 140), method=Image.Resampling.LANCZOS), (x, y)
            )
        data = DATA[k]["states"]["160"]
        assert data["frames"] == [74, 154, 231]
        for i, (a, b) in enumerate(zip(data["original"], data["frames"])):
            x = 19 + i * 170
            words(draw, x, 335, str(a), 27, muted)
            words(draw, x + 60, 335, "→", 24, muted)
            words(draw, x + 94, 332, str(b), 32, ink)
        words(draw, 19, 394, w["original_frame"] + " → " + w["fitted"], 23, muted)
    elif k == "reflog":
        f = DATA[k]
        state = f["states"][2]
        assert state["recovered"] == 2
        x = 52
        draw.line((x, 62, x, 363), fill="#acc78d", width=5)
        for i, (c, kind) in enumerate(
            zip(f["commits"], ["ferry", "ridge", "shelter", "radio"])
        ):
            cy = 62 + 100 * i
            sha = c["id"][:7]
            draw.ellipse(
                (x - 13, cy - 13, x + 13, cy + 13),
                fill="#cbdf98" if i in [1, 3] else "#7f9d79",
                outline=ink,
                width=2,
            )
            words(draw, x + 32, cy - 29, sha, 35, ink)
            words(draw, x + 34, cy + 12, w[kind], 19, muted)
            for ref, h in state["branches"].items():
                if h == sha:
                    draw.rounded_rectangle(
                        (267, cy - 17, 510, cy + 22), radius=5, fill="#3f6650"
                    )
                    words(draw, 280, cy - 12, ref, 24, ink, limit=215)
    elif k == "self-time":
        for i, (run, label) in enumerate(
            [("baseline", w["baseline"]), ("candidate", w["candidate"])]
        ):
            z = DATA[k][run]
            assert z["duration"] - sum(c["duration"] for c in z["children"]) == z["own"]
            y = 66 + i * 153
            x = 25
            width = 482

            def f(u):
                return x + width * u / 55000

            words(draw, x, y - 42, label, 27, ink)
            words(
                draw,
                x + width,
                y - 40,
                f"{z['duration'] / 1000:.3f} ms",
                25,
                muted,
                "ra",
            )
            draw.rectangle((x, y, f(z["duration"]), y + 35), fill="#a5ceac")
            for j, child in enumerate(z["children"]):
                a = f(child["start"])
                b = f(child["start"] + child["duration"])
                draw.rectangle(
                    (a, y + 40, max(a, b - 0.8), y + 81),
                    fill=["#91bfc0", "#c9b3c9", "#dba982"][j % 3],
                )
        for n in range(0, 56, 11):
            x = 25 + 482 * n / 55
            draw.line((x, 367, x, 378), fill=muted, width=2)
            words(draw, x, 383, str(n), 20, muted, "ma")
        words(draw, 502, 419, "ms", 17, muted, "ra")
    elif k == "figures":
        for i, (phase, label) in enumerate(
            [("before", w["original"]), ("after", w["revised"])]
        ):
            fig = Image.open(ASSETS / ("figure-" + phase + ".png")).convert("RGB")
            x = 24 + i * 246
            words(draw, x, 53, label, 28, ink)
            im.paste(fig.resize((234, 117), Image.Resampling.NEAREST), (x, 150))
            rec = DATA[k][phase]["figures"][0]
            raw = (ASSETS / ("figure-" + phase + ".png")).read_bytes()
            assert sha256(raw).hexdigest() == rec["sha"]
            words(draw, x, 296, rec["sha"][:8], 24, muted)
            words(draw, x, 328, "SHA-256", 18, muted)
        words(draw, 24, 397, w["figure"] + " · PNG", 25, ink)
    elif k == "shift":
        f = DATA[k]
        rows = f["periods"]
        assert sum(r["draining"] for r in rows) == 17
        # Each bar uses its own ten-minute window either side of the roster boundary.
        for j, (ticket, cut) in enumerate([("A02", 10), ("A11", 47)]):
            r = next(r for r in f["tickets"] if r["id"] == ticket)
            wrap = r["end"] - cut
            x = 27
            y = 72 + j * 171
            w0 = 478
            t0 = cut - 10
            scale = w0 / 20

            def px(m):
                return x + (m - t0) * scale

            words(
                draw,
                x,
                y - 43,
                w["desk"] + " " + str(r["desk"]) + " · " + ticket,
                27,
                ink,
            )
            draw.rounded_rectangle((x, y, x + w0, y + 47), radius=4, fill="#c7cdbb")
            draw.rectangle((px(r["start"]), y, px(cut), y + 47), fill="#7eaa8c")
            draw.rectangle((px(cut), y, px(r["end"]), y + 47), fill="#ddb47c")
            hatch(draw, (round(px(cut)), y, round(px(r["end"])), y + 47), "#a17a46", 13)
            draw.line((px(cut), y - 9, px(cut), y + 61), fill="#3b5140", width=3)
            words(draw, px(cut), y + 62, str(cut), 21, muted, "ma")
            words(draw, px(r["end"]), y + 62, str(r["end"]), 21, muted, "ma")
            words(draw, 505, y - 42, "+" + str(wrap) + " min", 27, ink, "ra")
        words(draw, 27, 404, w["wrap"] + " · 8 + 9 " + w["minutes"], 22, muted)


@lru_cache()
def schedules():
    html = (ROOT / "notes/room/index.html").read_text(encoding="utf8")
    result = {}
    for marker in ("base", "repair"):
        section = html.split('data-schedule="' + marker + '"', 1)[1].split(
            "</div>\n          </div>", 1
        )[0]
        found = re.findall(
            r'class="classbar c\d+"\s+style="grid-column:\s*(\d+)\s*/\s*span\s*(\d+)',
            section,
        )
        if len(found) != 3:
            raise ValueError("Could not verify the three scheduled classes")
        result[marker] = [(int(a), int(b)) for a, b in found]
    assert sum(a != b for a, b in zip(result["base"], result["repair"])) == 3
    return result


def render(k, lang):
    r = CAT[k]
    s = r[lang]
    bg, ink, muted, paper, accent = STYLE[k]
    canvas = Image.new("RGB", SIZE, bg)
    d = ImageDraw.Draw(canvas)
    # Use a restrained stationery header and keep diagram labels out of the title area.
    words(d, 48, 24, "TTKK-TK", 36, ink)
    d.line((213, 31, 213, 67), fill=blend(bg, ink, 0.30), width=2)
    words(d, 235, 31, ICONS[lang]["brand"], 24, muted)
    words(d, 1153, 32, "ttkk-tk.github.io", 26, ink, "ra")
    d.line((47, 90, 1153, 90), fill=blend(bg, ink, 0.31), width=2)
    words(d, 48, 121, r["project"], 32, muted)
    for j, line in enumerate(s["headline"]):
        words(d, 44, 170 + j * 80, line, 70 if lang == "zh" else 68, ink, limit=548)
    metric = s["metric"]
    unit = s["unit"]
    width = 106 if k not in {"beats", "figures"} else 76
    words(d, 46, 376, metric, width, ink, limit=538)
    if unit:
        if k == "beats":
            words(d, 49, 474, unit, 35, muted)
        else:
            px = 46 + d.textlength(metric, font=choose(metric, width)) + 15
            if px + d.textlength(unit, font=choose(unit, 39)) > 588:
                words(d, 48, 495, unit, 33, muted)
            else:
                words(d, px, 443, unit, 39, muted, limit=585 - px)
    d.line((48, 548, 579, 548), fill=blend(bg, ink, 0.28), width=2)
    words(d, 48, 566, s["context"], 27, muted, limit=535)
    chart = Image.new("RGB", (532, 450), bg)
    panel(ImageDraw.Draw(chart), chart, k, lang)
    canvas.paste(chart, (621, 126))
    out = BytesIO()
    canvas.save(
        out,
        "JPEG",
        quality=89,
        subsampling=0,
        optimize=True,
        progressive=False,
        dpi=(96, 96),
    )
    return out.getvalue()


def audio_check():
    levels = []
    for ver in ("original", "filtered"):
        with wave.open(str(ASSETS / ("whistle-" + ver + ".wav")), "rb") as sound:
            sound.setpos(18000)
            decoded = struct.unpack("<9600h", sound.readframes(4800))
        v = sum(
            x * exp(-2j * pi * 1500 * i / 24000) for i, x in enumerate(decoded[::2])
        )
        levels.append(20 * log10(2 * abs(v) / (4800 * 32768)))
    return levels[1] - levels[0]


def check_metrics():
    before = SADDLE["states"]["16"]["labels"]
    after = SADDLE["states"]["8"]["labels"]
    repair = schedules()
    cut = DATA["beats"]["states"]["160"]
    moves = [b - a for a, b in zip(cut["original"], cut["frames"])]
    figures = []
    for stage in ("before", "after"):
        im = Image.open(ASSETS / ("figure-" + stage + ".png")).convert("RGB")
        figures.append(
            sum(im.getpixel((60, y)) == (176, 99, 55) for y in range(im.height))
        )
    trace = DATA["self-time"]["baseline"]
    values = {
        "saddle": str(sum(a != b for a, b in zip(before, after))),
        "whistle": f"{audio_check():.2f}".replace("-", "−"),
        "room": str(sum(a != b for a, b in zip(repair["base"], repair["repair"]))),
        "beats": " / ".join(f"{v:+d}".replace("-", "−") for v in moves),
        "reflog": str(DATA["reflog"]["states"][2]["recovered"]),
        "self-time": f"{(trace['duration'] - sum(x['duration'] for x in trace['children'])) / 1000:.3f}",
        "figures": " → ".join(map(str, figures)),
        "shift": str(sum(p["draining"] for p in DATA["shift"]["periods"])),
    }
    for slug, metric in values.items():
        for locale in ["zh", "en"]:
            assert CAT[slug][locale]["metric"] == metric, (slug, metric)
    return values


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    metrics = check_metrics()
    folder = HERE / "cards"
    folder.mkdir(exist_ok=True)
    results = []
    for key, record in CAT.items():
        for lang in ("zh", "en"):
            name = f"{key}-{lang}.jpg"
            data = render(key, lang)
            path = folder / name
            if args.check:
                if path.read_bytes() != data:
                    raise ValueError("Regenerate " + name)
            else:
                path.write_bytes(data)
            results.append(
                dict(
                    file=name,
                    locale=lang,
                    project=record["project"],
                    bytes=len(data),
                    sha256=sha256(data).hexdigest(),
                )
            )
    dependencies = [
        "social/catalog.json",
        "social/fonts/specimen-sc.otf",
        "social/fonts/specimen-latin.ttf",
        *[
            "notes/assets/" + file
            for file in [
                "saddle.json",
                "case-readings.json",
                "horizons.webp",
                "whistle-original.wav",
                "whistle-filtered.wav",
                "whistle-original.webp",
                "whistle-filtered.webp",
                "figure-before.png",
                "figure-after.png",
            ]
        ],
    ]
    report = {
        "dimensions": list(SIZE),
        "pillow": pillow_version,
        "freetype": features.version_module("freetype2"),
        "libjpeg_turbo": features.version_feature("libjpeg_turbo"),
        "inputs": {
            name: sha256((ROOT / name).read_bytes()).hexdigest()
            for name in dependencies
        },
        "schedule_cells": schedules(),
        "verified_metrics": metrics,
        "files": results,
    }
    raw = (json.dumps(report, indent=2, ensure_ascii=False) + "\n").encode()
    target = HERE / "renders.json"
    if args.check:
        if target.read_bytes() != raw:
            raise ValueError("Regenerate renders.json with the recorded Pillow version")
    else:
        target.write_bytes(raw)
    print(len(results), "images;", sum(r["bytes"] for r in results), "bytes")


if __name__ == "__main__":
    main()
