import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { defaultStyle, language, type Caption } from '../shared/editor.ts';
import { DeepgramProvider } from '../worker/src/deepgram.ts';
import { transcriptionAudio, videoInputOptions } from '../worker/src/media.ts';
import { environment,measurementDirectory,writeRows } from './measure-kit.ts';
import { existsSync } from 'node:fs';

type Onset={text:string;start:number;end?:number;confidence?:number;score?:number};
type Capture={runs:Record<string,Onset[]>};
type Probe={format:{duration:string};streams:Array<{codec_type:string;start_time?:string;r_frame_rate?:string;avg_frame_rate?:string}>};

async function capture(video:string,output:string,spoken='Hindi',evidence?:string){
  const key=process.env.DEEPGRAM_API_KEY;
  if(!key) throw new Error('Set DEEPGRAM_API_KEY in the private .env.preview file.');
  const preferences=language.parse({spoken,script:'original'});
  const directory=mkdtempSync(join(tmpdir(),'kalakar-onsets-'));
  const ffmpeg=process.env.FFMPEG_PATH||'ffmpeg';
  const ffprobe=process.env.FFPROBE_PATH||'ffprobe';
  try{
    const rawProbe=execFileSync(ffprobe,['-v','error','-show_streams','-show_format','-of','json',video],{encoding:'utf8'});
    const probe:Probe=JSON.parse(rawProbe);
    if(evidence)writeFileSync(join(evidence,'ffprobe.json'),rawProbe);
    const duration=Number(probe.format.duration);
    if(!Number.isFinite(duration)||duration<=0||duration>900||!probe.streams.some(stream=>stream.codec_type==='audio')){
      throw new Error('Choose a media file with an audio track and a duration up to 15 minutes.');
    }
    const provider=new DeepgramProvider(key);
    const runs:Capture['runs']={};
    const providerWords:Capture['runs']={};
    let wavCaptions:Caption[]=[];
    for(const [name,lossless] of [['deepgram-mp3',false],['deepgram-wav',true]] as const){
      const audio=transcriptionAudio(lossless);
      const path=join(directory,audio.name);
      execFileSync(ffmpeg,['-nostdin','-v','error',...videoInputOptions,'-i',video,...audio.args,'-t',String(duration),path]);
      const result=await provider.transcribe(path,duration,preferences,AbortSignal.timeout(90_000),(words,raw)=>{
        providerWords[name]=words.map(({word,start,end,confidence})=>({text:word,start,end,confidence}));
        if(evidence)writeFileSync(join(evidence,name+'-raw.json'),JSON.stringify(raw,null,2));
      });
      runs[name]=result.captions.flatMap(cue=>cue.words??[]);
      if(lossless) wavCaptions=result.captions;
    }
    if(!wavCaptions.length) throw new Error('Deepgram found no timed captions in the WAV capture.');
    const editor=join(directory,'editor.json');
    writeFileSync(editor,JSON.stringify({duration,style:defaultStyle,captions:wavCaptions}));
    const python=resolve(process.env.LOCAL_ALIGNMENT_PYTHON||(process.platform==='win32'
      ?'.venv-whisperx/Scripts/python.exe':'.venv-whisperx/bin/python'));
    const code=spoken==='Hindi'?'hi':spoken==='English'?'en':'auto';
    for(const mode of ['direct','fallback']){
      const aligned=join(directory,mode+'.json');
      const decisions=join(directory,mode+'-decisions.json');
      try{
        execFileSync(python,[resolve('worker/align-local.py'),join(directory,'audio.wav'),editor,aligned,
          code,process.env.LOCAL_ALIGNMENT_MODEL||'small',mode,...(evidence?[decisions]:[])],{
          stdio:'pipe',timeout:165_000,env:{...process.env,PYTHONIOENCODING:'utf-8'},
        });
      }catch{
        throw new Error(`The ${mode} alignment process failed. Check the local WhisperX installation and models.`);
      }
      const rows:(Onset[]|null)[]=JSON.parse(readFileSync(aligned,'utf8'));
      runs[mode]=rows.flatMap(words=>words??[]);
      if(evidence)writeRows(evidence,mode+'-decisions',JSON.parse(readFileSync(decisions,'utf8')));
    }
    writeFileSync(output,JSON.stringify({spoken,probe,runs,providerWords},null,2)+'\n',{flag:'wx'});
    if(evidence)writeFileSync(join(evidence,'editor.json'),JSON.stringify({style:defaultStyle,captions:wavCaptions},null,2));
    console.log('Captured words in '+output);
  } finally {
    rmSync(directory,{recursive:true,force:true});
  }
}

