// A single stroke that curls back into two loops before lifting at the end.
const segments=36;
export const inkColor='#8FE9CE';
export const inkPoints=Array.from({length:segments+1},(_,index)=>{
  const progress=index/segments;
  const wave=progress*4*Math.PI;
  return [5+90*progress+12*Math.sin(wave),
    9+6*Math.cos(wave)-3*progress] as const;
});

export function inkProgress(start:number,end:number,time:number){
  return Math.max(0,Math.min(1,(time-start)/Math.min(.95,(end-start)*.8)));
}

export function inkPolygon(progress:number,width:number,height:number){
  const index=Math.round(progress*segments);
  if(!index) return [];
  const center=inkPoints.slice(0,index+1).map(([x,y])=>[x*width/100,y*height/22]);
  const half=Math.max(.55,height*.035);
  const edges=center.map(([x,y],i)=>{
    const [ax,ay]=center[Math.max(0,i-1)];
    const [bx,by]=center[Math.min(center.length-1,i+1)];
    const distance=Math.hypot(bx-ax,by-ay)||1;
    const dx=(by-ay)*half/distance,dy=(bx-ax)*half/distance;
    return [[x-dx,y+dy],[x+dx,y-dy]];
  });
  return [...edges.map(edge=>edge[0]),...edges.reverse().map(edge=>edge[1])];
}

export const inkSize=(fontSize:number,maxWidth:number)=>({
  width:Math.min(maxWidth,fontSize*6),
  height:fontSize*.82,
});
