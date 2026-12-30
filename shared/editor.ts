import { z } from 'zod';
import { videoClipSchema } from './video-clip.ts';
import { deepgramLanguages } from './transcription-languages.ts';
import { templateIds } from './templates/ids.ts';
import {exportFrameRates,exportQualities,exportResolutions} from './export-policy.ts';
import {advancedPresets} from './advanced-presets.ts';
import {defaultHeroStackSettings,defaultHeroTypeSettings,defaultHeroCleanSettings,defaultNeonTierSettings,defaultSerifGlowSettings,defaultRedNeonSettings,defaultGoldStackSettings,defaultPurpleShimmerSettings,defaultFireBurnSettings,defaultBounceWaveSettings,heroStackSchema} from './hero-stack.ts';

const blackFaceFonts=['Montserrat','Inter','Archivo','Playfair Display'] as const;
const multiFaceFonts=['Poppins','Barlow','Barlow Condensed','Figtree'] as const;
const displayFonts=['Bebas Neue','Archivo Black','Bangers','Instrument Serif','Anton','DM Serif Text','Space Mono'] as const;
export const fonts = ['Noto Sans Devanagari', 'DejaVu Sans', 'DejaVu Serif', 'DejaVu Sans Mono', ...blackFaceFonts, ...multiFaceFonts, ...displayFonts] as const;
export const fontFaces={400:'Regular',500:'Medium',600:'Semi Bold',700:'Bold',800:'Extra Bold',900:'Black'} as const;
const fontWeights=[400,500,600,700,800,900] as const;
export const captionAppearances = {
  phrase: 'Full phrase', reveal: 'Word reveal', colorSweep: 'Color sweep', smoothRise: 'Smooth rise', springPop: 'Spring pop', heroEmphasis: 'Editorial hero', heroStack: 'Hero stack',
  word: 'One word at a time', fade: 'Fade in', rise: 'Rise in', drop: 'Drop in', float: 'Fade and rise', wordPop:'Word pop', wordSpotlight:'Word spotlight',
  wordPill: 'Word pill', wordZoom: 'Word bounce', softReveal:'Soft word reveal', editorialRise:'Editorial word rise', liquidGlass:'Liquid Glass',
} as const;
export const captionTransitions={
  none:'None',fade:'Fade',zoom:'Zoom',bounce:'Bounce',blurRise:'Blur rise',slam:'Slam',up:'Slide up',down:'Slide down',left:'Slide left',right:'Slide right',
} as const;
const color = z.string().regex(/^#[\da-f]{6}$/i);
const fontNameSchema = z.string().min(1).max(80).regex(/^[A-Za-z0-9 _-]+$/);
export const customFontSchema = z.object({
  id: z.string().regex(/^cf-[a-z0-9-]{4,40}$/),
  family: fontNameSchema,
  ext: z.enum(['ttf','otf']),
  assScale: z.number().min(.5).max(3),
});
export type CustomFontMeta = z.infer<typeof customFontSchema>;
export const brollOverlaySchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  kind: z.enum(['image','video']),
  mode: z.enum(['pip','cutaway']),
  keyword: z.string().max(60).optional(),
  start: z.number().nonnegative(),
  end: z.number().positive(),
  x: z.number().min(.05).max(.95).optional(),
  y: z.number().min(.05).max(.95).optional(),
  scale: z.number().min(.15).max(1).optional(),
});
export type BrollOverlay = z.infer<typeof brollOverlaySchema>;
export const clipperMediaCropSchema=z.object({
  left:z.number().min(0).max(.45),
  right:z.number().min(0).max(.45),
  top:z.number().min(0).max(.45),
  bottom:z.number().min(0).max(.45),
});
export const clipperMediaItemSchema=brollOverlaySchema.omit({kind:true,mode:true}).extend({
  assetId:z.string().uuid(),
  kind:z.enum(['audio','image','video']),
  mode:z.enum(['pip','cutaway']).optional(),
  offset:z.number().nonnegative(),
  sourceDuration:z.number().positive(),
  volume:z.number().min(0).max(1).optional(),
  lane:z.number().int().min(0).max(5).optional(),
  fit:z.enum(['cover','contain']).optional(),
  rotation:z.number().min(-180).max(180).optional(),
  flipX:z.boolean().optional(),
  flipY:z.boolean().optional(),
  crop:clipperMediaCropSchema.optional(),
  radius:z.number().min(0).max(.5).optional(),
  opacity:z.number().min(0).max(1).optional(),
  fadeIn:z.number().min(0).max(10).optional(),
  fadeOut:z.number().min(0).max(10).optional(),
  muted:z.boolean().optional(),
}).refine(item=>item.end>item.start && item.offset+item.end-item.start<=item.sourceDuration+.002);
export type ClipperMediaItem=z.infer<typeof clipperMediaItemSchema>;
const glassSchema=z.object({
  color,opacity:z.number().min(0).max(1),blur:z.number().min(0).max(40),
  radius:z.number().min(0).max(2),paddingY:z.number().min(0).max(1),paddingX:z.number().min(0).max(2),
  edge:z.number().min(0).max(1),sheen:z.boolean(),shadow:z.boolean(),
  upcoming:color,upcomingStrength:z.number().min(0).max(1),tracking:z.number().min(-.12).max(.2),
  light:z.number().min(.04).max(1.5),hold:z.number().min(0).max(3),fade:z.number().min(0).max(.6),
});
const risingWordsSchema=z.object({
  lines:z.literal([1,2]),fill:z.enum(['solid','gradient']),color2:color,angle:z.number().min(0).max(360),
  shadow:z.boolean(),spotlight:z.boolean(),tracking:z.number().min(-.12).max(.2),
  rise:z.number().min(0).max(2),scale:z.number().min(.3).max(1.5),blur:z.number().min(0).max(12),
  duration:z.number().min(.08).max(1.5),hold:z.number().min(0).max(3),
});
const styleFields = z.object({
  glass:glassSchema.nullable().optional(),
  risingWords:risingWordsSchema.nullable().optional(),
  heroStack:heroStackSchema.nullable().optional(),
  templateId: z.enum(templateIds).nullable().optional(),
  layer: z.enum(['front','behind','subjectAccent']).optional(),
  font: fontNameSchema, size: z.number().min(2).max(14), color, outlineColor: color,
  background: color, backgroundOpacity: z.number().min(0).max(1),
  boxPaddingX: z.number().min(0).max(2.5).optional(),
  boxPaddingY: z.number().min(0).max(1.5).optional(),
  boxRadius: z.number().min(0).max(1.2).optional(),
  opacity: z.number().min(0).max(1), x: z.number().min(0.05).max(0.95),
  y: z.number().min(0.05).max(0.95), outline: z.number().min(0).max(8),
  shadow: z.number().min(0).max(10), bold: z.boolean(), italic: z.boolean(),
  alignment: z.enum(['left','center','right']),
  fontWeight: z.literal(fontWeights).nullable().optional(),
  highlightColor: color.nullable().optional(),
  appearance: z.enum(Object.keys(captionAppearances) as [keyof typeof captionAppearances,...(keyof typeof captionAppearances)[]]).optional(),
  decoration:z.literal('inkLoop').nullable().optional(),
  textCase: z.enum(['original','sentence','uppercase','lowercase']).optional(),
  underline: z.boolean().optional(),
  emphasisColor: color.nullable().optional(),
  emphasisFont: fontNameSchema.nullable().optional(),
  emphasisWeight: z.literal(fontWeights).nullable().optional(),
  emphasisScale: z.number().min(.5).max(3.2).optional(),
  emphasisCase: z.enum(['inherit','uppercase','lowercase','title']).optional(),
  emphasisUnderline: z.boolean().nullable().optional(),
  inactiveWordOpacity:z.number().min(0).max(1).optional(),
  shadowColor: color.optional(),
  shadowOpacity: z.number().min(0).max(1).optional(),
  shadowAngle: z.number().min(0).max(360).optional(),
  glow: z.number().min(0).max(12).optional(),
  glowColor: color.optional(),
  depth: z.number().min(0).max(.3).optional(),
  depthColor: color.optional(),
  depthOpacity: z.number().min(0).max(1).optional(),
  depthAngle: z.number().min(0).max(360).optional(),
  wordSpacing: z.number().min(0).max(24).optional(),
  letterSpacing: z.number().min(-8).max(20).optional(),
  lineSpacing: z.number().min(.8).max(2).optional(),
  displayLayout:z.enum(['template','full','single','stack1','stack2','stack3','stack4']).optional(),
  wordsPerRow:z.number().int().min(1).max(8).optional(),
  arc:z.number().min(-45).max(45).optional(),
  transitionIn: z.enum(['none','fade','zoom','bounce','blurRise','slam','up','down','left','right']).optional(),
  transitionOut: z.enum(['none','fade','zoom','bounce','blurRise','slam','up','down','left','right']).optional(),
  transitionHold: z.enum(['none','pulse','float']).optional(),
  transitionDuration: z.number().min(.05).max(1).optional(),
  effectControls: z.array(z.enum(['shadow','glow','depth','outline','backgroundOpacity'])).max(5).optional(),
});
export const styleSchema = styleFields.extend({
  motionOverrides:z.array(styleFields.omit({templateId:true}).keyof()).max(64).optional(),
});
export type Style = z.infer<typeof styleSchema>;
export function captionFontFaces(font:Style['font']):readonly (keyof typeof fontFaces)[]{
  if((blackFaceFonts as readonly string[]).includes(font)) return fontWeights;
  if((multiFaceFonts as readonly string[]).includes(font)) return [400,500,600,700,800];
  if((displayFonts as readonly string[]).includes(font)) return [400];
  return [400,700];
}
export function captionFontWeight(style:Style,font=style.font,emphasis=false){
  const available=captionFontFaces(font);
  const weight=(emphasis?style.emphasisWeight:undefined) ?? style.fontWeight ?? (style.bold?700:400);
  if(available.includes(weight)) return weight;
  return weight>=600 && available.includes(700)?700:400;
}
export const defaultStyle: Style = {
  font: fonts[0], size: 6, color: '#ffffff', outlineColor: '#111111',
  background: '#111111', backgroundOpacity: 0, opacity: 1,
  x: .5, y: .83, outline: 2, shadow: 1, bold: true, italic: false, alignment: 'center',
};
export const advancedMotionTemplates=advancedPresets(defaultStyle);
const heroStackPreset = { ...defaultStyle, font:'Montserrat', fontWeight:600, bold:false, appearance:'heroStack',
  size:5.8, x:.5, y:.56, color:'#ffffff', highlightColor:null, outline:0, shadow:0,
  transitionIn:'none', transitionOut:'none', transitionHold:'none',
  heroStack:{...defaultHeroStackSettings} } satisfies Style;

