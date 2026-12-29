import type { Editor } from '../../../../shared/editor';
import { exportAllowed, exportPolicies, type MediaLimits } from '../../../../shared/export-policy';
import { aspectDimensions, outputDimensions, subjectAccentCue } from '../../../../shared/subtitles';
import type { PreviewExportExtras, PreviewExportProgress, PreviewExportSettings } from '../../editor/studio';
import { checkMainThreadExportPreflight, detectBrowserExportFeatures, estimatedExportBytes, type PreflightResult } from './preflight';
import {
  EXPORT_STALL_TIMEOUT_MS,
  createExportEtaTracker,
  createExportWatchdog,
  finalizeStallTimeoutMs,
  type ExportHeartbeat,
} from './watchdog';
import { acquireExportGuards } from './export-guards';
import {
  AUTO_QUALITY_PRESETS,
  BENCHMARK_TIMEOUT_MS,
  detectBrowserVersion,
  estimatePresetSeconds,
  formatApproxEta,
  matchSettingsToPreset,
  readCachedPresetFps,
  recommendAutoQualityPreset,
  recordActualExportPerformance,
  resolveAutoQualityPreset,
  writeCachedBenchmark,
  type AutoQualityPreset,
  type BrowserBenchmarkResult,
  type ExportRenderStats,
} from './auto-quality';

import {
  BrowserExportError,
  MAX_EXPORT_ATTEMPTS,
  buildExportFallbackLadder,
  formatExportErrorDetails,
  formatQualityLoweredNotice,
  isRetryableExportError,
  type ExportAttemptLog,
  type ExportErrorCode,
  type ExportFailureStage,
  type ExportLadderStep,
} from './fallback-ladder';

export {
  AUTO_QUALITY_PRESETS,
  BrowserExportError,
  EXPORT_STALL_TIMEOUT_MS,
  MAX_EXPORT_ATTEMPTS,
  acquireExportGuards,
  buildExportFallbackLadder,
  checkMainThreadExportPreflight,
  createExportWatchdog,
  detectBrowserExportFeatures,
  estimatePresetSeconds,
  finalizeStallTimeoutMs,
  formatApproxEta,
  formatExportErrorDetails,
  formatQualityLoweredNotice,
  isRetryableExportError,
  matchSettingsToPreset,
  readCachedPresetFps,
  recommendAutoQualityPreset,
  resolveAutoQualityPreset,
  type AutoQualityPreset,
  type BrowserBenchmarkResult,
  type ExportAttemptLog,
  type ExportErrorCode,
  type ExportFailureStage,
  type ExportHeartbeat,
  type ExportLadderStep,
  type ExportRenderStats,
  type PreflightResult,
};

export function browserExportIssue(editor:Editor,settings:PreviewExportSettings,limits?:MediaLimits,
  _replacementAudio?:File,extras?:PreviewExportExtras){
  if(!limits) return 'Could not verify your export plan.';
  if(limits.tier==='free' || limits.mp4PricePaise) return 'Browser MP4 export requires Creator or Studio.';
  if(!exportAllowed(limits.tier,settings)) return 'Your plan does not include these export settings.';
  if(!settings.simpleCaptions){
    if(editor.captions.some(cue=>subjectAccentCue(editor.style,cue)) && !extras?.subjectMask){
      return 'Generate the subject mask before exporting Head Accent.';
    }
    for(const cue of editor.captions){
      if(!cue.broll) continue;
      if(!extras?.brollFiles?.has(cue.broll.id)){
        return `Re-attach the B-Roll file "${cue.broll.name}" before exporting.`;
      }
    }
  }
}

export type BrowserCustomFont={family:string;bytes:ArrayBuffer};
export type BrowserBrollAsset={id:string;kind:'image'|'video';blob:Blob};
export type BrowserClipperAsset={id:string;kind:'audio'|'image'|'video';blob:Blob};
export type BrowserExportMediaHint={width:number;height:number;duration:number;hasAudio?:boolean;fps?:number};
export type WorkerProbedMediaInfo={sourceWidth:number;sourceHeight:number;sourceFps?:number;sourceCodec?:string};
type ExportRequest={kind:'export';file:Blob;editor:Editor;settings:PreviewExportSettings;maxSeconds:number;tier:MediaLimits['tier'];
  customFonts?:BrowserCustomFont[];subjectMask?:Blob;brollAssets?:BrowserBrollAsset[];clipperAssets?:BrowserClipperAsset[];replacementAudio?:Blob;
  mediaHint?:BrowserExportMediaHint;forcedHardwareAcceleration?:HardwareAcceleration;disableVideoPassthrough?:boolean};
