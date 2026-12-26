'use client';
import { EditorSelect } from './editor-select';

import {useRef,useState} from 'react';
import {Copy,ClipboardPaste,Film,Smile,Sparkles,Trash2} from 'lucide-react';
import {applySuggestedEmojisToCaption,clearCaptionEmojis,COMMON_EMOJIS,suggestBrollKeywords,suggestEmojiForWord} from '../../../shared/caption-emoji';
import {captionFontFaces,captionFontWeight,estimateWordTimings,fontFaces,fonts,templates,untimedWordStyles,type BrollOverlay,type Caption,type CaptionWord,type CustomFontMeta,type Style} from '../../../shared/editor';
import {templateCatalog,type CaptionTemplateId} from '../../../shared/templates';
import {wordTypography} from '../../../shared/subtitles';
import {TimingField} from './caption-tools';

type WordStyle=NonNullable<CaptionWord['style']>;
type SavedPreset={name:string;style:Style};

export function CaptionRowStyle({
  caption,style,sizeBasis,open,savedPresets=[],customFonts=[],hasCopiedStyle=false,
  hasMask=false,maskBusy=false,onGenerateMask,
  onToggle,onResetLine,onApplyBuiltIn,onApplySaved,onApplyMotion,onBrowseTemplates,
  onCopyStyle,onPasteStyle,onApplyNext,onApplyAll,
  onAttachBroll,onUpdateBroll,onRemoveBroll,
  onLine,onChange,onSeek,
}:{
  caption:Caption;style:Style;sizeBasis:number;open?:boolean;savedPresets?:SavedPreset[];customFonts?:CustomFontMeta[];
  hasCopiedStyle?:boolean;hasMask?:boolean;maskBusy?:boolean;onGenerateMask?:()=>void;
  onToggle?:(open:boolean)=>void;onResetLine?:()=>void;
  onApplyBuiltIn?:(name:string,presetStyle:Style)=>void;onApplySaved?:(name:string,presetStyle:Style)=>void;
  onApplyMotion?:(templateId:CaptionTemplateId)=>void;onBrowseTemplates?:()=>void;
  onCopyStyle?:()=>void;onPasteStyle?:()=>void;onApplyNext?:()=>void;onApplyAll?:()=>void;
  onAttachBroll?:(file:File,keyword?:string)=>void;onUpdateBroll?:(patch:Partial<BrollOverlay>)=>void;onRemoveBroll?:()=>void;
  onLine:(patch:Partial<Style>)=>void;onChange:(patch:Partial<Caption>)=>void;onSeek:(seconds:number)=>void;
}){
  const [target,setTarget]=useState(-1);
  const [notice,setNotice]=useState('');
  const brollInput=useRef<HTMLInputElement>(null);
  const words=caption.words??estimateWordTimings(caption);
  const word=words[target];
  const look=wordTypography(style,word);
  const position=word?.style?.position??style;
  const activeTemplateValue=caption.builtInTemplate?`builtin:${caption.builtInTemplate}`
    :caption.style?.templateId?`motion:${caption.style.templateId}`:'';
  const suggestedWordEmoji=word?suggestEmojiForWord(word.text):undefined;
  const brollIdeas=suggestBrollKeywords(caption);
  const lineHasEmoji=words.some(entry=>Boolean(entry.style?.emoji));

  function flash(text:string){
    setNotice(text);
    window.setTimeout(()=>setNotice(current=>current===text?'':current),1800);
  }
  function changeWord(patch:WordStyle|undefined){
    const next=words.map((entry,index)=>{
      if(index!==target) return entry;
      if(!patch) return {...entry,style:undefined};
      const merged=Object.fromEntries(Object.entries({...entry.style,...patch}).filter(([,value])=>value!==undefined)) as WordStyle;
      return {...entry,style:Object.keys(merged).length?merged:undefined};
    });
    onChange(caption.words?{words:next}:{untimedWordStyles:untimedWordStyles(next)});
  }
  function typography(patch:Pick<WordStyle,'font'|'fontWeight'|'italic'>){
    if(word) changeWord(patch);
    else onLine({...patch,...(typeof patch.fontWeight==='number'?{bold:patch.fontWeight>=700}:{})});
  }
  function selectLineTemplate(value:string){
    if(!value){onResetLine?.();return;}
    if(value.startsWith('builtin:')){
      const name=value.slice(8);
      const preset=Object.entries(templates).find(([entry])=>entry===name)?.[1];
      if(preset) onApplyBuiltIn?.(name,preset);
    } else if(value.startsWith('motion:')){
      const id=value.slice(7);
      if(templateCatalog.some(entry=>entry.id===id)) onApplyMotion?.(id as CaptionTemplateId);
    } else if(value.startsWith('saved:')){
      const name=value.slice(6);
      const preset=savedPresets.find(entry=>entry.name===name);
      if(preset) onApplySaved?.(preset.name,preset.style);
    }
  }
  const hasLineOverride=Boolean(caption.style && Object.keys(caption.style).length || caption.builtInTemplate);
  return <details className="caption-tools caption-row-style" open={open}
    onToggle={event=>onToggle?.(event.currentTarget.open)}>
    <summary>Edit line or word style</summary>
    <div className="caption-style-fields">
      <label>Edit target<EditorSelect value={word?target:-1} onChange={event=>{
        const index=Number(event.target.value);
        setTarget(index);onSeek(words[index]?.start??caption.start);
      }}>
        <option value={-1}>Whole line</option>
        {words.map((item,index)=><option key={index} value={index}>{index+1}. {item.text}{item.style?.emoji?` ${item.style.emoji}`:''}</option>)}
      </EditorSelect></label>
      {!word && (onApplyBuiltIn || onApplyMotion || onApplySaved) && <label>Line template
        <EditorSelect value={activeTemplateValue} onChange={event=>selectLineTemplate(event.target.value)}>
          <option value="">Use project template</option>
          <optgroup label="Built-in presets">
            {Object.keys(templates).map(name=><option key={name} value={`builtin:${name}`}>{name}</option>)}
          </optgroup>
          <optgroup label="Motion templates">
            {templateCatalog.map(template=><option key={template.id} value={`motion:${template.id}`}>{template.name}</option>)}
          </optgroup>
          {savedPresets.length>0 && <optgroup label="My presets">
            {savedPresets.map(preset=><option key={preset.name} value={`saved:${preset.name}`}>{preset.name}</option>)}
          </optgroup>}
        </EditorSelect>
      </label>}
      <label>Font<EditorSelect value={look.font} onChange={event=>{
        const font=event.target.value as Style['font'];
        typography({font,fontWeight:captionFontWeight(look,font)});
      }}>
        <optgroup label="Built-in fonts">
          {fonts.map(font=><option key={font}>{font}</option>)}
        </optgroup>
        {customFonts.length>0 && <optgroup label="My fonts">
          {customFonts.map(font=><option key={font.id} value={font.family}>{font.family}</option>)}
        </optgroup>}
      </EditorSelect></label>
      <label>Font face<EditorSelect value={captionFontWeight(look)} onChange={event=>typography({fontWeight:Number(event.target.value) as Style['fontWeight']})}>
        {captionFontFaces(look.font).map(face=><option key={face} value={face}>{fontFaces[face]}</option>)}
      </EditorSelect></label>
      {word?<label>Word size (%)<TimingField label="Word size (%)" value={(word.style?.scale??1)*100} min={50} max={200} onChange={value=>changeWord({scale:value/100})}/></label>
        :<label>Line size (px)<TimingField label="Line size (px)" value={style.size*sizeBasis/100} min={sizeBasis*.02} max={sizeBasis*.14} onChange={value=>onLine({size:value*100/sizeBasis})}/></label>}
      <label>Text color<input type="color" aria-label={word?'Word text color':'Line text color'} value={look.color}
        onChange={event=>word?changeWord({color:event.currentTarget.value}):onLine({color:event.currentTarget.value})}/></label>
      <label>Highlight color<input type="color" aria-label={word?'Word highlight color':'Line highlight color'} value={look.highlightColor??'#dcfa7b'}
        onChange={event=>word?changeWord({highlightColor:event.currentTarget.value}):onLine({highlightColor:event.currentTarget.value})}/></label>
      {!word && <label>Layer<EditorSelect value={style.layer??'front'} onChange={event=>onLine({layer:event.target.value as 'front'|'behind'})}>
        <option value="front">In front of subject</option>
        <option value="behind">Behind subject (masked)</option>
      </EditorSelect></label>}
      {(['x','y'] as const).map(axis=><label key={axis}>{axis.toUpperCase()} position (%)
        <TimingField label={axis.toUpperCase()+' position (%)'} value={position[axis]*100} min={5} max={95}
          onChange={value=>word?changeWord({position:{x:position.x,y:position.y,[axis]:value/100}}):onLine({[axis]:value/100})}/>
      </label>)}
    </div>
    <div className="row wrap-row">
      <button type="button" aria-pressed={look.italic} onClick={()=>typography({italic:!look.italic})}>Italic</button>
      {!word && style.layer==='behind' && !hasMask && onGenerateMask && (
        <button type="button" disabled={maskBusy} onClick={onGenerateMask}>
          <Sparkles size={13}/> {maskBusy?'Masking…':'Generate subject mask'}
        </button>
      )}
      {!word && onBrowseTemplates && <button type="button" onClick={onBrowseTemplates}>Browse templates for line</button>}
      {word?.style?.position && <button type="button" onClick={()=>changeWord({position:undefined})}>Return word to line</button>}
      {word?.style && <button type="button" onClick={()=>changeWord(undefined)}>Reset word style</button>}
      {!word && hasLineOverride && onResetLine && <button type="button" onClick={onResetLine}>Reset line style</button>}
    </div>
    <div className="caption-row-section">
      <span className="caption-row-section-label"><Smile size={13}/> Emoji</span>
      <div className="row wrap-row">
        {word ? <>
          {word.style?.emoji && <button type="button" onClick={()=>changeWord({emoji:undefined})}>Remove {word.style.emoji}</button>}
          {suggestedWordEmoji && !word.style?.emoji && <button type="button" onClick={()=>changeWord({emoji:suggestedWordEmoji})}>Add {suggestedWordEmoji}</button>}
          {COMMON_EMOJIS.slice(0,10).map(item=><button key={item} type="button" className="caption-emoji-chip"
            aria-pressed={word.style?.emoji===item}
            onClick={()=>changeWord({emoji:word.style?.emoji===item?undefined:item})}>{item}</button>)}
        </> : <>
          <button type="button" onClick={()=>{const next=applySuggestedEmojisToCaption(caption);onChange(next);flash('Line emojis updated');}}>Auto-add emojis</button>
          {lineHasEmoji && <button type="button" onClick={()=>{onChange(clearCaptionEmojis(caption));flash('Removed line emojis');}}>Remove line emojis</button>}
        </>}
      </div>
    </div>
    {!word && (onCopyStyle || onPasteStyle || onApplyNext || onApplyAll) && <div className="caption-row-section">
      <span className="caption-row-section-label"><Copy size={13}/> Copy / Paste style</span>
      <div className="row wrap-row">
        {onCopyStyle && <button type="button" onClick={()=>{onCopyStyle();flash('Style copied');}}><Copy size={13}/> Copy</button>}
        {onPasteStyle && <button type="button" disabled={!hasCopiedStyle} onClick={()=>{onPasteStyle();flash('Style pasted');}}><ClipboardPaste size={13}/> Paste</button>}
        {onApplyNext && <button type="button" onClick={()=>{onApplyNext();flash('Copied to next line');}}>To next</button>}
        {onApplyAll && <button type="button" onClick={()=>{onApplyAll();flash('Applied to all lines');}}>To all</button>}
      </div>
    </div>}
    {!word && onAttachBroll && <div className="caption-row-section">
      <span className="caption-row-section-label"><Film size={13}/> B-Roll overlay</span>
      {brollIdeas.length>0 && <div className="row wrap-row">
        {brollIdeas.map(idea=><span key={idea.keyword} className="caption-broll-idea">Idea: {idea.label}</span>)}
      </div>}
      <div className="row wrap-row">
        <button type="button" onClick={()=>brollInput.current?.click()}>
          <Film size={13}/> {caption.broll?'Replace B-Roll':'Attach B-Roll'}
        </button>
        <input ref={brollInput} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" hidden
          onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file) onAttachBroll(file,brollIdeas[0]?.keyword);}}/>
        {caption.broll && <>
          <EditorSelect aria-label="B-Roll mode" value={caption.broll.mode} onChange={event=>onUpdateBroll?.({mode:event.target.value as 'pip'|'cutaway'})}>
            <option value="pip">Picture-in-picture</option>
            <option value="cutaway">Full cutaway</option>
          </EditorSelect>
          <button type="button" onClick={onRemoveBroll} aria-label="Remove B-Roll"><Trash2 size={13}/> Remove</button>
        </>}
      </div>
      {caption.broll && <p className="hint">{caption.broll.name} · {caption.broll.start.toFixed(2)}s–{caption.broll.end.toFixed(2)}s (local media overlay)</p>}
    </div>}
    {notice && <p className="hint" role="status">{notice}</p>}
  </details>;
}
