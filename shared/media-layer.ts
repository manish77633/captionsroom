import type { ClipperMediaItem } from './editor.js';

export type MediaLayerGeometry = {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  radius: number;
  opacity: number;
};

type GeometryItem = Pick<
  ClipperMediaItem,
  'mode' | 'fit' | 'x' | 'y' | 'scale' | 'rotation' | 'flipX' | 'flipY' | 'crop' | 'radius' | 'opacity'
>;

type FadeItem = Pick<ClipperMediaItem, 'start' | 'end' | 'fadeIn' | 'fadeOut' | 'volume' | 'opacity'>;

/** Compute destination box, cropped source rectangle, and transforms shared by preview and export. */
export function mediaLayerGeometry(
  item: GeometryItem,
  frameW: number,
  frameH: number,
  srcW: number,
  srcH: number,
): MediaLayerGeometry {
  const safeFrameW = Math.max(1, frameW);
  const safeFrameH = Math.max(1, frameH);
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);

  const cropL = Math.max(0, Math.min(0.45, item.crop?.left ?? 0));
  const cropR = Math.max(0, Math.min(0.45, item.crop?.right ?? 0));
  const cropT = Math.max(0, Math.min(0.45, item.crop?.top ?? 0));
  const cropB = Math.max(0, Math.min(0.45, item.crop?.bottom ?? 0));

  let sx = cropL * safeSrcW;
  let sy = cropT * safeSrcH;
  let sw = Math.max(1, safeSrcW * (1 - cropL - cropR));
  let sh = Math.max(1, safeSrcH * (1 - cropT - cropB));

  const mode = item.mode ?? 'cutaway';
  let dx = 0;
  let dy = 0;
  let dw = safeFrameW;
  let dh = safeFrameH;

  if (mode === 'cutaway') {
    const fit = item.fit ?? 'cover';
    if (fit === 'contain') {
      const ratio = Math.min(safeFrameW / sw, safeFrameH / sh);
      dw = sw * ratio;
      dh = sh * ratio;
      dx = (safeFrameW - dw) / 2;
      dy = (safeFrameH - dh) / 2;
    } else {
      const frameAspect = safeFrameW / safeFrameH;
      const srcAspect = sw / sh;
      if (srcAspect > frameAspect) {
        const nextSw = sh * frameAspect;
        sx += (sw - nextSw) / 2;
        sw = nextSw;
      } else if (srcAspect < frameAspect) {
        const nextSh = sw / frameAspect;
        sy += (sh - nextSh) / 2;
        sh = nextSh;
      }
    }
  } else {
    const scale = Math.max(0.1, Math.min(1, item.scale ?? 0.38));
    dw = safeFrameW * scale;
    const srcAspect = sw / sh;
    dh = dw / Math.max(0.01, srcAspect);
    if (dh > safeFrameH) {
      dh = safeFrameH;
      dw = dh * srcAspect;
    }
    const cx = safeFrameW * (item.x ?? 0.76);
    const cy = safeFrameH * (item.y ?? 0.24);
    dx = Math.max(0, Math.min(safeFrameW - dw, cx - dw / 2));
    dy = Math.max(0, Math.min(safeFrameH - dh, cy - dh / 2));
  }

  const radius =
    item.radius !== undefined
      ? Math.max(0, Math.min(0.5, item.radius)) * Math.min(dw, dh)
      : mode === 'pip'
        ? Math.min(16, dw * 0.06)
        : 0;

  return {
    dx,
    dy,
    dw,
    dh,
    sx,
    sy,
    sw,
    sh,
    rotation: item.rotation ?? 0,
    flipX: Boolean(item.flipX),
    flipY: Boolean(item.flipY),
    radius,
    opacity: Math.max(0, Math.min(1, item.opacity ?? 1)),
  };
}

function linearFade(item: FadeItem, t: number): number {
  if (t < item.start || t >= item.end) return 0;
  let factor = 1;
  const fadeIn = item.fadeIn ?? 0;
  const fadeOut = item.fadeOut ?? 0;
  if (fadeIn > 0) factor = Math.min(factor, Math.max(0, (t - item.start) / fadeIn));
  if (fadeOut > 0) factor = Math.min(factor, Math.max(0, (item.end - t) / fadeOut));
  return factor;
}

/** Linear audio gain at timeline time `t` including fade-in/out. */
export function mediaGainAt(item: FadeItem, t: number): number {
  const base = Math.max(0, Math.min(1, item.volume ?? 0.6));
  return base * linearFade(item, t);
}

/** Visual opacity at timeline time `t` including fade-in/out. */
export function mediaOpacityAt(item: FadeItem, t: number): number {
  const base = Math.max(0, Math.min(1, item.opacity ?? 1));
  return base * linearFade(item, t);
}
