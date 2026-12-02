import {runCase,ids} from './checks.mjs';

let active=null;
const yieldTurn=()=>new Promise(resolve=>setTimeout(resolve,0));
self.onmessage=async({data})=>{
  if(data.type==='cancel'){if(active?.token===data.token)active.canceled=true;return;}
  if(data.type!=='start'||active)return;
  const job={token:data.token,canceled:false};active=job;
  const send=(type,extra={})=>self.postMessage({type,token:job.token,...extra});
  try{
    for(const id of ids.filter(key=>data.ids.includes(key))){
      if(job.canceled)break;
      send('case',{id});
      try{
        const result=await runCase(id,data.inputs[id],async phase=>{
          send('phase',{id,phase});await yieldTurn();
          if(job.canceled)throw Error('Canceled');
        });
        await yieldTurn();if(!job.canceled)send('result',{id,result});
      }catch(error){if(!job.canceled)send('failure',{id,message:error instanceof Error?error.message:'Check failed'});}
    }
  }finally{send(job.canceled?'canceled':'done');active=null;}
};
self.postMessage({type:'ready'});
