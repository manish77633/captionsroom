import {safeText,type CaptionTemplate} from './types.ts';

export const stackedTwoLine = {
  ...safeText,id:'stacked-two-line',name:'Stacked Two-Line',phraseMode:'stacked',maxWordsPerGroup:8,lineBreakRule:'balanced',
  fontStack:['Barlow','Noto Sans Devanagari','DejaVu Sans'],fontWeight:700,textCase:'original',widthRatio:.091,
  colors:{base:'#FEF1E1',active:'#FFC395',soft:'#FFE0CC',strong:'#BEFAD3',stroke:'#342520',shadow:'#231B18'},
  box:{kind:'plate',color:'#332921',opacity:.66,radiusEm:.12},
  active:'color',entry:{kind:'slide',durationMs:135,leadMs:105,easing:'ease-out',distanceEm:.32},
  exit:{kind:'slide',durationMs:120,leadMs:0,easing:'ease-in',distanceEm:.22},
  position:{x:.5,y:.73,alignment:'center',safeWidthRatio:.84},
  emphasis:{soft:{color:'#FFE0CC',chip:'fill',border:'#5F3B2D'},strong:{color:'#BEFAD3',underline:true,scale:1.09}},
  tags:{callout:{color:'#FBE6CD',scale:1.12},escalate:{color:'#FFD298',underline:true}},
  style:{appearance:'phrase',outline:1,shadow:0,lineSpacing:1.02},
  fallback:'Apply callout scaling to the whole block where per-line scaling is unavailable.',
} as const satisfies CaptionTemplate;
