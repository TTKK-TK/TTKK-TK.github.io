const article = document.querySelector("[data-article]");
const en = document.documentElement.lang === "en";
const byId = (id) => document.getElementById(id);

async function enableTerrain() {
  const response = await fetch(
    new URL("./assets/saddle.json", import.meta.url),
  );
  if (!response.ok) return;
  const { states } = await response.json();
  const slider = byId("gate");
  const cells = article.querySelectorAll("[data-cell]");
  const colors = { w: "#a6c96d", e: "#7ebac0", ".": "#d8ddc9" };
  function draw() {
    const s = states[slider.value];
    if (!s) return;
    for (const cell of cells)
      cell.setAttribute("fill", colors[s.labels[Number(cell.dataset.cell)]]);
    byId("height").value = slider.value + " m";
    byId("changes").textContent = s.changed;
    byId("level").textContent = s.level + " m";
    slider.setAttribute(
      "aria-valuetext",
      en
        ? slider.value + " metres; " + s.changed + " cells change outlet"
        : slider.value + " 米，" + s.changed + " 格改变出口",
    );
  }
  slider.addEventListener("input", draw);
  slider.disabled = false;
  draw();
}

function setButtons(version) {
  for (const button of article.querySelectorAll("[data-version]")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.version === version),
    );
  }
}

function enableListening() {
  const audio = byId("clip"),
    img = byId("spectrum");
  const alt = en
    ? {
        original:
          "Original spectrum. A sustained bright band is visible at 1,500 Hz.",
        filtered:
          "Filtered spectrum. The 1,500 Hz band inside the rectangle is dimmer.",
      }
    : {
        original: "原始频谱，1500 Hz 处有一条持续亮线。",
        filtered: "处理后的频谱，方框内的 1500 Hz 亮线变暗。",
      };
  let revision = 0;
  let pending = null;
  for (const button of article.querySelectorAll("[data-version]")) {
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      const group = button.dataset.version;
      const state = pending || {
        time: audio.ended ? 0 : audio.currentTime,
        playing: !audio.paused,
      };
      pending = state;
      const ticket = ++revision;
      setButtons(group);
      img.src = "/pocket/assets/whistle-" + group + ".webp";
      img.alt = alt[group];
      audio.pause();
      audio.src = "/pocket/assets/whistle-" + group + ".wav";
      audio.addEventListener(
        "loadedmetadata",
        () => {
          if (ticket !== revision) return;
          pending = null;
          audio.currentTime = Math.min(state.time, audio.duration);
          if (state.playing) audio.play().catch(() => {});
        },
        { once: true },
      );
      audio.load();
    });
  }
}

function enableSchedule() {
  const labels = en
    ? {
        base: ["Mon P1–2", "Mon P3", "Tue P1"],
        repair: ["Mon P3–4", "Tue P1", "Tue P3"],
      }
    : {
        base: ["周一第 1–2 节", "周一第 3 节", "周二第 1 节"],
        repair: ["周一第 3–4 节", "周二第 1 节", "周二第 3 节"],
      };
  for (const button of article.querySelectorAll("[data-version]")) {
    button.addEventListener("click", () => {
      const version = button.dataset.version;
      setButtons(version);
      for (const panel of article.querySelectorAll("[data-schedule]"))
        panel.hidden = panel.dataset.schedule !== version;
      labels[version].forEach((label, index) => {
        byId("period" + index).textContent = label;
      });
      byId("moves").textContent = version === "repair" ? 3 : 0;
      byId("penalty").textContent = version === "repair" ? 12 : 3;
    });
  }
}

if (article?.dataset.article === "saddle") enableTerrain().catch(() => {});
if (article?.dataset.article === "whistle") enableListening();
if (article?.dataset.article === "room") enableSchedule();
