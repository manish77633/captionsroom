import type { HeroDesign } from './hero-stack.ts';

type Surface = HTMLCanvasElement | OffscreenCanvas;
type SurfaceContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function hashCueId(id: string): number {
  let seed = 2166136261;
  for (let index = 0; index < id.length; index++) {
    seed = Math.imul(seed ^ id.charCodeAt(index), 16777619);
  }
  return seed >>> 0;
}

export interface HeroEffectFrame {
  scale: number;
  left: number;
  top: number;
  fontSize: number;
  time: number;
  seed: number;
  burn: number;
}

// Every threshold samples the same tile. The atlas is prepared once per renderer.
const noiseSize = 48;
const thresholds = 24;
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const wrap = (value: number, length: number) => ((value % length) + length) % length;

function noiseField() {
  const latticeSize = 8;
  const lattice = Array.from({length: latticeSize ** 2}, (_, index) =>
    hashCueId('hero-fire-' + index) % 1021 / 1020);
  return Array.from({length: noiseSize ** 2}, (_, index) => {
    const x = index % noiseSize * latticeSize / noiseSize;
    const y = Math.floor(index / noiseSize) * latticeSize / noiseSize;
    const left = Math.floor(x), top = Math.floor(y);
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    const at = (dx: number, dy: number) => lattice[((top + dy) % latticeSize) * latticeSize + (left + dx) % latticeSize];
    return mix(mix(at(0,0),at(1,0),smooth(x-left)),mix(at(0,1),at(1,1),smooth(x-left)),smooth(y-top));
  });
}

export class HeroStackEffects {
  private scratch: (Surface | null)[] = [];
  private tiles: Surface[] = [];
  private noise?: Surface;

  constructor(private readonly createSurface: (width: number, height: number) => Surface | null) {}

  clear() {
    for (const surface of [...this.scratch, ...this.tiles, this.noise]) {
      if (surface) surface.width = surface.height = 0;
    }
    this.scratch = [];
    this.tiles = [];
    this.noise = undefined;
  }

