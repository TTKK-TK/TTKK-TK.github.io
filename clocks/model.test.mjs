import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,settings,generate,analyzeExchange,combine,experiment,asCSV,asRecord,fromQuery,toQuery} from './model.mjs';

// Enumerate candidate offsets on a half-millisecond lattice and transform each
// peer timestamp to local time. No interval formula is used in this reference.
function enumerate(rows){
  const span=2+Math.max(...rows.flatMap(r=>[Math.abs(r.t2-r.t1),Math.abs(r.t3-r.t4)])),ticks=[];
  for(let z=-2*span;z<=2*span;z++){
    const ok=rows.every(r=>2*r.t1<=2*r.t2-z&&2*r.t2-z<=2*r.t3-z&&2*r.t3-z<=2*r.t4);
    if(ok)ticks.push(z);
  }
  return ticks;
}
function checkRange(rows,range){
  const ticks=enumerate(rows);
  if(!range){assert.equal(ticks.length,0);return;}
  assert.equal(ticks[0],2*range.lo);assert.equal(ticks.at(-1),2*range.hi);
  assert.equal(ticks.length,2*(range.hi-range.lo)+1);
}
test('first four readings, both bounds and midpoint bias agree with a hand calculation',()=>{
  const run=experiment(),r=run.rows[0],a=run.exchanges[0];
  assert.deepEqual([r.t1,r.t2,r.t3,r.t4],[1000,1042,1047,1045]);
  assert.deepEqual(a.range,{lo:2,hi:42,width:40,midpoint2:44});assert.equal(a.wireRTT,40);
  assert.equal(a.range.midpoint2/2-defaults.offset,10);
  assert.deepEqual(run.intersection,{range:{lo:10,hi:30,width:20,midpoint2:40},low:10,high:30,lowAt:3,highAt:2,badAt:null});
  assert.equal(run.exchanges[1].range.midpoint2/2,2.5);
});
test('feasible closed intervals match direct causal-order enumeration for every prefix',()=>{
  let seed=7187;const random=m=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%m;};
  for(const mode of ['sym','asym','zero','fault'])for(let k=0;k<45;k++){
    const c={mode,offset:random(121)-60,forward:random(81),reverse:random(81),work:random(25)};
    const run=experiment(c);
    run.rows.forEach((row,i)=>{
      const m=run.exchanges[i];checkRange([row],m.range);checkRange(run.rows.slice(0,i+1),run.prefix[i].range);
      if(!row.stampError){assert.ok(c.offset>=m.range.lo&&c.offset<=m.range.hi);assert.equal(m.range.midpoint2-2*c.offset,row.forward-row.reverse);}
      if(mode==='sym'||mode==='zero')assert.equal(m.range.midpoint2,2*c.offset);
    });
    if(mode!=='fault')assert.ok(c.offset>=run.intersection.low&&c.offset<=run.intersection.high);
    else {assert.equal(run.intersection.range,null);assert.equal(run.intersection.lowAt,4);}
  }
});
test('zero transmission, zero processing, negative offsets and inclusive endpoints are valid',()=>{
  const run=experiment({mode:'zero',offset:-37,work:0});
  assert.equal(run.rows[0].t2,run.rows[0].t3);assert.equal(run.rows[0].t1,run.rows[0].t4);
  for(const r of run.exchanges)assert.deepEqual(r.range,{lo:-37,hi:-37,width:0,midpoint2:-74});
  const one=experiment({forward:0,reverse:5,count:1,offset:-7});assert.equal(one.intersection.high,-7);
  const other=experiment({forward:7,reverse:0,count:1,offset:3});assert.equal(other.intersection.low,3);
});
test('different turnaround times leave all offset bounds unchanged',()=>{
  const fast=experiment({work:0}),slow=experiment({work:24});
  assert.notEqual(fast.rows[2].processing,slow.rows[2].processing);
  assert.deepEqual(fast.exchanges.map(x=>x.range),slow.exchanges.map(x=>x.range));
  assert.deepEqual(fast.intersection,slow.intersection);
});
test('individual contradictions and mutually inconsistent valid exchanges are distinguished',()=>{
  const order=[{t1:20,t2:11,t3:18,t4:19},{t1:10,t2:18,t3:17,t4:22},{t1:0,t2:0,t3:10,t4:9}];
  for(const [i,row] of order.entries()){
    const m=analyzeExchange(row);assert.equal(m.reason,['local-order','peer-order','negative-wire'][i]);assert.equal(m.range,null);checkRange([row],null);
    assert.equal(combine([row]).intersection.badAt,1);
  }
  const fault=experiment({mode:'fault'});assert.ok(fault.exchanges.every(r=>r.range));assert.equal(fault.intersection.range,null);
  assert.equal(fault.intersection.low,197);assert.equal(fault.intersection.high,30);assert.equal(fault.intersection.badAt,null);
  assert.throws(()=>analyzeExchange({t1:0,t2:1.5,t3:2,t4:4}),RangeError);assert.throws(()=>combine([]),RangeError);
  assert.throws(()=>analyzeExchange({t1:NaN,t2:1,t3:4,t4:5}),RangeError);
});
test('independently parsing exported raw timestamps recovers every reported cumulative interval',()=>{
  for(const input of [defaults,{mode:'fault',offset:-20,work:0},{mode:'zero',offset:0},{mode:'sym',forward:1,offset:-60}]){
    const run=experiment(input),lines=asCSV(run).trim().split('\n'),names=lines.shift().split(','),parsed=[];
    const json=JSON.parse(JSON.stringify(asRecord(run)));
    for(const [i,line] of lines.entries()){
      const cells=line.split(','),v=Object.fromEntries(names.map((n,i)=>[n,cells[i]]));
      const obs={id:Number(v.exchange),t1:+v.t1_local_send_ms,t2:+v.t2_peer_receive_ms,t3:+v.t3_peer_send_ms,t4:+v.t4_local_receive_ms};
      assert.deepEqual(json.observations[i],obs);parsed.push(obs);const candidates=enumerate(parsed);
      if(candidates.length){assert.equal(v.prefix_feasible,'true');assert.equal(+v.prefix_lower_ms,candidates[0]/2);assert.equal(+v.prefix_upper_ms,candidates.at(-1)/2);assert.equal(+v.prefix_midpoint_ms,(candidates[0]+candidates.at(-1))/4);}
      else {assert.equal(v.prefix_feasible,'false');assert.equal(v.prefix_midpoint_ms,'');}
    }
  }
});
test('share settings survive a canonical round-trip and simulations produce repeatable records',()=>{
  for(const c of [defaults,{mode:'sym',offset:-60,work:24,forward:48,count:2,round:2,reveal:true},{mode:'zero',count:1,round:8},{mode:'fault',round:4,reveal:true}]){
    assert.deepEqual(fromQuery(toQuery(c)),settings(c));assert.deepEqual(generate(c),generate(c));
  }
  assert.equal(fromQuery('?z=999&p=oops&i=bad').offset,60);
});
