import express from 'express';
import { constants, createReadStream, createWriteStream } from 'node:fs';
import { access, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { captionWordSchema, defaultStyle, editorSchema, estimateWordTimings, exportSettings, language, splitCaption } from '../../shared/editor.js';
import {clipDurationError,exportAllowed,exportPolicies,renderFrameRate} from '../../shared/export-policy.js';
import { randomUUID,timingSafeEqual } from 'node:crypto';
import {localRenderAccessHeader,startLocalRenderAccess} from './local-render-access.js';
import { localPreviewAudioMaxBytes, localPreviewAudioMaxMiB, localPreviewMaxBytes as maxVideoBytes, localPreviewMaxMiB } from '../../shared/local-preview.js';
import { createTranscriber, SubtitleTranslationError, transcriptionEnv } from '../../worker/src/transcription-provider.js';
import { aspectDimensions, emojiOverlays, hasBehindSubjectCaptions, outputDimensions } from '../../shared/subtitles.js';
import { parseCustomFont } from '../../shared/custom-font.js';
import { audioInputOptions, renderArguments, runMedia, speechCleanupFilter, transcriptionAudio, videoInputOptions, writeCaptionRenderFiles, type ExtraOverlay } from '../../worker/src/media.js';
import { copyCaptionFonts } from '../../worker/src/caption-fonts.js';
import { localGeminiQuota } from './local-gemini-quota.js';
import { maxSpeechWavBytes, readSpeechWav } from '../../shared/browser-speech.js';
import { BufferSource, Input, OGG } from 'mediabunny';

const metadataSchema=exportSettings.extend({
  omitAudio:z.boolean().optional(),
  cleanAudio:z.boolean().optional(),
  speed:z.number().min(.5).max(2).default(1),
  editor:editorSchema,
});
const ffmpeg=process.env.FFMPEG_PATH || 'ffmpeg';
let renderAccess:Buffer|undefined;
let nvencAvailable:Promise<boolean>|undefined;
const ffprobe=process.env.FFPROBE_PATH || 'ffprobe';
const alignmentPython=resolve(process.env.LOCAL_ALIGNMENT_PYTHON || (process.platform==='win32'?'.venv-whisperx/Scripts/python.exe':'.venv-whisperx/bin/python'));
const alignmentScript=resolve('worker/align-local.py');
const emojiScript=resolve('worker/render-emojis.py');
const maskScript=resolve('worker/mask-subject.py');
const port=z.coerce.number().int().min(1).max(65535).parse(process.env.LOCAL_PREVIEW_PORT || 5001);
const origins=new Set((process.env.LOCAL_PREVIEW_ORIGINS || 'http://127.0.0.1:3000,http://localhost:3000').split(',').map(v=>v.trim()));
const app=express();
app.disable('x-powered-by');
let rendering=false;
let renderProgress:{id:string;stage:'preparing'|'rendering'|'finalizing';percent?:number}|undefined;
const transcription=transcriptionEnv.parse(process.env);
const useDeepgram=transcription.TRANSCRIPTION_PROVIDER==='deepgram';
const mockTranscription=process.env.CAPTIONROOM_ADAPTER_MODE==='mock';
const transcriber=mockTranscription?undefined:createTranscriber(transcription,1);
const geminiQuota=localGeminiQuota(useDeepgram?'.env.preview-deepgram-usage.json':'.env.preview-usage.json',
  z.coerce.number().int().min(0).max(100000).parse(process.env.LOCAL_GEMINI_DAILY_LIMIT ?? 10),
  z.coerce.number().int().min(0).max(3600).parse(process.env.LOCAL_GEMINI_COOLDOWN_SECONDS ?? 60));

function sendQuotaLimit(res:express.Response,usage:ReturnType<typeof geminiQuota.usage>){
  if(usage.retryAfterSeconds) res.set('Retry-After',String(usage.retryAfterSeconds));
  res.status(429).json({error:usage.remaining===0?'Today’s local caption budget is used. It resets at midnight Pacific time.':
    'Caption generation is cooling down. Try again when Generate subtitles is available.'});
}

function requireLocalOrigin(req:express.Request,res:express.Response,next:express.NextFunction) {
  if (!req.headers.origin || !origins.has(req.headers.origin)) {
    res.status(403).json({error:'Open the editor on the configured local frontend origin.'});
    return;
  }
  next();
}

function allowLocalRequest(_req:express.Request,res:express.Response,next:express.NextFunction) {
  if (rendering) {
    res.status(429).json({error:'Wait for the current local export or transcription to finish.'});
    return;
  }
  rendering=true;
  res.once('close',()=>{rendering=false;});
  next();
}

app.get('/api/local-preview/health',(_req,res)=>res.json({available:true,maxVideoBytes}));
app.get('/api/local-preview/generation-usage',(_req,res)=>{
  res.set('Cache-Control','no-store').json({configured:Boolean(transcriber)||mockTranscription,...geminiQuota.usage()});
});
function requireEditorAccess(req:express.Request,res:express.Response,next:express.NextFunction){
  const access=Buffer.from(req.get(localRenderAccessHeader)??'');
  if(!renderAccess || access.length!==renderAccess.length || !timingSafeEqual(access,renderAccess)){
    res.status(401).json({error:'Open a signed-in project to use this service.'});return;
  }
  next();
}
app.post('/api/local-preview/transcribe',requireLocalOrigin,requireEditorAccess,allowLocalRequest,(req,res,next)=>{
  if(!transcriber&&!mockTranscription){res.status(503).json({error:'Caption generation is currently unavailable.'});return;}
  const adminUnrestricted=req.get('X-Admin-Unrestricted')==='1';
  const usage=geminiQuota.usage();
  if(!mockTranscription && !adminUnrestricted && (usage.remaining===0 || usage.retryAfterSeconds)){sendQuotaLimit(res,usage);return;}
  next();
},(req,res,next)=>express.raw({type:['application/octet-stream','audio/wav','audio/ogg'],
  limit:req.is('audio/ogg')?8*1024**2:req.is('audio/wav')?maxSpeechWavBytes:maxVideoBytes,inflate:false})(req,res,next),async(req,res)=>{
  const preferences=language.safeParse({spoken:req.query.spoken,script:req.query.script,target:req.query.target});
  if(!preferences.success || !Buffer.isBuffer(req.body) || !req.body.length){
    res.status(400).json({error:'Choose a supported video and valid language options.'});return;
  }
  const abort=new AbortController();
  const timer=setTimeout(()=>abort.abort(),120_000);
  res.once('close',()=>abort.abort());
  let directory:string|undefined;
  let audioReady=false;
  try {
    directory=await mkdtemp(join(tmpdir(),'captionroom-transcribe-'));
    const opus=Boolean(req.is('audio/ogg'));
    const browserAudio=opus || Boolean(req.is('audio/wav'));
    let duration=0;
    let validTracks=false;
    if(opus){
      using input=new Input({source:new BufferSource(req.body),formats:[OGG]});
      const tracks=await input.getTracks();
      const track=tracks[0];
      if(tracks.length===1 && track.isAudioTrack() && await track.getCodec()==='opus' && await track.getNumberOfChannels()===1){
        duration=await input.computeDuration([track]);
        validTracks=true;
      }
    } else if(browserAudio){
      const wav=readSpeechWav(req.body);
      duration=wav?.duration??0;
      validTracks=Boolean(wav);
    } else {
      await writeFile(join(directory,'source.media'),req.body,{signal:abort.signal});
      const info=JSON.parse(await runMedia(ffprobe,['-v','error',...videoInputOptions,
        '-show_entries','stream=codec_type:format=duration','-of','json','source.media'],directory,abort.signal));
      duration=Number(info.format?.duration);
      validTracks=['video','audio'].every(codec=>info.streams?.some((stream:{codec_type:string})=>stream.codec_type===codec));
    }
    const adminUnrestricted=req.get('X-Admin-Unrestricted')==='1';
    const maxAllowedDuration=adminUnrestricted?36000:900;
    if(!Number.isFinite(duration) || duration<=0 || duration>maxAllowedDuration || !validTracks){
      res.status(422).json({error:'Choose a video with an audio track that is 15 minutes or shorter.'});return;
    }
    const seconds=Math.ceil(duration);
    if(!adminUnrestricted){
      const clipLimit=Number(req.get('X-Clip-Limit-Seconds')??900);
      const durationError=clipDurationError(duration,clipLimit);
      if(durationError){res.status(422).json({error:durationError});return;}
      const allowance=req.get('X-Generation-Allowance-Seconds');
      if(allowance!==undefined && seconds>Number(allowance)){
        res.status(429).json({error:'This video exceeds your remaining monthly generation allowance.'});return;
      }
    }
    const audio=transcriptionAudio(useDeepgram);
    const audioName=opus?'speech.ogg':browserAudio?'speech.wav':audio.name;
    if(browserAudio) await writeFile(join(directory,audioName),req.body,{signal:abort.signal});
    else await runMedia(ffmpeg,['-nostdin','-v','error',...videoInputOptions,'-i','source.media',
      ...audio.args,'-t',String(duration),audioName],directory,abort.signal);
    audioReady=true;
    abort.signal.throwIfAborted();
    if(mockTranscription){
      const cue={id:randomUUID(),start:0,end:Math.min(duration,4),text:'Demo User के नमूना captions'};
      if(cue.end<.05) {res.status(422).json({error:'Choose a longer demo clip.'});return;}
      res.set('Cache-Control','no-store').json({mode:'MOCK',generationSeconds:seconds,captions:[{
        ...cue,words:estimateWordTimings(cue),timingSource:'estimated',timingReview:true,
      }]});
      return;
    }
    if(!adminUnrestricted){
      const limit=geminiQuota.start();
      if(limit){sendQuotaLimit(res,limit);return;}
    }
    const result=await transcriber!.transcribe(join(directory,audioName),duration,preferences.data,abort.signal);
    abort.signal.throwIfAborted();
    if(!result.captions.length){
      res.status(422).json({error:'No clear speech was found in this video.'});return;
    }
    if(preferences.data.target && preferences.data.target!==preferences.data.spoken){
      geminiQuota.complete();
      res.set('Cache-Control','no-store').json({captions:result.captions,generationSeconds:seconds});
      return;
    }
    const timed=result.captions.map(caption=>{
      if(caption.words) return caption;
      return {...caption,words:estimateWordTimings(caption),timingSource:'estimated' as const,timingReview:true};
    });
    const phrases=timed.flatMap(caption=>splitCaption(caption,{maxWords:6},randomUUID));
    const editor=editorSchema.safeParse({style:defaultStyle,captions:phrases});
    geminiQuota.complete();
    res.set('Cache-Control','no-store').json({generationSeconds:seconds,captions:editor.success?editor.data.captions:timed,
      phraseTimingFallbacks:result.captions.filter(caption=>!caption.words).length});
  } catch(error) {
    if(error instanceof SubtitleTranslationError){
      if(!res.destroyed) res.status(error.status).json({error:error.message});
      return;
    }
    const status=(error as {status?:unknown})?.status;
    if(status===429){
      try {geminiQuota.pause(120);} catch {console.warn('Could not save the Gemini cooldown.');}
      if(!res.destroyed) res.set('Retry-After',String(geminiQuota.usage().retryAfterSeconds)).status(429).json({
        error:'Caption generation is busy. Wait for the cooldown and try again.'});
      return;
    }
    if(error instanceof z.ZodError) console.warn('Invalid transcription response fields',error.issues.map(issue=>issue.path.join('.')));
    else console.warn('Local transcription failed',error instanceof Error?error.name:'Unknown error',
      typeof (error as {status?:unknown})?.status==='number'?(error as {status:number}).status:undefined);
    if(res.destroyed) return;
    if(abort.signal.aborted){res.status(504).json({error:'Subtitle generation timed out. Your local caption budget is unchanged.'});return;}
    if(status===503){res.status(503).json({error:'Caption generation is temporarily unavailable. Try again after the cooldown.'});return;}
    if(status===401 || status===403){res.status(502).json({error:'Caption generation is currently unavailable.'});return;}
    res.status(audioReady?502:422).json({error:audioReady?
      'Could not generate usable captions. Try again or select a shorter clip.':
      'The editor could not read the video audio. Try an MP4 with an AAC audio track.'});
  } finally {
    clearTimeout(timer);
    if(directory) await rm(directory,{recursive:true,force:true}).catch(()=>console.error('Could not clean up temporary transcription media.'));
  }
});
app.get('/api/local-preview/render-progress/:id',(req,res)=>{
  res.set('Cache-Control','no-store');
  if(!renderProgress || req.params.id!==renderProgress.id){res.sendStatus(404);return;}
  res.json(renderProgress);
});

app.post('/api/local-preview/align',requireLocalOrigin,allowLocalRequest,async(_req,res,next)=>{
  if(!await access(alignmentPython).then(()=>true,()=>false)){
    res.status(503).json({error:'Audio sync is currently unavailable.'});return;
  }
  next();
},express.raw({type:'multipart/form-data',limit:maxVideoBytes+2*1024**2,inflate:false}),async(req,res)=>{
  const abort=new AbortController();
  const timer=setTimeout(()=>abort.abort(),12*60_000);
  res.once('close',()=>abort.abort());
  let directory:string|undefined;
  try{
    const contentType=req.get('Content-Type');
    if(!contentType || !Buffer.isBuffer(req.body)){
      res.status(400).json({error:'Send a video and existing captions for alignment.'});return;
    }
    const form=await new Request('http://localhost',{method:'POST',headers:{'Content-Type':contentType},
      body:req.body as Buffer<ArrayBuffer>}).formData();
    const speech=form.get('speech'),source=speech??form.get('video'),settings=form.get('settings');
    if(!(source instanceof File) || !source.size || source.size>(speech?maxSpeechWavBytes:maxVideoBytes) || typeof settings!=='string' || settings.length>1_000_000){
      res.status(400).json({error:'Choose a supported video and valid captions.'});return;
    }
    const input=z.object({editor:editorSchema,spoken:language.shape.spoken}).parse(JSON.parse(settings));
    const captions=input.editor.captions;
    if(!captions.some(cue=>cue.text.trim())){res.status(400).json({error:'Add or generate captions before fixing sync.'});return;}
    directory=await mkdtemp(join(tmpdir(),'captionroom-align-'));
    let duration:number;
    if(speech){
      const bytes=new Uint8Array(await source.arrayBuffer());
      const wav=readSpeechWav(bytes);
      if(!wav){res.status(422).json({error:'Could not read browser speech samples for alignment.'});return;}
      duration=wav.duration;
      await writeFile(join(directory,'audio.wav'),bytes,{signal:abort.signal});
    } else {
      await pipeline(source.stream(),createWriteStream(join(directory,'source.media')),{signal:abort.signal});
      const info=JSON.parse(await runMedia(ffprobe,['-v','error',...videoInputOptions,'-show_entries','stream=codec_type:format=duration','-of','json','source.media'],directory,abort.signal));
      duration=Number(info.format?.duration);
      if(!Number.isFinite(duration) || duration<=0 || duration>900 || !info.streams?.some((stream:{codec_type:string})=>stream.codec_type==='audio')){
        res.status(422).json({error:'Choose a video with an audio track that is 15 minutes or shorter.'});return;
      }
      await runMedia(ffmpeg,['-nostdin','-v','error',...videoInputOptions,'-i','source.media','-map','0:a:0','-vn',
        '-af','aresample=async=1:first_pts=0','-ar','16000','-ac','1','-c:a','pcm_s16le','-t',String(duration),'audio.wav'],directory,abort.signal);
    }
    await writeFile(join(directory,'editor.json'),JSON.stringify({duration,captions}));
    const spoken=input.spoken==='Hindi'?'hi':input.spoken==='English'?'en':'auto';
    await runMedia(alignmentPython,[alignmentScript,'audio.wav','editor.json','aligned.json',spoken,process.env.LOCAL_ALIGNMENT_MODEL || 'small'],
      directory,abort.signal,undefined,{killWindowsTree:true});
    const aligned=z.array(z.array(captionWordSchema).min(1).max(250).nullable()).length(captions.length)
      .parse(JSON.parse(await readFile(join(directory,'aligned.json'),'utf8')));
    const next=editorSchema.parse({...input.editor,captions:captions.map((cue,index)=>{
      const words=aligned[index];
      return words?{...cue,start:words[0].start,end:words.at(-1)!.end,words,timingSource:'aligned',timingReview:false}:
        {...cue,timingReview:cue.timingSource==='aligned' || cue.timingSource==='manual'?cue.timingReview??false:Boolean(cue.text.trim())};
    })});
    res.set('Cache-Control','no-store').json({captions:next.captions});
  }catch(error){
    if(res.destroyed) return;
    console.warn('Local audio alignment failed',error instanceof Error?error.message:'Unknown error');
    res.status(abort.signal.aborted?504:422).json({error:abort.signal.aborted?'Audio alignment timed out. Try a shorter video.':
      'Audio alignment could not complete. Try again with a video that has clear speech.'});
  }finally{
    clearTimeout(timer);
    if(directory) await rm(directory,{recursive:true,force:true}).catch(()=>console.warn('Could not clean up local alignment media.'));
  }
});

app.post('/api/local-preview/waveform',requireLocalOrigin,
  express.raw({type:'application/octet-stream',limit:maxVideoBytes,inflate:false}),async(req,res)=>{
  const duration=z.coerce.number().positive().max(900).safeParse(req.query.duration);
  if(!duration.success || !Buffer.isBuffer(req.body) || !req.body.length){
    res.status(400).json({error:'Choose a local video to read its waveform.'});return;
  }
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),45_000);
  res.once('close',()=>controller.abort());
  let directory:string|undefined;
  try{
    directory=await mkdtemp(join(tmpdir(),'captionroom-waveform-'));
    const {signal}=controller;
    await writeFile(join(directory,'source.media'),req.body,{signal});
    const rate=4000;
    await runMedia(ffmpeg,['-nostdin','-v','error',...videoInputOptions,'-i','source.media','-map','0:a:0','-vn',
      '-af','aresample=async=1:first_pts=0','-ar',String(rate),'-ac','1','-t',String(duration.data),
      '-f','s16le','peaks.pcm'],directory,signal);
    const samples=await readFile(join(directory,'peaks.pcm'),{signal});
    const peaks=Array<number>(2400).fill(0);
    const samplesPerPeak=duration.data*rate/peaks.length;
    for(let i=0;i+1<samples.length;i+=2){
      const bucket=Math.floor(i/2/samplesPerPeak);
      if(bucket>=peaks.length) break;
      peaks[bucket]=Math.max(peaks[bucket],Math.abs(samples.readInt16LE(i))/32768);
    }
    res.set('Cache-Control','no-store').json({peaks});
  }catch{
    if(!res.destroyed) res.status(422).json({error:'Could not read the video audio waveform.'});
  }finally{
    clearTimeout(timer);
    if(directory) await rm(directory,{recursive:true,force:true}).catch(()=>console.warn('Could not clean up waveform media.'));
  }
});

