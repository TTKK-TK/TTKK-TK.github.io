import { readFileSync } from 'node:fs';
import { sourceWalk } from '../data/source-walk.mjs';

const excerpts = JSON.parse(
  readFileSync(new URL('../data/code-excerpts.json', import.meta.url), 'utf8'),
);
export function sourceRows(locale) {
  const directory = locale === 'en' ? '/code/en/' : '/code/';
  return sourceWalk.map((item) => {
    const [title, info] = item[locale];
    const parts = ['code', 'test'].flatMap((kind) => {
      const [path, start, , focus] = item[kind];
      return excerpts[item.id][kind].lines
        .map((text, index) => ({
          id: item.id + '-' + kind + '-L' + (start + index),
          title: path + ' · L' + (start + index),
          text: text.trim(),
          line: start + index,
        }))
        .filter((line) => /[\p{L}\d_]/u.test(line.text))
        .sort((a, b) => Math.abs(a.line - focus) - Math.abs(b.line - focus) || a.line - b.line)
        .map(({ line, ...part }) => part);
    });
    return {
      group: 'code',
      title,
      sub: item.repo + ' · ' + item.language,
      info,
      url: directory + '#' + item.id,
      aliases: [item.repo, item.language, ...item.zh, ...item.en, item.code[0], item.test[0]].join(
        ' ',
      ),
      parts,
    };
  });
}
