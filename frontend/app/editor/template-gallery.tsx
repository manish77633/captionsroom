'use client';

import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import type {Caption,Style} from '../../../shared/editor';
import {captionRenderBlocks} from '../../../shared/subtitles';
import {templateCatalog,type CaptionTemplateId} from '../../../shared/templates';
import {CaptionOverlay} from './caption-tools';
import './template-gallery.css';

type Props={style:Style;active?:CaptionTemplateId|null;onSelect:(id:CaptionTemplateId|null)=>void};
const poster='/videos/template-portrait.webp';
const sampleCue:Caption={
  id:'template-card',start:0,end:3,text:'Make every word count',
  words:[
    {text:'Make',start:.14,end:.44},{text:'every',start:.44,end:.76},
    {text:'word',start:.76,end:1.12},{text:'count',start:1.12,end:2.4},
  ],
};
const secondCue:Caption={
  id:'template-card-second',start:1.45,end:3,text:'One line at a time',
  words:[{text:'One',start:1.45,end:1.6},{text:'line',start:1.6,end:1.76},{text:'at',start:1.76,end:1.92},
    {text:'a',start:1.92,end:2.08},{text:'time',start:2.08,end:2.34}],
};

export function TemplateGallery({style,active,onSelect}:Props){
  const cards=useRef<HTMLDivElement>(null);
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
      {templateCatalog.map(spec=><TemplateCard key={spec.id} name={spec.name} selected={active===spec.id}
        style={{...style,templateId:spec.id,motionOverrides:active===spec.id?style.motionOverrides:[]}}
        onSelect={()=>onSelect(spec.id)}/>)}
    </div>
  </section>;
}

export function TemplateCard({name,style,selected,onSelect}:{name:string;style:Style;selected:boolean;onSelect:()=>void}){
  const [hovered,setHovered]=useState(false);
  const [focused,setFocused]=useState(false);
  return <button className="template-card" type="button" aria-pressed={selected} onClick={onSelect}
    onPointerEnter={()=>setHovered(true)} onPointerLeave={()=>setHovered(false)}
    onFocus={event=>setFocused(event.currentTarget.matches(':focus-visible'))} onBlur={()=>setFocused(false)}>
    <TemplateSample style={style} active={hovered || focused}/>
    <span className="template-card-name" title={name}>{name}</span>
  </button>;
}

function TemplateSample({style,active}:{style:Style;active:boolean}){
  const sample=useRef<HTMLSpanElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const [size,setSize]=useState({width:140,height:249});
  const [clock,setClock]=useState(1.6);
  const blocks=style.risingWords?captionRenderBlocks(style,[sampleCue,secondCue],3):[sampleCue];
  const sampleTime=active?Math.min(2.999,clock):style.risingWords?.lines===2?2.47:1.25;
  const block=blocks.find(cue=>cue.start<=sampleTime && sampleTime<cue.end);
  useEffect(()=>{
    const element=sample.current;
    if(!element) return;
    const observer=new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}));
    observer.observe(element);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const player=video.current;
    if(!active || !player || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame:number;
    const update=()=>{
      if(player.readyState>=2) setClock(player.currentTime);
      frame=requestAnimationFrame(update);
    };
    frame=requestAnimationFrame(update);
    void player.play().catch(()=>{});
    return ()=>{
      cancelAnimationFrame(frame);
      player.pause();
    };
  },[active]);
  return <span ref={sample} className="live-template-sample" aria-hidden="true">
    {active&&<video ref={video} src="/videos/template-portrait.mp4" poster={poster} muted loop playsInline preload="auto"/>}
    {block && <CaptionOverlay caption={block} style={{...style,x:.5,y:.72,alignment:'center',size:Math.max(style.size,7)}}
      timecode={sampleTime} width={size.width} height={size.height}/>}
  </span>;
}
