import { EditorSelect } from './editor-select';
import { useState } from 'react';
import { ArrowDown, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUp, CircleMinus, Feather, Focus, Play, Scan, Sparkles, Waves, Wind } from 'lucide-react';
import { captionAppearances, captionTransitions, type Style } from '../../../shared/editor';

const transitionIcons={
  none:CircleMinus,fade:Scan,zoom:Focus,bounce:Sparkles,blurRise:Wind,slam:ArrowDownToLine,
  up:ArrowUp,down:ArrowDown,left:ArrowLeft,right:ArrowRight,pulse:Waves,float:Feather,
};
const phases={transitionIn:'In',transitionHold:'Hold',transitionOut:'Out'} as const;
const holdLabels={none:'None',pulse:'Pulse',float:'Float'} as const;

export function TransitionInspector({style,onChange,onPreview,canPreview}:{
  style:Style;onChange:(style:Partial<Style>)=>void;onPreview:()=>void;canPreview:boolean;
}){
  const [phase,setPhase]=useState<keyof typeof phases>('transitionIn');
  const [words,setWords]=useState(false);
  const effects=phase==='transitionHold'?holdLabels:captionTransitions;
  return <div className="transition-inspector">
    <div className="text-segment" role="group" aria-label="Transition target">
      <button type="button" aria-pressed={!words} onClick={()=>setWords(false)}>All captions</button>
      <button type="button" aria-pressed={words} onClick={()=>setWords(true)}>Words</button>
    </div>
    {!words && <div className="text-segment transition-phases" role="group" aria-label="Transition phase">
      {(Object.entries(phases) as [keyof typeof phases,string][]).map(([key,label])=><button type="button" key={key}
        aria-pressed={phase===key} onClick={()=>setPhase(key)}>{label}<small>{key==='transitionHold'?holdLabels[style[key]??'none']:captionTransitions[style[key]??'none']}</small></button>)}
    </div>}
    <div className="row spaced"><strong>{words?'Word animation':phases[phase]}</strong>
      <button type="button" disabled={!canPreview} onClick={onPreview}><Play size={13}/> Preview</button>
    </div>
    {words ? <label>Appearance<EditorSelect value={style.appearance??'phrase'} onChange={e=>onChange({appearance:e.target.value as Style['appearance']})}>
      {Object.entries(captionAppearances).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </EditorSelect></label> : <>
      <div className="transition-grid" role="group" aria-label={phases[phase]+' effects'}>
        {(Object.entries(effects) as [keyof typeof transitionIcons,string][]).map(([effect,label])=>{
          const Icon=transitionIcons[effect];
          return <button type="button" key={effect} aria-pressed={(style[phase]??'none')===effect}
            onClick={()=>onChange({[phase]:effect})}><Icon size={17}/><span>{label}</span></button>;
        })}
      </div>
      <details className="text-section"><summary>Advanced</summary><label className="text-control">
        Duration <input type="range" aria-label="Transition duration" min={.05} max={1} step={.05} value={style.transitionDuration??.2}
          onChange={event=>onChange({transitionDuration:event.currentTarget.valueAsNumber})}/>
        <output>{(style.transitionDuration??.2).toFixed(2)} s</output>
      </label></details>
    </>}
  </div>;
}
