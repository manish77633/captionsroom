import { z } from 'zod';
import { DeepgramProvider } from './deepgram.js';
import { GeminiProvider } from './gemini.js';

export const transcriptionEnv=z.object({
  TRANSCRIPTION_PROVIDER:z.enum(['gemini','deepgram']).default('gemini'),
  GEMINI_API_KEY:z.string().trim().optional(),
  GEMINI_TRANSCRIPTION_MODEL:z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  DEEPGRAM_API_KEY:z.string().trim().optional(),
});

export function createTranscriber(env:z.infer<typeof transcriptionEnv>,geminiAttempts?:number){
  if(env.TRANSCRIPTION_PROVIDER==='deepgram'){
    return env.DEEPGRAM_API_KEY?new DeepgramProvider(env.DEEPGRAM_API_KEY):undefined;
  }
  return env.GEMINI_API_KEY?new GeminiProvider(env.GEMINI_API_KEY,env.GEMINI_TRANSCRIPTION_MODEL,geminiAttempts):undefined;
}