type BenchmarkRequest={kind:'benchmark';file:Blob;editor:Editor;tier:MediaLimits['tier']};
type MediaRequest={kind:'proxy'|'speech'|'transcription';file:Blob}|{kind:'trim';file:Blob;start:number;end:number;framing?:import('../../../../shared/clipper-framing').ClipperFraming}|{kind:'analyze';file:Blob;binSeconds?:number}|BenchmarkRequest;
export type BrowserExportRequest = (ExportRequest & {destination:FileSystemFileHandle}) | MediaRequest;
export type BrowserExportErrorMessage = {
  error:string;
  errorCode?:ExportErrorCode;
  errorName?:string;
  stage?:ExportFailureStage;
  codec?:string;
  mediaInfo?:WorkerProbedMediaInfo;
};
export type BrowserExportResult =
  | {progress:PreviewExportProgress}
  | {heartbeat:ExportHeartbeat}
  | {video:Blob;stats?:ExportRenderStats}
  | BrowserExportErrorMessage;

class WorkerAttemptError extends Error {
  readonly errorCode?:ExportErrorCode;
  readonly errorName?:string;
  readonly stage?:ExportFailureStage;
  readonly codec?:string;
  readonly mediaInfo?:WorkerProbedMediaInfo;
  constructor(payload:BrowserExportErrorMessage){
    super(payload.error);
    this.name=payload.errorName || 'Error';
    this.errorCode=payload.errorCode;
    this.errorName=payload.errorName;
    this.stage=payload.stage;
    this.codec=payload.codec;
    this.mediaInfo=payload.mediaInfo;
  }
}

const activeOpfsFiles=new Set<string>();
let sweptOrphanedOpfs=false;

async function deleteOpfsFile(directory:FileSystemDirectoryHandle,name:string):Promise<boolean>{
  activeOpfsFiles.delete(name);
  for(let attempt=0;attempt<6;attempt++){
    try {
      await directory.removeEntry(name);
      return true;
    } catch(error){
      if(error instanceof DOMException && error.name==='NotFoundError') return true;
      await new Promise(resolve=>setTimeout(resolve,60*(attempt+1)));
    }
  }
  return false;
}

async function sweepOrphanedOpfsRenders(directory:FileSystemDirectoryHandle){
  if(sweptOrphanedOpfs) return;
  sweptOrphanedOpfs=true;
  try {
    const dirWithEntries=directory as FileSystemDirectoryHandle & {entries?:()=>AsyncIterable<[string,FileSystemHandle]>};
    if(typeof dirWithEntries.entries!=='function') return;
    const stale:string[]=[];
    for await(const [entryName] of dirWithEntries.entries()){
      if(entryName.startsWith('captionroom-render-') && !activeOpfsFiles.has(entryName)){
        stale.push(entryName);
      }
    }
    for(const entryName of stale){
      await directory.removeEntry(entryName).catch(()=>{});
    }
  } catch {
    // Ignore OPFS iteration errors on restricted storage implementations.
  }
}

