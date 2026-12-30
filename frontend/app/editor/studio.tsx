'use client';
import { EditorSelect } from './editor-select';
import { startTransition, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type Ref, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { createStore, useStore } from 'zustand';
import * as Slider from '@radix-ui/react-slider';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, AudioLines, Captions, Check, ChevronDown, ChevronUp, CircleAlert, Clapperboard, Copy, Download, Film, Gauge, Layers, LayoutTemplate, Maximize, Minimize, Pause, Pencil, Play, Plus, Sliders, Redo2, RefreshCw, Repeat2, Rows3, Save, Scissors, Search, SlidersHorizontal, Smile, WandSparkles, TextCursorInput, Trash2, Type, Undo2, Upload, X, ZoomIn, ZoomOut } from 'lucide-react';
import Link from 'next/link';
import { ThemeToggle } from '../theme';
import surfaces from '../landing-elevation.module.css';
import { CaptionLanguagePicker } from './caption-language-picker';
import { useRouter } from 'next/navigation';
import { AccountMenu } from '../studio-ui/account-menu';
import type { StudioAccount } from '../studio-ui/account-studio';
import {TimelineCaptionClip,type ClipMode} from './timeline-caption-clip';
import { ExportProgressCard, GenerationProgressCard } from './export-progress';
import { advancedMotionTemplates, videoRatios, captionAppearances, captionEmphasisAt, captionSchema, defaultStyle, editorSchema, estimateWordTimings, splitCaption, splitCaptionAt, styleSchema, templates, tokenizeCaption, untimedWordStyles, writeCaptionEmphasis, type BrollOverlay, type BuiltInTemplate, type Caption, type CaptionWord, type CustomFontMeta, type Editor, type Style, type WordEmphasis } from '../../../shared/editor';
import { autoApplyEmojis, clearAllEmojis } from '../../../shared/caption-emoji';
import { MAX_CUSTOM_FONT_BYTES, parseCustomFont } from '../../../shared/custom-font';
import { aspectDimensions, activeWordIndex, captionPresentation, captionRenderBlocks, outputDimensions, resolveCaptionStyle, subjectAccentCue, subtitleFile, templateDisplayCues, templateMotionAt } from '../../../shared/subtitles';
import { transcriptionLanguageOptions } from '../../../shared/transcription-languages';
import {notifyGenerationUsage} from '../generation-notify';
import { Brand } from '../brand';
import { demoEditor, demoMedia } from '../preview/demo';
import { api,message,time,uploadProjectVideo, openAccountDownload } from '../api';
import { clearHandedOffVideo, getHandedOffVideo } from '../studio/video-handoff';
import { MediaTimeline, type WaveformLoader } from './media-timeline';
import { addAutoEmphasis, clearCaptionEmphasis } from '../../../shared/caption-emphasis';
import { ClipperMediaGallery, ClipperTrackLayers, useClipperLibrary } from '../clipper/clipper-editor-media';
import type { ClipperAsset } from '../preview/saved-captions';
import type { ClipperMediaItem } from '../../../shared/editor';
import { CaptionOverlay, changeCaption, mergeCaptionPair, TimingField, withEstimatedWords, WordTimingEditor } from './caption-tools';
import {CaptionPresentationControls} from './caption-presentation-controls';
import { CaptionRowStyle } from './caption-row-style';
import { CaptionMaskEditor } from './caption-mask-editor';
import { loadAllCustomFonts, removeCustomFont, saveCustomFont } from './custom-fonts';
import { SubjectMaskCanvas } from './subject-mask-canvas';
import { planSubjectAccents } from './subject-accents';
import { AccentCommand } from './accent-command';
import { WordPopover } from './word-popover';
import { WordMotionInspector } from './word-motion-inspector';
import { Clock3, Crop, LayoutGrid, Magnet, Spline } from 'lucide-react';
import { GenerationUsage, useGenerationUsage } from './generation-usage';
import { PaneDivider } from './pane-divider';
import { FontInspector, TextInspector, TextInspectorTabContext, TextInspectorWorkspace, type TextInspectorTab } from './text-inspector';
import { RisingWordsControls } from './rising-words-controls';
import { LiquidGlassControls } from './liquid-glass-controls';
import { HeroStackControls } from './hero-stack-controls';
import { heroStackPresetName, isHeroStackWord, resolveHeroStackSettings, resolveHeroWordMap } from '../../../shared/hero-stack';
import { TransitionInspector } from './transition-inspector';
import './inspector.css';
import './studio-viewport.css';
import '@fontsource-variable/outfit';
import '@fontsource-variable/jetbrains-mono';
import {defaultTemplateOrder,resolveGallerySections,templateOrderQueryKey,type TemplateOrder} from '../../../shared/template-order';
import {getTemplate} from '../../../shared/templates';
import {TemplateCard,TemplateGallery} from './template-gallery';
import { PreviewVolume, SafeViewControl, SafeViewGuide, type SafeProfile } from './preview-controls';
import { defaultVideoClip, hasVideoTransform, type VideoClip } from '../../../shared/video-clip';
import { VideoInspector, videoClipStyle } from './video-inspector';
import { VideoFilters, useVideoThumbnail } from './video-filters';
import { VideoEffectsPanel } from './video-effects-panel';
import { videoEffectFilter, videoEffectLibrary, videoEffectPose, type VideoEffect, type VideoEffectId } from '../../../shared/video-effects';
import { MediaTransformOverlay } from './media-transform-overlay';
import { MediaInspector } from './media-inspector';
import { MediaInOutDialog } from './media-inout-dialog';
import { observeCaptionTiming, syncDebugEnabled } from './timing-diagnostics';
import {clipDurationError,exportFrameRates,exportPolicies,exportQualities,exportResolutions,type ExportOptions,type ExportTier,type MediaLimits} from '../../../shared/export-policy';
import {readVideoMetadata} from '../preview/video-metadata';
import {BrowserCaptionExportError} from '../preview/browser-export/compatible-captions';
import {checkMainThreadExportPreflight} from '../preview/browser-export/preflight';
import {BrowserExportError,formatExportErrorDetails} from '../preview/browser-export/fallback-ladder';
import {acquireExportGuards} from '../preview/browser-export/export-guards';
import {
  AUTO_QUALITY_PRESETS,
  estimatePresetSeconds,
  formatApproxEta,
  isFastPresetClearlyFaster,
  matchSettingsToPreset,
  readCachedPresetFps,
  recommendAutoQualityPreset,
  resolveAutoQualityPreset,
  type AutoQualityPreset,
  type BrowserBenchmarkResult,
} from '../preview/browser-export/auto-quality';

type Project={id:string;name:string;editor:Editor;revision:number;uploaded:boolean;video:string|null;duration?:number;width?:number;height?:number;audio?:boolean;accountPreview?:boolean;browserProject?:boolean;previewOwner?:string;localMediaKey?:string;mediaLimits?:MediaLimits};
type Job={id:string;kind:string;status:string;progress:number;error?:string};
export type PreviewMedia={id:string;name:string;video:string;duration:number;width:number;height:number;audio?:boolean};
export type PreviewExportSettings=ExportOptions&{omitAudio?:boolean;cleanAudio?:boolean;speed?:number;simpleCaptions?:boolean};
export type PreviewExportProgress={stage:'preparing'|'uploading'|'rendering'|'finalizing'|'downloading';percent?:number;detail?:string;etaSeconds?:number};
export type PreviewExportExtras={customFontFiles?:File[];subjectMask?:Blob;brollFiles?:Map<string,File>};
export type PreviewExporter=(editor:Editor,media:PreviewMedia,settings:PreviewExportSettings,onProgress:(progress:PreviewExportProgress)=>void,signal:AbortSignal,replacementAudio?:File,extras?:PreviewExportExtras)=>Promise<{notice?:string}|void>;
export type PreviewBenchmarker=(editor:Editor,signal:AbortSignal)=>Promise<BrowserBenchmarkResult|undefined>;
export type PreviewMaskGenerator=(signal:AbortSignal,source?:Blob)=>Promise<Blob>;
export type PreviewTranscriber=(preferences:{spoken:string;script:string;target?:string},signal:AbortSignal,source?:Blob)=>Promise<Caption[]>;
export type PreviewAligner=(editor:Editor,spoken:string,signal:AbortSignal,source?:Blob)=>Promise<Caption[]>;
export type PreviewAudioCleaner=(signal:AbortSignal,source?:Blob)=>Promise<Blob>;
export type PreviewAudioImporter=(file:File,signal:AbortSignal)=>Promise<Blob>;
type PreviewWaveform=(signal:AbortSignal,source?:Blob)=>Promise<number[]>;
type AudioEdit={omitAudio:boolean;cleanedVideo?:string;audioReplacement?:{url:string;blob:Blob;file:File};useCleanAudio:boolean};

type PresetSelection={name:BuiltInTemplate|null;overrides:'reset'|'clear-motion'};

function clearPresetWordColors(caption:Caption):Caption {
  function clearColors(wordStyle:NonNullable<CaptionWord['style']>) {
    const next={...wordStyle};
    delete next.color;
    delete next.highlightColor;
    return next;
  }
  return {
    ...caption,
    words:caption.words?.map(word=>word.style?{...word,style:clearColors(word.style)}:word),
    untimedWordStyles:caption.untimedWordStyles?.map(mark=>({...mark,style:clearColors(mark.style)})),
  };
}

function inheritProjectPreset(caption:Caption,preset:PresetSelection):Caption {
  if(preset.overrides==='clear-motion'){
    if(caption.style?.templateId===undefined && !caption.style?.motionOverrides) return caption;
    const style={...caption.style};
    delete style.templateId;
    delete style.motionOverrides;
    return {...caption,style};
  }
  return {...clearPresetWordColors(caption),style:undefined,builtInTemplate:undefined,
    groupingMode:undefined};
}

