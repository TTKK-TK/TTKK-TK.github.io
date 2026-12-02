import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const baseline='e23c46f259d7385f63b22c30158b40e7f269994a';
export const root=fileURLToPath(new URL('../../',import.meta.url));
export const terrainPath='assets/personal-terrain.mjs';
export const editions=[{angle:315,gap:2,ink:'moss'},{angle:330,gap:3,ink:'indigo'},{angle:45,gap:1,ink:'clay'}];
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function source(file,old=false){
  if(!old)return readFileSync(new URL('../../'+file,import.meta.url),'utf8');
  try{return execFileSync('git',['-C',root,'show',baseline+':'+file],{encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024});}
  catch{throw Error('The optional benchmark needs Git history containing '+baseline+'.');}
}
export const moduleURL=s=>'data:text/javascript;base64,'+Buffer.from(s,'utf8').toString('base64');
export function instrumentOnce(s,needle,replacement){
  if(s.split(needle).length!==2)throw Error('Benchmark hook no longer identifies one occurrence: '+needle);
  return s.replace(needle,()=>replacement);
}
export function geometryFingerprint(model){
  // Prefix every nested list with its length, and hash each raw coordinate in
  // little-endian IEEE-754, including the z present on exact square corners.
  const hash=createHash('sha256'),bytes=Buffer.alloc(8);let rings=0,vertices=0;
  const count=n=>{bytes.writeUInt32LE(n,0);hash.update(bytes.subarray(0,4));};
  count(model.layers.length);
  for(const layer of model.layers){
    count(layer.rings.length);
    for(const ring of layer.rings){
      rings++;vertices+=ring.length;count(ring.length);
      for(const point of ring){
        count(point.length);
        for(const value of point){bytes.writeDoubleLE(value,0);hash.update(bytes);}
      }
    }
  }
  return {layers:model.layers.length,rings,vertices,ringSHA256:hash.digest('hex'),modelSHA256:sha(JSON.stringify(model))};
}
export async function compareEditions(oldSource,newSource){
  const oldModule=await import(moduleURL(oldSource)),newModule=await import(moduleURL(newSource));
  const before=geometryFingerprint(oldModule.terrainRelief()),after=geometryFingerprint(newModule.terrainRelief());
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Full ordered geometry changed');
  const priorPrint=source('prints/plate.mjs',true)
    .replace('../assets/personal-terrain.mjs',moduleURL(oldSource))
    .replace('./lettering.mjs',moduleURL(source('prints/lettering.mjs',true)));
  const printBefore=await import(moduleURL(priorPrint)),printNow=await import('../../prints/plate.mjs');
  const svg=editions.map(input=>{
    const a=printBefore.renderPlate(input),b=printNow.renderPlate(input);
    if(a!==b)throw Error('SVG bytes changed: '+JSON.stringify(input));
    return {input,bytes:Buffer.byteLength(b),sha256:sha(b)};
  });
  return {geometry:after,svg};
}
