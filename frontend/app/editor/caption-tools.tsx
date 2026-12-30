'use client';

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes } from 'react';
import { captionEmphasisAt, captionFontWeight, estimateWordTimings, tokenizeCaption, writeCaptionEmphasis, type Caption, type CaptionWord, type Style } from '../../../shared/editor';
import { activeWordIndex, captionBoxMetrics, captionEffectLayers, captionPlayback, captionPlaybackWords, captionPresentation, captionRunFont, captionShadow, captionWordMotion, captionWordRevealOpacity, editorialWordMotion, emphasizedText, glassOpacity, glassWordPaint, resolveCaptionStyle, risingGradientSlots, templateDisplayCues, templateDisplayCueAt, templateWordEffect } from '../../../shared/subtitles';
import {
  buildHeroStackCanvasFont,
  computeHeroStackLayout,
  createHeroStackMeasurer,
  drawHeroStackCue,
  HeroStackSpriteCache,
  resolveHeroStackSettings,
  resolveHeroStackWeight,
  resolveHeroWordForCue,
  type HeroStackLayout,
} from '../../../shared/hero-stack';
import {useReducedMotion} from 'motion/react';
import {positionedCaptionLayers,wordPose,wordPresentation,wordTypography} from '../../../shared/subtitles';
import {untimedWordStyles} from '../../../shared/editor';
import { time } from '../api';
import { inkColor, inkPolygon, inkProgress, inkSize } from '../../../shared/caption-ink';
import './caption-overlay.css';

let scratchMeasureCtx:CanvasRenderingContext2D|null=null;
function getScratchMeasureCtx(){
  if(scratchMeasureCtx) return scratchMeasureCtx;
  if(typeof document==='undefined') return null;
  scratchMeasureCtx=document.createElement('canvas').getContext('2d');
  return scratchMeasureCtx;
}

export function withEstimatedWords(caption:Caption):Caption {
  const words=estimateWordTimings(caption);
  return words.length ? {...caption,words,untimedEmphasis:undefined,untimedWordStyles:undefined,timingSource:'estimated'} : caption;
}

export function changeCaption(caption:Caption,patch:Partial<Caption>):Caption {
  const next={...caption,...patch};
  if(patch.text!==undefined && next.subjectAccent && next.subjectAccent.word!==null){
    const before=tokenizeCaption(caption.text);
    const after:readonly string[]=tokenizeCaption(next.text);
    if(before.length!==after.length){
      const editedWord=before[next.subjectAccent.word];
      const word=after.indexOf(editedWord);
      next.subjectAccent=word>=0 && word<250 && word===after.lastIndexOf(editedWord)?{...next.subjectAccent,word}:undefined;
    }
  }
  if(patch.text!==undefined && typeof next.heroWord==='number'){
    const before=tokenizeCaption(caption.text);
    const after:readonly string[]=tokenizeCaption(next.text);
    if(before.length!==after.length){
      const editedWord=before[next.heroWord];
      const word=editedWord?after.indexOf(editedWord):-1;
      next.heroWord=word>=0 && word<250 && word===after.lastIndexOf(editedWord)?word:undefined;
    }
  }
  if(patch.text!==undefined && next.untimedWordStyles){
    const tokens=tokenizeCaption(patch.text);
    next.untimedWordStyles=next.untimedWordStyles.filter(mark=>tokens[mark.index]===mark.text);
  }
  if(patch.text!==undefined&&patch.text!==caption.text&&next.untimedEmphasis?.length) {
    const tokens=tokenizeCaption(next.text);
    const compatible=next.untimedEmphasis.filter(mark=>tokens[mark.index]===mark.text);
    next.untimedEmphasis=compatible.length?compatible:undefined;
  }
  if('words' in patch || !next.words || !caption.words) return next;
  if(patch.text!==undefined && patch.text!==caption.text) {
    const tokens=tokenizeCaption(next.text);
    if(!tokens.length) return {...next,words:undefined,timingSource:undefined};
    if(tokens.length!==caption.words.length) return withEstimatedWords(next);
    next.words=caption.words.map((word,i)=>({...word,text:tokens[i]}));
  }
  if(next.start!==caption.start || next.end!==caption.end) {
    const startDelta=next.start-caption.start,endDelta=next.end-caption.end;
    const offset=Math.abs(startDelta-endDelta)<.000001 ? startDelta : 0;
    const adjusted=next.words.map(word=>({...word,start:Math.max(next.start,word.start+offset),end:Math.min(next.end,word.end+offset)}));
    if(adjusted.some(word=>word.start>=word.end)) {
      if(next.end-next.start>=.0499) return withEstimatedWords(next);
      return {...next,words:undefined,timingSource:undefined};
    }
    next.words=adjusted;
  }
  return next;
}

