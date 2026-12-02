"""Check the static crawler contract without a browser, JavaScript or Pillow."""

from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import struct
import unittest
from urllib.parse import urlsplit

DIR = Path(__file__).resolve().parent
ROOT = DIR.parent
ORIGIN = "https://ttkk-tk.github.io"
RECORDS = json.loads((DIR / "renders.json").read_text(encoding="utf8"))
CAT = json.loads((DIR / "catalog.json").read_text(encoding="utf8"))


class Document(HTMLParser):
    def __init__(self, content):
        super().__init__(convert_charrefs=True)
        self.head = False
        self.in_h1 = False
        self.heading = []
        self.meta = {}
        self.canonical = ""
        self.lang = None
        self.feed(content)

    def handle_starttag(self, name, attrs):
        d = dict(attrs)
        if name == "html":
            self.lang = d.get("lang")
        if name == "head":
            self.head = True
        if name == "h1":
            self.in_h1 = True
        if self.head and name == "link" and d.get("rel") == "canonical":
            self.canonical = d["href"]
        if self.head and name == "meta":
            key = d.get("property") or d.get("name") or ""
            if key.startswith(("og:", "twitter:")):
                if key in self.meta:
                    raise ValueError("Duplicate " + key)
                self.meta[key] = d["content"]

    def handle_endtag(self, name):
        if name == "head":
            self.head = False
        if name == "h1":
            self.in_h1 = False

    def handle_data(self, s):
        if self.in_h1:
            self.heading.append(s)


def jpeg_size(data):
    if data[:2] != b"\xff\xd8" or data[-2:] != b"\xff\xd9":
        raise ValueError("Expected JPEG")
    offset = 2
    while offset + 8 < len(data):
        if data[offset] != 255:
            raise ValueError("Invalid JPEG header")
        marker = data[offset + 1]
        length = struct.unpack_from(">H", data, offset + 2)[0]
        if marker in (192, 193, 194):
            height, width = struct.unpack_from(">HH", data, offset + 5)
            return width, height
        if length < 2:
            raise ValueError("Invalid segment")
        offset += length + 2
    raise ValueError("No image frame")


