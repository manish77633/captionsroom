'use client';

import { useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, RotateCcw, Save, Sparkles } from 'lucide-react';
import { EditorSelect } from './editor-select';
import { Measurement, Section, TextGroup } from './text-inspector';
import {
  estimateWordTimings,
  fontFaces,
  fonts,
  templates,
  wordTransitions,
  type Caption,
  type CaptionWord,
  type CustomFontMeta,
  type Style,
} from '../../../shared/editor';
import {
  defaultHeroStackSettings,
  defaultHeroTypeSettings,
  defaultHeroDesign,
  defaultHeroFlicker,
  defaultHeroHalo,
  defaultHeroMotion,
  heroColorRules,
  heroEasings,
  heroLayouts,
  heroMotionDirections,
  heroMotionTypes,
  heroRevealUnits,
  type HeroDesign,
  type HeroFlicker,
  type HeroHalo,
  type HeroMotion,
  heroStackPresetName,
  heroStackAvailableWeights,
  resolveHeroStackSettings,
  resolveHeroStackWeight,
  type HeroStackAlignment,
  type HeroStackAnimation,
  type HeroStackCase,
  type HeroStackExitStyle,
  type HeroStackFill,
  type HeroStackMode,
  type HeroStackSettings,
  type HeroStackWeight,
} from '../../../shared/hero-stack';


