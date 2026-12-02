import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {rate,packetMs,packetCount,samplesPerPacket,musicMs,network,evaluate,reconstruct,soundtrack,experiment,wav,csv,fromQuery,toQuery,settings,sampleAsset,allowedBuffers} from './model.mjs';

// Separate event-queue implementation. Arrivals enter a set before simultaneous
// playout events; each scheduled deadline inspects that set exactly once.
function reference(packets,buffer){
  const events=[];
  for(const p of packets){
    if(p.arrivalMs!==null)events.push([p.arrivalMs,0,p.seq]);
    events.push([p.sendMs+buffer,1,p.seq]);
  }
  events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
  const received=new Set(),missing=new Set(packets.filter(p=>p.arrivalMs===null).map(p=>p.seq)),status=[];
  for(const [,type,id] of events)if(!type)received.add(id);else status[id-1]=received.has(id)?'onTime':missing.has(id)?'lost':'late';
  return status;
}
test('all 28 allowed buffers match independent event simulation in both profiles',()=>{
  for(const mode of ['steady','pulse']){
    const packets=network(mode);assert.deepEqual(packets,network(mode));
    let previous=Infinity;
    for(let ms=15;ms<=150;ms+=5){
      const result=evaluate(packets,ms);
      assert.deepEqual(result.rows.map(p=>p.status),reference(packets,ms));
      assert.equal(Object.values(result.counts).reduce((a,b)=>a+b),120);
      assert.ok(result.counts.late<=previous);previous=result.counts.late;
    }
  }
});
test('late, missing, exact deadline and reordered arrivals produce distinct outcomes',()=>{
  const reached=[{seq:1,sendMs:0,arrivalMs:99},{seq:2,sendMs:40,arrivalMs:75},{seq:3,sendMs:80,arrivalMs:null},{seq:4,sendMs:120,arrivalMs:155}];
  assert.deepEqual(evaluate(reached,35).rows.map(p=>p.status),['late','onTime','lost','onTime']);
  const {a,b}=experiment();
  assert.deepEqual(a.counts,{onTime:64,late:53,lost:3});assert.deepEqual(b.counts,{onTime:103,late:14,lost:3});
  assert.deepEqual(a.rows.filter(p=>p.status==='lost').map(p=>p.seq),[22,55,103]);
  assert.equal(b.rows[2].arrivalMs,118);assert.equal(a.rows[2].deadlineMs,115);assert.equal(b.rows[2].deadlineMs,175);
  assert.equal(a.gapMs-b.gapMs,1560);
});
test('each reconstructed PCM span is identical to the source or contains 960 measured zeros',()=>{
  const pcm=soundtrack();
  assert.equal(pcm.length,rate*musicMs/1000);
  for(let i=0;i<packetCount;i++)assert.ok(pcm.subarray(i*samplesPerPacket,(i+1)*samplesPerPacket).some(s=>s!==0),'source packet contains a nonzero sample: '+(i+1));
  for(const profile of ['pulse','steady'])for(const buffer of [15,35,95,150]){
    const packets=network(profile),expected=reference(packets,buffer),output=reconstruct(pcm,evaluate(packets,buffer));
    const offset=buffer*rate/1000;assert.equal(output.length,offset+pcm.length);
    assert.ok(output.subarray(0,offset).every(s=>s===0));
    let silent=0;
    for(let i=0;i<packetCount;i++){
      const start=i*samplesPerPacket,chunk=output.subarray(offset+start,offset+start+samplesPerPacket);
      if(expected[i]==='onTime')assert.deepEqual(chunk,pcm.subarray(start,start+samplesPerPacket));
      else {assert.ok(chunk.every(s=>s===0));silent++;}
    }
    assert.equal(silent,expected.filter(s=>s!=='onTime').length);
  }
});
test('original no-script WAV masters and CSV exactly match current simulation',async()=>{
  const {a,b,pcmA,pcmB}=experiment();
  for(const [track,pcm,result] of [['a',pcmA,a],['b',pcmB,b]]){
    const disk=await readFile(new URL('./samples/default-'+track+'.wav',import.meta.url));
    assert.deepEqual(Buffer.from(wav(pcm)),disk);assert.equal(disk.toString('ascii',0,4),'RIFF');assert.equal(disk.readUInt16LE(20),1);
    assert.equal(disk.readUInt32LE(24),24000);assert.equal(disk.readUInt16LE(22),1);assert.equal(disk.readUInt16LE(34),16);
    assert.equal(disk.readUInt32LE(40)/2/rate,(musicMs+result.bufferMs)/1000);
  }
  const report=await readFile(new URL('./samples/default.csv',import.meta.url),'utf8');
  assert.equal(report,csv(a,b));assert.equal(report.trim().split('\n').length,121);
  assert.match(report,/3,80,118,38,115,late,175,onTime/);assert.match(report,/22,840,,,875,lost,935,lost/);
});
test('URLs retain all parameters including reversed and equal A/B buffers',()=>{
  for(const a of [15,35,95,150])for(const b of [15,35,95,150])for(const profile of ['pulse','steady']){
    const conf={a,b,profile};assert.deepEqual(fromQuery(toQuery(conf)),conf);
  }
  assert.deepEqual(fromQuery('?a=bad&b=999&net=other'),{profile:'pulse',a:35,b:150});
  assert.equal(samplesPerPacket,rate*packetMs/1000);
  assert.deepEqual(settings({a:'',b:null}),{profile:'pulse',a:35,b:95});
});
test('all 56 native playback settings match dynamically rendered PCM, including startup silence, after trimming their shared masters',async()=>{
  const music=soundtrack(),names=new Set();
  for(const profile of ['pulse','steady'])for(const buffer of allowedBuffers){
    const asset=sampleAsset(profile,buffer),file=await readFile(new URL('./samples/'+asset.file,import.meta.url));
    names.add(asset.file);assert.equal(asset.referenceMs-asset.skipMs,buffer);
    const rendered=Buffer.from(wav(reconstruct(music,evaluate(network(profile),buffer))));
    assert.deepEqual(file.subarray(44+2*asset.skipMs*rate/1000),rendered.subarray(44));
  }
  assert.equal(names.size,26);assert.deepEqual(new Set((await readdir(new URL('./samples/',import.meta.url))).filter(n=>n.endsWith('.wav'))),names);
});
