import { describe, expect, it } from 'vitest';
import { defaultStyle, editorSchema, estimateWordTimings, exportedTemplates, splitCaption, splitCaptionAt, templates, type Caption, type Editor } from './editor.js';
import { activeWordIndex, captionBoxMetrics, captionPlayback, captionPlaybackWords, captionPresentation, captionRenderBlocks, captionRunFont, captionWordMotion, editorialWordMotion, glassBackdropMasks, glassWordPaint, outputDimensions, risingGradientSlots, subtitleFile, templateDisplayCues, subjectAccentCue, subtitleLayerFile, templateWordEffect } from './subtitles.js';

it('attributes rendered captions to their project or caption template after style edits',()=>{
  const captions:Caption[]=[
    {id:'one',start:0,end:1,text:'One'},
    {id:'two',start:1,end:2,text:'Two',builtInTemplate:'Soft headline',style:{color:'#ffffff'}},
    {id:'three',start:2,end:3,text:'Three',builtInTemplate:null},
    {id:'four',start:3,end:4,text:' ',builtInTemplate:'Backdrop ghost'},
  ];
  const editor=editorSchema.parse({style:{...defaultStyle,color:'#123456'},builtInTemplate:'Reading focus',captions});
  expect(exportedTemplates(editor)).toEqual(['Reading focus','Soft headline']);
  expect(exportedTemplates({...editor,captions:captions.slice(2)})).toEqual([]);
});

const caption = {id:'a',start:59.9996,end:61.25,text:'नमस्ते <world> {\\pos(0,0)}'};
const editor:Editor = {style:defaultStyle,captions:[caption]};

it('groups glass captions by rows without changing stored timings',()=>{
  const cue:Caption={id:'rows',start:0,end:4,text:'Ek do teen char paanch chhe saat'};
  cue.words=estimateWordTimings(cue);
  const original=structuredClone(cue);
  const style={...templates['Liquid Glass'],displayLayout:'stack3' as const,wordsPerRow:2};
  const groups=templateDisplayCues(style,cue);
  expect(groups.map(c=>c.text)).toEqual(['Ek do\nteen char\npaanch chhe','saat']);
  expect(groups[1].start).toBe(cue.words[6].start);
  expect(captionPresentation(style,groups[0],720,1280).style.glass).toEqual(style.glass);
  expect(glassBackdropMasks({style,captions:[cue]},720,1280)[0].ass.match(/Dialogue:/g)).toHaveLength(2);
  expect(cue).toEqual(original);
});

it('isolates a spotlight word and restarts the stack without moving source timing',()=>{
  const text='Pata nahin Aman kahan rah gaya shaam hone ko aai abhi ye';
  const cue:Caption={id:'stack',start:0,end:6,text};
  cue.words=estimateWordTimings(cue);
  cue.words[3].style={spotlight:true,tilt:15,motionIn:'left'};
  const style={...defaultStyle,displayLayout:'stack4' as const,arc:12};
  const blocks=templateDisplayCues(style,cue);
  expect(blocks.map(group=>group.text)).toEqual(['Pata nahin Aman','kahan','rah gaya shaam\nhone ko aai\nabhi ye']);
  expect(blocks[1].start).toBe(cue.words[3].start);
  expect(blocks[2].start).toBe(cue.words[4].start);
  const ass=subtitleFile('ass',{style,captions:[cue]},720,1280);
  expect(ass).toContain('\\frz-15.00');
  expect(ass).toContain('\\move(');
  expect(subtitleFile('srt',{style,captions:[cue]},720,1280)).toContain(text);
});

