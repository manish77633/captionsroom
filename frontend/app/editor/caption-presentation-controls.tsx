'use client';
import { EditorSelect } from './editor-select';

import {useState} from 'react';
import {
  captionEmphasisAt,cueGroupingModes,cueTags,tokenizeCaption,wordEmphasis,writeCaptionEmphasis,
  type Caption,type WordEmphasis,
} from '../../../shared/editor';
import {suggestCaptionEmphasis} from '../../../shared/caption-emphasis';
import './caption-presentation-controls.css';

const tagText={none:'None',callout:'Callout',escalate:'Escalate'} as const;
const groupingText={single:'Single word',phrase:'Short phrases',full:'Whole cue','two-line':'Two lines'} as const;
const emphasisText={none:'None',soft:'Soft',strong:'Strong'} as const;

export function CaptionMarks({caption}:{caption:Caption}) {
  const tag=caption.tag??'none';
  const hasEmphasis=caption.words?.some(word=>word.emphasis&&word.emphasis!=='none')||Boolean(caption.untimedEmphasis?.length);
  if(!hasEmphasis&&tag==='none') return null;
  const marked=hasEmphasis?tokenizeCaption(caption.text).flatMap((word,index)=>{
    const value=captionEmphasisAt(caption,index,word);
    return value==='none'?[]:[{word,value,index}];
  }):[];
  return <div className="caption-marks">
    {marked.map(({word,value,index})=><span key={index} className="caption-mark" data-emphasis={value}>{word}</span>)}
    {tag!=='none'&&<span className="caption-tag">{tagText[tag]}</span>}
  </div>;
}

export function CaptionPresentationControls({caption,onChange}:{caption:Caption;onChange:(patch:Partial<Caption>)=>void}) {
  const [keywords,setKeywords]=useState('');
  const words=tokenizeCaption(caption.text).slice(0,250);
  const current=words.map((word,index)=>captionEmphasisAt(caption,index,word));
  function apply(values:readonly WordEmphasis[]) {
    if(values.some((value,index)=>value!==current[index])) onChange(writeCaptionEmphasis(caption,values));
  }
  return <details className="caption-tools">
    <summary>Grouping and emphasis</summary>
    <div className="caption-tools-fields caption-presentation-controls">
      <div className="caption-presentation-selects">
        <label>Cue tag<EditorSelect value={caption.tag??'none'} onChange={event=>{
          const tag=cueTags.find(value=>value===event.target.value);
          if(tag) onChange({tag:tag==='none'?undefined:tag});
        }}>{cueTags.map(tag=><option key={tag} value={tag}>{tagText[tag]}</option>)}</EditorSelect></label>
        <label>Grouping override<EditorSelect value={caption.groupingMode??''} onChange={event=>{
          const groupingMode=cueGroupingModes.find(value=>value===event.target.value);
          onChange({groupingMode});
        }}><option value="">Use template</option>{cueGroupingModes.map(mode=><option key={mode} value={mode}>{groupingText[mode]}</option>)}</EditorSelect></label>
      </div>
      {words.length>0&&<>
        <label>Keywords or names<input value={keywords} maxLength={500} placeholder="Separate with commas"
          onChange={event=>setKeywords(event.target.value)}/></label>
        <button type="button" onClick={()=>apply(suggestCaptionEmphasis(caption,keywords.split(/[,\n]+/).map(value=>value.trim())))}>
          Auto-emphasis
        </button>
        <div className="caption-emphasis-list">
          {words.map((word,index)=><label key={index}>
            <span className="caption-mark" data-emphasis={current[index]}>{word}</span>
            <EditorSelect value={current[index]} aria-label={`Emphasis for ${word} ${index+1}`} onChange={event=>{
              const value=wordEmphasis.find(option=>option===event.target.value);
              if(value) apply(current.map((selected,i)=>i===index?value:selected));
            }}>{wordEmphasis.map(value=><option key={value} value={value}>{emphasisText[value]}</option>)}</EditorSelect>
          </label>)}
        </div>
      </>}
    </div>
  </details>;
}
