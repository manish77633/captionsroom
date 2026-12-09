import type {Style} from '../editor.ts';
import type {CaptionTemplateId} from './ids.ts';

type Motion = {
  kind:'none'|'fade'|'pop'|'slide'|'spring'|'shake';
  durationMs:number;
  leadMs:number;
  easing:'linear'|'ease-out'|'ease-in'|'overshoot';
  distanceEm?:number;
};
type WordTreatment = {color:string;scale?:number;underline?:boolean;chip?:'fill'|'outline';border?:string};
type CueTreatment = {color:string;scale?:number;underline?:boolean};

export type CaptionTemplate = {
  id:CaptionTemplateId;
  name:string;
  phraseMode:'single'|'phrase'|'stacked';
  maxWordsPerGroup:number;
  lineBreakRule:'natural'|'balanced'|'short-lines';
  fontStack:readonly [Style['font'],'Noto Sans Devanagari','DejaVu Sans'];
  fontWeight:NonNullable<Style['fontWeight']>;
  textCase:NonNullable<Style['textCase']>;
  widthRatio:number;
  colors:{base:string;active:string;soft:string;strong:string;stroke:string;shadow:string};
  box:{kind:'none'|'pill'|'plate';color:string;opacity:number;radiusEm:number};
  active:'color'|'sweep'|'pill'|'reveal'|'scale'|'underline'|'glow'|'stroke';
  entry:Motion;
  exit:Motion;
  position:{x:number;y:number;alignment:Style['alignment'];safeWidthRatio:number};
  longWord:'wrap-graphemes';
  longCue:'partition';
  hindiConjuncts:'keep-graphemes';
  emphasis:{soft:WordTreatment;strong:WordTreatment};
  tags:{callout:CueTreatment;escalate:CueTreatment};
  style:Partial<Style>;
  fallback:string;
};

export const safeText = {
  longWord:'wrap-graphemes',
  longCue:'partition',
  hindiConjuncts:'keep-graphemes',
} as const satisfies Pick<CaptionTemplate,'longWord'|'longCue'|'hindiConjuncts'>;
