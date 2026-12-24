export const speechSampleRate=16000;
export const maxBrowserMediaSeconds=3600;
const headerBytes=44;
export const maxSpeechWavBytes=headerBytes+maxBrowserMediaSeconds*speechSampleRate*2;

export function speechWav(samples:Int16Array){
  const bytes=new Uint8Array(headerBytes+samples.byteLength);
  const view=new DataView(bytes.buffer);
  const text=(at:number,value:string)=>bytes.set(new TextEncoder().encode(value),at);
  text(0,'RIFF');view.setUint32(4,bytes.length-8,true);text(8,'WAVE');
  text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,speechSampleRate,true);view.setUint32(28,speechSampleRate*2,true);
  view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,samples.byteLength,true);
  for(let i=0;i<samples.length;i++) view.setInt16(headerBytes+i*2,samples[i],true);
  return bytes;
}

export function readSpeechWav(bytes:Uint8Array){
  if(bytes.length<=headerBytes || bytes.length>maxSpeechWavBytes || bytes.length%2) return;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const signature=new TextDecoder();
  if(signature.decode(bytes.subarray(0,4))!=='RIFF' || signature.decode(bytes.subarray(8,16))!=='WAVEfmt '
    || signature.decode(bytes.subarray(36,40))!=='data' || view.getUint32(4,true)!==bytes.length-8
    || view.getUint32(16,true)!==16 || view.getUint16(20,true)!==1 || view.getUint16(22,true)!==1
    || view.getUint32(24,true)!==speechSampleRate || view.getUint32(28,true)!==speechSampleRate*2
    || view.getUint16(32,true)!==2 || view.getUint16(34,true)!==16 || view.getUint32(40,true)!==bytes.length-headerBytes) return;
  const frames=(bytes.length-headerBytes)/2;
  return {frames,duration:frames/speechSampleRate,sample:(index:number)=>view.getInt16(headerBytes+2*index,true)/32768};
}
