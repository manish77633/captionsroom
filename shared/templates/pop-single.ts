import {safeText,type CaptionTemplate} from './types.ts';

export const popSingle = {
  ...safeText,id:'pop-single',name:'Pop Single',phraseMode:'single',maxWordsPerGroup:1,lineBreakRule:'natural',
  fontStack:['Barlow Condensed','Noto Sans Devanagari','DejaVu Sans'],fontWeight:800,textCase:'uppercase',widthRatio:.128,
  colors:{base:'#FFFFF1',active:'#D8FF73',soft:'#CEEBC1',strong:'#FFCE71',stroke:'#152516',shadow:'#11190E'},
  box:{kind:'none',color:'#17261B',opacity:0,radiusEm:0},
  active:'scale',entry:{kind:'pop',durationMs:115,leadMs:90,easing:'ease-out'},
  exit:{kind:'fade',durationMs:65,leadMs:0,easing:'ease-in'},
  position:{x:.5,y:.57,alignment:'center',safeWidthRatio:.84},
  emphasis:{soft:{color:'#CEEBC1',scale:1.04},strong:{color:'#FFCE71',scale:1.13,chip:'outline',border:'#725524'}},
  tags:{callout:{color:'#FEF4C6',scale:1.06},escalate:{color:'#FFF9EE',scale:1.12}},
  style:{appearance:'wordZoom',outline:3,shadow:2,emphasisScale:1.08},
  fallback:'Use the shared zoom approximation for the decorative pop.',
} as const satisfies CaptionTemplate;