export const templates = {
  'Hero Stack': heroStackPreset,
  'Hero Type': { ...heroStackPreset, font:'Inter', heroStack:defaultHeroTypeSettings } satisfies Style,
  'Hero Clean': { ...heroStackPreset, font:'Inter', size:4, fontWeight:500, heroStack:defaultHeroCleanSettings } satisfies Style,
  'Neon Two-Tier': { ...heroStackPreset, font:'Poppins', size:3, fontWeight:900, italic:true, heroStack:defaultNeonTierSettings } satisfies Style,
  'Serif Glow': { ...heroStackPreset, font:'Inter', size:4, fontWeight:700, heroStack:defaultSerifGlowSettings } satisfies Style,
  'Red Neon': { ...heroStackPreset, font:'Montserrat', size:3, fontWeight:800, heroStack:defaultRedNeonSettings } satisfies Style,
  'Gold Stack': { ...heroStackPreset, font:'Inter', size:3.4, fontWeight:700, heroStack:defaultGoldStackSettings } satisfies Style,
  'Purple Shimmer': { ...heroStackPreset, font:'Montserrat', size:3, fontWeight:700, heroStack:defaultPurpleShimmerSettings } satisfies Style,
  'Fire Burn': { ...heroStackPreset, font:'Bangers', size:3.5, fontWeight:400, heroStack:defaultFireBurnSettings } satisfies Style,
  'Bounce Wave': { ...heroStackPreset, font:'Montserrat', size:4, fontWeight:800, heroStack:defaultBounceWaveSettings } satisfies Style,
  'Clean Box Sweep': { ...defaultStyle, font:'Poppins', fontWeight:600, bold:false, appearance:'colorSweep',
    displayLayout:'stack1', wordsPerRow:3, size:5.6, color:'#0e1014', highlightColor:'#0e1014',
    emphasisColor:'#059669', inactiveWordOpacity:.26, background:'#ffffff', backgroundOpacity:.96,
    boxPaddingX:.44, boxPaddingY:.22, boxRadius:.36, outline:0, shadow:0,
    transitionIn:'up', transitionOut:'fade', transitionDuration:.24 },
  'Clean Rise': { ...defaultStyle, font:'Figtree', fontWeight:600, bold:false, appearance:'smoothRise',
    displayLayout:'stack1', wordsPerRow:3, size:5.4, color:'#ffffff', highlightColor:'#9bf0d1',
    emphasisColor:'#9bf0d1', emphasisScale:1.08, outline:0, shadow:1.5, shadowOpacity:.45,
    transitionOut:'fade', transitionDuration:.24 },
  'Editorial Hero': { ...defaultStyle, font:'Instrument Serif', fontWeight:400, bold:false, italic:true,
    appearance:'heroEmphasis', displayLayout:'stack2', wordsPerRow:3, size:6.4, color:'#fffff0',
    highlightColor:'#ff5247', emphasisColor:'#ef4444', emphasisFont:'Anton', emphasisWeight:400,
    emphasisScale:1.55, emphasisCase:'uppercase', outline:0, shadow:2, shadowOpacity:.55,
    lineSpacing:.98, transitionIn:'blurRise', transitionOut:'fade', transitionDuration:.26 },
  'Kinetic Glow': { ...defaultStyle, font:'Barlow Condensed', fontWeight:800, bold:true,
    appearance:'springPop', displayLayout:'stack2', wordsPerRow:3, size:7.4, color:'#ffffff',
    highlightColor:'#fa3c3a', emphasisColor:'#fa3c3a', emphasisScale:1.22,
    textCase:'uppercase', outline:0, glow:5, glowColor:'#ffffff',
    shadow:3, shadowColor:'#000000', shadowOpacity:.65, shadowAngle:90,
    lineSpacing:.94, transitionIn:'bounce', transitionOut:'fade', transitionDuration:.2 },
  ...advancedMotionTemplates,
  'Head Accent': { ...defaultStyle, layer:'subjectAccent', appearance:'phrase' },
  'Behind Subject': { ...defaultStyle, font:'Anton', fontWeight:400, bold:false, italic:false,
    appearance:'wordPop', layer:'behind', size:12.5, x:.5, y:.36, color:'#ffffff', highlightColor:'#dcfa7b',
    outline:0, shadow:2, textCase:'uppercase', transitionOut:'fade', transitionDuration:.18 },
  'Editorial Word Rise': { ...defaultStyle,font:'Instrument Serif',fontWeight:400,bold:false,italic:true,
    appearance:'editorialRise',size:7.4,x:.5,y:.62,color:'#fff6e8',outline:0,shadow:0,
    transitionOut:'fade',transitionDuration:.38 },
  'Rising Words, 2 lines': { ...defaultStyle,font:'Instrument Serif',fontWeight:400,bold:false,italic:true,
    appearance:'editorialRise',size:4.6,x:.5,y:.62,color:'#ffffff',outline:0,shadow:0,lineSpacing:1.05,
    transitionOut:'fade',transitionDuration:.16,
    risingWords:{lines:2,fill:'gradient',color2:'#f9fd45',angle:180,shadow:true,spotlight:false,tracking:-.03,
      rise:.5,scale:.85,blur:2,duration:.38,hold:.7} },
  'Liquid Glass': { ...defaultStyle,font:'Figtree',fontWeight:500,bold:false,italic:false,appearance:'liquidGlass',
    size:5.2,x:.5,y:.9,color:'#ffffff',outline:0,shadow:0,lineSpacing:1.08,
    glass:{color:'#ffffff',opacity:.2,blur:14,radius:.55,paddingY:.25,paddingX:.6,edge:.25,
      sheen:true,shadow:true,upcoming:'#918b7c',upcomingStrength:.5,tracking:0,light:.17,hold:.25,fade:.1} },
  'Ribbon Trace': { ...defaultStyle,font:'Poppins',fontWeight:700,appearance:'softReveal',color:'#FFF9F0',
    highlightColor:'#FFF9F0',outline:0,shadow:1,decoration:'inkLoop',transitionOut:'fade',transitionDuration:.18 },
  'Afterlight': { ...defaultStyle,font:'Barlow',fontWeight:600,appearance:'softReveal',color:'#F4F3FE',highlightColor:'#AFE5FF',
    outline:0,shadow:1,glow:2,glowColor:'#8AB8FF',transitionOut:'fade',transitionDuration:.14 },
  'Reading focus': { ...defaultStyle, font:'Poppins',fontWeight:600,color:'#f5f1e8',highlightColor:'#9bf0d1',inactiveWordOpacity:.3,outline:1,shadow:0 },
  'Editorial underline': { ...defaultStyle,font:'Instrument Serif',fontWeight:400,bold:false,italic:true,color:'#fff5e1',highlightColor:'#ffc481',emphasisFont:'Barlow Condensed',emphasisWeight:700,emphasisUnderline:true,outline:0,shadow:2 },
  'Soft headline': { ...defaultStyle,font:'Barlow Condensed',fontWeight:800,color:'#fff5df',outline:0,shadow:0,transitionIn:'up',transitionHold:'pulse',transitionOut:'fade',transitionDuration:.24 },
  'Backdrop ghost': { ...defaultStyle, font:'Barlow Condensed', fontWeight:800, appearance:'fade', color:'#ffffff', highlightColor:'#dcfa7b', outline:0, shadow:0, opacity:.45, size:11.5, y:.42, textCase:'uppercase' },
  'Shadow plate': { ...defaultStyle, font:'Poppins', fontWeight:600, appearance:'reveal', color:'#f5f6f0', highlightColor:'#dcfa7b', background:'#0b0e12', backgroundOpacity:.82, outline:0, shadow:0, size:6.2, y:.84 },
  'Frost backdrop': { ...defaultStyle, font:'Barlow', fontWeight:700, appearance:'float', color:'#eef6ff', highlightColor:'#7dd3fc', background:'#1c2633', backgroundOpacity:.85, outline:0, shadow:0, size:6.4, y:.82 },
  'Emerald bubbles': { ...defaultStyle, font:'Poppins', fontWeight:700, appearance:'wordPill', color:'#ffffff', highlightColor:'#ffffff', background:'#48a680', backgroundOpacity:.96, outline:2, outlineColor:'#111111', shadow:0, size:6.4 },
  'Crimson kinetic': { ...defaultStyle, font:'Barlow Condensed', fontWeight:800, appearance:'wordZoom', color:'#e52521', highlightColor:'#ff5247', outlineColor:'#260706', outline:4, shadow:2, size:9.2, textCase:'uppercase' },
  'Summit bounce': { ...defaultStyle, font:'Barlow', fontWeight:800, appearance:'wordPop', color:'#ffffff', highlightColor:'#f9fd45', outlineColor:'#16180a', outline:4, shadow:2, size:8.2 },
  'Metro glow': { ...defaultStyle, font:'Poppins', fontWeight:700, appearance:'reveal', color:'#ffffff', highlightColor:'#e8f4ff', outlineColor:'#1f2937', outline:2.5, shadow:3, size:6.6 },
  'Mentor gold': { ...defaultStyle, font:'Barlow Condensed', fontWeight:800, appearance:'rise', color:'#ffc947', highlightColor:'#ffffff', outlineColor:'#2b1904', outline:4, shadow:2, size:8.4, textCase:'uppercase' },
  'Maalik script': { ...defaultStyle, font:'DejaVu Serif', italic:true, bold:false, appearance:'fade', color:'#fff9e6', highlightColor:'#ffd166', emphasisFont:'Barlow Condensed', outlineColor:'#1d160c', outline:2.5, shadow:2, size:6.2 },
  'Jade spotlight': { ...defaultStyle, font:'Poppins', fontWeight:700, appearance:'wordSpotlight', color:'#102c22', background:'#a8ffcf', backgroundOpacity:.96, shadow:0, outline:0 },
  'Copper headline': { ...defaultStyle, font:'Barlow Condensed', fontWeight:800, appearance:'drop', color:'#ffd2a4', outlineColor:'#371a0e', outline:4, textCase:'uppercase' },
  'Marine marker': { ...defaultStyle, font:'Poppins', fontWeight:700, appearance:'reveal', color:'#142f39', highlightColor:'#006778', background:'#ddf8f4', backgroundOpacity:.96, shadow:0, outline:0 },
  'Mint punch': { ...defaultStyle, appearance:'word', font:fonts[1], color:'#afffdb', outlineColor:'#103c35', outline:5, shadow:3, size:9 },
  'Speech highlight': { ...defaultStyle, color: '#fff6e6', highlightColor: '#ffd45c', outline: 3, size: 7 },
  Classic: defaultStyle,
  Citrus: { ...defaultStyle, color: '#dcff70', size: 7, outline: 3 },
  Editorial: { ...defaultStyle, font: fonts[2], italic: true, bold: false, size: 5 },
  'Night box': { ...defaultStyle, backgroundOpacity: .8, outline: 0, shadow: 0 },
  Minimal: { ...defaultStyle, size: 4, bold: false, outline: 0, shadow: 0 },
  Bulletin: { ...defaultStyle, color: '#ffffff', background: '#92412f', backgroundOpacity: .93, x: .13, alignment: 'left' },
  Terminal: { ...defaultStyle, font: fonts[3], color: '#afffa0', backgroundOpacity: .75, size: 4.8 },
} satisfies Record<string, Style>;
export type BuiltInTemplate = keyof typeof templates;
const builtInTemplateSchema=z.custom<BuiltInTemplate>(
  value=>typeof value==='string' && Object.hasOwn(templates,value),
  'Unknown built-in template',
);
export const wordEmphasis = ['none','soft','strong'] as const;
export type WordEmphasis = typeof wordEmphasis[number];
export const cueTags = ['none','callout','escalate'] as const;
export const cueGroupingModes = ['single','phrase','full','two-line'] as const;
const untimedEmphasisSchema=z.object({
  index:z.number().int().min(0).max(249),
  text:z.string().regex(/^\S+$/u).max(500),
  emphasis:z.enum(['soft','strong']),
});
export const wordTransitions=['template','none','fade','pop','bounce','blurRise','slam','zoom','scale','up','down','left','right'] as const;
const wordStyleSchema=styleFields.pick({font:true,fontWeight:true,italic:true,underline:true}).partial().extend({
  tilt:z.number().min(-45).max(45).optional(),
  spotlight:z.boolean().optional(),
  motionIn:z.enum(wordTransitions).optional(),
  motionHold:z.enum(['template','none','pulse','float']).optional(),
  motionOut:z.enum(wordTransitions).optional(),
  scale:z.number().min(.5).max(2).optional(),
  color:color.optional(),
  // Clear the orange highlight saved by the former word quick actions.
  highlightColor:color.transform(value=>value.toLowerCase()==='#e99a72'?undefined:value).optional(),
  background:color.optional(),
  emoji:z.string().min(1).max(16).optional(),
  position:styleFields.pick({x:true,y:true}).optional(),
});
export const captionWordSchema = z.object({
  text: z.string().regex(/^\S+$/u).max(500),
  start: z.number().nonnegative(), end:z.number().positive(),
  emphasis:z.enum(wordEmphasis).optional(),
  style:wordStyleSchema.optional(),
});
export type CaptionWord = z.infer<typeof captionWordSchema>;
export const tokenizeCaption = (value:string) => value.match(/\S+/gu) || [];

