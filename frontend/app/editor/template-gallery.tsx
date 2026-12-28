'use client';

import {Fragment,useEffect,useRef,useState,type KeyboardEvent} from 'react';
import {defaultStyle,type Caption,type Style} from '../../../shared/editor';
import {captionRenderBlocks} from '../../../shared/subtitles';
import {getTemplate,type CaptionTemplateId,type CaptionTemplate} from '../../../shared/templates';
import {Pencil,RotateCcw,Trash2} from 'lucide-react';
import {CaptionOverlay} from './caption-tools';
import {TextBoxControls} from './text-inspector';
import './template-gallery.css';

type Props={style:Style;order:readonly CaptionTemplateId[];active?:CaptionTemplateId|null;onSelect:(id:CaptionTemplateId|null)=>void;onChange?:(patch:Partial<Style>)=>void;onEdit:()=>void;onReset:(id:CaptionTemplateId)=>void};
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

export function TemplateSettingsHeader({name,onEdit,onReset,onRemove}:{
  name:string;onEdit:()=>void;onReset:()=>void;onRemove?:()=>void;
}){
  return <header className="template-settings-header">
    <h3>{name} settings</h3>
    <div className="template-settings-actions">
      <button type="button" title="Edit template settings" aria-label="Edit template settings" onClick={onEdit}><Pencil size={15}/></button>
      <button type="button" title="Reset template settings" aria-label="Reset template settings" onClick={onReset}><RotateCcw size={15}/></button>
      {onRemove && <button type="button" title="Remove style" aria-label="Remove style" onClick={onRemove}><Trash2 size={15}/></button>}
    </div>
  </header>;
}

export function TemplateGallery({style,order,active,onSelect,onChange,onEdit,onReset}:Props){
  const catalog=order.map(getTemplate).filter((template):template is CaptionTemplate=>Boolean(template));
  const cards=useRef<HTMLDivElement>(null);
  function navigate(event:KeyboardEvent<HTMLDivElement>){
    const movement={ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}[event.key];
    const buttons=Array.from(cards.current?.querySelectorAll<HTMLButtonElement>('button.template-card')??[]);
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
      {catalog.map((spec,index)=>{
        const rowEnd=index%2===1 || index===catalog.length-1;
        const selected=rowEnd && (spec.id===active?spec:index%2===1 && catalog[index-1].id===active?catalog[index-1]:undefined);
        return <Fragment key={spec.id}>
          <TemplateCard name={spec.name} selected={active===spec.id}
            style={active===spec.id?style:{...defaultStyle,templateId:spec.id}}
            onSelect={()=>onSelect(spec.id)}/>
          {selected && <section className="preset-adjustments template-card-settings" aria-label={selected.name+' settings'}>
            <TemplateSettingsHeader name={selected.name} onEdit={onEdit} onReset={()=>onReset(selected.id)}/>
            {onChange && <TextBoxControls style={style} onChange={onChange} compact/>}
          </section>}
        </Fragment>;
      })}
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

export function TemplateSample({style,active}:{style:Style;active:boolean}){
  const sample=useRef<HTMLSpanElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const [size,setSize]=useState({width:140,height:249});
  const [nearViewport,setNearViewport]=useState(false);
  const [autoPlay,setAutoPlay]=useState(false);
  const [clock,setClock]=useState(1.6);
  const playing=(active || autoPlay) && nearViewport;
  const blocks=style.risingWords?captionRenderBlocks(style,[sampleCue,secondCue],3):[sampleCue];
  const sampleTime=playing?Math.min(2.999,clock):style.risingWords?.lines===2?2.47:1.25;
  const block=blocks.find(cue=>cue.start<=sampleTime && sampleTime<cue.end);
  useEffect(()=>{
    const element=sample.current;
    if(!element) return;
    const visibility=new IntersectionObserver(([entry])=>setNearViewport(entry.isIntersecting),{rootMargin:'160px'});
    const mobile=window.matchMedia('(max-width: 620px) and (prefers-reduced-motion: no-preference)');
    const visible=new IntersectionObserver(([entry])=>setAutoPlay(mobile.matches && entry.intersectionRatio >= .2),{threshold:.2});
    const refresh=()=>{setAutoPlay(false);visible.unobserve(element);visible.observe(element);};
    visible.observe(element);
    mobile.addEventListener('change',refresh);
    visibility.observe(element);
    return ()=>{visibility.disconnect();visible.disconnect();mobile.removeEventListener('change',refresh);};
  },[]);
  useEffect(()=>{
    const element=sample.current;
    if(!element || !nearViewport) return;
    const observer=new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}));
    observer.observe(element);
    return ()=>observer.disconnect();
  },[nearViewport]);
  useEffect(()=>{
    const player=video.current;
    if(!playing || !player || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame:number;
    const started=performance.now();
    const update=()=>{
      setClock(player.readyState>=2 && !player.paused?player.currentTime:((performance.now()-started)/1000)%3);
      frame=requestAnimationFrame(update);
    };
    frame=requestAnimationFrame(update);
    void player.play().catch(()=>{});
    return ()=>{
      cancelAnimationFrame(frame);
      player.pause();
    };
  },[playing]);
  return <span ref={sample} className="live-template-sample" aria-hidden="true">
    {playing&&<video ref={video} src="/videos/template-portrait.mp4" poster={poster} muted loop playsInline preload="auto"/>}
    {nearViewport && block && <CaptionOverlay caption={block} style={{...style,x:.5,y:.72,alignment:'center',size:Math.max(style.size,7)}}
      timecode={sampleTime} width={size.width} height={size.height}/>}
  </span>;
}
