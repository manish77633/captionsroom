import {safeText,type CaptionTemplate} from './types.ts';

export const typewriter = {
  ...safeText,id:'typewriter',name:'Typewriter',phraseMode:'phrase',maxWordsPerGroup:5,lineBreakRule:'short-lines',
  fontStack:['DejaVu Sans Mono','Noto Sans Devanagari','DejaVu Sans'],fontWeight:400,textCase:'original',widthRatio:.077,
  colors:{base:'#BDFFD9',active:'#F5FFF4',soft:'#9DD8DA',strong:'#E5FB95',stroke:'#142728',shadow:'#071919'},
  box:{kind:'plate',color:'#102521',opacity:.82,radiusEm:.06},
  active:'reveal',entry:{kind:'none',durationMs:0,leadMs:0,easing:'linear'},
  exit:{kind:'fade',durationMs:135,leadMs:0,easing:'linear'},
  position:{x:.11,y:.69,alignment:'left',safeWidthRatio:.82},
  emphasis:{soft:{color:'#9DD8DA',chip:'fill',border:'#1E3B38'},strong:{color:'#E5FB95',underline:true}},
  tags:{callout:{color:'#92E6E6',underline:true},escalate:{color:'#FFE795',scale:1.08}},
  style:{appearance:'reveal',outline:0,shadow:0,letterSpacing:1.4},
  fallback:'Reveal complete words at saved onsets to preserve shaped graphemes.',
} as const satisfies CaptionTemplate;
