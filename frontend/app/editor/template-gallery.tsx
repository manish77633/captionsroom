'use client';

import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import type {Caption,Style} from '../../../shared/editor';
import {templateCatalog,type CaptionTemplateId} from '../../../shared/templates';
import {CaptionOverlay} from './caption-tools';
import {demoEditor,demoMedia} from '../preview/demo';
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
        <TemplateSample active={hover===spec.id} src={video} caption={caption}
          style={{...style,templateId:spec.id,motionOverrides:active===spec.id?style.motionOverrides:[]}}/>
        <span>{spec.name}</span>
      </button>)}
    </div>
  </section>;
}

export function TemplateSample({src,caption,style,active}:{src:string|null;caption?:Caption;style:Style;active:boolean}){
  const sample=useRef<HTMLSpanElement>(null);
  const [size,setSize]=useState({width:140,height:190});
  const cue=src && caption?caption:demoEditor.captions[0];
  const source=src && caption?src:demoMedia.video;
  const time=cue.words?.[0]?.start ?? cue.start;
  const [clock,setClock]=useState(time);
  useEffect(()=>{
    const element=sample.current;
    if(!element) return;
    const observer=new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}));
    observer.observe(element);
    return ()=>observer.disconnect();
  },[]);
  return <span ref={sample} className="live-template-sample" aria-hidden="true">
    {active&&<video key={source+':'+time} src={source} muted playsInline preload="auto"
      onLoadedMetadata={event=>{
        const player=event.currentTarget;
        player.currentTime=Math.min(time,Math.max(0,player.duration-.05));
        setClock(player.currentTime);
        if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches) void player.play().catch(()=>{});
      }}
      onEnded={event=>{
        const player=event.currentTarget;
        player.currentTime=time;
        if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches) void player.play().catch(()=>{});
      }}
      onTimeUpdate={event=>{
        const player=event.currentTarget;
        if(player.currentTime>=cue.end) player.currentTime=time;
        setClock(player.currentTime);
      }}/>}
    <CaptionOverlay caption={{...cue,style:undefined}} style={{...style,x:.5,y:.76,alignment:'center',size:Math.max(style.size,7)}}
      timecode={active?Math.min(cue.end-.001,Math.max(time,clock)):time} width={size.width} height={size.height}/>
  </span>;
}
