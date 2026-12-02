// Independent checkers. No product implementation is imported here.
export function thresholdDrainage(grid,width,height,start){
  const levels=[...new Set(grid)].sort((a,b)=>a-b);
  const edge=i=>i<width||i>=width*(height-1)||i%width===0||i%width===width-1;
  function exits(cell,level){
    if(grid[cell]>level)return [];
    const seen=new Set([cell]),queue=[cell],found=[];
    for(let head=0;head<queue.length;head++){
      const i=queue[head],cx=i%width,cy=Math.floor(i/width);
      if(edge(i))found.push(i);
      for(let y=Math.max(0,cy-1);y<=Math.min(height-1,cy+1);y++){
        for(let x=Math.max(0,cx-1);x<=Math.min(width-1,cx+1);x++){
          const j=y*width+x;
          if(!seen.has(j)&&grid[j]<=level){seen.add(j);queue.push(j);}
        }
      }
    }
    return found.sort((a,b)=>a-b);
  }
  const filled=grid.map((_,i)=>levels.find(h=>exits(i,h).length>0));
  return {filled,eligibleOutlets:exits(start,filled[start])};
}

export function enumerateRoutes(edges,from,to,closed){
  // Enumerate every simple source–destination path, then select the cheapest.
  const complete=[],pending=[{path:[from],cost:0}],off=new Set(closed);
  while(pending.length){
    const {path,cost}=pending.pop(),last=path.at(-1);
    if(last===to){complete.push({path,cost});continue;}
    for(const edge of edges){
      if(off.has(edge.id))continue;
      const neighbor=edge.a===last?edge.b:edge.b===last?edge.a:null;
      if(neighbor===null||path.includes(neighbor))continue;
      pending.push({path:[...path,neighbor],cost:cost+edge.cost});
    }
  }
  const min=complete.reduce((best,item)=>Math.min(best,item.cost),Infinity);
  return {cost:Number.isFinite(min)?min:null,paths:complete.filter(p=>p.cost===min).map(p=>p.path.join('–')).sort(),enumerated:complete.length};
}

export function packetEvents(packets,bufferMs){
  const events=[],lost=new Set();
  for(const p of packets){
    if(p.arrivalMs===null)lost.add(p.seq);
    else events.push({time:p.arrivalMs,kind:0,id:p.seq});
    events.push({time:p.sendMs+bufferMs,kind:1,id:p.seq});
  }
  events.sort((a,b)=>a.time-b.time||a.kind-b.kind||a.id-b.id);
  const arrived=new Set(),classified=new Map();
  for(const event of events){
    if(event.kind===0)arrived.add(event.id);
    else classified.set(event.id,{deadline:event.time,status:arrived.has(event.id)?'onTime':lost.has(event.id)?'lost':'late'});
  }
  return packets.map(p=>classified.get(p.seq));
}

export function inspectPCM(bytes,source,decisions,bufferMs,chosen){
  // Walk the RIFF chunks instead of assuming that payload follows a 44-byte header.
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const text=(at,n)=>String.fromCharCode(...bytes.subarray(at,at+n));
  if(bytes.length<12||text(0,4)!=='RIFF'||text(8,4)!=='WAVE'||v.getUint32(4,true)+8!==bytes.length)throw Error('Invalid RIFF/WAVE size');
  let format,channels,rate,bits,start=-1,length=0;
  for(let at=12;at+8<=bytes.length;){
    const kind=text(at,4),size=v.getUint32(at+4,true),body=at+8;
    if(body+size>bytes.length)throw Error('Truncated WAV chunk');
    if(kind==='fmt '&&size>=16){format=v.getUint16(body,true);channels=v.getUint16(body+2,true);rate=v.getUint32(body+4,true);bits=v.getUint16(body+14,true);}
    if(kind==='data'){start=body;length=size;}
    at=body+size+(size%2);
  }
  if(format!==1||channels!==1||rate!==24000||bits!==16||start<0||length%2)throw Error('Expected 24 kHz mono 16-bit PCM');
  const count=length/2,lead=bufferMs*24;
  const expectedCount=lead+source.length,perPacket=960;
  let mismatches=Math.abs(count-expectedCount),silent=0,chosenPeak=0,chosenNonzero=0,chosenMismatches=0,nonzeroStartup=0;
  for(let i=0;i<Math.min(lead,count);i++)if(v.getInt16(start+2*i,true)!==0){nonzeroStartup++;mismatches++;}
  for(let p=0;p<decisions.length;p++){
    let peak=0,nonzero=0,different=0;
    for(let j=0;j<perPacket;j++){
      const sample=p*perPacket+j,offset=lead+sample;
      if(offset>=count)continue; // length difference already counted
      const actual=v.getInt16(start+2*offset,true),expected=decisions[p].status==='onTime'?source[sample]:0;
      if(actual!==0)nonzero++;
      peak=Math.max(peak,Math.abs(actual));if(actual!==expected)different++;
    }
    if(nonzero===0&&lead+(p+1)*perPacket<=count)silent++;
    mismatches+=different;
    if(p===chosen-1){chosenPeak=peak;chosenNonzero=nonzero;chosenMismatches=different;}
  }
  return {samples:count,expectedCount,nonzeroStartup,mismatches,silent,chosenPeak,chosenNonzero,chosenMismatches};
}

