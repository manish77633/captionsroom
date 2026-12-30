import { describe, expect, it } from 'vitest';
import { captionFontFaces, defaultStyle, editorSchema, styleSchema, templates, type Caption } from './editor.ts';
import {
  computeHeroStackLayout,
  defaultHeroStackSettings,
  drawHeroStackCue,
  fallbackHeroStackMeasurer,
  HeroStackSpriteCache,
  heroStackCueExitState,
  heroStackWordAnimState,
  isHeroStackCueSettled,
  neonFlickerMultiplier,
  pickAutoHeroCandidate,
  resolveHeroStackRunFont,
  resolveHeroStackSettings,
  resolveHeroWordMap,
  splitGraphemes,
  type HeroStackCueInput,
  type HeroStackMeasurer,
} from './hero-stack.ts';

function makeCue(id: string, words: string[], start = 0, step = 0.4, heroWord?: number | null): Caption {
  return {
    id,
    start,
    end: start + words.length * step + 0.5,
    text: words.join(' '),
    timingSource: 'manual',
    words: words.map((text, index) => ({
      text,
      start: start + index * step,
      end: start + (index + 1) * step,
    })),
    ...(heroWord !== undefined ? { heroWord } : {}),
  };
}

describe('Hero Stack template definition and schema', () => {
  it('registers Hero Stack preset with Montserrat defaults without mutating existing templates', () => {
    const heroPreset = templates['Hero Stack'];
    expect(heroPreset.appearance).toBe('heroStack');
    expect(heroPreset.font).toBe('Montserrat');
    expect(heroPreset.heroStack).toEqual(defaultHeroStackSettings);
    expect(heroPreset.heroStack.heroFont).toBe('Montserrat');
    expect(heroPreset.heroStack.heroWeight).toBe(900);
    expect(heroPreset.heroStack.heroSize).toBe(15);
    expect(heroPreset.heroStack.heroMaxWidth).toBe(80);
    expect(heroPreset.heroStack.smallFont).toBe('Montserrat');
    expect(heroPreset.heroStack.smallWeight).toBe(600);
    expect(heroPreset.heroStack.smallSize).toBe(5.8);
    expect(heroPreset.heroStack.heroColor).toBe('#ff9500');
    expect(heroPreset.heroStack.heroGradientMid).toBe('#ff6a00');
    expect(heroPreset.heroStack.heroGradientEnd).toBe('#c94a00');
    expect(heroPreset.heroStack.glowEnabled).toBe(true);
    expect(heroPreset.heroStack.smallColor).toBe('#ffffff');
    expect(heroPreset.heroStack.animationDuration).toBe(100);
    expect(heroPreset.heroStack.exitStyle).toBe('cut');

    // Montserrat exposes 400..900 while existing multi-face fonts stay 400..800.
    expect(captionFontFaces('Montserrat')).toEqual([400, 500, 600, 700, 800, 900]);
    expect(captionFontFaces('Poppins')).toEqual([400, 500, 600, 700, 800]);
    expect(templates['Clean Box Sweep'].appearance).toBe('colorSweep');
    expect(templates['Clean Rise'].appearance).toBe('smoothRise');
    expect(templates['Editorial Hero'].appearance).toBe('heroEmphasis');
    expect(templates['Kinetic Glow'].appearance).toBe('springPop');
  });

  it('validates custom Hero Stack presets and per-caption manual heroWord in editorSchema', () => {
    const customized = styleSchema.parse({
      ...templates['Hero Stack'],
      x: 0.45,
      y: 0.62,
      heroStack: {
        ...defaultHeroStackSettings,
        heroFont: 'Barlow Condensed',
        heroWeight: 800,
        heroFill: 'solid',
        heroColor: '#00e5ff',
        heroOutline: 2,
        heroShadow: 3,
        smallFont: 'Poppins',
        smallWeight: 500,
        smallFill: 'gradient',
        smallColor: '#ffffff',
        smallGradientMid: '#e0f2fe',
        smallGradientEnd: '#bae6fd',
        glowEnabled: false,
        upperAlign: 'center',
        lowerAlign: 'left',
        animation: 'pop',
        animationDuration: 180,
        animationStrength: 1.4,
        exitStyle: 'fade',
        heroMode: 'none',
      },
    });
    expect(customized.heroStack?.heroColor).toBe('#00e5ff');
    expect(customized.heroStack?.exitStyle).toBe('fade');

    const editor = editorSchema.parse({
      style: customized,
      builtInTemplate: 'Hero Stack',
      captions: [
        makeCue('c1', ['MR', 'Finance', 'lekar', 'aaya', 'hai'], 0, 0.35, 1),
        makeCue('c2', ['aapke', 'liye', 'home', 'purchase'], 2.5, 0.35, null),
      ],
    });
    expect(editor.captions[0].heroWord).toBe(1);
    expect(editor.captions[1].heroWord).toBeNull();
  });
});

