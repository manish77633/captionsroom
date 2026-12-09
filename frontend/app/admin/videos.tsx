'use client';

import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {ArrowDown,ArrowUp,Clapperboard,Plus,Trash2,Upload,X} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {onboardingList,type OnboardingVideo} from '../../../shared/onboarding';
import {api,message} from '../api';

type Catalog={revision:number;videos:OnboardingVideo[]};
export function VideoCatalog() {
  const client=useQueryClient();
  const query=useQuery({queryKey:['admin','onboarding'],queryFn:()=>api<Catalog>('/admin/onboarding'),retry:false});
  const [draft,setDraft]=useState<Catalog>();
  const [selectedId,setSelectedId]=useState<string>();
  const [previewError,setPreviewError]=useState('');
  const [validation,setValidation]=useState('');
  const [saved,setSaved]=useState(false);
  const [preview,setPreview]=useState(false);
  const catalog=draft ?? query.data;
  const selected=catalog?.videos.find(item=>item.id===(selectedId ?? catalog.videos[0]?.id));
  const save=useMutation({mutationFn:(body:Catalog)=>api<Catalog>('/admin/onboarding','PUT',body),
    onSuccess:async result=>{
      client.setQueryData(['admin','onboarding'],result);
      setDraft(undefined);setSaved(true);
      await client.invalidateQueries({queryKey:['onboarding-videos']});
    }});
  function change(videos:OnboardingVideo[],id=selected?.id ?? '') {
    if(!catalog) return;
    setSaved(false);setValidation('');save.reset();
    setDraft({...catalog,videos});setSelectedId(id);
  }
  function update(patch:Partial<OnboardingVideo>) {
    if(catalog&&selected) change(catalog.videos.map(item=>item.id===selected.id?{...item,...patch}:item));
  }
  function move(delta:number) {
    if(!catalog||!selected) return;
    const videos=[...catalog.videos], index=videos.indexOf(selected), next=index+delta;
    if(next<0||next>=videos.length) return;
    [videos[index],videos[next]]=[videos[next],videos[index]];
    change(videos);
  }
  if(!catalog) return <p role={query.error?'alert':'status'}>{query.error?message(query.error):'Loading video catalog…'}</p>;
  const index=selected?catalog.videos.indexOf(selected):-1;
  return <form onSubmit={event=>{
    event.preventDefault();
    const parsed=onboardingList.safeParse(catalog.videos);
    if(!parsed.success) {
      const issue=parsed.error.issues[0];
      setValidation((typeof issue.path[0]==='number'?'Video '+(issue.path[0]+1)+' · ':'')+issue.message);
      return;
    }
    save.mutate({...catalog,videos:parsed.data});
  }}>
    <div className="owner-heading owner-video-heading"><p>Manage the videos shown in Studio and Tutorials.</p>
      <button className="desk-primary" type="submit" disabled={!draft || save.isPending}>Save catalog</button>
    </div>
    {(validation||save.error)&&<p role="alert">{validation||message(save.error)}</p>}
    {saved&&<p role="status">Catalog saved.</p>}
    {draft&&query.data?.revision!==draft.revision&&<p role="alert">A newer catalog is available. Discard this draft to load it.</p>}
    <fieldset disabled={save.isPending} className="owner-video-grid">
      <section className="owner-panel">
        <div className="owner-heading"><h2>Video order</h2>
          <button type="button" disabled={catalog.videos.length>=60} onClick={()=>{
            const id=crypto.randomUUID();
            change([...catalog.videos,{id,title:'New video',description:'',path:'',poster:'',placement:'studio',published:false,editable:false}],id);
            setPreview(false);
          }}><Plus size={16}/> Add video</button>
        </div>
        <div className="owner-video-list">{catalog.videos.map(video=><button key={video.id} type="button"
          aria-pressed={video.id===selected?.id} onClick={()=>{
            setSelectedId(video.id);setPreview(false);setPreviewError('');
          }}><Clapperboard size={16}/><span>{video.title}</span><small>{video.published?'Published':'Draft'}</small></button>)}</div>
      </section>
      <section className="owner-panel owner-form">
        {selected?<><div className="owner-heading"><h2>Video details</h2><div className="owner-actions">
          <button type="button" aria-label="Move video up" disabled={index<=0} onClick={()=>move(-1)}><ArrowUp size={16}/></button>
          <button type="button" aria-label="Move video down" disabled={index===catalog.videos.length-1} onClick={()=>move(1)}><ArrowDown size={16}/></button>
          <button type="button" aria-label="Remove video" onClick={()=>{change(catalog.videos.filter(item=>item.id!==selected.id),catalog.videos[index+1]?.id ?? catalog.videos[index-1]?.id ?? '');setPreview(false);}}><Trash2 size={16}/></button>
        </div></div>
          <label>Title<input maxLength={100} required value={selected.title} onChange={e=>update({title:e.target.value})}/></label>
          <label>Description<textarea maxLength={600} rows={3} value={selected.description} onChange={e=>update({description:e.target.value})}/></label>
          <LocalVideoPreview key={selected.id}/>
          <label>Video URL<input maxLength={1500} required value={selected.path} onChange={e=>{update({path:e.target.value});setPreview(false);setPreviewError('');}}/></label>
          <label>Poster URL<input maxLength={1500} value={selected.poster} onChange={e=>update({poster:e.target.value})}/></label>
          <label>Show in<select value={selected.placement} onChange={e=>update({placement:e.target.value as OnboardingVideo['placement']})}>
            <option value="studio">Studio</option><option value="tutorials">Tutorials</option><option value="both">Studio and Tutorials</option>
          </select></label>
          <label className="owner-check"><input type="checkbox" checked={selected.published} onChange={e=>update({published:e.target.checked})}/> Published</label>
          <label className="owner-check"><input type="checkbox" checked={selected.editable} onChange={e=>update({editable:e.target.checked})}/> Allow opening as a project for bundled MP4s</label>
          <div className="owner-actions"><button type="button" disabled={!selected.path} onClick={()=>{
            const parsed=onboardingList.safeParse([selected]);
            setPreviewError(parsed.success?'':parsed.error.issues[0].message);setPreview(parsed.success);
          }}>Preview playback</button>
          {draft&&<button type="button" onClick={()=>{setDraft(undefined);setSelectedId(undefined);setValidation('');setPreview(false);save.reset();void query.refetch();}}>Discard draft</button>}</div>
          {preview&&<video key={selected.path} src={selected.path} poster={selected.poster||undefined} controls playsInline onError={()=>setPreviewError('This video could not play. Check that its URL serves a playable video file.')}/>}
          {previewError&&<p role="alert">{previewError}</p>}
        </>:<p>Add a video to populate the catalog.</p>}
      </section>
    </fieldset>
  </form>;
}

