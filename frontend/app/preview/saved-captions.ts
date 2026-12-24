import { editorSchema, type ClipperMediaItem, type Editor } from '../../../shared/editor';

const storeName='editors';
const mediaStore='workspace';
const exportStore='exports';
export type LocalExport={id:string;name:string;createdAt:number;video:Blob};
export type SavedPreviewVideo={file:File;key:string;duration:number;width:number;height:number;handoffKey?:string};
const chunkSize=4*1024**2;

export async function videoFingerprint(file:File){
  const digests=new Uint8Array(Math.ceil(file.size/chunkSize)*32);
  const parallel=4;
  for(let offset=0;offset<file.size;offset+=parallel*chunkSize){
    const chunks=Array.from({length:Math.min(parallel,Math.ceil((file.size-offset)/chunkSize))},(_,index)=>offset+index*chunkSize);
    await Promise.all(chunks.map(async start=>{
      const chunk=await file.slice(start,start+chunkSize).arrayBuffer();
      digests.set(new Uint8Array(await crypto.subtle.digest('SHA-256',chunk)),start/chunkSize*32);
    }));
  }
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',digests));
  return 'v1:'+Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function accessPreviewStore(store:string,key:string|IDBKeyRange,value?:unknown,update?:(current:unknown)=>unknown):Promise<unknown>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('captionroom-local-captions',3);
    request.onupgradeneeded=()=>{
      for(const name of [storeName,mediaStore,exportStore]) if(!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error('Local caption storage is blocked by another tab.'));
  });
  try{
    return await new Promise((resolve,reject)=>{
      const transaction=db.transaction(store,value===undefined&&!update?'readonly':'readwrite');
      const records=transaction.objectStore(store);
      const request=typeof key!=='string'?records.getAll(key):value===undefined?records.get(key):value===null?records.delete(key):records.put(value,key);
      if(update && typeof key==='string') request.onsuccess=()=>{
        try {
          const next=update(request.result);
          if(next!==undefined) records.put(next,key);
        } catch(error){
          reject(error);
          transaction.abort();
        }
      };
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

export type ClipperAsset={id:string;kind:ClipperMediaItem['kind'];duration:number;file:File;favorite?:boolean;stockId?:string};
const assetPrefix='clipper-asset:';
export async function saveClipperAsset(asset:ClipperAsset){
  await accessPreviewStore(mediaStore,assetPrefix+asset.id,asset);
}
export async function listClipperAssets(){
  return await accessPreviewStore(mediaStore,IDBKeyRange.bound(assetPrefix,assetPrefix+'\uffff')) as ClipperAsset[];
}
export async function loadClipperMediaFiles(editor:Editor){
  return Promise.all((editor.clipperMedia??[]).map(async item=>{
    const asset=await accessPreviewStore(mediaStore,assetPrefix+item.assetId) as ClipperAsset|undefined;
    if(!asset?.file) throw new Error('Re-attach the media file “'+item.name+'” in Clipper.');
    return {id:item.id,kind:item.kind,blob:asset.file};
  }));
}

export async function loadPreviewVideo(scope='active'){
  return await accessPreviewStore(mediaStore,scope) as SavedPreviewVideo|'empty'|undefined;
}

export async function savePreviewVideo(video:SavedPreviewVideo|'empty'|null,scope='active'){
  if(video && video!=='empty' && typeof navigator!=='undefined' && navigator.storage?.persist){
    void navigator.storage.persist().catch(()=>{});
  }
  await accessPreviewStore(mediaStore,scope,video);
}

export async function saveLocalProjectEdit(scope:string){
  await accessPreviewStore(mediaStore,scope+':edited',Date.now());
}

export async function loadLocalProjectEdit(scope:string){
  return await accessPreviewStore(mediaStore,scope+':edited') as number|undefined;
}

export async function saveLocalExport(owner:string,name:string,video:Blob){
  const id=crypto.randomUUID();
  await accessPreviewStore(exportStore,owner+':'+id,{id,name,video,createdAt:Date.now()} satisfies LocalExport);
}

export async function listLocalExports(owner:string){
  const exports=await accessPreviewStore(exportStore,IDBKeyRange.bound(owner+':',owner+':\uffff')) as LocalExport[];
  return exports.sort((a,b)=>b.createdAt-a.createdAt);
}

export interface PersistedClipperClip {
  id: string;
  title: string;
  start: number;
  end: number;
  score?: number;
  reason?: string;
  source: 'suggested' | 'manual';
  thumbnailDataUrl?: string;
  favorite?: boolean;
  subtitleStatus: 'none' | 'generating' | 'ready' | 'stale' | 'error';
  subtitleError?: string;
  editor?: Editor;
  editedInCaptioner?: boolean;
  subtitleRange?: { start: number; end: number };
  mediaStart?: number;
  faceFollow?: { start: number; end: number; points: import('../../../shared/clipper-framing').FacePoint[] };
}

export interface PersistedClipperSession {
  version: 1;
  updatedAt: number;
  sourceKind: 'local' | 'youtube';
  localFile?: File;
  localName?: string;
  projectName?: string;
  localDuration?: number;
  localWidth?: number;
  localHeight?: number;
  sourceThumbnail?: string;
  youtubeData?: {
    videoId: string;
    title: string;
    author: string;
    thumbnailUrl: string;
    duration: number | null;
    transcriptAvailable: boolean;
    transcriptLanguage?: string;
    note?: string;
  };
  cues: Array<{ start: number; end: number; text: string; words?: Array<{ start: number; end: number; text: string }> }>;
  clips: PersistedClipperClip[];
  selectedIds: string[];
  activeId: string | null;
  setup: {
    language: 'auto' | 'en' | 'hi';
    writingSystem: 'roman' | 'devanagari';
    clipLength: 'auto' | 'under30' | '30to60' | '60to90';
    clipCount: 'auto' | 3 | 4 | 5 | 8;
    aspectRatio: '9:16' | '1:1' | '16:9';
    templateName: string;
  };
}

const clipperSessionKey = 'captionroom-clipper-session-v1';

export async function saveClipperSession(session: PersistedClipperSession | null) {
  try {
    await accessPreviewStore(mediaStore, clipperSessionKey, session);
  } catch (problem) {
    if (!(problem instanceof DOMException) || problem.name !== 'QuotaExceededError' || !session?.localFile || !session.youtubeData) {
      throw problem;
    }
    await accessPreviewStore(mediaStore, clipperSessionKey, { ...session, sourceKind: 'youtube', localFile: undefined });
  }
}

export async function loadClipperSession(): Promise<PersistedClipperSession | undefined> {
  return (await accessPreviewStore(mediaStore, clipperSessionKey)) as PersistedClipperSession | undefined;
}

/**
 * Syncs an edited Captioner draft back into the matching clip inside the saved Clipper session
 * so returning to /clipper and batch downloading uses the edited captions and template.
 */
async function updateClipperClips(clipId:string, update:(clips:PersistedClipperClip[])=>PersistedClipperClip[]){
  await accessPreviewStore(mediaStore,clipperSessionKey,undefined,current=>{
    const session=current as PersistedClipperSession|undefined;
    if(!session?.clips.some(clip=>clip.id===clipId)) throw new Error('This clip is no longer in the local Clipper draft.');
    return {...session,updatedAt:Date.now(),clips:update(session.clips)};
  });
}

export async function syncClipperClipEditor(clipId: string, editor: Editor) {
  await updateClipperClips(clipId,clips=>clips.map(clip =>
    clip.id === clipId
      ? {
          ...clip,
          editor,
          editedInCaptioner: true,
          subtitleStatus: editor.captions.length ? ('ready' as const) : ('none' as const),
          subtitleError: undefined,
          subtitleRange: { start: clip.start, end: clip.end },
          mediaStart: editor.clipperMedia?.length ? clip.start : undefined,
        }
      : clip,
  ));
}

export async function applyClipperTemplateToAll(clipId:string,source:Pick<Editor,'style'|'builtInTemplate'>){
  const previous=new Map<string,Editor|undefined>();
  await updateClipperClips(clipId,clips=>clips.map(clip=>{
    if(clip.id===clipId) return clip;
    previous.set(clip.id,clip.editor);
    return {...clip,editor:{...clip.editor,captions:clip.editor?.captions??[],...source}};
  }));
  return {
    count:previous.size,
    undo:()=>updateClipperClips(clipId,clips=>clips.map(clip=>{
      if(!previous.has(clip.id) || !clip.editor ||
        JSON.stringify(clip.editor.style)!==JSON.stringify(source.style) ||
        clip.editor.builtInTemplate!==source.builtInTemplate) return clip;
      const before=previous.get(clip.id);
      return {...clip,editor:before
        ? {...clip.editor,style:before.style,builtInTemplate:before.builtInTemplate}
        : clip.editor.captions.length ? clip.editor : undefined};
    })),
  };
}
