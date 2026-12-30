/// <reference lib="webworker" />
import { ALL_FORMATS, AudioSample, AudioSampleSink, AudioSampleSource, BlobSource, BufferTarget, CanvasSink, Conversion, EncodedAudioPacketSource, EncodedPacketSink, EncodedVideoPacketSource, Input, Mp4OutputFormat, NullTarget, OggOutputFormat, Output, Quality, StreamTarget, VideoSample, VideoSampleSink, VideoSampleSource, WAVE, WavOutputFormat, type StreamTargetChunk } from 'mediabunny';

async function mixTrack(input:Input,pcm:Float32Array[],sampleRate:number,offset:number,start:number,length:number,gain:number,required=false,fadeIn=0,fadeOut=0,onProgress?:()=>void){
  const track=await input.getPrimaryAudioTrack();
  if(!track || !(await track.canDecode())){
    if(required) throw new Error('An added audio track could not be decoded.');
    return;
  }
  const stop=offset+length;
  const iter=new AudioSampleSink(track).samples(offset,stop);
  try {
    for await(const sample of iter){
      try{
        const begin=Math.max(0,Math.ceil((start+Math.max(offset,sample.timestamp)-offset)*sampleRate));
        const end=Math.min(pcm[0].length,Math.ceil((start+Math.min(stop,sample.timestamp+sample.numberOfFrames/sample.sampleRate)-offset)*sampleRate));
        for(let channel=0;channel<pcm.length;channel++){
          const source=new Float32Array(sample.numberOfFrames);
          sample.copyTo(source,{planeIndex:Math.min(channel,sample.numberOfChannels-1),format:'f32-planar'});
          for(let index=begin;index<end;index++){
            const position=(index/sampleRate-start+offset-sample.timestamp)*sample.sampleRate;
            const left=Math.max(0,Math.min(source.length-1,Math.floor(position)));
            const mix=Math.max(0,Math.min(1,position-left));
            let sampleGain=gain;
            if(fadeIn>0 || fadeOut>0){
              const tRel=index/sampleRate-start;
              let fade=1;
              if(fadeIn>0) fade=Math.min(fade,Math.max(0,tRel/fadeIn));
              if(fadeOut>0) fade=Math.min(fade,Math.max(0,(length-tRel)/fadeOut));
              sampleGain*=fade;
            }
            pcm[channel][index]+=(source[left]*(1-mix)+source[Math.min(left+1,source.length-1)]*mix)*sampleGain;
          }
        }
        onProgress?.();
      }finally{sample.close();}
    }
  } finally {
    await iter.return?.(undefined).catch(()=>{});
  }
}

async function encodeMixedTrack(output:AudioSampleSource,pcm:Float32Array[],sampleRate:number,onProgress?:()=>void){
  for(let start=0;start<pcm[0].length;start+=1024){
    const count=Math.min(1024,pcm[0].length-start);
    const packed=packPlanarF32(pcm,start,count);
    for(let index=0;index<packed.length;index++) packed[index]=Math.max(-1,Math.min(1,packed[index]));
    const sample=new AudioSample({data:packed,format:'f32-planar',sampleRate,numberOfChannels:pcm.length,numberOfFrames:count,timestamp:start/sampleRate});
    try{await output.add(sample);onProgress?.();}finally{sample.close();}
  }
}
import { captionFontFaces, captionFontWeight, estimateWordTimings, fontFaces, type BrollOverlay, type Caption } from '../../../../shared/editor';
import { mediaLayerGeometry, mediaOpacityAt } from '../../../../shared/media-layer';
import { applyGain, cleanSpeechPcm, concatChannels, packPlanarF32, timeStretchPcm } from './audio-dsp';
import { clipMask, hasVideoTransform, videoFilter } from '../../../../shared/video-clip';
import { videoEffectFilter, videoEffectPose } from '../../../../shared/video-effects';
import { inkColor, inkPolygon, inkProgress, inkSize } from '../../../../shared/caption-ink';
import { exportPolicies, renderFrameRate } from '../../../../shared/export-policy';
import {
  captionBoxMetrics,
  captionEffectLayers,
  captionPlayback,
  captionPlaybackWords,
  captionPresentation,
  captionRenderBlocks,
  captionRunFont,
  captionShadow,
  captionWordMotion,
  captionWordRevealOpacity,
  editorialWordMotion,
  emphasizedText,
  glassOpacity,
  glassWordPaint,
  aspectDimensions,
  outputDimensions,
  positionedCaptionLayers,
  resolveCaptionStyle,
  risingGradientSlots,
  subjectAccentCue,
  templateDisplayCues,
  templateWordEffect,
  wordPose,
  wordPresentation,
  wordTypography,
} from '../../../../shared/subtitles';
import {
  computeHeroStackLayout,
  createHeroStackMeasurer,
  drawHeroStackCue,
  HeroStackSpriteCache,
  isHeroStackCueSettled,
  resolveHeroStackSettings,
  resolveHeroWordMap,
  type HeroStackLayout,
} from '../../../../shared/hero-stack';
import { speechSampleRate, speechWav, maxBrowserMediaSeconds } from '../../../../shared/browser-speech';
import type { BrowserExportRequest, BrowserExportResult } from './client';
import { clipperCrop } from '../../../../shared/clipper-framing';
import {
  buildAvcCodecCandidates,
  checkExportStorageSpace,
  ensureAacAudioEncoderSupport,
  estimatedExportBytes,
  probeVideoDecoderSupport,
  probeVideoEncoderSupport,
} from './preflight';
import type { ExportErrorCode, ExportFailureStage } from './fallback-ladder';
import {
  detectBrowserVersion,
  resolveAutoQualityPreset,
  type AutoQualityPreset,
  type BrowserBenchmarkPresetResult,
  type BrowserBenchmarkResult,
  type ExportRenderStats,
} from './auto-quality';

const worker=self as DedicatedWorkerGlobalScope;
const send=(result:BrowserExportResult)=>worker.postMessage(result);
// Use bitrate-based VBR so WebCodecs picks hardware NVENC/QSV/VideoToolbox encoders instead of falling back to CPU quantizer mode.
const exportQuality={
  standard:new Quality({quality:'medium',preferBitrate:true,bitrateMode:'variable'}),
  high:new Quality({quality:'high',preferBitrate:true,bitrateMode:'variable'}),
  maximum:new Quality({quality:'very-high',preferBitrate:true,bitrateMode:'variable'}),
};

type OverlayCanvas=NonNullable<Awaited<ReturnType<CanvasSink['getCanvas']>>>;
type OverlayDecoder={input:Input;sink:CanvasSink;lastTime:number;frames?:ReturnType<CanvasSink['canvases']>;
  current?:OverlayCanvas;next?:OverlayCanvas;done?:boolean};

async function overlayFrame(entry:OverlayDecoder,time:number){
  if(!entry.frames || time<entry.lastTime){
    await entry.frames?.return(undefined);
    entry.current=await entry.sink.getCanvas(time)??undefined;
    entry.frames=entry.sink.canvases(time+0.000001);
    entry.next=undefined;
    entry.done=false;
  }
  while(!entry.done){
    if(!entry.next){
      const next=await entry.frames.next();
      if(next.done){entry.done=true;break;}
      entry.next=next.value;
    }
    if(entry.next.timestamp>time) break;
    entry.current=entry.next;
    entry.next=undefined;
  }
  entry.lastTime=time;
  return entry.current?.canvas;
}
const EMOJI_FALLBACK='"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const NO_ITALIC_FAMILIES=new Set(['Noto Sans Devanagari','Anton','Archivo Black','Bangers','Bebas Neue','Space Mono']);

async function extractSpeech(input:Input,duration:number){
  const pcm=new Int16Array(Math.ceil(duration*speechSampleRate));
  let copied=false;
  const output=new Output({format:new WavOutputFormat(),target:new NullTarget()});
  const conversion=await Conversion.init({input,output,tracks:'primary',trim:{start:0,end:duration},video:{discard:true},
    audio:{codec:'pcm-s16',numberOfChannels:1,sampleRate:speechSampleRate,process(sample){
      const start=Math.round(sample.timestamp*speechSampleRate);
      const from=Math.max(0,-start), to=Math.min(sample.numberOfFrames,pcm.length-start);
      if(to>from){
        const samples=new Int16Array(to-from);
        sample.copyTo(samples,{planeIndex:0,format:'s16',frameOffset:from,frameCount:to-from});
        pcm.set(samples,Math.max(0,start));
        copied=true;
      }
      return sample;
    }},showWarnings:false});
  if(!conversion.isValid || conversion.discardedTracks.some(track=>track.reason!=='discarded_by_user')){
    throw new Error('This browser cannot decode the selected speech audio.');
  }
  await conversion.execute();
  if(!copied) throw new Error('The selected file contains no readable audio.');
  return new Blob([speechWav(pcm)],{type:'audio/wav'});
}

function closestWeight(family:string,desired:number):keyof typeof fontFaces {
  const available=captionFontFaces(family);
  if(available.includes(desired as keyof typeof fontFaces)) return desired as keyof typeof fontFaces;
  let best=available[0]??400;
  for(const candidate of available){
    if(Math.abs(candidate-desired)<Math.abs(best-desired)) best=candidate;
  }
  return best;
}

function drawCoverImage(ctx:OffscreenCanvasRenderingContext2D,image:CanvasImageSource & {width:number;height:number},dx:number,dy:number,dw:number,dh:number){
  const srcRatio=image.width/Math.max(1,image.height);
  const dstRatio=dw/Math.max(1,dh);
  let sx=0,sy=0,sw=image.width,sh=image.height;
  if(srcRatio>dstRatio){
    sw=image.height*dstRatio;
    sx=(image.width-sw)/2;
  } else {
    sh=image.width/dstRatio;
    sy=(image.height-sh)/2;
  }
  ctx.drawImage(image,sx,sy,sw,sh,dx,dy,dw,dh);
}

function roundedPath(ctx:OffscreenCanvasRenderingContext2D,x:number,y:number,w:number,h:number,radius:number){
  const r=Math.max(0,Math.min(radius,w/2,h/2));
  ctx.beginPath();
  ctx.roundRect(x,y,w,h,r);
}

type RenderDiagnostics={
  stage:ExportFailureStage;
  codec?:string;
  mediaInfo?:{sourceWidth:number;sourceHeight:number;sourceFps?:number;sourceCodec?:string};
};

class WorkerStageError extends Error {
  readonly code:ExportErrorCode;
  readonly stage:ExportFailureStage;
  readonly codec?:string;
  readonly causeName?:string;
  constructor(message:string,code:ExportErrorCode,stage:ExportFailureStage,codec?:string,causeName?:string){
    super(message);
    this.name=causeName || 'WorkerStageError';
    this.code=code;
    this.stage=stage;
    this.codec=codec;
    this.causeName=causeName;
  }
}

