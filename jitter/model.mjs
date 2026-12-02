export const rate=24000, packetMs=40, packetCount=120, samplesPerPacket=rate*packetMs/1000;
export const musicMs=packetCount*packetMs;
export const seed=0x314d9247;
export const defaults=Object.freeze({profile:'pulse',a:35,b:95});
function bufferValue(value,fallback){
  if(value===null||value===undefined||String(value).trim()==='')return fallback;
  const n=Number(value);return Number.isFinite(n)?Math.max(15,Math.min(150,Math.round(n/5)*5)):fallback;
}
export function settings(input={}){
  return {profile:input.profile==='steady'?'steady':'pulse',a:bufferValue(input.a,defaults.a),b:bufferValue(input.b,defaults.b)};
}
export function fromQuery(query){
  const p=new URLSearchParams(query);return settings({profile:p.get('net'),a:p.get('a'),b:p.get('b')});
}
export function toQuery(input){
  const s=settings(input),p=new URLSearchParams();
  if(s.profile!==defaults.profile)p.set('net',s.profile);
  if(s.a!==defaults.a)p.set('a',s.a);if(s.b!==defaults.b)p.set('b',s.b);return p;
}
function random(initial){
  let x=initial>>>0;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return x>>>0;};
}
export function network(profile='pulse'){
  if(profile!=='pulse'&&profile!=='steady')throw new RangeError('Unknown network profile');
  const next=random(seed),lost=new Set();
  // Three separate loss windows on the bursty trace; steady mode has no losses.
  for(const [start,count] of [[12,14],[52,16],[91,16]]){const i=start+next()%count;if(profile==='pulse')lost.add(i);}
  return Array.from({length:packetCount},(_,i)=>{
    const r=next(),s=next(),sendMs=i*packetMs;
    const burst=Math.max(0,96-9*Math.abs(i-31))+Math.max(0,93-8*Math.abs(i-79));
    const delay=profile==='steady'?13+r%14:15+r%24+burst+(s%19===0?21:0);
    const missing=lost.has(i);
    return {seq:i+1,sendMs,arrivalMs:missing?null:sendMs+delay};
  });
}
export function evaluate(packets,bufferMs){
  if(!Number.isInteger(bufferMs)||bufferMs<0||bufferMs>1000)throw new RangeError('Invalid buffer');
  const counts={onTime:0,late:0,lost:0};
  const rows=packets.map(p=>{
    const deadlineMs=p.sendMs+bufferMs;
    const status=p.arrivalMs===null?'lost':p.arrivalMs<=deadlineMs?'onTime':'late';
    counts[status]++;
    return {...p,deadlineMs,status};
  });
  return {bufferMs,rows,counts,gapMs:(counts.late+counts.lost)*packetMs};
}

const wave=Int16Array.from({length:2048},(_,i)=>Math.round(32767*Math.sin(2*Math.PI*i/2048)));
// Original two-bar score, eight 600 ms beats with a syncopated plucked lead.
const lead=[[0,587.33,.82],[1,739.99,.74],[2,880,.96],[3,659.26,.81],[4,739.99,1.46],[6,554.37,.75],[7,493.88,.76],
  [8,587.33,.95],[9,880,.70],[10,987.77,.87],[11,739.99,.81],[12,659.26,1.20],[13.5,493.88,.63],[14.5,587.33,1.5]];
const bass=[146.83,110.00,123.47,98.00,146.83,185.00,98.00,110.00];
export function soundtrack(){
  const mix=new Float64Array(rate*musicMs/1000);
  function pluck(startMs,lengthMs,hz,gain,bright){
    const first=Math.round(startMs*rate/1000),n=Math.round(lengthMs*rate/1000);
    const step=Math.round(hz*4294967296/rate);
    let phase=0;
    for(let j=0;j<n&&first+j<mix.length;j++){
      const env=Math.min(1,j/105)*(1-j/n)**2;
      const fundamental=wave[phase>>>21],second=wave[((phase*2)>>>0)>>>21],third=wave[((phase*3)>>>0)>>>21];
      mix[first+j]+=gain*env*(.74*fundamental+bright*.19*second+.07*third);
      phase=(phase+step)>>>0;
    }
  }
  for(const [eighth,hz,length] of lead)pluck(300*eighth,300*length,hz,.62,1);
  bass.forEach((hz,i)=>pluck(i*600,600,hz,.37,.4));
  return Int16Array.from(mix,s=>Math.max(-32768,Math.min(32767,Math.round(s))));
}
export function reconstruct(source,result){
  if(source.length!==result.rows.length*samplesPerPacket)throw new RangeError('PCM/packet count mismatch');
  const start=result.bufferMs*rate/1000,pcm=new Int16Array(start+source.length);
  for(let i=0;i<result.rows.length;i++)if(result.rows[i].status==='onTime'){
    const from=i*samplesPerPacket;
    pcm.set(source.subarray(from,from+samplesPerPacket),start+from);
  }
  return pcm;
}
export function wav(pcm){
  const bytes=new Uint8Array(44+pcm.length*2),v=new DataView(bytes.buffer);
  const tag=(s,at)=>{for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i);};
  tag('RIFF',0);v.setUint32(4,bytes.length-8,true);tag('WAVE',8);tag('fmt ',12);
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);
  v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
  tag('data',36);v.setUint32(40,pcm.length*2,true);
  for(let i=0;i<pcm.length;i++)v.setInt16(44+i*2,pcm[i],true);return bytes;
}
export function csv(a,b){
  const out=['packet,send_ms,arrival_ms,one_way_ms,a_deadline_ms,a_status,b_deadline_ms,b_status'];
  a.rows.forEach((p,i)=>out.push([p.seq,p.sendMs,p.arrivalMs??'',p.arrivalMs===null?'':p.arrivalMs-p.sendMs,p.deadlineMs,p.status,b.rows[i].deadlineMs,b.rows[i].status].join(',')));
  return out.join('\n')+'\n';
}
export function experiment(input={}){
  const conf=settings(input),packets=network(conf.profile),a=evaluate(packets,conf.a),b=evaluate(packets,conf.b);
  const source=soundtrack();
  return {conf,packets,a,b,pcmA:reconstruct(source,a),pcmB:reconstruct(source,b)};
}
export const allowedBuffers=Object.freeze(Array.from({length:28},(_,i)=>15+5*i));
const nativeAssets=new Map();
// Media engines without Web Audio can read a same-origin PCM master. When two
// buffers keep exactly the same packet spans, only their initial silence differs.
export function sampleAsset(profile,buffer){
  if(!['pulse','steady'].includes(profile)||!allowedBuffers.includes(buffer))return null;
  if(!nativeAssets.has(profile)){
    const packets=network(profile),maximum=new Map(),outcomes=new Map();
    for(const ms of allowedBuffers){
      const mask=evaluate(packets,ms).rows.map(p=>p.status==='onTime'?'1':'0').join('');
      outcomes.set(ms,mask);maximum.set(mask,ms);
    }
    const byDelay=new Map();
    for(const [ms,mask] of outcomes){
      const lead=maximum.get(mask);
      const file=profile==='pulse'&&lead===35?'default-a.wav':profile==='pulse'&&lead===95?'default-b.wav':profile+'-'+lead+'.wav';
      byDelay.set(ms,{file,referenceMs:lead,skipMs:lead-ms});
    }
    nativeAssets.set(profile,byDelay);
  }
  return nativeAssets.get(profile).get(buffer);
}
