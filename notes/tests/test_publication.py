"""Run with python notes/tests/test_publication.py. Uses the standard library."""
from array import array
from cmath import exp
from datetime import datetime
from html.parser import HTMLParser
from math import log10, pi
from pathlib import Path
import hashlib
import struct
import zlib
import json
import sys
import unittest
import wave
import xml.etree.ElementTree as ET

NOTES = Path(__file__).resolve().parents[1]
HOST = "https://ttkk-tk.github.io"
ATOM = {"a": "http://www.w3.org/2005/Atom"}


class Document(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.tags = []
        self.feed(page.read_text(encoding="utf-8"))

    def handle_starttag(self, name, attrs):
        self.tags.append((name, dict(attrs)))

    def matching(self, name, **attrs):
        return [d for tag, d in self.tags if tag == name and all(d.get(k) == v for k, v in attrs.items())]


EXTRA = ("beats", "reflog", "self-time", "figures", "shift")
ROUTES = ("saddle", "whistle", "room", *EXTRA)


class NoteTests(unittest.TestCase):
    def test_both_feeds_and_static_routes(self):
        for area in (NOTES, NOTES / "en"):
            source = area / "feed.xml"
            feed = ET.parse(source).getroot()
            self_link = feed.find("a:link[@rel='self']", ATOM).attrib["href"]
            expected_base = HOST + "/" + area.relative_to(NOTES.parent).as_posix() + "/"
            self.assertEqual(self_link, expected_base + "feed.xml")
            ids = set()
            entries = feed.findall("a:entry", ATOM)
            for item in entries:
                url = item.findtext("a:id", namespaces=ATOM)
                entry_date = datetime.fromisoformat(item.findtext("a:published", namespaces=ATOM))
                self.assertIsNotNone(entry_date.tzinfo)
                self.assertEqual(url, item.find("a:link", ATOM).attrib["href"])
                page = Document(area / url.rstrip("/").rsplit("/", 1)[1] / "index.html")
                self.assertTrue(page.matching("time", datetime=entry_date.date().isoformat()))
                self.assertTrue(page.matching("link", rel="canonical", href=url))
                self.assertGreater(len(item.findtext("a:content", namespaces=ATOM)), 200)
                ids.add(url)
            self.assertEqual(ids, {expected_base + route + "/" for route in ROUTES})
            self.assertEqual(len(entries), len(ids))
            for page_path in (area / "index.html", *(area / k / "index.html" for k in ROUTES)):
                page = Document(page_path)
                href = self_link.removeprefix(HOST)
                self.assertTrue(page.matching("a", href=href))
                self.assertTrue(page.matching("link", type="application/atom+xml", href=href))
                self.assertEqual(len(page.matching("h1")), 1)

    def test_snapshot_choices(self):
        readings = json.loads((NOTES / "assets/case-readings.json").read_text(encoding="utf8"))
        self.assertEqual(set(EXTRA), set(readings))
        beats = readings["beats"]
        for ms, row in beats["states"].items():
            found = []
            for cut in beats["raw"]:
                candidates = [t for t in beats["onsets"] if abs(t-cut)*1000 <= int(ms)+1e-6]
                self.assertLessEqual(len(candidates), 1)
                found.append(round((candidates[0] if candidates else cut)*beats["fps"]))
            self.assertEqual(found, row["frames"])
        rescue = readings["reflog"]["states"]
        self.assertEqual([s["seen"][1] for s in rescue], ["fd5f8be","fd5f8be","b0a3db2"])
        self.assertEqual([s["recovered"] for s in rescue], [0,2,2])
        self.assertEqual(rescue[2]["files"], ["route.txt","radio.txt"])

    def test_parent_children_and_staffing_boundaries(self):
        readings = json.loads((NOTES / "assets/case-readings.json").read_text(encoding="utf8"))
        for stage, expected in [("baseline", 538), ("candidate", 94)]:
            trace = readings["self-time"][stage]
            children = sorted(trace["children"], key=lambda x: x["start"])
            for a, b in zip(children, children[1:]):
                self.assertLessEqual(a["start"]+a["duration"],b["start"])
            self.assertEqual(trace["duration"]-sum(c["duration"] for c in children),expected)
            self.assertEqual(trace["own"], expected)
        shift = readings["shift"]
        scheduled = sum((row["end"]-row["start"])*row["open"] for row in shift["periods"])
        self.assertEqual(scheduled, 114)
        self.assertEqual(sum(row["draining"] for row in shift["periods"]), 17)
        job = next(t for t in shift["tickets"] if t["id"]=="A02")
        for minute, snapshot in shift["states"].items():
            underway = job["start"] <= int(minute) < job["end"]
            self.assertEqual(snapshot["jobs"]["2"]=="A02",underway)
        self.assertEqual([shift["states"][m]["waiting"] for m in ("9","12","18")],[3,3,5])

    def test_original_document_pixels(self):
        data = json.loads((NOTES / "assets/case-readings.json").read_text(encoding="utf8"))["figures"]
        self.assertEqual(data["before"]["text"], data["after"]["text"])
        for phase, orange in [("before",25),("after",33)]:
            image = (NOTES/"assets"/("figure-"+phase+".png")).read_bytes()
            self.assertEqual(hashlib.sha256(image).hexdigest(), data[phase]["figures"][0]["sha"])
            self.assertEqual(struct.unpack(">II",image[16:24]),(96,48))
            pos=8
            compressed=bytearray()
            while pos<len(image):
                size=struct.unpack(">I",image[pos:pos+4])[0]
                if image[pos+4:pos+8]==b"IDAT":
                    compressed.extend(image[pos+8:pos+8+size])
                pos+=size+12
            raw=zlib.decompress(compressed)
            # The authored fixture uses unfiltered 96-pixel RGB scanlines.
            green_count, orange_count=0,0
            for i in range(0,len(raw),289):
                self.assertEqual(raw[i],0)
                green_count+=raw[i+1+3*24:i+4+3*24]==bytes([49,111,96])
                orange_count+=raw[i+1+3*60:i+4+3*60]==bytes([176,99,55])
            self.assertEqual((green_count,orange_count),(16,orange))
        first,second=data["before"]["figures"][1],data["after"]["figures"][1]
        self.assertEqual(first["sha"], second["sha"])
        self.assertNotEqual(first["alt"], second["alt"])

    def test_real_excerpt_levels(self):
        # The excerpt starts at 2.5 s in the source. Project its next 0.75–0.95 s onto 1,500 Hz.
        def projected_level(version):
            with wave.open(str(NOTES / "assets" / ("whistle-" + version + ".wav")), "rb") as wav:
                self.assertEqual((wav.getframerate(), wav.getnchannels(), wav.getsampwidth(), wav.getnframes()),
                                 (24000, 2, 2, 48000))
                wav.setpos(18000)
                samples = array("h", wav.readframes(4800))
            if sys.byteorder != "little":
                samples.byteswap()
            total = sum(a * exp(-2j*pi*1500*i/24000) for i, a in enumerate(samples[::2]))
            return 20 * log10(2*abs(total)/(4800*32768))
        before, after = projected_level("original"), projected_level("filtered")
        self.assertAlmostEqual(before, -14.43352, places=4)
        self.assertAlmostEqual(after, -44.26867, places=4)
        self.assertEqual(round(before - after, 2), 29.84)

    def test_all_seventeen_saddle_maps(self):
        fixture = json.loads((NOTES / "assets" / "saddle.json").read_text(encoding="utf-8"))
        states = fixture["states"]
        self.assertEqual(len(states), 17)
        for height in range(4, 21):
            state = states[str(height)]
            self.assertEqual(len(state["labels"]), 77)
            count = sum(x != y for x, y in zip(state["labels"], states["16"]["labels"]))
            self.assertEqual(count, state["changed"])
        self.assertEqual((states["8"]["level"], states["8"]["changed"], states["8"]["receiver"]), (8,25,15))


if __name__ == "__main__":
    unittest.main()
