import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync,writeFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { editorSchema,type Editor } from '../shared/editor.ts';
import { environment,measurementDirectory,writeRows } from './measure-kit.ts';
import { pairWords,type BrowserSample } from './browser-timing-pairs.ts';

type DebugWindow=Window&{kalakarTiming?:{clear():void;read():BrowserSample[];readRafIntervals():number[]}};
const origin=process.env.SYNC_DEBUG_URL||'http://127.0.0.1:3001';
const dir=measurementDirectory('gap2');
const args=process.argv.slice(2);
const [videoPath,editorPath]=args;
const smoke=args.includes('--smoke');
const aa=args.includes('--aa');
const seconds=Number(args.find(value=>value.startsWith('--seconds='))?.split('=')[1]??(smoke?3:15));
const runs=Number(args.find(value=>value.startsWith('--runs='))?.split('=')[1]??(smoke?1:5));
const commands=[process.argv];

const median=(values:number[])=>{
  if(!values.length)return null;
  const sorted=[...values].sort((a,b)=>a-b);
  const half=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[half]:(sorted[half-1]+sorted[half])/2;
};

async function run(){
  if(!videoPath||!editorPath||!Number.isFinite(seconds)||seconds<=0||!Number.isInteger(runs)||runs<=0){
    throw new Error('Usage: gap2-browser.ts <video> <editor.json> [--smoke] [--aa] [--seconds=N] [--runs=N]');
  }
  const probeArgs=['-v','error','-select_streams','v:0','-show_entries','stream=avg_frame_rate','-of','json',resolve(videoPath)];
  const ffprobe=process.env.FFPROBE_PATH||'ffprobe';
  commands.push([ffprobe,...probeArgs]);
  const probe=JSON.parse(execFileSync(ffprobe,probeArgs,{encoding:'utf8'}));
  const [numerator,denominator]=String(probe.streams[0]?.avg_frame_rate).split('/').map(Number);
  const frameMs=1000*denominator/numerator;
  if(!Number.isFinite(frameMs)||frameMs<=0)throw new Error('Could not measure source frame rate with FFprobe.');
  const editor=editorSchema.parse(JSON.parse(readFileSync(editorPath,'utf8')));
  const browser=await chromium.launch({channel:'msedge',headless:false});
  try{
    writeRows(dir,'environment',[{...environment('Edge '+browser.version()),sourceFrameMs:frameMs,
      sourceFrameRate:probe.streams[0].avg_frame_rate,windowSeconds:seconds,runsPerArm:runs,
      gitStatus:execFileSync('git',['status','--porcelain'],{encoding:'utf8'})}]);
    const page=await browser.newPage();
    await page.goto(origin+'/preview?clock=V0');
    await page.waitForFunction(()=>Boolean((window as DebugWindow).kalakarTiming),undefined,{timeout:10000});
    await page.getByLabel('Choose local video').setInputFiles(resolve(videoPath));
    await page.getByText(videoPath.split(/[/\\]/).at(-1)!,{exact:true}).first().waitFor();
    if(await page.locator('.video-picture video').evaluate(video=>(video as HTMLVideoElement).duration)<seconds){
      throw new Error('The video is shorter than the requested measurement window.');
    }
    const rows:Record<string,unknown>[]=[];
    const metrics:Record<string,unknown>[]=[];
    const rejected:Record<string,unknown>[]=[];
    for(const variant of aa?['V0']:['V0','V1','V2','V3']){
      const styles:Editor['style']['appearance'][]=aa?['phrase']:
        ['phrase',editor.style.appearance==='phrase'?'wordZoom':editor.style.appearance??'wordZoom'];
      for(const appearance of styles){
        // The DOM variants isolate color toggles in the plain style.
        if(appearance!=='phrase'&&(variant==='V2'||variant==='V3')) continue;
        const snapshot:Editor={...editor,style:{...editor.style,appearance,highlightColor:'#00ff00'},
          captions:editor.captions.map(cue=>({...cue,style:{...cue.style,appearance,highlightColor:'#00ff00'}}))};
        await page.evaluate(async editor=>{
          const db=await new Promise<IDBDatabase>((ok,fail)=>{
            const request=indexedDB.open('captionroom-local-captions',2);
            request.onsuccess=()=>ok(request.result);request.onerror=()=>fail(request.error);
          });
          const active=await new Promise<{key:string}>((ok,fail)=>{
            const request=db.transaction('workspace').objectStore('workspace').get('active');
            request.onsuccess=()=>ok(request.result);request.onerror=()=>fail(request.error);
          });
          await new Promise<void>((ok,fail)=>{
            const tx=db.transaction('editors','readwrite');
            tx.objectStore('editors').put(editor,active.key);
            tx.oncomplete=()=>ok();tx.onerror=()=>fail(tx.error);
          });
          db.close();
        },snapshot);
        await page.goto(origin+'/preview?clock='+variant);
        await page.waitForFunction(()=>Boolean((window as DebugWindow).kalakarTiming));
        const expected=snapshot.captions.flatMap(cue=>(cue.words??[]).flatMap((word,index)=>
          word.start<seconds?[{key:cue.id+':'+index,wordStart:word.start,duration:word.end-word.start}]:[]));
        for(const rate of [1,1.5,2]){
          for(let iteration=0;iteration<runs*(aa?2:1);iteration++){
            const arm=aa?(iteration%2===0?'A':'B'):'main';
            const run=aa?Math.floor(iteration/2)+1:iteration+1;
            const warmup=await page.evaluate(async rate=>{
              const video=document.querySelector<HTMLVideoElement>('.video-picture video')!;
              video.muted=true;
              video.playbackRate=rate;
              const started=performance.now();
              await video.play();
              await new Promise(resolve=>setTimeout(resolve,1000));
              video.pause();
              video.currentTime=0;
              if(video.seeking) await new Promise(resolve=>video.addEventListener('seeked',resolve,{once:true}));
              (window as DebugWindow).kalakarTiming!.clear();
              return performance.now()-started;
            },rate);
            let sampling=false;
            const poll=variant==='V0'?setInterval(()=>{
              if(sampling)return;
              sampling=true;
              void page.locator('.caption-preview-word.is-current').count().catch(()=>{}).finally(()=>{sampling=false;});
            },25):undefined;
            let samples:BrowserSample[];
            let rafIntervals:number[];
            try{
              ({samples,rafIntervals}=await page.evaluate(async limit=>{
                const video=document.querySelector<HTMLVideoElement>('.video-picture video')!;
                await video.play();
                await new Promise<void>((done,fail)=>{
                  const controller=new AbortController();
                  const timer=setTimeout(()=>{
                    controller.abort();
                    fail(new Error('Playback did not reach the measurement boundary.'));
                  },30000);
                  video.addEventListener('ended',()=>{
                    controller.abort();
                    clearTimeout(timer);
                    done();
                  },{signal:controller.signal});
                  video.addEventListener('timeupdate',()=>{
                    if(video.currentTime<limit)return;
                    controller.abort();
                    clearTimeout(timer);
                    done();
                  },{signal:controller.signal});
                });
                video.pause();
                const logger=(window as DebugWindow).kalakarTiming!;
                return {samples:logger.read(),rafIntervals:logger.readRafIntervals()};
              },seconds));
            }finally{clearInterval(poll);}
            const prefix={variant,appearance,rate,run,arm};
            const suffix=`${variant}-${appearance}-${rate}-${arm}-${run}`;
            writeRows(dir,'events-'+suffix,samples);
            writeRows(dir,'raf-'+suffix,rafIntervals.map(intervalMs=>({intervalMs})));
            const paired=pairWords(samples,expected,frameMs);
            const measured=paired.words.map(word=>({...prefix,...word}));
            rejected.push(...paired.rejected.map(row=>({...prefix,...row})));
            rows.push(...measured);
            const gaps=measured.flatMap(row=>row.gapMs===null?[]:[row.gapMs]).sort((a,b)=>a-b);
            metrics.push({...prefix,warmupMs:warmup,n:gaps.length,total:expected.length,rejected:paired.rejected.length,
              rafMedianMs:median(rafIntervals),
              rafP95Ms:[...rafIntervals].sort((a,b)=>a-b)[Math.ceil(rafIntervals.length*.95)-1]??null,
              missed:measured.filter(row=>row.gapMs===null).map(({key,duration})=>({key,duration})),
              median:median(gaps),p95:gaps[Math.ceil(gaps.length*.95)-1]??null,max:gaps.at(-1)??null,
              startupMedian:median(measured.flatMap(row=>row.wordStart/rate<.5&&row.gapMs!==null?[row.gapMs]:[])),
              steadyMedian:median(measured.flatMap(row=>row.wordStart/rate>=.5&&row.gapMs!==null?[row.gapMs]:[])),
              droppedFrames:(samples.at(-1)?.droppedFrames??0)-(samples[0]?.droppedFrames??0)});
            writeRows(dir,'words',rows);
            writeRows(dir,'runs',metrics);
            writeRows(dir,'rejected-pairs',rejected);
          }
        }
      }
    }
    const summary:Record<string,unknown>[]=[];
    for(const example of metrics){
      if(summary.some(row=>row.variant===example.variant&&row.appearance===example.appearance&&row.rate===example.rate&&row.arm===example.arm))continue;
      const {variant,appearance,rate,arm}=example;
      const data=rows.filter(row=>row.variant===variant&&row.appearance===appearance&&row.rate===rate&&row.arm===arm);
      const matched=data.flatMap(row=>typeof row.gapMs==='number'?[{time:Number(row.wordStart),error:row.gapMs}]:[]);
      const gaps=matched.map(row=>row.error).sort((a,b)=>a-b);
      const mean=matched.reduce((sum,row)=>sum+row.time,0)/matched.length;
      const variance=matched.reduce((sum,row)=>sum+(row.time-mean)**2,0);
      const uniqueTimes=new Set(matched.map(row=>row.time));
      const span=matched.length?Math.max(...uniqueTimes)-Math.min(...uniqueTimes):0;
      summary.push({variant,appearance,rate,arm,n:gaps.length,median:median(gaps),p95:gaps[Math.ceil(gaps.length*.95)-1]??null,
        max:gaps.at(-1)??null,missedPercent:data.length?(data.length-gaps.length)*100/data.length:null,
        droppedFrames:metrics.filter(row=>row.variant===variant&&row.appearance===appearance&&row.rate===rate&&row.arm===arm)
          .reduce((sum,row)=>sum+Number(row.droppedFrames),0),
        slopeMsPerMinute:variance&&uniqueTimes.size>=10&&span>=10?matched.reduce((sum,row)=>sum+(row.time-mean)*row.error,0)*60/variance:null,
        firstThirdMedian:median(matched.filter(row=>row.time<seconds/3).map(row=>row.error)),
        lastThirdMedian:median(matched.filter(row=>row.time>=seconds*2/3).map(row=>row.error))});
    }
    writeRows(dir,'summary',summary);
  }finally{await browser.close();}
}

void run().catch(error=>{
  writeFileSync(join(dir,'error.txt'),error instanceof Error?error.stack??error.message:String(error));
  process.exitCode=1;
}).finally(()=>{
  writeFileSync(join(dir,'commands.json'),JSON.stringify(commands,null,2));
  console.log(dir);
});
