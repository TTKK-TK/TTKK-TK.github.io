# Between two nodes

[中文](https://ttkk-tk.github.io/routes/) · [English](https://ttkk-tk.github.io/routes/en/)

Seven fictional nodes, ten bidirectional links. The weights in `model.mjs` are assigned one-way delays in milliseconds. The app runs entirely in the browser. Endpoint and closure settings survive a reload, switching languages, or copying the current URL.

| A to G scenario | Closed links | Shortest result |
| --- | --- | --- |
| All links open | — | A–B–D–E–G, 10 ms |
| Detour | EG | A–B–D–F–G, 12 ms |
| Equal routes | DE | A–B–D–F–G and A–B–E–G, both 12 ms |
| Disconnected | EG, FG | No route |

For example, `/routes/en/?from=B&to=G&off=DE,FG` starts at B with two disabled links. The links form an undirected graph. Dijkstra's algorithm settles the least-cost reachable node and stops once the destination is settled. Node IDs break ties in settlement order. All equal-cost predecessors are kept, and the final shortest routes are sorted by their node sequences. The route card always presents the final answer. Stepping back changes the graph and the distance table to the actual intermediate state.

## Checks

```sh
node --test routes/model.test.mjs
node routes/browser-smoke.mjs
```

The independent numerical check enumerates simple paths for all 1,024 link-closure sets and 49 ordered endpoint pairs. The browser suite uses Playwright's Chromium and starts the repository's server on a free port. Use `PLAYWRIGHT_MODULE` or `BROWSER_BIN` for existing local installations, `ROUTES_AXE_FILE` for optional WCAG A/AA scans, and `ROUTES_SCREENSHOTS` for desktop and mobile captures.
