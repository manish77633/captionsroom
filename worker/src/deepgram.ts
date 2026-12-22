import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { z } from 'zod';
import { captionSchema, language, type Caption, type CaptionWord } from '../../shared/editor.js';
import { romanizeHindi } from '../../shared/roman-hindi.js';
import {hindiToken,isHindiNumber,parseHindiNumber} from './hindi-numbers.js';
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
const romanPlaceNames:Readonly<Record<string,string>>={dilli:'Delhi',dili:'Delhi',dillii:'Delhi',delhi:'Delhi',
  jayapur:'Jaipur',jaypur:'Jaipur',jaipura:'Jaipur',jaipur:'Jaipur',
  ajamer:'Ajmer',ajmer:'Ajmer',kishanagarh:'Kishangarh',kishangarh:'Kishangarh'};
const hindiPlaceNames:Readonly<Record<string,string>>={dilli:'दिल्ली',dili:'दिल्ली',dillii:'दिल्ली',
  jayapur:'जयपुर',jaypur:'जयपुर',jaipura:'जयपुर'};
const quantityUnit=/^(?:rupay[ea]|rupees?|percent|pratishat|kilometri?|kilometers?|meter|metre|kilo|gram|gaj|feet|foot|log|din|saal|sal)$/u;
const wordText=(word:ProviderWord)=>{
  const punctuated=word.punctuated_word?.trim();
  return punctuated && /^\S+$/u.test(punctuated)?punctuated:word.word.trim();
};
const punctuation=/[^\p{L}\p{M}\p{N}]+$/u;

function normalizeNumbers(words:ProviderWord[],isHindi:(word:ProviderWord)=>boolean){
  const result:ProviderWord[]=[];
  for(let index=0;index<words.length;){
    const first=words[index];
    let end=index;
    while(end<words.length && isHindi(words[end]) && isHindiNumber(words[end].word)){
      if(end>index && (punctuation.test(wordText(words[end-1])) || words[end].start-words[end-1].end>.45)) break;
      end++;
    }
    if(end===index){result.push(first);index++;continue;}
    const group=words.slice(index,end);
    const next=words[end];
    const clear=group.length>1 || quantityUnit.test(hindiToken(next?.word??'')) ||
      (!next && hindiToken(first.word)==='sau');
    const number=clear?parseHindiNumber(group.map(word=>word.word)):undefined;
    if(number!==undefined){
      const last=group.at(-1)!;
      const prefix=wordText(first).match(/^[^\p{L}\p{M}\p{N}]+/u)?.[0]??'';
      const suffix=wordText(last).match(punctuation)?.[0]??'';
      result.push({...first,word:number,punctuated_word:prefix+number+suffix,end:last.end,
        confidence:Math.min(...group.map(word=>word.confidence??1))});
    }else result.push(...group);
    index=end;
  }
  return result;
}

export class DeepgramProvider implements TranscriptionProvider {
  constructor(private readonly key:string,private readonly keyterms:readonly string[] = []){}

  async transcribe(audio:string,duration:number,preferences:z.infer<typeof language>,signal:AbortSignal,
    inspectWords?:(words:ProviderWord[],raw:unknown)=>void){
    return this.transcribeAudio(await readFile(audio,{signal}),
      extname(audio)==='.ogg'?'audio/ogg':extname(audio)==='.wav'?'audio/wav':'audio/mpeg',
      duration,preferences,signal,inspectWords);
  }

  async transcribeAudio(audio:Buffer,contentType:string,duration:number,preferences:z.infer<typeof language>,signal:AbortSignal,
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
    if(roman || code==='hi' || bilingual){
      const places=roman?['Delhi','Jaipur','दिल्ली','जयपुर']:['दिल्ली','जयपुर'];
      for(const place of places) query.append('keyterm',place);
    }
    for(const term of this.keyterms) if(!query.getAll('keyterm').includes(term)) query.append('keyterm',term);
    const response=await fetch('https://api.deepgram.com/v1/listen?'+query,{
      method:'POST',headers:{Authorization:'Token '+this.key,'Content-Type':contentType},
      body:new Uint8Array(audio),signal,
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
    const isHindi=(word:ProviderWord)=>code==='hi' || (bilingual || spoken==='auto') && (!word.language || word.language.startsWith('hi'));
    const providerWords=normalizeNumbers(alternative?.words??[],isHindi);
    for(const word of providerWords){
      const raw=wordText(word);
      const hindi=isHindi(word);
      const display=script==='Roman Hindi' && hindi?romanizeHindi(raw):raw;
      const names=roman?romanPlaceNames:hindiPlaceNames;
      const token=hindiToken(display);
      const place=(roman || hindi) && Object.hasOwn(names,token)?names[token]:undefined;
      const text=place?display.replace(/[\p{L}\p{M}\p{N}]+/u,place):
        hindi?display.replace(/[०-९]/gu,digit=>String(digit.charCodeAt(0)-0x966)):display;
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
