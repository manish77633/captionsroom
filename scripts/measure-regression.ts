import { spawnSync } from 'node:child_process';
import { existsSync,readdirSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { environment,measurementDirectory,writeRows } from './measure-kit.ts';

const dir=measurementDirectory('regression');
const env={...process.env,TEST_FFMPEG_PATH:process.env.FFMPEG_PATH,TEST_FFPROBE_PATH:process.env.FFPROBE_PATH};
const commands=[
  {name:'tsc',command:'npm run check'},
  {name:'lint',command:'npm run lint'},
  {name:'vitest',command:'npm test'},
  {name:'python',command:process.platform==='win32'
    ?'.venv-whisperx\\Scripts\\python.exe -m unittest discover -s worker -p test_align_local.py'
    :'.venv-whisperx/bin/python -m unittest discover -s worker -p test_align_local.py'},
  {name:'diff-stat',command:'git diff --stat'},
];
writeRows(dir,'environment',[environment()]);
const files=existsSync('measure/in')?readdirSync('measure/in'):[];
writeRows(dir,'inputs',['clip.mp4','deepgram_raw.json','labels.csv'].map(file=>({file,present:files.includes(file)}))
  .concat([{file:'high-speed recording',present:files.some(file=>/^(photon|high-speed)\./i.test(file))}]));
const rows=commands.map(({name,command})=>{
  const result=spawnSync(command,{env,shell:true,encoding:'utf8'});
  const log=join(dir,name+'.log');
  writeFileSync(log,[result.stdout,result.stderr,result.error?.stack].filter(Boolean).join('\n'));
  return {name,command,status:result.status,log};
});
writeRows(dir,'results',rows);
console.log(dir);
if(rows.some(row=>row.status!==0)) process.exitCode=1;
