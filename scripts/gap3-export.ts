import { execFileSync } from 'node:child_process';
import { readFileSync,writeFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { defaultStyle,type Caption } from '../shared/editor.ts';
import { subtitleFile } from '../shared/subtitles.ts';
import { copyCaptionFonts } from '../worker/src/caption-fonts.ts';
import { renderArguments,videoInputOptions } from '../worker/src/media.ts';
import { environment,measurementDirectory,writeRows } from './measure-kit.ts';

const dir=resolve(measurementDirectory('gap3-synthetic'));
const ffmpeg=process.env.FFMPEG_PATH||'ffmpeg';
const ffprobe=process.env.FFPROBE_PATH||'ffprobe';
const width=128,height=192;
const words=[1,2.033,3.05,4.1];
const threshold={greenMinimum:130,greenLead:55,minPixels:12};
const commands:string[][]=[];

function command(program:string,args:string[]){
  commands.push([program,...args]);
  return execFileSync(program,args,{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','pipe']});
}

async function run(){
  writeRows(dir,'environment',[environment()]);
  writeFileSync(join(dir,'threshold.json'),JSON.stringify(threshold,null,2));
  await copyCaptionFonts(dir);
  const captions:Caption[]=words.map((start,index)=>{
    const text='Word'+(index+1);
    return {id:String(index),text,start:start-.05,end:start+.28,timingSource:'manual',
      words:[{text,start,end:start+.26}]};
  });
  const editor={captions,style:{...defaultStyle,highlightColor:'#00ff00',appearance:'phrase' as const,size:9,outline:0}};
  writeFileSync(join(dir,'editor.json'),JSON.stringify(editor,null,2));
  writeFileSync(join(dir,'captions.ass'),subtitleFile('ass',editor,width,height));
  const rows=[];
  const summary=[];
  for(const fps of [30,60]){
    for(const speed of [1,2]){
      const source=`source-${fps}-${speed}.mp4`;
      const destination=`render-${fps}-${speed}.mp4`;
      command(ffmpeg,['-nostdin','-v','error','-f','lavfi','-i',`color=black:size=${width}x${height}:rate=${fps/speed}`,
        '-f','lavfi','-i','sine=frequency=440','-t','5','-c:v','libx264','-threads','2','-c:a','aac',source]);
      const args=renderArguments(source,width,height,'high',true,false,false,undefined,speed);
      args[args.length-1]=destination;
      command(ffmpeg,['-nostdin','-v','error',...videoInputOptions,...args]);
      const probe=JSON.parse(command(ffprobe,['-v','error','-show_streams','-show_format','-of','json',destination]));
      writeFileSync(join(dir,`ffprobe-${fps}-${speed}.json`),JSON.stringify(probe,null,2));
      const video=probe.streams.find((stream:{codec_type:string})=>stream.codec_type==='video');
      const [numerator,denominator]=String(video.r_frame_rate).split('/').map(Number);
      if(numerator/denominator!==fps) throw new Error(`Expected ${fps} fps, received ${video.r_frame_rate}`);
      const raw=`frames-${fps}-${speed}.rgb`;
      command(ffmpeg,['-nostdin','-v','error','-i',destination,'-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgb24',raw]);
      const pixels=readFileSync(join(dir,raw));
      const frameSize=width*height*3;
      const highlighted:number[]=[];
      for(let offset=0;offset<pixels.length;offset+=frameSize){
        let count=0;
        for(let i=offset;i<offset+frameSize;i+=3){
          if(pixels[i+1]>=threshold.greenMinimum&&pixels[i+1]-Math.max(pixels[i],pixels[i+2])>=threshold.greenLead) count++;
        }
        if(count>=threshold.minPixels) highlighted.push(offset/frameSize);
      }
      const observed=words.map((start,word)=>{
        const expectedFrame=Math.ceil(start/speed*fps);
        const observedFrame=highlighted.find(frame=>frame>=Math.floor((start-.05)/speed*fps)&&frame<Math.ceil((start+.28)/speed*fps));
        return {fps,speed,word,start,expectedFrame,observedFrame:observedFrame??'absent',
          deltaFrames:observedFrame===undefined?null:observedFrame-expectedFrame};
      });
      rows.push(...observed);
      const deltas=observed.flatMap(row=>row.deltaFrames===null?[]:[row.deltaFrames]).sort((a,b)=>a-b);
      const half=Math.floor(deltas.length/2);
      summary.push({fps,speed,n:deltas.length,missed:observed.length-deltas.length,
        median:deltas.length?(deltas.length%2?deltas[half]:(deltas[half-1]+deltas[half])/2):null,
        p95:deltas[Math.ceil(.95*deltas.length)-1]??null,max:deltas.at(-1)??null,
        nonzero:deltas.filter(delta=>delta!==0).length,videoDuration:probe.streams.find((stream:{codec_type:string})=>stream.codec_type==='video')?.duration,
        audioDuration:probe.streams.find((stream:{codec_type:string})=>stream.codec_type==='audio')?.duration});
    }
  }
  writeRows(dir,'words',rows);
  writeRows(dir,'summary',summary);
}

void run().catch(error=>{
  const detail=error as {message?:string;stdout?:string;stderr?:string};
  writeFileSync(join(dir,'error.txt'),[detail.message,detail.stdout,detail.stderr].filter(Boolean).join('\n'));
  process.exitCode=1;
}).finally(()=>{
  writeFileSync(join(dir,'commands.json'),JSON.stringify(commands,null,2));
  console.log(dir);
});