export function mergeCaptionPair(left:Caption,right:Caption):Caption {
  const rightAccent=right.subjectAccent;
  const rightWord=rightAccent?.word;
  const moved=rightWord==null?rightWord:rightWord+tokenizeCaption(left.text).length;
  const subjectAccent=left.subjectAccent??(rightAccent && (moved===null || (moved!==undefined && moved<250))
    ? {...rightAccent,word:moved}:undefined);
  const leftLen=tokenizeCaption(left.text).length;
  const heroWord=left.heroWord!==undefined
    ? left.heroWord
    : typeof right.heroWord==='number' && right.heroWord+leftLen<250
      ? right.heroWord+leftLen
      : right.heroWord;
  const merged={...left,end:right.end,text:(left.text+' '+right.text).trim(),untimedEmphasis:undefined,subjectAccent,heroWord};
  const marks=[left,right].flatMap(caption=>tokenizeCaption(caption.text).map((text,index)=>captionEmphasisAt(caption,index,text)));
  const marksWithoutTiming=()=>writeCaptionEmphasis({...merged,words:undefined},marks);
  if(!left.words && !right.words) return {...merged,...marksWithoutTiming(),
    untimedWordStyles:untimedWordStyles([...estimateWordTimings(left),...estimateWordTimings(right)])};

  const words=[...(left.words ?? estimateWordTimings(left)),...(right.words ?? estimateWordTimings(right))];
  if(words.length>250) return {...merged,words:undefined,timingSource:undefined,untimedWordStyles:untimedWordStyles(words),...marksWithoutTiming()};
  return {...merged,words,timingSource:left.timingSource==='manual' && right.timingSource==='manual'?'manual':'estimated'};
}

export function TimingField({value,label,min,max,onChange}:{
  value:number;label:string;min:number;max:number;onChange:(next:number)=>void;
}){
  const formatted=Number(value.toFixed(3)).toString();
  const [draft,setDraft]=useState(formatted);
  useEffect(()=>setDraft(formatted),[formatted]);
  return <input aria-label={label} type="number" min={min} max={max} step="any" value={draft}
    onChange={event=>setDraft(event.currentTarget.value)}
    onKeyDown={event=>{
      if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur();}
      if(event.key==='Escape'){event.preventDefault();setDraft(formatted);}
    }}
    onBlur={()=>{
      const next=Number(draft);
      if(!draft || !Number.isFinite(next) || next<min || next>max){setDraft(formatted);return;}
      if(draft!==formatted) onChange(next);
    }}/>;
}

export function WordTimingEditor({caption,timecode,onSeek,onChange}:{
  caption:Caption;timecode:number;onSeek:(at:number)=>void;onChange:(patch:Partial<Caption>)=>void;
}){
  const words=caption.words;
  const picked=activeWordIndex(caption,timecode);
  const makeEstimate=()=>onChange(withEstimatedWords(caption));
  function write(index:number,edge:'start'|'end',value:number){
    if(!words || value===words[index][edge]) return;
    const copy=words.map(word=>({...word}));
    const word=copy[index];
    const adjacent=copy[index+(edge==='start'?-1:1)];
    const sharedEdge=edge==='start'?'end':'start';
    if(adjacent?.[sharedEdge]===word[edge]) adjacent[sharedEdge]=value;
    word[edge]=value;
    const ordered=copy.every((word,i)=>word.start>=(copy[i-1]?.end??caption.start) && word.end<=caption.end && word.start<word.end);
    if(ordered) onChange({words:copy,timingSource:'manual',timingReview:false});
  }
  function limits(index:number,edge:'start'|'end',word:CaptionWord){
    const previous=words?.[index-1], next=words?.[index+1];
    const margin=.001;
    return edge==='start' ? {
      min:previous ? (previous.end===word.start ? previous.start+margin : previous.end) : caption.start,
      max:word.end-margin,
    } : {
      min:word.start+margin,
      max:next ? (next.start===word.end ? next.end-margin : next.start) : caption.end,
    };
  }
  return <details className="caption-tools">
    <summary>Word timing{words?' · '+words.length:''}</summary>
    <div className="caption-tools-fields">
      {!words ? <button disabled={!caption.text.trim()} onClick={makeEstimate}>Estimate word timing</button> : <>
        <p className="hint">{caption.timingSource==='manual'?'Manually adjusted':caption.timingSource==='aligned'?'Aligned to audio':'Estimated'} · seconds from video start</p>
        <div className="caption-word-list">
          {words.map((word,index)=><div className={'caption-word-row'+(picked===index?' is-current':'')} key={index}>
            <button title={word.text+' · '+time(word.start)} onClick={()=>onSeek(word.start)}>{word.text}</button>
            <label>Start<TimingField value={word.start} label={'Start of '+word.text+' '+(index+1)}
              {...limits(index,'start',word)} onChange={value=>write(index,'start',value)}/></label>
            <label>End<TimingField value={word.end} label={'End of '+word.text+' '+(index+1)}
              {...limits(index,'end',word)} onChange={value=>write(index,'end',value)}/></label>
          </div>)}
        </div>
        <button onClick={makeEstimate}>Re-estimate timing</button>
        <button onClick={()=>onChange({words:undefined,timingSource:undefined,untimedWordStyles:untimedWordStyles(words),...writeCaptionEmphasis({...caption,words:undefined},
          words.map(word=>word.emphasis??'none'))})}>Clear word timings</button>
      </>}
    </div>
  </details>;
}

