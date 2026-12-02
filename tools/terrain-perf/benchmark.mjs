import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {cpus} from 'node:os';
import {fileURLToPath} from 'node:url';
import {baseline,source,terrainPath,moduleURL,instrumentOnce,compareEditions,sha} from './reference.mjs';

const self=fileURLToPath(import.meta.url),warmup=10,pairs=40,firstPairs=7;
function numbers(values){
  const sorted=[...values].sort((a,b)=>a-b);
  const quantile=f=>{
    const pos=(sorted.length-1)*f,i=Math.floor(pos),j=Math.ceil(pos);
    return Number((sorted[i]+(sorted[j]-sorted[i])*(pos-i)).toFixed(3));
  };
  return {p10:quantile(.1),median:quantile(.5),p90:quantile(.9)};
}
const freshBuild=(m)=>{m.resetBenchCache();const start=performance.now();m.terrainRelief();return performance.now()-start;};
function counterCopy(s){
  s=instrumentOnce(s,'function contour(points, triangles, border, level) {',
    'function contour(points, triangles, border, level) { counts.clipVisits += triangles.length; counts.borderVisits += border.length;');
  s=instrumentOnce(s,'next.set(exit, entry);','counts.crossings++; next.set(exit, entry);');
  if(s.includes('function indexTriangles(')){
    s=instrumentOnce(s,'const bins = levels.map(() => []);','counts.indexTriangles += triangles.length; counts.indexVertices += points.length; const bins = levels.map(() => []);');
    s=instrumentOnce(s,'const mid = (lo + hi) >>> 1;','counts.vertexComparisons++; const mid = (lo + hi) >>> 1;');
  }
  return s+'\nexport const counts={indexTriangles:0,indexVertices:0,vertexComparisons:0,clipVisits:0,borderVisits:0,crossings:0};';
}
function stageCopy(s){
  s=instrumentOnce(s,'const n = RESOLUTION, points = [], triangles = [], border = [];','const start = performance.now(); const n = RESOLUTION, points = [], triangles = [], border = [];');
  s=instrumentOnce(s,'const peak = Math.max(...points.map(p => p[2]));','const meshDone = performance.now(); const peak = Math.max(...points.map(p => p[2]));');
  s=instrumentOnce(s,'for (let i = 0; i <= LEVELS; i++) {','const clipStart = performance.now(); for (let i = 0; i <= LEVELS; i++) {');
  const end=s.includes('return {layers, peak};')?'return {layers, peak};':'relief = {layers, peak};';
  s=instrumentOnce(s,end,'stages.push([meshDone-start,clipStart-meshDone,performance.now()-clipStart]); '+end);
  return s+'\nexport const stages=[]; export function resetBenchCache(){relief=undefined;}';
}
if(process.argv[2]==='--first'){
  if(!['old','new'].includes(process.argv[3]))throw Error('Unknown edition');
  const s=source(terrainPath,process.argv[3]==='old'),m=await import(moduleURL(s));
  const start=performance.now();m.terrainRelief();console.log(performance.now()-start);
}else{
  const scripts=[source(terrainPath,true),source(terrainPath)],counts=[],stages=[],warm=[[],[]],first=[[],[]],mods=[];
  for(const s of scripts){
    const observed=await import(moduleURL(counterCopy(s)));observed.terrainRelief();counts.push(observed.counts);
    const phased=await import(moduleURL(stageCopy(s)));
    for(let i=0;i<22;i++)freshBuild(phased);
    const take=phased.stages.slice(7);
    stages.push(Object.fromEntries(['mesh','prepareLevels','contours'].map((n,i)=>[n,numbers(take.map(r=>r[i])).median])));
    mods.push(await import(moduleURL(s+'\nexport function resetBenchCache(){relief=undefined;}')));
  }
  // Alternate before/after order; do not run either side in parallel. Geometry is
  // rebuilt from scratch each time; module parse, rendering and cache hits are excluded.
  for(let i=0;i<warmup+pairs;i++)for(const j of i%2?[1,0]:[0,1]){
    const ms=freshBuild(mods[j]);if(i>=warmup)warm[j].push(ms);
  }
  for(let i=0;i<firstPairs;i++)for(const j of i%2?[1,0]:[0,1]){
    const time=execFileSync(process.execPath,[self,'--first',j?'new':'old'],{encoding:'utf8',windowsHide:true});
    first[j].push(Number(time.trim()));
  }
  const equality=await compareEditions(...scripts),summary=values=>({baseline:numbers(values[0]),optimized:numbers(values[1])});
  const raw=process.argv.includes('--samples')?{warmed:warm.map(a=>a.map(x=>Number(x.toFixed(3)))),first:first.map(a=>a.map(x=>Number(x.toFixed(3))))}:undefined;
  console.log(JSON.stringify({baseline,moduleBytesSHA256:{baseline:sha(scripts[0]),optimized:sha(scripts[1])},node:process.version,platform:process.platform,architecture:process.arch,cpu:cpus()[0]?.model,
    size:{grid:'57 x 57',points:3249,triangles:6272,waterlines:39,borderEdges:224},
    counts:{baseline:counts[0],optimized:counts[1]},stageMs:{baseline:stages[0],optimized:stages[1]},
    warmed:{warmupPerSide:warmup,measuredPairs:pairs,ms:summary(warm)},firstBuild:{singleBuildProcessesPerSide:firstPairs,ms:summary(first)},rawMs:raw,...equality},null,2));
}