  private context(slot: number, width: number, height: number) {
    const surface = this.scratch[slot] ??= this.createSurface(width, height);
    if (!surface) return null;
    if (surface.width !== width) surface.width = width;
    if (surface.height !== height) surface.height = height;
    const ctx = surface.getContext('2d') as SurfaceContext | null;
    if (!ctx) return null;
    ctx.resetTransform();
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, width, height);
    return {surface, ctx};
  }

  private prepareNoise() {
    if (this.noise) return;
    const field = noiseField();
    const makeTile = (alpha: (value: number) => number) => {
      const surface = this.createSurface(noiseSize, noiseSize);
      const ctx = surface?.getContext('2d') as SurfaceContext | null;
      if (!surface || !ctx) return;
      const image = ctx.createImageData(noiseSize, noiseSize);
      field.forEach((value, index) => {
        image.data[index * 4 + 3] = Math.round(clamp01(alpha(value)) * 255);
      });
      ctx.putImageData(image, 0, 0);
      return surface;
    };
    this.noise = makeTile(value => (value - 0.28) * 1.8);
    for (let level = 0; level <= thresholds; level++) {
      const threshold = level / thresholds * 1.16 - 0.08;
      const tile = makeTile(value => (value - threshold) * 14 + 0.5);
      if (tile) this.tiles.push(tile);
    }
  }

  private fillNoise(ctx: SurfaceContext, texture: Surface, frame: HeroEffectFrame,
    width: number, height: number, size: number, flow: number) {
    const pattern = ctx.createPattern(texture, 'repeat');
    if (!pattern) return;
    const period = Math.max(4, frame.fontSize * size * 4);
    const offsetX = wrap((frame.seed % 701) / 701 * period + flow * period - frame.left, period);
    const offsetY = wrap((frame.seed % 503) / 503 * period - flow * period * 0.63 - frame.top, period);
    pattern.setTransform(new DOMMatrix([
      period * frame.scale / noiseSize, 0, 0, period * frame.scale / noiseSize,
      offsetX * frame.scale, offsetY * frame.scale,
    ]));
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
  }

  private tint(ctx: SurfaceContext, color: string, width: number, height: number, strength: number) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.globalAlpha = strength;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }

  compose(base: Surface, mask: Surface, frame: HeroEffectFrame, design: HeroDesign, hero: boolean): Surface {
    const shimmer = hero && design.shimmer?.enabled ? design.shimmer : undefined;
    const fire = design.fire;
    const flow = hero ? design.gradientFlow : undefined;
    if (!flow && !shimmer && !fire?.enabled && !frame.burn) return base;
    const {width,height} = base;
    const output = this.context(0,width,height);
    const light = this.context(1,width,height);
    if (!output || !light) return base;
    output.ctx.drawImage(base,0,0);

    if (flow) {
      const period = Math.max(1, frame.fontSize * 3 * frame.scale);
      const phase = wrap((frame.time * flow.speed * frame.fontSize - frame.left) * frame.scale,period);
      const start = phase - period;
      const repeats = Math.ceil((width-start)/period);
      const gradient = light.ctx.createLinearGradient(start,0,start+repeats*period,0);
      const [first,middle,last] = flow.colors;
      for(let cycle=0;cycle<repeats;cycle++){
        [first,middle,last,middle].forEach((color,index)=>gradient.addColorStop((cycle+index/4)/repeats,color));
      }
      gradient.addColorStop(1,first);
      light.ctx.fillStyle=gradient;
      light.ctx.fillRect(0,0,width,height);
      light.ctx.globalCompositeOperation='destination-in';
      light.ctx.drawImage(mask,0,0);
      output.ctx.drawImage(light.surface,0,0);
      light.ctx.globalCompositeOperation='source-over';
      light.ctx.clearRect(0,0,width,height);
    }

    if (shimmer) {
      if (shimmer.strength > 0) {
        const angle = shimmer.angle * Math.PI / 180;
        const x = Math.cos(angle), y = Math.sin(angle);
        const min = Math.min(0, x * width) + Math.min(0, y * height);
        const max = Math.max(0, x * width) + Math.max(0, y * height);
        const period = Math.max(8, frame.fontSize * 1.55) * frame.scale;
        const phase = wrap((frame.time * shimmer.speed * period) -
          (frame.left * x + frame.top * y) * frame.scale, period);
        const halfBand = period * shimmer.width / 2;
        const gradient = light.ctx.createLinearGradient(x*min,y*min,x*max,y*max);
        const strengthAt = (point: number) =>
          clamp01(1 - Math.abs(wrap(point - phase + period / 2,period) - period / 2) / halfBand)
            * shimmer.strength;
        const stop = (point: number) => gradient.addColorStop(
          (point-min)/(max-min), shimmer.color + Math.round(strengthAt(point)*255).toString(16).padStart(2,'0'));
        stop(min);
        for (let center = phase + Math.floor((min-phase)/period)*period; center < max + halfBand; center += period) {
          for (const point of [center-halfBand, center, center+halfBand]) {
            if (point > min && point < max) stop(point);
          }
        }
        stop(max);
        light.ctx.fillStyle = gradient;
        light.ctx.fillRect(0,0,width,height);
        light.ctx.globalCompositeOperation = 'destination-in';
        light.ctx.drawImage(mask,0,0);
        output.ctx.drawImage(light.surface,0,0);
      }
    }

    if (fire && (fire.enabled || frame.burn > 0)) {
      this.prepareNoise();
      if (fire.enabled && this.noise && fire.strength > 0) {
        this.fillNoise(light.ctx,this.noise,frame,width,height,fire.patchSize,frame.time*fire.speed);
        this.tint(light.ctx,fire.secondary,width,height,fire.strength);
        light.ctx.globalCompositeOperation = 'destination-in';
        light.ctx.drawImage(mask,0,0);
        output.ctx.drawImage(light.surface,0,0);
      }
      if (frame.burn > 0 && this.tiles.length) {
        const level = Math.min(thresholds,Math.round(frame.burn*thresholds));
        const tile = this.tiles[level];
        output.ctx.globalCompositeOperation = 'destination-in';
        this.fillNoise(output.ctx,tile,frame,width,height,fire.holeSize,0);
        const edge = level + Math.ceil(fire.edgeWidth * 5);
        if (level && edge > level) {
          const rim = this.context(1,width,height)!;
          rim.ctx.drawImage(mask,0,0);
          rim.ctx.globalCompositeOperation = 'destination-in';
          this.fillNoise(rim.ctx,tile,frame,width,height,fire.holeSize,0);
          rim.ctx.globalCompositeOperation = 'destination-out';
          this.fillNoise(rim.ctx,this.tiles[Math.min(thresholds,edge)],frame,width,height,fire.holeSize,0);
          rim.ctx.globalCompositeOperation = 'source-over';
          this.tint(rim.ctx,fire.edgeColor,width,height,1);
          output.ctx.globalCompositeOperation = 'source-over';
          output.ctx.drawImage(rim.surface,0,0);
        }
      }
    }
    return output.surface;
  }
}
