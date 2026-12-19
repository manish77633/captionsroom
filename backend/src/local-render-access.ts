import {randomBytes} from 'node:crypto';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const directory=fileURLToPath(new URL('../../storage/',import.meta.url));
const accessPath=(port:number)=>fileURLToPath(new URL('../../storage/local-render-access-'+port,import.meta.url));
export const localRenderAccessHeader='x-captionroom-render-access';

export async function startLocalRenderAccess(port:number){
  const keyPath=accessPath(port);
  const token=randomBytes(32).toString('hex');
  await mkdir(directory,{recursive:true});
  const temporary=keyPath+'.'+process.pid;
  await writeFile(temporary,token,{mode:0o600});
  await rename(temporary,keyPath);
  return token;
}

export async function readLocalRenderAccess(port:number){
  return readFile(accessPath(port),'utf8');
}
