export type BrowserSample={
  event:string;wallMs:number;epoch:number;mediaTime:number;videoFrameTime?:number;
  expectedDisplayMs?:number;rafMediaTime?:number;presentedFrames?:number;droppedFrames:number;
  cue?:string;word?:number;wordStart?:number;paused:boolean;seeking:boolean;
};
type ExpectedWord={key:string;wordStart:number;duration:number};

export function pairWords(samples:BrowserSample[],expected:ExpectedWord[],frameMs:number){
  const frames=new Map<number,BrowserSample[]>();
  const commits=new Map<string,BrowserSample[]>();
  for(const sample of samples){
    if(sample.paused||sample.seeking)continue;
    if(sample.event==='video-frame'&&sample.videoFrameTime!==undefined){
      const list=frames.get(sample.epoch)??[];
      list.push(sample);
      frames.set(sample.epoch,list);
    }else if(sample.event==='highlight'&&sample.cue!==undefined&&sample.word!==undefined){
      const key=sample.cue+':'+sample.word;
      const list=commits.get(key)??[];
      list.push(sample);
      commits.set(key,list);
    }
  }
  const rejected:Record<string,unknown>[]=[];
  const words=expected.map(word=>{
    for(const commit of commits.get(word.key)??[]){
      const sameEpoch=frames.get(commit.epoch)??[];
      const previous=sameEpoch.filter(frame=>frame.wallMs<commit.wallMs).at(-1);
      const next=sameEpoch.find(frame=>frame.wallMs>=commit.wallMs);
      const commitGapMs=(commit.mediaTime-word.wordStart)*1000;
      const frameGapMs=next?.videoFrameTime===undefined?null:(next.videoFrameTime-word.wordStart)*1000;
      const reason=commit.wordStart===undefined||Math.abs(commit.wordStart-word.wordStart)>1e-6?'word timestamp mismatch':
        commitGapMs < -frameMs-1e-6?'commit before word by more than one source frame':
        frameGapMs!==null&&frameGapMs < -frameMs-1e-6?'next frame before word by more than one source frame':null;
      if(reason){
        rejected.push({...word,reason,commit,previous,next,frameGapMs,commitGapMs});
        continue;
      }
      return {...word,commitGapMs,gapMs:frameGapMs,commitWallMs:commit.wallMs,
        epoch:commit.epoch,commitTime:commit.mediaTime,rafTime:commit.rafMediaTime,
        previousFrameTime:previous?.videoFrameTime,nextFrameTime:next?.videoFrameTime,
        previousExpectedDisplayMs:previous?.expectedDisplayMs,nextExpectedDisplayMs:next?.expectedDisplayMs};
    }
    return {...word,commitGapMs:null,gapMs:null};
  });
  return {words,rejected};
}
