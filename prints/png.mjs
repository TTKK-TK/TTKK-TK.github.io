import {paper} from './plate.mjs';

const signature=[137,80,78,71,13,10,26,10];
const table=Uint32Array.from({length:256},(_,i)=>{
  let value=i;for(let bit=0;bit<8;bit++)value=(value&1)?0xedb88320^(value>>>1):value>>>1;
  return value>>>0;
});
function physicalChunk(){
  const bytes=new Uint8Array(21),view=new DataView(bytes.buffer);
  view.setUint32(0,9);bytes.set([112,72,89,115],4); // pHYs
  const pixelsPerMetre=Math.round(300/.0254);
  view.setUint32(8,pixelsPerMetre);view.setUint32(12,pixelsPerMetre);bytes[16]=1;
  let crc=0xffffffff;
  for(const b of bytes.subarray(4,17))crc=table[(crc^b)&255]^(crc>>>8);
  view.setUint32(17,(crc^0xffffffff)>>>0);return bytes;
}
// Canvas encoders typically write 96 dpi. Insert the requested physical density
// immediately after IHDR, preserving the original compressed pixels and color data.
export function withPrintDensity(bytes){
  if(!signature.every((b,i)=>bytes[i]===b))throw new Error('Invalid PNG signature');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),parts=[bytes.subarray(0,8)];
  let offset=8,ended=false;
  while(offset+12<=bytes.length){
    const length=view.getUint32(offset),end=offset+12+length;
    if(end>bytes.length)throw new Error('Truncated PNG chunk');
    const kind=String.fromCharCode(...bytes.subarray(offset+4,offset+8));
    if(offset===8&&(kind!=='IHDR'||length!==13))throw new Error('Missing PNG header');
    if(kind!=='pHYs')parts.push(bytes.subarray(offset,end));
    if(offset===8)parts.push(physicalChunk());
    offset=end;
    if(kind==='IEND'){ended=length===0&&offset===bytes.length;break;}
  }
  if(!ended)throw new Error('Missing PNG end');
  const result=new Uint8Array(parts.reduce((sum,part)=>sum+part.length,0));
  let dest=0;for(const part of parts){result.set(part,dest);dest+=part.length;}
  return result;
}
export async function makePrintPng(svg,paperColor){
  const highRes=svg.replace('width="210mm" height="297mm"','width="'+paper.pixelWidth+'" height="'+paper.pixelHeight+'"');
  const url=URL.createObjectURL(new Blob([highRes],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const image=new Image();image.src=url;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=paper.pixelWidth;canvas.height=paper.pixelHeight;
    const context=canvas.getContext('2d',{alpha:false});
    if(!context)throw new Error('Canvas unavailable');
    // Rounding ISO A4 to integer pixels leaves a subpixel margin on one axis.
    context.fillStyle=paperColor;context.fillRect(0,0,paper.pixelWidth,paper.pixelHeight);
    context.drawImage(image,0,0,paper.pixelWidth,paper.pixelHeight);
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('PNG encoding failed')),'image/png'));
    return new Blob([withPrintDensity(new Uint8Array(await blob.arrayBuffer()))],{type:'image/png'});
  }finally{URL.revokeObjectURL(url);}
}
