import {mkdir,writeFile} from 'node:fs/promises';
import {experiment,wav,csv,network,evaluate,reconstruct,soundtrack,sampleAsset,allowedBuffers} from './model.mjs';
const out=new URL('./samples/',import.meta.url);await mkdir(out,{recursive:true});
const {a,b}=experiment(),source=soundtrack();
for(const mode of ['pulse','steady'])for(const delay of allowedBuffers){
  const asset=sampleAsset(mode,delay);if(asset.skipMs)continue;
  const pcm=reconstruct(source,evaluate(network(mode),delay));await writeFile(new URL(asset.file,out),wav(pcm));
}
await writeFile(new URL('default.csv',out),csv(a,b));
console.log({A:a.counts,B:b.counts,gapsMs:[a.gapMs,b.gapMs]});
