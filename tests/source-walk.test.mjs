import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sourceWalk } from '../data/source-walk.mjs';
import { renderSourceWalk } from '../tools/source-walk.mjs';
import { sourceRows } from '../tools/source-search.mjs';

test('each implementation and test excerpt retains its exact source range and parent revision', async () => {
  const snapshots = JSON.parse(
    await readFile(new URL('../data/code-excerpts.json', import.meta.url), 'utf8')
  );
  assert.equal(new Set(sourceWalk.map((entry) => entry.language)).size, 5);
  for (const locale of ['zh', 'en']) {
    const html = renderSourceWalk(locale);
    for (const row of sourceRows(locale)){
      assert.equal(row.group,'code');
      assert.ok(html.includes('id="'+row.url.split('#')[1]+'"'));
      for(const part of row.parts){
        assert.match(part.title,/ · L\d+$/);
        assert.ok(html.includes('id="'+part.id+'"'),'Missing line link '+part.id);
      }
    }
    for (const entry of sourceWalk)
      for (const kind of ['code', 'test']) {
        const [file, begin, end, focus] = entry[kind];
        assert.equal(snapshots[entry.id][kind].lines.length, end - begin + 1);
        assert.match(snapshots[entry.id][kind].blob, /^[0-9a-f]{40}$/);
        assert.match(snapshots[entry.id][kind].sha256, /^[0-9a-f]{64}$/);
        assert.ok(focus >= begin && focus <= end);
        const raw = `https://raw.githubusercontent.com/TTKK-TK/${entry.repo}/${entry.revision}/${file}`;
        const label = locale === 'en' ? 'Raw file' : '原始文件';
        assert.ok(html.includes(`href="${raw}" aria-label="${label} · ${file}">${label}</a>`));
        assert.ok(
          html.includes(
            '/' + entry.repo + '/blob/' + entry.revision + '/' + file + '#L' + begin + '-L' + end
          )
        );
      }
  }
});
