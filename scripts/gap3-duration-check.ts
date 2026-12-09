import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { defaultStyle,type Caption } from '../shared/editor.ts';
import { subtitleFile } from '../shared/subtitles.ts';
import { copyCaptionFonts } from '../worker/src/caption-fonts.ts';
import { renderArguments,videoInputOptions } from '../worker/src/media.ts';
import { environment,measurementDirectory,writeRows } from './measure-kit.ts';

const dir=resolve(measurementDirectory('export-duration'));
const ffmpeg=process.env.FFMPEG_PATH||'ffmpeg';
const ffprobe=process.env.FFPROBE_PATH||'ffprobe';
const commands:string[][]=[];

function run(program:string,args:string[]){
  commands.push([program,...args]);
  return execFileSync(program,args,{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','pipe']});
}

async function main(){
  writeRows(dir,'environment',[environment()]);
  await copyCaptionFonts(dir);
  const rows=[];
  for(const duration of [5,90]){
    const source=`source-${duration}.mp4`;
    const output=`export-${duration}.mp4`;
    run(ffmpeg,['-nostdin','-v','error','-f','lavfi','-i','color=black:size=128x192:rate=30',
      '-f','lavfi','-i','sine=frequency=440','-t',String(duration),'-c:v','libx264','-threads','2','-c:a','aac',source]);
    const captions:Caption[]=[1,duration-1].map((start,index)=>{
      const text='Word'+(index+1);
      return {id:String(index),text,start,end:start+.3,words:[{text,start,end:start+.3}],timingSource:'manual'};
    });
    writeFileSync(join(dir,'captions.ass'),subtitleFile('ass',{style:{...defaultStyle,highlightColor:'#00ff00'},captions},128,192));
    const args=renderArguments(source,128,192,'high',true,false,false,undefined,2);
    args[args.length-1]=output;
    run(ffmpeg,['-nostdin','-v','error',...videoInputOptions,...args]);
    const probeText=run(ffprobe,['-v','error','-show_streams','-show_format','-of','json',output]);
    writeFileSync(join(dir,`probe-${duration}.json`),probeText);
    const probe:{streams:{codec_type:string;duration:string}[]}=JSON.parse(probeText);
    const video=Number(probe.streams.find(stream=>stream.codec_type==='video')?.duration);
    const audio=Number(probe.streams.find(stream=>stream.codec_type==='audio')?.duration);
    if(!Number.isFinite(video)||!Number.isFinite(audio))throw new Error('FFprobe did not return both stream durations.');
    rows.push({sourceSeconds:duration,speed:2,expectedSeconds:duration/2,videoSeconds:video,audioSeconds:audio,
      videoMinusAudioMs:Math.round((video-audio)*1e6)/1000});
  }
  writeRows(dir,'results',rows);
}

void main().catch(error=>{
  const detail=error as {message?:string;stdout?:string;stderr?:string};
  writeFileSync(join(dir,'error.txt'),[detail.message,detail.stdout,detail.stderr].filter(Boolean).join('\n'));
  process.exitCode=1;
}).finally(()=>{
  writeFileSync(join(dir,'commands.json'),JSON.stringify(commands,null,2));
  console.log(dir);
});