function LocalVideoPreview() {
  const input=useRef<HTMLInputElement>(null);
  const [file,setFile]=useState<File>();
  const [source,setSource]=useState('');
  const [error,setError]=useState('');
  const [dragging,setDragging]=useState(false);

  useEffect(()=>{
    if(!file) return;
    const url=URL.createObjectURL(file);
    setSource(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);

  function choose(next?:File) {
    if(!next) return;
    if(!next.size || !/\.(mp4|mov|webm)$/i.test(next.name)) {
      setError('Choose a nonempty MP4, MOV, or WebM video.');
      return;
    }
    setSource('');setError('');setFile(next);
  }
  return <div className="owner-upload">
    <input ref={input} type="file" hidden aria-label="Choose a video file" accept=".mp4,.mov,.webm" onChange={event=>{
      choose(event.currentTarget.files?.[0]);event.currentTarget.value='';
    }}/>
    <button type="button" className="desk-drop" data-dragging={dragging} onClick={()=>input.current?.click()}
      onDragOver={event=>{event.preventDefault();setDragging(true);}}
      onDragLeave={()=>setDragging(false)}
      onDrop={event=>{event.preventDefault();setDragging(false);choose(event.dataTransfer.files[0]);}}>
      <Upload size={21}/><span>{file?'Choose another video':'Upload video'}</span><small>Drop a file or browse</small>
    </button>
    <p>Preview a file from your device. Use the video URL below to publish.</p>
    {file&&<div className="owner-actions"><small>{file.name}</small><button type="button" aria-label="Remove selected video" onClick={()=>{
      setFile(undefined);setSource('');setError('');
    }}><X size={16}/></button></div>}
    {source&&<video key={source} src={source} controls playsInline preload="metadata" aria-label="Local video preview"
      onError={()=>setError('This video could not play in your browser. Try an MP4 file.')}/>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
