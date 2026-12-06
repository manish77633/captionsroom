import { editorSchema, type Editor } from '../../../shared/editor';

const storeName='editors';
const mediaStore='workspace';
export type SavedPreviewVideo={file:File;key:string;duration:number;width:number;height:number};
const chunkSize=4*1024**2;

export async function videoFingerprint(file:File){
  const digests=new Uint8Array(Math.ceil(file.size/chunkSize)*32);
  for(let offset=0;offset<file.size;offset+=chunkSize){
    const chunk=await file.slice(offset,offset+chunkSize).arrayBuffer();
    digests.set(new Uint8Array(await crypto.subtle.digest('SHA-256',chunk)),offset/chunkSize*32);
  }
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',digests));
  return 'v1:'+Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function accessPreviewStore(store:string,key:string,value?:unknown):Promise<unknown>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('captionroom-local-captions',2);
    request.onupgradeneeded=()=>{
      for(const name of [storeName,mediaStore]) if(!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error('Local caption storage is blocked by another tab.'));
  });
  try{
    return await new Promise((resolve,reject)=>{
      const transaction=db.transaction(store,value===undefined?'readonly':'readwrite');
      const records=transaction.objectStore(store);
      const request=value===undefined?records.get(key):value===null?records.delete(key):records.put(value,key);
      transaction.oncomplete=()=>resolve(request.result);
      transaction.onabort=()=>reject(transaction.error ?? request.error);
    });
  }finally{db.close();}
}

export async function loadSavedCaptions(key:string,duration:number){
  const result=editorSchema.safeParse(await accessPreviewStore(storeName,key));
  if(result.success && result.data.captions.every(caption=>caption.end<=duration)) return result.data;
}

export async function saveCaptions(key:string,editor:Editor){
  await accessPreviewStore(storeName,key,editor);
}

export async function loadPreviewVideo(){
  return await accessPreviewStore(mediaStore,'active') as SavedPreviewVideo|'empty'|undefined;
}

export async function savePreviewVideo(video:SavedPreviewVideo|'empty'|null){
  await accessPreviewStore(mediaStore,'active',video);
}
