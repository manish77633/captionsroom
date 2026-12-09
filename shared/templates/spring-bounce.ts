import {safeText,type CaptionTemplate} from './types.ts';

export const springBounce = {
  ...safeText,id:'spring-bounce',name:'Spring Bounce',phraseMode:'phrase',maxWordsPerGroup:3,lineBreakRule:'balanced',
  fontStack:['Barlow','Noto Sans Devanagari','DejaVu Sans'],fontWeight:800,textCase:'original',widthRatio:.112,
  colors:{base:'#FFF4FD',active:'#FF90C5',soft:'#ECB8FF',strong:'#FFE995',stroke:'#3A1839',shadow:'#2A1124'},
  box:{kind:'none',color:'#361729',opacity:0,radiusEm:0},
  active:'scale',entry:{kind:'spring',durationMs:165,leadMs:115,easing:'overshoot',distanceEm:.38},
  exit:{kind:'slide',durationMs:90,leadMs:0,easing:'ease-in',distanceEm:.18},
  position:{x:.5,y:.66,alignment:'center',safeWidthRatio:.84},
  emphasis:{soft:{color:'#ECB8FF',scale:1.07},strong:{color:'#FFE995',scale:1.16,underline:true}},
  tags:{callout:{color:'#FFE4FC',scale:1.05},escalate:{color:'#FFAFD0',scale:1.12}},
  style:{appearance:'drop',outline:2,shadow:2,emphasisScale:1.13},
  fallback:'Approximate spring with a shared eased drop and scale treatment.',
} as const satisfies CaptionTemplate;