describe('Hero Stack hero word selection', () => {
  it('auto-picks longest non-filler word and skips consecutive cues so not every cue has a hero', () => {
    const cues: HeroStackCueInput[] = [
      makeCue('c1', ['MR', 'Finance', 'lekar', 'aaya', 'hai'], 0),
      makeCue('c2', ['aapke', 'liye', 'home', 'purchase'], 3),
      makeCue('c3', ['kharidne', 'ki', 'disha', 'mein', 'aage'], 6),
      makeCue('c4', ['hon', 'ya', 'apna'], 9),
    ];

    const map = resolveHeroWordMap(cues, 'auto');
    expect(map.get('c1')).toBe(1); // "Finance" (longest non-filler)
    expect(map.get('c2')).toBeNull(); // cooldown: not in every cue
    expect(map.get('c3')).toBe(0); // "kharidne" (longest non-filler)
    expect(map.get('c4')).toBeNull(); // all filler words + cooldown
  });

  it('manual pick always wins over auto, cooldown, filler filtering, and heroMode=none', () => {
    const cues: HeroStackCueInput[] = [
      makeCue('c1', ['MR', 'Finance', 'lekar', 'aaya', 'hai'], 0, 0.4, 0), // manual short word "MR"
      makeCue('c2', ['aapke', 'liye', 'home', 'purchase'], 3, 0.4, 3), // manual on consecutive cue
      makeCue('c3', ['chahe', 'aap', 'flat', 'kharidna'], 6, 0.4, null), // manual explicit none
    ];

    const autoMap = resolveHeroWordMap(cues, 'auto');
    expect(autoMap.get('c1')).toBe(0);
    expect(autoMap.get('c2')).toBe(3);
    expect(autoMap.get('c3')).toBeNull();

    const noneMap = resolveHeroWordMap(cues, 'none');
    expect(noneMap.get('c1')).toBe(0); // manual still wins when default mode is none
    expect(noneMap.get('c2')).toBe(3);
    expect(noneMap.get('c3')).toBeNull();
  });

  it('auto-picks Hindi Devanagari content words while skipping Hindi filler particles', () => {
    const hindiCue = makeCue('hi1', ['अपना', 'घर', 'खरीदने', 'का', 'सपना', 'तो']);
    expect(pickAutoHeroCandidate(hindiCue.words!)).toBe(2); // खरीदने
    const fillerOnly = makeCue('hi2', ['का', 'की', 'के', 'है']);
    expect(pickAutoHeroCandidate(fillerOnly.words!)).toBeNull();
  });
});

describe('Hero Stack deterministic layout geometry', () => {
  const fixedCharMeasurer: HeroStackMeasurer = (text, _font, _weight, fontSize) => ({
    width: splitGraphemes(text).length * fontSize * 0.62,
    ascent: fontSize * 0.75,
    descent: fontSize * 0.2,
  });

  it('places hero centered & uppercase, upper line left-aligned to hero left, lower line right-aligned to hero right', () => {
    const cue = makeCue('finance', ['MR', 'Finance', 'lekar', 'aaya', 'hai']);
    const style = templates['Hero Stack'];
    const layout = computeHeroStackLayout(cue, style, 1080, 1920, 1, fixedCharMeasurer);

    expect(layout.heroIndex).toBe(1);
    expect(layout.heroBox).toBeDefined();
    const hero = layout.words.find(w => w.isHero)!;
    const upper = layout.words.filter(w => w.zone === 'upper');
    const lower = layout.words.filter(w => w.zone === 'lower');

    // Hero is centered and uppercase.
    expect(hero.text).toBe('FINANCE');
    expect(hero.x + hero.width / 2).toBeCloseTo(540, 1);

    // Upper line ("MR") sits above hero and left edge aligns with hero left edge.
    expect(upper).toHaveLength(1);
    expect(upper[0].y).toBeLessThan(hero.y);
    expect(upper[0].x).toBeCloseTo(layout.heroBox!.left, 1);

    // Lower line ("lekar aaya hai") sits below hero and right edge aligns with hero right edge.
    expect(lower).toHaveLength(3);
    expect(lower.every(w => w.lineIndex === 0)).toBe(true);
    expect(lower[0].y).toBeGreaterThan(hero.y);
    const lowerRight = lower[lower.length - 1].x + lower[lower.length - 1].width;
    expect(lowerRight).toBeCloseTo(layout.heroBox!.right, 1);
  });

  it('centers wrapped second lower line directly underneath the first lower line', () => {
    const cue = makeCue('chahe', ['CHAHE', 'aap', 'flat', 'kharidna', 'chahte', 'hain']);
    const style = templates['Hero Stack'];
    const layout = computeHeroStackLayout(cue, style, 1080, 1920, 0, fixedCharMeasurer);

    const lowerLine0 = layout.words.filter(w => w.zone === 'lower' && w.lineIndex === 0);
    const lowerLine1 = layout.words.filter(w => w.zone === 'lower' && w.lineIndex === 1);
    expect(lowerLine0.length).toBeGreaterThan(0);
    expect(lowerLine1.length).toBeGreaterThan(0);

    const line0Left = lowerLine0[0].x;
    const line0Right = lowerLine0[lowerLine0.length - 1].x + lowerLine0[lowerLine0.length - 1].width;
    const line0Center = (line0Left + line0Right) / 2;

    const line1Left = lowerLine1[0].x;
    const line1Right = lowerLine1[lowerLine1.length - 1].x + lowerLine1[lowerLine1.length - 1].width;
    const line1Center = (line1Left + line1Right) / 2;

    // First lower line right-aligned to hero right; second lower line centered under first.
    expect(line0Right).toBeCloseTo(layout.heroBox!.right, 1);
    expect(line1Center).toBeCloseTo(line0Center, 1);
    expect(lowerLine1[0].y).toBeGreaterThan(lowerLine0[0].y);
  });

  it('shrinks oversized hero word to fit within heroMaxWidth (default 80%)', () => {
    const cue = makeCue('long-hero', ['supercalifragilisticexpialidocious']);
    const style = templates['Hero Stack'];
    const layout = computeHeroStackLayout(cue, style, 1080, 1920, 0, fixedCharMeasurer);

    const hero = layout.words[0];
    expect(hero.width).toBeLessThanOrEqual(1080 * 0.8 + 0.5);
    expect(layout.heroFontSize).toBeLessThan(1080 * 0.15);
  });

  it('renders plain small text with max 2 lines when there is no hero word', () => {
    const cue = makeCue('no-hero', ['aapke', 'liye', 'home', 'purchase', 'loan', 'ki', 'suvidha', 'mil', 'sakti', 'hai']);
    const style = templates['Hero Stack'];
    const layout = computeHeroStackLayout(cue, style, 1080, 1920, null, fixedCharMeasurer);

    expect(layout.heroIndex).toBeNull();
    expect(layout.heroBox).toBeUndefined();
    expect(layout.words.every(w => w.zone === 'plain' && !w.isHero)).toBe(true);
    const maxLineIdx = Math.max(...layout.words.map(w => w.lineIndex));
    expect(maxLineIdx).toBeLessThanOrEqual(1); // strictly max 2 lines (0 and 1)
    expect(layout.bounds.left).toBeGreaterThanOrEqual(0);
    expect(layout.bounds.left + layout.bounds.width).toBeLessThanOrEqual(1080 + 0.5);
  });

  it('honors customizable upperAlign and lowerAlign (left / center / right)', () => {
    const cue = makeCue('align-test', ['MR', 'FINANCE', 'now']);
    const base = templates['Hero Stack'];

    const centered = computeHeroStackLayout(
      cue,
      { ...base, heroStack: { ...base.heroStack, upperAlign: 'center', lowerAlign: 'center' } },
      1080,
      1920,
      1,
      fixedCharMeasurer,
    );
    const upperC = centered.words[0];
    const lowerC = centered.words[2];
    expect(upperC.x + upperC.width / 2).toBeCloseTo(centered.heroBox!.centerX, 1);
    expect(lowerC.x + lowerC.width / 2).toBeCloseTo(centered.heroBox!.centerX, 1);

    const swapped = computeHeroStackLayout(
      cue,
      { ...base, heroStack: { ...base.heroStack, upperAlign: 'right', lowerAlign: 'left' } },
      1080,
      1920,
      1,
      fixedCharMeasurer,
    );
    expect(swapped.words[0].x + swapped.words[0].width).toBeCloseTo(swapped.heroBox!.right, 1);
    expect(swapped.words[2].x).toBeCloseTo(swapped.heroBox!.left, 1);
  });

  it('keeps visible word coordinates identical across timestamps (zero layout shift)', () => {
    const cue = makeCue('no-shift', ['MR', 'Finance', 'lekar', 'aaya', 'hai'], 1.0, 0.4);
    const style = templates['Hero Stack'];
    const layout = computeHeroStackLayout(cue, style, 1080, 1920, 1, fallbackHeroStackMeasurer);

    // Collect drawn centers at every word start + settled timestamps using a mock Canvas2D context.
    const drawnPositions = new Map<string, Array<{ x: number; y: number }>>();
    let tx = 0;
    let ty = 0;
    const stack: Array<{ tx: number; ty: number; alpha: number; shadowBlur: number }> = [];
    const mockCtx = {
      font: '',
      textAlign: 'left',
      textBaseline: 'middle',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      lineJoin: 'miter',
      miterLimit: 10,
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      globalAlpha: 1,
      save() { stack.push({ tx, ty, alpha: mockCtx.globalAlpha, shadowBlur: mockCtx.shadowBlur }); },
      restore() {
        const s = stack.pop()!;
        tx = s.tx;
        ty = s.ty;
        mockCtx.globalAlpha = s.alpha;
        mockCtx.shadowBlur = s.shadowBlur;
      },
      translate(dx: number, dy: number) { tx += dx; ty += dy; },
      scale() {},
      createLinearGradient() { return { addColorStop() {} }; },
      strokeText() {},
      fillText(text: string) {
        if (mockCtx.fillStyle === style.heroStack.glowColor) return; // skip glow passes
        const arr = drawnPositions.get(text) ?? [];
        arr.push({ x: tx, y: ty });
        drawnPositions.set(text, arr);
      },
    };
    const canvasCtx = mockCtx as unknown as CanvasRenderingContext2D;

    // Sample after word 0 settles (1.2s), after hero settles (1.6s), and after all words settle (2.8s).
    for (const t of [1.2, 1.6, 2.0, 2.8]) {
      drawHeroStackCue(canvasCtx, layout, cue, style, t);
    }

    // "MR" appeared in all 4 samples and its settled (x, y) must never shift!
    const mrPositions = drawnPositions.get('MR')!;
    expect(mrPositions.length).toBe(4);
    for (const pos of mrPositions) {
      expect(pos.x).toBeCloseTo(mrPositions[0].x, 5);
      expect(pos.y).toBeCloseTo(mrPositions[0].y, 5);
    }
    // "FINANCE" appeared in last 3 samples and never shifted!
    const finPositions = drawnPositions.get('FINANCE')!;
    expect(finPositions.length).toBe(3);
    for (const pos of finPositions) {
      expect(pos.x).toBeCloseTo(finPositions[0].x, 5);
      expect(pos.y).toBeCloseTo(finPositions[0].y, 5);
    }
  });
});

