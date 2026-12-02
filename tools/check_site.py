"""Check public page links, fragments, locale pairs and local asset dependencies."""
from __future__ import annotations

import json
import re
from collections import deque
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://ttkk-tk.github.io"
APPS = {"BasinSketch", "ToneWeft", "SlotMosaic", "QueueWeave", "BranchGlass",
        "FolioDelta", "FrameQuarry", "TraceTrellis"}
XML = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9",
       "x": "http://www.w3.org/1999/xhtml"}


class Page(HTMLParser):
    def __init__(self, html: str):
        super().__init__(convert_charrefs=True)
        self.refs: list[str] = []
        self.ids: set[str] = set()
        self.alternate: dict[str, str] = {}
        self.canonical = self.lang = ""
        self.feed(html)

    def handle_starttag(self, tag: str, attrs):
        a = {key: val or "" for key, val in attrs}
        if tag == "html":
            self.lang = a.get("lang", "")
        if a.get("id"):
            if a["id"] in self.ids:
                raise ValueError("Duplicate HTML id: " + a["id"])
            self.ids.add(a["id"])
        if tag in ("a", "link") and a.get("href"):
            self.refs.append(a["href"])
        if tag in ("img", "video", "source", "track", "audio", "script") and a.get("src"):
            self.refs.append(a["src"])
        if a.get("poster"):
            self.refs.append(a["poster"])
        if tag == "link":
            rel = a.get("rel", "").split()
            if "canonical" in rel:
                self.canonical = a.get("href", "")
            if "alternate" in rel and a.get("hreflang"):
                self.alternate[a["hreflang"]] = a["href"]


def filename(path: str) -> Path:
    file = (ROOT / path.lstrip("/")).resolve()
    if not file.is_relative_to(ROOT):
        raise ValueError("Path leaves website: " + path)
    return file / "index.html" if path.endswith("/") or file.is_dir() else file


def check_site() -> tuple[int, int]:
    external_apps = set(APPS)
    for project in json.loads((ROOT / "data/owner-projects.json").read_text(encoding="utf-8")):
        repo = urlsplit(project["source"]).path.strip("/").split("/")
        if len(repo) == 2 and repo[0].lower() == "ttkk-tk" and repo[1].lower() != "ttkk-tk.github.io":
            external_apps.add(repo[1])
    tree = ET.parse(ROOT / "sitemap.xml")
    listed = {}
    for node in tree.findall("s:url", XML):
        url = node.findtext("s:loc", namespaces=XML)
        if not url or not url.startswith(SITE + "/") or url in listed:
            raise ValueError(f"Invalid or duplicate sitemap URL: {url}")
        listed[url] = {item.get("hreflang"): item.get("href")
                       for item in node.findall("x:link", XML)}
    queue = deque([*listed, SITE + "/404.html"])
    visited: set[str] = set()
    pages: dict[str, Page] = {}
    fragments: list[tuple[str, str, str]] = []
    errors: list[str] = []
    while queue:
        url = queue.popleft()
        if url in visited:
            continue
        visited.add(url)
        path = unquote(urlsplit(url).path)
        file = filename(path)
        if not file.is_file():
            errors.append("Missing public file: " + path)
            continue
        refs = []
        if file.suffix == ".html":
            page = Page(file.read_text(encoding="utf-8"))
            pages[url] = page
            refs = page.refs
            if not page.lang:
                errors.append(path + " has no document language")
            if url in listed:
                if page.canonical != url:
                    errors.append(path + " canonical: " + page.canonical)
                for lang, other in listed[url].items():
                    if page.alternate.get(lang) != other:
                        errors.append(path + " hreflang mismatch: " + str(lang))
        elif file.suffix == ".css":
            refs = re.findall(r"url\(\s*['\"]?([^'\")\s]+)", file.read_text(encoding="utf-8"))
        elif file.suffix in (".mjs", ".js"):
            script = file.read_text(encoding="utf-8")
            refs = re.findall(r"""(?:\bfrom\s*|\bimport\s*\(\s*)['"](\.{1,2}/[^'"]+)['"]""", script)
            refs += re.findall(r"""\bnew URL\(\s*['"](\.{1,2}/[^'"]+)['"]\s*,\s*import\.meta\.url""", script)
        for ref in refs:
            full = urlsplit(urljoin(url, ref))
            if full.scheme not in ("http", "https") or full.netloc != "ttkk-tk.github.io":
                continue
            target = unquote(full.path)
            mount = target.strip("/").split("/")[0]
            if mount in external_apps and not filename("/" + mount + "/").is_file():
                continue
            dest = SITE + full.path
            queue.append(dest)
            if full.fragment and not full.fragment.startswith(":~:"):
                fragments.append((url, dest, unquote(full.fragment)))
    for source, dest, anchor in fragments:
        if dest in pages and anchor not in pages[dest].ids:
            errors.append(f"{source} points to absent {dest}#{anchor}")
    if errors:
        raise SystemExit("\n".join(sorted(set(errors))))
    return len(pages), len(visited)


if __name__ == "__main__":
    pages, paths = check_site()
    print(f"Verified {pages} HTML pages and {paths} public pages/assets, including fragments and locale pairs.")
