import { z } from 'zod';

export const videoEffectLibrary = {
  punch: {name:'Zoom punch',category:'Zoom',duration:.7},
  push: {name:'Slow push',category:'Zoom',duration:1.5},
  pull: {name:'Pull back',category:'Zoom',duration:1.3},
  bounce: {name:'Bounce zoom',category:'Zoom',duration:1},
  shake: {name:'Handheld shake',category:'Shake',duration:.85},
  impact: {name:'Impact shake',category:'Shake',duration:.55},
  jitter: {name:'Soft jitter',category:'Shake',duration:1.2},
  swing: {name:'Camera swing',category:'Swing',duration:1.2},
  float: {name:'Float',category:'Swing',duration:1.6},
  roll: {name:'Tilt and settle',category:'Swing',duration:1},
  focus: {name:'Focus pull',category:'Focus',duration:1},
  blur: {name:'Blur pulse',category:'Focus',duration:.9},
  glitch: {name:'Signal jump',category:'Focus',duration:.65},
  flash: {name:'Light flash',category:'Light',duration:.55},
  glow: {name:'Glow pulse',category:'Light',duration:1.2},
  dim: {name:'Soft dim',category:'Light',duration:1.2},
} as const;

export const videoEffectCategories = ['Zoom','Shake','Swing','Focus','Light'] as const;
export const videoEffectIds = Object.keys(videoEffectLibrary) as [keyof typeof videoEffectLibrary,...(keyof typeof videoEffectLibrary)[]];
export type VideoEffectId = keyof typeof videoEffectLibrary;

export const videoEffectSchema = z.object({
  id:z.string().min(1).max(80),
  kind:z.enum(videoEffectIds),
  start:z.number().nonnegative(),
  end:z.number().positive(),
  strength:z.number().min(0).max(1),
}).refine(effect=>effect.end>effect.start,'Effect must end after it starts');
export type VideoEffect = z.infer<typeof videoEffectSchema>;

export function videoEffectPose(effects:readonly VideoEffect[]|undefined,time:number){
  let x=0,y=0,angle=0,scale=1,blur=0,brightness=1,saturation=1;
  for(const effect of effects??[]){
    if(time<effect.start || time>=effect.end || !effect.strength) continue;
    const progress=(time-effect.start)/(effect.end-effect.start);
    const envelope=Math.min(1,progress*10,(1-progress)*7)*effect.strength;
    const wave=(cycles:number)=>Math.sin(progress*Math.PI*2*cycles);
    switch(effect.kind){
      case 'punch': scale+=.27*(1-progress)**2*envelope; break;
      case 'push': scale+=.2*progress*envelope; break;
      case 'pull': scale+=.24*(1-progress)*envelope; break;
      case 'bounce': scale+=(.12+.1*wave(2))*envelope; break;
      case 'shake':
        x+=2.2*wave(6)*envelope; y+=1.4*wave(7.5)*envelope; scale+=.085*envelope; break;
      case 'impact':
        x+=4.5*wave(4)*(1-progress)*envelope; angle+=3*wave(3)*envelope; scale+=.14*envelope; break;
      case 'jitter':
        x+=1.2*wave(9)*envelope; y+=.8*wave(5)*envelope; scale+=.05*envelope; break;
      case 'swing': angle+=7*wave(1)*envelope; scale+=.15*envelope; break;
      case 'float': y+=3*wave(1)*envelope; scale+=.075*envelope; break;
      case 'roll': angle+=9*(1-progress)*envelope; scale+=.19*envelope; break;
      case 'focus': blur+=.018*(1-progress)*envelope; scale+=.05*envelope; break;
      case 'blur': blur+=.012*Math.sin(progress*Math.PI)*envelope; break;
      case 'glitch':
        x+=Math.sign(wave(5))*3*envelope; saturation+=.65*wave(4)*envelope; scale+=.075*envelope; break;
      case 'flash': brightness+=.48*(1-progress)**2*envelope; break;
      case 'glow': brightness+=.25*Math.sin(progress*Math.PI)*envelope; saturation+=.14*envelope; break;
      case 'dim': brightness-=.35*Math.sin(progress*Math.PI)*envelope; break;
    }
  }
  return {x,y,angle,scale,blur,brightness:Math.max(.25,brightness),saturation:Math.max(0,saturation)};
}

export function videoEffectFilter(pose:ReturnType<typeof videoEffectPose>,shortEdge:number){
  return [
    pose.blur>0 && `blur(${(pose.blur*shortEdge).toFixed(2)}px)`,
    pose.brightness!==1 && `brightness(${pose.brightness.toFixed(4)})`,
    pose.saturation!==1 && `saturate(${pose.saturation.toFixed(4)})`,
  ].filter(Boolean).join(' ');
}
