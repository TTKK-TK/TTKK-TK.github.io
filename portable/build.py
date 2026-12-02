"""Build a deterministic offline personal site from an exact local Git tree and published base ZIPs."""

import argparse
from collections import defaultdict
from hashlib import file_digest, sha256
from html.parser import HTMLParser
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tarfile
import tempfile
from urllib.parse import unquote, urljoin, urlsplit
import zipfile

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
sys.path.insert(0, str(REPO / "offline"))
from verify_zip import verify  # noqa: E402 - use the verified 1.1 archive reader
from build import checked_relative  # noqa: E402

HOST = "ttkk-tk.github.io"
BASE_TAG = "offline-v1.1.0"
BASE = {
    "windows-x64": "f2821372556045f0ec8e953d66705074be17178b81fe64f52abe315b03f49fc6",
    "linux-x64": "69fac83a20c6ce3ead9d2b19380a4c1b19df3f4883745a34a544fd3366fcc52a",
    "macos-arm64": "8bde5d8f8a857d148b993af83c1c77465a42efdf40443c6baebc2334c4cb1dda",
}
APP_NAMES = {
    "SlotMosaic",
    "ToneWeft",
    "BasinSketch",
    "FrameQuarry",
    "BranchGlass",
    "TraceTrellis",
    "FolioDelta",
    "QueueWeave",
}
MAX_PAYLOAD = 96 * 1024**2
PROHIBITED = re.compile(
    r"(?:[a-z]:[\\/](?:users|agent工作区)[\\/]|/users/[^/\s]+/|-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{28,})",
    re.I,
)


def digest(data):
    return sha256(data).hexdigest()


