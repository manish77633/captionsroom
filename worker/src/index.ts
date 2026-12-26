import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
import { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import pino from 'pino';
import { z } from 'zod';
import { Project, Processing, User } from '../../shared/db.js';
import {accountStorageUsage,acquireAccountQuota,releaseAccountQuota} from '../../shared/account-storage.js';
import { storageEnv,redisConnection } from '../../shared/config.js';
import { storageClient } from '../../shared/storage.js';
import { editorSchema, exportSettings, exportedTemplates, language, queues, type QueueName } from '../../shared/editor.js';
import { aspectDimensions, outputDimensions } from '../../shared/subtitles.js';
import {clipDurationError,exportPolicies,renderFrameRate,type ExportTier} from '../../shared/export-policy.js';
import { runMedia, download, upload, videoInputOptions, renderArguments, transcriptionAudio, writeCaptionRenderFiles } from './media.js';
import { copyCaptionFonts } from './caption-fonts.js';
import { addAutoEmphasis } from '../../shared/caption-emphasis.js';
import { createTranscriber, transcriptionEnv } from './transcription-provider.js';

const schema=storageEnv.extend({
  ...transcriptionEnv.shape,
  NODE_ENV:z.enum(['development','test','production']).default('development'),
  FFMPEG_PATH:z.string().default('ffmpeg'), FFPROBE_PATH:z.string().default('ffprobe'),
  TEMP_STORAGE_PATH:z.string().default(tmpdir()), TRANSCRIPTION_CONCURRENCY:z.coerce.number().int().min(1).max(8).default(1),
  RENDER_CONCURRENCY:z.coerce.number().int().min(1).max(8).default(1),
});
const parsed=schema.safeParse(process.env);
if(!parsed.success) throw new Error('Invalid worker configuration: '+parsed.error.issues.map(i=>i.path.join('.')).join(', '));
const env=parsed.data;
const log=pino();
const configuredProvider=createTranscriber(env);
if(!configuredProvider) throw new Error('Missing API key for the configured transcription provider.');
const provider=configuredProvider;
const s3=storageClient(env);
const bucket=env.R2_BUCKET_NAME;
const connection={...redisConnection(env.REDIS_URL),maxRetriesPerRequest:null};
const root=resolve(env.TEMP_STORAGE_PATH);
await mkdir(root,{recursive:true});
const startupSignal=AbortSignal.timeout(10000);
const [filters]=await Promise.all([
  runMedia(env.FFMPEG_PATH,['-hide_banner','-filters'],root,startupSignal),
  runMedia(env.FFPROBE_PATH,['-version'],root,startupSignal),
]);
if(!/\bass\s+V->V\b/.test(filters)) throw new Error('FFmpeg must support the libass ass filter');
await mongoose.connect(env.MONGODB_URI);

type Probe={format:{duration:string;format_name:string};streams:Array<{
  codec_type:string;codec_name:string;width?:number;height?:number;avg_frame_rate?:string;
  disposition?:{attached_pic?:number};side_data_list?:Array<{rotation?:number}>;
}>};
async function processRecord(jobId:string,kind:QueueName,attempt:number,maxAttempts:number) {
  const record=await Processing.findOneAndUpdate({_id:jobId,active:true,status:{$ne:'cancelling'}},
    {status:'running',progress:0,$unset:{error:1}},{returnDocument:'after'});
  if(!record) {
    await Processing.updateOne({_id:jobId,status:'cancelling'},{status:'cancelled',active:false});
    return;
  }
  const ctrl=new AbortController();
  const timeout=setTimeout(()=>ctrl.abort(new Error('Processing time limit exceeded')),45*60*1000);
  let checking=false;
  const poll=setInterval(async()=>{
    if(checking) return;
    checking=true;
    try {
      if(await Processing.exists({_id:jobId,status:'cancelling'})) ctrl.abort();
    } catch { log.warn({job:jobId},'Cancellation check unavailable'); }
    finally { checking=false; }
  },1500);
  const signal=ctrl.signal;
  const progress=async (value:number)=>{
    signal.throwIfAborted();
    await Processing.updateOne({_id:jobId,status:'running'},{$max:{progress:value}});
  };
  let dir:string|undefined;
  const created:string[]=[];
  let committed=false;
  try {
    const project=await Project.findById(record.project);
    if(!project) throw new Error('Missing project');
    if(kind==='cleanup') {
      const exports=await Processing.find({project:project._id,kind:'render',result:{$type:'string'}});
      const keys=record.snapshot.keys as string[];
      for (const key of keys) {
        if(!await Project.exists({deleted:false,$or:[{source:key},{preview:key},{thumbnail:key},{uploadKey:key}]})) {
          await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:key}),{abortSignal:signal});
        }
      }
      for(const item of exports) {
        await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:item.result!}),{abortSignal:signal});
      }
      await Processing.updateMany({project:project._id,kind:'render',status:'completed'},{$set:{status:'deleted'},$unset:{result:1}});
      await Project.updateOne({_id:project._id,deleted:true},{$unset:{cleanupPending:1,cleanupCheckedAt:1}});
      await Processing.updateOne({_id:jobId},{status:'completed',progress:100,active:false});
      return;
    }
    if(project.deleted || !project.source) throw new Error('Source video unavailable');
    if((kind==='metadata' && project.preparedBy===jobId) || (kind==='transcription' && project.transcribedBy===jobId)) {
      await Processing.updateOne({_id:jobId},{status:'completed',progress:100,active:false});
      return;
    }
    dir=await mkdtemp(join(root,'captionroom-'));
    const cwd=dir;
    const source='source.media';
    const keyBase='users/'+project.owner+'/projects/'+project._id;
    const ff=(args:string[],observe?:(seconds:number)=>void)=>runMedia(env.FFMPEG_PATH,
      ['-nostdin','-hide_banner','-loglevel','error','-y',...videoInputOptions,...args],cwd,signal,observe);
    async function put(file:string,key:string,type:string,disposition?:string) {
      created.push(key);
      return upload(s3,bucket,key,join(cwd,file),type,signal,disposition);
    }
    await download(s3,bucket,kind==='render' ? String(record.snapshot.source) : project.source,join(cwd,source),signal);
    await progress(12);
    if(kind==='metadata') {
      const info:Probe=JSON.parse(await runMedia(env.FFPROBE_PATH,
        ['-v','error',...videoInputOptions,
          '-show_streams','-show_format','-of','json',source],cwd,signal));
      const duration=Number(info.format?.duration);
      const video=info.streams.find(s=>s.codec_type==='video' && !s.disposition?.attached_pic);
      const audio=info.streams.find(s=>s.codec_type==='audio');
      if(!video?.height || !video.width || !Number.isFinite(duration) || duration<.05 ||
        video.height>4320 || video.width>7680) throw new Error('Unsupported video dimensions, format or duration');
      const clipLimit=Math.min(record.snapshot?.clipSeconds??env.MAX_VIDEO_DURATION_SECONDS,env.MAX_VIDEO_DURATION_SECONDS);
      const durationError=clipDurationError(duration,clipLimit);
      if(durationError){
        await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:project.source}),{abortSignal:signal});
        await Project.updateOne({_id:project._id,deleted:false,source:project.source},{$unset:{source:1,bytes:1}});
        await Processing.updateOne({_id:jobId},{status:'failed',active:false,error:durationError});
        return;
      }
      const rotation=video.side_data_list?.[0]?.rotation || 0;
      const [width,height]=Math.abs(rotation)%180===90 ? [video.height,video.width] : [video.width,video.height];
      const [numerator,denominator]=(video.avg_frame_rate || '0/1').split('/').map(Number);
      const fps=denominator ? numerator/denominator : 0;
      await ff(['-ss',String(Math.min(1,duration/2)),'-i',source,'-map','0:V:0','-frames:v','1','-vf','scale=360:360:force_original_aspect_ratio=decrease','thumb.jpg']);
      await progress(35);
      const thumbnail=keyBase+'/thumbnails/'+randomUUID()+'.jpg';
      const thumbnailBytes=await put('thumb.jpg',thumbnail,'image/jpeg');
      await ff(['-i',source,'-map','0:V:0','-map','0:a:0?','-vf','scale=960:960:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1',
        '-c:v','libx264','-threads','2','-preset','veryfast','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','preview.mp4']);
      const preview=keyBase+'/previews/'+randomUUID()+'.mp4';
      const previewBytes=await put('preview.mp4',preview,'video/mp4');
      await progress(95);
      const result=await Project.updateOne({_id:project._id,deleted:false,source:project.source},{duration,width,height,fps,
        audio:Boolean(audio),videoCodec:video.codec_name,audioCodec:audio?.codec_name,format:info.format.format_name,
        thumbnail,thumbnailBytes,preview,previewBytes,preparedBy:jobId});
      if(!result.modifiedCount) throw new Error('Project changed during processing');
      committed=true;
    }
    if(kind==='transcription') {
      const audio=transcriptionAudio(env.TRANSCRIPTION_PROVIDER==='deepgram');
      await ff(['-i',source,...audio.args,audio.name]);
      await progress(35);
      await Processing.updateOne({_id:jobId},{$inc:{apiCalls:1}});
      const {captions,usage,...transcript}=await provider.transcribe(join(cwd,audio.name),project.duration!,language.parse(record.snapshot),signal);
      if(!captions.length) throw new Error('Gemini found no clear speech');
      const counts=usage as {totalTokenCount?:number;translationCalls?:number}|undefined;
      await Processing.updateOne({_id:jobId},{$set:{usage},
        $inc:{apiTokens:counts?.totalTokenCount??0,apiCalls:counts?.translationCalls??0}});
      await progress(90);
      const emphasized=captions.map(addAutoEmphasis);
      const result=await Project.updateOne({_id:project._id,revision:record.snapshot.revision,deleted:false},
        {$set:{'editor.captions':emphasized,transcript,transcribedBy:jobId},$inc:{revision:1}});
      if(!result.modifiedCount) throw new Error('Project was edited during transcription');
      committed=true;
    }
    if(kind==='render') {
      const settings=exportSettings.parse(record.snapshot);
      const policy=exportPolicies[record.snapshot.tier as ExportTier];
      const editor=editorSchema.parse(record.snapshot.editor);
      const [width,height]=outputDimensions(...aspectDimensions(record.snapshot.width,record.snapshot.height,editor.aspectRatio),settings.resolution,policy?.maxShortEdge);
      const outputFps=renderFrameRate(settings.fps,record.snapshot.fpsSource,policy?.maxFps);
      const glassBlurLevels=await writeCaptionRenderFiles(cwd,editor,width,height);
      await copyCaptionFonts(cwd);
      let last=0;
      await ff(renderArguments(source,width,height,settings.quality,true,false,false,editor.video,1,glassBlurLevels,undefined,outputFps,false,{reframe:Boolean(editor.aspectRatio)}),seconds=>{
        const value=Math.min(89,Math.floor(15+seconds/record.snapshot.duration*74));
        if(value>=last+3) {last=value;void progress(value).catch(()=>{});}
      });
      await progress(91);
      const result=keyBase+'/exports/'+jobId+'.mp4';
      const bytes=await put('render.mp4',result,'video/mp4','attachment; filename="captionroom.mp4"');
      signal.throwIfAborted();
      const used=exportedTemplates(editor);
      const lease=await acquireAccountQuota(record.owner,30_000);
      if(!lease) throw new Error('Account storage is being updated. Retry the export.');
      try {
        const [storage,user]=await Promise.all([
          accountStorageUsage(record.owner),User.findById(record.owner).select('storageLimit').lean(),
        ]);
        if(!user || storage.bytes+storage.pendingBytes+bytes>user.storageLimit)
          throw new Error('Storage allowance exceeded');
        signal.throwIfAborted();
        const saved=await Processing.updateOne({_id:jobId,status:'running'},{result,bytes,status:'completed',progress:100,active:false,
          ...(used.length?{exportedTemplates:used}:{})});
        if(!saved.modifiedCount) throw new Error('Rendering cancelled');
        committed=true;
      } finally {
        await releaseAccountQuota(record.owner,lease).catch(()=>log.warn('Account quota lock could not be released'));
      }
      return;
    }
    await Processing.updateOne({_id:jobId},{status:'completed',progress:100,active:false});
  } catch(error) {
    if(await Processing.exists({_id:jobId,status:'cancelling'})) {
      await Processing.updateOne({_id:jobId},{status:'cancelled',active:false});
      return;
    }
    const message=error instanceof Error && error.message==='Storage allowance exceeded' ? error.message :
      kind==='metadata' ? 'Unable to process this video. Check its format and duration.' :
      kind==='transcription' ? 'Could not generate subtitles. Try again shortly.' :
      kind==='render' ? 'Video rendering failed. Retry the export.' : 'Media cleanup failed';
    const retry=attempt<maxAttempts;
    await Processing.updateOne({_id:jobId},{status:retry?'retrying':'failed',active:retry,error:message});
    log.error({job:jobId,kind,error:error instanceof Error ? error.name : 'Error'},message);
    throw new Error(message);
  } finally {
    clearInterval(poll);
    clearTimeout(timeout);
    if(!committed) await Promise.allSettled(created.map(Key=>s3.send(new DeleteObjectCommand({Bucket:bucket,Key}))));
    if(dir) await rm(dir,{recursive:true,force:true}).catch(()=>log.warn({job:jobId},'Temporary directory cleanup failed'));
  }
}

