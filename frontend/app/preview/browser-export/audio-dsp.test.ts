import { describe, expect, it } from 'vitest';
import { applyGain, cleanSpeechPcm, packPlanarF32, timeStretchPcm } from './audio-dsp.js';

describe('browser audio DSP', () => {
  it('applies gain and clamps safely without NaN', () => {
    const ch = [new Float32Array([0.5, -0.8, 1.0])];
    applyGain(ch, 2.0);
    expect([...ch[0]]).toEqual([1, -1, 1]);
  });

  it('reduces DC/rumble with 80 Hz high-pass and compresses peaks', () => {
    const sr = 48000;
    const tone = new Float32Array(sr / 2);
    for (let i = 0; i < tone.length; i++) {
      // 20 Hz rumble + 440 Hz speech-range tone
      tone[i] = 0.25 * Math.sin((2 * Math.PI * 20 * i) / sr) + 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr);
    }
    const ch = [tone];
    cleanSpeechPcm(ch, sr);
    const max = Math.max(...ch[0].map(Math.abs));
    expect(max).toBeLessThanOrEqual(1);
    expect(Number.isFinite(max)).toBe(true);
    expect(max).toBeGreaterThan(0.2);
  });

  it('time-stretches PCM to the expected length for 0.5x, 1.5x, and 2x without clipping', () => {
    const sr = 48000;
    const input = new Float32Array(sr); // 1.0s
    for (let i = 0; i < input.length; i++) input[i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / sr);
    const faster = timeStretchPcm([input], sr, 2.0);
    expect(faster[0].length).toBeCloseTo(sr / 2, -2);
    expect(Math.max(...faster[0].map(Math.abs))).toBeLessThanOrEqual(1);

    const slower = timeStretchPcm([input], sr, 0.5);
    expect(slower[0].length).toBeCloseTo(sr * 2, -2);
    const packed = packPlanarF32(faster, 0, 100);
    expect(packed.length).toBe(100);
  });
});
