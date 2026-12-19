import { z } from 'zod';
import { DeepgramProvider } from './deepgram.js';
import { GeminiProvider, type TranscriptionProvider } from './gemini.js';
import { transcriptionLanguageOptions } from '../../shared/transcription-languages.js';

export const transcriptionEnv=z.object({
  TRANSCRIPTION_PROVIDER:z.enum(['gemini','deepgram']).default('gemini'),
  GEMINI_API_KEY:z.string().trim().optional(),
  GEMINI_TRANSCRIPTION_MODEL:z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  DEEPGRAM_API_KEY:z.string().trim().optional(),
  DEEPGRAM_KEYTERMS:z.string().optional(),
});

export class SubtitleTranslationError extends Error {
  constructor(message:string,readonly status:number,options?:ErrorOptions){super(message,options);}
}

export function createTranscriber(env:z.infer<typeof transcriptionEnv>,geminiAttempts?:number):TranscriptionProvider|undefined{
  const gemini=env.GEMINI_API_KEY?new GeminiProvider(env.GEMINI_API_KEY,env.GEMINI_TRANSCRIPTION_MODEL,geminiAttempts):undefined;
  const provider=env.TRANSCRIPTION_PROVIDER==='deepgram'
    ? (env.DEEPGRAM_API_KEY?new DeepgramProvider(env.DEEPGRAM_API_KEY,
      (env.DEEPGRAM_KEYTERMS??'').split(',').map(term=>term.trim()).filter(term=>term.length>0 && term.length<=60).slice(0,30)):undefined)
    : gemini;
  if(!provider) return;
  return {async transcribe(audio,duration,preferences,signal){
    const {target,script,spoken}=preferences;
    const romanHinglish=spoken==='mixed Hindi-English' && target==='Hindi' && script==='Roman Hindi';
    if(!target || target===spoken || romanHinglish) return provider.transcribe(audio,duration,preferences,signal);
    if(!gemini) throw new SubtitleTranslationError('Subtitle translation is currently unavailable.',503);
    const result=await provider.transcribe(audio,duration,{spoken,script:'original'},signal);
    if(!result.captions.length) return result;
    const label=transcriptionLanguageOptions.find(option=>option.code===target)?.label??target;
    let translation;
    try {
      translation=await gemini.translateCaptions(result.captions,label,target==='Hindi' && script==='Roman Hindi',signal);
    } catch(error) {
      signal.throwIfAborted();
      const status=(error as {status?:number}|null)?.status;
      const message=status===429?'Translation is busy. Wait a moment before retrying.':
        status===401 || status===403?'Subtitle translation is currently unavailable.':
        status===503?'Subtitle translation is temporarily unavailable. Try again shortly.':
        'Could not complete the translation. Try generating the subtitles again.';
      throw new SubtitleTranslationError(message,status===429 || status===503?status:502,{cause:error});
    }
    const sourceUsage=result.usage as {totalTokenCount?:number}|undefined;
    return {...result,captions:translation.captions,
      timing:result.timing==='provider-words'?'provider-segments':'estimated-segments',
      usage:{...sourceUsage,totalTokenCount:(sourceUsage?.totalTokenCount??0)+translation.totalTokenCount,
        translationCalls:translation.calls}};
  }};
}
