import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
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

export class DeepgramProvider implements TranscriptionProvider {
  constructor(private readonly key:string){}

  async transcribe(audio:string,duration:number,preferences:z.infer<typeof language>,signal:AbortSignal){
    const query=new URLSearchParams({model:'nova-3',language:'multi',punctuate:'true'});
    const hints={auto:[],Hindi:['hi'],English:['en'],'mixed Hindi-English':['hi','en']}[preferences.spoken];
    for(const hint of hints) query.append('language_hint',hint);
    const response=await fetch('https://api.deepgram.com/v1/listen?'+query,{
      method:'POST',headers:{Authorization:'Token '+this.key,'Content-Type':'audio/mpeg'},
      body:await readFile(audio,{signal}),signal,
    });
    if(!response.ok) throw Object.assign(new Error('Deepgram transcription request failed'),{status:response.status});
    const result=responseSchema.parse(await response.json());
    const alternative=result.results.channels[0]?.alternatives[0];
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
    for(const word of alternative?.words??[]){
      const punctuated=word.punctuated_word?.trim();
      const raw=punctuated && /^\S+$/u.test(punctuated)?punctuated:word.word.trim();
      const text=preferences.script==='Roman Hindi'?romanizeHindi(raw):raw;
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
