import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = 'TTKK-TK/TTKK-TK.github.io';
const platforms = ['windows-x64','linux-x64','macos-arm64'];
const sumName = 'SHA256SUMS';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const filename = platform => 'TTKK-Site-Demo-' + platform + '.zip';
const expected = [...platforms.map(filename),sumName].sort();
const command = (bin,args,options={}) => execFileSync(bin,args,{encoding:'utf8',windowsHide:true,...options});
const json = async file => JSON.parse(await readFile(file,'utf8'));
const sha = value => assert.match(value,/^[a-f0-9]{40}$/, 'Expected a full Git object ID');

async function downloadBases(directory) {
  // These are the public 1.1.0 assets. No release credentials accompany the download.
  const perPlatform = {
    'windows-x64':[14521282,'f2821372556045f0ec8e953d66705074be17178b81fe64f52abe315b03f49fc6'],
    'linux-x64':[14445462,'69fac83a20c6ce3ead9d2b19380a4c1b19df3f4883745a34a544fd3366fcc52a'],
    'macos-arm64':[14275381,'8bde5d8f8a857d148b993af83c1c77465a42efdf40443c6baebc2334c4cb1dda'],
  };
  await mkdir(directory,{recursive:false});
  for (const [platform,[size,hash]] of Object.entries(perPlatform)) {
    const name = 'TTKK-Portfolio-' + platform + '.zip';
    const result = await fetch('https://github.com/' + repo + '/releases/download/offline-v1.1.0/' + name,{
      credentials:'omit',signal:AbortSignal.timeout(120000),
    });
    assert.equal(result.status,200,name);
    const bytes = new Uint8Array(await result.arrayBuffer());
    assert.equal(bytes.length,size,name); assert.equal(digest(bytes),hash,name);
    await writeFile(join(directory,name),bytes,{flag:'wx'});
  }
}
export function parseChecksums(checksumBytes) {
  const sums = {};
  for (const line of checksumBytes.toString('utf8').trimEnd().split(/\r?\n/)) {
    const match = /^([a-f0-9]{64})  (TTKK-Site-Demo-(?:windows-x64|linux-x64|macos-arm64)\.zip)$/.exec(line);
    assert.ok(match && !sums[match[2]],'Invalid or repeated checksum line');
    sums[match[2]] = match[1];
  }
  assert.deepEqual(Object.keys(sums).sort(),platforms.map(filename).sort());
  return sums;
}
async function verifyOuter(dir) {
  assert.deepEqual((await readdir(dir)).sort(),expected,'Expected three ZIPs and the shared checksums');
  const checksumBytes = await readFile(join(dir,sumName));
  const sums = parseChecksums(checksumBytes);
  const files = {[sumName]:{bytes:checksumBytes.length,sha256:digest(checksumBytes)}};
  for (const [name,hash] of Object.entries(sums)) {
    const bytes = await readFile(join(dir,name));
    assert.equal(digest(bytes),hash,name);
    files[name] = {bytes:bytes.length,sha256:hash};
  }
  return files;
}
async function native(dir,platform,commit,proofPath) {
  sha(commit);
  const host = {win32:'windows',linux:'linux',darwin:'macos'}[process.platform] + '-' + process.arch;
  const toolsCommit = command('git',['rev-parse','HEAD']).trim();
  sha(toolsCommit);
  assert.equal(host,platform,'Native smoke must run on the target operating system and architecture');
  const name = filename(platform), files = await verifyOuter(dir);
  const temp = await mkdtemp(join(tmpdir(),'personal-site-'));
  try {
    const unpacked = join(temp,'package');
    command(process.env.PYTHON_BIN || 'python',['offline/verify_zip.py',resolve(dir,name),'--extract',unpacked],{stdio:'inherit'});
    const sources = await json(join(unpacked,'SOURCES.json'));
    assert.equal(sources.personal_site.repository,'TTKK-TK.github.io');
    assert.equal(sources.personal_site.commit,commit);
    const launcher = join(unpacked,process.platform === 'win32' ? 'Portfolio.exe' : 'Portfolio');
    // Exercise the extracted executable and the extracted site, not a source-hosted dev server.
    command(process.execPath,['portable/smoke.mjs',launcher,join(unpacked,'site')],{stdio:'inherit',timeout:240000});
    await writeFile(proofPath,JSON.stringify({platform,commit,toolsCommit,run:process.env.GITHUB_RUN_ID || 'local',
      archive:name,...files[name],node:process.version},null,2) + '\n',{flag:'wx'});
  } finally { await rm(temp,{recursive:true,force:true}); }
}
function matchesProof(proof,platform,commit,files) {
  const name = filename(platform);
  return proof.platform === platform && proof.commit === commit && proof.run === process.env.GITHUB_RUN_ID &&
    proof.toolsCommit === command('git',['rev-parse','HEAD']).trim() &&
    proof.archive === name && proof.bytes === files[name].bytes && proof.sha256 === files[name].sha256;
}
async function selectProofs(dir,proofs,out,commit) {
  sha(commit); assert.match(process.env.GITHUB_RUN_ID || '',/^\d+$/);
  const files = await verifyOuter(dir), folders = await readdir(proofs), selected = {};
  for (const platform of platforms) {
    const prefix = 'native-'+platform+'-'+process.env.GITHUB_RUN_ID+'-';
    const attempts = folders.filter(name => name.startsWith(prefix) && /^\d+$/.test(name.slice(prefix.length)))
      .sort((a,b) => Number(b.slice(prefix.length)) - Number(a.slice(prefix.length)));
    for (const folder of attempts) {
      const proof = await json(join(proofs,folder,platform+'.json'));
      if (matchesProof(proof,platform,commit,files)) { selected[platform] = proof; break; }
    }
    assert.ok(selected[platform],'Missing proof matching the tested ZIP: '+platform);
  }
  await mkdir(out);
  for (const platform of platforms) await writeFile(join(out,platform+'.json'),JSON.stringify(selected[platform]),{flag:'wx'});
}
function checkRemoteTag(tag,object,commit) {
  const lines = command('git',['ls-remote','https://github.com/' + repo + '.git',
    'refs/tags/' + tag, 'refs/tags/' + tag + '^{}']).trim().split(/\r?\n/);
  assert.deepEqual(lines, [object+'\trefs/tags/'+tag,commit+'\trefs/tags/'+tag+'^{}'],'Remote annotated tag changed');
}