describe('Hero Stack deterministic animation and cue exit', () => {
  const settings = resolveHeroStackSettings();

  it('animates normal words 0->1 opacity and ~0.5% height rise in 100ms ease-out', () => {
    const word = { start: 1.0, end: 1.5, isHero: false };
    expect(heroStackWordAnimState(word, settings, 0.99, 1920).visible).toBe(false);

    const atStart = heroStackWordAnimState(word, settings, 1.0, 1920);
    expect(atStart.visible).toBe(true);
    expect(atStart.opacity).toBeCloseTo(0, 5);
    expect(atStart.offsetY).toBeCloseTo(1920 * 0.005, 3);
    expect(atStart.scale).toBe(1);

    const atMid = heroStackWordAnimState(word, settings, 1.05, 1920);
    expect(atMid.opacity).toBeCloseTo(0.875, 3); // cubic ease-out at t=0.5 -> 1 - 0.5^3 = 0.875
    expect(atMid.offsetY).toBeCloseTo(1920 * 0.005 * 0.125, 3);

    const atEnd = heroStackWordAnimState(word, settings, 1.1, 1920);
    expect(atEnd.opacity).toBe(1);
    expect(atEnd.offsetY).toBe(0);
    expect(atEnd.settled).toBe(true);
  });

  it('animates hero word 0.7->1 opacity, 0.92->1 scale, small rise in 100ms ease-out', () => {
    const hero = { start: 2.0, end: 2.6, isHero: true };
    const atStart = heroStackWordAnimState(hero, settings, 2.0, 1920);
    expect(atStart.visible).toBe(true);
    expect(atStart.opacity).toBeCloseTo(0.7, 5);
    expect(atStart.scale).toBeCloseTo(0.92, 5);
    expect(atStart.offsetY).toBeCloseTo(1920 * 0.005, 3);

    const atMid = heroStackWordAnimState(hero, settings, 2.05, 1920);
    expect(atMid.opacity).toBeCloseTo(0.7 + 0.3 * 0.875, 4);
    expect(atMid.scale).toBeCloseTo(0.92 + 0.08 * 0.875, 4);

    const atEnd = heroStackWordAnimState(hero, settings, 2.1, 1920);
    expect(atEnd.opacity).toBe(1);
    expect(atEnd.scale).toBe(1);
    expect(atEnd.offsetY).toBe(0);
    expect(atEnd.settled).toBe(true);
  });

  it('uses hard cut exit by default and supports fade/drop exit styles', () => {
    const cue = { start: 1.0, end: 3.0 };
    expect(heroStackCueExitState(cue, settings, 2.999, 1920)).toEqual({
      visible: true, opacity: 1, offsetY: 0, settled: true,
    });
    expect(heroStackCueExitState(cue, settings, 3.0, 1920).visible).toBe(false);

    const fadeSettings = resolveHeroStackSettings({ exitStyle: 'fade', animationDuration: 200 });
    const midFade = heroStackCueExitState(cue, fadeSettings, 2.9, 1920);
    expect(midFade.visible).toBe(true);
    expect(midFade.opacity).toBeLessThan(1);
    expect(midFade.opacity).toBeGreaterThan(0);

    const dropSettings = resolveHeroStackSettings({ exitStyle: 'drop', animationDuration: 200 });
    const midDrop = heroStackCueExitState(cue, dropSettings, 2.9, 1920);
    expect(midDrop.offsetY).toBeGreaterThan(0);
  });

  it('reports settled windows accurately for duplicate-frame export reuse', () => {
    const cue = makeCue('settle', ['MR', 'Finance', 'lekar'], 1.0, 0.5);
    const layout = computeHeroStackLayout(cue, templates['Hero Stack'], 1080, 1920, 1, fallbackHeroStackMeasurer);
    // Word 0 starts at 1.0, settles by 1.1; word 1 starts at 1.5 -> [1.2, 1.25] is completely settled!
    expect(isHeroStackCueSettled(layout, cue, settings, 1.2, 1.25)).toBe(true);
    // Crossing word 1 start (1.5) is NOT settled.
    expect(isHeroStackCueSettled(layout, cue, settings, 1.48, 1.52)).toBe(false);
    // Inside word 1 entrance (1.50..1.60) is NOT settled.
    expect(isHeroStackCueSettled(layout, cue, settings, 1.52, 1.55)).toBe(false);
  });
});

