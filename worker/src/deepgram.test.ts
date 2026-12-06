import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { DeepgramProvider } from './deepgram.js';
import { createTranscriber, transcriptionEnv } from './transcription-provider.js';

const provider=new DeepgramProvider('fixture-key');
const preferences={spoken:'mixed Hindi-English',script:'Roman Hindi'} as const;
let dir:string;
let file:string;
beforeAll(async()=>{
  dir=await mkdtemp(join(tmpdir(),'captionroom-deepgram-'));
  file=join(dir,'audio.mp3');
  await writeFile(file,'fixture audio');
});
afterEach(()=>vi.unstubAllGlobals());
afterAll(async()=>{await rm(dir,{recursive:true,force:true});});

it('uses multilingual language hints and keeps native timings through Roman Hindi conversion',async()=>{
  const words=[
    {word:'वह',start:.2,end:.35,confidence:.99},
    {word:'बोल',start:.41,end:.56,confidence:.68},
    {word:'रही',start:.57,end:.69,confidence:.99},
    {word:'है',punctuated_word:'है।',start:.7,end:.85,confidence:.99},
    {word:'Match',start:1.8,end:2.4,confidence:.91},
  ];
  const send=vi.fn().mockResolvedValue(Response.json({
    metadata:{request_id:'fixture-id',duration:2.4},
    results:{channels:[{alternatives:[{transcript:'वह बोल रही है। Match',languages:['hi','en'],words}]}]},
  }));
  vi.stubGlobal('fetch',send);
  const signal=new AbortController().signal;
  const result=await provider.transcribe(file,2,preferences,signal);
  const [url,options]=send.mock.calls[0];
  expect(new URL(url).searchParams.getAll('language_hint')).toEqual(['hi','en']);
  expect(new URL(url).searchParams.get('language')).toBe('multi');
  expect(options).toMatchObject({method:'POST',signal,headers:{'Content-Type':'audio/mpeg'}});
  expect(result).toMatchObject({timing:'provider-words',usage:{requestId:'fixture-id',audioSeconds:2.4},captions:[
    {text:'woh bol rahi hai.',start:.2,end:.85,timingReview:true,words:[
      {text:'woh',start:.2,end:.35},{text:'bol',start:.41,end:.56},
      {text:'rahi',start:.57,end:.69},{text:'hai.',start:.7,end:.85},
    ]},
    {text:'Match',start:1.8,end:2},
  ]});
});

it('reports provider throttle status without exposing the provider body',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('provider payload',{status:429})));
  await expect(provider.transcribe(file,2,preferences,new AbortController().signal))
    .rejects.toMatchObject({status:429,message:'Deepgram transcription request failed'});
});

it('uses the explicitly selected provider and requires that provider key',()=>{
  expect(createTranscriber(transcriptionEnv.parse({GEMINI_API_KEY:'key'}))).toBeDefined();
  expect(createTranscriber(transcriptionEnv.parse({TRANSCRIPTION_PROVIDER:'deepgram',GEMINI_API_KEY:'key'}))).toBeUndefined();
  expect(createTranscriber(transcriptionEnv.parse({TRANSCRIPTION_PROVIDER:'deepgram',DEEPGRAM_API_KEY:'key'})))
    .toBeInstanceOf(DeepgramProvider);
});
