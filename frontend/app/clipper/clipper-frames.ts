'use client';

import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import type { FacePoint } from '../../../shared/clipper-framing';

export async function readClipperFilmstrip(file: File, start: number, end: number, signal: AbortSignal, count = 10) {
  using input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) return [];
  const sink = new CanvasSink(track, { width: 144, height: 80, fit: 'cover', poolSize: 2 });
  const images: string[] = [];
  for await (const sample of sink.canvasesAtTimestamps(
    Array.from({ length: count }, (_, index) => start + (end - start) * (index + 0.5) / count),
  )) {
    signal.throwIfAborted();
    const canvas = sample?.canvas;
    if (!canvas) continue;
    const blob = canvas instanceof OffscreenCanvas
      ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.72 })
      : await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.72));
    if (blob) images.push(await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    }));
  }
  return images;
}

export async function trackClipperFaces(file: File, start: number, end: number, signal: AbortSignal) {
  const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm');
  signal.throwIfAborted();
  const detector = await FaceDetector.createFromOptions(files, {
    baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite' },
    runningMode: 'IMAGE',
  });
  using input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error('This video cannot be decoded for face follow.');
    const sink = new CanvasSink(track, { width: 360, poolSize: 2 });
    const points: FacePoint[] = [];
    const count = Math.min(360, Math.max(1, Math.ceil((end-start)*3)));
    const times = Array.from({ length: count }, (_, index) => start + index * (end-start) / count);
    let index = 0;
    let previous: FacePoint | undefined;
    for await (const sample of sink.canvasesAtTimestamps(times)) {
      signal.throwIfAborted();
      const time = times[index++];
      if (!sample) continue;
      const { canvas } = sample;
      const candidates = detector.detect(canvas).detections.flatMap(detection => {
        const box = detection.boundingBox;
        return box ? [{
          x: (box.originX + box.width / 2) / canvas.width,
          y: (box.originY + box.height * 0.75) / canvas.height,
          size: box.width * box.height,
        }] : [];
      }).sort((a, b) => previous
        ? Math.hypot(a.x-previous.x, a.y-previous.y)-Math.hypot(b.x-previous.x, b.y-previous.y)
        : b.size-a.size);
      const face = candidates[0];
      if (!face) continue;
      previous = { time, x: previous ? previous.x*0.55+face.x*0.45 : face.x, y: previous ? previous.y*0.55+face.y*0.45 : face.y };
      points.push(previous);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (!points.length) throw new Error('No face found in this clip.');
    return points;
  } finally {
    detector.close();
  }
}