function runWorker(
  request:BrowserExportRequest,
  signal:AbortSignal,
  report?:(progress:PreviewExportProgress)=>void,
  options?:{estimatedBytes?:number},
):Promise<{video:Blob;stats?:ExportRenderStats}>{
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const worker=new Worker(new URL('./render.worker.ts',import.meta.url),{type:'module'});
    let cancelTimeout:ReturnType<typeof setTimeout>|undefined;
    let settled=false;
    const cleanup=()=>{
      clearTimeout(cancelTimeout);
      watchdog?.stop();
      worker.terminate();
      signal.removeEventListener('abort',abort);
    };
    const watchdog=request.kind==='export'
      ? createExportWatchdog({
        estimatedBytes:options?.estimatedBytes,
        onStall:info=>{
          if(settled) return;
          settled=true;
          cleanup();
          reject(new WorkerAttemptError({
            error:`Export stalled during ${info.stage} with no progress for ${Math.round(info.timeoutMs/1000)}s.`,
            errorCode:'codec-error',
            errorName:'TimeoutError',
            stage:info.stage,
            codec:info.codec,
          }));
        },
      })
      : undefined;
    const etaTracker=watchdog?createExportEtaTracker(()=>watchdog.getState().activeMs):undefined;
    const finishAbort=()=>{
      if(settled) return;
      settled=true;
      cleanup();
      reject(signal.reason);
    };
    const abort=()=>{
      if(request.kind!=='export' && request.kind!=='benchmark'){finishAbort();return;}
      worker.postMessage({kind:'cancel'});
      cancelTimeout=setTimeout(finishAbort,request.kind==='benchmark'?1200:3000);
    };
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=({data}:MessageEvent<BrowserExportResult>)=>{
      if(settled) return;
      if('heartbeat' in data){
        watchdog?.heartbeat(data.heartbeat);
        return;
      }
      if('progress' in data){
        if(!signal.aborted){
          const etaSeconds=etaTracker?.update(data.progress.stage,data.progress.percent);
          report?.(etaSeconds!==undefined?{...data.progress,etaSeconds}:data.progress);
        }
        return;
      }
      if(signal.aborted){finishAbort();return;}
      settled=true;
      cleanup();
      if('video' in data) resolve({video:data.video,stats:data.stats});
      else reject(new WorkerAttemptError(data));
    };
    const workerFailed=()=>{
      if(settled) return;
      if(signal.aborted){finishAbort();return;}
      settled=true;
      cleanup();
      reject(new WorkerAttemptError({
        error:'The browser media worker stopped.',
        errorCode:'worker-crashed',
        errorName:'WorkerError',
        stage:'worker',
      }));
    };
    worker.onerror=workerFailed;
    worker.onmessageerror=workerFailed;
    try {worker.postMessage(request);} catch(error){settled=true;cleanup();reject(error);}
  });
}

type RenderKey={
  signature:string;
  assets:(Blob|undefined)[];
  fonts:BrowserCustomFont[];
};
type RecentRender={
  key:RenderKey;
  video:Blob;
  notice?:string;
  remove:()=>void;
  users:number;
  expiry?:ReturnType<typeof setTimeout>;
};
const renderReuseMs=120_000;
let recentRender:RecentRender|undefined;

function renderKey({file,subjectMask,replacementAudio,brollAssets=[],clipperAssets=[],customFonts=[],mediaHint:_mediaHint,forcedHardwareAcceleration:_hw,disableVideoPassthrough:_dp,...options}:ExportRequest):RenderKey{
  return {
    signature:JSON.stringify([options,
      brollAssets.map(({id,kind})=>[id,kind]),
      clipperAssets.map(({id,kind})=>[id,kind])]),
    assets:[file,subjectMask,replacementAudio,...brollAssets.map(asset=>asset.blob),...clipperAssets.map(asset=>asset.blob)],
    fonts:customFonts,
  };
}

function matchesRender(a:RenderKey,b:RenderKey){
  return a.signature===b.signature && a.assets.length===b.assets.length &&
    a.assets.every((asset,index)=>asset===b.assets[index]) && a.fonts.length===b.fonts.length &&
    a.fonts.every((font,index)=>{
      const previous=b.fonts[index];
      if(font.family!==previous.family || font.bytes.byteLength!==previous.bytes.byteLength) return false;
      const bytes=new Uint8Array(previous.bytes);
      return new Uint8Array(font.bytes).every((byte,offset)=>byte===bytes[offset]);
    });
}

function dropRecentRender(){
  const previous=recentRender;
  recentRender=undefined;
  if(previous){
    clearTimeout(previous.expiry);
    if(!previous.users) previous.remove();
  }
}

function useRenderedFile(entry:RecentRender){
  clearTimeout(entry.expiry);
  entry.expiry=setTimeout(dropRecentRender,renderReuseMs);
  entry.users++;
  let released=false;
  return {video:entry.video,notice:entry.notice,release:()=>{
    if(released) return;
    released=true;
    if(--entry.users===0 && recentRender!==entry) entry.remove();
  }};
}

