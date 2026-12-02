import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {checkVersion} from './check-public.mjs';
import {filename} from './verify-release.mjs';

const sha256 = data=>createHash('sha256').update(data).digest('hex');
const tag = 'personal-v1.2.0';
const root = 'https://github.com/TTKK-TK/TTKK-TK.github.io/releases';
const download = root + '/download/' + tag + '/';

function fixture() {
  const bodies = {};
  const entry = {version:'1.2.0',siteCommit:'a'.repeat(40),files:[]};
  for (const platform of ['windows-x64','linux-x64','macos-arm64']) {
    const body = Buffer.from('sample archive for ' + platform);
    bodies[filename(platform)] = body;
    entry.files.push({platform,bytes:body.length,sha256:sha256(body)});
  }
  bodies.SHA256SUMS = Buffer.from(entry.files.map(file=>file.sha256+'  '+filename(file.platform)+'\n').join(''));
  const release = {tag_name:tag,html_url:root+'/tag/'+tag,draft:false,prerelease:false,
    published_at:'2026-12-02T20:27:00Z',body:'Website source: '+entry.siteCommit,
    assets:Object.entries(bodies).map(([name,body])=>({
      name, size:body.length, digest:'sha256:'+sha256(body), state:'uploaded', browser_download_url:download+name,
    }))};
  const calls = [];
  async function request(url,options) {
    calls.push(url);
    assert.equal(options.method,'GET');
    assert.equal(options.credentials,'omit');
    assert.equal(options.headers,undefined);
    if (url === 'https://api.github.com/repos/TTKK-TK/TTKK-TK.github.io/releases/tags/'+tag) return Response.json(release);
    assert.ok(url.startsWith(download));
    const body = bodies[url.slice(download.length)];
    assert.ok(body);
    return new Response(body);
  }
  return {entry,bodies,release,calls,request};
}

test('metadata only needs two anonymous GETs and full verification fetches three additional archives',async()=>{
  const f=fixture();
  assert.equal((await checkVersion(f.entry,{request:f.request})).manifest,sha256(f.bodies.SHA256SUMS));
  assert.equal(f.calls.length,2);
  f.entry.publishedAt=f.release.published_at;
  const result=await checkVersion(f.entry,{request:f.request,scanBytes:true});
  assert.ok(result.scanBytes);
  assert.deepEqual(f.calls.slice(-3),f.entry.files.map(a=>download+filename(a.platform)));
});

test('rejects a changed catalogue digest, size, publication state, source or a missing release asset',async()=>{
  for (const [alter,pattern] of [
    [f=>{f.entry.files[0].sha256='0'.repeat(64);},/Checksum list/],
    [f=>{f.entry.files[0].bytes++;},/windows-x64/],
    [f=>{f.release.draft=true;},/draft/],
    [f=>{f.release.prerelease=true;},/prerelease/],
    [f=>{f.release.tag_name='personal-v9.0.0';},/release tag/],
    [f=>{f.release.published_at=null;},/publication date/],
    [f=>{f.entry.publishedAt='2026-12-02T20:27:01Z';},/Publication time differs/],
    [f=>{f.entry.siteCommit='b'.repeat(40);},/Website source/],
    [f=>{f.release.assets.pop();},/Expected values/],
    [f=>{f.release.assets[0].state='pending';},/uploaded/],
  ]) {
    const f=fixture();alter(f);
    await assert.rejects(checkVersion(f.entry,{request:f.request}),pattern);
  }
});

test('rejects the same-size corrupt archive and both short and long responses',async()=>{
  for (const [alter,pattern] of [
    [buf=>Buffer.alloc(buf.length),/Downloaded SHA-256/],
    [buf=>buf.subarray(1),/Downloaded byte count/],
    [buf=>Buffer.concat([buf,Buffer.alloc(1)]),/exceeds expected size/],
  ]) {
    const f=fixture(),name=filename('linux-x64');
    f.bodies[name]=alter(f.bodies[name]);
    await assert.rejects(checkVersion(f.entry,{request:f.request,scanBytes:true}),pattern);
  }
});

test('rejects an altered checksum list or digest and reports anonymous GitHub rate limiting',async()=>{
  const repeated=fixture();
  repeated.bodies.SHA256SUMS=Buffer.concat([repeated.bodies.SHA256SUMS,repeated.bodies.SHA256SUMS]);
  await assert.rejects(checkVersion(repeated.entry,{request:repeated.request}),/repeated checksum/);
  const altered=fixture();
  altered.release.assets.find(a=>a.name==='SHA256SUMS').digest='sha256:'+'b'.repeat(64);
  await assert.rejects(checkVersion(altered.entry,{request:altered.request}),/SHA256SUMS/);
  const limited=()=>Promise.resolve(new Response('',{status:403,headers:{'x-ratelimit-remaining':'0','x-ratelimit-reset':'1900000000'}}));
  await assert.rejects(checkVersion(altered.entry,{request:limited}),/HTTP 403.*rate limit.*resets/);
});
