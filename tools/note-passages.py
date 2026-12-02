"""Build the local search index from the actual paragraphs on both journal sites."""
import argparse
import json
import re
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
        "param", "source", "track", "wbr"}


class Stories(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.sections = []
        self.anchors = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        if tag in VOID:
            return
        a = dict(attrs)
        parent = self.stack[-1] if self.stack else ("", False, None, None)
        within = parent[1] or "story" in (a.get("class") or "").split()
        section, capture = parent[2:]
        if within and tag == "section":
            section = {"id": "", "title": "", "text": ""}
            self.sections.append(section)
        if section is not None and tag == "h2":
            section["id"] = a.get("id") or "reading-" + str(len(self.sections))
            if "id" not in a:
                self.anchors.append((*self.getpos(), self.get_starttag_text(), section["id"]))
            capture = "title"
        elif section is not None and tag == "p":
            section["text"] += " "
            capture = "text"
        self.stack.append((tag, within, section, capture))

    def handle_startendtag(self, tag, attrs):
        if tag not in VOID:
            self.handle_starttag(tag, attrs)
            self.handle_endtag(tag)

    def handle_data(self, text):
        if self.stack:
            _, _, section, capture = self.stack[-1]
            if section is not None and capture:
                section[capture] += text

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                return


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    passages = {}
    for page in sorted((ROOT / "notes").rglob("index.html")):
        source = page.read_text(encoding="utf-8")
        story = Stories(source)
        if not story.sections:
            continue
        if story.anchors:
            if args.check:
                raise SystemExit(f"Missing heading anchors in {page.relative_to(ROOT)}")
            lines = source.splitlines(keepends=True)
            for row, col, tag, anchor in reversed(story.anchors):
                pos = sum(map(len, lines[:row - 1])) + col + len(tag) - 1
                source = source[:pos] + f' id="{anchor}"' + source[pos:]
            page.write_text(source, encoding="utf-8", newline="\n")
        for section in story.sections:
            for key in ("title", "text"):
                section[key] = re.sub(r"\s+", " ", section[key]).strip()
                if not section[key]:
                    raise SystemExit(f"Missing {key} in {page}: {section['id']}")
        href = "/" + page.parent.relative_to(ROOT).as_posix() + "/"
        passages[href] = story.sections
    output = ROOT / "data" / "note-passages.json"
    content = json.dumps(passages, indent=2, ensure_ascii=False) + "\n"
    if args.check:
        if output.read_text(encoding="utf-8") != content:
            raise SystemExit("Run python tools/note-passages.py to rebuild article search.")
    else:
        output.write_text(content, encoding="utf-8", newline="\n")
    print(f"{len(passages)} articles, {sum(map(len, passages.values()))} searchable sections.")


if __name__ == "__main__":
    main()
