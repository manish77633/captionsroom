import { z } from 'zod';

const cropSide=z.number().min(0).max(49);
export const videoLooks={
  Original:[100,100,100], Fade:[108,79,82], 'Black & white':[103,115,0],
  Colorful:[104,109,145], Realistic:[102,104,106], Cinematic:[96,119,82],
  Noir:[91,145,0], Pastel:[111,89,117], 'Golden hour':[106,109,120],
} as const;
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
  const warmth=grade.warmth+(grade.look==='Golden hour'?grade.intensity*.25:0);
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
