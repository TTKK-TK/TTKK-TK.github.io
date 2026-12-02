"""Check actual Chromium report PDFs against the corresponding offline HTML. Requires pypdf."""
import argparse
import re
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

from pypdf import PdfReader


class PrintedValues(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.values = []
        self.current = None

    def handle_starttag(self, tag, attrs):
        if tag == "code":
            self.current = []

    def handle_data(self, data):
        if self.current is not None:
            self.current.append(data)

    def handle_endtag(self, tag):
        if tag == "code" and self.current is not None:
            self.values.append("".join(self.current))
            self.current = None


def compact(text):
    return re.sub(r"\s+", "", text)


def check(path):
    parser = PrintedValues()
    parser.feed(path.with_suffix(".html").read_text(encoding="utf-8"))
    doc = PdfReader(path)
    pages = []
    for number, page in enumerate(doc.pages, 1):
        width, height = float(page.mediabox.width), float(page.mediabox.height)
        assert abs(width - 595.28) < 2 and abs(height - 841.89) < 2, (path, number, "not A4")
        text = compact(page.extract_text() or "")
        assert text, (path, number, "empty page")
        pages.append(text)
    printed = "".join(pages)
    # Each complete original value must survive print pagination, including 120 arrival times,
    # the 40 path records and SHA-256 strings. Short repeated numbers may occur in other labels.
    for token, count in Counter(map(compact, parser.values)).items():
        assert printed.count(token) >= count, (path, token, count)
    assert "Endofrecord" in printed or "记录到此结束" in printed, (path, "missing footer")
    print(f"{path.name}: {len(pages)} physical A4 pages, {len(parser.values)} readable value fields")


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("directory", type=Path, help="BENCH_REPORT_DIR from the Chromium test")
    directory = args.parse_args().directory
    for name in ("full-zh", "full-en", "canceled-zh", "canceled-en", "difference-en"):
        check(directory / f"{name}.pdf")
