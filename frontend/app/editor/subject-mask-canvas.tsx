'use client';

import { useEffect, useRef, type RefObject } from 'react';

/** Composites the foreground subject over behind-subject captions using a grayscale mask video. */
export function SubjectMaskCanvas({
  sourceVideo,
  maskUrl,
  playing,
  timecode,
  className,
}: {
  sourceVideo: RefObject<HTMLVideoElement | null>;
  maskUrl: string;
  playing: boolean;
  timecode: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const maskRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const mask = maskRef.current;
    if (!mask) return;
    if (Math.abs(mask.currentTime - timecode) > 0.08) {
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
    const drawFrame = () => {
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
        if (Math.abs(mask.currentTime - video.currentTime) > 0.1) {
          mask.currentTime = video.currentTime;
        }
        ctx.drawImage(video, 0, 0, w, h);
        procCtx.drawImage(mask, 0, 0, w, h);
        const frame = ctx.getImageData(0, 0, w, h);
        const alpha = procCtx.getImageData(0, 0, w, h);
        const dst = frame.data;
        const src = alpha.data;
        for (let i = 0; i < dst.length; i += 4) {
          dst[i + 3] = src[i];
        }
        ctx.putImageData(frame, 0, 0);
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
  }, [sourceVideo, maskUrl, playing, timecode]);

  return (
    <>
      <video ref={maskRef} src={maskUrl} muted playsInline preload="auto" aria-hidden="true" hidden />
      <canvas ref={canvasRef} className={['subject-mask-canvas', className].filter(Boolean).join(' ')} aria-hidden="true" />
    </>
  );
}
