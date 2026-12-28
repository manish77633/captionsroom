'use client';

import {clipperMediaLimits} from '../../../shared/clipper-plan';

import { useCallback, useEffect, useRef, useState } from 'react';
import { StudioPreview, type PreviewAligner, type PreviewAudioCleaner, type PreviewAudioImporter, type PreviewExporter, type PreviewExportProgress, type PreviewMedia, type PreviewTranscriber } from '../editor/studio';
import { useQueryClient } from '@tanstack/react-query';
import {useRouter} from 'next/navigation';
import {loginLink} from '../../../shared/auth-destination';
import { ApiError,accountRequest,api,hasSeenAccount,message } from '../api';
import { notifyGenerationUsage } from '../generation-notify';
import { localPreviewAudioMaxBytes, localPreviewAudioMaxMiB, localPreviewMaxBytes, localPreviewMaxMiB } from '../../../shared/local-preview';
import type { Editor } from '../../../shared/editor';
import { applyClipperTemplateToAll, loadClipperMediaFiles, loadPreviewVideo, loadSavedCaptions, saveCaptions, saveLocalProjectEdit, savePreviewVideo, syncClipperClipEditor, videoFingerprint, type SavedPreviewVideo } from './saved-captions';
import {tabApiUrl} from '../tab-session';
import { demoMedia, landingDemoEditor } from './demo';
import { readVideoMetadata } from './video-metadata';
import {clipDurationError,exportPolicies,type MediaLimits} from '../../../shared/export-policy';
import {readSpeechWav} from '../../../shared/browser-speech';
import {BrowserCaptionExportError,compatibleBrowserCaptions} from './browser-export/compatible-captions';

const sampleSource=demoMedia.video;
const landingDemoMedia={...demoMedia,id:'captionroom-landing-demo',name:'Sample reel',video:'/videos/captioner-preview.mp4'};
const embeddedDemoEditor={
  ...landingDemoEditor,
  style:{...landingDemoEditor.style,background:'#111729',backgroundOpacity:1},
};
const localPreview=process.env.NODE_ENV==='development';
const browserModeEnabled=localPreview && process.env.NEXT_PUBLIC_BROWSER_MP4_PROTOTYPE==='1';
const browserBetaLimits:MediaLimits={tier:'free',clipSeconds:exportPolicies.free.clipSeconds};

async function readSampleVideo(signal:AbortSignal):Promise<Blob>{
  const response=await fetch(sampleSource,{signal});
  if(!response.ok) throw new Error('The sample video could not be loaded.');
  return await response.blob();
}

function requestExport(url:string,data:FormData,report:(progress:PreviewExportProgress)=>void,signal:AbortSignal):Promise<Blob>{
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const id=crypto.randomUUID(), request=new XMLHttpRequest();
    const statusController=new AbortController();
    let polling=false, receiving=false, timer:ReturnType<typeof setInterval>|undefined;
    const abort=()=>request.abort();
    const poll=async()=>{
      if(polling || receiving) return;
      polling=true;
      try {
        const response=await fetch('/api/local-preview/render-progress/'+id,{signal:statusController.signal,cache:'no-store'});
        if(response.ok){
          const progress=await response.json() as PreviewExportProgress;
          if(!receiving && !statusController.signal.aborted) report(progress);
        }
      } catch { /* The upload response reports export failures. */ }
      finally {polling=false;}
    };
    const transferPercent=(event:ProgressEvent)=>event.lengthComputable?Math.floor(event.loaded/event.total*100):undefined;
    request.open('POST',url);
    request.setRequestHeader('X-Render-Id',id);
    request.responseType='blob';
    request.upload.onprogress=event=>report({stage:'uploading',percent:transferPercent(event)});
    request.upload.onload=()=>{report({stage:'preparing'});void poll();timer=setInterval(()=>void poll(),750);};
    request.onprogress=event=>{
      if(request.status!==200) return;
      receiving=true;
      report({stage:'downloading',percent:transferPercent(event)});
    };
    request.onload=()=>{
      const blob=request.response as Blob;
      if(request.status===200 && blob?.type.startsWith('video/mp4')){resolve(blob);return;}
      void blob?.text().then(body=>{
        let detail:string|undefined;
        try {detail=JSON.parse(body).error;} catch { /* The proxy can return HTML. */ }
        reject(new Error(detail || (request.status>=500?'The local renderer stopped responding. Try again or use 720p at Standard quality.':`Export failed (HTTP ${request.status}).`)));
      },reject);
      if(!blob) reject(new Error('The local renderer returned an empty response.'));
    };
    request.onerror=()=>reject(new Error('Connection to the local renderer was interrupted. Try the export again.'));
    request.onabort=()=>reject(signal.reason ?? new DOMException('Export cancelled','AbortError'));
    request.onloadend=()=>{clearInterval(timer);statusController.abort();signal.removeEventListener('abort',abort);};
    signal.addEventListener('abort',abort,{once:true});
    report({stage:'uploading',percent:0});
    request.send(data);
  });
}

