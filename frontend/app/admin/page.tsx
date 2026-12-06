'use client';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import Link from 'next/link';
import { Brand } from '../brand';
import { api,message } from '../api';
type User={_id:string;name:string;email:string;role:string;disabled:boolean;jobLimit:number;storageLimit:number};
type Report={users:number;activeUsers:number;projects:number;videos:number;storage:number;worker:number;list:User[];
  sourceBytes:number;previewBytes:number;exportBytes:number;pendingBytes:number;
  jobs:{_id:{kind:string;status:string};count:number;calls:number;tokens:number;bytes:number}[]};
export default function Admin(){
  const report=useQuery({queryKey:['admin'],queryFn:()=>api<Report>('/admin'),refetchInterval:20000});
  const [feedback,setFeedback]=useState(''),[busy,setBusy]=useState(false);
  async function update(id:string,body:Partial<User>){
    setBusy(true);setFeedback('');
    try{await api('/admin/users/'+id,'PATCH',body);await report.refetch();setFeedback('User updated');}
    catch(e){setFeedback(message(e));}finally{setBusy(false);}
  }
  const d=report.data;
  return <main className="workspace-light"><header className="nav appnav"><Brand/><Link className="button" href="/dashboard">Projects</Link></header><section className="wrap workspace">
    <h1>Administration</h1>{feedback && <p role="status">{feedback}</p>}{report.isPending && <p>Loading metrics…</p>}
    {report.error && <p className="error" role="alert">{message(report.error)}</p>}
    {d && <><div className="cards">{Object.entries({'Total users':d.users,'Active users (30 days)':d.activeUsers,Projects:d.projects,
      'Uploaded videos':d.videos,'Total storage (MB)':(d.storage/1048576).toFixed(1),'Metadata workers':d.worker}).map(([label,value])=>
      <article key={label} className="panel pane-body"><h2>{label}</h2><strong>{value}</strong></article>)}</div>
      <section className="panel pane-body controls"><h2>Storage breakdown</h2>
        <dl className="row wrap-row">{Object.entries({Originals:d.sourceBytes,Previews:d.previewBytes,Exports:d.exportBytes,'Reserved uploads':d.pendingBytes}).map(([label,bytes])=>
          <div key={label}><dt className="quiet">{label}</dt><dd>{((bytes || 0)/1048576).toFixed(1)} MB</dd></div>)}</dl>
      </section>
      <section className="panel pane-body controls"><h2>Processing usage</h2>{d.jobs.map(j=><p key={j._id.kind+j._id.status}>{j._id.kind} · {j._id.status} · {j.count} jobs · {j.calls || 0} Gemini calls · {j.tokens || 0} tokens · {(j.bytes/1048576).toFixed(1)} MB</p>)}</section>
      <section className="panel pane-body controls"><h2>User management</h2>{d.list.map(user=><form className="row wrap-row controls" key={user._id} onSubmit={e=>{
        e.preventDefault();const data=new FormData(e.currentTarget);void update(user._id,{jobLimit:Number(data.get('jobs')),storageLimit:Number(data.get('storage'))*1048576});
      }}><span>{user.name} · {user.email} · {user.role}</span>
        <label>Job limit<input name="jobs" type="number" min={0} max={10} defaultValue={user.jobLimit} required/></label>
        <label>Storage limit (MB)<input name="storage" type="number" min={0} defaultValue={user.storageLimit/1048576} required/></label>
        <button disabled={busy}>Save limits</button><button type="button" disabled={busy} onClick={()=>void update(user._id,{disabled:!user.disabled})}>{user.disabled?'Enable':'Disable'}</button>
      </form>)}</section></>}
  </section></main>;
}

