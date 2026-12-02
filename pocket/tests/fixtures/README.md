# Published migration inputs

`published-v1.json.gz` contains the URL-to-SHA-256 tables of two published Pocket editions and their original workers. The Chromium test serves the original HTML, scripts and manifests to install each historical collection normally before exercising the new worker. It verifies each body against the recorded digest before serving it.

| Published commit | Recorded files |
| --- | ---: |
| [abe01db](https://github.com/TTKK-TK/TTKK-TK.github.io/tree/abe01dbf9acefed01f1e77af384752f764e94087/pocket) | 20 |
| [84d72b0](https://github.com/TTKK-TK/TTKK-TK.github.io/tree/84d72b06761e76d6fd8f76fedf659ccbc24cb5ea/pocket) | 21 |

The input paths come from each revision's `pocket/edition.json`, plus that manifest and `pocket/sw.js`. Unique historical text bodies are stored once as base64. Unchanged binary file bodies refer by hash to the checked-in reader assets. The gzipped JSON is test data and is excluded from the public preview routes and offline selections.
