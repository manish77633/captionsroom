import {safeText,type CaptionTemplate} from './types.ts';

export const minimalClean = {
  ...safeText,id:'minimal-clean',name:'Minimal Clean',phraseMode:'phrase',maxWordsPerGroup:8,lineBreakRule:'natural',
  fontStack:['DejaVu Sans','Noto Sans Devanagari','DejaVu Sans'],fontWeight:400,textCase:'original',widthRatio:.066,
  colors:{base:'#CDD2D7',active:'#F6FBFF',soft:'#BACAD0',strong:'#D9F1ED',stroke:'#1E2528',shadow:'#22282B'},
  box:{kind:'none',color:'#1E2528',opacity:0,radiusEm:0},
  active:'color',entry:{kind:'fade',durationMs:165,leadMs:120,easing:'linear'},
  exit:{kind:'fade',durationMs:140,leadMs:0,easing:'linear'},
  position:{x:.5,y:.86,alignment:'center',safeWidthRatio:.84},
  emphasis:{soft:{color:'#BACAD0'},strong:{color:'#D9F1ED',underline:true}},
  tags:{callout:{color:'#E0EBF0',scale:1.03},escalate:{color:'#F4F8FC',underline:true}},
  style:{appearance:'phrase',outline:1,shadow:0},
  fallback:'Use the shared color-only treatment whenever reduced motion is requested.',
} as const satisfies CaptionTemplate;
