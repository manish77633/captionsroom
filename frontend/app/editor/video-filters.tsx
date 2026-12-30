import { useEffect, useState, type RefObject } from 'react';
import { Aperture, Contrast, Clapperboard, Layers, SlidersHorizontal, Sun } from 'lucide-react';
import { neutralGrade, videoFilter, videoLookGroups, videoLooks, type VideoGrade } from '../../../shared/video-clip';
import { Measurement, Section } from './text-inspector';

const categoryIcons={All:Layers,Basic:Sun,Cinema:Clapperboard,Studio:SlidersHorizontal,Film:Aperture,Mono:Contrast};

const gradeControls=[
  ['intensity','Intensity',0,100],['brightness','Brightness',-50,50],
  ['contrast','Contrast',-50,50],['saturation','Saturation',-100,100],['warmth','Warmth',0,75],
] as const;

export function useVideoThumbnail(player:RefObject<HTMLVideoElement|null>,source:string|undefined,enabled:boolean){
  const [frame,setFrame]=useState<{source:string;url:string}>();
  const thumbnail=frame?.source===source?frame?.url:undefined;
  useEffect(()=>{
    const video=player.current;
    if(!video || !enabled || !source || thumbnail) return;
    let captured=false;
    const capture=()=>{
      if(captured || video.readyState<2 || video.seeking || !video.videoWidth) return;
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=176;
      const ctx=canvas.getContext('2d');
      if(!ctx) return;
      const side=Math.min(video.videoWidth,video.videoHeight);
      try {
        ctx.drawImage(video,(video.videoWidth-side)/2,(video.videoHeight-side)/2,side,side,0,0,176,176);
        const url=canvas.toDataURL('image/jpeg',.85);
        captured=true;
        setFrame({source,url});
      } catch { /* A protected video cannot provide a thumbnail. */ }
    };
    video.addEventListener('loadeddata',capture);
    video.addEventListener('seeked',capture);
    capture();
    return ()=>{
      video.removeEventListener('loadeddata',capture);
      video.removeEventListener('seeked',capture);
    };
  },[player,source,enabled,thumbnail]);
  return thumbnail;
}

export function VideoFilters({thumbnail,grade=neutralGrade,onChange}:{
  thumbnail?:string;
  grade?:VideoGrade;
  onChange:(grade:VideoGrade|undefined)=>void;
}){
  const [group,setGroup]=useState<keyof typeof videoLookGroups | 'All'>(()=>
    (Object.keys(videoLookGroups) as (keyof typeof videoLookGroups)[])
      .find(key=>(videoLookGroups[key] as readonly string[]).includes(grade.look))??'Basic');
  const looks=group==='All' ? Object.keys(videoLooks) as VideoGrade['look'][] : videoLookGroups[group];

  return <div className="text-inspector video-filter-panel" aria-label="Video filters">
    <div role="group" aria-label="Filter categories" className="video-filter-categories video-category-rail">
      {(['All',...Object.keys(videoLookGroups)] as ('All' | keyof typeof videoLookGroups)[]).map(key=>{
        const Icon=categoryIcons[key];
        return <button key={key} type="button" aria-pressed={group===key} onClick={()=>setGroup(key)}>
          <Icon size={15} aria-hidden="true"/><span>{key}</span>
        </button>;
      })}
    </div>
    <div className="video-gallery-content">
      <div role="group" aria-label="Filter looks" className="video-filter-grid">
        {looks.map(look=><button key={look} type="button" aria-pressed={grade.look===look}
          onClick={()=>onChange(look==='Original'?undefined:{...neutralGrade,look})}>
          <span className="video-filter-thumb">{thumbnail&&
            <img src={thumbnail} alt="" loading="lazy" style={{filter:videoFilter({...neutralGrade,look})}}/>}</span>
          <span>{look}</span>
        </button>)}
      </div>
      <Section title="Fine tune" onReset={()=>onChange(grade.look==='Original'?undefined:{...neutralGrade,look:grade.look})}>
        {gradeControls.map(([key,label,min,max])=><Measurement key={key} label={label} unit="%" min={min} max={max}
          value={grade[key]} onChange={value=>onChange({...grade,[key]:value})}
          onReset={()=>onChange({...grade,[key]:neutralGrade[key]})}/>)}
      </Section>
    </div>
  </div>;
}
