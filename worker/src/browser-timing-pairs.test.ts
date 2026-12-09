import { expect,it } from 'vitest';
import { pairWords,type BrowserSample } from '../../scripts/browser-timing-pairs.ts';

const sample=(event:string,wallMs:number,epoch:number,mediaTime:number,extra:Partial<BrowserSample>={}):BrowserSample=>({
  event,wallMs,epoch,mediaTime,droppedFrames:0,paused:false,seeking:false,...extra,
});
const word={key:'cue:0',wordStart:1,duration:.15};

it('keeps both adjacent frame callbacks and the commit clock',()=>{
  const result=pairWords([
    sample('video-frame',90,2,.99,{videoFrameTime:.966667}),
    sample('highlight',100,2,1.001,{cue:'cue',word:0,wordStart:1}),
    sample('video-frame',108,2,1.01,{videoFrameTime:1}),
  ],[word],1000/30);
  expect(result.rejected).toEqual([]);
  expect(result.words[0]).toMatchObject({commitTime:1.001,previousFrameTime:.966667,nextFrameTime:1,gapMs:0});
});

it('records a stale frame as a rejection and accepts a subsequent valid commit',()=>{
  const result=pairWords([
    sample('highlight',100,2,1,{cue:'cue',word:0,wordStart:1}),
    sample('video-frame',110,2,.04,{videoFrameTime:.033333}),
    sample('highlight',130,3,1.02,{cue:'cue',word:0,wordStart:1}),
    sample('video-frame',140,3,1.04,{videoFrameTime:1.033333}),
  ],[word],1000/30);
  expect(result.rejected).toMatchObject([{reason:'next frame before word by more than one source frame'}]);
  expect(result.words[0]).toMatchObject({epoch:3,nextFrameTime:1.033333});
});

it('never pairs a commit with the first frame after a seek or pause',()=>{
  const result=pairWords([
    sample('highlight',100,2,1,{cue:'cue',word:0,wordStart:1}),
    sample('video-frame',105,2,0,{videoFrameTime:0,seeking:true}),
    sample('video-frame',110,3,1.033333,{videoFrameTime:1.033333}),
  ],[word],1000/30);
  expect(result.words[0]).toMatchObject({gapMs:null,commitTime:1});
  expect(result.rejected).toEqual([]);
});
