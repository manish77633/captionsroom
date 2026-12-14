import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { z } from 'zod';
import { captionSchema, language, type Caption, type CaptionWord } from '../../shared/editor.js';
import { romanizeHindi } from '../../shared/roman-hindi.js';
import type { TranscriptionProvider } from './gemini.js';

const responseSchema=z.object({
  metadata:z.object({request_id:z.string().optional(),duration:z.number().optional()}).optional(),
  results:z.object({channels:z.array(z.object({alternatives:z.array(z.object({
    transcript:z.string(),languages:z.array(z.string()).optional(),
    words:z.array(z.object({
      word:z.string(),punctuated_word:z.string().optional(),start:z.number(),end:z.number(),
      confidence:z.number().optional(),language:z.string().optional(),
    })),
  }))}))}),
});
type ProviderWord=z.infer<typeof responseSchema>['results']['channels'][number]['alternatives'][number]['words'][number];
const romanPlaceNames:Readonly<Record<string,string>>={dilli:'Delhi',dillii:'Delhi',delhi:'Delhi',
  jayapur:'Jaipur',jaypur:'Jaipur',jaipur:'Jaipur'};
const romanWord=(text:string)=>romanizeHindi(text).toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'');
const adjacentNumber=/^(?:\d|ek$|do$|teen$|tin$|char$|chaar$|panch$|paanch$|chhah?$|saat$|aath$|nau$|das$|bees$|bis$|tees$|tis$|chalis$|pachas$|pachaas$|sau$|hazaar$|hazar$|lakh$|laakh$|crore$|karod$|dedh$|dhai$|saadhe$)/u;

function cleanRomanWord(text:string,previous:ProviderWord|undefined,next:ProviderWord|undefined){
  const token=romanWord(text);
  const place=Object.hasOwn(romanPlaceNames,token)?romanPlaceNames[token]:undefined;
  const standaloneHundred=token==='sau' && ![previous,next].some(word=>word && adjacentNumber.test(romanWord(word.word)));
  const replacement=place ?? (standaloneHundred?'100':undefined);
  return replacement?text.replace(/[\p{L}\p{N}]+/u,replacement):text;
}

export class DeepgramProvider implements TranscriptionProvider {
  constructor(private readonly key:string){}

  async transcribe(audio:string,duration:number,preferences:z.infer<typeof language>,signal:AbortSignal,
    inspectWords?:(words:ProviderWord[],raw:unknown)=>void){
    const {spoken,script}=preferences;
    const bilingual=spoken==='mixed Hindi-English';
    // These two choices are listed for multilingual mode only.
    const multilingualHint=spoken==='xh' || spoken==='en-CA';
    const code=spoken==='Hindi'?'hi':spoken==='English'?'en':spoken;
    const languageCode=spoken==='auto' || bilingual || multilingualHint?'multi':code;
    const query=new URLSearchParams({model:'nova-3',language:languageCode,punctuate:'true'});
    const hints=bilingual?['hi','en']:multilingualHint?[code]:[];
    for(const hint of hints) query.append('language_hint',hint);
    const roman=script==='Roman Hindi' && (bilingual || spoken==='auto' || code==='hi');
    if(roman){
      for(const place of ['Delhi','Jaipur','दिल्ली','जयपुर']) query.append('keyterm',place);
    }
    const response=await fetch('https://api.deepgram.com/v1/listen?'+query,{
      method:'POST',headers:{Authorization:'Token '+this.key,'Content-Type':extname(audio)==='.wav'?'audio/wav':'audio/mpeg'},
      body:await readFile(audio,{signal}),signal,
    });
    if(!response.ok) throw Object.assign(new Error('Deepgram transcription request failed'),{status:response.status});
    const payload:unknown=await response.json();
    const result=responseSchema.parse(payload);
    const alternative=result.results.channels[0]?.alternatives[0];
    inspectWords?.(alternative?.words??[],payload);
    const captions:Caption[]=[];
    let words:CaptionWord[]=[];
    let review=false;
    let previousEnd=0;
    function finish(){
      if(!words.length) return;
      const parsed=captionSchema.safeParse({id:randomUUID(),start:words[0].start,end:words.at(-1)!.end,
        text:words.map(word=>word.text).join(' '),words,timingSource:'aligned',timingReview:review});
      if(parsed.success) captions.push(parsed.data);
      words=[];
      review=false;
    }
    const providerWords=alternative?.words??[];
    for(const [index,word] of providerWords.entries()){
      const punctuated=word.punctuated_word?.trim();
      const raw=punctuated && /^\S+$/u.test(punctuated)?punctuated:word.word.trim();
      const hindi=code==='hi' || (bilingual || spoken==='auto') && (!word.language || word.language==='hi');
      const display=script==='Roman Hindi' && hindi?romanizeHindi(raw):raw;
      const text=roman?cleanRomanWord(display,providerWords[index-1],providerWords[index+1]):display;
      const start=Math.max(previousEnd,word.start);
      const end=Math.min(duration,word.end);
      if(!/^\S+$/u.test(text) || text.length>500 || end<=start) continue;
      if(words.length && (start-previousEnd>.65 || words.length>=6 ||
        words.map(token=>token.text).join(' ').length+text.length>=500)) finish();
      words.push({text,start,end});
      review ||= start!==word.start || (word.confidence!==undefined && word.confidence<.7);
      previousEnd=end;
      if(words.length>=3 && /[.!?।]$/u.test(text)) finish();
    }
    finish();
    if(alternative?.transcript.trim() && !captions.length) throw new Error('Deepgram returned unusable word timing');
    return {captions,original:alternative?.transcript??'',detectedLanguage:alternative?.languages?.join(', ')??'',
      timing:'provider-words' as const,usage:{requestId:result.metadata?.request_id,audioSeconds:result.metadata?.duration}};
  }
}
