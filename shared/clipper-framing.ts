export type FacePoint = { time: number; x: number; y: number };
export type ClipperFraming = { ratio: number; points: FacePoint[] };

export function clipperCrop(width: number, height: number, framing: ClipperFraming, time: number) {
  const right = framing.points.findIndex(point => point.time >= time);
  const after = framing.points[right] ?? framing.points.at(-1);
  const before = framing.points[right-1] ?? after;
  const mix = before && after && after.time > before.time ? (time-before.time)/(after.time-before.time) : 0;
  const x = before && after ? before.x + (after.x-before.x)*mix : 0.5;
  const y = before && after ? before.y + (after.y-before.y)*mix : 0.5;
  const cropWidth = Math.min(width, height*framing.ratio);
  const cropHeight = Math.min(height, width/framing.ratio);
  return {
    width: cropWidth, height: cropHeight,
    x: Math.max(0, Math.min(width-cropWidth, x*width-cropWidth/2)),
    y: Math.max(0, Math.min(height-cropHeight, y*height-cropHeight/2)),
  };
}
