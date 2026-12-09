type TimingSample={
  event:string;
  wallMs:number;
  epoch:number;
  mediaTime:number;
  videoFrameTime?:number;
  expectedDisplayMs?:number;
  presentedFrames?:number;
  rate:number;
  droppedFrames:number;
  seeking:boolean;
  paused:boolean;
  rafMediaTime?:number;
  cue?:string;
  word?:number;
  wordStart?:number;
};

declare global {
  interface Window {
    kalakarTiming?:{read:()=>TimingSample[];readRafIntervals:()=>number[];clear:()=>void};
  }
}

export const syncDebugEnabled=process.env.NODE_ENV==='development' && process.env.NEXT_PUBLIC_SYNC_DEBUG==='1';

export function observeCaptionTiming(player:HTMLVideoElement,stage:HTMLElement){
  if(!syncDebugEnabled) return;
  const query=new URLSearchParams(window.location.search);
  if(!query.has('clock') && query.get('timingDiagnostics')!=='1') return;
  const samples:TimingSample[]=[];
  const rafIntervals:number[]=[];
  let epoch=0;
  let frameId:number|undefined;
  let lastFrame:VideoFrameCallbackMetadata|undefined;
  let lastHighlight:string|undefined;
  let rafId=0;
  let rafMediaTime:number|undefined;
  let previousRaf:number|undefined;
  const sampleClock=(now:number)=>{
    rafMediaTime=player.currentTime;
    if(!player.paused && !player.seeking){
      if(previousRaf!==undefined&&rafIntervals.length<20000) rafIntervals.push(now-previousRaf);
      previousRaf=now;
    }else previousRaf=undefined;
    rafId=requestAnimationFrame(sampleClock);
  };
  rafId=requestAnimationFrame(sampleClock);
  function record(event:string,wallMs=performance.now()){
    const highlight=stage.querySelector<HTMLElement>('.caption-preview-word.is-current');
    const {timingCue,timingWord,timingStart}=highlight?.dataset??{};
    const key=timingCue && timingWord!==undefined?`${timingCue}:${timingWord}`:undefined;
    if(event==='highlight' && key===lastHighlight) return;
    if(event==='highlight') lastHighlight=key;
    if(samples.length>=20000) return;
    samples.push({event,wallMs,epoch,mediaTime:player.currentTime,videoFrameTime:lastFrame?.mediaTime,
      expectedDisplayMs:lastFrame?.expectedDisplayTime,rate:player.playbackRate,
      presentedFrames:lastFrame?.presentedFrames,
      droppedFrames:player.getVideoPlaybackQuality().droppedVideoFrames,
      seeking:player.seeking,paused:player.paused,rafMediaTime,
      cue:timingCue,word:timingWord===undefined?undefined:Number(timingWord),
      wordStart:timingStart===undefined?undefined:Number(timingStart)});
  }
  const observer=new MutationObserver(()=>record('highlight'));
  observer.observe(stage,{subtree:true,childList:true,attributes:true,attributeFilter:['class','data-timing-cue','data-timing-word']});
  const onFrame:VideoFrameRequestCallback=(_now,metadata)=>{
    lastFrame=metadata;
    record('video-frame');
    frameId=player.requestVideoFrameCallback(onFrame);
  };
  if(typeof player.requestVideoFrameCallback==='function') frameId=player.requestVideoFrameCallback(onFrame);
  const events=['playing','waiting','pause','seeking','seeked','ratechange','ended'];
  const resetPairing=()=>{
    epoch++;
    lastFrame=undefined;
    lastHighlight=undefined;
    previousRaf=undefined;
  };
  const onEvent=(event:Event)=>{resetPairing();record(event.type);};
  for(const event of events) player.addEventListener(event,onEvent);
  const diagnostics={read:()=>samples.slice(),readRafIntervals:()=>rafIntervals.slice(),clear:()=>{
    samples.length=0;
    rafIntervals.length=0;
    resetPairing();
  }};
  window.kalakarTiming=diagnostics;
  record('start');
  return ()=>{
    observer.disconnect();
    cancelAnimationFrame(rafId);
    if(frameId!==undefined) player.cancelVideoFrameCallback(frameId);
    for(const event of events) player.removeEventListener(event,onEvent);
    if(window.kalakarTiming===diagnostics) delete window.kalakarTiming;
  };
}