export function verifiedAssetNames(current,files,complete) {
  const seen = new Set();
  for (const asset of current.assets) {
    const local = files[asset.name];
    assert.ok(local && !seen.has(asset.name),'Unexpected or duplicate release asset');
    assert.equal(asset.state,'uploaded'); assert.equal(asset.size,local.bytes,asset.name);
    assert.equal(asset.digest,'sha256:'+local.sha256,asset.name);
    seen.add(asset.name);
  }
  if (complete) assert.deepEqual([...seen].sort(),expected);
  return seen;
}

// The final visibility change is the only operation with a policy fallback.
// Asset uploads, integrity errors, tag checks, timeouts and other 403s keep throwing.
export function finishVerifiedRelease(original, {patch, read, verify}) {
  function checked(record) {
    assert.ok(Number.isSafeInteger(record.id) && record.id > 0);
    assert.equal(record.id,original.id,'Release ID changed');
    assert.equal(record.tag_name,original.tag_name,'Release tag changed');
    assert.equal(typeof record.draft,'boolean');
    verify(record);
    const url = new URL(record.html_url);
    assert.equal(url.origin,'https://github.com');
    assert.ok(!url.username && !url.password && !url.search && !url.hash,'Unexpected release URL');
    const base = '/'+repo+'/releases/tag/';
    assert.ok(url.pathname === base+record.tag_name ||
      (record.draft && url.pathname.startsWith(base) && /^untagged-[a-z0-9-]+$/i.test(url.pathname.slice(base.length))));
    if (!record.draft) assert.ok(Number.isFinite(Date.parse(record.published_at)),'Public release lacks a publication timestamp');
    return {published:!record.draft,awaiting_maintainer:record.draft,release_id:record.id,
      draft_id:record.draft ? record.id : '',public_url:record.draft ? '' : url.href,draft_url:record.draft ? url.href : ''};
  }
  const initial = checked(original);
  if (initial.published) return initial;
  let result;
  try { result = patch(); }
  catch (error) {
    const denied = /^(?:gh: )?Resource not accessible by integration \(HTTP 403\)$/mi.test(String(error.stderr || '').trim());
    if (!denied) throw error;
    // Require an independent read by the same database ID after GitHub's denial.
    return checked(read());
  }
  const outcome = checked(result);
  assert.equal(outcome.published,true,'GitHub did not confirm publication');
  return outcome;
}

