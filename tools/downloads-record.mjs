// Build homepage download metadata from the actual release downloads. This
// command never publishes or overwrites remote assets.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
const [tag,directory,projectCountText]=process.argv.slice(2);
const v=/^offline-v(\d+\.\d+\.\d+)$/.exec(tag||'');
const projectCount=Number(projectCountText);
if(!v||!directory||!Number.isSafeInteger(projectCount)||projectCount<1)throw Error('Usage: node tools/downloads-record.mjs offline-vX.Y.Z DOWNLOADED_ASSETS PROJECT_COUNT');
const sums=new Map();
for(const line of (await readFile(join(directory,'SHA256SUMS'),'utf8')).trim().split(/\r?\n/)){
  const m=/^([0-9a-f]{64})  (TTKK-Portfolio-(?:windows-x64|linux-x64|macos-arm64)\.zip)$/.exec(line);
  if(!m||sums.has(m[2]))throw Error('Unrecognized or duplicate checksum entry.');sums.set(m[2],m[1]);
}
if(sums.size!==3)throw Error('Expected three published ZIPs.');
const files=[];
for(const platform of ['windows-x64','linux-x64','macos-arm64']){
  const name='TTKK-Portfolio-'+platform+'.zip',path=join(directory,name),file=await stat(path);
  if(!file.isFile())throw Error('Expected a ZIP file: '+name);
  const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk);
  const digest=hash.digest('hex');if(digest!==sums.get(name))throw Error('Release digest mismatch: '+name);
  files.push({platform,bytes:file.size,sha256:digest});
}
process.stdout.write(JSON.stringify({version:v[1],projectCount,files},null,2)+'\n');
