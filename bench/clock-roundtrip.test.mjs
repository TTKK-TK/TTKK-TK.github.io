import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,cleanInput,exportRecord,importInputs} from './cases.mjs';
import {caseURL,readSharedCase} from './share.mjs';
import {runCase} from './checks.mjs';
import {experiment,fromQuery} from '../clocks/model.mjs';

const oldCases=[
  ['?case=clocks',[[1000,1042,1047,1045],[1300,1330,1339,1364],[1600,1652,1652,1642],[1900,1937,1950,1953]],[10,30]],
  ['?case=clocks&mode=sym&rounds=2&offset=10',[[1000,1040,1045,1065],[1300,1328,1337,1345]],[-8,28]],
  ['?case=clocks&mode=zero&rounds=3&offset=-60',[[1000,940,945,1005],[1300,1240,1249,1309],[1600,1540,1540,1600]],[-60,-60]],
  ['?case=clocks&mode=fault',[[1000,1042,1047,1045],[1300,1330,1339,1364],[1600,1652,1652,1642],[1900,2137,2150,1953]],null]
];
test('old links and three-field v2 inputs reproduce the original four-timestamp samples and joint intervals',async()=>{
  const oldV1=exportRecord(defaults,{});oldV1.version=1;delete oldV1.inputs.clocks;delete oldV1.inputs.score;
  assert.deepEqual(importInputs(oldV1),defaults);
  for(const [query,stampValues,joint] of oldCases){
    const {input}=readSharedCase(query);
    const legacy={mode:input.mode,count:input.count,offset:input.offset},v2=exportRecord(defaults,{});
    v2.inputs.clocks=legacy;
    assert.deepEqual(importInputs(v2).clocks,input);
    const r=await runCase('clocks',legacy);
    assert.deepEqual(r.evidence.observations.map(x=>[x.t1,x.t2,x.t3,x.t4]),stampValues);
    assert.deepEqual(r.comparisons.find(row=>row.key==='clockJoint').actual,joint);
    assert.deepEqual(readSharedCase(caseURL('en','clocks',input).search).input,input);
  }
});
test('all link modes carry physical clock inputs, match each stamp and reference interval; view-only options leave outputs intact',async()=>{
  for(const mode of ['asym','sym','zero','fault'])for(const [f,r,p,n,z] of [[0,80,24,4,-60],[80,0,0,1,60],[41,7,19,3,11]]){
    const clock=fromQuery(new URLSearchParams({mode,f,r,p,n,z,i:3,truth:1}));
    for(const lang of ['zh','en']){
      const input=readSharedCase(caseURL(lang,'clocks',clock).search).input;
      const product=experiment(clock),report=await runCase('clocks',input);
      assert.deepEqual(report.evidence.observations,product.rows.map(({t1,t2,t3,t4})=>({t1,t2,t3,t4})));
      const range=x=>x?[x.lo,x.hi]:null;
      assert.deepEqual(report.comparisons.find(x=>x.key==='clockRounds').expected,product.exchanges.map(x=>range(x.range)));
      assert.deepEqual(report.comparisons.find(x=>x.key==='clockJoint').expected,range(product.intersection.range));
      assert.ok(report.comparisons.every(x=>x.match));assert.ok(!Object.hasOwn(input,'round')&&!Object.hasOwn(input,'reveal'));
    }
  }
  for(const [key,value] of [['forward',81],['reverse',-1],['work',25],['work',null],['forward','1']]){
    assert.throws(()=>cleanInput('clocks',{...defaults.clocks,[key]:value}));
  }
  for(const q of ['&work=1.5','&forward=90','&reverse=-10'])assert.equal(readSharedCase('?case=clocks'+q),null);
});
