const oldProject = /^#project-(BasinSketch|SlotMosaic|ToneWeft|FrameQuarry|QueueWeave|FolioDelta|BranchGlass|TraceTrellis)$/;
function restoreProjectLink() {
  const hash = location.hash;
  if (oldProject.test(hash) && !document.getElementById(hash.slice(1))) {
    location.replace(new URL('work/' + hash, location.href));
  }
}
restoreProjectLink();
window.addEventListener('hashchange', restoreProjectLink);

const canvas = document.querySelector('[data-terrain]');
if (canvas && canvas.getContext('2d')) {
  canvas.hidden = false;
  try {
    await import('./personal-terrain.mjs');
    const activate = () => {
      if (!canvas.hasAttribute('data-ready')) return;
      document.querySelector('.specimen').classList.add('interactive');
      document.querySelector('.terrain-tools').hidden = false;
      observer.disconnect();
    };
    const observer = new MutationObserver(activate);
    observer.observe(canvas, { attributes: true, attributeFilter: ['data-ready'] });
    activate();
  } catch {
    canvas.hidden = true;
  }
}
