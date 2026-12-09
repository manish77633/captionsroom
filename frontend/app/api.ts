import {tabApiUrl} from './tab-session';
let accountSeen=false;
export function hasSeenAccount() {
  try { return accountSeen || sessionStorage.getItem('captionroom.account-seen')==='1'; }
  catch { return accountSeen; }
}
let refresh:Promise<Response>|undefined;
export class ApiError extends Error {
  constructor(message:string, readonly status:number) { super(message); }
}
export function api<T=Record<string,never>>(path:string,method='GET',body?:unknown):Promise<T> {
  return accountRequest<T>(path,{method,headers:body===undefined?undefined:{'Content-Type':'application/json'},
    body:body===undefined?undefined:JSON.stringify(body)});
}
export async function accountRequest<T>(path:string,init:RequestInit):Promise<T> {
  const options={...init,cache:'no-store' as const};
  const url=await tabApiUrl(path);
  let response=await fetch(url,options);
  if(response.status===401 && !path.startsWith('/auth/')) {
    refresh ??= tabApiUrl('/auth/refresh').then(url=>fetch(url,{method:'POST'})).finally(()=>{refresh=undefined;});
    if((await refresh).ok) response=await fetch(url,options);
  }
  const data=await response.json().catch(()=>({error:'Service unavailable'}));
  if(path==='/account'||path==='/auth/login'||path==='/auth/signup'||path==='/auth/logout'){
    if(path==='/account'&&response.status===401) accountSeen=false;
    if(response.ok) accountSeen=path!=='/auth/logout';
    try {
      if(response.ok || (path==='/account'&&response.status===401)) {
        if(accountSeen) sessionStorage.setItem('captionroom.account-seen','1');
        else sessionStorage.removeItem('captionroom.account-seen');
      }
    } catch {}
  }
  if(!response.ok) throw new ApiError(data.error || 'Request failed',response.status);
  return data as T;
}
export async function openAccountDownload(path:string) {
  await api('/account');
  window.location.assign(await tabApiUrl(path));
}
export const message=(e:unknown)=>e instanceof Error ? e.message : 'Request failed';
export function time(value=0){
  const centiseconds=Math.round(value*100);
  return String(Math.floor(centiseconds/6000)).padStart(2,'0')+':'+((centiseconds%6000)/100).toFixed(2).padStart(5,'0');
}
function putVideoPart(url:string,data:Blob,type:string|undefined,signal:AbortSignal,onProgress:(bytes:number)=>void) {
  return new Promise<string|null>((resolve,reject)=>{
    signal.throwIfAborted();
    const xhr=new XMLHttpRequest();
    xhr.open('PUT',url);
    xhr.timeout=120_000;
    if(type) xhr.setRequestHeader('Content-Type',type);
    xhr.upload.onprogress=e=>onProgress(Math.min(data.size,e.loaded));
    xhr.onload=()=>{
      if (xhr.status<200 || xhr.status>=300) {
        reject(new Error('Storage rejected the upload (HTTP '+xhr.status+')'));
        return;
      }
      onProgress(data.size);
      resolve(xhr.getResponseHeader('ETag'));
    };
    xhr.onerror=()=>reject(new Error('Upload connection failed'));
    xhr.ontimeout=()=>reject(new Error('Upload timed out'));
    xhr.onabort=()=>reject(new DOMException('Upload cancelled','AbortError'));
    xhr.onloadend=()=>signal.removeEventListener('abort',abort);
    const abort=()=>xhr.abort();
    signal.addEventListener('abort',abort,{once:true});
    xhr.send(data);
    if(signal.aborted) abort();
  });
}

type UploadPlan={uploadToken?:string}&(
  {method:'single';url:string} |
  {method:'multipart';partSize:number;parts:{partNumber:number;url:string}[]}
);

export async function uploadProjectVideo(path:string,file:File,mime:string,signal:AbortSignal,onProgress:(pct:number)=>void) {
  signal.throwIfAborted();
  const plan=await api<UploadPlan>(path+'/upload','POST',{mime,bytes:file.size});
  const uploadToken=plan.uploadToken;
  const transfer=new AbortController();
  const cancel=()=>transfer.abort(signal.reason);
  if(signal.aborted) cancel();
  signal.addEventListener('abort',cancel,{once:true});
  let transferred=false;
  try {
    if(plan.method==='single') {
      await putVideoPart(plan.url,file,mime,transfer.signal,bytes=>onProgress(Math.round(100*bytes/file.size)));
      signal.throwIfAborted();
      transferred=true;
      return await api(path+'/upload/complete','POST',uploadToken?{uploadToken}:undefined);
    }
    const {parts,partSize}=plan;
    const completed:{partNumber:number;etag:string}[]=[];
    const loaded=Array.from({length:parts.length},()=>0);
    let next=0;
    async function transferParts(){
      for(let index=next++;index<parts.length;index=next++){
        const part=parts[index];
        const start=(part.partNumber-1)*partSize;
        const data=file.slice(start,start+partSize);
        let etag:string|null=null;
        for(let attempt=0;attempt<3;attempt++){
          try {
            etag=await putVideoPart(part.url,data,undefined,transfer.signal,bytes=>{
              loaded[index]=bytes;
              onProgress(Math.round(100*loaded.reduce((sum,value)=>sum+value,0)/file.size));
            });
            break;
          } catch(error) {
            if(transfer.signal.aborted || attempt===2) throw error;
          }
        }
        if(!etag) throw new Error('Storage did not expose the part ETag. Check the R2 CORS configuration.');
        completed.push({partNumber:part.partNumber,etag});
      }
    }
    await Promise.all(Array.from({length:Math.min(3,parts.length)},transferParts));
    signal.throwIfAborted();
    transferred=true;
    return await api(path+'/upload/complete','POST',{uploadToken,parts:completed.sort((a,b)=>a.partNumber-b.partNumber)});
  } finally {
    signal.removeEventListener('abort',cancel);
    transfer.abort();
    if(!transferred) await api(path+'/upload/abort','POST',uploadToken?{uploadToken}:undefined).catch(()=>{});
  }
}

