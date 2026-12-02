import {runTerrainBenchmark} from './runner.mjs';

let active;
self.onmessage=async({data})=>{
  const {type,runId,pairs}=data||{};
  if(!((typeof runId==='string'&&runId.length>0&&runId.length<=64)||Number.isSafeInteger(runId)))return;
  const send=(type,body={})=>self.postMessage({type,runId,...body});
  if(type==='cancel'){if(active?.runId===runId)active.controller.abort();return;}
  if(type!=='start')return;
  if(active){
    if(active.runId!==runId)send('error',{message:'A benchmark is already running.'});
    return;
  }
  const controller=new AbortController();active={runId,controller};
  try{
    const result=await runTerrainBenchmark({pairs,signal:controller.signal,onProgress:p=>send('progress',p)});
    if(controller.signal.aborted)send('canceled');else send('result',{result});
  }catch(error){
    if(controller.signal.aborted)send('canceled');else send('error',{message:String(error?.message||error)});
  }finally{active=undefined;}
};
