import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTerrain, createField, followDrop } from './hydrology.mjs';
import { routePath, catchmentPath } from './map.mjs';
import { terrainHeight, terrainResolution } from '../assets/personal-terrain.mjs';

const boundary=(i,w,h)=>i<w || i>=(h-1)*w || i%w===0 || i%w===w-1;
function adjacent(i,w,h){
  const ns=[];
  for(let y=Math.max(0,Math.floor(i/w)-1);y<=Math.min(h-1,Math.floor(i/w)+1);y++)
    for(let x=Math.max(0,i%w-1);x<=Math.min(w-1,i%w+1);x++)if(y*w+x!==i)ns.push(y*w+x);
  return ns;
}
// Independent exhaustive connectivity reference. Raise a water level through
// every distinct elevation and ask when this starting cell first reaches an edge.
function firstReachableLevel(z,w,h,start) {
  for(const level of [...new Set(z)].sort((a,b)=>a-b)) {
    if(z[start]>level)continue;
    const queue=[start], seen=new Set(queue);
    for(let cursor=0;cursor<queue.length;cursor++) {
      const i=queue[cursor];if(boundary(i,w,h))return level;
      for(const j of adjacent(i,w,h))if(!seen.has(j)&&z[j]<=level){seen.add(j);queue.push(j);}
    }
  }
  throw Error('no boundary');
}
test('water crosses a closed bowl at its actual spill and retains the measured ground',()=>{
  const m=analyzeTerrain([8,8,8,8,8, 8,1,1,1,8, 8,1,0,1,4, 8,1,1,1,8, 8,8,8,8,8],5,5);
  assert.equal(m.elevation[12],0);assert.equal(m.filled[12],4);
  const path=followDrop(m,12);assert.equal(path.outlet,14);assert.equal(path.drop,-4);
  assert.equal(path.cells[0],12);assert.equal(path.cells.at(-1),14);
});
test('D8 compares gradient per unit length and keeps a stable equal-slope choice',()=>{
  const m=analyzeTerrain([4,5,20,20,10,20,20,20,20],3,3);
  assert.equal(m.receiver[4],1); // 5/1 is steeper than 6/sqrt(2).
  const tie=analyzeTerrain([20,5,20,5,10,20,20,20,20],3,3);
  assert.equal(tie.receiver[4],1);
  const diagonal=analyzeTerrain([0,9,9,9,10,9,9,9,9],3,3);
  assert.equal(followDrop(diagonal,4).distance,Math.SQRT2);
});
test('an edge cell ends immediately, including a one-cell terrain',()=>{
  const m=analyzeTerrain([12],1,1);
  assert.deepEqual(followDrop(m,0),{cells:[0],outlet:0,catchment:1,distance:0,drop:0});
  assert.throws(()=>followDrop(m,1),RangeError);
  assert.throws(()=>analyzeTerrain([NaN],1,1),RangeError);
  assert.throws(()=>analyzeTerrain([],0,1),RangeError);
});
test('small random depressions match threshold-connectivity and conserve every cell',()=>{
  let seed=1897;const draw=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  for(let pass=0;pass<35;pass++) {
    const w=3+draw()%4,h=3+draw()%4;
    const z=Array.from({length:w*h},()=>draw()%13);
    const m=analyzeTerrain(z,w,h), totals=new Uint32Array(z.length);
    for(let i=0;i<z.length;i++) {
      assert.equal(m.filled[i],firstReachableLevel(z,w,h,i));
      const seen=new Set();let cell=i;
      while(m.receiver[cell]>=0){
        assert.ok(!seen.has(cell));seen.add(cell);
        const next=m.receiver[cell];assert.ok(adjacent(cell,w,h).includes(next));assert.ok(m.filled[next]<=m.filled[cell]);cell=next;
      }
      assert.ok(boundary(cell,w,h));assert.equal(m.outlet[i],cell);totals[cell]++;
    }
    assert.deepEqual(m.catchment,totals);assert.equal(totals.reduce((a,b)=>a+b),w*h);
  }
});
test('homepage samples, coordinates and full catchments agree with the published map',()=>{
  const m=createField();assert.equal(m.width,terrainResolution);assert.equal(m.height,57);
  const samples=Array.from({length:57*57},(_,i)=>terrainHeight(2*(i%57)/56-1,2*Math.floor(i/57)/56-1));
  const lo=Math.min(...samples),hi=Math.max(...samples);
  for(let i=0;i<samples.length;i++)assert.ok(Math.abs(m.elevation[i]-100*(samples[i]-lo)/(hi-lo))<1e-10);
  for(const [start,outlet,visits,area] of [[1457,10,33,666],[2122,2508,15,179],[2312,3237,19,398]]){
    const trip=followDrop(m,start);assert.equal(trip.outlet,outlet);assert.equal(trip.cells.length,visits);assert.equal(trip.catchment,area);
  }
  assert.equal(m.filled.filter((z,i)=>z>m.elevation[i]).length,44);
  assert.equal(m.catchment.reduce((a,b)=>a+b),3249);
});
test('map paths align with cell centers and the highlighted area covers the outlet group',()=>{
  const m=analyzeTerrain([9,1,9,9,8,9,9,9,9],3,3);
  const path=followDrop(m,4);assert.equal(routePath(path.cells,3),'M1.5 1.5 L1.5 0.5');
  assert.equal(catchmentPath(m,1),'M1 0h1v1h-1zM1 1h1v1h-1z');
});