export async function browserExport(request:ExportRequest,report:(progress:PreviewExportProgress)=>void,signal:AbortSignal){
  signal.throwIfAborted();
  const key=renderKey(request);
  if(recentRender && matchesRender(key,recentRender.key)){
    report({stage:'downloading',percent:100,detail:'Using the MP4 already rendered on this device.'});
    return useRenderedFile(recentRender);
  }

  // Step 1 pre-export check: verify WebCodecs, OffscreenCanvas, writable OPFS, and free browser storage before allocating temp files.
  const policy=exportPolicies[request.tier];
  let frameW:number|undefined;
  let frameH:number|undefined;
  let outWidth:number|undefined;
  let outHeight:number|undefined;
  if(request.mediaHint?.width && request.mediaHint?.height){
    [frameW,frameH]=aspectDimensions(request.mediaHint.width,request.mediaHint.height,request.editor.aspectRatio);
    [outWidth,outHeight]=outputDimensions(frameW,frameH,request.settings.resolution,policy.maxShortEdge);
  }
  const preflight=await checkMainThreadExportPreflight({
    width:outWidth,
    height:outHeight,
    duration:request.mediaHint?.duration,
    speed:request.settings.speed,
    quality:request.settings.quality,
    hasAudio:!request.settings.omitAudio && request.mediaHint?.hasAudio!==false,
    sourceBytes:request.file.size,
  });
  signal.throwIfAborted();
  if(!preflight.ok){
    const preflightCode:ExportErrorCode=
      preflight.code==='missing-features' || preflight.code==='opfs-unavailable' || preflight.code==='low-storage'
        ? preflight.code
        : 'codec-error';
    throw new BrowserExportError({
      message:preflight.message,
      code:preflightCode,
      stage:'preflight',
      errorName:'PreflightError',
    });
  }

  const directory=await navigator.storage.getDirectory();
  signal.throwIfAborted();
  await sweepOrphanedOpfsRenders(directory);
  signal.throwIfAborted();

  // Step 3 fallback ladder: prefer-hardware -> no-preference -> prefer-software -> fps 30 -> 1080p -> 720p (max 4 attempts).
  let stepQueue:ExportLadderStep<PreviewExportSettings>[]=buildExportFallbackLadder({
    settings:request.settings,
    sourceWidth:frameW,
    sourceHeight:frameH,
    sourceFps:request.mediaHint?.fps,
    tier:request.tier,
    maxAttempts:10,
  });
  const triedSignatures=new Set<string>();
  const triedRawSettings=new Set<string>();
  const attemptLogs:ExportAttemptLog[]=[];
  const baseWorkerRequest={...request};
  delete baseWorkerRequest.mediaHint;

  while(stepQueue.length>0 && attemptLogs.length<MAX_EXPORT_ATTEMPTS){
    signal.throwIfAborted();
    const step=stepQueue.shift()!;
    const rawKey=`${step.hardwareAcceleration}|${step.settings.resolution}|${step.settings.fps}|${step.settings.quality}`;
    if(triedSignatures.has(step.stepKey) || triedRawSettings.has(rawKey)) continue;
    triedSignatures.add(step.stepKey);
    triedRawSettings.add(rawKey);

    const attemptNumber=attemptLogs.length+1;
    if(attemptNumber>1){
      const detail=step.qualityLowered && step.loweredLabel
        ? `Retrying at ${step.loweredLabel} (attempt ${attemptNumber}/${MAX_EXPORT_ATTEMPTS})…`
        : `Retrying with safer graphics settings (attempt ${attemptNumber}/${MAX_EXPORT_ATTEMPTS})…`;
      report({stage:'preparing',percent:0,detail});
    }

    const name='captionroom-render-'+crypto.randomUUID()+'.mp4';
    activeOpfsFiles.add(name);
    const destination=await directory.getFileHandle(name,{create:true});
    const remove=()=>{void deleteOpfsFile(directory,name);};
    const stepEstimatedBytes=request.mediaHint?.duration
      ? estimatedExportBytes({
        width:step.width,
        height:step.height,
        duration:request.mediaHint.duration,
        speed:step.settings.speed,
        quality:step.settings.quality,
        hasAudio:!step.settings.omitAudio && request.mediaHint?.hasAudio!==false,
        sourceBytes:request.file.size,
      })
      : request.file.size;
    try {
      const {video,stats}=await runWorker(
        {
          ...baseWorkerRequest,
          settings:step.settings,
          forcedHardwareAcceleration:step.hardwareAcceleration,
          disableVideoPassthrough:attemptNumber>1,
          destination,
        },
        signal,
        report,
        {estimatedBytes:stepEstimatedBytes},
      );
      if(signal.aborted){
        await deleteOpfsFile(directory,name);
        signal.throwIfAborted();
      }
      if(stats){
        const matched=matchSettingsToPreset(step.settings,{
          sourceWidth:stats.sourceWidth,
          sourceHeight:stats.sourceHeight,
          tier:request.tier,
        });
        if(matched){
          recordActualExportPerformance({preset:matched,stats});
        }
      }
      const notice=step.qualityLowered?formatQualityLoweredNotice(step):undefined;
      dropRecentRender();
      recentRender={key,video,notice,remove,users:0};
      return {...useRenderedFile(recentRender),stats,attempts:attemptNumber,qualityLowered:step.qualityLowered};
    } catch(error){
      // runWorker has already terminated the worker; now delete the partial OPFS file before any retry or exit.
      await deleteOpfsFile(directory,name);

      const isWorkerFailure=error instanceof WorkerAttemptError;
      const errMsg=error instanceof Error?error.message:'Browser MP4 export failed.';
      const errName=isWorkerFailure
        ? (error.errorName || error.name)
        : (error instanceof Error?error.name:'Error');
      const errCode:ExportErrorCode=signal.aborted || errName==='AbortError'
        ? 'cancelled'
        : isWorkerFailure && error.errorCode
          ? error.errorCode
          : errName==='QuotaExceededError'
            ? 'low-storage'
            : errName==='NotReadableError'
              ? 'unreadable-source'
              : 'unknown';
      const errStage:ExportFailureStage=isWorkerFailure && error.stage ? error.stage : 'rendering';
      const errCodec=isWorkerFailure ? error.codec : undefined;

      attemptLogs.push({
        attempt:attemptNumber,
        hardwareAcceleration:step.hardwareAcceleration,
        resolution:step.settings.resolution,
        fps:step.settings.fps,
        quality:step.settings.quality,
        width:step.width,
        height:step.height,
        outputFps:step.outputFps,
        stage:errStage,
        errorCode:errCode,
        errorName:errName,
        codec:errCodec,
        message:errMsg,
      });

      if(signal.aborted || errCode==='cancelled'){
        throw signal.aborted?signal.reason:error;
      }

      const retryable=isRetryableExportError({
        code:errCode,
        name:errName,
        message:errMsg,
        aborted:signal.aborted,
      });
      if(!retryable){
        throw new BrowserExportError({
          message:errMsg,
          code:errCode,
          stage:errStage,
          errorName:errName,
          codec:errCodec,
          attempts:attemptLogs,
        });
      }

      // Refine remaining ladder steps if the worker probed exact source resolution/FPS before failing.
      if(isWorkerFailure && error.mediaInfo?.sourceWidth && error.mediaInfo?.sourceHeight){
        const [probedW,probedH]=aspectDimensions(
          error.mediaInfo.sourceWidth,
          error.mediaInfo.sourceHeight,
          request.editor.aspectRatio,
        );
        const rebuilt=buildExportFallbackLadder({
          settings:request.settings,
          sourceWidth:probedW,
          sourceHeight:probedH,
          sourceFps:error.mediaInfo.sourceFps ?? request.mediaHint?.fps,
          tier:request.tier,
          maxAttempts:10,
        });
        stepQueue=rebuilt.filter(candidate=>{
          const candRaw=`${candidate.hardwareAcceleration}|${candidate.settings.resolution}|${candidate.settings.fps}|${candidate.settings.quality}`;
          return !triedSignatures.has(candidate.stepKey) && !triedRawSettings.has(candRaw);
        });
      }

      const hasMoreSteps=stepQueue.some(candidate=>{
        const candRaw=`${candidate.hardwareAcceleration}|${candidate.settings.resolution}|${candidate.settings.fps}|${candidate.settings.quality}`;
        return !triedSignatures.has(candidate.stepKey) && !triedRawSettings.has(candRaw);
      });
      if(!hasMoreSteps || attemptLogs.length>=MAX_EXPORT_ATTEMPTS){
        const suffix=/[.!?]$/.test(errMsg)?'':'.';
        throw new BrowserExportError({
          message:`MP4 export failed after ${attemptLogs.length} attempt${attemptLogs.length===1?'':'s'}: ${errMsg}${suffix} Your captions and edits are still saved.`,
          code:errCode,
          stage:errStage,
          errorName:errName,
          codec:errCodec,
          attempts:attemptLogs,
        });
      }
    }
  }

  throw new BrowserExportError({
    message:'MP4 export could not complete. Your captions and edits are still saved.',
    code:'codec-error',
    stage:'rendering',
    attempts:attemptLogs,
  });
}