async function recordOutcome(outcome) {
  const values = Object.entries(outcome).map(([key,value]) => key+'='+value).join('\n')+'\n';
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT,values);
  const summary = outcome.published
    ? `## 正式发行已公开\n\n四个附件均已复核。GitHub 已确认发行 ID ${outcome.release_id} 的公布时间。\n\n[打开公开发行页](${outcome.public_url})`
    : `## 已核对的草稿，待维护者发布\n\n四个附件均已复核。最后一次切换可见性时，GitHub 返回 HTTP 403。再次读取时，同一草稿 ID ${outcome.draft_id} 的标签、文件大小及 SHA-256 仍匹配。\n\n[维护者打开已验草稿](${outcome.draft_url})，选择 **None** 并发布。`;
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,summary+'\n');
  console.log(summary);
}
async function publish(dir,proofDir,tag,object,commit,toolsCommit) {
  const token = process.env.GH_TOKEN;
  delete process.env.GH_TOKEN;
  assert.ok(token,'The protected publication step needs its ephemeral GitHub token');
  assert.equal(process.env.GITHUB_REPOSITORY,repo);
  if (process.env.GITHUB_EVENT_NAME === 'push') {
    assert.equal(process.env.GITHUB_REF,'refs/tags/'+tag);
  } else {
    assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');
    assert.equal(process.env.GITHUB_REF,'refs/heads/main');
    assert.equal(process.env.RECOVER,tag+'@'+object);
    assert.equal(process.env.EXPECTED,commit);
  }
  assert.match(tag,/^personal-v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/);
  sha(object); sha(commit); sha(toolsCommit);
  assert.equal(command('git',['rev-parse','HEAD']).trim(),toolsCommit);
  checkRemoteTag(tag,object,toolsCommit);
  const files = await verifyOuter(dir);
  for (const platform of platforms) {
    const proof = await json(join(proofDir,platform+'.json'));
    assert.ok(matchesProof(proof,platform,commit,files),'Mismatched native proof: '+platform);
  }
  // Authenticated requests go only to GitHub's API and its validated asset-upload endpoint.
  const ghEnv = {PATH:process.env.PATH,HOME:process.env.HOME,GH_TOKEN:token,
    GH_HOST:'github.com',GH_PROMPT_DISABLED:'1'};
  const gh = (...args) => command('gh',args,{env:ghEnv,stdio:['ignore','pipe','pipe']});
  const collection = 'repos/'+repo+'/releases';
  const sourceMarker = '<!-- personal-offline '+object+' '+toolsCommit+' '+commit+' run ';
  const findRelease = () => {
    const candidates = new Map();
    const pages = JSON.parse(gh('api','--paginate','--slurp',collection+'?per_page=100&lookup='+Date.now()));
    for (const item of pages.flat()) {
      if (item.tag_name === tag || item.body?.includes(sourceMarker)) candidates.set(item.id,item);
    }
    // The tag endpoint and the list can become visible at different times.
    try {
      const byTag = JSON.parse(gh('api',collection+'/tags/'+tag+'?lookup='+Date.now()));
      candidates.set(byTag.id,byTag);
    } catch (error) { if (!String(error.stderr).includes('HTTP 404')) throw error; }
    if (!candidates.size) {
      try {
        const {databaseId} = JSON.parse(gh('release','view',tag,'--repo',repo,'--json','databaseId'));
        assert.ok(Number.isSafeInteger(databaseId) && databaseId>0);
        const draft = JSON.parse(gh('api',collection+'/'+databaseId));
        candidates.set(draft.id,draft);
      } catch (error) {
        if (!/release not found|HTTP 404/i.test(String(error.stderr))) throw error;
      }
    }
    const matches = Array.from(candidates.values());
    assert.ok(matches.length <= 1,'Conflicting releases use the selected tag');
    return matches[0];
  };
  const marker = sourceMarker+process.env.GITHUB_RUN_ID+' -->';
  let release = findRelease();
  if (!release) {
    const notes = 'Download the ZIP for your operating system, extract it and open Portfolio. The package includes the bilingual site and eight offline tools.\n\nWebsite source: '+commit+'\nBuild and verification code: '+toolsCommit+'\n\n'+marker;
    // The POST reply contains the authoritative release ID. Do not try to rediscover a new
    // draft immediately via the eventually consistent listing or derive its ID from a web URL.
    release = JSON.parse(gh('api','--method','POST',collection,'-f','tag_name='+tag,
      '-f','name=TTKK-TK personal site '+tag,
      '-f','body='+notes,'-F','draft=true','-f','make_latest=false'));
  }
  assert.ok(Number.isSafeInteger(release.id) && release.id > 0,'A GitHub release ID is required');
  const get = () => JSON.parse(gh('api',collection+'/'+release.id+'?readback='+Date.now()));
  assert.ok(release.body?.includes(sourceMarker),'An existing release is for a different tool, site or tag object.');
  assert.equal(release.tag_name,tag,'The draft must already refer to the verified tag');
  console.log('Verified GitHub release ID '+release.id+' for '+tag);
  console.log('Maintainer page: '+release.html_url);
  const verifyAssets = (current,complete) => verifiedAssetNames(current,files,complete);
  const present = verifyAssets(release,!release.draft);
  if (!release.draft) {
    return recordOutcome(finishVerifiedRelease(release,{verify:record => verifyAssets(record,true)}));
  }
  for (const name of expected) {
    if (present.has(name)) continue;
    const url = new URL(release.upload_url.replace(/\{[^}]+\}$/,''));
    assert.equal(url.origin,'https://uploads.github.com');
    assert.equal(url.pathname,'/repos/'+repo+'/releases/'+release.id+'/assets');
    url.search = new URLSearchParams({name}).toString();
    const result = await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(150000),
      headers:{Authorization:'Bearer '+token,'User-Agent':'TTKK-TK-personal-offline',
        'Content-Type':name.endsWith('.zip')?'application/zip':'text/plain'},
      body:await readFile(join(dir,name))});
    assert.equal(result.status,201,'GitHub asset upload: '+name);
    let asset = await result.json();
    assert.ok(Number.isSafeInteger(asset.id) && asset.id > 0);
    assert.equal(asset.name,name);
    for (let attempt=0;!asset.digest && attempt<6;attempt++) {
      await new Promise(resolve => setTimeout(resolve,2000));
      asset = JSON.parse(gh('api',collection+'/assets/'+asset.id+'?readback='+Date.now()));
    }
    assert.equal(verifyAssets({assets:[asset]},false).has(name),true);
  }
  let current;
  for (let attempt=0;attempt<8;attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve,2000));
    current = get();
    if (verifyAssets(current,false).size === expected.length) break;
  }
  verifyAssets(current,true);
  checkRemoteTag(tag,object,toolsCommit);
  // The tag and its commit were independently verified. Supplying these fields
  // on PATCH can make GitHub require workflow/ref modification permissions.
  await recordOutcome(finishVerifiedRelease(current,{
    patch:() => JSON.parse(gh('api','--method','PATCH',collection+'/'+release.id,'-F','draft=false','-f','make_latest=false')),
    read:get,
    verify:record => {
      assert.equal(record.id,release.id);
      assert.equal(record.tag_name,tag);
      assert.ok(record.body?.includes(sourceMarker),'Source revisions changed');
      checkRemoteTag(tag,object,toolsCommit);
      verifyAssets(record,true);
    }
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
 const [mode,...args] = process.argv.slice(2);
 switch (mode) {
  case 'bases': await downloadBases(...args); break;
  case 'archives': console.log(await verifyOuter(...args)); break;
  case 'native': await native(...args); break;
  case 'proofs': await selectProofs(...args); break;
  case 'publish': await publish(...args); break;
  default: throw Error('Expected bases DIR | archives DIR | native DIR PLATFORM COMMIT PROOF | proofs DIR INPUT OUTPUT COMMIT | publish DIR PROOFS TAG TAG_OBJECT CONTENT_COMMIT TOOLS_COMMIT');
 }
}
