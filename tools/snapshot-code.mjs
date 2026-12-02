import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { sourceWalk } from '../data/source-walk.mjs';

// Work entirely from the referenced commit. The public JSON contains no workstation paths.
const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
const path = new URL('../data/code-excerpts.json', import.meta.url);
const records = {};
for (const entry of sourceWalk) {
  const cwd = join(projectRoot, entry.repo);
  const slices = {};
  for (const role of ['code', 'test']) {
    const [file, start, end, focus] = entry[role];
    const object = entry.revision + ':' + file;
    const bytes = execFileSync('git', ['cat-file', 'blob', object], { cwd, windowsHide: true });
    const lines = bytes
      .toString('utf8')
      .split(/\r?\n/)
      .slice(start - 1, end);
    if (lines.length !== end - start + 1 || focus < start || focus > end)
      throw Error('Invalid excerpt ' + object);
    slices[role] = {
      blob: execFileSync('git', ['rev-parse', object], {
        cwd,
        encoding: 'utf8',
        windowsHide: true,
      }).trim(),
      sha256: createHash('sha256').update(bytes).digest('hex'),
      lines,
    };
  }
  records[entry.id] = slices;
}
const result = JSON.stringify(records, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if ((await readFile(path, 'utf8')) !== result)
    throw Error('The excerpts differ from the pinned Git files.');
} else await writeFile(path, result);
console.log('Verified ' + sourceWalk.length * 2 + ' code excerpts against immutable Git blobs.');