type OverlayProps={
  caption:Caption;displayCaption?:Caption;allCaptions?:readonly Caption[];heroWordIndex?:number|null;style:Style;timecode:number;width:number;height:number;editing?:boolean;paused?:boolean;liveMotion?:boolean;
  onWordClick?:(payload:{captionId:string;wordIndex:number;text:string;rect:DOMRect})=>void;
  onRemoveEmoji?:(captionId:string,wordIndex:number)=>void;
}&Omit<HTMLAttributes<HTMLDivElement>,'style'>;

export function CaptionOverlay(props:OverlayProps){
  const {caption,displayCaption,style,timecode,editing}=props;
  const resolvedStyle=useMemo(()=>resolveCaptionStyle(style,displayCaption??caption),[style,displayCaption,caption]);
  const groups=useMemo(()=>templateDisplayCues(style,caption),[style,caption]);
  const shown=editing?caption:displayCaption??templateDisplayCueAt(groups,timecode);
  const layers=useMemo(()=>positionedCaptionLayers(shown),[shown]);
  if(resolvedStyle.appearance==='heroStack'){
    const capped=resolvedStyle.heroStack?.design?.tiers?.bottomWords;
    return <HeroStackCanvasLayer {...props} displayCaption={capped?templateDisplayCueAt(groups,timecode):editing?caption:displayCaption??caption}
      resolvedStyle={resolvedStyle}/>;
  }
  return <>{layers.map((layer,index)=><CaptionLayer {...props} key={index} displayCaption={layer}>{index===0?props.children:null}</CaptionLayer>)}</>;
}

