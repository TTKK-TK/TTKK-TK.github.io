"""Verify the distributed EPUBs and compare their prose with the original notes."""
import re
import sys
import zipfile
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
SLUGS = ("saddle", "whistle", "room", "beats", "reflog", "self-time", "figures", "shift")
X = {"h": "http://www.w3.org/1999/xhtml", "o": "http://www.idpf.org/2007/opf",
     "dc": "http://purl.org/dc/elements/1.1/"}
VOID = set("area base br col embed hr img input link meta param source track wbr".split())


class Prose(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack = []
        self.fragments = []
        self.current = None

    def handle_starttag(self, tag, attrs):
        if tag in VOID:
            return
        info = dict(attrs)
        story = (self.stack and self.stack[-1][1]) or "story" in info.get("class", "").split()
        self.stack.append((tag, story))
        if (story and tag in {"p", "li", "h2", "h3"}) or tag == "h1":
            self.current = []

    def handle_data(self, value):
        if self.current is not None:
            self.current.append(value)

    def handle_endtag(self, tag):
        if tag in VOID or not self.stack:
            return
        if tag in {"p", "li", "h1", "h2", "h3"} and self.current is not None:
            self.fragments.append("".join(self.current))
            self.current = None
        self.stack.pop()


def compact(text):
    return re.sub(r"\s+", "", text)


def check(path, lang):
    with zipfile.ZipFile(path) as z:
        first = z.infolist()[0]
        assert first.filename == "mimetype" and first.compress_type == zipfile.ZIP_STORED
        assert z.read(first) == b"application/epub+zip" and z.testzip() is None
        names = set(z.namelist())
        assert len(names) == len(z.infolist()) and all(".." not in PurePosixPath(n).parts for n in names)
        opf = ET.fromstring(z.read("BOOK/package.opf"))
        manifest = {i.get("id"): i.get("href") for i in opf.findall(".//o:manifest/o:item", X)}
        assert set("BOOK/" + f for f in manifest.values()) == names - {"mimetype", "META-INF/container.xml", "BOOK/package.opf"}
        order = [manifest[i.get("idref")] for i in opf.findall(".//o:itemref", X)]
        chapters = ["chapters/" + s + ".xhtml" for s in SLUGS]
        assert order == ["cover.xhtml", "nav.xhtml", *chapters]
        nav = ET.fromstring(z.read("BOOK/nav.xhtml"))
        assert [a.get("href") for a in nav.findall(".//h:nav//h:a", X)] == chapters
        seen = 0
        for slug, chapter in zip(SLUGS, chapters):
            doc = ET.fromstring(z.read("BOOK/" + chapter))
            body = doc.find("h:body", X)
            assert body is not None
            text = compact("".join(body.itertext()))
            src = ROOT / "notes" / ("en" if lang == "en" else "") / slug / "index.html"
            source = Prose()
            source.feed(src.read_text(encoding="utf-8"))
            assert len(source.fragments) >= 3, slug
            for paragraph in source.fragments:
                assert compact(paragraph) in text, (slug, paragraph)
                seen += 1
            for element in doc.iter():
                assert element.tag.rsplit("}", 1)[-1] not in {"script", "input", "button", "iframe"}
                for attr in ("src", "href"):
                    link = element.get(attr)
                    if not link:
                        continue
                    absolute = urlsplit(urljoin("https://book.invalid/BOOK/" + chapter, link))
                    if absolute.hostname != "book.invalid":
                        assert attr == "href" and absolute.scheme == "https", (chapter, link)
                        continue
                    assert absolute.path.lstrip("/") in names, (chapter, link)
                if element.tag == "{"+X["h"]+"}img":
                    assert element.get("alt"), (chapter, "missing image description")
            if slug == "whistle":
                audio = doc.findall(".//h:audio", X)
                assert len(audio) == 2 and all("controls" in a.attrib and "autoplay" not in a.attrib for a in audio)
        print(f"{path.name}: verified the eight chapters, {seen} source paragraphs and headings, local media, links and both audio excerpts.")


if __name__ == "__main__":
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "pocket" / "books"
    for language in ["zh", "en"]:
        check(folder / f"TTKK-TK-notes-{language}.epub", language)
