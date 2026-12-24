'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ImagePlus, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { useRouter } from 'next/navigation';
import { api, message, openAccountDownload } from '../api';
import { handOffVideo } from './video-handoff';
import { localPreviewMaxBytes } from '../../../shared/local-preview';
import { listLocalExports, loadPreviewVideo, saveLocalExport, savePreviewVideo, videoFingerprint, type LocalExport } from '../preview/saved-captions';
import { readVideoMetadata } from '../preview/video-metadata';
import { AccountStudio } from '../studio-ui/account-studio';
import { SearchField } from '../studio-ui/shell';
import { ProjectCard } from './project-card';
import { useOnboardingVideos } from '../studio-ui/onboarding';
import type { OnboardingVideo } from '../../../shared/onboarding';
import { VideoPreview } from './video-preview';
import { tabApiUrl } from '../tab-session';
import {clipDurationError} from '../../../shared/export-policy';

type Project = {id:string; name:string; thumbnail?:string; playback?:string; bytes?:number; width?:number; height?:number; duration?:number; status:string; updatedAt:string;archivedAt?:string;localMedia?:boolean};
type ActiveProject={id:string;name:string;uploaded:boolean;uploading:boolean};
type Export = {id:string; createdAt:string; bytes?:number;localExportName?:string;available:boolean;project?:{id:string;name:string;deleted:boolean}};
const videoTypes: Record<string,string> = {mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm'};

export default function Studio() {
  return <AccountStudio>{account => <Projects key={account.email} name={account.name} isAdmin={account.role==='admin'}
    maxUploadBytes={account.accountPreview ? Math.max(localPreviewMaxBytes, account.maxUploadBytes) : account.maxUploadBytes} maxClipSeconds={account.mediaLimits?.clipSeconds}
    local={account.accountPreview} previewOwner={account.previewOwner} />}</AccountStudio>;
}

function LocalVideo({item}: {item:LocalExport}) {
  const [url,setUrl]=useState('');
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    const next=URL.createObjectURL(item.video);
    setUrl(next);
    return ()=>URL.revokeObjectURL(next);
  },[item.video]);
  return <article className="desk-video-card">
    <VideoPreview src={url} label={'Play '+item.name} onOpen={()=>setOpen(true)}/>
    <div className="desk-video-info"><div><h3>{item.name}</h3>
      <p>{new Date(item.createdAt).toLocaleString()} · {(item.video.size/1048576).toFixed(1)} MB</p></div>
      {url && <a className="desk-export-download" href={url} download={item.name} aria-label="Download MP4" title="Download MP4"><Download size={19}/></a>}
    </div>
    <Dialog.Root open={open} onOpenChange={setOpen}><Dialog.Portal>
      <Dialog.Overlay className="overlay"/><Dialog.Content className="panel modal desk-sample-modal">
        <div className="heading-row"><Dialog.Title>{item.name}</Dialog.Title><Dialog.Close asChild><button type="button" aria-label="Close video"><X size={17}/></button></Dialog.Close></div>
        <Dialog.Description>Exported video</Dialog.Description><video src={url} controls playsInline autoPlay aria-label={item.name}/>
      </Dialog.Content>
    </Dialog.Portal></Dialog.Root>
  </article>;
}

