import { execFileSync } from 'node:child_process';
import { readFileSync,writeFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { transcriptionAudio,videoInputOptions } from '../worker/src/media.ts';
import { environment,measurementDirectory,writeRows } from './measure-kit.ts';

const dir=measurementDirectory('codec-check');
const ffmpeg=process.env.FFMPEG_PATH||'ffmpeg';
const commands:string[][]=[];
const source=process.argv[2];
const rate=16000;

function run(args:string[]){
  commands.push([ffmpeg,...args]);
  execFileSync(ffmpeg,args,{stdio:['ignore','pipe','pipe']});
}

try{
  if(!source)throw new Error('Usage: gap1-codec-check.ts <source-video>');
  writeRows(dir,'environment',[environment()]);
  const pcm=[];
  for(const lossless of [false,true]){
    const format=transcriptionAudio(lossless);
    const audio=join(dir,format.name);
    run(['-nostdin','-v','error',...videoInputOptions,'-i',resolve(source),...format.args,audio]);
    const samples=join(dir,format.name+'.pcm');
    run(['-nostdin','-v','error','-i',audio,'-f','s16le','-acodec','pcm_s16le',samples]);
    pcm.push(readFileSync(samples));
  }
  const [mp3,wav]=pcm;
  const limit=Math.min(mp3.length,wav.length)/2;
  const maxLag=Math.round(rate*.15);
  if(limit<=maxLag*2)throw new Error('Choose a clip longer than 300 ms.');
  const score=(lag:number,stride:number)=>{
    let cross=0,energyWav=0,energyMp3=0;
    for(let i=maxLag;i<limit-maxLag;i+=stride){
      const a=wav.readInt16LE(i*2),b=mp3.readInt16LE((i+lag)*2);
      cross+=a*b;energyWav+=a*a;energyMp3+=b*b;
    }
    return energyWav&&energyMp3?cross/Math.sqrt(energyWav*energyMp3):-1;
  };
  let bestLag=0,bestScore=-1;
  for(let lag=-maxLag;lag<=maxLag;lag+=4){
    const candidate=score(lag,4);
    if(candidate>bestScore){bestScore=candidate;bestLag=lag;}
  }
  const center=bestLag;
  bestScore=-1;
  for(let lag=Math.max(-maxLag,center-4);lag<=Math.min(maxLag,center+4);lag++){
    const candidate=score(lag,1);
    if(candidate>bestScore){bestScore=candidate;bestLag=lag;}
  }
  if(bestScore<0)throw new Error('No non-silent common interval for correlation.');
  writeRows(dir,'results',[{source,wavSamples:wav.length/2,decodedMp3Samples:mp3.length/2,rate,
    mp3DelaySamples:bestLag,mp3DelayMs:bestLag*1000/rate,correlation:bestScore,searchLimitMs:maxLag*1000/rate}]);
}catch(error){
  writeFileSync(join(dir,'error.txt'),error instanceof Error?error.stack??error.message:String(error));
  process.exitCode=1;
}finally{
  writeFileSync(join(dir,'commands.json'),JSON.stringify(commands,null,2));
  console.log(dir);
}
