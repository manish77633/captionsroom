export function readVideoMetadata(url:string) {
  return new Promise<{duration:number;width:number;height:number}>((resolve,reject)=>{
    const video=document.createElement('video');
    video.preload='metadata';
    const finish=(error?:Error)=>{
      clearTimeout(timeout);
      video.onloadedmetadata=null;
      video.onerror=null;
      const {videoWidth:width,videoHeight:height,duration}=video;
      video.removeAttribute('src');
      video.load();
      if(error || !width || !height || !Number.isFinite(duration) || duration<=0) {
        reject(error || new Error('This file does not contain a supported video.'));
      } else resolve({duration,width,height});
    };
    const timeout=setTimeout(()=>finish(new Error('Video metadata could not be loaded in time.')),15000);
    video.onloadedmetadata=()=>finish();
    video.onerror=()=>finish(new Error('This browser cannot open the selected video. Try an H.264 MP4 or WebM.'));
    video.src=url;
  });
}
