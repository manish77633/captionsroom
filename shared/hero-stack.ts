import { HeroStackEffects, hashCueId } from './hero-stack-effects.ts';
import { z } from 'zod';

const hexColor = z.string().regex(/^#[\da-f]{6}$/i);
const fontName = z.string().min(1).max(80).regex(/^[A-Za-z0-9 _-]+$/);

export const heroStackWeights = [400, 500, 600, 700, 800, 900] as const;
export type HeroStackWeight = (typeof heroStackWeights)[number];
export const heroStackCases = ['original', 'uppercase', 'lowercase', 'title'] as const;
export type HeroStackCase = (typeof heroStackCases)[number];
export const heroStackFills = ['solid', 'gradient'] as const;
export type HeroStackFill = (typeof heroStackFills)[number];
export const heroStackAlignments = ['left', 'center', 'right'] as const;
export type HeroStackAlignment = (typeof heroStackAlignments)[number];
export const heroStackAnimations = ['fade', 'pop', 'rise', 'none'] as const;
export type HeroStackAnimation = (typeof heroStackAnimations)[number];
export const heroStackExitStyles = ['cut', 'fade', 'drop'] as const;
export type HeroStackExitStyle = (typeof heroStackExitStyles)[number];
export const heroStackModes = ['auto', 'manual', 'none'] as const;
export type HeroStackMode = (typeof heroStackModes)[number];

export const heroLayouts = ['auto', 'hero-only', 'hero-below', 'hero-above', 'stacked', 'inline', 'plain'] as const;
export const heroMotionTypes = ['none', 'fade', 'rise', 'blur-rise', 'scale'] as const;
export const heroMotionDirections = ['up', 'down', 'left', 'right'] as const;
export const heroEasings = ['linear', 'ease-out', 'ease-in-out'] as const;
export const heroRevealUnits = ['letter', 'word', 'line'] as const;
export const heroColorRules = ['primary', 'accent', 'alternate'] as const;

const heroTextExtrasSchema = z.object({
  italic: z.boolean(),
  skew: z.number().min(-35).max(35),
  wordGap: z.number().min(0).max(1).optional(),
  tracking: z.number().min(-0.15).max(0.3),
  opacity: z.number().min(0).max(1),
  boxColor: hexColor,
  boxOpacity: z.number().min(0).max(1),
  boxPadding: z.number().min(0).max(0.8),
  glowLayers: z.number().int().min(1).max(3).optional(),
  gradientAngle: z.number().min(0).max(360).optional(),
  gradientScope: z.enum(['word', 'line']).optional(),
});
const heroMotionSchema = z.object({
  type: z.enum(heroMotionTypes),
  direction: z.enum(heroMotionDirections).optional(),
  duration: z.number().min(0).max(1200),
  delay: z.number().min(0).max(1000),
  stagger: z.number().min(0).max(400),
  easing: z.enum(heroEasings),
  blur: z.number().min(0).max(40),
  distance: z.number().min(0).max(2),
  scale: z.number().min(0.3).max(2),
  reveal: z.enum(heroRevealUnits),
});
const heroHaloSchema = z.object({
  enabled: z.boolean(),
  smallColor: hexColor,
  heroColor: hexColor,
  size: z.number().min(0.4).max(3.5),
  softness: z.number().min(0.1).max(1),
  opacity: z.number().min(0).max(0.85),
});
export type HeroHalo = z.infer<typeof heroHaloSchema>;

const heroFlickerSchema = z.object({
  enabled: z.boolean(),
  strength: z.number().min(0).max(0.8),
  speed: z.number().min(1).max(30),
});
export type HeroFlicker = z.infer<typeof heroFlickerSchema>;

const heroDesignSchema = z.object({
  variant: z.enum(['clean', 'neon', 'serifGlow', 'redNeon', 'goldStack', 'purple', 'fire', 'wave']).optional(),
  tiers: z.object({
    topWords: z.number().int().min(1).max(12), bottomWords: z.number().int().min(1).max(12).optional(),
    heroLine: z.enum(['top','bottom']).optional(), splitMode: z.enum(['auto','width','count']),
    shortLine: z.enum(['hero','top']).optional(),
  }).optional(),
  gradientFlow: z.object({colors: z.tuple([hexColor,hexColor,hexColor]), speed: z.number().min(0).max(3)}).optional(),
  shimmer: z.object({
    enabled: z.boolean(), color: hexColor, angle: z.number().min(-180).max(180),
    width: z.number().min(0.03).max(0.8), speed: z.number().min(-3).max(3), strength: z.number().min(0).max(1),
  }).optional(),
  fire: z.object({
    enabled: z.boolean(), primary: hexColor, secondary: hexColor, patchSize: z.number().min(0.1).max(3),
    speed: z.number().min(0).max(3), strength: z.number().min(0).max(1),
    exit: z.enum(['burn','fade','cut']), duration: z.number().min(0).max(1200),
    holeSize: z.number().min(0.1).max(3), edgeColor: hexColor, edgeWidth: z.number().min(0).max(1),
    drift: z.number().min(0).max(2), direction: z.number().min(-180).max(180),
  }).optional(),
  wave: z.object({
    enabled: z.boolean(), amplitude: z.number().min(0).max(0.5), period: z.number().min(0.16).max(5),
    phase: z.number().min(0).max(1), unit: z.enum(['word','letter']),
    direction: z.enum(['alternate','above','below']),
    topColors: z.array(hexColor).min(1).max(8), bottomColors: z.array(hexColor).min(1).max(8),
  }).optional(),
  flicker: heroFlickerSchema.optional(),
  layout: z.enum(heroLayouts),
  sizeBasis: z.enum(['width', 'short-edge']),
  alignment: z.enum(heroStackAlignments),
  wordGap: z.number().min(0).max(1),
  lineStagger: z.number().min(-15).max(15).optional(),
  rotation: z.number().min(-45).max(45),
  colorRule: z.enum(heroColorRules),
  accent: hexColor,
  hero: heroTextExtrasSchema,
  small: heroTextExtrasSchema.extend({
    glowColor: hexColor,
    glowSize: z.number().min(0).max(60),
    glowStrength: z.number().min(0).max(1.5),
  }),
  halo: heroHaloSchema.optional(),
  motion: z.object({hero: heroMotionSchema, small: heroMotionSchema, exit: heroMotionSchema}).optional(),
});
export type HeroDesign = z.infer<typeof heroDesignSchema>;
export type HeroMotion = z.infer<typeof heroMotionSchema>;

const textExtras = { italic: false, skew: 0, tracking: 0, opacity: 1, boxColor: '#111111', boxOpacity: 0, boxPadding: 0.16 };
const motionDefaults: HeroMotion = {
  type: 'blur-rise', duration: 220, delay: 0, stagger: 0, easing: 'ease-out',
  blur: 8, distance: 0.08, scale: 1, reveal: 'word',
};
export const defaultHeroHalo: HeroHalo = {
  enabled: false,
  smallColor: '#ffffff',
  heroColor: '#5de6a0',
  size: 1.75,
  softness: 0.82,
  opacity: 0.24,
};
export const defaultHeroFlicker: HeroFlicker = {
  enabled: false,
  strength: 0.25,
  speed: 12,
};
export const defaultHeroDesign: HeroDesign = {
  layout: 'auto', sizeBasis: 'short-edge', alignment: 'center', wordGap: 0.24, rotation: 0,
  colorRule: 'primary', accent: '#c83032',
  hero: textExtras,
  small: { ...textExtras, glowColor: '#ffffff', glowSize: 0, glowStrength: 0 },
};
export const defaultHeroMotion = {
  hero: motionDefaults,
  small: { ...motionDefaults, type: 'rise', duration: 130, blur: 0, distance: 0.23 },
  exit: { ...motionDefaults, type: 'none', duration: 0, blur: 0 },
} satisfies NonNullable<HeroDesign['motion']>;

export const heroStackSchema = z.object({
  design: heroDesignSchema.optional(),
  heroType: z.object({
    reveal: z.enum(['letter', 'word', 'none']),
    gap: z.number().min(0).max(300),
    blur: z.number().min(0).max(20),
    gloss: z.boolean(),
    glossColor: hexColor,
    words: z.literal([1, 2]),
  }).optional(),

  // Hero word styling
  heroFont: fontName,
  heroWeight: z.literal(heroStackWeights),
  heroSize: z.number().min(4).max(30),
  heroCase: z.enum(heroStackCases),
  heroFill: z.enum(heroStackFills),
  heroColor: hexColor,
  heroGradientMid: hexColor,
  heroGradientEnd: hexColor,
  heroOutline: z.number().min(0).max(8),
  heroOutlineColor: hexColor,
  heroShadow: z.number().min(0).max(12),
  heroShadowColor: hexColor,
  heroShadowOpacity: z.number().min(0).max(1),
  heroShadowBlur: z.number().min(0).max(24),

  // Small text styling
  smallFont: fontName,
  smallWeight: z.literal(heroStackWeights),
  smallSize: z.number().min(2).max(12),
  smallCase: z.enum(heroStackCases),
  smallFill: z.enum(heroStackFills),
  smallColor: hexColor,
  smallGradientMid: hexColor,
  smallGradientEnd: hexColor,
  smallOutline: z.number().min(0).max(8),
  smallOutlineColor: hexColor,
  smallShadow: z.number().min(0).max(12),
  smallShadowColor: hexColor,
  smallShadowOpacity: z.number().min(0).max(1),
  smallShadowBlur: z.number().min(0).max(24),

  // Glow styling
  glowEnabled: z.boolean(),
  glowColor: hexColor,
  glowSize: z.number().min(0).max(60),
  glowStrength: z.number().min(0).max(1.5),

  // Layout
  lineGap: z.number().min(-0.6).max(1.5),
  heroMaxWidth: z.number().min(35).max(95),
  upperAlign: z.enum(heroStackAlignments),
  lowerAlign: z.enum([...heroStackAlignments, 'auto']),

  // Animation
  animation: z.enum(heroStackAnimations),
  animationDuration: z.number().min(0).max(600),
  animationStrength: z.number().min(0).max(2),
  exitStyle: z.enum(heroStackExitStyles),

  // Hero word selection
  heroMode: z.enum(heroStackModes),
});

export type HeroStackSettings = z.infer<typeof heroStackSchema>;

export const defaultHeroStackSettings: HeroStackSettings = {
  heroFont: 'Montserrat',
  heroWeight: 900,
  heroSize: 15,
  heroCase: 'uppercase',
  heroFill: 'gradient',
  heroColor: '#ff9500',
  heroGradientMid: '#ff6a00',
  heroGradientEnd: '#c94a00',
  heroOutline: 0,
  heroOutlineColor: '#111111',
  heroShadow: 0,
  heroShadowColor: '#000000',
  heroShadowOpacity: 0.55,
  heroShadowBlur: 6,

  smallFont: 'Montserrat',
  smallWeight: 600,
  smallSize: 5.8,
  smallCase: 'original',
  smallFill: 'solid',
  smallColor: '#ffffff',
  smallGradientMid: '#f3f4f6',
  smallGradientEnd: '#d1d5db',
  smallOutline: 0,
  smallOutlineColor: '#111111',
  smallShadow: 2.5,
  smallShadowColor: '#000000',
  smallShadowOpacity: 0.72,
  smallShadowBlur: 7,

  glowEnabled: true,
  glowColor: '#ff7a00',
  glowSize: 22,
  glowStrength: 0.75,

  lineGap: 0.16,
  heroMaxWidth: 80,
  upperAlign: 'left',
  lowerAlign: 'right',

  animation: 'rise',
  animationDuration: 100,
  animationStrength: 1,
  exitStyle: 'cut',

  heroMode: 'auto',
};

export const defaultHeroTypeSettings = {
  ...defaultHeroStackSettings,
  heroFont: 'Inter',
  heroSize: 16.24,
  heroCase: 'lowercase',
  heroFill: 'solid',
  heroColor: '#ff0000',
  smallFont: 'Inter',
  smallCase: 'lowercase',
  smallShadow: 0,
  heroMaxWidth: 75,
  lowerAlign: 'auto',
  glowColor: '#ff0000',
  glowSize: 12,
  glowStrength: 0.24,
  animationDuration: 120,
  heroType: { reveal: 'letter', gap: 90, blur: 6, gloss: true, glossColor: '#ff8a8a', words: 1 },
} satisfies HeroStackSettings;

export const defaultHeroCleanSettings = {
  ...defaultHeroStackSettings,
  heroFont: 'Archivo',
  heroSize: 9.5,
  heroMaxWidth: 75,
  heroFill: 'solid',
  heroColor: '#ffffff',
  smallFont: 'Inter',
  smallWeight: 500,
  smallSize: 4,
  smallShadow: 0,
  glowEnabled: false,
  upperAlign: 'center',
  lowerAlign: 'center',
  animationDuration: 220,
  design: {
    ...defaultHeroDesign, variant: 'clean', sizeBasis: 'width',
    hero: { ...defaultHeroDesign.hero, tracking: 0.04 },
    motion: defaultHeroMotion,
  },
} satisfies HeroStackSettings;

export const defaultNeonTierSettings = {
  ...defaultHeroCleanSettings,
  heroFont: 'Anton',
  heroWeight: 400,
  heroSize: 7.5,
  heroColor: '#ffe32b',
  smallFont: 'Poppins',
  smallWeight: 900,
  smallSize: 3,
  smallCase: 'uppercase',
  lineGap: 0.10,
  glowEnabled: true,
  glowColor: '#ff9a00',
  glowSize: 20,
  glowStrength: 0.65,
  animationDuration: 150,
  design: {
    ...defaultHeroDesign, variant: 'neon', sizeBasis: 'width',
    tiers: {topWords: 5, splitMode: 'auto'},
    hero: { ...defaultHeroDesign.hero, skew: -10 },
    small: { ...defaultHeroDesign.small, italic: true, glowColor: '#ffc77a', glowSize: 10, glowStrength: 0.4 },
    motion: {
      hero: { ...defaultHeroMotion.hero, duration: 150, blur: 5, distance: 0 },
      small: { ...defaultHeroMotion.hero, duration: 150, blur: 5, distance: 0 },
      exit: defaultHeroMotion.exit,
    },
  },
} satisfies HeroStackSettings;

export const defaultSerifGlowSettings = {
  ...defaultHeroCleanSettings,
  heroFont: 'Playfair Display',
  heroWeight: 800,
  heroSize: 6.5,
  heroCase: 'original',
  heroFill: 'solid',
  heroColor: '#5de6a0',
  heroOutline: 0,
  heroShadow: 0,
  smallFont: 'Inter',
  smallWeight: 700,
  smallSize: 4,
  smallCase: 'original',
  smallFill: 'solid',
  smallColor: '#ffffff',
  smallOutline: 0,
  smallShadow: 0,
  glowEnabled: true,
  glowColor: '#5de6a0',
  glowSize: 18,
  glowStrength: 0.65,
  lineGap: -0.18,
  heroMaxWidth: 75,
  upperAlign: 'center',
  lowerAlign: 'center',
  animationDuration: 330,
  exitStyle: 'cut',
  heroMode: 'auto',
  design: {
    ...defaultHeroDesign,
    variant: 'serifGlow',
    layout: 'auto',
    sizeBasis: 'width',
    alignment: 'center',
    wordGap: 0.24,
    hero: { ...defaultHeroDesign.hero, italic: true, tracking: -0.01 },
    small: { ...defaultHeroDesign.small, italic: false, tracking: -0.02, glowColor: '#ffffff', glowSize: 10, glowStrength: 0.35 },
    halo: { ...defaultHeroHalo, enabled: true },
    motion: {
      hero: { ...defaultHeroMotion.hero, type: 'blur-rise', duration: 330, delay: 0, stagger: 0, easing: 'ease-out', blur: 6, distance: 0, scale: 1, reveal: 'word' },
      small: { ...defaultHeroMotion.small, type: 'rise', duration: 180, delay: 0, stagger: 0, easing: 'ease-out', blur: 0, distance: 0.5, scale: 1, reveal: 'word' },
      exit: { ...defaultHeroMotion.exit, type: 'none', duration: 0, blur: 0, distance: 0 },
    },
  },
} satisfies HeroStackSettings;

const bottomTierDesign = {
  ...defaultHeroDesign, sizeBasis: 'width',
  tiers: { topWords: 4, bottomWords: 3, heroLine: 'bottom', splitMode: 'auto' },
} satisfies HeroDesign;

export const defaultPurpleShimmerSettings = {
  ...defaultHeroCleanSettings,
  heroFont: 'Anton', heroWeight: 400, heroSize: 9, heroColor: '#9b0fc4',
  smallFont: 'Montserrat', smallWeight: 700, smallSize: 3, smallCase: 'uppercase',
  glowEnabled: true, glowColor: '#a224c8', glowSize: 18, glowStrength: 0.44,
  design: {
    ...bottomTierDesign, variant: 'purple',
    shimmer: {enabled: true, color: '#e9b8f5', angle: 35, width: 0.32, speed: 0.34, strength: 0.64},
    motion: {
      hero: {...defaultHeroMotion.hero, type: 'rise', duration: 230, distance: 0.33, blur: 0},
      small: {...defaultHeroMotion.small, type: 'fade', duration: 120, distance: 0},
      exit: {...defaultHeroMotion.exit, type: 'fade', duration: 70, easing: 'linear'},
    },
  },
} satisfies HeroStackSettings;

export const defaultFireBurnSettings = {
  ...defaultPurpleShimmerSettings,
  heroSize: 7, heroColor: '#ffe600',
  smallFont: 'Bangers', smallWeight: 400, smallSize: 3.5, smallColor: '#ffe600',
  glowColor: '#ff5019', glowSize: 18, glowStrength: 0.65,
  design: {
    ...bottomTierDesign, variant: 'fire',
    tiers: {...bottomTierDesign.tiers, topWords: 6},
    small: {...defaultHeroDesign.small, tracking: 0.08, glowColor: '#ff5720', glowSize: 12, glowStrength: 0.46},
    fire: {
      enabled: true, primary: '#ffe600', secondary: '#ff7a00', patchSize: 0.85, speed: 0.38, strength: 0.68,
      exit: 'burn', duration: 260, holeSize: 0.65, edgeColor: '#ff7a00', edgeWidth: 0.28, drift: 0.18, direction: -90,
    },
    motion: {
      hero: {...defaultHeroMotion.hero, type: 'fade', duration: 130, blur: 0, distance: 0},
      small: {...defaultHeroMotion.small, type: 'fade', duration: 130, distance: 0},
      exit: defaultHeroMotion.exit,
    },
  },
} satisfies HeroStackSettings;

export const defaultBounceWaveSettings = {
  ...defaultHeroCleanSettings,
  heroFont: 'Montserrat', heroWeight: 800, heroSize: 4, heroMaxWidth: 80, heroShadow: 0.8,
  heroShadowOpacity: 0.25, smallFont: 'Montserrat', smallWeight: 800, smallSize: 4, smallCase: 'uppercase',
  smallColor: '#ff7a00', smallShadow: 0.8, smallShadowOpacity: 0.25, lineGap: 0.08,
  design: {
    ...defaultHeroDesign, variant: 'wave', sizeBasis: 'width',
    tiers: {topWords: 4, bottomWords: 4, splitMode: 'auto'},
    wave: {
      enabled: true, amplitude: 0.12, period: 0.8, phase: 0.16, unit: 'word', direction: 'alternate',
      topColors: ['#ffffff','#fff8dc'], bottomColors: ['#ff7a00','#ffc266'],
    },
    motion: {
      hero: {...defaultHeroMotion.hero, type: 'rise', duration: 100, distance: 0.3, blur: 0},
      small: {...defaultHeroMotion.small, type: 'rise', duration: 100, distance: 0.3},
      exit: defaultHeroMotion.exit,
    },
  },
} satisfies HeroStackSettings;

export const defaultRedNeonSettings = {
  ...defaultHeroCleanSettings,
  heroFont: 'Bebas Neue',
  heroWeight: 400,
  heroSize: 6.5,
  heroCase: 'uppercase',
  heroFill: 'solid',
  heroColor: '#ff5a5a',
  heroOutline: 1.4,
  heroOutlineColor: '#e10600',
  heroShadow: 0,
  smallFont: 'Montserrat',
  smallWeight: 800,
  smallSize: 3,
  smallCase: 'uppercase',
  smallFill: 'solid',
  smallColor: '#ffffff',
  smallOutline: 0,
  smallShadow: 0,
  glowEnabled: true,
  glowColor: '#c40000',
  glowSize: 28,
  glowStrength: 0.95,
  lineGap: 0.04,
  heroMaxWidth: 75,
  upperAlign: 'center',
  lowerAlign: 'center',
  animationDuration: 300,
  exitStyle: 'cut',
  heroMode: 'auto',
  design: {
    ...defaultHeroDesign,
    variant: 'redNeon',
    sizeBasis: 'width',
    alignment: 'center',
    wordGap: 0.24,
    tiers: { topWords: 3, bottomWords: 4, heroLine: 'top', splitMode: 'auto' },
    hero: { ...defaultHeroDesign.hero, tracking: 0.03, glowLayers: 2 },
    small: { ...defaultHeroDesign.small, tracking: 0.01, glowColor: '#ffffff', glowSize: 12, glowStrength: 0.55, glowLayers: 1 },
    flicker: { ...defaultHeroFlicker },
    motion: {
      hero: { ...defaultHeroMotion.hero, type: 'rise', direction: 'up', duration: 300, delay: 0, stagger: 0, easing: 'ease-out', blur: 0, distance: 0.5, scale: 1, reveal: 'word' },
      small: { ...defaultHeroMotion.small, type: 'rise', direction: 'up', duration: 300, delay: 0, stagger: 0, easing: 'ease-out', blur: 0, distance: 0.5, scale: 1, reveal: 'word' },
      exit: { ...defaultHeroMotion.exit, type: 'none', duration: 0, blur: 0, distance: 0 },
    },
  },
} satisfies HeroStackSettings;

export const defaultGoldStackSettings = {
  ...defaultHeroCleanSettings,
  heroFont: 'Inter',
  heroWeight: 800,
  heroSize: 4.5,
  heroCase: 'uppercase',
  heroFill: 'gradient',
  heroColor: '#d89a1e',
  heroGradientMid: '#e7c544',
  heroGradientEnd: '#f5f06a',
  heroOutline: 0,
  heroShadow: 2.2,
  heroShadowColor: '#000000',
  heroShadowOpacity: 0.5,
  heroShadowBlur: 9,
  smallFont: 'Inter',
  smallWeight: 700,
  smallSize: 3.4,
  smallCase: 'uppercase',
  smallFill: 'solid',
  smallColor: '#ffffff',
  smallGradientMid: '#e5e7eb',
  smallGradientEnd: '#cbd5e1',
  smallOutline: 0,
  smallShadow: 2,
  smallShadowColor: '#000000',
  smallShadowOpacity: 0.45,
  smallShadowBlur: 8,
  glowEnabled: false,
  glowSize: 0,
  glowStrength: 0,
  lineGap: -0.04,
  heroMaxWidth: 75,
  upperAlign: 'center',
  lowerAlign: 'center',
  animationDuration: 200,
  exitStyle: 'cut',
  heroMode: 'auto',
  design: {
    ...defaultHeroDesign,
    variant: 'goldStack',
    sizeBasis: 'width',
    alignment: 'center',
    wordGap: 0.24,
    lineStagger: 1.8,
    tiers: { topWords: 4, bottomWords: 4, heroLine: 'bottom', splitMode: 'auto', shortLine: 'top' },
    hero: { ...defaultHeroDesign.hero, tracking: -0.01, gradientAngle: 90, gradientScope: 'line' },
    small: { ...defaultHeroDesign.small, tracking: -0.01, gradientAngle: 90, gradientScope: 'line' },
    motion: {
      hero: { ...defaultHeroMotion.hero, type: 'rise', direction: 'up', duration: 200, delay: 0, stagger: 0, easing: 'ease-out', blur: 0, distance: 0.25, scale: 1, reveal: 'word' },
      small: { ...defaultHeroMotion.small, type: 'rise', direction: 'up', duration: 200, delay: 0, stagger: 0, easing: 'ease-out', blur: 0, distance: 0.25, scale: 1, reveal: 'word' },
      exit: { ...defaultHeroMotion.exit, type: 'none', duration: 0, blur: 0, distance: 0 },
    },
  },
} satisfies HeroStackSettings;

const heroVariants = {
  clean: {name: 'Hero Clean', settings: defaultHeroCleanSettings},
  neon: {name: 'Neon Two-Tier', settings: defaultNeonTierSettings},
  serifGlow: {name: 'Serif Glow', settings: defaultSerifGlowSettings},
  redNeon: {name: 'Red Neon', settings: defaultRedNeonSettings},
  goldStack: {name: 'Gold Stack', settings: defaultGoldStackSettings},
  purple: {name: 'Purple Shimmer', settings: defaultPurpleShimmerSettings},
  fire: {name: 'Fire Burn', settings: defaultFireBurnSettings},
  wave: {name: 'Bounce Wave', settings: defaultBounceWaveSettings},
} as const;

export const heroStackPresetName = (settings?: Partial<HeroStackSettings> | null) =>
  settings?.design?.variant ? heroVariants[settings.design.variant].name : settings?.heroType ? 'Hero Type' : 'Hero Stack';

export function isHeroStackWord(index: number, first: number | null | undefined, settings?: HeroStackSettings | null) {
  return first != null && index >= first && index < first + (settings?.heroType?.words ?? 1);
}

export interface HeroStackWordInput {
  text: string;
  start: number;
  end: number;
  emphasis?: 'none' | 'soft' | 'strong';
  style?: {
    font?: string; fontWeight?: number | null; color?: string; scale?: number;
    background?: string; tilt?: number; position?: {x: number; y: number};
    motionIn?: string; motionOut?: string; italic?: boolean;
  };
}

export interface HeroStackCueInput {
  id: string;
  start: number;
  end: number;
  text: string;
  words?: readonly HeroStackWordInput[];
  heroWord?: number | null;
  heroOrdinal?: number;
  heroSplit?: number;
  untimedWordStyles?: readonly {index: number; text: string; style: NonNullable<HeroStackWordInput['style']>}[];
}

export interface HeroStackStyleInput {
  x: number;
  y: number;
  opacity?: number;
  heroStack?: Partial<HeroStackSettings> | null;
}

export interface HeroStackMeasureResult {
  width: number;
  ascent?: number;
  descent?: number;
  baseline?: number;
}

export type HeroStackMeasurer = (
  text: string,
  font: string,
  weight: number,
  fontSize: number,
  isDevanagari: boolean,
  letterSpacing?: number,
  italic?: boolean,
) => HeroStackMeasureResult;

export interface HeroStackPlacedWord {
  wordIndex: number;
  text: string;
  rawText: string;
  letterSpacing?: number;
  italic?: boolean;
  revealEdges?: number[];
  paletteIndex?: number;
  override?: HeroStackWordInput['style'];
  baseline?: number;
  lineSpan?: { offsetX: number; width: number };
  start: number;
  end: number;
  isHero: boolean;
  zone: 'upper' | 'hero' | 'lower' | 'plain';
  lineIndex: number;
  font: string;
  weight: number;
  fontSize: number;
  isDevanagari: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HeroStackLayout {
  cueId: string;
  seed?: number;
  heroOrdinal?: number;
  motion?: Map<number, ReturnType<typeof planWordMotion>>;
  width: number;
  height: number;
  heroIndex: number | null;
  heroFontSize: number;
  smallFontSize: number;
  heroBox?: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    centerX: number;
    centerY: number;
    width: number;
    height: number;
  };
  bounds: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  words: HeroStackPlacedWord[];
}

export interface HeroStackWordAnimState {
  visible: boolean;
  opacity: number;
  scale: number;
  offsetY: number;
  settled: boolean;
}

export interface HeroStackCueExitState {
  visible: boolean;
  opacity: number;
  offsetY: number;
  settled: boolean;
}

const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const DEVANAGARI_RE = /\p{Script=Devanagari}/u;
const EMOJI_FALLBACK = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

const FILLER_WORDS = new Set(
  (
    'the a an to for of in on and or it is are was were be been being by with this that these those ' +
    'you your our we they them he she his her i my me can could will would should have has had do does did ' +
    'but from as at not so if then than just very also into out up down about its all any more some there here ' +
    'what when where who how why ' +
    'hai hain tha thi the ho hon hona to ka ki ke ko se aur mein me par pe bhi ek ap aap aapke aapki aapka ' +
    'hum ham yeh ye wo woh us is lekin ya raha rahe rahi jo kya bahut liye kar kare karna jisase jisse ' +
    'apna apni apne sab sabhi ab jab tab yahan wahan nahi mat sirf lekar aaya aayi hone' +
    ' है हैं था थी थे हो हों तो का की के को से और में पर भी एक आप आपके आपकी आपका हम यह वह इस उस ' +
    'लेकिन या रहा रहे रही जो क्या बहुत लिए कर करें जिससे अपना अपनी अपने अब जब तब नहीं मत सिर्फ लेकर आया आई होने वाला वाले वाली'
  ).split(/\s+/),
);

const NINE_HUNDRED_FONTS = new Set(['Montserrat', 'Inter', 'Archivo', 'Playfair Display']);
const EIGHT_HUNDRED_FONTS = new Set(['Poppins', 'Barlow', 'Barlow Condensed', 'Figtree']);
const SINGLE_WEIGHT_FONTS = new Set([
  'Bebas Neue', 'Archivo Black', 'Bangers', 'Instrument Serif', 'Anton', 'DM Serif Text', 'Space Mono',
]);
const TWO_WEIGHT_FONTS = new Set(['Noto Sans Devanagari', 'DejaVu Sans', 'DejaVu Serif', 'DejaVu Sans Mono']);

export function resolveHeroStackSettings(partial?: Partial<HeroStackSettings> | null): HeroStackSettings {
  if (!partial) return { ...defaultHeroStackSettings };
  const defaults = partial.design?.variant ? heroVariants[partial.design.variant].settings
    : partial.heroType ? defaultHeroTypeSettings : defaultHeroStackSettings;
  return {...defaults, ...partial};
}

export function splitGraphemes(text: string): string[] {
  return Array.from(graphemeSegmenter.segment(text), part => part.segment);
}

export function formatHeroStackCase(text: string, textCase: HeroStackCase): string {
  if (textCase === 'uppercase') return text.toUpperCase();
  if (textCase === 'lowercase') return text.toLowerCase();
  if (textCase === 'title') return text.replace(/\p{L}/u, ch => ch.toUpperCase());
  return text;
}

export function heroStackAvailableWeights(font: string, extended = false): readonly HeroStackWeight[] {
  if (NINE_HUNDRED_FONTS.has(font) || (extended && font === 'Poppins')) return [400, 500, 600, 700, 800, 900];
  if (EIGHT_HUNDRED_FONTS.has(font)) return [400, 500, 600, 700, 800];
  if (SINGLE_WEIGHT_FONTS.has(font)) return [400];
  if (TWO_WEIGHT_FONTS.has(font)) return [400, 700];
  // Custom uploaded font: pass weight directly.
  return [400, 500, 600, 700, 800, 900];
}

export function resolveHeroStackWeight(font: string, desired: number, extended = false): HeroStackWeight {
  const available = heroStackAvailableWeights(font, extended);
  if (available.includes(desired as HeroStackWeight)) return desired as HeroStackWeight;
  let best = available[0] ?? 400;
  for (const candidate of available) {
    if (Math.abs(candidate - desired) < Math.abs(best - desired)) best = candidate;
  }
  return best;
}

export function resolveHeroStackRunFont(text: string, requestedFont: string, desiredWeight: number, extended = false): {
  font: string;
  weight: HeroStackWeight;
  isDevanagari: boolean;
} {
  const isDevanagari = DEVANAGARI_RE.test(text);
  const font = isDevanagari && (extended || requestedFont !== 'Poppins') && requestedFont !== 'Noto Sans Devanagari'
    ? 'Noto Sans Devanagari'
    : requestedFont;
  const weight = resolveHeroStackWeight(font, desiredWeight, extended);
  return { font, weight, isDevanagari };
}

export function buildHeroStackCanvasFont(font: string, weight: number, fontSize: number, italic = false): string {
  return `${italic ? 'italic ' : ''}${weight} ${fontSize}px "${font}", "Noto Sans Devanagari", ${EMOJI_FALLBACK}`;
}

function cueWords(cue: HeroStackCueInput): HeroStackWordInput[] {
  if (cue.words && cue.words.length > 0) return [...cue.words];
  const tokens = cue.text.match(/\S+/gu) ?? [];
  if (!tokens.length) return [];
  const step = Math.max(0.001, (cue.end - cue.start) / tokens.length);
  return tokens.map((text, index) => ({
    text,
    style: cue.untimedWordStyles?.find(mark => mark.index === index && mark.text === text)?.style,
    start: cue.start + index * step,
    end: index === tokens.length - 1 ? cue.end : cue.start + (index + 1) * step,
  }));
}

function normalizeToken(text: string): string {
  return text.normalize('NFKC').replace(/^\p{P}+|\p{P}+$/gu, '');
}

/** Pick the best auto hero word index inside a single cue, ignoring cross-cue cooldown. */
export function pickAutoHeroCandidate(words: readonly HeroStackWordInput[]): number | null {
  let bestIndex = -1;
  let bestPrimary = 0;
  let bestGraphemes = 0;
  let bestChars = 0;

  for (let i = 0; i < words.length; i++) {
    const raw = normalizeToken(words[i].text);
    if (!raw || !/[\p{L}\p{N}]/u.test(raw)) continue;
    const lower = raw.toLowerCase();
    if (FILLER_WORDS.has(lower)) continue;

    const graphemes = splitGraphemes(raw);
    const gLen = graphemes.length;
    const isDeva = DEVANAGARI_RE.test(raw);
    const hasEmphasis = words[i].emphasis === 'strong' || words[i].emphasis === 'soft';
    const isNumeric = /^\p{Nd}/u.test(raw);

    if (isDeva) {
      // Devanagari clusters compress multiple code points into 2-3 graphemes (e.g. पैसों, फ्लैट, प्रॉपर्टी).
      if (gLen < 2 || raw.length < 3) continue;
    } else {
      const minLen = hasEmphasis || isNumeric ? 3 : 4;
      if (gLen < minLen) continue;
    }

    const primary = isDeva
      ? raw.replace(/[\u0900-\u0903\u093C\u094D]/gu, '').length
      : gLen;
    const bonus = hasEmphasis ? 0.5 : 0;
    const score = primary + bonus;

    if (
      score > bestPrimary ||
      (score === bestPrimary && gLen > bestGraphemes) ||
      (score === bestPrimary && gLen === bestGraphemes && raw.length > bestChars)
    ) {
      bestIndex = i;
      bestPrimary = score;
      bestGraphemes = gLen;
      bestChars = raw.length;
    }
  }

  return bestIndex >= 0 ? bestIndex : null;
}

/**
 * Deterministic hero word selection across a sequence of cues.
 * - Manual `caption.heroWord` ALWAYS wins (`number` = explicit word, `null` = explicitly no hero).
 * - In `heroMode: 'auto'`, picks the longest non-filler word and avoids back-to-back auto heroes
 *   so hero emphasis doesn't trigger in every cue.
 * - In `heroMode: 'none'`, only manual hero picks appear.
 */
export function resolveHeroWordMap(
  cues: readonly HeroStackCueInput[],
  heroMode: HeroStackMode = 'auto',
): Map<string, number | null> {
  const result = new Map<string, number | null>();
  let previousHadHero = false;

  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    const words = cueWords(cue);
    if (!words.length) {
      result.set(cue.id, null);
      continue;
    }

    // Manual choice always wins.
    if (cue.heroWord === null) {
      result.set(cue.id, null);
      previousHadHero = false;
      continue;
    }
    if (typeof cue.heroWord === 'number' && Number.isInteger(cue.heroWord) && cue.heroWord >= 0 && cue.heroWord < words.length) {
      result.set(cue.id, cue.heroWord);
      previousHadHero = true;
      continue;
    }

    if (heroMode !== 'auto') {
      result.set(cue.id, null);
      previousHadHero = false;
      continue;
    }

    // Auto mode: do not trigger hero in consecutive cues.
    if (previousHadHero) {
      result.set(cue.id, null);
      previousHadHero = false;
      continue;
    }

    const candidate = pickAutoHeroCandidate(words);
    result.set(cue.id, candidate);
    previousHadHero = candidate !== null;
  }

  return result;
}

