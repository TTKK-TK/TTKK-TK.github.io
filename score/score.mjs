import {localBenchPath} from '../lab/bench-link.mjs';
import {
  compose,
  defaults,
  eventAt,
  fromQuery,
  queryFor,
  ppq,
} from "./model.mjs";
import { midi, renderPCM, wav } from "./sound.mjs";
import {
  cursorCoordinates,
  inspector,
  lineNames,
  mapSVG,
  noteList,
  sheetSVG,
} from "./view.mjs";

const $ = (id) => document.getElementById(id);
const lang = document.documentElement.lang === "en" ? "en" : "zh",
  t = (zh, en) => (lang === "en" ? en : zh);
const audio = new Audio(),
  preview = new Audio();
audio.preload = "metadata";
preview.preload = "none";
let config = fromQuery(location.search),
  score,
  selected = config.note,
  fullURL = "",
  midiURL = "",
  singleURL = "";
let generation = 0,
  frame = 0,
  playing = false;
const object = (bytes, type) =>
  URL.createObjectURL(new Blob([bytes], { type }));
function dispose(url) {
  if (url) URL.revokeObjectURL(url);
}
function clock(time) {
  $("clock").value = time.toFixed(1) + " / " + score.duration.toFixed(1) + " s";
}
function share() {
  const query = queryFor({ ...config, note: selected });
  const path = lang === "en" ? "/score/en/" : "/score/";
  $("share").href = path + "?" + query;
  $("bench-1").href=localBenchPath('score',config);
  $("language").href = (lang === "en" ? "/score/" : "/score/en/") + "?" + query;
  const source = new URL(location.href);
  if (
    source.search ||
    config.line !== defaults.line ||
    config.scale !== defaults.scale ||
    config.bpm !== defaults.bpm ||
    selected !== 0
  ) {
    history.replaceState(null, "", path + "?" + query);
  }
}
function paint(index, seconds) {
  const e = score.events[index],
    { section, beat } = cursorCoordinates(score, index, seconds);
  $("beat-cursor").setAttribute("d", "M" + beat + " 199V269");
  if ($("inspector").dataset.index === String(index)) return;
  $("section-cursor").setAttribute("d", "M" + section + " 26V158");
  $("map-pin").setAttribute("cx", String(e.col - 0.5));
  $("map-pin").setAttribute("cy", String(e.row - 0.5));
  for (const b of $("keys").querySelectorAll("button")) {
    const active = Number(b.dataset.key) === index;
    b.setAttribute("aria-pressed", String(active));
  }
  const svg = $("sheet");
  for (const n of svg.querySelectorAll("[data-dot],[data-note]")) {
    n.classList.toggle(
      "current",
      Number(n.dataset.dot ?? n.dataset.note) === index,
    );
  }
  $("inspector").innerHTML = inspector(score, index, lang);
  $("inspector").dataset.index = String(index);
}
function shutdown() {
  generation++;
  playing = false;
  cancelAnimationFrame(frame);
  audio.pause();
  preview.pause();
  $("stop").disabled = true;
  $("play").setAttribute("aria-pressed", "false");
}
function stop() {
  shutdown();
  clock(0);
  paint(selected, 0);
}
function tick() {
  if (!playing) return;
  clock(audio.currentTime);
  paint(eventAt(score, audio.currentTime), audio.currentTime);
  frame = requestAnimationFrame(tick);
}
async function play() {
  shutdown();
  const token = generation;
  audio.currentTime = 0;
  $("stop").disabled = false;
  try {
    await audio.play();
    if (token !== generation) return;
    playing = true;
    $("play").setAttribute("aria-pressed", "true");
    $("status").textContent = "";
    tick();
  } catch {
    if (token !== generation) return;
    stop();
    $("status").textContent = t(
      "播放器未能启动，可下载 WAV 试听。",
      "Playback could not start. Download the WAV to listen.",
    );
  }
}
function audition(index) {
  shutdown();
  const token = generation;
  selected = index;
  config.note = index;
  share();
  for (const key of $("keys").querySelectorAll("button"))
    key.tabIndex = Number(key.dataset.key) === index ? 0 : -1;
  const start = (score.events[index].tick * score.usPerBeat) / (ppq * 1e6);
  paint(index, start);
  clock(start);
  $("status").textContent = "";
  const old = singleURL;
  singleURL = object(wav(renderPCM(score, index)), "audio/wav");
  preview.src = singleURL;
  dispose(old);
  $("stop").disabled = false;
  preview.play().catch(() => {
    if (token !== generation) return;
    $("stop").disabled = true;
    $("status").textContent = t(
      "单音未能播放，可使用 WAV 下载。",
      "The note could not play. The WAV download is available.",
    );
  });
}
function configure() {
  shutdown();
  score = compose(config);
  selected = config.note;
  $("line").value = config.line;
  $("scale").value = config.scale;
  $("bpm").value = String(config.bpm);
  $("line-title").textContent = lineNames[lang][config.line];
  $("meter").textContent = "4/4 · " + config.bpm + " BPM";
  $("sheet").innerHTML = sheetSVG(score, lang);
  $("map-svg").innerHTML = mapSVG(score, selected, lang);
  $("keys").innerHTML = noteList(score, selected, lang, true);
  delete $("inspector").dataset.index;
  const oldW = fullURL,
    oldM = midiURL;
  const original =
    config.line === defaults.line &&
    config.scale === defaults.scale &&
    config.bpm === defaults.bpm;
  fullURL = original ? "" : object(wav(renderPCM(score)), "audio/wav");
  midiURL = original ? "" : object(midi(score), "audio/midi");
  const track = fullURL || "/score/assets/default.wav";
  audio.src = track;
  $("save-wav").href = track;
  $("save-midi").href = midiURL || "/score/assets/default.mid";
  const name = "ridge-" + config.line + "-" + config.scale + "-" + config.bpm;
  $("save-wav").download = name + ".wav";
  $("save-midi").download = name + ".mid";
  dispose(oldW);
  dispose(oldM);
  dispose(singleURL);
  singleURL = "";
  share();
  clock(0);
  paint(selected, 0);
}
$("play").addEventListener("click", play);
$("stop").addEventListener("click", stop);
audio.addEventListener("ended", () => {
  shutdown();
  clock(score.duration);
  paint(score.events.length - 1, score.duration);
});
preview.addEventListener("ended", () => {
  if (!playing) $("stop").disabled = true;
});
for (const id of ["line", "scale", "bpm"])
  $(id).addEventListener("change", () => {
    if (
      !$("bpm").checkValidity() ||
      !Number.isInteger($("bpm").valueAsNumber)
    ) {
      $("bpm").reportValidity();
      $("bpm").value = String(config.bpm);
      return;
    }
    config = {
      line: $("line").value,
      scale: $("scale").value,
      bpm: $("bpm").valueAsNumber,
      note: selected,
    };
    $("status").textContent = "";
    configure();
  });
