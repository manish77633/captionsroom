import { spawn } from 'node:child_process';
import { createWriteStream, createReadStream } from 'node:fs';
import { stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { availableParallelism } from 'node:os';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { clipMask, hasVideoTransform, videoGradeValues, type VideoClip } from '../../shared/video-clip.js';
import { glassBackdropMasks, hasBehindSubjectCaptions, subtitleFile, subtitleLayerFile } from '../../shared/subtitles.js';
import type { Editor } from '../../shared/editor.js';

export const videoInputOptions=[
  '-protocol_whitelist','file,pipe',
  '-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm',
];
export const audioInputOptions=[
  '-protocol_whitelist','file,pipe',
  '-format_whitelist','wav,mp3,aac,mov,mp4,m4a,ogg,flac,matroska,webm',
];
export const speechCleanupFilter='highpass=f=75,afftdn=nf=-28:tn=1,acompressor=threshold=0.125:ratio=2.5:attack=12:release=150';

export function transcriptionAudio(lossless:boolean){
  return {name:lossless?'audio.wav':'audio.mp3',args:[
    '-map','0:a:0','-vn','-af','aresample=async=1:first_pts=0','-ac','1','-ar','16000',
    ...(lossless?['-c:a','pcm_s16le']:['-b:a','48k']),
  ]};
}

function gradeFilters(clip?:VideoClip){
  if(!clip?.grade) return '';
  const {brightness,contrast,saturation,sepia}=videoGradeValues(clip.grade);
  const filters:string[]=[];
  if(brightness!==1 || contrast!==1){
    const expression=`(val*${brightness}-127.5)*${contrast}+127.5`;
    filters.push(`lutrgb=r=${expression}:g=${expression}:b=${expression}`);
  }
  function mix(matrix:number[],amount:number){
    const values=matrix.map((value,index)=>value*amount+(index%4===0?1-amount:0));
    const keys=['rr','rg','rb','gr','gg','gb','br','bg','bb'];
    filters.push('colorchannelmixer='+keys.map((key,i)=>key+'='+values[i].toFixed(6)).join(':'));
  }
  if(saturation!==1){
    const steps=saturation>2?2:1;
    for(let i=0;i<steps;i++) mix([.213,.715,.072,.213,.715,.072,.213,.715,.072],1-saturation**(1/steps));
  }
  if(sepia) mix([.393,.769,.189,.349,.686,.168,.272,.534,.131],sepia);
  return filters.length?','+filters.join(','):'';
}

function videoGraph(clip:VideoClip,width:number,height:number,subtitles:string,frameScale:string){
  const {x,y,w,h,radius,feather}=clipMask(clip,width,height);
  const filters:string[]=[];
  let mask='';
  if(clip.left || clip.right || clip.top || clip.bottom || feather || radius){
    const dx=`abs(X-${x+w/2})-${w/2-radius}`,dy=`abs(Y-${y+h/2})-${h/2-radius}`;
    const distance=`hypot(max(${dx},0),max(${dy},0))+min(max(${dx},${dy}),0)-${radius}`;
    const alpha=feather?`255*clip(-(${distance})/${feather},0,1)`:`255*lte(${distance},0)`;
    mask=`nullsrc=s=${width}x${height},trim=end_frame=1,format=gray,geq=lum='${alpha}'[mask];[clip][mask]alphamerge[masked];`;
  }
  if(clip.flipX) filters.push('hflip');
  if(clip.flipY) filters.push('vflip');
  const zoomWidth=Math.max(2,Math.round(width*clip.zoomX/200)*2);
  const zoomHeight=Math.max(2,Math.round(height*clip.zoomY/200)*2);
  if(zoomWidth!==width || zoomHeight!==height) filters.push(`scale=${zoomWidth}:${zoomHeight},setsar=1`);
  if(clip.rotation){
    const angle=`${clip.rotation}*PI/180`;
    filters.push(`rotate=${angle}:ow=ceil(rotw(${angle})/2)*2:oh=ceil(roth(${angle})/2)*2:fillcolor=black@0`);
  }
  if(clip.opacity!==100) filters.push(`format=rgba,colorchannelmixer=aa=${clip.opacity/100},format=yuva444p`);
  return `[0:V:0]${frameScale},setsar=1${gradeFilters(clip)},split[canvas][clip];[canvas]drawbox=c=black:t=fill[base];${mask}`+
    `[${mask?'masked':'clip'}]format=yuva444p${filters.length?','+filters.join(','):''}[picture];`+
    `[base][picture]overlay=x=(W-w)/2+${width*clip.x/100}:y=(H-h)/2+${height*clip.y/100}:format=auto,${subtitles}[rendered]`;
}

export type ExtraOverlay={
  file:string;start:number;end:number;x:number;y:number;width:number;height:number;kind:'emoji'|'image'|'video';
};
export type RenderExtras={
  subjectMask?:string;
  reframe?:boolean;
  hasBehind?:boolean;
  overlays?:ExtraOverlay[];
};

export async function writeCaptionRenderFiles(directory:string,editor:Editor,width:number,height:number){
  const masks=glassBackdropMasks(editor,width,height);
  const behind=hasBehindSubjectCaptions(editor);
  await Promise.all([
    writeFile(join(directory,'captions.ass'),subtitleFile('ass',editor,width,height),'utf8'),
    ...(behind?[
      writeFile(join(directory,'captions-behind.ass'),subtitleLayerFile('behind',editor,width,height),'utf8'),
      writeFile(join(directory,'captions-front.ass'),subtitleLayerFile('front',editor,width,height),'utf8'),
    ]:[]),
    ...masks.map(({blur,ass})=>writeFile(join(directory,`glass-${blur}.ass`),ass,'utf8')),
  ]);
  return masks.map(mask=>mask.blur);
}

function glassGraph(input:string,blurLevels:number[],subtitles:string,width:number,height:number){
  const segments=blurLevels.map((blur,index)=>{
    const current=index?`[glass${index-1}]`:input;
    const soften=blur>=6
      ? `,scale=${Math.ceil(width/2)}:${Math.ceil(height/2)}:flags=area,gblur=sigma=${blur/2},scale=${width}:${height}:flags=bilinear`
      : blur?`,gblur=sigma=${blur}`:'';
    return `${current}format=gbrp,split=3[base${index}][frost${index}][shape${index}];`+
      `[frost${index}]format=yuv444p,eq=saturation=1.4${soften},format=gbrp[soft${index}];`+
      `[shape${index}]format=yuv444p,drawbox=c=black:t=fill,ass=glass-${blur}.ass,format=gbrp[glassmask${index}];`+
      `[base${index}][soft${index}][glassmask${index}]maskedmerge[glass${index}]`;
  });
  return segments.join(';')+`;[glass${blurLevels.length-1}]${subtitles}[glassRendered]`;
}

export function renderArguments(source:string,width:number,height:number,quality:'standard'|'high'|'maximum',bundledFonts=false,omitAudio=false,cleanAudio=false,clip?:VideoClip,speed=1,blurLevels:number[]=[],replacementAudio?:{file:string;duration:number},outputFps?:number,useNvenc=false,extras?:RenderExtras) {
  const frameScale=extras?.reframe
    ? `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`
    : `scale=${width}:${height}`;
  const crf={standard:24,high:19,maximum:15}[quality];
  const encodePreset={standard:'veryfast',high:'faster',maximum:'fast'}[quality];
  const cpuCount=availableParallelism();
  const encoderThreads=Math.max(1,Math.min(8,cpuCount-1));
  const glassThreads=Math.max(1,Math.min(4,Math.floor(cpuCount/4)));
  const encoder=useNvenc
    ? ['-c:v','h264_nvenc','-preset','p5','-tune','hq','-rc','vbr','-cq',String(crf),'-b:v','0']
    : ['-c:v','libx264','-threads',String(encoderThreads),'-preset',encodePreset,'-crf',String(crf)];
  const fontsSuffix=bundledFonts?':fontsdir=caption-fonts':'';
  const tailFilters=(speed===1?'':`,settb=AVTB,setpts=PTS/${speed}`)+(outputFps?`,fps=${outputFps}`:'');
  const subtitles='ass=captions.ass'+fontsSuffix+tailFilters;
  const audioOff=omitAudio || clip?.muted;
  const replacement=audioOff?undefined:replacementAudio;
  const audioFilters=[replacement?`aresample=async=1:first_pts=0,apad,atrim=duration=${replacement.duration}`:'',
    cleanAudio?speechCleanupFilter:'',clip && clip.volume!==100?`volume=${clip.volume/100}`:'',
    speed===1?'':`aresample=async=1:first_pts=0,atempo=${speed}`].filter(Boolean);
  const transformed=clip && hasVideoTransform(clip);
  const extraOverlays=extras?.overlays??[];
  const useMask=Boolean(extras?.subjectMask && extras?.hasBehind);
  let inputIndex=1;
  const extraInputs:string[]=[];
  if(replacement){extraInputs.push(...audioInputOptions,'-i',replacement.file);inputIndex++;}
  let maskIndex=-1;
  if(useMask && extras?.subjectMask){
    maskIndex=inputIndex++;
    extraInputs.push(...videoInputOptions,'-i',extras.subjectMask);
  }
  const overlayInputs=extraOverlays.map(item=>{
    const idx=inputIndex++;
    if(item.kind==='video') extraInputs.push(...videoInputOptions,'-itsoffset',Math.max(0,item.start).toFixed(3),'-i',item.file);
    else extraInputs.push('-loop','1','-t',Math.max(.1,item.end+.1).toFixed(3),'-i',item.file);
    return {item,idx};
  });
  let picture:string[];
  if(useMask || overlayInputs.length){
    const parts:string[]=[];
    let current='[basePic]';
    if(transformed && clip){
      parts.push(videoGraph(clip,width,height,'null',frameScale).replace('[rendered]','[basePic]'));
    } else {
      parts.push(`[0:V:0]${frameScale},setsar=1${gradeFilters(clip)}[basePic]`);
    }
    if(blurLevels.length){
      parts.push(glassGraph(current,blurLevels,'null',width,height).replace('[glassRendered]','[glassed]'));
      current='[glassed]';
    }
    const brollOverlays=overlayInputs.filter(({item})=>item.kind!=='emoji');
    const emojiInputs=overlayInputs.filter(({item})=>item.kind==='emoji');
    const applyOverlays=(items:typeof overlayInputs,prefix:string)=>{
      items.forEach(({item,idx},n)=>{
        const scaled=`[${prefix}${n}]`,next=`[${prefix}Out${n}]`;
        const w=Math.max(2,Math.round(item.width/2)*2),h=Math.max(2,Math.round(item.height/2)*2);
        const scaleExpr=item.kind==='emoji'
          ? `scale=${Math.max(2,Math.round(item.width))}:${Math.max(2,Math.round(item.height))}`
          : `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`;
        parts.push(`[${idx}:V:0]${scaleExpr},format=rgba${scaled}`);
        const x=Math.round(item.x),y=Math.round(item.y);
        const start=Math.max(0,item.start).toFixed(3),end=Math.max(item.start+.05,item.end).toFixed(3);
        parts.push(`${current}${scaled}overlay=x=${x}:y=${y}:eof_action=pass:shortest=0:enable='between(t,${start},${end})'${next}`);
        current=next;
      });
    };
    applyOverlays(brollOverlays,'br');
    if(useMask){
      parts.push(`${current}split[bgIn][fgSrc]`);
      parts.push(`[bgIn]ass=captions-behind.ass${fontsSuffix}[bgCaps]`);
      parts.push(`[${maskIndex}:V:0]${frameScale},format=gray[fgMask]`);
      parts.push(`[fgSrc]format=rgba[fgRgba]`);
      parts.push(`[fgRgba][fgMask]alphamerge[fgCut]`);
      parts.push(`[bgCaps][fgCut]overlay=0:0:format=auto,ass=captions-front.ass${fontsSuffix}[captioned]`);
      current='[captioned]';
    } else {
      parts.push(`${current}ass=captions.ass${fontsSuffix}[captioned]`);
      current='[captioned]';
    }
    applyOverlays(emojiInputs,'em');
    if(tailFilters){
      parts.push(`${current}${tailFilters.slice(1)}[finalOut]`);
      current='[finalOut]';
    }
    picture=['-filter_complex_threads',String(blurLevels.length?glassThreads:Math.min(2,encoderThreads)),
      '-filter_complex',parts.join(';'),'-map',current];
  } else {
    picture=blurLevels.length?['-filter_complex_threads',String(glassThreads),'-filter_complex',
      (transformed?videoGraph(clip,width,height,'null',frameScale):`[0:V:0]${frameScale},setsar=1${gradeFilters(clip)}[rendered]`)+';'+glassGraph('[rendered]',blurLevels,subtitles,width,height),'-map','[glassRendered]']:
      transformed?['-filter_complex_threads','1','-filter_complex',videoGraph(clip,width,height,subtitles,frameScale),'-map','[rendered]']:
      ['-map','0:V:0','-vf',`${frameScale},setsar=1${gradeFilters(clip)},${subtitles}`];
  }
  return ['-i',source,...extraInputs,...picture,
    ...(audioOff?['-an']:['-map',replacement?'1:a:0':'0:a:0?','-c:a','aac','-b:a',quality==='maximum'?'320k':'192k']),
    ...(!audioOff && audioFilters.length?['-af',audioFilters.join(',')]:[]),
    '-fps_mode','vfr','-enc_time_base','filter',
    ...encoder,
    '-pix_fmt','yuv420p','-movflags','+faststart',
    '-progress','pipe:1','render.mp4'];
}

export function runMedia(program:string,args:string[],cwd:string,signal:AbortSignal,update?:(seconds:number)=>void,
  options?:{killWindowsTree:boolean}) {
  return new Promise<string>((resolve,reject)=>{
    signal.throwIfAborted();
    const killTree=options?.killWindowsTree && process.platform==='win32';
    const child=spawn(program,args,{cwd,signal:killTree?undefined:signal,windowsHide:true,stdio:['ignore','pipe','pipe']});
    const abort=()=>{
      if(!child.pid) return;
      // Windows virtualenv launchers can leave the Python interpreter running.
      const killer=spawn('taskkill',['/pid',String(child.pid),'/t','/f'],{windowsHide:true,stdio:'ignore'});
      killer.on('error',()=>child.kill());
      killer.on('exit',code=>{if(code!==0) child.kill();});
    };
    if(killTree) signal.addEventListener('abort',abort,{once:true});
    let output='', errors='', pending='';
    child.stdout.setEncoding('utf8').on('data',(chunk:string)=>{
      if(!update) output=(output+chunk).slice(0,1_000_000);
      else {
        const lines=(pending+chunk).split('\n');
        pending=lines.pop() || '';
        for(const line of lines) if(line.startsWith('out_time_us=')) {
          const seconds=Number(line.trim().slice(12))/1_000_000;
          if(Number.isFinite(seconds)) update(seconds);
        }
      }
    });
    child.stderr.setEncoding('utf8').on('data',(chunk:string)=>{errors=(errors+chunk).slice(-4096);});
    let spawnError:Error|undefined;
    child.on('error',error=>{spawnError=error;});
    child.on('close',code=>{
      signal.removeEventListener('abort',abort);
      if(signal.aborted) reject(signal.reason);
      else if(spawnError) reject(spawnError);
      else if(code===0) resolve(output);
      else reject(new Error(program+' exited with '+code+' '+errors));
    });
  });
}
export async function download(client:S3Client,bucket:string,key:string,file:string,signal:AbortSignal) {
  const {Body}=await client.send(new GetObjectCommand({Bucket:bucket,Key:key}),{abortSignal:signal});
  await pipeline(Body as Readable,createWriteStream(file),{signal});
}
export async function upload(client:S3Client,bucket:string,key:string,file:string,type:string,signal:AbortSignal,disposition?:string) {
  signal.throwIfAborted();
  const bytes=(await stat(file)).size;
  const controller=new AbortController();
  const stop=()=>controller.abort();
  signal.addEventListener('abort',stop,{once:true});
  try {
    await new Upload({client,abortController:controller,queueSize:2,params:{
      Bucket:bucket,Key:key,Body:createReadStream(file),ContentType:type,ContentLength:bytes,ContentDisposition:disposition,
    }}).done();
    return bytes;
  } finally { signal.removeEventListener('abort',stop); }
}