describe('Hero Stack Devanagari, grapheme safety, and multi-aspect 4K support', () => {
  it('switches Devanagari words to Noto Sans Devanagari fallback and never splits graphemes', () => {
    const devaRun = resolveHeroStackRunFont('प्रॉपर्टी', 'Montserrat', 900);
    expect(devaRun.isDevanagari).toBe(true);
    expect(devaRun.font).toBe('Noto Sans Devanagari');
    expect(devaRun.weight).toBe(700);

    const latinRun = resolveHeroStackRunFont('FINANCE', 'Montserrat', 900);
    expect(latinRun.isDevanagari).toBe(false);
    expect(latinRun.font).toBe('Montserrat');
    expect(latinRun.weight).toBe(900);

    // Conjunct clusters remain whole graphemes and never get split across lines.
    const cue = makeCue('deva', ['आपकी', 'ज़रूरत', 'प्रॉपर्टी', 'के', 'अनुसार']);
    const layout = computeHeroStackLayout(cue, templates['Hero Stack'], 1080, 1920, 2, fallbackHeroStackMeasurer);
    expect(layout.words.map(w => w.text)).toEqual(['आपकी', 'ज़रूरत', 'प्रॉपर्टी', 'के', 'अनुसार']);
    expect(layout.words.every(w => w.font === 'Noto Sans Devanagari')).toBe(true);
  });

  it.each([
    ['9:16 1080p', 1080, 1920],
    ['16:9 1080p', 1920, 1080],
    ['1:1 1080p', 1080, 1080],
    ['9:16 4K', 2160, 3840],
    ['16:9 4K', 3840, 2160],
    ['1:1 4K', 2160, 2160],
  ])('keeps layout inside safe bounds on %s (%dx%d)', (_label, width, height) => {
    const cue = makeCue('aspect', ['MR', 'Finance', 'lekar', 'aaya', 'hai', 'आपके', 'लिए']);
    const layout = computeHeroStackLayout(cue, templates['Hero Stack'], width, height, 1, fallbackHeroStackMeasurer);
    expect(layout.words.length).toBe(7);
    expect(layout.bounds.left).toBeGreaterThanOrEqual(0);
    expect(layout.bounds.top).toBeGreaterThanOrEqual(0);
    expect(layout.bounds.left + layout.bounds.width).toBeLessThanOrEqual(width + 0.5);
    expect(layout.bounds.top + layout.bounds.height).toBeLessThanOrEqual(height + 0.5);
    expect(layout.heroBox!.width).toBeLessThanOrEqual(width * 0.8 + 0.5);

    // Also verify no-hero layout stays within bounds.
    const plainLayout = computeHeroStackLayout(cue, templates['Hero Stack'], width, height, null, fallbackHeroStackMeasurer);
    expect(plainLayout.bounds.left).toBeGreaterThanOrEqual(0);
    expect(plainLayout.bounds.top).toBeGreaterThanOrEqual(0);
    expect(plainLayout.bounds.left + plainLayout.bounds.width).toBeLessThanOrEqual(width + 0.5);
    expect(plainLayout.bounds.top + plainLayout.bounds.height).toBeLessThanOrEqual(height + 0.5);
    expect(Math.max(...plainLayout.words.map(w => w.lineIndex))).toBeLessThanOrEqual(1);
  });

  it('keeps defaultStyle unchanged for backward compatibility', () => {
    expect(defaultStyle.appearance).toBeUndefined();
    expect(defaultStyle.heroStack).toBeUndefined();
  });
});


