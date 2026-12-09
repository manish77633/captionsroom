import {describe,expect,it} from 'vitest';
import {defaultStyle,editorSchema,type Caption} from './editor.ts';
import {activeWordIndex, captionPlayback, captionPlaybackWords, captionPresentation, subtitleFile,templateDisplayCues,templateDisplayCueAt} from './subtitles.ts';
import {templateCatalog} from './templates/index.ts';

const tokens=['Demo','क्षेत्र','نمونہ','word','?!','extraordinarylongpropernoun','तत्परता','example','vocabulary','last'];
const cue:Caption={id:'demo',start:.1,end:3.8,text:tokens.join(' '),tag:'callout',timingSource:'manual',words:tokens.map((text,index)=>({
  text,start:.2+index*.34,end:.44+index*.34,emphasis:index===1?'soft':index===2?'strong':'none',
}))};

describe('motion template rendering',()=>{
  it.each(templateCatalog)('$name retains stored captions and selects the saved active word',spec=>{
    const stored=editorSchema.parse({style:defaultStyle,captions:[cue]});
    const before=JSON.stringify(stored.captions);
    let updated=stored;
    for(let i=0;i<50;i++){
      updated=editorSchema.parse({...stored,style:{...stored.style,templateId:templateCatalog[i%templateCatalog.length].id}});
      expect(JSON.stringify(updated.captions)).toBe(before);
    }
    const style={...defaultStyle,templateId:spec.id};
    const groups=templateDisplayCues(style,cue);
    expect(groups.flatMap(group=>group.words)).toEqual(cue.words);
    expect(templateDisplayCues({...style,templateId:null},cue)).toEqual([cue]);
    for(const word of cue.words!){
      const shown=templateDisplayCueAt(groups,word.start);
      const layout=captionPresentation(style,shown,360,640);
      const words=captionPlaybackWords(shown,layout.style);
      expect(words[activeWordIndex(shown,word.start)]?.text).toBe(word.text);
      const rendered=captionPlayback(shown,layout.style,layout.lines,words,word.start,640);
      expect(rendered.current).toBe(activeWordIndex(shown,word.start));
    }
    expect(subtitleFile('ass',{style,captions:[cue]},360,640)).toContain('Dialogue:');
    expect(subtitleFile('ass',{style,captions:[{...cue,text:'',words:undefined}]},360,640)).not.toContain('Dialogue:');
    expect(subtitleFile('srt',{style,captions:[cue]},360,640)).toEqual(subtitleFile('srt',stored,360,640));
  });
});
