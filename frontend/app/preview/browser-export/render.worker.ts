/// <reference lib="webworker" />
import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, NullTarget, OggOutputFormat, Output, Quality, StreamTarget, WAVE, WavOutputFormat } from 'mediabunny';
import { captionFontWeight, fontFaces } from '../../../../shared/editor';
import { exportPolicies, renderFrameRate } from '../../../../shared/export-policy';
import { captionRenderBlocks, glassOpacity, glassWordPaint, captionEffectLayers, captionPlayback, captionPlaybackWords, captionPresentation, captionShadow, emphasizedText, outputDimensions, templateDisplayCues, wordPose } from '../../../../shared/subtitles';
import { speechSampleRate, speechWav, maxBrowserMediaSeconds } from '../../../../shared/browser-speech';
import type { BrowserExportRequest, BrowserExportResult } from './client';

import {videoFilter} from '../../../../shared/video-clip';

const worker=self as DedicatedWorkerGlobalScope;
const send=(result:BrowserExportResult)=>worker.postMessage(result);
const exportQuality={standard:new Quality('medium'),high:new Quality('high'),maximum:new Quality('very-high')};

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

async function render(request:BrowserExportRequest){
  using input=new Input({source:new BlobSource(request.file),formats:ALL_FORMATS});
  const [picture,audio]=await Promise.all([input.getPrimaryVideoTrack(),input.getPrimaryAudioTrack()]);
  const duration=await input.computeDuration([picture,audio].filter(track=>track!==null));
  if(!Number.isFinite(duration) || duration<=0 || duration>maxBrowserMediaSeconds+.001){
    throw new Error('Choose media up to 15 minutes long.');
  }
  if(request.kind==='speech' || request.kind==='transcription'){
    if(!audio || !(await audio.canDecode())) throw new Error('This browser cannot read an audio track from this file.');
    const wav=request.kind==='transcription' && request.file.type==='audio/wav'?request.file:await extractSpeech(input,duration);
    if(request.kind==='speech') return wav;
    using speech=new Input({source:new BlobSource(wav),formats:[WAVE]});
    const target=new BufferTarget();
    const output=new Output({format:new OggOutputFormat(),target});
    const encode=await Conversion.init({input:speech,output,audio:{codec:'opus',sampleRate:48000,quality:new Quality({bitrate:32000})},showWarnings:false});
    if(!encode.isValid || encode.discardedTracks.length) throw new Error('This browser cannot compress speech into Opus audio.');
    await encode.execute();
    if(!target.buffer) throw new Error('The browser produced no compressed speech audio.');
    return new Blob([target.buffer],{type:'audio/ogg'});
  }
  if(!picture || !(await picture.canDecode()) || typeof VideoEncoder==='undefined' || typeof OffscreenCanvas==='undefined'){
    throw new Error('This browser cannot decode or encode the selected video with WebCodecs.');
  }
  const [sourceWidth,sourceHeight]=await Promise.all([picture.getDisplayWidth(),picture.getDisplayHeight()]);
  if(request.kind==='proxy'){
    const scale=Math.min(1,640/Math.max(sourceWidth,sourceHeight));
    const [width,height]=[sourceWidth,sourceHeight].map(value=>Math.max(2,Math.round(value*scale/2)*2));
    const target=new BufferTarget();
    const output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target});
    const proxy=await Conversion.init({input,output,tracks:'primary',trim:{start:0},
      video:{codec:'avc',width,height,fit:'fill',quality:new Quality('low'),frameRate:duration>60?24:30,
        keyFrameInterval:2,allowTransformationMetadata:false},
      audio:{codec:'aac'},showWarnings:false});
    if(!proxy.isValid || proxy.discardedTracks.length) throw new Error('A lower-resolution preview is unavailable for this clip.');
    await proxy.execute();
    return new Blob([target.buffer!],{type:'video/mp4'});
  }
  if(request.kind!=='export') throw new Error('Unknown browser media operation.');
  const {settings,editor,maxSeconds,tier,destination}=request;
  if(duration>maxSeconds+.001) throw new Error('The source exceeds your plan’s clip length.');
  const policy=exportPolicies[tier];
  const [width,height]=outputDimensions(sourceWidth,sourceHeight,settings.resolution,policy.maxShortEdge);
  const sourceFps=settings.fps==='source'?(await picture.computePacketStats(180)).averagePacketRate:0;
  const frameRate=renderFrameRate(settings.fps,sourceFps,policy.maxFps);
  const filter=videoFilter(editor.video?.grade);
  const canvas=new OffscreenCanvas(width,height);
  const context=canvas.getContext('2d',{alpha:false});
  if(!context) throw new Error('The browser could not create the caption canvas.');
  if(filter!=='none' && !('filter' in context)) throw new Error('This browser cannot export video filters.');
  const layouts=captionRenderBlocks(editor.style,editor.captions,duration).flatMap(cue=>templateDisplayCues(editor.style,cue).map(caption=>({caption,
    layout:captionPresentation(editor.style,caption,width,height)})));
  const faces=new Map<string,FontFace>();
  function font(style:typeof editor.style,size:number,active=false){
    const family=(active && style.highlightColor && style.emphasisFont)||style.font;
    const weight=captionFontWeight(style,family,active);
    const italic=style.italic;
    const stem=family.replaceAll(' ','');
    const face=fontFaces[weight].replaceAll(' ','');
    const suffix=family.startsWith('DejaVu')?(italic?(family==='DejaVu Serif'?'Italic':'Oblique'):''):'Italic';
    const hasItalic=italic && !['Noto Sans Devanagari','Anton','Archivo Black','Bangers','Bebas Neue'].includes(family);
    const name=family.startsWith('DejaVu')?(weight>=600?'Bold':'')+(hasItalic?suffix:'')
      :hasItalic?(weight===400?'Italic':face+'Italic'):face;
    const file=stem+(name?'-'+name:'')+'.ttf';
    const key=`${family}/${weight}/${italic}`;
    if(!faces.has(key)) faces.set(key,new FontFace(family,`url(/caption-fonts/${file})`,{weight:String(weight),style:italic?'italic':'normal'}));
    return `${italic?'italic ':''}${weight} ${size}px "${family}", "Noto Sans Devanagari"`;
  }
  for(const {layout:{style,fontSize}} of layouts){font(style,fontSize);font(style,fontSize,true);}
  await Promise.all([...faces.values()].map(async face=>worker.fonts.add(await face.load())));
  for(const weight of [400,700]){
    const face=new FontFace('Noto Sans Devanagari',`url(/caption-fonts/NotoSansDevanagari-${weight===700?'Bold':'Regular'}.ttf)`,{weight:String(weight)});
    worker.fonts.add(await face.load());
  }
  const cues=layouts.map(({caption,layout})=>({...layout,caption,words:captionPlaybackWords(caption,layout.style),
    effects:captionEffectLayers(layout.style,height),shadowStyle:captionShadow(layout.style,height),
    normalFont:font(layout.style,layout.fontSize),activeFont:font(layout.style,layout.fontSize*(layout.style.emphasisScale??1),true)}));
  const measureLines=(item:typeof cues[number],paint:ReturnType<typeof captionPlayback>)=>{
    const {style,fontSize,lineHeight}=item;
    const anchor=style.alignment==='center'?.5:style.alignment==='right'?1:0;
    return paint.lines.map((line,index)=>{
      context.font=item.normalFont;
      const gap=context.measureText(' ').width;
      let advance=0;
      const runs=line.map((run,wordIndex)=>{
        const active=run.index===paint.current && Boolean(style.highlightColor);
        const text=active?emphasizedText(run.text,style):run.text;
        context.font=active?item.activeFont:item.normalFont;
        const width=context.measureText(text).width;
        const pose=wordPose(style.arc??0,0,wordIndex,line.length,fontSize);
        const positioned={...run,text,active,width,offset:advance,pose};
        advance+=width+gap;
        return positioned;
      });
      return {runs,width:Math.max(0,advance-gap),left:-Math.max(0,advance-gap)*anchor,
        center:(index-(paint.lines.length-1)/2)*lineHeight};
    });
  };
  let textLayout:{cue:number;word:number;lines:ReturnType<typeof measureLines>}|undefined;
  let cursor=0;
  const target=new StreamTarget(await destination.createWritable(),{chunked:true,chunkSize:1024*1024});
  const output=new Output({format:new Mp4OutputFormat({fastStart:false}),target});
  try {
    const mute=settings.omitAudio || editor.video?.muted;
    const conversion=await Conversion.init({input,output,tracks:'primary',trim:{start:0},
      video:{codec:'avc',quality:exportQuality[settings.quality],width,height,fit:'fill',frameRate,allowTransformationMetadata:false,
        process(sample){
          if(filter!=='none') context.filter=filter;
          sample.draw(context,0,0,width,height);
          if(filter!=='none') context.filter='none';
          const time=sample.timestamp;
          while(cursor<cues.length && time>=cues[cursor].caption.end) cursor++;
          const item=cues[cursor];
          if(!item || time<item.caption.start) return canvas;
          const {caption,words,style,fontSize,lineHeight,letterSpacing,stroke,x,y}=item;
          const paint=captionPlayback(caption,style,item.lines,words,time,height);
          context.save();
          context.translate(x+paint.offsetX,y+paint.offset);
          context.scale(paint.scale,paint.scale);
          context.textBaseline='middle';
          context.letterSpacing=`${letterSpacing}px`;
          const shadow=item.shadowStyle;
          if(!textLayout || textLayout.cue!==cursor || textLayout.word!==paint.current){
            textLayout={cue:cursor,word:paint.current,lines:measureLines(item,paint)};
          }
          const glass=style.appearance==='liquidGlass'?style.glass:null;
          const opacity=style.opacity*(glass?glassOpacity(caption,glass,time):paint.opacity);
          if(glass && textLayout.lines.length){
            const pad=fontSize*glass.paddingX;
            const left=Math.min(...textLayout.lines.map(line=>line.left))-pad;
            const w=Math.max(...textLayout.lines.map(line=>line.width))+2*pad;
            const h=lineHeight*textLayout.lines.length+2*fontSize*glass.paddingY;
            const top=-h/2;
            const color=(strength:number)=>glass.color+Math.round(255*Math.min(1,glass.opacity*strength)).toString(16).padStart(2,'0');
            context.save();
            context.globalAlpha=opacity;
            context.beginPath();
            context.roundRect(left,top,w,h,glass.radius*fontSize);
            context.save();
            context.clip();
            // Sample only the padded area behind the caption, before drawing any text.
            const margin=glass.blur*3;
            const dx=left-margin,dy=top-margin,dw=w+2*margin,dh=h+2*margin;
            context.filter=`blur(${glass.blur}px) saturate(1.4)`;
            context.drawImage(canvas,x+paint.offsetX+dx*paint.scale,y+paint.offset+dy*paint.scale,
              dw*paint.scale,dh*paint.scale,dx,dy,dw,dh);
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
          for(const {runs,width,left,center} of textLayout.lines){
            if(!runs.some(run=>run.index<=paint.revealed)) continue;
            if(!glass && style.backgroundOpacity){
              context.globalAlpha=opacity*style.backgroundOpacity;
              context.fillStyle=style.background;
              context.fillRect(left-fontSize*.24,center-lineHeight/2,width+fontSize*.48,lineHeight);
            }
            for(const run of runs){
              if(run.index>paint.revealed) continue;
              const start=left+run.offset;
              const light=glass?glassWordPaint(style,glass,words[run.index],time):undefined;
              const wordOpacity=opacity*(light?.opacity??(run.active?1:style.inactiveWordOpacity??1));
              const pose=run.pose;
              context.save();
              context.translate(start+run.width/2,center+pose.offset);
              context.rotate(pose.angle*Math.PI/180);
              const wordX=-run.width/2;
              context.globalAlpha=wordOpacity;
              context.font=run.active?item.activeFont:item.normalFont;
              for(const effect of item.effects){
                context.globalAlpha=wordOpacity*effect.opacity;
                context.fillStyle=effect.color;
                if(effect.radius){
                  context.shadowColor=effect.color;
                  context.shadowBlur=effect.radius;
                }
                context.fillText(run.text,wordX+effect.x,effect.y);
                context.shadowBlur=0;
                context.shadowColor='transparent';
              }
              context.globalAlpha=wordOpacity;
              context.fillStyle=light?.color??(run.active?style.highlightColor!:style.color);
              if(!style.backgroundOpacity && style.shadow){
                context.shadowOffsetX=shadow.x;context.shadowOffsetY=shadow.y;
                context.shadowColor=shadow.color+Math.round(shadow.opacity*255).toString(16).padStart(2,'0');
              }
              if(!style.backgroundOpacity && stroke){
                context.strokeStyle=style.outlineColor;context.lineWidth=stroke*2;context.lineJoin='round';
                context.strokeText(run.text,wordX,0);
              }
              context.fillText(run.text,wordX,0);
              if(run.active?(style.emphasisUnderline??style.underline):style.underline){
                context.fillRect(wordX,fontSize*.37,run.width,Math.max(1,fontSize*.04));
              }
              context.restore();
            }
          }
          context.restore();
          return canvas;
        },
      },audio:mute?{discard:true}:{codec:'aac'},showWarnings:false});
    if(!conversion.isValid || conversion.discardedTracks.some(track=>track.reason!=='discarded_by_user')){
      throw new Error('This browser cannot encode the requested MP4 resolution, frame rate or audio.');
    }
    let previous=-1;
    conversion.onProgress=progress=>{
      const percent=Math.floor(progress*100);
      if(percent===previous) return;
      previous=percent;
      send({progress:{stage:percent>=100?'finalizing':'rendering',percent:Math.min(99,percent)}});
    };
    send({progress:{stage:'rendering',percent:0}});
    await conversion.execute();
    const file=await destination.getFile();
    if(!file.size) throw new Error('The browser produced no MP4 data.');
    return file;
  } catch(error){
    await output.cancel().catch(()=>{});
    throw error;
  }
}

worker.onmessage=async({data}:MessageEvent<BrowserExportRequest>)=>{
  try {send({video:await render(data)});}
  catch(error){send({error:error instanceof Error?error.message:'Browser media processing failed.'});}
};