export function resolveHeroWordForCue(
  cue: HeroStackCueInput,
  settings: HeroStackSettings,
  allCues?: readonly HeroStackCueInput[],
): number | null {
  if (allCues && allCues.length > 0) {
    const map = resolveHeroWordMap(allCues, settings.heroMode);
    if (map.has(cue.id)) return map.get(cue.id) ?? null;
  }
  const map = resolveHeroWordMap([cue], settings.heroMode);
  return map.get(cue.id) ?? null;
}

function estimateGraphemeEm(grapheme: string, weight: number, isDevanagari: boolean): number {
  const boldFactor = weight >= 800 ? 1.12 : weight >= 600 ? 1.05 : 1;
  if (isDevanagari) return 0.92 * boldFactor;
  if (grapheme === ' ') return 0.28;
  if (/^[ilI.,'!:|1]$/.test(grapheme)) return 0.34 * boldFactor;
  if (/^[mwMW@%]$/.test(grapheme)) return 0.94 * boldFactor;
  if (/^[A-Z]$/.test(grapheme)) return 0.72 * boldFactor;
  if (/^[a-z0-9]$/.test(grapheme)) return 0.60 * boldFactor;
  return 0.85 * boldFactor;
}

/** Deterministic fallback measurer for headless Node unit tests (no Canvas2D context required). */
export const fallbackHeroStackMeasurer: HeroStackMeasurer = (text, _font, weight, fontSize, isDevanagari, letterSpacing = 0) => {
  const graphemes = splitGraphemes(text);
  const emWidth = graphemes.reduce((sum, g) => sum + estimateGraphemeEm(g, weight, isDevanagari), 0);
  return {
    width: emWidth * fontSize + graphemes.length * letterSpacing,
    ascent: fontSize * (isDevanagari ? 0.84 : 0.74),
    descent: fontSize * (isDevanagari ? 0.28 : 0.20),
  };
};

type Any2DContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Create a cached Canvas2D measurer shared identically between preview and export worker. */
export function createHeroStackMeasurer(ctx: Any2DContext): HeroStackMeasurer {
  const cache = new Map<string, HeroStackMeasureResult>();
  return (text, font, weight, fontSize, _isDevanagari, letterSpacing = 0, italic = false) => {
    const fontStr = buildHeroStackCanvasFont(font, weight, fontSize, italic);
    const key = `${fontStr}\0${letterSpacing}\0${text}`;
    const hit = cache.get(key);
    if (hit) return hit;
    ctx.font = fontStr;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${letterSpacing}px`;
    const metrics = ctx.measureText(text);
    const result: HeroStackMeasureResult = {
      width: metrics.width,
      ascent: metrics.actualBoundingBoxAscent || undefined,
      descent: metrics.actualBoundingBoxDescent || undefined,
      baseline: (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2,
    };
    if (cache.size > 4096) cache.clear();
    cache.set(key, result);
    return result;
  };
}

interface MeasuredWordToken {
  wordIndex: number;
  text: string;
  rawText: string;
  start: number;
  end: number;
  font: string;
  weight: HeroStackWeight;
  isDevanagari: boolean;
  width: number;
  fontSize: number;
  override?: HeroStackWordInput['style'];
  italic?: boolean;
}

function measureSmallTokens(
  items: ReadonlyArray<{ word: HeroStackWordInput; wordIndex: number }>,
  settings: HeroStackSettings,
  fontSize: number,
  measure: HeroStackMeasurer,
): { tokens: MeasuredWordToken[]; spaceWidth: number } {
  const design = settings.design;
  const baseFont = resolveHeroStackRunFont(' ', settings.smallFont, settings.smallWeight, Boolean(design));
  const spaceWidth = design ? fontSize * (design.small.wordGap ?? design.wordGap) : Math.max(fontSize * 0.24, measure(' ', baseFont.font, baseFont.weight, fontSize, false).width);
  const tokens = items.map(({ word, wordIndex }) => {
    const displayText = formatHeroStackCase(word.text, settings.smallCase);
    const override = design ? word.style : undefined;
    const resolved = resolveHeroStackRunFont(displayText, override?.font ?? settings.smallFont, override?.fontWeight ?? settings.smallWeight, Boolean(design));
    const size = fontSize * (override?.scale ?? 1);
    const spacing = resolved.isDevanagari ? 0 : (design?.small.tracking ?? 0) * size;
    const italic = !resolved.isDevanagari && (override?.italic ?? design?.small.italic);
    const m = measure(displayText, resolved.font, resolved.weight, size, resolved.isDevanagari, spacing, italic);
    return {
      wordIndex,
      text: displayText,
      rawText: word.text,
      start: word.start,
      end: word.end,
      font: resolved.font,
      weight: resolved.weight,
      isDevanagari: resolved.isDevanagari,
      width: m.width,
      fontSize: size,
      override,
      italic,
    };
  });
  return { tokens, spaceWidth };
}

function lineAdvanceWidth(line: readonly MeasuredWordToken[], spaceWidth: number): number {
  if (!line.length) return 0;
  let w = 0;
  for (let i = 0; i < line.length; i++) {
    if (i > 0) w += spaceWidth;
    w += line[i].width;
  }
  return w;
}

function wrapTokensGreedy(
  tokens: readonly MeasuredWordToken[],
  maxLineWidth: number,
  spaceWidth: number,
): MeasuredWordToken[][] {
  if (!tokens.length) return [];
  const lines: MeasuredWordToken[][] = [];
  let current: MeasuredWordToken[] = [];
  let used = 0;
  for (const token of tokens) {
    const addition = current.length ? spaceWidth + token.width : token.width;
    if (current.length > 0 && used + addition > maxLineWidth) {
      lines.push(current);
      current = [token];
      used = token.width;
    } else {
      current.push(token);
      used += addition;
    }
  }
  if (current.length) lines.push(current);
  return lines;
}

function wrapTokensMaxTwoLines(
  tokens: readonly MeasuredWordToken[],
  maxLineWidth: number,
  spaceWidth: number,
): MeasuredWordToken[][] {
  if (!tokens.length) return [];
  const singleWidth = lineAdvanceWidth(tokens, spaceWidth);
  if (singleWidth <= maxLineWidth || tokens.length === 1) {
    return [[...tokens]];
  }
  // Find the balanced 2-line split minimizing the wider line width.
  let bestSplit = 1;
  let bestMax = Infinity;
  let bestDiff = Infinity;
  for (let split = 1; split < tokens.length; split++) {
    const w1 = lineAdvanceWidth(tokens.slice(0, split), spaceWidth);
    const w2 = lineAdvanceWidth(tokens.slice(split), spaceWidth);
    const widest = Math.max(w1, w2);
    const diff = Math.abs(w1 - w2);
    if (widest < bestMax - 0.5 || (Math.abs(widest - bestMax) <= 0.5 && diff < bestDiff)) {
      bestMax = widest;
      bestDiff = diff;
      bestSplit = split;
    }
  }
  return [tokens.slice(0, bestSplit), tokens.slice(bestSplit)];
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return (min + max) / 2;
  return Math.max(min, Math.min(max, value));
}

function computeAlignedLineLeft(
  align: HeroStackAlignment,
  lineWidth: number,
  heroLeft: number,
  heroCenterX: number,
  heroRight: number,
  safeMarginX: number,
  canvasWidth: number,
): number {
  const rawLeft = align === 'left'
    ? heroLeft
    : align === 'right'
      ? heroRight - lineWidth
      : heroCenterX - lineWidth / 2;
  return clamp(rawLeft, safeMarginX, canvasWidth - safeMarginX - lineWidth);
}

/**
 * Compute the FULL deterministic layout of a cue ONCE (independent of timestamp).
 * Words are later revealed at their start times without ever shifting position.
 */
function cappedTierSplit(words: readonly HeroStackWordInput[], cue: HeroStackCueInput,
  tiers: NonNullable<HeroDesign['tiers']>, width: number, settings: HeroStackSettings, measure: HeroStackMeasurer) {
  const min = Math.max(0, words.length - (tiers.bottomWords ?? words.length));
  const max = Math.min(words.length, tiers.topWords);
  if (cue.heroSplit != null) return clamp(cue.heroSplit, min, max);
  const bottomHero = tiers.heroLine === 'bottom';
  const preferred = bottomHero && tiers.shortLine !== 'top' ? min : max;
  if (tiers.splitMode === 'count' || words.length < 2) return preferred;
  if (tiers.splitMode === 'auto') {
    const naturalBreaks = words.slice(0, -1).flatMap((word, index) => {
      const split = index + 1;
      const pause = words[split].start - word.end;
      const punctuation = /[,.!?;:\u0964\u0965][”"')]*$/u.test(word.text);
      return split >= min && split <= max && (punctuation || pause > 0.14)
        ? [{split, score: pause + (punctuation ? 0.22 : 0)}] : [];
    });
    const best = naturalBreaks.sort((a,b)=>b.score-a.score)[0];
    if (best) return best.split;
    if (min === 0 || max === words.length) return preferred;
  }
  let bestSplit = preferred;
  let bestFit = Infinity;
  for (let split = Math.max(1, min); split <= Math.min(words.length - 1, max); split++) {
    const lineWidth = (line: readonly HeroStackWordInput[], hero: boolean) => {
      const size = width * (hero ? settings.heroSize : settings.smallSize) / 100;
      const family = hero ? settings.heroFont : settings.smallFont;
      const weight = hero ? settings.heroWeight : settings.smallWeight;
      const casing = hero ? settings.heroCase : settings.smallCase;
      return line.reduce((total, word, index) => {
        const run = resolveHeroStackRunFont(word.text, family, weight, true);
        return total + measure(formatHeroStackCase(word.text, casing), run.font, run.weight, size, run.isDevanagari).width
          + (index ? size * (settings.design?.wordGap ?? 0.24) : 0);
      }, 0);
    };
    const fit = Math.max(lineWidth(words.slice(0,split), !bottomHero), lineWidth(words.slice(split), bottomHero));
    if (fit < bestFit) {
      bestSplit = split;
      bestFit = fit;
    }
  }
  return bestSplit;
}

export function computeHeroStackLayout(
  cue: HeroStackCueInput,
  style: HeroStackStyleInput,
  width: number,
  height: number,
  heroIndex: number | null,
  measure: HeroStackMeasurer = fallbackHeroStackMeasurer,
): HeroStackLayout {
  const settings = resolveHeroStackSettings(style.heroStack);
  const words = cueWords(cue);
  if (!words.length || width <= 0 || height <= 0) {
    return {
      cueId: cue.id,
      width,
      height,
      heroIndex: null,
      heroFontSize: 0,
      smallFontSize: 0,
      bounds: { left: width * style.x, top: height * style.y, width: 0, height: 0 },
      words: [],
    };
  }

  const shortEdge = Math.min(width, height);
  const safeMarginX = Math.max(8, width * 0.04);
  const safeMarginY = Math.max(8, height * 0.04);
  const maxSafeWidth = Math.max(24, width - safeMarginX * 2);
  const anchorX = clamp(style.x, 0.05, 0.95) * width;
  const anchorY = clamp(style.y, 0.05, 0.95) * height;

  const design = settings.design;
  const sizeBase = design?.sizeBasis === 'width' ? width : shortEdge;
  const baseHeroFontSize = sizeBase * (settings.heroSize / 100);
  let smallFontSize = sizeBase * (settings.smallSize / 100);
  const tiers = design?.tiers;
  const cappedSplit = tiers?.bottomWords ? cappedTierSplit(words, cue, tiers, width, settings, measure) : undefined;
  const bottomHero = tiers?.heroLine === 'bottom';
  const wave = design?.wave;
  const validHeroIndex = bottomHero ? (cappedSplit === words.length ? null : cappedSplit ?? 0) : tiers ? 0 : design?.layout !== 'plain' && heroIndex !== null && heroIndex >= 0 && heroIndex < words.length ? heroIndex : null;

  const smallWord = (token: MeasuredWordToken, zone: HeroStackPlacedWord['zone'], lineIndex: number,
    x: number, y: number, height: number): HeroStackPlacedWord => {
    const spacing = token.isDevanagari ? 0 : (design?.small.tracking ?? 0) * token.fontSize;
    return {
      ...token, isHero: false, zone, lineIndex, height,
      x: token.override?.position ? token.override.position.x * width - token.width / 2 : x,
      y: token.override?.position ? token.override.position.y * styleHeight : y,
      ...(design && {
        letterSpacing: spacing,
        revealEdges: (design.motion?.small.reveal === 'letter' || design.motion?.exit.reveal === 'letter' || wave?.unit === 'letter') && !token.isDevanagari
          ? measureRevealEdges(token.text, token.width, text => measure(text, token.font, token.weight, token.fontSize, false, spacing, token.italic).width)
          : undefined,
      }),
    };
  };
  const styleHeight = height;

  // --- CASE 1: NO HERO (plain small text, max 2 lines) ---
  if (validHeroIndex === null) {
    const indexed = words.map((word, wordIndex) => ({ word, wordIndex }));
    const plainMaxW = Math.min(maxSafeWidth, width * (tiers ? settings.heroMaxWidth / 100 : 0.88));
    let measured = measureSmallTokens(indexed, settings, smallFontSize, measure);
    let lines = tiers ? [measured.tokens] : wrapTokensMaxTwoLines(measured.tokens, plainMaxW, measured.spaceWidth);
    const widest = Math.max(...lines.map(line => lineAdvanceWidth(line, measured.spaceWidth)), 0);
    const maxPlainWidth = tiers ? plainMaxW : maxSafeWidth;
    if (widest > maxPlainWidth && widest > 0) {
      const shrink = maxPlainWidth / widest;
      smallFontSize *= shrink;
      measured = measureSmallTokens(indexed, settings, smallFontSize, measure);
      lines = tiers ? [measured.tokens] : wrapTokensMaxTwoLines(measured.tokens, maxSafeWidth, measured.spaceWidth);
    }

    const anyDeva = measured.tokens.some(t => t.isDevanagari);
    const smallLineHeight = smallFontSize * (anyDeva ? 1.32 : 1.18);
    const totalH = lines.length * smallLineHeight;
    const topY = clamp(anchorY - totalH / 2, safeMarginY, height - safeMarginY - totalH);

    const placed: HeroStackPlacedWord[] = [];
    lines.forEach((line, lineIndex) => {
      const lineW = lineAdvanceWidth(line, measured.spaceWidth);
      const alignment = design?.alignment ?? 'center';
      let cursorX = computeAlignedLineLeft(alignment, lineW, anchorX, anchorX, anchorX, safeMarginX, width);
      const lineStartX = cursorX;
      const centerY = topY + (lineIndex + 0.5) * smallLineHeight;
      for (const token of line) {
        const placedWord = smallWord(token, 'plain', lineIndex, cursorX, centerY, smallLineHeight);
        if (design) placedWord.lineSpan = { offsetX: placedWord.x - lineStartX, width: Math.max(1, lineW) };
        placed.push(placedWord);
        cursorX += token.width + measured.spaceWidth;
      }
    });

    return prepareMotion(finalizeLayout(cue.id, width, height, null, baseHeroFontSize, smallFontSize, undefined, placed), cue, settings);
  }

  // --- CASE 2: HERO PRESENT ---
  const type = settings.heroType;
  const tierLimit = tiers ? Math.min(words.length, tiers.topWords) : 0;
  let tierSplit = tierLimit;
  if (cappedSplit != null) {
    tierSplit = cappedSplit;
  } else if (tiers && cue.heroSplit != null) {
    tierSplit = clamp(cue.heroSplit, 1, tierLimit);
  } else if (tiers && tiers.splitMode !== 'count') {
    const maxWidth = width * settings.heroMaxWidth / 100;
    const space = baseHeroFontSize * (design.hero.wordGap ?? design.wordGap);
    let used = 0;
    let pause = 0;
    for (let index = 0; index < tierLimit; index++) {
      const text = formatHeroStackCase(words[index].text, settings.heroCase);
      const run = resolveHeroStackRunFont(text, settings.heroFont, settings.heroWeight, true);
      used += (index ? space : 0) + measure(text, run.font, run.weight, baseHeroFontSize, run.isDevanagari,
        run.isDevanagari ? 0 : design.hero.tracking * baseHeroFontSize, design.hero.italic && !run.isDevanagari).width;
      if (used > maxWidth && index > 0) {
        tierSplit = index;
        break;
      }
      if (/[,.!?;:\u0964\u0965]$/.test(text) || (words[index + 1]?.start ?? 0) - words[index].end > 0.14) pause = index + 1;
    }
    if (tiers.splitMode === 'auto' && pause > 0 && words.length > tierSplit) tierSplit = Math.min(pause, tierSplit);
  }
  const heroEnd = bottomHero ? words.length : tiers ? tierSplit : Math.min(words.length, validHeroIndex + (type?.words ?? 1));
  const heroRuns = words.slice(validHeroIndex, heroEnd).map(word => {
    const text = formatHeroStackCase(word.text, settings.heroCase);
    const override = design ? word.style : undefined;
    const resolved = resolveHeroStackRunFont(text, override?.font ?? settings.heroFont, override?.fontWeight ?? settings.heroWeight, Boolean(design));
    return { ...resolved, text, word, override, italic: !resolved.isDevanagari && (override?.italic ?? design?.hero.italic) };
  });
  const maxHeroPx = Math.min(maxSafeWidth, width * (settings.heroMaxWidth / 100));
  const tracking = (size: number, deva: boolean) => deva ? 0 : (design?.hero.tracking ?? (type ? -0.03 : 0)) * size;
  const measureRun = (run: typeof heroRuns[number], size: number, text = run.text) =>
    measure(text, run.font, run.weight, size * (run.override?.scale ?? 1), run.isDevanagari,
      tracking(size * (run.override?.scale ?? 1), run.isDevanagari), run.italic).width;
  const measureHero = (size: number) => {
    const widths = heroRuns.map(run => measureRun(run, size));
    const space = heroRuns.length > 1 ? (design ? size * (design.hero.wordGap ?? design.wordGap) : measureRun(heroRuns[0], size, ' ')) : 0;
    return { widths, space, width: widths.reduce((sum, value) => sum + value, 0) + space * Math.max(0, heroRuns.length - 1) };
  };

  let fittedHeroFontSize = baseHeroFontSize;
  let heroMetrics = measureHero(fittedHeroFontSize);
  for (let pass = 0; pass < 2 && heroMetrics.width > maxHeroPx; pass++) {
    fittedHeroFontSize *= maxHeroPx / heroMetrics.width;
    heroMetrics = measureHero(fittedHeroFontSize);
  }
  if (tiers && !bottomHero) smallFontSize *= fittedHeroFontSize / baseHeroFontSize;
  let heroWidth = heroMetrics.width;
  let heroLeft = computeAlignedLineLeft(design?.alignment ?? 'center', heroWidth, anchorX, anchorX, anchorX, safeMarginX, width);

  let beforeItems = words.slice(0, validHeroIndex).map((word, idx) => ({ word, wordIndex: idx }));
  let afterItems = words.slice(heroEnd).map((word, idx) => ({ word, wordIndex: heroEnd + idx }));

  if (design?.layout === 'hero-only') {
    beforeItems = [];
    afterItems = [];
  } else if (design?.layout === 'hero-below') {
    beforeItems = [...beforeItems, ...afterItems];
    afterItems = [];
  } else if (design?.layout === 'hero-above') {
    afterItems = [...beforeItems, ...afterItems];
    beforeItems = [];
  } else if (design?.layout === 'stacked' && (!beforeItems.length || !afterItems.length)) {
    const small = [...beforeItems, ...afterItems];
    const split = Math.ceil(small.length / 2);
    beforeItems = small.slice(0, split);
    afterItems = small.slice(split);
  }
  // In auto mode the before/after groups naturally choose the matching stack.
  const wrapTargetWidth = tiers ? width * settings.heroMaxWidth / 100 : Math.min(maxSafeWidth, Math.max(heroWidth * 1.04, width * 0.52));

  let beforeMeasured = measureSmallTokens(beforeItems, settings, smallFontSize, measure);
  let afterMeasured = measureSmallTokens(afterItems, settings, smallFontSize, measure);

  if (tiers) {
    const measured = bottomHero ? beforeMeasured : afterMeasured;
    const smallWidth = lineAdvanceWidth(measured.tokens, measured.spaceWidth);
    if (smallWidth > wrapTargetWidth) {
      const shrink = wrapTargetWidth / smallWidth;
      smallFontSize *= shrink;
      if (wave) {
        fittedHeroFontSize *= shrink;
        heroMetrics = measureHero(fittedHeroFontSize);
        heroWidth = heroMetrics.width;
        heroLeft = computeAlignedLineLeft(design!.alignment, heroWidth, anchorX, anchorX, anchorX, safeMarginX, width);
      }
      if (bottomHero) beforeMeasured = measureSmallTokens(beforeItems, settings, smallFontSize, measure);
      else afterMeasured = measureSmallTokens(afterItems, settings, smallFontSize, measure);
    }
  }

  // Never split graphemes: if any single small token exceeds maxSafeWidth, shrink smallFontSize to fit.
  const widestSingleToken = Math.max(
    0,
    ...beforeMeasured.tokens.map(t => t.width),
    ...afterMeasured.tokens.map(t => t.width),
  );
  if (widestSingleToken > maxSafeWidth) {
    smallFontSize *= maxSafeWidth / widestSingleToken;
    beforeMeasured = measureSmallTokens(beforeItems, settings, smallFontSize, measure);
    afterMeasured = measureSmallTokens(afterItems, settings, smallFontSize, measure);
  }

  const beforeWidth = lineAdvanceWidth(beforeMeasured.tokens, beforeMeasured.spaceWidth)
    + (beforeMeasured.tokens.length ? beforeMeasured.spaceWidth : 0);
  const afterWidth = lineAdvanceWidth(afterMeasured.tokens, afterMeasured.spaceWidth)
    + (afterMeasured.tokens.length ? afterMeasured.spaceWidth : 0);
  const inlineWidth = beforeWidth + heroWidth + afterWidth;
  const inline = design?.layout === 'inline' && inlineWidth <= Math.min(maxSafeWidth, width * settings.heroMaxWidth / 100);
  if (inline) heroLeft = computeAlignedLineLeft(design.alignment, inlineWidth, anchorX, anchorX, anchorX, safeMarginX, width) + beforeWidth;
  const heroRight = heroLeft + heroWidth;
  const heroCenterX = heroLeft + heroWidth / 2;

  const upperLines = inline ? [] : bottomHero && beforeMeasured.tokens.length ? [beforeMeasured.tokens] : wrapTokensGreedy(beforeMeasured.tokens, wrapTargetWidth, beforeMeasured.spaceWidth);
  const lowerLines = inline ? [] : tiers && afterMeasured.tokens.length ? [afterMeasured.tokens] : wrapTokensGreedy(afterMeasured.tokens, wrapTargetWidth, afterMeasured.spaceWidth);

  const staggerPx = !inline && design?.lineStagger && (upperLines.length > 0 || lowerLines.length > 0)
    ? width * (design.lineStagger / 100)
    : 0;
  const baseHeroLeft = heroLeft;
  const baseHeroCenterX = heroCenterX;
  const baseHeroRight = heroRight;
  let finalHeroLeft = heroLeft;
  let finalHeroCenterX = heroCenterX;
  let finalHeroRight = heroRight;
  if (staggerPx !== 0) {
    const heroShift = bottomHero ? -staggerPx : staggerPx;
    finalHeroLeft = clamp(baseHeroLeft + heroShift, safeMarginX, width - safeMarginX - heroWidth);
    finalHeroRight = finalHeroLeft + heroWidth;
    finalHeroCenterX = finalHeroLeft + heroWidth / 2;
  }

  const smallHasDeva = beforeMeasured.tokens.some(t => t.isDevanagari) || afterMeasured.tokens.some(t => t.isDevanagari);
  const maxSmallSize = wave ? Math.max(smallFontSize,
    ...beforeMeasured.tokens.map(token=>token.fontSize), ...afterMeasured.tokens.map(token=>token.fontSize)) : smallFontSize;
  const maxHeroSize = wave ? Math.max(fittedHeroFontSize,
    ...heroRuns.map(run=>fittedHeroFontSize * (run.override?.scale ?? 1))) : fittedHeroFontSize;
  const smallLineHeight = maxSmallSize * (smallHasDeva ? 1.32 : 1.18);
  const heroBoxHeight = maxHeroSize * (wave ? 1.18 : heroRuns.some(run => run.isDevanagari) ? 1.08 : 0.82);
  const floatClearance = wave?.enabled ? (maxSmallSize + maxHeroSize) * wave.amplitude : 0;
  const gapPx = smallFontSize * (wave?.enabled ? Math.max(0,settings.lineGap) : settings.lineGap) + floatClearance;

  const upperGap = type ? gapPx - smallFontSize * 0.36 : gapPx;
  const upperBlockH = upperLines.length > 0 ? upperLines.length * smallLineHeight : 0;
  const lowerBlockH = lowerLines.length > 0 ? lowerLines.length * smallLineHeight : 0;
  const totalH = (upperBlockH > 0 ? upperBlockH + upperGap : 0) + heroBoxHeight + (lowerBlockH > 0 ? gapPx + lowerBlockH : 0);

  const topY = clamp(anchorY - totalH / 2, safeMarginY, height - safeMarginY - totalH);
  const heroTopY = topY + (upperBlockH > 0 ? upperBlockH + upperGap : 0);
  const heroCenterY = heroTopY + heroBoxHeight / 2;
  const lowerTopY = heroTopY + heroBoxHeight + gapPx;

  const placed: HeroStackPlacedWord[] = [];

  // Upper lines (words before hero): aligned per settings.upperAlign (default: hero's left edge).
  upperLines.forEach((line, lineIndex) => {
    const lineW = lineAdvanceWidth(line, beforeMeasured.spaceWidth);
    let cursorX = computeAlignedLineLeft(
      settings.upperAlign,
      lineW,
      baseHeroLeft + staggerPx,
      baseHeroCenterX + staggerPx,
      baseHeroRight + staggerPx,
      safeMarginX,
      width,
    );
    const lineStartX = cursorX;
    const centerY = topY + (lineIndex + 0.5) * smallLineHeight;
    for (const token of line) {
      const placedWord = smallWord(token, 'upper', lineIndex, cursorX, centerY, smallLineHeight);
      if (design) placedWord.lineSpan = { offsetX: placedWord.x - lineStartX, width: Math.max(1, lineW) };
      placed.push(placedWord);
      cursorX += token.width + beforeMeasured.spaceWidth;
    }
  });

  let heroX = finalHeroLeft;
  heroRuns.forEach((run, index) => {
    const wordWidth = heroMetrics.widths[index];
    const size = fittedHeroFontSize * (run.override?.scale ?? 1);
    const letterReveal = design?.motion?.hero.reveal ?? type?.reveal;
    const revealEdges = (letterReveal === 'letter' || design?.motion?.exit.reveal === 'letter' || wave?.unit === 'letter') && !run.isDevanagari
      ? measureRevealEdges(run.text, wordWidth, text => measureRun(run, fittedHeroFontSize, text))
      : [];
    const wordX = run.override?.position ? width * run.override.position.x - wordWidth / 2 : heroX;
    placed.push({
      wordIndex: validHeroIndex + index,
      text: run.text,
      rawText: run.word.text,
      start: run.word.start,
      end: run.word.end,
      isHero: true,
      zone: 'hero',
      lineIndex: 0,
      font: run.font,
      weight: run.weight,
      fontSize: size,
      italic: run.italic,
      isDevanagari: run.isDevanagari,
      x: wordX,
      y: run.override?.position ? height * run.override.position.y : heroCenterY,
      width: wordWidth,
      height: heroBoxHeight,
      ...(type || design ? { letterSpacing: tracking(size, run.isDevanagari), revealEdges, override: run.override } : {}),
      ...(design ? { lineSpan: { offsetX: wordX - finalHeroLeft, width: Math.max(1, heroWidth) } } : {}),
    });
    heroX += wordWidth + heroMetrics.space;
  });

  // Lower line(s) (words after hero):
  // First line aligned per settings.lowerAlign (default: right edge aligned to hero's right edge).
  // Wrapped subsequent line(s) are centered under the first lower line.
  let firstLowerCenterX = baseHeroCenterX - staggerPx;
  lowerLines.forEach((line, lineIndex) => {
    const lineW = lineAdvanceWidth(line, afterMeasured.spaceWidth);
    let cursorX: number;
    if (lineIndex === 0) {
      cursorX = computeAlignedLineLeft(
        settings.lowerAlign === 'auto' ? (heroWidth < width * 0.45 ? 'center' : 'right') : settings.lowerAlign,
        lineW,
        baseHeroLeft - staggerPx,
        baseHeroCenterX - staggerPx,
        baseHeroRight - staggerPx,
        safeMarginX,
        width,
      );
      firstLowerCenterX = cursorX + lineW / 2;
    } else {
      cursorX = clamp(firstLowerCenterX - lineW / 2, safeMarginX, width - safeMarginX - lineW);
    }
    const lineStartX = cursorX;
    const centerY = lowerTopY + (lineIndex + 0.5) * smallLineHeight;
    for (const token of line) {
      const placedWord = smallWord(token, 'lower', lineIndex, cursorX, centerY, smallLineHeight);
      if (design) placedWord.lineSpan = { offsetX: placedWord.x - lineStartX, width: Math.max(1, lineW) };
      placed.push(placedWord);
      cursorX += token.width + afterMeasured.spaceWidth;
    }
  });

  if (inline) {
    const center = heroCenterY;
    const baseline = center + (measure(heroRuns[0].text, heroRuns[0].font, heroRuns[0].weight,
      fittedHeroFontSize, heroRuns[0].isDevanagari).baseline || fittedHeroFontSize * 0.3);
    for (const word of placed) word.baseline = baseline - word.y;
    for (const [tokens, space, start] of [
      [beforeMeasured.tokens, beforeMeasured.spaceWidth, heroLeft - beforeWidth],
      [afterMeasured.tokens, afterMeasured.spaceWidth, heroRight + afterMeasured.spaceWidth],
    ] as const) {
      let cursor = start;
      for (const token of tokens) {
        const metrics = measure(token.text, token.font, token.weight, token.fontSize, token.isDevanagari);
        const y = baseline - (metrics.baseline || token.fontSize * 0.3);
        const word = smallWord(token, 'hero', 0, cursor, y, smallLineHeight);
        word.baseline = baseline - y;
        placed.push(word);
        cursor += token.width + space;
      }
    }
  }

  // Keep words sorted by original wordIndex for deterministic draw order.
  placed.sort((a, b) => a.wordIndex - b.wordIndex);

  return prepareMotion(finalizeLayout(
    cue.id,
    width,
    height,
    validHeroIndex,
    fittedHeroFontSize,
    smallFontSize,
    {
      left: finalHeroLeft,
      right: finalHeroRight,
      top: heroTopY,
      bottom: heroTopY + heroBoxHeight,
      centerX: finalHeroCenterX,
      centerY: heroCenterY,
      width: heroWidth,
      height: heroBoxHeight,
    },
    placed,
  ), cue, settings);
}

function measureRevealEdges(text: string, width: number, measure: (text: string) => number) {
  const edges: number[] = [];
  let prefix = '';
  for (const letter of splitGraphemes(text).slice(0, -1)) {
    prefix += letter;
    const boundary = (measure(prefix) + width - measure(text.slice(prefix.length))) / 2;
    edges.push(clamp(boundary, edges.at(-1) ?? 0, width));
  }
  return edges;
}

function finalizeLayout(
  cueId: string,
  width: number,
  height: number,
  heroIndex: number | null,
  heroFontSize: number,
  smallFontSize: number,
  heroBox: HeroStackLayout['heroBox'],
  words: HeroStackPlacedWord[],
): HeroStackLayout {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const w of words) {
    minX = Math.min(minX, w.x);
    minY = Math.min(minY, w.y - w.height / 2);
    maxX = Math.max(maxX, w.x + w.width);
    maxY = Math.max(maxY, w.y + w.height / 2);
  }
  const bounds = Number.isFinite(minX)
    ? { left: minX, top: minY, width: Math.max(0, maxX - minX), height: Math.max(0, maxY - minY) }
    : { left: width / 2, top: height / 2, width: 0, height: 0 };

  return {
    cueId,
    width,
    height,
    heroIndex,
    heroFontSize,
    smallFontSize,
    heroBox,
    bounds,
    words,
  };
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number, overshoot = 1.45) => 1 + (overshoot + 1) * (t - 1) ** 3 + overshoot * (t - 1) ** 2;

export function heroStackCueExitState(
  cue: Pick<HeroStackCueInput, 'start' | 'end'>,
  settings: HeroStackSettings,
  time: number,
  height: number,
  reduced = false,
): HeroStackCueExitState {
  if (time < cue.start || time >= cue.end) {
    return { visible: false, opacity: 0, offsetY: 0, settled: true };
  }
  if (reduced || settings.exitStyle === 'cut') {
    return { visible: true, opacity: 1, offsetY: 0, settled: true };
  }
  const exitSec = Math.min(Math.max(0.08, settings.animationDuration / 1000), (cue.end - cue.start) / 3);
  const exitStart = cue.end - exitSec;
  if (time <= exitStart || exitSec <= 0.0001) {
    return { visible: true, opacity: 1, offsetY: 0, settled: true };
  }
  const p = clamp((time - exitStart) / exitSec, 0, 1);
  const eased = p * p;
  return {
    visible: true,
    opacity: Math.max(0, 1 - eased),
    offsetY: settings.exitStyle === 'drop' ? eased * height * 0.01 * settings.animationStrength : 0,
    settled: false,
  };
}

export function heroStackWordAnimState(
  word: Pick<HeroStackPlacedWord, 'start' | 'end' | 'isHero'>,
  settings: HeroStackSettings,
  time: number,
  height: number,
  options?: { revealAll?: boolean; reduced?: boolean },
): HeroStackWordAnimState {
  const revealAll = Boolean(options?.revealAll);
  const reduced = Boolean(options?.reduced);
  if (!revealAll && time < word.start) {
    return { visible: false, opacity: 0, scale: 1, offsetY: 0, settled: true };
  }
  const durSec = settings.animationDuration / 1000;
  if (revealAll || reduced || settings.animation === 'none' || durSec <= 0.0005) {
    return { visible: true, opacity: 1, scale: 1, offsetY: 0, settled: true };
  }
  const elapsed = time - word.start;
  if (elapsed >= durSec) {
    return { visible: true, opacity: 1, scale: 1, offsetY: 0, settled: true };
  }

  const p = clamp(elapsed / durSec, 0, 1);
  const eased = easeOutCubic(p);
  const strength = settings.animationStrength;
  const heroStartOpacity = clamp(1 - 0.3 * strength, 0, 1);

  if (settings.animation === 'fade') {
    const startOp = word.isHero ? heroStartOpacity : 0;
    return {
      visible: true,
      opacity: startOp + (1 - startOp) * eased,
      scale: 1,
      offsetY: 0,
      settled: false,
    };
  }

  if (settings.animation === 'pop') {
    const startOp = word.isHero ? heroStartOpacity : 0;
    const startScale = Math.max(0.4, 1 - (word.isHero ? 0.14 : 0.10) * strength);
    return {
      visible: true,
      opacity: startOp + (1 - startOp) * eased,
      scale: startScale + (1 - startScale) * easeOutBack(p, 1.45),
      offsetY: 0,
      settled: false,
    };
  }

  // Default: 'rise'
  // Word: opacity 0 -> 1 in 100ms, rise ~0.5% of height.
  // Hero: opacity 0.7 -> 1, scale 0.92 -> 1, small rise (~0.5% of height), 100ms ease-out.
  const risePx = height * 0.005 * strength;
  if (word.isHero) {
    const startScale = Math.max(0.5, 1 - 0.08 * strength);
    return {
      visible: true,
      opacity: heroStartOpacity + (1 - heroStartOpacity) * eased,
      scale: startScale + (1 - startScale) * eased,
      offsetY: risePx * (1 - eased),
      settled: false,
    };
  }

  return {
    visible: true,
    opacity: eased,
    scale: 1,
    offsetY: risePx * (1 - eased),
    settled: false,
  };
}

function heroTypeTiming(layout: HeroStackLayout, cue: Pick<HeroStackCueInput, 'start' | 'end'>, settings: HeroStackSettings) {
  const heroes = layout.words.filter(word => word.isHero);
  const slots = heroes.reduce((count, word) => count + (word.revealEdges?.length ?? 0) + 1, 0);
  const deadline = cue.end - Math.min(1 / 30, (cue.end - cue.start) * 0.1);
  const duration = Math.min(settings.animationDuration / 1000, deadline - cue.start);
  const start = clamp(heroes[0]?.start ?? cue.start, cue.start, Math.max(cue.start, deadline - duration));
  const gap = slots > 1 ? Math.min(settings.heroType!.gap / 1000, (deadline - start - duration) / (slots - 1)) : 0;
  return { start, duration, gap: Math.max(0, gap), end: start + duration + Math.max(0, gap) * Math.max(0, slots - 1), deadline };
}

function heroTypeSmallTiming(word: HeroStackPlacedWord, cueStart: number, deadline: number) {
  const duration = Math.min(0.16, deadline - cueStart);
  return { start: clamp(word.start, cueStart, deadline - duration), duration };
}

function revealProgress(time: number, start: number, duration: number, easing: HeroMotion['easing'] = 'ease-out') {
  if (time < start) return 0;
  const progress = duration > 0 ? clamp((time - start) / duration, 0, 1) : 1;
  if (easing === 'linear') return progress;
  if (easing === 'ease-in-out') return progress * progress * (3 - 2 * progress);
  return easeOutCubic(progress);
}

/** Check whether a Hero Stack cue is completely settled between `previous` and `time` (for duplicate-frame reuse). */
export function isHeroStackCueSettled(
  layout: HeroStackLayout,
  cue: Pick<HeroStackCueInput, 'start' | 'end'>,
  settings: HeroStackSettings,
  previous: number,
  time: number,
): boolean {
  if (previous < cue.start && cue.start <= time) return false;
  if (previous < cue.end && cue.end <= time) return false;
  const design = settings.design;
  if (time >= cue.start && previous < cue.end && (
    (design?.gradientFlow && design.gradientFlow.speed > 0 && layout.heroBox) ||
    (design?.shimmer?.enabled && design.shimmer.speed !== 0 && design.shimmer.strength > 0 && layout.heroBox) ||
    (design?.wave?.enabled && design.wave.amplitude > 0) ||
    (design?.fire?.enabled && design.fire.speed > 0 && design.fire.strength > 0) ||
    (design?.flicker?.enabled && design.flicker.strength > 0)
  )) return false;
  if (design?.fire && design.fire.exit !== 'cut' && design.fire.duration > 0 &&
    time >= cue.end - design.fire.duration / 1000 && previous < cue.end) return false;
  if (layout.motion) {
    for (const motion of layout.motion.values()) {
      if (time >= motion.start && previous <= motion.enterEnd) return false;
      if (motion.leave.type !== 'none' && time >= motion.leaveStart && previous <= motion.leaveEnd) return false;
    }
    return true;
  }
  if (settings.heroType) {
    const timing = heroTypeTiming(layout, cue, settings);
    if (settings.heroType.reveal !== 'none' && time >= timing.start && previous <= timing.end) return false;
    return !layout.words.some(word => {
      if (word.isHero) return false;
      const small = heroTypeSmallTiming(word, cue.start, timing.deadline);
      return time >= small.start && previous <= small.start + small.duration;
    });
  }
  const durSec = settings.animation === 'none' ? 0 : settings.animationDuration / 1000;
  if (settings.exitStyle !== 'cut') {
    const exitSec = Math.min(Math.max(0.08, durSec || 0.1), (cue.end - cue.start) / 3);
    if (time > cue.end - exitSec - 0.02) return false;
  }
  for (const w of layout.words) {
    if (previous < w.start && w.start <= time) return false;
    if (durSec > 0 && previous >= w.start && previous < w.start + durSec + 0.02) return false;
    if (durSec > 0 && time >= w.start && time < w.start + durSec + 0.02) return false;
  }
  return true;
}

function hexWithAlpha(hex: string, alpha: number): string {
  const a = clamp(alpha, 0, 1);
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a.toFixed(4)})`;
}

type SpriteSurface = OffscreenCanvas | HTMLCanvasElement;

interface CachedWordSprite {
  canvas: SpriteSurface;
  pixelWidth: number;
  pixelHeight: number;
  logicalWidth: number;
  logicalHeight: number;
  anchorX: number;
  anchorY: number;
  pixels: number;
  lastUsed: number;
}

function createSpriteSurface(width: number, height: number): SpriteSurface | null {
  const w = Math.max(1, Math.ceil(width));
  const h = Math.max(1, Math.ceil(height));
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }
  return null;
}

/**
 * Bounded LRU sprite cache for pre-rendered Hero Stack words (glow, gradient, outline, shadow).
 * Shared by preview and export so glow blur and gradients are rasterized only once per word.
 */
export class HeroStackSpriteCache {
  readonly effects = new HeroStackEffects(createSpriteSurface);
  private readonly entries = new Map<string, CachedWordSprite>();
  private tick = 0;
  private totalPixels = 0;
  private readonly maxEntries: number;
  private readonly maxPixels: number;

  constructor(maxEntries = 80, maxPixels = 24_000_000) {
    this.maxEntries = maxEntries;
    this.maxPixels = maxPixels;
  }

  /**
   * Pre-render and cache a smooth Gaussian-like radial halo sprite with deterministic
   * triangular-PDF micro-dither so low-opacity halos encode cleanly in 8-bit H.264 without banding.
   */
  getOrCreateHalo(color: string, softness: number): CachedWordSprite | null {
    const key = `HALO|${color.toLowerCase()}|${softness.toFixed(3)}`;
    const hit = this.entries.get(key);
    if (hit) {
      hit.lastUsed = ++this.tick;
      return hit;
    }

    const dim = 192;
    const surface = createSpriteSurface(dim, dim);
    if (!surface) return null;
    const sctx = surface.getContext('2d') as Any2DContext | null;
    if (!sctx) return null;

    const rCol = parseInt(color.slice(1, 3), 16);
    const gCol = parseInt(color.slice(3, 5), 16);
    const bCol = parseInt(color.slice(5, 7), 16);
    const soft = clamp(softness, 0.1, 1);
    const k = 1.9 + (1 - soft) * 4.6;
    const edgePow = 1.35 + soft * 0.45;
    const image = sctx.createImageData(dim, dim);
    const data = image.data;
    const half = (dim - 1) / 2;

    for (let y = 0; y < dim; y++) {
      const ny = (y - half) / half;
      const ny2 = ny * ny;
      for (let x = 0; x < dim; x++) {
        const nx = (x - half) / half;
        const d2 = nx * nx + ny2;
        if (d2 >= 1) continue;
        const falloff = Math.exp(-k * d2) * Math.pow(1 - d2, edgePow);
        if (falloff <= 0.0005) continue;

        // Deterministic triangular-PDF micro-dither in [-1.25, +1.25] alpha levels prevents H.264 banding.
        let h1 = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519);
        h1 = Math.imul(h1 ^ (h1 >>> 13), 1274126177);
        const u1 = ((h1 ^ (h1 >>> 16)) >>> 0) / 4294967295;
        let h2 = Math.imul(x + 982451653, 1597334677) ^ Math.imul(y + 2038074743, 3812015801);
        h2 = Math.imul(h2 ^ (h2 >>> 13), 668265263);
        const u2 = ((h2 ^ (h2 >>> 16)) >>> 0) / 4294967295;
        const dither = (u1 - u2) * 1.25;

        const alpha = clamp(Math.round(falloff * 255 + dither), 0, 255);
        if (alpha === 0) continue;
        const idx = (y * dim + x) * 4;
        data[idx] = rCol;
        data[idx + 1] = gCol;
        data[idx + 2] = bCol;
        data[idx + 3] = alpha;
      }
    }
    sctx.putImageData(image, 0, 0);

    const sprite: CachedWordSprite = {
      canvas: surface,
      pixelWidth: dim,
      pixelHeight: dim,
      logicalWidth: dim,
      logicalHeight: dim,
      anchorX: dim / 2,
      anchorY: dim / 2,
      pixels: dim * dim,
      lastUsed: ++this.tick,
    };
    if (sprite.pixels <= this.maxPixels && this.maxEntries >= 1) {
      this.entries.set(key, sprite);
      this.totalPixels += sprite.pixels;
      this.evictIfNeeded();
    }
    return sprite;
  }

  get size(): number {
    return this.entries.size;
  }

  clear(): void {
    for (const entry of this.entries.values()) {
      entry.canvas.width = 0;
      entry.canvas.height = 0;
    }
    this.entries.clear();
    this.effects.clear();
    this.totalPixels = 0;
  }

  private evictIfNeeded(): void {
    while (this.entries.size > this.maxEntries || this.totalPixels > this.maxPixels) {
      let oldestKey: string | undefined;
      let oldestTick = Infinity;
      for (const [key, entry] of this.entries) {
        if (entry.lastUsed < oldestTick) {
          oldestTick = entry.lastUsed;
          oldestKey = key;
        }
      }
      if (!oldestKey) break;
      const evicted = this.entries.get(oldestKey)!;
      evicted.canvas.width = 0;
      evicted.canvas.height = 0;
      this.totalPixels -= evicted.pixels;
      this.entries.delete(oldestKey);
    }
  }

  getOrCreate(
    word: HeroStackPlacedWord,
    settings: HeroStackSettings,
    scaleRef: number,
    pixelScale: number,
    blurLevel = 0,
    blurAmount = settings.heroType?.blur ?? 0,
    maskOnly = false,
  ): CachedWordSprite | null {
    const quantScale = Math.round(pixelScale * 100) / 100;
    const baseKey = word.isHero
      ? `H|${word.text}|${word.font}|${word.weight}|${word.fontSize.toFixed(2)}|${word.width.toFixed(1)}|${settings.heroFill}|${settings.heroColor}|${settings.heroGradientMid}|${settings.heroGradientEnd}|${settings.heroOutline}|${settings.heroOutlineColor}|${settings.heroShadow}|${settings.heroShadowColor}|${settings.heroShadowOpacity}|${settings.heroShadowBlur}|${settings.glowEnabled ? 1 : 0}|${settings.glowColor}|${settings.glowSize}|${settings.glowStrength}|${scaleRef.toFixed(3)}|${quantScale}`
      : `S|${word.text}|${word.font}|${word.weight}|${word.fontSize.toFixed(2)}|${word.width.toFixed(1)}|${settings.smallFill}|${settings.smallColor}|${settings.smallGradientMid}|${settings.smallGradientEnd}|${settings.smallOutline}|${settings.smallOutlineColor}|${settings.smallShadow}|${settings.smallShadowColor}|${settings.smallShadowOpacity}|${settings.smallShadowBlur}|${scaleRef.toFixed(3)}|${quantScale}`;

    const type = word.isHero ? settings.heroType : undefined;
    const extras = word.isHero ? settings.design?.hero : settings.design?.small;
    const spanKey = extras?.gradientScope === 'line' && word.lineSpan
      ? [Math.round(word.lineSpan.offsetX * 10), Math.round(word.lineSpan.width * 10)]
      : undefined;
    const key = type || extras
      ? JSON.stringify([baseKey, word.letterSpacing, word.italic, word.baseline, word.height, type?.gloss, type?.glossColor,
          extras, word.override?.background, spanKey, blurAmount, blurLevel, maskOnly])
      : baseKey;
    const hit = this.entries.get(key);
    if (hit) {
      hit.lastUsed = ++this.tick;
      return hit;
    }

    const source = blurLevel > 0 ? this.getOrCreate(word, settings, scaleRef, pixelScale, 0, blurAmount) : null;
    if (blurLevel > 0 && !source) return null;
    const revealPad = blurAmount * scaleRef * 3 + (extras?.boxPadding ?? 0) * word.fontSize;
    const smallGlow = !word.isHero ? settings.design?.small : undefined;
    const heroGlowScale = (settings.design?.hero.glowLayers ?? 2) >= 3 ? 2.0 : 1.45;
    const smallGlowScale = (smallGlow?.glowLayers ?? 1) >= 3 ? 2.0 : (smallGlow?.glowLayers ?? 1) === 2 ? 1.45 : 1.1;
    const glowBlur = word.isHero && settings.glowEnabled && settings.glowStrength > 0
      ? settings.glowSize * scaleRef * heroGlowScale
      : smallGlow && smallGlow.glowStrength > 0 && smallGlow.glowSize > 0
        ? smallGlow.glowSize * scaleRef * smallGlowScale
        : 0;
    const shadowBlur = (word.isHero ? settings.heroShadowBlur : settings.smallShadowBlur) * scaleRef;
    const shadowOffset = (word.isHero ? settings.heroShadow : settings.smallShadow) * scaleRef;
    const outline = (word.isHero ? settings.heroOutline : settings.smallOutline) * scaleRef;

    const padX = Math.ceil(Math.max(glowBlur * 2.4, shadowBlur * 2.2) + outline * 2 + word.fontSize * 0.32 + 6 + revealPad);
    const padY = Math.ceil(Math.max(glowBlur * 2.4, shadowBlur * 2.2 + shadowOffset) + outline * 2 + word.fontSize * 0.45 + 6 + revealPad);

    const logicalWidth = Math.max(1, Math.ceil(word.width + padX * 2));
    const logicalHeight = Math.max(1, Math.ceil(word.fontSize * 1.45 + padY * 2));
    const pixelWidth = Math.max(1, Math.ceil(logicalWidth * quantScale));
    const pixelHeight = Math.max(1, Math.ceil(logicalHeight * quantScale));

    const surface = createSpriteSurface(pixelWidth, pixelHeight);
    if (!surface) return null;
    const sctx = surface.getContext('2d') as Any2DContext | null;
    if (!sctx) return null;

    if (source) {
      sctx.filter = `blur(${blurAmount * scaleRef * quantScale * blurLevel / 4}px)`;
      sctx.drawImage(source.canvas, 0, 0);
    } else {
      sctx.save();
      sctx.scale(quantScale, quantScale);
      paintHeroStackWordDirect(sctx, word, settings, scaleRef, (logicalWidth - word.width) / 2, logicalHeight / 2, maskOnly);
      sctx.restore();
    }

    const sprite: CachedWordSprite = {
      canvas: surface,
      pixelWidth,
      pixelHeight,
      logicalWidth,
      logicalHeight,
      anchorX: logicalWidth / 2,
      anchorY: logicalHeight / 2,
      pixels: pixelWidth * pixelHeight,
      lastUsed: ++this.tick,
    };

    if (sprite.pixels > this.maxPixels || this.maxEntries < 1) return sprite;
    this.entries.set(key, sprite);
    this.totalPixels += sprite.pixels;
    this.evictIfNeeded();
    return sprite;
  }
}

function createHeroTextGradient(
  ctx: Any2DContext,
  word: HeroStackPlacedWord,
  leftX: number,
  centerY: number,
  angleDeg: number,
  scope: 'word' | 'line',
  start: string,
  mid: string,
  end: string,
) {
  const useLine = scope === 'line' && word.lineSpan && word.lineSpan.width > 0;
  const gx = useLine ? leftX - word.lineSpan!.offsetX : leftX;
  const gw = Math.max(1, useLine ? word.lineSpan!.width : word.width);
  const gh = Math.max(1, word.height);
  const rad = (angleDeg * Math.PI) / 180;
  const vx = Math.sin(rad);
  const vy = -Math.cos(rad);
  const halfLen = (Math.abs(vx) * gw + Math.abs(vy) * gh) / 2;
  const cx = gx + gw / 2;
  const cy = centerY;
  const grad = ctx.createLinearGradient(
    cx - vx * halfLen,
    cy - vy * halfLen,
    cx + vx * halfLen,
    cy + vy * halfLen,
  );
  grad.addColorStop(0, start);
  grad.addColorStop(0.5, mid);
  grad.addColorStop(1, end);
  return grad;
}

/** Paint a single word at `(leftX, centerY)` with its exact glow, shadow, outline, and solid/gradient fill. */
function paintHeroStackWordDirect(
  ctx: Any2DContext,
  word: HeroStackPlacedWord,
  settings: HeroStackSettings,
  scaleRef: number,
  leftX: number,
  centerY: number,
  maskOnly = false,
): void {
  ctx.font = buildHeroStackCanvasFont(word.font, word.weight, word.fontSize, word.italic);
  ctx.textAlign = 'left';
  ctx.textBaseline = word.baseline === undefined ? 'middle' : 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${word.letterSpacing ?? 0}px`;

  const extras = word.isHero ? settings.design?.hero : settings.design?.small;
  if (!maskOnly && extras && (extras.boxOpacity > 0 || word.override?.background)) {
    const padding = extras.boxPadding * word.fontSize;
    ctx.fillStyle = hexWithAlpha(word.override?.background ?? extras.boxColor,
      word.override?.background ? 1 : extras.boxOpacity);
    ctx.beginPath();
    ctx.roundRect(leftX - padding, centerY - word.height / 2 - padding, word.width + padding * 2,
      word.height + padding * 2, padding / 2);
    ctx.fill();
  }

  const small = settings.design?.small;
  if (!maskOnly && !word.isHero && small && small.glowStrength > 0 && small.glowSize > 0) {
    const layers = small.glowLayers ?? 1;
    const baseBlur = small.glowSize * scaleRef;
    const str = small.glowStrength;
    ctx.save();
    ctx.fillStyle = small.glowColor;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    if (layers >= 3) {
      ctx.globalAlpha = clamp(0.32 * str, 0, 1);
      ctx.shadowColor = hexWithAlpha(small.glowColor, clamp(0.55 * str, 0, 1));
      ctx.shadowBlur = baseBlur * 1.9;
      ctx.fillText(word.text, leftX, centerY + (word.baseline ?? 0));
    }
    if (layers >= 2) {
      ctx.globalAlpha = clamp(0.45 * str, 0, 1);
      ctx.shadowColor = hexWithAlpha(small.glowColor, clamp(0.75 * str, 0, 1));
      ctx.shadowBlur = baseBlur * 1.35;
      ctx.fillText(word.text, leftX, centerY + (word.baseline ?? 0));
    }
    ctx.globalAlpha = clamp((layers === 1 ? 1 : 0.6) * str, 0, 1);
    ctx.shadowColor = hexWithAlpha(small.glowColor, clamp(str, 0, 1));
    ctx.shadowBlur = layers === 1 ? baseBlur : baseBlur * 0.6;
    ctx.fillText(word.text, leftX, centerY + (word.baseline ?? 0));
    ctx.restore();
  }
  const skew = word.isDevanagari ? 0 : extras?.skew ?? 0;
  if (skew) {
    ctx.translate(leftX, centerY);
    ctx.transform(1, 0, Math.tan(skew * Math.PI / 180), 1, 0, 0);
    ctx.translate(-leftX, -centerY);
  }
  centerY += word.baseline ?? 0;
  if (maskOnly) {
    ctx.fillStyle = '#ffffff';
    ctx.fillText(word.text, leftX, centerY);
    return;
  }

  if (word.isHero) {
    // Soft luminous glow layers behind hero text (1, 2, or 3 layers).
    if (settings.glowEnabled && settings.glowSize > 0 && settings.glowStrength > 0) {
      const str = settings.glowStrength;
      const baseBlur = settings.glowSize * scaleRef;
      const layers = settings.design?.hero.glowLayers ?? 2;
      ctx.save();
      ctx.fillStyle = settings.glowColor;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      if (layers >= 3) {
        // Ultra-wide ambient neon bloom.
        ctx.globalAlpha = clamp(0.32 * str, 0, 1);
        ctx.shadowColor = hexWithAlpha(settings.glowColor, clamp(0.5 * str, 0, 1));
        ctx.shadowBlur = baseBlur * 2.0;
        ctx.fillText(word.text, leftX, centerY);
      }

      if (layers >= 2) {
        // Outer wide atmospheric bloom.
        ctx.globalAlpha = clamp(0.42 * str, 0, 1);
        ctx.shadowColor = hexWithAlpha(settings.glowColor, clamp(0.62 * str, 0, 1));
        ctx.shadowBlur = baseBlur * 1.4;
        ctx.fillText(word.text, leftX, centerY);
      }

      // Inner tight core glow (or single soft pass when layers === 1).
      ctx.globalAlpha = clamp(0.55 * str, 0, 1);
      ctx.shadowColor = hexWithAlpha(settings.glowColor, clamp(0.88 * str, 0, 1));
      ctx.shadowBlur = layers === 1 ? baseBlur : baseBlur * 0.6;
      ctx.fillText(word.text, leftX, centerY);
      ctx.restore();
    }

    const outlinePx = settings.heroOutline * scaleRef;
    const shadowPx = settings.heroShadow * scaleRef;
    const shadowBlurPx = settings.heroShadowBlur * scaleRef;

    ctx.save();
    if (shadowPx > 0 || shadowBlurPx > 0 && settings.heroShadow > 0) {
      ctx.shadowColor = hexWithAlpha(settings.heroShadowColor, settings.heroShadowOpacity);
      ctx.shadowBlur = shadowBlurPx;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = shadowPx;
    }

    if (outlinePx > 0) {
      ctx.strokeStyle = settings.heroOutlineColor;
      ctx.lineWidth = outlinePx * 2;
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeText(word.text, leftX, centerY);
      // Avoid doubling shadow between stroke and fill.
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    }

    if (settings.heroType?.gloss) {
      const gradient = ctx.createLinearGradient(leftX, centerY - word.height / 2, leftX, centerY + word.height / 2);
      gradient.addColorStop(0, settings.heroType.glossColor);
      gradient.addColorStop(0.20, settings.heroType.glossColor);
      gradient.addColorStop(0.40, settings.heroColor);
      if (settings.heroFill === 'gradient') gradient.addColorStop(0.70, settings.heroGradientMid);
      gradient.addColorStop(1, settings.heroFill === 'gradient' ? settings.heroGradientEnd : settings.heroColor);
      ctx.fillStyle = gradient;
    } else if (settings.heroFill === 'gradient') {
      ctx.fillStyle = createHeroTextGradient(
        ctx,
        word,
        leftX,
        centerY,
        settings.design?.hero.gradientAngle ?? 90,
        settings.design?.hero.gradientScope ?? 'word',
        settings.heroColor,
        settings.heroGradientMid,
        settings.heroGradientEnd,
      );
    } else {
      ctx.fillStyle = settings.heroColor;
    }
    ctx.fillText(word.text, leftX, centerY);
    ctx.restore();
    return;
  }

  // Small text rendering (white with soft dark shadow by default, fully customizable).
  const outlinePx = settings.smallOutline * scaleRef;
  const shadowPx = settings.smallShadow * scaleRef;
  const shadowBlurPx = settings.smallShadowBlur * scaleRef;

  ctx.save();
  if (settings.smallShadow > 0) {
    ctx.shadowColor = hexWithAlpha(settings.smallShadowColor, settings.smallShadowOpacity);
    ctx.shadowBlur = shadowBlurPx;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = shadowPx;
  }

  if (outlinePx > 0) {
    ctx.strokeStyle = settings.smallOutlineColor;
    ctx.lineWidth = outlinePx * 2;
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeText(word.text, leftX, centerY);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  if (settings.smallFill === 'gradient') {
    ctx.fillStyle = createHeroTextGradient(
      ctx,
      word,
      leftX,
      centerY,
      settings.design?.small.gradientAngle ?? 90,
      settings.design?.small.gradientScope ?? 'word',
      settings.smallColor,
      settings.smallGradientMid,
      settings.smallGradientEnd,
    );
  } else {
    ctx.fillStyle = settings.smallColor;
  }
  ctx.fillText(word.text, leftX, centerY);
  ctx.restore();
}

function drawHeroTypeReveal(
  ctx: Any2DContext,
  word: HeroStackPlacedWord,
  settings: HeroStackSettings,
  cache: HeroStackSpriteCache,
  scaleRef: number,
  pixelScale: number,
  opacity: number,
  time: number,
  start: number,
  gap: number,
  duration: number,
  motion?: HeroMotion,
  outgoing = false,
  effect?: {time: number; seed: number; burn: number; wave: boolean},
) {
  const design = settings.design;
  const wave = design?.wave;
  const float = wave && effect?.wave && wave.enabled && wave.amplitude > 0 ? wave : undefined;
  const letterFloat = float?.unit === 'letter' && !word.isDevanagari;
  const boundaries = letterFloat ? word.revealEdges ?? [] : motion && (motion.reveal !== 'letter' || motion.type === 'none') ? [] : word.revealEdges ?? [];
  const clipWord = word.isDevanagari && !wave && (!motion || (motion.reveal === 'letter' && motion.type !== 'none'));
  const blurAmount = motion ? (motion.type === 'blur-rise' ? motion.blur * 2 / 3 : 0) : settings.heroType?.blur ?? 0;
  const entrySign = !wave || outgoing || wave.direction === 'below' ? 1
    : wave.direction === 'above' || word.wordIndex % 2 === 0 ? -1 : 1;
  const rawDistance = motion ? (motion.type === 'rise' || motion.type === 'blur-rise' ? motion.distance : 0) : 0.08;
  const motionDir = motion?.direction ?? 'up';
  const distanceX = motionDir === 'left' ? rawDistance : motionDir === 'right' ? -rawDistance : 0;
  const distanceY = motionDir === 'down' ? -rawDistance : motionDir === 'up' ? rawDistance * entrySign : 0;
  const letterEntry = !motion || motion.reveal === 'letter';
  const progressAt = (offset: number) => {
    const progress = revealProgress(time, start + offset, duration, motion?.easing);
    return outgoing ? 1 - progress : progress;
  };
  const clean = cache.getOrCreate(word, settings, scaleRef, pixelScale, 0, blurAmount);
  if (!clean) return;
  const left = word.x + word.width / 2 - clean.anchorX;
  const right = left + clean.logicalWidth;
  const top = word.y - clean.anchorY;

  let composed: SpriteSurface | undefined;
  const draw = (progress: number, from: number, to: number, letter = 0) => {
    if (progress <= 0 || to <= from) return;
    const exactBlur = blurAmount > 0 ? (1 - progress) * 4 : 0;
    const floatY = float && effect ? word.fontSize * float.amplitude * Math.sin(
      (effect.time / float.period + (word.wordIndex + (letterFloat ? letter : 0)) * float.phase) * Math.PI * 2) : 0;
    const drift = (design?.fire?.drift ?? 0) * (effect?.burn ?? 0) * word.fontSize;
    const direction = (design?.fire?.direction ?? -90) * Math.PI / 180;
    const drawLayer = (blurLevel: number, weight: number) => {
      if (weight <= 0.004) return;
      const sprite = blurLevel > 0
        ? cache.getOrCreate(word, settings, scaleRef, pixelScale, blurLevel, blurAmount) ?? clean
        : clean;
      const sourceScale = sprite.pixelWidth / sprite.logicalWidth;
      if (!composed && effect && design && ((word.isHero && (design.shimmer?.enabled || design.gradientFlow)) || design.fire?.enabled || effect.burn > 0)) {
        const mask = cache.getOrCreate(word, settings, scaleRef, pixelScale, 0, blurAmount, true);
        if (mask) composed = cache.effects.compose(sprite.canvas, mask.canvas, {
          scale: sourceScale, left, top, fontSize: word.fontSize, ...effect,
        }, design, word.isHero);
      }
      ctx.save();
      ctx.globalAlpha = opacity * (clipWord ? 1 : progress) * weight;
      if (motion && motion.scale !== 1) {
        const originX = word.x + word.width / 2;
        const scale = 1 + (motion.scale - 1) * (1 - progress);
        ctx.translate(originX, word.y);
        ctx.scale(scale, scale);
        ctx.translate(-originX, -word.y);
      }
      ctx.drawImage(composed ?? sprite.canvas, (from - left) * sourceScale, 0, (to - from) * sourceScale,
        sprite.pixelHeight, from + Math.cos(direction)*drift + (clipWord ? 0 : word.fontSize * distanceX * (1 - progress)),
        top + floatY + Math.sin(direction)*drift + (clipWord ? 0 : word.fontSize * distanceY * (1 - progress)),
        to - from, sprite.logicalHeight);
      ctx.restore();
    };
    if (motion && exactBlur > 0 && !design?.shimmer?.enabled && !design?.gradientFlow && !design?.fire?.enabled && !effect?.burn) {
      // Smoothly cross-fade adjacent cached blur levels so 60fps de-blur animations never step.
      const low = Math.floor(exactBlur);
      const high = Math.min(4, Math.ceil(exactBlur));
      const frac = exactBlur - low;
      if (low === high || frac < 0.02) {
        drawLayer(low, 1);
      } else if (frac > 0.98) {
        drawLayer(high, 1);
      } else {
        drawLayer(low, 1 - frac);
        drawLayer(high, frac);
      }
    } else {
      drawLayer(Math.round(exactBlur), 1);
    }
  };

  ctx.save();
  if (clipWord) {
    const progress = progressAt(0);
    // Clip a single shaped word, including its marks and conjuncts.
    draw(progress, left, left + (right - left) * progress);
  } else {
    let from = left;
    for (let index = 0; index <= boundaries.length; index++) {
      const progress = progressAt(letterEntry ? index * gap : 0);
      const to = index < boundaries.length ? word.x + boundaries[index] : right;
      if (progress <= 0) {
        if (!outgoing) break;
        from = to;
        continue;
      }
      // Paint consecutive settled slices in one pass.
      if (!letterFloat && progress === 1 && index < boundaries.length && progressAt((index + 1) * gap) === 1) continue;
      draw(progress, from, to, index);
      from = to;
    }
  }
  ctx.restore();
}

function wordMotion(base: HeroMotion, choice?: string): HeroMotion {
  if (!choice || choice === 'template') return base;
  const types: Partial<Record<string, HeroMotion['type']>> = {
    none: 'none', fade: 'fade', pop: 'scale', bounce: 'scale', zoom: 'scale', scale: 'scale',
    blurRise: 'blur-rise', slam: 'blur-rise', up: 'rise', down: 'rise', left: 'rise', right: 'rise',
  };
  const type = types[choice];
  const direction = choice === 'up' || choice === 'down' || choice === 'left' || choice === 'right' ? choice : base.direction;
  return type ? { ...base, type, direction, scale: type === 'scale' && base.scale === 1 ? 0.8 : base.scale } : base;
}

function planWordMotion(word: HeroStackPlacedWord, motion: NonNullable<HeroDesign['motion']>,
  cue: Pick<HeroStackCueInput, 'start' | 'end'>, lineStart: number, lineIndex: number) {
  const enter = wordMotion(word.isHero ? motion.hero : motion.small, word.override?.motionIn);
  const leave = wordMotion(motion.exit, word.override?.motionOut);
  const end = cue.end - Math.min(1 / 60, (cue.end - cue.start) * 0.1);
  const delay = enter.type === 'none' ? 0 : enter.delay / 1000;
  const offset = enter.reveal === 'line' ? lineIndex : enter.reveal === 'word' ? word.wordIndex : 0;
  const start = clamp((enter.reveal === 'line' ? lineStart : word.start) + delay + offset * enter.stagger / 1000,
    cue.start, Math.max(cue.start, end));
  const dur = enter.type === 'none' ? 0 : Math.min(enter.duration / 1000, Math.max(0, end - start));
  const count = enter.type !== 'none' && enter.reveal === 'letter' ? (word.revealEdges?.length ?? 0) : 0;
  const gap = count > 0 ? Math.max(0, Math.min(enter.stagger / 1000, (end - start - dur) / count)) : 0;
  const exitOffset = leave.reveal === 'line' ? lineIndex : leave.reveal === 'word' ? word.wordIndex : 0;
  const leaveStart = clamp(cue.end - leave.duration / 1000 +
    (leave.delay + exitOffset * leave.stagger) / 1000, cue.start, cue.end);
  const leaveCount = leave.reveal === 'letter' ? (word.revealEdges?.length ?? 0) : 0;
  const leaveGap = leaveCount ? Math.min(leave.stagger / 1000, (cue.end - leaveStart) / (leaveCount + 1)) : 0;
  const leaveDuration = Math.min(leave.duration / 1000, cue.end - leaveStart - leaveCount * leaveGap);
  return { enter, start, dur, gap, enterEnd: start + count * gap + dur,
    leave, leaveStart, leaveDuration, leaveGap, leaveEnd: leaveStart + leaveDuration + leaveCount * leaveGap };
}

function prepareMotion(layout: HeroStackLayout, cue: HeroStackCueInput, settings: HeroStackSettings) {
  layout.heroOrdinal = cue.heroOrdinal;
  layout.seed = hashCueId(cue.id);
  if (settings.design?.wave) {
    let hero = 0, small = 0;
    for (const word of layout.words) word.paletteIndex = word.isHero ? hero++ : small++;
  }
  const motion = settings.design?.motion;
  if (!motion) return layout;
  const lines = new Map<string, {start: number; index: number}>();
  const lineId = (word: HeroStackPlacedWord) => `${word.zone}/${word.lineIndex}`;
  for (const word of [...layout.words].sort((a, b) => a.y - b.y)) {
    const id = lineId(word);
    const existing = lines.get(id);
    lines.set(id, {start: Math.min(word.start, existing?.start ?? word.start), index: existing?.index ?? lines.size});
  }
  layout.motion = new Map(layout.words.map(word => {
    const line = lines.get(lineId(word))!;
    return [word.wordIndex, planWordMotion(word, motion, cue, line.start, line.index)];
  }));
  return layout;
}

function wordVisibilityProgress(
  word: HeroStackPlacedWord,
  layout: HeroStackLayout,
  settings: HeroStackSettings,
  time: number,
  revealAll: boolean,
  reduced: boolean,
): number {
  if (revealAll) return 1;
  const entry = layout.motion?.get(word.wordIndex);
  if (entry) {
    if (reduced) return time >= entry.start ? 1 : 0;
    if (time < entry.start) return 0;
    const total = Math.max(entry.dur, entry.enterEnd - entry.start);
    const enterP = total > 0 ? revealProgress(time, entry.start, total, entry.enter.easing) : 1;
    const outP = entry.leave.type !== 'none' && time >= entry.leaveStart
      ? revealProgress(time, entry.leaveStart, entry.leaveDuration, entry.leave.easing)
      : 0;
    return clamp(enterP * (1 - outP), 0, 1);
  }
  const anim = heroStackWordAnimState(word, settings, time, layout.height, { revealAll, reduced });
  return anim.visible ? anim.opacity : 0;
}

/**
 * Draw cached radial-gradient halos behind visible small & hero words so the halo grows
 * smoothly word-by-word without per-frame blur filters.
 */
function drawHeroStackHalo(
  ctx: Any2DContext,
  layout: HeroStackLayout,
  settings: HeroStackSettings,
  halo: HeroHalo,
  cache: HeroStackSpriteCache,
  baseAlpha: number,
  time: number,
  revealAll: boolean,
  reduced: boolean,
): void {
  if (!halo.enabled || halo.opacity <= 0.002 || baseAlpha <= 0.002) return;

  const paintGroupHalo = (
    group: readonly HeroStackPlacedWord[],
    color: string,
    alphaBoost: number,
    padFactorX: number,
    padFactorY: number,
  ) => {
    const active = group
      .map(w => ({ w, p: wordVisibilityProgress(w, layout, settings, time, revealAll, reduced) }))
      .filter(item => item.p > 0.005)
      .sort((a, b) => a.w.start - b.w.start || a.w.wordIndex - b.w.wordIndex);
    if (!active.length) return;

    const sprite = cache.getOrCreateHalo(color, halo.softness);
    if (!sprite) return;

    const first = active[0];
    let minX = first.w.x;
    let maxX = first.w.x + first.w.width;
    let minY = first.w.y - first.w.height / 2;
    let maxY = first.w.y + first.w.height / 2;
    let maxP = first.p;

    // Smoothly expand the halo envelope as each subsequent word fades in (zero discrete jumps).
    for (let i = 1; i < active.length; i++) {
      const { w, p } = active[i];
      const wL = w.x;
      const wR = w.x + w.width;
      const wT = w.y - w.height / 2;
      const wB = w.y + w.height / 2;
      if (wL < minX) minX += (wL - minX) * p;
      if (wR > maxX) maxX += (wR - maxX) * p;
      if (wT < minY) minY += (wT - minY) * p;
      if (wB > maxY) maxY += (wB - maxY) * p;
      if (p > maxP) maxP = p;
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const refSize = Math.max(...active.map(item => item.w.fontSize));
    const grow = 0.72 + 0.28 * first.p;
    const rx = ((maxX - minX) * 0.52 + refSize * padFactorX) * halo.size * grow;
    const ry = ((maxY - minY) * 0.55 + refSize * padFactorY) * halo.size * grow;

    ctx.save();
    ctx.globalAlpha = clamp(halo.opacity * alphaBoost * baseAlpha * maxP, 0, 1);
    ctx.drawImage(sprite.canvas, 0, 0, sprite.pixelWidth, sprite.pixelHeight, cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.restore();
  };

  const smallWords = layout.words.filter(w => !w.isHero);
  const heroWords = layout.words.filter(w => w.isHero);
  paintGroupHalo(smallWords, halo.smallColor, 1, 1.35, 1.15);
  paintGroupHalo(heroWords, halo.heroColor, 1.18, 1.25, 1.1);
}

/** Deterministic timestamp-driven neon flicker multiplier (never uses Math.random). */
export function neonFlickerMultiplier(time: number, seed: number, speed: number, strength: number): number {
  if (strength <= 0) return 1;
  const t = time * speed;
  const s = (seed % 997) * 0.0137;
  const wave = 0.50 * Math.sin(t * 2.13 + s) + 0.32 * Math.sin(t * 5.71 + s * 1.7) + 0.18 * Math.sin(t * 11.3 + s * 3.1);
  const dip = wave < -0.52 ? (wave + 0.52) / 0.48 : wave * 0.16;
  return clamp(1 + dip * strength, 0.15, 1);
}

export interface DrawHeroStackOptions {
  /** Render all words in settled pose (used when editing text/position). */
  revealAll?: boolean;
  /** Respect prefers-reduced-motion in preview (instant reveals, no bounce/rise). */
  reduced?: boolean;
  /** Optional sprite cache for fast glow/gradient rendering. */
  spriteCache?: HeroStackSpriteCache;
  /** Device pixel ratio / backing scale factor for crisp cached sprites (default 1). */
  pixelScale?: number;
}

/**
 * Single deterministic Canvas2D draw function shared by BOTH live preview and MP4 export worker.
 * Given `(layout, cue, style, time)`, produces identical output for any timestamp.
 */
export function drawHeroStackCue(
  ctx: Any2DContext,
  layout: HeroStackLayout,
  cue: Pick<HeroStackCueInput, 'start' | 'end'>,
  style: HeroStackStyleInput,
  time: number,
  options?: DrawHeroStackOptions,
): void {
  if (!layout.words.length) return;
  const settings = resolveHeroStackSettings(style.heroStack);
  const baseOpacity = clamp(style.opacity ?? 1, 0, 1);
  if (baseOpacity <= 0.002) return;

  const revealAll = Boolean(options?.revealAll);
  const reduced = Boolean(options?.reduced);
  const customMotion = settings.design?.motion;
  const exit = revealAll
    ? { visible: true, opacity: 1, offsetY: 0, settled: true }
    : heroStackCueExitState(cue, customMotion ? { ...settings, exitStyle: 'cut' } : settings, time, layout.height, reduced);
  if (!exit.visible || exit.opacity <= 0.002) return;

  const shortEdge = Math.min(layout.width, layout.height);
  const scaleRef = shortEdge / 720;
  const pixelScale = Math.max(1, options?.pixelScale ?? 1);
  const spriteCache = options?.spriteCache;

  // Draw hero word first so its soft glow blooms behind the crisp small upper/lower lines.
  const ordered = layout.words.length > 1
    ? [...layout.words.filter(w => w.isHero), ...layout.words.filter(w => !w.isHero)]
    : layout.words;

  const timing = settings.heroType && !customMotion && !revealAll && !reduced ? heroTypeTiming(layout, cue, settings) : null;
  const halo = settings.design?.halo;
  const dynamicDesign = settings.design;
  const fire = dynamicDesign?.fire;
  const burnDuration = Math.min((fire?.duration ?? 0) / 1000, cue.end - cue.start);
  const burnProgress = fire && fire.exit !== 'cut' && burnDuration > 0 && !revealAll && !reduced
    ? revealProgress(time, cue.end - burnDuration, burnDuration, 'linear') : 0;
  const effect = dynamicDesign?.gradientFlow || dynamicDesign?.shimmer || fire || dynamicDesign?.wave ? {
    time: reduced ? cue.start : time, seed: layout.seed ?? 0, burn: fire?.exit === 'burn' ? burnProgress : 0,
    wave: !reduced && !revealAll,
  } : undefined;
  const revealCache = timing || customMotion || halo?.enabled || effect ? spriteCache ?? new HeroStackSpriteCache() : null;
  const rotation = settings.design?.rotation ?? 0;
  ctx.save();
  if (rotation) {
    const x = layout.bounds.left + layout.bounds.width / 2;
    const y = layout.bounds.top + layout.bounds.height / 2;
    ctx.translate(x, y);
    ctx.rotate(rotation * Math.PI / 180);
    ctx.translate(-x, -y);
  }
  if (halo?.enabled && revealCache) {
    drawHeroStackHalo(ctx, layout, settings, halo, revealCache, baseOpacity * exit.opacity, time, revealAll, reduced);
  }
  let slot = 0;
  for (const word of ordered) {
    const design = settings.design;
    const alternate = design?.colorRule === 'alternate' && (layout.heroOrdinal ?? 0) % 2 === 1;
    const accent = design?.colorRule === 'accent' || alternate;
    const extras = word.isHero ? design?.hero : design?.small;
    const palette = word.isHero ? design?.wave?.topColors : design?.wave?.bottomColors;
    const color = word.override?.color ?? (word.isHero && accent ? design?.accent : undefined)
      ?? (palette ? palette[(word.paletteIndex ?? 0) % palette.length] : undefined)
      ?? (fire?.enabled && (word.isHero ? settings.heroColor : settings.smallColor) === defaultFireBurnSettings.design.fire.primary ? fire.primary : undefined);
    const paintSettings = color
      ? word.isHero ? { ...settings, heroColor: color, heroFill: word.override?.color || accent ? 'solid' as const : settings.heroFill }
        : { ...settings, smallColor: color, smallFill: word.override?.color ? 'solid' as const : settings.smallFill }
      : settings;
    const flicker = design?.flicker;
    const flickerMul = word.isHero && flicker?.enabled && flicker.strength > 0 && !revealAll && !reduced
      ? neonFlickerMultiplier(time, (layout.seed ?? 0) + word.wordIndex * 31, flicker.speed, flicker.strength)
      : 1;
    const opacity = baseOpacity * exit.opacity * (extras?.opacity ?? 1) * flickerMul * (fire?.exit === 'fade' ? 1 - burnProgress : 1);
    const tilt = word.override?.tilt ?? 0;

    const entry = layout.motion?.get(word.wordIndex);
    if (entry && ((!revealAll && !reduced) || effect)) {
      const { enter, leave, leaveStart, leaveDuration, leaveGap } = entry;
      const bypass = revealAll || reduced;
      const leaving = !bypass && leave.type !== 'none' && time >= leaveStart;
      if ((leaving && time >= entry.leaveEnd) || opacity <= 0.002 || (!bypass && time < entry.start)) continue;
      ctx.save();
      if (tilt) {
        const x = word.x + word.width / 2;
        ctx.translate(x, word.y);
        ctx.rotate(tilt * Math.PI / 180);
        ctx.translate(-x, -word.y);
      }
      drawHeroTypeReveal(ctx, word, paintSettings, revealCache!, scaleRef, pixelScale, opacity, time,
        bypass ? time : leaving ? leaveStart : entry.start, bypass ? 0 : leaving ? leaveGap : entry.gap,
        bypass ? 0 : leaving ? leaveDuration : entry.dur, leaving ? leave : enter, leaving, effect);
      ctx.restore();
      continue;
    }

    if (timing && word.isHero && settings.heroType?.reveal !== 'none') {
      drawHeroTypeReveal(ctx, word, paintSettings, revealCache!, scaleRef, pixelScale, opacity,
        time, timing.start + slot * timing.gap, timing.gap, timing.duration, undefined, false, effect);
      slot += (word.revealEdges?.length ?? 0) + 1;
      continue;
    }

    let anim: HeroStackWordAnimState;
    if (timing && !word.isHero) {
      const small = heroTypeSmallTiming(word, cue.start, timing.deadline);
      const progress = revealProgress(time, small.start, small.duration);
      anim = { visible: progress > 0, opacity: progress, offsetY: word.fontSize * 0.6 * (1 - progress), scale: 1, settled: progress === 1 };
    } else {
      anim = heroStackWordAnimState(word, settings, time, layout.height, {
        revealAll: revealAll || Boolean((settings.heroType && word.isHero) || (reduced && (settings.heroType || customMotion))), reduced,
      });
    }
    if (!anim.visible || anim.opacity <= 0.002) continue;

    const wordOpacity = opacity * anim.opacity;
    if (wordOpacity <= 0.002) continue;

    const centerX = word.x + word.width / 2;
    const centerY = word.y + exit.offsetY + anim.offsetY;

    const cache = revealCache ?? spriteCache;
    const sprite = cache?.getOrCreate(word, paintSettings, scaleRef, pixelScale) ?? null;
    const mask = sprite && effect && design?.gradientFlow && word.isHero
      ? cache?.getOrCreate(word,paintSettings,scaleRef,pixelScale,0,undefined,true) : undefined;

    ctx.save();
    ctx.globalAlpha = wordOpacity;
    ctx.translate(centerX, centerY);
    if (tilt) ctx.rotate(tilt * Math.PI / 180);
    if (anim.scale !== 1) ctx.scale(anim.scale, anim.scale);

    if (sprite) {
      ctx.drawImage(
        mask && design && effect && cache ? cache.effects.compose(sprite.canvas,mask.canvas,{
          ...effect, scale:sprite.pixelWidth/sprite.logicalWidth, left:centerX-sprite.anchorX,
          top:centerY-sprite.anchorY,fontSize:word.fontSize,
        },design,word.isHero) : sprite.canvas,
        0, 0, sprite.pixelWidth, sprite.pixelHeight,
        -sprite.anchorX, -sprite.anchorY, sprite.logicalWidth, sprite.logicalHeight,
      );
    } else {
      paintHeroStackWordDirect(ctx, word, paintSettings, scaleRef, -word.width / 2, 0);
    }
    ctx.restore();
  }
  ctx.restore();
}