function labelsFromCsv(path:string){
  const [header,...lines]=readFileSync(path,'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/);
  const indexed=header==='word_index,text,onset_s'||header==='word_index,text,onset_s,end_s';
  if(!indexed&&header!=='word,start'&&header!=='word,start,end') throw new Error('Use the CSV header word_index,text,onset_s or word,start,end.');
  const labels=lines.filter(line=>line.trim()).map((line,index)=>{
    const row=/^(?:"((?:[^"]|"")*)"|([^,"]+)),([^,]+)(?:,([^,]+))?$/.exec(indexed?line.replace(/^\d+,/,''):line);
    if(!row) throw new Error('Invalid CSV row '+(index+2));
    const text=(row[1]?.replaceAll('""','"')??row[2]).trim();
    const start=Number(row[3]);
    const end=row[4]===undefined?undefined:Number(row[4]);
    if(!text||!row[3].trim()||!Number.isFinite(start)||start<0||
      (end!==undefined&&(!Number.isFinite(end)||end<=start))) throw new Error('Invalid label on row '+(index+2));
    return {text,start,end};
  });
  if(!labels.length||labels.some((label,index)=>index>0&&label.start<=labels[index-1].start)){
    throw new Error('List word labels in strictly increasing start order.');
  }
  return labels;
}

const token=(text:string)=>text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
const rounded=(value:number)=>Math.round(value*10)/10;

function matchWords(reference:Onset[],words:Onset[]){
  const columns=words.length+1;
  const trace=new Uint8Array((reference.length+1)*columns);
  const tokens=words.map(word=>token(word.text));
  const reward=reference.length+1;
  let previous=new Float64Array(columns);
  let current=new Float64Array(columns);
  for(let i=1;i<=reference.length;i++){
    const word=reference[i-1];
    const key=token(word.text);
    for(let j=1;j<columns;j++){
      const offset=i*columns+j;
      const distance=Math.abs(word.start-words[j-1].start);
      const match=key&&key===tokens[j-1]&&distance<=.75?previous[j-1]+reward-distance:-1;
      if(match>=previous[j]&&match>=current[j-1]){
        current[j]=match;
        trace[offset]=1;
      }else if(previous[j]>=current[j-1]){
        current[j]=previous[j];
        trace[offset]=2;
      }else{
        current[j]=current[j-1];
      }
    }
    [previous,current]=[current,previous];
  }
  const matches=new Map<number,number>();
  let i=reference.length,j=words.length;
  while(i&&j){
    const direction=trace[i*columns+j];
    if(direction===1){matches.set(--i,--j);}
    else if(direction===2)i--;
    else j--;
  }
  return matches;
}

function summarize(points:{time:number;error:number}[]){
  if(!points.length) return {count:0};
  const signed=points.map(point=>point.error).sort((a,b)=>a-b);
  const absolute=signed.map(Math.abs).sort((a,b)=>a-b);
  const middle=Math.floor(signed.length/2);
  const median=signed.length%2?signed[middle]:(signed[middle-1]+signed[middle])/2;
  const medianAbsolute=absolute.length%2?absolute[middle]:(absolute[middle-1]+absolute[middle])/2;
  const meanTime=points.reduce((sum,point)=>sum+point.time,0)/points.length;
  const variance=points.reduce((sum,point)=>sum+(point.time-meanTime)**2,0);
  return {count:points.length,medianSignedMs:rounded(median),medianAbsoluteMs:rounded(medianAbsolute),
    meanSignedMs:rounded(signed.reduce((sum,value)=>sum+value,0)/signed.length),
    p95AbsoluteMs:rounded(absolute[Math.ceil(.95*points.length)-1]),
    maxAbsoluteMs:rounded(absolute.at(-1)!),
    driftMsPerSecond:variance?rounded(points.reduce((sum,point)=>sum+(point.time-meanTime)*point.error,0)/variance):null};
}

