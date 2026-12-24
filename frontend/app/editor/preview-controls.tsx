import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Scan, Volume2, VolumeX } from 'lucide-react';

const profiles={
  standard:{label:'Standard',insets:[8,6,12,6]},
  reels:{label:'Instagram Reels',insets:[12,16,25,8],chrome:'social'},
  story:{label:'Instagram Stories',insets:[14,6,18,6],chrome:'story'},
  feed:{label:'Instagram Feed',insets:[8,8,8,8]},
  tiktok:{label:'TikTok',insets:[10,18,23,8],chrome:'social'},
  shorts:{label:'YouTube Shorts',insets:[8,18,22,8],chrome:'social'},
} as const;

export type SafeProfile=keyof typeof profiles;

function useControlPopover(){
  const [open,setOpen]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!open) return;
    const outside=(event:PointerEvent)=>{
      if(event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape=(event:KeyboardEvent)=>{
      if(event.key!=='Escape') return;
      setOpen(false);trigger.current?.focus();
    };
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return ()=>{
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',escape);
    };
  },[open]);
  return {open,setOpen,root,trigger};
}

export function SafeViewControl({profile,active,opacity,onToggle,onSelect,onOpacity,iconOnly=false}:{
  profile:SafeProfile;active:boolean;opacity:number;onToggle:()=>void;onSelect:(profile:SafeProfile)=>void;onOpacity:(value:number)=>void;
  iconOnly?:boolean;
}){
  const {open,setOpen,root,trigger}=useControlPopover();
  return <div className="preview-popover-anchor safe-view-control" ref={root}>
    <div className="safe-view-split" role="group" aria-label="Safe View controls">
      <button type="button" className="safe-view-main" aria-label="Safe View" aria-pressed={active} title={profiles[profile].label+' safe view'} onClick={onToggle}>
        {iconOnly?<Scan size={15} aria-hidden="true"/>:'Safe View'}
      </button>
      <button type="button" ref={trigger} aria-label="Safe View presets" aria-expanded={open} title="Safe View presets" onClick={()=>setOpen(!open)}>
        <ChevronDown size={14} strokeWidth={1.7}/>
      </button>
    </div>
    {open && <div className="preview-popover safe-view-menu" role="group" aria-label="Platform presets">
      {(Object.keys(profiles) as SafeProfile[]).map(option=><button type="button" key={option} aria-pressed={option===profile} onClick={()=>{
        onSelect(option);setOpen(false);trigger.current?.focus();
      }}>{profiles[option].label}{option===profile && <Check size={14} strokeWidth={1.7}/>}</button>)}
      <label>Guide opacity<input aria-label="Guide opacity" type="range" min={10} max={100} value={opacity} onChange={event=>onOpacity(event.currentTarget.valueAsNumber)}/></label>
    </div>}
  </div>;
}

export function SafeViewGuide({profile,opacity}:{profile:SafeProfile;opacity:number}){
  const preset=profiles[profile];
  const [top,right,bottom,left]=preset.insets;
  const chrome='chrome' in preset?preset.chrome:undefined;
  const edge=100-right;
  const floor=100-bottom;
  const mask=chrome==='social'?
    `M0 0H100V100H0Z M${left} ${top}H96V48H${edge}V${floor}H${left}Z`:
    `M0 0H100V100H0Z M${left} ${top}H${edge}V${floor}H${left}Z`;
  return <svg className="safe-guide" viewBox="0 0 100 100" preserveAspectRatio="none"
    data-profile={profile} style={{opacity:opacity/100}} aria-hidden="true">
    <path className="safe-guide-mask" d={mask} fillRule="evenodd"/>
    {chrome==='story' && <g className="safe-guide-chrome">
      {[5,36,67].map(x=><rect key={x} x={x} y={2} width={28} height={.45} rx={.2}/>)}
      <ellipse cx={7} cy={6.7} rx={2.8} ry={1.6}/><rect x={12} y={6} width={23} height={1.1} rx={.5}/>
      <rect x={8} y={92} width={70} height={3.4} rx={1.6}/><ellipse cx={87} cy={93.7} rx={2.5} ry={1.45}/>
    </g>}
    {chrome==='social' && <g className="safe-guide-chrome">
      {[54,63,72,81].map(y=><g key={y}><ellipse cx={91} cy={y} rx={2.35} ry={1.35}/><rect x={87.4} y={y+2} width={7.2} height={.85} rx={.35}/></g>)}
      <rect x={87} y={88} width={8} height={4.6} rx={1.2}/>
      <ellipse cx={12} cy={91.5} rx={3} ry={1.7}/><rect x={18} y={90.8} width={21} height={1.4} rx={.55}/>
      <rect x={42} y={89.8} width={17} height={3.4} rx={1.7}/><rect x={8} y={96} width={54} height={1.2} rx={.5}/>
    </g>}
  </svg>;
}

export function PreviewVolume({volume,muted,disabled,onVolume,onToggleMute}:{
  volume:number;muted:boolean;disabled:boolean;onVolume:(volume:number)=>void;onToggleMute:()=>void;
}){
  const {open,setOpen,root,trigger}=useControlPopover();
  return <div className="preview-popover-anchor" ref={root}>
    <button type="button" ref={trigger} aria-label="Playback volume" title="Playback volume" aria-expanded={open}
      onClick={()=>setOpen(!open)}>
      {muted || !volume || disabled?<VolumeX size={16} strokeWidth={1.7}/>:<Volume2 size={16} strokeWidth={1.7}/>}
    </button>
    {open && <div className="preview-popover volume-menu" role="group" aria-label="Preview audio">
      <label>Volume <output>{muted || disabled?0:volume}%</output>
        <input aria-label="Preview volume" type="range" min={0} max={100} value={muted || disabled?0:volume}
          disabled={disabled} onChange={event=>onVolume(event.currentTarget.valueAsNumber)}/>
      </label>
      <button type="button" disabled={disabled} onClick={onToggleMute}>{muted?'Unmute playback':'Mute playback'}</button>
    </div>}
  </div>;
}