function PreviewCaptionClock({video,playing,pausedTime,captions,style,children}:{
  video:RefObject<HTMLVideoElement|null>;playing:boolean;pausedTime:number;captions:Caption[];
  style:Style;children:(time:number)=>ReactNode;
}){
  const [playbackTime,setPlaybackTime]=useState(pausedTime);
  useEffect(()=>{
    if(!playing) return;
    let frame=0;
    let previous:Caption|null|undefined=null;
    let previousWord=-1;
    let animated=false;
    let newWordMotion=false;
    let lastPaint=-Infinity;
    let look:Style|undefined;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const player=video.current;
    if(!player) return;
    const variant=syncDebugEnabled?new URLSearchParams(window.location.search).get('clock'):null;
    const domVariant=variant==='V2'||variant==='V3';
    let anchor:{time:number;wall:number}|undefined;
    let videoFrame:number|undefined;
    const resetAnchor=()=>{anchor=undefined;};
    const resetEvents=['seeking','seeked','ratechange','play','pause','waiting'];
    const onVideoFrame:VideoFrameRequestCallback=(wall,meta)=>{
      anchor={time:meta.mediaTime,wall};
      videoFrame=player.requestVideoFrameCallback(onVideoFrame);
    };
    if(variant==='V3'&&typeof player.requestVideoFrameCallback==='function'){
      for(const event of resetEvents) player.addEventListener(event,resetAnchor);
      videoFrame=player.requestVideoFrameCallback(onVideoFrame);
    }
    const tick=()=>{
      if(player.paused || player.ended) return;
      const time=anchor&&!player.seeking?anchor.time+(performance.now()-anchor.wall)/1000*player.playbackRate:player.currentTime;
      const caption=captions.find(cue=>cue.start<=time && time<cue.end);
      const word=caption?activeWordIndex(caption,time):-1;
      const cueChanged=caption!==previous;
      const changed=cueChanged || word!==previousWord;
      if(cueChanged){
        look=caption?resolveCaptionStyle(style,caption):undefined;
        newWordMotion=Boolean(look && (look.displayLayout && look.displayLayout!=='template' ||
          caption && (caption.words??estimateWordTimings(caption)).some(item=>item.style?.motionIn || item.style?.motionHold || item.style?.motionOut)));
        animated=Boolean(look && (newWordMotion || !look.templateId && (
          !['phrase','word','wordPill'].includes(look.appearance??'phrase') ||
          look.transitionIn && look.transitionIn!=='none' || look.transitionOut && look.transitionOut!=='none' ||
          look.transitionHold==='pulse' || look.decoration==='inkLoop' ||
          !caption?.words && ['word','wordPill'].includes(look.appearance??'')
        )));
      }
      previous=caption;
      previousWord=word;
      if(changed && domVariant && !cueChanged && !animated && !look?.templateId && caption && resolveCaptionStyle(style,caption).appearance==='phrase'){
        const overlay=player.closest('.frame')?.querySelector('.caption-overlay-layout');
        overlay?.querySelectorAll<HTMLElement>('[data-timing-word]').forEach(node=>{
          node.classList.toggle('is-current',Number(node.dataset.timingWord)===word);
        });
      }else if(changed){
        lastPaint=time;
        flushSync(()=>setPlaybackTime(time));
      }else if(animated && (!newWordMotion || Math.abs(time-lastPaint)>=1/33)){
        lastPaint=time;
        setPlaybackTime(time);
      }
      if(look?.templateId){
        const overlay=player.closest('.frame')?.querySelector<HTMLElement>('.live-motion-caption');
        if(overlay){
          const motion=templateMotionAt(reduced.matches?{...look,templateId:null}:look,caption?.words??[],time,player.clientHeight);
          overlay.style.setProperty('--live-scale',String(motion.scale));
          overlay.style.setProperty('--live-opacity',String(motion.opacity));
          overlay.style.setProperty('--live-offset-x',motion.offsetX+'px');
          overlay.style.setProperty('--live-offset-y',motion.offset+'px');
        }
      }
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>{
      cancelAnimationFrame(frame);
      if(videoFrame!==undefined) player.cancelVideoFrameCallback(videoFrame);
      if(variant==='V3') for(const event of resetEvents) player.removeEventListener(event,resetAnchor);
    };
  },[playing,video,captions,style]);
  return children(playing?playbackTime:pausedTime);
}
type Snapshot={editor:Editor;audio:AudioEdit};
type Store=Snapshot & {past:Snapshot[];future:Snapshot[];edit:(next:Editor,remember?:boolean)=>void;
  editAudio:(patch:Partial<AudioEdit>)=>void;undo:()=>void;redo:()=>void};
const snapshot=({editor,audio}:Snapshot):Snapshot=>({editor,audio});
const makeStore=(editor:Editor)=>createStore<Store>(set=>({
  editor,audio:{omitAudio:false,useCleanAudio:false},past:[],future:[],
  edit:(next,remember=true)=>set(s=>({editor:next,past:remember?[...s.past.slice(-49),snapshot(s)]:s.past,future:[]})),
  editAudio:patch=>set(s=>({audio:{...s.audio,...patch},past:[...s.past.slice(-49),snapshot(s)],future:[]})),
  undo:()=>set(s=>s.past.length ? {...s.past.at(-1)!,past:s.past.slice(0,-1),future:[snapshot(s),...s.future]} : s),
  redo:()=>set(s=>s.future.length ? {...s.future[0],past:[...s.past,snapshot(s)],future:s.future.slice(1)} : s),
}));
const pending=(j:Job)=>['queued','running','retrying','cancelling'].includes(j.status);
const statusText:Record<string,string>={metadata:'Preparing video',transcription:'Generating subtitles',render:'Rendering MP4'};
const fileTypes:Record<string,string>={mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm'};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
function snapFrameAxis(value:number,pixels:number,targets:{guide:number;value:number}[]){
  let nearest:typeof targets[number]|undefined;
  let distance=8;
  for(const target of targets){
    const delta=Math.abs(target.value-value)*pixels;
    if(target.value>=.05 && target.value<=.95 && delta<=distance){
      nearest=target;
      distance=delta;
    }
  }
  return nearest;
}


export function Studio({id,renderLocal}:{id:string;renderLocal?:(project:Project)=>ReactNode}){
  const path='/projects/'+id;
  const project=useQuery({queryKey:['project',id],queryFn:()=>api<Project>(path),refetchOnWindowFocus:false});
  if(!project.data) return <main className="workspace wrap"><Brand/><p role={project.error?'alert':'status'}>{project.error?message(project.error):'Loading project…'}</p><Link href="/studio">Back to projects</Link></main>;
  if(project.data.accountPreview && renderLocal) return renderLocal(project.data);
  return <Workspace key={id} project={project.data} reload={async()=>{const fresh=await project.refetch();if(fresh.error) throw fresh.error;return fresh.data!;}}/>;
}

const sample:Project={
  ...demoMedia,revision:0,uploaded:true,editor:demoEditor,
};
const previewKey='captionroom-editor-mr-finance-demo-v2';
const localPresetsKey='captionroom-local-presets-v1';
type PersonalPreset={name:string;style:Style};

function readLocalPresets():PersonalPreset[]{
  try{
    const entries:unknown=JSON.parse(localStorage.getItem(localPresetsKey) || '[]');
    if(!Array.isArray(entries)) return [];
    return entries.slice(0,20).flatMap(entry=>{
      const style=styleSchema.safeParse(entry?.style);
      return typeof entry?.name==='string' && style.success?[{name:entry.name,style:style.data}]:[];
    });
  }catch{return [];}
}
function BrollPreviewMedia({broll,url,playing,timecode}:{broll:BrollOverlay;url:string;playing:boolean;timecode:number}){
  const ref=useRef<HTMLVideoElement>(null);
  useEffect(()=>{
    const el=ref.current;
    if(!el) return;
    const offset=Math.max(0,timecode-broll.start);
    if(Math.abs(el.currentTime-offset)>.18) el.currentTime=offset;
    if(playing && el.paused) void el.play().catch(()=>{});
    else if(!playing && !el.paused) el.pause();
  },[playing,timecode,broll.start,url]);
  const w=Math.max(.1,Math.min(1,broll.scale??.38));
  const cx=broll.x??.76,cy=broll.y??.24;
  const style:CSSProperties=broll.mode==='cutaway'
    ? {}
    : {left:`${Math.max(0,Math.min(1-w,cx-w/2))*100}%`,top:`${Math.max(0,Math.min(1-w,cy-w/2))*100}%`,width:`${w*100}%`,height:`${w*100}%`};
  const cls=`broll-preview-overlay is-${broll.mode}`;
  if(broll.kind==='video') return <video ref={ref} src={url} muted playsInline preload="metadata" className={cls} style={style} aria-hidden="true"/>;
  return <img src={url} alt="" className={cls} style={style} aria-hidden="true"/>;
}
function EditorErrorNotice({message,onDismiss,top=false}:{message:string;onDismiss?:()=>void;top?:boolean}){
  const serviceError=message.trim().toLowerCase()==='service unavailable';
  return <div role="alert" className={'editor-error-notice'+(top?' studio-alert':'')}>
    <span className="editor-error-icon"><CircleAlert size={17} aria-hidden="true"/></span>
    <div className="editor-error-content">
      <strong>{serviceError?'Service unavailable':message}</strong>
      {serviceError && <p>Try this action again in a moment.</p>}
    </div>
    {onDismiss && <button type="button" aria-label="Dismiss error" className="editor-error-dismiss" onClick={onDismiss}>
      <X size={15} aria-hidden="true"/>
    </button>}
  </div>;
}

export function StudioPreview({media,mediaLimits,onExport,onBenchmark,onTranscribe,onRequestGeneration,onAlign,onGenerateMask,onCleanAudio,onImportAudio,onChooseVideo,onFinishProject,onRemoveVideo,onLoadDemo,mediaBusy,mediaProblem,empty,loadWaveform,initialEditor,onSave,saveRef,browserOnly,browserBeta,proxyVideo,embedded,onReturnToClipper,onApplyClipperTemplate}:{
  media?:PreviewMedia;onExport?:PreviewExporter;onBenchmark?:PreviewBenchmarker;onTranscribe?:PreviewTranscriber;
  onRequestGeneration?:()=>void;
  mediaLimits?:MediaLimits;
  browserOnly?:boolean;
  browserBeta?:boolean;
  proxyVideo?:string;
  embedded?:boolean;
  onReturnToClipper?:()=>Promise<void>;
  onApplyClipperTemplate?:(source:Pick<Editor,'style'|'builtInTemplate'>)=>Promise<{count:number;undo:()=>Promise<void>}>;
  onAlign?:PreviewAligner;
  onGenerateMask?:PreviewMaskGenerator;
  onCleanAudio?:PreviewAudioCleaner;
  onImportAudio?:PreviewAudioImporter;
  onChooseVideo?:()=>void;
  onFinishProject?:(keep:boolean,editor:Editor)=>Promise<void>;
  onRemoveVideo?:()=>void;
  onLoadDemo?:()=>void;
  mediaBusy?:boolean;
  mediaProblem?:string;
  empty?:boolean;
  loadWaveform?:PreviewWaveform;
  initialEditor?:Editor;onSave?:(editor:Editor)=>Promise<void>;saveRef?:Ref<()=>Promise<void>>;
}){
  const project:Project=media ? {...media,revision:0,uploaded:true,editor:initialEditor ?? {style:defaultStyle,captions:[]}} :
    empty ? {id:'empty-preview',name:'Untitled project',video:null,revision:0,uploaded:false,editor:{style:defaultStyle,captions:[]}} : sample;
  return <Workspace key={project.id} project={{...project,mediaLimits}} reload={async()=>project}
    preview={media ?? demoMedia} previewExporter={onExport} previewBenchmark={onBenchmark} previewTranscriber={onTranscribe} onRequestGeneration={onRequestGeneration} onAlign={onAlign}
    onGenerateMask={onGenerateMask} onCleanAudio={onCleanAudio} onImportAudio={onImportAudio} onChooseVideo={onChooseVideo} onFinishProject={onFinishProject} onRemoveVideo={onRemoveVideo}
    onLoadDemo={onLoadDemo} mediaBusy={mediaBusy} mediaProblem={mediaProblem}
    loadWaveform={loadWaveform} onSave={onSave} saveRef={saveRef} browserOnly={browserOnly} browserBeta={browserBeta} proxyVideo={proxyVideo} embedded={embedded} onReturnToClipper={onReturnToClipper} onApplyClipperTemplate={onApplyClipperTemplate}/>;
}

function Workspace({project,reload,preview,previewExporter,previewBenchmark,previewTranscriber,onRequestGeneration,onAlign,onGenerateMask,onCleanAudio,onImportAudio,onChooseVideo,onFinishProject,onRemoveVideo,onLoadDemo,mediaBusy,mediaProblem,loadWaveform,onSave,saveRef,browserOnly,browserBeta,proxyVideo,embedded,onReturnToClipper,onApplyClipperTemplate}:{
  project:Project;reload:()=>Promise<Project>;preview?:PreviewMedia;previewExporter?:PreviewExporter;previewBenchmark?:PreviewBenchmarker;previewTranscriber?:PreviewTranscriber;
  browserOnly?:boolean;browserBeta?:boolean;proxyVideo?:string;
  embedded?:boolean;
  onReturnToClipper?:()=>Promise<void>;
  onApplyClipperTemplate?:(source:Pick<Editor,'style'|'builtInTemplate'>)=>Promise<{count:number;undo:()=>Promise<void>}>;
  onRequestGeneration?:()=>void;
  onAlign?:PreviewAligner;
  onGenerateMask?:PreviewMaskGenerator;
  onCleanAudio?:PreviewAudioCleaner;
  onImportAudio?:PreviewAudioImporter;
  onChooseVideo?:()=>void;
  onFinishProject?:(keep:boolean,editor:Editor)=>Promise<void>;
  onRemoveVideo?:()=>void;
  onLoadDemo?:()=>void;
  mediaBusy?:boolean;
  mediaProblem?:string;
  loadWaveform?:PreviewWaveform;
  onSave?:(editor:Editor)=>Promise<void>;saveRef?:Ref<()=>Promise<void>>;
}){
  const path='/projects/'+project.id;
  const queryClient=useQueryClient();
  const router=useRouter();
  const [signingOut,setSigningOut]=useState(false);
  const persistPreview=project.id===demoMedia.id;
  const readyLabel=preview ? (persistPreview || onSave?'Saved on this device':'Saved for this session') : 'Saved';
  const [store]=useState(()=>makeStore(project.editor));
  const {editor,audio,past,future,edit,editAudio,undo,redo}=useStore(store);
  const {omitAudio,cleanedVideo,audioReplacement,useCleanAudio}=audio;
  const audioUrls=useRef(new Set<string>());
  const saved=useRef(project.editor), revision=useRef(project.revision), saving=useRef<Promise<void>|undefined>(undefined);
  const [saveStatus,setSaveStatus]=useState(readyLabel);
  const [problem,setProblem]=useState('');
  const [offerSimpleExport,setOfferSimpleExport]=useState(false);
  const [busy,setBusy]=useState(false);
  const [timecode,setTime]=useState(0), [selected,setSelected]=useState('');
  const [showCaptions,setShowCaptions]=useState(true);
  const [safeProfile,setSafeProfile]=useState<SafeProfile>('reels');
  const [safeVisible,setSafeVisible]=useState(false);
  const [captionSetupOpen,setCaptionSetupOpen]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [monitorMuted,setMonitorMuted]=useState(false);
  const [repeatPlayback,setRepeatPlayback]=useState(!onReturnToClipper);
  const [monitorVolume,setMonitorVolume]=useState(30);
  const [guideOpacity,setGuideOpacity]=useState(80);
  const [timelineMode,setTimelineMode]=useState<'line'|'word'>('line');
  const [timelineExpanded,setTimelineExpanded]=useState(false);
  const [trackHeight,setTrackHeight]=useState(34);
  const [snapPlayhead,setSnapPlayhead]=useState(false);
  const editorGrid=useRef<HTMLDivElement>(null);
  const mobilePanePicker=useRef<HTMLDivElement>(null);
  const [mobilePaneSpace,setMobilePaneSpace]=useState(0);
  const [mobilePreviewShares,setMobilePreviewShares]=useState({normal:.435,expanded:.32});
  const [compactPane,setCompactPane]=useState<'captions'|'timeline'|'inspector'>('timeline');
  const [importingAudio,setImportingAudio]=useState(false);
  const audioInput=useRef<HTMLInputElement>(null);
  const timelineBrollInput=useRef<HTMLInputElement>(null);
  const [cleaning,setCleaning]=useState(false);
  const cleanController=useRef<AbortController|undefined>(undefined);
  const restorePlayhead=useRef<number|undefined>(undefined);
  const keepPreviewPaused=useRef(false);
  const [templateEffect,setTemplateEffect]=useState('');
  const [templateSearch,setTemplateSearch]=useState('');
  const [templateCardSize,setTemplateCardSize]=useState(108);
  const [activePreset,setActivePreset]=useState<{name:string;source:'built-in'|'saved';cue?:string}>();
  const presetImport=useRef<HTMLInputElement>(null);
  const [localPresets,setLocalPresets]=useState<PersonalPreset[]>([]);
  const [templateSource,setTemplateSource]=useState<'built-in'|'saved'>('built-in');
  const [advancedOnly,setAdvancedOnly]=useState(false);
  const [frameSelected,setFrameSelected]=useState(false);
  const [frameText,setFrameText]=useState<{id:string;text:string}>();
  const [captionTool,setCaptionTool]=useState<'line'|'curve'|'timing'|'mask'>('line');
  const [selectedWord,setSelectedWord]=useState<{captionId:string;index:number}>();
  const [keepLineStyles,setKeepLineStyles]=useState(Boolean(onReturnToClipper));
  const [copiedLineStyle,setCopiedLineStyle]=useState<{style?:Partial<Style>;builtInTemplate?:BuiltInTemplate|null}>();
  const [customFonts,setCustomFonts]=useState<CustomFontMeta[]>([]);
  const customFontFilesRef=useRef(new Map<string,File>());
  const [brollUrls,setBrollUrls]=useState<Record<string,string>>({});
  const brollFilesRef=useRef(new Map<string,File>());
  const brollUrlsRef=useRef<Record<string,string>>({});
  const [maskState,setMaskState]=useState<{url?:string;blob?:Blob;busy:boolean}>({busy:false});
  const maskUrlRef=useRef<string|undefined>(undefined);
  const maskController=useRef<AbortController|undefined>(undefined);
  const [emojiNotice,setEmojiNotice]=useState('');
  const curveDrag=useRef<{changed:boolean}|null>(null);
  const frameGesture=useRef<{initialX:number;initialY:number;caption:string;style:Style;resize:boolean;changed:boolean;width:number;height:number;wordTarget?:{captionId:string;wordIndex:number;tierSplit?:number}}|undefined>(undefined);
  const [alignmentGuides,setAlignmentGuides]=useState<{x?:number;y?:number}>({});
  const [playbackRate,setPlaybackRate]=useState(1);
  const [exportAtPreviewSpeed,setExportAtPreviewSpeed]=useState(false);
  const [zoom,setZoom]=useState(1);
  const [captionsWidth,setCaptionsWidth]=useState<number>();
  const [inspectorWidth,setInspectorWidth]=useState<number>();
  const [editorWidth,setEditorWidth]=useState(1200);
  const minInspectorWidth=190;
  const minCaptionsWidth=260;
  const previewWidthWithDividers=352;
  const maxInspectorWidth=Math.max(minInspectorWidth,editorWidth-minCaptionsWidth-previewWidthWithDividers);
  const effectiveInspectorWidth=clamp(inspectorWidth??Math.round(editorWidth*.23),minInspectorWidth,maxInspectorWidth);
  const maxCaptionsWidth=Math.max(minCaptionsWidth,editorWidth-effectiveInspectorWidth-previewWidthWithDividers);
  const maxExpandedCaptionsWidth=maxCaptionsWidth;
  const effectiveCaptionsWidth=clamp(captionsWidth??Math.round(editorWidth*(embedded ? .72 : .52)),minCaptionsWidth,maxCaptionsWidth);
  const [embeddedTimelineReserve,setEmbeddedTimelineReserve]=useState<number>();
  const timelineReserve=embedded ? embeddedTimelineReserve??120+trackHeight*3 : 170;
  const [captionHeight,setCaptionHeight]=useState<number>();
  const [expandedHeight,setExpandedHeight]=useState<number>();
  const [expandedCaptionsWidth,setExpandedCaptionsWidth]=useState<number>();
  const [measuredCaptionsWidth,setMeasuredCaptionsWidth]=useState(430);
  const [defaultCaptionHeight,setDefaultCaptionHeight]=useState(300);
  const [maxCaptionHeight,setMaxCaptionHeight]=useState(600);
  const captionPane=useRef<HTMLElement>(null);
  const monitor=useRef<HTMLElement>(null);
  const [fullscreen,setFullscreen]=useState(false);
  const [theater,setTheater]=useState(false);
  const [timingOffset,setTimingOffset]=useState('0');
  const [styleScope,setStyleScope]=useState<'all'|'selected'>('all');
  const [wordStyleScope,setWordStyleScope]=useState<'word'|'emphasized'>('word');
  const [selectedMedia,setSelectedMedia]=useState<string>();
  const [inOutOpen,setInOutOpen]=useState(false);
  const [assetDims,setAssetDims]=useState<Record<string,{w:number;h:number}>>({});
  const handleAssetDimensions=useCallback((id:string,w:number,h:number)=>{
    setAssetDims(prev=>prev[id]?.w===w && prev[id]?.h===h?prev:{...prev,[id]:{w,h}});
  },[]);
  const [clipperRail,setClipperRail]=useState<'captions'|'audio'|'broll'>('captions');
  const clipperEditor=Boolean(onReturnToClipper);
  const mediaLibrary=useClipperLibrary(clipperEditor);
  const [clipperTemplateBatch,setClipperTemplateBatch]=useState<{count:number;undo:()=>Promise<void>}>();
  const [maxWords,setMaxWords]=useState('6'), [maxCharacters,setMaxCharacters]=useState('38'), [maxDuration,setMaxDuration]=useState('3');
  const [searchOpen,setSearchOpen]=useState(false), [search,setSearch]=useState(''), [replacement,setReplacement]=useState('');
  const video=useRef<HTMLVideoElement>(null);
  const captionBackup=useRef<HTMLInputElement>(null);
  const stage=useRef<HTMLDivElement>(null);
  const [stageSize,setStageSize]=useState({width:0,height:0});
  const [file,setFile]=useState<File|undefined>(()=>!preview && !project.uploaded ? getHandedOffVideo(project.id) : undefined);
  const [uploadPct,setUploadPct]=useState<number>();
  const [filePreview,setFilePreview]=useState('');
  const uploadController=useRef<AbortController|undefined>(undefined);
  const exportController=useRef<AbortController|undefined>(undefined);
  const transcriptionController=useRef<AbortController|undefined>(undefined);
  const [transcribing,setTranscribing]=useState(false);
  const [generationNotice,setGenerationNotice]=useState('');
  const [aligning,setAligning]=useState(false);
  const [alignmentNotice,setAlignmentNotice]=useState('');
  const [alignmentSeconds,setAlignmentSeconds]=useState(0);
  const [localExportProgress,setLocalExportProgress]=useState<PreviewExportProgress>();
  const suspendPreview=Boolean(localExportProgress);
  useLayoutEffect(()=>{
    if(suspendPreview) video.current?.load();
  },[suspendPreview]);
  const [localExported,setLocalExported]=useState(false);
  const [exportCancelling,setExportCancelling]=useState(false);
  const [exportNotice,setExportNotice]=useState('');
  const [exportErrorDetails,setExportErrorDetails]=useState('');
  const [copiedErrorDetails,setCopiedErrorDetails]=useState(false);
  const [spoken,setSpoken]=useState('auto'), [script,setScript]=useState('original');
  const [target,setTarget]=useState('');
  const generationOutput=target==='Hindi'?(script==='Roman Hindi'?(spoken==='mixed Hindi-English'?'hinglish':'roman-hindi'):'hindi-devanagari')
    :target==='English'?'english':target||'same';
  const showHindiScript=target==='Hindi' || (!target && ['auto','Hindi','mixed Hindi-English'].includes(spoken));
  const subtitleExample=(target || spoken)==='English'?'How are you?':
    showHindiScript && script==='Roman Hindi'?'Aap kaise hain?':
    showHindiScript && (script==='Devanagari' || (target || spoken)==='Hindi')?'आप कैसे हैं?':undefined;
  const policy=project.mediaLimits?exportPolicies[project.mediaLimits.tier]:undefined;
  const qualities=policy?.qualities??exportQualities;
  const resolutions=policy?.resolutions??exportResolutions;
  const frameRates=policy?.frameRates??exportFrameRates;
  const [requestedQuality,setQuality]=useState<ExportOptions['quality']>();
  const [requestedResolution,setResolution]=useState<ExportOptions['resolution']>('original');
  const [requestedFps,setFps]=useState<ExportOptions['fps']>('source');
  const exportPrice=project.mediaLimits?.mp4PricePaise;
  const browserPlanBlocked=Boolean(browserOnly && (exportPrice || project.mediaLimits?.tier==='free'));
  const [previewProxy,setPreviewProxy]=useState<string>();
  const proxyCanSwitch=!localExportProgress && !transcribing && !aligning;
  useEffect(()=>{
    if(!proxyVideo || previewProxy===proxyVideo || !proxyCanSwitch) return;
    if(video.current && video.current.readyState>=1) restorePlayhead.current=video.current.currentTime;
    setPreviewProxy(proxyVideo);
  },[previewProxy,proxyCanSwitch,proxyVideo]);
  const [exportOpen,setExportOpen]=useState(()=>typeof window!=='undefined' && window.location.hash==='#export');
  const [userOverrodeExport,setUserOverrodeExport]=useState(false);
  const [perfState,setPerfState]=useState<{version:number;sourceCodec?:string;sourceFps?:number;checking?:boolean}>({version:0});
  const activeTier:ExportTier=project.mediaLimits?.tier??'web-studio';
  const autoSourceParams=useMemo(()=>browserOnly && preview && preview.width>0 && preview.height>0
    ? {sourceWidth:preview.width,sourceHeight:preview.height,sourceFps:perfState.sourceFps,tier:activeTier}
    : undefined,[browserOnly,preview,perfState.sourceFps,activeTier]);
  const cachedPresetFps=useMemo(()=>{
    if(!autoSourceParams || perfState.version<0) return {};
    return readCachedPresetFps({
      sourceWidth:autoSourceParams.sourceWidth,
      sourceHeight:autoSourceParams.sourceHeight,
      sourceCodec:perfState.sourceCodec,
    });
  },[autoSourceParams,perfState.sourceCodec,perfState.version]);
  const hasCachedPerf=Object.keys(cachedPresetFps).length>0;
  const recommendedPreset:AutoQualityPreset=autoSourceParams
    ? recommendAutoQualityPreset({
      ...autoSourceParams,
      fpsByPreset:cachedPresetFps,
      duration:project.duration || 0,
      speed:exportAtPreviewSpeed?playbackRate:1,
    })
    : 'balanced';
  const autoResolved=autoSourceParams?resolveAutoQualityPreset(recommendedPreset,autoSourceParams):undefined;
  const defaultQuality=qualities.includes('high')?'high':qualities[qualities.length-1];
  const quality=userOverrodeExport
    ? (requestedQuality&&qualities.includes(requestedQuality)?requestedQuality:defaultQuality)
    : (autoResolved && qualities.includes(autoResolved.options.quality)?autoResolved.options.quality:defaultQuality);
  const resolution=userOverrodeExport
    ? (resolutions.includes(requestedResolution)?requestedResolution:'original')
    : (autoResolved && resolutions.includes(autoResolved.options.resolution)?autoResolved.options.resolution:'original');
  const fps=userOverrodeExport
    ? (frameRates.includes(requestedFps)?requestedFps:'source')
    : (autoResolved && frameRates.includes(autoResolved.options.fps)?autoResolved.options.fps:'source');
  const activeAutoPreset=autoSourceParams?matchSettingsToPreset({resolution,fps,quality},autoSourceParams):undefined;
  const selectAutoPreset=(preset:AutoQualityPreset)=>{
    if(!autoSourceParams) return;
    const resolved=resolveAutoQualityPreset(preset,autoSourceParams);
    setUserOverrodeExport(true);
    setResolution(resolved.options.resolution);
    setFps(resolved.options.fps);
    setQuality(resolved.options.quality);
  };
  const runManualSpeedCheck=async()=>{
    if(!previewBenchmark || perfState.checking || busy || Boolean(exportProgress)) return;
    const controller=new AbortController();
    setPerfState(prev=>({...prev,checking:true}));
    try {
      const bench=await previewBenchmark(store.getState().editor,controller.signal);
      if(bench){
        setPerfState(prev=>({version:prev.version+1,sourceCodec:bench.sourceCodec,sourceFps:bench.sourceFps,checking:false}));
      } else {
        setPerfState(prev=>({...prev,checking:false}));
      }
    } catch {
      setPerfState(prev=>({...prev,checking:false}));
    }
  };
  const [exportPreflight,setExportPreflight]=useState<{key:string;error?:string;warning?:string}>();
  const [editorDialog,setEditorDialog]=useState<
    {title:string;description:string;submit:string;discard?:()=>void;keepSubtitles?:()=>void} & (
      {confirm:()=>void} | {name:string;confirm:(name:string)=>void}
    ) | null
  >(null);
  const dialogFocus=useRef<HTMLElement|null>(null);
  const [textTab,setTextTab]=useState<TextInspectorTab>('fonts');
  const [panel,setPanel]=useState<'style'|'templates'|'transitions'|'audio'|'edit'|'filters'|'effects'|'jobs'|'caption-tools'>('templates');
  const {usage,refresh:refreshUsage}=useGenerationUsage(Boolean(previewTranscriber) && !browserBeta);
  const jobs=useQuery({queryKey:['jobs',project.id],queryFn:()=>api<Job[]>(path+'/jobs'),enabled:!preview,
    refetchInterval:q=>q.state.data?.some(pending)?1300:5000,refetchOnWindowFocus:false});
  const currentJobs=jobs.data || [];
  const transcriptionJob=jobs.data?.find(job=>job.kind==='transcription');
  const previousGeneration=useRef('');
  const generationState=transcriptionJob?transcriptionJob.id+':'+transcriptionJob.status:'';
  useEffect(()=>{
    if(generationState&&previousGeneration.current&&generationState!==previousGeneration.current) notifyGenerationUsage(queryClient);
    previousGeneration.current=generationState;
  },[generationState,queryClient]);
  const activeJobs=currentJobs.filter(pending);
  const exportProgress=localExportProgress;
  const lastSuccess=currentJobs.find(j=>j.status==='completed' && (j.kind==='transcription' || j.kind==='metadata'));
  const seen=useRef<string|undefined>(undefined);
  const account=useQuery({queryKey:['account'],queryFn:()=>api<StudioAccount & {templates:PersonalPreset[]}>('/account'),enabled:!browserBeta,retry:false});
  useEffect(()=>{if(preview && panel==='templates') setLocalPresets(readLocalPresets());},[preview,panel]);
  const duration=project.duration || 0;
  const mediaItems=editor.clipperMedia??[];
  const mediaSelection=mediaItems.find(item=>item.id===selectedMedia);
  const clipError=project.mediaLimits?clipDurationError(duration,project.mediaLimits.clipSeconds):undefined;
  const captionBlocks=useMemo(()=>captionRenderBlocks(editor.style,editor.captions,duration),[editor.style,editor.captions,duration]);
  const heroWordMap=useMemo(()=>{
    const mode=resolveHeroStackSettings(editor.style.heroStack).heroMode;
    const map=resolveHeroWordMap(editor.captions,mode);
    for(const cue of editor.captions){
      const cueStyle=resolveCaptionStyle(editor.style,cue);
      if(cue.heroWord===undefined && cueStyle.heroStack?.heroMode && cueStyle.heroStack.heroMode!==mode){
        map.set(cue.id,cueStyle.heroStack.heroMode==='none'?null:(resolveHeroWordMap([cue],cueStyle.heroStack.heroMode).get(cue.id)??null));
      }
    }
    return map;
  },[editor.captions,editor.style]);
  const clip=editor.video??defaultVideoClip;
  const [effectId,setEffectId]=useState<string>();
  const selectedEffect=clip.effects?.find(effect=>effect.id===effectId);
  const videoThumbnail=useVideoThumbnail(video,project.video??undefined,panel==='filters'||panel==='effects');
  const transformed=hasVideoTransform(clip) || Boolean(clip.grade || clip.effects?.length);
  const pictureStyle=useMemo(()=>transformed?videoClipStyle(clip,stageSize.width,stageSize.height):undefined,
    [clip,stageSize.height,stageSize.width,transformed]);
  const changeVideo=(patch:Partial<VideoClip>)=>{
    const current=store.getState().editor;
    edit({...current,video:{...defaultVideoClip,...current.video,...patch}});
  };
  const addVideoEffect=(kind:VideoEffectId)=>{
    const effects=store.getState().editor.video?.effects??[];
    if(!previewExporter || effects.length>=16 || duration<.05) return;
    const start=Math.max(0,Math.min(timecodeRef.current,duration-.05));
    const id=crypto.randomUUID();
    changeVideo({effects:[...effects,{id,kind,start,end:Math.min(duration,start+videoEffectLibrary[kind].duration),strength:.85}]});
    setEffectId(id);
  };
  const editVideoEffect=(id:string,patch?:Partial<VideoEffect>)=>{
    const effects=store.getState().editor.video?.effects??[];
    changeVideo({effects:patch?effects.map(effect=>effect.id===id?{...effect,...patch}:effect):effects.filter(effect=>effect.id!==id)});
  };
  useEffect(()=>{
    const player=video.current;
    const picture=player?.parentElement;
    if(!player || !picture || !clip.effects?.length) return;
    let frame=0;
    const update=()=>{
      cancelAnimationFrame(frame);
      const pose=videoEffectPose(clip.effects,player.currentTime);
      picture.style.setProperty('--video-effect-transform',
        `translate(${pose.x}%, ${pose.y}%) rotate(${pose.angle}deg) scale(${pose.scale})`);
      picture.style.setProperty('--video-effect-filter',
        videoEffectFilter(pose,Math.min(stageSize.width,stageSize.height))||'brightness(1)');
      if(!player.paused && !player.ended) frame=requestAnimationFrame(update);
    };
    const events=['play','pause','seeking','seeked','loadeddata','ended'];
    events.forEach(event=>player.addEventListener(event,update));
    update();
    return ()=>{
      cancelAnimationFrame(frame);
      events.forEach(event=>player.removeEventListener(event,update));
      picture.style.removeProperty('--video-effect-transform');
      picture.style.removeProperty('--video-effect-filter');
    };
  },[clip.effects,project.video,stageSize.height,stageSize.width]);
  const playbackVolume=clip.volume*monitorVolume/10000;
  useEffect(()=>{if(video.current) video.current.volume=playbackVolume;},[playbackVolume]);
  const mediaProcessing=cleaning || importingAudio;
  const hasAudio=Boolean(audioReplacement) || (project.audio ?? Boolean(preview && project.video));
  const exportSpeed=exportAtPreviewSpeed?playbackRate:1;
  const preflightKey=exportOpen && preview && browserOnly && !browserPlanBlocked
    ? `${preview.id}:${preview.width}x${preview.height}:${duration}:${editor.aspectRatio??''}:${resolution}:${quality}:${fps}:${omitAudio}:${hasAudio}:${exportSpeed}`
    : '';
  useEffect(()=>{
    if(!preflightKey || !preview) return;
    let active=true;
    let outW:number|undefined;
    let outH:number|undefined;
    if(preview.width>0 && preview.height>0){
      const [frameW,frameH]=aspectDimensions(preview.width,preview.height,editor.aspectRatio);
      [outW,outH]=outputDimensions(frameW,frameH,resolution,policy?.maxShortEdge);
    }
    void checkMainThreadExportPreflight({
      width:outW,
      height:outH,
      duration:duration>0?duration:undefined,
      speed:exportSpeed,
      quality,
      hasAudio:!omitAudio && hasAudio,
    }).then(result=>{
      if(!active) return;
      setExportPreflight({
        key:preflightKey,
        error:result.ok?undefined:result.message,
        warning:result.ok?result.warning:undefined,
      });
    });
    return ()=>{active=false;};
  },[preflightKey,preview,editor.aspectRatio,resolution,policy?.maxShortEdge,duration,exportSpeed,quality,omitAudio,hasAudio]);
  const preflightError=preflightKey && exportPreflight?.key===preflightKey?exportPreflight.error:undefined;
  const preflightWarning=preflightKey && exportPreflight?.key===preflightKey?exportPreflight.warning:undefined;
  const modifiedAudioSource=useCleanAudio?cleanedVideo:audioReplacement?.url;
  const readActiveAudioMedia=useCallback(async(signal:AbortSignal)=>{
    if(!useCleanAudio || !cleanedVideo) return audioReplacement?.blob;
    const response=await fetch(cleanedVideo,{signal});
    if(!response.ok) throw new Error('Could not read the cleaned audio.');
    return response.blob();
  },[useCleanAudio,cleanedVideo,audioReplacement]);
  const loadActiveWaveform:WaveformLoader=useCallback(async signal=>{
    if(!loadWaveform) throw new Error('Local waveform renderer unavailable.');
    return loadWaveform(signal,await readActiveAudioMedia(signal));
  },[loadWaveform,readActiveAudioMedia]);
  const active=editor.captions.find(c=>timecode>=c.start && timecode<c.end);
  const picked=editor.captions.find(c=>c.id===selected);
  const wordCue=selectedWord && picked?.id===selectedWord.captionId?picked:undefined;
  const inspectorWord=wordCue && selectedWord?(wordCue.words??estimateWordTimings(wordCue))[selectedWord.index]:undefined;
  const scopedCaption=styleScope==='selected'?picked:undefined;
  const style=scopedCaption?resolveCaptionStyle(editor.style,scopedCaption):editor.style;
  const selectedRatio=editor.aspectRatio;
  const [videoWidth,videoHeight]=aspectDimensions(project.width || stageSize.width || 640,project.height || stageSize.height || 360,selectedRatio);
  const inspectorCue=picked??active??editor.captions[0];
  const styleSample=scopedCaption ?? {id:'inspector-sample',start:0,end:1,text:''};
  const inspectorStyle=style.templateId?captionPresentation(editor.style,styleSample,videoWidth,videoHeight).style:style;
  const personalPresets=preview?localPresets:account.data?.templates ?? [];
  const templateOrder=useQuery({queryKey:templateOrderQueryKey,queryFn:()=>api<TemplateOrder>('/template-order'),
    enabled:panel==='templates',retry:false});
  const galleryOrder:TemplateOrder=templateOrder.data??defaultTemplateOrder;
  const gallerySections=resolveGallerySections(galleryOrder);
  const removedTemplates=new Set(galleryOrder.removed);
  const templateQuery=templateSearch.trim().toLowerCase();
  const visibleMotion=galleryOrder.motion.filter(id=>{
    const template=getTemplate(id);
    if(!template || removedTemplates.has(`motion:${id}`) || !template.name.toLowerCase().includes(templateQuery)) return false;
    if(templateEffect==='box') return template.box.kind!=='none';
    if(templateEffect==='word') return template.phraseMode==='single'||['color','sweep','pill','reveal','scale'].includes(template.active);
    if(templateEffect==='light') return template.active==='glow'||template.active==='stroke';
    return templateEffect!=='curve';
  });
  const visiblePresets:PersonalPreset[]=(templateSource==='saved'?personalPresets:galleryOrder.presets.filter(name=>!removedTemplates.has(`preset:${name}`)).map(name=>({name,style:templates[name]})))
    .filter(t=>templateSource!=='built-in' || !advancedOnly || Object.hasOwn(advancedMotionTemplates,t.name))
    .filter(({style:s})=>{
      switch(templateEffect){
        case 'box':return Boolean(s.glass || s.backgroundOpacity || s.appearance==='wordPill');
        case 'word':return Boolean(s.highlightColor || s.appearance?.startsWith('word') || s.appearance==='heroStack');
        case 'light':return Boolean(s.depth || s.glow || s.heroStack?.glowEnabled);
        case 'curve':return Boolean(s.arc);
        default:return true;
      }
    })
    .filter(t=>`${t.name} ${captionAppearances[t.style.appearance??'phrase']}`.toLowerCase().includes(templateQuery));
  const activeBuiltIn=scopedCaption?.builtInTemplate===undefined?editor.builtInTemplate:scopedCaption.builtInTemplate;
  const activePersonalPreset=activePreset?.source==='saved' && activePreset.cue===scopedCaption?.id
    ?personalPresets.find(preset=>preset.name===activePreset.name):undefined;
  const appliedPreset=activePersonalPreset??(activeBuiltIn?{name:activeBuiltIn,style:templates[activeBuiltIn]}:undefined);
  const appliedMotion=getTemplate(style.templateId);
  const visibleCaptions=useMemo(()=>{
    const entries=editor.captions.map((caption,index)=>({caption,index}));
    if(!searchOpen || !search) return entries;
    const query=search.toLowerCase();
    return entries.filter(({caption})=>caption.text.toLowerCase().includes(query));
  },[editor.captions,search,searchOpen]);
  const timelineWords=useMemo(()=>timelineMode==='word'?editor.captions.flatMap(caption=>
    (caption.words ?? estimateWordTimings(caption)).map((word,index)=>({word,caption,index,key:caption.id+'-'+index}))):[],[editor.captions,timelineMode]);
  const timelinePlayhead=useRef(timecode);
  timelinePlayhead.current=timecode;
  const jump=(seconds:number)=>{
    const target=Math.max(0,Math.min(duration,seconds));
    if(video.current) video.current.currentTime=target;
    setTime(target);
  };

  useEffect(()=>{
    if(!persistPreview) return;
    try {
      const stored=window.localStorage.getItem(previewKey);
      if(!stored) return;
      const result=editorSchema.safeParse(JSON.parse(stored));
      if(result.success && result.data.captions.every(c=>c.end<=duration)){
        saved.current=result.data;store.setState({editor:result.data});
      }
    } catch { setSaveStatus('Session only'); }
  },[duration,persistPreview,store]);
  useEffect(()=>()=>{
    exportController.current?.abort();
    uploadController.current?.abort();
    transcriptionController.current?.abort();
    maskController.current?.abort();
    if(maskUrlRef.current) URL.revokeObjectURL(maskUrlRef.current);
    for(const url of Object.values(brollUrlsRef.current)) URL.revokeObjectURL(url);
  },[]);
  useEffect(()=>{
    let cancelled=false;
    void loadAllCustomFonts().then(records=>{
      if(cancelled) return;
      const metas:CustomFontMeta[]=[];
      for(const rec of records){
        const {bytes,...meta}=rec;
        metas.push(meta);
        customFontFilesRef.current.set(meta.id,new File([bytes],`${meta.family}.${meta.ext}`,{type:meta.ext==='otf'?'font/otf':'font/ttf'}));
      }
      setCustomFonts(metas);
    }).catch(()=>{});
    return ()=>{cancelled=true;};
  },[]);
  useEffect(()=>{
    if(!file) return;
    const url=URL.createObjectURL(file);
    setFilePreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  useEffect(()=>{
    if(!stage.current) return;
    const observer=new ResizeObserver(([entry])=>setStageSize({width:entry.contentRect.width,height:entry.contentRect.height}));
    observer.observe(stage.current);
    return ()=>observer.disconnect();
  },[project.video]);
  useEffect(()=>{
    if(video.current && stage.current) return observeCaptionTiming(video.current,stage.current);
  },[project.video,modifiedAudioSource]);
  useEffect(()=>{
    const player=video.current;
    if(!player) return;
    let animation=0;
    // The media clock can advance while the same decoded video frame is displayed.
    const tick=()=>{
      const time=player.currentTime;
      startTransition(()=>setTime(time));
      if(!player.paused && !player.ended) animation=window.setTimeout(tick,80);
    };
    const cancel=()=>window.clearTimeout(animation);
    const start=()=>{cancel();tick();};
    const stop=()=>{cancel();setTime(player.currentTime);};
    player.addEventListener('play',start);
    player.addEventListener('pause',stop);
    player.addEventListener('ended',stop);
    if(!player.paused) start();
    return ()=>{
      cancel();
      player.removeEventListener('play',start);
      player.removeEventListener('pause',stop);
      player.removeEventListener('ended',stop);
    };
  },[project.video]);
  useEffect(()=>{
    if(video.current) video.current.playbackRate=playbackRate;
  },[playbackRate,project.video]);

  async function persist(){
    while(saving.current) await saving.current;
    const next=store.getState().editor;
    if(saved.current===next) return;
    const validated=editorSchema.safeParse(next);
    if(!validated.success || next.captions.some(c=>c.end>duration)) {
      setSaveStatus('Timing needs review');
      throw new Error(validated.success?'Captions must fit within the video':validated.error.issues[0].message);
    }
    if(onSave){
      setSaveStatus('Saving…');
      const request=onSave(validated.data).then(()=>{
        saved.current=next;setSaveStatus(readyLabel);
      }).catch(error=>{
        setSaveStatus('Unsaved');throw error;
      }).finally(()=>{saving.current=undefined;});
      saving.current=request;
      await request;
      return;
    }
    if(preview){
      try {
        if(persistPreview) window.localStorage.setItem(previewKey,JSON.stringify(validated.data));
        setSaveStatus(readyLabel);
      } catch { setSaveStatus('Session only'); }
      saved.current=next;
      return;
    }
    setSaveStatus('Saving…');
    const request=api<{revision:number}>(path+'/editor','PUT',{revision:revision.current,editor:validated.data}).then(result=>{
      revision.current=result.revision;saved.current=next;setSaveStatus('Saved');
    }).catch(error=>{setSaveStatus('Unsaved');throw error;}).finally(()=>{saving.current=undefined;});
    saving.current=request;
    await request;
  }
  const persistRef=useRef(persist);
  useImperativeHandle(saveRef,()=>async()=>persistRef.current(),[]);
  useEffect(()=>{persistRef.current=persist;});
  useEffect(()=>{
    if(editor===saved.current){
      setSaveStatus(value=>value==='Unsaved changes' ? readyLabel : value);
      return;
    }
    setSaveStatus('Unsaved changes');
    const handle=setTimeout(()=>void persistRef.current().catch(e=>setProblem(message(e))),650);
    const warn=(e:BeforeUnloadEvent)=>{if(saved.current!==store.getState().editor) e.preventDefault();};
    window.addEventListener('beforeunload',warn);
    return ()=>{clearTimeout(handle);window.removeEventListener('beforeunload',warn);};
  },[editor,readyLabel,store]);
  useEffect(()=>{
    if(!lastSuccess || seen.current===lastSuccess.id) return;
    seen.current=lastSuccess.id;
    void reload().then(fresh=>{
      if(fresh.revision>revision.current && saved.current===store.getState().editor){
        saved.current=fresh.editor;revision.current=fresh.revision;
        store.setState({editor:fresh.editor,past:[],future:[]});
      }
    }).catch(e=>setProblem(message(e)));
  },[lastSuccess,reload,store]);
  useEffect(()=>{
    if(preview || !project.video) return;
    const timer=setInterval(()=>void reload().catch(()=>{}),8*60*1000);
    return ()=>clearInterval(timer);
  },[preview,project.video,reload]);

  async function action(work:()=>Promise<unknown>,refreshJobs=true){
    setBusy(true);setProblem('');
    try{await work();if(refreshJobs) await jobs.refetch();}
    catch(e){setProblem(message(e));}
    finally{setBusy(false);}
  }
  function finishProject(keep:boolean){
    void action(async()=>{
      if(keep) await persist();
      if(onFinishProject) await onFinishProject(keep,store.getState().editor);
      else await api(path+(keep?'/archive':''),keep?'POST':'DELETE');
      await queryClient.invalidateQueries({queryKey:['projects']});
      router.push('/studio');
    },false);
  }
  function replaceVideo(){
    showEditorDialog({
      title:'Replace video',description:onFinishProject && onChooseVideo
        ? 'Keep this draft’s subtitles with a different video, or save it and start a separate project.'
        : 'Save this project as a draft in Studio, or permanently discard it before choosing another video.',
      submit:'Save draft and continue',confirm:()=>finishProject(true),discard:()=>finishProject(false),
      keepSubtitles:onFinishProject?onChooseVideo:undefined,
    });
  }
  useEffect(()=>()=>cleanController.current?.abort(),[]);
  useEffect(()=>{
    const retained=new Set([audio,...past.map(entry=>entry.audio),...future.map(entry=>entry.audio)]
      .flatMap(entry=>[entry.cleanedVideo,entry.audioReplacement?.url]));
    for(const url of audioUrls.current) if(!retained.has(url)){
      URL.revokeObjectURL(url);
      audioUrls.current.delete(url);
    }
  },[audio,past,future]);
  useEffect(()=>{
    const urls=audioUrls.current;
    return ()=>{for(const url of urls) URL.revokeObjectURL(url);};
  },[]);

  function rememberAudioUrl(blob:Blob){
    const url=URL.createObjectURL(blob);
    audioUrls.current.add(url);
    return url;
  }
  function preservePlayhead(){
    restorePlayhead.current=video.current?.currentTime;
    video.current?.pause();
  }
  function changeAudio(patch:Partial<AudioEdit>){
    const next={...audio,...patch};
    if((next.useCleanAudio?next.cleanedVideo:next.audioReplacement?.url)!==
      (useCleanAudio?cleanedVideo:audioReplacement?.url)) preservePlayhead();
    editAudio(patch);
  }
  function restoreHistory(direction:'undo'|'redo'){
    const target=direction==='undo'?past.at(-1):future[0];
    if(!target) return;
    const next=target.audio;
    if((next.useCleanAudio?next.cleanedVideo:next.audioReplacement?.url)!==
      (useCleanAudio?cleanedVideo:audioReplacement?.url)) preservePlayhead();
    if(direction==='undo') undo(); else redo();
  }
  function switchAudio(clean:boolean){
    changeAudio({useCleanAudio:clean,...(clean?{omitAudio:false}:{})});
  }

  async function cleanAudio(){
    if(!onCleanAudio || cleanController.current) return;
    const controller=new AbortController();
    cleanController.current=controller;
    setCleaning(true);setProblem('');
    try{
      const cleaned=await onCleanAudio(controller.signal,audioReplacement?.blob);
      controller.signal.throwIfAborted();
      changeAudio({cleanedVideo:rememberAudioUrl(cleaned),useCleanAudio:true,omitAudio:false});
    } catch(error){
      if(!controller.signal.aborted) setProblem(message(error));
    } finally {
      cleanController.current=undefined;
      setCleaning(false);
    }
  }
  async function importAudio(file:File){
    if(!onImportAudio || cleanController.current) return;
    const controller=new AbortController();
    cleanController.current=controller;
    setImportingAudio(true);setProblem('');
    try {
      const blob=await onImportAudio(file,controller.signal);
      controller.signal.throwIfAborted();
      changeAudio({omitAudio:false,useCleanAudio:false,cleanedVideo:undefined,
        audioReplacement:{url:rememberAudioUrl(blob),blob,file}});
    } catch(error){
      if(!controller.signal.aborted) setProblem(message(error));
    } finally {
      cleanController.current=undefined;
      setImportingAudio(false);
    }
  }
  async function savePreset(name:string,presetStyle:Style){
    if(name.length>80) throw new Error('Use a template name up to 80 characters.');
    const existing=personalPresets.filter(preset=>preset.name!==name);
    if(existing.length>=20) throw new Error('You can save up to 20 presets.');
    const next=[...existing,{name,style:presetStyle}];
    if(preview){localStorage.setItem(localPresetsKey,JSON.stringify(next));setLocalPresets(next);}
    else {await api('/account/templates','PUT',next);await account.refetch();}
    setTemplateSearch('');setTemplateEffect('');setTemplateSource('saved');
  }
  function applyMotionPreset(templateId:Style['templateId']){
    if(!templateId){
      writeStyle({templateId:null},true,undefined,{name:null,overrides:'clear-motion'});
      return;
    }
    writeStyle({...defaultStyle,templateId,arc:0,glass:null,risingWords:null,heroStack:null,
      appearance:'phrase',glow:0,depth:0,decoration:null,layer:'front'},true,undefined,{name:null,overrides:'reset'});
  }
  function applyPreset(name:string,presetStyle:Style,target?:{caption:Caption;source:'built-in'|'saved'},presetSource=templateSource){
    const source=target?.source??presetSource;
    setActivePreset({name,source,cue:target?.caption.id??scopedCaption?.id});
    const nextStyle:Style={templateId:null,risingWords:null,glass:null,heroStack:null,layer:'front',appearance:'phrase',highlightColor:null,textCase:'original',underline:false,emphasisFont:null,
      emphasisWeight:null,letterSpacing:0,lineSpacing:1.08,fontWeight:null,transitionIn:'none',transitionOut:'none',
      emphasisScale:1,emphasisCase:'inherit',emphasisUnderline:null,shadowColor:'#000000',shadowOpacity:.5,shadowAngle:45,
      glow:0,glowColor:'#dcfa7b',depth:0,depthColor:'#000000',depthOpacity:.5,depthAngle:210,
      transitionHold:'none',transitionDuration:.2,effectControls:[],inactiveWordOpacity:1,decoration:null,
      arc:0,...presetStyle};
    const builtInTemplate=source==='built-in'?name as BuiltInTemplate:undefined;
    writeStyle(nextStyle,
      true,target?.caption.id,{name:builtInTemplate??null,overrides:'reset'},target?'selected':styleScope);
  }
  async function importPreset(file:File){
    if(file.size>64*1024) throw new Error('Choose a Captionroom preset JSON under 64 KiB.');
    const value:unknown=JSON.parse(await file.text());
    const data=value as {name?:unknown;style?:unknown}|null;
    const parsed=styleSchema.safeParse(data?.style);
    if(typeof data?.name!=='string' || !data.name.trim() || !parsed.success) throw new Error('This file is missing a valid preset name or style.');
    await savePreset(data.name.trim(),parsed.data);
  }
  function showEditorDialog(dialog:NonNullable<typeof editorDialog>){
    dialogFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    setEditorDialog(dialog);
  }
  function downloadPreset(name:string){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify({name,style},null,2)],{type:'application/json'}));
    link.download='captionroom-preset.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  async function generateSubtitles(){
    setGenerationNotice('');
    const preferences={spoken,script:showHindiScript?script:'original',target:target||undefined};
    if(!previewTranscriber){
      await persist();await api(path+'/transcribe','POST',preferences);setCaptionSetupOpen(false);notifyGenerationUsage(queryClient);setPanel('jobs');return;
    }
    const controller=new AbortController();
    transcriptionController.current=controller;
    setCaptionSetupOpen(true);
    setTranscribing(true);
    try {
      const source=await readActiveAudioMedia(controller.signal);
      const captions=(await previewTranscriber(preferences,controller.signal,source)).flatMap(caption=>{
        const end=Math.min(caption.end,duration);
        const clipped=captionSchema.safeParse({...caption,end});
        if(clipped.success) return [clipped.data];
        const phrase=captionSchema.safeParse({...caption,end,words:undefined,timingSource:undefined});
        return phrase.success?[phrase.data]:[];
      });
      controller.signal.throwIfAborted();
      if(!captions.length) throw new Error('No speech was detected in this video.');
      const snapshot=store.getState().editor;
      edit({...snapshot,captions:captions.map(addAutoEmphasis)});
      await persist();
      const count=`${captions.length} caption${captions.length===1?'':'s'}`;
      const output=preferences.script==='Roman Hindi'?'Roman Hindi':
        transcriptionLanguageOptions.find(option=>option.code===target)?.label??target;
      setGenerationNotice(output?`Generated ${count} in ${output}.`:`Generated ${count}.`);
      setCaptionSetupOpen(false);
      captionPane.current?.querySelector('.pane-body')?.scrollTo({top:0});
      setSelected(captions[0].id);
      jump(captions[0].start);
    } catch(error){
      if(!controller.signal.aborted) throw error;
    } finally {
      transcriptionController.current=undefined;
      setTranscribing(false);
      void refreshUsage();
    }
  }
  async function fixAudioSync(){
    if(!onAlign || transcriptionController.current) return;
    const controller=new AbortController();
    transcriptionController.current=controller;
    const before=store.getState().editor;
    const started=performance.now();
    const elapsed=()=>Math.floor((performance.now()-started)/1000);
    const clock=setInterval(()=>setAlignmentSeconds(elapsed()),250);
    setAlignmentSeconds(0);setAligning(true);setAlignmentNotice('');
    try{
      const source=await readActiveAudioMedia(controller.signal);
      const captions=await onAlign(before,spoken,controller.signal,source);
      controller.signal.throwIfAborted();
      const current=store.getState().editor;
      if(current.captions!==before.captions) throw new Error('Captions changed during alignment. Run Fix sync again to use those edits.');
      if(captions.some(cue=>cue.end>duration)) throw new Error('Aligned captions exceeded the video timeline.');
      if(captions.some((cue,index)=>cue.id!==before.captions[index]?.id) || captions.length!==before.captions.length){
        throw new Error('The aligner returned an incomplete caption list. Run Fix sync again.');
      }
      const aligned=captions.filter(cue=>cue.timingSource==='aligned' && !cue.timingReview).length;
      const review=captions.filter(cue=>cue.timingReview).length;
      edit({...current,captions});
      const romanHindi=(spoken==='Hindi' || spoken==='mixed Hindi-English' || script==='Roman Hindi') &&
        before.captions.some(cue=>/\p{Script=Latin}/u.test(cue.text)) &&
        !before.captions.some(cue=>/\p{Script=Devanagari}/u.test(cue.text));
      setAlignmentNotice(aligned?`${aligned} ${aligned===1?'caption aligned':'captions aligned'}. ${review} need timing review.`:
        romanHindi?'No confident matches. For Hindi speech, try a Devanagari transcript or shift the existing captions in Adjust all timings.':
          'No captions matched the speech confidently. Check the transcript and spoken language.');
    }catch(error){
      if(!controller.signal.aborted){setAlignmentNotice('Alignment failed.');throw error;}
      setAlignmentNotice('Alignment canceled.');
    }finally{
      clearInterval(clock);
      setAlignmentSeconds(elapsed());
      transcriptionController.current=undefined;setAligning(false);
    }
  }
  async function importCaptionBackup(file:File){
    if(file.size>5*1024**2) throw new Error('Choose a caption file up to 5 MiB.');
    const source=await file.text();
    let value:unknown;
    if(file.name.toLowerCase().endsWith('.srt')){
      const timestamp=(stamp:string)=>{
        const [hours,minutes,seconds]=stamp.replace(',','.').split(':').map(Number);
        return hours*3600+minutes*60+seconds;
      };
      const captions=source.trim().split(/\r?\n[ \t]*\r?\n(?:[ \t]*\r?\n)*/).map(block=>{
        const lines=block.split(/\r?\n/);
        if(/^\d+$/.test(lines[0].trim())) lines.shift();
        const interval=lines.shift()?.trim().match(/^(\d{2,}:[0-5]\d:[0-5]\d[,.]\d{3})\s+-->\s+(\d{2,}:[0-5]\d:[0-5]\d[,.]\d{3})$/);
        const text=lines.join('\n').trim();
        if(!interval || !text) throw new Error('This SRT has an invalid timestamp or an empty caption.');
        return {id:crypto.randomUUID(),start:timestamp(interval[1]),end:timestamp(interval[2]),text};
      });
      value={...store.getState().editor,captions:captions.sort((a,b)=>a.start-b.start)};
    }else{
      try{value=JSON.parse(source);}catch{throw new Error('This file is not a valid caption JSON backup.');}
    }
    const parsed=editorSchema.safeParse(value);
    if(!parsed.success || parsed.data.captions.some(cue=>cue.end>duration)) throw new Error('Caption timings must fit this video and cannot overlap.');
    const replace=async()=>{
      edit(parsed.data);setSelected('');setAlignmentNotice('');
      await persist();
    };
    if(store.getState().editor.captions.length){
      showEditorDialog({title:'Import captions',description:'This file will replace the current captions.',submit:'Replace captions',
        confirm:()=>void action(replace,false)});
    }else await replace();
  }
  function beginUpload(){
    if(!file) return;
    const mime=fileTypes[file.name.split('.').at(-1)?.toLowerCase() || ''];
    if(!mime){setProblem('Choose an MP4, MOV or WebM video');return;}
    const ctrl=new AbortController();
    uploadController.current=ctrl;
    setUploadPct(0);
    void action(async()=>{
      try{
        if(project.mediaLimits){
          const url=URL.createObjectURL(file);
          try{
            const info=await readVideoMetadata(url).catch(()=>undefined);
            const error=info&&clipDurationError(info.duration,project.mediaLimits.clipSeconds);
            if(error) throw new Error(error);
          }finally{URL.revokeObjectURL(url);}
        }
        await uploadProjectVideo(path,file,mime,ctrl.signal,setUploadPct);
        clearHandedOffVideo(project.id);
        await reload();
      }finally{uploadController.current=undefined;setUploadPct(undefined);}
    });
  }
  const writeCaptions=(captions:Caption[])=>edit({...editor,captions:[...captions].sort((a,b)=>a.start-b.start)});
  const updateCaption=(id:string,patch:Partial<Caption>)=>writeCaptions(editor.captions.map(c=>c.id===id?changeCaption(c,patch):c));
  const writeStyle=(patch:Partial<Style>,remember=true,dragCaption?:string,preset?:PresetSelection,scope=styleScope)=>{
    const snapshot=store.getState().editor;
    const target=scope==='selected'?(dragCaption ?? scopedCaption?.id):undefined;
    const targetCaption=snapshot.captions.find(c=>c.id===target);
    const existing=targetCaption?.style ?? (target?undefined:snapshot.style);
    if(preset?.overrides==='reset'){
      const currentLayout=targetCaption?resolveCaptionStyle(snapshot.style,targetCaption):snapshot.style;
      patch={
        ...patch,
        displayLayout:currentLayout.displayLayout??patch.displayLayout,
        wordsPerRow:currentLayout.wordsPerRow??patch.wordsPerRow,
        size:currentLayout.size,
        wordSpacing:currentLayout.wordSpacing??patch.wordSpacing,
      };
    }
    const motion=targetCaption?resolveCaptionStyle(snapshot.style,targetCaption).templateId:snapshot.style.templateId;
    if('templateId' in patch) patch={...patch,motionOverrides:[]};
    else if(motion){
      const keys=Object.keys(patch) as NonNullable<Style['motionOverrides']>;
      patch={...patch,motionOverrides:[...new Set([...(existing?.motionOverrides??[]),...keys])]};
    }
    const addWords=(c:Caption)=>!preset && patch.highlightColor && !c.words ? withEstimatedWords(c) : c;
    if(target) edit({...snapshot,captions:snapshot.captions.map(c=>c.id===target?addWords({...((preset?.overrides==='reset' && !keepLineStyles)?clearPresetWordColors(c):c),style:preset?.overrides==='reset'?patch:{...c.style,...patch},
      ...(preset?.overrides==='reset'?{groupingMode:undefined}:{}),
      ...(preset?{builtInTemplate:preset.name}:{})}):c)},remember);
    else {
      const captions=preset && !keepLineStyles?snapshot.captions.map(c=>inheritProjectPreset(c,preset))
        :patch.highlightColor?snapshot.captions.map(addWords):snapshot.captions;
      edit({...snapshot,style:preset?.overrides==='reset'?{...defaultStyle,...patch}:{...snapshot.style,...patch},...(preset?{builtInTemplate:preset.name??undefined}:{}),captions},remember);
    }
  };
  const mergedCustomFonts=useCallback((base:Editor):CustomFontMeta[]=>{
    const byFamily=new Map<string,CustomFontMeta>();
    for(const meta of base.customFonts??[]) byFamily.set(meta.family,meta);
    for(const meta of customFonts) if(!byFamily.has(meta.family)) byFamily.set(meta.family,meta);
    return [...byFamily.values()].slice(0,12);
  },[customFonts]);
  const anyEmoji=useMemo(()=>editor.captions.some(cue=>
    cue.words?.some(word=>Boolean(word.style?.emoji)) || cue.untimedWordStyles?.some(mark=>Boolean(mark.style.emoji))),[editor.captions]);
  function flashEmoji(text:string){
    setEmojiNotice(text);
    window.setTimeout(()=>setEmojiNotice(current=>current===text?'':current),2400);
  }
  function updateWordStyleAt(captionId:string,wordIndex:number,patch:NonNullable<CaptionWord['style']>|undefined,scope:'word'|'emphasized'='word'){
    const snapshot=store.getState().editor;
    const captions=snapshot.captions.map(cue=>{
      if(scope==='word' && cue.id!==captionId) return cue;
      const tokens=tokenizeCaption(cue.text);
      const matches=(index:number)=>cue.id===captionId && index===wordIndex ||
        scope==='emphasized' && captionEmphasisAt(cue,index,tokens[index]??'')!=='none';
      if(!tokens.some((_,index)=>matches(index))) return cue;
      const next=(cue.words??estimateWordTimings(cue)).map((entry,index)=>{
        if(!matches(index)) return entry;
        if(!patch) return {...entry,style:undefined};
        const cleaned=Object.fromEntries(Object.entries({...entry.style,...patch}).filter(([,v])=>v!==undefined)) as NonNullable<CaptionWord['style']>;
        return {...entry,style:Object.keys(cleaned).length?cleaned:undefined};
      });
      return changeCaption(cue,cue.words?{words:next}:{untimedWordStyles:untimedWordStyles(next)});
    });
    edit({...snapshot,captions});
  }
  function renameWordAt(captionId:string,wordIndex:number,nextWord:string){
    const cleaned=nextWord.trim().replace(/\s+/g,'');
    if(!cleaned) return;
    const snapshot=store.getState().editor;
    const cue=snapshot.captions.find(c=>c.id===captionId);
    if(!cue) return;
    const tokens=tokenizeCaption(cue.text);
    if(!tokens[wordIndex]) return;
    tokens[wordIndex]=cleaned;
    const nextText=tokens.join(' ');
    const patch:Partial<Caption>={text:nextText};
    if(cue.words && cue.words[wordIndex]) patch.words=cue.words.map((w,i)=>i===wordIndex?{...w,text:cleaned}:w);
    if(cue.untimedWordStyles) patch.untimedWordStyles=cue.untimedWordStyles.map(m=>m.index===wordIndex?{...m,text:cleaned}:m);
    if(cue.untimedEmphasis) patch.untimedEmphasis=cue.untimedEmphasis.map(m=>m.index===wordIndex?{...m,text:cleaned}:m);
    edit({...snapshot,captions:snapshot.captions.map(c=>c.id===captionId?{...c,...patch}:c)});
  }
  function setWordEmphasisAt(captionId:string,wordIndex:number,level:WordEmphasis){
    const snapshot=store.getState().editor;
    const captions=snapshot.captions.map(cue=>{
      if(wordStyleScope==='word' && cue.id!==captionId) return cue;
      let changed=false;
      const marks=tokenizeCaption(cue.text).map((text,index)=>{
        const existing=captionEmphasisAt(cue,index,text);
        const next=(cue.id===captionId && index===wordIndex || wordStyleScope==='emphasized' && existing!=='none')?level:existing;
        changed ||= next!==existing;
        return next;
      });
      return changed?{...cue,...writeCaptionEmphasis(cue,marks)}:cue;
    });
    edit({...snapshot,captions});
  }
  const emphasizedWordCount=useMemo(()=>editor.captions.reduce((count,cue)=>
    count+tokenizeCaption(cue.text).filter((word,index)=>captionEmphasisAt(cue,index,word)!=='none').length,0),[editor.captions]);
  const [wordApplyNotice,setWordApplyNotice]=useState('');
  function flashWordNotice(text:string){
    setWordApplyNotice(text);
    window.setTimeout(()=>setWordApplyNotice(current=>current===text?'':current),2400);
  }
  function applyAutoEmphasisAll(){
    const snapshot=store.getState().editor;
    const captions=snapshot.captions.map(addAutoEmphasis);
    if(captions.some((cue,index)=>cue!==snapshot.captions[index])){
      edit({...snapshot,captions});
      const total=captions.reduce((n,cue)=>n+tokenizeCaption(cue.text).filter((w,i)=>captionEmphasisAt(cue,i,w)!=='none').length,0);
      flashEmoji(`Auto emphasis ready (${total} words)`);
    } else {
      flashEmoji('All captions already have emphasis');
    }
  }
  function clearAllEmphasis(){
    const snapshot=store.getState().editor;
    const captions=snapshot.captions.map(clearCaptionEmphasis);
    if(captions.some((cue,index)=>cue!==snapshot.captions[index])){
      edit({...snapshot,captions});
      flashEmoji('Cleared emphasis');
    }
  }
  function applyWordStyleToAllEmphasized(captionId:string,wordIndex:number){
    const snapshot=store.getState().editor;
    const sourceCue=snapshot.captions.find(c=>c.id===captionId);
    if(!sourceCue) return;
    const sourceTokens=tokenizeCaption(sourceCue.text);
    const sourceWordText=sourceTokens[wordIndex]??'';
    const sourceStyle=(sourceCue.words?.[wordIndex]?.style)
      ?? sourceCue.untimedWordStyles?.find(m=>m.index===wordIndex && m.text===sourceWordText)?.style;
    const stylePatch:NonNullable<CaptionWord['style']>=sourceStyle
      ? Object.fromEntries(Object.entries(sourceStyle).filter(([k,v])=>k!=='emoji' && k!=='position' && v!==undefined)) as NonNullable<CaptionWord['style']>
      : {};
    let applied=0;
    const captions=snapshot.captions.map(cue=>{
      const tokens=tokenizeCaption(cue.text);
      const hasMatch=tokens.some((tok,idx)=>captionEmphasisAt(cue,idx,tok)!=='none');
      if(!hasMatch) return cue;
      const next=(cue.words??estimateWordTimings(cue)).map((entry,idx)=>{
        if(captionEmphasisAt(cue,idx,tokens[idx]??'')==='none') return entry;
        applied++;
        const preserved:NonNullable<CaptionWord['style']>={};
        if(entry.style?.emoji) preserved.emoji=entry.style.emoji;
        if(entry.style?.position) preserved.position=entry.style.position;
        const merged={...preserved,...stylePatch};
        return {...entry,style:Object.keys(merged).length?merged:undefined};
      });
      return changeCaption(cue,cue.words?{words:next}:{untimedWordStyles:untimedWordStyles(next)});
    });
    if(!applied){
      flashWordNotice('No emphasized words yet — click Auto emphasis first.');
      return;
    }
    edit({...snapshot,captions});
    flashWordNotice(`Applied style to ${applied} emphasized word${applied===1?'':'s'}.`);
  }
  function resetWordAt(captionId:string,wordIndex:number,scope:'word'|'emphasized'='word'){
    if(scope==='emphasized'){
      const snapshot=store.getState().editor;
      const captions=snapshot.captions.map(cue=>{
        const tokens=tokenizeCaption(cue.text);
        if(!tokens.some((tok,idx)=>captionEmphasisAt(cue,idx,tok)!=='none')) return cue;
        const next=(cue.words??estimateWordTimings(cue)).map((entry,idx)=>{
          if(captionEmphasisAt(cue,idx,tokens[idx]??'')==='none') return entry;
          const preserved:NonNullable<CaptionWord['style']>={};
          if(entry.style?.emoji) preserved.emoji=entry.style.emoji;
          return {...entry,style:Object.keys(preserved).length?preserved:undefined};
        });
        return changeCaption(cue,cue.words?{words:next}:{untimedWordStyles:untimedWordStyles(next)});
      });
      edit({...snapshot,captions});
      flashWordNotice('Reset styles on all emphasized words.');
      return;
    }
    const snapshot=store.getState().editor;
    const cue=snapshot.captions.find(c=>c.id===captionId);
    if(!cue) return;
    const words=cue.words??estimateWordTimings(cue);
    if(!words[wordIndex]) return;
    const next=words.map((entry,index)=>index===wordIndex?{...entry,style:undefined,emphasis:undefined}:entry);
    const tokens=tokenizeCaption(cue.text);
    const marks=tokens.map((t,i)=>i===wordIndex?'none':captionEmphasisAt(cue,i,t));
    const patch=cue.words?{words:next}:{untimedWordStyles:untimedWordStyles(next),...writeCaptionEmphasis(cue,marks)};
    edit({...snapshot,captions:snapshot.captions.map(c=>c.id===captionId?changeCaption(c,patch):c)});
  }
  function removeEmojiAt(captionId:string,wordIndex:number){
    updateWordStyleAt(captionId,wordIndex,{emoji:undefined});
    flashEmoji('Emoji removed');
  }
  function addAllEmojis(){
    const snapshot=store.getState().editor;
    const {captions,added}=autoApplyEmojis(snapshot.captions);
    if(!added){flashEmoji('No keyword emoji matches found');return;}
    edit({...snapshot,captions});
    flashEmoji(`Added ${added} emoji${added===1?'':'s'}`);
  }
  function removeAllEmojis(){
    const snapshot=store.getState().editor;
    const {captions,removed}=clearAllEmojis(snapshot.captions);
    edit({...snapshot,captions});
    flashEmoji(removed?`Removed ${removed} emoji${removed===1?'':'s'}`:'Removed all emojis');
  }
  function copyLineStyle(caption:Caption){
    setCopiedLineStyle({style:caption.style?{...caption.style}:undefined,builtInTemplate:caption.builtInTemplate});
  }
  function applyCopiedStyle(captionId:string,copied:{style?:Partial<Style>;builtInTemplate?:BuiltInTemplate|null}){
    updateCaption(captionId,{style:copied.style?{...copied.style}:undefined,builtInTemplate:copied.builtInTemplate});
  }
  function applyLineStyleToNext(caption:Caption){
    const snapshot=store.getState().editor;
    const idx=snapshot.captions.findIndex(c=>c.id===caption.id);
    const nextCue=snapshot.captions[idx+1];
    if(!nextCue) return;
    const copied={style:caption.style?{...caption.style}:undefined,builtInTemplate:caption.builtInTemplate};
    setCopiedLineStyle(copied);
    updateCaption(nextCue.id,copied);
  }
  function applyLineStyleToAll(caption:Caption){
    const snapshot=store.getState().editor;
    const copied={style:caption.style?{...caption.style}:undefined,builtInTemplate:caption.builtInTemplate};
    setCopiedLineStyle(copied);
    edit({...snapshot,captions:snapshot.captions.map(c=>({...c,style:copied.style?{...copied.style}:undefined,builtInTemplate:copied.builtInTemplate}))});
  }
  async function uploadCustomFont(file:File){
    if(!file.size || file.size>MAX_CUSTOM_FONT_BYTES){setProblem('Choose a .ttf or .otf font up to 5 MiB.');return;}
    try{
      const buffer=await file.arrayBuffer();
      const parsed=parseCustomFont(new Uint8Array(buffer),file.name);
      const existing=customFonts.find(f=>f.family.toLowerCase()===parsed.family.toLowerCase());
      const meta:CustomFontMeta={id:existing?.id??`cf-${crypto.randomUUID().slice(0,12).toLowerCase()}`,family:parsed.family,ext:parsed.ext,assScale:parsed.assScale};
      await saveCustomFont(meta,buffer);
      customFontFilesRef.current.set(meta.id,new File([buffer],`${meta.family}.${meta.ext}`,{type:meta.ext==='otf'?'font/otf':'font/ttf'}));
      const nextFonts=[...customFonts.filter(f=>f.id!==meta.id),meta].slice(0,12);
      setCustomFonts(nextFonts);
      const snapshot=store.getState().editor;
      const target=scopedCaption?.id;
      const stylePatch:Partial<Style>={font:meta.family,fontWeight:400,bold:false};
      if(target){
        edit({...snapshot,customFonts:nextFonts,captions:snapshot.captions.map(c=>c.id===target?{...c,style:{...c.style,...stylePatch}}:c)});
      } else {
        edit({...snapshot,customFonts:nextFonts,style:{...snapshot.style,...stylePatch}});
      }
      setProblem('');
    }catch(error){
      setProblem(error instanceof Error?error.message:'Could not load that font file.');
    }
  }
  async function removeCustomFontById(id:string){
    const target=customFonts.find(f=>f.id===id);
    if(!target) return;
    await removeCustomFont(id).catch(()=>{});
    customFontFilesRef.current.delete(id);
    const nextFonts=customFonts.filter(f=>f.id!==id);
    setCustomFonts(nextFonts);
    const snapshot=store.getState().editor;
    const swap=(font?:string)=>font===target.family?defaultStyle.font:font;
    edit({
      ...snapshot,
      customFonts:nextFonts.length?nextFonts:undefined,
      style:{...snapshot.style,font:swap(snapshot.style.font)??defaultStyle.font,emphasisFont:snapshot.style.emphasisFont===target.family?null:snapshot.style.emphasisFont},
      captions:snapshot.captions.map(c=>({
        ...c,
        style:c.style?{...c.style,font:swap(c.style.font),emphasisFont:c.style.emphasisFont===target.family?null:c.style.emphasisFont}:undefined,
        words:c.words?.map(w=>w.style?.font===target.family?{...w,style:{...w.style,font:defaultStyle.font}}:w),
      })),
    });
  }
  function attachBroll(caption:Caption,file:File,keyword?:string){
    if(!file.size || file.size>60*1024**2){setProblem('Choose an image or video B-Roll file up to 60 MiB.');return;}
    const isVideo=file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name);
    const prevId=caption.broll?.id;
    if(prevId){
      const oldUrl=brollUrlsRef.current[prevId];
      if(oldUrl) URL.revokeObjectURL(oldUrl);
      brollFilesRef.current.delete(prevId);
    }
    const id=crypto.randomUUID().slice(0,12);
    const url=URL.createObjectURL(file);
    brollFilesRef.current.set(id,file);
    const nextUrls={...brollUrlsRef.current,[id]:url};
    if(prevId) delete nextUrls[prevId];
    brollUrlsRef.current=nextUrls;
    setBrollUrls(nextUrls);
    const overlay:BrollOverlay={id,name:file.name,kind:isVideo?'video':'image',mode:'pip',start:caption.start,end:caption.end,x:.76,y:.24,scale:.38,keyword};
    updateCaption(caption.id,{broll:overlay});
    setProblem('');
  }
  function updateBroll(caption:Caption,patch:Partial<BrollOverlay>){
    if(!caption.broll) return;
    updateCaption(caption.id,{broll:{...caption.broll,...patch}});
  }
  function removeBroll(caption:Caption){
    const id=caption.broll?.id;
    if(id){
      const oldUrl=brollUrlsRef.current[id];
      if(oldUrl) URL.revokeObjectURL(oldUrl);
      brollFilesRef.current.delete(id);
      const nextUrls={...brollUrlsRef.current};
      delete nextUrls[id];
      brollUrlsRef.current=nextUrls;
      setBrollUrls(nextUrls);
    }
    updateCaption(caption.id,{broll:undefined});
  }
  async function generateSubjectMask(){
    if(!onGenerateMask){setProblem('Open the local preview editor to generate a subject mask.');return;}
    if(maskController.current) return;
    const ctrl=new AbortController();
    maskController.current=ctrl;
    setMaskState(prev=>({...prev,busy:true}));
    setProblem('');
    let nextUrl:string|undefined;
    try{
      const blob=await onGenerateMask(ctrl.signal);
      ctrl.signal.throwIfAborted();
      const url=URL.createObjectURL(blob);
      nextUrl=url;
      const plan=await planSubjectAccents(store.getState().editor,url,AbortSignal.any([ctrl.signal,AbortSignal.timeout(120_000)]));
      ctrl.signal.throwIfAborted();
      if(plan.size){
        const snapshot=store.getState().editor;
        edit({...snapshot,captions:snapshot.captions.map(cue=>{
          const item=plan.get(cue.id);
          return item?.text===cue.text && !cue.subjectAccent?{...cue,subjectAccent:item.accent}:cue;
        })});
      }
      if(maskUrlRef.current) URL.revokeObjectURL(maskUrlRef.current);
      maskUrlRef.current=url;
      nextUrl=undefined;
      setMaskState({url,blob,busy:false});
    }catch(error){
      if(!ctrl.signal.aborted) setProblem(message(error));
      setMaskState(prev=>({...prev,busy:false}));
    }finally{
      if(nextUrl) URL.revokeObjectURL(nextUrl);
      maskController.current=undefined;
    }
  }
  function applyAccentCommand(command:string){
    const cue=picked??active;
    if(!cue) return 'Select a subtitle line first.';
    const normalize=(value:string)=>value.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
    const names=new Set(tokenizeCaption(command).map(normalize));
    const words=tokenizeCaption(cue.text);
    const explicit=/["“](.+?)["”]/u.exec(command)?.[1];
    const targets=words.flatMap((word,index)=>{
      const name=normalize(word);
      return index<250 && name && (explicit?name===normalize(explicit):names.has(name))?[index]:[];
    });
    if(targets.length!==1) return 'Name one word from the selected line. Use quotes if the command matches several words.';
    const old=cue.subjectAccent;
    const x=/\bleft\b|लेफ्ट|बाएं|बाएँ/iu.test(command)?.27:/\bright\b|राइट|दाएं|दाएँ/iu.test(command)?.73:old?.x??.5;
    const y=/\bbottom\b|बॉटम|नीचे/iu.test(command)?.72:/\btop\b|टॉप|ऊपर/iu.test(command)?.22:old?.y??.27;
    const sizeValue=/(\d+(?:\.\d+)?)\s*(?:%|percent|प्रतिशत)/iu.exec(command)?.[1];
    const size=sizeValue?clamp(Number(sizeValue),2,14):/\bsmall\b|छोटा/iu.test(command)?7:12;
    const snapshot=store.getState().editor;
    edit({...snapshot,captions:snapshot.captions.map(item=>item.id===cue.id?{...item,
      style:{...item.style,layer:'subjectAccent',appearance:'phrase'},subjectAccent:{word:targets[0],x,y,size}}:item)});
    jump(cue.start);
    if(!maskState.url && onGenerateMask) void generateSubjectMask();
    return 'Accent applied to '+words[targets[0]]+'.';
  }
  function openCaptionTool(cue:Caption,tool:typeof captionTool){
    video.current?.pause();
    setSelected(cue.id);
    setSelectedWord(undefined);
    setCaptionTool(tool);
    if(tool==='curve'){
      setShowCaptions(true);
      if(active?.id!==cue.id) jump(cue.start+Math.min(.04,(cue.end-cue.start)/2));
    }
    setPanel('caption-tools');
    setCompactPane('inspector');
  }
  function openCaptionMask(cue:Caption){
    openCaptionTool(cue,'mask');
    requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.inspector [data-mask-target]')?.focus({preventScroll:true}));
  }
  function beginFrameEdit(event:PointerEvent<HTMLElement>,caption:Caption,resize=false){
    if(event.button!==0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    keepPreviewPaused.current=true;
    video.current?.pause();
    setFrameSelected(true);
    setSelected(caption.id);
    const wordEl=!resize?(event.target as HTMLElement|null)?.closest('.caption-preview-word') as HTMLElement|null:null;
    const rawIndex=wordEl?.dataset.wordIndex;
    const wordIndex=rawIndex!==undefined?Number(rawIndex):-1;
    const wordTarget=wordEl && Number.isInteger(wordIndex) && wordIndex>=0
      ? {captionId:caption.id,wordIndex,tierSplit:Number(wordEl.dataset.tierSplit)||undefined}
      : undefined;
    const bounds=event.currentTarget.getBoundingClientRect();
    frameGesture.current={initialX:event.clientX,initialY:event.clientY,caption:caption.id,
      style:captionPresentation(editor.style,caption,videoWidth,videoHeight).style,resize,changed:false,width:bounds.width,height:bounds.height,wordTarget};
  }
  function moveFrameEdit(event:PointerEvent<HTMLElement>){
    const drag=frameGesture.current,frame=stage.current;
    if(!drag || !frame || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const dx=event.clientX-drag.initialX,dy=event.clientY-drag.initialY;
    if(!drag.changed && Math.hypot(dx,dy)<3) return;
    if(!frame.clientWidth || !frame.clientHeight) return;
    let patch:Partial<Style>;
    if(drag.resize){
      if(drag.style.appearance==='heroStack'){
        const hs=resolveHeroStackSettings(drag.style.heroStack);
        const factor=clamp(1+dx/frame.clientWidth*2.2,.4,2.2);
        patch={heroStack:{...hs,heroSize:clamp(hs.heroSize*factor,4,30),smallSize:clamp(hs.smallSize*factor,2,12)}};
      } else {
        patch={size:clamp(drag.style.size+dx/frame.clientWidth*30,2,14)};
      }
    } else {
      const x=clamp(drag.style.x+dx/frame.clientWidth,.05,.95);
      const y=clamp(drag.style.y+dy/frame.clientHeight,.05,.95);
      const width=drag.width/frame.clientWidth,height=drag.height/frame.clientHeight;
      const left=drag.style.alignment==='left'?0:drag.style.alignment==='right'?width:width/2;
      const horizontal=event.altKey?undefined:snapFrameAxis(x,frame.clientWidth,[
        {guide:.08,value:.08+left},{guide:.5,value:.5+left-width/2},{guide:.92,value:.92+left-width},
      ]);
      const vertical=event.altKey?undefined:snapFrameAxis(y,frame.clientHeight,[
        {guide:.1,value:.1+height/2},{guide:.5,value:.5},{guide:.9,value:.9-height/2},
      ]);
      patch={x:horizontal?.value??x,y:vertical?.value??y};
      setAlignmentGuides(previous=>previous.x===horizontal?.guide && previous.y===vertical?.guide
        ?previous:{x:horizontal?.guide,y:vertical?.guide});
    }
    writeStyle(patch,!drag.changed,drag.caption);
    drag.changed=true;
  }
  function endFrameEdit(){
    const drag=frameGesture.current;
    frameGesture.current=undefined;
    setAlignmentGuides({});
    if(drag && !drag.changed && drag.wordTarget){
      const cue=editor.captions.find(item=>item.id===drag.wordTarget?.captionId);
      if(cue){
        const cueStyle=resolveCaptionStyle(editor.style,cue);
        if(cueStyle.appearance==='heroStack'){
          if(cueStyle.heroStack?.design?.tiers){
            const split=Math.min(drag.wordTarget.tierSplit??drag.wordTarget.wordIndex+1,cueStyle.heroStack.design.tiers.topWords);
            updateCaption(cue.id,{heroSplit:cue.heroSplit===split?undefined:split});
            return;
          }
          const currentHero=heroWordMap.get(cue.id) ?? null;
          const nextHero=isHeroStackWord(drag.wordTarget.wordIndex,currentHero,cueStyle.heroStack)?null:drag.wordTarget.wordIndex;
          updateCaption(cue.id,{heroWord:nextHero});
          return;
        }
        setSelectedWord(undefined);
        if(panel==='transitions') setPanel('style');
        setFrameText({id:cue.id,text:cue.text});
      }
    }
  }
  function openWordEffects(cue:Caption,index:number,inText=false){
    const word=(cue.words??estimateWordTimings(cue))[index];
    if(!word) return;
    video.current?.pause();
    setFrameSelected(false);
    setSelected(cue.id);
    setSelectedWord({captionId:cue.id,index});
    const useText=inText || window.matchMedia('(max-width: 760px)').matches;
    if(useText) setTextTab('words');
    setPanel(useText?'style':'transitions');
    setCompactPane('inspector');
    jump((word.start+word.end)/2);
  }
  function maskWord(cue:Caption,index:number){
    const old=cue.subjectAccent;
    updateCaption(cue.id,{subjectAccent:{x:.5,y:.24,size:10,...old,word:index,manual:true,text:old?.word===index?old.text:undefined}});
    openCaptionMask(cue);
  }
  function splitAtWord(cue:Caption,index:number){
    const word=(cue.words??estimateWordTimings(cue))[index];
    if(!word || index===0 || editor.captions.length>=2000) return;
    const parts=splitCaptionAt(cue,word.start,()=>crypto.randomUUID());
    if(parts.length!==2 || parts[0].words?.length!==index) return;
    writeCaptions(editor.captions.flatMap(item=>item.id===cue.id?parts:[item]));
    openWordEffects(parts[1],0);
  }
  function deleteWord(cue:Caption,index:number){
    const words=(cue.words??estimateWordTimings(cue)).filter((_,i)=>i!==index);
    const accent=cue.subjectAccent;
    const subjectAccent=accent?.word==null?accent:accent.word===index?undefined:{...accent,word:accent.word>index?accent.word-1:accent.word};
    const heroWord=typeof cue.heroWord==='number'
      ? (cue.heroWord===index?undefined:cue.heroWord>index?cue.heroWord-1:cue.heroWord)
      : cue.heroWord;
    if(words.length){
      const text=words.map(word=>word.text).join(' ');
      const patch=cue.words?{words}:{untimedWordStyles:untimedWordStyles(words),
        ...writeCaptionEmphasis({...cue,text},words.map(word=>word.emphasis??'none'))};
      writeCaptions(editor.captions.map(item=>item.id===cue.id?{...cue,...patch,text,subjectAccent,heroWord}:item));
    }else writeCaptions(editor.captions.filter(item=>item.id!==cue.id));
    setSelectedWord(undefined);
  }
  function addTimelineWord(){
    const cue=picked??active;
    if(!cue){add();return;}
    const words=cue.words??estimateWordTimings(cue);
    const index=wordCue?.id===cue.id && selectedWord ? selectedWord.index : Math.max(0,activeWordIndex({...cue,words},timecode));
    const word=words[index];
    if(!word || words.length>=250 || cue.text.length>495 || word.end-word.start<.04){setProblem('Select a word with room for another word.');return;}
    const start=(word.start+word.end)/2;
    const next=[...words.slice(0,index),{...word,end:start},{text:'Word',start,end:word.end},...words.slice(index+1)];
    const updated:Caption={...cue,text:next.map(item=>item.text).join(' '),words:next,timingSource:'manual',
      heroWord:typeof cue.heroWord==='number' && cue.heroWord>index?cue.heroWord+1:cue.heroWord,
      heroSplit:cue.heroSplit!=null && cue.heroSplit>index?Math.min(12,cue.heroSplit+1):cue.heroSplit,
      subjectAccent:cue.subjectAccent?.word!=null && cue.subjectAccent.word>index?{...cue.subjectAccent,word:cue.subjectAccent.word+1}:cue.subjectAccent};
    writeCaptions(editor.captions.map(item=>item.id===cue.id?updated:item));
    setSelected(cue.id);setSelectedWord({captionId:cue.id,index:index+1});jump(start);
  }
  function moveWordToAdjacent(cue:Caption,index:number,direction:-1|1){
    const at=editor.captions.indexOf(cue),neighbor=editor.captions[at+direction];
    const words=cue.words??estimateWordTimings(cue);
    if(!neighbor || index!==(direction<0?0:words.length-1)) return;
    const boundary=direction<0?1:index;
    const parts=words.length===1?[cue]:splitCaptionAt(cue,words[boundary].start,()=>crypto.randomUUID());
    if(words.length>1 && (parts.length!==2 || parts[0].words?.length!==boundary)) return;
    const moved=direction<0?parts[0]:parts.at(-1)!;
    const remaining=parts.length===1?undefined:parts[direction<0?1:0];
    const combined=direction<0?mergeCaptionPair(neighbor,moved):mergeCaptionPair({...moved,broll:undefined},neighbor);
    const next={...combined,id:neighbor.id,style:neighbor.style,builtInTemplate:neighbor.builtInTemplate,broll:neighbor.broll};
    writeCaptions(editor.captions.flatMap(item=>item.id===neighbor.id?[next]:item.id===cue.id?remaining?[remaining]:[]:[item]));
    openWordEffects(next,direction<0?tokenizeCaption(neighbor.text).length:0);
  }
  function clearStyle(){
    const snapshot=store.getState().editor;
    if(scopedCaption) edit({...snapshot,captions:snapshot.captions.map(c=>c.id===scopedCaption.id?{...c,style:undefined,builtInTemplate:undefined}:c)});
    else edit({...snapshot,style:defaultStyle,builtInTemplate:undefined});
  }
  const add=()=>{
    if(editor.captions.length===2000){setProblem('This project already has 2,000 captions');return;}
    const next=editor.captions.find(c=>c.start>timecode)?.start || duration;
    if(active || next-timecode<.05){setProblem('Move the playhead to an open gap first');return;}
    const c=withEstimatedWords({id:crypto.randomUUID(),text:'New caption',start:timecode,end:Math.min(timecode+2,next)});
    writeCaptions([...editor.captions,c]);setSelected(c.id);
  };
  async function logout(){
    setSigningOut(true);
    try{
      await persist();
      await api('/auth/logout','POST');
      await queryClient.cancelQueries();
      queryClient.clear();
      router.replace('/');
    }catch(error){
      setProblem(message(error));setSigningOut(false);
    }
  }
  function split(){
    if(!picked || timecode-picked.start<.05 || picked.end-timecode<.05){setProblem('Move the playhead inside the selected caption');return;}
    const parts=splitCaptionAt(picked,timecode,()=>crypto.randomUUID());
    if(parts.length<2){setProblem('There is no word boundary to split this caption');return;}
    if(editor.captions.length===2000){setProblem('This project already has 2,000 captions');return;}
    writeCaptions(editor.captions.flatMap(c=>c.id===picked.id?parts:[c]));
    setSelected(parts[1].id);jump(parts[1].start);
  }
  function splitWithLimits(all:boolean){
    const limits={maxWords:maxWords?Number(maxWords):undefined,maxCharacters:maxCharacters?Number(maxCharacters):undefined,maxDuration:maxDuration?Number(maxDuration):undefined};
    if(!Object.values(limits).some(Boolean) || Object.values(limits).some(value=>value!==undefined&&(!Number.isFinite(value)||value<=0)) ||
      limits.maxWords!==undefined&&!Number.isInteger(limits.maxWords) || limits.maxCharacters!==undefined&&!Number.isInteger(limits.maxCharacters)){
      setProblem('Set a positive duration and whole numbers for word and character limits');return;
    }
    const captions=editor.captions.flatMap(c=>all || c.id===picked?.id?splitCaption(c,limits,()=>crypto.randomUUID()):[c]);
    if(captions.length===editor.captions.length){setProblem('No caption can be split further with these limits');return;}
    if(captions.length>2000){setProblem('Splitting would exceed the 2,000-caption limit');return;}
    writeCaptions(captions);setProblem('');
  }
  function merge(){
    if(!picked) return;
    const next=editor.captions[editor.captions.indexOf(picked)+1];
    if(!next){setProblem('Select a caption that has a caption after it');return;}
    if(picked.text.length+next.text.length+1>500){setProblem('Merged text exceeds 500 characters');return;}
    writeCaptions(editor.captions.filter(c=>c.id!==next.id).map(c=>c.id===picked.id?mergeCaptionPair(c,next):c));
  }
  function replaceMatches(){
    const term=search.trim();
    if(!term) return;
    const literal=Array.from(term,char=>char.codePointAt(0)!.toString(16)).map(hex=>'\\u{'+hex+'}').join('');
    const pattern=new RegExp(literal,'giu');
    const captions=editor.captions.map(c=>changeCaption(c,{text:c.text.replace(pattern,()=>replacement)}));
    if(captions.some(c=>c.text.length>500)){setProblem('Replacement would exceed a caption’s 500 character limit');return;}
    writeCaptions(captions);
    setSearch('');
  }
  function shiftTimings(){
    const delta=Number(timingOffset);
    if(!Number.isFinite(delta) || !delta) return;
    const captions=editor.captions.map(cue=>({...cue,start:cue.start+delta,end:cue.end+delta,
      words:cue.words?.map(word=>({...word,start:word.start+delta,end:word.end+delta}))}));
    const valid=editorSchema.safeParse({...editor,captions});
    if(!valid.success || captions.some(cue=>cue.end>duration)){
      setProblem('Choose an offset that keeps every caption inside the video.');return;
    }
    edit(valid.data);setProblem('');setTimingOffset('0');
  }
  function adjustInterval(range:{start:number;end:number},mode:ClipMode,delta:number,min:number,max:number,minimum:number){
    if(mode==='start') return {...range,start:clamp(range.start+delta,min,range.end-minimum)};
    if(mode==='end') return {...range,end:clamp(range.end+delta,range.start+minimum,max)};
    const length=range.end-range.start;
    const start=clamp(range.start+delta,min,max-length);
    return {...range,start,end:Math.min(max,start+length)};
  }
  const addClipperMediaRef=useRef<(asset:ClipperAsset)=>void>(()=>{});
  const handleInsertClipperMedia=useCallback((asset:ClipperAsset)=>addClipperMediaRef.current(asset),[]);
  function addClipperMedia(asset:ClipperAsset){
    const snapshot=store.getState().editor;
    const items=snapshot.clipperMedia??[];
    if(items.length>=60 || duration<.05){setProblem('This clip cannot hold another media item.');return;}
    const start=Math.min(timecode,duration-.05);
    const end=Math.min(duration,start+(asset.kind==='image'?3:asset.duration));
    const lane=findFreeMediaLane(items,asset.kind,start,end);
    const item:ClipperMediaItem={id:crypto.randomUUID(),assetId:asset.id,name:asset.file.name.slice(0,120),
      kind:asset.kind,start,end,lane,
      offset:0,sourceDuration:asset.duration,...(asset.kind==='audio'?{volume:.6}:{mode:'cutaway'})};
    edit({...snapshot,clipperMedia:[...items,item]});
    setSelectedMedia(item.id);setPanel('edit');setCompactPane('inspector');
  }
  addClipperMediaRef.current=addClipperMedia;
  function changeClipperMedia(id:string,patch:Partial<ClipperMediaItem>|null){
    const snapshot=store.getState().editor;
    edit({...snapshot,clipperMedia:snapshot.clipperMedia?.flatMap(item=>item.id!==id?[item]:patch?[{...item,...patch}]:[])});
  }
  const timecodeRef=useRef(timecode);timecodeRef.current=timecode;
  const mediaSnapPoints=useMemo(()=>editor.captions.flatMap(c=>[c.start,c.end]),[editor.captions]);
  function findFreeMediaLane(items:ClipperMediaItem[],kind:ClipperMediaItem['kind'],start:number,end:number,excludeId?:string){
    const isAudio=kind==='audio';
    const same=items.filter(item=>(item.kind==='audio')===isAudio && item.id!==excludeId);
    for(let lane=0;lane<=5;lane++){
      if(!same.some(item=>(item.lane??0)===lane && item.start<end-.01 && item.end>start+.01)) return lane;
    }
    return 0;
  }
  function splitSelectedMedia(){
    if(!mediaSelection || timecode<=mediaSelection.start+.05 || timecode>=mediaSelection.end-.05) return;
    const t=Math.round(timecode*1000)/1000;
    const first:ClipperMediaItem={...mediaSelection,end:t};
    const second:ClipperMediaItem={...mediaSelection,id:crypto.randomUUID(),start:t,offset:mediaSelection.offset+(t-mediaSelection.start)};
    const snapshot=store.getState().editor;
    edit({...snapshot,clipperMedia:(snapshot.clipperMedia??[]).flatMap(item=>item.id===mediaSelection.id?[first,second]:[item])});
    setSelectedMedia(second.id);
  }
  function duplicateSelectedMedia(){
    if(!mediaSelection || mediaItems.length>=60) return;
    const len=mediaSelection.end-mediaSelection.start;
    const start=mediaSelection.end+.05<=duration?mediaSelection.end:mediaSelection.start;
    const end=Math.min(duration,start+len);
    if(end-start<.05) return;
    const snapshot=store.getState().editor;
    const items=snapshot.clipperMedia??[];
    const lane=findFreeMediaLane(items,mediaSelection.kind,start,end);
    const copy:ClipperMediaItem={...mediaSelection,id:crypto.randomUUID(),start,end,lane};
    edit({...snapshot,clipperMedia:[...items,copy]});
    setSelectedMedia(copy.id);
  }
  function moveSelectedMediaLane(delta:number){
    if(!mediaSelection) return;
    const nextLane=clamp((mediaSelection.lane??0)+delta,0,5);
    if(nextLane!==(mediaSelection.lane??0)) changeClipperMedia(mediaSelection.id,{lane:nextLane});
  }
  function deleteSelectedMedia(){
    if(!mediaSelection) return;
    changeClipperMedia(mediaSelection.id,null);
    setSelectedMedia(undefined);
  }
  function renderEffectLanes(){
    const lanes:VideoEffect[][]=[];
    for(const effect of [...clip.effects??[]].sort((a,b)=>a.start-b.start)){
      const lane=lanes.find(items=>items.at(-1)!.end<=effect.start);
      if(lane) lane.push(effect);
      else lanes.push([effect]);
    }
    return lanes.map((effects,index)=>({
      label:lanes.length===1?'Effects':`Effects ${index+1}`,
      clips:effects.map(effect=><TimelineCaptionClip key={effect.id} text={videoEffectLibrary[effect.kind].name}
        range={effect} duration={duration} selected={effectId===effect.id} playheadRef={timecodeRef}
        onSelect={()=>{setEffectId(effect.id);setPanel('effects');setCompactPane('inspector');jump(effect.start);}}
        onAdjust={(mode,delta)=>adjustInterval(effect,mode,delta,0,duration,Math.min(.05,effect.end-effect.start))}
        onCommit={range=>editVideoEffect(effect.id,range)}/>),
    }));
  }
  function renderClipperLanes(audio:boolean){
    const subset=mediaItems.filter(item=>(item.kind==='audio')===audio);
    const maxLane=subset.reduce((max,item)=>Math.max(max,item.lane??0),0);
    const count=Math.min(6,maxLane+(subset.length>0 && maxLane<5?2:1));
    const lanes=Array.from({length:count},(_,i)=>audio?i:count-1-i);
    return lanes.map(lane=>({
      label:(audio?'Audio ':'Video ')+(lane+1),
      clips:renderClipperTrack(audio,lane),
    }));
  }
  function renderClipperTrack(audio:boolean,lane=0){
    return mediaItems.filter(item=>(item.kind==='audio')===audio && (item.lane??0)===lane).map(item=><TimelineCaptionClip key={item.id}
      missing={mediaLibrary.loaded && !mediaLibrary.urls[item.assetId]} snapPoints={mediaSnapPoints} playheadRef={timecodeRef}
      text={item.name} range={item} duration={duration} selected={selectedMedia===item.id}
      onSelect={()=>{setSelectedMedia(item.id);setPanel('edit');setCompactPane('inspector');jump(item.start);}}
      onAdjust={(mode,delta)=>adjustInterval(item,mode,delta,mode==='start'?Math.max(0,item.start-item.offset):0,
        mode==='end'?Math.min(duration,item.start+item.sourceDuration-item.offset):duration,.05)}
      onCommit={range=>{
        const trimsStart=Math.abs(range.end-item.end)<.001;
        changeClipperMedia(item.id,{...range,offset:trimsStart?Math.max(0,item.offset+range.start-item.start):item.offset});
        setSelectedMedia(item.id);setPanel('edit');setCompactPane('inspector');jump(range.start);
      }}/>);
  }
  function togglePlayback(){
    const player=video.current;
    if(!player) return;
    if(player.paused){
      void player.play().catch(()=>{});
    }else{
      setRepeatPlayback(false);
      player.pause();
    }
  }
  const shortcuts=useRef<(event:KeyboardEvent)=>void>(()=>{});
  useEffect(()=>{
    shortcuts.current=event=>{
      if(event.defaultPrevented || exportOpen || editorDialog) return;
      const target=event.target instanceof HTMLElement?event.target:null;
      const key=event.key.toLowerCase();
      if((event.ctrlKey||event.metaKey) && (key==='z' || key==='y')){
        if(mediaProcessing || target?.closest('input,textarea,[contenteditable]')) return;
        event.preventDefault();
        restoreHistory(key==='y' || event.shiftKey?'redo':'undo');
        return;
      }
      if((key==='delete' || key==='backspace') && clipperEditor && mediaSelection && !target?.closest('input,textarea,select,[contenteditable]')){
        event.preventDefault();deleteSelectedMedia();return;
      }
      if(target?.closest('input,textarea,select,button,video,[contenteditable],[role=slider]')) return;
      if((event.ctrlKey||event.metaKey) && key==='f'){
        event.preventDefault();setSearchOpen(true);
      } else if(key===' ' && video.current){
        event.preventDefault();
        togglePlayback();
      } else if(key==='arrowleft' || key==='arrowright'){
        if(!duration) return;
        event.preventDefault();jump(timecode+(key==='arrowleft'?-1:1)*(event.shiftKey?5:.25));
      } else if(key==='delete' && picked){
        event.preventDefault();writeCaptions(editor.captions.filter(c=>c.id!==picked.id));
      }
    };
  });
  useEffect(()=>{
    const listen=(event:KeyboardEvent)=>shortcuts.current(event);
    window.addEventListener('keydown',listen);
    return ()=>window.removeEventListener('keydown',listen);
  },[]);
  async function downloadSubtitles(format:'srt'|'vtt'|'ass'|'json'){
    await persist();
    if(!preview){
      await openAccountDownload(path+'/subtitles/'+format);
      return;
    }
    const raw=store.getState().editor;
    const fontsMeta=mergedCustomFonts(raw);
    const next=fontsMeta.length?{...raw,customFonts:fontsMeta}:raw;
    const content=format==='json' ? JSON.stringify(next,null,2) : subtitleFile(format,next,preview.width,preview.height);
    const url=URL.createObjectURL(new Blob([content],{type:format==='json'?'application/json':'text/plain'}));
    const anchor=document.createElement('a');
    anchor.href=url;anchor.download='captionroom-subtitles.'+format;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function renderPreview(simpleCaptions=false){
    if(!preview || !previewExporter || exportController.current) return;
    const controller=new AbortController();
    exportController.current=controller;
    setOfferSimpleExport(false);
    setExportCancelling(false);
    setExportNotice('');
    setExportErrorDetails('');
    setCopiedErrorDetails(false);
    const player=video.current;
    if(player && player.readyState>=1) restorePlayhead.current=player.currentTime;
    keepPreviewPaused.current=true;
    player?.pause();
    setLocalExported(false);setLocalExportProgress({stage:'preparing'});
    const releaseExportGuards=acquireExportGuards();
    return action(async()=>{
      try {
        await persist();
        const raw=store.getState().editor;
        if(!browserOnly && !maskState.blob && raw.captions.some(cue=>subjectAccentCue(raw.style,cue))){
          throw new Error('Generate the subject mask before exporting Head Accent.');
        }
        const fontsMeta=mergedCustomFonts(raw);
        const exportEditor=fontsMeta.length?{...raw,customFonts:fontsMeta}:raw;
        const customFontFiles=fontsMeta.flatMap(meta=>{
          const found=customFontFilesRef.current.get(meta.id);
          return found?[found]:[];
        });
        const activeBrollIds=new Set(exportEditor.captions.flatMap(c=>c.broll?[c.broll.id]:[]));
        const brollFiles=new Map<string,File>();
        for(const id of activeBrollIds){
          const fileItem=brollFilesRef.current.get(id);
          if(fileItem) brollFiles.set(id,fileItem);
        }
        const extras:PreviewExportExtras={
          ...(customFontFiles.length?{customFontFiles}:{}),
          ...(maskState.blob?{subjectMask:maskState.blob}:{}),
          ...(brollFiles.size?{brollFiles}:{}),
        };
        let targetResolution=resolution;
        let targetFps=fps;
        let targetQuality=quality;
        // Step 2: on first uncached browser export (when the user hasn't manually overridden settings),
        // run a 2-3s real-pipeline speed benchmark in the worker (10s timeout -> Balanced fallback; never blocks export).
        if(browserOnly && previewBenchmark && autoSourceParams && !userOverrodeExport && !hasCachedPerf){
          setLocalExportProgress({stage:'preparing',detail:'Testing device export speed (2–3s)…'});
          const bench=await previewBenchmark(exportEditor,controller.signal);
          if(controller.signal.aborted) return;
          if(bench){
            const measured:Partial<Record<AutoQualityPreset,number>>={};
            for(const p of AUTO_QUALITY_PRESETS){
              if(bench.presets[p]?.fps) measured[p]=bench.presets[p]!.fps;
            }
            const benchParams={
              sourceWidth:bench.sourceWidth,
              sourceHeight:bench.sourceHeight,
              sourceFps:bench.sourceFps,
              tier:activeTier,
            };
            const picked=recommendAutoQualityPreset({
              ...benchParams,
              fpsByPreset:measured,
              duration,
              speed:exportAtPreviewSpeed?playbackRate:1,
            });
            const resolved=resolveAutoQualityPreset(picked,benchParams);
            targetResolution=resolutions.includes(resolved.options.resolution)?resolved.options.resolution:targetResolution;
            targetFps=frameRates.includes(resolved.options.fps)?resolved.options.fps:targetFps;
            targetQuality=qualities.includes(resolved.options.quality)?resolved.options.quality:targetQuality;
            setPerfState(prev=>({version:prev.version+1,sourceCodec:bench.sourceCodec,sourceFps:bench.sourceFps,checking:false}));
          } else {
            const fallback=resolveAutoQualityPreset('balanced',autoSourceParams);
            targetResolution=resolutions.includes(fallback.options.resolution)?fallback.options.resolution:targetResolution;
            targetFps=frameRates.includes(fallback.options.fps)?fallback.options.fps:targetFps;
            targetQuality=qualities.includes(fallback.options.quality)?fallback.options.quality:targetQuality;
          }
          setLocalExportProgress({stage:'preparing'});
        }
        const exportOutcome=await previewExporter(exportEditor,preview,
          {resolution:targetResolution,quality:targetQuality,fps:targetFps,omitAudio,cleanAudio:useCleanAudio,speed:exportAtPreviewSpeed?playbackRate:undefined,simpleCaptions},
          setLocalExportProgress,controller.signal,audioReplacement?.file,extras);
        setPerfState(prev=>({...prev,version:prev.version+1}));
        setExportNotice(exportOutcome?.notice ?? '');
        setLocalExported(true);
      } catch(error) {
        if(error instanceof BrowserCaptionExportError) setOfferSimpleExport(true);
        if(!controller.signal.aborted){
          setExportErrorDetails(
            error instanceof BrowserExportError
              ? error.details
              : formatExportErrorDetails({
                code:'unknown',
                stage:'rendering',
                errorName:error instanceof Error?error.name:'Error',
                message:message(error),
                attempts:[],
              }),
          );
          throw error;
        }
      } finally {
        releaseExportGuards();
        exportController.current=undefined;setExportCancelling(false);setLocalExportProgress(undefined);
      }
    },false);
  }
  useLayoutEffect(()=>{
    const pane=captionPane.current, rail=pane?.parentElement;
    if(!pane || !rail) return;
    const timeline=rail.querySelector<HTMLElement>('.timeline');
    const timelineWindow=timeline?.querySelector<HTMLElement>('.timeline-window');
    const toolbar=timeline?.querySelector<HTMLElement>('.timeline-toolbar');
    const measure=()=>{
      setDefaultCaptionHeight(pane.offsetHeight);
      setMeasuredCaptionsWidth(pane.offsetWidth);
      const grid=rail.parentElement;
      const desktopEmbedded=embedded && !timelineExpanded && window.matchMedia('(min-width: 1061px)').matches;
      const height=embedded && timelineExpanded?(grid?.clientHeight??0):rail.clientHeight || (grid?.clientHeight??0)-25;
      let reserve=timelineReserve;
      if(desktopEmbedded && timeline && timelineWindow){
        // Reserve the toolbar and tracks, rather than the extra space created by dragging the divider up.
        const bounds=timeline.getBoundingClientRect();
        const contentBottom=timelineWindow.getBoundingClientRect().bottom-bounds.top+timeline.scrollTop;
        const style=getComputedStyle(timeline);
        reserve=Math.ceil(contentBottom+parseFloat(style.paddingBottom)+parseFloat(style.borderBottomWidth));
        setEmbeddedTimelineReserve(reserve);
      }else if(embeddedTimelineReserve!==undefined){
        reserve=120+trackHeight*3;
        setEmbeddedTimelineReserve(undefined);
      }
      const paneHeight=desktopEmbedded && grid
        ?grid.clientHeight-parseFloat(getComputedStyle(grid).paddingTop)-parseFloat(getComputedStyle(grid).paddingBottom)
        :height;
      setMaxCaptionHeight(Math.max(145,Math.floor(paneHeight-reserve-(embedded?12:0))));
      if(grid) setEditorWidth(grid.clientWidth-parseFloat(getComputedStyle(grid).paddingInlineStart)-parseFloat(getComputedStyle(grid).paddingInlineEnd));
    };
    if(embedded) measure();
    const observer=new ResizeObserver(measure);
    observer.observe(pane);
    observer.observe(rail);
    if(rail.parentElement) observer.observe(rail.parentElement);
    if(embedded && timelineWindow) observer.observe(timelineWindow);
    if(embedded && toolbar) observer.observe(toolbar);
    return ()=>observer.disconnect();
  },[embedded,embeddedTimelineReserve,timelineExpanded,timelineReserve,trackHeight]);
  useEffect(()=>{
    const grid=editorGrid.current, picker=mobilePanePicker.current;
    const handle=grid?.querySelector<HTMLElement>('.mobile-pane-divider');
    if(!grid || !picker || !handle) return;
    const measure=()=>{
      if(!handle.offsetHeight) return;
      const css=getComputedStyle(grid);
      const padding=parseFloat(css.paddingTop)+parseFloat(css.paddingBottom);
      setMobilePaneSpace(Math.max(0,Math.floor(grid.clientHeight-padding-picker.offsetHeight-handle.offsetHeight-3*parseFloat(css.rowGap))));
    };
    const observer=new ResizeObserver(measure);
    observer.observe(grid);
    observer.observe(picker);
    observer.observe(handle);
    measure();
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(captionSetupOpen) captionPane.current?.querySelector('.pane-body')?.scrollTo({top:0});
  },[captionSetupOpen]);
  useEffect(()=>{
    const sync=()=>setFullscreen(document.fullscreenElement===monitor.current);
    document.addEventListener('fullscreenchange',sync);
    return ()=>document.removeEventListener('fullscreenchange',sync);
  },[]);
  useEffect(()=>{
    if(!theater) return;
    const close=(event:KeyboardEvent)=>{if(event.key==='Escape') setTheater(false);};
    document.addEventListener('keydown',close);
    return ()=>document.removeEventListener('keydown',close);
  },[theater]);

  const mobileLayout=timelineExpanded && compactPane==='timeline'?'expanded':'normal';
  const minMobilePreview=Math.min(144,Math.round(mobilePaneSpace*.38));
  const maxMobilePreview=mobilePaneSpace-Math.min(156,Math.round(mobilePaneSpace*.42));
  const mobilePreviewHeight=clamp(Math.round(mobilePaneSpace*mobilePreviewShares[mobileLayout]),minMobilePreview,maxMobilePreview);

  const StudioRoot=embedded ? 'div' : 'main';
  return <StudioRoot className={`studio ${surfaces.elevation}`} data-editor-workspace
    data-editor-standalone={!embedded || undefined} data-clipper-editor={clipperEditor || undefined}>
    <header className="nav appnav"><div className="row editor-nav-brand"><Brand/><Link href={preview?'/':'/studio'} className="quiet editor-nav-home">{preview?'Home':'Projects'}</Link>{!embedded && onReturnToClipper && <button type="button" className="editor-back-clipper" aria-label="Back to Clipper" title="Back to Clipper" onClick={()=>void onReturnToClipper()}><ArrowLeft size={15}/><span>Back to Clipper</span></button>}<span className="project-name">{project.name}</span></div>
      <div className="row editor-nav-actions">{!embedded && <ThemeToggle />}<span className="quiet save" role="status">{saveStatus.startsWith('Saved') && <Check size={15}/>} {saveStatus}</span>
        {(!preview || onSave) && <button type="button" className="editor-nav-save" aria-label={preview?'Save draft':'Save'}
          title={preview?'Save draft':'Save'} disabled={busy || mediaBusy || !duration}
          onClick={()=>preview && onFinishProject ? finishProject(true) : void action(persist,false)}><Save size={16}/><span>{preview?'Save draft':'Save'}</span></button>}
        <button aria-label="Undo" onClick={()=>restoreHistory('undo')} disabled={!past.length || mediaProcessing}><Undo2 size={17}/></button>
        <button aria-label="Redo" onClick={()=>restoreHistory('redo')} disabled={!future.length || mediaProcessing}><Redo2 size={17}/></button>
        {account.data && <AccountMenu account={account.data} showProjects onLogout={()=>void logout()} signingOut={signingOut}/>}

      </div>
    </header>
    {mediaProblem && <EditorErrorNotice message={mediaProblem} top/>}
    {!exportOpen && problem && <EditorErrorNotice message={problem} onDismiss={()=>setProblem('')} top/>}
    <div className="editgrid" ref={editorGrid} data-timeline-expanded={timelineExpanded || undefined} data-compact-pane={compactPane} data-caption-resized={captionHeight!==undefined || undefined} style={{'--captions-width':effectiveCaptionsWidth+'px',
      '--landing-preview-adjustment':embedded && captionsWidth!==undefined?(effectiveCaptionsWidth-Math.round(editorWidth*.72))+'px':'0px',
      '--inspector-width':effectiveInspectorWidth+'px','--caption-height-user':captionHeight===undefined?undefined:captionHeight+'px',
      '--mobile-preview-height':mobilePaneSpace?mobilePreviewHeight+'px':undefined,
      '--expanded-height':expandedHeight===undefined?undefined:expandedHeight+'px',
      '--expanded-captions-width':clamp(expandedCaptionsWidth??350,minCaptionsWidth,maxExpandedCaptionsWidth)+'px',
      '--captions-min-width':minCaptionsWidth+'px','--timeline-reserve':timelineReserve+'px'} as CSSProperties}>
      <div className="editing-rail">
      <aside className="panel captions" ref={captionPane}>
        {clipperEditor && <div className="clipper-editor-rail-tabs" role="group" aria-label="Clipper editor tools">
          <button type="button" aria-pressed={clipperRail==='captions'} onClick={()=>setClipperRail('captions')}><TextCursorInput size={16}/> Captions</button>
          <button type="button" aria-pressed={clipperRail==='audio'} onClick={()=>setClipperRail('audio')}><AudioLines size={15}/> Audio gallery</button>
          <button type="button" aria-pressed={clipperRail==='broll'} onClick={()=>setClipperRail('broll')}><Clapperboard size={15}/> B-roll</button>
        </div>}
        {clipperEditor && clipperRail!=='captions'?<ClipperMediaGallery key={clipperRail} category={clipperRail} library={mediaLibrary} onInsert={handleInsertClipperMedia}/>:<>
        <div className="pane-title"><Captions size={18}/><h2>Captions</h2>
        {(!preview || previewTranscriber || onRequestGeneration) && <button type="button" className="caption-generate-toggle"
          aria-expanded={onRequestGeneration?undefined:captionSetupOpen}
          aria-controls={onRequestGeneration?undefined:'caption-generation-options'}
          disabled={!duration} data-editor-ai onClick={onRequestGeneration??(()=>setCaptionSetupOpen(true))}><WandSparkles size={16}/> Generate</button>}
        {onAlign && <button type="button" className="icon-button" aria-label="Fix sync with audio" title="Fix sync with audio"
          disabled={busy || mediaProcessing || !editor.captions.some(cue=>cue.text.trim())}
          onClick={()=>void action(fixAudioSync,false)}><AudioLines size={16}/> <span>Sync</span></button>}
          {onAlign && <><button type="button" className="icon-button" aria-label="Import captions" title="Import captions (SRT or JSON)" disabled={busy} onClick={()=>captionBackup.current?.click()}><Upload size={14}/></button>
            <input ref={captionBackup} type="file" aria-label="Choose SRT or JSON captions" accept=".srt,.json,application/x-subrip,application/json" hidden onChange={event=>{
              const backup=event.currentTarget.files?.[0];event.currentTarget.value='';
              if(backup) void action(()=>importCaptionBackup(backup),false);
            }}/></>}
        <span>{editor.captions.length}</span><button className="icon-button" aria-label="Find and replace captions" aria-expanded={searchOpen} onClick={()=>setSearchOpen(!searchOpen)}><Search size={16}/></button></div>
        <div className="stack pane-body">
          {generationNotice && <p className="hint row spaced" role="status">{generationNotice}<button aria-label="Dismiss generation result"
            onClick={()=>setGenerationNotice('')}><X size={14}/></button></p>}
          {aligning && <><p className="hint" role="status">Matching captions to the original speech. The first run may download models.</p>
            <button onClick={()=>transcriptionController.current?.abort()}>Cancel alignment</button></>}
          {alignmentNotice && <p className="hint" role="status">{alignmentNotice}</p>}
          {(aligning || alignmentNotice) && <p className="hint">Sync time <span role="timer" aria-label="Sync time">
            {Math.floor(alignmentSeconds/60)}:{String(alignmentSeconds%60).padStart(2,'0')}
          </span></p>}
          {!editor.captions.length && <button disabled={!duration} onClick={add}><Plus size={16}/> Add</button>}
          {!!editor.captions.length && <div className="caption-emoji-bar" role="group" aria-label="Caption quick actions">
            <button type="button" data-editor-ai aria-pressed={emphasizedWordCount>0} title={emphasizedWordCount?'Clear emphasis from all captions':'Automatically emphasize key words across all captions'} onClick={emphasizedWordCount?clearAllEmphasis:applyAutoEmphasisAll}>
              {emphasizedWordCount?<X size={13}/>:<WandSparkles size={15}/>} {emphasizedWordCount?'Clear emphasis':'Auto emphasis'}
            </button>
            <button type="button" aria-pressed={anyEmoji} title={anyEmoji?'Remove emojis from all captions':'Add suggested emojis to captions'} onClick={anyEmoji?removeAllEmojis:addAllEmojis}>
              {anyEmoji?<X size={14}/>:<Smile size={14}/>} {anyEmoji?'Remove emojis':'Add emojis'}
            </button>
            {emojiNotice && <span className="hint" role="status">{emojiNotice}</span>}
          </div>}
          {!!editor.captions.length && <details className="caption-setup caption-command-group"><summary><Scissors size={15}/> Timing tools</summary><div className="stack">
          <div className="row wrap-row"><button disabled={!duration} onClick={add}><Plus size={16}/> Add</button><button disabled={!picked} onClick={split}><Scissors size={15}/> Split</button><button disabled={!picked} onClick={merge}>Merge</button></div>
          <details className="caption-tools">
            <summary>Adjust all timings</summary>
            <div className="caption-tools-fields">
              <label>Offset in seconds<input type="number" step=".05" value={timingOffset} onChange={e=>setTimingOffset(e.target.value)}/></label>
              <p className="hint">Positive values move captions later. Negative values move them earlier.</p>
              <button disabled={busy || !Number(timingOffset)} onClick={shiftTimings}>Shift captions and words</button>
            </div>
          </details>
          <details className="caption-tools">
            <summary>Split by limits</summary>
            <div className="caption-tools-fields">
              <label>Max words<input type="number" min="1" step="1" value={maxWords} onChange={e=>setMaxWords(e.target.value)}/></label>
              <label>Max characters<input type="number" min="1" step="1" value={maxCharacters} onChange={e=>setMaxCharacters(e.target.value)}/></label>
              <label>Max seconds<input type="number" min=".05" step=".05" value={maxDuration} onChange={e=>setMaxDuration(e.target.value)}/></label>
              <div className="row wrap-row"><button disabled={!picked} onClick={()=>splitWithLimits(false)}>Split selected</button>
                <button onClick={()=>splitWithLimits(true)}>Split all</button></div>
            </div>
          </details></div></details>}
          {searchOpen && <div className="caption-item"><label>Find captions<input autoFocus value={search} onChange={e=>setSearch(e.target.value)}/></label>
            <label>Replace with<input value={replacement} onChange={e=>setReplacement(e.target.value)}/></label>
            <button disabled={!search.trim() || !visibleCaptions.length} onClick={replaceMatches}>Replace all</button>
            {search && <p className="hint">{visibleCaptions.length} matching captions</p>}</div>}
          {!editor.captions.length && <p className="hint">Generate subtitles or add a caption at the playhead.</p>}
          {visibleCaptions.map(({caption:c})=>{
            const hasLineOverride=Boolean((c.style && Object.keys(c.style).length) || c.builtInTemplate || c.words?.some(word=>word.style) || c.untimedWordStyles?.length);

            const rowLayout=resolveCaptionStyle(editor.style,c).displayLayout;
            let sourceWordIndex=0;
            const groups=rowLayout && rowLayout!=='template'?templateDisplayCues(editor.style,c):[c];
            return <article key={c.id} id={'caption-row-'+c.id} data-caption-text={c.text} className={'caption-item compact-caption'+(selected===c.id?' selected':'')+(active?.id===c.id?' current-caption':'')}>
              <button type="button" className="caption-time-link" title="Seek to this caption" onClick={()=>{setSelected(c.id);jump(c.start);}}>{time(c.start)}{c.timingReview && <CircleAlert className="caption-review-icon" size={12} aria-hidden="true"/>}</button>
              <div className="caption-word-groups" role="group" aria-label="Words in caption">
                {!c.text.trim() && <button type="button" onClick={()=>openCaptionTool(c,'line')}>Add caption text</button>}
                {groups.map((group,groupIndex)=><div className="caption-word-group" key={groupIndex}>
                  {group.text.split('\n').map((line,rowIndex)=><div className="caption-word-buttons" key={rowIndex}>
                    {tokenizeCaption(line).map(word=>{
                      const index=sourceWordIndex++;
                      const mark=captionEmphasisAt(c,index,word);
                      const masked=c.subjectAccent?.word===index;
                      return <button key={index} type="button" title={'Edit word: '+word} data-mark={mark} data-masked={masked||undefined}
                        aria-pressed={wordCue?.id===c.id && selectedWord?.index===index}
                        onClick={()=>openWordEffects(c,index)}>{word}</button>;
                    })}
                  </div>)}
                </div>)}
                {c.tag && c.tag!=='none' && <small className="caption-tag">{c.tag==='callout'?'Callout':'Escalate'}</small>}
                {c.subjectAccent && <button type="button" className="caption-mask-tag" onClick={()=>openCaptionMask(c)}>
                  <Layers size={12}/> {c.subjectAccent.word===null?'Masked line':'Masked word'} · {c.subjectAccent.text??(c.subjectAccent.word===null?c.text:tokenizeCaption(c.text)[c.subjectAccent.word])}
                </button>}
              </div>
              <div className="caption-row-actions" role="group" aria-label="Caption actions">
                <button type="button" aria-label="Edit line or word style" title="Edit caption and style" data-active={hasLineOverride} aria-expanded={panel==='caption-tools' && captionTool==='line' && picked?.id===c.id} onClick={()=>openCaptionTool(c,'line')}><Pencil size={15}/></button>
                {onGenerateMask && <button type="button" aria-label="Mask caption" title="Mask a word or this line" data-active={Boolean(c.subjectAccent)} aria-expanded={panel==='caption-tools' && captionTool==='mask' && picked?.id===c.id} onClick={()=>openCaptionMask(c)}><Layers size={15}/></button>}
                <button type="button" aria-label="Curve caption" title="Curve this caption" onClick={()=>openCaptionTool(c,'curve')}><Spline size={15} aria-hidden="true"/></button>
                <button type="button" aria-label="Caption timing" title="Edit caption and word timings" onClick={()=>openCaptionTool(c,'timing')}><Clock3 size={15}/></button>
                <button type="button" aria-label="Line template" title="Choose a template for this line" onClick={()=>{setSelected(c.id);setSelectedWord(undefined);setStyleScope('selected');setPanel('templates');setCompactPane('inspector');jump(c.start);}}><LayoutGrid size={15}/></button>
              </div>
          </article>;})}
        </div>
        </>}
      </aside>
        <PaneDivider label={timelineExpanded?'Resize expanded timeline':'Resize caption list'} axis="y"
          value={(timelineExpanded?expandedHeight:captionHeight)??defaultCaptionHeight} min={145} max={maxCaptionHeight}
          onResize={timelineExpanded?setExpandedHeight:setCaptionHeight}/>
        <div className="panel timeline">
          <div className="timeline-toolbar" role="group" aria-label="Timeline controls">
            <div className="timeline-command-group" role="group" aria-label="Timeline editing">
              <button type="button" aria-label="Undo timeline edit" title="Undo" disabled={!past.length || mediaProcessing} onClick={()=>restoreHistory('undo')}><Undo2 size={15}/></button>
              <button type="button" aria-label="Redo timeline edit" title="Redo" disabled={!future.length || mediaProcessing} onClick={()=>restoreHistory('redo')}><Redo2 size={15}/></button>
              <button type="button" aria-label="Delete selected caption or word" title="Delete selection" disabled={!picked}
                onClick={()=>{if(picked && timelineMode==='word' && inspectorWord && selectedWord) deleteWord(picked,selectedWord.index);
                  else if(picked){writeCaptions(editor.captions.filter(cue=>cue.id!==picked.id));setSelected('');setSelectedWord(undefined);}}}><Trash2 size={15}/></button>
              <button type="button" aria-label="Split caption at playhead" title="Split caption" disabled={!picked} onClick={split}><Scissors size={15}/></button>
              <button type="button" aria-label="Video framing" title="Video framing" disabled={!project.video} onClick={()=>{setExportOpen(false);setPanel('edit');setCompactPane('inspector');}}><Crop size={15}/></button>
              <button type="button" aria-label="Snap clips to playhead" title="Snap clips to playhead" aria-pressed={snapPlayhead} onClick={()=>setSnapPlayhead(value=>!value)}><Magnet size={15}/></button>
              <button type="button" aria-label="Show captions in preview" title="Caption visibility" aria-pressed={showCaptions} onClick={()=>setShowCaptions(value=>!value)}><Captions size={15}/></button>
            </div>
            <div className="timeline-view" role="group" aria-label="Timeline view">
              <button type="button" aria-label="Word" title="Individual words" aria-pressed={timelineMode==='word'} onClick={()=>setTimelineMode('word')}>Word</button>
              <button type="button" aria-label="Line" title="Caption lines" aria-pressed={timelineMode==='line'} onClick={()=>setTimelineMode('line')}>Line</button>
            </div>
            <span className="timeline-count">{timelineMode==='word'?`${timelineWords.length} words`:`${editor.captions.length} lines`}</span>
            <button type="button" className="timeline-text-action" title={timelineMode==='word'?'Add word':'Add caption at playhead'} disabled={!duration}
              onClick={timelineMode==='word'?addTimelineWord:add} aria-label={timelineMode==='word'?'Add word':'Add caption at playhead'}><Plus size={14}/>{timelineMode==='word'?'Word':'Line'}</button>
            {onImportAudio && project.video && <>
              <button type="button" aria-label="Add audio" title="Add audio" disabled={busy || mediaProcessing || transcribing || aligning} onClick={()=>audioInput.current?.click()}><AudioLines size={16}/></button>
              <input ref={audioInput} type="file" aria-label="Choose audio track" accept="audio/*,.m4a,.ogg,.flac" hidden onChange={event=>{
                const file=event.currentTarget.files?.[0];event.currentTarget.value='';
                if(file) void importAudio(file);
              }}/>
            </>}
            {importingAudio && <button type="button" aria-label="Cancel audio import" title="Cancel audio import" onClick={()=>cleanController.current?.abort()}><X size={16}/></button>}
            {audioReplacement && <button type="button" aria-label="Use source audio" title="Use source audio" disabled={busy || mediaProcessing} onClick={()=>{
              changeAudio({useCleanAudio:false,omitAudio:false,cleanedVideo:undefined,audioReplacement:undefined});
            }}><Undo2 size={16}/></button>}
            {previewExporter && hasAudio && omitAudio && <button type="button" aria-label="Restore audio" title="Restore audio"
              disabled={busy} onClick={()=>changeAudio({omitAudio:false})}><AudioLines size={16}/></button>}
            <details className="timeline-track-size">
              <summary aria-label="Track height controls" title="Arrange tracks"><Rows3 size={15}/></summary>
              <div className="timeline-track-size-menu">
                <div className="timeline-command-group" role="group" aria-label="Track size presets">
                  {([['S',28],['M',34],['L',48],['XL',64]] as const).map(([label,height])=><button key={label} type="button"
                    title={`Track height ${height} pixels`} aria-pressed={trackHeight===height} onClick={()=>setTrackHeight(height)}>{label}</button>)}
                </div>
                <label className="track-height-control">Track height <input aria-label="Track height" type="range" min={28} max={112}
                  value={Math.round(trackHeight)} onChange={event=>setTrackHeight(event.currentTarget.valueAsNumber)}/></label>
              </div>
            </details>
            {!clipperEditor&&<input type="file" ref={timelineBrollInput} accept="image/png,image/jpeg,image/webp,video/*" hidden
              aria-label="Choose a video or image overlay" onChange={event=>{
                const file=event.currentTarget.files?.[0];event.currentTarget.value='';
                const cue=picked??active;
                if(file&&cue) attachBroll(cue,file);
              }}/>}
            {previewExporter&&<div className="timeline-command-group" role="group" aria-label="Timeline export frame rate">
              {(['30','60'] as const).filter(rate=>frameRates.includes(rate)).map(rate=><button key={rate}
                type="button" aria-label={rate+' fps export'} title={rate+' fps export'} aria-pressed={fps===rate}
                disabled={busy||Boolean(exportProgress)} onClick={()=>{setUserOverrodeExport(true);setFps(rate);}}>{rate} fps</button>)}
            </div>}
            <div className="timeline-zoom-tools">
              <button type="button" aria-label="Fit timeline" title="Fit timeline" disabled={!duration} onClick={()=>setZoom(1)}>Fit</button>
              <button type="button" aria-label="Zoom timeline out" title="Zoom out" disabled={zoom<=1 || !duration} onClick={()=>setZoom(current=>Math.max(1,current-.5))}><ZoomOut size={16}/></button>
              <Slider.Root className="slider timeline-zoom-slider" value={[zoom]} min={1} max={12} step={.05}
                disabled={!duration} onValueChange={([value])=>setZoom(value)}>
                <Slider.Track className="track"><Slider.Range className="range"/></Slider.Track>
                <Slider.Thumb className="thumb" aria-label="Timeline zoom level" aria-valuetext={zoom.toFixed(1)+' times'}/>
              </Slider.Root>
              <button type="button" aria-label="Zoom timeline in" title="Zoom in" disabled={zoom>=12 || !duration} onClick={()=>setZoom(current=>Math.min(12,current+.5))}><ZoomIn size={16}/></button>
            </div>
            <button type="button" className="timeline-text-action" aria-label="Timeline export settings" title="Export settings" disabled={!duration}
              onClick={()=>{setCompactPane('inspector');setLocalExported(false);setExportOpen(true);}}><Download size={14}/> Export</button>
            {clipperEditor && mediaSelection && <div className="timeline-media-tools" role="group" aria-label="Selected media actions">
              <button type="button" aria-label="Split media at playhead" title="Split at playhead"
                disabled={timecode<=mediaSelection.start+.05 || timecode>=mediaSelection.end-.05} onClick={splitSelectedMedia}><Scissors size={15}/></button>
              <button type="button" aria-label="Duplicate media" title="Duplicate" disabled={mediaItems.length>=60} onClick={duplicateSelectedMedia}><Copy size={15}/></button>
              <button type="button" aria-label="Move media lane up" title="Move lane up" disabled={mediaSelection.kind==='audio'?(mediaSelection.lane??0)<=0:(mediaSelection.lane??0)>=5}
                onClick={()=>moveSelectedMediaLane(mediaSelection.kind==='audio'?-1:1)}><ChevronUp size={15}/></button>
              <button type="button" aria-label="Move media lane down" title="Move lane down" disabled={mediaSelection.kind==='audio'?(mediaSelection.lane??0)>=5:(mediaSelection.lane??0)<=0}
                onClick={()=>moveSelectedMediaLane(mediaSelection.kind==='audio'?1:-1)}><ChevronDown size={15}/></button>
              <button type="button" aria-label="In/Out points" title="In / Out points" onClick={()=>setInOutOpen(true)}><SlidersHorizontal size={15}/></button>
              <button type="button" aria-label="Delete media" title="Delete media" onClick={deleteSelectedMedia}><Trash2 size={15}/></button>
            </div>}
            <button type="button" aria-label={timelineExpanded?'Exit full-width timeline':'Full-width timeline'} title={timelineExpanded?'Exit full-width timeline':'Full-width timeline'}
              aria-pressed={timelineExpanded} onClick={()=>setTimelineExpanded(!timelineExpanded)}>{timelineExpanded?<Minimize size={16}/>:<Maximize size={16}/>}</button>
          </div>
            {audioReplacement && <span className="sr-only" role="status">{audioReplacement.file.name}</span>}
          <MediaTimeline duration={duration} timecode={timecode} zoom={zoom} onZoom={setZoom} trackHeight={trackHeight} onTrackHeight={setTrackHeight} video={project.video}
            trackActions={<details className="timeline-add-track"><summary aria-label="Add track"><Plus size={13}/> Track</summary><div onClick={event=>{
              if(event.target instanceof Element && event.target.closest('button')) event.currentTarget.closest('details')?.removeAttribute('open');
            }}>
              <button type="button" disabled={!duration} onClick={add}>Caption</button>
              <button type="button" disabled={!duration} onClick={()=>{setPanel('transitions');setCompactPane('inspector');}}>Caption effects</button>
              {clipperEditor ? <>
                <button type="button" onClick={()=>{setClipperRail('broll');setCompactPane('captions');}}>Video or image</button>
                <button type="button" onClick={()=>{setClipperRail('audio');setCompactPane('captions');}}>Music or audio</button>
              </> : <>
                <button type="button" disabled={!picked&&!active} onClick={()=>timelineBrollInput.current?.click()}>Video or image overlay</button>
                {onImportAudio && project.video && <button type="button" onClick={()=>audioInput.current?.click()}>Replace audio</button>}
              </>}
            </div></details>}
            topTracks={[...renderEffectLanes(),...(clipperEditor?renderClipperLanes(false):[])]} extraTracks={clipperEditor?renderClipperLanes(true):undefined}
            audio={!omitAudio && hasAudio} audioSource={modifiedAudioSource}
            mediaKey={project.id} onSeek={jump} suspendMedia={suspendPreview} loadWaveform={loadWaveform?loadActiveWaveform:undefined}
            onRemoveAudio={previewExporter && !busy && !mediaProcessing?()=>changeAudio({omitAudio:true}):undefined}
            onRemoveVideo={project.video && !busy && !mediaBusy && !mediaProcessing && !transcribing && !aligning?onRemoveVideo:undefined}>
            {timelineMode==='word' ? timelineWords.map(({word,caption,index,key})=>{
              const words=caption.words??estimateWordTimings(caption);
              return <TimelineCaptionClip key={key} text={word.text} range={word} duration={duration}
                playheadRef={snapPlayhead?timelinePlayhead:undefined}
                selected={timecode>=word.start && timecode<word.end}
                onSelect={()=>{setSelected(caption.id);setSelectedWord({captionId:caption.id,index});jump(word.start);}}
                onAdjust={(mode,delta)=>adjustInterval(word,mode,delta,words[index-1]?.end??caption.start,words[index+1]?.start??caption.end,Math.min(.02,word.end-word.start))}
                onCommit={range=>{
                  const next=words.map((item,i)=>i===index?{...item,...range}:item);
                  updateCaption(caption.id,{words:next,timingSource:'manual'});
                  setSelected(caption.id);jump(range.start);
                }}/>;
            }) : editor.captions.map((cue,index)=><TimelineCaptionClip key={cue.id} text={cue.text} range={cue} duration={duration}
              playheadRef={snapPlayhead?timelinePlayhead:undefined}
              selected={selected===cue.id} current={active?.id===cue.id}
              onSelect={()=>{setSelected(cue.id);jump(cue.start);}}
              onAdjust={(mode,delta)=>adjustInterval(cue,mode,delta,editor.captions[index-1]?.end??0,editor.captions[index+1]?.start??duration,.05)}
              onCommit={range=>{updateCaption(cue.id,range);setSelected(cue.id);jump(range.start);}}/>)}
          </MediaTimeline>
        </div>
      </div>
      <PaneDivider label="Resize editing rail" axis="x"
        value={timelineExpanded?clamp(measuredCaptionsWidth,minCaptionsWidth,maxExpandedCaptionsWidth):effectiveCaptionsWidth} min={minCaptionsWidth} max={timelineExpanded?maxExpandedCaptionsWidth:maxCaptionsWidth}
        onResize={timelineExpanded?setExpandedCaptionsWidth:setCaptionsWidth}/>
      <section className="panel monitor" ref={monitor} data-theater={theater || undefined}>
        {project.video && <div className="preview-toolbar" role="group" aria-label="Preview options">
          {(onChooseVideo || !preview) && <button type="button" aria-label="Replace video" title="Replace video"
            disabled={mediaBusy || busy || mediaProcessing || activeJobs.length>0}
            onClick={onFinishProject || !preview ? replaceVideo : onChooseVideo}><RefreshCw size={16}/></button>}
          <SafeViewControl profile={safeProfile} active={safeVisible} opacity={guideOpacity}
            onToggle={()=>setSafeVisible(visible=>!visible)} onSelect={profile=>{setSafeProfile(profile);setSafeVisible(true);}} onOpacity={setGuideOpacity}/>
          <EditorSelect className="preview-ratio" aria-label="Video aspect ratio" value={selectedRatio??''}
            onChange={event=>edit({...store.getState().editor,aspectRatio:(event.target.value||undefined) as Editor['aspectRatio']})}>
            <option value="">Original</option>
            {videoRatios.map(ratio=><option key={ratio} value={ratio}>{ratio}</option>)}
          </EditorSelect>
          <button type="button" aria-label="Show captions" title="Show captions" aria-pressed={showCaptions} onClick={()=>setShowCaptions(!showCaptions)}><Captions size={16}/></button>
          {active && <button type="button" aria-label="Edit on video" title="Edit on video" onClick={()=>{video.current?.pause();setFrameText({id:active.id,text:active.text});}}><Pencil size={15}/></button>}
          <button type="button" aria-label="Masking" title="Subject masking" aria-pressed={!exportOpen && compactPane==='inspector' && panel==='caption-tools' && captionTool==='mask'} onClick={()=>{
            setExportOpen(false);
            setCompactPane('inspector');
            setSelectedWord(undefined);
            const cue=picked ?? active ?? editor.captions[0];
            if(cue) openCaptionMask(cue);
            else {setCaptionTool('mask');setPanel('caption-tools');}
          }}><Layers size={15}/></button>
          <button type="button" className="accent preview-export" aria-label="Export" title="Export"
            disabled={!duration} aria-expanded={exportOpen} onClick={()=>{
              setCompactPane('inspector');setLocalExported(false);setExportOpen(true);
            }}><Download size={16}/><span>Export</span></button>
          {onRemoveVideo && <button type="button" className="preview-remove" aria-label="Remove video" title="Remove video" disabled={mediaBusy || busy || mediaProcessing} onClick={onRemoveVideo}><Trash2 size={15}/></button>}
        </div>}
        <div className="monitor-body">
        {project.video ? <div className="frame" ref={stage} data-reframed={Boolean(selectedRatio) || undefined} style={{aspectRatio:videoWidth+'/'+videoHeight,
          width:'min(100%, calc(var(--frame-height-limit, 450px) * '+(videoWidth/videoHeight)+'))'}}>
          <div className="video-picture" style={pictureStyle}>
          <video ref={video} src={suspendPreview?undefined:useCleanAudio?cleanedVideo:audioReplacement?.url??previewProxy??project.video} poster={embedded?'/videos/finance-0.webp':undefined} preload={panel==='filters'||panel==='effects'?'auto':'metadata'} playsInline autoPlay={!embedded && repeatPlayback && !keepPreviewPaused.current} loop={repeatPlayback}
            onClick={togglePlayback} style={{cursor:'pointer'}}
            onPlay={()=>{keepPreviewPaused.current=false;setPlaying(true);}} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)}
            onLoadedMetadata={event=>{
              const player=event.currentTarget;
              player.playbackRate=playbackRate;
              player.volume=playbackVolume;
              if(restorePlayhead.current!==undefined){
                player.currentTime=Math.min(restorePlayhead.current,player.duration);
                restorePlayhead.current=undefined;
              }
              if(!embedded && repeatPlayback && !keepPreviewPaused.current && player.paused) void player.play().catch(error=>{
                if(error?.name!=='NotAllowedError' || player!==video.current || player.muted) return;
                player.muted=true;
                setMonitorMuted(true);
                void player.play().catch(()=>{});
              });
            }}
            muted={monitorMuted || omitAudio || clip.muted}
            onSeeked={e=>setTime(e.currentTarget.currentTime)}/>
          </div>
          {!suspendPreview && clipperEditor && mediaItems.length>0 && <>
            <ClipperTrackLayers items={mediaItems} urls={mediaLibrary.urls} time={timecode} playing={playing} rate={playbackRate} volume={0} kind="visual"
              frameW={stageSize.width || project.width || 640} frameH={stageSize.height || project.height || 360} onAssetDimensions={handleAssetDimensions}/>
            <ClipperTrackLayers items={mediaItems} urls={mediaLibrary.urls} time={timecode} playing={playing} rate={playbackRate}
              volume={monitorMuted || omitAudio?0:monitorVolume/100} kind="audio"/>
          </>}
          {clipperEditor && mediaSelection && mediaSelection.kind!=='audio' && timecode>=mediaSelection.start && timecode<mediaSelection.end && <MediaTransformOverlay
            item={mediaSelection}
            frameW={stageSize.width || project.width || 640}
            frameH={stageSize.height || project.height || 360}
            srcW={assetDims[mediaSelection.assetId]?.w ?? (stageSize.width || project.width || 640)}
            srcH={assetDims[mediaSelection.assetId]?.h ?? (stageSize.height || project.height || 360)}
            onChange={patch=>changeClipperMedia(mediaSelection.id,patch)}/>}
          {safeVisible && <SafeViewGuide profile={safeProfile} opacity={guideOpacity}/>}
          {alignmentGuides.x!==undefined && <span aria-hidden="true" className="caption-snap-guide is-vertical" style={{left:alignmentGuides.x*100+'%'}}/>}
          {alignmentGuides.y!==undefined && <span aria-hidden="true" className="caption-snap-guide is-horizontal" style={{top:alignmentGuides.y*100+'%'}}/>}
          {showCaptions && <PreviewCaptionClock video={video} playing={playing} pausedTime={timecode} captions={captionBlocks} style={editor.style}>{captionTime=>{
            const block=captionBlocks.find(c=>c.start<=captionTime && captionTime<c.end);
            const current=editor.captions.find(c=>c.start<=captionTime && captionTime<c.end)
              ?? editor.captions.find(c=>c.id===block?.id);
            const brollCue=editor.captions.find(c=>c.broll && brollUrls[c.broll.id] && captionTime>=c.broll.start && captionTime<c.broll.end);
            const curvePreview=!playing && panel==='caption-tools' && captionTool==='curve'?picked:undefined;
            const wordPreview=!playing && panel==='transitions' && inspectorWord &&
              captionTime>=inspectorWord.start && captionTime<inspectorWord.end?wordCue:undefined;
            const wordPreviewTime=wordPreview && inspectorWord?(inspectorWord.start+inspectorWord.end)/2:captionTime;
            const stageCaption=wordPreview ?? curvePreview ?? (frameGesture.current?editor.captions.find(c=>c.id===frameGesture.current?.caption)??current:current);
            const stageStyle=stageCaption && resolveCaptionStyle(editor.style,stageCaption);
            const behindSubject=stageStyle?.layer==='behind' && !stageCaption?.subjectAccent?.manual && Boolean(maskState.url);
            const accent=stageCaption && maskState.url?subjectAccentCue(editor.style,stageCaption):undefined;
            const visibleAccent=accent && accent.start<=captionTime && captionTime<accent.end?accent:undefined;
            const grouped=(!stageStyle?.displayLayout || stageStyle.displayLayout==='template') && Boolean(stageStyle?.risingWords || stageStyle?.glass);
            return <>
              {!suspendPreview && brollCue?.broll && brollUrls[brollCue.broll.id] && <BrollPreviewMedia broll={brollCue.broll} url={brollUrls[brollCue.broll.id]} playing={playing} timecode={captionTime}/>}
              {stageCaption && (block || !grouped || curvePreview || wordPreview || (frameSelected && !playing)) && <CaptionOverlay caption={stageCaption} displayCaption={grouped && !wordPreview?block:undefined} allCaptions={editor.captions} heroWordIndex={heroWordMap.get(stageCaption.id)} style={editor.style} timecode={wordPreviewTime}
              width={stageSize.width} height={stageSize.height} liveMotion={playing} paused={!playing}
              editing={Boolean(curvePreview || wordPreview) || (frameSelected && selected===stageCaption.id && video.current?.paused===true)}
              className={[behindSubject?'caption-layer-behind':'caption-layer-front',frameSelected && selected===stageCaption.id?'caption-frame-selected':''].filter(Boolean).join(' ')}
              onWordClick={()=>{}}
              onRemoveEmoji={removeEmojiAt}
              tabIndex={0} title="Drag to position. Click a word to quick-edit. Hold Alt to disable snapping."
              aria-label="On-video caption. Use arrow keys to move or Enter to edit."
              onFocus={e=>{if(e.target!==e.currentTarget) return;setSelected(stageCaption.id);setFrameSelected(true);}}
              onDoubleClick={()=>setFrameText({id:stageCaption.id,text:stageCaption.text})}
              onKeyDown={e=>{
                if(e.target!==e.currentTarget) return;
                if(e.key==='Enter'){e.preventDefault();video.current?.pause();setFrameText({id:stageCaption.id,text:stageCaption.text});return;}
                if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
                e.preventDefault();video.current?.pause();
                const current=captionPresentation(editor.style,stageCaption,videoWidth,videoHeight).style,step=e.shiftKey?.05:.01;
                const x=clamp(current.x+(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0),.05,.95);
                const y=clamp(current.y+(e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0),.05,.95);
                writeStyle({x,y},true,stageCaption.id);
              }}
              onPointerDown={e=>beginFrameEdit(e,stageCaption)} onPointerMove={moveFrameEdit}
              onPointerUp={endFrameEdit} onPointerCancel={endFrameEdit} onLostPointerCapture={endFrameEdit}>
              {frameSelected && selected===stageCaption.id && <button type="button" className="caption-resize-handle"
                aria-label="Resize caption" title="Drag to resize. Use left or right arrow keys."
                onPointerDown={e=>beginFrameEdit(e,stageCaption,true)} onPointerMove={e=>{e.stopPropagation();moveFrameEdit(e);}}
                onKeyDown={e=>{
                  if(e.key!=='ArrowLeft' && e.key!=='ArrowRight') return;
                  e.preventDefault();const current=captionPresentation(editor.style,stageCaption,videoWidth,videoHeight).style;
                  writeStyle({size:clamp(current.size+(e.key==='ArrowLeft'?-.5:.5),2,14)},true,stageCaption.id);
                }} />}
            </CaptionOverlay>}
              {!suspendPreview && (behindSubject || visibleAccent || stageStyle?.layer==='subjectAccent') && maskState.url && <SubjectMaskCanvas sourceVideo={video} maskUrl={maskState.url} playing={playing} timecode={captionTime} accent={visibleAccent} accentOnly={!behindSubject}/>}
              {visibleAccent?.style && stageCaption && <button type="button" className="masked-text-hit-target"
                aria-label={'Edit masked text: '+visibleAccent.text} title="Pause and edit masked text"
                style={{left:(visibleAccent.style.x??.5)*100+'%',top:(visibleAccent.style.y??.24)*100+'%',
                  width:Math.min(88,Math.max(12,visibleAccent.text.length*(visibleAccent.style.size??10)*.85))+'%',
                  height:Math.min(35,(visibleAccent.style.size??10)*1.4)+'%'}}
                onClick={()=>openCaptionMask(stageCaption)}/>}
            </>;
          }}</PreviewCaptionClock>}
        </div> : onChooseVideo ? <div className="empty"><Film/><h2>Add a video</h2>
          <button className="accent" disabled={mediaBusy} onClick={onChooseVideo}><Upload size={16}/> {onFinishProject?'Choose video and keep subtitles':'Choose video'}</button>
          {onFinishProject && <button type="button" disabled={mediaBusy || busy} onClick={replaceVideo}>Replace video</button>}
          {onLoadDemo && <button type="button" disabled={mediaBusy} onClick={onLoadDemo}>Load demo</button>}
        </div> : project.uploaded ? <div className="empty"><Film/><h2>Preparing your video</h2>
          {!activeJobs.length && <button disabled={busy} onClick={()=>void action(()=>api(path+'/upload/complete','POST'))}>Retry preparation</button>}
        </div> : <div className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)setFile(e.dataTransfer.files[0]);}}>
          {file && filePreview ? <video src={filePreview} controls playsInline className="local-preview"/> : <Upload size={32}/>}
          <h2>{file?file.name:'Drop your video here'}</h2><p>MP4, MOV, or WebM</p>
          <label className="button">Browse files<input className="sr-only" type="file" accept=".mp4,.mov,.webm" disabled={busy} onChange={e=>setFile(e.target.files?.[0])}/></label>
          {file && <button className="accent" disabled={busy} onClick={beginUpload}>Upload video</button>}
          {uploadPct!==undefined && <><span role="status">Cloud sync: {Math.round(uploadPct)}%</span><progress aria-label="Cloud sync progress" value={uploadPct} max={100}/><button onClick={()=>uploadController.current?.abort()}>Cancel upload</button></>}
        </div>}
          {frameText && <form className="frame-caption-editor" onSubmit={event=>{
            event.preventDefault();updateCaption(frameText.id,{text:frameText.text});setFrameText(undefined);
          }}>
            <label>Edit caption on video<textarea autoFocus value={frameText.text} maxLength={500} rows={2}
              onChange={event=>setFrameText({...frameText,text:event.currentTarget.value})}/></label>
            <div className="row"><button type="submit" className="accent">Apply</button><button type="button" onClick={()=>setFrameText(undefined)}>Cancel</button></div>
          </form>}
        </div>
        {project.video && <div className="preview-transport" style={{'--preview-picture-width':stageSize.width?stageSize.width+'px':undefined,'--preview-progress':(duration?clamp(timecode/duration*100,0,100):0)+'%'} as CSSProperties}>
          <input className="clip-preview-seek" type="range" aria-label="Preview playhead" min={0} max={duration||1}
            step={.01} value={timecode} onChange={event=>jump(event.currentTarget.valueAsNumber)}/>
          <div className="preview-toolbar" role="group" aria-label="Playback">
            <button type="button" aria-label={playing?'Pause':'Play'} title={playing?'Pause':'Play'}
              onClick={togglePlayback}>{playing?<Pause size={16}/>:<Play size={16}/>}</button>
            <button type="button" aria-label="Repeat playback" title="Repeat playback" aria-pressed={repeatPlayback}
              onClick={()=>{setRepeatPlayback(!repeatPlayback);if(repeatPlayback) video.current?.pause();else void video.current?.play().catch(()=>{});}}><Repeat2 size={15}/></button>
            <PreviewVolume volume={monitorVolume} muted={monitorMuted} disabled={omitAudio || clip.muted}
              onVolume={value=>{setMonitorVolume(value);setMonitorMuted(false);}} onToggleMute={()=>setMonitorMuted(!monitorMuted)}/>
            <output className="preview-clock" aria-label="Playback time">{time(timecode).split('.')[0]} / {time(duration).split('.')[0]}</output>
            <label className="preview-icon-select" title="Playback speed"><Gauge size={16} aria-hidden="true"/>
              <EditorSelect value={playbackRate} aria-label="Playback speed" onChange={e=>setPlaybackRate(Number(e.target.value))}>
                {[.5,.75,1,1.25,1.5,2].map(rate=><option key={rate} value={rate}>{rate}×</option>)}
              </EditorSelect>
            </label>
            <button type="button" className="preview-fullscreen" aria-label={fullscreen || theater?'Exit fullscreen':'Fullscreen preview'}
              title={fullscreen || theater?'Exit fullscreen':'Fullscreen preview'} onClick={()=>{
                if(theater){setTheater(false);return;}
                if(fullscreen){void document.exitFullscreen();return;}
                if(document.fullscreenEnabled && monitor.current?.requestFullscreen){
                  void monitor.current.requestFullscreen().catch(()=>setTheater(true));return;
                }
                setTheater(true);
              }}>{fullscreen || theater?<Minimize size={16}/>:<Maximize size={16}/>}</button>
          </div>
        </div>}
      </section>
      <PaneDivider label="Resize mobile preview" axis="y" className="mobile-pane-divider"
        value={mobilePreviewHeight} min={minMobilePreview} max={maxMobilePreview}
        onResize={height=>{if(mobilePaneSpace) setMobilePreviewShares(previous=>({...previous,[mobileLayout]:height/mobilePaneSpace}));}}/>
      <button type="button" className="mobile-timeline-shortcut" aria-pressed={compactPane==='timeline'}
        disabled={Boolean(localExportProgress)} onClick={()=>{setExportOpen(false);setCompactPane('timeline');}}>
        <Clapperboard size={13} aria-hidden="true"/> Timeline
      </button>
      <div className="studio-pane-picker mobile-editor-tools" ref={mobilePanePicker} role="group" aria-label="Mobile editor tools">
        {([
          ['captions','Captions',Captions], ['style','Text',Type], ['templates','Templates',LayoutTemplate],
          ['edit','Video',Film], ['audio','Audio',AudioLines], ['filters','Filters',Sliders], ['effects','Effects',WandSparkles],
        ] as const).map(([id,label,Icon])=>{
          const pressed=!exportOpen && (id==='captions'?compactPane==='captions':compactPane==='inspector' && panel===id);
          return <button key={id} type="button" aria-pressed={pressed} disabled={Boolean(localExportProgress)} onClick={()=>{
            setExportOpen(false);
            if(id==='captions'){setClipperRail('captions');setCompactPane('captions');return;}
            setCompactPane('inspector');
            setSelectedWord(undefined);
            setPanel(id);
          }}><Icon aria-hidden="true" size={15}/><span>{label}</span></button>;
        })}
      </div>
      <PaneDivider label="Resize inspector panel" className="inspector-divider" axis="x" direction={-1} value={effectiveInspectorWidth} min={minInspectorWidth} max={maxInspectorWidth} onResize={setInspectorWidth}/>
      <aside className="panel inspector">
        {!exportOpen ? <><div className="inspector-nav">
          <div className="inspector-modes" role="group" aria-label="Inspector mode">
            <button type="button" aria-pressed={panel!=='jobs'} onClick={()=>setPanel('style')}><TextCursorInput size={16}/> Captions</button>
            {!preview && <button type="button" aria-pressed={panel==='jobs'} onClick={()=>setPanel('jobs')}>Jobs</button>}
          </div>
          <div className="inspector-tabs" data-context-hidden={panel==='jobs'||undefined} role="group" aria-label="Caption controls">
            {([['templates','Templates',LayoutTemplate],['style','Text',Type],['edit','Video',Film],['audio','Audio',AudioLines],['filters','Filters',Sliders],['effects','Effects',WandSparkles],['transitions','Animation',Clapperboard]] as const).map(([value,label,Icon])=>
              <button type="button" key={value} data-editor-tool={value} aria-pressed={panel===value} onClick={()=>setPanel(value)}><Icon size={16}/><span>{label}</span></button>)}
          </div>
        </div>
        <TextInspectorTabContext.Provider value={panel==='style'?textTab:null}>
        <div className="stack pane-body inspector-body" data-template-browser={panel==='templates'||undefined} data-text-inspector={panel==='style'||undefined}
          style={panel==='templates'?{'--template-card-min':templateCardSize+'px'} as CSSProperties:undefined}>
          <TextInspectorWorkspace active={panel==='style'} tab={textTab} onChange={setTextTab}>
          {panel==='templates' && <div className="template-category-strip" role="group" aria-label="Template library">
            {([['','All'],['advanced','Advanced'],['box','Glass'],['word','Word focus'],['light','Glow'],['curve','Curved'],['saved','My presets']] as const).map(([key,label])=>
              <button key={key} type="button" aria-pressed={templateSource==='saved'?key==='saved':advancedOnly?key==='advanced':key===templateEffect}
                onClick={()=>{setTemplateSource(key==='saved'?'saved':'built-in');setAdvancedOnly(key==='advanced');setTemplateEffect(key==='saved'||key==='advanced'?'':key);}}>{label}</button>)}
          </div>}
          {panel==='templates' && <div className="template-search-row">
            <label><Search size={14} aria-hidden="true"/><input type="search" aria-label="Find a template" placeholder="Find a template"
              value={templateSearch} onChange={e=>setTemplateSearch(e.target.value)}/></label>
            <input type="range" aria-label="Template card size" title="Template card size" min={84} max={150}
              value={templateCardSize} onChange={event=>setTemplateCardSize(event.currentTarget.valueAsNumber)}/>
          </div>}
          {(panel==='style' || (panel==='transitions' && !inspectorWord)) && <div className="caption-style-scope">
            <div className="text-scope-toolbar">
            <label>Apply styles to<EditorSelect value={scopedCaption?'selected':'all'} onChange={e=>{
              const scope=e.target.value as typeof styleScope;
              setStyleScope(scope);
              if(scope==='selected'&&picked) jump(picked.start);
            }}>
              <option value="all">Whole project</option><option value="selected" disabled={!picked}>Selected caption</option>
            </EditorSelect></label>
            {panel==='style' && <details className="text-preset-menu">
              <summary aria-label="Preset actions" title="Preset actions">⋯</summary>
              <div className="text-preset-menu-items">
              <button disabled={busy || (!preview && !account.data)} onClick={()=>{
                showEditorDialog({title:'Save preset',description:'Save the current caption style to My presets.',submit:'Save preset',name:'',
                  confirm:(name:string)=>void action(()=>savePreset(name,style),false)});
              }}><Save size={14}/> Save preset</button>
              <button disabled={busy || (!preview && !account.data)} onClick={()=>presetImport.current?.click()}><Upload size={14}/> Import</button>
              <button onClick={()=>showEditorDialog({title:'Share preset',description:'Download the current caption style as a preset file.',submit:'Download preset',
                name:activePreset?.name??'',confirm:downloadPreset})}><Download size={14}/> Share file</button>
              <input ref={presetImport} type="file" accept=".json,application/json" hidden onChange={event=>{
                const file=event.target.files?.[0];event.currentTarget.value='';
                if(file) void action(()=>importPreset(file),false);
              }}/>
                {appliedPreset && <>
                  <button type="button" onClick={()=>applyPreset(appliedPreset.name,appliedPreset.style,undefined,activePersonalPreset?'saved':'built-in')}>Reset template settings</button>
                  <button type="button" onClick={()=>{clearStyle();setActivePreset(undefined);}}>Remove style</button>
                </>}
                {appliedMotion && !appliedPreset && <button type="button" onClick={()=>applyMotionPreset(appliedMotion.id)}>Reset template settings</button>}
                {!scopedCaption && <label className="row"><input type="checkbox" checked={keepLineStyles}
                  onChange={event=>setKeepLineStyles(event.target.checked)}/> Keep line overrides</label>}
              </div>
            </details>}
            </div>
            {scopedCaption && <p className="hint">{scopedCaption.style?'Caption style override':'Using project style'} · {time(scopedCaption.start)}</p>}
            {panel==='style' && textTab==='layout' && <label>Playback layout<EditorSelect value={style.displayLayout??'template'}
              onChange={event=>writeStyle({displayLayout:event.target.value as Style['displayLayout']})}>
              <option value="template">Use template layout</option><option value="full">Full phrase</option>
              <option value="single">Word by word</option>
              <option value="stack1">1 row</option><option value="stack2">2-row stack</option>
              <option value="stack3">3-row stack</option><option value="stack4">4-row stack</option>
            </EditorSelect></label>}
            {panel==='style' && textTab==='layout' && <label>Words per row
              <EditorSelect value={style.displayLayout?.startsWith('stack')?style.wordsPerRow??3:''}
                onChange={event=>writeStyle(event.target.value?{
                  displayLayout:style.displayLayout?.startsWith('stack')?style.displayLayout:'stack1',
                  wordsPerRow:Number(event.target.value),
                }:{displayLayout:'template',wordsPerRow:3})}>
                <option value="">Auto</option>
                {Array.from({length:8},(_,i)=><option key={i} value={i+1}>{i+1} {i?'words':'word'}</option>)}
              </EditorSelect>
            </label>}
          </div>}
          {panel==='style' && inspectorStyle.appearance!=='heroStack' && <FontInspector style={inspectorStyle}
            fontSizeBasis={inspectorStyle.appearance==='editorialRise' || inspectorStyle.appearance==='liquidGlass'?videoWidth:videoHeight}
            onChange={writeStyle} customFonts={customFonts} onUploadFont={file=>void uploadCustomFont(file)} onRemoveFont={id=>void removeCustomFontById(id)}/>}
          {panel==='style' && textTab==='words' && <section className="inspector-caption-copy">
            {inspectorCue ? <label>Caption wording<textarea key={inspectorCue.id} rows={2} maxLength={500} value={inspectorCue.text}
              onFocus={()=>{video.current?.pause();setSelected(inspectorCue.id);if(active?.id!==inspectorCue.id)jump(inspectorCue.start);}}
              onChange={event=>updateCaption(inspectorCue.id,{text:event.currentTarget.value})}/></label>
              : <><p className="hint">Add a caption to edit its text. Text already inside the video stays in the source footage.</p>
                <button type="button" disabled={!duration} onClick={add}><Plus size={14}/> Add caption</button></>}
          </section>}
          {panel==='style' && textTab==='words' && inspectorCue && inspectorStyle.appearance!=='heroStack' &&
            <label className="text-control">Edit a word
              <EditorSelect value={wordCue?.id===inspectorCue.id?String(selectedWord?.index??''):''}
                onChange={event=>event.target.value!==''&&openWordEffects(inspectorCue,Number(event.target.value),true)}>
                <option value="">Choose a word</option>
                {tokenizeCaption(inspectorCue.text).map((word,index)=><option key={index} value={index}>{index+1}. {word}</option>)}
              </EditorSelect>
            </label>}
          {panel==='style' && textTab==='words' && inspectorCue && <div className="text-caption-actions" role="group" aria-label="Caption actions">
            <button disabled={!duration} onClick={add} aria-label="Add caption"><Plus size={14} aria-hidden="true"/> Add</button>
            <button disabled={!picked} onClick={split} aria-label="Split caption"><Scissors size={14} aria-hidden="true"/> Split</button>
            <button disabled={!picked} onClick={merge} aria-label="Merge captions">Merge</button>
          </div>}
          {panel==='style' && textTab==='colors' && (appliedPreset?.style.decoration==='inkLoop' || appliedPreset?.style.appearance==='softReveal') &&
            <section className="preset-adjustments" aria-label="Preset appearance">
            {appliedPreset?.style.decoration==='inkLoop' && <>
              <label className="row spaced">Ink color<input aria-label="Ink color" type="color" value={style.highlightColor??style.color}
                onChange={event=>writeStyle({color:event.target.value,highlightColor:event.target.value})}/></label>
              <button type="button" onClick={()=>writeStyle({color:appliedPreset.style.color,highlightColor:appliedPreset.style.highlightColor})}>Reset ink color</button>
            </>}
            {appliedPreset?.style.appearance==='softReveal' && appliedPreset.style.decoration!=='inkLoop' &&
              <div className="row" role="group" aria-label="Preset emphasis mode">
                <button aria-pressed={(style.inactiveWordOpacity??1)===1} onClick={()=>writeStyle({inactiveWordOpacity:1})}>Emphasize</button>
                <button aria-pressed={(style.inactiveWordOpacity??1)<1} onClick={()=>writeStyle({inactiveWordOpacity:.45})}>Spotlight</button>
              </div>}
          </section>}
          {panel==='style' && inspectorStyle.appearance==='editorialRise' && inspectorStyle.risingWords &&
            <RisingWordsControls style={inspectorStyle} settings={inspectorStyle.risingWords} onChange={writeStyle}/>}
          {panel==='style' && inspectorStyle.appearance==='liquidGlass' && inspectorStyle.glass &&
            <LiquidGlassControls style={inspectorStyle} glass={inspectorStyle.glass} onChange={writeStyle}/>}
          {panel==='style' && (inspectorStyle.appearance==='heroStack'
            ? <HeroStackControls style={inspectorStyle} settings={inspectorStyle.heroStack} caption={inspectorCue}
                resolvedHeroIndex={inspectorCue?heroWordMap.get(inspectorCue.id):undefined}
                customFonts={customFonts} onChange={writeStyle}
                onChangeHeroWord={(id,heroWord)=>updateCaption(id,{heroWord})}
                onChangeSplit={(id,heroSplit)=>updateCaption(id,{heroSplit})}
                onChangeWord={(id,index,wordStyle)=>updateWordStyleAt(id,index,wordStyle)}
                onReset={()=>applyPreset(heroStackPresetName(inspectorStyle.heroStack),templates[heroStackPresetName(inspectorStyle.heroStack)],undefined,'built-in')}
                onSavePreset={!busy && (preview || Boolean(account.data))?()=>showEditorDialog({
                  title:'Save preset',description:`Save the current ${heroStackPresetName(inspectorStyle.heroStack)} style to My presets.`,submit:'Save preset',name:'',
                  confirm:(name:string)=>void action(()=>savePreset(name,inspectorStyle),false),
                }):undefined}/>
            : <TextInspector style={inspectorStyle} onChange={writeStyle} onReset={clearStyle} scoped={Boolean(scopedCaption)}
                customFonts={customFonts}
                hasMask={Boolean(maskState.url)} maskBusy={maskState.busy} onGenerateMask={onGenerateMask?()=>void generateSubjectMask():undefined}/>)}

          {panel==='caption-tools' && captionTool==='mask' && !picked &&
            <section aria-label="Masking settings"><h3>Masking</h3><p className="hint">Add a caption to choose a word or line to place behind the subject.</p>
              <button type="button" disabled={!duration} onClick={add}>Add caption</button></section>}
          {panel==='caption-tools' && picked && (()=>{const c=picked;const index=editor.captions.indexOf(c);return <section className="caption-inspector-card" aria-label="Caption settings">
            <header className="caption-inspector-heading"><div><small>Caption {index+1} · {time(c.start)}</small><h3>{{line:'Text and style',curve:'Curve',timing:'Timing',mask:'Mask'}[captionTool]}</h3></div>
              <button type="button" title="Close caption settings" aria-label="Close caption settings" onClick={()=>setPanel('style')}><X size={15}/></button></header>
            {captionTool==='line' && <label>Caption text<textarea rows={3} maxLength={500} value={c.text} onChange={event=>updateCaption(c.id,{text:event.target.value})}/></label>}
            {captionTool==='curve' && <div className="caption-curve-control">
              <label>Line arc (°)<TimingField label="Line arc (°)" value={resolveCaptionStyle(editor.style,c).arc??0} min={-45} max={45}
                onChange={arc=>writeStyle({arc},true,c.id,undefined,'selected')}/></label>
              <input type="range" aria-label="Line arc slider" min={-45} max={45} step={1} value={resolveCaptionStyle(editor.style,c).arc??0}
                onPointerDown={()=>{curveDrag.current={changed:false};}}
                onPointerUp={()=>{curveDrag.current=null;}} onPointerCancel={()=>{curveDrag.current=null;}}
                onBlur={()=>{curveDrag.current=null;}}
                onChange={event=>{
                  const drag=curveDrag.current;
                  writeStyle({arc:Number(event.currentTarget.value)},!drag?.changed,c.id,undefined,'selected');
                  if(drag) drag.changed=true;
                }}/>
            </div>}
            {captionTool==='mask' && <CaptionMaskEditor key={c.id} caption={c} hasMask={Boolean(maskState.url)} busy={maskState.busy}
              onGenerate={onGenerateMask?()=>void generateSubjectMask():undefined}
              onChange={accent=>{
                const changedTarget=c.subjectAccent?.word!==accent?.word;
                updateCaption(c.id,{subjectAccent:accent?{...accent,manual:true}:undefined,
                  style:resolveCaptionStyle(editor.style,c).layer==='behind' || !accent?{...c.style,layer:'front'}:c.style});
                if(accent && changedTarget){
                  const word=accent.word===null?undefined:(c.words??estimateWordTimings(c))[accent.word];
                  jump(word?.start??c.start);
                }
              }}/>}
            {captionTool==='line' && <CaptionRowStyle key={c.id} caption={c} style={captionPresentation(editor.style,c,videoWidth,videoHeight).style}
              sizeBasis={['editorialRise','liquidGlass'].includes(resolveCaptionStyle(editor.style,c).appearance??'')?videoWidth:videoHeight}
              open savedPresets={personalPresets} customFonts={customFonts}
              hasCopiedStyle={Boolean(copiedLineStyle)} hasMask={Boolean(maskState.url)} maskBusy={maskState.busy}
              onGenerateMask={onGenerateMask?()=>void generateSubjectMask():undefined}
              onResetLine={()=>updateCaption(c.id,{style:undefined,builtInTemplate:undefined})}
              onApplyBuiltIn={(name,presetStyle)=>applyPreset(name,presetStyle,{caption:c,source:'built-in'})}
              onApplySaved={(name,presetStyle)=>applyPreset(name,presetStyle,{caption:c,source:'saved'})}
              onApplyMotion={templateId=>writeStyle({templateId},true,c.id,{name:null,overrides:'reset'},'selected')}
              onBrowseTemplates={()=>{setSelected(c.id);setStyleScope('selected');setPanel('templates');setCompactPane('inspector');jump(c.start);}}
              onCopyStyle={()=>copyLineStyle(c)}
              onPasteStyle={copiedLineStyle?()=>applyCopiedStyle(c.id,copiedLineStyle):undefined}
              onApplyNext={index<editor.captions.length-1?()=>applyLineStyleToNext(c):undefined}
              onApplyAll={editor.captions.length>1?()=>applyLineStyleToAll(c):undefined}
              onAttachBroll={(file,keyword)=>attachBroll(c,file,keyword)}
              onUpdateBroll={patch=>updateBroll(c,patch)}
              onRemoveBroll={()=>removeBroll(c)}
              onLine={patch=>writeStyle(patch,true,c.id,undefined,'selected')} onChange={patch=>updateCaption(c.id,patch)} onSeek={jump}/>}
            {captionTool==='timing' && <div className="row timing">
              <label>Start<TimingField label="Caption start time" value={c.start} min={editor.captions[index-1]?.end??0} max={c.end-.05}
                onChange={start=>updateCaption(c.id,{start})}/></label>
              <label>End<TimingField label="Caption end time" value={c.end} min={c.start+.05} max={editor.captions[index+1]?.start??duration}
                onChange={end=>updateCaption(c.id,{end})}/></label>
            </div>}

            {captionTool==='timing' && <WordTimingEditor caption={c} timecode={timecode} onSeek={jump} onChange={patch=>updateCaption(c.id,patch)}/>}
            {captionTool==='line' && <><CaptionPresentationControls key={c.id} caption={c} onChange={patch=>updateCaption(c.id,patch)}/>
              <button type="button" className="caption-inspector-delete" onClick={()=>{writeCaptions(editor.captions.filter(item=>item.id!==c.id));setPanel('style');}}><Trash2 size={14}/> Delete caption</button></>}
          </section>;})()}
          {panel==='style' && textTab==='effects' && onGenerateMask && <AccentCommand onApply={applyAccentCommand}/>}
          {(panel==='transitions' || (panel==='style' && textTab==='words')) && wordCue && selectedWord && (()=>{
            const cue=wordCue;
            if(!cue) return null;
            const tokens=tokenizeCaption(cue.text);
            const wordText=tokens[selectedWord.index];
            if(!wordText) return null;
            const wordStyle=(cue.words?.[selectedWord.index]?.style)??cue.untimedWordStyles?.find(m=>m.index===selectedWord.index&&m.text===wordText)?.style;
            const emphasis=captionEmphasisAt(cue,selectedWord.index,wordText);
            const cueStyle=resolveCaptionStyle(editor.style,cue);
            const isHeroStackCue=cueStyle.appearance==='heroStack';
            const isHeroWord=isHeroStackCue && isHeroStackWord(selectedWord.index,heroWordMap.get(cue.id),cueStyle.heroStack);
            return <WordPopover caption={cue} wordIndex={selectedWord.index} wordText={wordText}
              wordStyle={wordStyle} captionColor={cue.style?.color??style.color} emphasis={emphasis}
              isHeroWord={isHeroStackCue?isHeroWord:undefined}
              onToggleHeroWord={isHeroStackCue?()=>updateCaption(cue.id,{heroWord:isHeroWord?null:selectedWord.index}):undefined}
              scope={wordStyleScope} emphasizedCount={emphasizedWordCount}
              customFonts={customFonts} applyNotice={wordApplyNotice}
              onScopeChange={setWordStyleScope}
              onApplyToAllEmphasized={()=>applyWordStyleToAllEmphasized(cue.id,selectedWord.index)}
              onRenameWord={next=>renameWordAt(cue.id,selectedWord.index,next)}
              onEmphasis={level=>setWordEmphasisAt(cue.id,selectedWord.index,level)}
              onUpdateStyle={patch=>updateWordStyleAt(cue.id,selectedWord.index,patch,wordStyleScope)}
              onResetWord={()=>resetWordAt(cue.id,selectedWord.index,wordStyleScope)}
              onMask={onGenerateMask?()=>maskWord(cue,selectedWord.index):undefined}
              onSplit={()=>splitAtWord(cue,selectedWord.index)}
              onFind={()=>{setSearch(wordText);setSearchOpen(true);setCompactPane('captions');}}
              onDelete={()=>deleteWord(cue,selectedWord.index)}
              onMove={direction=>moveWordToAdjacent(cue,selectedWord.index,direction)}
              canMovePrevious={selectedWord.index===0 && editor.captions[0]?.id!==cue.id}
              canMoveNext={selectedWord.index===tokens.length-1 && editor.captions.at(-1)?.id!==cue.id}
              onTrack={()=>{setTimelineMode('word');setCompactPane('timeline');jump(inspectorWord?.start??cue.start);}}
              onClose={()=>setSelectedWord(undefined)}>
              {inspectorWord && <WordMotionInspector style={inspectorWord.style} anchor={resolveCaptionStyle(editor.style,wordCue)}
                onChange={patch=>updateWordStyleAt(wordCue.id,selectedWord.index,patch,wordStyleScope)}
                onPreview={()=>{jump(inspectorWord.start);void video.current?.play().catch(()=>{});}}/>}
            </WordPopover>;
          })()}
          {((panel==='transitions' && !inspectorWord) || (panel==='style' && textTab==='motion' && inspectorStyle.appearance!=='heroStack')) && (inspectorStyle.appearance==='heroStack'
            ? <HeroStackControls animationOnly style={inspectorStyle} settings={inspectorStyle.heroStack} onChange={writeStyle}/>
            : <TransitionInspector style={inspectorStyle} onChange={writeStyle}
            canPreview={Boolean(project.video && (picked || active || editor.captions.length))}
            onPreview={()=>{
              const caption=scopedCaption ?? active ?? picked ?? editor.captions[0];
              if(caption){jump(caption.start);void video.current?.play().catch(()=>{});}
            }}/>)}
            {panel==='audio' && <section className="audio-cleanup">
            <AudioLines size={24} aria-hidden="true"/>
            <h3>Clear audio</h3>
            <p className="hint">Local cleanup cuts low rumble, soft-gates quiet noise, and evens speech volume with 3:1 compression. It helps with steady noise; changing background sounds are not fully removed.</p>
            {onCleanAudio ? <>
              <button type="button" className="accent" disabled={busy || mediaProcessing || transcribing || aligning || !duration}
                onClick={()=>cleanedVideo?switchAudio(!useCleanAudio):void cleanAudio()}>
                <AudioLines size={16}/>{cleaning?'Cleaning audio…':useCleanAudio?'Use original audio':cleanedVideo?'Use cleaned audio':'Clean audio'}
              </button>
              {cleaning && <button type="button" onClick={()=>cleanController.current?.abort()}>Cancel cleanup</button>}
              {cleanedVideo && <p role="status" className="hint">{useCleanAudio?'Cleaned audio is active in preview and MP4 export.':'Original audio is active.'}</p>}
            </> : <p className="hint">Open the local preview editor to process audio.</p>}
          </section>}
          {panel==='filters' && (project.video
            ? <VideoFilters thumbnail={videoThumbnail}
                grade={clip.grade} onChange={grade=>changeVideo({grade})}/>
            : <p className="hint">Open a video to preview filters.</p>)}
          {panel==='effects' && (project.video && previewExporter
            ? <VideoEffectsPanel thumbnail={videoThumbnail} effects={clip.effects??[]} selected={selectedEffect}
                duration={duration} canAdd={duration>=.05 && (clip.effects?.length??0)<16}
                onAdd={addVideoEffect} onSelect={setEffectId}
                onChange={patch=>selectedEffect && editVideoEffect(selectedEffect.id,patch)}
                onRemove={()=>selectedEffect && editVideoEffect(selectedEffect.id)}/>
            : <p className="hint">Open a video in the browser export editor to add effects.</p>)}
          {panel==='edit' && <div className="stack">
            {project.video && <div className="row wrap-row">
              {onReturnToClipper
                ? <button type="button" onClick={()=>void onReturnToClipper()}><Scissors size={14}/> Trim in Clipper</button>
                : <Link className="button" href="/clipper" target="_blank" rel="noopener"><Scissors size={14}/> Open Clipper to trim</Link>}
            </div>}
            {clipperEditor && mediaSelection ? <MediaInspector item={mediaSelection} duration={duration}
              missing={mediaLibrary.loaded && !mediaLibrary.urls[mediaSelection.assetId]}
              onChange={patch=>changeClipperMedia(mediaSelection.id,patch)}
              onOpenInOut={()=>setInOutOpen(true)}
              onRemove={deleteSelectedMedia}
              onBack={()=>setSelectedMedia(undefined)}/> : project.video && <VideoInspector clip={clip} width={project.width||640} height={project.height||360} onChange={changeVideo}/>}
            {preview && previewExporter && <button disabled={busy} onClick={()=>changeAudio({omitAudio:!omitAudio})}>{omitAudio?'Restore audio':'Remove audio'}</button>}
          </div>}
          {panel==='templates' && <>
            {onApplyClipperTemplate && <div className="inspector-preset-actions">
              <button type="button" disabled={busy || Boolean(scopedCaption)} onClick={()=>void action(async()=>{
                await persist();
                const {style,builtInTemplate}=store.getState().editor;
                setClipperTemplateBatch(await onApplyClipperTemplate({style,builtInTemplate}));
              },false)}>Apply to all clips</button>
              {clipperTemplateBatch && <span role="status">{clipperTemplateBatch.count
                ? `Applied to ${clipperTemplateBatch.count} other clips.` : 'No other clips to update.'}</span>}
              {Boolean(clipperTemplateBatch?.count) && <button type="button" disabled={busy} onClick={()=>void action(async()=>{
                await clipperTemplateBatch?.undo();
                setClipperTemplateBatch(undefined);
              },false)}>Undo batch apply</button>}
            </div>}
            {(()=>{
              const filtering=Boolean(advancedOnly || templateEffect || templateSearch.trim());
              const renderPresetGrid=(items:PersonalPreset[])=>items.length ? <div className="live-template-grid" aria-label="Caption presets">
                {items.map(preset=>{
                  const selected=templateSource==='built-in'?activeBuiltIn===preset.name:activePersonalPreset?.name===preset.name;
                  return <TemplateCard key={preset.name} name={preset.name} selected={selected} style={selected?style:preset.style}
                    onSelect={()=>applyPreset(preset.name,preset.style)}/>;
                })}
              </div> : templateSource==='built-in'&&!advancedOnly&&visibleMotion.length ? null :
                <p className="hint" role="status">{templateSource==='saved'&&!templateQuery?'No saved presets yet.':'No matching templates.'}</p>;

              if(templateSource==='saved' || filtering){
                return <>
                  {renderPresetGrid(visiblePresets)}
                  {templateSource==='built-in'&&!advancedOnly&&visibleMotion.length>0&&<TemplateGallery style={style}
                    order={visibleMotion} active={style.templateId} onSelect={applyMotionPreset}/>}
                </>;
              }

              const hasCustomLayout=Boolean(galleryOrder.layout || galleryOrder.sectionOrder);
              if(!hasCustomLayout){
                return <>
                  {renderPresetGrid(visiblePresets)}
                  <TemplateGallery style={style} order={visibleMotion} active={style.templateId} onSelect={applyMotionPreset}/>
                </>;
              }

              return gallerySections.sectionOrder.map(sectionId=>{
                const entries=gallerySections[sectionId];
                if(!entries.length) return null;
                const isMotionSection=sectionId==='motion';
                return (
                  <section key={sectionId} className="live-template-gallery" aria-label={isMotionSection?'Motion templates':'Built-in presets'}>
                    <div className="row spaced">
                      <h3>{isMotionSection?'Motion templates':'Built-in presets'}</h3>
                      {isMotionSection && <button type="button" aria-pressed={!style.templateId} onClick={()=>applyMotionPreset(null)}>Original grouping</button>}
                    </div>
                    <div className="live-template-grid">
                      {entries.map(entry=>{
                        const isSelected=entry.kind==='preset'?activeBuiltIn===entry.id:style.templateId===entry.id;
                        const motionSpec=entry.kind==='motion'?getTemplate(entry.id):undefined;
                        const cardName=entry.kind==='preset'?entry.id:motionSpec?.name??entry.id;
                        const cardStyle=isSelected?style:entry.kind==='preset'?templates[entry.id]:{...defaultStyle,templateId:entry.id};
                        return <TemplateCard key={entry.key} name={cardName} selected={isSelected} style={cardStyle}
                          onSelect={()=>entry.kind==='preset'?applyPreset(entry.id,templates[entry.id]):applyMotionPreset(entry.id)}/>;
                      })}
                    </div>
                  </section>
                );
              });
            })()}
          </>}
          {panel==='jobs' && <>
            {!currentJobs.length && <p className="hint">Uploads, transcripts and exports appear here.</p>}
            {currentJobs.map(j=><article key={j.id} className="caption-item"><strong>{statusText[j.kind] || j.kind}</strong><p>{j.status}</p>
              {pending(j) && <><progress max={100} value={j.progress}/><button disabled={busy || j.status==='cancelling'} onClick={()=>void action(()=>api('/jobs/'+j.id+'/cancel','POST'))}>Cancel</button></>}
              {j.error && <p className="error">{j.error}</p>}
              {j.kind==='render' && j.status==='completed' && <button className="accent" disabled={busy} onClick={()=>void action(async()=>{
                await openAccountDownload('/jobs/'+j.id+'/download');
              },false)}>Download MP4</button>}
            </article>)}
          </>}
          </TextInspectorWorkspace>
        </div>
        </TextInspectorTabContext.Provider>
        </> : <section className="export-side-panel" aria-labelledby="export-heading">
          <header><h2 id="export-heading">Export video</h2><button type="button" aria-label="Close export" disabled={Boolean(exportProgress)} onClick={()=>{setExportOpen(false);setProblem('');setExportNotice('');setExportErrorDetails('');setCopiedErrorDetails(false);}}><X size={17}/></button></header>
          <div className="pane-body export-side-body">
            {!exportProgress && <>
            {localExported && <div className="export-complete" role="status"><Check size={22}/><strong>MP4 ready</strong><span>Your download started.</span>{exportNotice && <p className="export-quality-notice">{exportNotice}</p>}</div>}
            {!previewExporter ? (preview ? <Link href="/signup" className="button accent">Create an account</Link>
              : <p className="hint">Open a local video in Studio to export a captioned MP4.</p>) : <>
            {browserOnly && autoSourceParams ? <div className="export-presets-wrap">
              <div className="export-presets-head">
                <span className="export-presets-title">Quality preset</span>
                {previewBenchmark && !hasCachedPerf && <button type="button" className="export-speed-check" disabled={busy || perfState.checking}
                  onClick={()=>void runManualSpeedCheck()}>{perfState.checking?'Testing speed…':'Check speed'}</button>}
              </div>
              <div className="export-presets" role="group" aria-label="Export quality presets">
                {AUTO_QUALITY_PRESETS.map(preset=>{
                  const resolved=resolveAutoQualityPreset(preset,autoSourceParams);
                  const eta=formatApproxEta(estimatePresetSeconds(preset,cachedPresetFps[preset],{
                    ...autoSourceParams,duration,speed:exportSpeed,
                  }));
                  const fastClearlyFaster=isFastPresetClearlyFaster(cachedPresetFps);
                  const title=preset==='fast'?(hasCachedPerf && !fastClearlyFaster?'Smaller file':'Fast'):preset==='balanced'?'Balanced':'High';
                  const isRecommended=hasCachedPerf && recommendedPreset===preset;
                  return <button key={preset} type="button" className="export-preset-btn" aria-pressed={activeAutoPreset===preset}
                    disabled={busy} onClick={()=>selectAutoPreset(preset)}>
                    <span className="export-preset-name">{title}{isRecommended?<small> Auto</small>:null}</span>
                    <span className="export-preset-meta">{resolved.shortLabel}</span>
                    {eta && <span className="export-preset-eta">{eta}</span>}
                  </button>;
                })}
              </div>
              {(()=>{
                const eta=activeAutoPreset?formatApproxEta(estimatePresetSeconds(activeAutoPreset,cachedPresetFps[activeAutoPreset],{
                  ...autoSourceParams,duration,speed:exportSpeed,
                })):undefined;
                if(eta) return <p className="hint" role="status">Estimated export time: <strong>{eta}</strong> (approximate)</p>;
                return <p className="hint">First export runs a ~2–3s speed check to pick the best preset (or override below).</p>;
              })()}
            </div> : <p className="hint">For a faster export, choose Standard quality and a lower resolution or frame rate.</p>}
            <label>Resolution<EditorSelect disabled={busy} value={resolution} onChange={e=>{setUserOverrodeExport(true);setResolution(e.target.value as ExportOptions['resolution']);}}>
              {resolutions.map(value=><option key={value} value={value}>{value==='original'?(policy?`Match source (up to ${policy.maxShortEdge===2160?'4K':policy.maxShortEdge+'p'})`:'Original'):value==='4k'?'4K':value+'p'}</option>)}
            </EditorSelect></label>
            <label>Frame rate<EditorSelect disabled={busy} value={fps} onChange={e=>{setUserOverrodeExport(true);setFps(e.target.value as ExportOptions['fps']);}}>
              {frameRates.map(value=><option key={value} value={value}>{value==='source'?(policy?`Match source (up to ${policy.maxFps} fps)`:'Match source'):value+' fps'}</option>)}
            </EditorSelect></label>
            <label>Quality<EditorSelect disabled={busy} value={quality} onChange={e=>{setUserOverrodeExport(true);setQuality(e.target.value as ExportOptions['quality']);}}>
              {qualities.map(value=><option key={value} value={value}>{value[0].toUpperCase()+value.slice(1)}</option>)}
            </EditorSelect></label>
            {clipError&&<p role="status">{clipError}</p>}
            {preview && playbackRate!==1 && <label>
              <input type="checkbox" checked={exportAtPreviewSpeed} onChange={e=>setExportAtPreviewSpeed(e.target.checked)} disabled={busy}/>
              Export MP4 at {playbackRate}× playback speed
            </label>}
            {browserPlanBlocked && <p className="hint">Browser MP4 export requires Creator or Studio.</p>}
            {preflightWarning && !preflightError && <p className="hint" role="status">{preflightWarning}</p>}
            {preflightError && <p className="error" role="alert">{preflightError}</p>}
            <button className="accent" disabled={browserPlanBlocked || busy || mediaProcessing || Boolean(clipError) || Boolean(preflightError)}
              onClick={()=>void renderPreview()}>Download captioned MP4</button>
            </>}
            <div className="row wrap-row">{(['srt','vtt','ass','json'] as const).map(format=><button key={format} disabled={busy} onClick={()=>void action(()=>downloadSubtitles(format),false)}>{format.toUpperCase()}</button>)}</div>
            {problem && <EditorErrorNotice message={problem}/>}
            {problem && exportErrorDetails && <div className="export-error-actions">
              <button type="button" className="export-copy-details" onClick={()=>{
                const fallbackCopy=()=>{
                  const area=document.createElement('textarea');
                  area.value=exportErrorDetails;
                  area.setAttribute('readonly','');
                  area.style.position='fixed';
                  area.style.opacity='0';
                  document.body.append(area);
                  area.select();
                  try {document.execCommand('copy');} catch {}
                  area.remove();
                };
                const markCopied=()=>{
                  setCopiedErrorDetails(true);
                  window.setTimeout(()=>setCopiedErrorDetails(false),2400);
                };
                if(navigator.clipboard?.writeText){
                  void navigator.clipboard.writeText(exportErrorDetails).then(markCopied,()=>{fallbackCopy();markCopied();});
                } else {
                  fallbackCopy();
                  markCopied();
                }
              }}>{copiedErrorDetails?<Check size={14}/>:<Copy size={14}/>} {copiedErrorDetails?'Copied error details':'Copy error details'}</button>
            </div>}
            {problem && offerSimpleExport && <div className="stack">
              <p className="hint">Download this MP4 with basic caption styling. The export keeps your text and timing, and skips advanced caption effects, custom fonts, B-roll and subject masks.</p>
              <button type="button" disabled={busy||mediaProcessing} onClick={()=>void renderPreview(true)}>Download MP4 with basic captions</button>
            </div>}
            </>}
          </div>
        </section>}
      </aside>
    </div>
    <Dialog.Root open={Boolean(exportProgress)}>
      {exportProgress && <Dialog.Portal container={typeof document==='undefined'?undefined:document.fullscreenElement as HTMLElement|null}>
        <Dialog.Overlay className="overlay media-progress-overlay" />
        <Dialog.Content className="panel modal media-progress-modal" onEscapeKeyDown={event=>event.preventDefault()}
          onPointerDownOutside={event=>event.preventDefault()}>
          <Dialog.Title>Exporting video</Dialog.Title>
          <Dialog.Description className="media-progress-description">Rendering on this device.</Dialog.Description>
          <ExportProgressCard progress={exportProgress} cancelling={exportCancelling} onCancel={()=>{setExportCancelling(true);exportController.current?.abort();}} />
          {problem && <p className="error" role="alert">{problem}</p>}
        </Dialog.Content>
      </Dialog.Portal>}
    </Dialog.Root>
    <Dialog.Root open={!onRequestGeneration && captionSetupOpen} onOpenChange={open=>{if(!transcribing) setCaptionSetupOpen(open);}}>
      <Dialog.Portal container={typeof document==='undefined'?undefined:document.fullscreenElement as HTMLElement|null}>
        <Dialog.Overlay className={transcribing?'overlay media-progress-overlay':'overlay'} />
        <Dialog.Content id="caption-generation-options" className={transcribing?'panel modal caption-generation-modal media-progress-modal':'panel modal caption-generation-modal'} aria-describedby="caption-generation-description"
          onEscapeKeyDown={event=>{if(transcribing) event.preventDefault();}}
          onPointerDownOutside={event=>{if(transcribing) event.preventDefault();}}>
          <header className="caption-generation-heading">
            <div><Dialog.Title>{transcribing?'Generating subtitles':'Generate subtitles'}</Dialog.Title>
              <Dialog.Description id="caption-generation-description">{transcribing?'Turning speech into timed captions.':'Choose the spoken language and how you want subtitles written.'}</Dialog.Description></div>
            {!transcribing && <Dialog.Close asChild><button type="button" aria-label="Close generation settings"><X size={17}/></button></Dialog.Close>}
          </header>
          {transcribing?<GenerationProgressCard onCancel={()=>transcriptionController.current?.abort()}/>:<div className="caption-generation-fields">
            <CaptionLanguagePicker label="Spoken language" value={spoken} onChange={setSpoken} primary={[
              {code:'auto',label:'Auto detect'}, {code:'Hindi',label:'Hindi'}, {code:'English',label:'English'},
              {code:'mixed Hindi-English',label:'Hinglish (Hindi + English)'},
            ]}/>
            <CaptionLanguagePicker label="Subtitle output" value={generationOutput} primary={[
              {code:'same',label:'Same as spoken'}, {code:'hinglish',label:'Hinglish (English letters)'},
              {code:'hindi-devanagari',label:'Hindi (देवनागरी)'}, {code:'roman-hindi',label:'Hindi (English letters)'},
              {code:'english',label:'English'},
            ]} onChange={value=>{
              if(value==='same'){setTarget('');setScript('original');}
              else if(value==='hindi-devanagari'){setTarget('Hindi');setScript('Devanagari');}
              else if(value==='roman-hindi'){setTarget('Hindi');setScript('Roman Hindi');}
              else if(value==='hinglish'){setSpoken('mixed Hindi-English');setTarget('Hindi');setScript('Roman Hindi');}
              else if(value==='english'){setTarget('English');setScript('original');}
              else {setTarget(value);setScript('original');}
            }}/>
            <p className="hint">Auto detect identifies speech language. English-letter Hindi keeps Hindi words in Roman script; Hinglish keeps spoken English words unchanged.</p>
            {subtitleExample && <p className="caption-language-example" aria-live="polite"><span>Output example</span><strong>{subtitleExample}</strong></p>}
            {previewTranscriber && !browserBeta && <GenerationUsage usage={usage}/>}
            {clipError && <p role="status">{clipError}</p>}
            {problem && <p className="error" role="alert">{problem}</p>}
            <div className="row caption-generation-actions">
              <Dialog.Close asChild><button type="button">Cancel</button></Dialog.Close>
              <button type="button" className="accent" data-editor-ai disabled={busy || mediaProcessing || transcribing || !duration || Boolean(clipError) || (!preview && !project.audio) || activeJobs.some(job=>job.kind==='transcription') ||
                Boolean(previewTranscriber && usage && (!usage.configured || usage.remaining===0 || usage.retryAfterSeconds>0))}
                onClick={()=>{
                  const generate=()=>void action(generateSubtitles,!preview);
                  if(editor.captions.length){setCaptionSetupOpen(false);showEditorDialog({title:'Regenerate subtitles',description:'If generation succeeds, the new transcript will replace your current captions.',submit:'Regenerate',confirm:generate});}
                  else generate();
                }}><WandSparkles size={16}/>{editor.captions.length?'Regenerate subtitles':'Generate subtitles'}</button>
            </div>
          </div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <Dialog.Root open={editorDialog!==null} onOpenChange={open=>{if(!open) setEditorDialog(null);}}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay"/>
        <Dialog.Content className={editorDialog?.discard?'panel modal replace-video-modal':'panel modal'} onCloseAutoFocus={event=>{
          event.preventDefault();
          dialogFocus.current?.focus();
        }}>
          {editorDialog && <>
            <Dialog.Title>
              {editorDialog.discard && <span className="replace-video-mark" aria-hidden="true"><Film size={20}/></span>}
              {editorDialog.title}
            </Dialog.Title>
            <Dialog.Description>{editorDialog.description}</Dialog.Description>
            <form className="stack" onSubmit={event=>{
              event.preventDefault();
              if('name' in editorDialog){
                const name=editorDialog.name.trim();
                if(!name || name.length>80) return;
                editorDialog.confirm(name);
              }else editorDialog.confirm();
              setEditorDialog(null);
            }}>
              {'name' in editorDialog && <label>Preset name<input required maxLength={80} value={editorDialog.name}
                onChange={event=>setEditorDialog({...editorDialog,name:event.target.value})}/></label>}
              {editorDialog.discard ? <div className="replace-video-actions">
                {editorDialog.keepSubtitles && <button type="button" className="accent" onClick={()=>{editorDialog.keepSubtitles?.();setEditorDialog(null);}}>
                  <RefreshCw size={17} aria-hidden="true"/>Replace and keep subtitles
                </button>}
                <button type="submit" className={editorDialog.keepSubtitles?undefined:'accent'}>
                  <Save size={17} aria-hidden="true"/>{editorDialog.submit}
                </button>
                <div className="replace-video-footer">
                  <Dialog.Close asChild><button type="button">Cancel</button></Dialog.Close>
                  <button type="button" className="replace-video-discard" onClick={()=>{editorDialog.discard?.();setEditorDialog(null);}}>
                    <Trash2 size={16} aria-hidden="true"/>Discard project
                  </button>
                </div>
              </div> : <div className="row">
                <Dialog.Close asChild><button type="button">Cancel</button></Dialog.Close>
                <button type="submit" className="accent" disabled={'name' in editorDialog && !editorDialog.name.trim()}>{editorDialog.submit}</button>
              </div>}
            </form>
          </>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    {clipperEditor && mediaSelection && <MediaInOutDialog open={inOutOpen} item={mediaSelection} url={mediaLibrary.urls[mediaSelection.assetId]} duration={duration}
      onClose={()=>setInOutOpen(false)} onSave={patch=>changeClipperMedia(mediaSelection.id,patch)}/>}
  </StudioRoot>;
}

