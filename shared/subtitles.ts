import { captionEmphasisAt, captionFontWeight, tokenizeCaption, estimateWordTimings, type Caption, type CaptionWord, type Editor, type Style } from './editor.ts';
import { getTemplate } from './templates/index.ts';
import { inkColor, inkPolygon, inkProgress, inkSize } from './caption-ink.ts';

export function resolveCaptionStyle(style:Style,caption:Caption):Style {
  const merged={...style,...caption.style};
  if(caption.style?.templateId!==undefined && caption.style.templateId!==style.templateId)
    merged.motionOverrides=caption.style.motionOverrides;
  else if(caption.style?.motionOverrides)
    merged.motionOverrides=[...new Set([...(style.motionOverrides??[]),...caption.style.motionOverrides])];
  return merged;
}

/** Derive display-only groups from persisted words. Each word retains its original interval. */
export function templateDisplayCues(style:Style,caption:Caption):Caption[] {
  const spec=getTemplate(resolveCaptionStyle(style,caption).templateId);
  const words=caption.words;
  if(!spec || caption.translated || !words?.length) return [caption];
  const mode=caption.groupingMode ?? spec.phraseMode;
  const limit=mode==='full'?words.length:mode==='single'?1:spec.maxWordsPerGroup;
  const stack=mode==='two-line'||mode==='stacked'||(mode!=='single'&&mode!=='full'&&['balanced','short-lines'].includes(spec.lineBreakRule));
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

export function templateWordEffect(style:Style,caption:Caption,index:number,active:boolean) {
  const spec=getTemplate(style.templateId);
  const text=caption.words?.[index]?.text ?? tokenizeCaption(caption.text)[index] ?? '';
  const marker=captionEmphasisAt(caption,index,text);
  if(!spec||!marker||marker==='none') return;
  const effect=spec.emphasis[marker];
  return {...effect,color:active?style.highlightColor??effect.color:effect.color};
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
  if(caption.translated){
    if(wordReveal(style) || singleWord(style) || wordPill(style)) style.appearance='phrase';
    style.highlightColor=undefined;
    style.inactiveWordOpacity=1;
  }
  const fontSize=height*style.size/100;
  const letterSpacing=(style.letterSpacing??0)*height/720;
  const x=style.x*width, y=style.y*height;
  const offset=width*.03;
  const available={center:2*Math.min(x-offset,width-x-offset),left:width-x-offset,right:x-offset};
  const maxWidth=Math.max(fontSize,Math.min(width*(spec?.position.safeWidthRatio??.88),available[style.alignment]));
  const capacity=maxWidth/fontSize;
  const lines:GlyphRun[][]=[];
  let index=0;
  for(const paragraph of caption.text.replace(/\r\n?/g,'\n').split('\n')){
    let line:GlyphRun[]=[];
    let used=0;
    for(const {0:token} of paragraph.matchAll(/\S+/gu)){
      const word=style.textCase==='uppercase'?token.toUpperCase():style.textCase==='lowercase'?token.toLowerCase():token;
      const graphemes=Array.from(segmenter.segment(word),part=>part.segment);
      const font=captionRunFont(word,style);
      const emphasisFont=captionRunFont(word,style,true);
      const emphasisScale=Math.max(style.highlightColor?style.emphasisScale??1:1,templateWordEffect(style,caption,index,false)?.scale??1);
      const widthOf=(value:string)=>Math.max(.05,Math.max(widthInEm(value,font),widthInEm(value,emphasisFont)*emphasisScale)*(style.bold?1.08:1)+letterSpacing/fontSize);
      const wordWidth=graphemes.reduce((sum,value)=>sum+widthOf(value),0);
      if(line.length && used+.36+wordWidth>capacity){lines.push(line);line=[];used=0;}
      if(line.length) used+=.36;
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
  return {style,fontSize,letterSpacing,lineHeight:fontSize*(style.lineSpacing??1.08),stroke:style.outline*height/720,shadow:style.shadow*height/720,x,y,maxWidth,lines};
}

export function activeWordIndex(caption:Caption,time:number) {
  return wordIndexAt(caption.words ?? [],time);
}
const wordIndexAt=(words:CaptionWord[],time:number)=>words.findIndex(word=>word.start<=time && time<word.end);
const wordReveal=(style:Style)=>style.appearance==='reveal' || style.appearance==='softReveal';
const wordPill=(style:Style)=>style.appearance==='wordPill';
const wordMotion=(style:Style)=>style.appearance==='wordPop' || style.appearance==='wordSpotlight' || style.appearance==='wordZoom';
const singleWord=(style:Style)=>style.appearance==='word' || wordMotion(style);
const isMotion=(style:Style)=>['fade','rise','drop','float'].includes(style.appearance ?? '');
const entranceDuration=(caption:Caption)=>Math.min(.2,caption.end-caption.start);
const wordEntrance=(word:CaptionWord)=>Math.min(.12,(word.end-word.start)/2);

export function captionWordRevealOpacity(style:Style,word:CaptionWord|undefined,time:number,highlighted=false){
  if(highlighted || style.appearance!=='softReveal' || !word) return 1;
  return Math.max(0,Math.min(1,(time-word.start)/wordEntrance(word)));
}

function transitionWindow(caption:Caption,style:Style){
  return Math.min(style.transitionDuration??.2,(caption.end-caption.start)/3);
}

function transitionMotion(caption:Caption,style:Style,time:number,height:number){
  const window=transitionWindow(caption,style);
  const from=Math.max(0,Math.min(1,1-(time-caption.start)/window));
  const to=Math.max(0,Math.min(1,1-(caption.end-time)/window));
  const progress=Math.max(0,Math.min(1,(time-caption.start-window)/(caption.end-caption.start-2*window)));
  const weight=(effect:Style['transitionIn'])=>(style.transitionIn===effect?from:0)+(style.transitionOut===effect?to:0);
  return {
    opacity:1-weight('fade'),
    scale:(1-.22*weight('zoom'))*(style.transitionHold==='pulse'?1+.1*(1-Math.abs(2*progress-1)):1),
    offset:(weight('up')-weight('down'))*height*.07,
    offsetX:(weight('left')-weight('right'))*height*.07,
  };
}

export function captionPlaybackWords(caption:Caption,style:Style) {
  if(wordReveal(style) || singleWord(style) || wordPill(style)) return caption.words ?? estimateWordTimings(caption);
  return style.highlightColor ? caption.words ?? [] : [];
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
  const wordEntering=active?Math.max(0,Math.min(1,(time-active.start)/wordEntrance(active))):1;
  const motion=transitionMotion(caption,style,time,height);
  const templateMotion=templateMotionAt(reduced?{...style,templateId:null}:style,words,time,height);
  return {
    current,revealed,
    lines:singleWord(style)?lines.map(line=>line.filter(run=>run.index===current)).filter(line=>line.length):lines,
    opacity:templateMotion.opacity*motion.opacity*(style.appearance==='fade' || style.appearance==='float'?entering:1),
    offset:templateMotion.offset+motion.offset+(style.appearance==='wordPop'?(1-wordEntering)*height*.045:style.appearance==='drop'?-(1-entering)*height*.035:
      style.appearance==='rise' || style.appearance==='float'?(1-entering)*height*.035:0),
    offsetX:templateMotion.offsetX+motion.offsetX,
    scale:templateMotion.scale*motion.scale*(style.appearance==='wordZoom'?.72+.28*wordEntering:1),
  };
}
export function captionWordFont(text:string,font:Style['font']) {
  return font!=='Poppins' && /\p{Script=Devanagari}/u.test(text) ? 'Noto Sans Devanagari' : font;
}

export function captionRunFont(text:string,style:Style,active=false) {
  return captionWordFont(text,active && style.highlightColor && style.emphasisFont?style.emphasisFont:style.font);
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
  'Noto Sans Devanagari':1.906,Poppins:1.762,Barlow:1.361,'Barlow Condensed':1.349,
  'Bebas Neue':1.3,'Archivo Black':1.347,Bangers:1.757,Anton:1.7334,'Instrument Serif':1.3,
};
const assFontSize=(font:Style['font'],cssSize:number)=>(cssSize*(fontAssScale[font]??2384/2048)).toFixed(2);
function assFace(style:Style,font=style.font,emphasis=false){
  const weight=captionFontWeight(style,font,emphasis);
  const suffix={500:'Medium',600:'SemiBold',800:'ExtraBold'} as const;
  if(weight===500 || weight===600 || weight===800) return {name:`${font} ${suffix[weight]}`,bold:false};
  return {name:font,bold:weight===700};
}
function writeAssStyle(name:string,s:Style,width:number,height:number) {
  const size=height*s.size/100;
  const stroke=s.outline*height/720, shadow=s.shadow*height/720;
  const lineBox=s.backgroundOpacity>0 && !wordPill(s);
  const fg=assColor(s.color,s.opacity);
  const bg=assColor(s.background,s.backgroundOpacity*s.opacity);
  const edge=lineBox ? bg : assColor(s.outlineColor,s.opacity);
  const align={left:4,center:5,right:6}[s.alignment];
  const face=assFace(s);
  const shadowColor=assColor(s.shadowColor??'#000000',s.shadowOpacity??.5);
  return 'Style: '+[name,face.name,assFontSize(s.font,size),fg,fg,edge,lineBox?bg:shadowColor,
    face.bold?-1:0,s.italic?-1:0,0,0,100,100,(s.letterSpacing??0)*height/720,0,lineBox?3:1,
    lineBox?Math.max(stroke,size*.14):stroke,lineBox?0:shadow,align,0,0,0,1].join(',');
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
  for(const caption of captions.flatMap(cue=>templateDisplayCues(editor.style,cue))){
    const {style,fontSize,lineHeight,stroke,x,y,lines,maxWidth}=captionPresentation(editor.style,caption,width,height);
    const key=JSON.stringify(style);
    const name=styles.get(key) ?? 'Caption'+styles.size;
    if(!styles.has(key)) styles.set(key,name);
    const words=captionPlaybackWords(caption,style);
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
      const withFont=(font:Style['font'],emphasis=false)=>{
        const clean=assText(emphasis?emphasizedText(run.text,style):run.text);
        const underline=emphasis?(style.emphasisUnderline??style.underline):style.underline;
        const styled=underline?`{\\u1}${clean}{\\u0}`:clean;
        const size=emphasis?fontSize*(style.emphasisScale??1):fontSize;
        const runFace=assFace(style,font,emphasis);
        if(size===fontSize && font===style.font && runFace.name===face.name && runFace.bold===face.bold) return styled;
        const setWeight=runFace.bold===face.bold?'':`\\b${Number(runFace.bold)}`;
        const resetWeight=runFace.bold===face.bold?'':`\\b${Number(face.bold)}`;
        return `{\\fn${runFace.name}\\fs${assFontSize(font,size)}${setWeight}}${styled}{\\fn${face.name}\\fs${assFontSize(style.font,fontSize)}${resetWeight}}`;
      };
      return [run,{base:withFont(captionRunFont(run.text,style)),active:withFont(captionRunFont(run.text,style,true),true)}];
    }));
    const render=(rows:GlyphRun[][],timeline:CaptionWord[],rowY:number)=>{
      const edges=new Set([caption.start,caption.end]);
      const decorativeLead=(getTemplate(style.templateId)?.entry.leadMs??0)/1000;
      for(const word of timeline){
        edges.add(word.start);
        if(decorativeLead>0){
          for(const portion of [1,.75,.5,.25]) {
            const lead=word.start-decorativeLead*portion;
            if(lead>caption.start) edges.add(lead);
          }
        }
        if(singleWord(style) || style.highlightColor || wordPill(style)) edges.add(word.end);
        if(wordMotion(style) || style.appearance==='softReveal') edges.add(word.start+wordEntrance(word));
      }
      if(isMotion(style)) edges.add(caption.start+entranceDuration(caption));
      const transition=transitionWindow(caption,style);
      const hasHold=style.transitionHold==='pulse';
      const hasIn=style.transitionIn && style.transitionIn!=='none';
      const hasOut=style.transitionOut && style.transitionOut!=='none';
      if(hasIn || hasHold) edges.add(caption.start+transition);
      if(hasOut || hasHold) edges.add(caption.end-transition);
      if(hasHold) edges.add((caption.start+caption.end)/2);
      const boundaries=[...edges].sort((a,b)=>a-b);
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
          const body=line.map(run=>{
            const glyph=glyphs.get(run)!;
            const effect=templateWordEffect(style,caption,run.index,run.index===playback.current);
            const decorate=(content:string)=>effect?
              '{\\1c'+toBgr(effect.color)+(effect.underline?'\\u1':'')+
                (effect.chip&&effect.border?'\\3c'+toBgr(effect.border)+'\\bord'+Math.max(stroke,fontSize*(effect.chip==='fill'?.14:.07)).toFixed(2):'')+
                '}'+content+'{\\u0}'+colorReset+(effect.chip?pillReset:''):content;
            const base=decorate(glyph.base),active=decorate(glyph.active);
            if(run.index>playback.revealed) return '{\\alpha&HFF&}'+base+revealReset;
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
            if(run.index===playback.current && wordPill(style)) return pillTag+active+colorReset+pillReset;
            return run.index===playback.current && style.highlightColor?'{\\1c'+toBgr(style.highlightColor)+'}'+active+colorReset:dim+base+dimReset;
          }).join(' ');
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
            }).join(' ');
            events.push('Dialogue: 0,'+from+','+to+','+name+'FX,,0,0,0,,'+effectPosition+fade+scale+tags+text);
          }
          events.push('Dialogue: '+Number(effects.length>0)+','+from+','+to+','+name+',,0,0,0,,'+position+fade+scale+shadowTag+body);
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
      const base=writeAssStyle(name,style,width,height);
      return style.glow || style.depth?[base,writeAssStyle(name+'FX',{...style,backgroundOpacity:0},width,height)]:[base];
    }).flat(),
    '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  return [...lines,...events].join('\n') + '\n';
}
export function outputDimensions(width: number, height: number, resolution: 'original'|'720'|'1080') {
  const scale = resolution === 'original' ? 1 : Math.min(Number(resolution) / Math.min(width,height), 7680 / Math.max(width,height));
  return [width,height].map(n => Math.max(2, Math.round(n * scale / 2) * 2)) as [number,number];
}

