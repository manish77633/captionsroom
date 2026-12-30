import { z } from 'zod';
import { videoEffectSchema } from './video-effects.ts';

const cropSide=z.number().min(0).max(49);
export const videoLooks={
  Original:[100,100,100], Fade:[108,79,82], 'Black & white':[103,115,0],
  Colorful:[104,109,145], Realistic:[102,104,106], Cinematic:[96,119,82],
  Noir:[91,145,0], Pastel:[111,89,117], 'Golden hour':[106,109,120],
  'Daylight':[107,103,108], 'Soft colour':[104,91,88], 'Crisp colour':[102,120,130],
  'Deep cinema':[92,132,72], 'Desert light':[104,112,93], 'Blue hour':[93,111,67],
  'Studio portrait':[108,96,99], 'Clean studio':[105,110,106], Documentary:[100,115,83],
  'Warm archive':[106,84,77], 'Printed film':[101,100,98], 'Faded print':[113,70,65],
  Silver:[108,96,0], 'Soft mono':[112,84,0], Sepia:[105,99,20],
  'Bright air':[119,95,104], 'Natural warmth':[102,101,113], 'Colour lift':[111,104,127],
  'Matte colour':[111,77,99], 'Clear contrast':[98,128,111], 'Muted daylight':[109,101,62],
  'Dusk drama':[83,141,68], 'Candlelight':[92,116,81], 'Sunlit haze':[117,83,101],
  'Festival night':[98,131,160], 'Summer cinema':[107,121,124], 'Quiet drama':[93,115,46],
  'Open shadows':[115,89,96], 'Bright portrait':[117,103,93], 'Rich portrait':[103,113,116],
  'Product detail':[106,126,108], 'Food colour':[111,111,137], 'Editorial studio':[102,119,66],
  'Dusty negative':[109,73,51], 'Amber print':[101,108,90], 'Instant film':[118,72,112],
  'Bleached film':[121,109,48], 'Faded amber':[113,75,75], 'Classic print':[98,115,105],
  'High key mono':[125,105,0], 'Low key mono':[79,123,0], 'Matte mono':[110,68,0],
  'Hard contrast mono':[101,171,0], 'Platinum mono':[116,121,0], 'Warm graphite':[90,124,0],
} as const;
export const videoLookGroups = {
  Basic: ['Original','Colorful','Realistic','Daylight','Soft colour','Crisp colour', 'Bright air', 'Natural warmth', 'Colour lift', 'Matte colour', 'Clear contrast', 'Muted daylight'],
  Cinema: ['Cinematic','Golden hour','Deep cinema','Desert light','Blue hour','Pastel', 'Dusk drama', 'Candlelight', 'Sunlit haze', 'Festival night', 'Summer cinema', 'Quiet drama'],
  Studio: ['Studio portrait','Clean studio','Documentary', 'Open shadows', 'Bright portrait', 'Rich portrait', 'Product detail', 'Food colour', 'Editorial studio'],
  Film: ['Fade','Warm archive','Printed film','Faded print', 'Dusty negative', 'Amber print', 'Instant film', 'Bleached film', 'Faded amber', 'Classic print'],
  Mono: ['Black & white','Noir','Silver','Soft mono','Sepia', 'High key mono', 'Low key mono', 'Matte mono', 'Hard contrast mono', 'Platinum mono', 'Warm graphite'],
} as const satisfies Record<string,readonly (keyof typeof videoLooks)[]>;
const lookWarmth: Partial<Record<keyof typeof videoLooks,number>> = {
  'Golden hour':25, 'Desert light':32, 'Warm archive':42, 'Printed film':16, 'Faded print':22, Sepia:70,
  'Natural warmth':14, 'Candlelight':57, 'Sunlit haze':24, 'Summer cinema':19, 'Rich portrait':11,
  'Food colour':10, 'Dusty negative':19, 'Amber print':49, 'Instant film':12, 'Bleached film':8,
  'Faded amber':61, 'Classic print':31, 'Warm graphite':18,
};
const gradeSchema=z.object({
  look:z.enum(Object.keys(videoLooks) as [keyof typeof videoLooks,...(keyof typeof videoLooks)[]]),
  intensity:z.number().min(0).max(100),
  brightness:z.number().min(-50).max(50),contrast:z.number().min(-50).max(50),
  saturation:z.number().min(-100).max(100),warmth:z.number().min(0).max(75),
});
export type VideoGrade=z.infer<typeof gradeSchema>;
export const neutralGrade:VideoGrade={look:'Original',intensity:100,brightness:0,contrast:0,saturation:0,warmth:0};
export function videoGradeValues(grade:VideoGrade){
  const [brightness,contrast,saturation]=videoLooks[grade.look];
  const mix=(base:number,adjust:number)=>Math.max(0,1+(base-100)*grade.intensity/10000+adjust/100);
  const warmth=Math.min(100,grade.warmth+(lookWarmth[grade.look]??0)*grade.intensity/100);
  return {brightness:mix(brightness,grade.brightness),contrast:mix(contrast,grade.contrast),
    saturation:mix(saturation,grade.saturation),sepia:warmth/100};
}
export function videoFilter(grade?:VideoGrade){
  if(!grade) return 'none';
  const v=videoGradeValues(grade);
  return [v.brightness!==1 && `brightness(${v.brightness})`,v.contrast!==1 && `contrast(${v.contrast})`,
    v.saturation!==1 && `saturate(${v.saturation})`,v.sepia>0 && `sepia(${v.sepia})`].filter(Boolean).join(' ')||'none';
}
export const videoClipSchema=z.object({
  grade:gradeSchema.optional(),
  effects:z.array(videoEffectSchema).max(16).optional(),
  zoomX:z.number().min(25).max(200),zoomY:z.number().min(25).max(200),
  x:z.number().min(-100).max(100),y:z.number().min(-100).max(100),
  rotation:z.number().min(-180).max(180),
  flipX:z.boolean(),flipY:z.boolean(),
  left:cropSide,right:cropSide,top:cropSide,bottom:cropSide,
  softness:z.number().min(0).max(8),rounded:z.number().min(0).max(25),
  opacity:z.number().min(0).max(100),volume:z.number().min(0).max(100),muted:z.boolean(),
});
export type VideoClip=z.infer<typeof videoClipSchema>;
export const defaultVideoClip:VideoClip={
  zoomX:100,zoomY:100,x:0,y:0,rotation:0,flipX:false,flipY:false,
  left:0,right:0,top:0,bottom:0,softness:0,rounded:0,opacity:100,volume:100,muted:false,
};

export function clipMask(clip:VideoClip,width:number,height:number){
  const x=width*clip.left/100,y=height*clip.top/100;
  const w=width*(100-clip.left-clip.right)/100,h=height*(100-clip.top-clip.bottom)/100;
  const unit=Math.min(width,height)/100;
  return {x,y,w,h,radius:Math.min(clip.rounded*unit,w/2,h/2),feather:clip.softness*unit};
}

export function hasVideoTransform(clip:VideoClip) {
  return Boolean(clip.zoomX!==100 || clip.zoomY!==100 || clip.x || clip.y || clip.rotation || clip.flipX || clip.flipY ||
    clip.left || clip.right || clip.top || clip.bottom || clip.softness || clip.rounded || clip.opacity!==100);
}
