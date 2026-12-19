import { spawn } from 'node:child_process';
import { createWriteStream, createReadStream } from 'node:fs';
import { stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { availableParallelism } from 'node:os';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { clipMask, hasVideoTransform, type VideoClip } from '../../shared/video-clip.js';
import { glassBackdropMasks, subtitleFile } from '../../shared/subtitles.js';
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

function videoGraph(clip:VideoClip,width:number,height:number,subtitles:string){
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
  return `[0:V:0]scale=${width}:${height},setsar=1,split[canvas][clip];[canvas]drawbox=c=black:t=fill[base];${mask}`+
    `[${mask?'masked':'clip'}]format=yuva444p${filters.length?','+filters.join(','):''}[picture];`+
    `[base][picture]overlay=x=(W-w)/2+${width*clip.x/100}:y=(H-h)/2+${height*clip.y/100}:format=auto,${subtitles}[rendered]`;
}

export async function writeCaptionRenderFiles(directory:string,editor:Editor,width:number,height:number){
  const masks=glassBackdropMasks(editor,width,height);
  await Promise.all([
    writeFile(join(directory,'captions.ass'),subtitleFile('ass',editor,width,height),'utf8'),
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

export function renderArguments(source:string,width:number,height:number,quality:'standard'|'high'|'maximum',bundledFonts=false,omitAudio=false,cleanAudio=false,clip?:VideoClip,speed=1,blurLevels:number[]=[],replacementAudio?:{file:string;duration:number},outputFps?:number,useNvenc=false) {
  const crf={standard:24,high:19,maximum:15}[quality];
  const encodePreset={standard:'veryfast',high:'faster',maximum:'fast'}[quality];
  const cpuCount=availableParallelism();
  const encoderThreads=Math.max(1,Math.min(8,cpuCount-1));
  const glassThreads=Math.max(1,Math.min(4,Math.floor(cpuCount/4)));
  const encoder=useNvenc
    ? ['-c:v','h264_nvenc','-preset','p5','-tune','hq','-rc','vbr','-cq',String(crf),'-b:v','0']
    : ['-c:v','libx264','-threads',String(encoderThreads),'-preset',encodePreset,'-crf',String(crf)];
  const subtitles='ass=captions.ass'+(bundledFonts?':fontsdir=caption-fonts':'')+(speed===1?'':`,settb=AVTB,setpts=PTS/${speed}`)+
    (outputFps?`,fps=${outputFps}`:'');
  const audioOff=omitAudio || clip?.muted;
  const replacement=audioOff?undefined:replacementAudio;
  const audioFilters=[replacement?`aresample=async=1:first_pts=0,apad,atrim=duration=${replacement.duration}`:'',
    cleanAudio?speechCleanupFilter:'',clip && clip.volume!==100?`volume=${clip.volume/100}`:'',
    speed===1?'':`aresample=async=1:first_pts=0,atempo=${speed}`].filter(Boolean);
  const transformed=clip && hasVideoTransform(clip);
  const picture=blurLevels.length?['-filter_complex_threads',String(glassThreads),'-filter_complex',
    (transformed?videoGraph(clip,width,height,'null'):`[0:V:0]scale=${width}:${height},setsar=1[rendered]`)+';'+glassGraph('[rendered]',blurLevels,subtitles,width,height),'-map','[glassRendered]']:
    transformed?['-filter_complex_threads','1','-filter_complex',videoGraph(clip,width,height,subtitles),'-map','[rendered]']:
    ['-map','0:V:0','-vf',`scale=${width}:${height},setsar=1,${subtitles}`];
  return ['-i',source,...(replacement?[...audioInputOptions,'-i',replacement.file]:[]),...picture,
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

