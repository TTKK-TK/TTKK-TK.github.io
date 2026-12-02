import {defaults as clockDefaults,settings as clockSettings} from '../clocks/model.mjs';

const originalIds=['water','routes','audio','print'];
export const ids=[...originalIds,'score','clocks'];
const {mode,count,offset,forward,reverse,work}=clockDefaults;
export const defaults={water:{gate:4},routes:{from:'A',to:'G',closed:['DE']},audio:{profile:'pulse',buffer:35,packet:3},print:{angle:315,gap:2,ink:'moss'},score:{line:'ridge',scale:'major',bpm:96},clocks:{mode,count,offset,forward,reverse,work}};
export const sources={
  water:['field/hydrology.mjs','bench/reference.mjs'],routes:['routes/model.mjs','bench/reference.mjs'],
  audio:['jitter/model.mjs','bench/reference.mjs'],print:['prints/plate.mjs','assets/personal-terrain.mjs','bench/reference.mjs'],
  score:['score/model.mjs','score/sound.mjs','bench/music-clock-reference.mjs'],
  clocks:['clocks/model.mjs','bench/music-clock-reference.mjs'],
};
const int=(v,min,max,step=1)=>Number.isInteger(v)&&v>=min&&v<=max&&(v-min)%step===0;
export const edgeIds=['AB','AC','BD','BE','CD','CF','DE','DF','EG','FG'];
export function terrainFixture(gate){
  return [9,9,6,9,9, 9,4,2,4,9, 9,2,0,1,gate, 9,3,1,3,9, 9,9,9,9,9];
}
export function cleanInput(id,x){
  if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Invalid input');
  if(id==='water'&&int(x.gate,0,9))return {gate:x.gate};
  if(id==='routes'&&typeof x.from==='string'&&typeof x.to==='string'&&/^[A-G]$/.test(x.from)&&/^[A-G]$/.test(x.to)&&Array.isArray(x.closed)&&x.closed.length<=10&&x.closed.every(k=>edgeIds.includes(k)))
    return {from:String(x.from),to:String(x.to),closed:[...new Set(x.closed)].sort()};
  if(id==='audio'&&['steady','pulse'].includes(x.profile)&&int(x.buffer,15,150,5)&&int(x.packet,1,120))
    return {profile:x.profile,buffer:x.buffer,packet:x.packet};
  if(id==='print'&&int(x.angle,0,345,15)&&int(x.gap,1,3)&&['moss','indigo','clay'].includes(x.ink))
    return {angle:x.angle,gap:x.gap,ink:x.ink};
  if(id==='score'&&['ridge','meridian','ascent','descent'].includes(x.line)&&['major','minor'].includes(x.scale)&&int(x.bpm,60,144))
    return {line:x.line,scale:x.scale,bpm:x.bpm};
  if(id==='clocks'&&['asym','sym','zero','fault'].includes(x.mode)&&int(x.count,1,4)&&int(x.offset,-60,60)){
    // The first version-2 files had only mode/count/offset; their original link and
    // processing times come from the original clock model when these fields are absent.
    const values={...defaults.clocks,...x};
    if(int(values.forward,0,80)&&int(values.reverse,0,80)&&int(values.work,0,24)){
      const {mode,count,offset,forward,reverse,work}=clockSettings(values);
      return {mode,count,offset,forward,reverse,work};
    }
  }
  throw Error('Invalid case conditions');
}
export function exportRecord(inputs,finished){
  const cases=ids.filter(id=>finished[id]).map(id=>finished[id]);
  return {format:'ttkk-reproduction-bench',version:2,inputs:Object.fromEntries(ids.map(id=>[id,cleanInput(id,inputs[id])])),
    completed:cases.length,total:ids.length,cases};
}
export function importInputs(doc){
  if(doc?.format!=='ttkk-reproduction-bench'||![1,2].includes(doc.version)||!doc.inputs)throw Error('Unknown report format');
  return Object.fromEntries(ids.map(id=>[id,cleanInput(id,doc.version===1&&!originalIds.includes(id)?defaults[id]:doc.inputs[id])]));
}
