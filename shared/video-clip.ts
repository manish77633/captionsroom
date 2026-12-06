import { z } from 'zod';

const cropSide=z.number().min(0).max(49);
export const videoClipSchema=z.object({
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
