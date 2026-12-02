import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainRelief} from '../assets/personal-terrain.mjs';
import {renderPlate} from '../prints/plate.mjs';
import {editions,geometryFingerprint,instrumentOnce,moduleURL,sha,source,terrainPath} from '../tools/terrain-perf/reference.mjs';

test('indexed contours exactly match a full mesh walk on the current runtime',async()=>{
  const model=terrainRelief();
  assert.strictEqual(terrainRelief(),model,'ordinary consumers still share a cached geometry object');
  // Engine math libraries may differ in the last binary digits of exp/pow.
  // Use the same runtime for both constructions and compare every raw coordinate.
  const fullWalk=instrumentOnce(source(terrainPath),'indexTriangles(points, triangles, levels);',
    'levels.map(level => triangles.filter(triangle => triangle.some(i => points[i][2] < level) && triangle.some(i => points[i][2] >= level)));');
  const reference=await import(moduleURL(fullWalk));
  const observed=geometryFingerprint(model);
  assert.deepEqual(observed,geometryFingerprint(reference.terrainRelief()));
  assert.deepEqual([observed.layers,observed.rings,observed.vertices],[43,48,9056]);
  // Also catch changes shared by both paths, down to a billionth of a model unit.
  const portable=JSON.stringify(model,(_,value)=>typeof value==='number'?Math.round(value*1e9):value);
  assert.equal(sha(portable),'2491d79f1d35aa3bae1e272e10e9a10e2358b93c48e1fe5806dc6437e6c04c8a');
});
test('the three published SVG print editions retain their original bytes',()=>{
  const historical=[
    [164155,'a4d14cda1391b190138688927eb15e3ba45d6abf2cec413520c922720260ed9e'],
    [120524,'1ae138f023413bad17ad59c8cda242a48139c8919a3957269ee98e0e8ced0ae8'],
    [319200,'948cbe58db7c639c104930d3c775e7d7604bf18c5d803821a40df7741c806436'],
  ];
  assert.deepEqual(editions.map(p=>{const svg=renderPlate(p);return [Buffer.byteLength(svg),sha(svg)];}),historical);
});
test('layer buckets equal brute filtering in original triangle order on exact, near and flat boundaries',async()=>{
  // Expose the private index only in this in-memory copy, keeping the site API unchanged.
  const {indexTriangles}=await import(moduleURL(source(terrainPath)+'\nexport {indexTriangles};'));
  const levels=[-.3,0,.1,.2,.1*3,1,2],heights=[-.5,-.3,0,.1,.1-Number.EPSILON,.1+Number.EPSILON,.2,.3,.1*3,1,2,3];
  const points=heights.map((h,i)=>[i,0,h]),triangles=[];
  for(let a=0;a<points.length;a++)for(let b=points.length-1;b>=0;b--)for(let c=0;c<points.length;c+=2)triangles.push([a,b,c]);
  const bins=indexTriangles(points,triangles,levels);
  for(const [i,level] of levels.entries()){
    const expected=triangles.filter(t=>t.some(v=>heights[v]<level)&&t.some(v=>heights[v]>=level));
    assert.equal(bins[i].length,expected.length);
    expected.forEach((triangle,j)=>assert.strictEqual(triangle,bins[i][j]));
  }
});