describe('Hero Type layout and timing', () => {
  it('fits two consecutive hero words inside the shared width and leaves Hindi shaped as one word', () => {
    const cue = makeCue('two', ['before', 'AVATAR', '\u092A\u094D\u0930\u0924\u093F\u0937\u094D\u0920\u093E', 'after']);
    const style = templates['Hero Type'];
    const settings = resolveHeroStackSettings(style.heroStack);
    const heroType = { ...settings.heroType!, words: 2 as const };
    const layout = computeHeroStackLayout(cue, { ...style, heroStack: { ...settings, heroType } }, 360, 640, 1);
    const heroes = layout.words.filter(word => word.isHero);
    expect(heroes.map(word => word.wordIndex)).toEqual([1, 2]);
    expect(heroes[0].text).toBe('avatar');
    expect(heroes[0].revealEdges).toHaveLength(5);
    expect(heroes[1].isDevanagari).toBe(true);
    expect(heroes[1].revealEdges).toEqual([]);
    expect(layout.heroBox!.width).toBeLessThanOrEqual(270.01);
    expect(styleSchema.parse(style).heroStack?.heroType).toEqual(settings.heroType);
  });

  it('compresses a late long reveal and settles before the cue cuts', () => {
    const cue = makeCue('late', ['extraordinary'], 0, 0.4, 0);
    cue.words![0].start = 0.65;
    cue.words![0].end = 0.88;
    const style = templates['Hero Type'];
    const settings = resolveHeroStackSettings(style.heroStack);
    const layout = computeHeroStackLayout(cue, style, 360, 640, 0);
    expect(isHeroStackCueSettled(layout, cue, settings, 0.7, 0.75)).toBe(false);
    expect(isHeroStackCueSettled(layout, cue, settings, 0.87, 0.89)).toBe(true);
    expect(isHeroStackCueSettled(layout, cue, settings, 0.89, 0.9)).toBe(false);
  });
});

describe('Serif Glow template defaults, halo, tight overlap, Hindi, and aspect fit', () => {
  it('registers Serif Glow defaults without modifying other Hero templates', () => {
    const preset = templates['Serif Glow'];
    const hs = preset.heroStack!;
    expect(styleSchema.parse(preset).heroStack?.design?.variant).toBe('serifGlow');
    expect(hs.heroFont).toBe('Playfair Display');
    expect(hs.heroWeight).toBe(800);
    expect(hs.heroColor).toBe('#5de6a0');
    expect(hs.heroSize).toBe(6.5);
    expect(hs.heroMaxWidth).toBe(75);
    expect(hs.heroCase).toBe('original');
    expect(hs.design?.hero.italic).toBe(true);
    expect(hs.smallFont).toBe('Inter');
    expect(hs.smallWeight).toBe(700);
    expect(hs.smallColor).toBe('#ffffff');
    expect(hs.smallSize).toBe(4);
    expect(hs.design?.small.tracking).toBe(-0.02);
    expect(hs.design?.halo?.enabled).toBe(true);
    expect(hs.design?.halo?.smallColor).toBe('#ffffff');
    expect(hs.design?.halo?.heroColor).toBe('#5de6a0');
    expect(hs.lineGap).toBeLessThan(0); // tight slight overlap with hero top
    expect(hs.design?.motion?.hero.duration).toBe(330);
    expect(hs.design?.motion?.hero.blur).toBe(6);
    expect(hs.design?.motion?.small.duration).toBe(180);
    expect(hs.design?.motion?.small.distance).toBe(0.5);
    expect(hs.design?.motion?.exit.type).toBe('none');
    expect(captionFontFaces('Playfair Display')).toEqual([400, 500, 600, 700, 800, 900]);
  });

  it('reuses hero-only, stacked, inline, and plain layouts and overlaps upper line tightly over hero top', () => {
    const base = templates['Serif Glow'];
    const cue = makeCue('sg', ['we', 'have', 'no', 'competitor'], 0, 0.3, 3);
    const stacked = computeHeroStackLayout(cue, base, 1920, 1080, 3, fallbackHeroStackMeasurer);
    const upper = stacked.words.filter(w => w.zone === 'upper');
    const hero = stacked.words.find(w => w.isHero)!;
    expect(hero.text).toBe('competitor'); // preserves original/lowercase case
    expect(hero.italic).toBe(true);
    // Tight overlap: bottom of upper line extends slightly past hero box top.
    expect(upper[0].y + upper[0].height / 2).toBeGreaterThan(stacked.heroBox!.top);

    const heroOnly = computeHeroStackLayout(
      cue,
      { ...base, heroStack: { ...base.heroStack!, design: { ...base.heroStack!.design!, layout: 'hero-only' } } },
      1920,
      1080,
      3,
      fallbackHeroStackMeasurer,
    );
    expect(heroOnly.words).toHaveLength(1);
    expect(heroOnly.words[0].isHero).toBe(true);

    const inlineCue = makeCue('sg-in', ['I', 'would', 'say'], 0, 0.3, 1);
    const inline = computeHeroStackLayout(
      inlineCue,
      { ...base, heroStack: { ...base.heroStack!, design: { ...base.heroStack!.design!, layout: 'inline' } } },
      1920,
      1080,
      1,
      fallbackHeroStackMeasurer,
    );
    expect(inline.words.every(w => w.zone === 'hero')).toBe(true);

    const plain = computeHeroStackLayout(
      cue,
      { ...base, heroStack: { ...base.heroStack!, design: { ...base.heroStack!.design!, layout: 'plain' } } },
      1920,
      1080,
      3,
      fallbackHeroStackMeasurer,
    );
    expect(plain.heroIndex).toBeNull();
    expect(plain.words.every(w => w.zone === 'plain')).toBe(true);
  });

  it('uses Devanagari fallback with zero italic/tracking distortion and fits 9:16 and 16:9', () => {
    const preset = templates['Serif Glow'];
    const hindiCue = makeCue('sg-hi', ['हमारा', 'कोई', 'प्रतिद्वंद्वी', 'नहीं'], 0, 0.35, 2);
    for (const [w, h] of [[1080, 1920], [1920, 1080]] as const) {
      const layout = computeHeroStackLayout(hindiCue, preset, w, h, 2, fallbackHeroStackMeasurer);
      expect(layout.words.every(word => word.font === 'Noto Sans Devanagari')).toBe(true);
      expect(layout.words.every(word => !word.italic && (word.letterSpacing ?? 0) === 0)).toBe(true);
      expect(layout.bounds.left).toBeGreaterThanOrEqual(0);
      expect(layout.bounds.top).toBeGreaterThanOrEqual(0);
      expect(layout.bounds.left + layout.bounds.width).toBeLessThanOrEqual(w + 0.5);
      expect(layout.bounds.top + layout.bounds.height).toBeLessThanOrEqual(h + 0.5);
    }
  });
});

