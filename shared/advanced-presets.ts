import type {Style} from './editor.ts';

// Each preset starts from the same editable style model used by the editor and
// exporters. No caption wording or timing is embedded in a template.
export function advancedPresets(base:Style){
  return {
    'Velocity Cut':{
      ...base,font:'Anton',fontWeight:400,bold:false,appearance:'wordPop',displayLayout:'template',
      color:'#F6F8FF',highlightColor:'#FF5E76',outlineColor:'#151125',outline:4,
      depth:.13,depthColor:'#681E47',depthAngle:130,depthOpacity:.85,shadow:1,
      size:10.2,letterSpacing:-1,textCase:'uppercase',emphasisScale:1.2,
      transitionIn:'left',transitionOut:'right',transitionDuration:.13,
    },
    'Electric Orbit':{
      ...base,font:'Bebas Neue',fontWeight:400,bold:false,appearance:'wordZoom',displayLayout:'template',
      color:'#E9F5FF',highlightColor:'#78EAFE',outlineColor:'#071A36',outline:3,
      glow:5,glowColor:'#429DFF',shadow:2,shadowColor:'#17275F',shadowAngle:110,
      size:9.7,letterSpacing:1.4,transitionIn:'zoom',transitionHold:'pulse',transitionOut:'fade',transitionDuration:.18,
    },
    'Chrome Editorial':{
      ...base,font:'Instrument Serif',fontWeight:400,bold:false,italic:true,appearance:'float',displayLayout:'stack2',
      color:'#F3E7D7',highlightColor:'#D9FFAE',emphasisFont:'Barlow Condensed',emphasisWeight:800,
      emphasisScale:1.35,emphasisCase:'uppercase',size:7.6,outline:0,shadow:2,shadowColor:'#16130F',
      transitionIn:'up',transitionOut:'fade',transitionDuration:.27,lineSpacing:1.2,
    },
    'Signal Stack':{
      ...base,font:'Archivo Black',fontWeight:400,bold:false,appearance:'reveal',displayLayout:'stack2',
      color:'#F4FAF5',highlightColor:'#B4FA56',outlineColor:'#0C1812',outline:3,
      depth:.09,depthColor:'#235E3C',depthAngle:135,depthOpacity:.8,
      inactiveWordOpacity:.54,emphasisScale:1.19,letterSpacing:-.8,
      transitionIn:'up',transitionOut:'down',transitionDuration:.17,size:8,
    },
    'Peach Voltage':{
      ...base,font:'Bangers',fontWeight:400,bold:false,appearance:'wordZoom',
      color:'#FFE6C9',highlightColor:'#FFB85E',outlineColor:'#441827',outline:3.8,
      depth:.09,depthColor:'#A13F49',depthAngle:145,depthOpacity:.9,
      arc:12,size:9.2,emphasisScale:1.15,transitionIn:'down',transitionHold:'pulse',transitionOut:'zoom',
      transitionDuration:.16,
    },
    'Midnight Rail':{
      ...base,font:'DejaVu Sans Mono',fontWeight:700,appearance:'reveal',displayLayout:'stack4',
      color:'#D8E6EE',highlightColor:'#67E9BD',background:'#081B21',backgroundOpacity:.86,
      outline:0,shadow:0,size:5.5,emphasisScale:1.14,inactiveWordOpacity:.64,letterSpacing:1.2,
      transitionIn:'right',transitionOut:'left',transitionDuration:.2,lineSpacing:1.08,
    },
    'Rose Reverb':{
      ...base,font:'Poppins',fontWeight:800,appearance:'wordPop',color:'#FFF4F8',highlightColor:'#FD89D0',
      outlineColor:'#441A46',outline:3,glow:3,glowColor:'#E948AC',
      shadowColor:'#2F133B',shadow:3,shadowAngle:135,size:8.4,
      emphasisScale:1.26,transitionIn:'zoom',transitionHold:'pulse',transitionOut:'fade',transitionDuration:.15,
    },
    'Obsidian Gold':{
      ...base,font:'Barlow Condensed',fontWeight:800,appearance:'rise',displayLayout:'stack2',
      color:'#F9E7CB',highlightColor:'#FFCB5D',emphasisFont:'Instrument Serif',emphasisWeight:400,
      emphasisScale:1.42,outlineColor:'#1C100A',outline:2,depth:.16,depthColor:'#4B2C14',
      depthAngle:65,depthOpacity:.84,shadow:1.8,letterSpacing:.65,size:8.3,
      transitionIn:'up',transitionOut:'down',transitionDuration:.24,
    },
    'Prism Marquee':{
      ...base,font:'Figtree',fontWeight:800,appearance:'reveal',displayLayout:'full',
      color:'#F0ECFF',highlightColor:'#A9A0FF',outlineColor:'#1C123C',outline:2.5,glow:3.2,
      glowColor:'#7872EF',arc:-14,emphasisUnderline:true,inactiveWordOpacity:.48,size:6.7,
      emphasisScale:1.22,transitionIn:'left',transitionOut:'fade',transitionDuration:.28,
    },
    'Citrus Rally':{
      ...base,font:'Barlow Condensed',fontWeight:800,italic:true,appearance:'wordZoom',
      color:'#F6FFB0',highlightColor:'#E6FF50',textCase:'uppercase',outlineColor:'#253710',
      outline:3.5,depth:.12,depthColor:'#5F8D29',depthAngle:155,depthOpacity:.9,
      size:10.4,emphasisScale:1.18,letterSpacing:-1.3,
      transitionIn:'right',transitionOut:'left',transitionDuration:.12,
    },
    'Polar Mosaic':{
      ...base,font:'Figtree',fontWeight:700,appearance:'float',displayLayout:'stack2',
      color:'#DDF6FF',highlightColor:'#FFFFFF',background:'#183047',backgroundOpacity:.88,
      outline:0,shadow:0,size:6.8,inactiveWordOpacity:.58,emphasisFont:'Barlow',emphasisWeight:800,
      emphasisScale:1.3,emphasisUnderline:true,lineSpacing:1.2,
      transitionIn:'up',transitionOut:'right',transitionDuration:.24,
    },
    'Ink Pressure':{
      ...base,font:'Archivo Black',fontWeight:400,bold:false,appearance:'wordPop',
      color:'#FAF5E6',highlightColor:'#F4AC8C',outlineColor:'#12161B',outline:4,
      depth:.19,depthColor:'#693A3D',depthAngle:115,depthOpacity:.86,
      arc:18,shadow:2,shadowAngle:110,size:9.8,emphasisScale:1.14,
      transitionIn:'down',transitionHold:'pulse',transitionOut:'fade',transitionDuration:.18,
    },
  } as const satisfies Record<string,Style>;
}
