import {
  captionEmphasisAt,tokenizeCaption,type Caption,type WordEmphasis,
} from './editor.ts';

const normalized=(text:string)=>text.normalize('NFKC').replace(/^\p{P}+|\p{P}+$/gu,'').toLowerCase();

export function suggestCaptionEmphasis(caption:Caption,keywords:readonly string[]):WordEmphasis[] {
  const configured=new Set(keywords.map(normalized).filter(Boolean));
  return tokenizeCaption(caption.text).slice(0,250).map((text,index)=>{
    const current=captionEmphasisAt(caption,index,text);
    if(current!=='none') return current;
    const word=normalized(text);
    if(/^\p{Nd}+(?:[.,:/-]\p{Nd}+)*(?:%|\p{Sc})?$/u.test(word)) return 'strong';
    return configured.has(word)?'soft':'none';
  });
}
