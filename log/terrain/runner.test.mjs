import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {buildTerrainRelief,terrainRelief} from '../../assets/personal-terrain.mjs';
import {geometryFingerprint as nodeFingerprint,source,moduleURL,instrumentOnce,terrainPath} from '../../tools/terrain-perf/reference.mjs';
import {baselineRevision,buildBefore} from './reference.mjs';
import {geometryFingerprint,inspectWork,runTerrainBenchmark} from './runner.mjs';

test('a fresh build shares no cached geometry; both ordered byte encoders agree and detect a third-coordinate-only edit',async()=>{
  const cached=terrainRelief(),fresh=buildTerrainRelief(),again=buildTerrainRelief();
  assert.notEqual(fresh,cached);assert.notEqual(again.layers[0].rings,fresh.layers[0].rings);assert.equal(terrainRelief(),cached);
  assert.deepEqual(await geometryFingerprint(fresh),nodeFingerprint(cached));
  assert.deepEqual(fresh,buildBefore());assert.deepEqual(again,fresh);
  const changed=structuredClone(fresh);
  const corner=changed.layers.flatMap(layer=>layer.rings.flat()).find(point=>point.length===3);
  corner[2]+=.00001;
  assert.notEqual((await geometryFingerprint(changed)).ringSHA256,nodeFingerprint(fresh).ringSHA256);
});
test('untimed census equals the actual number of triangles handed to production contour per level',async()=>{
  const current=source(terrainPath),fn='function contour(points, triangles, border, level) {';
  const injected=instrumentOnce(current,fn,fn+' byLevel.push(triangles.length);');
  const observed=await import(moduleURL(injected+'\nexport const byLevel=[];'));
  observed.buildTerrainRelief();const work=await inspectWork();
  assert.deepEqual(work.afterVisitsByLevel,observed.byLevel);
  assert.deepEqual([work.points,work.triangles,work.levels,work.beforeVisits,work.afterVisits,work.borderVisits],[3249,6272,39,244608,7659,8736]);
});
test('positive bounded pairs alternate and return raw warm-up, samples, medians and equal final geometry',async()=>{
  const events=[],r=await runTerrainBenchmark({pairs:2,onProgress:p=>events.push(p)});
  assert.equal(r.warmupSamples.length,3);assert.equal(r.samples.length,2);
  for(const rows of [r.warmupSamples,r.samples])rows.forEach((row,i)=>{
    assert.deepEqual(row.order,i%2?['after','before']:['before','after']);
    for(const ms of [row.beforeMs,row.afterMs])assert.ok(Number.isFinite(ms)&&ms>=0);
  });
  assert.equal(r.median.beforeMs,(r.samples[0].beforeMs+r.samples[1].beforeMs)/2);
  assert.equal(r.geometry.equal,true);assert.deepEqual(r.geometry.after,r.geometry.before);
  assert.deepEqual(events.at(-1),{phase:'verify',done:1,total:1});
  for(const n of [0,1.5,13,Infinity])await assert.rejects(runTerrainBenchmark({pairs:n}),RangeError);
  const ctl=new AbortController();await assert.rejects(runTerrainBenchmark({pairs:5,signal:ctl.signal,onProgress:p=>{if(p.phase==='warmup'&&p.done===1)ctl.abort();}}),{name:'AbortError'});
});
test('historical clipping and uncached assembly agree verbatim with the archived revision when Git history is available',async t=>{
  const root=fileURLToPath(new URL('../../',import.meta.url));let archived;
  try{archived=execFileSync('git',['-C',root,'show',baselineRevision+':assets/personal-terrain.mjs'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).replaceAll('\r\n','\n');}
  catch{t.skip('The optional source comparison requires history containing '+baselineRevision);return;}
  const current=source(terrainPath).replaceAll('\r\n','\n');
  const ref=(await readFile(new URL('./reference.mjs',import.meta.url),'utf8')).replaceAll('\r\n','\n');
  const section=(s,start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start))).trim();
  const heights=section(archived,'function noise(','// Clip each triangle');
  assert.ok(current.includes(heights));assert.ok(ref.includes(section(archived,'const palette','function tint(')));
  assert.ok(ref.includes(section(archived,'function contour(','let relief;')));
  const builder=section(archived,'function makeRelief()','function draw(')
    .replace('function makeRelief()','export function buildBefore()').replace('  if (relief) return relief;\n','')
    .replace('  relief = {layers, peak};\n  return relief;','  return {layers, peak};');
  assert.ok(ref.endsWith(builder+'\n'));
  const original=await import(moduleURL(archived));assert.deepEqual(buildBefore(),original.terrainRelief());
  assert.equal(createHash('sha256').update(archived).digest('hex'),'f9c0dd7372b0cfae45a8913ffed299b74d85fd4a7e57ab1b3c0a6f1241af043a');
});