app.post('/api/local-preview/clean-audio',requireLocalOrigin,allowLocalRequest,
  express.raw({type:'application/octet-stream',limit:maxVideoBytes,inflate:false}),async(req,res)=>{
  if(!Buffer.isBuffer(req.body) || !req.body.length){
    res.status(400).json({error:'Choose a video with an audio track.'});return;
  }
  const controller=new AbortController();
  const {signal}=controller;
  const timer=setTimeout(()=>controller.abort(),300_000);
  res.once('close',()=>controller.abort());
  let directory:string|undefined;
  try {
    directory=await mkdtemp(join(tmpdir(),'captionroom-clean-audio-'));
    await writeFile(join(directory,'source.media'),req.body,{signal});
    const info=JSON.parse(await runMedia(ffprobe,['-v','error',...videoInputOptions,'-show_entries',
      'stream=codec_type,codec_name,width,height:format=duration','-of','json','source.media'],directory,signal)) as {
      format?:{duration?:string};streams?:{codec_type:string;codec_name:string;width:number;height:number}[];
    };
    const picture=info.streams?.find(stream=>stream.codec_type==='video');
    const duration=Number(info.format?.duration);
    if(!picture || !Number.isFinite(duration) || duration<=0 || duration>900 || picture.width*picture.height>4096*2160 ||
      !info.streams?.some(stream=>stream.codec_type==='audio')){
      res.status(422).json({error:'Choose a video up to 15 minutes with an audio track.'});return;
    }
    const videoCodec=picture.codec_name==='h264'?['-c:v','copy']:['-c:v','libx264','-threads','2','-preset','ultrafast','-pix_fmt','yuv420p'];
    const output=join(directory,'clean.mp4');
    await runMedia(ffmpeg,['-nostdin','-v','error',...videoInputOptions,'-i','source.media','-map','0:V:0','-map','0:a:0',
      ...videoCodec,'-af',speechCleanupFilter,'-c:a','aac','-b:a','192k','-movflags','+faststart','clean.mp4'],directory,signal);
    const {size}=await stat(output);
    res.type('video/mp4').set('Cache-Control','no-store').set('Content-Length',String(size));
    await pipeline(createReadStream(output),res);
  } catch {
    if(!res.headersSent && !res.destroyed) res.status(signal.aborted?504:422).json({error:signal.aborted?
      'Audio cleanup timed out. Try a shorter video.':'The editor could not clean this audio track.'});
  } finally {
    clearTimeout(timer);
    if(directory) await rm(directory,{recursive:true,force:true}).catch(()=>console.warn('Could not clean up audio enhancement media.'));
  }
});

