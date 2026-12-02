# TTKK-TK · Personal website

[Open the website](https://ttkk-tk.github.io/en/) · [中文主页](https://ttkk-tk.github.io/) · [中文 README](README.md)

[![The TTKK-TK homepage with a relief built from stacked contour lines](assets/personal/share-en.jpg)](https://ttkk-tk.github.io/en/)

One 57 × 57 height field becomes a watershed, a printable relief and a four-bar score. The network experiments have their own inputs to change. Close link D–E and two different routes from A to G both take 12 milliseconds. [Interactive lab](https://ttkk-tk.github.io/lab/en/) · [Reproduction Bench](https://ttkk-tk.github.io/bench/en/)

## Explore or present the work

- **Share a selection.** Choose projects and put them in order in the [showcase editor](https://ttkk-tk.github.io/show/en/), or download an [illustrated one-page PDF](https://ttkk-tk.github.io/brief/en/) with working links.
- **Follow the evidence.** The [directory](https://ttkk-tk.github.io/en/work/) links to eight working tools. The [project notes](https://ttkk-tk.github.io/notes/en/) let you replay a specific change in each one. The [build log](https://ttkk-tk.github.io/log/en/) points to the exact source revisions.
- **Explore the implementation.** The [terrain performance study](https://ttkk-tk.github.io/log/terrain/en/) includes all 94 timing observations and a comparison you can rerun in your browser. The [WebAssembly directory](https://ttkk-tk.github.io/en/work/?q=WebAssembly#projects) opens with the matching tools already selected.
- **Present offline.** Extract the [Windows x64 site bundle (26.84 MB)](https://github.com/TTKK-TK/TTKK-TK.github.io/releases/download/personal-v1.2.0/TTKK-Site-Demo-windows-x64.zip) and open `Portfolio.exe`. Version 1.2 includes six labs, two captioned films, eight notes, eight tools plus experiment records, PNG posters and portable showcase booklets. [All platforms and checksums](https://github.com/TTKK-TK/TTKK-TK.github.io/releases/tag/personal-v1.2.0) · [Native verification on three operating systems](https://github.com/TTKK-TK/TTKK-TK.github.io/actions/runs/46962073507)

## Work on the site

Use Node.js 22 or later. Run `npm start` and open <http://127.0.0.1:4179>. Run `npm run studio` to edit the bilingual introduction, add a project, write a build note or select and order one to three homepage features. Preview both languages and save locally. In GitHub Desktop, review the changed files, commit to `main`, then push. The public site updates when GitHub Pages finishes deploying.

[Local editor guide (Chinese)](tools/studio/README.md) · [Profile and featured selection](data/profile.json) · [Owner project catalog](data/owner-projects.json)

```sh
npm ci
npx playwright install chromium
npm run check
npm test
npm run test:browser
```

These projects were developed with AI assistance. Measurements refer to published fixtures and tests. [Accessibility checks](docs/ACCESSIBILITY.md) · [Offline build](portable/README.md) · [Font license](assets/personal/bricolage-LICENSE.txt)
