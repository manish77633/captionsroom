import type { Editor } from '../../../../shared/editor';
import { exportAllowed, exportPolicies, type MediaLimits } from '../../../../shared/export-policy';
import { aspectDimensions, outputDimensions, subjectAccentCue } from '../../../../shared/subtitles';
import type { PreviewExportExtras, PreviewExportProgress, PreviewExportSettings } from '../../editor/studio';
import { checkMainThreadExportPreflight, detectBrowserExportFeatures, type PreflightResult } from './preflight';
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

export {
  AUTO_QUALITY_PRESETS,
  checkMainThreadExportPreflight,
  detectBrowserExportFeatures,
  estimatePresetSeconds,
  formatApproxEta,
  matchSettingsToPreset,
  readCachedPresetFps,
  recommendAutoQualityPreset,
  resolveAutoQualityPreset,
  type AutoQualityPreset,
  type BrowserBenchmarkResult,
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
export type BrowserExportMediaHint={width:number;height:number;duration:number;hasAudio?:boolean};
type ExportRequest={kind:'export';file:Blob;editor:Editor;settings:PreviewExportSettings;maxSeconds:number;tier:MediaLimits['tier'];
  customFonts?:BrowserCustomFont[];subjectMask?:Blob;brollAssets?:BrowserBrollAsset[];clipperAssets?:BrowserClipperAsset[];replacementAudio?:Blob;
  mediaHint?:BrowserExportMediaHint};
type BenchmarkRequest={kind:'benchmark';file:Blob;editor:Editor;tier:MediaLimits['tier']};
type MediaRequest={kind:'proxy'|'speech'|'transcription';file:Blob}|{kind:'trim';file:Blob;start:number;end:number;framing?:import('../../../../shared/clipper-framing').ClipperFraming}|{kind:'analyze';file:Blob;binSeconds?:number}|BenchmarkRequest;
export type BrowserExportRequest = (ExportRequest & {destination:FileSystemFileHandle}) | MediaRequest;
export type BrowserExportResult = {progress:PreviewExportProgress} | {video:Blob;stats?:ExportRenderStats} | {error:string};

function runWorker(request:BrowserExportRequest,signal:AbortSignal,report?:(progress:PreviewExportProgress)=>void):Promise<{video:Blob;stats?:ExportRenderStats}>{
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const worker=new Worker(new URL('./render.worker.ts',import.meta.url),{type:'module'});
    let cancelTimeout:ReturnType<typeof setTimeout>|undefined;
    const cleanup=()=>{
      clearTimeout(cancelTimeout);
      worker.terminate();
      signal.removeEventListener('abort',abort);
    };
    const finishAbort=()=>{cleanup();reject(signal.reason);};
    const abort=()=>{
      if(request.kind!=='export' && request.kind!=='benchmark'){finishAbort();return;}
      worker.postMessage({kind:'cancel'});
      cancelTimeout=setTimeout(finishAbort,request.kind==='benchmark'?1200:3000);
    };
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=({data}:MessageEvent<BrowserExportResult>)=>{
      if('progress' in data){if(!signal.aborted) report?.(data.progress);return;}
      if(signal.aborted){finishAbort();return;}
      cleanup();
      if('video' in data) resolve({video:data.video,stats:data.stats});
      else reject(new Error(data.error));
    };
    const workerFailed=()=>{
      if(signal.aborted){finishAbort();return;}
      cleanup();
      reject(new Error('The browser media worker stopped.'));
    };
    worker.onerror=workerFailed;
    worker.onmessageerror=workerFailed;
    try {worker.postMessage(request);} catch(error){cleanup();reject(error);}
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
  remove:()=>void;
  users:number;
  expiry?:ReturnType<typeof setTimeout>;
};
const renderReuseMs=120_000;
let recentRender:RecentRender|undefined;

function renderKey({file,subjectMask,replacementAudio,brollAssets=[],clipperAssets=[],customFonts=[],mediaHint:_mediaHint,...options}:ExportRequest):RenderKey{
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
  return {video:entry.video,release:()=>{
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
  let outWidth:number|undefined;
  let outHeight:number|undefined;
  if(request.mediaHint?.width && request.mediaHint?.height){
    const [frameW,frameH]=aspectDimensions(request.mediaHint.width,request.mediaHint.height,request.editor.aspectRatio);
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
  if(!preflight.ok) throw new Error(preflight.message);

  const directory=await navigator.storage.getDirectory();
  signal.throwIfAborted();
  const name='captionroom-render-'+crypto.randomUUID()+'.mp4';
  const destination=await directory.getFileHandle(name,{create:true});
  const remove=()=>{void directory.removeEntry(name).catch(()=>{});};
  try {
    const workerRequest={...request};
    delete workerRequest.mediaHint;
    const {video,stats}=await runWorker({...workerRequest,destination},signal,report);
    signal.throwIfAborted();
    if(stats){
      const matched=matchSettingsToPreset(request.settings,{
        sourceWidth:stats.sourceWidth,
        sourceHeight:stats.sourceHeight,
        tier:request.tier,
      });
      if(matched){
        recordActualExportPerformance({preset:matched,stats});
      }
    }
    dropRecentRender();
    recentRender={key,video,remove,users:0};
    return {...useRenderedFile(recentRender),stats};
  } catch(error){
    setTimeout(remove,500);
    throw error;
  }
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