function HeroStackCanvasLayer({
  caption,displayCaption:shown=caption,allCaptions,heroWordIndex,resolvedStyle,timecode,width,height,editing=false,paused: _paused,liveMotion: _liveMotion,onWordClick,onRemoveEmoji: _onRemoveEmoji,className,children,...attributes
}:OverlayProps & {resolvedStyle:Style}){
  void _paused;
  void _liveMotion;
  void _onRemoveEmoji;
  const reduced=useReducedMotion();
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const spriteCacheRef=useRef<HeroStackSpriteCache|null>(null);
  const [fontRevision,setFontRevision]=useState(0);
  const settings=useMemo(()=>resolveHeroStackSettings(resolvedStyle.heroStack),[resolvedStyle.heroStack]);

  useEffect(()=>{
    spriteCacheRef.current=new HeroStackSpriteCache(80,16_000_000);
    return ()=>{
      spriteCacheRef.current?.clear();
      spriteCacheRef.current=null;
    };
  },[]);

  useEffect(()=>{
    if(typeof document==='undefined' || !('fonts' in document)) return;
    let active=true;
    const heroW=resolveHeroStackWeight(settings.heroFont,settings.heroWeight,Boolean(settings.design));
    const smallW=resolveHeroStackWeight(settings.smallFont,settings.smallWeight,Boolean(settings.design));
    const loads=[
      document.fonts.load(buildHeroStackCanvasFont(settings.heroFont,heroW,48,settings.design?.hero.italic)),
      document.fonts.load(buildHeroStackCanvasFont(settings.smallFont,smallW,24,settings.design?.small.italic)),
      document.fonts.load('700 48px "Noto Sans Devanagari"'),
      document.fonts.load('400 24px "Noto Sans Devanagari"'),
    ];
    void Promise.allSettled(loads).then(()=>{
      if(!active) return;
      spriteCacheRef.current?.clear();
      setFontRevision(v=>v+1);
    });
    const onDone=()=>{
      if(!active) return;
      spriteCacheRef.current?.clear();
      setFontRevision(v=>v+1);
    };
    document.fonts.addEventListener?.('loadingdone',onDone);
    return ()=>{
      active=false;
      document.fonts.removeEventListener?.('loadingdone',onDone);
    };
  },[settings.heroFont,settings.heroWeight,settings.smallFont,settings.smallWeight,settings.design?.hero.italic,settings.design?.small.italic]);

  const resolvedHero=useMemo(()=>{
    if(heroWordIndex!==undefined) return heroWordIndex;
    return resolveHeroWordForCue(shown,settings,allCaptions);
  },[heroWordIndex,shown,settings,allCaptions]);

  const layout=useMemo<HeroStackLayout|null>(()=>{
    if(!width || !height) return null;
    // Measure with a shared scratch Canvas2D context using the exact same font stack as drawHeroStackCue & export worker.
    void fontRevision;
    const sctx=getScratchMeasureCtx();
    const measurer=sctx?createHeroStackMeasurer(sctx):undefined;
    const heroOrdinal=allCaptions?.findIndex(cue=>cue.id===caption.id);
    return computeHeroStackLayout({...shown,heroOrdinal},resolvedStyle,width,height,resolvedHero,measurer);
  },[shown,resolvedStyle,width,height,resolvedHero,fontRevision,allCaptions,caption.id]);

  useEffect(()=>{
    const canvas=canvasRef.current;
    if(!canvas || !layout || !width || !height) return;
    const dpr=Math.min(typeof window!=='undefined'?(window.devicePixelRatio || 1):1,2);
    const backingW=Math.max(1,Math.round(width*dpr));
    const backingH=Math.max(1,Math.round(height*dpr));
    if(canvas.width!==backingW) canvas.width=backingW;
    if(canvas.height!==backingH) canvas.height=backingH;
    const ctx=canvas.getContext('2d');
    if(!ctx) return;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    drawHeroStackCue(ctx,layout,shown,resolvedStyle,timecode,{
      revealAll:editing,
      reduced:Boolean(reduced),
      spriteCache:spriteCacheRef.current ?? undefined,
      pixelScale:dpr,
    });
  },[layout,shown,resolvedStyle,timecode,width,height,editing,reduced,fontRevision]);

  if(!layout || !width || !height) return null;
  const groupFirst=shown.words?.[0];
  const offset=shown!==caption && groupFirst && settings.design?.tiers?.bottomWords
    ? Math.max(0,(caption.words??estimateWordTimings(caption)).findIndex(word=>word.start===groupFirst.start && word.text===groupFirst.text))
    : 0;
  const {bounds}=layout;
  const boxW=Math.max(24,bounds.width);
  const boxH=Math.max(24,bounds.height);
  const boxLeft=bounds.width>0?bounds.left:width*resolvedStyle.x-boxW/2;
  const boxTop=bounds.height>0?bounds.top:height*resolvedStyle.y-boxH/2;

  return <div title={settings.design?.tiers?"Drag to position. Click a word to split after it.":"Drag to position. Click a word to pick the hero."} {...attributes}
    className={['video-caption','caption-overlay-layout','hero-stack-overlay',className].filter(Boolean).join(' ')}
    data-hero-stack="1"
    data-hero-index={layout.heroIndex===null?'none':String(layout.heroIndex)}
    style={{left:boxLeft,top:boxTop,width:boxW,height:boxH,transform:'none'}}>
    <canvas ref={canvasRef} className="hero-stack-canvas" data-hero-stack-canvas="1" aria-hidden="true"
      style={{left:-boxLeft,top:-boxTop,width,height}}/>
    {onWordClick && layout.words.map(word=>{
      const shownWord=editing || timecode>=word.start;
      if(!shownWord) return null;
      return <span key={word.wordIndex}
        className={'caption-preview-word hero-stack-word-hit'+(word.isHero?' is-current':'')+' is-interactive'}
        data-word-index={offset+word.wordIndex}
        data-word-text={word.rawText}
        data-tier-split={settings.design?.tiers?word.wordIndex+1:undefined}
        data-hero={word.isHero?'1':undefined}
        title={settings.design?.tiers?`Split after "${word.rawText}"`:word.isHero?`Hero word "${word.rawText}" · click to clear hero`:`Click to set "${word.rawText}" as hero word`}
        style={{
          left:word.x-boxLeft,
          top:word.y-word.height/2-boxTop,
          width:Math.max(8,word.width),
          height:Math.max(12,word.height),
        }}/>;
    })}
    {children}
  </div>;
}

