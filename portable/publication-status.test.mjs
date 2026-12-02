import assert from 'node:assert/strict';
import test from 'node:test';
import { finishVerifiedRelease, verifiedAssetNames } from './verify-release.mjs';

const base = 'https://github.com/TTKK-TK/TTKK-TK.github.io/releases/tag/';
const files = Object.fromEntries(['SHA256SUMS','TTKK-Site-Demo-windows-x64.zip',
  'TTKK-Site-Demo-linux-x64.zip','TTKK-Site-Demo-macos-arm64.zip'].map((name,i) => [name,{bytes:i+10,sha256:String(i).repeat(64)}]));
const assets = Object.entries(files).map(([name,f]) => ({name,size:f.bytes,digest:'sha256:'+f.sha256,state:'uploaded'}));
const draft = {id:123,tag_name:'personal-v9.9.9',draft:true,html_url:base+'untagged-a11ce',published_at:null,assets};
const publicRecord = {...draft,draft:false,published_at:'2025-01-01T00:00:00Z',html_url:base+draft.tag_name};
const verify = record => verifiedAssetNames(record,files,true);
const denied = () => { throw Object.assign(new Error('PATCH failed'),{stderr:'gh: Resource not accessible by integration (HTTP 403)\n'}); };
const unused = () => { throw Error('Unexpected API call'); };

test('publication returns a public URL and no draft action after a confirmed PATCH', () => {
  const result = finishVerifiedRelease(draft,{verify,patch:()=>publicRecord,read:unused});
  assert.deepEqual(result,{published:true,awaiting_maintainer:false,release_id:123,draft_id:'',public_url:publicRecord.html_url,draft_url:''});
  assert.deepEqual(finishVerifiedRelease(publicRecord,{verify,patch:unused,read:unused}),result);
});

test('only the last PATCH permission denial can produce a verified pending draft', () => {
  let verified = 0;
  const result = finishVerifiedRelease(draft,{verify:record=>{verify(record);verified++;},patch:denied,read:()=>draft});
  assert.equal(verified,2);
  assert.deepEqual(result,{published:false,awaiting_maintainer:true,release_id:123,draft_id:123,public_url:'',draft_url:draft.html_url});
  assert.equal(finishVerifiedRelease(draft,{verify,patch:denied,read:()=>publicRecord}).published,true);
});

test('a missing or corrupt uploaded asset, a changed tag, or a different draft remains an error', () => {
  for (const record of [{...draft,assets:[]},{...draft,id:124},{...draft,tag_name:'personal-v9.9.8'},
    {...draft,assets:[...assets.slice(1),{...assets[0],digest:'sha256:'+'f'.repeat(64)}]},
    {...draft,assets:[...assets.slice(1),{...assets[0],size:5}]},
    {...draft,assets:[...assets,assets[0]]}]) {
    assert.throws(()=>finishVerifiedRelease(draft,{verify,patch:denied,read:()=>record}));
  }
  assert.throws(()=>finishVerifiedRelease({...draft,assets:[]},{verify,patch:unused,read:unused}));
  assert.throws(()=>finishVerifiedRelease(draft,{verify,patch:()=>draft,read:unused}),/did not confirm/);
});

test('other failures and unconfirmed publication timestamps never become a pending outcome', () => {
  for (const stderr of ['gh: API rate limit exceeded (HTTP 403)','gh: Access denied (HTTP 403)','gh: Internal Server Error (HTTP 500)']) {
    const error = Object.assign(new Error('original API error'),{stderr});
    assert.throws(()=>finishVerifiedRelease(draft,{verify,patch:()=>{throw error;},read:unused}), e=>e===error);
  }
  assert.throws(()=>finishVerifiedRelease(draft,{verify,patch:denied,read:unused}),/Unexpected API call/);
  assert.throws(()=>finishVerifiedRelease(draft,{verify,patch:()=>({...publicRecord,published_at:null}),read:unused}),/timestamp/);
});
