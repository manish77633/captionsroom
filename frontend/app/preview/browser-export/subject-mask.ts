'use client';

import { ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, Quality } from 'mediabunny';

const MEDIAPIPE_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const SELFIE_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

/**
 * Generates a feathered grayscale person-segmentation mask MP4 directly in the
 * browser using lazy-loaded @mediapipe/tasks-vision (WebGL GPU with CPU fallback).
 * Compatible with both <SubjectMaskCanvas> preview and WebCodecs / FFmpeg export.
 */
export async function generateBrowserSubjectMask(
  source: Blob,
  signal: AbortSignal,
  onProgress?: (percent: number) => void,
): Promise<Blob> {
  signal.throwIfAborted();
  if (typeof VideoEncoder === 'undefined') {
    throw new Error('This browser does not support WebCodecs video encoding for subject masks.');
  }

  const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
  signal.throwIfAborted();

  const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
  let segmenter: import('@mediapipe/tasks-vision').ImageSegmenter;
  try {
    segmenter = await ImageSegmenter.createFromOptions(vision, {
      baseOptions: { modelAssetPath: SELFIE_MODEL_URL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  } catch {
    segmenter = await ImageSegmenter.createFromOptions(vision, {
      baseOptions: { modelAssetPath: SELFIE_MODEL_URL, delegate: 'CPU' },
      runningMode: 'VIDEO',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  }

  const input = new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) {
      throw new Error('This browser cannot decode the source video for subject masking.');
    }
    const [rawW, rawH] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()]);
    const duration = await input.computeDuration([track]);
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error('Could not read video duration for subject masking.');
    }

    const scale = Math.min(1, 256 / Math.max(1, Math.min(rawW, rawH)));
    const width = Math.max(2, Math.round((rawW * scale) / 2) * 2);
    const height = Math.max(2, Math.round((rawH * scale) / 2) * 2);
    const maskFps = 12;
    const frameCount = Math.max(1, Math.ceil(duration * maskFps));

    const sink = new CanvasSink(track, { width, height });
    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = width;
    rawCanvas.height = height;
    const rawCtx = rawCanvas.getContext('2d', { willReadFrequently: true });
    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const outCtx = outCanvas.getContext('2d');
    if (!rawCtx || !outCtx) throw new Error('Could not create canvas for subject masking.');

    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
    const videoSource = new CanvasSource(outCanvas, {
      codec: 'avc',
      quality: new Quality('medium'),
    });
    output.addVideoTrack(videoSource, { frameRate: maskFps });
    await output.start();

    const imageData = rawCtx.createImageData(width, height);
    const pixels = imageData.data;

    try {
      for (let i = 0; i < frameCount; i++) {
        signal.throwIfAborted();
        const t = Math.min(duration - 0.001, i / maskFps);
        const wrapped = await sink.getCanvas(t);
        if (!wrapped) continue;

        const result = segmenter.segmentForVideo(wrapped.canvas as HTMLCanvasElement | OffscreenCanvas, Math.round(t * 1000));
        const masks = result.confidenceMasks;
        const mask = masks && masks.length > 0 ? masks[masks.length - 1] : undefined;
        if (mask) {
          const data = mask.getAsFloat32Array();
          const mw = mask.width;
          const mh = mask.height;
          if (mw === width && mh === height) {
            for (let p = 0; p < data.length; p++) {
              const v = Math.max(0, Math.min(255, Math.round(data[p] * 255)));
              const o = p * 4;
              pixels[o] = v;
              pixels[o + 1] = v;
              pixels[o + 2] = v;
              pixels[o + 3] = 255;
            }
          } else {
            for (let y = 0; y < height; y++) {
              const sy = Math.min(mh - 1, Math.floor((y * mh) / height));
              for (let x = 0; x < width; x++) {
                const sx = Math.min(mw - 1, Math.floor((x * mw) / width));
                const v = Math.max(0, Math.min(255, Math.round(data[sy * mw + sx] * 255)));
                const o = (y * width + x) * 4;
                pixels[o] = v;
                pixels[o + 1] = v;
                pixels[o + 2] = v;
                pixels[o + 3] = 255;
              }
            }
          }
          mask.close();
        } else {
          pixels.fill(0);
        }
        result.close();

        rawCtx.putImageData(imageData, 0, 0);
        outCtx.fillStyle = '#000';
        outCtx.fillRect(0, 0, width, height);
        outCtx.filter = 'blur(1.5px)';
        outCtx.drawImage(rawCanvas, 0, 0, width, height);
        outCtx.filter = 'none';

        await videoSource.add(i / maskFps, 1 / maskFps);
        if (i % 6 === 0 || i === frameCount - 1) {
          onProgress?.(Math.round(((i + 1) / frameCount) * 100));
        }
      }
      await output.finalize();
      if (!target.buffer) throw new Error('Browser produced an empty subject mask.');
      return new Blob([target.buffer], { type: 'video/mp4' });
    } catch (error) {
      await output.cancel().catch(() => {});
      throw error;
    }
  } finally {
    segmenter.close();
    input[Symbol.dispose]?.();
  }
}