export const captionSchema = z.object({
  id: z.string().min(1).max(64), start: z.number().min(0), end: z.number().positive(),
  text: z.string().max(500),
  words: z.array(captionWordSchema).min(1).max(250).optional(),
  untimedEmphasis: z.array(untimedEmphasisSchema).max(250).optional(),
  untimedWordStyles:z.array(untimedEmphasisSchema.omit({emphasis:true}).extend({style:wordStyleSchema})).max(250).optional(),
  tag:z.enum(cueTags).optional(),
  groupingMode:z.enum(cueGroupingModes).optional(),
  heroSplit:z.number().int().min(0).max(250).optional(),
  heroWord:z.number().int().min(0).max(249).nullable().optional(),
  subjectAccent:z.object({
    word:z.number().int().min(0).max(249).nullable(),
    manual:z.literal(true).optional(),
    text:z.string().trim().min(1).max(500).optional(),
    look:styleFields.pick({font:true,fontWeight:true,bold:true,italic:true,color:true,background:true,backgroundOpacity:true,
      shadow:true,shadowColor:true,shadowOpacity:true,outline:true,outlineColor:true,textCase:true}).partial().optional(),
    ...styleFields.pick({x:true,y:true,size:true}).shape,
  }).optional(),
  timingSource: z.enum(['estimated','manual','aligned']).optional(),
  timingReview:z.boolean().optional(),
  translated:z.literal(true).optional(),
  style: styleSchema.partial().optional(),
  builtInTemplate:builtInTemplateSchema.nullable().optional(),
  broll:brollOverlaySchema.optional(),
}).refine(c => c.end - c.start >= .0499, { message: 'Captions must span at least 50 ms' }).superRefine((caption, ctx)=>{
  const {words,timingSource,start,end,text}=caption;
  if(!words && !timingSource) return;
  const tokens=tokenizeCaption(text);
  if(!words || !timingSource || words.length!==tokens.length || words.some((word,i)=>
    word.text!==tokens[i] || word.start<(words[i-1]?.end ?? start) || word.end>end || word.end<=word.start)){
    ctx.addIssue({code:'custom',path:['words'],message:'Word timings must match caption text, fit inside its range, and occur in order'});
  }
});
export type Caption = z.infer<typeof captionSchema>;
export const videoRatios = ['9:16','1:1','4:5','16:9'] as const;
export const editorSchema = z.object({aspectRatio:z.enum(videoRatios).optional(), captions:z.array(captionSchema).max(2000), style:styleSchema,video:videoClipSchema.optional(),builtInTemplate:builtInTemplateSchema.optional(),customFonts:z.array(customFontSchema).max(12).optional(),clipperMedia:z.array(clipperMediaItemSchema).max(60).optional() }).superRefine(({ captions }, ctx) => {
  const ids = new Set<string>();
  captions.forEach((caption, index) => {
    if (ids.has(caption.id) || (index > 0 && caption.start < captions[index - 1].end)) {
      ctx.addIssue({ code:'custom', path:['captions', index], message:'Caption IDs must be unique and timings ordered without overlaps' });
    }
    ids.add(caption.id);
  });
});
export type Editor = z.infer<typeof editorSchema>;
export function exportedTemplates(editor:Editor){
  const names=new Set<BuiltInTemplate>();
  for(const caption of editor.captions){
    const name=caption.builtInTemplate===undefined?editor.builtInTemplate:caption.builtInTemplate;
    if(name && caption.text.trim()) names.add(name);
  }
  return [...names];
}
type CaptionEmphasisSource=Pick<Caption,'words'|'untimedEmphasis'>;
export function captionEmphasisAt(caption:CaptionEmphasisSource,index:number,text:string):WordEmphasis {
  const word=caption.words?.[index];
  if(word?.text===text) return word.emphasis??'none';
  return caption.untimedEmphasis?.find(item=>item.index===index&&item.text===text)?.emphasis??'none';
}
export function writeCaptionEmphasis(caption:Caption,emphasis:readonly WordEmphasis[]):Partial<Caption> {
  if(caption.words) return {words:caption.words.map((word,index)=>({...word,emphasis:emphasis[index]??'none'}))};
  const untimedEmphasis=tokenizeCaption(caption.text).slice(0,250).flatMap((text,index)=>{
    const value=emphasis[index];
    return value&&value!=='none'?[{text,index,emphasis:value}]:[];
  });
  return {untimedEmphasis:untimedEmphasis.length?untimedEmphasis:undefined};
}
export function untimedWordStyles(words:CaptionWord[]){
  const marks=words.flatMap(({text,style},index)=>style?[{text,index,style}]:[]);
  return marks.length?marks:undefined;
}
export function estimateWordTimings(caption:Pick<Caption,'start'|'end'|'text'|'untimedWordStyles'>&CaptionEmphasisSource):CaptionWord[] {
  const tokens=tokenizeCaption(caption.text);
  const step=(caption.end-caption.start)/tokens.length;
  return tokens.map((text,i)=>{
    const emphasis=captionEmphasisAt(caption,i,text);
    const style=caption.words?.[i]?.text===text?caption.words[i].style:caption.untimedWordStyles?.find(mark=>mark.index===i && mark.text===text)?.style;
    return {text,start:caption.start+i*step,end:i===tokens.length-1?caption.end:caption.start+(i+1)*step,
      ...(emphasis!=='none'?{emphasis}:{}),...(style?{style}:{})};
  });
}

