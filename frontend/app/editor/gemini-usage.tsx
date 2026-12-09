'use client';

import { useCallback, useEffect, useState } from 'react';

type Usage={mode?:'MOCK'|'REAL';provider?:'gemini'|'deepgram';configured:boolean;day:string;used:number;dailyLimit:number|null;remaining:number|null;retryAfterSeconds:number};

export function useGeminiUsage(enabled:boolean){
  const [usage,setUsage]=useState<Usage>();
  const refresh=useCallback(async(signal?:AbortSignal)=>{
    if(!enabled) return;
    try {
      const response=await fetch('/api/local-preview/gemini-usage',{cache:'no-store',signal});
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

export function GeminiUsage({usage}:{usage?:Usage}){
  if(!usage) return <p className="hint">Local transcription usage is unavailable.</p>;
  if(usage.mode==='MOCK') return <p className="hint">Mock transcription generates sample captions for testing.</p>;
  const provider=usage.provider==='deepgram'?'Deepgram':'Gemini';
  if(!usage.configured) return <p className="hint">Set the {provider} key in .env.preview and restart the local renderer.</p>;
  return <section aria-label={`Local ${provider} usage`} className="gemini-usage stack">
    {usage.dailyLimit===null?<strong>No local generation cap</strong>:<>
      <strong>{usage.remaining} of {usage.dailyLimit} local generations left</strong>
      <progress aria-label="Local generations used" max={usage.dailyLimit} value={Math.min(usage.used,usage.dailyLimit)}/>
    </>}
    <p className="hint">{usage.used} used today. Resets at midnight Pacific time.</p>
    {usage.remaining!==0 && usage.retryAfterSeconds>0 && <p className="hint">{provider} cooldown is active.</p>}
    {provider==='Gemini' && <p className="hint">Google project limits can differ. <a href="https://aistudio.google.com/rate-limit" target="_blank" rel="noreferrer">Check AI Studio limits</a>.</p>}
  </section>;
}
