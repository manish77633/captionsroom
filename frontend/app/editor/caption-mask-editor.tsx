'use client';
import { EditorSelect } from './editor-select';

import {useEffect,useRef} from 'react';
import {fonts,templates,tokenizeCaption,type Caption} from '../../../shared/editor';
import {TimingField} from './caption-tools';

type Accent=NonNullable<Caption['subjectAccent']>;

export function CaptionMaskEditor({caption,hasMask,busy,onChange,onGenerate}:{
  caption:Caption;hasMask:boolean;busy:boolean;onChange:(accent:Accent|undefined)=>void;onGenerate?:()=>void;
}){
  const target=useRef<HTMLButtonElement>(null);
  useEffect(()=>{target.current?.focus({preventScroll:true});},[]);
  const accent=caption.subjectAccent;
  const words=tokenizeCaption(caption.text).slice(0,250);
  const look=accent?.look;
  function changeLook(patch:NonNullable<Accent['look']>){
    if(accent) onChange({...accent,look:{...look,...patch}});
  }
  return <div className="caption-tools-fields" role="group" aria-label="Caption masking">
    <label>Mask target<EditorSelect ref={target} data-mask-target value={accent?(accent.word??'line'):'none'} onChange={event=>{
      const value=event.target.value;
      onChange(value==='none'?undefined:{x:.5,y:.24,size:10,...accent,text:undefined,word:value==='line'?null:Number(value)});
    }}>
      <option value="none">No mask</option>
      <option value="line">Whole line</option>
      {words.map((word,index)=><option key={index} value={index}>{index+1}. {word}</option>)}
    </EditorSelect></label>
    {accent && <>
      <label>Masked text<input maxLength={500} value={accent.text??(accent.word===null?caption.text:words[accent.word]??'')}
        onChange={event=>onChange({...accent,text:event.target.value||undefined})}/></label>
      <label>Mask template<EditorSelect defaultValue="" onChange={event=>{
        const preset=Object.entries(templates).find(([name])=>name===event.target.value)?.[1];
        if(!preset)return;
        const {font,fontWeight,bold,italic,color,background,backgroundOpacity,shadow,shadowColor,shadowOpacity,outline,outlineColor,textCase}=
          preset as import('../../../shared/editor').Style;
        onChange({...accent,look:{font,fontWeight,bold,italic,color,background,backgroundOpacity,shadow,shadowColor,shadowOpacity,outline,outlineColor,textCase}});
      }}>
        <option value="" disabled>Choose a look</option>
        {Object.keys(templates).map(name=><option key={name}>{name}</option>)}
      </EditorSelect></label>
      <div className="caption-style-fields">
        <label>Mask font<EditorSelect value={look?.font??'Anton'} onChange={event=>changeLook({font:event.target.value as (typeof fonts)[number]})}>
          {fonts.map(font=><option key={font}>{font}</option>)}
        </EditorSelect></label>
        <label>Text color<input type="color" value={look?.color??'#ffffff'} onChange={event=>changeLook({color:event.target.value})}/></label>
        <label>Box color<input type="color" value={look?.background??'#111111'} onChange={event=>changeLook({background:event.target.value,backgroundOpacity:look?.backgroundOpacity||.8})}/></label>
        {(['x','y','size'] as const).map(key=>{
          const label={x:'Mask X (%)',y:'Mask Y (%)',size:'Mask size (%)'}[key];
          return <label key={key}>{label}<TimingField label={label} value={key==='size'?accent.size:accent[key]*100}
            min={key==='size'?2:5} max={key==='size'?14:95}
            onChange={value=>onChange({...accent,[key]:key==='size'?value:value/100})}/></label>;
        })}
        <label>Box opacity (%)<TimingField label="Mask box opacity (%)" value={(look?.backgroundOpacity??0)*100} min={0} max={100}
          onChange={value=>changeLook({backgroundOpacity:value/100})}/></label>
        <label>Shadow<TimingField label="Mask shadow" value={look?.shadow??0} min={0} max={10} onChange={value=>changeLook({shadow:value})}/></label>
        <label>Shadow color<input type="color" value={look?.shadowColor??'#000000'} onChange={event=>changeLook({shadowColor:event.target.value})}/></label>
      </div>
      {!hasMask && onGenerate && <button type="button" disabled={busy} onClick={onGenerate}>{busy?'Generating mask…':'Generate subject mask'}</button>}
    </>}
  </div>;
}
