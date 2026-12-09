import {safeText,type CaptionTemplate} from './types.ts';

export const pillMarker = {
  ...safeText,id:'pill-marker',name:'Pill Marker',phraseMode:'phrase',maxWordsPerGroup:4,lineBreakRule:'short-lines',
  fontStack:['Poppins','Noto Sans Devanagari','DejaVu Sans'],fontWeight:700,textCase:'original',widthRatio:.096,
  colors:{base:'#F3F8FF',active:'#15274D',soft:'#AFF2FF',strong:'#DEDCFF',stroke:'#14213C',shadow:'#071524'},
  box:{kind:'pill',color:'#9BDFFF',opacity:.96,radiusEm:.26},
  active:'pill',entry:{kind:'slide',durationMs:135,leadMs:100,easing:'ease-out',distanceEm:.3},
  exit:{kind:'none',durationMs:0,leadMs:0,easing:'linear'},
  position:{x:.5,y:.72,alignment:'center',safeWidthRatio:.82},
  emphasis:{soft:{color:'#AFF2FF',chip:'fill',border:'#294B70'},strong:{color:'#DEDCFF',chip:'outline',border:'#AE9EFF'}},
  tags:{callout:{color:'#DFF5FF',scale:1.04},escalate:{color:'#E8DBFF',underline:true}},
  style:{appearance:'wordPill',outline:1,shadow:0},
  fallback:'Substitute a thick rounded ASS outline for the browser pill geometry.',
} as const satisfies CaptionTemplate;
