import {safeText,type CaptionTemplate} from './types.ts';

export const editorial = {
  ...safeText,id:'editorial-softline',name:'Editorial Softline',phraseMode:'phrase',maxWordsPerGroup:7,lineBreakRule:'balanced',
  fontStack:['Instrument Serif','Noto Sans Devanagari','DejaVu Sans'],fontWeight:400,textCase:'original',widthRatio:.101,
  colors:{base:'#FFF5E5',active:'#D8B1F6',soft:'#F2CBAD',strong:'#FFF3B3',stroke:'#2E2333',shadow:'#1C1421'},
  box:{kind:'none',color:'#281D2B',opacity:0,radiusEm:0},
  active:'underline',entry:{kind:'fade',durationMs:165,leadMs:135,easing:'ease-out'},
  exit:{kind:'fade',durationMs:160,leadMs:0,easing:'ease-in'},
  position:{x:.5,y:.75,alignment:'center',safeWidthRatio:.85},
  emphasis:{soft:{color:'#F2CBAD'},strong:{color:'#FFF3B3',underline:true,scale:1.06}},
  tags:{callout:{color:'#F7DFE2',underline:true},escalate:{color:'#E7B5E9',scale:1.07}},
  style:{appearance:'phrase',outline:1,shadow:2,emphasisUnderline:true},
  fallback:'Keep the underline on for the active interval where a sweep is unavailable.',
} as const satisfies CaptionTemplate;
