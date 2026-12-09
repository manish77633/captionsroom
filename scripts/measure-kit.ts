import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { arch, cpus, platform, release } from 'node:os';
import { join } from 'node:path';

export function measurementDirectory(step:string){
  const dir=join('measure','out',new Date().toISOString().replaceAll(':','-')+'-'+step);
  mkdirSync(dir,{recursive:true});
  return dir;
}

export function environment(browser?:string){
  const version=(command:string,args:string[])=>{
    try{return execFileSync(command,args,{encoding:'utf8'}).trim().split(/\r?\n/)[0];}
    catch(error){return error instanceof Error?error.message:String(error);}
  };
  return {os:`${platform()} ${release()} ${arch()}`,cpu:cpus()[0]?.model,node:process.version,
    ffmpeg:version(process.env.FFMPEG_PATH||'ffmpeg',['-version']),
    gitCommit:version('git',['rev-parse','HEAD']),browser:browser??null,displayHz:null};
}

export function writeRows(dir:string,name:string,rows:Record<string,unknown>[]){
  writeFileSync(join(dir,name+'.json'),JSON.stringify(rows,null,2)+'\n');
  const keys=[...new Set(rows.flatMap(Object.keys))];
  const cell=(value:unknown)=>'"'+(value==null?'':typeof value==='object'?JSON.stringify(value):String(value)).replaceAll('"','""')+'"';
  writeFileSync(join(dir,name+'.csv'),[keys.map(cell).join(','),...rows.map(row=>keys.map(key=>cell(row[key])).join(','))].join('\n')+'\n');
}
