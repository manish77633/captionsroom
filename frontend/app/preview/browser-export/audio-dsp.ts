/**
 * Lightweight pure-TypeScript audio DSP helpers shared by browser preview and
 * WebCodecs MP4 export (works identically in Window and DedicatedWorkerGlobalScope).
 */

/** Applies gain to planar float32 PCM buffers in-place, clamping to [-1, 1]. */
export function applyGain(channels: Float32Array[], gain: number): void {
  if (Math.abs(gain - 1) < 1e-4) return;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i] * gain;
      ch[i] = v > 1 ? 1 : v < -1 ? -1 : v;
    }
  }
}

/**
 * Speech cleanup modeled after FFmpeg's highpass + gentle noise gate + compressor:
 * 1) 80 Hz 2nd-order Butterworth high-pass filter to remove rumble/hum.
 * 2) Soft RMS noise gate / leveling compressor with makeup gain + soft limiter.
 */
export function cleanSpeechPcm(channels: Float32Array[], sampleRate: number): void {
  if (!channels.length || !channels[0].length) return;
  // Biquad high-pass at 80 Hz, Q = 0.7071.
  const omega = (2 * Math.PI * 80) / Math.max(8000, sampleRate);
  const cos = Math.cos(omega);
  const alpha = Math.sin(omega) / (2 * Math.SQRT1_2);
  const a0 = 1 + alpha;
  const b0 = (1 + cos) / 2 / a0;
  const b1 = -(1 + cos) / a0;
  const b2 = (1 + cos) / 2 / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;

  for (const ch of channels) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < ch.length; i++) {
      const x0 = ch[i];
      const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x0; y2 = y1; y1 = y0;
      ch[i] = y0;
    }
  }

  // Linked-channel envelope follower for soft gate + 3:1 speech compressor.
  const frameCount = channels[0].length;
  const attack = Math.exp(-1 / (sampleRate * 0.008));
  const release = Math.exp(-1 / (sampleRate * 0.12));
  const threshold = 0.18; // ~ -15 dBFS
  const ratio = 3;
  const gateFloor = 0.012; // ~ -38 dBFS
  const makeup = 1.35;
  let env = 0;

  for (let i = 0; i < frameCount; i++) {
    let peak = 0;
    for (let c = 0; c < channels.length; c++) {
      const a = Math.abs(channels[c][i]);
      if (a > peak) peak = a;
    }
    env = peak > env ? attack * env + (1 - attack) * peak : release * env + (1 - release) * peak;
    let gain = makeup;
    if (env < gateFloor) {
      const g = Math.max(0.18, env / gateFloor);
      gain *= g * g;
    } else if (env > threshold) {
      const over = env / threshold;
      gain *= Math.pow(over, 1 / ratio - 1);
    }
    for (let c = 0; c < channels.length; c++) {
      const out = channels[c][i] * gain;
      // Soft knee ceiling prevents harsh digital clipping.
      channels[c][i] = out > 0.95 ? 0.95 + 0.049 * Math.tanh((out - 0.95) / 0.05)
        : out < -0.95 ? -0.95 + 0.049 * Math.tanh((out + 0.95) / 0.05)
        : out;
    }
  }
}

/**
 * Pitch-preserving WSOLA time-stretcher for speech (0.5x to 2.0x).
 * Uses Hann-windowed overlap-add with correlation alignment so playback speed
 * changes never create chipmunk/robot pitch artifacts.
 */
export function timeStretchPcm(channels: Float32Array[], sampleRate: number, speed: number): Float32Array[] {
  if (!channels.length || !channels[0].length || Math.abs(speed - 1) < 0.005) return channels;
  const clamped = Math.max(0.5, Math.min(2.0, speed));
  const inLen = channels[0].length;
  const outLen = Math.max(1, Math.round(inLen / clamped));
  const numCh = channels.length;

  const winLen = Math.max(256, Math.round(sampleRate * 0.032) & ~1); // ~32 ms window
  const hopOut = winLen >> 1; // 50% overlap
  const hopIn = Math.round(hopOut * clamped);
  const searchRadius = Math.max(64, Math.round(sampleRate * 0.01));

  const hann = new Float32Array(winLen);
  for (let i = 0; i < winLen; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winLen - 1)));
  }

  const out = channels.map(() => new Float32Array(outLen + winLen));
  const norm = new Float32Array(outLen + winLen);

  // Copy initial grain directly.
  for (let i = 0; i < Math.min(winLen, inLen); i++) {
    const w = hann[i];
    norm[i] += w;
    for (let c = 0; c < numCh; c++) out[c][i] += channels[c][i] * w;
  }

  let outPos = hopOut;
  let naturalIn = hopOut;
  while (outPos < outLen) {
    const targetIn = Math.min(Math.max(0, Math.round(outPos * clamped)), Math.max(0, inLen - winLen));
    let bestIn = targetIn;
    if (naturalIn + hopOut < inLen && targetIn > searchRadius) {
      let bestScore = -Infinity;
      const start = Math.max(0, targetIn - searchRadius);
      const end = Math.min(Math.max(0, inLen - winLen), targetIn + searchRadius);
      const ref = channels[0];
      const step = 2;
      for (let cand = start; cand <= end; cand += step) {
        let dot = 0;
        let energy = 1e-6;
        for (let k = 0; k < hopOut; k += 2) {
          const a = ref[naturalIn + k] ?? 0;
          const b = ref[cand + k];
          dot += a * b;
          energy += b * b;
        }
        const score = dot / Math.sqrt(energy);
        if (score > bestScore) {
          bestScore = score;
          bestIn = cand;
        }
      }
    }
    const copyLen = Math.min(winLen, inLen - bestIn, outLen + winLen - outPos);
    for (let i = 0; i < copyLen; i++) {
      const w = hann[i];
      norm[outPos + i] += w;
      for (let c = 0; c < numCh; c++) out[c][outPos + i] += channels[c][bestIn + i] * w;
    }
    naturalIn = bestIn + hopIn;
    outPos += hopOut;
  }

  return out.map(buf => {
    const trimmed = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const n = norm[i];
      trimmed[i] = n > 1e-4 ? Math.max(-1, Math.min(1, buf[i] / n)) : 0;
    }
    return trimmed;
  });
}

/** Concatenates planar Float32 chunks into one contiguous array per channel. */
export function concatChannels(chunks: Float32Array[][], numChannels: number): Float32Array[] {
  let total = 0;
  for (const chunk of chunks) total += chunk[0]?.length ?? 0;
  const merged = Array.from({ length: numChannels }, () => new Float32Array(total));
  let offset = 0;
  for (const chunk of chunks) {
    const len = chunk[0]?.length ?? 0;
    for (let c = 0; c < numChannels; c++) merged[c].set(chunk[c], offset);
    offset += len;
  }
  return merged;
}

/** Packs planar Float32Array channels into a single planar Float32 buffer expected by AudioSampleInit. */
export function packPlanarF32(channels: Float32Array[], offset = 0, frames = channels[0]?.length ?? 0): Float32Array<ArrayBuffer> {
  const packed = new Float32Array(new ArrayBuffer(channels.length * frames * 4));
  for (let c = 0; c < channels.length; c++) {
    packed.set(channels[c].subarray(offset, offset + frames), c * frames);
  }
  return packed;
}
