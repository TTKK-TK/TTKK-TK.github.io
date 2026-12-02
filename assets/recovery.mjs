const site = 'https://ttkk-tk.github.io';
const key = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s_.-]/gu, '');
function components(path) {
  return path
    .split('/')
    .filter(Boolean)
    .flatMap((part) => {
      try {
        const text = decodeURIComponent(part).normalize('NFKC');
        if (!text || text.length > 120 || /[\x00-\x1f\x7f/\\]/u.test(text)) return [];
        return [text];
      } catch {
        return [];
      }
    });
}
export function lostPage(path) {
  const parts = components(path);
  const en = parts.some((part) => part.toLowerCase() === 'en');
  const pathParts = parts.filter(
    (part) => part.toLowerCase() !== 'en' && !/^index\.html?$/i.test(part),
  );
  const end = pathParts.at(-1) || '';
  const term = /^404(?:\.html?)?$/i.test(end) ? '' : end.replace(/\.html?$/i, '');
  return { en, parts: pathParts, term };
}
function oneEdit(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) return oneEdit(b, a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i) === b.slice(i + 1);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}
export function projectSuggestion(lost, projects) {
  const project = lost.parts
    .map(key)
    .map((name) => projects.find((item) => key(item.repo) === name))
    .find(Boolean);
  return project ? { path: '/' + project.repo + '/' + project.path, label: project.repo } : null;
}
export function pageSuggestion(lost, alternates) {
  if (!lost.term) return null;
  const lang = lost.en ? 'en' : 'zh-CN',
    wanted = lost.parts.map(key).join('/');
  const area = key(lost.parts[0] || ''),
    word = key(lost.term);
  const candidates = new Map();
  for (const urls of alternates) {
    if (!urls[lang] || !urls['zh-CN']) continue;
    let dest, canonical;
    try {
      dest = new URL(urls[lang]);
      canonical = new URL(urls['zh-CN']);
    } catch {
      continue;
    }
    if (
      [dest, canonical].some(
        (url) => url.origin !== site || url.search || url.hash || url.username || url.password,
      )
    )
      continue;
    const pieces = components(canonical.pathname).map(key),
      leaf = pieces.at(-1);
    if (!leaf) continue;
    const sameArea = pieces[0] === area;
    let score = 0;
    if (pieces.join('/') === wanted) score = 5;
    else if (leaf === word) score = sameArea ? 4 : 3;
    else if (oneEdit(word, leaf)) score = sameArea ? 2 : 1;
    if (score) candidates.set(dest.pathname, score);
  }
  const best = Math.max(0, ...candidates.values());
  const winners = [...candidates].filter(([, score]) => score === best);
  return winners.length === 1 ? { path: winners[0][0], label: winners[0][0] } : null;
}
