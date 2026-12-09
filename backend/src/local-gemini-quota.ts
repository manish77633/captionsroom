import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { z } from 'zod';

const pacificDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'});
const quotaState=z.object({day:z.string(),used:z.number().int().nonnegative(),retryAt:z.number().int().nonnegative()});
type QuotaState=z.infer<typeof quotaState>;

export function localGeminiQuota(file:string,dailyLimit:number,cooldownSeconds:number){
  let state:QuotaState={day:'',used:0,retryAt:0};
  try {state=quotaState.parse(JSON.parse(readFileSync(file,'utf8')));}
  catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT') throw error;}

  function usage(now=Date.now()){
    const day=pacificDay.format(now);
    const used=state.day===day?state.used:0;
    return {day,used,dailyLimit:dailyLimit||null,remaining:dailyLimit?Math.max(0,dailyLimit-used):null,
      retryAfterSeconds:Math.max(0,Math.ceil((state.retryAt-now)/1000))};
  }
  function save(next:QuotaState){
    const temp=file+'.tmp';
    writeFileSync(temp,JSON.stringify(next));
    renameSync(temp,file);
    state=next;
  }
  function start(now=Date.now()){
    const current=usage(now);
    if(current.remaining===0 || current.retryAfterSeconds) return current;
    if(cooldownSeconds) save({day:current.day,used:current.used,retryAt:now+cooldownSeconds*1000});
  }
  function complete(now=Date.now()){
    const current=usage(now);
    save({...state,day:current.day,used:current.used+1});
  }
  function pause(seconds:number,now=Date.now()){
    save({...state,retryAt:Math.max(state.retryAt,now+seconds*1000)});
  }
  return {usage,start,complete,pause};
}
