'use client';

import { useEffect, useRef, type RefObject } from 'react';
import {captionFontWeight, type Caption, type Style} from '../../../shared/editor';
import {captionPresentation,captionRunFont,captionShadow} from '../../../shared/subtitles';

function drawAccent(ctx:CanvasRenderingContext2D,cue:Caption,width:number,height:number){
  const layout=captionPresentation(cue.style as Style,cue,width,height);
  const {style,fontSize,lines,x,y,lineHeight,stroke}=layout;
  const font=captionRunFont(cue.text,style);
  ctx.save();
  ctx.font=`${style.italic?'italic ':''}${captionFontWeight(style,font)} ${fontSize}px "${font}"`;
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  lines.forEach((line,index)=>{
    const text=line.map(part=>part.text).join(' ');
    const rowY=y+(index-(lines.length-1)/2)*lineHeight;
    const textWidth=ctx.measureText(text).width;
    const shadow=captionShadow(style,height);
    ctx.shadowColor=(style.shadowColor??'#000000')+Math.round(shadow.opacity*255).toString(16).padStart(2,'0');
    ctx.shadowOffsetX=shadow.x;
    ctx.shadowOffsetY=shadow.y;
    if(style.backgroundOpacity){
      ctx.globalAlpha=style.backgroundOpacity;
      ctx.fillStyle=style.background;
      ctx.fillRect(x-textWidth/2-fontSize*.15,rowY-lineHeight/2,textWidth+fontSize*.3,lineHeight);
      ctx.globalAlpha=1;
      ctx.shadowColor='transparent';
    }
    if(stroke && !style.backgroundOpacity){
      ctx.lineWidth=stroke*2;
      ctx.lineJoin='round';
      ctx.strokeStyle=style.outlineColor;
      ctx.strokeText(text,x,rowY);
    }
    ctx.fillStyle=style.color;
    ctx.fillText(text,x,rowY);
    ctx.shadowColor='transparent';
  });
  ctx.restore();
}

/** Composites the foreground subject over behind-subject captions using a grayscale mask video. */
export function SubjectMaskCanvas({
  sourceVideo,
  maskUrl,
  playing,
  timecode,
  className,
  accent,
  accentOnly=false,
}: {
  sourceVideo: RefObject<HTMLVideoElement | null>;
  maskUrl: string;
  playing: boolean;
  timecode: number;
  className?: string;
  accent?:Caption;
  accentOnly?:boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const maskRef = useRef<HTMLVideoElement>(null);
  const accentKey=accent?JSON.stringify([accent.id,accent.text,accent.style]):'';
  const latest=useRef({accent,timecode});
  useEffect(()=>{latest.current={accent,timecode};},[accent,timecode]);

  useEffect(() => {
    const mask = maskRef.current;
    if (!mask) return;
    if (!playing && Math.abs(mask.currentTime - timecode) > 0.03) {
      mask.currentTime = Math.max(0, timecode);
    }
    if (playing && mask.paused) void mask.play().catch(() => {});
    else if (!playing && !mask.paused) mask.pause();
  }, [playing, timecode, maskUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const mask = maskRef.current;
    if (!canvas || !mask) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const procCanvas = document.createElement('canvas');
    const procCtx = procCanvas.getContext('2d', { willReadFrequently: true });
    if (!procCtx) return;

    let rafId = 0;
    let lastFrame=-1;
    let lastAccent='';
    const drawFrame = () => {
      window.cancelAnimationFrame(rafId);
      const video = sourceVideo.current;
      if (video && video.readyState >= 2 && mask.readyState >= 2 && video.videoWidth && video.videoHeight) {
        const short = Math.min(video.videoWidth, video.videoHeight);
        const scale = Math.min(1, 288 / Math.max(1, short));
        const w = Math.max(2, Math.round(video.videoWidth * scale));
        const h = Math.max(2, Math.round(video.videoHeight * scale));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          procCanvas.width = w;
          procCanvas.height = h;
        }
        if(mask.playbackRate!==video.playbackRate) mask.playbackRate=video.playbackRate;
        if (!mask.seeking && Math.abs(mask.currentTime - video.currentTime) > 0.25) {
          mask.currentTime = video.currentTime;
        }
        const active=latest.current.accent;
        const frameKey=accentOnly?Math.floor(mask.currentTime*15):video.currentTime;
        if(mask.seeking || (frameKey===lastFrame && accentKey===lastAccent)){
          if(playing) rafId=window.requestAnimationFrame(drawFrame);
          return;
        }
        lastFrame=frameKey;
        lastAccent=accentKey;
        ctx.clearRect(0,0,w,h);
        if(active?.style || !accentOnly){
          procCtx.drawImage(mask,0,0,w,h);
          const alpha=procCtx.getImageData(0,0,w,h);
          if(active?.style){
            drawAccent(ctx,active,w,h);
            for(let i=0;i<alpha.data.length;i+=4) alpha.data[i+3]=alpha.data[i];
            procCtx.putImageData(alpha,0,0);
            ctx.globalCompositeOperation='destination-out';
            ctx.drawImage(procCanvas,0,0);
            ctx.globalCompositeOperation='source-over';
          } else {
            ctx.drawImage(video,0,0,w,h);
            const frame=ctx.getImageData(0,0,w,h);
            for(let i=0;i<frame.data.length;i+=4) frame.data[i+3]=alpha.data[i];
            ctx.putImageData(frame,0,0);
          }
        }
      }
      if (playing) rafId = window.requestAnimationFrame(drawFrame);
    };

    drawFrame();
    const onSeeked = () => drawFrame();
    mask.addEventListener('seeked', onSeeked);
    mask.addEventListener('loadeddata', onSeeked);
    return () => {
      window.cancelAnimationFrame(rafId);
      mask.removeEventListener('seeked', onSeeked);
      mask.removeEventListener('loadeddata', onSeeked);
    };
  }, [sourceVideo, maskUrl, playing, accentOnly, accentKey]);

  return (
    <>
      <video ref={maskRef} src={maskUrl} muted playsInline preload="auto" aria-hidden="true" hidden />
      <canvas ref={canvasRef} className={['subject-mask-canvas', className].filter(Boolean).join(' ')} aria-hidden="true" />
    </>
  );
}
