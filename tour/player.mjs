const movie = document.getElementById("film");
const links = [...document.querySelectorAll("a[data-start][data-end]")];
const sources = [...movie.querySelectorAll("source")];
const supported = sources.filter((source) => movie.canPlayType(source.type));
const compatible = supported.find((source) => source.type === "video/mp4");
const formatLink = document.querySelector("[data-mp4]");
if (compatible && formatLink) formatLink.href = "?format=mp4";
if (new URLSearchParams(location.search).get("format") === "mp4" && compatible) {
  movie.src = compatible.src;
  movie.load();
}
movie.addEventListener("loadedmetadata", () => {
  if (!movie.currentSrc || movie.currentSrc.startsWith("blob:")) return;
  for (const link of links) {
    link.href = movie.currentSrc + "#t=" + link.dataset.start + "," + link.dataset.end;
  }
});
const playbackStatus = document.getElementById("playback-status");
const english = document.documentElement.lang === "en";
let clipEnd = null;
let request = 0;
let localMedia = null;
let localURL = "";

function clearClip() {
  clipEnd = null;
  for (const link of links) link.removeAttribute("data-playing");
}

function metadata() {
  if (movie.readyState >= 1) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const watch = new AbortController();
    function finish(event) {
      watch.abort();
      if (event.type === "error")
        reject(Error("Video metadata could not be loaded."));
      else resolve();
    }
    movie.addEventListener("loadedmetadata", finish, {
      once: true,
      signal: watch.signal,
    });
    movie.addEventListener("error", finish, {
      once: true,
      signal: watch.signal,
    });
  });
}

async function prepare(end) {
  await metadata();
  const range = movie.seekable;
  if (
    !localMedia &&
    (!range.length || range.end(range.length - 1) + 0.08 < end)
  ) {
    // A static mirror may ignore byte ranges. These two small recordings fit in
    // memory, so an on-demand local URL permits accurate chapter seeking there.
    localMedia = (async () => {
      const response = await fetch(movie.currentSrc || supported[0].src);
      if (!response.ok) throw Error("Could not read the recording.");
      localURL = URL.createObjectURL(await response.blob());
      movie.src = localURL;
      movie.load();
      await metadata();
    })().catch((error) => {
      localMedia = null;
      throw error;
    });
  }
  await localMedia;
}

for (const link of links) {
  link.addEventListener("click", async (event) => {
    if (
      event.button ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      supported.length === 0
    )
      return;
    event.preventDefault();
    const ticket = ++request;
    clearClip();
    playbackStatus.textContent = "";
    const start = Number(link.dataset.start),
      stop = Number(link.dataset.end);
    try {
      await prepare(stop);
      if (ticket !== request) return;
      const end = Math.min(stop, movie.duration);
      if (!Number.isFinite(end) || end <= start) return;
      movie.currentTime = start;
      clipEnd = end;
      link.dataset.playing = "true";
      if (event.detail === 0) movie.focus({ preventScroll: true });
      movie.scrollIntoView({ block: "nearest", behavior: "instant" });
      await movie.play();
    } catch {
      if (ticket !== request) return;
      clearClip();
      playbackStatus.textContent = english
        ? "Use the video controls or the download link to play this scene."
        : "可以使用视频播放器或下方的下载链接回看。";
    }
  });
}

movie.addEventListener("timeupdate", () => {
  if (clipEnd !== null && movie.currentTime >= clipEnd) {
    const end = clipEnd;
    clearClip();
    movie.pause();
    if (movie.currentTime > end) movie.currentTime = end;
  }
});
movie.addEventListener("ended", clearClip);
for (const event of ["pointerdown", "keydown"]) {
  movie.addEventListener(event, () => {
    request++;
    clearClip();
  });
}
window.addEventListener("pagehide", (event) => {
  if (!event.persisted && localURL) URL.revokeObjectURL(localURL);
});
