import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repo = 'TTKK-TK/TTKK-TK.github.io';
const platforms = ['windows-x64','linux-x64','macos-arm64'];
const sumName = 'SHA256SUMS';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const filename = platform => 'TTKK-Site-Demo-' + platform + '.zip';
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
async function verifyOuter(dir) {
  assert.deepEqual((await readdir(dir)).sort(),expected,'Expected three ZIPs and the shared checksums');
  const checksumBytes = await readFile(join(dir,sumName));
  const sums = {};
  for (const line of checksumBytes.toString('utf8').trimEnd().split(/\r?\n/)) {
    const match = /^([a-f0-9]{64})  (TTKK-Site-Demo-(?:windows-x64|linux-x64|macos-arm64)\.zip)$/.exec(line);
    assert.ok(match && !sums[match[2]],'Invalid or repeated checksum line');
    sums[match[2]] = match[1];
  }
  assert.deepEqual(Object.keys(sums).sort(),platforms.map(filename).sort());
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
  // gh alone receives the ephemeral token. It communicates with the official GitHub host.
  const ghEnv = {PATH:process.env.PATH,HOME:process.env.HOME,GH_TOKEN:token,
    GH_HOST:'github.com',GH_PROMPT_DISABLED:'1'};
  const gh = (...args) => command('gh',args,{env:ghEnv,stdio:['ignore','pipe','pipe']});
  const collection = 'repos/'+repo+'/releases';
  const findRelease = () => {
    const pages = JSON.parse(gh('api','--paginate','--slurp',collection+'?per_page=100'));
    const matches = pages.flat().filter(release => release.tag_name === tag);
    assert.ok(matches.length <= 1,'Conflicting releases use the selected tag');
    return matches[0];
  };
  const marker = '<!-- personal-offline '+object+' '+toolsCommit+' '+commit+' run '+process.env.GITHUB_RUN_ID+' -->';
  let release = findRelease();
  if (!release) {
    const notes = 'Download the ZIP for your operating system, extract it and open Portfolio. The package includes the bilingual site and eight offline tools.\n\nWebsite source: '+commit+'\nBuild and verification code: '+toolsCommit+'\n\n'+marker;
    gh('release','create',tag,'--repo',repo,'--verify-tag','--draft','--latest=false','--title','TTKK-TK personal site '+tag,'--notes',notes);
    release = findRelease();
  }
  assert.ok(release,'Created draft is not visible');
  const get = () => JSON.parse(gh('api',collection+'/'+release.id));
  assert.equal(release.tag_name,tag);
  assert.ok(release.body?.includes(marker),'An existing release belongs to a different run; leaving it intact.');
  function verifyAssets(current,complete) {
    const seen = new Set();
    for (const asset of current.assets) {
      const local = files[asset.name];
      assert.ok(local && !seen.has(asset.name),'Unexpected release asset');
      assert.equal(asset.state,'uploaded'); assert.equal(asset.size,local.bytes);
      assert.equal(asset.digest,'sha256:'+local.sha256,asset.name);
      seen.add(asset.name);
    }
    if (complete) assert.deepEqual([...seen].sort(),expected);
    return seen;
  }
  const present = verifyAssets(release,!release.draft);
  if (!release.draft) return;
  for (const name of expected) if (!present.has(name)) gh('release','upload',tag,resolve(dir,name),'--repo',repo);
  verifyAssets(get(),true);
  checkRemoteTag(tag,object,toolsCommit);
  gh('api','--method','PATCH','repos/'+repo+'/releases/'+release.id,'-F','draft=false','-f','make_latest=false');
  const published = get();
  assert.equal(published.draft,false); verifyAssets(published,true);
  console.log(published.html_url);
}

const [mode,...args] = process.argv.slice(2);
switch (mode) {
  case 'bases': await downloadBases(...args); break;
  case 'archives': console.log(await verifyOuter(...args)); break;
  case 'native': await native(...args); break;
  case 'proofs': await selectProofs(...args); break;
  case 'publish': await publish(...args); break;
  default: throw Error('Expected bases DIR | archives DIR | native DIR PLATFORM COMMIT PROOF | proofs DIR INPUT OUTPUT COMMIT | publish DIR PROOFS TAG TAG_OBJECT CONTENT_COMMIT TOOLS_COMMIT');
}