it('keeps the full subtitle in front and sends only the timed accent word behind the mask',()=>{
  const style=templates['Head Accent'];
  const cue:Caption={id:'accent',start:0,end:2,text:'Meet Maya outside',subjectAccent:{word:1,x:.65,y:.21,size:12},timingSource:'manual',
    words:[{text:'Meet',start:0,end:.4},{text:'Maya',start:.4,end:.8},{text:'outside',start:.8,end:2}]};
  const project=editorSchema.parse({style,captions:[cue]});
  expect(subjectAccentCue(style,cue)).toMatchObject({text:'Maya',start:.4,end:1,style:{x:.65,y:.21}});
  const front=subtitleLayerFile('front',project,360,640);
  expect(front).toContain('Meet Maya');
  expect(front).toContain('outside');
  const behind=subtitleLayerFile('behind',project,360,640);
  expect(behind).toContain('MAYA');
  expect(behind).not.toContain('outside');
});

it('exports a manual whole-line mask with its own color, box and shadow',()=>{
  const cue:Caption={id:'line-mask',start:1,end:3,text:'Keep this subtitle',
    subjectAccent:{manual:true,word:null,text:'Masked headline',x:.5,y:.22,size:8,
      look:{color:'#123456',background:'#001122',backgroundOpacity:.8,shadow:4,shadowColor:'#445566'}}};
  const project=editorSchema.parse({style:defaultStyle,captions:[cue]});
  expect(subtitleLayerFile('front',project,640,360)).toContain('Keep this subtitle');
  const behind=subtitleLayerFile('behind',project,640,360);
  expect(behind).toContain('MASKED HEADLINE');
  expect(behind).toContain('&H00563412');
  expect(behind).toContain('\\3c&H665544&');
  expect(behind).toContain('00:00:01.00,00:00:03.00');
});