describe('Red Neon template on the Hero Stack engine', () => {
  it('registers Red Neon defaults with Bebas Neue, 2-layer red neon glow, Montserrat 800, 300ms rise, and flicker off', () => {
    const preset = templates['Red Neon'];
    expect(preset.appearance).toBe('heroStack');
    expect(styleSchema.parse(preset).appearance).toBe('heroStack');
    const hs = preset.heroStack!;
    expect(hs.design?.variant).toBe('redNeon');
    expect(hs.heroFont).toBe('Bebas Neue');
    expect(hs.heroSize).toBe(6.5);
    expect(hs.heroMaxWidth).toBe(75);
    expect(hs.heroCase).toBe('uppercase');
    expect(hs.heroColor).toBe('#ff5a5a');
    expect(hs.heroOutlineColor).toBe('#e10600');
    expect(hs.heroOutline).toBeGreaterThan(0);
    expect(hs.glowEnabled).toBe(true);
    expect(hs.glowColor).toBe('#c40000');
    expect(hs.design?.hero.glowLayers).toBe(2);
    expect(hs.smallFont).toBe('Montserrat');
    expect(hs.smallWeight).toBe(800);
    expect(hs.smallSize).toBe(3);
    expect(hs.smallCase).toBe('uppercase');
    expect(hs.smallColor).toBe('#ffffff');
    expect(hs.design?.small.glowColor).toBe('#ffffff');
    expect(hs.design?.small.glowStrength).toBeGreaterThan(0);
    expect(hs.lineGap).toBeLessThanOrEqual(0.08);
    expect(hs.design?.flicker?.enabled).toBe(false);
    expect(hs.design?.motion?.hero.type).toBe('rise');
    expect(hs.design?.motion?.hero.duration).toBe(300);
    expect(hs.design?.motion?.hero.distance).toBe(0.5);
    expect(hs.design?.motion?.hero.easing).toBe('ease-out');
    expect(hs.design?.motion?.small.duration).toBe(300);
    expect(hs.design?.motion?.small.distance).toBe(0.5);
    expect(hs.design?.motion?.exit.type).toBe('none');
  });

  it('uses only the top line for short cues, splits at pauses/punctuation, centers both lines, and never shifts words', () => {
    const preset = templates['Red Neon'];

    // Short cue without pause -> top line only.
    const shortCue = makeCue('rn-short', ['exactly', 'right'], 0, 0.35);
    const shortLayout = computeHeroStackLayout(shortCue, preset, 1920, 1080, 0, fallbackHeroStackMeasurer);
    expect(shortLayout.words.every(w => w.isHero)).toBe(true);
    expect(shortLayout.words.map(w => w.text)).toEqual(['EXACTLY', 'RIGHT']);

    // Cue with a pause (> 0.14s) -> splits at the pause across 2 centered lines.
    const pauseCue: Caption = {
      id: 'rn-pause',
      start: 0,
      end: 2.2,
      text: 'which would be a competitor',
      timingSource: 'manual',
      words: [
        { text: 'which', start: 0.0, end: 0.25 },
        { text: 'would', start: 0.25, end: 0.5 },
        { text: 'be', start: 0.85, end: 1.05 }, // 0.35s pause before 'be'
        { text: 'a', start: 1.05, end: 1.2 },
        { text: 'competitor', start: 1.2, end: 1.8 },
      ],
    };
    const pauseLayout = computeHeroStackLayout(pauseCue, preset, 1920, 1080, 0, fallbackHeroStackMeasurer);
    const topWords = pauseLayout.words.filter(w => w.isHero);
    const bottomWords = pauseLayout.words.filter(w => !w.isHero);
    expect(topWords.map(w => w.text)).toEqual(['WHICH', 'WOULD']);
    expect(bottomWords.map(w => w.text)).toEqual(['BE', 'A', 'COMPETITOR']);

    // Both lines centered horizontally around frame center (x = 960).
    const topMid = (topWords[0].x + topWords[topWords.length - 1].x + topWords[topWords.length - 1].width) / 2;
    const botMid = (bottomWords[0].x + bottomWords[bottomWords.length - 1].x + bottomWords[bottomWords.length - 1].width) / 2;
    expect(Math.abs(topMid - 960)).toBeLessThan(1.5);
    expect(Math.abs(botMid - 960)).toBeLessThan(1.5);

    // Cue with punctuation -> splits at punctuation.
    const punctCue = makeCue('rn-punct', ['wait,', 'listen', 'closely'], 0, 0.3);
    const punctLayout = computeHeroStackLayout(punctCue, preset, 1920, 1080, 0, fallbackHeroStackMeasurer);
    expect(punctLayout.words.filter(w => w.isHero).map(w => w.text)).toEqual(['WAIT,']);
    expect(punctLayout.words.filter(w => !w.isHero).map(w => w.text)).toEqual(['LISTEN', 'CLOSELY']);

    // Deterministic invariant layout (final word positions never shift).
    const again = computeHeroStackLayout(pauseCue, preset, 1920, 1080, 0, fallbackHeroStackMeasurer);
    expect(again.words.map(w => [w.x, w.y])).toEqual(pauseLayout.words.map(w => [w.x, w.y]));
  });

  it('computes deterministic timestamp-based neon flicker and marks cue unsettled only when flicker is active', () => {
    expect(neonFlickerMultiplier(1.23, 42, 12, 0)).toBe(1);
    const a = neonFlickerMultiplier(1.234, 42, 12, 0.35);
    const b = neonFlickerMultiplier(1.234, 42, 12, 0.35);
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0.15);
    expect(a).toBeLessThanOrEqual(1);
    const samples = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map(t => neonFlickerMultiplier(t, 42, 12, 0.4));
    expect(new Set(samples).size).toBeGreaterThan(3);

    const cue = makeCue('rn-flicker', ['red', 'neon'], 0, 0.3);
    const base = templates['Red Neon'];
    const layout = computeHeroStackLayout(cue, base, 1280, 720, 0, fallbackHeroStackMeasurer);
    // Settled after entry finishes when flicker is off.
    expect(isHeroStackCueSettled(layout, cue, base.heroStack!, 0.9, 1.0)).toBe(true);
    // Unsettled while cue is active when flicker is turned on.
    const flickering = {
      ...base.heroStack!,
      design: { ...base.heroStack!.design!, flicker: { enabled: true, strength: 0.35, speed: 12 } },
    };
    expect(isHeroStackCueSettled(layout, cue, flickering, 0.9, 1.0)).toBe(false);
  });

  it('uses Devanagari fallback with intact shaping and fits 9:16 and 16:9 bounds', () => {
    const preset = templates['Red Neon'];
    const hindiCue = makeCue('rn-hi', ['हमारा', 'कोई', 'प्रतिद्वंद्वी', 'नहीं', 'है'], 0, 0.3);
    for (const [w, h] of [[1080, 1920], [1920, 1080]] as const) {
      const layout = computeHeroStackLayout(hindiCue, preset, w, h, 0, fallbackHeroStackMeasurer);
      expect(layout.words.every(word => word.font === 'Noto Sans Devanagari')).toBe(true);
      expect(layout.words.every(word => (word.letterSpacing ?? 0) === 0 && !word.revealEdges?.length)).toBe(true);
      expect(layout.bounds.left).toBeGreaterThanOrEqual(0);
      expect(layout.bounds.top).toBeGreaterThanOrEqual(0);
      expect(layout.bounds.left + layout.bounds.width).toBeLessThanOrEqual(w + 0.5);
      expect(layout.bounds.top + layout.bounds.height).toBeLessThanOrEqual(h + 0.5);
    }
  });
});

