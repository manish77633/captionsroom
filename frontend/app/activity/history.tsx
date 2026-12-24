'use client';

import {formatGenerationMinutes as minutes} from '../studio-ui/generation';

import {useQuery} from '@tanstack/react-query';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import Link from 'next/link';
import {useState} from 'react';
import {api,message,openAccountDownload} from '../api';
import './history.css';

type Row={id:string;createdAt:string;status:string;progress?:number;error?:string;downloadable?:boolean;bytes?:number;
  project?:{id:string;name:string;deleted?:boolean};quota?:{seconds:number;state:'used'|'reserved'|'released'}};

export function ActivityHistory({path,projectLinks=false,localPreview=false}:{
  path:string;projectLinks?:boolean;localPreview?:boolean;
}) {
  const [kind,setKind]=useState<'transcription'|'render'>('transcription');
  const [status,setStatus]=useState('');
  const [page,setPage]=useState(1);
  const [downloadError,setDownloadError]=useState('');
  const canDownload=kind==='render' && !path.startsWith('/admin/');
  const query=useQuery({
    queryKey:[path.startsWith('/admin')?'admin':'account-activity',path,page,kind,status],
    queryFn:()=>api<{rows:Row[];more:boolean}>(path+'?'+new URLSearchParams({page:String(page),kind,...(status?{status}:{})})),
    retry:false,refetchInterval:10000,
  });
  return <section className="history-panel" aria-label="Activity history">
    <div className="history-heading">
      <h2>Activity history</h2>
      <div className="history-controls">
        <div className="history-choice" role="group" aria-label="Activity type">
          <button type="button" aria-pressed={kind==='transcription'} onClick={()=>{setKind('transcription');if(status==='deleted')setStatus('');setPage(1);}}>Generations</button>
          <button type="button" aria-pressed={kind==='render'} onClick={()=>{setKind('render');setPage(1);}}>MP4 exports</button>
        </div>
        <label>Status <select value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}>
          <option value="">All statuses</option>
          {(kind==='render'?['queued','running','retrying','completed','failed','cancelling','cancelled','deleted']:['queued','running','retrying','completed','failed','cancelling','cancelled']).map(value=><option key={value} value={value}>{value}</option>)}
        </select></label>
      </div>
    </div>
    {localPreview&&<p>Account generations and MP4 exports appear here. Older browser copies are available in Studio.</p>}
    {downloadError&&<p role="alert">{downloadError}</p>}
    {query.error?<p role="alert">{message(query.error)} <button type="button" onClick={()=>void query.refetch()}>Retry</button></p>
      :!query.data?<p role="status">Loading activity…</p>
      :!query.data.rows.length?<p>{status?'No activity matches this status.':kind==='transcription'?'No subtitle generations yet.':'No account MP4 exports yet.'}</p>
      :<div className="history-scroll"><table>
        <thead><tr><th scope="col">Project</th><th scope="col">Status</th><th scope="col">Submitted</th>
          <th scope="col">{kind==='transcription'?'Generation minutes':'Storage used'}</th>{canDownload&&<th scope="col">Download</th>}</tr></thead>
        <tbody>{query.data.rows.map(row=><tr key={row.id}>
          <td data-label="Project">{row.project?(projectLinks&&!row.project.deleted?<Link href={'/editor/'+row.project.id}>{row.project.name}</Link>:row.project.name):'Project unavailable'}
            {row.project?.deleted&&<small>Deleted project</small>}</td>
          <td data-label="Status"><span data-status={row.status}>{row.status}{row.status==='running'&&typeof row.progress==='number'?' · '+row.progress+'%':''}</span>
            {row.error&&<small>{row.error}</small>}</td>
          <td data-label="Submitted">{new Date(row.createdAt).toLocaleString()}</td>
          {kind==='transcription'&&<td data-label="Minutes">{row.quota?minutes(row.quota.seconds)+' '+row.quota.state:'—'}</td>}
          {kind==='render'&&<td data-label="Storage">{typeof row.bytes==='number'?(row.bytes/1048576).toFixed(2)+' MB':'—'}</td>}
          {canDownload&&<td data-label="Download">{row.downloadable?<button type="button" onClick={()=>{
            setDownloadError('');void openAccountDownload('/jobs/'+row.id+'/download').catch(error=>setDownloadError(message(error)));
          }}>Download MP4</button>:row.status==='completed'?'File unavailable':null}</td>}
        </tr>)}</tbody>
      </table></div>}
    {(page>1||query.data?.more)&&<div className="history-pager">
      <button type="button" aria-label="Previous activity page" disabled={page===1} onClick={()=>setPage(page-1)}><ChevronLeft size={16}/></button>
      <span>Page {page}</span>
      <button type="button" aria-label="Next activity page" disabled={!query.data?.more||page>=10000} onClick={()=>setPage(page+1)}><ChevronRight size={16}/></button>
    </div>}
  </section>;
}
