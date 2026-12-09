import {safeText,type CaptionTemplate} from './types.ts';

export const heavyOutline = {
  ...safeText,id:'heavy-outline',name:'Heavy Outline',phraseMode:'phrase',maxWordsPerGroup:3,lineBreakRule:'short-lines',
  fontStack:['Barlow Condensed','Noto Sans Devanagari','DejaVu Sans'],fontWeight:800,textCase:'uppercase',widthRatio:.122,
  colors:{base:'#FFFFFF',active:'#FFEB40',soft:'#FFE8AD',strong:'#FFAB57',stroke:'#161314',shadow:'#000000'},
  box:{kind:'none',color:'#161314',opacity:0,radiusEm:0},
  active:'stroke',entry:{kind:'shake',durationMs:120,leadMs:95,easing:'ease-out',distanceEm:.15},
  exit:{kind:'none',durationMs:0,leadMs:0,easing:'linear'},
  position:{x:.5,y:.77,alignment:'center',safeWidthRatio:.83},
  emphasis:{soft:{color:'#FFE8AD',scale:1.03},strong:{color:'#FFAB57',scale:1.1,chip:'outline',border:'#995813'}},
  tags:{callout:{color:'#FFF2B6',scale:1.06},escalate:{color:'#FFB67C',scale:1.14}},
  style:{appearance:'phrase',outline:6,shadow:3},
  fallback:'Retain bold strokes and strong-term color when decorative shake is unavailable.',
} as const satisfies CaptionTemplate;
