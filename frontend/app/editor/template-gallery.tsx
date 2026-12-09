'use client';

import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import type {Caption,Style} from '../../../shared/editor';
import {templateCatalog,type CaptionTemplateId} from '../../../shared/templates';
import {CaptionOverlay} from './caption-tools';
import './template-gallery.css';

type Props={video:string|null;caption?:Caption;style:Style;active?:CaptionTemplateId|null;onSelect:(id:CaptionTemplateId|null)=>void};

export function TemplateGallery({video,caption,style,active,onSelect}:Props){
  const cards=useRef<HTMLDivElement>(null);
  const [hover,setHover]=useState<CaptionTemplateId>();
  function navigate(event:KeyboardEvent<HTMLDivElement>){
    const movement={ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}[event.key];
    const buttons=Array.from(cards.current?.querySelectorAll('button')??[]);
    const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
    if(index<0) return;
    const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:
      movement===undefined?undefined:Math.max(0,Math.min(buttons.length-1,index+movement));
    if(next===undefined) return;
    event.preventDefault();buttons[next]?.focus();
  }
  return <section className="live-template-gallery" aria-label="Motion templates">
    <div className="row spaced"><h3>Motion templates</h3><button type="button" aria-pressed={!active} onClick={()=>onSelect(null)}>Original grouping</button></div>
    <div ref={cards} className="live-template-grid" onKeyDown={navigate}>
      {templateCatalog.map(spec=><button key={spec.id} type="button" aria-pressed={active===spec.id}
        onFocus={()=>setHover(spec.id)} onBlur={()=>setHover(undefined)}
        onPointerEnter={()=>setHover(spec.id)} onPointerLeave={()=>setHover(undefined)} onClick={()=>onSelect(spec.id)}>
        <TemplateSample active={hover===spec.id} src={video} caption={caption} style={{...style,templateId:spec.id}}/>
        <span>{spec.name}</span>
      </button>)}
    </div>
  </section>;
}

function TemplateSample({src,caption,style,active}:{src:string|null;caption?:Caption;style:Style;active:boolean}){
  const video=useRef<HTMLVideoElement>(null);
  const time=caption?.words?.[0]?.start ?? caption?.start ?? 0;
  const [clock,setClock]=useState(time);
  useEffect(()=>{
    const player=video.current;
    if(!player||!active||window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    void player.play().catch(()=>{});
    return ()=>player.pause();
  },[active,src]);
  return <span className="live-template-sample" aria-hidden="true">
    {active&&src&&<video ref={video} src={src} muted playsInline preload="metadata"
      onLoadedMetadata={event=>{event.currentTarget.currentTime=time;}}
      onTimeUpdate={event=>{
        const player=event.currentTarget;
        if(caption&&player.currentTime>=caption.end) player.currentTime=time;
        setClock(player.currentTime);
      }}/>}
    {caption&&<CaptionOverlay caption={caption} style={style} timecode={active?Math.max(time,clock):time} width={140} height={76}/>}
  </span>;
}
