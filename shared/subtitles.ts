import { captionEmphasisAt, captionFontWeight, tokenizeCaption, estimateWordTimings, templates, type Caption, type CaptionWord, type Editor, type Style } from './editor.ts';
import { getTemplate } from './templates/index.ts';
import { inkColor, inkPolygon, inkProgress, inkSize } from './caption-ink.ts';
import type {ExportResolution} from './export-policy.ts';
import {captionFontAdvances} from './caption-font-advances.ts';

export function resolveCaptionStyle(style:Style,caption:Caption):Style {
  const merged={...style,...caption.style};
  if(caption.style?.templateId!==undefined && caption.style.templateId!==style.templateId)
    merged.motionOverrides=caption.style.motionOverrides;
  else if(caption.style?.motionOverrides)
    merged.motionOverrides=[...new Set([...(style.motionOverrides??[]),...caption.style.motionOverrides])];
  return merged;
}

function fallbackPlaybackWords(cue:Caption,nextStart:number,step:number):CaptionWord[]{
  if(cue.words?.length) return cue.words;
  const tokens=tokenizeCaption(cue.text);
  const durations=tokens.map(word=>step*(/[.!?]["')”’]*$/u.test(word)?2:/,["')”’]*$/u.test(word)?1.5:1));
  const scale=Math.min(1,(Math.min(cue.end,nextStart)-cue.start)/durations.reduce((a,b)=>a+b,0));
  let start=cue.start;
  return tokens.map((text,index)=>{
    const end=start+durations[index]*scale;
    const word={text,start,end};
    start=end;
    return word;
  });
}

/** Pair consecutive source cues for display while retaining their stored text and timestamps. */
export function captionRenderBlocks(style:Style,captions:Caption[],duration=Infinity){
  const blocks:Caption[]=[];
  for(let i=0;i<captions.length;){
    const cue=captions[i];
    const resolved=resolveCaptionStyle(style,cue);
    const customLayout=Boolean(resolved.displayLayout && resolved.displayLayout!=='template');
    const glass=!customLayout && resolved.appearance==='liquidGlass'?resolved.glass:undefined;
    if(glass && cue.text.trim()){
      const nextStart=captions[i+1]?.start??Infinity;
      const words=fallbackPlaybackWords(cue,nextStart,.3);
      const groupSize=Math.ceil(words.length/Math.ceil(words.length/6)) || 1;
      for(let offset=0;offset<words.length;offset+=groupSize){
        const group=words.slice(offset,offset+groupSize);
        const start=offset===0?cue.start:group[0].start;
        const end=Math.min(group.at(-1)!.end+glass.hold+glass.fade,words[offset+groupSize]?.start??nextStart,duration);
        const text=words.length<=6?cue.text.trim().replace(/\s+/g,' '):group.map(word=>word.text).join(' ');
        if(end>start) blocks.push({...cue,start,end,text,words:group});
      }
      i++;
      continue;
    }
    const settings=!customLayout && resolved.appearance==='editorialRise'?resolved.risingWords:undefined;
    if(!settings || !cue.text.trim()){
      blocks.push(cue);
      i++;
      continue;
    }
    const next=captions[i+1];
    const nextStyle=next && resolveCaptionStyle(style,next);
    const pair=settings.lines===2 && next?.text.trim() && nextStyle?.appearance==='editorialRise' &&
      nextStyle.risingWords?.lines===2 && (!nextStyle.displayLayout || nextStyle.displayLayout==='template');
    const rows=pair?[cue,next]:[cue];
    i+=rows.length;
    const words=rows.flatMap((row,index)=>fallbackPlaybackWords(row,rows[index+1]?.start??Infinity,.28));
    const last=words.at(-1);
    const fadeEnd=(last?.end??cue.end)+settings.hold+.16;
    const nextStart=captions[i]?.start??Infinity;
    const gapStart=nextStart-.22;
    const earliestFadeEnd=(last?.start??cue.start)+settings.duration+.16;
    const end=Math.min(fadeEnd,gapStart>=earliestFadeEnd?gapStart:nextStart,duration);
    if(end>cue.start) blocks.push({...cue,end,text:rows.map(row=>row.text.trim().replace(/\s+/g,' ')).join('\n'),words});
  }
  return blocks;
}

/** Derive display-only groups from persisted words. Each word retains its original interval. */
export function templateDisplayCues(style:Style,caption:Caption):Caption[] {
  const resolved=resolveCaptionStyle(style,caption);
  const tiers=resolved.appearance==='heroStack'?resolved.heroStack?.design?.tiers:undefined;
  if(tiers?.bottomWords){
    const words=caption.words??estimateWordTimings(caption);
    const limit=tiers.topWords+tiers.bottomWords;
    if(words.length<=limit) return [caption];
    const groups:Caption[]=[];
    for(let offset=0;offset<words.length;offset+=limit){
      const group=words.slice(offset,offset+limit);
      const start=offset===0?caption.start:group[0].start;
      const end=words[offset+limit]?.start??caption.end;
      if(end>start) groups.push({...caption,start,end,text:group.map(word=>word.text).join(' '),words:group});
    }
    return groups.length?groups:[caption];
  }
  const layout=resolved.displayLayout;
  if(layout && layout!=='template'){
    if(layout==='full') return [caption];
    const words=caption.words??estimateWordTimings(caption);
    const rows=layout==='single'?1:Number(layout.slice(-1));
    const perRow=resolved.wordsPerRow??3;
    const isolateSpotlight=layout!=='stack1';
    const groups:Caption[]=[];
    for(let index=0;index<words.length;){
      const offset=index;
      const isolated=isolateSpotlight && words[index].style?.spotlight;
      const limit=isolated || layout==='single'?1:rows*perRow;
      index++;
      while(index<words.length && index-offset<limit && !(isolateSpotlight && words[index].style?.spotlight)) index++;
      const group=words.slice(offset,index);
      const lines=[];
      for(let row=0;row<group.length;row+=perRow) lines.push(group.slice(row,row+perRow).map(word=>word.text).join(' '));
      const start=offset===0?caption.start:group[0].start;
      const end=words[index]?.start??caption.end;
      if(end>start) groups.push({...caption,start,end,words:group,text:lines.join('\n')});
    }
    return groups.length?groups:[caption];
  }
  if(resolved.appearance==='editorialRise' && resolved.risingWords) return [caption];
  if(resolved.appearance==='heroStack' && resolved.heroStack) return [caption];
  const spec=getTemplate(resolved.templateId);
  const editorial=resolved.appearance==='editorialRise';
  const words=caption.words ?? (editorial?estimateWordTimings(caption):undefined);
  if((!spec && !editorial) || caption.translated || !words?.length) return [caption];
  const mode=caption.groupingMode ?? spec?.phraseMode ?? 'phrase';
  const limit=mode==='full'?words.length:mode==='single'?1:spec?.maxWordsPerGroup ?? 6;
  const stack=mode==='two-line'||mode==='stacked'||(mode!=='single'&&mode!=='full'&&['balanced','short-lines'].includes(spec?.lineBreakRule ?? ''));
  const groups:Caption[]=[];
  for(let offset=0;offset<words.length;offset+=limit){
    const group=words.slice(offset,offset+limit);
    const split=stack?Math.ceil(group.length/2):group.length;
    const text=[group.slice(0,split),group.slice(split)].filter(line=>line.length).map(line=>line.map(word=>word.text).join(' ')).join('\n');
    const start=offset===0?caption.start:group[0].start;
    const end=words[offset+limit]?.start ?? caption.end;
    if(end>start) groups.push({...caption,start,end,text,words:group});
  }
  return groups.length?groups:[caption];
}

export function templateDisplayCueAt(groups:Caption[],time:number) {
  return groups.find(cue=>cue.start<=time&&time<cue.end) ?? groups[0];
}

/** Position individual words in the same video coordinate system as the caption. */
export function positionedCaptionLayers(cue:Caption):Caption[] {
  if(!cue.words && cue.untimedWordStyles?.length) cue={...cue,words:estimateWordTimings(cue)};
  if(!cue.words?.some(word=>word.style?.position)) return [cue];
  const inline=cue.words.filter(word=>!word.style?.position);
  const layers:Caption[]=[];
  if(inline.length){
    let index=0;
    const text=cue.text.replace(/\S+/gu,token=>cue.words![index++]?.style?.position?'':token)
      .split('\n').map(line=>line.trim().replace(/[^\S\n]+/gu,' ')).filter(Boolean).join('\n');
    layers.push({...cue,text,words:inline});
  }
  for(const word of cue.words){
    if(!word.style?.position) continue;
    layers.push({...cue,text:word.text,words:[word],style:{...cue.style,...word.style.position,
      motionOverrides:[...new Set([...(cue.style?.motionOverrides??[]),'x' as const,'y' as const])]}});
  }
  return layers;
}

export function templateWordEffect(style:Style,caption:Caption,index:number,active:boolean) {
  const spec=getTemplate(style.templateId);
  const text=caption.words?.[index]?.text ?? tokenizeCaption(caption.text)[index] ?? '';
  const marker=captionEmphasisAt(caption,index,text);
  if(!marker||marker==='none') return;
  const fallbackColor=style.emphasisColor ?? style.color;
  const fallbackScale=marker==='strong'?Math.max(1.16,style.emphasisScale??1.16):(style.emphasisScale??1.07);
  const effect=spec?.emphasis[marker]??{color:fallbackColor,scale:fallbackScale,
    underline:style.emphasisUnderline ?? (marker==='strong'),chip:undefined,border:undefined};
  return {...effect,marker,color:active?(style.emphasisColor??style.highlightColor??effect.color):effect.color};
}

export function captionBoxMetrics(style:Style,fontSize:number){
  return {
    padX:(style.boxPaddingX??.32)*fontSize,
    padY:(style.boxPaddingY??.16)*fontSize,
    radius:(style.boxRadius??.24)*fontSize,
  };
}

type GlyphRun={text:string;index:number};
const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
function widthInEm(grapheme:string,font:Style['font']) {
  if(font==='DejaVu Sans Mono' && /^[\x20-\x7e]$/.test(grapheme)) return .62;
  if(/^[ilI.,'!:|]$/.test(grapheme)) return .34;
  if(/^[mwMW@%]$/.test(grapheme)) return .92;
  if(/^[A-Za-z0-9]$/.test(grapheme)) return .67;
  return 1.02;
}

export function risingGradientSlots(style:Style,lines:GlyphRun[][],fontSize:number,lineHeight:number){
  const settings=style.risingWords;
  const slots=new Map<number,{x:number;y:number;width:number;height:number;color:string}>();
  if(style.appearance!=='editorialRise' || settings?.fill!=='gradient') return slots;
  const space=.25*fontSize;
  const widths=lines.map(line=>line.map(run=>Array.from(segmenter.segment(run.text),({segment})=>
    Math.max(.05,widthInEm(segment,style.font)+settings.tracking)*fontSize).reduce((a,b)=>a+b,0)));
  const rowWidths=widths.map(row=>row.reduce((a,b)=>a+b,0)+space*Math.max(0,row.length-1));
  const width=Math.max(fontSize,...rowWidths);
  const height=lines.length*lineHeight;
  const radians=settings.angle*Math.PI/180;
  const dx=Number(Math.sin(radians).toFixed(10)),dy=Number((-Math.cos(radians)).toFixed(10));
  const span=Math.abs(dx)*width+Math.abs(dy)*height;
  const stops=[style.color,settings.color2].map(color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)));
  lines.forEach((line,row)=>{
    let x=(width-rowWidths[row])/2;
    line.forEach((run,column)=>{
      const y=row*lineHeight;
      const advance=widths[row][column];
      const mix=Math.max(0,Math.min(1,.5+((x+advance/2-width/2)*dx+(y+lineHeight/2-height/2)*dy)/span));
      const color='#'+stops[0].map((component,i)=>Math.round(component+(stops[1][i]-component)*mix).toString(16).padStart(2,'0')).join('');
      slots.set(run.index,{x,y,width,height,color});
      x+=advance+space;
    });
  });
  return slots;
}
export function emphasizedText(text:string,style:Style){
  if(style.emphasisCase==='uppercase') return text.toUpperCase();
  if(style.emphasisCase==='lowercase') return text.toLowerCase();
  if(style.emphasisCase==='title') return text.replace(/\p{L}/u,letter=>letter.toUpperCase());
  return text;
}

export function captionShadow(style:Style,height:number){
  const offset=style.shadow*height/720*Math.SQRT2;
  const angle=(style.shadowAngle??45)*Math.PI/180;
  return {x:offset*Math.cos(angle),y:offset*Math.sin(angle),color:style.shadowColor??'#000000',opacity:style.shadowOpacity??.5};
}

export function captionEffectLayers(style:Style,height:number){
  const radius=(style.glow??0)*height/720;
  const depth=(style.depth??0)*height*style.size/100;
  const angle=(style.depthAngle??210)*Math.PI/180;
  const steps=Math.min(7,Math.ceil(depth/Math.max(1,height/720*1.5)));
  const layers=Array.from({length:steps},(_,index)=>{
    const distance=depth*(steps-index)/steps;
    return {x:distance*Math.cos(angle),y:distance*Math.sin(angle),radius:0,
      color:style.depthColor??'#000000',opacity:style.depthOpacity??.5};
  });
  if(radius>0) layers.unshift({x:0,y:0,radius,color:style.glowColor??'#dcfa7b',opacity:.75});
  return layers;
}

export function captionPresentation(editorStyle:Style, caption:Caption, width:number, height:number) {
  const stored=resolveCaptionStyle(editorStyle,caption);
  const spec=getTemplate(stored.templateId);
  const style={...stored,...spec?.style};
  if(spec){
    const tag=caption.tag&&caption.tag!=='none'?spec.tags[caption.tag]:undefined;
    const mode=caption.groupingMode ?? spec.phraseMode;
    Object.assign(style,{
      font:spec.fontStack[0],fontWeight:spec.fontWeight,bold:spec.fontWeight>=700,textCase:spec.textCase,
      color:tag?.color??spec.colors.base,highlightColor:spec.colors.active,
      outlineColor:spec.colors.stroke,shadowColor:spec.colors.shadow,
      background:spec.box.color,backgroundOpacity:spec.box.kind==='plate'?spec.box.opacity:0,
      x:spec.position.x,y:spec.position.y,alignment:spec.position.alignment,
      transitionIn:'none',transitionOut:'none',transitionHold:'none',
    } satisfies Partial<Style>);
    style.size=Math.max(2,Math.min(14,100*width*spec.widthRatio/height*(tag?.scale??1)));
    if(style.appearance==='wordZoom'||style.appearance==='wordPop'||style.appearance==='wordSpotlight') style.appearance='word';
    if(isMotion(style)) style.appearance='phrase';
    if(tag?.underline) style.underline=true;
    if(caption.groupingMode&&mode!=='single'&&singleWord(style)) style.appearance='phrase';
    if(!caption.words?.length&&singleWord(style)) style.appearance='phrase';
    Object.assign(style,Object.fromEntries((stored.motionOverrides??[]).map(key=>[key,stored[key]])));
  }
  const layoutOverride=stored.displayLayout;
  const kineticAppearance=style.appearance==='colorSweep' || style.appearance==='smoothRise' || style.appearance==='springPop' || style.appearance==='heroEmphasis' || style.appearance==='heroStack';
  if(layoutOverride && layoutOverride!=='template' && !(stored.glass && stored.appearance==='liquidGlass') && !kineticAppearance){
    style.appearance=layoutOverride==='full' || layoutOverride==='single'?'phrase':'reveal';
    style.glass=null;
    style.risingWords=null;
    style.heroStack=null;
  }
  if(caption.translated && !style.risingWords && (!layoutOverride || layoutOverride==='template')){
    if(wordReveal(style) || singleWord(style) || wordPill(style)) style.appearance='phrase';
    style.highlightColor=undefined;
    style.inactiveWordOpacity=1;
  }
  const fontSize=captionFontSize(style,width,height);
  const letterSpacing=captionLetterSpacing(style,fontSize,height);
  const wordSpacing=(style.wordSpacing??0)*height/720;
  const x=style.x*width, y=style.y*height;
  const offset=width*.03;
  const available={center:2*Math.min(x-offset,width-x-offset),left:width-x-offset,right:x-offset};
  const maxWidth=Math.max(fontSize,Math.min(width*(spec?.position.safeWidthRatio??.88),available[style.alignment]));
  const capacity=maxWidth/fontSize;
  const gap=.36+wordSpacing/fontSize;
  const lines:GlyphRun[][]=[];
  let index=0;
  for(const paragraph of caption.text.replace(/\r\n?/g,'\n').split('\n')){
    const display=style.textCase==='sentence'?paragraph.replace(/\p{Cased_Letter}/u,letter=>letter.toUpperCase()):paragraph;
    let line:GlyphRun[]=[];
    let used=0;
    for(const {0:token} of display.matchAll(/\S+/gu)){
      const word=style.textCase==='uppercase'?token.toUpperCase():style.textCase==='lowercase'?token.toLowerCase():token;
      const graphemes=Array.from(segmenter.segment(word),part=>part.segment);
      const wordStyle=wordTypography(style,caption.words?.[index]);
      const font=captionRunFont(word,wordStyle);
      const emphasisFont=captionRunFont(word,wordStyle,true);
      const emphasisScale=Math.max(style.highlightColor?style.emphasisScale??1:1,templateWordEffect(style,caption,index,false)?.scale??1);
      const wordScale=caption.words?.[index]?.style?.scale??1;
      const widthOf=(value:string)=>Math.max(.05,wordScale*Math.max(widthInEm(value,font),widthInEm(value,emphasisFont)*emphasisScale)*(wordStyle.bold?1.08:1)+letterSpacing/fontSize);
      const wordWidth=graphemes.reduce((sum,value)=>sum+widthOf(value),0);
      if((style.appearance==='editorialRise' && style.risingWords) || style.appearance==='liquidGlass'){
        line.push({text:word,index:index++});
        continue;
      }
      if(line.length && used+gap+wordWidth>capacity){lines.push(line);line=[];used=0;}
      if(line.length) used+=gap;
      if(wordWidth<=capacity){
        line.push({text:word,index});
        used+=wordWidth;
      } else {
        let chunk='';
        for(const value of graphemes){
          const advance=widthOf(value);
          if(chunk && used+advance>capacity){
            line.push({text:chunk,index});lines.push(line);
            line=[];used=0;chunk='';
          }
          chunk+=value;used+=advance;
        }
        if(chunk) line.push({text:chunk,index});
      }
      index++;
    }
    lines.push(line);
  }
  const lineHeight=fontSize*(style.lineSpacing??1.08)*Math.max(1,...(caption.words??[]).map(word=>word.style?.scale??1));
  const slots=layoutOverride?.startsWith('stack')?Number(layoutOverride.slice(-1)):0;
  const reserved=slots?Math.max(slots,lines.length)*lineHeight:0;
  const top=Math.max(height*.025,Math.min(y-reserved/2,height*.975-reserved));
  const layout={style,words:caption.words,fontSize,letterSpacing,wordSpacing,lineHeight,stroke:style.outline*height/720,
    shadow:style.shadow*height/720,x,y:slots?top+lines.length*lineHeight/2:y,maxWidth,lines};
  if(style.appearance!=='liquidGlass' || !style.glass) return layout;
  const glass=style.glass;
  const {w,h}=glassDimensions(layout,glass);
  const scale=Math.min(1,Math.max(1,width*.94-4)/w,Math.max(1,height*.94-4)/h);
  const fitted={...layout,fontSize:fontSize*scale,letterSpacing:letterSpacing*scale,wordSpacing:wordSpacing*scale,lineHeight:layout.lineHeight*scale};
  const box=glassDimensions(fitted,glass);
  const anchor=style.alignment==='left'?0:style.alignment==='right'?1:.5;
  const left=Math.max(width*.03,Math.min(width*.97-box.w,x-box.w*anchor));
  return {...fitted,x:left+box.w*anchor,y:Math.max(box.h/2,Math.min(height-box.h/2,y))};
}

export function activeWordIndex(caption:Caption,time:number) {
  return wordIndexAt(caption.words ?? [],time);
}
const wordIndexAt=(words:CaptionWord[],time:number)=>words.findIndex(word=>word.start<=time && time<word.end);
const wordReveal=(style:Style)=>style.appearance==='reveal' || style.appearance==='softReveal' || style.appearance==='editorialRise' || style.appearance==='smoothRise' || style.appearance==='heroEmphasis' || style.appearance==='heroStack';
const kineticWordAppearance=(style:Style)=>style.appearance==='colorSweep' || style.appearance==='smoothRise' || style.appearance==='springPop' || style.appearance==='heroEmphasis' || style.appearance==='heroStack';
const wordPill=(style:Style)=>style.appearance==='wordPill';
const wordMotion=(style:Style)=>style.appearance==='wordPop' || style.appearance==='wordSpotlight' || style.appearance==='wordZoom';
const singleWord=(style:Style)=>style.appearance==='word' || wordMotion(style);
const isMotion=(style:Style)=>['fade','rise','drop','float'].includes(style.appearance ?? '');
const entranceDuration=(caption:Caption)=>Math.min(.2,caption.end-caption.start);
const wordEntrance=(word:CaptionWord)=>Math.min(.12,(word.end-word.start)/2);
const easeOutCubic=(t:number)=>1-(1-t)**3;
const easeOutBack=(t:number,overshoot=1.70158)=>1+(overshoot+1)*(t-1)**3+overshoot*(t-1)**2;

export function captionWordMotion(style:Style,word:CaptionWord|undefined,time:number,isEmphasized=false){
  if(!word) return undefined;
  const app=style.appearance;
  if(app==='colorSweep'){
    const dim=style.inactiveWordOpacity??.26;
    if(time<word.start) return {opacity:dim,offset:0,scale:1,blur:0};
    const p=Math.max(0,Math.min(1,(time-word.start)/.18));
    const eased=easeOutCubic(p);
    return {opacity:dim+(1-dim)*eased,offset:0,scale:1+.045*Math.sin(Math.PI*p),blur:0};
  }
  if(app==='smoothRise'){
    if(time<word.start) return {opacity:0,offset:.42,scale:.94,blur:2.2};
    const p=Math.max(0,Math.min(1,(time-word.start)/.22));
    const eased=easeOutCubic(p);
    return {opacity:eased,offset:.42*(1-eased),scale:.94+.06*eased,blur:2.2*(1-eased)};
  }
  if(app==='springPop'){
    if(time<word.start) return {opacity:isEmphasized?.85:1,offset:0,scale:1,blur:0};
    const p=Math.max(0,Math.min(1,(time-word.start)/.2));
    const bounce=easeOutBack(p,isEmphasized?2.4:1.7);
    const eased=easeOutCubic(p);
    const baseScale=isEmphasized?.76:.88;
    return {opacity:Math.min(1,p*5),offset:isEmphasized?.16*(1-eased):0,scale:baseScale+(1-baseScale)*bounce,blur:0};
  }
  if(app==='heroEmphasis'){
    if(time<word.start) return {opacity:0,offset:.34,scale:isEmphasized?.84:.96,blur:1.6};
    const p=Math.max(0,Math.min(1,(time-word.start)/.22));
    const eased=easeOutCubic(p);
    const scale=isEmphasized?.84+.16*easeOutBack(p,1.9):.96+.04*eased;
    return {opacity:eased,offset:.34*(1-eased),scale,blur:1.6*(1-eased)};
  }
  return undefined;
}

export function editorialWordMotion(word:CaptionWord|undefined,time:number,duration=.38,settings?:Style['risingWords']){
  duration=settings?.duration??duration;
  const remaining=word?1-Math.max(0,Math.min(1,(time-word.start)/duration)):0;
  const ease=remaining**3;
  const opacityRemaining=settings && word?Math.max(0,Math.min(1,1-(time-word.start)/(duration*2/3))):remaining;
  return {opacity:1-opacityRemaining**3,offset:(settings?.rise??.5)*ease,
    scale:1-(1-(settings?.scale??.85))*ease,blur:(settings?.blur??2)*ease};
}

export function captionFontSize(style:Style,width:number,height:number){
  return (style.appearance==='editorialRise' || style.appearance==='liquidGlass'?width:height)*style.size/100;
}

function captionLetterSpacing(style:Style,fontSize:number,height:number){
  const tracking=style.appearance==='liquidGlass'?style.glass?.tracking??0:style.appearance==='editorialRise'?style.risingWords?.tracking??-.04:0;
  return (style.letterSpacing??0)*height/720+tracking*fontSize;
}

export function glassTimings(caption:Caption,glass:NonNullable<Style['glass']>){
  const fade=Math.min(glass.fade,(caption.end-caption.start)/2);
  return {fade,fadeInEnd:caption.start+fade,fadeOutStart:caption.end-fade};
}

export function glassOpacity(caption:Caption,glass:NonNullable<Style['glass']>,time:number){
  const {fade}=glassTimings(caption,glass);
  return fade?Math.max(0,Math.min(1,(time-caption.start)/fade,(caption.end-time)/fade)):1;
}

export function glassWordPaint(style:Style,glass:NonNullable<Style['glass']>,word:CaptionWord|undefined,time:number){
  const elapsed=word?Math.max(0,Math.min(1,(time-word.start)/glass.light)):1;
  const lit=1-(1-elapsed)**3;
  const color='#'+[1,3,5].map(i=>{
    const from=parseInt(glass.upcoming.slice(i,i+2),16),to=parseInt(style.color.slice(i,i+2),16);
    return Math.round(from+(to-from)*lit).toString(16).padStart(2,'0');
  }).join('');
  return {color,opacity:glass.upcomingStrength+(1-glass.upcomingStrength)*lit};
}

function glassAdvance(style:Style,font:Style['font'],text:string){
  const stem=font.replaceAll(' ','');
  const weight=captionFontWeight(style,font);
  const face=({400:'',500:'Medium',600:'SemiBold',700:'Bold',800:'ExtraBold',900:'Black'} as const)[weight];
  const upright=face?stem+'-'+face:stem+'-Regular';
  const italicFace=stem+'-'+face+(font==='DejaVu Sans' || font==='DejaVu Sans Mono'?'Oblique':'Italic');
  const advances=(style.italic?captionFontAdvances[italicFace]:undefined) ??
    captionFontAdvances[upright] ?? captionFontAdvances[stem] ?? captionFontAdvances[stem+'-Regular'];
  return Array.from(segmenter.segment(text),({segment})=>{
    const code=segment.charCodeAt(0);
    const advance=segment.length===1 && code>=32 && code<=126?advances?.[code-32]:undefined;
    if(advance) return advance/1000;
    const components=Array.from(segment).filter(character=>!/[\p{Mark}\u200c\u200d]/u.test(character)).length;
    return Math.max(widthInEm(segment,font),components*.9);
  }).reduce((sum,value)=>sum+value,0);
}

function glassDimensions(layout:{style:Style;words?:CaptionWord[];lines:GlyphRun[][];fontSize:number;lineHeight:number;letterSpacing:number;wordSpacing:number},glass:NonNullable<Style['glass']>){
  const {style,lines,fontSize,lineHeight,letterSpacing}=layout;
  const textWidth=Math.max(1,...lines.map(words=>{
    const text=words.map(word=>word.text).join(' ');
    const textAdvance=words.reduce((sum,word)=>{
      const stored=layout.words?.[word.index];
      const typography=wordTypography(style,stored);
      return sum+glassAdvance(typography,captionRunFont(word.text,typography),word.text)*(stored?.style?.scale??1);
    },0)
      +Math.max(0,words.length-1)*glassAdvance(style,style.font,' ');
    return textAdvance*fontSize+Array.from(text).length*Math.max(0,letterSpacing)+Math.max(0,words.length-1)*layout.wordSpacing;
  }));
  // Keep a little clearance for libass hinting and italic glyph overhang.
  const gutter=Math.max(2,fontSize*(style.italic ? .16 : .08));
  const inset=fontSize*glass.paddingX+gutter;
  return {w:textWidth+inset*2,h:Math.max(1,lineHeight*Math.max(1,lines.length)+fontSize*glass.paddingY*2),inset};
}

function glassBox(layout:ReturnType<typeof captionPresentation>,glass:NonNullable<Style['glass']>){
  const {style,fontSize,x,y}=layout;
  const {w,h,inset}=glassDimensions(layout,glass);
  const left=x-(style.alignment==='center'?w/2:style.alignment==='right'?w:0),top=y-h/2;
  const textX=style.alignment==='left'?left+inset:style.alignment==='right'?left+w-inset:x;
  const r=Math.min(w/2,h/2,inset,glass.radius*fontSize);
  const c=r*.5523;
  const roundedPath=(originX:number,originY:number)=>{
    const format=(...values:number[])=>values.map((value,index)=>Math.round((value+(index%2?originY:originX))*4)).join(' ');
    return 'm '+format(r,0)+' l '+format(w-r,0)+' b '+format(w-r+c,0,w,r-c,w,r)+
    ' l '+format(w,h-r)+' b '+format(w,h-r+c,w-r+c,h,w-r,h)+
    ' l '+format(r,h)+' b '+format(r-c,h,0,h-r+c,0,h-r)+
    ' l '+format(0,r)+' b '+format(0,r-c,r-c,0,r,0);
  };
  return {left,top,w,h,textX,path:roundedPath(0,0),clip:roundedPath(left,top)};
}

export function glassBackdropMasks(editor:Editor,width:number,height:number){
  const masks=new Map<number,string[]>();
  for(const cue of captionRenderBlocks(editor.style,editor.captions).flatMap(cue=>templateDisplayCues(editor.style,cue)).flatMap(positionedCaptionLayers)){
    if(!cue.text.trim()) continue;
    const layout=captionPresentation(editor.style,cue,width,height);
    const glass=layout.style.appearance==='liquidGlass'?layout.style.glass:undefined;
    if(!glass) continue;
    const blur=Math.round(glass.blur);
    const events=masks.get(blur)??[];
    const box=glassBox(layout,glass);
    const {fade}=glassTimings(cue,glass);
    const ms=Math.round(fade*1000);
    events.push('Dialogue: 0,'+clock(cue.start,100,'.')+','+clock(cue.end,100,'.')+
      ',Mask,,0,0,0,,{\\an7\\pos('+box.left.toFixed(2)+','+box.top.toFixed(2)+')\\bord0\\shad0\\1c&HFFFFFF&\\fad('+ms+','+ms+')\\p3}'+box.path);
    masks.set(blur,events);
  }
  return [...masks].map(([blur,events])=>({blur,ass:[
    '[Script Info]','ScriptType: v4.00+','PlayResX: '+width,'PlayResY: '+height,'',
    '[V4+ Styles]','Format: Name, Fontname, Fontsize, PrimaryColour, Alignment',
    'Style: Mask,DejaVu Sans,20,&H00FFFFFF,7','',
    '[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',...events,'',
  ].join('\n')}));
}

export function captionWordRevealOpacity(style:Style,word:CaptionWord|undefined,time:number,highlighted=false){
  if(highlighted || style.appearance!=='softReveal' || !word) return 1;
  return Math.max(0,Math.min(1,(time-word.start)/wordEntrance(word)));
}

function transitionWindow(caption:Caption,style:Style){
  if(style.appearance==='editorialRise' && style.risingWords) return Math.min(.16,caption.end-caption.start);
  return Math.min(style.transitionDuration??.2,(caption.end-caption.start)/3);
}

function fadeOutStart(caption:Caption,style:Style,window:number){
  const lastWord=caption.words?.at(-1);
  if(style.appearance==='editorialRise' && style.risingWords && lastWord){
    return Math.max(lastWord.start,Math.min(lastWord.end+style.risingWords.hold,caption.end-window));
  }
  return style.appearance==='editorialRise' && lastWord
    ? Math.min(lastWord.start+.7,caption.end-window):caption.end-window;
}

function transitionMotion(caption:Caption,style:Style,time:number,height:number){
  const window=transitionWindow(caption,style);
  const inProgress=Math.max(0,Math.min(1,(time-caption.start)/window));
  const from=1-easeOutCubic(inProgress);
  const outStart=fadeOutStart(caption,style,window);
  const outProgress=Math.max(0,Math.min(1,(time-outStart)/Math.max(.001,Math.min(window,caption.end-outStart))));
  const to=outProgress**2;
  const progress=Math.max(0,Math.min(1,(time-caption.start-window)/Math.max(.001,caption.end-caption.start-2*window)));
  const weight=(effect:Style['transitionIn'])=>(style.transitionIn===effect?from:0)+(style.transitionOut===effect?to:0);
  const bounceIn=style.transitionIn==='bounce'?(.65+.35*easeOutBack(inProgress,2.1)):1;
  const bounceOut=style.transitionOut==='bounce'?(1-.35*to):1;
  const slamScale=1+.42*weight('slam');
  const holdScale=style.transitionHold==='pulse'?1+.09*(1-Math.abs(2*progress-1)):1;
  const holdFloat=style.transitionHold==='float'?Math.sin(progress*Math.PI*2)*height*.012:0;
  const blurWeight=weight('blurRise');
  return {
    opacity:Math.max(0,1-weight('fade')-blurWeight),
    scale:(1-.22*weight('zoom'))*bounceIn*bounceOut*slamScale*holdScale,
    offset:(weight('up')+blurWeight*.75-weight('down'))*height*.07+holdFloat,
    offsetX:(weight('left')-weight('right'))*height*.07,
    blur:blurWeight*5,
  };
}

export function captionPlaybackWords(caption:Caption,style:Style) {
  if(style.appearance==='liquidGlass') return fallbackPlaybackWords(caption,Infinity,.3);
  if(wordReveal(style) || kineticWordAppearance(style) || singleWord(style) || wordPill(style)) return caption.words ?? estimateWordTimings(caption);
  if(caption.words?.some(word=>word.style?.highlightColor || word.style?.motionIn || word.style?.motionHold || word.style?.motionOut)) return caption.words;
  return style.highlightColor || style.emphasisColor ? caption.words ?? [] : [];
}

export function wordPresentation(word:CaptionWord|undefined,time:number,nextRow?:number){
  const style=word?.style;
  const clamp=(value:number)=>Math.max(0,Math.min(1,value));
  const rowOpacity=nextRow===undefined?1:1-.7*clamp((time-nextRow)/.32);
  if(!word || !style) return {opacity:rowOpacity,scale:1,x:0,y:0,blur:0};
  const duration=Math.min(.22,(word.end-word.start)/2);
  if(duration<=0) return {opacity:rowOpacity,scale:1,x:0,y:0,blur:0};
  const inP=clamp((time-word.start)/duration);
  const outP=clamp((word.end-time)/duration);
  const entry=1-easeOutCubic(inP);
  const exit=1-easeOutCubic(outP);
  const weight=(effect:typeof style.motionIn)=>(style.motionIn===effect?entry:0)+(style.motionOut===effect?exit:0);
  const progress=clamp((time-word.start)/(word.end-word.start));
  const holdScale=style.motionHold==='pulse'?1+.14*(1-Math.abs(2*progress-1)):1;
  const holdY=style.motionHold==='float'?Math.sin(progress*Math.PI*2)*.14:0;
  const bounceIn=style.motionIn==='bounce'?(.72+.28*easeOutBack(inP,2.2)):1;
  const bounceOut=style.motionOut==='bounce'?(.72+.28*outP):1;
  const blurWeight=weight('blurRise');
  return {
    opacity:rowOpacity*Math.max(0,1-weight('fade')-blurWeight),
    scale:holdScale*bounceIn*bounceOut*(1+.22*weight('pop')+.4*weight('slam')-.25*weight('zoom')-.4*weight('scale')),
    x:.7*(weight('right')-weight('left')),
    y:.7*(weight('down')-weight('up')-blurWeight*.65)+holdY,
    blur:blurWeight*4.5,
  };
}

export function wordPose(arc:number,tilt:number,index:number,count:number,fontSize:number){
  const side=count>1?2*index/(count-1)-1:0;
  // Place words along a circular segment instead of tilting the ends sharply.
  const signedArc=Math.max(-45,Math.min(45,arc));
  const edgeAngle=Math.abs(signedArc)*.5*Math.PI/180;
  const angle=tilt+signedArc*side*.5;
  const offset=Math.sign(signedArc)*fontSize*1.4*(1-Math.cos(edgeAngle*side));
  return {angle,offset};
}

export function templateMotionAt(style:Style,words:CaptionWord[],time:number,height:number){
  const motion=getTemplate(style.templateId)?.entry;
  if(!motion||motion.kind==='none'||!motion.leadMs) return {opacity:1,scale:1,offset:0,offsetX:0};
  const next=words.find(word=>word.start>time);
  const remaining=next?(next.start-time)*1000:Infinity;
  if(remaining>motion.leadMs) return {opacity:1,scale:1,offset:0,offsetX:0};
  const progress=1-remaining/motion.leadMs;
  const ramp=motion.easing==='ease-in'?progress**2:motion.easing==='ease-out'?1-(1-progress)**2:progress;
  // Enter and leave the lead window at the base pose so active-word boundaries stay visually stable.
  const envelope=Math.sin(Math.PI*ramp);
  const distance=(motion.distanceEm??.2)*style.size/100*height;
  return {
    opacity:motion.kind==='fade'?1-.18*envelope:1,
    scale:motion.kind==='spring'?1+.11*envelope:motion.kind==='pop'?1-.12*envelope:1,
    offset:motion.kind==='slide'||motion.kind==='spring'?-distance*envelope:0,
    offsetX:motion.kind==='shake'?distance*Math.sin(4*Math.PI*progress)*envelope:0,
  };
}

export function captionPlayback(caption:Caption,style:Style,lines:GlyphRun[][],words:CaptionWord[],time:number,height:number,reduced=false) {
  const current=wordIndexAt(words,time);
  let revealed=Infinity;
  if(wordReveal(style)){
    revealed=-1;
    for(const word of words){
      if(word.start>time) break;
      revealed++;
    }
  }
  const entering=Math.max(0,Math.min(1,(time-caption.start)/entranceDuration(caption)));
  const active=words[current];
  const wordEntering=active?easeOutCubic(Math.max(0,Math.min(1,(time-active.start)/wordEntrance(active)))):1;
  const motion=transitionMotion(caption,style,time,height);
  const templateMotion=templateMotionAt(reduced?{...style,templateId:null}:style,words,time,height);
  return {
    current,revealed,
    lines:singleWord(style)?lines.map(line=>line.filter(run=>run.index===current)).filter(line=>line.length):lines,
    opacity:templateMotion.opacity*motion.opacity*(style.appearance==='fade' || style.appearance==='float'?easeOutCubic(entering):1),
    offset:templateMotion.offset+motion.offset+(style.appearance==='wordPop'?(1-wordEntering)*height*.045:style.appearance==='drop'?-(1-easeOutCubic(entering))*height*.035:
      style.appearance==='rise' || style.appearance==='float'?(1-easeOutCubic(entering))*height*.035:0),
    offsetX:templateMotion.offsetX+motion.offsetX,
    scale:templateMotion.scale*motion.scale*(style.appearance==='wordZoom'?.72+.28*wordEntering:1),
    blur:motion.blur,
  };
}
export function captionWordFont(text:string,font:Style['font']) {
  return font!=='Poppins' && /\p{Script=Devanagari}/u.test(text) ? 'Noto Sans Devanagari' : font;
}

export function captionRunFont(text:string,style:Style,active=false) {
  return captionWordFont(text,active && (style.highlightColor || style.emphasisColor) && style.emphasisFont?style.emphasisFont:style.font);
}

export function wordTypography(style:Style,word?:CaptionWord):Style {
  const override=word?.style;
  if(!override) return style;
  return {...style,font:override.font??style.font,emphasisFont:override.font??style.emphasisFont,
    fontWeight:override.fontWeight??style.fontWeight,emphasisWeight:override.fontWeight??style.emphasisWeight,
    bold:override.fontWeight?override.fontWeight>=700:style.bold,italic:override.italic??style.italic,
    underline:override.underline??style.underline,
    color:override.color??style.color,highlightColor:override.highlightColor??style.highlightColor};
}

export type EmojiOverlay={emoji:string;start:number;end:number;x:number;y:number;size:number};

export function hasBehindSubjectCaptions(editor:Editor):boolean {
  return editor.captions.some(cue=>cue.text.trim() && (resolveCaptionStyle(editor.style,cue).layer==='behind' || Boolean(subjectAccentCue(editor.style,cue))));
}

export function subjectAccentCue(style:Style,cue:Caption):Caption|undefined {
  const accent=cue.subjectAccent;
  if(!accent || (!accent.manual && resolveCaptionStyle(style,cue).layer!=='subjectAccent')) return;
  const accentStyle={...defaultAccentStyle,...accent.look,x:accent.x,y:accent.y,size:accent.size};
  if(accent.word===null) return {id:cue.id,start:cue.start,end:cue.end,text:accent.text??cue.text,style:accentStyle};
  const word=(cue.words??estimateWordTimings(cue))[accent.word];
  if(!word) return;
  return {id:cue.id,start:word.start,end:Math.min(cue.end,Math.max(word.end,word.start+.6)),
    text:accent.text??word.text,style:accentStyle};
}

const defaultAccentStyle:Style={...templates['Behind Subject'],layer:'behind',appearance:'phrase',
  highlightColor:null,outline:0,shadow:0,alignment:'center',transitionIn:'none',transitionHold:'none',transitionOut:'none'};

export function subtitleLayerFile(layer:'front'|'behind',editor:Editor,width:number,height:number):string {
  const captions=layer==='front'
    ? editor.captions.filter(cue=>resolveCaptionStyle(editor.style,cue).layer!=='behind' || cue.subjectAccent?.manual)
    : editor.captions.flatMap(cue=>resolveCaptionStyle(editor.style,cue).layer==='behind' && !cue.subjectAccent?.manual
      ? [cue] : subjectAccentCue(editor.style,cue)??[]);
  return subtitleFile('ass',{...editor,captions},width,height);
}

/** Computes exact pixel positions and intervals for animated emoji pop overlays shared by preview and MP4 export. */
export function emojiOverlays(editor:Editor,width:number,height:number):EmojiOverlay[] {
  const items:EmojiOverlay[]=[];
  for(const caption of captionRenderBlocks(editor.style,editor.captions).filter(c=>c.text.trim()).flatMap(cue=>templateDisplayCues(editor.style,cue)).flatMap(positionedCaptionLayers)){
    const words=caption.words ?? (caption.untimedWordStyles?.length?estimateWordTimings(caption):undefined);
    if(!words?.some(word=>word.style?.emoji)) continue;
    const layout=captionPresentation(editor.style,caption,width,height);
    const {style,fontSize,lineHeight,x,y,lines}=layout;
    const emojiSize=Math.max(20,Math.round(fontSize*1.05));
    lines.forEach((line,rowIndex)=>{
      if(!line.length) return;
      const widths=line.map(run=>{
        const wordStyle=wordTypography(style,words[run.index]);
        const scale=words[run.index]?.style?.scale??1;
        return Array.from(segmenter.segment(run.text),part=>widthInEm(part.segment,wordStyle.font)).reduce((a,b)=>a+b,0)*fontSize*scale;
      });
      const space=fontSize*.32;
      const totalWidth=widths.reduce((a,b)=>a+b,0)+Math.max(0,widths.length-1)*space;
      const lineLeft=style.alignment==='left'?x:style.alignment==='right'?x-totalWidth:x-totalWidth/2;
      const lineY=y+(rowIndex-(lines.length-1)/2)*lineHeight;
      let cursor=lineLeft;
      line.forEach((run,colIndex)=>{
        const word=words[run.index];
        const w=widths[colIndex];
        const emoji=word?.style?.emoji;
        if(emoji && word.end-word.start>=.05){
          items.push({
            emoji,start:word.start,end:word.end,
            x:Math.max(emojiSize*.5,Math.min(width-emojiSize*.5,cursor+w/2)),
            y:Math.max(emojiSize*.5,Math.min(height-emojiSize*.5,lineY-fontSize*.92-emojiSize*.28)),
            size:emojiSize,
          });
        }
        cursor+=w+space;
      });
    });
  }
  return items;
}

function clock(seconds: number, units: number, separator: string) {
  let ticks = Math.round(seconds * units);
  const fraction = ticks % units;
  ticks = Math.floor(ticks / units);
  const pad = (n: number, length = 2) => String(n).padStart(length, '0');
  return [Math.floor(ticks / 3600), Math.floor(ticks / 60) % 60, ticks % 60]
    .map(n => pad(n)).join(':') + separator + pad(fraction, units === 100 ? 2 : 3);
}
function assColor(hex: string, opacity: number) {
  const alpha = Math.round(255 * (1 - opacity)).toString(16).padStart(2, '0');
  return ('&H' + alpha + hex.slice(1).match(/../g)!.reverse().join('')).toUpperCase();
}
const assText=(value:string) => value.replaceAll('\\','＼').replaceAll('{','｛').replaceAll('}','｝');
// libass sizes TrueType faces against Windows ascender + descender instead of CSS em units.
const fontAssScale:Partial<Record<Style['font'],number>>={
  'Noto Sans Devanagari':1.906,Montserrat:1.562,'Playfair Display':1.41,Poppins:1.762,Barlow:1.361,'Barlow Condensed':1.349,
  'Bebas Neue':1.3,'Archivo Black':1.347,Bangers:1.757,Anton:1.7334,'Instrument Serif':1.3,Figtree:1.2,
};
const assFontSize=(font:Style['font'],cssSize:number,customScales?:ReadonlyMap<string,number>)=>(cssSize*(customScales?.get(font)??fontAssScale[font]??2384/2048)).toFixed(2);
function assFace(style:Style,font=style.font,emphasis=false){
  const weight=captionFontWeight(style,font,emphasis);
  const suffix={500:'Medium',600:'SemiBold',800:'ExtraBold',900:'Black'} as const;
  if(weight===500 || weight===600 || weight===800 || weight===900) return {name:`${font} ${suffix[weight]}`,bold:false};
  return {name:font,bold:weight===700 || Boolean(style.risingWords && style.bold)};
}
function writeAssStyle(name:string,s:Style,width:number,height:number,customScales?:ReadonlyMap<string,number>) {
  const size=captionFontSize(s,width,height);
  const stroke=s.outline*height/720, shadow=s.shadow*height/720;
  const lineBox=s.backgroundOpacity>0 && !wordPill(s);
  const fg=assColor(s.color,s.opacity);
  const bg=assColor(s.background,s.backgroundOpacity*s.opacity);
  const edge=lineBox ? bg : assColor(s.outlineColor,s.opacity);
  const align={left:4,center:5,right:6}[s.alignment];
  const face=assFace(s);
  const shadowColor=assColor(s.shadowColor??'#000000',s.shadowOpacity??.5);
  const boxPad=Math.max(stroke,size*Math.max(.14,(s.boxPaddingY??.16)*.9,(s.boxPaddingX??.32)*.48));
  return 'Style: '+[name,face.name,assFontSize(s.font,size,customScales),fg,fg,edge,lineBox?bg:shadowColor,
    face.bold?-1:0,s.italic?-1:0,0,0,100,100,captionLetterSpacing(s,size,height),0,lineBox?3:1,
    lineBox?boxPad:stroke,lineBox?0:shadow,align,0,0,0,1].join(',');
}

function assPosition(x:number,y:number,nextX:number,nextY:number,duration:number) {
  const left=Math.round(x),top=Math.round(y),right=Math.round(nextX),bottom=Math.round(nextY);
  return left===right && top===bottom?`{\\pos(${left},${top})}`:`{\\move(${left},${top},${right},${bottom},0,${duration})}`;
}

function assFade(opacity:number,nextOpacity:number,duration:number) {
  if(opacity===1 && nextOpacity===1) return '';
  const start=Math.round((1-opacity)*255),end=Math.round((1-nextOpacity)*255);
  return `{\\fade(${start},${end},${end},0,${duration},${duration},${duration})}`;
}

function assScale(scale:number,nextScale:number,duration:number) {
  if(scale===1 && nextScale===1) return '';
  const from=Math.round(scale*100),to=Math.round(nextScale*100);
  return from===to?`{\\fscx${from}\\fscy${from}}`:`{\\fscx${from}\\fscy${from}\\t(0,${duration},\\fscx${to}\\fscy${to})}`;
}

function assRevealReset(style:Style,reveal=1) {
  const alpha=(opacity:number)=>'&H'+assColor('#000000',opacity).slice(2,4)+'&';
  const edge=alpha(reveal*(style.backgroundOpacity?style.opacity*style.backgroundOpacity:style.opacity));
  const shadow=alpha(reveal*(style.backgroundOpacity?style.opacity*style.backgroundOpacity:style.shadowOpacity??.5));
  const fg=alpha(reveal*style.opacity);
  return `{\\1a${fg}\\2a${fg}\\3a${edge}\\4a${shadow}}`;
}

export function subtitleFile(format: 'ass'|'srt'|'vtt'|'json', editor: Editor, width: number, height: number) {
  if (format === 'json') return JSON.stringify({ version:1, width, height, ...editor }, null, 2) + '\n';
  const captions = editor.captions.filter(c => c.text.trim());
  if (format !== 'ass') {
    const delim = format === 'vtt' ? '.' : ',';
    return (format === 'vtt' ? 'WEBVTT\n\n' : '') + captions.map((c, i) => {
      const lines = c.text.trim().replace(/\r/g, '').replace(/\n{2,}/g, '\n');
      const body = format === 'vtt' ? lines.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;') : lines;
      return [String(i + 1), clock(c.start,1000,delim) + ' --> ' + clock(c.end,1000,delim), body].join('\n');
    }).join('\n\n') + '\n';
  }
  const styles=new Map<string,string>();
  const events:string[]=[];
  const customScales=new Map((editor.customFonts??[]).map(font=>[font.family,font.assScale]));
  for(const caption of captionRenderBlocks(editor.style,editor.captions).filter(c=>c.text.trim()).flatMap(cue=>templateDisplayCues(editor.style,cue)).flatMap(positionedCaptionLayers)){
    const layout=captionPresentation(editor.style,caption,width,height);
    const wordGap=layout.wordSpacing
      ? '{\\fsp'+(layout.letterSpacing+layout.wordSpacing).toFixed(3)+'} {\\fsp'+layout.letterSpacing.toFixed(3)+'}'
      : ' ';
    const {style,fontSize,lineHeight,stroke,x,y,lines,maxWidth}=layout;
    const key=JSON.stringify(style);
    const name=styles.get(key) ?? 'Caption'+styles.size;
    if(!styles.has(key)) styles.set(key,name);
    const words=captionPlaybackWords(caption,style);
    const rising=style.appearance==='editorialRise'?style.risingWords:undefined;
    const glass=style.appearance==='liquidGlass'?style.glass:undefined;
    const gradient=risingGradientSlots(style,lines,fontSize,lineHeight);
    const toBgr=(value:string)=>assColor(value,1).replace('&H00','&H')+'&';
    const colorReset='{\\1c'+toBgr(style.color)+'}';
    const pillReset='{\\3c'+toBgr(style.outlineColor)+'\\bord'+stroke.toFixed(2)+'\\blur0}';
    const pillTag='{\\3c'+toBgr(style.background)+'\\bord'+Math.max(stroke+2,fontSize*.18).toFixed(2)+'\\blur0.8'+(style.highlightColor?'\\1c'+toBgr(style.highlightColor):'')+'}';
    const revealReset=wordReveal(style)?assRevealReset(style):'';
    const dim=(style.inactiveWordOpacity??1)>=1?'':'{\\1a&H'+assColor('#000000',style.opacity*(style.inactiveWordOpacity??1)).slice(2,4)+'&}';
    const dimReset=dim?'{\\1a&H'+assColor('#000000',style.opacity).slice(2,4)+'&}':'';
    const face=assFace(style);
    const shadow=captionShadow(style,height);
    const effects=captionEffectLayers(style,height);
    const shadowTag=style.shadow>0 && style.backgroundOpacity===0 && style.shadowAngle!==undefined?
      `{\\xshad${shadow.x.toFixed(2)}\\yshad${shadow.y.toFixed(2)}}`:'';
    const glyphs=new Map(lines.flat().map(run=>{
      const wordOverride=caption.words?.[run.index]?.style;
      const typography=wordTypography(style,caption.words?.[run.index]);
      const marked=Boolean(templateWordEffect(style,caption,run.index,false));
      const withFont=(font:Style['font'],emphasis=false)=>{
        const useEmph=emphasis || marked;
        const clean=assText(useEmph?emphasizedText(run.text,style):run.text);
        const underline=wordOverride?.underline ?? (useEmph?(style.emphasisUnderline??style.underline):style.underline);
        let styled=underline?`{\\u1}${clean}{\\u0}`:clean;
        if(typography.italic!==style.italic) styled=`{\\i${Number(typography.italic)}}${styled}{\\i${Number(style.italic)}}`;
        const size=fontSize*(wordOverride?.scale??1)*
          Math.max(emphasis?style.emphasisScale??1:1,templateWordEffect(style,caption,run.index,emphasis)?.scale??1);
        const runFace=assFace(typography,font,useEmph);
        if(size===fontSize && font===style.font && runFace.name===face.name && runFace.bold===face.bold) return styled;
        const setWeight=runFace.bold===face.bold?'':`\\b${Number(runFace.bold)}`;
        const resetWeight=runFace.bold===face.bold?'':`\\b${Number(face.bold)}`;
        return `{\\fn${runFace.name}\\fs${assFontSize(font,size,customScales)}${setWeight}}${styled}{\\fn${face.name}\\fs${assFontSize(style.font,fontSize,customScales)}${resetWeight}}`;
      };
      const tint=gradient.get(run.index);
      const baseColor=wordOverride?.color??tint?.color;
      const base=withFont(captionRunFont(run.text,typography,marked));
      return [run,{base:baseColor?'{\\1c'+toBgr(baseColor)+'}'+base+colorReset:base,plain:base,active:withFont(captionRunFont(run.text,typography,true),true)}];
    }));
    if(glass){
      const box=glassBox(layout,glass);
      const {fade,fadeInEnd,fadeOutStart}=glassTimings(caption,glass);
      const ms=Math.round(fade*1000);
      const interval=clock(caption.start,100,'.')+','+clock(caption.end,100,'.')+','+name+',,0,0,0,,';
      const draw=(top:number,alpha:number,color:string,extra='')=>
        '{\\an7\\pos('+box.left.toFixed(2)+','+top.toFixed(2)+')\\fad('+ms+','+ms+')\\bord0\\shad0'+
        '\\1c'+toBgr(color)+'\\alpha&H'+assColor('#000000',alpha*style.opacity).slice(2,4)+'&'+extra+'\\p3}'+box.path;
      if(glass.shadow) events.push('Dialogue: 0,'+interval+draw(box.top+8,.22,'#000000','\\blur14'));
      const bands=glass.sheen?12:1;
      const edge='\\bord1\\3c&HFFFFFF&\\3a&H'+assColor('#000000',glass.edge*style.opacity).slice(2,4)+'&';
      if(glass.edge) events.push('Dialogue: 1,'+interval+draw(box.top,0,glass.color,edge));
      for(let band=0;band<bands;band++){
        const upper=Math.round(box.top+box.h*band/bands);
        const lower=Math.round(box.top+box.h*(band+1)/bands);
        const sheen=glass.sheen?1.45-.65*(band+.5)/bands:1;
        const clip=glass.sheen?'\\clip(0,'+upper+','+width+','+lower+')':'';
        events.push('Dialogue: 1,'+interval+draw(box.top,Math.min(1,glass.opacity*sheen),glass.color,clip));
      }
      if(glass.shadow){
        const inset=Math.ceil(box.top+1);
        events.push('Dialogue: 1,'+interval+draw(box.top,.22,'#ffffff','\\clip(0,'+inset+','+width+','+(inset+1)+')'));
      }
      const boundaries=new Set([caption.start,fadeInEnd,fadeOutStart,caption.end]);
      for(const word of words){
        for(let step=0;step<=4;step++) boundaries.add(Math.min(caption.end,word.start+glass.light*step/4));
      }
      const ticks=[...boundaries].filter(time=>time>=caption.start).sort((a,b)=>a-b);
      const glyphOpacity=(value:number)=>'\\1a&H'+assColor('#000000',value).slice(2,4)+'&';
      for(let i=1;i<ticks.length;i++){
        const start=ticks[i-1],end=ticks[i],from=clock(start,100,'.'),to=clock(end,100,'.');
        if(from===to) continue;
        const duration=(Math.round(end*100)-Math.round(start*100))*10;
        const body=lines.map(line=>line.map(run=>{
          const before=glassWordPaint(style,glass,words[run.index],start);
          const after=glassWordPaint(style,glass,words[run.index],end);
          return '{\\1c'+toBgr(before.color)+glyphOpacity(before.opacity*style.opacity)+
            '\\t(0,'+duration+',\\1c'+toBgr(after.color)+glyphOpacity(after.opacity*style.opacity)+')}'+glyphs.get(run)!.plain;
        }).join(wordGap)).join('\\N');
        const fit='{\\fs'+assFontSize(style.font,fontSize)+'\\fsp'+layout.letterSpacing.toFixed(3)+'\\clip(3,'+box.clip+')}';
        events.push('Dialogue: 2,'+from+','+to+','+name+',,0,0,0,,'+assPosition(box.textX,y,box.textX,y,duration)+fit+
          assFade(glassOpacity(caption,glass,start),glassOpacity(caption,glass,end),duration)+body);
      }
      continue;
    }
    const render=(rows:GlyphRun[][],timeline:CaptionWord[],rowY:number)=>{
      const edges=new Set([caption.start,caption.end]);
      const editorial=style.appearance==='editorialRise';
      const wordDuration=rising?.duration??style.transitionDuration??.38;
      const decorativeLead=(getTemplate(style.templateId)?.entry.leadMs??0)/1000;
      for(const word of timeline){
        edges.add(word.start);
        if(word.style?.motionIn || word.style?.motionOut || word.style?.motionHold==='pulse' || word.style?.motionHold==='float'){
          const span=Math.min(.22,(word.end-word.start)/2);
          edges.add(word.start+span);
          edges.add((word.start+word.end)/2);
          edges.add(word.end-span);
          edges.add(word.end);
        }
        if(editorial){
          for(let step=1;step<=6;step++) edges.add(Math.min(caption.end,word.start+wordDuration*step/6));
        }
        if(word.start>=caption.end) edges.delete(word.start);
        if(decorativeLead>0){
          for(const portion of [1,.75,.5,.25]) {
            const lead=word.start-decorativeLead*portion;
            if(lead>caption.start) edges.add(lead);
          }
        }
        if(singleWord(style) || style.highlightColor || wordPill(style) || rising?.spotlight) edges.add(Math.min(word.end,caption.end));
        if(wordMotion(style) || style.appearance==='softReveal') edges.add(word.start+wordEntrance(word));
      }
      if(isMotion(style)) edges.add(caption.start+entranceDuration(caption));
      const transition=transitionWindow(caption,style);
      const hasHold=style.transitionHold==='pulse' || style.transitionHold==='float';
      const hasIn=style.transitionIn && style.transitionIn!=='none';
      const hasOut=style.transitionOut && style.transitionOut!=='none';
      if(hasIn || hasHold) edges.add(caption.start+transition);
      if(hasOut || hasHold){
        const outStart=fadeOutStart(caption,style,transition);
        edges.add(outStart);
        edges.add(Math.min(caption.end,outStart+transition));
      }
      if(hasHold) edges.add((caption.start+caption.end)/2);
      const stacked=style.displayLayout?.startsWith('stack');
      const nextLine=stacked?lines[lines.indexOf(rows[0])+1]:undefined;
      const nextRow=nextLine?.length?words[nextLine[0].index]?.start:undefined;
      if(nextRow!==undefined){edges.add(nextRow);edges.add(nextRow+.32);}
      const boundaries=[...edges].filter(edge=>edge>=caption.start && edge<=caption.end).sort((a,b)=>a-b);
      for(let i=0;i<boundaries.length-1;i++){
        const start=boundaries[i],end=boundaries[i+1];
        const from=clock(start,100,'.'),to=clock(end,100,'.');
        if(from===to) continue;
        const playback=captionPlayback(caption,style,rows,words,start,height);
        const motionEnd=wordMotion(style)?Math.max(start,end-1e-7):end;
        const nextMotion=isMotion(style) || wordMotion(style) || hasIn || hasOut || hasHold || decorativeLead>0?
          captionPlayback(caption,style,rows,words,motionEnd,height):playback;
        const duration=(Math.round(end*100)-Math.round(start*100))*10;
        const fade=assFade(playback.opacity,nextMotion.opacity,duration);
        const scale=assScale(playback.scale,nextMotion.scale,duration);
        playback.lines.forEach((line,index)=>{
          if(!line.some(run=>run.index<=playback.revealed)) return;
          const lineY=rowY+(index-(playback.lines.length-1)/2)*lineHeight;
          const position=assPosition(x+playback.offsetX,lineY+playback.offset,x+nextMotion.offsetX,lineY+nextMotion.offset,duration);
          const entering=editorial?line.filter(run=>{
            const word=words[run.index];
            return word && word.start<=start && start<word.start+wordDuration;
          }):[];
          const spotlight=playback.current<0?playback.revealed:playback.current;
          const dimWord=(run:GlyphRun)=>rising?.spotlight && run.index!==spotlight ? .58 : 1;
          if(rising?.shadow){
            const shadowPosition=assPosition(x+playback.offsetX,lineY+playback.offset+1,
              x+nextMotion.offsetX,lineY+nextMotion.offset+1,duration);
            const shadowText=line.map(run=>{
              const opacity=run.index>playback.revealed || entering.includes(run)?0:.55*dimWord(run);
              return assRevealReset(style,opacity)+glyphs.get(run)!.plain;
            }).join(wordGap);
            events.push('Dialogue: 0,'+from+','+to+','+name+',,0,0,0,,'+shadowPosition+fade+
              '{\\1c&H000000&\\bord0\\shad0\\blur8}'+shadowText);
          }
          for(const run of entering){
            const before=editorialWordMotion(words[run.index],start,wordDuration,rising);
            const after=editorialWordMotion(words[run.index],end,wordDuration,rising);
            const wordPosition=assPosition(x+playback.offsetX,lineY+playback.offset+before.offset*fontSize,
              x+nextMotion.offsetX,lineY+nextMotion.offset+after.offset*fontSize,duration);
            const pose=(motion:typeof before)=>'\\fscy'+(motion.scale*100).toFixed(2)+'\\blur'+motion.blur.toFixed(2);
            const dim=dimWord(run);
            const layer=(shadow:boolean)=>line.map(slot=>{
              const glyph=glyphs.get(slot)!;
              const content=shadow?glyph.plain:glyph.base;
              if(slot!==run) return '{\\alpha&HFF&\\fscy100\\blur0}'+content;
              const opacity=shadow ? .55 : 1;
              const alpha=assRevealReset(style,before.opacity*playback.opacity*dim*opacity).slice(1,-1);
              const nextAlpha=assRevealReset(style,after.opacity*nextMotion.opacity*dim*opacity).slice(1,-1);
              const shadowBlur=shadow?'\\blur8':'';
              return '{'+alpha+pose(before)+shadowBlur+'\\t(0,'+duration+','+nextAlpha+pose(after)+shadowBlur+')}'+content;
            }).join(wordGap);
            if(rising?.shadow){
              const shadowPosition=assPosition(x+playback.offsetX,lineY+playback.offset+before.offset*fontSize+1,
                x+nextMotion.offsetX,lineY+nextMotion.offset+after.offset*fontSize+1,duration);
              events.push('Dialogue: 0,'+from+','+to+','+name+',,0,0,0,,'+shadowPosition+'{\\1c&H000000&\\bord0\\shad0}'+layer(true));
            }
            events.push('Dialogue: 1,'+from+','+to+','+name+',,0,0,0,,'+wordPosition+shadowTag+layer(false));
          }
          const segments=line.map(run=>{
            const glyph=glyphs.get(run)!;
            const effect=templateWordEffect(style,caption,run.index,run.index===playback.current);
            const decorate=(content:string)=>effect?
              '{\\1c'+toBgr(effect.color)+(effect.underline?'\\u1':'')+
                (effect.chip&&effect.border?'\\3c'+toBgr(effect.border)+'\\bord'+Math.max(stroke,fontSize*(effect.chip==='fill'?.14:.07)).toFixed(2):'')+
                '}'+content+'{\\u0}'+colorReset+(effect.chip?pillReset:''):content;
            const base=decorate(glyph.base),active=decorate(glyph.active);
            if(run.index>playback.revealed || entering.includes(run)) return '{\\alpha&HFF&}'+base+revealReset;
            if(style.appearance==='softReveal'){
              const activeWord=run.index===playback.current && style.highlightColor;
              const multiplier=activeWord?1:style.inactiveWordOpacity??1;
              const from=captionWordRevealOpacity(style,words[run.index],start,Boolean(activeWord))*multiplier;
              const to=captionWordRevealOpacity(style,words[run.index],end,Boolean(activeWord))*multiplier;
              const alpha=assRevealReset(style,from);
              const tween=from===to?'':`{\\t(0,${duration},${assRevealReset(style,to).slice(1,-1)})}`;
              const color=activeWord?'{\\1c'+toBgr(activeWord)+'}':'';
              return alpha+tween+color+(activeWord?active:base)+colorReset+revealReset;
            }
            const wordBefore=wordPresentation(words[run.index],start,nextRow);
            const wordAfter=wordPresentation(words[run.index],end,nextRow);
            if(wordBefore.opacity!==1 || wordAfter.opacity!==1 || wordBefore.scale!==1 || wordAfter.scale!==1){
              const tags=(value:typeof wordBefore)=>assRevealReset(style,value.opacity).slice(1,-1)+
                '\\fscy'+(value.scale*100).toFixed(2);
              const fromTags=tags(wordBefore),toTags=tags(wordAfter);
              const content=run.index===playback.current && style.highlightColor?'{\\1c'+toBgr(style.highlightColor)+'}'+active+colorReset:base;
              return '{'+fromTags+(fromTags===toTags?'':'\\t(0,'+duration+','+toTags+')')+'}'+content+assRevealReset(style)+'{\\fscy100}';
            }
            if(run.index===playback.current && wordPill(style)) return pillTag+active+colorReset+pillReset;
            if(dimWord(run)<1) return assRevealReset(style,dimWord(run))+base+revealReset;
            const activeColor=caption.words?.[run.index]?.style?.highlightColor??style.highlightColor;
            return run.index===playback.current && activeColor?'{\\1c'+toBgr(activeColor)+'}'+active+colorReset:dim+base+dimReset;
          });
          const body=segments.join(wordGap);
          for(const effect of effects){
            const effectPosition=assPosition(x+playback.offsetX+effect.x,lineY+playback.offset+effect.y,
              x+nextMotion.offsetX+effect.x,lineY+nextMotion.offset+effect.y,duration);
            const effectColor=toBgr(effect.color);
            const opacity='&H'+assColor('#000000',effect.opacity*style.opacity).slice(2,4)+'&';
            const tags=`{\\1c${effectColor}\\3c${effectColor}\\bord${(effect.radius*.45).toFixed(2)}\\shad0\\blur${effect.radius.toFixed(2)}\\alpha${opacity}}`;
            const text=line.map(run=>{
              const glyph=glyphs.get(run)!;
              const content=run.index===playback.current && (style.highlightColor || wordPill(style))?glyph.active:glyph.base;
              if(run.index>playback.revealed) return `{\\alpha&HFF&}${content}{\\alpha${opacity}}`;
              if(style.appearance!=='softReveal') return content;
              const effectAlpha=(time:number)=>'&H'+assColor('#000000',effect.opacity*style.opacity*
                captionWordRevealOpacity(style,words[run.index],time,run.index===playback.current && Boolean(style.highlightColor))*
                (run.index===playback.current && style.highlightColor?1:style.inactiveWordOpacity??1)).slice(2,4)+'&';
              const from=effectAlpha(start),to=effectAlpha(end);
              return `{\\alpha${from}${from===to?'':`\\t(0,${duration},\\alpha${to})`}}${content}{\\alpha${opacity}}`;
            }).join(wordGap);
            events.push('Dialogue: 0,'+from+','+to+','+name+'FX,,0,0,0,,'+effectPosition+fade+scale+tags+text);
          }
          const boxShadow=style.layer==='behind' && style.backgroundOpacity>0 && style.shadow>0 && !wordPill(style);
          if(boxShadow){
            const offset=assPosition(x+playback.offsetX+shadow.x,lineY+playback.offset+shadow.y,
              x+nextMotion.offsetX+shadow.x,lineY+nextMotion.offset+shadow.y,duration);
            const alpha=assColor('#000000',shadow.opacity*style.backgroundOpacity*style.opacity).slice(2,4);
            const silhouette=line.map(run=>glyphs.get(run)!.plain).join(wordGap);
            const tags='{\\1a&HFF&\\3c'+toBgr(shadow.color)+'\\3a&H'+alpha+'&}';
            events.push('Dialogue: 0,'+from+','+to+','+name+',,0,0,0,,'+offset+fade+scale+tags+silhouette);
          }
          const prefix='Dialogue: '+Number(boxShadow || effects.length>0 || Boolean(rising?.shadow))+','+from+','+to+','+name+',,0,0,0,,';
          const poses=line.map((run,index)=>wordPose(style.arc??0,caption.words?.[run.index]?.style?.tilt??0,index,line.length,fontSize));
          const translations=line.map(run=>[wordPresentation(words[run.index],start),wordPresentation(words[run.index],end)]);
          if(poses.some(pose=>pose.angle || pose.offset) || translations.some(pair=>pair.some(value=>value.x || value.y))){
            const widths=line.map(run=>Array.from(run.text).reduce((sum,char)=>sum+widthInEm(char,style.font)*fontSize+layout.letterSpacing,0));
            const space=fontSize*.3+layout.wordSpacing;
            const total=widths.reduce((sum,width)=>sum+width,0)+space*(line.length-1);
            let left=x-total*(style.alignment==='center'?.5:style.alignment==='right'?1:0);
            poses.forEach((pose,at)=>{
              const center=left+widths[at]/2;
              left+=widths[at]+space;
              if(line[at].index>playback.revealed) return;
              const [before,after]=translations[at];
              const moved=assPosition(x+playback.offsetX+before.x*fontSize,lineY+playback.offset+pose.offset+before.y*fontSize,
                x+nextMotion.offsetX+after.x*fontSize,lineY+nextMotion.offset+pose.offset+after.y*fontSize,duration);
              const origin='{\\org('+Math.round(center)+','+Math.round(lineY+pose.offset)+')\\frz'+(-pose.angle).toFixed(2)+'}';
              const isolated=segments.map((segment,index)=>index===at?segment:'{\\alpha&HFF&}'+glyphs.get(line[index])!.plain+assRevealReset(style)).join(wordGap);
              events.push(prefix+moved+origin+fade+scale+shadowTag+isolated);
            });
          } else events.push(prefix+position+fade+scale+shadowTag+body);
        });
      }
    };
    if(style.decoration==='inkLoop'){
      const ink=inkSize(fontSize,maxWidth);
      const left=x-ink.width*(style.alignment==='center'?.5:style.alignment==='right'?1:0);
      const top=y+lines.length*lineHeight/2+fontSize*.08;
      const drawTime=Math.min(.95,(caption.end-caption.start)*.8);
      const fadeStart=style.transitionOut==='fade'?caption.end-transitionWindow(caption,style):caption.end;
      const edges=new Set([caption.start,caption.end,fadeStart]);
      for(let step=1;step<=24;step++) edges.add(caption.start+drawTime*step/24);
      const holds=[...edges].sort((a,b)=>a-b);
      for(let i=0;i<holds.length-1;i++){
        const start=holds[i],end=holds[i+1];
        const from=clock(start,100,'.'),to=clock(end,100,'.');
        if(from===to) continue;
        const polygon=inkPolygon(inkProgress(caption.start,caption.end,(start+end)/2),ink.width,ink.height);
        if(!polygon.length) continue;
        const drawing=polygon.map(([px,py],index)=>(index?'':'m ')+
          (index===1?'l ':'')+`${Math.round(px*4)} ${Math.round(py*4)}`).join(' ');
        const before=transitionMotion(caption,style,start,height),after=transitionMotion(caption,style,end,height);
        const duration=(Math.round(end*100)-Math.round(start*100))*10;
        const position=assPosition(left+before.offsetX,top+before.offset,left+after.offsetX,top+after.offset,duration);
        const fade=assFade(before.opacity,after.opacity,duration);
        const alpha=assColor('#000000',style.opacity).slice(2,4);
        events.push(`Dialogue: 0,${from},${to},${name},,0,0,0,,${position}${fade}{\\an7\\1c${toBgr(inkColor)}\\1a&H${alpha}&\\bord0\\shad0\\p3}${drawing}{\\p0}`);
      }
    }
    if(singleWord(style)) render(lines,words,y);
    else lines.forEach((line,index)=>{
      if(line.length) render([line],line.flatMap(run=>words[run.index]?[words[run.index]]:[]),y+(index-(lines.length-1)/2)*lineHeight);
    });
  }
  const lines = [
    '[Script Info]', 'ScriptType: v4.00+', 'PlayResX: ' + width, 'PlayResY: ' + height,
    'WrapStyle: 2', 'ScaledBorderAndShadow: yes', '', '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    ...Array.from(styles,([key,name])=>{
      const style:Style=JSON.parse(key);
      const base=writeAssStyle(name,style,width,height,customScales);
      return style.glow || style.depth?[base,writeAssStyle(name+'FX',{...style,backgroundOpacity:0},width,height,customScales)]:[base];
    }).flat(),
    '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  return [...lines,...events].join('\n') + '\n';
}
export function aspectDimensions(width:number,height:number,aspectRatio:Editor['aspectRatio']):[number,number] {
  if(!aspectRatio) return [width,height];
  const [horizontal,vertical]=aspectRatio.split(':').map(Number);
  const ratio=horizontal/vertical;
  return [Math.min(width,height*ratio),Math.min(height,width/ratio)];
}

export function outputDimensions(width: number, height: number, resolution:ExportResolution,maxShortEdge=Infinity) {
  const shortEdge=Math.min(width,height);
  const target=resolution==='original'?shortEdge:resolution==='4k'?2160:Number(resolution);
  const scale=Math.min(target/shortEdge,maxShortEdge/shortEdge,7680/Math.max(width,height));
  return [width,height].map(n => Math.max(2, Math.round(n * scale / 2) * 2)) as [number,number];
}