def report(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()


def git(*args):
    return subprocess.check_output(["git", "-C", str(REPO), *args])


def owner_covers(records):
    names = set()
    for record in records:
        cover = record.get("cover")
        if cover is None:
            continue
        if not isinstance(cover, str) or not re.fullmatch(
            r"/assets/owner-projects/[0-9a-f]{64}\.png", cover
        ):
            raise ValueError("Invalid public project cover in the pinned catalogue.")
        names.add(cover[1:])
    return names


def read_site(revision):
    if (
        not re.fullmatch("[0-9a-f]{40}", revision)
        or git("rev-parse", "--verify", revision + "^{commit}").decode().strip()
        != revision
    ):
        raise ValueError(
            "Pass the complete 40-character SHA of a local portfolio commit."
        )
    listed = set(
        git("ls-tree", "-r", "--name-only", "-z", revision).decode().split("\0")
    )
    rules = json.loads((HERE / "site-files.json").read_text(encoding="utf-8"))
    names = set(rules["required"])
    features = []
    for name, group in rules["features"].items():
        if name + "/index.html" in listed:
            features.append(name)
            names.update(group)
    modern = json.loads((HERE / "site-1.1-files.json").read_text(encoding="utf-8"))
    if modern["trigger"] in listed:
        names.update(modern["required"])
        features.extend(["lab", "score", "clocks", "atlas", "bench", "code"])
    latest = json.loads((HERE / "site-1.2-files.json").read_text(encoding="utf-8"))
    covers = set()
    if latest["trigger"] in listed:
        names.update(latest["required"])
        covers = owner_covers(json.loads(git("show", revision + ":data/owner-projects.json")))
        names.update(covers)
    absent = names - listed
    if absent:
        raise ValueError(
            "Pinned website is missing declared public files: "
            + ", ".join(sorted(absent))
        )
    for f in names:
        checked_relative(f)
        forbidden = {"node_modules", "logs", "cache", "tests", "reports", "scratch"}
        if any(
            p.lower() in forbidden for p in PurePosixPath(f).parts[:-1]
        ) or f.lower().endswith(("agents.md", ".test.mjs")):
            raise ValueError("Non-public input: " + f)
    archive = git("archive", "--format=tar", revision, "--", *sorted(names))
    if len(archive) > MAX_PAYLOAD:
        raise ValueError("Unexpectedly large website tree.")
    out = {}
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:") as source:
        for entry in source:
            if entry.isdir():
                continue
            if not entry.isfile() or entry.name not in names or entry.name in out:
                raise ValueError("Unexpected Git member: " + entry.name)
            data = source.extractfile(entry).read()
            if entry.name in covers and digest(data) != PurePosixPath(entry.name).stem:
                raise ValueError("Public project cover digest mismatch: " + entry.name)
            if entry.name.endswith(
                (
                    ".mjs",
                    ".js",
                    ".css",
                    ".html",
                    ".json",
                    ".xml",
                    ".txt",
                    ".csv",
                    ".svg",
                )
            ) and PROHIBITED.search(data.decode("utf-8-sig")):
                raise ValueError(
                    "Private machine detail in release file: " + entry.name
                )
            out[entry.name] = data
    if set(out) != names:
        raise ValueError("Git archive omitted an admitted file.")
    return out, features


class Links(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.values = []

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        for key in ("href", "src", "poster", "action", "data"):
            value = d.get(key)
            if not value:
                continue
            if tag == "link" and "canonical" in d.get("rel", "").split():
                continue
            if tag == "link" and "hreflang" in d:
                continue
            self.values.append((tag, key, value))

    handle_startendtag = handle_starttag


def local_html(text):
    # Canonical IDs and social metadata describe the published document. Only
    # functional links/resource URLs are made relative to the loopback origin.
    def tag(match):
        value = match[0]
        if value.lower().startswith("<meta"):
            return value
        if value.lower().startswith("<link") and re.search(
            r'\b(?:rel=["\']canonical|hreflang=)', value, re.I
        ):
            return value
        return re.sub(
            r'((?:href|src|poster|action|data)\s*=\s*["\'])https://ttkk-tk\.github\.io(?=/|["\'])',
            r"\1",
            value,
            flags=re.I,
        )

    markup = re.sub(
        r"<(?:a|link|script|source|track|img|video|audio|iframe|form|object|meta)\b[^>]*>",
        tag,
        text,
        flags=re.I | re.S,
    )
    # The presentation builder reads its live destinations from inline JSON.
    return re.sub(
        r'(<script\b[^>]*\btype=["\']application/json["\'][^>]*>)(.*?)(</script\s*>)',
        lambda m: m[1] + m[2].replace("https://ttkk-tk.github.io/", "/") + m[3],
        markup,
        flags=re.I | re.S,
    )


def prepare_site(raw, inherited, pins):
    files = {}
    modern = "lab/index.html" in raw
    edition = "1.2" if "bench/report.mjs" in raw else "1.1"
    for path, data in raw.items():
        if path.endswith(".html"):
            html = local_html(data.decode("utf-8"))

            def asset(match):
                repo, ref, relative = match.groups()
                if repo not in APP_NAMES or ref not in ("main", pins.get(repo)):
                    return match[0]
                return (
                    "/" + repo + "/" + relative
                    if "site/" + repo + "/" + unquote(relative) in inherited
                    else match[0]
                )

            source_url = r"https://github\.com/TTKK-TK/([A-Za-z]+)/blob/([a-z0-9]+)/([^\s\"#?<>]+)"
            if modern:
                # A real HTML link may open a bundled source file. Inline deck
                # JSON also contains source links used in exported public handouts.
                html = re.sub(
                    r'\bhref=(["\'])([^"\']+)\1',
                    lambda m: "href=" + m[1] + re.sub(source_url, asset, m[2]) + m[1],
                    html,
                )
                if path in {
                    "download/index.html",
                    "download/en/index.html",
                    "download/studio/index.html",
                    "download/studio/en/index.html",
                }:
                    en = "/en/" in path
                    notice = (
                        f"You are running the personal site locally, offline edition {edition}. The download records below were captured when this copy was built. "
                        if en
                        else f"你正在本机运行整站离线演示版 {edition}。下方下载记录来自打包时的网站。"
                    )
                    link = (
                        "Check the latest public release online"
                        if en
                        else "联网查看最新公开发行"
                    )
                    banner = (
                        f'<aside role="note" data-local-edition="{edition}"><p>'
                        + notice
                        + '<a href="https://github.com/TTKK-TK/TTKK-TK.github.io/releases">'
                        + link
                        + " ↗</a></p></aside>"
                    )
                    html, n = re.subn(
                        r"<main\b[^>]*>", lambda m: m[0] + banner, html, count=1
                    )
                    if n != 1:
                        raise ValueError(
                            "Offline download notice has no insertion point: " + path
                        )
            else:
                html = re.sub(source_url, asset, html)
            if path in {"checks/index.html", "checks/en/index.html"}:
                # This offline evidence page includes its complete static record.
                html = re.sub(
                    r'<script\b[^>]*src=["\'][^"\']*app\.mjs["\'][^>]*>\s*</script>',
                    "",
                    html,
                    flags=re.I,
                )
            data = html.encode()
        elif (
            path.endswith((".mjs", ".js", ".css", ".json"))
            and path != "pocket/edition.json"
        ):
            if not modern or path == "checks/model.mjs":
                data = data.replace(b"https://ttkk-tk.github.io/", b"/")
        files["site/" + path] = data
    # Atom entry IDs, self links, canonical metadata and PDFs retain their online
    # publication identifiers. The pocket copy validates its actual local bytes.
    prefix = "site/pocket/"
    if prefix + "edition.json" in files:
        edition = json.loads(files[prefix + "edition.json"])
        for f in edition["files"]:
            body = files[prefix + str(checked_relative(f["path"]))]
            f["bytes"] = len(body)
            f["sha256"] = digest(body)
        compact = json.dumps(
            edition["files"], ensure_ascii=False, separators=(",", ":")
        ).encode()
        edition["version"] = digest(compact)
        edition["bytes"] = sum(e["bytes"] for e in edition["files"])
        files[prefix + "edition.json"] = report(edition)
    return files


def classify(url):
    s = urlsplit(url)
    if "/releases/" in s.path or s.path.endswith((".zip", ".tgz")):
        return "published download or release"
    if "/actions/" in s.path:
        return "hosted verification"
    if s.hostname == "github.com" or s.hostname == "raw.githubusercontent.com":
        return "GitHub source, issue, or profile"
    return "external documentation or service"


def navigation(site):
    external = defaultdict(set)
    missing = set()
    for path, data in site.items():
        if not path.endswith(".html"):
            continue
        scan = Links()
        scan.feed(data.decode("utf-8-sig"))
        for tag, attr, value in scan.values:
            if value.startswith(("#", "data:", "blob:", "mailto:", "about:")):
                continue
            resolved = urlsplit(
                urljoin("https://" + HOST + "/" + path.removeprefix("site/"), value)
            )
            if resolved.hostname != HOST:
                if resolved.scheme not in {"http", "https"}:
                    continue
                if tag != "a":
                    raise ValueError("Network dependency in " + path + ": " + value)
                external[value].add(path.removeprefix("site/"))
                continue
            target = unquote(resolved.path.lstrip("/"))
            candidate = "site/" + target
            if (
                candidate not in site
                and candidate.rstrip("/") + "/index.html" not in site
            ):
                missing.add(path + " -> " + resolved.path)
    if missing:
        raise ValueError(
            "Unresolved local page or resource:\n" + "\n".join(sorted(missing))
        )
    return [
        {"url": url, "kind": classify(url), "from": sorted(pages)}
        for url, pages in sorted(external.items())
    ]


def data_references(site):
    result = defaultdict(set)

    def collect(value, path):
        if isinstance(value, dict):
            for item in value.values():
                collect(item, path)
        elif isinstance(value, list):
            for item in value:
                collect(item, path)
        elif isinstance(value, str) and re.fullmatch(r"https?://[^\s<>]+", value):
            if urlsplit(value).hostname != HOST:
                result[value].add(path)

    for filename, data in site.items():
        if filename.endswith(".json") and not filename.startswith(
            "site/FolioDelta/vendor/"
        ):
            collect(json.loads(data), filename.removeprefix("site/"))
    return [
        {"url": u, "kind": classify(u), "from": sorted(paths)}
        for u, paths in sorted(result.items())
    ]


def archive(output, files, executable):
    files = dict(files)
    files["SHA256SUMS"] = "".join(
        digest(b) + "  " + n + "\n" for n, b in sorted(files.items())
    ).encode()
    with zipfile.ZipFile(
        output, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=9
    ) as z:
        for name, body in sorted(files.items()):
            checked_relative(name)
            item = zipfile.ZipInfo(name, (2020, 1, 1, 0, 0, 0))
            item.create_system = 3
            item.external_attr = (0o100755 if name == executable else 0o100644) << 16
            z.writestr(item, body, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    return verify(output)


def assemble(base_zip, target, raw, features, revision, out):
    with base_zip.open("rb") as f:
        actual = file_digest(f, "sha256").hexdigest()
    if actual != BASE[target]:
        raise ValueError("Published 1.1 ZIP digest mismatch for " + target)
    if verify(base_zip) != 275:
        raise ValueError("Unexpected 1.1 member count.")
    with zipfile.ZipFile(base_zip) as z:
        content = {
            m.filename: z.read(m) for m in z.infolist() if m.filename != "SHA256SUMS"
        }
    apps = {
        p.split("/")[1] for p in content if p.startswith("site/") and p.count("/") > 1
    } & APP_NAMES
    if apps != APP_NAMES:
        raise ValueError("The eight base applications are required.")
    exe = "Portfolio.exe" if target == "windows-x64" else "Portfolio"
    base_inventory = content["SOURCES.json"]
    inventory = json.loads(base_inventory)
    content["BASE-SOURCES.json"] = base_inventory
    by_name = {e["repository"]: e for e in inventory["repositories"]}
    site = prepare_site(
        raw, content, {repo: item["commit"] for repo, item in by_name.items()}
    )
    home = by_name["TTKK-TK.github.io"]
    home.update(
        {
            "commit": revision,
            "tree": "https://github.com/TTKK-TK/TTKK-TK.github.io/tree/" + revision,
        }
    )
    home["adapted"] = [
        {
            "file": p,
            "sourceSha256": digest(b),
            "bundleSha256": digest(site["site/" + p]),
        }
        for p, b in sorted(raw.items())
        if b != site["site/" + p]
    ]
    inventory["personal_site"] = {
        "repository": "TTKK-TK.github.io",
        "commit": revision,
        "optional_features": features,
    }
    if "lab/index.html" in raw:
        inventory["personal_site"].update(
            {
                "edition": "1.2" if "bench/report.mjs" in raw else "1.1",
                "experiments": [
                    "field",
                    "routes",
                    "prints",
                    "jitter",
                    "score",
                    "clocks",
                ],
                "additional_local_pages": [
                    "atlas",
                    "bench",
                    "code",
                    "show",
                    "pocket",
                    "download/studio",
                ],
                "online_only": [
                    "public social preview images",
                    "hosted source links and downloads",
                    "public URLs carried by shared QR and exported documents",
                ],
            }
        )
    if "bench/report.mjs" in raw:
        inventory["personal_site"]["bench_cases"] = [
            "water", "routes", "audio", "print", "score", "clocks"
        ]
    inventory["base_release"] = {
        "tag": BASE_TAG,
        "platform": target,
        "archive_sha256": actual,
    }
    content["SOURCES.json"] = report(inventory)
    content.update(site)
    hosted = {k: b for k, b in content.items() if k.startswith("site/")}
    links = navigation(hosted)
    content["LINKS.json"] = report(
        {
            "online_metadata": [
                "canonical and social metadata",
                "Atom IDs and absolute publication links",
                "embedded links inside source PDFs",
            ],
            "external_links": links,
            "external_references_in_json": data_references(hosted),
        }
    )
    content["CONTENTS.json"] = report(
        {
            "website_files": [
                {
                    "path": p,
                    "source_sha256": digest(src),
                    "packaged_sha256": digest(site["site/" + p]),
                }
                for p, src in sorted(raw.items())
            ],
            "fixed_applications": sorted(apps),
            "base_members_identical": [
                p for p in sorted(hosted) if p.split("/")[1] in apps
            ],
        }
    )
    content["START.txt"] = (
        "TTKK-TK 个人站离线演示版 / Offline site demo\n\n"
        + "解压整个 ZIP。在 Windows 双击 Portfolio.exe；在 Linux 或 Mac 运行 ./Portfolio。保留启动器窗口，结束后按 Ctrl+C。\n"
        + "Extract the whole archive and open "
        + exe
        + ". Keep the launcher running. Ctrl+C stops it.\n"
        + "首页、双语手记和短片、互动实验、作品册及八个工具（含 Word 对照）均从 127.0.0.1 打开。\n"
        + "Source repositories, external releases and hosted CI links require Internet access. LINKS.json lists each destination and referring page.\n"
        + "SOURCES.json records exact revisions. CONTENTS.json lists packaged site files. SHA256SUMS covers all files other than itself.\n"
        + "Public website source: https://github.com/TTKK-TK/TTKK-TK.github.io/commit/"
        + revision
        + "\n"
    ).encode()
    return archive(out, content, exe)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--base-dir", type=Path, required=True)
    ap.add_argument("--site-ref", required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--platform", choices=["all", *BASE], default="all")
    args = ap.parse_args()
    out = args.out.resolve()
    if out.exists():
        ap.error("Output must be a new directory.")
    out.parent.mkdir(parents=True, exist_ok=True)
    raw, features = read_site(args.site_ref)
    targets = sorted(BASE) if args.platform == "all" else [args.platform]
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        ready = Path(tmp) / "ready"
        ready.mkdir()
        sums = []
        for target in targets:
            path = ready / ("TTKK-Site-Demo-" + target + ".zip")
            count = assemble(
                args.base_dir / ("TTKK-Portfolio-" + target + ".zip"),
                target,
                raw,
                features,
                args.site_ref,
                path,
            )
            with path.open("rb") as src:
                sha = file_digest(src, "sha256").hexdigest()
            sums.append(sha + "  " + path.name + "\n")
            print(target, count, "members", path.stat().st_size, "bytes", sha)
        (ready / "SHA256SUMS").write_bytes("".join(sums).encode())
        ready.rename(out)


if __name__ == "__main__":
    main()
