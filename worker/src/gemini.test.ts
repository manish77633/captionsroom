import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GeminiProvider } from './gemini.js';
import { createTranscriber, transcriptionEnv } from './transcription-provider.js';

const {generate}=vi.hoisted(()=>({generate:vi.fn()}));
vi.mock('@google/genai',()=>({
  GoogleGenAI:class { models={generateContent:generate}; },
}));
const provider=new GeminiProvider('test-key','test-model');
const preferences={spoken:'mixed Hindi-English',script:'Roman Hindi'} as const;
let dir:string;
let file:string;
beforeAll(async()=>{
  dir=await mkdtemp(join(tmpdir(),'captionroom-transcript-test-'));
  file=join(dir,'audio.mp3');
  await writeFile(file,'fixture');
});
afterAll(async()=>{await rm(dir,{recursive:true,force:true});});

it('retries blank or missing translations while keeping cue order and timing',async()=>{
  generate.mockResolvedValueOnce({text:JSON.stringify([{index:2,text:'Bye'},{index:0,text:''}])});
  generate.mockResolvedValueOnce({text:JSON.stringify([{index:1,text:'Yes'},{index:0,text:'Hello'}])});
  const captions=['नमस्ते','हाँ','अलविदा'].map((text,index)=>({id:String(index),start:index,end:index+1,text}));
  const result=await provider.translateCaptions(captions,'English',false,new AbortController().signal);
  expect(result.calls).toBe(2);
  expect(JSON.parse(generate.mock.lastCall?.[0].contents).translate).toEqual([
    {index:0,text:'नमस्ते'},{index:1,text:'हाँ'},
  ]);
  expect(result.captions.map(({text,start,end})=>({text,start,end}))).toEqual([
    {text:'Hello',start:0,end:1},{text:'Yes',start:1,end:2},{text:'Bye',start:2,end:3},
  ]);
});

it('translates Deepgram captions to Malayalam and preserves cue timing without source words',async()=>{
  const speech=vi.spyOn(globalThis,'fetch').mockResolvedValueOnce(Response.json({results:{channels:[{alternatives:[
    {transcript:'नमस्ते',words:[{word:'नमस्ते',start:.2,end:.8}]},
  ]}]}}));
  generate.mockResolvedValueOnce({text:'[{"index":0,"text":"നമസ്കാരം"}]',usageMetadata:{totalTokenCount:23}});
  try {
    const transcriber=createTranscriber(transcriptionEnv.parse({
      TRANSCRIPTION_PROVIDER:'deepgram',DEEPGRAM_API_KEY:'test',GEMINI_API_KEY:'test',
    }));
    const result=await transcriber!.transcribe(file,3,{spoken:'Hindi',script:'original',target:'ml'},new AbortController().signal);
    expect(generate.mock.lastCall?.[0].config.systemInstruction).toContain('Malayalam');
    expect(result).toMatchObject({original:'नमस्ते',timing:'provider-segments',usage:{translationCalls:1,totalTokenCount:23}});
    expect(result.captions[0]).toMatchObject({start:.2,end:.8,text:'നമസ്കാരം'});
    expect(result.captions[0].words).toBeUndefined();
  } finally {
    speech.mockRestore();
  }
});

