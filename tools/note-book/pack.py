"""Assemble two script-free EPUB 3 editions from the verified note chapters."""
import hashlib
import json
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
from xml.sax.saxutils import escape

MIME = {".xhtml": "application/xhtml+xml", ".css": "text/css",
        ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg"}
NS = "http://www.w3.org/1999/xhtml"
EPUB = "http://www.idpf.org/2007/ops"


def wrap(lang, title, body):
    return (f'<?xml version="1.0" encoding="utf-8"?>\n'
            f'<html xmlns="{NS}" xmlns:epub="{EPUB}" lang="{lang}" xml:lang="{lang}"><head>'
            f'<title>{escape(title)}</title><link rel="stylesheet" href="book.css"/></head>'
            f'<body>{body}</body></html>\n').encode()


def write_book(root, lang, output, modified):
    en = lang == "en"
    locale = "en" if en else "zh-CN"
    title = "Project field notes · TTKK-TK" if en else "八篇项目手记 · TTKK-TK"
    label = "Contents" if en else "目录"
    chapters = json.loads((root / "chapters.json").read_text(encoding="utf-8"))
    if len(chapters) != 8 or len({c["slug"] for c in chapters}) != 8:
        raise ValueError("Expected the eight original field notes")
    files = {p.relative_to(root).as_posix(): p.read_bytes() for p in root.rglob("*")
             if p.is_file() and p.suffix in MIME}
    links = "".join(f'<li><a href="chapters/{c["slug"]}.xhtml">{escape(c["title"])}</a></li>' for c in chapters)
    note = ("The interactive examples and this edition were developed with AI assistance. "
            "The sources and measurements are linked in each chapter." if en else
            "这些项目和手记使用 AI 辅助开发、整理。每篇末尾都有原始样例、代码或测量方法。")
    files["nav.xhtml"] = wrap(locale, label, f'<nav epub:type="toc" id="toc"><h1>{label}</h1><ol>{links}</ol></nav><p>{note}</p>')
    files["cover.xhtml"] = wrap(locale, title, f'<section epub:type="cover"><h1>{escape(title)}</h1><img src="media/cover.jpg" alt="{escape(title)}"/></section>')
    manifest, identifiers = [], {}
    content = hashlib.sha256()
    for index, (path, data) in enumerate(sorted(files.items())):
        content.update(path.encode() + b"\0" + data)
        if path.endswith(".xhtml"):
            ET.fromstring(data)
        ident = f"res{index}"
        identifiers[path] = ident
        prop = {"nav.xhtml": ' properties="nav"', "media/cover.jpg": ' properties="cover-image"'}.get(path, "")
        manifest.append(f'<item id="{ident}" href="{path}" media-type="{MIME[Path(path).suffix]}"{prop}/>')
    order = ["cover.xhtml", "nav.xhtml"] + [f'chapters/{c["slug"]}.xhtml' for c in chapters]
    spine = "".join(f'<itemref idref="{identifiers[name]}"/>' for name in order)
    # Editorial timestamp for this edition. Content digests give changed
    # editions distinct identifiers even when a reader retains the old file.
    metadata = (f'<dc:identifier id="book-id">ttkk-field-notes-{lang}-{content.hexdigest()}</dc:identifier>'
                f'<dc:title>{escape(title)}</dc:title><dc:creator>TTKK-TK</dc:creator><dc:language>{locale}</dc:language>'
                f'<meta property="dcterms:modified">{modified}</meta>')
    package = ('<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" '
               'xmlns:dc="http://purl.org/dc/elements/1.1/" version="3.0" unique-identifier="book-id">'
               f'<metadata>{metadata}</metadata><manifest>{"".join(manifest)}</manifest>'
               f'<spine>{spine}</spine></package>')
    container = ('<?xml version="1.0" encoding="utf-8"?><container version="1.0" '
                 'xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles>'
                 '<rootfile full-path="BOOK/package.opf" media-type="application/oebps-package+xml"/>'
                 '</rootfiles></container>')
    payload = {"mimetype": b"application/epub+zip", "META-INF/container.xml": container.encode(),
               "BOOK/package.opf": package.encode(), **{"BOOK/" + f: b for f, b in sorted(files.items())}}
    temp = output.with_suffix(".partial")
    try:
        with zipfile.ZipFile(temp, "w") as book:
            for name, data in payload.items():
                entry = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
                mode = zipfile.ZIP_STORED if name == "mimetype" else zipfile.ZIP_DEFLATED
                book.writestr(entry, data, compress_type=mode, compresslevel=9)
        temp.replace(output)
    finally:
        temp.unlink(missing_ok=True)
    print(f"{output.name}: {len(chapters)} chapters, {len(payload)} entries, {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    write_book(Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3]), sys.argv[4])