function CaptionLayer({caption,displayCaption:shown=caption,allCaptions: _allCaptions,heroWordIndex: _heroWordIndex,style,timecode,width,height,editing=false,paused=false,liveMotion=false,onWordClick,onRemoveEmoji,className,children,...attributes}:OverlayProps){
  void _allCaptions;
  void _heroWordIndex;
  const reduced=useReducedMotion();
  const data=useMemo(()=>width&&height ? captionPresentation(style,shown,width,height) : undefined,[style,shown,width,height]);
  const words=useMemo(()=>data?captionPlaybackWords(shown,data.style):[],[shown,data]);
  const storedWords=useMemo(()=>caption.words??estimateWordTimings(caption),[caption]);
  if(!data) return null;
  const s=data.style;
  const rising=s.appearance==='editorialRise'?s.risingWords:undefined;
  const glass=s.appearance==='liquidGlass'?s.glass:undefined;
  const glassFill=(factor:number)=>(glass?.color??'#ffffff')+Math.round(Math.min(1,(glass?.opacity??0)*factor)*255).toString(16).padStart(2,'0');
  const gradient=risingGradientSlots(s,data.lines,data.fontSize,data.lineHeight);
  const playback=captionPlayback(shown,editing?{...s,appearance:'phrase',transitionIn:'none',transitionHold:'none',transitionOut:'none',templateId:null}:s,data.lines,words,timecode,height,Boolean(reduced)||liveMotion);
  const opacity=s.opacity*(glass?(editing || paused?1:glassOpacity(shown,glass,timecode)):playback.opacity);
  const pillWord=s.appearance==='wordPill';
  const lineBox=s.backgroundOpacity>0 && !pillWord && !glass;
  const boxMetrics=captionBoxMetrics(s,data.fontSize);
  const shadow=captionShadow(s,height);
  const layers=captionEffectLayers(s,height);
  if(s.shadow && !lineBox) layers.push({...shadow,radius:0});
  const textShadow=layers.reverse().map(layer=>`${layer.x}px ${layer.y}px ${layer.radius}px ${layer.color}${Math.round(layer.opacity*255).toString(16).padStart(2,'0')}`).join(', ');
  const current=s.highlightColor || pillWord || words[playback.current]?.style?.highlightColor?playback.current:-1;
  const spotlightWord=playback.current<0?playback.revealed:playback.current;
  const visible=playback.revealed>=0 && playback.lines.length>0;
  const ink=s.decoration==='inkLoop' && !editing && visible?inkSize(data.fontSize,data.maxWidth):undefined;
  return <div title="Drag to position caption" {...attributes}
    className={['video-caption','caption-overlay-layout',liveMotion&&s.templateId?'live-motion-caption':'',className].filter(Boolean).join(' ')}
    style={{
      left:data.x+playback.offsetX,top:data.y+playback.offset,transform:'translate('+(s.alignment==='left'?'0':s.alignment==='right'?'-100%':'-50%')+',-50%)'+(playback.scale!==1?` scale(${playback.scale})`:'')+
        (liveMotion&&s.templateId?' translate(var(--live-offset-x,0px),var(--live-offset-y,0px)) scale(var(--live-scale,1))':''),
      '--live-base-opacity':s.opacity*playback.opacity,
      fontFamily:s.font+', Noto Sans Devanagari, sans-serif',fontSize:data.fontSize,color:s.color,opacity:liveMotion&&s.templateId?'calc(var(--live-base-opacity) * var(--live-opacity,1))':opacity,
      fontWeight:rising&&s.bold&&!s.fontWeight?700:captionFontWeight(s),fontStyle:s.italic?'italic':'normal',textAlign:s.alignment,
      lineHeight:data.lineHeight+'px',letterSpacing:data.letterSpacing,wordSpacing:data.wordSpacing,
      filter:!editing && playback.blur>.05?`blur(${playback.blur.toFixed(2)}px)`:undefined,
      backgroundColor:glass&&!glass.sheen?glassFill(1):visible&&lineBox?s.background+Math.round(s.backgroundOpacity*255).toString(16).padStart(2,'0'):undefined,
      backgroundImage:glass?.sheen?`linear-gradient(${glassFill(1.45)},${glassFill(.8)})`:undefined,
      backdropFilter:glass?`blur(${glass.blur}px) saturate(1.4)`:undefined,
      borderRadius:glass?`${glass.radius}em`:lineBox?`${boxMetrics.radius}px`:undefined,
      boxShadow:glass?`inset 0 0 0 1px rgba(255,255,255,${glass.edge})${glass.shadow?', 0 8px 28px rgba(0,0,0,.22), inset 0 1px rgba(255,255,255,.22)':''}`:undefined,
      padding:glass?`${glass.paddingY}em ${glass.paddingX}em`:lineBox?`${boxMetrics.padY}px ${boxMetrics.padX}px`:undefined,WebkitTextStroke:(lineBox?0:data.stroke*2)+'px '+s.outlineColor,
      textShadow:textShadow || undefined,
      '--subtitle-highlight':s.highlightColor??undefined,
      '--subtitle-pill':pillWord?s.background+Math.round((s.backgroundOpacity||.94)*255).toString(16).padStart(2,'0'):undefined,
      '--subtitle-pill-px':pillWord && s.boxPaddingX!==undefined?`${s.boxPaddingX}em`:undefined,
      '--subtitle-pill-py':pillWord && s.boxPaddingY!==undefined?`${s.boxPaddingY}em`:undefined,
      '--subtitle-pill-radius':pillWord && s.boxRadius!==undefined?`${s.boxRadius}em`:undefined,
    } as CSSProperties}>
    {(playback.lines.length?playback.lines:[[]]).map((line,index)=><span className="caption-copy-line" key={index} style={rising || glass?{whiteSpace:'nowrap'}:undefined}>
      {line.length?line.map(({text,index:word},i)=>{
        const emphasis=word===current;
        const wordOverride=shown.words?.[word]?.style;
        const typography=wordTypography(s,shown.words?.[word]);
        const effect=templateWordEffect(s,shown,word,emphasis);
        const useEmphasisStyle=emphasis || Boolean(effect);
        const font=captionRunFont(text,typography,useEmphasisStyle);
        const entry=s.appearance==='editorialRise' && !editing && !reduced
          ? editorialWordMotion(words[word],timecode,s.transitionDuration,rising)
          : !editing && !reduced ? captionWordMotion(s,words[word],timecode,Boolean(effect)) : undefined;
        const slot=gradient.get(word);
        const paint=glass&&!editing?glassWordPaint(s,glass,words[word],timecode):undefined;
        const wordColor=(emphasis
          ?(wordOverride?.highlightColor??wordOverride?.color??paint?.color??effect?.color??s.highlightColor)
          :(wordOverride?.color??paint?.color??effect?.color)) ?? undefined;
        const wordBg=wordOverride?.background ?? (effect?.chip==='fill' && !(emphasis && pillWord) ? effect.border : undefined);
        const wordEmoji=wordOverride?.emoji;
        const sourceWord=shown.words?.[word];
        const sourceIndex=sourceWord?storedWords.findIndex(item=>item.start===sourceWord.start && item.text===sourceWord.text):word;
        const stacked=s.displayLayout?.startsWith('stack');
        const nextRow=stacked?words[playback.lines[index+1]?.[0]?.index]?.start:undefined;
        const motion=editing?{opacity:1,scale:1,x:0,y:0,blur:0}:wordPresentation(words[word],timecode,nextRow);
        const blurPx=(entry?.blur??0)+(motion.blur??0);
        const filter=[blurPx>.05?`blur(${blurPx.toFixed(2)}px)`:'',rising?.shadow?'drop-shadow(0 1px 8px rgba(0,0,0,.55))':''].filter(Boolean).join(' ');
        const pose=wordPose(s.arc??0,wordOverride?.tilt??0,i,line.length,data.fontSize);
        const transform=[entry && (entry.offset || entry.scale!==1) && `translateY(${entry.offset}em) scale(${entry.scale})`,pose.offset && `translateY(${pose.offset}px)`,
          (motion.x || motion.y) && `translate(${motion.x*data.fontSize}px,${motion.y*data.fontSize}px)`,
          pose.angle && `rotate(${pose.angle}deg)`,motion.scale!==1 && `scaleY(${motion.scale})`].filter(Boolean).join(' ');
        const underline=wordOverride?.underline ?? (effect?.underline || (useEmphasisStyle?s.emphasisUnderline??s.underline:s.underline));
        const baseOpacity=s.appearance==='colorSweep' && entry ? entry.opacity
          : (paint?.opacity??(rising?.spotlight && !editing && word!==spotlightWord ? .58 : (emphasis || Boolean(effect)?1:s.inactiveWordOpacity??1))*(entry?.opacity ?? (editing?1:captionWordRevealOpacity(s,words[word],timecode,emphasis))));
        return <Fragment key={i}>
        {i>0?' ':''}<span className={'caption-preview-word'+(word===current?' is-current'+(pillWord?' is-pill':''):'')+(onWordClick?' is-interactive':'')}
          data-word-index={sourceIndex>=0?sourceIndex:undefined}
          data-word-text={text}
          data-timing-cue={process.env.NODE_ENV==='development'&&process.env.NEXT_PUBLIC_SYNC_DEBUG==='1'?caption.id:undefined}
          data-timing-word={process.env.NODE_ENV==='development'&&process.env.NEXT_PUBLIC_SYNC_DEBUG==='1'?word:undefined}
          data-timing-start={process.env.NODE_ENV==='development'&&process.env.NEXT_PUBLIC_SYNC_DEBUG==='1'?words[word]?.start:undefined}
          style={{color:wordColor,fontFamily:font,fontStyle:typography.italic?'italic':'normal',fontWeight:rising&&s.bold&&!shown.words?.[word]?.style?.fontWeight?700:captionFontWeight(typography,font,useEmphasisStyle),fontSize:data.fontSize*(wordOverride?.scale??1)*Math.max(emphasis?s.emphasisScale??1:1,effect?.scale??1),
            backgroundColor:wordBg,
            padding:wordOverride?.background?'.04em .18em':undefined,
            outline:effect?.chip==='outline'?'1px solid '+effect.border:undefined,borderRadius:wordOverride?.background?'.2em':effect?.chip?'.15em':undefined,
            textDecoration:underline?'underline':undefined,
            display:transform || rising || wordEmoji || wordOverride?.background?'inline-block':undefined,
            position:wordEmoji?'relative':undefined,
            transform:transform || undefined,
            filter:filter || undefined,
            opacity:baseOpacity*motion.opacity,
            visibility:word>playback.revealed?'hidden':undefined}}>
            {wordEmoji && <span className="caption-word-emoji" aria-hidden={false} style={{fontSize:Math.max(16,data.fontSize*.95)}}>
              <span>{wordEmoji}</span>
              {onRemoveEmoji && <button type="button" className="caption-emoji-remove" aria-label={`Remove emoji from ${text}`}
                onPointerDown={event=>event.stopPropagation()}
                onClick={event=>{event.stopPropagation();if(sourceIndex>=0) onRemoveEmoji(caption.id,sourceIndex);}}>×</button>}
            </span>}
            {slot && rising?<span style={{color:'transparent',backgroundImage:`linear-gradient(${rising.angle}deg,${s.color},${rising.color2})`,
              backgroundSize:`${slot.width}px ${slot.height}px`,backgroundPosition:`-${slot.x}px -${slot.y}px`,
              backgroundRepeat:'no-repeat',backgroundClip:'text',display:'inline-block'}}>{text}</span>:useEmphasisStyle?emphasizedText(text,s):text}
          </span>
      </Fragment>;}):'\u00a0'}
    </span>)}
    {ink && <svg aria-hidden="true" width={ink.width} height={ink.height} className="caption-ink"
      data-align={s.alignment} style={{top:`calc(100% + ${data.fontSize*.08}px)`}}>
      <polygon fill={inkColor} points={inkPolygon(inkProgress(caption.start,caption.end,timecode),ink.width,ink.height)
        .map(point=>point.map(value=>value.toFixed(3)).join(',')).join(' ')}/>
    </svg>}
    {children}
  </div>;
}
