import { EditorSelect } from './editor-select';
import { createContext, useContext, useId, useRef, useState, type ReactNode } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Blend, CaseLower, CaseSensitive, CaseUpper, ChevronDown, Clapperboard, Italic, LayoutGrid, MoveHorizontal, MoveVertical, PaintBucket, Palette, RotateCcw, Sparkles, Square, SquareRoundCorner, TextCursorInput, Trash2, Type, Underline, Upload } from 'lucide-react';
import { captionFontFaces, captionFontWeight, defaultStyle, fontFaces, fonts, type CustomFontMeta, type Style } from '../../../shared/editor';

export const textInspectorTabs = [
  ['fonts','Fonts',Type], ['layout','Layout',LayoutGrid], ['colors','Colors',Palette],
  ['effects','Effects',Sparkles], ['motion','Motion',Clapperboard], ['words','Words',TextCursorInput],
] as const;
export type TextInspectorTab = typeof textInspectorTabs[number][0];
export const TextInspectorTabContext = createContext<TextInspectorTab | null>(null);

export function TextInspectorWorkspace({active,tab,onChange,children}:{
  active:boolean; tab:TextInspectorTab; onChange:(tab:TextInspectorTab)=>void; children:ReactNode;
}){
  if(!active) return <>{children}</>;
  return <div className="text-inspector-workspace">
    <div className="text-inspector-tabs" role="group" aria-label="Text categories">
      {textInspectorTabs.map(([value,label,Icon])=><button key={value} type="button" aria-pressed={tab===value}
        onClick={()=>onChange(value)}><Icon size={16} strokeWidth={1.65} aria-hidden="true"/><span>{label}</span></button>)}
    </div>
    <div className="text-inspector-content">{children}</div>
  </div>;
}

export function TextGroup({tab,children}:{tab:TextInspectorTab;children:ReactNode}){
  const active=useContext(TextInspectorTabContext);
  return active && active!==tab ? null : <>{children}</>;
}

export function Section({title,children,onReset,tab}:{title:string;children:ReactNode;onReset?:()=>void;tab?:TextInspectorTab|readonly TextInspectorTab[]}){
  const active=useContext(TextInspectorTabContext);
  if(active && tab && !(typeof tab==='string'?active===tab:tab.includes(active))) return null;
  return <details className="text-section" open>
    <summary>{title}<span className="text-section-actions">
      {onReset && <button type="button" className="text-reset" aria-label={`Reset ${title.toLowerCase()} section`}
        onClick={event=>{event.preventDefault();onReset();}}><RotateCcw size={13}/></button>}
      <ChevronDown size={14} aria-hidden="true"/>
    </span></summary>
    <div className="text-section-fields">{children}</div>
  </details>;
}

function Reset({label,onClick}:{label:string;onClick:()=>void}){
  return <button type="button" className="text-reset" aria-label={`Reset ${label.toLowerCase()}`} onClick={onClick}><RotateCcw size={14}/></button>;
}

export function Measurement({label,unit,value,min,max,onChange,onReset,slider=true}:{
  label:string;unit?:string;value:number;min:number;max:number;onChange:(value:number)=>void;onReset:()=>void;slider?:boolean;
}){
  const id=useId();
  const displayed=Number(value.toFixed(2));
  return <div className="text-control" data-text-slider={slider||undefined}>
    <label htmlFor={id}>{label}</label>
    <div className="text-value">
      {slider && <input type="range" aria-label={`${label} slider`} min={min} max={max} step="any" value={value} onChange={event=>onChange(event.currentTarget.valueAsNumber)}/>}
      <div className="text-number">
        <input id={id} key={displayed} aria-label={unit?`${label} (${unit})`:label} type="number" min={min} max={max} step="any" defaultValue={displayed}
          onKeyDown={event=>{if(event.key==='Enter') event.currentTarget.blur();}}
          onBlur={event=>{
            const input=event.currentTarget;
            const next=Number.isFinite(input.valueAsNumber)?Math.min(max,Math.max(min,input.valueAsNumber)):displayed;
            input.value=String(Number(next.toFixed(2)));
            if(next!==displayed) onChange(next);
          }}/>
        {unit && <span>{unit}</span>}
      </div>
      <Reset label={label} onClick={onReset}/>
    </div>
  </div>;
}