describe('subtitle serialization', ()=>{
  it('capitalizes the first cased letter in layout and ASS without editing the caption',()=>{
    const style=editorSchema.parse({style:{...defaultStyle,size:3,textCase:'sentence'},captions:[]}).style;
    const cue={id:'sentence',start:0,end:2,text:'“age jo iPhone”'};
    const layout=captionPresentation(style,cue,1080,1920);
    expect(layout.lines.flat().map(word=>word.text)).toEqual(['“Age','jo','iPhone”']);
    const project={style,captions:[cue]};
    expect(subtitleFile('ass',project,1080,1920)).toContain('“Age jo iPhone”');
    expect(subtitleFile('srt',project,1080,1920)).toContain(cue.text);
  });
  it('keeps all Glass words in the row and emits a separately fading rounded blur mask',()=>{
    const style=templates['Liquid Glass'];
    const captions=[{id:'glass',start:0,end:3,text:'All these words start dim'}];
    const [cue]=captionRenderBlocks(style,captions);
    expect(cue.words).toHaveLength(5);
    expect(cue.end).toBeCloseTo(1.85);
    expect(glassWordPaint(style,style.glass,cue.words?.[1],0)).toEqual({color:'#918b7c',opacity:.5});
    expect(glassWordPaint(style,style.glass,cue.words?.[1],.48)).toEqual({color:'#ffffff',opacity:1});
    const [mask]=glassBackdropMasks({captions,style},1080,1920);
    expect(mask.blur).toBe(14);
    expect(mask.ass).toContain('\\fad(100,100)\\p3');
    expect(subtitleFile('ass',{captions,style},1080,1920)).toContain('Figtree Medium');
  });
  it('pairs consecutive Rising Words cues without changing the source transcript',()=>{
    const style=templates['Rising Words, 2 lines'];
    const captions=[{id:'a',start:0,end:2,text:'One, two three four.'},
      {id:'b',start:2,end:4,text:'Five six seven eight'},
      {id:'c',start:5,end:7,text:'Final row stands alone'}];
    const [pair,tail]=captionRenderBlocks(style,captions);
    expect(pair.text).toBe('One, two three four.\nFive six seven eight');
    expect(pair.words?.map(word=>Math.round(word.start*1000))).toEqual([0,420,700,980,2000,2280,2560,2840]);
    expect(pair.end).toBeCloseTo(3.98);
    expect(tail.text).toBe(captions[2].text);
    const layout=captionPresentation(style,pair,1080,1920);
    expect(layout.lines.map(line=>line.length)).toEqual([4,4]);
    expect(layout.fontSize).toBeCloseTo(49.68);
    expect(new Set([...risingGradientSlots(style,layout.lines,layout.fontSize,layout.lineHeight).values()].map(slot=>slot.color)).size).toBe(2);
    expect(editorialWordMotion(pair.words?.[0],.26,.38,style.risingWords).opacity).toBe(1);
    const ass=subtitleFile('ass',{style,captions},1080,1920);
    expect(ass).toContain('Instrument Serif');
    expect(ass).toContain('\\blur8');
    expect(subtitleFile('srt',{style,captions},1080,1920)).toContain('00:00:02,000 --> 00:00:04,000');
  });
  it('keeps Editorial Word Rise centered and exports timed word entrances',()=>{
    const style=templates['Editorial Word Rise'];
    const cue={id:'editorial',start:0,end:3,text:'Keep the earlier words still',
      words:['Keep','the','earlier','words','still'].map((text,index)=>({text,start:index*.3,end:(index+1)*.3}))};
    const [line]=templateDisplayCues(style,cue);
    const layout=captionPresentation(style,line,1080,1920);
    expect(layout.fontSize).toBeCloseTo(79.92);
    expect(layout.letterSpacing).toBeCloseTo(-3.1968);
    expect(layout.y).toBeCloseTo(1190.4);
    const before=captionPlayback(line,style,layout.lines,line.words!,.29,1920);
    const after=captionPlayback(line,style,layout.lines,line.words!,.31,1920);
    expect(after.lines).toEqual(before.lines);
    expect([before.revealed,after.revealed]).toEqual([0,1]);
    expect(editorialWordMotion(cue.words[1],.3)).toEqual({opacity:0,offset:.5,scale:.85,blur:2});
    expect(editorialWordMotion(cue.words[1],.7)).toEqual({opacity:1,offset:0,scale:1,blur:0});
    const ass=subtitleFile('ass',{style,captions:[cue]},1080,1920);
    expect(ass).toContain('Instrument Serif');
    expect(ass).toContain('\\fscy85.00\\blur2.00');
    expect(ass).toContain('0:00:01.90');
  });
  it('retains customized motion caption text and layout in the export',()=>{
    const cue={id:'motion',start:0,end:2,text:'Updated caption'};
    const project=editorSchema.parse({captions:[cue],style:{...defaultStyle,
      templateId:'karaoke-sweep',x:.65,y:.75,color:'#123456',motionOverrides:['x','y','color']}});
    const result=captionPresentation(project.style,cue,720,1280);
    expect(result.style).toMatchObject({templateId:'karaoke-sweep',color:'#123456'});
    expect([result.x,result.y]).toEqual([468,960]);
    const ass=subtitleFile('ass',project,720,1280);
    result.lines.forEach((line,index)=>{
      const y=Math.round(result.y+(index-(result.lines.length-1)/2)*result.lineHeight);
      expect(ass).toContain('{\\pos(468,'+y+')}'+line.map(word=>word.text).join(' '));
    });
  });
  it('rolls timestamp rounding across minutes', ()=>{
    expect(subtitleFile('srt',editor,1080,1920)).toContain('00:01:00,000 --> 00:01:01,250');
  });
  it('preserves Hindi and encodes VTT markup as text', ()=>{
    const file=subtitleFile('vtt',editor,1080,1920);
    expect(file).toMatch(/^WEBVTT\n\n/);
    expect(file).toContain('नमस्ते &lt;world&gt;');
  });
  it('adds the intended ASS anchor and neutralizes caption override text', ()=>{
    const file=subtitleFile('ass',editor,1080,1920);
    const layout=captionPresentation(defaultStyle,caption,1080,1920);
    expect(file).toContain('PlayResY: 1920');
    expect(file).toContain('{\\pos(540,'+Math.round(layout.y-(layout.lines.length-1)/2*layout.lineHeight)+')}नमस्ते');
    expect(file).not.toContain('{\\pos(0,0)}');
  });
  it('keeps portrait and landscape output dimensions proportional and encoder-compatible', ()=>{
    expect(outputDimensions(1080,1920,'720')).toEqual([720,1280]);
    expect(outputDimensions(1920,1080,'720')).toEqual([1280,720]);
    expect(outputDimensions(701,501,'original')).toEqual([702,502]);
    expect(outputDimensions(100,4000,'1080')).toEqual([192,7680]);
  });
  it('serializes editable project data to a versioned JSON document',()=>{
    expect(JSON.parse(subtitleFile('json',editor,1080,1920))).toEqual({
      version:1,width:1080,height:1920,...editor,
    });
  });
  it('rejects overlapping sequences and duplicate IDs', ()=>{
    expect(editorSchema.safeParse({...editor,captions:[caption,{...caption,id:'b',start:60,end:65}]}).success).toBe(false);
    expect(editorSchema.safeParse({...editor,captions:[caption,{...caption,start:62,end:65}]}).success).toBe(false);
    expect(editorSchema.safeParse(editor).success).toBe(true);
  });
  it('uses the same explicit line breaks and per-caption anchor for mixed script',()=>{
    const cue={id:'mixed',start:0,end:4,text:'Hello नमस्ते\nKal phir milte hain',style:{x:.33,y:.4,alignment:'left' as const}};
    const layout=captionPresentation(defaultStyle,cue,360,640);
    const exported=subtitleFile('ass',{style:defaultStyle,captions:[cue]},360,640);
    layout.lines.forEach((line,index)=>{
      const y=Math.round(layout.y+(index-(layout.lines.length-1)/2)*layout.lineHeight);
      expect(exported).toContain('{\\pos(119,'+y+')}'+line.map(word=>word.text).join(' '));
    });
  });
  it('highlights at measured word boundaries and leaves gaps unhighlighted',()=>{
    const timed:Caption={id:'mixed',start:0,end:2.5,text:'Hello नमस्ते',timingSource:'manual',
      words:[{text:'Hello',start:.25,end:1},{text:'नमस्ते',start:1.25,end:2}],
      style:{highlightColor:'#00ff00',font:'DejaVu Sans'}};
    expect(activeWordIndex(timed,1)).toBe(-1);
    expect(activeWordIndex(timed,1.25)).toBe(1);
    const events=subtitleFile('ass',{style:defaultStyle,captions:[timed]},720,1280).split('\n').filter(line=>line.startsWith('Dialogue:'));
    expect(events).toHaveLength(5);
    expect(events[1]).toContain('{\\1c&H00FF00&}Hello');
    expect(events[2]).not.toContain('\\1c');
    expect(events[3]).toMatch(/\{\\1c&H00FF00&\}\{\\fnNoto Sans Devanagari\\fs[\d.]+\}नमस्ते/);
  });
  it('shares word reveal and single-word intervals between playback and ASS',()=>{
    const cue:Caption={id:'appear',start:0,end:2,text:'Hello नमस्ते',timingSource:'manual',
      words:[{text:'Hello',start:.25,end:1},{text:'नमस्ते',start:1.25,end:1.75}]};
    const style={...defaultStyle,appearance:'reveal' as const};
    const {lines}=captionPresentation(style,cue,720,1280);
    const words=captionPlaybackWords(cue,style);
    expect(captionPlayback(cue,style,lines,words,.2,1280).revealed).toBe(-1);
    expect(captionPlayback(cue,style,lines,words,1.1,1280).revealed).toBe(0);
    const reveal=subtitleFile('ass',{style,captions:[cue]},720,1280);
    expect(reveal).toContain('00:00:00.25,00:00:01.25');
    expect(reveal).toContain('Hello {\\alpha&HFF&}नमस्ते');
    const single={...style,appearance:'word' as const};
    expect(captionPlayback(cue,single,lines,words,1.1,1280).lines).toEqual([]);
    expect(captionPlayback(cue,single,lines,words,1.25,1280).lines.flat().map(run=>run.text)).toEqual(['नमस्ते']);
    const events=subtitleFile('ass',{style:single,captions:[cue]},720,1280).split('\n').filter(line=>line.startsWith('Dialogue:'));
    expect(events).toHaveLength(2);
    expect(events[0]).toMatch(/00:00:00\.25,00:00:01\.00.*Hello$/);
    expect(events[1]).toMatch(/00:00:01\.25,00:00:01\.75.*नमस्ते$/);
    expect(captionPlaybackWords({...cue,words:undefined},single).map(word=>word.start)).toEqual([0,1]);
  });
  it('preserves editable text and timing when styling word case, underline, and emphasis font',()=>{
    const cue:Caption={id:'type',start:0,end:2,text:'Hello नमस्ते',timingSource:'manual',
      words:[{text:'Hello',start:.1,end:.75},{text:'नमस्ते',start:1,end:1.75}]};
    const style={...defaultStyle,textCase:'uppercase' as const,underline:true,highlightColor:'#00ff00',emphasisFont:'DejaVu Serif' as const};
    const runs=captionPresentation(style,cue,720,1280).lines.flat();
    expect(runs.map(({text,index})=>[text,index])).toEqual([['HELLO',0],['नमस्ते',1]]);
    expect(captionRunFont(runs[0].text,style,true)).toBe('DejaVu Serif');
    expect(captionRunFont(runs[1].text,style,true)).toBe('Noto Sans Devanagari');
    const ass=subtitleFile('ass',{style,captions:[cue]},720,1280);
    expect(ass).toMatch(/00:00:00\.10,00:00:00\.75.*\{\\fnDejaVu Serif\\fs[\d.]+\}\{\\u1\}HELLO\{\\u0\}/);
    expect(subtitleFile('srt',{style,captions:[cue]},720,1280)).toContain('Hello नमस्ते');
  });
  it('splits by word limit without losing manual timings or style',()=>{
    const cue:Caption={id:'c',start:0,end:5,text:'Hello दोस्त see you',style:{color:'#00ff00'},timingSource:'manual',
      words:[{text:'Hello',start:.2,end:.5},{text:'दोस्त',start:.6,end:1.1},{text:'see',start:3,end:3.5},{text:'you',start:4,end:4.5}]};
    const grouped=splitCaption(cue,{maxWords:2},()=> 'd');
    expect(grouped.map(({id,start,end,text,style})=>({id,start,end,text,style}))).toEqual([
      {id:'c',start:0,end:1.1,text:'Hello दोस्त',style:cue.style},
      {id:'d',start:3,end:5,text:'see you',style:cue.style},
    ]);
    const pasted=splitCaptionAt(cue,2,()=> 'e');
    expect(pasted.map(({start,end})=>[start,end])).toEqual([[0,2],[2,5]]);
    expect(editorSchema.safeParse({style:defaultStyle,captions:pasted}).success).toBe(true);
  });
  it('validates word boundaries against editable text and cue timing',()=>{
    const caption:Caption={id:'a',start:0,end:.1,text:'A B C',timingSource:'estimated',
      words:estimateWordTimings({start:0,end:.1,text:'A B C'})};
    expect(editorSchema.safeParse({style:defaultStyle,captions:[caption]}).success).toBe(true);
    expect(editorSchema.safeParse({style:defaultStyle,captions:[{...caption,text:'A B D'}]}).success).toBe(false);
    expect(splitCaption(caption,{maxWords:1},()=> 'b')).toHaveLength(1);
  });
  it('supports wordPill active-word pill tags and wordZoom scale playback in ASS',()=>{
    const cue:Caption={id:'motion',start:0,end:2,text:'Every word',timingSource:'manual',
      words:[{text:'Every',start:.1,end:.9},{text:'word',start:1,end:1.8}]};
    const pillStyle={...defaultStyle,appearance:'wordPill' as const,background:'#48a680',backgroundOpacity:.96};
    const pillAss=subtitleFile('ass',{style:pillStyle,captions:[cue]},720,1280);
    expect(pillAss).toContain('Style: Caption0,Noto Sans Devanagari,');
    expect(pillAss).toContain(',0,0,1,');
    expect(pillAss).toContain('{\\3c&H80A648&\\bord');

    const zoomStyle={...defaultStyle,appearance:'wordZoom' as const};
    const {lines}=captionPresentation(zoomStyle,cue,720,1280);
    const words=captionPlaybackWords(cue,zoomStyle);
    expect(captionPlayback(cue,zoomStyle,lines,words,.1,1280).scale).toBeCloseTo(.72);
    expect(captionPlayback(cue,zoomStyle,lines,words,.25,1280).scale).toBeCloseTo(1);
    const zoomAss=subtitleFile('ass',{style:zoomStyle,captions:[cue]},720,1280);
    expect(zoomAss).toContain('{\\fscx72\\fscy72\\t(0,120,\\fscx100\\fscy100)}');

    expect(editorSchema.safeParse({style:templates['Backdrop ghost'],captions:[cue]}).success).toBe(true);
    const backdropAss=subtitleFile('ass',{style:templates['Backdrop ghost'],captions:[cue]},720,1280);
    expect(backdropAss).toContain('Style: Caption0,Barlow Condensed ExtraBold,');
    expect(backdropAss).toContain('&H8CFFFFFF');
    expect(backdropAss).toContain('{\\pos(360,458)}');
  });
  it('clears stale untimedWordStyles when splitting a caption while preserving word styles',()=>{
    const styled:Caption={id:'split-style',start:0,end:4,text:'One two three four',
      untimedWordStyles:[{index:2,text:'three',style:{scale:1.4}}]};
    const parts=splitCaption(styled,{maxWords:2},()=>'split-2');
    expect(parts).toHaveLength(2);
    expect(parts[0].untimedWordStyles).toBeUndefined();
    expect(parts[1].untimedWordStyles).toBeUndefined();
    expect(parts[1].words?.[0].style).toEqual({scale:1.4});
  });
  it('supports customizable background box dimensions and the four new kinetic templates',()=>{
    const cue:Caption={id:'kinetic',start:0,end:3,text:'Welcome to Kalakar studio',timingSource:'manual',
      words:[
        {text:'Welcome',start:0,end:.6},
        {text:'to',start:.6,end:1.1},
        {text:'Kalakar',start:1.1,end:2.0,emphasis:'soft'},
        {text:'studio',start:2.0,end:3.0,emphasis:'strong',style:{background:'#1e293b',underline:true}},
      ]};
    for(const name of ['Clean Box Sweep','Clean Rise','Editorial Hero','Kinetic Glow'] as const){
      const preset=templates[name];
      expect(editorSchema.safeParse({style:preset,captions:[cue]}).success).toBe(true);
      const layout=captionPresentation(preset,cue,1080,1920);
      expect(layout.style.appearance).toBe(preset.appearance);
      const words=captionPlaybackWords(cue,layout.style);
      expect(words).toHaveLength(4);
      const motion=captionWordMotion(layout.style,words[2],1.2,true);
      expect(motion).toBeDefined();
      expect(subtitleFile('ass',{style:preset,captions:[cue]},1080,1920)).toContain('Dialogue:');
    }
    const hero=templates['Editorial Hero'];
    expect(templateWordEffect(hero,cue,2,false)).toMatchObject({color:'#ef4444',marker:'soft'});
    expect(captionRunFont('Kalakar',hero,true)).toBe('Anton');
    const boxed={...defaultStyle,templateId:'minimal-clean' as const,background:'#123456',backgroundOpacity:.9,
      boxPaddingX:.6,boxPaddingY:.3,boxRadius:.4,
      motionOverrides:['background' as const,'backgroundOpacity' as const,'boxPaddingX' as const,'boxPaddingY' as const,'boxRadius' as const]};
    const resolved=captionPresentation(boxed,cue,1080,1920);
    expect(resolved.style).toMatchObject({background:'#123456',backgroundOpacity:.9,boxPaddingX:.6,boxPaddingY:.3,boxRadius:.4});
    expect(captionBoxMetrics(resolved.style,50)).toEqual({padX:30,padY:15,radius:20});
  });
});
