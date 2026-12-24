import {describe,expect,it} from 'vitest';
import {captionEmphasisAt,captionSchema,defaultStyle,editorSchema,estimateWordTimings,writeCaptionEmphasis,type Caption} from './editor.ts';
import {addAutoEmphasis,addClipperEmphasis,clearCaptionEmphasis,suggestCaptionEmphasis} from './caption-emphasis.ts';

const cue:Caption={id:'one',start:.121,end:1.345,text:'संज्ञा ४२, test!'};
const timed:Caption={...cue,timingSource:'aligned',words:[
  {text:'संज्ञा',start:.121,end:.481},{text:'४२,',start:.561,end:.823},{text:'test!',start:.923,end:1.345},
]};
const timestamps=({start,end,words}:Caption)=>JSON.stringify({start,end,words:words?.map(item=>[item.start,item.end])});

describe('caption presentation metadata',()=>{
  it('loads legacy cues without adding fields and resolves omitted markers to none',()=>{
    const legacy={captions:[cue],style:defaultStyle};
    expect(JSON.stringify(editorSchema.parse(legacy))).toBe(JSON.stringify(legacy));
    expect(captionEmphasisAt(legacy.captions[0],0,'संज्ञा')).toBe('none');
    expect(captionEmphasisAt(timed,0,'संज्ञा')).toBe('none');
    expect(captionSchema.parse(cue).tag??'none').toBe('none');
  });
  it('round trips independent project metadata with byte-identical timings',()=>{
    const changed:Caption={...timed,...writeCaptionEmphasis(timed,['soft','strong','none']),tag:'escalate',groupingMode:'two-line'};
    const saved=editorSchema.parse({captions:[changed],style:defaultStyle});
    const restored=editorSchema.parse(JSON.parse(JSON.stringify(saved)));
    expect(restored).toEqual(saved);
    expect(timestamps(restored.captions[0])).toBe(timestamps(timed));
    expect(restored.captions[0].words?.map(word=>word.emphasis)).toEqual(['soft','strong','none']);
    expect(restored.captions[0].timingSource).toBe('aligned');
    expect(restored.captions[0].tag).toBe('escalate');
  });
  it('marks manually untimed cues without adding stored word timings',()=>{
    const changed=captionSchema.parse({...cue,...writeCaptionEmphasis(cue,['soft','strong','none']),tag:'callout'});
    expect(timestamps(changed)).toBe(timestamps(cue));
    expect(changed.words).toBeUndefined();
    expect(changed.timingSource).toBeUndefined();
    expect(estimateWordTimings(changed)[0].emphasis).toBe('soft');
    expect(estimateWordTimings(changed).map(word=>[word.start,word.end])).toEqual(estimateWordTimings(cue).map(word=>[word.start,word.end]));
    expect(captionEmphasisAt(changed,0,'different')).toBe('none');
  });
  it('uses deterministic Unicode keywords and numbers while preserving manual choices',()=>{
    const original={...cue,...writeCaptionEmphasis(cue,['strong','none','none'])};
    expect(suggestCaptionEmphasis(original,['संज्ञा','TEST'])).toEqual(['strong','strong','soft']);
    expect(suggestCaptionEmphasis(original,['other'])).toEqual(['strong','strong','none']);
    expect(timestamps(original)).toBe(timestamps(cue));
  });
  it('suggests a meaningful Hinglish word without replacing existing emphasis or timing',()=>{
    const line={...cue,text:'apna ghar kharidane ka sapna'};
    const suggested=addClipperEmphasis(line);
    expect(captionEmphasisAt(suggested,2,'kharidane')).toBe('soft');
    expect(timestamps(suggested)).toBe(timestamps(line));
    const edited={...line,...writeCaptionEmphasis(line,['none','strong'])};
    expect(addClipperEmphasis(edited)).toBe(edited);
    expect(addClipperEmphasis(timed).words?.[1].emphasis).toBe('strong');
    expect(timestamps(addClipperEmphasis(timed))).toBe(timestamps(timed));
    const auto=addAutoEmphasis(line);
    expect(captionEmphasisAt(auto,2,'kharidane')).toBe('soft');
    const cleared=clearCaptionEmphasis(auto);
    expect(captionEmphasisAt(cleared,2,'kharidane')).toBe('none');
    expect(timestamps(cleared)).toBe(timestamps(line));
  });
});