/**
 * Runs a 2-3s real-pipeline decode+caption+encode benchmark in the export worker with a hard 10s timeout.
 * Caches FPS per preset/codec/resolution/browser version. Never blocks export: returns undefined on timeout or error.
 */
export async function browserBenchmarkExport(
  request:Omit<BenchmarkRequest,'kind'>,
  signal:AbortSignal,
):Promise<BrowserBenchmarkResult|undefined>{
  signal.throwIfAborted();
  const timeout=AbortSignal.timeout(BENCHMARK_TIMEOUT_MS);
  const combined=AbortSignal.any([signal,timeout]);
  try {
    const {video}=await runWorker({kind:'benchmark',...request},combined);
    const parsed=JSON.parse(await video.text()) as BrowserBenchmarkResult;
    parsed.browserVersion=detectBrowserVersion();
    writeCachedBenchmark(parsed);
    return parsed;
  } catch(error){
    if(signal.aborted) throw error;
    return undefined;
  }
}

type SpeechEntry={controller:AbortController;promise:Promise<Blob>;users:number;complete:boolean};
const speechCache=new WeakMap<Blob,SpeechEntry>();

async function cachedSpeech(file:Blob,signal:AbortSignal){
  signal.throwIfAborted();
  let entry=speechCache.get(file);
  if(!entry){
    const controller=new AbortController();
    const created:SpeechEntry={controller,users:0,complete:false,promise:runWorker({kind:'speech',file},controller.signal).then(r=>r.video)};
    created.promise=created.promise.then(wav=>{created.complete=true;return wav;},error=>{
      if(speechCache.get(file)===created) speechCache.delete(file);
      throw error;
    });
    speechCache.set(file,created);
    entry=created;
  }
  const current=entry;
  current.users++;
  let onAbort:()=>void=()=>{};
  try{
    return await new Promise<Blob>((resolve,reject)=>{
      onAbort=()=>reject(signal.reason);
      signal.addEventListener('abort',onAbort,{once:true});
      current.promise.then(resolve,reject);
    });
  } finally{
    signal.removeEventListener('abort',onAbort);
    if(--current.users===0 && !current.complete){
      if(speechCache.get(file)===current) speechCache.delete(file);
      current.controller.abort();
    }
  }
}

