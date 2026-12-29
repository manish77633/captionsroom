'use client';

import {
  ALL_FORMATS,
  AudioBufferSource,
  AudioSample,
  AudioSampleSink,
  AudioSampleSource,
  BlobSource,
  BufferTarget,
  Conversion,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
} from 'mediabunny';
import { cleanSpeechPcm, concatChannels, packPlanarF32 } from './audio-dsp';

/**
 * Cleans speech audio inside the browser (80 Hz high-pass + soft gate + 3:1
 * compressor) while stream-copying the video track untouched.
 */
export async function cleanAudioInBrowser(source: Blob, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted();
  using input = new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
  const [videoTrack, audioTrack] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
  if (!videoTrack || !audioTrack) {
    throw new Error('Choose a video with an audio track to enhance speech.');
  }
  const duration = await input.computeDuration([videoTrack, audioTrack]);
  const sampleRate = audioTrack.sampleRate || 48000;
  const numChannels = Math.max(1, Math.min(2, audioTrack.numberOfChannels || 1));

  // Decode audio samples once so the linked-channel compressor runs smoothly across the whole clip.
  const chunks: Float32Array[][] = [];
  const sink = new AudioSampleSink(audioTrack);
  const sampleIter = sink.samples(0, duration);
  try {
    for await (const sample of sampleIter) {
      try {
        signal.throwIfAborted();
        const frames = sample.numberOfFrames;
        const chCount = Math.min(numChannels, sample.numberOfChannels);
        const chBuffers = Array.from({ length: numChannels }, () => new Float32Array(frames));
        for (let c = 0; c < chCount; c++) {
          sample.copyTo(chBuffers[c], { planeIndex: c, format: 'f32-planar' });
        }
        if (chCount === 1 && numChannels === 2) chBuffers[1].set(chBuffers[0]);
        chunks.push(chBuffers);
      } finally {
        sample.close();
      }
    }
  } finally {
    await sampleIter.return?.(undefined).catch(() => {});
  }
  const merged = concatChannels(chunks, numChannels);
  cleanSpeechPcm(merged, sampleRate);

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const audioSource = new AudioSampleSource({ codec: 'aac', quality: new Quality('high') });
  const conversion = await Conversion.init({
    input,
    output,
    tracks: 'primary',
    trim: { start: 0, end: duration },
    audio: { discard: true },
    showWarnings: false,
  });
  output.addAudioTrack(audioSource);
  await conversion.execute();

  const totalFrames = merged[0]?.length ?? 0;
  const blockSize = 1024;
  for (let offset = 0; offset < totalFrames; offset += blockSize) {
    signal.throwIfAborted();
    const count = Math.min(blockSize, totalFrames - offset);
    const sample = new AudioSample({
      data: packPlanarF32(merged, offset, count),
      format: 'f32-planar',
      numberOfChannels: numChannels,
      numberOfFrames: count,
      sampleRate,
      timestamp: offset / sampleRate,
    });
    try {
      await audioSource.add(sample);
    } finally {
      sample.close();
    }
  }
  await output.finalize();
  if (!target.buffer) throw new Error('Browser audio cleanup produced an empty file.');
  return new Blob([target.buffer], { type: 'video/mp4' });
}

/**
 * Muxes a replacement audio file onto the source video in the browser using
 * video packet stream-copy (zero video re-encoding) and AAC encoding.
 */
export async function replaceAudioInBrowser(videoBlob: Blob, audioFile: File, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted();
  using videoInput = new Input({ source: new BlobSource(videoBlob), formats: ALL_FORMATS });
  const videoTrack = await videoInput.getPrimaryVideoTrack();
  if (!videoTrack || !videoTrack.codec) {
    throw new Error('Could not read the source video track.');
  }
  const duration = await videoInput.computeDuration([videoTrack]);
  const audioBytes = await audioFile.arrayBuffer();
  signal.throwIfAborted();

  const audioCtx = new AudioContext({ sampleRate: 48000 });
  let decoded: AudioBuffer;
  try {
    decoded = await audioCtx.decodeAudioData(audioBytes.slice(0));
  } catch {
    throw new Error('Could not decode the audio file in this browser. Try MP3, WAV, M4A, or Ogg.');
  } finally {
    await audioCtx.close().catch(() => {});
  }

  // Trim or pad to exact video duration.
  const targetFrames = Math.max(1, Math.round(duration * decoded.sampleRate));
  const numChannels = Math.max(1, Math.min(2, decoded.numberOfChannels));
  const offline = new OfflineAudioContext(numChannels, targetFrames, decoded.sampleRate);
  const srcNode = offline.createBufferSource();
  srcNode.buffer = decoded;
  srcNode.connect(offline.destination);
  srcNode.start(0);
  const fitted = await offline.startRendering();
  signal.throwIfAborted();

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const packetSource = new EncodedVideoPacketSource(videoTrack.codec);
  const audioSource = new AudioBufferSource({ codec: 'aac', quality: new Quality('high') });
  const decoderConfig = await videoTrack.getDecoderConfig().catch(() => undefined);
  output.addVideoTrack(packetSource, { rotation: videoTrack.rotation });
  output.addAudioTrack(audioSource);
  await output.start();

  const packetSink = new EncodedPacketSink(videoTrack);
  let sentMeta = false;
  for await (const packet of packetSink.packets(undefined, undefined)) {
    signal.throwIfAborted();
    if (!sentMeta && decoderConfig) {
      await packetSource.add(packet, { decoderConfig });
      sentMeta = true;
    } else {
      await packetSource.add(packet);
    }
  }
  await audioSource.add(fitted);
  await output.finalize();
  if (!target.buffer) throw new Error('Browser audio replacement produced an empty file.');
  return new Blob([target.buffer], { type: 'video/mp4' });
}