app.post('/api/local-preview/replace-audio',requireLocalOrigin,allowLocalRequest,
  express.raw({type:'multipart/form-data',limit:maxVideoBytes+1024**2,inflate:false}),async(req,res)=>{
  const controller=new AbortController();
  const {signal}=controller;
  const timer=setTimeout(()=>controller.abort(),300_000);
  res.once('close',()=>controller.abort());
  let directory:string|undefined;
  try{
    const contentType=req.headers['content-type'];
    if(!contentType || !Buffer.isBuffer(req.body)){res.sendStatus(400);return;}
    const input=new Uint8Array(req.body.buffer,req.body.byteOffset,req.body.byteLength) as Uint8Array<ArrayBuffer>;
    const form=await new Request('http://localhost',{method:'POST',headers:{'Content-Type':contentType},body:input}).formData();
    const video=form.get('video'), audio=form.get('audio');
    if(!(video instanceof File) || !video.size || video.size>maxVideoBytes ||
      !(audio instanceof File) || !audio.size || audio.size>localPreviewAudioMaxBytes || video.size+audio.size>maxVideoBytes){
      res.status(400).json({error:`Choose an audio file up to ${localPreviewAudioMaxMiB} MiB and keep the combined upload under ${localPreviewMaxMiB} MiB.`});return;
    }
    directory=await mkdtemp(join(tmpdir(),'captionroom-replace-audio-'));
    await writeFile(join(directory,'source.media'),new Uint8Array(await video.arrayBuffer()),{signal});
    await writeFile(join(directory,'audio.media'),new Uint8Array(await audio.arrayBuffer()),{signal});
    const info=JSON.parse(await runMedia(ffprobe,['-v','error',...videoInputOptions,'-select_streams','V:0','-show_entries',
      'stream=codec_name,width,height:format=duration','-of','json','source.media'],directory,signal)) as {
      format?:{duration?:string};streams?:{codec_name:string;width:number;height:number}[];
    };
    const picture=info.streams?.[0], duration=Number(info.format?.duration);
    if(!picture || !Number.isFinite(duration) || duration<=0 || duration>900 || picture.width*picture.height>4096*2160){
      res.status(422).json({error:'Choose a supported video up to 15 minutes.'});return;
    }
    const videoCodec=picture.codec_name==='h264'?['-c:v','copy']:['-c:v','libx264','-threads','2','-preset','ultrafast','-pix_fmt','yuv420p'];
    await runMedia(ffmpeg,['-nostdin','-v','error',...videoInputOptions,'-i','source.media',
      ...audioInputOptions,'-i','audio.media','-map','0:V:0','-map','1:a:0',
      ...videoCodec,'-af','aresample=async=1:first_pts=0,apad','-t',String(duration),'-c:a','aac','-b:a','192k','-movflags','+faststart','replacement.mp4'],directory,signal);
    const output=join(directory,'replacement.mp4');
    const {size}=await stat(output);
    if(size>maxVideoBytes){res.status(422).json({error:'The combined video exceeds the local preview size limit.'});return;}
    res.type('video/mp4').set('Cache-Control','no-store').set('Content-Length',String(size));
    await pipeline(createReadStream(output),res);
  } catch {
    if(!res.headersSent && !res.destroyed) res.status(signal.aborted?504:422).json({error:signal.aborted?
      'Audio import timed out. Try a shorter video.':'Could not read the audio file. Try MP3, WAV, AAC, FLAC, or Ogg.'});
  } finally {
    clearTimeout(timer);
    if(directory) await rm(directory,{recursive:true,force:true}).catch(()=>console.warn('Could not clean up audio import media.'));
  }
});