async function redisReachable() {
  const probe=new Redis({...redisConnection(env.REDIS_URL),lazyConnect:true,maxRetriesPerRequest:1,connectTimeout:2500,retryStrategy:()=>null});
  probe.on('error',()=>{});
  try {
    await probe.connect();
    await probe.ping();
    return true;
  } catch {
    return false;
  } finally {
    probe.disconnect();
  }
}

const useRedis=env.NODE_ENV==='production' || await redisReachable();
if(useRedis) {
  const workers=queues.map(kind=>{
    const worker=new Worker(kind,(job)=>processRecord(job.data.record,kind,job.attemptsMade+1,job.opts.attempts || 1),{connection,
      concurrency:kind==='render'?env.RENDER_CONCURRENCY:kind==='transcription'?env.TRANSCRIPTION_CONCURRENCY:1});
    worker.on('error',error=>log.error({queue:kind,error:error.name},'Worker error'));
    worker.on('failed',(job)=>{
      if(job && job.attemptsMade>=(job.opts.attempts || 1)) {
        void Processing.updateOne({_id:job.data.record,active:true},
          {active:false,status:'failed',error:'Worker could not finish this job'}).catch(()=>log.error({queue:kind},'Job status recovery failed'));
      }
    });
    return worker;
  });
  await Promise.all(workers.map(worker=>worker.waitUntilReady()));
  log.info('Captionroom workers ready');
  for(const signal of ['SIGINT','SIGTERM']) process.once(signal,async()=>{
    await Promise.all(workers.map(worker=>worker.close()));
    s3.destroy();
    await mongoose.disconnect();
  });
} else {
  log.warn('Redis unavailable in development; polling MongoDB Processing queue directly');
  let stopping=false;
  const inFlight=new Set<Promise<void>>();
  const activeByKind=new Map<QueueName,number>();
  const attemptsByJob=new Map<string,number>();
  const limitFor=(kind:QueueName)=>kind==='render'?env.RENDER_CONCURRENCY:kind==='transcription'?env.TRANSCRIPTION_CONCURRENCY:1;
  const pollOnce=async()=>{
    if(stopping) return;
    for(const kind of queues) {
      while(!stopping && (activeByKind.get(kind) ?? 0) < limitFor(kind)) {
        const claimed=await Processing.findOneAndUpdate(
          {kind,active:true,status:{$in:['queued','retrying']}},
          {$set:{status:'running',progress:0},$unset:{error:1}},
          {sort:{createdAt:1},returnDocument:'after'},
        );
        if(!claimed) break;
        const jobId=String(claimed._id);
        const attempt=(attemptsByJob.get(jobId) ?? 0)+1;
        const maxAttempts=kind==='metadata'?1:3;
        attemptsByJob.set(jobId,attempt);
        activeByKind.set(kind,(activeByKind.get(kind) ?? 0)+1);
        const run=processRecord(jobId,kind,attempt,maxAttempts)
          .then(()=>{attemptsByJob.delete(jobId);})
          .catch(()=>{if(attempt>=maxAttempts) attemptsByJob.delete(jobId);})
          .finally(()=>{
            activeByKind.set(kind,Math.max(0,(activeByKind.get(kind) ?? 1)-1));
            inFlight.delete(run);
          });
        inFlight.add(run);
      }
    }
  };
  const interval=setInterval(()=>{void pollOnce().catch(err=>log.error({error:err instanceof Error ? err.name : 'Error'},'Mongo queue poll failed'));},1500);
  void pollOnce();
  log.info('Captionroom MongoDB fallback workers ready');
  for(const signal of ['SIGINT','SIGTERM']) process.once(signal,async()=>{
    stopping=true;
    clearInterval(interval);
    await Promise.allSettled(inFlight);
    s3.destroy();
    await mongoose.disconnect();
  });
}