function capsFromSVG(svg){
  const caps=new Map();
  for(const match of svg.matchAll(/<path\b([^>]*?)\/?\s*>/g)){
    const id=/\bid="c(\d+)"/.exec(match[1]);if(!id)continue;
    const d=/\bd="([^"]*)"/.exec(match[1]);
    if(!d||caps.has(+id[1]))throw Error('Missing or duplicate cap geometry');
    const rings=[];const groups=[...d[1].matchAll(/M([^MZ]+)Z/g)];
    if(groups.map(g=>g[0]).join('')!==d[1])throw Error('Unrecognized cap-path commands');
    for(const g of groups){
      const numbers=g[1].trim().split(/[\s,]+/).map(Number);
      if(numbers.length<6||numbers.length%2||numbers.some(n=>!Number.isFinite(n)))throw Error('Invalid cap coordinates');
      rings.push(numbers);
    }
    caps.set(+id[1],rings);
  }
  return caps;
}
export function inspectVector(svg,raw,angle,gap){
  // Rebuild the documented orthographic projection from the shared raw contour
  // rings. No production camera, formatter, slab selector or renderer is reused.
  const terrain=raw.filter(layer=>layer.lo>=0);
  const indices=Array.from({length:Math.ceil(terrain.length/gap)},(_,i)=>i*gap);
  const planes=[{rings:raw[0].rings,z0:raw[0].lo,z1:0},...indices.map((k,i)=>({
    rings:terrain[k].rings,z0:terrain[k].lo,z1:i+1<indices.length?terrain[indices[i+1]].lo:terrain.at(-1).hi,
  }))];
  const a=angle*Math.PI/180;
  const horizontal=[Math.cos(a),-Math.sin(a),0],vertical=[Math.sin(a)*Math.sin(.58),Math.cos(a)*Math.sin(.58),-Math.cos(.58)];
  function dot(axes,p,z){return axes[0]*p[0]+axes[1]*p[1]+axes[2]*z;}
  const bounds=[Infinity,Infinity,-Infinity,-Infinity];
  for(const layer of planes)for(const ring of layer.rings)for(const p of ring)for(const z of [layer.z0,layer.z1]){
    const x=dot(horizontal,p,z),y=dot(vertical,p,z);
    bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);
    bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y);
  }
  const scale=Math.min(694/(bounds[2]-bounds[0]),548/(bounds[3]-bounds[1]));
  const centerX=(bounds[2]+bounds[0])/2,centerY=(bounds[3]+bounds[1])/2;
  const caps=capsFromSVG(svg),details=[];let vertices=0,wrong=0,maxError=0;
  for(const [index,layer] of planes.entries()){
    const rings=caps.get(index)||[];let count=0,shape=rings.length===layer.rings.length,peak=0;
    for(const [r,ring] of layer.rings.entries()){
      const actual=rings[r]||[];if(actual.length!==2*ring.length)shape=false;
      for(const [j,p] of ring.entries()){
        const x=420+scale*(dot(horizontal,p,layer.z1)-centerX),y=548+scale*(dot(vertical,p,layer.z1)-centerY);
        const dx=Math.abs(actual[2*j]-x),dy=Math.abs(actual[2*j+1]-y);
        if(!Number.isFinite(dx+dy)||Math.max(dx,dy)>.00501)wrong++;
        if(Number.isFinite(dx+dy))peak=Math.max(peak,dx,dy);count++;
      }
    }
    vertices+=count;maxError=Math.max(maxError,peak);
    details.push({id:'c'+index,rings:layer.rings.length,vertices:count,structureMatches:shape,maxAxisError:Number(peak.toFixed(6))});
  }
  const defined=new Set([...svg.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
  const painting=/<g id="terrain">([\s\S]*?)<\/g>/.exec(svg)?.[1]||'';
  const painted=[...painting.matchAll(/<use\b[^>]*\bhref="#c(\d+)"/g)].map(m=>Number(m[1]));
  const paintedDifferences=planes.reduce((n,_,i)=>n+Number(painted.filter(k=>k===i).length!==1),0)+painted.filter(k=>k>=planes.length).length;
  const refs=[...svg.matchAll(/(?:\bhref="([^"]+)"|url\(([^)]+)\))/g)].map(m=>m[1]||m[2]);
  const broken=refs.filter(ref=>!ref.startsWith('#')||!defined.has(ref.slice(1)));
  const root=/<svg\b([^>]+)>/.exec(svg)?.[1]||'';
  return {expectedCaps:planes.length,actualCaps:caps.size,paintedDifferences,vertices,wrong,maxError:Number(maxError.toFixed(6)),details,
    brokenReferences:broken.length,hardwareFree:!/<(?:image|foreignObject|script|text)\b/i.test(svg),
    physicalSize:[/\bwidth="([^"]+)"/.exec(root)?.[1],/\bheight="([^"]+)"/.exec(root)?.[1]],viewBox:/\bviewBox="([^"]+)"/.exec(root)?.[1]||null};
}