function Projects({name,isAdmin=false,maxUploadBytes,maxClipSeconds,local=false,previewOwner}: {name:string;isAdmin?:boolean;maxUploadBytes:number;maxClipSeconds?:number;local?:boolean;previewOwner?:string}) {
  const client = useQueryClient();
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const exportPicker = useRef<HTMLInputElement>(null);
  const working = useRef(false);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState(false);
  const [drafts,setDrafts]=useState(false);
  const [playing,setPlaying]=useState<{name:string;url:string}>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sample, setSample] = useState<OnboardingVideo>();
  const onboarding=useOnboardingVideos('studio');
  const projects = useQuery({
    queryKey:['projects',search,sort,page,drafts],
    queryFn:() => api<{projects:Project[]; more:boolean; slotOccupied:boolean; activeProject?:ActiveProject|null}>('/projects?' + new URLSearchParams({search,sort,page:String(page),...(drafts?{drafts:'true'}:{})})),
    refetchInterval: data => data.state.data?.projects.some(project => project.status === 'Processing') ? 2500 : false,
  });
  const exports = useQuery({queryKey:['exports'],queryFn:() => api<Export[]>('/exports'),enabled:history});
  const localExports=useQuery({queryKey:['local-export-history',previewOwner],queryFn:()=>listLocalExports(previewOwner!),enabled:Boolean(previewOwner)});
  const activeProject=projects.data?.activeProject;
  const localMedia=useQuery({queryKey:['studio','active-media',activeProject?.id],enabled:local&&Boolean(activeProject),
    queryFn:()=>loadPreviewVideo(activeProject!.id).then(video=>Boolean(video&&video!=='empty')),
    staleTime:0,refetchOnMount:'always'});
  const canUseProjects=Boolean(projects.data&&!projects.isError&&!busy&&!projects.isPlaceholderData);
  const canCreate=canUseProjects&&!projects.data?.slotOccupied;
  const canUploadToActive=canUseProjects&&Boolean(activeProject&&!activeProject.uploaded&&!activeProject.uploading&&(!local||localMedia.data===false));
  const canUpload=canCreate||canUploadToActive;

  async function action(work: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError('');
    try { await work(); }
    catch (problem) { setError(message(problem)); }
    finally {
      working.current = false;
      setBusy(false);
      await Promise.all([client.invalidateQueries({queryKey:['projects']}),client.invalidateQueries({queryKey:['account']}),client.invalidateQueries({queryKey:['studio','active-media']})]);
    }
  }
  async function create(title: string, getFile?: () => Promise<File>, existing?:ActiveProject) {
    if (existing ? !canUploadToActive : !canCreate) return;
    await action(async () => {
      const file = await getFile?.();
      const mime = file && videoTypes[file.name.split('.').pop()?.toLowerCase() ?? ''];
      if (file && (!mime || !file.size)) throw new Error('Choose a nonempty MP4, MOV or WebM video.');
      if (file && !local && file.size > maxUploadBytes) throw new Error('Choose a video up to ' + maxUploadBytes/1048576 + ' MiB.');
      if (file && local) {
        const url=URL.createObjectURL(file);
        try {
          const info=await readVideoMetadata(url);
          const durationError=clipDurationError(info.duration,maxClipSeconds??900);
          if(durationError) throw new Error(durationError);
          const fingerprint=await videoFingerprint(file);
          const project=existing ?? await api<{id:string}>('/projects','POST',{name:title.trim().slice(0,100) || 'Untitled project'});
          try { await savePreviewVideo({file,key:project.id+':'+fingerprint,...info},project.id); }
          catch(problem) { throw new Error(message(problem)+' Open your project to choose the video again.'); }
          router.push('/editor/'+project.id);
        } finally { URL.revokeObjectURL(url); }
        return;
      }
      const project = existing ?? await api<{id:string}>('/projects','POST',{name:title.trim().slice(0,100) || 'Untitled project'});
      if (file && mime) handOffVideo(project.id,file);
      router.push('/editor/'+project.id);
    });
  }
  function openFile(file?: File) {
    if (file) void create(file.name.replace(/\.[^.]+$/, ''), async () => file,canUploadToActive?activeProject??undefined:undefined);
  }
  return <div className="desk-container">
    <header className="desk-section-head desk-project-header">
      <div><h1>Your projects</h1><p>Welcome, {name}. {local ? 'Caption edits save to your account. Source videos stay in this browser.' : 'Open a video to edit captions and export.'}</p></div>
      <div className="desk-actions">
        {activeProject && <Link className="desk-button" href={'/editor/'+activeProject.id}>Open current project</Link>}
        {(!activeProject || isAdmin) && <button className="desk-primary" type="button" disabled={!canCreate} onClick={() => void create('Untitled project')}><Plus size={18} /> New project</button>}
      </div>
    </header>
    <input ref={picker} hidden type="file" accept=".mp4,.mov,.webm" onChange={event => {
      openFile(event.target.files?.[0]); event.target.value='';
    }} />
    {(!activeProject || canUploadToActive || isAdmin) && <button type="button" className="desk-drop desk-drop-button" disabled={!canUpload} onClick={() => picker.current?.click()}
      onDragOver={event => event.preventDefault()} onDrop={event => {event.preventDefault(); if (canUpload) openFile(event.dataTransfer.files[0]);}}>
      <ImagePlus size={38} />
      <strong>{projects.isPending ? 'Checking project availability…' : projects.isError ? 'Project availability could not load' : canUploadToActive ? 'Upload to '+activeProject?.name : projects.data?.slotOccupied ? 'Your project limit is reached' : 'Drop a video or choose a file'}</strong>
      <span>{local ? 'MP4, MOV or WebM · Stays in this browser (no file size limit)' : `MP4, MOV or WebM · Up to ${maxUploadBytes/1048576} MiB`}</span>
    </button>}
    {projects.isError && <p role="alert">Project actions are unavailable. <button type="button" onClick={()=>void projects.refetch()}>Retry loading projects</button></p>}
    {projects.data?.slotOccupied && <p>One active project per account. {canUploadToActive?'Uploads go into your current project.':'Open your current project to keep editing, or delete it from Recent Videos to start over.'}</p>}
    <section className="desk-recent">
      <header className="desk-section-head"><h2>{history?'Export history':drafts?'Saved drafts':'Recent Videos'}</h2>
        <div className="desk-actions desk-recent-tabs" role="group" aria-label="Project list filter">
          <button type="button" aria-pressed={!drafts && !history} onClick={()=>{setDrafts(false);setHistory(false);setPage(1);}}>All projects</button>
          <button type="button" aria-pressed={drafts && !history} onClick={()=>{setDrafts(true);setHistory(false);setPage(1);}}>Saved drafts</button>
          <button type="button" aria-pressed={history} onClick={()=>setHistory(true)}>Export history</button>
        </div>
      </header>
      {(error || (history ? exports.error || localExports.error : projects.error)) && <p role="alert">{error || message(history ? exports.error || localExports.error : projects.error)}</p>}
      {history ? <>
        <div className="desk-panel desk-plan">
          {exports.isPending ? <p role="status">Loading account exports…</p> : exports.data?.length ? exports.data.map(item => <div className="desk-section-head" key={item.id}>
            <div><h3>{item.project&&!item.project.deleted?<Link href={'/editor/'+item.project.id}>{item.project.name}</Link>:item.project?.name??'Exported project'}</h3>
              <p>{item.localExportName && <>{item.localExportName} · </>}{new Date(item.createdAt).toLocaleString()}
                {typeof item.bytes==='number' && ' · '+(item.bytes/1048576).toFixed(1)+' MB'}</p></div>
            <div className="desk-actions">
              {item.project&&!item.project.deleted&&<Link className="desk-button" href={'/editor/'+item.project.id}><Pencil size={16}/> Edit project</Link>}
              {item.available?<>
              <button type="button" disabled={busy} onClick={()=>void action(async()=>{
                await api('/account');
                setPlaying({name:item.localExportName??item.project?.name??'Exported MP4',url:await tabApiUrl('/jobs/'+item.id+'/playback')});
              })}><Play size={16}/> Play MP4</button>
              <button type="button" disabled={busy} onClick={() => void action(() => openAccountDownload('/jobs/'+item.id+'/download'))}>
                <Download size={16}/> Download MP4
              </button>
              </>:<p>File unavailable</p>}
              <button type="button" disabled={busy} onClick={()=>{
                if(window.confirm('Delete this MP4? Its storage usage stays counted.')) void action(async()=>{
                  await api('/exports/'+item.id,'DELETE');
                  await Promise.all([client.invalidateQueries({queryKey:['exports']}),client.invalidateQueries({queryKey:['account-activity']}),client.invalidateQueries({queryKey:['admin']})]);
                });
              }}><Trash2 size={16}/> Delete MP4</button>
            </div>
          </div>) : exports.isSuccess && <p>No account exports yet.</p>}
        </div>
        {local && <>
        <h3>Browser copies</h3>
        {localExports.isLoading ? <p role="status">Loading browser copies…</p> : !localExports.data?.length && <p>No older exports in this browser.</p>}
        {previewOwner && <div className="desk-actions">
          <input ref={exportPicker} type="file" accept=".mp4,video/mp4" hidden onChange={event=>{
            const file=event.currentTarget.files?.[0];
            event.currentTarget.value='';
            if(!file) return;
            void action(async()=>{
              if(!file.size || !/\.mp4$/i.test(file.name)) throw new Error('Choose a downloaded MP4 file.');
              const url=URL.createObjectURL(file);
              try {await readVideoMetadata(url);} finally {URL.revokeObjectURL(url);}
              await saveLocalExport(previewOwner,file.name,file);
              await localExports.refetch();
            });
          }}/>
          <button type="button" disabled={busy} onClick={()=>exportPicker.current?.click()}><Plus size={16}/> Add downloaded MP4</button>
        </div>}
        <div className="desk-video-grid">{localExports.data?.map(item=><LocalVideo key={item.id} item={item}/>)}</div>
        </>}
      </> : <>
        <div className="desk-section-head desk-project-filters">
          <SearchField label="Search projects" value={search} onChange={value => {setSearch(value);setPage(1);}} />
          <select aria-label="Sort projects" value={sort} onChange={event => {setSort(event.target.value);setPage(1);}}>
            <option value="recent">Last edited</option><option value="name">Name</option>
          </select>
        </div>
        {projects.isPending && <p role="status">Loading projects…</p>}
        {projects.isSuccess && !projects.data.projects.length && <p>{search?'No projects match your search.':drafts?'No saved drafts yet.':'Your account has no videos yet.'}</p>}
        <div className="desk-video-grid">{projects.data?.projects.map(project=><ProjectCard key={project.id} project={project} local={local} busy={busy}
          onRename={()=>{
            const title=window.prompt('Project name',project.name)?.trim();
            if(title) void action(async()=>{await api('/projects/'+project.id,'PATCH',{name:title});});
          }}
          onDelete={()=>{
            if(window.confirm(local?'Delete this project?':'Delete this project and its exports?')) void action(async()=>{
              await api('/projects/'+project.id,'DELETE');
              if(local) await savePreviewVideo(null,project.id);
            });
          }}/>)}</div>
        {(page>1 || projects.data?.more) && <div className="desk-actions">
          <button type="button" disabled={page===1} onClick={() => setPage(page-1)}>Previous</button>
          <span>Page {page}</span>
          <button type="button" disabled={!projects.data?.more} onClick={() => setPage(page+1)}>Next</button>
        </div>}
      </>}
    </section>
    <Dialog.Root open={Boolean(playing)} onOpenChange={open=>{if(!open)setPlaying(undefined);}}><Dialog.Portal>
      <Dialog.Overlay className="overlay"/><Dialog.Content className="panel modal desk-sample-modal">
        <div className="heading-row"><Dialog.Title>{playing?.name}</Dialog.Title><Dialog.Close asChild><button type="button" aria-label="Close video"><X size={17}/></button></Dialog.Close></div>
        <Dialog.Description>Exported video</Dialog.Description>
        {playing&&<video src={playing.url} controls playsInline autoPlay aria-label={playing.name}/>}
      </Dialog.Content>
    </Dialog.Portal></Dialog.Root>
    {!history && Boolean(localExports.data?.length) && <section className="desk-library">
      <h2>Recent exports</h2><div className="desk-video-grid">{localExports.data?.slice(0,3).map(item=><LocalVideo key={item.id} item={item}/>)}</div>
    </section>}
    {onboarding.videos.length>0 && <section className="desk-library">
      <h2>Sample videos</h2><p>Play a sample here, or use an available project slot to edit it.</p>
      <div className="desk-video-grid">{onboarding.videos.map(item => <article className="desk-video-card" key={item.id}>
        <VideoPreview src={item.path} poster={item.poster} label={item.title} onOpen={()=>setSample(item)}/>
        <div className="desk-video-info"><h3>{item.title}</h3></div>
      </article>)}</div>
    </section>}
    <Dialog.Root open={Boolean(sample)} onOpenChange={open=>{if(!open)setSample(undefined);}}>
      {sample && <Dialog.Portal><Dialog.Overlay className="overlay"/><Dialog.Content className="panel modal desk-sample-modal">
        <div className="heading-row"><Dialog.Title>{sample.title}</Dialog.Title><Dialog.Close asChild><button type="button" aria-label="Close sample"><X size={17}/></button></Dialog.Close></div>
        <Dialog.Description>{sample.description || 'Preview this sample video.'}</Dialog.Description>
        <video src={sample.path} poster={sample.poster} controls playsInline preload="metadata"/>
        {canCreate && sample.editable && <button type="button" className="accent" onClick={()=>{
          setSample(undefined);
          void create(sample.title,async()=>{
            const response=await fetch(sample.path);
            if(!response.ok) throw new Error('The sample video could not be loaded.');
            return new File([await response.blob()],sample.path.split('/').at(-1) ?? 'sample.mp4',{type:'video/mp4'});
          });
        }}>Edit sample</button>}
      </Dialog.Content></Dialog.Portal>}
    </Dialog.Root>
  </div>;
}