class PreviewTests(unittest.TestCase):
    def test_eight_pairs_match_page_language_title_and_image(self):
        self.assertEqual(len(CAT), 8)
        files = {r["file"]: r for r in RECORDS["files"]}
        self.assertEqual(len(files), 16)
        for slug, record in CAT.items():
            raw = []
            for lang in ["zh", "en"]:
                with self.subTest(slug=slug, lang=lang):
                    page = "/notes/" + ("en/" if lang == "en" else "") + slug + "/"
                    d = Document(
                        (ROOT / (page.strip("/") + "/index.html")).read_text(
                            encoding="utf8"
                        )
                    )
                    m = d.meta
                    payload = record[lang]
                    self.assertEqual(d.lang, "en" if lang == "en" else "zh-CN")
                    self.assertEqual(
                        " ".join("".join(d.heading).split()), payload["title"]
                    )
                    self.assertEqual(d.canonical, ORIGIN + page)
                    self.assertEqual(m["og:url"], d.canonical)
                    self.assertEqual(m["og:type"], "article")
                    self.assertEqual(m["og:site_name"], "TTKK-TK")
                    self.assertEqual(
                        m["og:locale"], "en_US" if lang == "en" else "zh_CN"
                    )
                    self.assertEqual(m["twitter:card"], "summary_large_image")
                    for key in ["title", "description"]:
                        self.assertEqual(m["og:" + key], payload[key])
                        self.assertEqual(m["twitter:" + key], payload[key])
                    name = slug + "-" + lang + ".jpg"
                    url = ORIGIN + "/social/cards/" + name
                    self.assertEqual(m["og:image"], url)
                    self.assertEqual(m["og:image:secure_url"], url)
                    self.assertEqual(m["twitter:image"], url)
                    self.assertEqual(m["og:image:alt"], payload["alt"])
                    self.assertEqual(m["twitter:image:alt"], payload["alt"])
                    for value in [
                        payload["title"],
                        payload["description"],
                        payload["alt"],
                    ]:
                        self.assertEqual(
                            bool(re.search(r"[\u3400-\u9fff]", value)), lang == "zh"
                        )
                    data = (ROOT / urlsplit(url).path.lstrip("/")).read_bytes()
                    raw.append(data)
                    self.assertEqual(jpeg_size(data), (1200, 630))
                    self.assertEqual(
                        (m["og:image:width"], m["og:image:height"]), ("1200", "630")
                    )
                    self.assertEqual(m["og:image:type"], "image/jpeg")
                    self.assertEqual(sha256(data).hexdigest(), files[name]["sha256"])
                    self.assertEqual(len(data), files[name]["bytes"])
                    self.assertLess(len(data), 180000)
            self.assertNotEqual(*raw)

    def test_no_bulk_loading_or_cache_members(self):
        for page in [ROOT / "index.html", ROOT / "en/index.html"]:
            html = page.read_text(encoding="utf8")
            referenced_images = re.findall(
                r'<img\b[^>]*\bsrc=["\'][^"\']*/social/cards/[^"\']+', html, re.I
            )
            self.assertLess(len(referenced_images), len(CAT))
        self.assertNotIn(
            "/social/cards/", (ROOT / "pocket/edition.json").read_text(encoding="utf8")
        )
        for path, fingerprint in RECORDS["inputs"].items():
            self.assertEqual(
                sha256((ROOT / path).read_bytes()).hexdigest(), fingerprint
            )

    def test_section_pairs_are_static_and_have_their_own_jpegs(self):
        catalog = json.loads((DIR / "sections.json").read_text(encoding="utf8"))
        manifest = json.loads((DIR / "section-renders.json").read_text(encoding="utf8"))
        records = {item["file"]: item for item in manifest["files"]}
        self.assertEqual(len(catalog), 8)
        self.assertEqual(len(records), len(catalog) * 2)
        self.assertEqual(len({item["sha256"] for item in records.values()}), len(records))
        for key, section in catalog.items():
            for lang in ("zh", "en"):
                with self.subTest(key=key, lang=lang):
                    path = section["path"] + ("en/" if lang == "en" else "")
                    html = (ROOT / path.strip("/") / "index.html").read_text(encoding="utf8")
                    doc = Document(html)
                    title, _, description, alt = section[lang]
                    name = key + "-" + lang + ".jpg"
                    picture = ORIGIN + "/social/cards/" + name
                    self.assertEqual(doc.canonical, ORIGIN + path)
                    self.assertEqual(doc.meta["og:url"], doc.canonical)
                    self.assertEqual(doc.meta["og:type"], section.get("type", "website"))
                    self.assertEqual(doc.meta["og:locale"], "en_US" if lang == "en" else "zh_CN")
                    self.assertEqual(doc.meta["twitter:card"], "summary_large_image")
                    for tag in ["og:", "twitter:"]:
                        self.assertEqual(doc.meta[tag+"title"], title + " · TTKK-TK")
                        self.assertEqual(doc.meta[tag+"description"], description)
                        self.assertEqual(doc.meta[tag+"image:alt"], alt)
                        self.assertEqual(doc.meta[tag+"image"], picture)
                    self.assertEqual(bool(re.search(r"[\u3400-\u9fff]", alt)), lang == "zh")
                    self.assertNotIn("/social/cards/", html.split("</head>", 1)[1])
                    self.assertNotRegex(html, r'<link[^>]+href=["\'][^"\']*/social/cards/')
                    data = (DIR / "cards" / name).read_bytes()
                    self.assertEqual(jpeg_size(data), (1200, 630))
                    self.assertEqual(len(data), records[name]["bytes"])
                    self.assertEqual(sha256(data).hexdigest(), records[name]["sha256"])
                    self.assertLess(len(data), 150_000)


if __name__ == "__main__":
    unittest.main()
