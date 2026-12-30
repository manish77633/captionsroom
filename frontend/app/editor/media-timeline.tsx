'use client';

import { memo, type CSSProperties, type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, Captions, Film, Trash2 } from 'lucide-react';
import { time } from '../api';
import './editor-tools.css';

const maxDecodeBytes = 20 * 1024 * 1024;
const peakCount = 600;
export type WaveformLoader=(signal:AbortSignal)=>Promise<number[]>;

async function boundedAudio(url:string,signal:AbortSignal) {
  const response=await fetch(url,{signal});
  if(!response.ok || !response.body || Number(response.headers.get('Content-Length'))>maxDecodeBytes) {
    throw new Error('Audio preview unavailable');
  }
  const reader=response.body.getReader();
  const chunks:Uint8Array<ArrayBuffer>[]=[];
  let size=0;
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.length;
      if(size>maxDecodeBytes) throw new Error('Media exceeds the waveform preview limit');
      chunks.push(new Uint8Array(value));
    }
  } finally { await reader.cancel().catch(()=>{}); }
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  const decode=new OfflineAudioContext(1,1,8000);
  const audio=await decode.decodeAudioData(bytes.buffer);
  signal.throwIfAborted();
  const channels=Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i));
  return Array.from({length:peakCount},(_,i)=>{
    let peak=0;
    const first=Math.floor(i*audio.length/peakCount),last=Math.ceil((i+1)*audio.length/peakCount);
    for(const channel of channels){
      for(let j=first;j<last;j++) peak=Math.max(peak,Math.abs(channel[j]));
    }
    return peak;
  });
}

const Waveform=memo(function Waveform({url,load}:{url:string;load?:WaveformLoader}) {
  const [state,setState]=useState<number[]|'unavailable'>();
  useEffect(()=>{
    const controller=new AbortController();
    const pending=load?load(controller.signal).catch(()=>{
      controller.signal.throwIfAborted();
      return boundedAudio(url,controller.signal);
    }):boundedAudio(url,controller.signal);
    void pending.then(peaks=>{
      if(!controller.signal.aborted) setState(peaks);
    },()=>{
      if(!controller.signal.aborted) setState('unavailable');
    });
    return ()=>controller.abort();
  },[url,load]);
  if(!state || state==='unavailable') return <span className="timeline-media-status">{state?'Waveform unavailable':'Reading audio…'}</span>;
  return <svg className="timeline-waveform" viewBox={`0 0 ${state.length*2} 48`} preserveAspectRatio="none" role="img" aria-label="Audio waveform">
    <path d={state.map((peak,i)=>{
      const height=Math.min(23,Math.max(.35,peak*25));
      return 'M'+(i*2+1)+' '+(24-height).toFixed(2)+'v'+(height*2).toFixed(2);
    }).join(' ')} vectorEffect="non-scaling-stroke"/>
  </svg>;
});

const Filmstrip=memo(function Filmstrip({url,duration}:{url:string;duration:number}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [ready,setReady]=useState(false);
  const filmFrames=Math.max(12,Math.min(40,Math.ceil(duration/2)));
  useEffect(()=>{
    const context=canvas.current?.getContext('2d');
    if(!context || !duration) return;
    const video=document.createElement('video');
    let index=0;
    const stop=()=>{
      video.pause();video.removeAttribute('src');video.load();
    };
    const seek=()=>{
      if(index>=filmFrames){stop();return;}
      video.currentTime=Math.max(0,Math.min(video.duration-.02,(index+.5)*duration/filmFrames));
    };
    const frame=()=>{
      if(video.readyState<2 || !video.videoWidth || !video.videoHeight) return;
      const width=96,height=42;
      const scale=Math.max(width/video.videoWidth,height/video.videoHeight);
      const cropW=width/scale,cropH=height/scale;
      context.drawImage(video,(video.videoWidth-cropW)/2,(video.videoHeight-cropH)/2,cropW,cropH,index*width,0,width,height);
      if(!index) setReady(true);
      index++;seek();
    };
    video.muted=true;video.playsInline=true;video.preload='metadata';
    video.addEventListener('loadedmetadata',seek,{once:true});
    video.addEventListener('seeked',frame);
    video.src=url;
    return ()=>{
      video.removeEventListener('loadedmetadata',seek);
      video.removeEventListener('seeked',frame);
      stop();
    };
  },[url,duration,filmFrames]);
  return <>
    {!ready && <span className="timeline-media-status">Video clip</span>}
    <canvas ref={canvas} width={96*filmFrames} height={42} className="timeline-filmstrip" aria-label="Video filmstrip" role="img" />
  </>;
});

