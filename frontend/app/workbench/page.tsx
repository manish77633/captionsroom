'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef,useState } from 'react';
import { Upload } from 'lucide-react';
import { savePreviewVideo,videoFingerprint } from '../preview/saved-captions';
import { WorkbenchShell } from './shell';

async function metadata(file:File){
  const url=URL.createObjectURL(file);
  const video=document.createElement('video');
  try{
    return await new Promise<{duration:number;width:number;height:number}>((resolve,reject)=>{
      const failure=()=>reject(new Error('Could not read video'));
      const timer=setTimeout(failure,10000);
      video.preload='metadata';
      video.onloadedmetadata=()=>{
        clearTimeout(timer);
        const {duration,videoWidth:width,videoHeight:height}=video;
        if(!Number.isFinite(duration)||duration<=0||!width||!height) return failure();
        resolve({duration,width,height});
      };
      video.onerror=()=>{clearTimeout(timer);failure();};
      video.src=url;
    });
  }finally{
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

export default function Workbench(){
  const router=useRouter();
  const picker=useRef<HTMLInputElement>(null);
  const working=useRef(false);
  const [busy,setBusy]=useState(false);
  const [dragging,setDragging]=useState(false);
  const [error,setError]=useState('');

  async function open(files:FileList|null){
    if(!files?.length||working.current) return;
    setError('');
    if(files.length!==1){setError('Choose one video at a time.');return;}
    const file=files[0];
    working.current=true;
    setBusy(true);
    try{
      if(!file.size) throw new Error('The selected video is empty.');
      if(file.size>500*1024**2) throw new Error('The local editor accepts videos up to 500 MiB.');
      if(!/\.(mp4|mov)$/i.test(file.name)||!['video/mp4','video/quicktime',''].includes(file.type))
        throw new Error('Choose an MP4 or MOV video.');
      const header=new TextDecoder().decode(await file.slice(4,8).arrayBuffer());
      if(header!=='ftyp') throw new Error('This file has an unsupported video container.');
      const info=await metadata(file);
      if(info.duration>120) throw new Error('Choose a video that is 2 minutes or shorter.');
      const key=await videoFingerprint(file);
      await savePreviewVideo({file,key,...info});
      router.push('/preview');
    }catch(problem){
      setError(problem instanceof Error?problem.message:'Could not open video.');
    }finally{
      working.current=false;
      setBusy(false);
    }
  }

  return <WorkbenchShell>
    <h1>Video workspace</h1>
    <p>Open a video on this device or try the sample project.</p>
    <section className="studio-upload" data-dragging={dragging} aria-label="Open a video"
      onDragOver={event=>{event.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)}
      onDrop={event=>{event.preventDefault();setDragging(false);void open(event.dataTransfer.files);}}>
      <h2>Drop your video here</h2>
      <p>MP4 or MOV, up to 2 minutes and 500 MiB.</p>
      <input ref={picker} type="file" hidden accept=".mp4,.mov,video/mp4,video/quicktime"
        onChange={event=>{void open(event.target.files);event.target.value='';}}/>
      <button className="studio-action" type="button" disabled={busy} onClick={()=>picker.current?.click()}>
        <Upload size={17} aria-hidden="true"/>{busy?'Opening video…':'Choose video'}
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
    <section className="studio-block studio-demo">
      <video src="/mr-finance-demo.mp4" muted preload="metadata" aria-hidden="true"/>
      <div><h2>Sample project</h2><p>Try subtitle styles and timing on the bundled clip.</p>
        <button className="studio-action" type="button" disabled={busy} onClick={async()=>{
          setError('');setBusy(true);
          try{await savePreviewVideo(null);router.push('/preview');}
          catch{setError('Could not open the sample project.');}
          finally{setBusy(false);}
        }}>Open sample</button>
        <p><Link href="/preview">Resume local editor</Link></p>
      </div>
    </section>
  </WorkbenchShell>;
}
