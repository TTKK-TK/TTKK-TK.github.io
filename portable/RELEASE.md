# Release the portable personal site

The **Verify and release the portable personal site** workflow has two entry points:

- To rehearse, choose **Run workflow** on the branch containing the reviewed packaging code. Paste the full 40-character website content SHA into `commit`. The content commit must be an ancestor of the packaging checkout, which must itself be in the history of `main`. A successful run leaves the checksums, all three ZIPs and the native test records available as Actions artifacts for seven days.
- To publish, create a new annotated tag such as `personal-v1.0.0` on the reviewed packaging commit. Include a line `Site-Commit: FULL_40_CHARACTER_WEBSITE_SHA` in the annotation. The tag push runs the same checks. The publication job verifies both the tag object and its packaging commit again before making the GitHub Release public. Release notes identify the site and packaging revisions separately.
- To recover a failed tag run, choose **Run workflow** on `main`. Enter the same `commit` and set `recover` to `personal-vX.Y.Z@FULL_40_CHARACTER_TAG_OBJECT`. The workflow fetches that annotated object into a separate local ref, checks its annotation, and rebuilds and tests using the code at the original tag. An empty `recover` remains a verification-only run. If an unrelated draft or public release already exists, this path stops before changing it.

## What the workflow actually runs

1. The Linux packaging job downloads the three public `offline-v1.1.0` base ZIPs and checks their fixed byte lengths and SHA-256 digests. It builds the personal site from the selected Git tree twice, validates all three new outer SHA-256 entries, and compares the two checksum files.
2. Windows x64, Linux x64 and Apple Silicon macOS each download the exact packaging artifact by ID. Each runner checks its architecture, the complete ZIP manifest, and the embedded site commit before launching its own copy of `Portfolio.exe` or `Portfolio`. Chromium visits the extracted website using the local address printed by the native launcher. The test exercises the package contents on each runner.
3. A completed native test produces a small JSON record with its OS, architecture, original commit, run ID, tested filename, bytes and SHA-256. The publishing job accepts records only from the same workflow run and the exact ZIP bytes. This also supports GitHub’s **Re-run failed jobs** option when the original packaging job already succeeded.
4. For an intended release, an ephemeral token creates a draft in this repository. The REST creation reply identifies the draft by database ID. Each upload uses that ID and the official GitHub asset host. GitHub's uploaded size and SHA-256 must match every local file before publication. A recovery may fill missing assets in a draft with the original tag object, packaging commit and content commit; an unrelated release, unknown asset, changed tag or mismatched digest stops publication. The release uses `make_latest=false` to preserve the site’s existing latest-download links.

The public assets are `TTKK-Site-Demo-windows-x64.zip`, `TTKK-Site-Demo-linux-x64.zip`, `TTKK-Site-Demo-macos-arm64.zip` and `SHA256SUMS`. Unzip one archive into a fresh folder before running the platform launcher. Browser tests on GitHub-hosted runners do not establish code signing, notarization or compatibility with every workstation.

The release job reports two distinct outcomes. `published=true` supplies the public URL and requires a publication timestamp. If the final PATCH returns GitHub’s specific `Resource not accessible by integration (HTTP 403)` response, the job reads the same database ID again and checks the tag and all four hashes. A matching draft yields `published=false`, `awaiting_maintainer=true`, its numeric `draft_id` and its temporary `draft_url`. The Actions summary shows **已核对的草稿，待维护者发布** and a warning. The step confirming a public release is skipped.

A maintainer can open that exact draft, confirm the assets and existing tag, select the **None** release label, and publish. Other API or validation errors still fail the job. Run `node --test portable/publication-status.test.mjs` to exercise both outcomes and the error cases without contacting GitHub.

## Reproduce the native test locally

```sh
node portable/verify-release.mjs bases ./personal-bases
python portable/build.py --base-dir ./personal-bases --site-ref FULL_COMMIT_SHA --out ./personal-dist
node portable/verify-release.mjs archives ./personal-dist
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
node portable/verify-release.mjs native ./personal-dist windows-x64 FULL_COMMIT_SHA ./windows-proof.json
```

Use `linux-x64` or `macos-arm64` for the matching host. Set `PYTHON_BIN`, `PLAYWRIGHT_MODULE` or `BROWSER_BIN` to use existing installations. Native verification writes the proof only after the executable and browser checks succeed. Source assets and desktop executables are never uploaded during a local test.

Packaging revisions containing `portable/smoke-1.1.mjs` also use `jsqr@1.4.0` to decode the actual generated QR image during the native test. This is a test dependency; the three ZIPs contain the packaged website and its runtime resources.

For 1.2, the Linux runner also installs Poppler, Noto CJK and FFmpeg. The native tests generate two six-page A4 books with synthetic long titles and descriptions. Linux must decode the public share link from every rendered page, including its Chinese and English versions. All three platforms check the corresponding on-screen code and half-size poster against the URL. The earlier 1.0 and 1.1 content commits still select their original inputs.