function ColorField({label,value,onChange,onReset}:{label:string;value:string;onChange:(value:string)=>void;onReset:()=>void}){
  const id=useId();
  return <div className="text-control">
    <label htmlFor={id}>{label}</label>
    <div className="text-value">
      <div className="text-swatch">
        <input id={id} type="color" value={value} onChange={event=>onChange(event.target.value)}/>
        <input type="text" key={value} aria-label={label+' hex'} defaultValue={value.toUpperCase()} maxLength={7}
          onKeyDown={event=>{if(event.key==='Enter') event.currentTarget.blur();}}
          onBlur={event=>{
            const field=event.currentTarget;
            const hex='#'+field.value.trim().replace(/^#/,'');
            if(/^#[\da-f]{6}$/i.test(hex) && hex.toLowerCase()!==value.toLowerCase()) onChange(hex.toLowerCase());
            else field.value=value.toUpperCase();
          }}/>
      </div>
      <Reset label={label} onClick={onReset}/>
    </div>
  </div>;
}

export function TextBoxControls({style,onChange,compact=false}:{
  style:Style;onChange:(patch:Partial<Style>)=>void;compact?:boolean;
}){
  const enabled=style.backgroundOpacity>0 || Boolean(style.effectControls?.includes('backgroundOpacity'));
  const padX=Math.round((style.boxPaddingX??.32)*100);
  const padY=Math.round((style.boxPaddingY??.16)*100);
  const radius=Math.round((style.boxRadius??.24)*100);
  const toggle=(next:boolean)=>{
    const effects=(style.effectControls??[]).filter(key=>key!=='backgroundOpacity');
    onChange({
      backgroundOpacity:next?Math.max(.85,style.backgroundOpacity||.88):0,
      background:style.background||'#111111',
      boxPaddingX:next?(style.boxPaddingX??.34):style.boxPaddingX,
      boxPaddingY:next?(style.boxPaddingY??.18):style.boxPaddingY,
      boxRadius:next?(style.boxRadius??.26):style.boxRadius,
      effectControls:next?[...effects,'backgroundOpacity']:effects,
    });
  };
  const reset=()=>{
    const effects=(style.effectControls??[]).filter(key=>key!=='backgroundOpacity');
    onChange({
      background:defaultStyle.background,
      backgroundOpacity:0,
      boxPaddingX:.32,
      boxPaddingY:.16,
      boxRadius:.24,
      effectControls:effects,
    });
  };
  return <div className={'textbox-compact'+(compact?' is-compact':'')} aria-label="Text background box">
    <div className="textbox-head">
      <span className="textbox-label"><Square size={13} aria-hidden="true"/> Text box</span>
      <div className="textbox-head-actions">
        {enabled && <button type="button" className="text-reset" aria-label="Reset text box" title="Reset text box" onClick={reset}><RotateCcw size={12}/></button>}
        <input type="checkbox" role="switch" aria-label="Toggle text background box" checked={enabled} onChange={event=>toggle(event.target.checked)}/>
      </div>
    </div>
    {enabled && <div className="textbox-grid">
      <label className="textbox-field" title="Box background color">
        <span><PaintBucket size={12} aria-hidden="true"/> BG</span>
        <span className="textbox-swatch">
          <input type="color" aria-label="Text box color" value={style.background} onChange={event=>onChange({background:event.target.value,backgroundOpacity:style.backgroundOpacity||.88})}/>
          <code>{style.background.toUpperCase()}</code>
        </span>
      </label>
      <label className="textbox-field" title="Box opacity">
        <span><Blend size={12} aria-hidden="true"/> {Math.round(style.backgroundOpacity*100)}%</span>
        <input type="range" aria-label="Text box opacity" min={0} max={100} step={1} value={Math.round(style.backgroundOpacity*100)}
          onChange={event=>onChange({backgroundOpacity:event.currentTarget.valueAsNumber/100,effectControls:[...new Set([...(style.effectControls??[]),'backgroundOpacity' as const])]})}/>
      </label>
      <label className="textbox-field" title="Box horizontal width padding">
        <span><MoveHorizontal size={12} aria-hidden="true"/> W {padX}</span>
        <input type="range" aria-label="Text box width" min={0} max={200} step={2} value={padX}
          onChange={event=>onChange({boxPaddingX:event.currentTarget.valueAsNumber/100})}/>
      </label>
      <label className="textbox-field" title="Box vertical height padding">
        <span><MoveVertical size={12} aria-hidden="true"/> H {padY}</span>
        <input type="range" aria-label="Text box height" min={0} max={140} step={2} value={padY}
          onChange={event=>onChange({boxPaddingY:event.currentTarget.valueAsNumber/100})}/>
      </label>
      <label className="textbox-field textbox-field-full" title="Box corner radius">
        <span><SquareRoundCorner size={12} aria-hidden="true"/> Radius {radius}</span>
        <input type="range" aria-label="Text box corner radius" min={0} max={100} step={2} value={radius}
          onChange={event=>onChange({boxRadius:event.currentTarget.valueAsNumber/100})}/>
      </label>
    </div>}
  </div>;
}

type FontInspectorProps={
  style:Style;fontSizeBasis:number;onChange:(style:Partial<Style>)=>void;
  customFonts?:CustomFontMeta[];onUploadFont?:(file:File)=>void;onRemoveFont?:(id:string)=>void;
};

export function FontInspector({style,fontSizeBasis,onChange,customFonts=[],onUploadFont,onRemoveFont}:FontInspectorProps){
  const [fontSearch,setFontSearch]=useState('');
  const fontInput=useRef<HTMLInputElement>(null);
  const query=fontSearch.trim().toLowerCase();
  const matching=fonts.filter(font=>font.toLowerCase().includes(query));
  const matchingCustom=customFonts.filter(font=>font.family.toLowerCase().includes(query));
  return <div className="text-inspector editor-typography">
    <Section tab="fonts" title="Fonts">
      <label className="text-control">Find a font<input type="search" value={fontSearch} onChange={event=>setFontSearch(event.target.value)}/></label>
      <div className="text-with-reset">
        <label className="text-control">Font family<EditorSelect value={style.font} style={{fontFamily:style.font}} onChange={event=>{
          const font=event.target.value as Style['font'];
          onChange({font,fontWeight:captionFontWeight(style,font)});
        }}>
          <optgroup label="Built-in fonts">
            {[...new Set([...matching,...(fonts.some(f=>f===style.font)?[style.font]:[])])].map(font=><option key={font}>{font}</option>)}
          </optgroup>
          {(matchingCustom.length>0 || customFonts.some(f=>f.family===style.font)) && <optgroup label="My fonts">
            {[...new Set([...matchingCustom.map(f=>f.family),...(customFonts.some(f=>f.family===style.font)?[style.font]:[])])].map(family=><option key={family} value={family}>{family}</option>)}
          </optgroup>}
        </EditorSelect></label>
        <Reset label="Font family" onClick={()=>{setFontSearch('');onChange({font:defaultStyle.font,fontWeight:null});}}/>
      </div>
      {!matching.length && !matchingCustom.length && <p className="hint" role="status">No matching fonts.</p>}
      {onUploadFont && <div className="custom-font-controls">
        <button type="button" onClick={()=>fontInput.current?.click()}><Upload size={14}/> Upload font (.ttf / .otf)</button>
        <input ref={fontInput} type="file" accept=".ttf,.otf,font/ttf,font/otf" hidden onChange={event=>{
          const file=event.currentTarget.files?.[0];event.currentTarget.value='';
          if(file) onUploadFont(file);
        }}/>
        {customFonts.length>0 && <div className="custom-font-list">
          {customFonts.map(font=><span key={font.id} className="custom-font-item">
            <span style={{fontFamily:font.family}}>{font.family}</span>
            {onRemoveFont && <button type="button" aria-label={`Remove font ${font.family}`} onClick={()=>onRemoveFont(font.id)}><Trash2 size={12}/></button>}
          </span>)}
        </div>}
      </div>}
      <div className="text-with-reset">
        <label className="text-control">Font face<EditorSelect value={captionFontWeight(style)} onChange={event=>{
          const fontWeight=Number(event.target.value) as keyof typeof fontFaces;
          onChange({fontWeight,bold:fontWeight>=700});
        }}>{captionFontFaces(style.font).map(weight=><option key={weight} value={weight}>{fontFaces[weight]}</option>)}</EditorSelect></label>
        <Reset label="Font face" onClick={()=>onChange({fontWeight:null,bold:defaultStyle.bold,italic:false})}/>
      </div>
      <Measurement label="Font size" unit="px" value={style.size*fontSizeBasis/100} min={fontSizeBasis*.02} max={fontSizeBasis*.14}
        onChange={value=>onChange({size:value/fontSizeBasis*100})} onReset={()=>onChange({size:defaultStyle.size})}/>
    </Section>
  </div>;
}

export function TextInspector({style,onChange,onReset,scoped,customFonts=[],hasMask=false,maskBusy=false,onGenerateMask}:{
  style:Style;onChange:(style:Partial<Style>)=>void;onReset:()=>void;scoped:boolean;
  customFonts?:CustomFontMeta[];hasMask?:boolean;maskBusy?:boolean;onGenerateMask?:()=>void;
}){
  type Effect=NonNullable<Style['effectControls']>[number];
  const effectEnabled=(effect:Effect)=>Boolean(style[effect]) || Boolean(style.effectControls?.includes(effect));
  const toggleEffect=(effect:Effect,enabled:boolean,initial:number)=>{
    const effects=(style.effectControls??[]).filter(key=>key!==effect);
    onChange({[effect]:enabled?initial:0,effectControls:enabled?[...effects,effect]:effects});
  };
  const setEffectValue=(effect:Effect,value:number)=>onChange({[effect]:value,
    effectControls:[...new Set([...(style.effectControls??[]),effect])]});
  const emphasisFont=style.emphasisFont??style.font;
  const spotlight=style.appearance==='wordSpotlight';
  return <div className="text-inspector">
    <Section tab="layout" title="Format">
      <div className="text-control"><span>Styles</span><div className="text-segment" role="group" aria-label="Letter case">
        {([['sentence','Capitalize first letter',CaseSensitive],['uppercase','Uppercase',CaseUpper],['lowercase','Lowercase',CaseLower]] as const).map(([value,label,Icon])=>
          <button key={value} type="button" aria-label={label} title={label} aria-pressed={(style.textCase??'original')===value} onClick={()=>onChange({textCase:value})}><Icon size={16}/></button>)}
        <button type="button" aria-label="Original case" title="Original case" aria-pressed={(style.textCase??'original')==='original'}
          onClick={()=>onChange({textCase:'original'})}><RotateCcw size={15}/></button>
        <button type="button" aria-label="Italic" title="Italic" aria-pressed={style.italic} onClick={()=>onChange({italic:!style.italic})}><Italic size={15}/></button>
        <button type="button" aria-label="Underline" title="Underline" aria-pressed={Boolean(style.underline)} onClick={()=>onChange({underline:!style.underline})}><Underline size={15}/></button>
      </div></div>
      <div className="text-control"><span>Alignment</span><div className="text-segment" role="group" aria-label="Text alignment">
        {([['left',AlignLeft],['center',AlignCenter],['right',AlignRight]] as const).map(([value,Icon])=>
          <button key={value} type="button" aria-label={`Align ${value}`} title={`Align ${value}`} aria-pressed={style.alignment===value} onClick={()=>onChange({alignment:value})}><Icon size={16}/></button>)}
      </div></div>
    </Section>
    <Section tab="layout" title="Position">
      <Measurement label="X position" unit="%" slider={false} value={style.x*100} min={5} max={95} onChange={value=>onChange({x:value/100})} onReset={()=>onChange({x:defaultStyle.x})}/>
      <Measurement label="Y position" unit="%" slider={false} value={style.y*100} min={5} max={95} onChange={value=>onChange({y:value/100})} onReset={()=>onChange({y:defaultStyle.y})}/>
      <label className="text-control">Caption layer<EditorSelect value={style.layer??'front'} onChange={event=>onChange({layer:event.target.value as Style['layer']})}>
        <option value="front">In front of subject</option>
        <option value="behind">Behind subject (masked)</option>
        <option value="subjectAccent">Head Accent</option>
      </EditorSelect></label>
      {(style.layer==='behind' || style.layer==='subjectAccent') && onGenerateMask && <button type="button" disabled={maskBusy} onClick={onGenerateMask}>
        {maskBusy?'Generating mask…':hasMask?'Regenerate subject mask':'Generate subject mask'}
      </button>}
    </Section>
    <Section tab="colors" title="Color">
      <ColorField label="Text color" value={style.color} onChange={color=>onChange({color})} onReset={()=>onChange({color:defaultStyle.color})}/>
      <Measurement label="Text opacity" unit="%" value={style.opacity*100} min={0} max={100} onChange={value=>onChange({opacity:value/100})} onReset={()=>onChange({opacity:defaultStyle.opacity})}/>
    </Section>
    <Section tab="colors" title="Emphasis">
      <label className="text-control">Highlight current word<input type="checkbox" role="switch" checked={Boolean(style.highlightColor)} onChange={event=>onChange({highlightColor:event.target.checked?'#dcfa7b':null})}/></label>
      <div className="text-segment" role="group" aria-label="Emphasis mode">
        <button type="button" aria-pressed={!spotlight && Boolean(style.highlightColor)} onClick={()=>onChange({appearance:spotlight?'phrase':style.appearance??'phrase',highlightColor:style.highlightColor??'#dcfa7b'})}>Emphasize</button>
        <button type="button" aria-pressed={spotlight} onClick={()=>onChange({appearance:'wordSpotlight',highlightColor:style.highlightColor??'#dcfa7b'})}>Spotlight</button>
      </div>
      {style.highlightColor && <>
        <ColorField label="Highlight color" value={style.highlightColor} onChange={highlightColor=>onChange({highlightColor})} onReset={()=>onChange({highlightColor:'#dcfa7b'})}/>
        <ColorField label="Emphasis color" value={style.emphasisColor??style.highlightColor} onChange={emphasisColor=>onChange({emphasisColor})} onReset={()=>onChange({emphasisColor:null})}/>
        <Measurement label="Emphasis size" unit="×" value={style.emphasisScale??1} min={.5} max={3.2} onChange={emphasisScale=>onChange({emphasisScale})} onReset={()=>onChange({emphasisScale:1})}/>
        <div className="text-with-reset">
          <label className="text-control">Emphasis family<EditorSelect style={{fontFamily:emphasisFont}} value={style.emphasisFont??''} onChange={event=>onChange({emphasisFont:event.target.value as Style['font'] || null,emphasisWeight:null})}>
            <option value="">Same as caption</option>
            {fonts.map(font=><option key={font}>{font}</option>)}
            {customFonts.map(font=><option key={font.id} value={font.family}>{font.family}</option>)}
          </EditorSelect></label>
          <Reset label="Emphasis family" onClick={()=>onChange({emphasisFont:null,emphasisWeight:null})}/>
        </div>
        <div className="text-with-reset">
          <label className="text-control">Emphasis face<EditorSelect value={captionFontWeight(style,emphasisFont,true)} onChange={event=>onChange({emphasisWeight:Number(event.target.value) as keyof typeof fontFaces})}>
            {captionFontFaces(emphasisFont).map(weight=><option key={weight} value={weight}>{fontFaces[weight]}</option>)}
          </EditorSelect></label>
          <Reset label="Emphasis face" onClick={()=>onChange({emphasisWeight:null})}/>
        </div>
        <div className="text-control"><span>Emphasis styles</span><div className="text-segment" role="group" aria-label="Emphasis letter case">
          {([['inherit','Inherit caption case',CaseSensitive],['uppercase','Emphasis uppercase',CaseUpper],['lowercase','Emphasis lowercase',CaseLower],['title','Capitalize emphasis',Type]] as const).map(([value,label,Icon])=>
            <button key={value} aria-label={label} title={label} aria-pressed={(style.emphasisCase??'inherit')===value} onClick={()=>onChange({emphasisCase:value})}><Icon size={15}/></button>)}
          <button aria-label="Underline emphasis" title="Underline emphasis" aria-pressed={style.emphasisUnderline??style.underline??false}
            onClick={()=>onChange({emphasisUnderline:!(style.emphasisUnderline??style.underline)})}><Underline size={15}/></button>
        </div></div>
      </>}
    </Section>
    <Section tab="layout" title="Spacing">
      <Measurement label="Word spacing" unit="px" value={style.wordSpacing??0} min={0} max={24} onChange={wordSpacing=>onChange({wordSpacing})} onReset={()=>onChange({wordSpacing:0})}/>
      <Measurement label="Letter spacing" unit="px" value={style.letterSpacing??0} min={-8} max={20} onChange={letterSpacing=>onChange({letterSpacing})} onReset={()=>onChange({letterSpacing:0})}/>
      <Measurement label="Line spacing" unit="×" value={style.lineSpacing??1.08} min={.8} max={2} onChange={lineSpacing=>onChange({lineSpacing})} onReset={()=>onChange({lineSpacing:1.08})}/>
    </Section>
    <Section tab="effects" title="Effects">
      <label className="text-control">Drop shadow<input type="checkbox" role="switch" checked={effectEnabled('shadow')} onChange={event=>toggleEffect('shadow',event.target.checked,defaultStyle.shadow)}/></label>
      {effectEnabled('shadow') && <>
        <ColorField label="Shadow color" value={style.shadowColor??'#000000'} onChange={shadowColor=>onChange({shadowColor})} onReset={()=>onChange({shadowColor:'#000000'})}/>
        <Measurement label="Shadow opacity" unit="%" value={(style.shadowOpacity??.5)*100} min={0} max={100} onChange={value=>onChange({shadowOpacity:value/100})} onReset={()=>onChange({shadowOpacity:.5})}/>
        <Measurement label="Shadow distance" value={style.shadow} min={0} max={10} onChange={value=>setEffectValue('shadow',value)} onReset={()=>onChange({shadow:defaultStyle.shadow})}/>
        <Measurement label="Shadow angle" unit="°" value={style.shadowAngle??45} min={0} max={360} onChange={shadowAngle=>onChange({shadowAngle})} onReset={()=>onChange({shadowAngle:45})}/>
      </>}
      <label className="text-control">Glow<input type="checkbox" role="switch" checked={effectEnabled('glow')} onChange={event=>toggleEffect('glow',event.target.checked,4)}/></label>
      {effectEnabled('glow') && <>
        <ColorField label="Glow color" value={style.glowColor??'#dcfa7b'} onChange={glowColor=>onChange({glowColor})} onReset={()=>onChange({glowColor:'#dcfa7b'})}/>
        <Measurement label="Glow radius" value={style.glow??0} min={0} max={12} onChange={value=>setEffectValue('glow',value)} onReset={()=>onChange({glow:4})}/>
      </>}
      <label className="text-control">3D depth<input type="checkbox" role="switch" checked={effectEnabled('depth')} onChange={event=>toggleEffect('depth',event.target.checked,.12)}/></label>
      {effectEnabled('depth') && <>
        <ColorField label="Depth color" value={style.depthColor??'#000000'} onChange={depthColor=>onChange({depthColor})} onReset={()=>onChange({depthColor:'#000000'})}/>
        <Measurement label="Depth opacity" unit="%" value={(style.depthOpacity??.5)*100} min={0} max={100} onChange={value=>onChange({depthOpacity:value/100})} onReset={()=>onChange({depthOpacity:.5})}/>
        <Measurement label="Depth" unit="%" value={(style.depth??0)*100} min={0} max={30} onChange={value=>setEffectValue('depth',value/100)} onReset={()=>onChange({depth:.12})}/>
        <Measurement label="Depth angle" unit="°" value={style.depthAngle??210} min={0} max={360} onChange={depthAngle=>onChange({depthAngle})} onReset={()=>onChange({depthAngle:210})}/>
      </>}
      <label className="text-control">Text stroke<input type="checkbox" role="switch" checked={effectEnabled('outline')} onChange={event=>toggleEffect('outline',event.target.checked,defaultStyle.outline)}/></label>
      {effectEnabled('outline') && <>
        <ColorField label="Stroke color" value={style.outlineColor} onChange={outlineColor=>onChange({outlineColor})} onReset={()=>onChange({outlineColor:defaultStyle.outlineColor})}/>
        <Measurement label="Stroke width" value={style.outline} min={0} max={8} onChange={value=>setEffectValue('outline',value)} onReset={()=>onChange({outline:defaultStyle.outline})}/>
      </>}
      <TextBoxControls style={style} onChange={onChange}/>
    </Section>
    <TextGroup tab="layout"><button type="button" className="text-reset-all" onClick={onReset}>{scoped?'Use project style':'Reset text style'}</button></TextGroup>
  </div>;
}
