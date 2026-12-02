import {analyzeTerrain,followDrop} from '../field/hydrology.mjs';
import {links,solve} from '../routes/model.mjs';
import {network,evaluate,soundtrack,reconstruct,wav} from '../jitter/model.mjs';
import {renderPlate} from '../prints/plate.mjs';
import {terrainHeight,terrainRelief,terrainResolution} from '../assets/personal-terrain.mjs';
import {compose} from '../score/model.mjs';
import {midi} from '../score/sound.mjs';
import {experiment} from '../clocks/model.mjs';
import {readMidi,referenceScore,enumerateOffsets} from './music-clock-reference.mjs';
import {thresholdDrainage,enumerateRoutes,packetEvents,inspectPCM,inspectVector} from './reference.mjs';

import {cleanInput,sources,terrainFixture} from './cases.mjs';
export {ids,defaults} from './cases.mjs';

function compare(key,actual,expected){return {key,actual,expected,match:JSON.stringify(actual)===JSON.stringify(expected)};}
function report(caseId,input,comparisons,evidence){
  return {caseId,input,status:comparisons.every(c=>c.match)?'pass':'difference',comparisons,evidence,sources:sources[caseId]};
}
async function sha256(bytes){
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');
}
export function compareWater(input,grid,model,drop){
  const oracle=thresholdDrainage(grid,5,5,12),actual=Array.from(model.filled);
  const sum=values=>values.reduce((s,v,i)=>s+v-grid[i],0);
  const path=drop.cells,isAdjacent=path.every((v,i)=>{
    if(!i)return v===12;const p=path[i-1];
    return p!==v&&Math.abs(p%5-v%5)<=1&&Math.abs(Math.floor(p/5)-Math.floor(v/5))<=1&&actual[v]<=actual[p];
  });
  const valid=path.at(-1)===drop.outlet&&oracle.eligibleOutlets.includes(drop.outlet)&&new Set(path).size===path.length&&isAdjacent;
  return report('water',input,[
    compare('spill',actual[12],oracle.filled[12]),compare('increase',sum(actual),sum(oracle.filled)),
    compare('filled',actual,oracle.filled),compare('validRoute',valid,true),
  ],{width:5,height:5,terrain:grid,startIndex:12,routeIndices:path,outletIndex:drop.outlet,eligibleOutlets:oracle.eligibleOutlets});
}
export function compareRoutes(input,actual){
  const oracle=enumerateRoutes(links,input.from,input.to,input.closed);
  const paths=actual.paths.map(p=>p.join('–')).sort(),cost=Number.isFinite(actual.cost)?actual.cost:null;
  return report('routes',input,[compare('routeCost',cost,oracle.cost),compare('numberRoutes',paths.length,oracle.paths.length),compare('routeList',paths,oracle.paths)],
    {weights:links.map(({id,cost})=>({link:id,ms:cost})),simplePathsEnumerated:oracle.enumerated,settled:actual.steps.filter(s=>s.node).map(s=>s.node)});
}
export function compareAudio(input,packets,result,pcmSource,waveBytes){
  const ref=packetEvents(packets,input.buffer),one=result.rows[input.packet-1],chosen=ref[input.packet-1];
  const samples=inspectPCM(waveBytes,pcmSource,ref,input.buffer,input.packet);
  const quiet=ref.filter(p=>p.status!=='onTime').length;
  const discrepancies=result.rows.reduce((n,p,i)=>n+Number(p.status!==ref[i].status||p.deadlineMs!==ref[i].deadline),0);
  const source=pcmSource.subarray((input.packet-1)*960,input.packet*960);
  const expectedNonzero=chosen.status==='onTime'?source.reduce((n,s)=>n+Number(s!==0),0):0;
  return report('audio',input,[
    compare('deadline',one.deadlineMs,chosen.deadline),compare('packetState',one.status,chosen.status),
    compare('packetDifferences',discrepancies,0),compare('chosenNonzero',samples.chosenNonzero,expectedNonzero),
    compare('silentPackets',samples.silent,quiet),compare('pcmLength',samples.samples,samples.expectedCount),compare('pcmDifferences',samples.mismatches,0),
  ],{sendMs:one.sendMs,arrivalMs:one.arrivalMs,sequence:one.seq,packets:packets.length,sampleRateHz:24000,samplesPerPacket:960,
    sampleRangeInWav:[input.buffer*24+(input.packet-1)*960,input.buffer*24+input.packet*960],chosenPeak:samples.chosenPeak,nonzeroStartupSamples:samples.nonzeroStartup});
}
export async function comparePrint(input,svg,raw){
  const result=inspectVector(svg,raw,input.angle,input.gap);
  const bytes=new TextEncoder().encode(svg),digest=await sha256(bytes);
  return report('print',input,[
    compare('paperSize',result.physicalSize,['210mm','297mm']),compare('viewBox',result.viewBox,'0 0 840 1188'),
    compare('capPaths',result.actualCaps,result.expectedCaps),compare('ringDifferences',result.details.filter(p=>!p.structureMatches).length,0),
    compare('paintedCaps',result.paintedDifferences,0),compare('wrongVertices',result.wrong,0),compare('badLinks',result.brokenReferences,0),compare('vectorOnly',result.hardwareFree,true),
  ],{sha256:digest,bytes:bytes.length,vertices:result.vertices,tolerancePerAxis:.00501,maximumAxisError:result.maxError,perPath:result.details});
}
export function compareScore(input,bytes){
  const n=terrainResolution;
  const grid=Array.from({length:n*n},(_,i)=>terrainHeight(2*(i%n)/(n-1)-1,2*Math.floor(i/n)/(n-1)-1));
  const actual=readMidi(bytes),ref=referenceScore(input,grid,n);
  const positive=actual.notes.every((note,i)=>note.end>note.start&&note.end<=(actual.notes[i+1]?.start??actual.ticks));
  return report('score',input,[
    compare('midiHeader',[actual.format,actual.tracks,actual.division],[0,1,480]),
    compare('midiPitch',actual.notes.map(note=>note.pitch),ref.pitches),
    compare('midiStarts',actual.notes.map(note=>note.start),ref.starts),
    compare('midiGates',positive,true),compare('midiTempo',actual.tempo,ref.tempo),
    compare('midiTicks',actual.ticks,ref.ticks),
  ],{bytes:bytes.length,tempoMicroseconds:actual.tempo,notes:actual.notes,range:[Math.min(...grid),Math.max(...grid)]});
}
export function compareClocks(input,run){
  const ref=enumerateOffsets(run.rows),pair=r=>r?[r.lo,r.hi]:null;
  const joint=run.intersection.range;
  return report('clocks',input,[
    compare('clockRounds',run.exchanges.map(row=>pair(row.range)),ref.individual),
    compare('clockWire',run.exchanges.map(row=>row.reason?null:row.wireRTT),ref.wire),
    compare('clockPrefixes',run.prefix.map(row=>pair(row.range)),ref.prefix),
    compare('clockJoint',pair(joint),ref.joint),
    compare('clockMiddle',joint?joint.midpoint2/2:null,ref.midpoint),
  ],{observations:run.rows.map(({t1,t2,t3,t4})=>({t1,t2,t3,t4})),offsetsExamined:ref.radius*2+1,unit:'ms'});
}
export async function runCase(id,rawInput,checkpoint=async()=>{}){
  const input=cleanInput(id,rawInput);await checkpoint('product');
  if(id==='water'){
    const grid=terrainFixture(input.gate),model=analyzeTerrain(grid,5,5),drop=followDrop(model,12);
    await checkpoint('reference');return compareWater(input,grid,model,drop);
  }
  if(id==='routes'){const actual=solve(input);await checkpoint('reference');return compareRoutes(input,actual);}
  if(id==='score'){
    const bytes=midi(compose(input));await checkpoint('reference');
    const result=compareScore(input,bytes);result.evidence.midiSha256=await sha256(bytes);return result;
  }
  if(id==='clocks'){const run=experiment(input);await checkpoint('reference');return compareClocks(input,run);}
  if(id==='audio'){
    const packets=network(input.profile),actual=evaluate(packets,input.buffer),source=soundtrack();
    const bytes=wav(reconstruct(source,actual));await checkpoint('reference');
    const result=compareAudio(input,packets,actual,source,bytes);
    result.evidence.arrivalMsByPacket=packets.map(p=>p.arrivalMs);
    result.evidence.sourceWavSha256=await sha256(wav(source));
    result.evidence.renderedWavSha256=await sha256(bytes);
    return result;
  }
  const svg=renderPlate(input),raw=terrainRelief().layers;
  await checkpoint('reference');return comparePrint(input,svg,raw);
}