interface SplitSettings { maxWords?:number; maxCharacters?:number; maxDuration?:number }
const graphemeSegmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
const characterCount=(text:string)=>Array.from(graphemeSegmenter.segment(text)).length;
function splitParts(caption:Caption, words:CaptionWord[], breakAt:number[], createId:()=>string):Caption[] {
  if(!breakAt.length) return [caption];
  const parts:Caption[]=[];
  let offset=0;
  for(const index of [...breakAt,words.length]){
    const next=words.slice(offset,index);
    const accent=caption.subjectAccent;
    const word=accent?.word;
    const subjectAccent=word===null?accent:accent && word!==undefined && word>=offset && word<index
      ? {...accent,word:word-offset}:undefined;
    const heroWord=caption.heroWord===null?null:typeof caption.heroWord==='number' && caption.heroWord>=offset && caption.heroWord<index
      ? caption.heroWord-offset:undefined;
    const start=offset===0?caption.start:words[offset].start;
    const end=index===words.length ? caption.end : Math.min(words[index].start,Math.max(next.at(-1)!.end,start+.05));
    parts.push({...caption,id:offset===0?caption.id:createId(),start,end,text:next.map(word=>word.text).join(' '), words:next,untimedEmphasis:undefined,untimedWordStyles:undefined,subjectAccent,heroWord,
      timingSource:caption.timingSource ?? 'estimated'});
    offset=index;
  }
  return parts;
}
export function splitCaption(caption:Caption, settings:SplitSettings, createId:()=>string):Caption[] {
  const words=caption.words ?? estimateWordTimings(caption);
  const breaks:number[]=[];
  let start=0, characters=words[0]?characterCount(words[0].text):0;
  for(let index=1;index<words.length;index++){
    const word=words[index];
    const length=characterCount(word.text);
    const overLimit=index-start+1>(settings.maxWords ?? Infinity) ||
      characters+1+length>(settings.maxCharacters ?? Infinity) ||
      word.end-(start===0?caption.start:words[start].start)>(settings.maxDuration ?? Infinity);
    const canSplit=word.start-(start===0?caption.start:words[start].start)>=.05 && caption.end-word.start>=.05;
    if(overLimit && canSplit){breaks.push(index);start=index;characters=length;}
    else characters+=1+length;
  }
  return splitParts(caption,words,breaks,createId);
}
export function splitCaptionAt(caption:Caption, time:number, createId:()=>string):Caption[] {
  if(!Number.isFinite(time) || time-caption.start<.05 || caption.end-time<.05) return [caption];
  const words=caption.words ?? estimateWordTimings(caption);
  let index=-1, distance=Infinity;
  let boundary=0;
  for(let next=1;next<words.length;next++){
    const start=Math.max(words[next-1].end,caption.start+.05), end=Math.min(words[next].start,caption.end-.05);
    const candidate=Math.max(start,Math.min(end,time));
    if(start<=end && Math.abs(candidate-time)<distance){
      index=next;distance=Math.abs(candidate-time);boundary=candidate;
    }
  }
  if(index<1) return [caption];
  const [left,right]=splitParts(caption,words,[index],createId);
  return [{...left,end:boundary},{...right,start:boundary}];
}
export const language = z.object({
  spoken: z.enum(['auto','Hindi','English','mixed Hindi-English',...deepgramLanguages]),
  script: z.enum(['original','Devanagari','Roman Hindi']),
  target: z.enum(['Hindi','English',...deepgramLanguages]).optional(),
});
export const exportSettings = z.object({
  resolution:z.enum(exportResolutions),quality:z.enum(exportQualities),fps:z.enum(exportFrameRates).default('source'),
});
export const queues = ['metadata','transcription','render','cleanup'] as const;
export type QueueName = typeof queues[number];

