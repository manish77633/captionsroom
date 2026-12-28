import type { Editor } from '../../../../shared/editor';
import { exportAllowed, type MediaLimits } from '../../../../shared/export-policy';
import { subjectAccentCue } from '../../../../shared/subtitles';
import type { PreviewExportExtras, PreviewExportProgress, PreviewExportSettings } from '../../editor/studio';

export function browserExportIssue(editor:Editor,settings:PreviewExportSettings,limits?:MediaLimits,
  _replacementAudio?:File,extras?:PreviewExportExtras){
  if(!limits) return 'Could not verify your export plan.';
  if(limits.tier==='free' || limits.mp4PricePaise || settings.purchaseId) return 'Browser MP4 export requires Creator or Studio.';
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
type ExportRequest={kind:'export';file:Blob;editor:Editor;settings:PreviewExportSettings;maxSeconds:number;tier:MediaLimits['tier'];
  customFonts?:BrowserCustomFont[];subjectMask?:Blob;brollAssets?:BrowserBrollAsset[];clipperAssets?:BrowserClipperAsset[];replacementAudio?:Blob};
type MediaRequest={kind:'proxy'|'speech'|'transcription';file:Blob}|{kind:'trim';file:Blob;start:number;end:number;framing?:import('../../../../shared/clipper-framing').ClipperFraming}|{kind:'analyze';file:Blob;binSeconds?:number};
export type BrowserExportRequest = (ExportRequest & {destination:FileSystemFileHandle}) | MediaRequest;
export type BrowserExportResult = {progress:PreviewExportProgress} | {video:Blob} | {error:string};

function runWorker(request:BrowserExportRequest,signal:AbortSignal,report?:(progress:PreviewExportProgress)=>void):Promise<Blob>{
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const worker=new Worker(new URL('./render.worker.ts',import.meta.url),{type:'module'});
    const cleanup=()=>{
      worker.terminate();
      signal.removeEventListener('abort',abort);
    };
    const abort=()=>{cleanup();reject(signal.reason);};
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=({data}:MessageEvent<BrowserExportResult>)=>{
      if('progress' in data){report?.(data.progress);return;}
      cleanup();
      if('video' in data) resolve(data.video);
      else reject(new Error(data.error));
    };
    const workerFailed=()=>{cleanup();reject(new Error('The browser media worker stopped.'));};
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

function renderKey({file,subjectMask,replacementAudio,brollAssets=[],clipperAssets=[],customFonts=[],...options}:ExportRequest):RenderKey{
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

  const directory=await navigator.storage.getDirectory();
  signal.throwIfAborted();
  const name='captionroom-render-'+crypto.randomUUID()+'.mp4';
  const destination=await directory.getFileHandle(name,{create:true});
  const remove=()=>{void directory.removeEntry(name).catch(()=>{});};
  try {
    const video=await runWorker({...request,destination},signal,report);
    signal.throwIfAborted();
    dropRecentRender();
    recentRender={key,video,remove,users:0};
    return useRenderedFile(recentRender);
  } catch(error){
    setTimeout(remove,500);
    throw error;
  }
}

type SpeechEntry={controller:AbortController;promise:Promise<Blob>;users:number;complete:boolean};
const speechCache=new WeakMap<Blob,SpeechEntry>();

async function cachedSpeech(file:Blob,signal:AbortSignal){
  signal.throwIfAborted();
  let entry=speechCache.get(file);
  if(!entry){
    const controller=new AbortController();
    const created:SpeechEntry={controller,users:0,complete:false,promise:runWorker({kind:'speech',file},controller.signal)};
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
  if(kind==='proxy') return runWorker({kind,file},signal);
  const wav=await cachedSpeech(file,signal);
  if(kind==='speech') return wav;
  return runWorker({kind:'transcription',file:wav},signal);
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
  const key=JSON.stringify([start,end,framing]);
  const clip=recentTrim?.source===file && recentTrim.key===key
    ? recentTrim.clip
    : await runWorker({kind:'trim',file,start,end,framing},signal,report);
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
  const blob=await runWorker({kind:'analyze',file,binSeconds},signal);
  return JSON.parse(await blob.text()) as {binSeconds:number;duration:number;bins:number[]};
}
