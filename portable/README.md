# The personal site, offline

**复核公开下载。** 在仓库根目录运行 `node portable/check-public.mjs`，即可核对三个版本、九个 ZIP 的公开发行信息和校验清单。加 `--bytes 1.2.0` 会把该版本三个 ZIP 的响应逐块算出 SHA-256。只需 Node.js 22 或更新版，无需登录。[Public verification commands and results](RELEASE.md#check-the-public-downloads)

Unzip the entire platform archive into a new folder. On Windows x64 double-click **Portfolio.exe**. On Linux x64 or Apple silicon run `./Portfolio` in the extracted folder. The native launcher serves the site on a random port on `127.0.0.1` and opens the default browser. Leave its window open during the demo. Press Ctrl+C to stop it.

The browser runs the bilingual portfolio, all eight field notes, both captioned films, the terrain, rain, routing and print experiments, and the eight pinned tools from that folder. The Word comparison runs its bundled Python runtime locally and exports a real review DOCX. Optional features present in the pinned website commit are listed in `SOURCES.json`. The pocket reader continues to verify the bytes in its own edition manifest.

[Personal edition 1.1](1.1.md) additionally includes the six-experiment gallery, sample atlas, independent replay bench, source-code walkthroughs, selective eight-note pocket reader and portable presentation exports. Its [additive input list](site-1.1-files.json) operates only on a complete matching Git tree. The 1.0 layout and its archive checksums remain reproducible from the earlier pinned tree.

[Edition 1.2](1.2.md) packages the six-case reproduction bench and its offline review record, scannable long posters and print layouts, independently decodable atlas SVGs and H.264 copies of both films. It has a separate [public file list](site-1.2-files.json).

## Inputs and contents

The build uses the three **published** base ZIPs from the [offline-v1.1.0 release](https://github.com/TTKK-TK/TTKK-TK.github.io/releases/tag/offline-v1.1.0). Each provides its native launcher, eight complete tool directories, runtime and third-party notices. A different Git commit supplies the personal pages. [site-files.json](site-files.json) names every admitted website file and feature group. Local changes and scratch directories are outside the Git object read used by the builder.

| Platform | Expected base ZIP SHA-256 |
| --- | --- |
| Windows x64 | `f2821372556045f0ec8e953d66705074be17178b81fe64f52abe315b03f49fc6` |
| Linux x64 | `69fac83a20c6ce3ead9d2b19380a4c1b19df3f4883745a34a544fd3366fcc52a` |
| macOS ARM64 | `8bde5d8f8a857d148b993af83c1c77465a42efdf40443c6baebc2334c4cb1dda` |

The following files appear in each new ZIP.

| File | What to check |
| --- | --- |
| `START.txt` | Bilingual launch instructions |
| `SOURCES.json` | Personal-site commit, tool revisions, launcher base digest and bundled runtime |
| `BASE-SOURCES.json` | Exact source record from the published base |
| `CONTENTS.json` | Source and bundle digests of every site file and the paths of the eight preserved applications |
| `LINKS.json` | External destinations in HTML links and JSON records, their referring pages, and the publication identifiers retained online |
| `SHA256SUMS` | SHA-256 for each archive member except this checksum list itself |

Interactive navigation to the published site's own pages points to the local server. Source links that identify a bundled tool file at its pinned revision can also open locally. External repositories, hosted CI runs and downloads of other releases still require a connection. The checks page displays its bundled snapshot. Canonical metadata, Atom identifiers and PDF-embedded links retain their public publication addresses.

## Build from local files

Use Python 3.11 or later and Git. Put the three original `TTKK-Portfolio-{platform}.zip` files in one cache directory. No network or Go toolchain is needed during assembly.

```sh
python portable/build.py --base-dir ./base-cache --site-ref FULL_40_CHARACTER_COMMIT --out ./site-demo-release
python offline/verify_zip.py ./site-demo-release/TTKK-Site-Demo-windows-x64.zip --extract ./new-demo-folder
python portable/test_build.py
```

The output directory must be new. Pass `--platform windows-x64`, `linux-x64` or `macos-arm64` to build just one target from its own base ZIP. The default builds all three and writes a separate outer checksum list. No Git tag or old release is changed by these commands.

## Exercise the extracted package

With Playwright and Chromium installed, run the smoke check against the actual executable and its sibling site directory. The check starts the native launcher, blocks non-loopback access, rotates the home terrain, follows the western drainage route, plays both films and their native VTT tracks, and runs the eight tools. It compares two real pairs of DOCX files and checks the exported review against the bundled expected bytes.

```sh
node portable/smoke.mjs ./new-demo-folder/Portfolio.exe ./new-demo-folder/site
```

Unix targets use `Portfolio`. The runner accepts `PLAYWRIGHT_MODULE` and `BROWSER_BIN` for an existing browser installation. Platform-specific execution evidence is recorded by the release workflow. Cross-platform assembly alone verifies archive contents and cannot establish execution on another operating system.

The 1.1 browser checks also need the independent test decoder `jsqr@1.4.0` (or set `JSQR_MODULE` to its browser script). No decoder is added to the shipped bundle. Setting `PORTABLE_EVIDENCE_DIR` retains the actual bench report, QR PNG, standalone HTML and print PDF. If `PORTABLE_PDFTOPPM_BIN` is provided as well, the runner rasterizes the resulting PDF and separately decodes its QR.
