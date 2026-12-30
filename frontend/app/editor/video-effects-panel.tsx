import { useEffect, useRef, useState } from 'react';
import { Activity, Focus, RotateCw, Sun, ZoomIn, Sparkles, Trash2 } from 'lucide-react';
import { videoEffectCategories, videoEffectFilter, videoEffectIds, videoEffectLibrary, videoEffectPose,
  type VideoEffect, type VideoEffectId } from '../../../shared/video-effects';
import { Measurement, Section } from './text-inspector';

const categoryIcons={Zoom:ZoomIn,Shake:Activity,Swing:RotateCw,Focus,Light:Sun};

function EffectThumbnail({thumbnail,kind}:{thumbnail:string;kind:VideoEffectId}){
  const image=useRef<HTMLImageElement>(null);
  useEffect(()=>{
    const element=image.current;
    if(!element) return;
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    const duration=videoEffectLibrary[kind].duration;
    const effect={id:kind,kind,start:0,end:duration,strength:.85};
    const steps=Math.ceil(duration*60);
    const frames=Array.from({length:steps+1},(_,index)=>{
      const pose=videoEffectPose([effect],index/steps*duration);
      return {
        offset:index/steps*duration/(duration+.35),
        transform:`translate(${pose.x}%,${pose.y}%) rotate(${pose.angle}deg) scale(${pose.scale})`,
        filter:videoEffectFilter(pose,110)||'none',
      };
    });
    frames.push({...frames[0],offset:1});
    let animation:Animation|undefined;
    const sync=()=>{
      animation?.cancel();
      animation=motion.matches?undefined:element.animate(frames,{duration:(duration+.35)*1000,iterations:Infinity});
    };
    sync();
    motion.addEventListener('change',sync);
    return ()=>{
      motion.removeEventListener('change',sync);
      animation?.cancel();
    };
  },[kind]);
  return <img ref={image} src={thumbnail} alt="" loading="lazy"/>;
}

export function VideoEffectsPanel({thumbnail,effects,selected,duration,canAdd,onAdd,onSelect,onChange,onRemove}:{
  thumbnail?:string; effects:readonly VideoEffect[]; selected?:VideoEffect; duration:number; canAdd:boolean;
  onAdd:(kind:VideoEffectId)=>void; onSelect:(id:string)=>void;
  onChange:(patch:Partial<Pick<VideoEffect,'start'|'end'|'strength'>>)=>void; onRemove:()=>void;
}){
  const [category,setCategory]=useState<(typeof videoEffectCategories)[number]>('Zoom');
  return <div className="text-inspector video-filter-panel" aria-label="Video effects">
    <div role="group" aria-label="Effect categories" className="video-filter-categories video-category-rail">
      {videoEffectCategories.map(group=>{
        const Icon=categoryIcons[group];
        return <button key={group} type="button" aria-pressed={category===group} onClick={()=>setCategory(group)}>
          <Icon size={15} aria-hidden="true"/><span>{group}</span>
        </button>;
      })}
    </div>
    <div className="video-gallery-content">
      <p className="hint">{effects.length>=16?'Effect limit reached. Remove an effect to add another.':'Choose an effect to add it at the playhead.'}</p>
      <div className="video-filter-grid" role="group" aria-label="Effect presets">
        {videoEffectIds.filter(kind=>videoEffectLibrary[kind].category===category).map(kind=>
          <button key={kind} type="button" disabled={!canAdd} onClick={()=>onAdd(kind)}>
            <span className="video-filter-thumb">{thumbnail
              ? <EffectThumbnail thumbnail={thumbnail} kind={kind}/>
              : <Sparkles aria-hidden="true" size={18}/>}</span>
            <span>{videoEffectLibrary[kind].name}</span>
          </button>)}
      </div>
      {effects.length>0 && <Section title="Applied effects">
        <div className="video-filter-categories" role="group" aria-label="Applied effects">
          {effects.map(effect=><button key={effect.id} type="button" aria-pressed={selected?.id===effect.id}
            onClick={()=>onSelect(effect.id)}>{videoEffectLibrary[effect.kind].name} · {effect.start.toFixed(2)}s</button>)}
        </div>
        {selected && <>
          <Measurement label="Intensity" unit="%" min={0} max={100} value={Math.round(selected.strength*100)}
            onChange={value=>onChange({strength:value/100})} onReset={()=>onChange({strength:.85})}/>
          <Measurement label="Start" unit="s" min={0} max={Math.max(0,selected.end-.05)} value={selected.start}
            onChange={start=>onChange({start})} onReset={()=>onChange({start:0})}/>
          <Measurement label="End" unit="s" min={Math.min(duration,selected.start+.05)} max={duration}
            value={selected.end} onChange={end=>onChange({end})}
            onReset={()=>onChange({end:Math.min(duration,selected.start+videoEffectLibrary[selected.kind].duration)})}/>
          <button type="button" onClick={onRemove}><Trash2 size={14}/> Remove effect</button>
        </>}
      </Section>}
    </div>
  </div>;
}