app.post('/api/local-preview/subject-mask',requireLocalOrigin,allowLocalRequest,async(_req,res,next)=>{
  if(!await access(alignmentPython).then(()=>true,()=>false)){
    res.status(503).json({error:'Install the local Python runtime (.venv-whisperx) to generate subject masks.'});return;
  }
  next();
},express.raw({type:'application/octet-stream',limit:maxVideoBytes,inflate:false}),async(req,res)=>{
  if(!Buffer.isBuffer(req.body) || !req.body.length){
    res.status(400).json({error:'Send a video file to generate its subject mask.'});return;
  }
  const abort=new AbortController();
  const timer=setTimeout(()=>abort.abort(),10*60_000);
  res.once('close',()=>abort.abort());
  let directory:string|undefined;
  try {
    directory=await mkdtemp(join(tmpdir(),'captionroom-mask-'));
    await writeFile(join(directory,'source.media'),req.body,{signal:abort.signal});
    const info=JSON.parse(await runMedia(ffprobe,['-v','error',...videoInputOptions,
      '-show_entries','stream=codec_type:format=duration','-of','json','source.media'],directory,abort.signal));
    const duration=Number(info.format?.duration);
    if(!Number.isFinite(duration) || duration<=0 || duration>900 ||
      !info.streams?.some((stream:{codec_type:string})=>stream.codec_type==='video')){
      res.status(422).json({error:'Choose a valid video up to 15 minutes for subject masking.'});return;
    }
    const output=join(directory,'mask.mp4');
    await runMedia(alignmentPython,[maskScript,ffmpeg,ffprobe,'source.media',output,resolve('storage/mask-models')],
      directory,abort.signal,undefined,{killWindowsTree:true});
    await access(output,constants.R_OK);
    const {size}=await stat(output);
    res.type('video/mp4').set('Cache-Control','no-store').set('Content-Length',String(size));
    await pipeline(createReadStream(output),res);
  } catch(error) {
    if(res.destroyed || res.headersSent) return;
    console.warn('Subject mask generation failed',error instanceof Error?error.message:'Unknown error');
    res.status(abort.signal.aborted?504:422).json({error:abort.signal.aborted?
      'Subject mask generation timed out. Try a shorter clip.':'Could not generate subject mask for this video.'});
  } finally {
    clearTimeout(timer);
    if(directory) await rm(directory,{recursive:true,force:true}).catch(()=>console.warn('Could not clean up mask directory.'));
  }
});