export async function browserMedia(kind:'proxy'|'speech'|'transcription',file:Blob,signal:AbortSignal){
  if(kind==='proxy') return (await runWorker({kind,file},signal)).video;
  const wav=await cachedSpeech(file,signal);
  if(kind==='speech') return wav;
  return (await runWorker({kind:'transcription',file:wav},signal)).video;
}

let recentTrim:{source:Blob;key:string;clip:Blob}|undefined;
let trimExpiry:ReturnType<typeof setTimeout>|undefined;

export async function browserTrimClip(
  file:Blob,
  start:number,
  end:number,
  signal:AbortSignal,
  report?:(progress:PreviewExportProgress)=>void,
  framing?:import('../../../../shared/clipper-framing').ClipperFraming,
){
  signal.throwIfAborted();
  const preflight=await checkMainThreadExportPreflight();
  signal.throwIfAborted();
  if(!preflight.ok) throw new Error(preflight.message);
  const key=JSON.stringify([start,end,framing]);
  const clip=recentTrim?.source===file && recentTrim.key===key
    ? recentTrim.clip
    : (await runWorker({kind:'trim',file,start,end,framing},signal,report)).video;
  signal.throwIfAborted();
  recentTrim={source:file,key,clip};
  clearTimeout(trimExpiry);
  trimExpiry=setTimeout(()=>{recentTrim=undefined;},renderReuseMs);
  return clip;
}

export async function browserAnalyzeAudioEnergy(
  file:Blob,
  signal:AbortSignal,
  binSeconds=0.5,
):Promise<{binSeconds:number;duration:number;bins:number[]}>{
  const {video:blob}=await runWorker({kind:'analyze',file,binSeconds},signal);
  return JSON.parse(await blob.text()) as {binSeconds:number;duration:number;bins:number[]};
}
