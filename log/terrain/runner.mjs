import {terrainHeight,terrainResolution,buildTerrainRelief} from '../../assets/personal-terrain.mjs';
import {baselineRevision,buildBefore} from './reference.mjs';

const hex=buffer=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));

// Length-prefixed, little-endian uint32 counts and Float64 coordinates, in draw order.
// Count bytes first so the serialized buffer has exactly the required size.
export async function geometryFingerprint(model){
  let bytes=4,rings=0,vertices=0;
  for(const layer of model.layers){
    bytes+=4;rings+=layer.rings.length;
    for(const ring of layer.rings){
      bytes+=4;vertices+=ring.length;
      for(const point of ring)bytes+=4+8*point.length;
    }
  }
  const view=new DataView(new ArrayBuffer(bytes));let at=0;
  const count=n=>{view.setUint32(at,n,true);at+=4;};
  count(model.layers.length);
  for(const layer of model.layers){
    count(layer.rings.length);
    for(const ring of layer.rings){
      count(ring.length);
      for(const point of ring){
        count(point.length);
        for(const coordinate of point){view.setFloat64(at,coordinate,true);at+=8;}
      }
    }
  }
  const [ringSHA256,modelSHA256]=await Promise.all([digest(view.buffer),digest(new TextEncoder().encode(JSON.stringify(model)))]);
  return {layers:model.layers.length,rings,vertices,ringSHA256,modelSHA256};
}

// An untimed, independent census of the common input. It visits every triangle
// for every level and evaluates min < level <= max, without using the production index.
export async function inspectWork(){
  const n=terrainResolution,points=n*n,levels=39;
  const heights=new Float64Array(points);
  const input=new DataView(new ArrayBuffer(points*8));
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i,h=terrainHeight(2*i/(n-1)-1,2*j/(n-1)-1);
    heights[k]=h;input.setFloat64(k*8,h,true);
  }
  const spacing=Math.max(...heights)/38.45;
  const perLevel=Array(levels).fill(0);
  function visit(a,b,c){
    const lo=Math.min(heights[a],heights[b],heights[c]),hi=Math.max(heights[a],heights[b],heights[c]);
    for(let i=0;i<levels;i++){const z=i*spacing;if(lo<z&&z<=hi)perLevel[i]++;}
  }
  for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){
    const a=j*n+i,b=a+1,d=a+n,c=d+1;
    if((i+j)%2){visit(a,b,d);visit(b,c,d);}else{visit(a,b,c);visit(a,c,d);}
  }
  const triangles=2*(n-1)**2,borderEdges=4*(n-1);
  return {resolution:n,points,triangles,levels,borderEdges,borderVisits:borderEdges*levels,
    indexedTriangles:triangles,indexedPoints:points,beforeVisits:triangles*levels,afterVisits:perLevel.reduce((sum,x)=>sum+x,0),
    afterVisitsByLevel:perLevel,inputSHA256:await digest(input.buffer)};
}

const turn=()=>new Promise(resolve=>setTimeout(resolve,0));
const median=a=>{const list=[...a].sort((x,y)=>x-y),m=list.length>>1;return (list.length%2?list[m]:(list[m-1]+list[m])/2);};
const builders={before:buildBefore,after:buildTerrainRelief};
export async function runTerrainBenchmark({pairs=7,signal,onProgress=()=>{}}={}){
  if(!Number.isInteger(pairs)||pairs<1||pairs>12)throw new RangeError('Choose between 1 and 12 measured pairs.');
  const warmupSamples=[],samples=[],last={};
  async function samplePhase(phase,count,rows){
    onProgress({phase,done:0,total:count});
    for(let i=0;i<count;i++){
      const order=i%2?['after','before']:['before','after'],row={order};
      for(const name of order){
        await turn();signal?.throwIfAborted();
        const begin=performance.now();
        const model=builders[name]();
        const elapsed=performance.now()-begin;
        last[name]=model;row[name+'Ms']=elapsed;
      }
      rows.push(row);onProgress({phase,done:i+1,total:count});
    }
  }
  signal?.throwIfAborted();
  await samplePhase('warmup',3,warmupSamples);
  await samplePhase('measure',pairs,samples);
  onProgress({phase:'verify',done:0,total:1});await turn();signal?.throwIfAborted();
  const before=await geometryFingerprint(last.before),after=await geometryFingerprint(last.after);
  const work=await inspectWork();
  const equal=before.ringSHA256===after.ringSHA256&&before.modelSHA256===after.modelSHA256;
  await turn();signal?.throwIfAborted();onProgress({phase:'verify',done:1,total:1});
  return {format:'ttkk-terrain-rebuild',version:1,scope:'full-relief-cold-geometry',baselineRevision,
    warmupSamples,samples,median:{beforeMs:median(samples.map(x=>x.beforeMs)),afterMs:median(samples.map(x=>x.afterMs))},
    geometry:{before,after,equal},work};
}
