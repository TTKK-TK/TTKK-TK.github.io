import test from 'node:test';
import assert from 'node:assert/strict';
import '../plan.js';
const C=globalThis.PocketPlan;

test('every selection pairs languages and deduplicates shared resources',()=>{
 for(let mask=1;mask<(1<<C.slugs.length);mask++){
   const selection=C.slugs.filter((_,i)=>mask&(1<<i));
   const routes=C.paths(selection);
   assert.equal(new Set(routes).size,routes.length);
   for(const slug of C.slugs){
     assert.equal(routes.includes(slug+'/index.html'),selection.includes(slug));
     assert.equal(routes.includes('en/'+slug+'/index.html'),selection.includes(slug));
   }
   assert.equal(routes.includes('assets/whistle-filtered.wav'),selection.includes('whistle'));
   assert.equal(routes.includes('assets/figure-after.png'),selection.includes('figures'));
   assert.equal(routes.includes('assets/horizons.webp'),selection.includes('beats'));
 }
});
test('catalog byte counts are exact and the checked fingerprint covers all admitted files',async()=>{
 const fake={format:2,files:[...C.all].sort().map((path,i)=>({path,bytes:i+1,sha256:'1'.repeat(64)}))};
 fake.bytes=fake.files.reduce((n,f)=>n+f.bytes,0);
 fake.version=await C.sha(new TextEncoder().encode(JSON.stringify(fake.files)));
 await C.validate(fake);
 const first=C.select(fake,['room','saddle','whistle']);
 assert.deepEqual(first.slugs,C.starter);
 assert.equal(first.bytes,first.files.reduce((n,f)=>n+f.bytes,0));
 assert.equal(C.select(fake,C.slugs).bytes,fake.bytes);
 await assert.rejects(C.validate({...fake,bytes:0}));
 await assert.rejects(C.validate({...fake,version:'invalid'}));
 await assert.rejects(C.validate({...fake,files:[...fake.files.slice(1),fake.files[1]]}));
 for(const choice of [[],['unknown'],['room','room']])assert.throws(()=>C.paths(choice));
});
