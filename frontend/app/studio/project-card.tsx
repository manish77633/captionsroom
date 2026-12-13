'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { EllipsisVertical, Pencil, Trash2 } from 'lucide-react';
import { loadLocalProjectEdit, loadPreviewVideo } from '../preview/saved-captions';
import { VideoPreview } from './video-preview';

type Project = {
  id:string; name:string; updatedAt:string; status:string; thumbnail?:string;
  playback?:string; duration?:number; width?:number; height?:number; bytes?:number;archivedAt?:string;localMedia?:boolean;
};

function sizeLabel(bytes:number) {
  return new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(bytes/1048576)+' MB';
}

export function ProjectCard({project,local,busy,onRename,onDelete}: {
  project:Project;local:boolean;busy:boolean;onRename:()=>void;onDelete:()=>void;
}) {
  const menu=useRef<HTMLDetailsElement>(null);
  const [media,setMedia]=useState<{url?:string;duration?:number;bytes?:number;width?:number;height?:number;edited?:number}>();
  useEffect(()=>{
    if(!local) return;
    let active=true;
    let url:string|undefined;
    void Promise.all([loadPreviewVideo(project.id),loadLocalProjectEdit(project.id)]).then(([saved,edited])=>{
      if(!active) return;
      if(saved && saved!=='empty'){
        url=URL.createObjectURL(saved.file);
        setMedia({url,edited,duration:saved.duration,bytes:saved.file.size,width:saved.width,height:saved.height});
      } else setMedia(undefined);
    }).catch(()=>{if(active)setMedia(undefined);});
    return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[project.id,local]);
  const src=local?media?.url:project.playback;
  const duration=media?.duration ?? project.duration;
  const bytes=media?.bytes ?? project.bytes;
  const width=media?.width ?? project.width;
  const height=media?.height ?? project.height;
  const edited=new Date(Math.max(Date.parse(project.updatedAt),media?.edited ?? 0));
  const when=edited.toDateString()===new Date().toDateString()?'Today':new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'}).format(edited);
  return <article className="desk-video-card">
    <VideoPreview href={'/editor/'+project.id} label={'Open '+project.name} src={src} poster={project.thumbnail} duration={duration}/>
    <div className="desk-video-info">
      <div><h3><Link href={'/editor/'+project.id}>{project.name}</Link></h3>
        <p>Edited {when}{bytes ? ' · '+sizeLabel(bytes):''}{width && height ? ' · '+width+' × '+height:''}</p>
        {project.archivedAt&&<p>Saved draft</p>}
        {!src && !project.thumbnail && <p>{project.localMedia?'Original video needed on this device':project.status}</p>}
      </div>
      <details className="desk-video-options" ref={menu} onKeyDown={event=>{
        if(event.key==='Escape' && menu.current?.open){menu.current.open=false;menu.current.querySelector('summary')?.focus();}
      }} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;}}>
        <summary aria-label={'Options for '+project.name}><EllipsisVertical size={20}/></summary>
        <div className="desk-video-menu">
          {(src || duration) && <Link href={'/editor/'+project.id+'#export'}>Export video</Link>}
          <button type="button" disabled={busy} onClick={()=>{if(menu.current)menu.current.open=false;onRename();}}><Pencil size={16}/> Rename</button>
          <button type="button" disabled={busy} onClick={()=>{if(menu.current)menu.current.open=false;onDelete();}}><Trash2 size={16}/> Delete</button>
        </div>
      </details>
    </div>
  </article>;
}