describe('Gold Stack template on the Hero Stack engine', () => {
  it('registers Gold Stack defaults (Inter 700/800, -0.01em tracking, whole-line gold gradient, tight gap, shadow, no glow, stagger, 200ms rise)', () => {
    const preset = templates['Gold Stack'];
    expect(preset.appearance).toBe('heroStack');
    expect(styleSchema.parse(preset).appearance).toBe('heroStack');
    const hs = preset.heroStack!;
    expect(hs.design?.variant).toBe('goldStack');
    expect(hs.smallFont).toBe('Inter');
    expect(hs.smallWeight).toBe(700);
    expect(hs.smallSize).toBe(3.4);
    expect(hs.smallCase).toBe('uppercase');
    expect(hs.smallColor).toBe('#ffffff');
    expect(hs.smallShadow).toBeGreaterThan(0);
    expect(hs.heroFont).toBe('Inter');
    expect(hs.heroWeight).toBe(800);
    expect(hs.heroSize).toBe(4.5);
    expect(hs.heroCase).toBe('uppercase');
    expect(hs.heroFill).toBe('gradient');
    expect(hs.heroColor).toBe('#d89a1e');
    expect(hs.heroGradientEnd).toBe('#f5f06a');
    expect(hs.heroShadow).toBeGreaterThan(0);
    expect(hs.glowEnabled).toBe(false);
    expect(hs.heroMaxWidth).toBe(75);
    expect(hs.lineGap).toBeLessThanOrEqual(0);
    expect(hs.design?.lineStagger).toBeGreaterThan(0);
    expect(hs.design?.hero.tracking).toBe(-0.01);
    expect(hs.design?.small.tracking).toBe(-0.01);
    expect(hs.design?.hero.gradientScope).toBe('line');
    expect(hs.design?.hero.gradientAngle).toBe(90);
    expect(hs.design?.tiers).toMatchObject({ topWords: 4, bottomWords: 4, heroLine: 'bottom', splitMode: 'auto', shortLine: 'top' });
    expect(hs.design?.motion?.hero.type).toBe('rise');
    expect(hs.design?.motion?.hero.duration).toBe(200);
    expect(hs.design?.motion?.hero.distance).toBe(0.25);
    expect(hs.design?.motion?.hero.easing).toBe('ease-out');
    expect(hs.design?.motion?.small.duration).toBe(200);
    expect(hs.design?.motion?.small.distance).toBe(0.25);
    expect(hs.design?.motion?.exit.type).toBe('none');
  });

  it('uses white top line only for short cues, staggers two-line cues (top right, bottom left), and keeps coordinates invariant', () => {
    const preset = templates['Gold Stack'];

    // Short cue (<= 4 words, no pause) -> top white line only (centered, plain).
    const shortCue = makeCue('gs-short', ['and', 'that', 'wall'], 0, 0.3);
    const shortLayout = computeHeroStackLayout(shortCue, preset, 1920, 1080, 0, fallbackHeroStackMeasurer);
    expect(shortLayout.heroIndex).toBeNull();
    expect(shortLayout.words.every(w => !w.isHero && w.zone === 'plain')).toBe(true);
    expect(shortLayout.words.map(w => w.text)).toEqual(['AND', 'THAT', 'WALL']);
    const shortMid = (shortLayout.words[0].x + shortLayout.words[2].x + shortLayout.words[2].width) / 2;
    expect(Math.abs(shortMid - 960)).toBeLessThan(1.5);

    // Longer 2-line cue -> small white top shifted right, larger gold bottom shifted left.
    const twoLineCue = makeCue('gs-two', ['will', 'not', 'be', 'able', 'to', 'go', 'far'], 0, 0.25);
    const layout = computeHeroStackLayout(twoLineCue, preset, 1920, 1080, 0, fallbackHeroStackMeasurer);
    const topWords = layout.words.filter(w => !w.isHero);
    const bottomWords = layout.words.filter(w => w.isHero);
    expect(topWords.length).toBeGreaterThan(0);
    expect(topWords.length).toBeLessThanOrEqual(4);
    expect(bottomWords.length).toBeGreaterThan(0);
    expect(bottomWords.length).toBeLessThanOrEqual(4);
    expect(topWords[0].y).toBeLessThan(bottomWords[0].y);
    expect(bottomWords[0].fontSize).toBeGreaterThan(topWords[0].fontSize);

    const topMid = (topWords[0].x + topWords[topWords.length - 1].x + topWords[topWords.length - 1].width) / 2;
    const botMid = (bottomWords[0].x + bottomWords[bottomWords.length - 1].x + bottomWords[bottomWords.length - 1].width) / 2;
    expect(topMid).toBeGreaterThan(960 + 20);
    expect(botMid).toBeLessThan(960 - 20);

    // Bottom line words carry whole-line gradient spans covering the entire line width.
    const lineW = bottomWords[bottomWords.length - 1].x + bottomWords[bottomWords.length - 1].width - bottomWords[0].x;
    expect(bottomWords[0].lineSpan?.offsetX).toBeCloseTo(0, 2);
    expect(bottomWords[0].lineSpan?.width).toBeCloseTo(lineW, 1);
    expect(bottomWords[bottomWords.length - 1].lineSpan?.offsetX).toBeGreaterThan(0);
    expect(bottomWords[bottomWords.length - 1].lineSpan?.width).toBeCloseTo(lineW, 1);

    // Layout is deterministic and never shifts.
    const again = computeHeroStackLayout(twoLineCue, preset, 1920, 1080, 0, fallbackHeroStackMeasurer);
    expect(again.words.map(w => [w.x, w.y])).toEqual(layout.words.map(w => [w.x, w.y]));
  });

  it('bakes whole-line gradient into cached word sprites and reuses sprite cache on settled frames', () => {
    const preset = templates['Gold Stack'];
    const cue = makeCue('gs-cache', ['will', 'not', 'be', 'able', 'to', 'go', 'far'], 0, 0.2);
    const layout = computeHeroStackLayout(cue, preset, 1280, 720, 0, fallbackHeroStackMeasurer);

    const gradients: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
    let spriteFills = 0;
    let blits = 0;
    const makeCtx = (isSprite: boolean) => ({
      font: '',
      textAlign: 'left' as CanvasTextAlign,
      textBaseline: 'middle' as CanvasTextBaseline,
      letterSpacing: '0px',
      fillStyle: '#ffffff' as string | CanvasGradient,
      strokeStyle: '#000000',
      lineWidth: 1,
      lineJoin: 'round' as CanvasLineJoin,
      miterLimit: 2,
      shadowColor: 'transparent',
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      globalAlpha: 1,
      filter: 'none',
      save() {},
      restore() {},
      scale() {},
      translate() {},
      rotate() {},
      transform() {},
      beginPath() {},
      roundRect() {},
      fill() {},
      strokeText() {},
      fillText() {
        if (isSprite) spriteFills++;
      },
      drawImage() {
        if (!isSprite) blits++;
      },
      createLinearGradient(x0: number, y0: number, x1: number, y1: number) {
        if (isSprite) gradients.push({ x0, y0, x1, y1 });
        return { addColorStop() {} } as unknown as CanvasGradient;
      },
    });

    const origOffscreen = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;
    (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = class MockOffscreenCanvas {
      width: number;
      height: number;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
      }
      getContext() {
        return makeCtx(true);
      }
    };

    try {
      const cache = new HeroStackSpriteCache();
      const targetCtx = makeCtx(false) as unknown as CanvasRenderingContext2D;

      // First settled frame populates the sprite cache (1 sprite per word = 7 sprites).
      drawHeroStackCue(targetCtx, layout, cue, preset, 1.8, { spriteCache: cache });
      expect(cache.size).toBe(layout.words.length);
      expect(spriteFills).toBe(layout.words.length);
      expect(blits).toBe(layout.words.length);

      // Verify whole-line gradient spans the entire bottom line width across every gold word.
      const bottomWords = layout.words.filter(w => w.isHero);
      const bottomLineWidth = bottomWords[bottomWords.length - 1].x + bottomWords[bottomWords.length - 1].width - bottomWords[0].x;
      expect(gradients).toHaveLength(bottomWords.length);
      for (const g of gradients) {
        expect(Math.abs((g.x1 - g.x0) - bottomLineWidth)).toBeLessThan(1.5);
        expect(Math.abs(g.y1 - g.y0)).toBeLessThan(0.01);
      }

      // Subsequent settled frames reuse cached sprites with zero new rasterizations.
      const fillsAfterFirst = spriteFills;
      drawHeroStackCue(targetCtx, layout, cue, preset, 1.85, { spriteCache: cache });
      drawHeroStackCue(targetCtx, layout, cue, preset, 1.9, { spriteCache: cache });
      expect(cache.size).toBe(layout.words.length);
      expect(spriteFills).toBe(fillsAfterFirst);
      expect(blits).toBe(layout.words.length * 3);
      expect(isHeroStackCueSettled(layout, cue, preset.heroStack!, 1.8, 1.9)).toBe(true);
    } finally {
      (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = origOffscreen;
    }
  });

  it('uses Devanagari fallback with intact shaping and fits 9:16 and 16:9 bounds', () => {
    const preset = templates['Gold Stack'];
    const hindiCue = makeCue('gs-hi', ['जब', 'तक', 'तुम्हारे', 'पास', 'अंदरूनी', 'ज्ञान', 'नहीं'], 0, 0.25);
    for (const [w, h] of [[1080, 1920], [1920, 1080]] as const) {
      const layout = computeHeroStackLayout(hindiCue, preset, w, h, 0, fallbackHeroStackMeasurer);
      expect(layout.words.every(word => word.font === 'Noto Sans Devanagari')).toBe(true);
      expect(layout.words.every(word => (word.letterSpacing ?? 0) === 0 && !word.revealEdges?.length)).toBe(true);
      expect(layout.bounds.left).toBeGreaterThanOrEqual(0);
      expect(layout.bounds.top).toBeGreaterThanOrEqual(0);
      expect(layout.bounds.left + layout.bounds.width).toBeLessThanOrEqual(w + 0.5);
      expect(layout.bounds.top + layout.bounds.height).toBeLessThanOrEqual(h + 0.5);
    }
  });
});