function ColorRow({
  label,
  value,
  defaultValue,
  onChange,
}: {
  label: string;
  value: string;
  defaultValue: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="text-control">
      <span>{label}</span>
      <div className="text-value">
        <div className="text-swatch">
          <input
            type="color"
            aria-label={label}
            value={value}
            onChange={event => onChange(event.currentTarget.value)}
          />
          <input
            type="text"
            key={value}
            aria-label={`${label} hex`}
            defaultValue={value.toUpperCase()}
            maxLength={7}
            onKeyDown={event => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
            onBlur={event => {
              const field = event.currentTarget;
              const hex = '#' + field.value.trim().replace(/^#/, '');
              if (/^#[\da-f]{6}$/i.test(hex) && hex.toLowerCase() !== value.toLowerCase()) {
                onChange(hex.toLowerCase());
              } else {
                field.value = value.toUpperCase();
              }
            }}
          />
        </div>
        <button
          type="button"
          className="text-reset"
          aria-label={`Reset ${label.toLowerCase()}`}
          onClick={() => onChange(defaultValue)}
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
}

function fontOptions(customFonts: readonly CustomFontMeta[]) {
  return [
      <optgroup key="built-in" label="Built-in fonts">
        {fonts.map(font => (
          <option key={font} value={font}>{font}</option>
        ))}
      </optgroup>,
      customFonts.length > 0 ? (
        <optgroup key="custom" label="My fonts">
          {customFonts.map(font => (
            <option key={font.id} value={font.family}>{font.family}</option>
          ))}
        </optgroup>
      ) : null,
  ];
}

function Choice<T extends string>({label,value,options,onChange}: {
  label:string; value:T; options:readonly T[]; onChange:(value:T)=>void;
}) {
  return <label className="text-control">{label}
    <EditorSelect value={value} onChange={event=>onChange(event.target.value as T)}>
      {options.map(option=><option key={option} value={option}>{option.replaceAll('-', ' ')}</option>)}
    </EditorSelect>
  </label>;
}

const motionFields = [
  ['duration','Duration',0,1200,'ms',1],
  ['delay','Delay',0,1000,'ms',1],
  ['stagger','Stagger',0,400,'ms',1],
  ['blur','Blur at 1080p',0,40,'px',1],
  ['distance','Rise or exit distance',0,200,'%',100],
  ['scale','Scale',30,200,'%',100],
] as const;

function MotionControls({motion,defaults,onChange}: {
  motion:HeroMotion; defaults:HeroMotion; onChange:(motion:HeroMotion)=>void;
}) {
  return <>
    <Choice label="Type" value={motion.type} options={heroMotionTypes} onChange={type=>onChange({...motion,type})}/>
    <Choice label="Direction" value={motion.direction ?? 'up'} options={heroMotionDirections} onChange={direction=>onChange({...motion,direction})}/>
    <Choice label="Easing" value={motion.easing} options={heroEasings} onChange={easing=>onChange({...motion,easing})}/>
    <Choice label="Reveal unit" value={motion.reveal} options={heroRevealUnits} onChange={reveal=>onChange({...motion,reveal})}/>
    {motionFields.map(([key,label,min,max,unit,factor])=><Measurement key={key} label={label} unit={unit}
      min={min} max={max} value={motion[key]*factor}
      onChange={value=>onChange({...motion,[key]:value/factor})}
      onReset={()=>onChange({...motion,[key]:defaults[key]})}/>)}
  </>;
}

export function HeroStackControls({
  style,
  settings: rawSettings,
  animationOnly = false,
  caption,
  resolvedHeroIndex,
  customFonts = [],
  onChange,
  onChangeHeroWord,
  onChangeSplit,
  onChangeWord,
  onReset,
  onSavePreset,
}: {
  style: Style;
  settings?: HeroStackSettings | null;
  animationOnly?: boolean;
  caption?: Caption;
  resolvedHeroIndex?: number | null;
  customFonts?: readonly CustomFontMeta[];
  onChange: (patch: Partial<Style>) => void;
  onChangeHeroWord?: (captionId: string, heroWord: number | null | undefined) => void;
  onChangeSplit?: (captionId: string, split: number | undefined) => void;
  onChangeWord?: (captionId: string, index: number, style: CaptionWord['style']) => void;
  onReset?: () => void;
  onSavePreset?: () => void;
}) {
  const settings = resolveHeroStackSettings(rawSettings);
  const type = settings.heroType;
  const typeDefaults = defaultHeroTypeSettings.heroType;
  const presetName = heroStackPresetName(settings);
  const preset = templates[presetName];
  const defaults: HeroStackSettings = preset.heroStack ?? defaultHeroStackSettings;
  const design = settings.design ?? defaultHeroDesign;
  const designDefaults = defaults.design ?? defaultHeroDesign;
  const tiers = design.tiers;
  const heroLine = tiers?.heroLine === 'bottom' ? 'Bottom' : 'Top';
  const smallLine = heroLine === 'Top' ? 'Bottom' : 'Top';
  const shimmer = design.shimmer;
  const fire = design.fire;
  const wave = design.wave;
  const [wordIndex,setWordIndex] = useState(0);
  const patchHeroStack = (patch: Partial<HeroStackSettings>) => {
    const next = { ...settings, ...patch };
    onChange({
      heroStack: next,
      font: next.smallFont,
      fontWeight: resolveHeroStackWeight(next.smallFont, next.smallWeight, Boolean(next.design)),
      color: next.smallColor,
    });
  };

  const patchDesign = (patch: Partial<HeroDesign>) => patchHeroStack({design:{...design,...patch}});
  const resetAll = () => {
    if (onReset) {
      onReset();
      return;
    }
    onChange({
      ...preset,
      heroStack: { ...defaults },
    });
  };

  const words = caption ? (caption.words ?? estimateWordTimings(caption)) : [];
  const selectedWord = words[Math.min(wordIndex, Math.max(0, words.length-1))];
  const override = selectedWord?.style;
  const patchWord = (patch: CaptionWord['style']) => {
    if (!caption) return;
    if (!settings.design && patch) patchDesign({});
    if (patch && !design.motion && (patch.motionIn || patch.motionOut)) patchDesign({motion:defaultHeroMotion});
    onChangeWord?.(caption.id, Math.min(wordIndex, words.length-1), patch ? {...override,...patch} : undefined);
  };
  const manualState = caption?.heroWord === undefined
    ? 'auto'
    : caption.heroWord === null
      ? 'none'
      : 'manual';

  return (
    <div className="text-inspector hero-stack-controls" aria-label={`${presetName} ${animationOnly?'animation':'settings'}`}>
      {!animationOnly && <>
      <Section tab="fonts" title={tiers ? heroLine+" typography" : "Hero typography"}>
        <label className="text-control">
          Hero font
          <EditorSelect
            value={settings.heroFont}
            style={{ fontFamily: settings.heroFont }}
            onChange={event => {
              const heroFont = event.target.value;
              patchHeroStack({ heroFont, heroWeight: resolveHeroStackWeight(heroFont, settings.heroWeight, Boolean(settings.design)) });
            }}
          >
            {fontOptions(customFonts)}
          </EditorSelect>
        </label>
        <label className="text-control">
          Hero weight
          <EditorSelect
            value={resolveHeroStackWeight(settings.heroFont, settings.heroWeight)}
            onChange={event => patchHeroStack({ heroWeight: Number(event.target.value) as HeroStackWeight })}
          >
            {heroStackAvailableWeights(settings.heroFont, Boolean(settings.design)).map(weight => (
              <option key={weight} value={weight}>{fontFaces[weight]} · {weight}</option>
            ))}
          </EditorSelect>
        </label>
        <Measurement
          label="Hero size"
          unit={design.sizeBasis==='width'?'% width':'% short edge'}
          value={settings.heroSize}
          min={4}
          max={30}
          onChange={heroSize => patchHeroStack({ heroSize })}
          onReset={() => patchHeroStack({ heroSize: defaults.heroSize })}
        />
        <label className="text-control">
          Hero case
          <EditorSelect
            value={settings.heroCase}
            onChange={event => patchHeroStack({ heroCase: event.target.value as HeroStackCase })}
          >
            <option value="uppercase">UPPERCASE</option>
            <option value="original">Original</option>
            <option value="title">Title Case</option>
            <option value="lowercase">lowercase</option>
          </EditorSelect>
        </label>
      </Section>
      <Section tab="fonts" title={tiers ? smallLine+" typography" : "Small text typography"}>
        <label className="text-control">
          Small font
          <EditorSelect
            value={settings.smallFont}
            style={{ fontFamily: settings.smallFont }}
            onChange={event => {
              const smallFont = event.target.value;
              patchHeroStack({ smallFont, smallWeight: resolveHeroStackWeight(smallFont, settings.smallWeight, Boolean(settings.design)) });
            }}
          >
            {fontOptions(customFonts)}
          </EditorSelect>
        </label>
        <label className="text-control">
          Small weight
          <EditorSelect
            value={resolveHeroStackWeight(settings.smallFont, settings.smallWeight)}
            onChange={event => patchHeroStack({ smallWeight: Number(event.target.value) as HeroStackWeight })}
          >
            {heroStackAvailableWeights(settings.smallFont, Boolean(settings.design)).map(weight => (
              <option key={weight} value={weight}>{fontFaces[weight]} · {weight}</option>
            ))}
          </EditorSelect>
        </label>
        <Measurement
          label="Small size"
          unit={design.sizeBasis==='width'?'% width':'% short edge'}
          value={settings.smallSize}
          min={2}
          max={12}
          onChange={smallSize => patchHeroStack({ smallSize })}
          onReset={() => patchHeroStack({ smallSize: defaults.smallSize })}
        />
        <label className="text-control">
          Small case
          <EditorSelect
            value={settings.smallCase}
            onChange={event => patchHeroStack({ smallCase: event.target.value as HeroStackCase })}
          >
            <option value="original">Original</option>
            <option value="uppercase">UPPERCASE</option>
            <option value="title">Title Case</option>
            <option value="lowercase">lowercase</option>
          </EditorSelect>
        </label>
      </Section>
      {tiers ? <Section tab="layout" title="Tier split" onReset={()=>{
        if (caption) onChangeSplit?.(caption.id,undefined);
        patchDesign({tiers:designDefaults.tiers});
      }}>
        <Measurement label="Maximum top words" unit="words" min={1} max={12} value={tiers.topWords}
          onChange={value=>patchDesign({tiers:{...tiers,topWords:Math.round(value)}})}
          onReset={()=>patchDesign({tiers:designDefaults.tiers})}/>
        {tiers.bottomWords != null && <Measurement label="Maximum bottom words" unit="words" min={1} max={12} value={tiers.bottomWords}
          onChange={value=>patchDesign({tiers:{...tiers,bottomWords:Math.round(value)}})}
          onReset={()=>patchDesign({tiers:designDefaults.tiers})}/>}
        <Choice label="Split by" value={tiers.splitMode} options={['auto','width','count']}
          onChange={splitMode=>patchDesign({tiers:{...tiers,splitMode}})}/>
        {caption && onChangeSplit && <label className="text-control">Split after word
          <EditorSelect value={String(caption.heroSplit == null ? '' : Math.min(caption.heroSplit,tiers.topWords))}
            onChange={event=>onChangeSplit(caption.id,event.target.value===''?undefined:Number(event.target.value))}>
            <option value="">Auto</option>
            {tiers.heroLine==='bottom' && <option value="0">Bottom line only</option>}
            {words.slice(0,tiers.topWords).map((word,index)=><option key={index} value={String(index+1)}>{index+1}. {word.text}</option>)}
          </EditorSelect>
        </label>}
      </Section> : <Section tab="words"
        title="Hero word"
        onReset={() => {
          patchHeroStack({ heroMode: defaults.heroMode });
          if (caption && onChangeHeroWord) onChangeHeroWord(caption.id, undefined);
        }}
      >
        <div className="text-control">
          <span>Default mode</span>
          <div className="text-segment" role="group" aria-label="Default hero word selection">
            {([['auto', 'Auto'], ['manual', 'Manual'], ['none', 'None']] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={settings.heroMode === mode}
                onClick={() => patchHeroStack({ heroMode: mode as HeroStackMode })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {caption && words.length > 0 && onChangeHeroWord && (
          <div className="hero-word-picker" aria-label="Hero word for current caption">
            <div className="hero-word-picker-head">
              <span>Current cue hero</span>
              <span className="hero-word-mode-badge">
                {manualState === 'manual' ? 'Manual' : manualState === 'none' ? 'Manual: None' : resolvedHeroIndex != null ? 'Auto' : 'Auto: None'}
              </span>
            </div>
            <div className="hero-word-chips" role="group" aria-label="Pick hero word">
              <button
                type="button"
                aria-pressed={caption.heroWord === undefined}
                onClick={() => onChangeHeroWord(caption.id, undefined)}
              >
                Auto
              </button>
              <button
                type="button"
                aria-pressed={caption.heroWord === null}
                onClick={() => onChangeHeroWord(caption.id, null)}
              >
                None
              </button>
              {words.map((word, index) => {
                const isActiveHero = resolvedHeroIndex === index;
                const isManual = caption.heroWord === index;
                return (
                  <button
                    key={`${word.text}-${index}`}
                    type="button"
                    className={isActiveHero ? 'is-hero-chip' : undefined}
                    aria-pressed={isActiveHero}
                    title={isManual ? 'Manual hero word · click to clear' : 'Set as hero word'}
                    onClick={() => onChangeHeroWord(caption.id, isManual ? null : index)}
                  >
                    {isActiveHero && <Sparkles size={11} aria-hidden="true" />} {word.text}
                  </button>
                );
              })}
            </div>
            <p className="hint">Click any word on the video or above to pick a manual hero word. Manual choice always wins.</p>
          </div>
        )}
      </Section>}

      <Section tab={['colors','effects']}
        title={tiers ? heroLine+" text" : "Hero text"}
        onReset={() => patchHeroStack({
          heroFont: defaults.heroFont,
          heroWeight: defaults.heroWeight,
          heroSize: defaults.heroSize,
          heroCase: defaults.heroCase,
          heroFill: defaults.heroFill,
          heroColor: defaults.heroColor,
          heroGradientMid: defaults.heroGradientMid,
          heroGradientEnd: defaults.heroGradientEnd,
          heroOutline: defaults.heroOutline,
          heroOutlineColor: defaults.heroOutlineColor,
          heroShadow: defaults.heroShadow,
          heroShadowColor: defaults.heroShadowColor,
          heroShadowOpacity: defaults.heroShadowOpacity,
          heroShadowBlur: defaults.heroShadowBlur,
        })}
      >
        <TextGroup tab="colors">
        <label className="text-control">
          Hero fill
          <EditorSelect
            value={settings.heroFill}
            onChange={event => patchHeroStack({ heroFill: event.target.value as HeroStackFill })}
          >
            <option value="gradient">Gradient (L → R)</option>
            <option value="solid">Solid colour</option>
          </EditorSelect>
        </label>
        <ColorRow
          label={settings.heroFill === 'gradient' ? 'Gradient start' : 'Hero colour'}
          value={settings.heroColor}
          defaultValue={defaults.heroColor}
          onChange={heroColor => patchHeroStack({ heroColor })}
        />
        {settings.heroFill === 'gradient' && (
          <>
            <ColorRow
              label="Gradient mid"
              value={settings.heroGradientMid}
              defaultValue={defaults.heroGradientMid}
              onChange={heroGradientMid => patchHeroStack({ heroGradientMid })}
            />
            <ColorRow
              label="Gradient end"
              value={settings.heroGradientEnd}
              defaultValue={defaults.heroGradientEnd}
              onChange={heroGradientEnd => patchHeroStack({ heroGradientEnd })}
            />
            <Measurement
              label="Gradient angle"
              unit="deg"
              value={design.hero.gradientAngle ?? 90}
              min={0}
              max={360}
              onChange={gradientAngle => patchDesign({ hero: { ...design.hero, gradientAngle } })}
              onReset={() => patchDesign({ hero: { ...design.hero, gradientAngle: designDefaults.hero.gradientAngle ?? 90 } })}
            />
            <Choice
              label="Gradient span"
              value={design.hero.gradientScope ?? 'word'}
              options={['word', 'line']}
              onChange={gradientScope => patchDesign({ hero: { ...design.hero, gradientScope } })}
            />
          </>
        )}
        </TextGroup>
        <TextGroup tab="effects">
        <Measurement
          label="Hero outline"
          unit="px"
          value={settings.heroOutline}
          min={0}
          max={8}
          onChange={heroOutline => patchHeroStack({ heroOutline })}
          onReset={() => patchHeroStack({ heroOutline: defaults.heroOutline })}
        />
        {settings.heroOutline > 0 && (
          <ColorRow
            label="Outline colour"
            value={settings.heroOutlineColor}
            defaultValue={defaults.heroOutlineColor}
            onChange={heroOutlineColor => patchHeroStack({ heroOutlineColor })}
          />
        )}
        <Measurement
          label="Hero shadow"
          unit="px"
          value={settings.heroShadow}
          min={0}
          max={12}
          onChange={heroShadow => patchHeroStack({ heroShadow })}
          onReset={() => patchHeroStack({ heroShadow: defaults.heroShadow })}
        />
        {settings.heroShadow > 0 && (
          <>
            <ColorRow
              label="Shadow colour"
              value={settings.heroShadowColor}
              defaultValue={defaults.heroShadowColor}
              onChange={heroShadowColor => patchHeroStack({ heroShadowColor })}
            />
            <Measurement
              label="Shadow opacity"
              unit="%"
              value={settings.heroShadowOpacity * 100}
              min={0}
              max={100}
              onChange={v => patchHeroStack({ heroShadowOpacity: v / 100 })}
              onReset={() => patchHeroStack({ heroShadowOpacity: defaults.heroShadowOpacity })}
            />
            <Measurement
              label="Shadow blur"
              unit="px"
              value={settings.heroShadowBlur}
              min={0}
              max={24}
              onChange={heroShadowBlur => patchHeroStack({ heroShadowBlur })}
              onReset={() => patchHeroStack({ heroShadowBlur: defaults.heroShadowBlur })}
            />
          </>
        )}
        </TextGroup>
      </Section>

      <Section tab="effects"
        title={tiers ? heroLine+" glow" : "Hero glow"}
        onReset={() => patchHeroStack({
          glowEnabled: defaults.glowEnabled,
          glowColor: defaults.glowColor,
          glowSize: defaults.glowSize,
          glowStrength: defaults.glowStrength,
        })}
      >
        <label className="text-control">
          Glow
          <input
            type="checkbox"
            role="switch"
            aria-label="Hero glow"
            checked={settings.glowEnabled}
            onChange={event => patchHeroStack({ glowEnabled: event.currentTarget.checked })}
          />
        </label>
        {settings.glowEnabled && (
          <>
            <ColorRow
              label="Glow colour"
              value={settings.glowColor}
              defaultValue={defaults.glowColor}
              onChange={glowColor => patchHeroStack({ glowColor })}
            />
            <Measurement
              label="Glow size"
              unit="px"
              value={settings.glowSize}
              min={0}
              max={60}
              onChange={glowSize => patchHeroStack({ glowSize })}
              onReset={() => patchHeroStack({ glowSize: defaults.glowSize })}
            />
            <Measurement
              label="Glow strength"
              unit="%"
              value={settings.glowStrength * 100}
              min={0}
              max={150}
              onChange={v => patchHeroStack({ glowStrength: v / 100 })}
              onReset={() => patchHeroStack({ glowStrength: defaults.glowStrength })}
            />
            <Measurement
              label="Glow layers"
              value={design.hero.glowLayers ?? 2}
              min={1}
              max={3}
              onChange={v => patchDesign({ hero: { ...design.hero, glowLayers: Math.round(v) } })}
              onReset={() => patchDesign({ hero: { ...design.hero, glowLayers: designDefaults.hero.glowLayers ?? 2 } })}
            />
          </>
        )}
      </Section>

      <Section tab={['colors','effects']}
        title={tiers ? smallLine+" text" : "Small text"}
        onReset={() => patchHeroStack({
          smallFont: defaults.smallFont,
          smallWeight: defaults.smallWeight,
          smallSize: defaults.smallSize,
          smallCase: defaults.smallCase,
          smallFill: defaults.smallFill,
          smallColor: defaults.smallColor,
          smallGradientMid: defaults.smallGradientMid,
          smallGradientEnd: defaults.smallGradientEnd,
          smallOutline: defaults.smallOutline,
          smallOutlineColor: defaults.smallOutlineColor,
          smallShadow: defaults.smallShadow,
          smallShadowColor: defaults.smallShadowColor,
          smallShadowOpacity: defaults.smallShadowOpacity,
          smallShadowBlur: defaults.smallShadowBlur,
        })}
      >
        <TextGroup tab="colors">
        <label className="text-control">
          Small fill
          <EditorSelect
            value={settings.smallFill}
            onChange={event => patchHeroStack({ smallFill: event.target.value as HeroStackFill })}
          >
            <option value="solid">Solid colour</option>
            <option value="gradient">Gradient (L → R)</option>
          </EditorSelect>
        </label>
        <ColorRow
          label={settings.smallFill === 'gradient' ? 'Small grad start' : 'Small colour'}
          value={settings.smallColor}
          defaultValue={defaults.smallColor}
          onChange={smallColor => patchHeroStack({ smallColor })}
        />
        {settings.smallFill === 'gradient' && (
          <>
            <ColorRow
              label="Small grad mid"
              value={settings.smallGradientMid}
              defaultValue={defaults.smallGradientMid}
              onChange={smallGradientMid => patchHeroStack({ smallGradientMid })}
            />
            <ColorRow
              label="Small grad end"
              value={settings.smallGradientEnd}
              defaultValue={defaults.smallGradientEnd}
              onChange={smallGradientEnd => patchHeroStack({ smallGradientEnd })}
            />
            <Measurement
              label="Small grad angle"
              unit="deg"
              value={design.small.gradientAngle ?? 90}
              min={0}
              max={360}
              onChange={gradientAngle => patchDesign({ small: { ...design.small, gradientAngle } })}
              onReset={() => patchDesign({ small: { ...design.small, gradientAngle: designDefaults.small.gradientAngle ?? 90 } })}
            />
            <Choice
              label="Small grad span"
              value={design.small.gradientScope ?? 'word'}
              options={['word', 'line']}
              onChange={gradientScope => patchDesign({ small: { ...design.small, gradientScope } })}
            />
          </>
        )}
        </TextGroup>
        <TextGroup tab="effects">
        <Measurement
          label="Small outline"
          unit="px"
          value={settings.smallOutline}
          min={0}
          max={8}
          onChange={smallOutline => patchHeroStack({ smallOutline })}
          onReset={() => patchHeroStack({ smallOutline: defaults.smallOutline })}
        />
        {settings.smallOutline > 0 && (
          <ColorRow
            label="Small outline colour"
            value={settings.smallOutlineColor}
            defaultValue={defaults.smallOutlineColor}
            onChange={smallOutlineColor => patchHeroStack({ smallOutlineColor })}
          />
        )}
        <Measurement
          label="Small shadow"
          unit="px"
          value={settings.smallShadow}
          min={0}
          max={12}
          onChange={smallShadow => patchHeroStack({ smallShadow })}
          onReset={() => patchHeroStack({ smallShadow: defaults.smallShadow })}
        />
        {settings.smallShadow > 0 && (
          <>
            <ColorRow
              label="Small shadow colour"
              value={settings.smallShadowColor}
              defaultValue={defaults.smallShadowColor}
              onChange={smallShadowColor => patchHeroStack({ smallShadowColor })}
            />
            <Measurement
              label="Small shadow opacity"
              unit="%"
              value={settings.smallShadowOpacity * 100}
              min={0}
              max={100}
              onChange={v => patchHeroStack({ smallShadowOpacity: v / 100 })}
              onReset={() => patchHeroStack({ smallShadowOpacity: defaults.smallShadowOpacity })}
            />
            <Measurement
              label="Small shadow blur"
              unit="px"
              value={settings.smallShadowBlur}
              min={0}
              max={24}
              onChange={smallShadowBlur => patchHeroStack({ smallShadowBlur })}
              onReset={() => patchHeroStack({ smallShadowBlur: defaults.smallShadowBlur })}
            />
          </>
        )}
        </TextGroup>
      </Section>

      <Section tab="layout"
        title="Layout and position"
        onReset={() => {
          onChange({
            x: preset.x,
            y: preset.y,
            heroStack: {
              ...settings,
              lineGap: defaults.lineGap,
              heroMaxWidth: defaults.heroMaxWidth,
              upperAlign: defaults.upperAlign,
              lowerAlign: defaults.lowerAlign,
              ...(settings.design ? { design: { ...design, lineStagger: designDefaults.lineStagger } } : {}),
            },
          });
        }}
      >
        <Measurement
          label="Position X"
          unit="%"
          value={style.x * 100}
          min={5}
          max={95}
          onChange={value => onChange({ x: value / 100 })}
          onReset={() => onChange({ x: preset.x })}
        />
        <Measurement
          label="Position Y"
          unit="%"
          value={style.y * 100}
          min={5}
          max={95}
          onChange={value => onChange({ y: value / 100 })}
          onReset={() => onChange({ y: preset.y })}
        />
        <Measurement
          label="Line gap"
          unit="em"
          value={settings.lineGap}
          min={-0.6}
          max={1.5}
          onChange={lineGap => patchHeroStack({ lineGap })}
          onReset={() => patchHeroStack({ lineGap: defaults.lineGap })}
        />
        <Measurement
          label="Line stagger"
          unit="%"
          value={design.lineStagger ?? 0}
          min={-15}
          max={15}
          onChange={lineStagger => patchDesign({ lineStagger })}
          onReset={() => patchDesign({ lineStagger: designDefaults.lineStagger ?? 0 })}
        />
        <Measurement
          label="Hero width limit"
          unit="%"
          value={settings.heroMaxWidth}
          min={35}
          max={95}
          onChange={heroMaxWidth => patchHeroStack({ heroMaxWidth })}
          onReset={() => patchHeroStack({ heroMaxWidth: defaults.heroMaxWidth })}
        />
        <div className="text-control">
          <span>Upper line align</span>
          <div className="text-segment" role="group" aria-label="Upper line alignment">
            {([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const).map(([value, Icon]) => (
              <button
                key={value}
                type="button"
                aria-label={`Align upper line ${value}`}
                title={`Align upper line ${value}`}
                aria-pressed={settings.upperAlign === value}
                onClick={() => patchHeroStack({ upperAlign: value as HeroStackAlignment })}
              >
                <Icon size={15} />
              </button>
            ))}
          </div>
        </div>
        <div className="text-control">
          <span>Lower line align</span>
          <div className="text-segment" role="group" aria-label="Lower line alignment">
            {type && <button type="button" aria-pressed={settings.lowerAlign === 'auto'}
              onClick={() => patchHeroStack({ lowerAlign: 'auto' })}>Auto</button>}
            {([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const).map(([value, Icon]) => (
              <button
                key={value}
                type="button"
                aria-label={`Align lower line ${value}`}
                title={`Align lower line ${value}`}
                aria-pressed={settings.lowerAlign === value}
                onClick={() => patchHeroStack({ lowerAlign: value as HeroStackAlignment })}
              >
                <Icon size={15} />
              </button>
            ))}
          </div>
        </div>
      </Section>

      </>}
      {type && !design.motion ? (
        <Section tab="motion" title="Reveal" onReset={() => patchHeroStack({
          heroType: typeDefaults, animationDuration: defaults.animationDuration,
        })}>
          <label className="text-control">
            Reveal mode
            <EditorSelect value={type.reveal} onChange={event => patchHeroStack({
              heroType: { ...type, reveal: event.target.value as typeof type.reveal },
            })}>
              <option value="letter">Letter</option>
              <option value="word">Word</option>
              <option value="none">None</option>
            </EditorSelect>
          </label>
          <label className="text-control">
            Hero words
            <EditorSelect value={String(type.words)} onChange={event => patchHeroStack({
              heroType: { ...type, words: event.target.value === '2' ? 2 : 1 },
            })}>
              <option value="1">One</option>
              <option value="2">Two consecutive words</option>
            </EditorSelect>
          </label>
          <Measurement label="Letter gap" unit="ms" min={0} max={300} value={type.gap}
            onChange={gap => patchHeroStack({ heroType: { ...type, gap } })}
            onReset={() => patchHeroStack({ heroType: { ...type, gap: typeDefaults.gap } })} />
          <Measurement label="Blur amount" unit="px" min={0} max={20} value={type.blur}
            onChange={blur => patchHeroStack({ heroType: { ...type, blur } })}
            onReset={() => patchHeroStack({ heroType: { ...type, blur: typeDefaults.blur } })} />
          <Measurement label="Duration" unit="ms" min={0} max={600} value={settings.animationDuration}
            onChange={animationDuration => patchHeroStack({ animationDuration })}
            onReset={() => patchHeroStack({ animationDuration: defaults.animationDuration })} />
          <label className="text-control">
            Gloss
            <input type="checkbox" role="switch" checked={type.gloss}
              onChange={event => patchHeroStack({ heroType: { ...type, gloss: event.currentTarget.checked } })} />
          </label>
          <ColorRow label="Gloss colour" value={type.glossColor} defaultValue={typeDefaults.glossColor}
            onChange={glossColor => patchHeroStack({ heroType: { ...type, glossColor } })} />
        </Section>
      ) : !design.motion && (
        <Section tab="motion"
          title="Animation"
          onReset={() => patchHeroStack({
            animation: defaults.animation,
            animationDuration: defaults.animationDuration,
            animationStrength: defaults.animationStrength,
            exitStyle: defaults.exitStyle,
          })}
        >
          <div className="text-control">
            <span>Type</span>
            <div className="text-segment" role="group" aria-label="Hero Stack animation type">
              {([['rise', 'Rise'], ['fade', 'Fade'], ['pop', 'Pop'], ['none', 'None']] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={settings.animation === value}
                  onClick={() => patchHeroStack({ animation: value as HeroStackAnimation })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <Measurement
            label="Duration"
            unit="ms"
            value={settings.animationDuration}
            min={0}
            max={600}
            onChange={animationDuration => patchHeroStack({ animationDuration: Math.round(animationDuration) })}
            onReset={() => patchHeroStack({ animationDuration: defaults.animationDuration })}
          />
          <Measurement
            label="Strength"
            unit="%"
            value={settings.animationStrength * 100}
            min={0}
            max={200}
            onChange={value => patchHeroStack({ animationStrength: value / 100 })}
            onReset={() => patchHeroStack({ animationStrength: defaults.animationStrength })}
          />
          <label className="text-control">
            Cue exit
            <EditorSelect
              value={settings.exitStyle}
              onChange={event => patchHeroStack({ exitStyle: event.target.value as HeroStackExitStyle })}
            >
              <option value="cut">Hard cut</option>
              <option value="fade">Fade out</option>
              <option value="drop">Drop out</option>
            </EditorSelect>
          </label>
        </Section>
      )}

      {!animationOnly && <>
      <Section tab="layout" title="Composition" onReset={()=>patchDesign({
        layout:designDefaults.layout,sizeBasis:designDefaults.sizeBasis,alignment:designDefaults.alignment,
        wordGap:designDefaults.wordGap,rotation:designDefaults.rotation,colorRule:designDefaults.colorRule,accent:designDefaults.accent,
      })}>
        {!tiers && <Choice label="Layout" value={design.layout} options={heroLayouts} onChange={layout=>patchDesign({layout})}/>}
        <Choice label="Size relative to" value={design.sizeBasis} options={['width','short-edge']}
          onChange={sizeBasis=>patchDesign({sizeBasis})}/>
        <Choice label="Alignment" value={design.alignment} options={['left','center','right']}
          onChange={alignment=>patchDesign({alignment})}/>
        <Measurement label="Word gap" unit="%" min={0} max={100} value={design.wordGap*100}
          onChange={value=>patchDesign({wordGap:value/100})} onReset={()=>patchDesign({wordGap:designDefaults.wordGap})}/>
        <Measurement label="Rotation" unit="deg" min={-45} max={45} value={design.rotation}
          onChange={rotation=>patchDesign({rotation})} onReset={()=>patchDesign({rotation:designDefaults.rotation})}/>
        <Choice label="Hero colour rule" value={design.colorRule} options={heroColorRules}
          onChange={colorRule=>patchDesign({colorRule})}/>
        <ColorRow label="Accent colour" value={design.accent} defaultValue={designDefaults.accent}
          onChange={accent=>patchDesign({accent})}/>
      </Section>

      {(['hero','small'] as const).map(tier=>{
        const look=design[tier];
        const fallback=designDefaults[tier];
        const change=(patch:Partial<HeroDesign[typeof tier]>)=>patchDesign({[tier]:{...look,...patch}});
        return <Section tab="effects" key={tier} title={tier==='hero' ? tiers ? heroLine+' effects' : 'Hero effects' : tiers ? smallLine+' effects' : 'Small text effects'}
          onReset={()=>patchDesign({[tier]:fallback})}>
          <label className="text-control">Italic<input type="checkbox" checked={look.italic}
            onChange={event=>change({italic:event.currentTarget.checked})}/></label>
          {([
            ['tracking','Letter spacing',-15,30,'%',100],
            ['wordGap','Word spacing',0,100,'%',100],
            ['skew','Skew',-35,35,'deg',1],
            ['opacity','Opacity',0,100,'%',100],
            ['boxOpacity','Box opacity',0,100,'%',100],
            ['boxPadding','Box padding',0,80,'%',100],
          ] as const).map(([key,label,min,max,unit,factor])=><Measurement key={key} label={label} unit={unit} min={min} max={max}
            value={(look[key]??design.wordGap)*factor} onChange={value=>change({[key]:value/factor})}
            onReset={()=>change({[key]:fallback[key]})}/>)}
          <ColorRow label="Box colour" value={look.boxColor} defaultValue={fallback.boxColor} onChange={boxColor=>change({boxColor})}/>
          {tier==='small' && <>
            <ColorRow label="Glow colour" value={design.small.glowColor} defaultValue={designDefaults.small.glowColor}
              onChange={glowColor=>patchDesign({small:{...design.small,glowColor}})}/>
            {(['glowSize','glowStrength'] as const).map(key=>{
              const factor=key==='glowSize'?1:100;
              return <Measurement key={key} label={key==='glowSize'?'Glow blur':'Glow strength'}
                unit={factor===1?'px':'%'} min={0} max={factor===1?60:150} value={design.small[key]*factor}
                onChange={value=>patchDesign({small:{...design.small,[key]:value/factor}})}
                onReset={()=>patchDesign({small:{...design.small,[key]:designDefaults.small[key]}})}/>;
            })}
            <Measurement label="Glow layers" min={1} max={3} value={design.small.glowLayers ?? 1}
              onChange={v=>patchDesign({small:{...design.small,glowLayers:Math.round(v)}})}
              onReset={()=>patchDesign({small:{...design.small,glowLayers:designDefaults.small.glowLayers ?? 1}})}/>
          </>}
        </Section>;
      })}

      {(()=>{
        const flicker: HeroFlicker = design.flicker ?? designDefaults.flicker ?? defaultHeroFlicker;
        const flickerDefaults: HeroFlicker = designDefaults.flicker ?? defaultHeroFlicker;
        const changeFlicker = (patch: Partial<HeroFlicker>) => patchDesign({ flicker: { ...flicker, ...patch } });
        return <Section tab="motion" title="Neon flicker" onReset={() => patchDesign({ flicker: flickerDefaults })}>
          <label className="text-control">
            Flicker
            <input type="checkbox" role="switch" aria-label="Neon flicker" checked={flicker.enabled}
              onChange={event => changeFlicker({ enabled: event.currentTarget.checked })} />
          </label>
          {flicker.enabled && <>
            <Measurement label="Flicker strength" unit="%" min={0} max={80} value={flicker.strength * 100}
              onChange={v => changeFlicker({ strength: v / 100 })}
              onReset={() => changeFlicker({ strength: flickerDefaults.strength })} />
            <Measurement label="Flicker speed" unit="Hz" min={1} max={30} value={flicker.speed}
              onChange={speed => changeFlicker({ speed })}
              onReset={() => changeFlicker({ speed: flickerDefaults.speed })} />
          </>}
        </Section>;
      })()}

      {(()=>{
        const halo: HeroHalo = design.halo ?? designDefaults.halo ?? defaultHeroHalo;
        const haloDefaults: HeroHalo = designDefaults.halo ?? defaultHeroHalo;
        const changeHalo = (patch: Partial<HeroHalo>) => patchDesign({ halo: { ...halo, ...patch } });
        return <Section tab="effects" title="Halo" onReset={() => patchDesign({ halo: haloDefaults })}>
          <label className="text-control">
            Ambient halo
            <input type="checkbox" role="switch" aria-label="Ambient halo" checked={halo.enabled}
              onChange={event => changeHalo({ enabled: event.currentTarget.checked })} />
          </label>
          {halo.enabled && <>
            <ColorRow label="Small halo colour" value={halo.smallColor} defaultValue={haloDefaults.smallColor}
              onChange={smallColor => changeHalo({ smallColor })} />
            <ColorRow label="Hero halo colour" value={halo.heroColor} defaultValue={haloDefaults.heroColor}
              onChange={heroColor => changeHalo({ heroColor })} />
            <Measurement label="Halo size" unit="×" min={0.4} max={3.5} value={halo.size}
              onChange={size => changeHalo({ size })}
              onReset={() => changeHalo({ size: haloDefaults.size })} />
            <Measurement label="Halo softness" unit="%" min={10} max={100} value={halo.softness * 100}
              onChange={v => changeHalo({ softness: v / 100 })}
              onReset={() => changeHalo({ softness: haloDefaults.softness })} />
            <Measurement label="Halo opacity" unit="%" min={0} max={85} value={halo.opacity * 100}
              onChange={v => changeHalo({ opacity: v / 100 })}
              onReset={() => changeHalo({ opacity: haloDefaults.opacity })} />
          </>}
        </Section>;
      })()}

      </>}
      <Section tab="colors" title="Gradient palettes" onReset={()=>patchDesign({gradientFlow:undefined})}>
        {design.gradientFlow && <div className="caption-gradient-preview" aria-hidden="true"
          style={{background:`linear-gradient(90deg,${design.gradientFlow.colors.join(',')})`}}/>}
        <div className="caption-palette-grid" role="group" aria-label="Gradient palettes">
          {([
            ['Amber','#ffdb79','#e58052','#ba4276'],
            ['Lagoon','#a3ffe2','#28becf','#4a78f5'],
            ['Orchid','#ffb0df','#c76be9','#7655ee'],
            ['Citrus','#fff0a4','#bbec69','#3eb386'],
            ['Glacier','#ebf9ff','#85cfff','#8171d2'],
            ['Ember','#ffcd98','#ee695e','#a83d59'],
          ] as const).map(([name,start,middle,end])=><button type="button" key={name}
            aria-pressed={design.gradientFlow?.colors.join() === [start,middle,end].join()}
            onClick={()=>patchDesign({gradientFlow:{colors:[start,middle,end],speed:design.gradientFlow?.speed??0.7}})}>
            <span style={{background:`linear-gradient(90deg,${start},${middle},${end})`}} aria-hidden="true"/>{name}</button>)}
        </div>
        {design.gradientFlow && <label className="text-control">Gradient speed
          <EditorSelect value={String(design.gradientFlow.speed)} onChange={event=>
            patchDesign({gradientFlow:{...design.gradientFlow!,speed:Number(event.target.value)}})}>
            <option value="0">Still</option><option value="0.35">Slow</option>
            <option value="0.7">Normal</option><option value="1.4">Fast</option>
          </EditorSelect>
        </label>}
        {design.gradientFlow && <button type="button" onClick={()=>patchDesign({gradientFlow:undefined})}>Remove gradient flow</button>}
      </Section>

      {shimmer && <Section tab="effects" title="Shimmer" onReset={()=>patchDesign({shimmer:designDefaults.shimmer})}>
        <label className="text-control">Shimmer <input type="checkbox" checked={shimmer.enabled}
          onChange={event=>patchDesign({shimmer:{...shimmer,enabled:event.target.checked}})}/></label>
        <ColorRow label="Band colour" value={shimmer.color} defaultValue={designDefaults.shimmer?.color??shimmer.color}
          onChange={color=>patchDesign({shimmer:{...shimmer,color}})}/>
        {([
          ['angle','Band angle',-180,180,'deg',1], ['width','Band width',3,80,'%',100],
          ['speed','Speed',-300,300,'%/s',100], ['strength','Strength',0,100,'%',100],
        ] as const).map(([key,label,min,max,unit,factor])=><Measurement key={key} label={label} min={min} max={max} unit={unit}
          value={shimmer[key]*factor} onChange={value=>patchDesign({shimmer:{...shimmer,[key]:value/factor}})}
          onReset={()=>patchDesign({shimmer:{...shimmer,[key]:designDefaults.shimmer?.[key]??shimmer[key]}})}/>)}
      </Section>}

      {fire && <Section tab="effects" title="Fire and burn" onReset={()=>patchDesign({fire:designDefaults.fire})}>
        <label className="text-control">Fire texture <input type="checkbox" checked={fire.enabled}
          onChange={event=>patchDesign({fire:{...fire,enabled:event.target.checked}})}/></label>
        <Choice label="Cue exit" options={['burn','fade','cut']} value={fire.exit}
          onChange={exit=>patchDesign({fire:{...fire,exit}})}/>
        {([['primary','Fire base'],['secondary','Fire patches'],['edgeColor','Burn edge']] as const).map(([key,label])=>
          <ColorRow key={key} label={label} value={fire[key]} defaultValue={designDefaults.fire?.[key]??fire[key]}
            onChange={value=>{
              if(key==='primary') patchHeroStack({
                ...(settings.heroColor===fire.primary?{heroColor:value}:{}),
                ...(settings.smallColor===fire.primary?{smallColor:value}:{}),
                design:{...design,fire:{...fire,primary:value}},
              });
              else patchDesign({fire:{...fire,[key]:value}});
            }}/>)}
        {([
          ['patchSize','Patch size',10,300,'%',100],['speed','Fire speed',0,300,'%/s',100],
          ['strength','Fire strength',0,100,'%',100],['duration','Exit duration',0,1200,'ms',1],
          ['holeSize','Hole size',10,300,'%',100],['edgeWidth','Edge width',0,100,'%',100],
          ['drift','Fragment drift',0,200,'%',100],['direction','Drift direction',-180,180,'deg',1],
        ] as const).map(([key,label,min,max,unit,factor])=><Measurement key={key} label={label} min={min} max={max} unit={unit}
          value={fire[key]*factor} onChange={value=>patchDesign({fire:{...fire,[key]:value/factor}})}
          onReset={()=>patchDesign({fire:{...fire,[key]:designDefaults.fire?.[key]??fire[key]}})}/>)}
      </Section>}

      {wave && <Section tab="motion" title="Wave and palettes" onReset={()=>patchDesign({wave:designDefaults.wave})}>
        <label className="text-control">Float <input type="checkbox" checked={wave.enabled}
          onChange={event=>patchDesign({wave:{...wave,enabled:event.target.checked}})}/></label>
        <Choice label="Float per" options={['word','letter']} value={wave.unit} onChange={unit=>patchDesign({wave:{...wave,unit}})}/>
        <Choice label="Entry direction" options={['alternate','above','below']} value={wave.direction}
          onChange={direction=>patchDesign({wave:{...wave,direction}})}/>
        {([['amplitude','Float height',0,50,'%',100],['period','Cycle duration',160,5000,'ms',1000],
          ['phase','Phase gap',0,100,'%',100]] as const).map(([key,label,min,max,unit,factor])=>
          <Measurement key={key} label={label} min={min} max={max} unit={unit} value={wave[key]*factor}
            onChange={value=>patchDesign({wave:{...wave,[key]:value/factor}})}
            onReset={()=>patchDesign({wave:{...wave,[key]:designDefaults.wave?.[key]??wave[key]}})}/>)}
        {([['topColors','Top colour list'],['bottomColors','Bottom colour list']] as const).map(([key,label])=>
          <label key={key} className="text-control">{label}
            <input type="text" key={wave[key].join(',')} defaultValue={wave[key].join(', ')} aria-label={label}
              onBlur={event=>{
                const colors=event.currentTarget.value.split(',').map(value=>value.trim());
                if(colors.length<=8 && colors.every(color=>/^#[a-f0-9]{6}$/i.test(color))) patchDesign({wave:{...wave,[key]:colors}});
                else event.currentTarget.value=wave[key].join(', ');
              }}/>
          </label>)}
      </Section>}

      {design.motion ? (['hero','small','exit'] as const).filter(key=>!fire || key!=='exit').map(key=>{
        const motion=design.motion!;
        const baseline=(designDefaults.motion??defaultHeroMotion)[key];
        const change=(value:HeroMotion)=>patchDesign({motion:{...motion,[key]:value}});
        return <Section tab="motion" key={key} title={key==='exit'?'Exit motion':tiers?(key==='hero'?`${heroLine} entrance`:`${smallLine} entrance`):key==='hero'?'Hero or top entrance':'Small or bottom entrance'}
          onReset={()=>change(baseline)}>
          <MotionControls motion={motion[key]} defaults={baseline} onChange={change}/>
        </Section>;
      }) : <Section tab="motion" title="Detailed motion" onReset={()=>patchDesign({motion:undefined})}>
        <button type="button" onClick={()=>patchDesign({motion:defaultHeroMotion})}>Customize entrance and exit</button>
      </Section>}

      {!animationOnly && <>
      {caption && selectedWord && onChangeWord && <Section tab="words" title="Word override" onReset={()=>patchWord(undefined)}>
        <label className="text-control">Word
          <EditorSelect value={String(Math.min(wordIndex,words.length-1))} onChange={event=>setWordIndex(Number(event.target.value))}>
            {words.map((word,index)=><option key={index} value={String(index)}>{index+1}. {word.text}</option>)}
          </EditorSelect>
        </label>
        <label className="text-control">Font
          <EditorSelect value={override?.font??''} onChange={event=>patchWord({font:event.target.value||undefined})}>
            <option value="">From template</option>{fontOptions(customFonts)}
          </EditorSelect>
        </label>
        <label className="text-control">Weight
          <EditorSelect value={String(override?.fontWeight??'')}
            onChange={event=>patchWord({fontWeight:(Number(event.target.value)||undefined) as HeroStackWeight|undefined})}>
            <option value="">From template</option>
            {heroStackAvailableWeights(override?.font??settings.smallFont,true).map(weight=>
              <option key={weight} value={String(weight)}>{fontFaces[weight]} · {weight}</option>)}
          </EditorSelect>
        </label>
        <Choice label="Word entrance" value={override?.motionIn??'template'} options={wordTransitions}
          onChange={motionIn=>patchWord({motionIn})}/>
        <Choice label="Word exit" value={override?.motionOut??'template'} options={wordTransitions}
          onChange={motionOut=>patchWord({motionOut})}/>
        <ColorRow label="Word box colour" value={override?.background??design.small.boxColor}
          defaultValue={design.small.boxColor} onChange={background=>patchWord({background})}/>
        <ColorRow label="Word colour" value={override?.color??settings.smallColor} defaultValue={settings.smallColor}
          onChange={color=>patchWord({color})}/>
        <Measurement label="Word scale" unit="%" min={50} max={200} value={(override?.scale??1)*100}
          onChange={value=>patchWord({scale:value/100})} onReset={()=>patchWord({scale:undefined})}/>
        <Measurement label="Word rotation" unit="deg" min={-45} max={45} value={override?.tilt??0}
          onChange={tilt=>patchWord({tilt})} onReset={()=>patchWord({tilt:undefined})}/>
      </Section>}

      <TextGroup tab="layout"><div className="hero-stack-footer-actions">
        {onSavePreset && (
          <button type="button" onClick={onSavePreset}>
            <Save size={14} /> Save as preset
          </button>
        )}
        <button type="button" className="text-reset-all" onClick={resetAll}>
          <RotateCcw size={14} /> Reset to default
        </button>
      </div></TextGroup>
      </>}
    </div>
  );
}
