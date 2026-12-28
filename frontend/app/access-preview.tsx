'use client';

import { Captions, Layers, Maximize, Pause, Play, Volume2, VolumeX, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { demoMedia, landingDemoEditor } from './preview/demo';

const clock=(time:number)=>`${Math.floor(time/60)}:${String(Math.floor(time%60)).padStart(2,'0')}`;
const features=[
  {title:'Auto Captions',detail:'Accurate & fast',Icon:Captions},
  {title:'Edit Instantly',detail:'Change, style, repeat',Icon:Zap},
  {title:'Export & Share',detail:'In multiple formats',Icon:Layers},
];

export function AccessPreview(){
  const player=useRef<HTMLVideoElement>(null);
  const preview=useRef<HTMLDivElement>(null);
  const [time,setTime]=useState(0);
  const [duration,setDuration]=useState(demoMedia.duration);
  const [playing,setPlaying]=useState(false);
  const [muted,setMuted]=useState(true);
  const [captions,setCaptions]=useState(true);
  const cue=landingDemoEditor.captions.find(item=>item.start<=time && item.end>time);
  useEffect(()=>{
    const video=player.current;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    if(!reduced.matches) void video?.play().catch(()=>{});
    const pauseWhenReduced=()=>{if(reduced.matches) video?.pause();};
    reduced.addEventListener('change',pauseWhenReduced);
    return ()=>reduced.removeEventListener('change',pauseWhenReduced);
  },[]);
  return <section className="auth-preview" aria-label="Captionroom video demo">
    <h2>Every word in <em>frame.</em></h2>
    <p>Create, edit and add captions to your videos<br className="auth-copy-break"/> with speed and precision.</p>
    <ul className="auth-features">
      {features.map(({title,detail,Icon})=><li key={title}>
        <span className="auth-feature-icon"><Icon size={26} aria-hidden="true"/></span>
        <span><strong>{title}</strong><small>{detail}</small></span>
      </li>)}
    </ul>
    <div className="auth-preview-player" ref={preview}>
      <div className="auth-preview-frame">
        <video ref={player} src={demoMedia.video} poster="/videos/finance-0.webp" muted={muted} playsInline loop preload="metadata"
          onLoadedMetadata={event=>setDuration(event.currentTarget.duration)}
          onTimeUpdate={event=>setTime(event.currentTarget.currentTime)}
          onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}/>
        {captions && cue && <div className="auth-preview-caption" aria-hidden="true">
          {cue.words?.length?cue.words.map((word,index)=><span key={index} data-current={word.start<=time && word.end>time}>{word.text}</span>):cue.text}
        </div>}
      </div>
      <div className="auth-preview-controls">
        <button type="button" aria-label={playing?'Pause demo':'Play demo'} onClick={()=>{
          if(player.current?.paused) void player.current.play().catch(()=>{});
          else player.current?.pause();
        }}>{playing?<Pause size={16}/>:<Play size={16}/>}</button>
        <span>{clock(time)} / {clock(duration)}</span>
        <input type="range" aria-label="Seek demo video" min={0} max={duration} step={.05} value={time} onChange={event=>{
          const position=event.currentTarget.valueAsNumber;
          if(player.current) player.current.currentTime=position;
          setTime(position);
        }}/>
        <button type="button" aria-label={muted?'Unmute demo':'Mute demo'} onClick={()=>setMuted(value=>!value)}>{muted?<VolumeX size={19}/>:<Volume2 size={19}/>}</button>
        <button type="button" aria-label="Show demo captions" aria-pressed={captions} onClick={()=>setCaptions(value=>!value)}><Captions size={20}/></button>
        <button type="button" aria-label="Toggle fullscreen" onClick={()=>{
          if(document.fullscreenElement) void document.exitFullscreen().catch(()=>{});
          else void preview.current?.requestFullscreen().catch(()=>{});
        }}><Maximize size={18}/></button>
      </div>
    </div>
  </section>;
}
