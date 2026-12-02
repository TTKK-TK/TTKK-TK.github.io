import { readFileSync } from 'node:fs';

export const profileFile = new URL('../data/profile.json', import.meta.url);
export const fieldLimits = { role: 120, intro: 500, bio: 1600, bio2: 1600 };

export function validateProfile(source) {
  if (!source || typeof source !== 'object') throw Error('个人简介格式不正确。');
  const result = {};
  for (const locale of ['zh', 'en']) {
    const output = {};
    for (const [field, max] of Object.entries(fieldLimits)) {
      const text = source[locale]?.[field];
      if (typeof text !== 'string' || !text.trim() || [...text].length > max)
        throw Error(`${locale} / ${field} 需要填写 1 至 ${max} 个字符。`);
      output[field] = text.trim();
    }
    result[locale] = output;
  }
  return result;
}
export function loadProfile(file = profileFile) {
  const saved=JSON.parse(readFileSync(file,'utf8'));
  return {...validateProfile(saved),...(Object.hasOwn(saved,'featured')?{featured:saved.featured}:{})};
}
export function htmlProfile(data, locale) {
  return Object.fromEntries(
    Object.entries(data[locale]).map(([field, value]) => [
      field,
      value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;'),
    ])
  );
}
