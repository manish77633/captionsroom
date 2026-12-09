'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { Film, Play } from 'lucide-react';

export function VideoPreview({src,poster,duration,label,href,onOpen}: {
  src?:string;poster?:string;duration?:number;label:string;href?:string;onOpen?:()=>void;
}) {
  const player=useRef<HTMLVideoElement>(null);
  const attributes={
    className:'desk-video-frame',
    'aria-label':label,
    onPointerEnter:(event:React.PointerEvent<HTMLElement>)=>{
      if(event.pointerType==='mouse' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        void player.current?.play().catch(()=>{});
    },
    onPointerLeave:()=>player.current?.pause(),
    onClick:()=>{player.current?.pause();onOpen?.();},
  };
  const content=<>
    {src ? <video ref={player} src={src} poster={poster} muted loop playsInline preload={poster?'none':'metadata'} aria-hidden="true"/>
      : poster ? <span className="desk-video-poster" style={{backgroundImage:'url('+JSON.stringify(poster)+')'}}/> : <Film size={36} aria-hidden="true"/>}
    {src && <span className="desk-video-play" aria-hidden="true"><Play size={24}/></span>}
    {duration ? <span className="desk-video-duration">{Math.floor(duration/60)}:{String(Math.floor(duration%60)).padStart(2,'0')}</span> : null}
  </>;
  return href?<Link href={href} {...attributes}>{content}</Link>:<button type="button" {...attributes}>{content}</button>;
}
