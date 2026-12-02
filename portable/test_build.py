from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

SPEC = spec_from_file_location(
    "personal_site_builder", Path(__file__).with_name("build.py")
)
builder = module_from_spec(SPEC)
SPEC.loader.exec_module(builder)


class BundleTests(unittest.TestCase):
    def test_only_declared_content_addressed_owner_covers_can_enter(self):
        image = "/assets/owner-projects/" + "a" * 64 + ".png"
        self.assertEqual(builder.owner_covers([{}, {"cover": image}, {"cover": image}]), {image[1:]})
        for name in ["../private.png", "/assets/owner-projects/logo.png", "https://example.org/x.png"]:
            with self.assertRaisesRegex(ValueError, "Invalid public project cover"):
                builder.owner_covers([{"cover": name}])

    def test_latest_download_notice_uses_current_edition_and_preserves_old_download_link(self):
        url = "https://github.com/TTKK-TK/TTKK-TK.github.io/releases/tag/personal-v1.1.0"
        raw = {"lab/index.html": b"<main></main>", "bench/report.mjs": b"export {};",
               "download/index.html": ('<main><a href="' + url + '">1.1</a></main>').encode()}
        page = builder.prepare_site(raw, {}, {})["site/download/index.html"]
        self.assertIn(b'data-local-edition="1.2"', page)
        self.assertIn(url.encode(), page)

    def test_modern_exports_share_public_addresses_and_local_downloads_show_their_snapshot(
        self,
    ):
        pin = "a" * 40
        deck = (
            '<a href="https://ttkk-tk.github.io/score/">demo</a><script type="application/json">{"link":"https://ttkk-tk.github.io/score/","source":"https://github.com/TTKK-TK/BranchGlass/blob/'
            + pin
            + '/recovery/model.mjs"}</script>'
        )
        raw = {
            "lab/index.html": b"<main></main>",
            "show/index.html": deck.encode(),
            "clocks/app.mjs": b"new URL('https://ttkk-tk.github.io/clocks/')",
            "download/studio/en/index.html": b"<main>personal-v1.0.0</main>",
        }
        result = builder.prepare_site(
            raw, {"site/BranchGlass/recovery/model.mjs": b""}, {"BranchGlass": pin}
        )
        self.assertIn(b'href="/score/"', result["site/show/index.html"])
        self.assertIn(b'"link":"/score/"', result["site/show/index.html"])
        self.assertIn(b"https://github.com/", result["site/show/index.html"])
        self.assertEqual(raw["clocks/app.mjs"], result["site/clocks/app.mjs"])
        page = result["site/download/studio/en/index.html"]
        self.assertIn(b'data-local-edition="1.1"', page)
        self.assertIn(b"personal-v1.0.0", page)
        self.assertIn(b"latest public release online", page)

    def test_dynamic_presentation_destinations_are_local(self):
        text = '<script id="deck" type="application/json">{"link":"https://ttkk-tk.github.io/SlotMosaic/"}</script>'
        self.assertIn('{"link":"/SlotMosaic/"}', builder.local_html(text))

    def test_online_identity_and_pinned_source_links(self):
        pin = "a" * 40
        text = (
            '<link rel="canonical" href="https://ttkk-tk.github.io/notes/">'
            '<a href="https://ttkk-tk.github.io/notes/">Notes</a>'
            '<a href="https://github.com/TTKK-TK/BranchGlass/blob/'
            + pin
            + '/recovery/model.mjs">Source</a>'
            '<a href="https://github.com/TTKK-TK/BranchGlass/blob/'
            + ("b" * 40)
            + '/recovery/model.mjs">Other revision</a>'
        )
        result = builder.prepare_site(
            {"index.html": text.encode()},
            {"site/BranchGlass/recovery/model.mjs": b"model"},
            {"BranchGlass": pin},
        )
        changed = result["site/index.html"].decode()
        self.assertIn(
            '<link rel="canonical" href="https://ttkk-tk.github.io/notes/">', changed
        )
        self.assertIn('<a href="/notes/">Notes</a>', changed)
        self.assertIn('<a href="/BranchGlass/recovery/model.mjs">', changed)
        self.assertIn("blob/" + ("b" * 40), changed)

    def test_foreign_references_and_packaged_dependencies(self):
        page = b'<a href="./a/#one">Local</a><a href="https://example.org/manual">Reference</a>'
        result = builder.navigation({"site/index.html": page, "site/a/index.html": b""})
        self.assertEqual(result[0]["from"], ["index.html"])
        with self.assertRaisesRegex(ValueError, "Unresolved local"):
            builder.navigation({"site/index.html": page})
        with self.assertRaisesRegex(ValueError, "Network dependency"):
            builder.navigation(
                {"site/index.html": b'<img src="https://example.org/x.png">'}
            )

    def test_archive_reproducibility_permissions_and_manifest(self):
        with tempfile.TemporaryDirectory() as temp:
            paths = [Path(temp) / (str(i) + ".zip") for i in (1, 2)]
            for path in paths:
                self.assertEqual(
                    builder.archive(
                        path,
                        {"Portfolio": b"launcher", "site/en/index.html": b"hello"},
                        "Portfolio",
                    ),
                    3,
                )
            self.assertEqual(paths[0].read_bytes(), paths[1].read_bytes())
            with zipfile.ZipFile(paths[0]) as z:
                self.assertTrue((z.getinfo("Portfolio").external_attr >> 16) & 0o111)
                self.assertFalse(
                    (z.getinfo("site/en/index.html").external_attr >> 16) & 0o111
                )

    def test_damaged_base_is_rejected_before_extraction(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp) / "base.zip"
            base.write_bytes(b"incomplete")
            with self.assertRaisesRegex(ValueError, "ZIP digest mismatch"):
                builder.assemble(
                    base, "windows-x64", {}, [], "a" * 40, Path(temp) / "result.zip"
                )
            self.assertFalse((Path(temp) / "result.zip").exists())

    def test_pocket_hashes_follow_local_resource_bytes(self):
        edition = {
            "version": "old",
            "bytes": 0,
            "files": [{"path": "index.html", "bytes": 0, "sha256": "old"}],
        }
        site = builder.prepare_site(
            {
                "pocket/index.html": b'<a href="https://ttkk-tk.github.io/">Home</a>',
                "pocket/edition.json": builder.report(edition),
            },
            {},
            {},
        )
        revised = json.loads(site["site/pocket/edition.json"])
        self.assertEqual(
            revised["files"][0]["sha256"],
            builder.digest(site["site/pocket/index.html"]),
        )
        self.assertEqual(revised["bytes"], len(site["site/pocket/index.html"]))
        canonical = json.dumps(revised["files"], separators=(",", ":")).encode()
        self.assertEqual(revised["version"], builder.digest(canonical))


if __name__ == "__main__":
    unittest.main()
