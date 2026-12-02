const other = document.getElementById('other');
const alternate = other.getAttribute('href');
function reveal() {
  const target = document.getElementById(location.hash.slice(1));
  const section = target?.closest('details.source-case');
  if (section?.matches('details.source-case')) {
    section.open = true;
    other.href = alternate + location.hash;
    if(target!==section)requestAnimationFrame(()=>target.scrollIntoView({block:'center'}));
  } else other.href = alternate;
}
reveal();
window.addEventListener('hashchange', reveal);
for (const anchor of document.querySelectorAll('.jump a')) {
  anchor.addEventListener('click', () => {
    const section = document.getElementById(anchor.hash.slice(1));
    if (section) section.open = true;
  });
}
for (const section of document.querySelectorAll('details.source-case')) {
  section.addEventListener('toggle', () => {
    const target=document.getElementById(location.hash.slice(1));
    if (section.open && section.contains(document.activeElement) && !section.contains(target)) {
      other.href = alternate + '#' + section.id;
      history.replaceState(null, '', '#' + section.id);
    }
  });
}