async function render(request:BrowserExportRequest,signal:AbortSignal,diag:RenderDiagnostics){
  using input=new Input({source:new BlobSource(request.file),formats:ALL_FORMATS});
  const [picture,audio]=await Promise.all([input.getPrimaryVideoTrack(),input.getPrimaryAudioTrack()]);
  const duration=await input.computeDuration([picture,audio].filter(track=>track!==null));
  if(!Number.isFinite(duration) || duration<=0){
    throw new WorkerStageError('Could not read the selected media duration.','unreadable-source','open');
  }
  if(request.kind==='analyze'){
    const binSeconds=Math.max(0.2,Math.min(2,request.binSeconds??0.5));
    const binCount=Math.max(1,Math.ceil(duration/binSeconds));
    const sumSq=new Float64Array(binCount);
    const counts=new Uint32Array(binCount);
    if(audio && (await audio.canDecode())){
      const aSink=new AudioSampleSink(audio);
      const aIter=aSink.samples(0,duration);
      try {
        for await (const aSample of aIter){
          try {
            const frames=aSample.numberOfFrames;
            const sr=aSample.sampleRate || 48000;
            const t0=Math.max(0,aSample.timestamp);
            const ch0=new Float32Array(frames);
            aSample.copyTo(ch0,{planeIndex:0,format:'f32-planar'});
            // Stride by 8 samples for ultra-fast envelope scanning with negligible accuracy loss.
            for(let f=0;f<frames;f+=8){
              const idx=Math.min(binCount-1,Math.floor((t0+f/sr)/binSeconds));
              const v=ch0[f];
              sumSq[idx]+=v*v;
              counts[idx]+=1;
            }
          } finally {
            aSample.close();
          }
        }
      } finally {
        await aIter.return?.(undefined).catch(()=>{});
      }
    }
    const bins=Array.from({length:binCount},(_,i)=>counts[i]>0?Number(Math.sqrt(sumSq[i]/counts[i]).toFixed(5)):0);
    return {video:new Blob([JSON.stringify({binSeconds,duration,bins})],{type:'application/json'})};
  }
  if(request.kind==='trim'){
    if(!picture || !(await picture.canDecode()) || typeof VideoEncoder==='undefined'){
      throw new Error('This browser cannot trim or encode the selected video with WebCodecs.');
    }
    const trimStart=Math.max(0,Math.min(request.start,duration));
    const trimEnd=Math.max(trimStart,Math.min(request.end,duration));
    const clipLen=trimEnd-trimStart;
    if(clipLen<0.25) throw new Error('Choose a clip at least 0.25 seconds long.');
    if(clipLen>maxBrowserMediaSeconds+.001) throw new Error('Trimmed clips must be 15 minutes or shorter.');
    const target=new BufferTarget();
    const output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target});
    const hasAudio=Boolean(audio && (await audio.canDecode()));
    const requestedFraming=request.framing;
    const [sourceWidth,sourceHeight]=await Promise.all([picture.getDisplayWidth(),picture.getDisplayHeight()]);
    const framing=requestedFraming && (requestedFraming.points.length || Math.abs(sourceWidth/sourceHeight-requestedFraming.ratio)>.0001)
      ? requestedFraming : undefined;
    const firstCrop=framing?clipperCrop(sourceWidth,sourceHeight,framing,trimStart):undefined;
    const frame=firstCrop?new OffscreenCanvas(
      Math.max(2,Math.round(firstCrop.width/2)*2),
      Math.max(2,Math.round(firstCrop.height/2)*2),
    ):undefined;
    const frameContext=frame?.getContext('2d');
    const trimWidth=frame?.width??sourceWidth;
    const trimHeight=frame?.height??sourceHeight;
    const [trimDec,trimEnc,audioCodec]=await Promise.all([
      probeVideoDecoderSupport(await picture.getDecoderConfig()),
      probeVideoEncoderSupport({width:trimWidth,height:trimHeight,fps:30,quality:'high'}),
      audio?audio.getCodec():Promise.resolve(null),
    ]);
    if(!trimDec.supported) throw new Error(trimDec.message);
    if(!trimEnc.supported) throw new Error(trimEnc.message);
    if(hasAudio && audioCodec!=='aac'){
      const aacCheck=await ensureAacAudioEncoderSupport({
        sampleRate:audio?.sampleRate || 48000,
        numberOfChannels:audio?.numberOfChannels || 2,
      });
      if(!aacCheck.supported) throw new Error(aacCheck.message);
    }
    const trimmed=await Conversion.init({
      input,
      output,
      tracks:'primary',
      trim:{start:trimStart,end:trimEnd},
      video:{
        codec:'avc',
        quality:exportQuality.high,
        keyFrameInterval:2,
        hardwareAcceleration:trimEnc.hardwareAcceleration,
        allowTransformationMetadata:false,
        ...(framing && frame && frameContext ? {
          processedWidth:frame.width,
          processedHeight:frame.height,
          process:(sample:VideoSample)=>{
            const crop=clipperCrop(sample.displayWidth,sample.displayHeight,framing,trimStart+sample.timestamp);
            frameContext.clearRect(0,0,frame.width,frame.height);
            sample.draw(frameContext,crop.x,crop.y,crop.width,crop.height,0,0,frame.width,frame.height);
            return frame;
          },
        } : {}),
      },
      audio:hasAudio?(audioCodec==='aac'?{codec:'aac'}:{codec:'aac',quality:new Quality('high')}):{discard:true},
      showWarnings:false,
    });
    if(!trimmed.isValid || trimmed.discardedTracks.some(track=>track.reason!=='discarded_by_user')){
      throw new Error('This browser could not trim the selected clip.');
    }
    let previous=-1;
    trimmed.onProgress=progress=>{
      const percent=Math.floor(progress*100);
      if(percent===previous) return;
      previous=percent;
      send({progress:{stage:percent>=100?'finalizing':'rendering',percent:Math.min(99,percent)}});
    };
    send({progress:{stage:'rendering',percent:0}});
    const cancelTrim=()=>{void trimmed.cancel().catch(()=>{});};
    signal.throwIfAborted();
    signal.addEventListener('abort',cancelTrim,{once:true});
    try {await trimmed.execute();}
    finally {signal.removeEventListener('abort',cancelTrim);}
    if(!target.buffer) throw new Error('The browser produced no trimmed MP4 data.');
    return {video:new Blob([target.buffer],{type:'video/mp4'})};
  }
  if(duration>maxBrowserMediaSeconds+.001){
    throw new WorkerStageError('Choose media up to 15 minutes long.','plan-limit','open');
  }
  if(request.kind==='speech' || request.kind==='transcription'){
    if(!audio || !(await audio.canDecode())) throw new Error('This browser cannot read an audio track from this file.');
    const wav=request.kind==='transcription' && request.file.type==='audio/wav'?request.file:await extractSpeech(input,duration);
    if(request.kind==='speech') return {video:wav};
    using speech=new Input({source:new BlobSource(wav),formats:[WAVE]});
    const target=new BufferTarget();
    const output=new Output({format:new OggOutputFormat(),target});
    const encode=await Conversion.init({input:speech,output,audio:{codec:'opus',sampleRate:48000,quality:new Quality({bitrate:32000})},showWarnings:false});
    if(!encode.isValid || encode.discardedTracks.length) throw new Error('This browser cannot compress speech into Opus audio.');
    await encode.execute();
    if(!target.buffer) throw new Error('The browser produced no compressed speech audio.');
    return {video:new Blob([target.buffer],{type:'audio/ogg'})};
  }
  if(typeof VideoEncoder==='undefined' || typeof OffscreenCanvas==='undefined'){
    throw new WorkerStageError('This browser is missing required WebCodecs or OffscreenCanvas features. Please use the latest Chrome or Edge.','missing-features','preflight');
  }
  if(!picture){
    throw new WorkerStageError('This file does not contain a readable video track.','unreadable-source','open');
  }
  if(request.kind!=='export' && !(await picture.canDecode())){
    throw new WorkerStageError('This browser cannot decode the selected video with WebCodecs.','unreadable-source','open');
  }
  const [sourceWidth,sourceHeight]=await Promise.all([picture.getDisplayWidth(),picture.getDisplayHeight()]);
  if(request.kind==='proxy'){
    const scale=Math.min(1,640/Math.max(sourceWidth,sourceHeight));
    const [width,height]=[sourceWidth,sourceHeight].map(value=>Math.max(2,Math.round(value*scale/2)*2));
    const target=new BufferTarget();
    const output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target});
    const proxy=await Conversion.init({input,output,tracks:'primary',trim:{start:0},
      video:{codec:'avc',width,height,fit:'fill',quality:new Quality({quality:'low',preferBitrate:true,bitrateMode:'variable'}),frameRate:duration>60?24:30,
        keyFrameInterval:2,allowTransformationMetadata:false},
      audio:{codec:'aac'},showWarnings:false});
    if(!proxy.isValid || proxy.discardedTracks.length) throw new Error('A lower-resolution preview is unavailable for this clip.');
    await proxy.execute();
    return {video:new Blob([target.buffer!],{type:'video/mp4'})};
  }
  if(request.kind==='benchmark'){
    // Step 2: 2-3s real-pipeline benchmark (decode user video + caption canvas + encode) into NullTarget.
    const benchStart=performance.now();
    const [sourceCodecRaw,stats,decCheck]=await Promise.all([
      picture.getCodec(),
      picture.computePacketStats(120).catch(()=>undefined),
      probeVideoDecoderSupport(await picture.getDecoderConfig()),
    ]);
    if(!decCheck.supported) throw new Error(decCheck.message);
    const sourceCodec=(sourceCodecRaw || 'unknown').toLowerCase();
    const sourceFps=stats?.averagePacketRate && Number.isFinite(stats.averagePacketRate)?stats.averagePacketRate:30;
    const [frameW,frameH]=aspectDimensions(sourceWidth,sourceHeight,request.editor.aspectRatio);
    const sampleText=(request.editor.captions.find(c=>c.text.trim())?.text.trim() || 'Captionroom export speed test').slice(0,48);
    const sampleStyle=request.editor.style;
    const presets:Partial<Record<AutoQualityPreset,BrowserBenchmarkPresetResult>>={};
    const measuredBySig=new Map<string,{fps:number;frames:number;elapsedMs:number}>();
    const sampleWindow=Math.min(duration,4);

    // Measure balanced first, then fast, then high so if time is tight Balanced is always available.
    for(const preset of ['balanced','fast','high'] as const){
      signal.throwIfAborted();
      const resolved=resolveAutoQualityPreset(preset,{
        sourceWidth:frameW,
        sourceHeight:frameH,
        sourceFps,
        tier:request.tier,
      });
      const sig=`${resolved.width}x${resolved.height}@${Math.round(resolved.outputFps)}:${resolved.options.quality}`;
      const existing=measuredBySig.get(sig);
      if(existing){
        presets[preset]={
          preset,
          fps:existing.fps,
          width:resolved.width,
          height:resolved.height,
          outputFps:resolved.outputFps,
          frames:existing.frames,
          elapsedMs:existing.elapsedMs,
        };
        continue;
      }
      const encCheck=await probeVideoEncoderSupport({
        width:resolved.width,
        height:resolved.height,
        fps:resolved.outputFps,
        quality:resolved.options.quality,
      });
      if(!encCheck.supported) continue;

      const benchCanvas=new OffscreenCanvas(resolved.width,resolved.height);
      const benchCtx=benchCanvas.getContext('2d',{alpha:false});
      if(!benchCtx) continue;
      const drawW=resolved.width*sourceWidth/frameW;
      const drawH=resolved.height*sourceHeight/frameH;
      const drawX=(resolved.width-drawW)/2;
      const drawY=(resolved.height-drawH)/2;
      const fontSize=Math.max(16,Math.round(resolved.height*(sampleStyle.size||5.5)/100));
      const strokeW=Math.max(0,(sampleStyle.outline||0)*resolved.height/720);
      const capX=resolved.width*(sampleStyle.x??.5);
      const capY=resolved.height*(sampleStyle.y??.82);

      const benchOutput=new Output({format:new Mp4OutputFormat({fastStart:false}),target:new NullTarget()});
      const benchVideo=new VideoSampleSource({
        codec:'avc',
        quality:exportQuality[resolved.options.quality],
        keyFrameInterval:2,
        latencyMode:'quality',
        hardwareAcceleration:encCheck.hardwareAcceleration,
        ...(encCheck.fullCodecString?{fullCodecString:encCheck.fullCodecString}:{}),
        ...(encCheck.omitEncoderFramerate?{onEncoderConfig(config){delete config.framerate;}}:{}),
      });
      benchOutput.addVideoTrack(benchVideo,{frameRate:resolved.outputFps});
      await benchOutput.start();

      const sink=new VideoSampleSink(picture,{hardwareAcceleration:decCheck.hardwareAcceleration});
      const iter=sink.samples(0,sampleWindow);
      let frames=0;
      let t0=0;
      const maxWallMs=550;
      const maxFrames=36;
      const minFrames=6;
      const step=1/Math.max(1,resolved.outputFps);
      try {
        for await(const sample of iter){
          try {
            signal.throwIfAborted();
            if(t0===0) t0=performance.now();
            if(drawX>0 || drawY>0){
              benchCtx.fillStyle='#000';
              benchCtx.fillRect(0,0,resolved.width,resolved.height);
            }
            sample.draw(benchCtx,drawX,drawY,drawW,drawH);
            benchCtx.save();
            benchCtx.font=`${sampleStyle.bold?700:500} ${fontSize}px sans-serif`;
            benchCtx.textAlign='center';
            benchCtx.textBaseline='middle';
            if(sampleStyle.backgroundOpacity>0){
              const tw=benchCtx.measureText(sampleText).width;
              benchCtx.fillStyle=sampleStyle.background;
              benchCtx.globalAlpha=sampleStyle.backgroundOpacity;
              benchCtx.fillRect(capX-tw/2-fontSize*.25,capY-fontSize*.65,tw+fontSize*.5,fontSize*1.3);
              benchCtx.globalAlpha=1;
            }
            if(strokeW>0){
              benchCtx.strokeStyle=sampleStyle.outlineColor||'#000';
              benchCtx.lineWidth=strokeW*2;
              benchCtx.lineJoin='round';
              benchCtx.strokeText(sampleText,capX,capY);
            }
            benchCtx.fillStyle=sampleStyle.color||'#fff';
            benchCtx.fillText(sampleText,capX,capY);
            benchCtx.restore();

            const outSample=new VideoSample(benchCanvas,{timestamp:frames*step,duration:step});
            try {await benchVideo.add(outSample);}
            finally {outSample.close();}
            frames++;
            if(frames>=maxFrames || (frames>=minFrames && performance.now()-t0>=maxWallMs)) break;
          } finally {
            sample.close();
          }
        }
        benchVideo.close();
        await benchOutput.finalize();
      } catch(err){
        await benchOutput.cancel().catch(()=>{});
        throw err;
      } finally {
        await iter.return?.(undefined).catch(()=>{});
      }
      const elapsedMs=Math.max(1,t0>0?performance.now()-t0:1);
      if(frames>=2){
        const fps=frames/(elapsedMs/1000);
        measuredBySig.set(sig,{fps,frames,elapsedMs});
        presets[preset]={
          preset,
          fps,
          width:resolved.width,
          height:resolved.height,
          outputFps:resolved.outputFps,
          frames,
          elapsedMs,
        };
      }
    }
    const payload:BrowserBenchmarkResult={
      sourceCodec,
      sourceWidth,
      sourceHeight,
      sourceFps,
      browserVersion:detectBrowserVersion(),
      presets,
      totalMs:Math.round(performance.now()-benchStart),
    };
    return {video:new Blob([JSON.stringify(payload)],{type:'application/json'})};
  }
  if(request.kind!=='export') throw new Error('Unknown browser media operation.');
  const {settings,editor,maxSeconds,tier,destination,customFonts=[],subjectMask,brollAssets=[],clipperAssets=[],replacementAudio,forcedHardwareAcceleration,disableVideoPassthrough}=request;
  const media=editor.clipperMedia??[];
  const visualLayers=media
    .flatMap(item=>item.kind==='audio'?[]:[{...item,kind:item.kind,mode:item.mode??'cutaway' as const}])
    .sort((a,b)=>(a.lane??0)-(b.lane??0));
  const audioLayers=media.filter(item=>(item.kind==='audio' || (item.kind==='video' && item.muted===false)) && item.start<duration && (item.volume??.6)>0);
  const clipperAssetMap=new Map(clipperAssets.map(asset=>[asset.id,asset.blob]));
  if(duration>maxSeconds+.001) throw new WorkerStageError('The source exceeds your plan’s clip length.','plan-limit','open');
  const speed=Math.max(.5,Math.min(2,settings.speed??1));
  const clip=editor.video;
  const effects=clip?.effects;
  const hasEffects=Boolean(effects?.length);
  const transformed=Boolean(clip && (hasVideoTransform(clip) || hasEffects));
  const policy=exportPolicies[tier];
  const [frameWidth,frameHeight]=aspectDimensions(sourceWidth,sourceHeight,editor.aspectRatio);
  const [width,height]=outputDimensions(frameWidth,frameHeight,settings.resolution,policy.maxShortEdge);
  const drawWidth=width*sourceWidth/frameWidth;
  const drawHeight=height*sourceHeight/frameHeight;
  const drawX=(width-drawWidth)/2,drawY=(height-drawHeight)/2;
  const [sourceCodecRaw,packetStats]=await Promise.all([
    picture.getCodec().catch(()=>null),
    picture.computePacketStats(180).catch(()=>undefined),
  ]);
  const sourceCodecName=(sourceCodecRaw || 'unknown').toLowerCase();
  const measuredSourceFps=packetStats?.averagePacketRate && Number.isFinite(packetStats.averagePacketRate)?packetStats.averagePacketRate:0;
  diag.codec=sourceCodecName;
  diag.mediaInfo={sourceWidth,sourceHeight,sourceFps:measuredSourceFps || undefined,sourceCodec:sourceCodecName};
  const sourceFps=settings.fps==='source'?measuredSourceFps:0;
  const frameRate=renderFrameRate(settings.fps,sourceFps,policy.maxFps,speed);
  const filter=videoFilter(clip?.grade);
  const canvas=new OffscreenCanvas(width,height);
  const context=canvas.getContext('2d',{alpha:false});
  if(!context) throw new WorkerStageError('The browser could not create the caption canvas.','missing-features','preflight');
  if((filter!=='none' || hasEffects) && !('filter' in context)) throw new WorkerStageError('This browser cannot export video filters.','missing-features','preflight');

  const targetFps=Math.max(1,frameRate??(sourceFps||30));
  const glassScale=Math.min(width,height)>=1080?.25:.5;
  let glassCanvas:OffscreenCanvas|undefined;
  let glassCtx:OffscreenCanvasRenderingContext2D|null|undefined;

  // Reusable canvases for clip crop/feather/transform matching videoClipStyle.
  const hasClipMask=Boolean(clip && (clip.left || clip.right || clip.top || clip.bottom || clip.softness || clip.rounded));
  const clipCanvas=transformed?new OffscreenCanvas(width,height):undefined;
  const clipCtx=clipCanvas?.getContext('2d')??undefined;
  const clipMaskCanvas=transformed && hasClipMask?new OffscreenCanvas(width,height):undefined;
  const clipMaskCtx=clipMaskCanvas?.getContext('2d')??undefined;
  if(clip && hasClipMask && clipMaskCtx){
    const {x:mx,y:my,w:mw,h:mh,radius,feather}=clipMask(clip,width,height);
    clipMaskCtx.clearRect(0,0,width,height);
    clipMaskCtx.save();
    roundedPath(clipMaskCtx,mx,my,mw,mh,radius);
    clipMaskCtx.clip();
    if(feather>0){
      const inset=Math.min(feather/2,mw/4,mh/4);
      clipMaskCtx.filter=`blur(${(feather/2).toFixed(2)}px)`;
      clipMaskCtx.fillStyle='#fff';
      roundedPath(clipMaskCtx,mx+inset,my+inset,Math.max(1,mw-2*inset),Math.max(1,mh-2*inset),Math.max(0,radius-inset));
      clipMaskCtx.fill();
      clipMaskCtx.filter='none';
    } else {
      clipMaskCtx.fillStyle='#fff';
      roundedPath(clipMaskCtx,mx,my,mw,mh,radius);
      clipMaskCtx.fill();
    }
    clipMaskCtx.restore();
  }

  // Load any uploaded custom fonts directly into the worker.
  const customFontFamilies=new Set<string>();
  for(const item of customFonts){
    try {
      const face=new FontFace(item.family,item.bytes.slice(0));
      worker.fonts.add(await face.load());
      customFontFamilies.add(item.family);
    } catch {
      // Fall back cleanly if a saved font record cannot be decoded.
    }
  }

  // Preload image B-Roll bitmaps and open lazy decoders sized to actual PiP/cutaway dimensions.
  const brollSizes=new Map<string,{w:number;h:number}>();
  for(const broll of editor.captions.flatMap(cue=>cue.broll?[cue.broll]:[])){
    if(!broll || broll.kind!=='video') continue;
    const isCutaway=broll.mode==='cutaway';
    const scale=isCutaway?1:Math.max(.1,Math.min(1,broll.scale??.38));
    const bw=Math.max(2,Math.min(width,Math.round((width*scale)/2)*2));
    const bh=Math.max(2,Math.min(height,Math.round((height*scale)/2)*2));
    const prev=brollSizes.get(broll.id);
    if(!prev || bw>prev.w || bh>prev.h) brollSizes.set(broll.id,{w:Math.max(prev?.w??0,bw),h:Math.max(prev?.h??0,bh)});
  }
  const clipperIds=new Set(visualLayers.map(layer=>layer.id));
  const brollBitmaps=new Map<string,ImageBitmap>();
  const brollVideos=new Map<string,OverlayDecoder>();
  for(const asset of [...brollAssets,...clipperAssets.filter(asset=>asset.kind!=='audio')]){
    if(asset.kind==='image'){
      try {brollBitmaps.set(asset.id,await createImageBitmap(asset.blob));} catch {}
    } else if(asset.kind==='video'){
      try {
        const brInput=new Input({source:new BlobSource(asset.blob),formats:ALL_FORMATS});
        const brTrack=await brInput.getPrimaryVideoTrack();
        if(brTrack && (await brTrack.canDecode())){
          if(clipperIds.has(asset.id)){
            const sw=brTrack.displayWidth||width, sh=brTrack.displayHeight||height;
            const maxOut=Math.max(width,height), maxSrc=Math.max(sw,sh);
            const ratio=maxSrc>maxOut?maxOut/maxSrc:1;
            const tw=Math.max(2,Math.round((sw*ratio)/2)*2);
            const th=Math.max(2,Math.round((sh*ratio)/2)*2);
            brollVideos.set(asset.id,{input:brInput,sink:new CanvasSink(brTrack,{width:tw,height:th,fit:'contain',poolSize:2}),lastTime:-1});
          } else {
            const target=brollSizes.get(asset.id)??{w:width,h:height};
            brollVideos.set(asset.id,{input:brInput,sink:new CanvasSink(brTrack,{width:target.w,height:target.h,fit:'cover',poolSize:2}),lastTime:-1});
          }
        } else {
          brInput[Symbol.dispose]?.();
        }
      } catch {}
    }
  }
  for(const layer of visualLayers){
    if(!brollBitmaps.has(layer.id) && !brollVideos.has(layer.id)) throw new WorkerStageError('Could not decode B-roll “'+layer.name+'”.','unreadable-source','open');
  }
  const legacyBrolls:BrollOverlay[]=editor.captions.flatMap(cue=>cue.broll?[cue.broll]:[]);

  // Optional subject mask decoder when mask video is provided for behind-subject captions.
  const useMask=Boolean(subjectMask) && editor.captions.some(cue=>{
    const resolved=resolveCaptionStyle(editor.style,cue);
    return cue.text.trim() && (resolved.layer==='behind' || Boolean(subjectAccentCue(editor.style,cue)));
  });
  const maskInput=useMask && subjectMask?new Input({source:new BlobSource(subjectMask),formats:ALL_FORMATS}):undefined;
  const maskTrack=maskInput?await maskInput.getPrimaryVideoTrack():null;
  const maskShort=Math.min(width,height);
  const maskScale=Math.min(1,288/Math.max(1,maskShort));
  const maskW=Math.max(2,Math.round(width*maskScale));
  const maskH=Math.max(2,Math.round(height*maskScale));
  const maskSink=maskTrack && (await maskTrack.canDecode())?new CanvasSink(maskTrack,{width:maskW,height:maskH,fit:editor.aspectRatio?'cover':undefined}):undefined;
  const fgCanvas=maskSink?new OffscreenCanvas(maskW,maskH):undefined;
  const fgCtx=fgCanvas?.getContext('2d',{willReadFrequently:true})??undefined;
  const alphaCanvas=maskSink?new OffscreenCanvas(maskW,maskH):undefined;
  const alphaCtx=alphaCanvas?.getContext('2d',{willReadFrequently:true})??undefined;

  const hasMask=Boolean(maskSink && fgCanvas && fgCtx && alphaCanvas && alphaCtx);

  let nextCueIndex=0;
  const buildLayer=(captions:Caption[])=>captionRenderBlocks(editor.style,captions,duration)
    .flatMap(cue=>templateDisplayCues(editor.style,cue))
    .flatMap(cue=>resolveCaptionStyle(editor.style,cue).appearance==='heroStack' ? [cue] : positionedCaptionLayers(cue))
    .filter(cue=>cue.text.trim().length>0)
    .map(raw=>{
      const caption=!raw.words && (raw.untimedWordStyles?.length || raw.untimedEmphasis?.length)
        ? {...raw,words:estimateWordTimings(raw)}
        : raw;
      const layout=captionPresentation(editor.style,caption,width,height);
      const words=captionPlaybackWords(caption,layout.style);
      const gradient=risingGradientSlots(layout.style,layout.lines,layout.fontSize,layout.lineHeight);
      return {
        cueIndex:nextCueIndex++,
        caption,
        ...layout,
        words,
        gradient,
        effects:captionEffectLayers(layout.style,height),
        shadowStyle:captionShadow(layout.style,height),
        heroLayout:undefined as HeroStackLayout|undefined,
      };
    })
    .sort((a,b)=>a.caption.start-b.caption.start);

  const behindSource=hasMask?editor.captions.flatMap(cue=>{
    const resolved=resolveCaptionStyle(editor.style,cue);
    if(resolved.layer==='behind' && !cue.subjectAccent?.manual) return [cue];
    const accent=subjectAccentCue(editor.style,cue);
    return accent?[accent]:[];
  }):[];
  const frontSource=hasMask
    ? editor.captions.filter(cue=>resolveCaptionStyle(editor.style,cue).layer!=='behind' || cue.subjectAccent?.manual)
    : editor.captions;

  const behindCues=buildLayer(behindSource);
  const frontCues=buildLayer(frontSource);
  const allCues=[...behindCues,...frontCues].sort((a,b)=>a.caption.start-b.caption.start);
  const staticCues=new Set(frontCues.filter(({caption,style,words})=>
    [undefined,'phrase','word','reveal','wordPill'].includes(style.appearance) &&
    !style.templateId && !style.decoration && !style.displayLayout?.startsWith('stack') &&
    (!style.transitionIn || style.transitionIn==='none') &&
    (!style.transitionOut || style.transitionOut==='none') &&
    (!style.transitionHold || style.transitionHold==='none') &&
    (caption.words??words).every(({style:word})=>!word?.emoji && !word?.motionIn && !word?.motionOut && !word?.motionHold)));

  const faces=new Map<string,FontFace>();
  const facePrefixes=new Map<string,string>();
  const fontStrings=new Map<string,string>();
  const textWidths=new Map<string,number>();
  const registerFace=(family:string,weight:number,italic:boolean,extended=false)=>{
    const rawKey=`${family}/${weight}/${italic}/${extended}`;
    const cachedPrefix=facePrefixes.get(rawKey);
    if(cachedPrefix!==undefined) return cachedPrefix;
    if(customFontFamilies.has(family)){
      const prefix=`${italic?'italic ':''}${weight} `;
      facePrefixes.set(rawKey,prefix);
      return prefix;
    }
    const actualWeight=extended && family==='Poppins' && weight===900?900:closestWeight(family,weight);
    const hasItalic=italic && !NO_ITALIC_FAMILIES.has(family);
    const stem=family.replaceAll(' ','');
    const face=fontFaces[actualWeight].replaceAll(' ','');
    const suffix=family.startsWith('DejaVu')?(hasItalic?(family==='DejaVu Serif'?'Italic':'Oblique'):''):'Italic';
    const name=family.startsWith('DejaVu')?(actualWeight>=600?'Bold':'')+(hasItalic?suffix:'')
      :hasItalic?(actualWeight===400?'Italic':face+'Italic'):face;
    const variable=family==='Inter'||family==='Archivo'||family==='Playfair Display';
    const file=variable?`${stem}-Variable${hasItalic?'Italic':''}.ttf`:stem+(name?'-'+name:'')+'.ttf';
    const key=variable?`${family} variable/${hasItalic}`:`${family}/${actualWeight}/${hasItalic}`;
    if(!faces.has(key)){
      const ff=new FontFace(family,`url(/caption-fonts/${file})`,{weight:family==='Playfair Display'?'400 900':variable?'100 900':String(actualWeight),style:hasItalic?'italic':'normal'});
      faces.set(key,ff);
    }
    const prefix=`${hasItalic?'italic ':''}${actualWeight} `;
    facePrefixes.set(rawKey,prefix);
    return prefix;
  };
  const cssFont=(family:string,weight:number,italic:boolean,size:number)=>{
    const cacheKey=`${family}/${weight}/${italic}/${size}`;
    const cached=fontStrings.get(cacheKey);
    if(cached!==undefined) return cached;
    const prefix=registerFace(family,weight,italic);
    const value=`${prefix}${size}px "${family}", "Noto Sans Devanagari", ${EMOJI_FALLBACK}`;
    fontStrings.set(cacheKey,value);
    return value;
  };
  const measureWidth=(runFont:string,text:string,letterSpacing:number)=>{
    const key=`${runFont}\n${letterSpacing}\n${text}`;
    const cached=textWidths.get(key);
    if(cached!==undefined) return cached;
    context.font=runFont;
    context.letterSpacing=`${letterSpacing}px`;
    const measured=context.measureText(text).width;
    if(textWidths.size>2048) textWidths.clear();
    textWidths.set(key,measured);
    return measured;
  };

  // Pre-register every font face used by project, per-line, and per-word overrides.
  for(const item of allCues){
    const s=item.style;
    if(s.appearance==='heroStack'){
      const hs=resolveHeroStackSettings(s.heroStack);
      registerFace(hs.heroFont,hs.heroWeight,Boolean(hs.design?.hero.italic),Boolean(hs.design));
      registerFace(hs.smallFont,hs.smallWeight,Boolean(hs.design?.small.italic),Boolean(hs.design));
    }
    const rising=s.appearance==='editorialRise'?s.risingWords:undefined;
    const baseWeight=rising&&s.bold&&!s.fontWeight?700:captionFontWeight(s);
    registerFace(s.font,baseWeight,s.italic);
    registerFace(s.emphasisFont??s.font,captionFontWeight(s,s.emphasisFont??s.font,true),s.italic);
    if(s.heroStack?.design){
      for(const word of item.caption.words??[]){
        const override=word.style;
        if(!override) continue;
        // Role-dependent font and weight are selected after layout. Preload both possible roles.
        for(const tier of ['hero','small'] as const){
          const family=override.font??s.heroStack[tier==='hero'?'heroFont':'smallFont'];
          const weight=override.fontWeight??s.heroStack[tier==='hero'?'heroWeight':'smallWeight'];
          registerFace(family,weight,override.italic??s.heroStack.design[tier].italic,true);
        }
      }
    }
    for(const line of item.lines){
      for(const run of line){
        const typo=wordTypography(s,item.caption.words?.[run.index]);
        const normalFam=captionRunFont(run.text,typo,false);
        const activeFam=captionRunFont(run.text,typo,true);
        const wNormal=rising&&s.bold&&!item.caption.words?.[run.index]?.style?.fontWeight?700:captionFontWeight(typo,normalFam,false);
        const wActive=rising&&s.bold&&!item.caption.words?.[run.index]?.style?.fontWeight?700:captionFontWeight(typo,activeFam,true);
        registerFace(normalFam,wNormal,typo.italic);
        registerFace(activeFam,wActive,typo.italic);
      }
    }
  }
  if(allCues.length){
    for(const weight of [400,700]){
      const key=`Noto Sans Devanagari/${weight}/false`;
      if(!faces.has(key)){
        faces.set(key,new FontFace('Noto Sans Devanagari',
          `url(/caption-fonts/NotoSansDevanagari-${weight===700?'Bold':'Regular'}.ttf)`,{weight:String(weight)}));
      }
    }
  }
  await Promise.all([...faces.values()].map(async face=>{
    try {worker.fonts.add(await face.load());} catch { /* fallback to system fonts */ }
  }));

  // Compute full Hero Stack cue layouts ONCE after fonts are loaded into worker.fonts so metrics match preview identically.
  const heroSpriteCache=new HeroStackSpriteCache(80,24_000_000);
  if(allCues.some(item=>item.style.appearance==='heroStack')){
    const heroMeasurer=createHeroStackMeasurer(context);
    const defaultHeroMode=resolveHeroStackSettings(editor.style.heroStack).heroMode;
    const heroMap=resolveHeroWordMap(editor.captions,defaultHeroMode);
    const cueOrder=new Map(editor.captions.map((cue,index)=>[cue.id,index]));
    for(const item of allCues){
      if(item.style.appearance!=='heroStack') continue;
      const hs=resolveHeroStackSettings(item.style.heroStack);
      let heroIndex=heroMap.get(item.caption.id) ?? null;
      if(item.caption.heroWord===undefined && hs.heroMode!==defaultHeroMode){
        heroIndex=hs.heroMode==='none'?null:(resolveHeroWordMap([item.caption],hs.heroMode).get(item.caption.id) ?? null);
      }
      item.heroLayout=computeHeroStackLayout({...item.caption,heroOrdinal:cueOrder.get(item.caption.id)},item.style,width,height,heroIndex,heroMeasurer);
    }
  }

  type CueEntry=typeof allCues[number];
  type CueCursor={index:number;lastTime:number};
  const makeCueCursor=():CueCursor=>({index:0,lastTime:-Infinity});
  const advanceCueCursor=(cues:CueEntry[],cursor:CueCursor,time:number)=>{
    if(time<cursor.lastTime) cursor.index=0;
    cursor.lastTime=time;
    while(cursor.index<cues.length && cues[cursor.index].caption.end<=time) cursor.index++;
  };
  const hasActiveCueAt=(cues:CueEntry[],cursor:CueCursor,time:number)=>{
    if(!cues.length) return false;
    advanceCueCursor(cues,cursor,time);
    for(let i=cursor.index;i<cues.length && cues[i].caption.start<=time;i++){
      if(time<cues[i].caption.end) return true;
    }
    return false;
  };
  const renderBehindCursor=makeCueCursor();
  const renderFrontCursor=makeCueCursor();
  const plainCueCursor=makeCueCursor();
  const reuseCueCursor=makeCueCursor();

  // Reusable tightly-cropped caption sprite pool: avoids re-rasterizing identical text/stroke/shadow on 4K frames.
  type CaptionSprite={
    key:string;
    canvas:OffscreenCanvas;
    ctx:OffscreenCanvasRenderingContext2D;
    dx:number;
    dy:number;
    w:number;
    h:number;
    lastUsed:number;
  };
  const spritePool:CaptionSprite[]=[];
  let spriteTick=0;
  const MAX_SPRITES=4;

  const drawCue=(item:CueEntry,time:number)=>{
    if(item.heroLayout){
      drawHeroStackCue(context,item.heroLayout,item.caption,item.style,time,{
        spriteCache:heroSpriteCache,
        pixelScale:1,
      });
      return;
    }
    const {caption,words,style,fontSize,lineHeight,letterSpacing,stroke,x,y,maxWidth,gradient}=item;
    const rising=style.appearance==='editorialRise'?style.risingWords:undefined;
    const glass=style.appearance==='liquidGlass'?style.glass:null;
    const pillWord=style.appearance==='wordPill';
    const lineBox=style.backgroundOpacity>0 && !pillWord && !glass;
    const paint=captionPlayback(caption,style,item.lines,words,time,height);
    if(!paint.lines.length) return;
    const current=style.highlightColor || pillWord || words[paint.current]?.style?.highlightColor?paint.current:-1;
    const spotlightWord=paint.current<0?paint.revealed:paint.current;
    const visible=paint.revealed>=0 && paint.lines.length>0;
    const opacity=style.opacity*(glass?glassOpacity(caption,glass,time):paint.opacity);
    if(opacity<=0.002) return;

    const anchor=style.alignment==='center'?.5:style.alignment==='right'?1:0;
    const baseRunFont=cssFont(style.font,rising&&style.bold&&!style.fontWeight?700:captionFontWeight(style),style.italic,fontSize);
    const gap=measureWidth(baseRunFont,' ',letterSpacing)+item.wordSpacing;
    const stacked=style.displayLayout?.startsWith('stack');
    const shadow=item.shadowStyle;
    const boxMetrics=captionBoxMetrics(style,fontSize);

    let canCache=!glass && style.decoration!=='inkLoop' &&
      Math.abs(paint.opacity-1)<1e-4 &&
      paint.offset===0 && paint.offsetX===0 &&
      paint.scale===1 && (paint.blur??0)<=0.05;
    const opTokens:string[]=[];
    let hasEmoji=false;
    let maxWordScale=1;

    const measuredLines=paint.lines.map((line,rowIndex)=>{
      let advance=0;
      const nextRow=stacked?words[paint.lines[rowIndex+1]?.[0]?.index]?.start:undefined;
      const runs=line.map((run,colIndex)=>{
        const active=run.index===current;
        const stored=caption.words?.[run.index];
        const wordOverride=stored?.style;
        const typo=wordTypography(style,stored);
        const effect=templateWordEffect(style,caption,run.index,active);
        const useEmphasisStyle=active || Boolean(effect);
        const runFamily=captionRunFont(run.text,typo,useEmphasisStyle);
        const wordScale=(wordOverride?.scale??1)*Math.max(active?style.emphasisScale??1:1,effect?.scale??1);
        if(wordScale>maxWordScale) maxWordScale=wordScale;
        const weight=rising&&style.bold&&!wordOverride?.fontWeight?700:captionFontWeight(typo,runFamily,useEmphasisStyle);
        const wordFontSize=fontSize*wordScale;
        const runFont=cssFont(runFamily,weight,typo.italic,wordFontSize);
        const text=useEmphasisStyle?emphasizedText(run.text,style):run.text;
        const w=measureWidth(runFont,text,letterSpacing);
        const pose=wordPose(style.arc??0,wordOverride?.tilt??0,colIndex,line.length,fontSize);
        const entry=rising?editorialWordMotion(words[run.index],time,style.transitionDuration,rising)
          :captionWordMotion(style,words[run.index],time,Boolean(effect));
        const light=glass?glassWordPaint(style,glass,words[run.index],time):undefined;
        const motion=wordPresentation(words[run.index],time,nextRow);
        const revealOp=captionWordRevealOpacity(style,words[run.index],time,active);
        const spotOp=rising?.spotlight && run.index!==spotlightWord?.58:(useEmphasisStyle?1:style.inactiveWordOpacity??1);
        const baseOp=style.appearance==='colorSweep' && entry ? entry.opacity
          : (light?.opacity??(spotOp*(entry?.opacity??revealOp)));
        const wordOpacity=opacity*baseOp*motion.opacity;
        if(run.index<=paint.revealed){
          if(wordOverride?.emoji){
            hasEmoji=true;
            const wStart=words[run.index]?.start??caption.start;
            if(time-wStart<0.22) canCache=false;
          }
          if(canCache){
            const entrySettled=!entry || (
              entry.offset===0 &&
              entry.scale===1 &&
              (entry.blur??0)<=0.05 &&
              (
                Math.abs(entry.opacity-1)<1e-4 ||
                entry.opacity<=0.002 ||
                (style.appearance==='colorSweep' && Math.abs(entry.opacity-(style.inactiveWordOpacity??.26))<1e-4) ||
                (style.appearance==='springPop' && Math.abs(entry.opacity-.85)<1e-4)
              )
            );
            const motionSettled=motion.x===0 && motion.y===0 && motion.scale===1 &&
              (motion.blur??0)<=0.05 &&
              (Math.abs(motion.opacity-1)<1e-4 || Math.abs(motion.opacity-.3)<1e-4);
            if(!entrySettled || !motionSettled || Math.abs(revealOp-1)>1e-4){
              canCache=false;
            } else if(Math.abs(wordOpacity-opacity)>1e-3){
              opTokens.push(`${run.index}:${Math.round(wordOpacity*1000)}`);
            }
          }
        }
        const positioned={...run,text,active,useEmphasisStyle,width:w,offset:advance,pose,wordFontSize,runFont,effect,typo,wordOverride,entry,light,motion,wordOpacity};
        advance+=w+gap;
        return positioned;
      });
      return {
        runs,
        width:Math.max(0,advance-gap),
        left:-Math.max(0,advance-gap)*anchor,
        center:(rowIndex-(paint.lines.length-1)/2)*lineHeight,
        rowIndex,
      };
    });

    const paintCueBody=(targetCtx:OffscreenCanvasRenderingContext2D)=>{
      targetCtx.textAlign='start';
      targetCtx.textBaseline='middle';
      targetCtx.letterSpacing=`${letterSpacing}px`;
      if(lineBox && measuredLines.some(line=>line.runs.some(run=>run.index<=paint.revealed))){
        const boxLeft=Math.min(...measuredLines.map(line=>line.left))-boxMetrics.padX;
        const boxW=Math.max(...measuredLines.map(line=>line.width))+2*boxMetrics.padX;
        const boxH=lineHeight*measuredLines.length+2*boxMetrics.padY;
        const boxTop=-boxH/2;
        targetCtx.save();
        targetCtx.globalAlpha=opacity*style.backgroundOpacity;
        targetCtx.fillStyle=style.background;
        roundedPath(targetCtx,boxLeft,boxTop,boxW,boxH,boxMetrics.radius);
        targetCtx.fill();
        targetCtx.restore();
      }
      for(const {runs,left,center} of measuredLines){
        if(!runs.some(run=>run.index<=paint.revealed)) continue;
        for(const run of runs){
          if(run.index>paint.revealed) continue;
          const wordOpacity=run.wordOpacity;
          if(wordOpacity<=0.002) continue;
          const start=left+run.offset;
          const {entry,light,motion,pose}=run;
          const wordCenterX=start+run.width/2+motion.x*fontSize;
          const wordCenterY=center+pose.offset+(entry?entry.offset*fontSize:0)+motion.y*fontSize;
          const wordX=-run.width/2;

          targetCtx.save();
          targetCtx.translate(wordCenterX,wordCenterY);
          if(pose.angle) targetCtx.rotate(pose.angle*Math.PI/180);
          const sx=entry?entry.scale:1;
          const sy=sx*motion.scale;
          if(sx!==1 || sy!==1) targetCtx.scale(sx,sy);
          targetCtx.font=run.runFont;

          // Word pill, per-word box, or template chip fill/outline.
          const pillAlpha=style.backgroundOpacity||.94;
          if(run.active && pillWord){
            const pX=style.boxPaddingX!==undefined?boxMetrics.padX:fontSize*.22;
            const pY=style.boxPaddingY!==undefined?boxMetrics.padY:run.wordFontSize*.08;
            const pR=style.boxRadius!==undefined?boxMetrics.radius:fontSize*.24;
            targetCtx.save();
            targetCtx.globalAlpha=opacity*pillAlpha;
            targetCtx.fillStyle=style.background;
            roundedPath(targetCtx,wordX-pX,-run.wordFontSize*.5-pY,run.width+pX*2,run.wordFontSize+pY*2,pR);
            targetCtx.fill();
            targetCtx.restore();
          } else if(run.wordOverride?.background){
            targetCtx.save();
            targetCtx.globalAlpha=wordOpacity;
            targetCtx.fillStyle=run.wordOverride.background;
            roundedPath(targetCtx,wordX-fontSize*.18,-run.wordFontSize*.54,run.width+fontSize*.36,run.wordFontSize*1.08,fontSize*.2);
            targetCtx.fill();
            targetCtx.restore();
          } else if(run.effect?.chip==='fill' && run.effect.border){
            targetCtx.save();
            targetCtx.globalAlpha=wordOpacity;
            targetCtx.fillStyle=run.effect.border;
            roundedPath(targetCtx,wordX-fontSize*.14,-run.wordFontSize*.54,run.width+fontSize*.28,run.wordFontSize*1.08,fontSize*.15);
            targetCtx.fill();
            targetCtx.restore();
          } else if(run.effect?.chip==='outline' && run.effect.border){
            targetCtx.save();
            targetCtx.globalAlpha=wordOpacity;
            targetCtx.strokeStyle=run.effect.border;
            targetCtx.lineWidth=Math.max(1,fontSize*.04);
            roundedPath(targetCtx,wordX-fontSize*.14,-run.wordFontSize*.54,run.width+fontSize*.28,run.wordFontSize*1.08,fontSize*.15);
            targetCtx.stroke();
            targetCtx.restore();
          }

          const filters:string[]=[];
          const totalBlur=(paint.blur??0)+(entry?.blur??0)+(motion.blur??0);
          if(totalBlur>.05) filters.push(`blur(${totalBlur.toFixed(2)}px)`);
          if(rising?.shadow) filters.push('drop-shadow(0 1px 8px rgba(0,0,0,.55))');
          if(filters.length && 'filter' in targetCtx) targetCtx.filter=filters.join(' ');

          const wordColor=run.active
            ?(run.wordOverride?.highlightColor??run.wordOverride?.color??light?.color??run.effect?.color??(style.highlightColor??style.color))
            :(run.wordOverride?.color??light?.color??run.effect?.color??style.color);

          for(const effect of item.effects){
            targetCtx.globalAlpha=wordOpacity*effect.opacity;
            targetCtx.fillStyle=effect.color;
            if(effect.radius){
              targetCtx.shadowColor=effect.color;
              targetCtx.shadowBlur=effect.radius;
            }
            targetCtx.fillText(run.text,wordX+effect.x,effect.y);
            targetCtx.shadowBlur=0;
            targetCtx.shadowColor='transparent';
          }
          targetCtx.globalAlpha=wordOpacity;
          const slot=rising?.fill==='gradient'?gradient.get(run.index):undefined;
          if(slot && rising){
            const rad=rising.angle*Math.PI/180;
            const halfW=slot.width/2,halfH=slot.height/2;
            const grad=targetCtx.createLinearGradient(
              -Math.sin(rad)*halfW,Math.cos(rad)*halfH,
              Math.sin(rad)*halfW,-Math.cos(rad)*halfH,
            );
            grad.addColorStop(0,style.color);
            grad.addColorStop(1,rising.color2);
            targetCtx.fillStyle=grad;
          } else {
            targetCtx.fillStyle=wordColor;
          }
          if(!lineBox && style.shadow){
            targetCtx.shadowOffsetX=shadow.x;
            targetCtx.shadowOffsetY=shadow.y;
            targetCtx.shadowColor=shadow.color+Math.round(shadow.opacity*255).toString(16).padStart(2,'0');
          }
          if(!lineBox && stroke){
            targetCtx.strokeStyle=style.outlineColor;
            targetCtx.lineWidth=stroke*2;
            targetCtx.lineJoin='round';
            targetCtx.strokeText(run.text,wordX,0);
          }
          targetCtx.fillText(run.text,wordX,0);
          if('filter' in targetCtx) targetCtx.filter='none';
          targetCtx.shadowBlur=0;
          targetCtx.shadowOffsetX=0;
          targetCtx.shadowOffsetY=0;
          targetCtx.shadowColor='transparent';
          const drawUnderline=run.wordOverride?.underline ?? (run.effect?.underline || (run.useEmphasisStyle?(style.emphasisUnderline??style.underline):style.underline));
          if(drawUnderline){
            targetCtx.fillStyle=wordColor;
            targetCtx.fillRect(wordX,run.wordFontSize*.37,run.width,Math.max(1,run.wordFontSize*.045));
          }

          // Animated emoji pop badge above the word.
          const emoji=run.wordOverride?.emoji;
          if(emoji){
            const wStart=words[run.index]?.start??caption.start;
            const popT=Math.max(0,Math.min(1,(time-wStart)/.22));
            const popEase=1-(1-popT)**3;
            const eScale=.5+.5*popEase;
            const eLift=(1-popEase)*6;
            const eSize=Math.max(16,fontSize*.95);
            targetCtx.save();
            targetCtx.translate(0,-run.wordFontSize*.65-eSize*.45+eLift);
            targetCtx.scale(eScale,eScale);
            targetCtx.globalAlpha=opacity*Math.min(1,popT*1.6);
            targetCtx.font=`400 ${eSize}px ${EMOJI_FALLBACK}`;
            targetCtx.textAlign='center';
            targetCtx.shadowColor='rgba(0,0,0,.5)';
            targetCtx.shadowBlur=6;
            targetCtx.fillText(emoji,0,0);
            targetCtx.restore();
          }
          targetCtx.restore();
        }
      }
    };

    // Fast path: reuse a tightly-cropped sprite for settled caption states instead of re-rasterizing text every frame.
    if(canCache){
      const spriteKey=`${item.cueIndex}|${current}|${paint.revealed}|${spotlightWord}|${measuredLines.length}|${opTokens.join(',')}`;
      const hit=spritePool.find(entry=>entry.key===spriteKey);
      if(hit){
        hit.lastUsed=++spriteTick;
        context.drawImage(hit.canvas,0,0,hit.w,hit.h,hit.dx,hit.dy,hit.w,hit.h);
        return;
      }
      const maxEffectX=item.effects.reduce((m,e)=>Math.max(m,Math.abs(e.x)+e.radius*2.5),0);
      const maxEffectY=item.effects.reduce((m,e)=>Math.max(m,Math.abs(e.y)+e.radius*2.5),0);
      const minLeft=Math.min(...measuredLines.map(l=>l.left));
      const maxRight=Math.max(...measuredLines.map(l=>l.left+l.width));
      const halfH=lineHeight*measuredLines.length/2;
      const padX=Math.ceil(Math.max(boxMetrics.padX,fontSize*.75)+stroke*2+Math.abs(shadow.x)+maxEffectX+24);
      const padY=Math.ceil(Math.max(boxMetrics.padY,fontSize*maxWordScale*.95)+(hasEmoji?fontSize*2.1:0)+stroke*2+Math.abs(shadow.y)+maxEffectY+Math.abs(style.arc??0)*fontSize*.03+24);
      const dx=Math.max(0,Math.floor(x+minLeft-padX));
      const dy=Math.max(0,Math.floor(y-halfH-padY));
      const right=Math.min(width,Math.ceil(x+maxRight+padX));
      const bottom=Math.min(height,Math.ceil(y+halfH+padY));
      const sw=right-dx,sh=bottom-dy;
      if(sw>0 && sh>0){
        let slot:CaptionSprite|undefined;
        if(spritePool.length<MAX_SPRITES){
          const sc=new OffscreenCanvas(sw,sh);
          const sctx=sc.getContext('2d');
          if(sctx){
            slot={key:'',canvas:sc,ctx:sctx,dx:0,dy:0,w:0,h:0,lastUsed:0};
            spritePool.push(slot);
          }
        } else {
          slot=spritePool.reduce((oldest,entry)=>entry.lastUsed<oldest.lastUsed?entry:oldest,spritePool[0]);
          if(slot.canvas.width<sw || slot.canvas.height<sh){
            slot.canvas.width=Math.max(slot.canvas.width,sw);
            slot.canvas.height=Math.max(slot.canvas.height,sh);
          }
        }
        if(slot){
          slot.ctx.clearRect(0,0,sw,sh);
          slot.ctx.save();
          slot.ctx.translate(x-dx,y-dy);
          paintCueBody(slot.ctx);
          slot.ctx.restore();
          slot.key=spriteKey;
          slot.dx=dx;
          slot.dy=dy;
          slot.w=sw;
          slot.h=sh;
          slot.lastUsed=++spriteTick;
          context.drawImage(slot.canvas,0,0,sw,sh,dx,dy,sw,sh);
          return;
        }
      }
    }

    context.save();
    context.translate(x+paint.offsetX,y+paint.offset);
    context.scale(paint.scale,paint.scale);
    context.textBaseline='middle';
    context.letterSpacing=`${letterSpacing}px`;

    // Liquid Glass frosted pill behind text.
    if(glass && measuredLines.length){
      const pad=fontSize*glass.paddingX;
      const left=Math.min(...measuredLines.map(line=>line.left))-pad;
      const w=Math.max(...measuredLines.map(line=>line.width))+2*pad;
      const h=lineHeight*measuredLines.length+2*fontSize*glass.paddingY;
      const top=-h/2;
      const color=(strength:number)=>glass.color+Math.round(255*Math.min(1,glass.opacity*strength)).toString(16).padStart(2,'0');
      context.save();
      context.globalAlpha=opacity;
      roundedPath(context,left,top,w,h,glass.radius*fontSize);
      context.save();
      context.clip();
      const margin=glass.blur*3;
      const dx=left-margin,dy=top-margin,dw=w+2*margin,dh=h+2*margin;
      const sx=x+paint.offsetX+dx*paint.scale;
      const sy=y+paint.offset+dy*paint.scale;
      const sw=dw*paint.scale;
      const sh=dh*paint.scale;
      const cx0=Math.max(0,Math.floor(sx)),cy0=Math.max(0,Math.floor(sy));
      const cx1=Math.min(width,Math.ceil(sx+sw)),cy1=Math.min(height,Math.ceil(sy+sh));
      const cw=cx1-cx0,ch=cy1-cy0;
      if(cw>0 && ch>0){
        const bw=Math.max(2,Math.round(cw*glassScale));
        const bh=Math.max(2,Math.round(ch*glassScale));
        if(!glassCanvas || glassCanvas.width<bw || glassCanvas.height<bh){
          glassCanvas=new OffscreenCanvas(Math.max(glassCanvas?.width??0,bw),Math.max(glassCanvas?.height??0,bh));
          glassCtx=glassCanvas.getContext('2d');
        }
        if(glassCtx){
          glassCtx.save();
          glassCtx.clearRect(0,0,bw,bh);
          glassCtx.filter=`blur(${(glass.blur*glassScale).toFixed(2)}px) saturate(1.4)`;
          glassCtx.drawImage(canvas,cx0,cy0,cw,ch,0,0,bw,bh);
          glassCtx.restore();
          context.drawImage(glassCanvas,0,0,bw,bh,
            (cx0-(x+paint.offsetX))/paint.scale,(cy0-(y+paint.offset))/paint.scale,
            cw/paint.scale,ch/paint.scale);
        }
      }
      context.restore();
      const sheen=context.createLinearGradient(0,top,0,top+h);
      sheen.addColorStop(0,color(1.45));
      sheen.addColorStop(1,color(.8));
      context.fillStyle=glass.sheen?sheen:color(1);
      if(glass.shadow){
        context.shadowColor='rgba(0,0,0,.22)';
        context.shadowOffsetY=8;
        context.shadowBlur=28;
      }
      context.fill();
      context.shadowColor='transparent';
      context.strokeStyle=`rgba(255,255,255,${glass.edge})`;
      context.stroke();
      context.restore();
    }

    paintCueBody(context);

    // Ink loop ribbon trace decoration (Afterlight / Ribbon Trace).
    if(style.decoration==='inkLoop' && visible){
      const ink=inkSize(fontSize,maxWidth);
      const pts=inkPolygon(inkProgress(caption.start,caption.end,time),ink.width,ink.height);
      if(pts.length>2){
        const totalH=lineHeight*measuredLines.length;
        const inkLeft=style.alignment==='left'?0:style.alignment==='right'?-ink.width:-ink.width/2;
        const inkTop=totalH/2+fontSize*.08;
        context.save();
        context.globalAlpha=opacity;
        context.fillStyle=inkColor;
        context.beginPath();
        context.moveTo(inkLeft+pts[0][0],inkTop+pts[0][1]);
        for(let i=1;i<pts.length;i++) context.lineTo(inkLeft+pts[i][0],inkTop+pts[i][1]);
        context.closePath();
        context.fill();
        context.restore();
      }
    }
    context.restore();
  };

  // Pre-decode subject mask frames in timestamp order lazily as frames progress.
  const maskCanvasCache={time:-1,ready:false};
  const drawForegroundSubject=async(sample:VideoSample,time:number)=>{
    if(!maskSink || !fgCanvas || !fgCtx || !alphaCanvas || !alphaCtx) return;
    if(Math.abs(time-maskCanvasCache.time)>.04 || !maskCanvasCache.ready){
      const wrapped=await maskSink.getCanvas(time);
      if(wrapped){
        alphaCtx.drawImage(wrapped.canvas,0,0,maskW,maskH);
        maskCanvasCache.time=time;
        maskCanvasCache.ready=true;
      }
    }
    if(!maskCanvasCache.ready) return;
    sample.draw(fgCtx,0,0,maskW,maskH);
    const frame=fgCtx.getImageData(0,0,maskW,maskH);
    const alpha=alphaCtx.getImageData(0,0,maskW,maskH);
    const dst=frame.data,src=alpha.data;
    for(let i=0;i<dst.length;i+=4) dst[i+3]=src[i];
    fgCtx.putImageData(frame,0,0);
    context.drawImage(fgCanvas,0,0,width,height);
  };

  const coversCanvas=!transformed && filter==='none' &&
    drawX<=0.5 && drawY<=0.5 && drawX+drawWidth>=width-0.5 && drawY+drawHeight>=height-0.5;

  const renderFrame=async(sample:VideoSample,time=sample.timestamp)=>{
    if(!coversCanvas){
      context.fillStyle='#000';
      context.fillRect(0,0,width,height);
    }
    if(transformed && clip && clipCanvas && clipCtx){
      clipCtx.clearRect(0,0,width,height);
      sample.draw(clipCtx,drawX,drawY,drawWidth,drawHeight);
      if(clipMaskCanvas){
        clipCtx.save();
        clipCtx.globalCompositeOperation='destination-in';
        clipCtx.drawImage(clipMaskCanvas,0,0,width,height);
        clipCtx.restore();
      }
      context.save();
      context.globalAlpha=Math.max(0,Math.min(1,clip.opacity/100));
      const pose=videoEffectPose(effects,time);
      const effectFilter=videoEffectFilter(pose,Math.min(width,height));
      context.filter=[filter==='none'?'':filter,effectFilter].filter(Boolean).join(' ')||'none';
      context.translate(width/2+clip.x*width/100,height/2+clip.y*height/100);
      context.rotate(clip.rotation*Math.PI/180);
      context.scale(clip.zoomX*(clip.flipX?-1:1)/100,clip.zoomY*(clip.flipY?-1:1)/100);
      context.translate(pose.x*width/100,pose.y*height/100);
      context.rotate(pose.angle*Math.PI/180);
      context.scale(pose.scale,pose.scale);
      context.drawImage(clipCanvas,-width/2,-height/2,width,height);
      context.restore();
    } else {
      if(filter!=='none') context.filter=filter;
      sample.draw(context,drawX,drawY,drawWidth,drawHeight);
      if(filter!=='none') context.filter='none';
    }
    // Draw legacy per-caption B-Roll overlays and multi-lane Clipper layers underneath captions.
    for(const broll of legacyBrolls){
      if(time<broll.start || time>=broll.end) continue;
      let visual:(CanvasImageSource & {width:number;height:number})|undefined=brollBitmaps.get(broll.id);
      if(!visual){
        const entry=brollVideos.get(broll.id);
        if(entry){
          const offset=Math.max(0,time-broll.start);
          visual=await overlayFrame(entry,offset);
        }
      }
      if(!visual) continue;
      if(broll.mode==='cutaway'){
        drawCoverImage(context,visual,0,0,width,height);
      } else {
        const s=Math.max(.1,Math.min(1,broll.scale??.38));
        const w=width*s,h=height*s;
        const cx=width*(broll.x??.76),cy=height*(broll.y??.24);
        const left=Math.max(0,Math.min(width-w,cx-w/2));
        const top=Math.max(0,Math.min(height-h,cy-h/2));
        context.save();
        roundedPath(context,left,top,w,h,Math.min(16,w*.06));
        context.clip();
        drawCoverImage(context,visual,left,top,w,h);
        context.restore();
      }
    }
    for(const layer of visualLayers){
      if(time<layer.start || time>=layer.end) continue;
      const alpha=mediaOpacityAt(layer,time);
      if(alpha<=0) continue;
      let visual:(CanvasImageSource & {width:number;height:number})|undefined=brollBitmaps.get(layer.id);
      if(!visual){
        const entry=brollVideos.get(layer.id);
        if(entry){
          const offset=Math.max(0,time-layer.start+layer.offset);
          visual=await overlayFrame(entry,offset);
        }
      }
      if(!visual) continue;
      const g=mediaLayerGeometry(layer,width,height,visual.width,visual.height);
      if(layer.mode==='cutaway' && layer.fit==='contain'){
        context.save();
        context.globalAlpha=alpha;
        context.fillStyle='#000';
        context.fillRect(0,0,width,height);
        context.restore();
      }
      context.save();
      context.globalAlpha=alpha;
      const cx=g.dx+g.dw/2, cy=g.dy+g.dh/2;
      context.translate(cx,cy);
      if(g.rotation) context.rotate((g.rotation*Math.PI)/180);
      if(g.flipX || g.flipY) context.scale(g.flipX?-1:1,g.flipY?-1:1);
      context.translate(-cx,-cy);
      if(g.radius>0){
        roundedPath(context,g.dx,g.dy,g.dw,g.dh,g.radius);
        context.clip();
      }
      context.drawImage(visual,g.sx,g.sy,g.sw,g.sh,g.dx,g.dy,g.dw,g.dh);
      context.restore();
    }

    if(hasMask && behindCues.length){
      advanceCueCursor(behindCues,renderBehindCursor,time);
      let drewBehind=false;
      for(let i=renderBehindCursor.index;i<behindCues.length && behindCues[i].caption.start<=time;i++){
        const item=behindCues[i];
        if(time<item.caption.end){
          drawCue(item,time);
          drewBehind=true;
        }
      }
      if(drewBehind) await drawForegroundSubject(sample,time);
    }

    if(frontCues.length){
      advanceCueCursor(frontCues,renderFrontCursor,time);
      for(let i=renderFrontCursor.index;i<frontCues.length && frontCues[i].caption.start<=time;i++){
        const item=frontCues[i];
        if(time<item.caption.end) drawCue(item,time);
      }
    }
    return canvas;
  };

  const mute=settings.omitAudio || (clip?.muted && !audioLayers.length);
  const volume=(clip?.volume??100)/100;
  const needsCustomAudio=Boolean(!mute && (audioLayers.length || replacementAudio || settings.cleanAudio || Math.abs(volume-1)>.005 || Math.abs(speed-1)>.005));
  const hasVisualEdits=transformed || filter!=='none' || drawX!==0 || drawY!==0 ||
    drawWidth!==width || drawHeight!==height || legacyBrolls.length>0 || visualLayers.length>0;
  const canPassPlainSample=(sample:VideoSample)=>
    !hasVisualEdits &&
    !sample.hasAlpha &&
    sample.rotation===0 &&
    !sample.flip &&
    sample.codedWidth===width &&
    sample.codedHeight===height &&
    sample.squarePixelWidth===width &&
    sample.squarePixelHeight===height &&
    sample.visibleRect.left===0 &&
    sample.visibleRect.top===0;
  const canReuseComposed=(previous:number,time:number)=>{
    if(hasMask || legacyBrolls.length || visualLayers.length) return false;
    if(effects?.some(effect=>effect.strength>0 && effect.start<=time && effect.end>previous)) return false;
    if(!frontCues.length) return true;
    advanceCueCursor(frontCues,reuseCueCursor,previous);
    const crosses=(boundary:number)=>previous<boundary && boundary<=time;
    for(let i=reuseCueCursor.index;i<frontCues.length && frontCues[i].caption.start<=time;i++){
      const cue=frontCues[i];
      if(cue.caption.end<=previous) continue;
      if(cue.heroLayout){
        if(!isHeroStackCueSettled(cue.heroLayout,cue.caption,resolveHeroStackSettings(cue.style.heroStack),previous,time)) return false;
        continue;
      }
      if(crosses(cue.caption.start) || crosses(cue.caption.end)) return false;
      if(cue.words.some(word=>crosses(word.start) || crosses(word.end))) return false;
      if(staticCues.has(cue)) continue;
      // Allow settled kinetic/template cues (colorSweep, smoothRise, springPop, heroEmphasis, editorialRise)
      // to reuse duplicate CFR frames once their entrance/word animations have finished.
      const s=cue.style;
      if(s.appearance==='liquidGlass' || s.decoration==='inkLoop' || s.displayLayout?.startsWith('stack')) return false;
      if(s.transitionHold==='pulse' || s.transitionHold==='float') return false;
      const transWin=Math.max(s.transitionDuration??.25,.25);
      if(s.transitionIn && s.transitionIn!=='none' && previous<cue.caption.start+transWin) return false;
      if(s.transitionOut && s.transitionOut!=='none' && time>cue.caption.end-transWin-.05) return false;
      if(s.templateId) return false;
      const animWin=s.appearance==='editorialRise'?(s.risingWords?.duration??s.transitionDuration??.4)+.02:.26;
      const wordList=cue.caption.words??cue.words;
      if(wordList.some(word=>{
        if(word.style?.motionHold==='pulse' || word.style?.motionHold==='float') return true;
        if(word.style?.motionIn || word.style?.motionOut || word.style?.emoji){
          if(previous<word.start+.25 || time>word.end-.25) return true;
        }
        return previous>=word.start && previous<word.start+animWin;
      })) return false;
    }
    return true;
  };

  const exportStartMs=performance.now();
  let encodedVideoFrames=0;
  let progressUnits=0;
  let bytesWritten=0;
  let lastHeartbeatMs=0;
  let lastHeartbeatStage:ExportFailureStage|undefined;
  const emitHeartbeat=(force=false)=>{
    const now=performance.now();
    if(!force && lastHeartbeatStage===diag.stage && now-lastHeartbeatMs<350) return;
    lastHeartbeatMs=now;
    lastHeartbeatStage=diag.stage;
    send({heartbeat:{stage:diag.stage,frames:progressUnits,bytesWritten,codec:diag.codec}});
  };
  let output:Output|undefined;
  let rawWriter:WritableStreamDefaultWriter<StreamTargetChunk>|undefined;
  let outputStarted=false;
  let closingForFinalize=false;

  try {
    signal.throwIfAborted();
    diag.stage='configure';
    let copyVideoSource:EncodedVideoPacketSource|undefined;
    let copyVideoConfig:VideoDecoderConfig|undefined;
    let copyVideoStart:import('mediabunny').EncodedPacket|null=null;
    let videoSource:VideoSampleSource|undefined;
    let decoderAcceleration:HardwareAcceleration=forcedHardwareAcceleration ?? 'no-preference';
    if(!disableVideoPassthrough && !hasVisualEdits && allCues.length===0 && Math.abs(speed-1)<=0.005 && width===sourceWidth && height===sourceHeight){
      const [vCodec,vRot,vFlip]=await Promise.all([picture.getCodec(),picture.getRotation(),picture.getFlip()]);
      if(vCodec==='avc' && vRot===0 && !vFlip){
        const measuredFps=measuredSourceFps || sourceFps || 0;
        const fpsMatches=frameRate===undefined || (measuredFps>0 && Math.abs(frameRate-measuredFps)<=0.25);
        if(fpsMatches){
          const vDecCfg=await picture.getDecoderConfig();
          if(vDecCfg){
            const vSink=new EncodedPacketSink(picture);
            const firstKey=await vSink.getKeyPacket(0,{verifyKeyPackets:true}) ?? await vSink.getFirstKeyPacket({verifyKeyPackets:true});
            if(firstKey){
              copyVideoSource=new EncodedVideoPacketSource('avc');
              copyVideoConfig=vDecCfg;
              copyVideoStart=firstKey;
              diag.codec=vDecCfg.codec || sourceCodecName;
            }
          }
        }
      }
    }

    // Step 1 pre-export verification: check free storage, exact VideoDecoder/VideoEncoder support, and AudioEncoder/AAC fallback before opening OPFS writable streams.
    const requiredBytes=estimatedExportBytes({
      width,
      height,
      duration,
      speed,
      quality:settings.quality,
      hasAudio:!mute,
      sourceBytes:request.file.size,
      isPassthrough:Boolean(copyVideoSource),
    });
    const spaceCheck=await checkExportStorageSpace(requiredBytes);
    if(!spaceCheck.ok) throw new WorkerStageError(spaceCheck.message,'low-storage','configure');

    if(!copyVideoSource){
      const decConfig=await picture.getDecoderConfig();
      if(!decConfig || !decConfig.codec){
        throw new WorkerStageError('Could not read this video track codec configuration. Try converting the file to a standard H.264 MP4.','unreadable-source','configure',sourceCodecName);
      }
      const [decCheck,encCheck]=await Promise.all([
        probeVideoDecoderSupport(decConfig,undefined,forcedHardwareAcceleration),
        probeVideoEncoderSupport({width,height,fps:targetFps,quality:settings.quality,forcedHardwareAcceleration}),
      ]);
      if(!decCheck.supported){
        const decUnrecoverable=!forcedHardwareAcceleration || forcedHardwareAcceleration==='prefer-software';
        throw new WorkerStageError(
          decCheck.message,
          decUnrecoverable?'unreadable-source':'codec-error',
          'configure',
          decConfig.codec,
          'NotSupportedError',
        );
      }
      if(!encCheck.supported){
        throw new WorkerStageError(
          encCheck.message,
          'codec-error',
          'configure',
          buildAvcCodecCandidates(width,height,targetFps)[0],
          'NotSupportedError',
        );
      }
      decoderAcceleration=decCheck.hardwareAcceleration;
      diag.codec=encCheck.fullCodecString ?? sourceCodecName;
      videoSource=new VideoSampleSource({
        codec:'avc',
        quality:exportQuality[settings.quality],
        keyFrameInterval:2,
        latencyMode:'quality',
        hardwareAcceleration:encCheck.hardwareAcceleration,
        ...(encCheck.fullCodecString?{fullCodecString:encCheck.fullCodecString}:{}),
        ...(encCheck.omitEncoderFramerate?{onEncoderConfig(config){delete config.framerate;}}:{}),
      });
    }

    let copyAudioSource:EncodedAudioPacketSource|undefined;
    let copyAudioConfig:AudioDecoderConfig|undefined;
    let sampleAudioSource:AudioSampleSource|undefined;
    let passthroughAudioTrack:import('mediabunny').InputAudioTrack|undefined;
    if(!mute){
      if(needsCustomAudio){
        const desiredSr=audioLayers.length?48000:(audio?.sampleRate || 48000);
        const desiredCh=audioLayers.length?2:Math.max(1,Math.min(2,audio?.numberOfChannels || 1));
        const aacSupport=await ensureAacAudioEncoderSupport({sampleRate:desiredSr,numberOfChannels:desiredCh});
        if(!aacSupport.supported) throw new WorkerStageError(aacSupport.message,'audio-unsupported','configure','mp4a.40.2');
        sampleAudioSource=new AudioSampleSource({
          codec:'aac',
          quality:new Quality('high'),
          ...(desiredSr!==aacSupport.sampleRate?{transform:{sampleRate:aacSupport.sampleRate}}:{}),
        });
      } else if(audio){
        const aCodec=await audio.getCodec();
        const aDecCfg=aCodec==='aac'?await audio.getDecoderConfig():null;
        if(aCodec==='aac' && aDecCfg){
          copyAudioSource=new EncodedAudioPacketSource('aac');
          copyAudioConfig=aDecCfg;
        } else if(await audio.canDecode()){
          const srcSr=audio.sampleRate || 48000;
          const srcCh=Math.max(1,Math.min(2,audio.numberOfChannels || 2));
          const aacSupport=await ensureAacAudioEncoderSupport({sampleRate:srcSr,numberOfChannels:srcCh});
          if(!aacSupport.supported) throw new WorkerStageError(aacSupport.message,'audio-unsupported','configure','mp4a.40.2');
          sampleAudioSource=new AudioSampleSource({
            codec:'aac',
            quality:new Quality('high'),
            ...(srcSr!==aacSupport.sampleRate?{transform:{sampleRate:aacSupport.sampleRate}}:{}),
          });
          passthroughAudioTrack=audio;
        }
      }
    }

    const rawWritable=await destination.createWritable();
    rawWriter=rawWritable.getWriter();
    const meteredWritable=new WritableStream<StreamTargetChunk>({
      async write(chunk){
        await rawWriter!.write(chunk);
        bytesWritten=Math.max(bytesWritten,chunk.position+chunk.data.byteLength);
        emitHeartbeat();
      },
      async close(){
        if(closingForFinalize){
          diag.stage='finalize';
          emitHeartbeat(true);
        }
        await rawWriter!.close();
      },
      async abort(reason){
        await rawWriter!.abort(reason).catch(()=>{});
      },
    });
    const target=new StreamTarget(meteredWritable,{chunked:true,chunkSize:4*1024*1024});
    output=new Output({format:new Mp4OutputFormat({fastStart:false}),target});
    if(copyVideoSource) output.addVideoTrack(copyVideoSource);
    else if(videoSource) output.addVideoTrack(videoSource,frameRate?{frameRate}:undefined);
    if(copyAudioSource) output.addAudioTrack(copyAudioSource);
    else if(sampleAudioSource) output.addAudioTrack(sampleAudioSource);

    await output.start();
    outputStarted=true;
    emitHeartbeat(true);
    send({progress:{stage:'rendering',percent:0}});

    const runAbort=new AbortController();
    const onAbort=()=>runAbort.abort();
    signal.addEventListener('abort',onAbort,{once:true});

    const videoDuration=Math.min(duration,(await picture.computeDuration().catch(()=>duration))||duration);
    const outDuration=videoDuration/speed;
    const safeFps=Math.max(1,frameRate??(sourceFps||30));
    const maxVideoPct=needsCustomAudio?88:98;
    let lastPercent=-1;
    let latestVideoOutTime=0;
    let videoDone=false;
    const audioWaiters:Array<()=>void>=[];
    const wakeAudio=()=>{
      if(!audioWaiters.length) return;
      const list=audioWaiters.splice(0);
      for(const fn of list) fn();
    };
    const waitForVideoLead=async(audioTs:number)=>{
      while(!videoDone && !runAbort.signal.aborted && audioTs>latestVideoOutTime+2.0){
        await new Promise<void>(resolve=>{
          const onAbortWait=()=>{
            const idx=audioWaiters.indexOf(done);
            if(idx>=0) audioWaiters.splice(idx,1);
            resolve();
          };
          const done=()=>{
            runAbort.signal.removeEventListener('abort',onAbortWait);
            resolve();
          };
          audioWaiters.push(done);
          runAbort.signal.addEventListener('abort',onAbortWait,{once:true});
        });
      }
      runAbort.signal.throwIfAborted();
    };
    const reportVideoProgress=(outTime:number)=>{
      if(outTime>latestVideoOutTime){
        latestVideoOutTime=outTime;
        wakeAudio();
      }
      const pct=Math.min(maxVideoPct,Math.max(0,Math.floor((outTime/Math.max(0.001,outDuration))*maxVideoPct)));
      if(pct>lastPercent){lastPercent=pct;send({progress:{stage:'rendering',percent:pct}});}
    };

    const pumpVideo=async()=>{
      try {
        if(copyVideoSource && copyVideoConfig && copyVideoStart){
          const sink=new EncodedPacketSink(picture);
          const meta:EncodedVideoChunkMetadata={decoderConfig:copyVideoConfig};
          let sentMeta=false;
          const iter=sink.packets(copyVideoStart);
          try {
            for await(const packet of iter){
              runAbort.signal.throwIfAborted();
              if(packet.timestamp<copyVideoStart.timestamp) continue;
              await copyVideoSource.add(packet,sentMeta?undefined:meta);
              sentMeta=true;
              progressUnits++;
              diag.stage='rendering';
              emitHeartbeat();
              reportVideoProgress(packet.timestamp);
            }
            copyVideoSource.close();
          } catch(error){
            runAbort.abort();
            throw error;
          } finally {
            await iter.return?.(undefined).catch(()=>{});
          }
          return;
        }
        if(!videoSource) return;
        const sampleSink=new VideoSampleSink(picture,{hardwareAcceleration:decoderAcceleration});
        const iter=sampleSink.samples(0,duration);
        let current:VideoSample|null=null;
        let next:VideoSample|null=null;
        let cachedComposed:VideoSample|null=null;
        let cachedSrcTime=-1;
        let exhausted=false;
        const pull=async():Promise<VideoSample|null>=>{
          if(exhausted) return null;
          const step=await iter.next();
          if(step.done){exhausted=true;return null;}
          progressUnits++;
          emitHeartbeat();
          return step.value;
        };
        try {
          if(frameRate!==undefined){
            // Streaming 1-frame lookahead resampler: decodes every source frame at most once,
            // passes plain frames straight to WebCodecs, and reuses composed GPU frames across repeated ticks.
            current=await pull();
            while(current && current.timestamp+current.duration<=0){
              const candidate=await pull();
              if(!candidate) break;
              current.close();
              current=candidate;
            }
            if(current){
              const step=1/frameRate;
              const totalTicks=Math.max(1,Math.ceil(outDuration*frameRate-1e-6));
              for(let k=0;k<totalTicks;k++){
                runAbort.signal.throwIfAborted();
                const outTime=k/frameRate;
                if(k>0 && outTime>=outDuration-1e-6) break;
                const srcTime=outTime*speed;
                const outDur=Math.min(step,Math.max(1e-4,outDuration-outTime));
                const nextBucketEnd=(outTime+step)*speed-1e-5;
                while(true){
                  if(!next && !exhausted) next=await pull();
                  if(!next || next.timestamp>=nextBucketEnd) break;
                  current.close();
                  cachedComposed?.close();
                  cachedComposed=null;
                  current=next;
                  next=null;
                }
                if(canPassPlainSample(current) && !hasActiveCueAt(allCues,plainCueCursor,srcTime)){
                  cachedComposed?.close();
                  cachedComposed=null;
                  current.setTimestamp(outTime);
                  current.setDuration(outDur);
                  await videoSource.add(current);
                } else if(cachedComposed && canReuseComposed(cachedSrcTime,srcTime)){
                  cachedComposed.setTimestamp(outTime);
                  cachedComposed.setDuration(outDur);
                  await videoSource.add(cachedComposed);
                } else {
                  await renderFrame(current,srcTime);
                  cachedComposed?.close();
                  const followingBucketEnd=(outTime+2*step)*speed-1e-5;
                  const keepForReuse=!hasMask && !legacyBrolls.length && !visualLayers.length &&
                    (k+1<totalTicks) && (!next || next.timestamp>=followingBucketEnd);
                  const composedSample=new VideoSample(canvas,{timestamp:outTime,duration:outDur});
                  if(keepForReuse){
                    cachedComposed=composedSample;
                    cachedSrcTime=srcTime;
                    await videoSource.add(cachedComposed);
                  } else {
                    cachedComposed=null;
                    try {await videoSource.add(composedSample);}
                    finally {composedSample.close();}
                  }
                }
                encodedVideoFrames++;
                progressUnits++;
                diag.stage='rendering';
                emitHeartbeat();
                reportVideoProgress(outTime);
              }
            }
          } else {
            // Source FPS streaming path: zero resampling overhead, GPU passthrough on plain frames.
            let lastEmittedOutTime=-Infinity;
            while(true){
              runAbort.signal.throwIfAborted();
              const sample=await pull();
              if(!sample) break;
              try {
                const rawEnd=sample.timestamp+(sample.duration>0?sample.duration:1/safeFps);
                if(rawEnd<=0) continue;
                const srcTime=Math.max(0,sample.timestamp);
                let outTime=srcTime/speed;
                if(outTime<=lastEmittedOutTime) outTime=lastEmittedOutTime+1e-4;
                lastEmittedOutTime=outTime;
                const rawDur=sample.timestamp<0?rawEnd:(sample.duration>0?sample.duration:1/safeFps);
                const outDur=Math.max(1e-4,rawDur/speed);
                if(canPassPlainSample(sample) && !hasActiveCueAt(allCues,plainCueCursor,srcTime)){
                  sample.setTimestamp(outTime);
                  sample.setDuration(outDur);
                  await videoSource.add(sample);
                } else {
                  await renderFrame(sample,srcTime);
                  const composedSample=new VideoSample(canvas,{timestamp:outTime,duration:outDur});
                  try {await videoSource.add(composedSample);}
                  finally {composedSample.close();}
                }
                encodedVideoFrames++;
                progressUnits++;
                diag.stage='rendering';
                emitHeartbeat();
                reportVideoProgress(outTime);
              } finally {
                sample.close();
              }
            }
          }
          videoSource.close();
        } catch(error){
          runAbort.abort();
          throw error;
        } finally {
          cachedComposed?.close();
          current?.close();
          next?.close();
          await iter.return?.(undefined).catch(()=>{});
        }
      } finally {
        videoDone=true;
        wakeAudio();
      }
    };

    const pumpDirectAudio=async()=>{
      if(copyAudioSource && copyAudioConfig && audio){
        const sink=new EncodedPacketSink(audio);
        const startPacket=await sink.getKeyPacket(0,{verifyKeyPackets:true}) ?? await sink.getFirstKeyPacket({verifyKeyPackets:true});
        const meta:EncodedAudioChunkMetadata={decoderConfig:copyAudioConfig};
        let sentMeta=false;
        let lastAudioTs=-Infinity;
        if(startPacket){
          const iter=sink.packets(startPacket);
          try {
            for await(const packet of iter){
              runAbort.signal.throwIfAborted();
              if(packet.timestamp>=duration) break;
              if(packet.timestamp<lastAudioTs) continue;
              // Pace audio within 2s of video so Mediabunny's MP4 interleaver never buffers 15 min of AAC in RAM.
              await waitForVideoLead(packet.timestamp);
              lastAudioTs=packet.timestamp;
              await copyAudioSource.add(packet,sentMeta?undefined:meta);
              sentMeta=true;
            }
          } catch(error){
            runAbort.abort();
            throw error;
          } finally {
            await iter.return?.(undefined).catch(()=>{});
          }
        }
        copyAudioSource.close();
      } else if(sampleAudioSource && passthroughAudioTrack){
        const aSink=new AudioSampleSink(passthroughAudioTrack);
        const iter=aSink.samples(0,duration);
        try {
          for await(const aSample of iter){
            try {
              runAbort.signal.throwIfAborted();
              if(aSample.timestamp+aSample.duration<=0) continue;
              if(aSample.timestamp<0) aSample.setTimestamp(0);
              await waitForVideoLead(aSample.timestamp);
              await sampleAudioSource.add(aSample);
            } finally {
              aSample.close();
            }
          }
        } catch(error){
          runAbort.abort();
          throw error;
        } finally {
          await iter.return?.(undefined).catch(()=>{});
        }
        sampleAudioSource.close();
      }
    };

    try {
      const audioProgress=()=>{progressUnits++;emitHeartbeat();};
      if(needsCustomAudio){
        await pumpVideo();
        runAbort.signal.throwIfAborted();
        if(sampleAudioSource && audioLayers.length){
          const sr=48000;
          let pcm:Float32Array[]=[new Float32Array(Math.ceil(duration*sr)),new Float32Array(Math.ceil(duration*sr))];
          if(!clip?.muted){
            using alternate=replacementAudio?new Input({source:new BlobSource(replacementAudio),formats:ALL_FORMATS}):undefined;
            await mixTrack(alternate??input,pcm,sr,0,0,duration,volume,false,0,0,audioProgress);
            if(settings.cleanAudio) cleanSpeechPcm(pcm,sr);
          }
          for(const layer of audioLayers){
            runAbort.signal.throwIfAborted();
            const blob=clipperAssetMap.get(layer.id);
            if(!blob) throw new WorkerStageError('Could not find audio “'+layer.name+'”.','unreadable-source','open');
            using added=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
            await mixTrack(added,pcm,sr,layer.offset,layer.start,Math.min(layer.end,duration)-layer.start,layer.volume??.6,layer.kind==='audio',layer.fadeIn??0,layer.fadeOut??0,audioProgress);
          }
          if(Math.abs(speed-1)>.005) pcm=timeStretchPcm(pcm,sr,speed);
          await encodeMixedTrack(sampleAudioSource,pcm,sr,audioProgress);
          sampleAudioSource.close();
        } else if(sampleAudioSource){
          let repInput:Input|undefined;
          try {
            const activeInput=replacementAudio?(repInput=new Input({source:new BlobSource(replacementAudio),formats:ALL_FORMATS})):input;
            const activeTrack=await activeInput.getPrimaryAudioTrack();
            if(activeTrack && (await activeTrack.canDecode())){
              const sr=activeTrack.sampleRate || 48000;
              const numCh=Math.max(1,Math.min(2,activeTrack.numberOfChannels || 1));
              const aSink=new AudioSampleSink(activeTrack);
              const aIter=aSink.samples(0,duration);
              const chunks:Float32Array[][]=[];
              try {
                for await (const aSample of aIter){
                  try {
                    runAbort.signal.throwIfAborted();
                    const frames=aSample.numberOfFrames;
                    const chCount=Math.min(numCh,aSample.numberOfChannels);
                    const chBufs=Array.from({length:numCh},()=>new Float32Array(frames));
                    for(let c=0;c<chCount;c++) aSample.copyTo(chBufs[c],{planeIndex:c,format:'f32-planar'});
                    if(chCount===1 && numCh===2) chBufs[1].set(chBufs[0]);
                    chunks.push(chBufs);
                    audioProgress();
                  } finally {
                    aSample.close();
                  }
                }
              } finally {
                await aIter.return?.(undefined).catch(()=>{});
              }
              let pcm=concatChannels(chunks,numCh);
              chunks.length=0;
              if(replacementAudio){
                const targetLen=Math.max(1,Math.round(duration*sr));
                pcm=pcm.map(buf=>{
                  const fitted=new Float32Array(targetLen);
                  fitted.set(buf.subarray(0,targetLen));
                  return fitted;
                });
              }
              if(settings.cleanAudio) cleanSpeechPcm(pcm,sr);
              applyGain(pcm,volume);
              if(Math.abs(speed-1)>.005) pcm=timeStretchPcm(pcm,sr,speed);
              const total=pcm[0]?.length??0;
              const block=1024;
              for(let offset=0;offset<total;offset+=block){
                runAbort.signal.throwIfAborted();
                const count=Math.min(block,total-offset);
                const aOut=new AudioSample({
                  data:packPlanarF32(pcm,offset,count),
                  format:'f32-planar',
                  numberOfChannels:numCh,
                  numberOfFrames:count,
                  sampleRate:sr,
                  timestamp:offset/sr,
                });
                try {await sampleAudioSource.add(aOut);audioProgress();}
                finally {aOut.close();}
              }
            }
            sampleAudioSource.close();
          } finally {
            repInput?.[Symbol.dispose]?.();
          }
        }
      } else {
        await Promise.all([pumpVideo(),pumpDirectAudio()]);
      }
      diag.stage='flush';
      emitHeartbeat(true);
      videoSource?.close();
      copyVideoSource?.close();
      sampleAudioSource?.close();
      copyAudioSource?.close();
      send({progress:{stage:'finalizing',percent:99}});
      closingForFinalize=true;
      await output.finalize();
    } finally {
      signal.removeEventListener('abort',onAbort);
    }
    const file=await destination.getFile();
    if(!file.size) throw new WorkerStageError('The browser produced no MP4 data.','codec-error','finalize',diag.codec,'OperationError');
    const stats:ExportRenderStats={
      sourceCodec:sourceCodecName,
      sourceWidth,
      sourceHeight,
      encodedFrames:encodedVideoFrames,
      elapsedMs:Math.round(performance.now()-exportStartMs),
      isPassthrough:Boolean(copyVideoSource),
    };
    return {video:file,stats};
  } catch(error){
    if(output && outputStarted){
      await output.cancel().catch(()=>{});
    } else if(rawWriter){
      await rawWriter.abort().catch(()=>{});
    }
    throw error;
  } finally {
    canvas.width=0;canvas.height=0;
    if(clipCanvas){clipCanvas.width=0;clipCanvas.height=0;}
    if(clipMaskCanvas){clipMaskCanvas.width=0;clipMaskCanvas.height=0;}
    if(glassCanvas){glassCanvas.width=0;glassCanvas.height=0;}
    if(fgCanvas){fgCanvas.width=0;fgCanvas.height=0;}
    if(alphaCanvas){alphaCanvas.width=0;alphaCanvas.height=0;}
    for(const slot of spritePool){slot.canvas.width=0;slot.canvas.height=0;}
    spritePool.length=0;
    heroSpriteCache.clear();
    for(const bmp of brollBitmaps.values()) bmp.close();
    for(const entry of brollVideos.values()){
      await entry.frames?.return(undefined).catch(()=>{});
      entry.input[Symbol.dispose]?.();
    }
    maskInput?.[Symbol.dispose]?.();
  }
}