function report(labelFile:string,captureFile:string,evidence?:string){
  const labels=labelsFromCsv(labelFile);
  const {runs}:Capture=JSON.parse(readFileSync(captureFile,'utf8'));
  const results=Object.fromEntries(Object.entries(runs).map(([name,words])=>{
    const matched:{time:number;error:number;duration?:number}[]=[];
    const missing:Onset[]=[];
    const matches=matchWords(labels,words);
    const used=new Set(matches.values());
    for(const [index,label] of labels.entries()){
      const best=matches.get(index);
      if(best===undefined){missing.push(label);continue;}
      matched.push({time:label.start,error:(words[best].start-label.start)*1000,
        duration:label.end===undefined?undefined:label.end-label.start});
    }
    const span=labels.at(-1)!.start-labels[0].start;
    const stats=summarize(matched);
    return [name,{...stats,driftMsPerMinute:stats.driftMsPerSecond==null?null:stats.driftMsPerSecond*60,
      firstThirdMedian:summarize(matched.filter(point=>point.time<labels[0].start+span/3)).medianSignedMs??null,
      lastThirdMedian:summarize(matched.filter(point=>point.time>=labels[0].start+span*2/3)).medianSignedMs??null,
      missed:missing.length,
      missedPercent:rounded(missing.length/labels.length*100),missing,
      unmatchedSourceWords:words.filter((_,index)=>!used.has(index)),
      byDuration:{
        under80ms:summarize(matched.filter(point=>point.duration!==undefined&&point.duration<.08)),
        from80to200ms:summarize(matched.filter(point=>point.duration!==undefined&&point.duration>=.08&&point.duration<=.2)),
        over200ms:summarize(matched.filter(point=>point.duration!==undefined&&point.duration>.2)),
      },
      wordErrors:matched.map(({time,error})=>({labelStart:time,signedErrorMs:rounded(error)})),
    }];
  }));
  if(evidence)writeRows(evidence,'label-report',Object.entries(results).map(([source,row])=>({source,...row})));
  console.log(JSON.stringify({labeledWords:labels.length,runs:results},null,2));
}

async function measure(video:string,spoken:string,labels?:string){
  const dir=measurementDirectory('gap1');
  writeRows(dir,'environment',[environment()]);
  writeFileSync(join(dir,'commands.json'),JSON.stringify([process.argv,['ffprobe','-v','error','-show_streams','-show_format','-of','json',video]],null,2));
  try{
    if(!existsSync(video)){
      writeRows(dir,'not-measured',[{step:'Source facts and Gap 1',reason:`Missing ${video}`}]);
      return;
    }
    const file=join(dir,'capture.json');
    await capture(resolve(video),file,spoken,dir);
    const {runs,probe}:Capture&{probe:Probe}=JSON.parse(readFileSync(file,'utf8'));
    writeRows(dir,'streams',probe.streams.map(stream=>({...stream,
      frameRateMismatch:stream.codec_type==='video'?stream.r_frame_rate!==stream.avg_frame_rate:null,
    })));
    const reference=runs['deepgram-wav'];
    const comparison=reference.map((word,index):Record<string,unknown>=>({index,text:word.text,wavStart:word.start}));
    const unmatched:Record<string,unknown>[]=[];
    for(const [source,words] of Object.entries(runs)){
      const matches=matchWords(reference,words);
      const used=new Set(matches.values());
      for(const [index,word] of reference.entries()){
        const found=matches.get(index);
        comparison[index][source]=found===undefined?'absent':words[found].start;
        comparison[index][source+' delta ms']=found===undefined?null:rounded((words[found].start-word.start)*1000);
      }
      unmatched.push(...words.flatMap((row,index)=>used.has(index)?[]:[{source,...row}]));
      writeRows(dir,source,words.map(word=>({...word})));
    }
    writeRows(dir,'comparison',comparison);
    writeRows(dir,'unmatched',unmatched);
    if(labels&&existsSync(labels)) report(labels,file,dir);
    else writeRows(dir,'not-measured',[{step:'Gap 1 absolute error',reason:'No hand-labeled CSV provided'}]);
  }catch(error){
    writeFileSync(join(dir,'error.txt'),error instanceof Error?error.stack??error.message:String(error));
    process.exitCode=1;
  }finally{ console.log(dir); }
}

async function main(){
  const [command,first,second,spoken]=process.argv.slice(2);
  if(command==='capture'&&first&&second) await capture(resolve(first),resolve(second),spoken);
  else if(command==='report'&&first&&second) report(first,second);
  else if(command==='measure') await measure(first??'measure/in/clip.mp4',second??'Hindi',spoken??'measure/in/labels.csv');
  else throw new Error('Usage: gap1-onsets.ts capture <video> <capture.json> [Hindi|English|mixed Hindi-English] OR report <labels.csv> <capture.json>');
}

void main().catch(error=>{
  // API and subprocess errors can contain headers or private transcript text.
  console.error(error instanceof Error&&error.constructor===Error&&!(error as {status?:number}).status
    ?error.message:'Timing diagnostics failed. Check the local options and provider configuration.');
  process.exitCode=1;
});
