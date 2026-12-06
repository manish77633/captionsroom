'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Captions, Film, Plus, Search, Download, LogOut, Settings, FolderOpen, Clapperboard } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Brand } from '../brand';
import { api,message,time } from '../api';

type Project={id:string;name:string;thumbnail?:string;duration?:number;status:string;updatedAt:string};
type Export={id:string;createdAt:string;bytes:number};
export default function Dashboard(){
  const [search,setSearch]=useState(''), [sort,setSort]=useState('recent'), [page,setPage]=useState(1);
  const [error,setError]=useState(''), [busy,setBusy]=useState(false), [history,setHistory]=useState(false);
  const router=useRouter();
  const account=useQuery({queryKey:['account'],queryFn:()=>api<{name:string;role:string}>('/account')});
  const projects=useQuery({queryKey:['projects',search,sort,page],queryFn:()=>api<{projects:Project[];more:boolean;slotOccupied:boolean}>('/projects?'+new URLSearchParams({search,sort,page:String(page)}))});
  const exports=useQuery({queryKey:['exports'],queryFn:()=>api<Export[]>('/exports'),enabled:history});
  async function action(work:()=>Promise<unknown>){
    setBusy(true);setError('');
    try{await work();await projects.refetch();}catch(e){setError(message(e));}
    finally{setBusy(false);}
  }
  const records = projects.data?.projects ?? [];
  return <main className="workspace-light"><header className="nav appnav"><Brand/><div className="row">
      {account.data?.role==='admin' && <Link href="/admin">Admin</Link>}<Link href="/account" className="button"><Settings size={16}/> Account</Link>
      <button onClick={()=>void action(async()=>{await api('/auth/logout','POST');router.replace('/login');})}><LogOut size={16}/> Log out</button></div></header>
    <section className="wrap workspace dashboard-overview">
      <div className="heading-row dashboard-heading"><div><p className="kicker"><Captions size={16}/> Caption workspace</p><h1>Your projects</h1><p>Manage videos, captions and finished exports.</p></div>
        <button className="accent" disabled={busy || !projects.isSuccess || projects.data.slotOccupied} onClick={()=>void action(async()=>{
          const p=await api<{id:string}>('/projects','POST',{name:'Untitled project'});router.push('/editor/'+p.id);
        })}><Plus size={18}/> New project</button>
      </div>
      {projects.data && <div className="dashboard-summary">
        <div className="dashboard-slot"><FolderOpen size={20}/><span>Project slot</span><strong>{projects.data.slotOccupied ? 'In use' : 'Available'}</strong><small>{projects.data.slotOccupied ? 'Delete your current project to start another.' : 'Create a project to start editing.'}</small></div>
        <div><Clapperboard size={20}/><span>{search ? 'Search results on this page' : 'Projects on this page'}</span><strong>{records.length}{projects.data.more ? '+' : ''}</strong><small>Page {page}</small></div>
        <div><Download size={20}/><span>Finished work</span><button type="button" className="dashboard-link" onClick={()=>setHistory(true)}>View export history</button><small>Download completed MP4s.</small></div>
      </div>}
      <section className="dashboard-records" aria-labelledby="dashboard-records">
      <div className="dashboard-records-header"><h2 id="dashboard-records">{history?'Export history':'Recent projects'}</h2>
        <button type="button" onClick={()=>setHistory(!history)}>{history?'Back to projects':'Export history'}</button></div>
      {!history && <div className="row controls dashboard-controls"><label className="search"><Search size={17}/><input aria-label="Search projects" placeholder="Search projects" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label>
        <select aria-label="Sort projects" value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}><option value="recent">Last edited</option><option value="name">Name</option></select></div>}
      {(error || (history?exports.error:projects.error)) && <p className="error" role="alert">{error || message(history?exports.error:projects.error)} <Link href="/login">Log in</Link></p>}
      {history ? <section className="panel empty">{exports.isPending?'Loading exports…':exports.data?.length ? exports.data.map(e=><div className="row spaced" key={e.id}><span>{new Date(e.createdAt).toLocaleString()} · {(e.bytes/1048576).toFixed(1)} MB</span><button disabled={busy} onClick={()=>void action(async()=>{
        await api('/account');window.location.assign('/api/jobs/'+e.id+'/download');
      })}>Download MP4</button></div>):'Finished exports appear here.'}</section> :
      projects.isPending?<p className="dashboard-loading" role="status">Loading projects…</p>:records.length ? <ul className="dashboard-projects">
        {records.map(p=><li className="dashboard-project-row" key={p.id}>
          <Link href={'/editor/'+p.id} className="dashboard-project-thumb" tabIndex={-1} aria-hidden="true" style={p.thumbnail?{backgroundImage:'url('+JSON.stringify(p.thumbnail)+')'}:undefined}>{!p.thumbnail&&<Film size={20}/>}</Link>
          <div className="dashboard-project-name"><Link href={'/editor/'+p.id}>{p.name}</Link><small>{p.duration ? time(p.duration)+' · ' : ''}Edited {new Date(p.updatedAt).toLocaleDateString()}</small></div>
          <span className="dashboard-project-status">{p.status.replace(/[_-]/g,' ')}</span>
          <div className="row actions">
            <button disabled={busy} onClick={()=>{const name=window.prompt('Project name',p.name);if(name?.trim()) void action(()=>api('/projects/'+p.id,'PATCH',{name}));}}>Rename</button>
            <button disabled={busy} onClick={()=>{if(window.confirm('Delete this project and its exports?')) void action(()=>api('/projects/'+p.id,'DELETE'));}}>Delete</button>
          </div>
        </li>)}</ul>:projects.isSuccess&&<div className="panel empty"><Film/><h2>{search?'No matching projects':'Start your first project'}</h2><p>{search?'Try a different search.':'Create a project to upload a video and generate captions.'}</p></div>}
      {!history && (page>1 || projects.data?.more) && <div className="row controls"><button disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page}</span><button disabled={!projects.data?.more} onClick={()=>setPage(page+1)}>Next</button></div>}
      </section>
    </section></main>;
}