const controller=new AbortController();
worker.onmessage=async({data}:MessageEvent<BrowserExportRequest | {kind:'cancel'}>)=>{
  if(data.kind==='cancel'){controller.abort();return;}
  const diag:RenderDiagnostics={stage:'open'};
  try {
    send(await render(data,controller.signal,diag));
  } catch(error){
    const err=error instanceof Error?error:new Error('Browser media processing failed.');
    if(error instanceof WorkerStageError){
      send({
        error:error.message,
        errorCode:error.code,
        errorName:error.causeName || error.name,
        stage:error.stage,
        codec:error.codec ?? diag.codec,
        mediaInfo:diag.mediaInfo,
      });
      return;
    }
    const isAborted=controller.signal.aborted || err.name==='AbortError';
    const isQuota=err.name==='QuotaExceededError' || /not enough.*storage|quota.*exceeded|no space left|disk full/i.test(err.message);
    const isUnreadable=err.name==='NotReadableError' || (diag.stage==='open' && !isAborted && !isQuota);
    const isFlushError=diag.stage==='finalize' && (/flush/i.test(err.message) || err.name==='EncodingError');
    const stage:ExportFailureStage=isFlushError?'flush':diag.stage;
    const errorCode:ExportErrorCode=isAborted
      ?'cancelled'
      :isQuota
        ?'low-storage'
        :isUnreadable
          ?'unreadable-source'
          :'codec-error';
    const message=isQuota
      ? 'Not enough free browser storage to finish this MP4 export (private/incognito windows limit storage). Free up disk space, use a normal browser window, or lower resolution/quality.'
      : (err.message || 'Browser media processing failed.');
    send({
      error:message,
      errorCode,
      errorName:err.name || 'Error',
      stage,
      codec:diag.codec,
      mediaInfo:diag.mediaInfo,
    });
  }
};
