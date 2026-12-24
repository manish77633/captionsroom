import { describe, expect, it } from 'vitest';
import { clipperMediaItemSchema } from './editor.js';
import { mediaGainAt, mediaLayerGeometry, mediaOpacityAt } from './media-layer.js';

describe('mediaLayerGeometry', () => {
  it('fills frame with centered source crop in cutaway cover mode', () => {
    const geom = mediaLayerGeometry({ mode: 'cutaway' }, 1080, 1920, 1920, 1080);
    expect(geom.dx).toBe(0);
    expect(geom.dy).toBe(0);
    expect(geom.dw).toBe(1080);
    expect(geom.dh).toBe(1920);
    expect(geom.sw).toBeCloseTo(1080 * (1080 / 1920), 4);
    expect(geom.sh).toBe(1080);
    expect(geom.sx).toBeCloseTo((1920 - geom.sw) / 2, 4);
    expect(geom.sy).toBe(0);
    expect(geom.radius).toBe(0);
    expect(geom.opacity).toBe(1);
  });

  it('letterboxes in cutaway contain mode', () => {
    const geom = mediaLayerGeometry({ mode: 'cutaway', fit: 'contain' }, 1080, 1920, 1920, 1080);
    expect(geom.dw).toBe(1080);
    expect(geom.dh).toBeCloseTo(1080 * (1080 / 1920), 4);
    expect(geom.dx).toBe(0);
    expect(geom.dy).toBeCloseTo((1920 - geom.dh) / 2, 4);
    expect(geom.sx).toBe(0);
    expect(geom.sw).toBe(1920);
  });

  it('applies normalized crop before cover/contain sizing', () => {
    const geom = mediaLayerGeometry(
      { mode: 'cutaway', fit: 'contain', crop: { left: 0.1, right: 0.1, top: 0.2, bottom: 0.2 } },
      1000,
      1000,
      1000,
      1000,
    );
    expect(geom.sx).toBeCloseTo(100, 4);
    expect(geom.sy).toBeCloseTo(200, 4);
    expect(geom.sw).toBeCloseTo(800, 4);
    expect(geom.sh).toBeCloseTo(600, 4);
    expect(geom.dw).toBe(1000);
    expect(geom.dh).toBeCloseTo(750, 4);
    expect(geom.dy).toBeCloseTo(125, 4);
  });

  it('matches legacy pip defaults and clamps inside frame bounds', () => {
    const legacy = mediaLayerGeometry({ mode: 'pip' }, 1080, 1920, 1080, 1920);
    expect(legacy.dw).toBeCloseTo(1080 * 0.38, 4);
    expect(legacy.dh).toBeCloseTo(1920 * 0.38, 4);
    expect(legacy.dx).toBeCloseTo(1080 * 0.76 - legacy.dw / 2, 4);
    expect(legacy.dy).toBeCloseTo(1920 * 0.24 - legacy.dh / 2, 4);
    expect(legacy.radius).toBe(16);

    const clamped = mediaLayerGeometry({ mode: 'pip', x: 0.99, y: 0.01, scale: 0.5 }, 1000, 1000, 1000, 1000);
    expect(clamped.dx).toBe(500);
    expect(clamped.dy).toBe(0);
  });

  it('computes linear fade gain and opacity', () => {
    const item = { start: 2, end: 10, fadeIn: 2, fadeOut: 2, volume: 0.8, opacity: 0.5 };
    expect(mediaGainAt(item, 1.9)).toBe(0);
    expect(mediaGainAt(item, 2)).toBe(0);
    expect(mediaGainAt(item, 3)).toBeCloseTo(0.4, 5);
    expect(mediaGainAt(item, 6)).toBeCloseTo(0.8, 5);
    expect(mediaGainAt(item, 9)).toBeCloseTo(0.4, 5);
    expect(mediaGainAt(item, 10)).toBe(0);

    expect(mediaOpacityAt(item, 3)).toBeCloseTo(0.25, 5);
    expect(mediaOpacityAt(item, 6)).toBeCloseTo(0.5, 5);
  });

  it('parses legacy and extended clipperMedia items', () => {
    const legacy = clipperMediaItemSchema.parse({
      id: 'c1',
      assetId: '11111111-1111-4111-8111-111111111111',
      name: 'clip.mp4',
      kind: 'video',
      start: 0,
      end: 3,
      offset: 0,
      sourceDuration: 5,
    });
    expect(legacy.mode).toBeUndefined();

    const extended = clipperMediaItemSchema.parse({
      id: 'c2',
      assetId: '11111111-1111-4111-8111-111111111111',
      name: 'clip.mp4',
      kind: 'video',
      mode: 'pip',
      fit: 'contain',
      lane: 2,
      rotation: -45,
      flipX: true,
      flipY: false,
      crop: { left: 0.1, right: 0.05, top: 0, bottom: 0.2 },
      radius: 0.25,
      opacity: 0.85,
      fadeIn: 0.5,
      fadeOut: 1,
      muted: false,
      start: 1,
      end: 4,
      offset: 0.5,
      sourceDuration: 6,
    });
    expect(extended.lane).toBe(2);
    expect(extended.muted).toBe(false);
  });
});
