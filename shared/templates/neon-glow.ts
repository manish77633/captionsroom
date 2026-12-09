import {safeText,type CaptionTemplate} from './types.ts';

export const neonGlow = {
  ...safeText,id:'neon-glow',name:'Neon Glow',phraseMode:'phrase',maxWordsPerGroup:5,lineBreakRule:'natural',
  fontStack:['DejaVu Sans','Noto Sans Devanagari','DejaVu Sans'],fontWeight:700,textCase:'original',widthRatio:.093,
  colors:{base:'#B2ACFF',active:'#7BFFED',soft:'#CFAEFF',strong:'#83F7FF',stroke:'#29245F',shadow:'#17104B'},
  box:{kind:'none',color:'#17104B',opacity:0,radiusEm:0},
  active:'glow',entry:{kind:'fade',durationMs:120,leadMs:95,easing:'ease-out'},
  exit:{kind:'fade',durationMs:140,leadMs:0,easing:'ease-in'},
  position:{x:.5,y:.7,alignment:'center',safeWidthRatio:.85},
  emphasis:{soft:{color:'#CFAEFF',chip:'outline',border:'#7F5CE7'},strong:{color:'#83F7FF',scale:1.12}},
  tags:{callout:{color:'#DBD5FF',scale:1.04},escalate:{color:'#8EFFEB',underline:true}},
  style:{appearance:'phrase',outline:2,shadow:0,glow:6,glowColor:'#3FFFE6',inactiveWordOpacity:.4},
  fallback:'Use the shared blurred ASS effects layer; the halo shape depends on libass.',
} as const satisfies CaptionTemplate;
