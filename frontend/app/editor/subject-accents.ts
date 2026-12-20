import {estimateWordTimings,type Caption,type Editor} from '../../../shared/editor';
import {resolveCaptionStyle} from '../../../shared/subtitles';

function waitForVideo(video:HTMLVideoElement,event:string,signal:AbortSignal) {
  return new Promise<void>((resolve,reject)=>{
    signal.throwIfAborted();
    const cleanup=()=>{
      video.removeEventListener(event,ready);
      video.removeEventListener('error',failed);
      signal.removeEventListener('abort',aborted);
    };
    const ready=()=>{cleanup();resolve();};
    const failed=()=>{cleanup();reject(new Error('Could not read the subject mask.'));};
    const aborted=()=>{cleanup();reject(signal.reason);};
    video.addEventListener(event,ready);
    video.addEventListener('error',failed);
    signal.addEventListener('abort',aborted);
  });
}

export async function planSubjectAccents(editor:Editor,url:string,signal:AbortSignal) {
  const video=document.createElement('video');
  const canvas=document.createElement('canvas');
  canvas.width=80;canvas.height=80;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const plan=new Map<string,{text:string;accent:Caption['subjectAccent']}>();
  if(!ctx) return plan;
  try {
    const ready=waitForVideo(video,'loadeddata',signal);
    video.src=url;
    await ready;
    for(const cue of editor.captions){
      if(cue.subjectAccent || resolveCaptionStyle(editor.style,cue).layer!=='subjectAccent') continue;
      const words=cue.words??estimateWordTimings(cue);
      const candidates=words.map((word,index)=>({word,index,score:
        (/\p{N}/u.test(word.text)?5:0)+Array.from(word.text.replace(/[^\p{L}\p{M}\p{N}]/gu,'')).length}))
        .filter(item=>item.score>=5 && item.index<250).sort((a,b)=>b.score-a.score);
      for(const candidate of candidates.slice(0,2)){
        const time=Math.min(video.duration-.01,(candidate.word.start+candidate.word.end)/2);
        if(time<0) continue;
        if(Math.abs(video.currentTime-time)>.01){
          const seeked=waitForVideo(video,'seeked',signal);
          video.currentTime=time;
          await seeked;
        }
        ctx.drawImage(video,0,0,80,80);
        const pixels=ctx.getImageData(0,0,80,80).data;
        for(let y=7;y<46;y++){
          const columns=[];
          for(let x=0;x<80;x++) if(pixels[(y*80+x)*4]>160) columns.push(x);
          if(columns.length<6) continue;
          const left=columns[0],right=columns.at(-1)!;
          if(right-left>27 || left<8 || right>71) break;
          const x=Math.min(.68,Math.max(.32,(left+right)/160+(left>40?-.10:.10)));
          plan.set(cue.id,{text:cue.text,accent:{word:candidate.index,x,y:y/80,size:candidate.score>10?9:12}});
          break;
        }
        if(plan.has(cue.id)) break;
      }
    }
    return plan;
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
