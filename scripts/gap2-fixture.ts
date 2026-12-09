import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultStyle,editorSchema } from '../shared/editor.ts';
import { environment,measurementDirectory,writeRows } from './measure-kit.ts';

const dir=measurementDirectory('gap2-fixture');
const ffmpeg=process.env.FFMPEG_PATH||'ffmpeg';
const commands:string[][]=[];
try{
  const captions=Array.from({length:6},(_,cue)=>{
    const words=Array.from({length:4},(_,index)=>{
      const start=cue+index*.25+.05;
      return {text:`W${cue*4+index+1}`,start,end:start+.17};
    });
    return {id:String(cue),text:words.map(word=>word.text).join(' '),start:words[0].start,
      end:words.at(-1)!.end,timingSource:'manual',words};
  });
  const editor=editorSchema.parse({style:{...defaultStyle,appearance:'phrase',highlightColor:'#00ff00'},captions});
  writeFileSync(join(dir,'editor.json'),JSON.stringify(editor,null,2));
  writeRows(dir,'environment',[environment()]);
  writeRows(dir,'scheduled-words',captions.flatMap(cue=>cue.words.map(word=>({cue:cue.id,...word}))));
  for(const fps of [30,60]){
    const args=['-nostdin','-v','error','-f','lavfi','-i',`color=black:size=180x320:rate=${fps}`,
      '-f','lavfi','-i','anullsrc=r=48000:cl=mono','-t','6','-c:v','libx264','-threads','2',
      '-pix_fmt','yuv420p','-c:a','aac',join(dir,`source-${fps}.mp4`)];
    commands.push([ffmpeg,...args]);
    execFileSync(ffmpeg,args);
  }
}catch(error){
  writeFileSync(join(dir,'error.txt'),error instanceof Error?error.stack??error.message:String(error));
  process.exitCode=1;
}finally{
  writeFileSync(join(dir,'commands.json'),JSON.stringify(commands,null,2));
  console.log(dir);
}
