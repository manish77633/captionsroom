import { useState, type CSSProperties } from 'react';
import { FlipHorizontal2, FlipVertical2, Link2, RotateCcw, RotateCw, Unlink2, Volume2, VolumeX } from 'lucide-react';
import { clipMask, defaultVideoClip, neutralGrade, videoFilter, videoLooks, type VideoGrade, type VideoClip } from '../../../shared/video-clip';
import { Measurement, Section } from './text-inspector';

export function videoClipStyle(clip:VideoClip,width:number,height:number):CSSProperties {
  const {x,y,w,h,radius,feather}=clipMask(clip,width,height);
  const mask=width>0 && height>0 && (clip.left || clip.right || clip.top || clip.bottom || feather || radius);
  const filter=feather?`<filter id="f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${feather/2}"/></filter>`:'';
  const inset=Math.min(feather/2,w/4,h/4);
  const rect=`<rect x="${x+inset}" y="${y+inset}" width="${w-2*inset}" height="${h-2*inset}" rx="${Math.max(0,radius-inset)}" fill="white"/>`;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${filter}<clipPath id="c"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}"/></clipPath><g clip-path="url(#c)">${feather?`<g filter="url(#f)">${rect}</g>`:rect}</g></svg>`;
  return {
    filter:videoFilter(clip.grade),opacity:clip.opacity/100,
    transform:`translate(${clip.x}%, ${clip.y}%) rotate(${clip.rotation}deg) scale(${clip.zoomX*(clip.flipX?-1:1)/100},${clip.zoomY*(clip.flipY?-1:1)/100})`,
    maskImage:mask?`url("data:image/svg+xml,${encodeURIComponent(svg)}")`:undefined,
    maskSize:'100% 100%',
  };
}

export function VideoInspector({clip,width,height,onChange}:{clip:VideoClip;width:number;height:number;onChange:(patch:Partial<VideoClip>)=>void}){
  const grade=clip.grade??neutralGrade;
  const adjust=(patch:Partial<VideoGrade>)=>onChange({grade:{...grade,...patch}});
  const controls=[
    ['intensity','Filter intensity',0,100],['brightness','Brightness',-50,50],
    ['contrast','Contrast',-50,50],['saturation','Saturation',-100,100],['warmth','Warmth',0,75],
  ] as const;
  const [linked,setLinked]=useState(true);
  const measure=(key:'zoomX'|'zoomY'|'x'|'y'|'rotation'|'left'|'right'|'top'|'bottom'|'softness'|'rounded'|'opacity'|'volume',
    label:string,min:number,max:number,unit:string,scale=1,onChangeValue?:(value:number)=>void)=>
    <Measurement key={key} label={label} unit={unit} value={clip[key]*scale} min={min*scale} max={max*scale}
      onChange={value=>onChangeValue?onChangeValue(value/scale):onChange({[key]:value/scale})}
      onReset={()=>onChangeValue?onChangeValue(defaultVideoClip[key]):onChange({[key]:defaultVideoClip[key]})}/>;
  const sideScale=Math.min(width,height)/100;
  const rotate=(amount:number)=>onChange({rotation:((clip.rotation+amount+540)%360)-180});
  return <div className="text-inspector video-inspector">
    <Section title="Video filters" onReset={()=>onChange({grade:undefined})}>
      <div className="video-looks" role="group" aria-label="Video filters">
        {(Object.keys(videoLooks) as VideoGrade['look'][]).map(look=>
          <button key={look} type="button" aria-pressed={grade.look===look}
            onClick={()=>onChange({grade:{...neutralGrade,look}})}>
            <span aria-hidden="true" style={{filter:videoFilter({...neutralGrade,look})}}/>{look}
          </button>)}
      </div>
      {controls.map(([key,label,min,max])=><Measurement key={key} label={label} unit="%" min={min} max={max}
        value={grade[key]} onChange={value=>adjust({[key]:value})} onReset={()=>adjust({[key]:neutralGrade[key]})}/>)}
    </Section>
    <Section title="Transform" onReset={()=>onChange({zoomX:100,zoomY:100,x:0,y:0,rotation:0,flipX:false,flipY:false})}>
      <button type="button" aria-pressed={linked} onClick={()=>setLinked(!linked)}>{linked?<Link2 size={14}/>:<Unlink2 size={14}/>} Link zoom axes</button>
      {measure('zoomX','Zoom X',25,200,'%',1,value=>onChange(linked?{zoomX:value,zoomY:value}:{zoomX:value}))}
      {measure('zoomY','Zoom Y',25,200,'%',1,value=>onChange(linked?{zoomX:value,zoomY:value}:{zoomY:value}))}
      {measure('x','Position X',-100,100,'px',width/100)}
      {measure('y','Position Y',-100,100,'px',height/100)}
      {measure('rotation','Rotation',-180,180,'°')}
      <div className="text-segment">
        <button type="button" aria-label="Rotate left 90 degrees" onClick={()=>rotate(-90)}><RotateCcw size={15}/> Left</button>
        <button type="button" aria-label="Rotate right 90 degrees" onClick={()=>rotate(90)}><RotateCw size={15}/> Right</button>
      </div>
      <div className="text-segment" role="group" aria-label="Flip video">
        <button type="button" aria-pressed={clip.flipX} onClick={()=>onChange({flipX:!clip.flipX})}><FlipHorizontal2 size={15}/> Horizontal</button>
        <button type="button" aria-pressed={clip.flipY} onClick={()=>onChange({flipY:!clip.flipY})}><FlipVertical2 size={15}/> Vertical</button>
      </div>
    </Section>
    <Section title="Crop" onReset={()=>onChange({left:0,right:0,top:0,bottom:0,softness:0,rounded:0})}>
      {measure('left','Crop left',0,49,'%')}
      {measure('right','Crop right',0,49,'%')}
      {measure('top','Crop top',0,49,'%')}
      {measure('bottom','Crop bottom',0,49,'%')}
      {measure('softness','Softness',0,8,'px',sideScale)}
      {measure('rounded','Rounded',0,25,'px',sideScale)}
    </Section>
    <Section title="Composite" onReset={()=>onChange({opacity:100})}>{measure('opacity','Opacity',0,100,'%')}</Section>
    <Section title="Volume" onReset={()=>onChange({muted:false,volume:100})}>
      <button type="button" aria-pressed={clip.muted} onClick={()=>onChange({muted:!clip.muted})}>{clip.muted?<VolumeX size={15}/>:<Volume2 size={15}/>} Mute clip</button>
      {measure('volume','Volume',0,100,'%')}
    </Section>
    <button type="button" className="text-reset-all" onClick={()=>onChange({...defaultVideoClip,grade:undefined})}>Reset video edits</button>
  </div>;
}