function rulerStep(duration:number,zoom:number,width:number) {
  const target=duration/Math.max(1,width*zoom/76);
  return [.1,.25,.5,1,2,5,10,15,30,60,120,300,600].find(step=>step>=target) ?? 900;
}

export function MediaTimeline({duration,timecode,zoom,onZoom,trackHeight,onTrackHeight,video,audio,audioSource,mediaKey,onSeek,loadWaveform,onRemoveVideo,onRemoveAudio,topTracks,extraTracks,trackActions,suspendMedia,children}:{
  duration:number;timecode:number;zoom:number;video?:string|null;audio?:boolean;mediaKey:string;
  onZoom:(value:number)=>void;
  trackHeight:number;onTrackHeight:(update:(value:number)=>number)=>void;trackActions?:ReactNode;
  audioSource?:string;onSeek:(seconds:number)=>void;loadWaveform?:WaveformLoader;suspendMedia?:boolean;
  onRemoveVideo?:()=>void;onRemoveAudio?:()=>void;topTracks?:{label:string;clips:ReactNode}[];extraTracks?:{label:string;clips:ReactNode}[];children:ReactNode;
}) {
  const viewport=useRef<HTMLDivElement>(null);
  const timeline=useRef<HTMLDivElement>(null);
  const zoomState=useRef({zoom,onZoom});
  zoomState.current={zoom,onZoom};
  const strip=useRef<HTMLDivElement>(null);
  const initialZoom=useRef(zoom);
  const displayedZoom=useRef(zoom);
  const zoomMoving=useRef(false);
  const [width,setWidth]=useState(640);
  const scrubber=useRef<{timecode:number;onSeek:(seconds:number)=>void}>({timecode,onSeek});
  scrubber.current={timecode,onSeek};
  // Keep the media timeline stable when the project renews its signed playback URL.
  const asset=useRef({key:mediaKey,source:video});
  if(asset.current.key!==mediaKey || !asset.current.source) asset.current={key:mediaKey,source:video};
  const source=asset.current.source;
  useEffect(()=>{
    const surface=timeline.current?.closest('.timeline');
    if(!surface) return;
    const gesture=(event:WheelEvent)=>{
      if(!event.ctrlKey) return;
      event.preventDefault();
      const target=event.target;
      if(event.shiftKey || (target instanceof Element && target.closest('.track-height-control'))){
        onTrackHeight(value=>Math.max(28,Math.min(112,value-event.deltaY*.65)));
        return;
      }
      if(!duration) return;
      const {zoom,onZoom}=zoomState.current;
      const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?100:1);
      const next=Math.round(Math.max(1,Math.min(12,zoom*Math.exp(-delta/220)))*100)/100;
      zoomState.current.zoom=next;
      onZoom(next);
    };
    surface.addEventListener('wheel',gesture as EventListener,{passive:false});
    return ()=>surface.removeEventListener('wheel',gesture as EventListener);
  },[duration,onTrackHeight]);
  useEffect(()=>{
    if(!viewport.current) return;
    const observer=new ResizeObserver(([entry])=>setWidth(entry.contentRect.width));
    observer.observe(viewport.current);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const area=viewport.current;
    if(!area || !duration) return;
    function wheel(event:WheelEvent){
      const target=event.target;
      if(event.ctrlKey || !(target instanceof Element) || (!event.altKey && !target.closest('.timeline-ruler'))) return;
      event.preventDefault();
      const bounds=strip.current?.getBoundingClientRect();
      if(!bounds?.width) return;
      const delta=(Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY)*(event.deltaMode===1?16:event.deltaMode===2?area!.clientWidth:1);
      const {timecode,onSeek}=scrubber.current;
      onSeek(Math.max(0,Math.min(duration,timecode+delta/bounds.width*duration)));
    }
    area.addEventListener('wheel',wheel,{passive:false});
    return ()=>area.removeEventListener('wheel',wheel);
  },[duration]);
  useLayoutEffect(()=>{
    const area=viewport.current, track=strip.current;
    const initial=displayedZoom.current;
    if(!area || !track || initial===zoom) return;
    const fraction=duration?scrubber.current.timecode/duration:0;
    const position=area.clientWidth*initial*fraction-area.scrollLeft;
    const anchor=position>=0 && position<=area.clientWidth?position:area.clientWidth/2;
    let animation=0;
    let start:number|undefined;
    const resize=(value:number)=>{
      displayedZoom.current=value;
      track.style.width=(value*100)+'%';
      area.scrollLeft=Math.max(0,area.clientWidth*value*fraction-anchor);
    };
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){resize(zoom);return;}
    zoomMoving.current=true;
    const tick=(now:number)=>{
      start??=now;
      const progress=Math.min(1,(now-start)/150);
      resize(initial+(zoom-initial)*(1-Math.pow(1-progress,3)));
      if(progress<1) animation=requestAnimationFrame(tick);
      else zoomMoving.current=false;
    };
    animation=requestAnimationFrame(tick);
    return ()=>{cancelAnimationFrame(animation);zoomMoving.current=false;};
  },[duration,zoom]);
  useLayoutEffect(()=>{
    if(!duration || !viewport.current || !strip.current) return;
    const area=viewport.current;
    const cursor=strip.current.clientWidth*timecode/duration;
    if(!zoomMoving.current && (cursor<area.scrollLeft || cursor>area.scrollLeft+area.clientWidth)) {
      area.scrollLeft=Math.max(0,cursor-area.clientWidth/2);
    }
  },[duration,timecode,width]);
  const step=rulerStep(duration,zoom,width);
  const subticks=duration?Math.floor(duration/step*4):0;
  const ruler=useMemo(()=>Array.from({length:subticks+1},(_,i)=>{
    const left=duration?i*step/4/duration*100:0;
    return <div key={i} className={i%4===0?'major':''} style={{left:left+'%'}}>
      {i%4===0 && left<96 && <span>{time(i*step/4).replace(/\.00$/,'')}</span>}
    </div>;
  }),[subticks,duration,step]);
  const position=(seconds:number)=>duration?seconds/duration*100:0;
  function scrub(event:PointerEvent<HTMLDivElement>){
    const bounds=event.currentTarget.getBoundingClientRect();
    onSeek(Math.max(0,Math.min(duration,(event.clientX-bounds.left)/bounds.width*duration)));
  }
  return <div className="timeline-display" ref={timeline}>
    <div className="timeline-lanes" aria-label="Editing tracks" style={{
      '--caption-height':(trackHeight-4)+'px','--video-height':trackHeight+'px','--audio-height':(trackHeight-8)+'px',
    } as CSSProperties}>
    <div className="timeline-lane-labels">
      <div className="ruler-label">{trackActions??'Time'}</div>
      {topTracks?.map(track=><span key={track.label} className="clipper-extra-track-label">{track.label}</span>)}
      <span className="caption-track-label"><Captions size={15}/> Captions</span>
      <span className="video-track-label"><Film size={15}/> Video{onRemoveVideo && <button className="track-remove" type="button" aria-label="Remove video track" title="Remove video" onClick={onRemoveVideo}><Trash2 size={13}/></button>}</span>
      {audio!==false && <span className="audio-track-label"><AudioLines size={15}/> Audio{onRemoveAudio && <button className="track-remove" type="button" aria-label="Remove audio track" title="Remove audio" onClick={onRemoveAudio}><Trash2 size={13}/></button>}</span>}
      {extraTracks?.map(track=><span key={track.label} className="clipper-extra-track-label">{track.label}</span>)}
    </div>
    <div className="timeline-window" ref={viewport}>
      <div className="timeline-strip" ref={strip} style={{width:initialZoom.current*100+'%'}}
        onPointerDown={event=>{
          if(!duration || event.button!==0 || (event.target instanceof Element && event.target.closest('button'))) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          scrub(event);
        }}
        onPointerMove={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId)) scrub(event);}}>
        <div className="timeline-ruler" aria-hidden="true">
          {ruler}
        </div>
        {duration>0 && <div className="timeline-grid" aria-hidden="true" style={{backgroundSize:position(step)+'% 100%'}}/>}
        {topTracks?.map(track=><div key={track.label} className="cliptrack clipper-extra-track" aria-label={track.label+' track'}>{track.clips}</div>)}
        <div className="cliptrack timeline-caption-lane">{children}</div>
        <div className="timeline-video-lane">{!suspendMedia && source && <Filmstrip key={mediaKey} url={source} duration={duration}/>}</div>
        {audio!==false && <div className="timeline-audio-lane">{!suspendMedia && (audioSource || source) && <Waveform key={audioSource??mediaKey} url={(audioSource || source)!} load={loadWaveform}/>}</div>}
        {extraTracks?.map(track=><div key={track.label} className="cliptrack clipper-extra-track" aria-label={track.label+' track'}>{track.clips}</div>)}
        {duration>0 && <span aria-hidden="true" className="timeline-needle" style={{left:position(timecode)+'%'}}/>}
      </div>
    </div>
  </div></div>;
}