describe('Gemini provider normalization',()=>{
  it('corrects Devanagari captions without changing word timestamps',async()=>{
    generate.mockResolvedValueOnce({text:JSON.stringify({
      original:'वह बोल रही है today',detectedLanguage:'Mixed Hindi-English',segments:[{
        start:0,end:3,text:'वह बोल रही है today',
        words:['वह','बोल','रही','है','today'].map((text,i)=>({text,start:i*.5,end:(i+1)*.5})),
      }],
    })});
    const result=await provider.transcribe(file,3,preferences,new AbortController().signal);
    expect(result.captions[0]).toMatchObject({text:'woh bol rahi hai today',words:[
      {text:'woh',start:0,end:.5},{text:'bol',start:.5,end:1},{text:'rahi',start:1,end:1.5},
      {text:'hai',start:1.5,end:2},{text:'today',start:2,end:2.5},
    ]});
  });
  it('preserves foreign names and emoji in Roman Hindi and ignores standalone formatting marks',async()=>{
    generate.mockResolvedValueOnce({text:JSON.stringify({
      original:'प्रिय Привет CEO 👩‍💻',detectedLanguage:'Mixed',segments:[{
        start:0,end:2,text:'प्रिय \u200d Привет CEO 👩‍💻',
        words:['प्रिय','\u200d','Привет','CEO','👩‍💻'].map((text,i)=>({text,start:i*.3,end:(i+1)*.3})),
      }],
    })});
    const result=await provider.transcribe(file,3,preferences,new AbortController().signal);
    expect(result.captions[0].text).toBe('priya Привет CEO 👩‍💻');
    expect(result.captions[0].words?.map(({text})=>text)).toEqual(['priya','Привет','CEO','👩‍💻']);
    expect(result.captions[0].words?.[1].start).toBe(.6);
  });
  for(const spoken of ['auto','Hindi','English','mixed Hindi-English'] as const){
    it.each(['original','Devanagari','Roman Hindi'] as const)(`keeps the ${spoken} language preference with %s output`,async script=>{
      const text=spoken==='English'?'Check the video.':'वह बोल रही है, team.';
      generate.mockResolvedValueOnce({text:JSON.stringify({
        original:text,detectedLanguage:spoken,segments:[{start:0,end:2,text}],
      })});
      const result=await provider.transcribe(file,3,{spoken,script},new AbortController().signal);
      expect(generate).toHaveBeenLastCalledWith(expect.objectContaining({
        contents:[{role:'user',parts:[expect.anything(),{text:expect.stringContaining(
          `Spoken language preference: ${spoken}. Output script for segments: ${script}`)}]}],
      }));
      expect(result.captions[0].text).toBe(script==='Roman Hindi' && spoken!=='English'?'woh bol rahi hai, team.':text);
    });
  }
  it('preserves the transcript and normalizes clamped, ordered segments before persisting',async()=>{
    generate.mockResolvedValueOnce({text:JSON.stringify({
      original:'नमस्ते everyone',detectedLanguage:'Hindi and English',
      segments:[
        {start:1.5,end:4,text:' everyone '},
        {start:0,end:2,text:'Namaste'},
        {start:5,end:8,text:'Outside clip'},
      ],
    }),usageMetadata:{totalTokenCount:30}});
    const result=await provider.transcribe(file,3,preferences,new AbortController().signal);
    expect(result).toMatchObject({
      original:'नमस्ते everyone',detectedLanguage:'Hindi and English',timing:'estimated-segments',
      captions:[{start:0,end:2,text:'Namaste'},{start:2,end:3,text:'everyone'}],
      usage:{totalTokenCount:30},
    });
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({
      model:'test-model',
      config:expect.objectContaining({responseMimeType:'application/json'}),
      contents:[{role:'user',parts:[
        {inlineData:{mimeType:'audio/mp3',data:'Zml4dHVyZQ=='}},
        {text:expect.stringContaining('Roman Hindi')},
      ]}],
    }));
  });
  it('rejects malformed provider JSON and unusable timing',async()=>{
    const signal=new AbortController().signal;
    generate.mockResolvedValueOnce({text:'incomplete JSON'});
    await expect(provider.transcribe(file,3,preferences,signal)).rejects.toBeInstanceOf(SyntaxError);
    generate.mockResolvedValueOnce({text:JSON.stringify({
      original:'Speech',detectedLanguage:'English',
      segments:[{start:9,end:10,text:'Outside clip'}],
    })});
    await expect(provider.transcribe(file,3,preferences,signal)).rejects.toThrow('Gemini returned unusable timing');
  });
  it('keeps timings when normalized words agree and drops genuinely mismatched word lists',async()=>{
    generate.mockResolvedValueOnce({text:JSON.stringify({
      original:'Hello नमस्ते',detectedLanguage:'Mixed Hindi-English',segments:[
        {start:0,end:1,text:'Hello',words:[{text:'Hello',start:.2,end:.5}]},
        {start:1,end:2,text:'namaste',words:[{text:'नमस्ते',start:1.2,end:1.8}]},
        {start:2,end:3,text:'team',words:[{text:'different',start:2.2,end:2.8}]},
      ],
    })});
    const result=await provider.transcribe(file,3,preferences,new AbortController().signal);
    expect(result).toMatchObject({timing:'estimated-words',captions:[
      {text:'Hello',timingSource:'estimated',words:[{text:'Hello',start:.2,end:.5}]},
      {text:'namaste',timingSource:'estimated',words:[{text:'namaste',start:1.2,end:1.8}]},
      {text:'team'},
    ]});
    expect(result.captions[2].words).toBeUndefined();
  });
});