app.post('/api/local-preview/render',requireLocalOrigin,requireEditorAccess,allowLocalRequest,
  express.raw({type:'multipart/form-data',limit:maxVideoBytes+64*1024**2,inflate:false}),async(req,res)=>{
    const abort=new AbortController();
    const id=req.get('X-Render-Id');
    const report=(stage:'preparing'|'rendering'|'finalizing',percent?:number)=>{
      if(id && z.uuid().safeParse(id).success && !abort.signal.aborted) renderProgress={id,stage,percent};
    };
    const timer=setTimeout(()=>abort.abort(),5*60_000);
    res.once('close',()=>abort.abort());
    report('preparing');
    let directory:string|undefined;
    try {
      const contentType=req.headers['content-type'];
      if(!Buffer.isBuffer(req.body) || !contentType) {
        res.status(400).json({error:'Send a multipart request with a video and caption settings.'});
        return;
      }
      const form=await new Request('http://localhost',{method:'POST',headers:{'Content-Type':contentType},
        body:new Uint8Array(req.body.buffer,req.body.byteOffset,req.body.byteLength) as Uint8Array<ArrayBuffer>}).formData();
      const video=form.get('video'), metadata=form.get('settings'), audio=form.get('audio');
      if(!(video instanceof File) || video.size===0 || video.size>maxVideoBytes || typeof metadata!=='string' || metadata.length>1_000_000) {
        res.status(400).json({error:`Choose a video up to ${localPreviewMaxMiB} MiB and valid caption settings.`});
        return;
      }
      if(audio!==null && (!(audio instanceof File) || !audio.size || audio.size>localPreviewAudioMaxBytes || video.size+audio.size>maxVideoBytes)){
        res.status(400).json({error:`Choose an audio file up to ${localPreviewAudioMaxMiB} MiB and keep the combined upload under ${localPreviewMaxMiB} MiB.`});
        return;
      }
      const parsed=metadataSchema.parse(JSON.parse(metadata));
      const tier=z.enum(['free','web-creator','web-studio']).optional().parse(req.get('X-Export-Tier'));
      const policy=tier?exportPolicies[tier]:undefined;
      if(tier && !exportAllowed(tier,parsed)){
        res.status(403).json({error:'These MP4 export settings require a higher plan'});return;
      }
      directory=await mkdtemp(join(tmpdir(),'captionroom-local-'));
      await writeFile(join(directory,'source.media'),new Uint8Array(await video.arrayBuffer()),{signal:abort.signal});
      const info=JSON.parse(await runMedia(ffprobe,[
        '-v','error',...videoInputOptions,'-select_streams','V:0','-show_streams','-show_format','-of','json','source.media',
      ],directory,abort.signal)) as {streams?:{width:number;height:number;avg_frame_rate?:string;side_data_list?:{rotation?:number}[];tags?:{rotate?:string}}[];format?:{duration?:string}};
      const videoStream=info.streams?.[0], duration=Number(info.format?.duration);
      if(!videoStream || !Number.isFinite(duration) || duration<=0 || duration>900 ||
        videoStream.width<2 || videoStream.height<2 || videoStream.width*videoStream.height>4096*2160 ||
        parsed.editor.captions.some(caption=>caption.end>duration+.05)) {
        res.status(400).json({error:'Choose a supported video up to 15 minutes and keep captions inside its duration.'});
        return;
      }
      const rotation=videoStream.side_data_list?.[0]?.rotation ?? Number(videoStream.tags?.rotate || 0);
      const clipLimit=Number(req.get('X-Clip-Limit-Seconds')??900);
      const durationError=clipDurationError(Math.max(duration,duration/parsed.speed),clipLimit);
      if(durationError){res.status(422).json({error:durationError});return;}
      const [rate, divisor]=videoStream.avg_frame_rate?.split('/').map(Number)??[];
      const outputFps=renderFrameRate(parsed.fps,divisor?rate/divisor:0,policy?.maxFps,parsed.speed);
      const portraitTurn=Math.abs(rotation)%180===90;
      const frame=aspectDimensions(portraitTurn?videoStream.height:videoStream.width,
        portraitTurn?videoStream.width:videoStream.height,parsed.editor.aspectRatio);
      const [width,height]=outputDimensions(...frame,parsed.resolution,policy?.maxShortEdge);
      const replacementAudio=audio instanceof File?{file:'audio.media',duration}:undefined;
      if(replacementAudio && audio instanceof File)
        await writeFile(join(directory,replacementAudio.file),new Uint8Array(await audio.arrayBuffer()),{signal:abort.signal});
      const glassBlurLevels=await writeCaptionRenderFiles(directory,parsed.editor,width,height);
      await copyCaptionFonts(directory);
      const workDir=directory;
      const customFonts=form.getAll('customFont');
      for(const fontFile of customFonts){
        if(!(fontFile instanceof File) || !fontFile.size || fontFile.size>5*1024**2) continue;
        const bytes=new Uint8Array(await fontFile.arrayBuffer());
        let meta;
        try {meta=parseCustomFont(bytes,fontFile.name);}
        catch(err){res.status(400).json({error:err instanceof Error?err.message:'Invalid custom font file.'});return;}
        const safeName=`custom-${randomUUID().slice(0,8)}.${meta.ext}`;
        await writeFile(join(workDir,'caption-fonts',safeName),bytes,{signal:abort.signal});
      }
      let subjectMask:string|undefined;
      const maskUpload=form.get('subjectMask');
      const hasBehind=hasBehindSubjectCaptions(parsed.editor);
      if(maskUpload instanceof File && maskUpload.size>0 && maskUpload.size<=maxVideoBytes && hasBehind){
        subjectMask='subject-mask.mp4';
        await writeFile(join(workDir,subjectMask),new Uint8Array(await maskUpload.arrayBuffer()),{signal:abort.signal});
      }
      const overlays:ExtraOverlay[]=[];
      const emojis=emojiOverlays(parsed.editor,width,height);
      if(emojis.length && await access(alignmentPython).then(()=>true,()=>false)){
        const manifest=emojis.map((item,idx)=>({emoji:item.emoji,size:item.size,file:join(workDir,`emoji-${idx}.png`)}));
        await writeFile(join(workDir,'emojis.json'),JSON.stringify(manifest),'utf8');
        await runMedia(alignmentPython,[emojiScript,'emojis.json'],workDir,abort.signal,undefined,{killWindowsTree:true});
        emojis.forEach((item,idx)=>overlays.push({
          file:`emoji-${idx}.png`,start:item.start,end:item.end,
          x:item.x-item.size/2,y:item.y-item.size/2,width:item.size,height:item.size,kind:'emoji',
        }));
      }
      for(const cue of parsed.editor.captions){
        if(!cue.broll) continue;
        const asset=form.get(`broll:${cue.broll.id}`);
        if(!(asset instanceof File) || !asset.size || asset.size>60*1024**2) continue;
        const rawExt=asset.name.split('.').pop()?.toLowerCase()??'';
        const allowedExt=cue.broll.kind==='video'
          ? (['mp4','mov','webm','m4v','mkv'].includes(rawExt)?rawExt:'mp4')
          : (['png','jpg','jpeg','webp','gif'].includes(rawExt)?rawExt:'png');
        const fileName=`broll-${cue.broll.id.replace(/[^A-Za-z0-9_-]/g,'')}.${allowedExt}`;
        await writeFile(join(workDir,fileName),new Uint8Array(await asset.arrayBuffer()),{signal:abort.signal});
        if(cue.broll.mode==='cutaway'){
          overlays.push({file:fileName,start:cue.broll.start,end:cue.broll.end,x:0,y:0,width,height,kind:cue.broll.kind});
        } else {
          const w=Math.max(48,Math.round(width*(cue.broll.scale??.38)));
          const h=Math.max(48,Math.round(height*(cue.broll.scale??.38)));
          const cx=width*(cue.broll.x??.5),cy=height*(cue.broll.y??.3);
          overlays.push({
            file:fileName,start:cue.broll.start,end:cue.broll.end,
            x:Math.max(0,Math.min(width-w,cx-w/2)),y:Math.max(0,Math.min(height-h,cy-h/2)),
            width:w,height:h,kind:cue.broll.kind,
          });
        }
      }
      report('rendering',0);
      const renderDirectory=directory;
      const extras={subjectMask,hasBehind,overlays,reframe:Boolean(parsed.editor.aspectRatio)};
      const render=(gpu:boolean)=>runMedia(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-y',...videoInputOptions,
        ...renderArguments('source.media',width,height,parsed.quality,true,parsed.omitAudio,parsed.cleanAudio,parsed.editor.video,parsed.speed,glassBlurLevels,replacementAudio,outputFps,gpu,extras)],renderDirectory,abort.signal,
        seconds=>report('rendering',Math.max(0,Math.min(99,Math.floor(seconds*parsed.speed/duration*100)))));
      const eligible=parsed.quality!=='maximum' && width>=256 && height>=256 && Math.max(width,height)<=4096;
      if(eligible) nvencAvailable??=runMedia(ffmpeg,['-nostdin','-v','error','-f','lavfi','-i','color=s=256x256',
        '-frames:v','1','-c:v','h264_nvenc','-f','null','-'],directory,AbortSignal.timeout(5000)).then(()=>true,()=>false);
      const gpu=eligible && await nvencAvailable===true;
      try {await render(gpu);}
      catch(error){
        if(!gpu || abort.signal.aborted || !(error instanceof Error) || !/nvenc|cuda/i.test(error.message)) throw error;
        report('rendering',0);
        await render(false);
      }
      report('finalizing');
      const result=join(directory,'render.mp4');
      await access(result,constants.R_OK);
      const {size}=await stat(result);
      res.attachment('captionroom-export.mp4').type('video/mp4').set('Cache-Control','no-store').set('Content-Length',String(size));
      await pipeline(createReadStream(result),res);
    } catch(error) {
      if(!res.headersSent && !res.destroyed) {
        const invalid=error instanceof SyntaxError || error instanceof z.ZodError;
        console.error('Preview render failed',error instanceof Error?error.message:'Unknown error');
        res.status(abort.signal.aborted?504:invalid?400:422).json({error:abort.signal.aborted?
          'Export exceeded five minutes. Try 720p at Standard quality or a shorter clip.':
          invalid?'Caption settings are invalid.':'The editor could not render this video. Try 720p at Standard quality or an H.264 MP4 source.'});
      }
    } finally {
      clearTimeout(timer);
      if(renderProgress?.id===id) renderProgress=undefined;
      if(directory) await rm(directory,{recursive:true,force:true}).catch(error=>console.error('Failed to clean up preview media',error));
    }
  });

app.use((error:unknown,_req:express.Request,res:express.Response,next:express.NextFunction)=>{
  if(res.headersSent) {next(error);return;}
  const oversized=(error as {status?:number}).status===413;
  res.status(oversized?413:400).json({error:oversized?`Video exceeds the ${localPreviewMaxMiB} MiB local upload limit.`:'Invalid video upload.'});
});
const server=app.listen(port,'127.0.0.1',()=>{
  void startLocalRenderAccess(port).then(token=>{
    renderAccess=Buffer.from(token);
    console.info('Local FFmpeg renderer listening on 127.0.0.1:'+port);
  }).catch(()=>{
    console.error('Could not initialize local renderer access.');
    server.close();
    process.exitCode=1;
  });
});