type AccountSnapshot={revision:number;editor:Editor;mediaKey?:string};
export function PreviewWorkspace({scope,snapshot,mediaLimits,legacyRenderer,browserBeta,embedded,storageScopeOverride,clipperClipId}: {scope?:string;snapshot?:AccountSnapshot;mediaLimits?:MediaLimits;legacyRenderer?:boolean;browserBeta?:boolean;embedded?:boolean;storageScopeOverride?:string;clipperClipId?:string}){
  const browserOnly=Boolean(browserBeta || (browserModeEnabled && !legacyRenderer));
  const storageScope=embedded ? undefined : storageScopeOverride ?? scope ?? (browserBeta?'captionroom-browser-beta':undefined);
  const [accountLimits,setAccountLimits]=useState<MediaLimits>();
  const limits=clipperClipId?clipperMediaLimits:!scope && browserBeta?(accountLimits??browserBetaLimits):mediaLimits;
  useEffect(()=>{
    if(scope || !browserBeta || embedded) return;
    const controller=new AbortController();
    void accountRequest<{mediaLimits?:MediaLimits}>('/account',{signal:controller.signal})
      .then(result=>{if(!controller.signal.aborted && result.mediaLimits) setAccountLimits(result.mediaLimits);},()=>{});
    return ()=>controller.abort();
  },[scope,browserBeta,embedded]);
  const client=useQueryClient();
  const router=useRouter();
  const [selection,setSelection]=useState<{file:File;media:PreviewMedia;key?:string;editor?:Editor}>();
  const [pendingPreview,setPendingPreview]=useState<PreviewMedia>();
  const [proxy,setProxy]=useState<{id:string;url:string}>();
  const proxyRef=useRef<{id:string;url:string}|undefined>(undefined);
  const [showSample,setShowSample]=useState(!scope);
  const [restoring,setRestoring]=useState(Boolean(storageScope));
  const [problem,setProblem]=useState('');
  const [loading,setLoading]=useState(false);
  const [rendering,setRendering]=useState(false);
  const [transcribing,setTranscribing]=useState(false);
  const fileInput=useRef<HTMLInputElement>(null);
  const saveCurrent=useRef<(()=>Promise<void>)|null>(null);
  const opening=useRef(false);
  const serverSnapshot=useRef(snapshot);
  const saveAccountEditor=useCallback(async(editor:Editor,mediaKey:string,duration:number)=>{
    const current=serverSnapshot.current;
    if(!scope || !current) return;
    const {revision}=await api<{revision:number}>('/projects/'+scope+'/local-editor','PUT',{
      editor,mediaKey,duration,revision:current.revision,
    });
    serverSnapshot.current={editor,mediaKey,revision};
  },[scope]);
  const restoreEditor=useCallback(async(mediaKey:string,duration:number)=>{
    const current=serverSnapshot.current;
    const local=await loadSavedCaptions(mediaKey,duration);
    if(current?.mediaKey===mediaKey && current.editor.captions.every(caption=>caption.end<=duration)) return current.editor;
    if(current && !current.mediaKey && local){
      try {await saveAccountEditor(local,mediaKey,duration);}
      catch(error){setProblem(message(error));}
    }
    return local;
  },[saveAccountEditor]);
  function selectVideo(saved:SavedPreviewVideo,editor:Editor|undefined,url:string){
    const {file,key,duration,width,height}=saved;
    setSelection({file,key,editor,media:{duration,width,height,id:crypto.randomUUID(),name:file.name,video:url}});
  }

  useEffect(()=>{
    if(!storageScope) return;
    let cancelled=false;
    void (async()=>{
      try{
        const saved=await loadPreviewVideo(storageScope);
        if(saved==='empty'){
          if(!cancelled) setShowSample(false);
        } else if(saved){
          const editor=await restoreEditor(saved.key,saved.duration);
          if(!cancelled) selectVideo(saved,editor,URL.createObjectURL(saved.file));
        }
      } catch {
        if(!cancelled) setProblem('Could not restore the locally saved video.');
      } finally {if(!cancelled) setRestoring(false);}
    })();
    return ()=>{cancelled=true;};
  },[storageScope,restoreEditor]);
  useEffect(()=>{
    if(selection) return ()=>{
      URL.revokeObjectURL(selection.media.video);
      if(proxyRef.current?.id===selection.media.id){
        URL.revokeObjectURL(proxyRef.current.url);
        proxyRef.current=undefined;
      }
    };
  },[selection]);
  useEffect(()=>{
    if(!browserOnly || !selection || rendering || transcribing || proxyRef.current?.id===selection.media.id ||
      Math.max(selection.media.width,selection.media.height)<=640) return;
    const controller=new AbortController();
    void import('./browser-export/client').then(({browserMedia})=>browserMedia('proxy',selection.file,controller.signal)).then(blob=>{
      if(controller.signal.aborted) return;
      const next={id:selection.media.id,url:URL.createObjectURL(blob)};
      proxyRef.current=next;
      setProxy(next);
    }).catch(()=>{});
    return ()=>controller.abort();
  },[selection,browserOnly,rendering,transcribing]);

  async function removeVideo(hideSample=false){
    if(opening.current || rendering || transcribing) return;
    opening.current=true;
    setLoading(true);
    setProblem('');
    try {
      await saveCurrent.current?.();
      await savePreviewVideo(hideSample?'empty':null,storageScope);
      setSelection(undefined);
      setShowSample(!hideSample);
    } catch(error) {setProblem(message(error));}
    finally {opening.current=false;setLoading(false);}
  }

  async function useVideo(file:File){
    if(!storageScope) return;
    if(opening.current || rendering || transcribing) return;
    setProblem('');
    if(file.size<=0 || (!browserOnly && file.size>localPreviewMaxBytes)){
      setProblem(browserOnly?'Choose a non-empty video.':`Choose a non-empty video up to ${localPreviewMaxMiB} MiB for this local preview.`);
      return;
    }
    opening.current=true;
    setLoading(true);
    const url=URL.createObjectURL(file);
    try {
      const info=await readVideoMetadata(url);
      const durationError=clipDurationError(info.duration,limits?.clipSeconds??900);
      if(durationError) throw new Error(durationError);
      const previousSave=saveCurrent.current?.();
      if(browserOnly){
        setPendingPreview({...info,id:crypto.randomUUID(),name:file.name,video:url});
      }
      await previousSave;
      const fingerprint=await videoFingerprint(file);
      const key=storageScope+':'+fingerprint;
      const current=serverSnapshot.current;
      const replacing=Boolean(scope && current && current.mediaKey!==key &&
        (current.mediaKey || current.editor.captions.length));
      let editor:Editor|undefined;
      if(replacing && current){
        const lastCaptionEnd=current.editor.captions.at(-1)?.end ?? 0;
        if(lastCaptionEnd>info.duration)
          throw new Error(`This draft has subtitles through ${lastCaptionEnd.toFixed(2)} s. Choose a video at least that long to keep all subtitle timings.`);
        editor={...current.editor,video:undefined};
      } else {
        editor=await restoreEditor(key,info.duration);
      }
      const saved={file,key,...info};
      if(replacing && editor){
        const previous=await loadPreviewVideo(scope);
        await saveCaptions(key,editor);
        await savePreviewVideo(saved,storageScope);
        try {await saveAccountEditor(editor,key,info.duration);}
        catch(error){
          await savePreviewVideo(previous??null,scope);
          throw error;
        }
      } else {
        await savePreviewVideo(saved,storageScope);
      }
      if(scope) await saveLocalProjectEdit(scope).catch(()=>{});
      selectVideo(saved,editor,url);
    } catch(error) {
      URL.revokeObjectURL(url);
      setProblem(error instanceof DOMException && error.name==='QuotaExceededError'
        ?'There is not enough browser storage to save this video.' : message(error));
    } finally {setPendingPreview(undefined);opening.current=false;setLoading(false);}
  }

  async function finishAccountProject(keep:boolean,editor:Editor){
    if(!scope) return;
    if(keep && selection?.key && !serverSnapshot.current?.mediaKey){
      await saveAccountEditor(editor,selection.key,selection.media.duration);
    }
    await api('/projects/'+scope+(keep?'/archive':''),keep?'POST':'DELETE');
  }

  async function requireAnonymousPreview(){
    const signedIn=await api('/account').then(()=>true,error=>{
      if(error instanceof ApiError&&error.status===401) return false;
      if(!hasSeenAccount()) return false;
      throw new Error('Could not verify your account. Reopen your project from Studio and try again.');
    });
    if(signedIn) throw new Error('Open a project from Studio to save generations and MP4 exports to your account.');
  }

  const exportVideo:PreviewExporter=async(editor,media,settings,onProgress,signal,replacementAudio,extras)=>{
    setRendering(true);
    try {
      if(!scope && !browserBeta) await requireAnonymousPreview();
      const selectedFile=selection?.media.id===media.id?selection.file:undefined;
      const filename=(selection?.file.name.replace(/\.[^./\\]+$/,'') || 'mr-finance-demo')+'-captioned.mp4';
      let rendered:Blob;
      let release:(()=>void)|undefined;
      if(browserOnly){
        if(!selectedFile) throw new Error('Import a local video before exporting.');
        const [{browserExport,browserExportIssue},current]=await Promise.all([
          import('./browser-export/client'),
          clipperClipId?clipperMediaLimits:!scope && browserBeta
            ? accountRequest<{mediaLimits?:MediaLimits}>('/account',{signal}).then(r=>r.mediaLimits??browserBetaLimits,()=>browserBetaLimits)
            : accountRequest<{mediaLimits?:MediaLimits}>('/account',{signal}).then(r=>r.mediaLimits),
        ]);
        signal.throwIfAborted();
        if(!current) throw new Error('Could not verify your export plan.');
        const exportEditor=settings.simpleCaptions?compatibleBrowserCaptions(editor):editor;
        const issue=browserExportIssue(exportEditor,settings,current,replacementAudio,settings.simpleCaptions?undefined:extras);
        if(issue){
          const compatibleIssue=browserExportIssue(compatibleBrowserCaptions(editor),{...settings,simpleCaptions:true},current,replacementAudio);
          if(!settings.simpleCaptions && !compatibleIssue) throw new BrowserCaptionExportError(issue);
          throw new Error(issue);
        }
        const customFonts=settings.simpleCaptions || !extras?.customFontFiles?.length
          ? undefined
          : await Promise.all(extras.customFontFiles.map(async fontFile=>({
            family:fontFile.name.replace(/\.(ttf|otf)$/i,''),
            bytes:await fontFile.arrayBuffer(),
          })));
        const brollAssets=settings.simpleCaptions || !extras?.brollFiles?.size
          ? undefined
          : editor.captions.flatMap(cue=>{
            const broll=cue.broll;
            const blob=broll?extras.brollFiles?.get(broll.id):undefined;
            return broll && blob?[{id:broll.id,kind:broll.kind,blob}]:[];
          });
        const result=await browserExport({
          kind:'export',file:selectedFile,editor:exportEditor,settings,maxSeconds:current.clipSeconds,tier:current.tier,
          customFonts,
          subjectMask:settings.simpleCaptions?undefined:extras?.subjectMask,
          brollAssets,
          clipperAssets:exportEditor.clipperMedia?.length?await loadClipperMediaFiles(exportEditor):undefined,
          replacementAudio:settings.omitAudio || editor.video?.muted?undefined:replacementAudio,
        },onProgress,signal);
        rendered=result.video;
        release=result.release;
      } else {
        rendered=await exportWithFfmpeg(selectedFile,filename);
      }
      if(signal.aborted){release?.();signal.throwIfAborted();}
      const url=URL.createObjectURL(rendered);
      const anchor=document.createElement('a');
      anchor.href=url;
      anchor.download=filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(()=>{URL.revokeObjectURL(url);release?.();},30000);
    } finally {setRendering(false);}

    async function exportWithFfmpeg(selectedFile:File|undefined,filename:string){
      const configured=await fetch('/api/local-preview/health',{signal}).then(async response=>response.ok && (await response.json()).available===true,()=>false).catch(()=>false);
      signal.throwIfAborted();
      if(!configured) throw new Error('Start the local renderer with npm run preview:render, or sign in to export through the cloud worker.');
      const file=selectedFile ?? await readSampleVideo(signal);
      const data=new FormData();
      data.set('video',file,selection?.file.name || 'mr-finance-demo.mp4');
      if(replacementAudio && !settings.omitAudio && !editor.video?.muted) data.set('audio',replacementAudio);
      if(extras?.customFontFiles?.length){
        for(const fontFile of extras.customFontFiles) data.append('customFont',fontFile,fontFile.name);
      }
      if(extras?.subjectMask) data.set('subjectMask',extras.subjectMask,'subject-mask.mp4');
      if(extras?.brollFiles?.size){
        for(const [id,brollFile] of extras.brollFiles) data.set(`broll:${id}`,brollFile,brollFile.name);
      }
      const {purchaseId,...renderSettings}=settings;
      data.set('settings',JSON.stringify({editor,...renderSettings}));
      let target='/api/local-preview/render';
      if(scope){
        await api('/account');
        target=(await tabApiUrl('/projects/'+scope+'/local-exports'))+'?'+new URLSearchParams({name:filename,...(purchaseId?{purchaseId}:{})});
      }
      const rendered=await requestExport(target,data,onProgress,signal);
      signal.throwIfAborted();
      if(scope){
        void client.invalidateQueries({queryKey:['exports']});
        void client.invalidateQueries({queryKey:['account-activity']});
        void client.invalidateQueries({queryKey:['admin']});
      }
      return rendered;
    }
  };

  const transcribeVideo:PreviewTranscriber=async({spoken,script,target},signal,source)=>{
    if(!scope && !clipperClipId) throw new Error('Sign in to generate subtitles.');
    setTranscribing(true);
    const timeout=AbortSignal.timeout(150_000);
    signal=AbortSignal.any([signal,timeout]);
    try {
      const video=source ?? selection?.file ?? await readSampleVideo(signal);
      const query=new URLSearchParams({spoken,script});
      if(target) query.set('target',target);
      const body=browserOnly?await (await import('./browser-export/client')).browserMedia('transcription',video,signal):video;
      const options={method:'POST',headers:{'Content-Type':browserOnly?'audio/ogg':'application/octet-stream'},body,signal};
      const endpoint=clipperClipId?'/clipper/transcribe?'+query:'/projects/'+scope+'/local-transcribe?'+query;
      const result=await accountRequest<{captions:Awaited<ReturnType<PreviewTranscriber>>}>(endpoint,options);
      if(clipperClipId) void client.invalidateQueries({queryKey:['clipper','usage']});
      else notifyGenerationUsage(client);
      return result.captions;
    } catch(error){
      if(timeout.aborted) throw new Error('Subtitle generation timed out. Try again when the connection is stable.');
      throw error;
    } finally {setTranscribing(false);}
  };

  const loadWaveform=useCallback(async(signal:AbortSignal,source?:Blob)=>{
    const body=source??selection?.file;
    if(!body) throw new Error('Choose a local video.');
    if(browserOnly){
      const wav=await (await import('./browser-export/client')).browserMedia('speech',body,signal);
      const audio=readSpeechWav(new Uint8Array(await wav.arrayBuffer()));
      if(!audio) throw new Error('The browser could not read the waveform.');
      const count=Math.min(900,Math.max(120,Math.ceil(audio.duration*10)));
      return Array.from({length:count},(_,bucket)=>{
        let peak=0;
        const from=Math.floor(bucket*audio.frames/count),to=Math.floor((bucket+1)*audio.frames/count);
        for(let i=from;i<to;i++) peak=Math.max(peak,Math.abs(audio.sample(i)));
        return peak;
      });
    }
    const response=await fetch('/api/local-preview/waveform?duration='+(selection?.media.duration??demoMedia.duration),{
      method:'POST',headers:{'Content-Type':'application/octet-stream'},body,
      signal:AbortSignal.any([signal,AbortSignal.timeout(60_000)]),
    });
    if(!response.ok) throw new Error('Could not read the video waveform.');
    const {peaks}:{peaks:number[]}=await response.json();
    return peaks;
  },[selection,browserOnly]);

  async function audioProcessingResult(response:Response){
    if(!response.ok || !response.headers.get('Content-Type')?.startsWith('video/mp4')){
      const result=await response.json().catch(()=>null);
      throw new Error(result?.error || 'Could not reach the local audio renderer.');
    }
    return response.blob();
  }

  const enhanceAudio:PreviewAudioCleaner=async(signal,source)=>{
    setRendering(true);
    try {
      signal=AbortSignal.any([signal,AbortSignal.timeout(330_000)]);
      const body=source ?? selection?.file ?? await readSampleVideo(signal);
      if(browserOnly){
        const {cleanAudioInBrowser}=await import('./browser-export/audio-media');
        return await cleanAudioInBrowser(body,signal);
      }
      const response=await fetch('/api/local-preview/clean-audio',{method:'POST',signal,body,
        headers:{'Content-Type':'application/octet-stream'}});
      return await audioProcessingResult(response);
    } finally {setRendering(false);}
  };

  const importAudio:PreviewAudioImporter=async(file,signal)=>{
    if(!file.size || file.size>localPreviewAudioMaxBytes) throw new Error(`Choose a non-empty audio file up to ${localPreviewAudioMaxMiB} MiB.`);
    setRendering(true);
    try{
      signal=AbortSignal.any([signal,AbortSignal.timeout(330_000)]);
      const video=selection?.file ?? await readSampleVideo(signal);
      if(browserOnly){
        const {replaceAudioInBrowser}=await import('./browser-export/audio-media');
        return await replaceAudioInBrowser(video,file,signal);
      }
      if(video.size+file.size>localPreviewMaxBytes) throw new Error(`Choose a combined video and audio upload under ${localPreviewMaxMiB} MiB.`);
      const body=new FormData();
      body.set('video',video);
      body.set('audio',file);
      return await audioProcessingResult(await fetch('/api/local-preview/replace-audio',{method:'POST',signal,body}));
    } finally {setRendering(false);}
  };

  const alignVideo:PreviewAligner=async(editor,spoken,signal,source)=>{
    setTranscribing(true);
    try{
      const form=new FormData();
      const video=source??selection?.file??await readSampleVideo(signal);
      if(browserOnly) form.set('speech',await (await import('./browser-export/client')).browserMedia('speech',video,signal),'speech.wav');
      else form.set('video',video);
      form.set('settings',JSON.stringify({editor,spoken}));
      const response=await fetch('/api/local-preview/align',{method:'POST',body:form,signal});
      const result=await response.json().catch(()=>null);
      if(!response.ok || !Array.isArray(result?.captions)) throw new Error(result?.error || 'Could not connect to the local audio aligner.');
      return result.captions;
    }finally{setTranscribing(false);}
  };

  const generateSubjectMask=async(signal:AbortSignal,source?:Blob)=>{
    setRendering(true);
    const timeout=AbortSignal.timeout(10*60_000);
    try {
      const merged=AbortSignal.any([signal,timeout]);
      const body=source ?? selection?.file ?? await readSampleVideo(merged);
      if(browserOnly){
        const {generateBrowserSubjectMask}=await import('./browser-export/subject-mask');
        return await generateBrowserSubjectMask(body,merged);
      }
      const response=await fetch('/api/local-preview/subject-mask',{
        method:'POST',signal:merged,body,headers:{'Content-Type':'application/octet-stream'},
      });
      if(!response.ok || !response.headers.get('Content-Type')?.startsWith('video/mp4')){
        const result=await response.json().catch(()=>null);
        throw new Error(result?.error || 'Could not generate subject mask. Ensure the local renderer is running.');
      }
      return await response.blob();
    } catch(error){
      if(timeout.aborted && !signal.aborted) throw new Error('Subject mask generation timed out. Try a shorter clip.');
      throw error;
    } finally {setRendering(false);}
  };

  const mediaBusy=loading || rendering || transcribing;
  function openStudio(){
    void api('/account').then(()=>router.push('/studio'),error=>{
      if(error instanceof ApiError && error.status===401) router.push(loginLink('/studio'));
      else setProblem(message(error));
    });
  }
  return <div className={embedded ? 'preview-workspace landing-studio' : 'preview-workspace'} aria-busy={loading || restoring} inert={Boolean(pendingPreview)}
    onDragOver={event=>{if(storageScope && !event.defaultPrevented && event.dataTransfer.types.includes('Files')){event.preventDefault();event.dataTransfer.dropEffect='copy';}}}
    onDrop={event=>{
      if(!storageScope || event.defaultPrevented || !event.dataTransfer.files.length) return;
      event.preventDefault();
      const file=event.dataTransfer.files[0];
      if(file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name)) void useVideo(file);
      else setProblem('Choose a video file.');
    }}>
    {storageScope && !restoring && <input ref={fileInput} type="file" aria-label="Choose local video" accept="video/mp4,video/webm,video/quicktime,.mov,.m4v,.mkv" hidden
      onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file) void useVideo(file);}}/>}
    {restoring ? <p className="hint preview-restore" role="status">Opening editor…</p> :
      <StudioPreview key={pendingPreview?.id || selection?.media.id || (showSample?'sample':'empty')} media={pendingPreview??selection?.media??(embedded?landingDemoMedia:undefined)} embedded={embedded} mediaLimits={limits} empty={!pendingPreview && !selection && !showSample} exportProjectId={scope} onExport={!pendingPreview && (browserBeta || (scope && localPreview))?exportVideo:undefined}
        browserOnly={browserOnly} browserBeta={browserBeta} proxyVideo={!pendingPreview && browserOnly && proxy && proxy.id===selection?.media.id?proxy.url:undefined}
        rendererLink={browserModeEnabled && scope && !browserBeta?{href:`/editor/${scope}${browserOnly?'?renderer=ffmpeg':''}#export`,
          label:browserOnly?'Open separate FFmpeg editor':'Open browser editor'}:undefined}
        onTranscribe={!pendingPreview && (scope || clipperClipId) && (localPreview || browserBeta)?transcribeVideo:undefined} onRequestGeneration={storageScope?undefined:openStudio}
        onAlign={!pendingPreview && localPreview && !browserBeta?alignVideo:undefined}
        onGenerateMask={browserOnly || localPreview?generateSubjectMask:undefined}
        onCleanAudio={browserOnly || localPreview?enhanceAudio:undefined}
        onImportAudio={browserOnly || localPreview?importAudio:undefined} onChooseVideo={storageScope?()=>fileInput.current?.click():openStudio}
        onFinishProject={scope && (selection || snapshot?.mediaKey) ? finishAccountProject : undefined}
        onRemoveVideo={storageScope?()=>void removeVideo(true):undefined}
        onLoadDemo={!scope && !showSample?()=>void removeVideo():undefined}
        mediaBusy={mediaBusy} mediaProblem={problem}
        loadWaveform={!pendingPreview && (localPreview || browserBeta)?loadWaveform:undefined}
        initialEditor={pendingPreview?undefined:selection?.editor??(embedded?embeddedDemoEditor:undefined)} saveRef={!pendingPreview && selection?saveCurrent:undefined}
        onReturnToClipper={clipperClipId ? async () => { await saveCurrent.current?.(); router.push('/clipper'); } : undefined}
        onApplyClipperTemplate={clipperClipId && selection ? source=>applyClipperTemplateToAll(clipperClipId,source) : undefined}
        onSave={!pendingPreview && selection?.key ? async editor=>{
          await saveCaptions(selection.key!,editor);
          if(clipperClipId) await syncClipperClipEditor(clipperClipId,editor);
          if(scope){
            await saveLocalProjectEdit(scope);
            await saveAccountEditor(editor,selection.key!,selection.media.duration);
          }
        } : undefined}/>}
    {pendingPreview && <div className="preview-import-status" role="status">Preparing local draft… video ready</div>}
  </div>;
}
