import test from 'node:test';
import assert from 'node:assert/strict';
import {edgeId,legCosts,links,nodeIds,presets,readConditions,solve,writeConditions} from './model.mjs';

test('the four published examples follow the annotated link costs',()=>{
  const expected=[
    ['open',10,['ABDEG']],['detour',12,['ABDFG']],
    ['tie',12,['ABDFG','ABEG']],['cut',Infinity,[]],
  ];
  for(const [key,cost,paths] of expected){
    const r=solve({closed:presets[key]});
    assert.equal(r.cost,cost);assert.deepEqual(r.paths.map(p=>p.join('')),paths);
    for(const p of r.paths)assert.equal(legCosts(p).reduce((a,b)=>a+b,0),cost);
  }
  assert.deepEqual(legCosts(['A','B','D','E','G']),[3,2,2,3]);
});
test('every snapshot shows costs after relaxing the stated links; each step is stable',()=>{
  const r=solve({closed:['DE']});
  assert.deepEqual(r.steps.map(s=>s.node),[null,'A','B','C','D','E','F','G']);
  const [initial,first]=r.steps;
  assert.equal(initial.distance.A,0);assert.equal(initial.distance.B,Infinity);
  assert.equal(first.distance.B,3);assert.equal(first.distance.C,4);
  assert.deepEqual(first.updates.map(u=>u.next),['B','C']);
  assert.equal(r.steps.find(s=>s.node==='F').updates.find(u=>u.next==='G').kind,'equal');
  for(const [i,s] of r.steps.entries()){
    assert.equal(s.settled.length,i);
    if(!i)continue;
    const previous=r.steps[i-1];
    assert.equal(s.distance[s.node],Math.min(...nodeIds.filter(n=>!previous.settled.includes(n)).map(n=>previous.distance[n])));
    for(const u of s.updates){
      assert.equal(u.old,previous.distance[u.next]);assert.equal(u.candidate,s.distance[s.node]+u.cost);
      assert.equal(s.distance[u.next],Math.min(u.old,u.candidate));
    }
  }
});
test('the same endpoint is reachable at zero even with every link closed',()=>{
  const off=links.map(l=>l.id),r=solve({from:'G',to:'G',closed:off});
  assert.equal(r.cost,0);assert.deepEqual(r.paths,[['G']]);assert.equal(r.steps.length,2);
  assert.deepEqual(solve({from:'G',to:'A',closed:off}).paths,[]);
});
test('shared conditions round-trip with unknown values filtered and no duplicate closures',()=>{
  const state=readConditions('?from=G&to=B&off=FG,AB,UNKNOWN,AB');
  assert.deepEqual(state,{from:'G',to:'B',closed:['AB','FG']});
  assert.deepEqual(readConditions(writeConditions(state)),state);
  assert.deepEqual(readConditions('?from=X&to=bad&off=nope'),{from:'A',to:'G',closed:[]});
});
test('all 1,024 link-failure combinations and 49 ordered endpoint pairs match simple-path enumeration',()=>{
  // The reference visits every simple path. It never chooses a nearest node,
  // relaxes an edge, or consults the implementation's distance/predecessor arrays.
  for(let mask=0;mask<(1<<links.length);mask++){
    const closed=links.filter((_,i)=>mask&(1<<i)).map(l=>l.id);
    const neighbors=Object.fromEntries(nodeIds.map(id=>[id,[]]));
    for(const {id,a,b,cost} of links)if(!closed.includes(id)){neighbors[a].push([b,cost]);neighbors[b].push([a,cost]);}
    for(const from of nodeIds){
      const best=Object.fromEntries(nodeIds.map(id=>[id,Infinity])),all=Object.fromEntries(nodeIds.map(id=>[id,[]]));
      const queue=[[from,0]];
      while(queue.length){
        const [path,cost]=queue.pop(),last=path.at(-1);
        if(cost<best[last]){best[last]=cost;all[last]=[path];}
        else if(cost===best[last])all[last].push(path);
        for(const [next,delta] of neighbors[last])if(!path.includes(next))queue.push([path+next,cost+delta]);
      }
      for(const to of nodeIds){
        const actual=solve({from,to,closed});
        assert.equal(actual.cost,best[to]);assert.deepEqual(actual.paths.map(p=>p.join('')),all[to].sort());
        for(const path of actual.paths)assert.ok(path.slice(1).every((n,i)=>!closed.includes(edgeId(n,path[i]))));
      }
    }
  }
});
