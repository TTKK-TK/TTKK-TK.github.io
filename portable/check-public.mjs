import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {validateStudioRelease} from '../tools/studio-download.mjs';
import {filename, parseChecksums, verifiedAssetNames} from './verify-release.mjs';

const repository = 'TTKK-TK/TTKK-TK.github.io';
const releaseRoot = 'https://github.com/' + repository + '/releases';
const apiRoot = 'https://api.github.com/repos/' + repository + '/releases/tags';
const usage = 'node portable/check-public.mjs [--bytes VERSION]';

async function readPublic(url, maxBytes, keepBody, request) {
  const response = await request(url, {method:'GET', credentials:'omit', signal:AbortSignal.timeout(180_000)});
  if (response.status !== 200) {
    let reason = 'HTTP ' + response.status;
    if (response.headers.get('x-ratelimit-remaining') === '0') {
      const reset = Number(response.headers.get('x-ratelimit-reset'));
      reason += ' (anonymous GitHub rate limit' +
        (reset > 0 ? ', resets ' + new Date(reset * 1000).toISOString() : '') + ')';
    }
    await response.body?.cancel();
    throw Error(reason + ' — ' + url);
  }
  const hash = createHash('sha256');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw Error('Response exceeds expected size: ' + url);
    hash.update(chunk);
    if (keepBody) chunks.push(chunk);
  }
  return {bytes, sha256:hash.digest('hex'), body:keepBody ? Buffer.concat(chunks) : undefined};
}

export async function checkVersion(entry, {scanBytes=false, request=fetch}={}) {
  const tag = 'personal-v' + entry.version;
  const download = releaseRoot + '/download/' + tag + '/';
  const info = await readPublic(apiRoot + '/' + tag, 256 * 1024, true, request);
  const release = JSON.parse(info.body.toString('utf8'));
  assert.equal(release.tag_name,tag,'Unexpected release tag');
  assert.equal(release.html_url,releaseRoot + '/tag/' + tag,'Unexpected release URL');
  assert.equal(release.draft,false,'Release is still a draft');
  assert.equal(release.prerelease,false,'Release is marked as a prerelease');
  assert.ok(Number.isFinite(Date.parse(release.published_at)),'Missing publication date');
  if (entry.publishedAt !== undefined) {
    assert.equal(release.published_at,entry.publishedAt,'Publication time differs from catalogue');
  }
  assert.ok(release.body?.split(/\r?\n/).includes('Website source: ' + entry.siteCommit),'Website source differs from the catalogue');

  const manifest = await readPublic(download + 'SHA256SUMS',8 * 1024,true,request);
  const sums = parseChecksums(manifest.body);
  const expected = {SHA256SUMS:manifest};
  for (const file of entry.files) {
    const name = filename(file.platform);
    assert.equal(sums[name],file.sha256,'Checksum list differs from catalogue: ' + name);
    expected[name] = file;
  }
  verifiedAssetNames(release,expected,true);
  for (const asset of release.assets) {
    assert.equal(asset.browser_download_url,download+asset.name,'Unexpected asset URL: '+asset.name);
  }
  if (scanBytes) {
    for (const file of entry.files) {
      const name = filename(file.platform);
      const found = await readPublic(download + name,file.bytes,false,request);
      assert.equal(found.bytes,file.bytes,'Downloaded byte count: ' + name);
      assert.equal(found.sha256,file.sha256,'Downloaded SHA-256: ' + name);
    }
  }
  return {tag, published:release.published_at, scanBytes, manifest:manifest.sha256, files:entry.files};
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') { console.log(usage); return; }
  if (args.length && !(args.length===2 && args[0]==='--bytes' && args[1])) throw Error(usage);
  const catalogue = validateStudioRelease(JSON.parse(await readFile(new URL('../data/personal-release.json',import.meta.url),'utf8')));
  const versions = [catalogue,...catalogue.previous];
  const selection = args[1];
  if (selection && !versions.some(entry=>entry.version===selection)) throw Error('Unknown version. Available: '+versions.map(v=>v.version).join(', '));
  for (const entry of versions) {
    const result = await checkVersion(entry,{scanBytes:entry.version===selection});
    console.log(result.tag + ' — published ' + result.published + '; SHA256SUMS ' + result.manifest);
    for (const file of result.files) console.log('  '+file.platform+'  '+file.bytes+' bytes  '+file.sha256);
    console.log(result.scanBytes ? '  Matched all three streamed ZIPs.' : '  Matched release metadata and the public checksum list.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
}
