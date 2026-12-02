import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainRelief} from '../assets/personal-terrain.mjs';
import {renderPlate} from '../prints/plate.mjs';
import {editions,geometryFingerprint,moduleURL,sha,source,terrainPath} from '../tools/terrain-perf/reference.mjs';

test('all nested ring coordinates, metadata and three original SVG editions are byte-stable',()=>{
  const model=terrainRelief();
  assert.strictEqual(terrainRelief(),model,'ordinary consumers still share a cached geometry object');
  assert.deepEqual(geometryFingerprint(model),{
    layers:43,rings:48,vertices:9056,
    ringSHA256:'3832ec5d878408a674a780b6f302aa5aa928865b29ea2ebeb194678494c9bd1e',
    modelSHA256:'e5b7b00f6b35fb57a7983b6366a6e106f6d3e046cba1438c02cc23b7874230f3',
  });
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
