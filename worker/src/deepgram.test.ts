import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { DeepgramProvider } from './deepgram.js';
import { createTranscriber, transcriptionEnv } from './transcription-provider.js';
import { language } from '../../shared/editor.js';

const provider=new DeepgramProvider('fixture-key');
const preferences={spoken:'mixed Hindi-English',script:'Roman Hindi'} as const;
let dir:string;
let file:string;
beforeAll(async()=>{
  dir=await mkdtemp(join(tmpdir(),'captionroom-deepgram-'));
  file=join(dir,'audio.wav');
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
  const transcriber=createTranscriber(transcriptionEnv.parse({TRANSCRIPTION_PROVIDER:'deepgram',DEEPGRAM_API_KEY:'fixture-key'}))!;
  const result=await transcriber.transcribe(file,2,{...preferences,target:'Hindi'},signal);
  const [url,options]=send.mock.calls[0];
  expect(new URL(url).searchParams.getAll('language_hint')).toEqual(['hi','en']);
  expect(new URL(url).searchParams.get('language')).toBe('multi');
  expect(send).toHaveBeenCalledTimes(1);
  expect(options).toMatchObject({method:'POST',signal,headers:{'Content-Type':'audio/wav'}});
  expect(result).toMatchObject({timing:'provider-words',usage:{requestId:'fixture-id',audioSeconds:2.4},captions:[
    {text:'woh bol rahi hai.',start:.2,end:.85,timingReview:true,words:[
      {text:'woh',start:.2,end:.35},{text:'bol',start:.41,end:.56},
      {text:'rahi',start:.57,end:.69},{text:'hai.',start:.7,end:.85},
    ]},
    {text:'Match',start:1.8,end:2},
  ]});
});

it.each([
  ['Hindi','Devanagari','hi',null,'वह'],
  ['Hindi','Roman Hindi','hi',null,'woh'],
  ['mr','Roman Hindi','mr',null,'वह'],
  ['pa-IN','original','pa-IN',null,'ਪੰਜਾਬੀ'],
  ['xh','original','multi','xh','Molo'],
] as const)('routes %s with %s output and keeps word timestamps',async(spoken,script,code,hint,expected)=>{
  const word=spoken==='pa-IN'?'ਪੰਜਾਬੀ':spoken==='xh'?'Molo':'वह';
  const send=vi.fn().mockResolvedValue(Response.json({results:{channels:[{alternatives:[
    {transcript:word,words:[{word,start:.2,end:.4}]},
  ]}]}}));
  vi.stubGlobal('fetch',send);
  const result=await provider.transcribe(file,2,language.parse({spoken,script}),new AbortController().signal);
  const params=new URL(send.mock.calls[0][0]).searchParams;
  expect(params.get('language')).toBe(code);
  expect(params.get('language_hint')).toBe(hint);
  expect(result.captions[0].words).toEqual([{text:expected,start:.2,end:.4}]);
});

it('cleans known Roman Hindi names and standalone hundreds without changing word onsets',async()=>{
  const tokens=['दिल्ली,','jayapur','सौ','rupaye','unnis','sau','atthanave'];
  const words=tokens.map((word,index)=>({word,start:index*.25,end:(index+1)*.25,language:'hi'}));
  const send=vi.fn().mockResolvedValue(Response.json({results:{channels:[{alternatives:[{transcript:tokens.join(' '),words}]}]}}));
  vi.stubGlobal('fetch',send);
  const result=await provider.transcribe(file,2,preferences,new AbortController().signal);
  expect(result.captions[0].text).toBe('Delhi, Jaipur 100 rupaye 1998');
  expect(result.captions[0].words?.at(-1)).toEqual({text:'1998',start:1,end:1.75});
  expect(new URL(send.mock.calls[0][0]).searchParams.getAll('keyterm')).toEqual(['Delhi','Jaipur','दिल्ली','जयपुर']);
});

it.each([
  ['teen sau rupaye','300 rupaye'],
  ['चार सौ','400'],
  ['चार सौ पचास रुपये','450 रुपये'],
  ['paanch sau,','500,'],
  ['दो लाख पैंतीस हजार चार सौ छप्पन','235456'],
  ['नौ शंख पाँच करोड़ तीन हजार','900000000050003000'],
  ['तीन दशमलव शून्य पाँच','3.05'],
  ['minus teen sau','-300'],
  ['शून्य नौ आठ सात छह पाँच चार तीन दो एक','0987654321'],
])('formats the timed amount %s',async(input,expected)=>{
  const words=input.split(' ').map((token,index)=>({word:token.replace(/,$/,''),punctuated_word:token,start:index*.2,end:(index+1)*.2,language:'hi'}));
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({results:{channels:[{alternatives:[{transcript:input,words}]}]}})));
  const result=await provider.transcribe(file,3,{spoken:'Hindi',script:'Devanagari'},new AbortController().signal);
  expect(result.captions[0].text).toBe(expected);
  expect(result.captions[0].words?.[0].start).toBe(0);
  expect(result.captions[0].end).toBe(words.at(-1)!.end);
});

it('formats clear amounts in Devanagari and retains native spellings',async()=>{
  const words=['दिल्ली','में','सौ','रुपये।'].map((word,index)=>({word,start:index*.25,end:(index+1)*.25}));
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({results:{channels:[{alternatives:[{transcript:'दिल्ली में सौ रुपये।',words}]}]}})));
  const result=await provider.transcribe(file,2,{spoken:'Hindi',script:'Devanagari'},new AbortController().signal);
  expect(result.captions[0].text).toBe('दिल्ली में 100 रुपये।');
});

it('reports provider throttle status without exposing the provider body',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('provider payload',{status:429})));
  await expect(provider.transcribe(file,2,preferences,new AbortController().signal))
    .rejects.toMatchObject({status:429,message:'Deepgram transcription request failed'});
});

it('uses the explicitly selected provider and requires that provider key',async()=>{
  expect(createTranscriber(transcriptionEnv.parse({GEMINI_API_KEY:'key'}))).toBeDefined();
  expect(createTranscriber(transcriptionEnv.parse({TRANSCRIPTION_PROVIDER:'deepgram',GEMINI_API_KEY:'key'}))).toBeUndefined();
  const deepgram=createTranscriber(transcriptionEnv.parse({TRANSCRIPTION_PROVIDER:'deepgram',DEEPGRAM_API_KEY:'key'}));
  expect(deepgram).toBeDefined();
  await expect(deepgram!.transcribe(file,2,{...preferences,target:'English'},new AbortController().signal))
    .rejects.toThrow('Subtitle translation is currently unavailable');
});
