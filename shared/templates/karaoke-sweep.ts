import {safeText,type CaptionTemplate} from './types.ts';

export const karaokeSweep = {
  ...safeText,id:'karaoke-sweep',name:'Karaoke Sweep',phraseMode:'phrase',maxWordsPerGroup:6,lineBreakRule:'natural',
  fontStack:['Poppins','Noto Sans Devanagari','DejaVu Sans'],fontWeight:600,textCase:'original',widthRatio:.088,
  colors:{base:'#FFF8E2',active:'#FFD359',soft:'#FFEDAA',strong:'#FFC083',stroke:'#322312',shadow:'#24190D'},
  box:{kind:'none',color:'#21180E',opacity:0,radiusEm:0},
  active:'sweep',entry:{kind:'none',durationMs:0,leadMs:0,easing:'linear'},
  exit:{kind:'fade',durationMs:100,leadMs:0,easing:'ease-in'},
  position:{x:.5,y:.79,alignment:'center',safeWidthRatio:.87},
  emphasis:{soft:{color:'#FFEDAA',underline:true},strong:{color:'#FFC083',scale:1.08}},
  tags:{callout:{color:'#FFEEBA',underline:true},escalate:{color:'#FFD2A7',scale:1.06}},
  style:{appearance:'phrase',outline:2,shadow:2},
  fallback:'Use the shared whole-word active color where a continuous sweep is unavailable.',
} as const satisfies CaptionTemplate;
