import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {terrainHeight,terrainResolution,terrainRelief} from '../assets/personal-terrain.mjs';
import {defaults,fromQuery,inks,paper,renderPlate,selectLayers,settings,toQuery} from './plate.mjs';
import {withPrintDensity} from './png.mjs';

const digest=s=>createHash('sha256').update(s).digest('hex');
test('portable controls normalize invalid inputs and round-trip every allowed setting',()=>{
  assert.deepEqual(fromQuery('?a=no&gap=9&ink=constructor'),defaults);
  assert.deepEqual(settings({angle:-45,ink:'__proto__'}),defaults);
  assert.equal(fromQuery('?a=360').angle,0);assert.equal(fromQuery('?a=7').angle,0);
  for(let angle=0;angle<360;angle+=15)for(const gap of [1,2,3])for(const ink of Object.keys(inks)){
    const wanted={angle,gap,ink};assert.deepEqual(fromQuery(toQuery(wanted)),wanted);
  }
});
test('the checked-in no-script plate is precisely the deterministic, self-contained default SVG',async()=>{
  const sample=await readFile(new URL('./proof.svg',import.meta.url),'utf8'),actual=renderPlate();
  assert.equal(sample,actual);assert.equal(actual,renderPlate({...defaults}));
  assert.match(actual,/width="210mm" height="297mm"/);assert.match(actual,/<g id="terrain">/);
  assert.doesNotMatch(actual,/<(?:text|image|script|foreignObject)\b|data:image|@font-face|NaN|Infinity/);
  const ids=new Set([...actual.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
  for(const [,id] of actual.matchAll(/\bhref="([^"]+)"/g)){assert.ok(id.startsWith('#'));assert.ok(ids.has(id.slice(1)));}
  assert.equal(paper.pixelWidth,2480);assert.equal(paper.pixelHeight,3508);
});
test('angles, intervals, and inks make distinct reproducible plates',()=>{
  const variants=new Set();
  for(let angle=0;angle<360;angle+=30)for(const gap of [1,2,3])for(const ink of Object.keys(inks)){
    const hash=digest(renderPlate({angle,gap,ink}));
    assert.ok(!variants.has(hash));variants.add(hash);
  }
  assert.equal(variants.size,108);
});
test('every sampled contour lies on the real homepage triangular elevation surface',()=>{
  const n=terrainResolution,rs=terrainRelief().layers.filter(l=>l.lo>=0);
  assert.equal(rs.length,39);
  const z=Array.from({length:n*n},(_,i)=>terrainHeight(2*(i%n)/(n-1)-1,2*Math.floor(i/n)/(n-1)-1));
  function independentHeight(x,y){
    const fx=(x+1)*(n-1)/2,fy=(y+1)*(n-1)/2;
    const i=Math.min(n-2,Math.floor(fx)),j=Math.min(n-2,Math.floor(fy)),u=fx-i,v=fy-j;
    const a=z[j*n+i],b=z[j*n+i+1],d=z[(j+1)*n+i],c=z[(j+1)*n+i+1];
    if((i+j)%2)return u+v<=1?a*(1-u-v)+b*u+d*v:c*(u+v-1)+b*(1-v)+d*(1-u);
    return u>=v?a*(1-u)+b*(u-v)+c*v:a*(1-v)+d*(v-u)+c*u;
  }
  let checked=0;
  for(const [gap,bands] of [[1,39],[2,20],[3,13]]){
    const selected=selectLayers(gap);assert.equal(selected.length-1,bands);
    assert.equal(selected.at(-1).hi,rs.at(-1).hi);
    for(let i=1;i<selected.length;i++){
      const layer=selected[i];assert.equal(layer.rings,rs[(i-1)*gap].rings);
      assert.equal(selected[i-1].hi,layer.lo);
      for(const ring of layer.rings)for(const [x,y] of ring){
        if(Math.abs(x)>1-1e-10||Math.abs(y)>1-1e-10)continue; // square clipping edges
        assert.ok(Math.abs(independentHeight(x,y)-layer.lo)<1e-9);checked++;
      }
    }
  }
  assert.ok(checked>5000);
});
function chunks(raw){
  const bytes=Buffer.from(raw),out=[];let offset=8;
  while(offset<bytes.length){
    const n=bytes.readUInt32BE(offset),kind=bytes.toString('ascii',offset+4,offset+8);
    out.push({kind,data:bytes.subarray(offset+8,offset+8+n),crc:bytes.readUInt32BE(offset+8+n)});
    offset+=n+12;
  }
  return out;
}
test('PNG density editing preserves IDAT, writes one 300-dpi chunk with a valid CRC, and can be repeated',()=>{
  const original=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2iQAAAAASUVORK5CYII=','base64');
  const output=withPrintDensity(original),after=chunks(output),before=chunks(original);
  assert.deepEqual(after.map(c=>c.kind),['IHDR','pHYs','IDAT','IEND']);
  const phys=after[1];assert.equal(phys.data.readUInt32BE(0),11811);assert.equal(phys.data.readUInt32BE(4),11811);assert.equal(phys.data[8],1);
  let crc=0xffffffff;for(const b of Buffer.concat([Buffer.from('pHYs'),phys.data])){crc^=b;for(let i=0;i<8;i++)crc=(crc&1)?(crc>>>1)^0xedb88320:crc>>>1;}
  assert.equal(phys.crc,(crc^0xffffffff)>>>0);
  assert.deepEqual(after.find(c=>c.kind==='IDAT').data,before.find(c=>c.kind==='IDAT').data);
  assert.deepEqual(withPrintDensity(output),output);assert.throws(()=>withPrintDensity(original.subarray(0,25)));
  assert.throws(()=>withPrintDensity(new Uint8Array(8)));
});