$("keys").addEventListener("click", (e) => {
  const key = e.target.closest("[data-key]");
  if (key) audition(Number(key.dataset.key));
});
$("keys").addEventListener("keydown", (e) => {
  const key = e.target.closest("[data-key]");
  if (!key) return;
  const i = Number(key.dataset.key);
  const target = {
    ArrowLeft: Math.max(0, i - 1),
    ArrowRight: Math.min(15, i + 1),
    Home: 0,
    End: 15,
  }[e.key];
  if (target === undefined) return;
  e.preventDefault();
  $("keys")
    .querySelector('[data-key="' + target + '"]')
    .focus();
  audition(target);
});
$("sheet").addEventListener("click", (e) => {
  const n = e.target.closest("[data-dot],[data-note]");
  if (n) audition(Number(n.dataset.dot ?? n.dataset.note));
});
$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("share").href);
    $("status").textContent = t("此曲链接已复制。", "Link copied.");
  } catch {
    $("share").focus();
    $("status").textContent = t(
      "可从“此曲链接”复制地址。",
      "Copy the address from “Link to this piece”.",
    );
  }
});
window.addEventListener("pagehide", (e) => {
  shutdown();
  if (!e.persisted) {
    dispose(fullURL);
    dispose(midiURL);
    dispose(singleURL);
  }
});
configure();
for (const id of ["controls", "copy", "share", "note-help"])
  $(id).hidden = false;
