// theta = peer clock reading minus local reading at the same physical instant.
export const defaults=Object.freeze({mode:'asym',forward:30,reverse:10,offset:12,work:5,count:4,round:1,reveal:false});
const modes=['asym','sym','zero','fault'];
const profiles=[[0,0,0],[-12,27,4],[10,-8,-5],[-5,5,8]];
function integer(v,low,high,otherwise){
  if(v===null||v===undefined||String(v).trim()==='')return otherwise;
  const n=Number(v);return Number.isFinite(n)?Math.max(low,Math.min(high,Math.round(n))):otherwise;
}
export function settings(x={}){
  const mode=modes.includes(x.mode)?x.mode:defaults.mode;
  const count=integer(x.count,1,4,4),forward=mode==='zero'?0:integer(x.forward,0,80,30);
  const reverse=mode==='zero'?0:mode==='sym'?forward:integer(x.reverse,0,80,10);
  return {mode,forward,reverse,offset:integer(x.offset,-60,60,12),work:integer(x.work,0,24,5),count,
    round:integer(x.round,1,count,1),reveal:x.reveal===true||x.reveal==='1'};
}
const params={mode:'mode',f:'forward',r:'reverse',z:'offset',p:'work',n:'count',i:'round',truth:'reveal'};
export function fromQuery(query){
  const p=new URLSearchParams(query);return settings(Object.fromEntries(Object.entries(params).map(([key,v])=>[v,p.get(key)])));
}
export function toQuery(input){
  const c=settings(input),p=new URLSearchParams();
  for(const [key,field] of Object.entries(params))if(c[field]!==defaults[field])p.set(key,field==='reveal'?(c[field]?'1':'0'):String(c[field]));
  return p;
}
export function generate(input){
  const c=settings(input);
  return profiles.slice(0,c.count).map(([df,dr,dp],i)=>{
    const forward=c.mode==='zero'?0:Math.max(0,c.forward+df);
    const reverse=c.mode==='zero'?0:c.mode==='sym'?forward:Math.max(0,c.reverse+dr);
    const processing=Math.max(0,c.work+dp),stampError=c.mode==='fault'&&i===3?200:0;
    const t1=1000+i*300,t2=t1+forward+c.offset+stampError,t3=t2+processing,t4=t1+forward+processing+reverse;
    return {id:i+1,t1,t2,t3,t4,forward,reverse,processing,stampError};
  });
}
function interval(lo,hi){return lo<=hi?{lo,hi,width:hi-lo,midpoint2:lo+hi}:null;}
export function analyzeExchange({t1,t2,t3,t4}){
  if(![t1,t2,t3,t4].every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=1_000_000_000))throw new RangeError('Timestamps must be integer milliseconds within ±1000000000');
  const processing=t3-t2,localRTT=t4-t1,wireRTT=localRTT-processing;
  const lo=t3-t4,hi=t2-t1;
  const reason=localRTT<0?'local-order':processing<0?'peer-order':lo>hi?'negative-wire':null;
  return {processing,localRTT,wireRTT,lo,hi,range:reason?null:interval(lo,hi),reason};
}
export function combine(rows){
  if(!Array.isArray(rows)||rows.length<1||rows.length>64)throw new RangeError('Expected one to 64 exchanges');
  const exchanges=rows.map(analyzeExchange),prefix=[];
  let low=-Infinity,high=Infinity,lowAt=0,highAt=0,badAt=null;
  for(const [i,r] of exchanges.entries()){
    if(r.lo>low){low=r.lo;lowAt=i+1;}if(r.hi<high){high=r.hi;highAt=i+1;}
    if(r.reason&&badAt===null)badAt=i+1;
    prefix.push({range:badAt===null?interval(low,high):null,low,high,lowAt,highAt,badAt});
  }
  return {exchanges,prefix,intersection:prefix.at(-1)};
}
export function experiment(input={}){
  const config=settings(input),rows=generate(config);return {config,rows,...combine(rows)};
}
export function asRecord(run){
  const {config,rows,exchanges,prefix,intersection}=run;
  return {format:'ttkk-clock-exchanges',version:1,unit:'ms',orientation:'peer minus local',assumptions:['fixed offset','equal clock rates','nonnegative one-way delays','timestamps refer to send/receive events'],
    settings:config,observations:rows.map(({id,t1,t2,t3,t4})=>({id,t1,t2,t3,t4})),exchanges,
    prefixIntersections:prefix,intersection,midpointConvention:'midpoint2 is twice the midpoint in milliseconds',
    simulation:rows.map(({id,forward,reverse,processing,stampError})=>({id,forward,reverse,processing,stampError}))};
}
export function asCSV(run){
  const header=['exchange','t1_local_send_ms','t2_peer_receive_ms','t3_peer_send_ms','t4_local_receive_ms','peer_processing_ms','wire_roundtrip_ms','lower_ms','upper_ms','midpoint_ms','prefix_lower_ms','prefix_upper_ms','prefix_midpoint_ms','prefix_feasible'];
  const lines=run.rows.map((r,i)=>{
    const a=run.exchanges[i],b=run.prefix[i].range;
    return [r.id,r.t1,r.t2,r.t3,r.t4,a.processing,a.wireRTT,a.range?.lo??'',a.range?.hi??'',a.range?a.range.midpoint2/2:'',b?.lo??'',b?.hi??'',b?b.midpoint2/2:'',Boolean(b)].join(',');
  });
  return [header.join(','),...lines].join('\n')+'\n';
}
