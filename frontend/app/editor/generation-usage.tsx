'use client';

import { useCallback, useEffect, useState } from 'react';

type Usage={configured:boolean;day:string;used:number;dailyLimit:number|null;remaining:number|null;retryAfterSeconds:number};

export function useGenerationUsage(enabled:boolean){
  const [usage,setUsage]=useState<Usage>();
  const refresh=useCallback(async(signal?:AbortSignal)=>{
    if(!enabled) return;
    try {
      const response=await fetch('/api/local-preview/generation-usage',{cache:'no-store',signal});
      if(response.ok) setUsage(await response.json() as Usage);
    } catch { /* The generation action reports connection errors. */ }
  },[enabled]);
  const coolingDown=Boolean(usage?.retryAfterSeconds);
  useEffect(()=>{
    if(!enabled) return;
    const controller=new AbortController();
    const update=()=>void refresh(controller.signal);
    update();
    const timer=setInterval(update,coolingDown?1000:15_000);
    window.addEventListener('focus',update);
    return ()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',update);};
  },[enabled,coolingDown,refresh]);
  return {usage,refresh};
}

export function GenerationUsage({usage}:{usage?:Usage}){
  if(!usage) return <p className="hint">Local transcription usage is unavailable.</p>;
  if(!usage.configured) return <p className="hint">Caption generation is currently unavailable.</p>;
  return <section aria-label="Caption generation usage" className="generation-usage stack">
    {usage.dailyLimit===null?<strong>No local generation cap</strong>:<>
      <strong>{usage.remaining} of {usage.dailyLimit} local generations left</strong>
      <progress aria-label="Local generations used" max={usage.dailyLimit} value={Math.min(usage.used,usage.dailyLimit)}/>
    </>}
    <p className="hint">{usage.used} used today. Resets at midnight Pacific time.</p>
    {usage.remaining!==0 && usage.retryAfterSeconds>0 && <p className="hint">Caption generation is cooling down.</p>}
  </section>;
}
