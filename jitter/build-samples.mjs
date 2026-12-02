import {mkdir,writeFile} from 'node:fs/promises';
import {experiment,wav,csv} from './model.mjs';
const out=new URL('./samples/',import.meta.url);await mkdir(out,{recursive:true});
const {a,b,pcmA,pcmB}=experiment();
await Promise.all([writeFile(new URL('default-a.wav',out),wav(pcmA)),writeFile(new URL('default-b.wav',out),wav(pcmB)),writeFile(new URL('default.csv',out),csv(a,b))]);
console.log({A:a.counts,B:b.counts,gapsMs:[a.gapMs,b.gapMs]});
