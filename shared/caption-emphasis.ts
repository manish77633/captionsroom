import {
  captionEmphasisAt,tokenizeCaption,writeCaptionEmphasis,type Caption,type WordEmphasis,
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

const commonWords=new Set('the a an to for of in on and or it is are was by with this that you your our can will be has have had but from people hai hain tha thi ho to ka ki ke ko se aur mein me par bhi ek ap aap hum ham yeh ye wo woh us is lekin ya raha rahe jo kya bahut ke liye है हैं का की के को से और में पर भी एक आप हम यह वह या लिए'.split(' '));

export function addClipperEmphasis(caption:Caption):Caption {
  const tokens=tokenizeCaption(caption.text);
  if(tokens.some((word,index)=>captionEmphasisAt(caption,index,word)!=='none')) return caption;
  const marks=suggestCaptionEmphasis(caption,[]);
  if(!marks.includes('strong') && !marks.includes('soft')){
    let best=-1, length=3;
    for(let index=0;index<marks.length;index++){
      const word=normalized(tokens[index]);
      if(commonWords.has(word) || !/\p{L}/u.test(word) || word.length<=length) continue;
      best=index;
      length=word.length;
    }
    if(best<0) return caption;
    marks[best]='soft';
  }
  return {...caption,...writeCaptionEmphasis(caption,marks)};
}

export const addAutoEmphasis = addClipperEmphasis;

export function clearCaptionEmphasis(caption:Caption):Caption {
  const tokens=tokenizeCaption(caption.text);
  if(!tokens.some((word,index)=>captionEmphasisAt(caption,index,word)!=='none')) return caption;
  return {...caption,...writeCaptionEmphasis(caption,tokens.map(()=>'none' as const))};
}
