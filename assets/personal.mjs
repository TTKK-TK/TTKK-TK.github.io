const oldProject =
  /^#project-(BasinSketch|SlotMosaic|ToneWeft|FrameQuarry|QueueWeave|FolioDelta|BranchGlass|TraceTrellis)$/;
const ownerBookmarks=new Set((document.querySelector('[data-owner-bookmarks]')?.dataset.ownerBookmarks||'').split(' ').filter(Boolean));
function restoreProjectLink() {
  let hash;try{hash=decodeURIComponent(location.hash);}catch{return;}
  const known=oldProject.test(hash)||(hash.startsWith('#project-owner-')&&ownerBookmarks.has(hash.slice(9)));
  if (known && !document.getElementById(hash.slice(1))) {
    location.replace(new URL('work/' + location.hash, location.href));
  }
}
restoreProjectLink();
window.addEventListener('hashchange', restoreProjectLink);
const menu = document.querySelector('.compact-menu');
menu.addEventListener('click', (event) => {
  const anchor = event.target.closest('a[href^="#"]');
  if (!anchor) return;
  menu.open = false;
  const section = document.getElementById(anchor.hash.slice(1));
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
});
menu.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.open) {
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});
window.addEventListener('keydown', (event) => {
  if (
    !event.defaultPrevented &&
    (event.metaKey || event.ctrlKey) &&
    !event.shiftKey &&
    !event.altKey &&
    event.key.toLowerCase() === 'k'
  ) {
    event.preventDefault();
    location.assign(document.querySelector('[data-find]').href + '?focus=1');
  }
});

const canvas = document.querySelector('[data-terrain]');
async function activateTerrain() {
  if (!canvas || !canvas.getContext('2d')) return;
  canvas.hidden = false;
  try {
    await import('./personal-terrain.mjs');
    const activate = () => {
      if (!canvas.hasAttribute('data-ready')) return;
      document.querySelector('.specimen').classList.add('interactive');
      document.querySelector('.terrain-tools').hidden = false;
      for(const description of document.querySelectorAll('#terrain-help,[data-terrain-orientation]'))description.hidden=false;
      observer.disconnect();
    };
    const observer = new MutationObserver(activate);
    observer.observe(canvas, { attributes: true, attributeFilter: ['data-ready'] });
    activate();
  } catch {
    canvas.hidden = true;
  }
}
// Give the static artwork and text a paint before constructing the relief.
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    if ('requestIdleCallback' in window)
      window.requestIdleCallback(activateTerrain, { timeout: 450 });
    else setTimeout(activateTerrain, 0);
  })
);
