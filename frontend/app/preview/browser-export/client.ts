import type { Editor } from '../../../../shared/editor';
import { exportAllowed, type MediaLimits } from '../../../../shared/export-policy';
import { hasVideoTransform } from '../../../../shared/video-clip';
import type { PreviewExportExtras, PreviewExportProgress, PreviewExportSettings } from '../../editor/studio';

export function browserExportIssue(editor:Editor,settings:PreviewExportSettings,limits?:MediaLimits,
  replacementAudio?:File,extras?:PreviewExportExtras){
  if(!limits) return 'Could not verify your export plan.';
  if(limits.tier==='free' || limits.mp4PricePaise || settings.purchaseId) return 'Browser MP4 export requires Creator or Studio.';
  if(!exportAllowed(limits.tier,settings)) return 'Your plan does not include these export settings.';
  if(settings.cleanAudio || (settings.speed??1)!==1 || replacementAudio || (editor.video && (hasVideoTransform(editor.video) || (!settings.omitAudio && editor.video.volume!==100)))){
    return 'Browser export does not yet support these clip or audio adjustments.';
  }
  if(extras?.subjectMask || extras?.brollFiles?.size || extras?.customFontFiles?.length || editor.customFonts?.length){
    return 'Browser export does not yet support subject masks, B-roll or custom fonts.';
  }
  if(editor.captions.some(cue=>{
    const style={...editor.style,...cue.style};
    return cue.broll || cue.subjectAccent || style.templateId || style.risingWords || style.decoration
      || (style.layer && style.layer!=='front')
      || ['editorialRise','wordPill','softReveal','wordSpotlight'].includes(style.appearance??'')
      || cue.words?.some(word=>word.style) || cue.untimedWordStyles?.length || cue.untimedEmphasis?.length
      || /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(cue.text);
  })) return 'One or more captions use a template or effect that browser export does not yet support.';
}

type ExportRequest={kind:'export';file:Blob;editor:Editor;settings:PreviewExportSettings;maxSeconds:number;tier:MediaLimits['tier']};
type MediaRequest={kind:'proxy'|'speech'|'transcription';file:Blob};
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

export async function browserExport(request:ExportRequest,report:(progress:PreviewExportProgress)=>void,signal:AbortSignal){
  const directory=await navigator.storage.getDirectory();
  signal.throwIfAborted();
  const name='captionroom-render-'+crypto.randomUUID()+'.mp4';
  const destination=await directory.getFileHandle(name,{create:true});
  const release=()=>{void directory.removeEntry(name).catch(()=>{});};
  try {
    return {video:await runWorker({...request,destination},signal,report),release};
  } catch(error){
    setTimeout(release,500);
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

export async function browserMedia(kind:MediaRequest['kind'],file:Blob,signal:AbortSignal){
  if(kind==='proxy') return runWorker({kind,file},signal);
  const wav=await cachedSpeech(file,signal);
  if(kind==='speech') return wav;
  return runWorker({kind:'transcription',file:wav},signal);
}
