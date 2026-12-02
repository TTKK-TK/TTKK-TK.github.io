import "./plan.js";
const C = globalThis.PocketPlan,
  en = document.documentElement.lang === "en";
const t = (z, e) => (en ? e : z),
  $ = (id) => document.getElementById(id);
const base = new URL("/pocket/", location.origin).href;
const pageSlug = document.body.dataset.pocket || "";
const number = new Intl.NumberFormat(en ? "en" : "zh-CN");
const noteCount = (n) => n + t(" 篇", n === 1 ? " note" : " notes");
const measured = (n) => number.format(n) + t(" 字节", " bytes");
const picks = [...document.querySelectorAll("[data-pick]")],
  rows = [...document.querySelectorAll("[data-entry]")];
let current = null,
  edition = null,
  registration = null,
  busy = false,
  dirty = false,
  available = false;
let catalogueReachable = null;
const networkAvailable = () => navigator.onLine && catalogueReachable !== false;
const selected = () =>
  picks.filter((el) => el.checked).map((el) => el.dataset.pick);
const setPicks = (slugs) =>
  picks.forEach((el) => {
    el.checked = slugs.includes(el.dataset.pick);
  });
function normalizeState(state) {
  if (!state) return null;
  return {
    ...state,
    slugs: state.slugs || C.starter,
    legacy: state.legacy ?? !state.slugs,
  };
}
function status(msg) {
  if ($("status")) $("status").textContent = msg;
}
function paint() {
  const saved = current?.slugs || [],
    online = networkAvailable();
  document.body.dataset.pocketConnection = !online
    ? "offline"
    : catalogueReachable === null
      ? "checking"
      : "online";
  if (pageSlug) {
    $("article-state").textContent = saved.includes(pageSlug)
      ? t("这篇已保存在本机。", "This note is saved on this device.")
      : t(
          "这篇尚未加入本机副本。",
          "This note has not been saved on this device.",
        );
    return;
  }
  const selection = selected(),
    manifest = !online && current?.manifest ? current.manifest : edition;
  const summary =
    manifest && selection.length ? C.select(manifest, selection) : null;
  for (const row of rows) {
    const slug = row.dataset.entry,
      link = row.querySelector(".note-card"),
      local = saved.includes(slug);
    const mark = row.querySelector(".availability");
    mark.textContent = local
      ? t("本机已保存", "Saved on device")
      : t("仅在线", "Online only");
    row.dataset.local = String(local);
    if (!local && !online) {
      link.setAttribute("aria-disabled", "true");
      link.tabIndex = -1;
    } else {
      link.removeAttribute("aria-disabled");
      link.removeAttribute("tabindex");
    }
  }
  const details = summary
    ? noteCount(selection.length) + " · " + measured(summary.bytes)
    : t("请选择至少一篇。", "Select at least one note.");
  $("edition-size").textContent =
    selection.length && !edition
      ? t("联网后可计算所选大小。", "Connect to measure this selection.")
      : details;
  const mayTrim =
    !online &&
    dirty &&
    current?.manifest &&
    selection.every((s) => saved.includes(s));
  $("save").disabled =
    busy ||
    !available ||
    !manifest ||
    !selection.length ||
    (!online && !mayTrim);
  $("save").textContent = mayTrim
    ? t("仅保留所选文章", "Keep only selected notes")
    : current && !dirty
      ? t("检查并更新", "Check for updates")
      : t("保存所选文章", "Save selected notes");
  $("clear").hidden = !current;
  $("clear").disabled = busy;
  for (const el of [...picks, $("starter"), $("all"), $("none")])
    el.disabled = busy || !available;
}
function announce() {
  if (pageSlug) return;
  if (current) {
    status(
      current.legacy
        ? t(
            "原来保存的三篇仍在本机。选好后保存新版。",
            "Your original three notes are still saved. Choose the new selection and save.",
          )
        : t("本机已保存 ", "Saved on this device: ") +
            noteCount(current.slugs.length) +
            t("，", ", ") +
            measured(current.bytes) +
            t("。可断网阅读。", ". Ready to read offline."),
    );
  } else
    status(t("此浏览器还没有保存阅读册。", "This browser has no saved copy."));
}
function apply(state, allowReset = true) {
  const oldVersion = current?.version;
  current = normalizeState(state);
  if (current?.manifest && (!edition || oldVersion !== current.version))
    edition = current.manifest;
  if (allowReset && !dirty) setPicks(current?.slugs || C.starter);
  paint();
  announce();
}
async function readEdition() {
  if (!navigator.onLine) {
    catalogueReachable = false;
    return;
  }
  try {
    const r = await fetch("/pocket/edition.json", {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4500),
    });
    if (!r.ok) throw Error("catalogue unavailable");
    edition = await C.validate(await r.json());
    catalogueReachable = true;
  } catch {
    catalogueReachable = false;
  }
}
function send(worker, type, extra = {}, progress = () => {}) {
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    let timer;
    const done = () => {
      clearTimeout(timer);
      port1.close();
    };
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        done();
        reject(Error("timeout"));
      }, 35000);
    };
    arm();
    port1.onmessage = ({ data }) => {
      if (data.progress !== undefined) {
        arm();
        progress(data);
        return;
      }
      done();
      if (data.ok) resolve(data);
      else reject(Error(data.reason));
    };
    worker.postMessage({ type, ...extra }, [port2]);
  });
}
async function register() {
  const reg = await navigator.serviceWorker.register("/pocket/sw.js", {
    scope: "/pocket/",
    updateViaCache: "none",
  });
  if (reg.scope !== base) throw Error("scope");
  await reg.update();
  const worker = reg.installing || reg.waiting || reg.active;
  if (!worker) throw Error("worker");
  if (worker.state !== "activated")
    await new Promise((resolve, reject) => {
      let timer;
      const finish = (err) => {
        clearTimeout(timer);
        worker.removeEventListener("statechange", changed);
        err ? reject(err) : resolve();
      };
      const changed = () => {
        if (worker.state === "activated") finish();
        if (worker.state === "redundant") finish(Error("worker"));
      };
      timer = setTimeout(() => finish(Error("timeout")), 30000);
      worker.addEventListener("statechange", changed);
      changed();
    });
  const protocol = await send(reg.active, "status");
  if (protocol.protocol !== 2) throw Error("worker-version");
  return reg;
}
async function update(type) {
  const wanted = selected();
  if (type === "save" && !wanted.length) return;
  busy = true;
  paint();
  status(t("正在处理…", "Working…"));
  try {
    const localOnly = !networkAvailable();
    if (type === "save" && !localOnly) registration = await register();
    const result = await send(
      registration.active,
      type,
      { slugs: wanted, localOnly },
      (p) =>
        status(
          t("正在校验 ", "Verifying ") +
            measured(p.progress) +
            " / " +
            measured(p.total),
        ),
    );
    dirty = false;
    edition = result.state?.manifest || edition;
    apply(result.state);
    if (result.same)
      status(
        t(
          "所选副本已逐项核验，是最新版本。",
          "The selection is current. Every saved file passed verification.",
        ),
      );
    if (type === "clear")
      status(
        t(
          "已清除本机阅读册。收藏和阅读设置仍保留。",
          "The on-device reader copy was removed. Bookmarks and reading settings were kept.",
        ),
      );
  } catch (e) {
    const storage =
      [
        "quota",
        "QuotaExceededError",
        "SecurityError",
        "NotAllowedError",
      ].includes(e.message) ||
      ["QuotaExceededError", "SecurityError", "NotAllowedError"].includes(
        e.name,
      );
    const reason = storage
      ? t(
          "浏览器空间不足或不允许储存。",
          "Browser storage is unavailable or full.",
        )
      : t(
          "下载或校验未完成。请联网后重试。",
          "The download or integrity check did not finish. Reconnect and try again.",
        );
    status(
      reason +
        (current
          ? t(
              " 上一次保存的副本仍在。",
              " The previous saved copy remains available.",
            )
          : ""),
    );
  } finally {
    busy = false;
    paint();
  }
}
async function refresh() {
  if (busy) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration(base);
    registration = reg?.scope === base ? reg : null;
    apply(
      registration?.active
        ? (await send(registration.active, "status")).state
        : null,
    );
  } catch {
    paint();
  }
}
async function start() {
  if (
    !isSecureContext ||
    !("serviceWorker" in navigator) ||
    !("caches" in window)
  ) {
    status(
      t(
        "此浏览器可以在线阅读，无法保存副本。",
        "Online reading is available. Offline storage is unavailable.",
      ),
    );
    return;
  }
  available = true;
  await refresh();
  if (!pageSlug) {
    document.querySelector(".pick-tools").hidden = false;
    document.querySelectorAll(".pick-label").forEach((n) => (n.hidden = false));
    $("save").hidden = false;
    picks.forEach((el) =>
      el.addEventListener("change", () => {
        dirty = true;
        paint();
      }),
    );
    for (const [id, set] of [
      ["starter", C.starter],
      ["all", C.slugs],
      ["none", []],
    ]) {
      $(id).addEventListener("click", () => {
        setPicks(set);
        dirty = true;
        paint();
      });
    }
    $("save").addEventListener("click", () => update("save"));
    $("clear").addEventListener("click", () => update("clear"));
    await readEdition();
    paint();
  }
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type === "pocket-selection-changed") refresh();
  });
  navigator.serviceWorker.addEventListener("controllerchange", refresh);
  window.addEventListener("online", async () => {
    await readEdition();
    await refresh();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) refresh();
  });
}
// Connectivity can change while the first manifest request is still in flight.
window.addEventListener("offline", () => {
  catalogueReachable = false;
  paint();
});
document.querySelector(".book-list")?.addEventListener("click", (e) => {
  const link = e.target.closest("a.note-card");
  if (!link) return;
  const slug = link.closest("[data-entry]").dataset.entry;
  if (
    link.getAttribute("aria-disabled") === "true" ||
    (!networkAvailable() && !current?.slugs.includes(slug))
  )
    e.preventDefault();
});
start();
