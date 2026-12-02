import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {defaults,ids,terrainFixture,cleanInput,exportRecord,importInputs} from './cases.mjs';
import {runCase,compareWater,compareRoutes,compareAudio,comparePrint,compareScore,compareClocks} from './checks.mjs';
import {compose} from '../score/model.mjs';
import {midi} from '../score/sound.mjs';
import {experiment} from '../clocks/model.mjs';
import {thresholdDrainage,enumerateRoutes,packetEvents,inspectPCM} from './reference.mjs';
import {analyzeTerrain,followDrop} from '../field/hydrology.mjs';
import {solve} from '../routes/model.mjs';
import {soundtrack,network,evaluate,reconstruct,wav} from '../jitter/model.mjs';
import {terrainRelief} from '../assets/personal-terrain.mjs';
import {renderPlate} from '../prints/plate.mjs';
const by=(r,k)=>r.comparisons.find(c=>c.key===k);
test('all six product modules agree with the independent methods at their default settings',async()=>{
  const records=await Promise.all(ids.map(id=>runCase(id,defaults[id])));
  assert.ok(records.every(r=>r.status==='pass'));
  assert.equal(by(records[0],'spill').actual,4);assert.equal(by(records[0],'increase').actual,16);
  assert.equal(by(records[1],'routeCost').actual,12);assert.equal(by(records[1],'numberRoutes').actual,2);
  assert.equal(by(records[2],'deadline').actual,115);assert.equal(by(records[2],'silentPackets').actual,56);
  assert.equal(records[2].evidence.arrivalMsByPacket.length,120);
  assert.equal(records[2].evidence.renderedWavSha256,'52b607e9625299995a461b395d016a553fcaa0f0bb51fe15a72eeac029bba50c');
  assert.equal(by(records[3],'capPaths').actual,21);assert.equal(records[3].evidence.vertices,4570);
  assert.equal(records[3].evidence.sha256,'a4d14cda1391b190138688927eb15e3ba45d6abf2cec413520c922720260ed9e');
  assert.deepEqual(await runCase('print',defaults.print),records[3]);
  assert.equal(by(records[4],'midiPitch').actual[9],84);
  assert.equal(by(records[4],'midiTicks').actual,7680);
  assert.deepEqual(by(records[5],'clockJoint').actual,[10,30]);
  assert.equal(by(records[5],'clockMiddle').actual,20);
  assert.equal(records.reduce((n,r)=>n+r.comparisons.length,0),33);
});
test('the independent decoded score detects a wrong note even with matching note on/off and legal MIDI',async()=>{
  const sample=midi(compose(defaults.score));
  for(let i=0;i<sample.length-1;i++)if([128,144].includes(sample[i])&&sample[i+1]===84)sample[i+1]=83;
  const changed=compareScore(defaults.score,sample);
  assert.equal(changed.status,'difference');
  assert.deepEqual([by(changed,'midiPitch').actual[9],by(changed,'midiPitch').expected[9]],[83,84]);
  assert.throws(()=>compareScore(defaults.score,sample.subarray(0,30)));
  for(const line of ['ridge','meridian','ascent','descent'])for(const scale of ['minor','major'])
    assert.equal((await runCase('score',{line,scale,bpm:scale==='major'?60:144})).status,'pass');
});
test('whole-millisecond clock enumeration detects a shifted estimate and an inconsistent four-exchange record',async()=>{
  for(const mode of ['zero','sym','asym','fault'])for(const count of [1,3,4])for(const offset of [-60,0,60])
    assert.equal((await runCase('clocks',{mode,count,offset})).status,'pass');
  const altered=experiment(defaults.clocks);
  altered.intersection.range={...altered.intersection.range,lo:11};
  assert.equal(by(compareClocks(defaults.clocks,altered),'clockJoint').match,false);
  const fault=await runCase('clocks',{...defaults.clocks,mode:'fault'});
  assert.equal(by(fault,'clockJoint').actual,null);
  assert.equal(by(fault,'clockMiddle').expected,null);
});
test('threshold search admits both spillways on a tie and detects incorrect filled cells or routes',async()=>{
  for(let gate=0;gate<=9;gate++){
    const r=await runCase('water',{gate});assert.equal(r.status,'pass');assert.equal(by(r,'spill').actual,Math.min(Math.max(1,gate),6));
  }
  assert.deepEqual(thresholdDrainage(terrainFixture(6),5,5,12).eligibleOutlets,[2,14]);
  const grid=terrainFixture(4),model=analyzeTerrain(grid,5,5),drop=followDrop(model,12);
  model.filled[7]+=1;drop.cells=[12,drop.outlet];
  const bad=compareWater(defaults.water,grid,model,drop);
  assert.equal(bad.status,'difference');assert.equal(by(bad,'filled').match,false);assert.equal(by(bad,'validRoute').match,false);
});
test('simple-path enumeration distinguishes equal, zero, unreachable and missing alternatives',async()=>{
  const graph=[{id:'AB',a:'A',b:'B',cost:1},{id:'AC',a:'A',b:'C',cost:2},{id:'BC',a:'B',b:'C',cost:1}];
  assert.deepEqual(enumerateRoutes(graph,'A','C',[]),{cost:2,paths:['A–B–C','A–C'],enumerated:2});
  assert.equal((await runCase('routes',{from:'G',to:'G',closed:[]})).comparisons[0].actual,0);
  assert.equal((await runCase('routes',{from:'A',to:'G',closed:['EG','FG']})).comparisons[0].expected,null);
  const actual=solve(defaults.routes);actual.paths.pop();
  const bad=compareRoutes(defaults.routes,actual);assert.equal(by(bad,'routeCost').match,true);assert.equal(by(bad,'routeList').match,false);
});
test('arrivals precede equal-time deadlines; a changed byte in a silent packet or startup is exposed',()=>{
  assert.deepEqual(packetEvents([{seq:1,sendMs:0,arrivalMs:35},{seq:2,sendMs:40,arrivalMs:null}],35).map(e=>e.status),['onTime','lost']);
  const x=defaults.audio,source=soundtrack(),packets=network(x.profile),decisions=evaluate(packets,x.buffer);
  const bytes=wav(reconstruct(source,decisions));bytes[44]=1;bytes[44+2*(35*24+2*960)]=5;
  const bad=compareAudio(x,packets,decisions,source,bytes);
  assert.equal(bad.status,'difference');assert.equal(by(bad,'pcmDifferences').actual,2);assert.equal(by(bad,'chosenNonzero').actual,1);
  assert.equal(bad.evidence.nonzeroStartupSamples,1);assert.equal(bad.evidence.chosenPeak,5);
  assert.throws(()=>inspectPCM(bytes.subarray(0,30),source,[],35,3),/RIFF/);
});
test('vector checker finds a changed coordinate, absent painted cap, outside bitmap, and broken use',async()=>{
  const s=defaults.print,svg=renderPlate(s),raw=terrainRelief().layers;
  const changed=svg.replace(/(id="c2" d="M)(-?[\d.]+)/,(_,prefix,value)=>prefix+String(Number(value)+1))
    .replace(/<use href="#c3"[^>]*\/>/,'').replace('</svg>','<image href="outside.png"/><use href="#unknown"/></svg>');
  const result=await comparePrint(s,changed,raw);
  assert.equal(result.status,'difference');assert.equal(by(result,'capPaths').match,true);assert.equal(by(result,'wrongVertices').actual,1);
  assert.equal(by(result,'paintedCaps').actual,1);assert.equal(by(result,'badLinks').actual,2);assert.equal(by(result,'vectorOnly').actual,false);
  assert.deepEqual(await readFile(new URL('../prints/proof.svg',import.meta.url),'utf8'),svg);
  for(const input of [{angle:0,gap:1,ink:'clay'},{angle:345,gap:3,ink:'indigo'}])assert.equal((await runCase('print',input)).status,'pass');
});
test('records can restore bounded inputs; claimed results in an imported report are never consumed',()=>{
  const doc=exportRecord(defaults,{});doc.cases=[{caseId:'water',status:'pass',unsafe:'untrusted'}];
  assert.deepEqual(importInputs(doc),defaults);assert.throws(()=>importInputs({...doc,version:3}));
  const old=structuredClone(doc);old.version=1;delete old.inputs.score;delete old.inputs.clocks;old.inputs.water.gate=7;
  assert.deepEqual(importInputs(old),{...defaults,water:{gate:7}});
  assert.throws(()=>importInputs({...old,version:2}));
  assert.throws(()=>cleanInput('audio',{...defaults.audio,packet:Infinity}));assert.throws(()=>cleanInput('routes',{from:['A'],to:'G',closed:[]}));
  assert.throws(()=>cleanInput('print',{...defaults.print,angle:3}));assert.throws(()=>cleanInput('water',{gate:'4'}));
});
