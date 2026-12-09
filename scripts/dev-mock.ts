import {spawn} from 'node:child_process';
import {resolve} from 'node:path';

const host='127.0.0.1';
const front=process.env.MOCK_FRONTEND_PORT ?? '3000';
const api=process.env.MOCK_API_PORT ?? '5000';
const media=process.env.MOCK_RENDER_PORT ?? '5001';
const frontendUrl='http://localhost:'+front;
const common={...process.env,NODE_ENV:'development',CAPTIONROOM_ADAPTER_MODE:'mock',
  ACCOUNT_PREVIEW_PORT:api,ACCOUNT_PREVIEW_FRONTEND_URL:frontendUrl,
  ACCOUNT_PREVIEW_DB:process.env.MOCK_DB_NAME ?? 'captionroom_mock',
  MOCK_MONGODB_URI:process.env.MOCK_MONGODB_URI ?? 'mongodb://127.0.0.1:27017',
  API_ORIGIN:'http://'+host+':'+api,LOCAL_PREVIEW_PORT:media,LOCAL_PREVIEW_ORIGINS:frontendUrl};
const cli=resolve('node_modules/tsx/dist/cli.mjs');
const children=[
  spawn(process.execPath,[cli,'backend/src/account-preview.ts'],{env:common,stdio:'inherit'}),
  spawn(process.execPath,['--env-file-if-exists=.env.preview',cli,'backend/src/local-render.ts'],{env:common,stdio:'inherit'}),
  spawn(process.execPath,[resolve('node_modules/next/dist/bin/next'),'dev','--hostname',host,'--port',front],{cwd:resolve('frontend'),env:common,stdio:'inherit'}),
];
let stopping=false;
function stop(code:number){
  if(stopping) return;
  stopping=true;
  process.exitCode=code;
  for(const child of children) if(child.exitCode===null) child.kill();
}
for(const child of children){
  child.on('error',()=>stop(1));
  child.on('exit',code=>stop(code??1));
}
process.once('SIGTERM',()=>stop(0));
process.once('SIGINT',()=>stop(0));
