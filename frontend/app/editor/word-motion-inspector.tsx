'use client';

import {useState} from 'react';
import {TimingField} from './caption-tools';
import {wordTransitions,type CaptionWord} from '../../../shared/editor';

type WordStyle=NonNullable<CaptionWord['style']>;
const phases=[['motionIn','Entrance'],['motionHold','Hold'],['motionOut','Exit']] as const;
const effectLabels={template:'Template',none:'None',fade:'Fade',pop:'Pop',bounce:'Bounce',blurRise:'Blur rise',slam:'Slam',zoom:'Zoom',scale:'Scale',
  up:'Slide up',down:'Slide down',left:'Slide left',right:'Slide right',pulse:'Pulse',float:'Float'} as const;

export function WordMotionInspector({style,anchor,onChange,onPreview}:{
  style?:WordStyle;anchor:{x:number;y:number};onChange:(patch:WordStyle)=>void;onPreview:()=>void;
}){
  const position=style?.position??anchor;
  const [phase,setPhase]=useState<(typeof phases)[number][0]>('motionIn');
  const effects=phase==='motionHold'?(['template','none','pulse','float'] as const):wordTransitions;
  return <section className="word-motion-controls" aria-label="Selected word effects">
    <h4>Motion and position</h4>
    <div className="word-phase-picker" role="group" aria-label="Animation phase">
      {phases.map(([key,label])=><button type="button" key={key} aria-pressed={phase===key}
        onClick={()=>setPhase(key)}>{label}<small>{effectLabels[style?.[key]??'template']}</small></button>)}
    </div>
    <div className="word-effect-picker" role="group" aria-label="Animation choices">
      {effects.map(effect=><button type="button" key={effect} aria-pressed={(style?.[phase]??'template')===effect}
        onClick={()=>onChange({[phase]:effect})}>{effectLabels[effect]}</button>)}
    </div>
    <div className="caption-style-fields">
      <label>Word tilt (°)<TimingField label="Word tilt (°)" value={style?.tilt??0} min={-45} max={45}
        onChange={tilt=>onChange({tilt})}/></label>
      {(['x','y'] as const).map(axis=>{
        const label=`Word ${axis.toUpperCase()} (%)`;
        return <label key={axis}>{label}<TimingField label={label} value={position[axis]*100} min={5} max={95}
          onChange={value=>onChange({position:{...position,[axis]:value/100}})}/></label>;
      })}
    </div>
    <div className="row wrap-row">
      <button type="button" onClick={onPreview}>Preview word</button>
      {style?.position && <button type="button" onClick={()=>onChange({position:undefined})}>Return to line</button>}
      <button type="button" onClick={()=>onChange({tilt:undefined,motionIn:undefined,motionHold:undefined,motionOut:undefined})}>Reset motion</button></div>
  </section>;
}
