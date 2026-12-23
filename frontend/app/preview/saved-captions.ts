import { editorSchema, type Editor } from '../../../shared/editor';

const storeName='editors';
const mediaStore='workspace';
const exportStore='exports';
export type LocalExport={id:string;name:string;createdAt:number;video:Blob};
export type SavedPreviewVideo={file:File;key:string;duration:number;width:number;height:number};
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

async function accessPreviewStore(store:string,key:string|IDBKeyRange,value?:unknown):Promise<unknown>{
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
      const transaction=db.transaction(store,value===undefined?'readonly':'readwrite');
      const records=transaction.objectStore(store);
      const request=typeof key!=='string'?records.getAll(key):value===undefined?records.get(key):value===null?records.delete(key):records.put(value,key);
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

export async function loadPreviewVideo(scope='active'){
  return await accessPreviewStore(mediaStore,scope) as SavedPreviewVideo|'empty'|undefined;
}

export async function savePreviewVideo(video:SavedPreviewVideo|'empty'|null,scope='active'){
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
export async function syncClipperClipEditor(clipId: string, editor: Editor) {
  const session = await loadClipperSession();
  if (!session) return;
  const idx = session.clips.findIndex(c => c.id === clipId);
  if (idx < 0) return;
  const updatedClips = session.clips.map(clip =>
    clip.id === clipId
      ? {
          ...clip,
          editor,
          editedInCaptioner: true,
          subtitleStatus: editor.captions.length ? ('ready' as const) : ('none' as const),
          subtitleError: undefined,
          subtitleRange: { start: clip.start, end: clip.end },
        }
      : clip,
  );
  await saveClipperSession({ ...session, updatedAt: Date.now(), clips: updatedClips });
}
