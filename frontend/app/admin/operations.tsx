'use client';

import {formatGenerationMinutes} from '../studio-ui/generation';

import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {ArrowLeft,ArrowRight,ChevronLeft,ChevronRight,Search,Trash2} from 'lucide-react';
import {useState,type FormEvent,type ReactNode} from 'react';
import {ActivityHistory} from '../activity/history';
import {api,message} from '../api';

type Generation={usedSeconds:number;reservedSeconds:number;limitSeconds:number;remainingSeconds:number;completed:number;resetsAt:string};
type Account={_id:string;name:string;email:string;role:string;disabled:boolean;adminWebPlan?:'web-creator'|'web-studio';deletionStartedAt?:string;jobLimit:number;storageLimit:number;lastSeen?:string;createdAt?:string;profile?:Record<string,string>};
type UserRow=Account&{generation:Generation;activity:{active:number;exported:number};plan?:string};
type Job={_id:string;kind:string;status:string;progress:number;error?:string;createdAt:string;updatedAt:string;owner?:{email:string};project?:{name:string}};
type Subscription={_id:string;owner?:{email:string};plan:string;status:string;mode:string;paidThrough?:string;cancelScheduled?:boolean};
type Payment={_id:string;owner?:{email:string};plan:string;mode:string;amount:number;currency:string;paidAt:string};
type UserDetail={user:Account;generation:Generation;storage:{bytes:number;sourceBytes:number;previewBytes:number;exportBytes:number;pendingBytes:number;activeJobs:number};
  projects:{_id:string;name:string;updatedAt:string;bytes?:number;duration?:number;archivedAt?:string}[]; jobs:Job[];subscriptions:Subscription[];payments:Payment[]};
export type Report={users:number;activeUsers:number;projects:number;videos:number;worker:number|null;matchingUsers:number;list:UserRow[];recentJobs:Job[];
  generation:{completed:number;failed:number;seconds:number};signups:number;paidAccounts:number;exports:number;accountPreview:boolean;
  sourceBytes:number;previewBytes:number;exportBytes:number;pendingBytes:number;storage:number;
  largestAccounts:{_id:string;email?:string;bytes:number}[];
  cloud:null|{kind:string;waiting?:number;active?:number;failed?:number;unavailable?:boolean}[]};


const minutes=(seconds:number)=>formatGenerationMinutes(seconds,false);
const size=(bytes:number)=>new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format((bytes ?? 0)/1048576)+' MiB';
const date=(value?:string)=>value?new Date(value).toLocaleString():'—';
const humanJob=(kind:string)=>({metadata:'Upload processing',render:'MP4 export',transcription:'Transcription'})[kind]??kind;
const profileLabels:Record<string,string>={phone:'Phone',language:'Language',gender:'Gender',address1:'Address',address2:'Address line 2',
  city:'City',state:'State',postalCode:'Postal code',country:'Country'};
const currency=(amount:number,unit:string)=>new Intl.NumberFormat(undefined,{style:'currency',currency:/^[A-Z]{3}$/.test(unit)?unit:'INR'}).format(amount/100);

function Table({columns,rows,empty='No records found.'}:{columns:string[];rows:{id:string;cells:ReactNode[]}[];empty?:string}) {
  if(!rows.length) return <p className="owner-empty">{empty}</p>;
  return <div className="owner-table"><table><thead><tr>{columns.map(column=><th scope="col" key={column}>{column}</th>)}</tr></thead>
    <tbody>{rows.map(({id,cells})=><tr key={id}>{cells.map((cell,index)=><td key={index} data-label={columns[index]}>{cell}</td>)}</tr>)}</tbody></table></div>;
}
function Stats({values}:{values:[string,ReactNode][]}) {
  return <dl className="owner-stats">{values.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value??'—'}</dd></div>)}</dl>;
}
function Pager({page,setPage,more}:{page:number;setPage:(page:number)=>void;more:boolean}) {
  return <div className="owner-pager"><button type="button" aria-label="Previous page" disabled={page===1} onClick={()=>setPage(page-1)}><ChevronLeft size={16}/></button>
    <span>Page {page}</span><button type="button" aria-label="Next page" disabled={!more||page>=10000} onClick={()=>setPage(page+1)}><ChevronRight size={16}/></button></div>;
}
function Load({error,label}:{error:unknown;label:string}) {
  return <p role={error?'alert':'status'}>{error?message(error):'Loading '+label+'…'}</p>;
}
function Status({value}:{value:string}) {
  return <span className="owner-status" data-state={value}>{value}</span>;
}
export function Overview({report}:{report:Report}) {
  const [days,setDays]=useState('30');
  const windowReport=useQuery({queryKey:['admin','window',days],queryFn:()=>api<Report>('/admin?days='+days),enabled:days!=='30',retry:false});
  const range=days==='30'?report:windowReport.data;
  const completed=report.generation?.completed??0, failed=report.generation?.failed??0;
  const total=completed+failed;
  return <>
    {report.accountPreview&&<p className="owner-note">Local account preview. Cloud processing and billing use separate services.</p>}
    <Stats values={[[ 'Total users',report.users],['Signed in within 30 days',report.activeUsers],['Paid accounts',report.paidAccounts],
      ['Projects',report.projects]]}/>
    <div className="owner-overview-grid">
      <section className="owner-panel">
        <h2>Generations this month</h2>
        {report.generation&&total>0&&<div className="owner-outcome-bar" aria-hidden="true">
          <span style={{width:(completed/total*100)+'%'}}/><span style={{width:(failed/total*100)+'%'}}/>
        </div>}
        <Stats values={[[ 'Successful',report.generation?.completed],['Failed',report.generation?.failed],['Generation time',minutes(report.generation?.seconds)]]}/>
      </section>
      <section className="owner-panel">
        <h2>Queue health</h2>
        <Stats values={[[ 'Metadata workers',report.worker],['Uploaded videos',report.videos]]}/>
        {report.cloud?.length ? <ul className="owner-queue-summary">{report.cloud.map(queue=><li key={queue.kind}>
          <strong>{humanJob(queue.kind)}</strong>
          <span>{queue.unavailable ? 'Unavailable' : `${queue.waiting??'—'} waiting · ${queue.active??'—'} running · ${queue.failed??'—'} failed`}</span>
        </li>)}</ul> : <p>Cloud queue data unavailable.</p>}
      </section>
    </div>
    <section className="owner-panel"><div className="owner-heading"><h2>Recent activity</h2><label>Period<select value={days} onChange={event=>setDays(event.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label></div>
      {range?<Stats values={[[ 'New signups',range.signups],['Completed MP4 exports',range.exports]]}/>:<Load error={windowReport.error} label="activity"/>}
      <JobTable jobs={report.recentJobs??[]}/>
    </section>
  </>;
}
export function Storage({report}:{report:Report}) {
  const breakdown=[report.sourceBytes,report.previewBytes,report.exportBytes,report.pendingBytes];
  const knownBytes=breakdown.reduce((total,value)=>total+(value??0),0);
  return <>
    <Stats values={[[ 'Total stored',size(report.storage)],['Originals',size(report.sourceBytes)],['Previews',size(report.previewBytes)],
      ['Exports',size(report.exportBytes)],['Pending uploads',size(report.pendingBytes)]]}/>
    {knownBytes>0&&<section className="owner-panel">
      <h2>Storage breakdown</h2>
      <div className="owner-outcome-bar owner-storage-bar" aria-hidden="true">
        {breakdown.map((value,index)=><span key={index} style={{width:((value??0)/knownBytes*100)+'%'}}/>)}
      </div>
      <ul className="owner-storage-legend">{['Originals','Previews','Exports','Pending uploads'].map(label=><li key={label}>{label}</li>)}</ul>
    </section>}
    <section className="owner-panel"><h2>Largest accounts by project media</h2>
      <Table columns={['Account','Originals and previews']} rows={(report.largestAccounts??[]).map(row=>({id:row._id,cells:[row.email??'Account unavailable',size(row.bytes)]}))}/>
    </section>
    <section className="owner-panel"><h2>Queue health</h2><p>{report.worker===null?'Metadata worker count unavailable':report.worker+' metadata workers'}</p>
      {report.cloud?<Table columns={['Queue','Waiting','Running','Failed jobs retained']} rows={report.cloud.map(row=>({id:row.kind,
        cells:[humanJob(row.kind),row.waiting??'Unavailable',row.active??'Unavailable',row.failed??'Unavailable']}))}/>:<p>Cloud queues are unavailable in this environment.</p>}
    </section>
  </>;
}
const planName=(plan?:string)=>plan==='web-studio'?'Studio':plan==='web-creator'?'Creator':'Free';
export function UsersView({email,selected,onSelect}:{email:string;selected:string;onSelect:(id?:string)=>void}) {
  const [removed,setRemoved]=useState(false);
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('');
  const [plan,setPlan]=useState('');
  const [days,setDays]=useState('');
  const [page,setPage]=useState(1);
  const params=new URLSearchParams({search,page:String(page)});
  if(status) params.set('status',status);
  if(plan) params.set('plan',plan);
  if(days) params.set('joined',days);
  const query=useQuery({queryKey:['admin','users',params.toString()],queryFn:()=>api<Report>('/admin?'+params),enabled:!selected,retry:false,refetchInterval:20000});
  if(selected) return <UserDetailView key={selected} id={selected} email={email} back={()=>onSelect()} onDeleted={()=>{setRemoved(true);onSelect();}}/>;
  return <section className="owner-panel">
    {removed && <p role="status">User and stored account data deleted.</p>}
    <div className="owner-filters"><label className="owner-filter-wide"><Search size={15}/> Search users<input type="search" maxLength={100} value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} placeholder="Name or email"/></label>
      <label>Status<select value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}><option value="">All statuses</option><option value="enabled">Enabled</option><option value="disabled">Disabled</option></select></label>
      <label>Web plan<select value={plan} onChange={event=>{setPlan(event.target.value);setPage(1);}}><option value="">All plans</option><option value="free">Free</option><option value="web-creator">Creator</option><option value="web-studio">Studio</option></select></label>
      <label>Joined<select value={days} onChange={event=>{setDays(event.target.value);setPage(1);}}><option value="">Any time</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>
    </div>
    {query.data?<><p>{query.data.matchingUsers} matching accounts</p>
      <Table columns={['Account','Status','Plan','Generations','Used / left','Active jobs','Last sign-in','Details']} rows={query.data.list.map(user=>({id:user._id,cells:[
        <div key="account">{user.name}<small>{user.email}</small></div>,<Status key="status" value={user.disabled?'disabled':'enabled'}/>,planName(user.plan),
        user.generation?.completed??'—',user.generation?minutes(user.generation.usedSeconds)+' / '+minutes(user.generation.remainingSeconds):'—',
        user.activity?.active??0,date(user.lastSeen),<button key="detail" type="button" aria-label={'Open '+user.email} onClick={()=>onSelect(user._id)}><ArrowRight size={16}/></button>]}))}/>
      <Pager page={page} setPage={setPage} more={page*25<query.data.matchingUsers}/>
    </>:<Load error={query.error} label="accounts"/>}
  </section>;
}
function UserDetailView({id,email,back,onDeleted}:{id:string;email:string;back:()=>void;onDeleted:()=>void}) {
  const client=useQueryClient();
  const query=useQuery({queryKey:['admin','user',id],queryFn:()=>api<UserDetail>('/admin/users/'+id),retry:false,refetchInterval:10000});
  const change=useMutation({mutationFn:({path,method,body}:{path?:string;method:string;body:object})=>api('/admin/users/'+id+(path??''),method,body),
    onSuccess:()=>client.invalidateQueries({queryKey:['admin']})});
  const [deleteEmail,setDeleteEmail]=useState('');
  const [confirmDeletion,setConfirmDeletion]=useState(false);
  const remove=useMutation({
    mutationFn:(confirmation:string)=>api('/admin/users/'+id,'DELETE',{email:confirmation}),
    onSuccess:()=>{
      client.removeQueries({queryKey:['admin','user',id]});
      void client.invalidateQueries({queryKey:['admin']});
      onDeleted();
    },
    onError:()=>void client.invalidateQueries({queryKey:['admin','user',id]}),
  });
  const [creditKey,setCreditKey]=useState('');
  const [creditRequest,setCreditRequest]=useState('');
  const [revision,setRevision]=useState(0);
  const detail=query.data;
  const profile=Object.entries(profileLabels).flatMap(([field,label]):[string,string][]=>{
    const value=detail?.user.profile?.[field]?.trim();
    return value?[[label,value]]:[];
  });
  function submit(event:FormEvent<HTMLFormElement>,kind:'limits'|'credits'|'sessions'|'access'|'plan') {
    event.preventDefault();
    if(!detail||change.isPending||remove.isPending) return;
    const form=event.currentTarget, fields=new FormData(form);
    const reason=String(fields.get('reason')??'').trim();
    const account=detail.user;
    if(kind==='limits') change.mutate({method:'PATCH',body:{reason,jobLimit:Number(fields.get('jobs')),
      storageLimit:Math.round(Number(fields.get('storage'))*1048576)}},{onSuccess:()=>setRevision(value=>value+1)});
    else if(kind==='access') change.mutate({method:'PATCH',body:{reason,disabled:!account.disabled}},{onSuccess:()=>form.reset()});
    else if(kind==='plan') change.mutate({path:'/plan',method:'PUT',body:{reason,plan:fields.get('plan')||null}},
      {onSuccess:()=>setRevision(value=>value+1)});
    else if(kind==='sessions') change.mutate({path:'/revoke-sessions',method:'POST',body:{reason}},{onSuccess:()=>form.reset()});
    else {
      const minutes=Number(fields.get('minutes'));
      const payload=JSON.stringify([minutes,reason]);
      const key=creditKey&&creditRequest===payload?creditKey:crypto.randomUUID();
      setCreditKey(key);setCreditRequest(payload);
      change.mutate({path:'/credits',method:'POST',body:{key,minutes,reason}},{onSuccess:()=>{form.reset();setCreditKey('');setCreditRequest('');}});
    }
  }
  return <>
    <div className="owner-actions"><button type="button" onClick={back}><ArrowLeft size={16}/> All users</button></div>
    {!detail?<Load error={query.error} label="user details"/>:<>
      <section className="owner-panel"><h2>{detail.user.name}</h2><p>{detail.user.email} · {detail.user.role}</p>
        <Stats values={[[ 'Account',detail.user.deletionStartedAt?'Deletion pending':detail.user.disabled?'Disabled':'Enabled'],['Joined',date(detail.user.createdAt)],['Last sign-in',date(detail.user.lastSeen)],
          ['Active jobs',detail.storage.activeJobs],['Successful generations',detail.generation.completed],['Used',minutes(detail.generation.usedSeconds)],
          ['Reserved',minutes(detail.generation.reservedSeconds)],['Remaining',minutes(detail.generation.remainingSeconds)],
          ['Monthly allowance',minutes(detail.generation.limitSeconds)],['Next reset',date(detail.generation.resetsAt)],
          ['Total stored',size(detail.storage.bytes)],['Reserved uploads',size(detail.storage.pendingBytes)]]}/>
      </section>
      {profile.length>0&&<section className="owner-panel"><h2>Profile details</h2><Stats values={profile}/></section>}
      <section className="owner-panel"><ActivityHistory path={'/admin/users/'+id+'/activity'}/></section>
      {change.error&&<p role="alert">{message(change.error)}</p>}
      {change.isSuccess&&<p role="status">Account action saved.</p>}
      {!detail.user.deletionStartedAt && <section className="owner-panel"><h2>Account controls</h2>
        <div className="owner-control-grid">
          {detail.user.email!==email && detail.user.role!=='admin' && <form key={'plan-'+revision} className="owner-form" onSubmit={event=>submit(event,'plan')}>
            <h3>Manual web plan</h3>
            <p>Grant Creator or Studio access without starting a paid subscription.</p>
            <label>Manual plan<select name="plan" defaultValue={detail.user.adminWebPlan??''}>
              <option value="">No manual upgrade</option><option value="web-creator">Creator</option><option value="web-studio">Studio</option>
            </select></label>
            <Reason/><button type="submit" className="desk-primary" disabled={change.isPending||remove.isPending}>Save plan</button>
          </form>}
          {detail.user.email!==email&&<form key={revision} className="owner-form" onSubmit={event=>submit(event,'limits')}>
            <h3>Limits</h3>
            <label>Simultaneous processing jobs<input name="jobs" type="number" min="0" max="10" defaultValue={detail.user.jobLimit} required/></label>
            <label>Storage limit (MiB)<input name="storage" type="number" min="0" step="any" defaultValue={detail.user.storageLimit/1048576} required/></label>
            <Reason/><button type="submit" className="desk-primary" disabled={change.isPending}>Save limits</button>
          </form>}
          <form className="owner-form" onSubmit={event=>submit(event,'credits')}>
            <h3>Grant minutes this month</h3><label>Extra minutes<input name="minutes" type="number" min="1" max="10000" required/></label>
            <Reason/><button type="submit" disabled={change.isPending}>Grant minutes</button>
          </form>
          {detail.user.email!==email&&<>
            <form className="owner-form" onSubmit={event=>submit(event,'access')}><h3>Account access</h3><Reason/>
              <button type="submit" disabled={change.isPending}>{detail.user.disabled?'Enable account':'Disable account'}</button></form>
            <form className="owner-form" onSubmit={event=>submit(event,'sessions')}><h3>Active sessions</h3><Reason/>
              <button type="submit" disabled={change.isPending}>Sign out all sessions</button></form>
          </>}
        </div>
      </section>}
      {detail.user.email!==email && <section className="owner-panel owner-account-deletion">
        <h2>Delete account</h2>
        <p>Permanently remove this account, its projects, stored media, exports and activity. Videos kept in the user’s browser must be cleared there.</p>
        {(detail.user.deletionStartedAt || confirmDeletion)
          ? <form className="owner-form" onSubmit={event=>{
            event.preventDefault();
            if(deleteEmail.trim().toLowerCase()===detail.user.email.toLowerCase()) remove.mutate(deleteEmail.trim());
          }}>
            <label>Type {detail.user.email} to confirm<input type="email" autoComplete="off" value={deleteEmail}
              onChange={event=>setDeleteEmail(event.target.value)} required disabled={remove.isPending}/></label>
            <div className="owner-actions">
              <button type="submit" className="owner-delete-button" disabled={remove.isPending || change.isPending || deleteEmail.trim().toLowerCase()!==detail.user.email.toLowerCase()}>
                <Trash2 size={15}/>{remove.isPending?'Deleting…':detail.user.deletionStartedAt?'Retry deletion':'Delete permanently'}
              </button>
              {!detail.user.deletionStartedAt && <button type="button" disabled={remove.isPending}
                onClick={()=>{setConfirmDeletion(false);setDeleteEmail('');remove.reset();}}>Cancel</button>}
            </div>
          </form>
          : <div><button type="button" className="owner-delete-button" onClick={()=>setConfirmDeletion(true)}><Trash2 size={15}/> Delete user</button></div>}
        {remove.error && <p role="alert">{message(remove.error)}</p>}
      </section>}
      <section className="owner-panel"><h2>Recent projects</h2><Table columns={['Project','Status','Duration','Size','Updated']} rows={detail.projects.map(row=>({id:row._id,cells:[row.name,row.archivedAt?'Saved draft':'Active',row.duration?minutes(row.duration):'—',size(row.bytes??0),date(row.updatedAt)]}))}/></section>
      <section className="owner-panel"><h2>Processing timeline</h2><JobTable jobs={detail.jobs}/></section>
      <BillingTables subscriptions={detail.subscriptions} payments={detail.payments}/>
    </>}
  </>;
}
function Reason() {
  return <label>Reason<input name="reason" placeholder="Required for the audit log" required minLength={3} maxLength={300}/></label>;
}
function JobTable({jobs,retry}:{jobs:Job[];retry?:(job:Job)=>void}) {
  return <Table columns={['Account / project','Job','Status','Progress','Submitted','Details']} rows={jobs.map(job=>({id:job._id,cells:[
    <div key="owner">{job.owner?.email??'—'}{job.project?.name&&<small>{job.project.name}</small>}</div>,humanJob(job.kind),
    <Status key="status" value={job.status}/>,(job.progress??0)+'%',date(job.createdAt),
    <div key="details">{job.error?<details className="owner-job-error"><summary>Error details</summary><p>{job.error}</p></details>:'—'}
      {retry&&job.status==='failed'&&['render','metadata'].includes(job.kind)&&<small><button type="button" onClick={()=>retry(job)}>Retry job</button></small>}</div>,
  ]}))}/>;
}
export function Jobs() {
  const [page,setPage]=useState(1);
  const [kind,setKind]=useState('');
  const [status,setStatus]=useState('');
  const [days,setDays]=useState('');
  const [search,setSearch]=useState('');
  const [selected,setSelected]=useState<Job>();
  const client=useQueryClient();
  const params=new URLSearchParams({page:String(page),search});
  if(kind) params.set('kind',kind);
  if(status) params.set('status',status);
  if(days) params.set('days',days);
  const query=useQuery({queryKey:['admin','jobs',params.toString()],queryFn:()=>api<{rows:Job[];more:boolean;cloudProcessing:boolean}>('/admin/jobs?'+params),retry:false,refetchInterval:10000});
  const retry=useMutation({mutationFn:({id,reason}:{id:string;reason:string})=>api('/admin/jobs/'+id+'/retry','POST',{reason}),
    onSuccess:async()=>{setSelected(undefined);await client.invalidateQueries({queryKey:['admin']});}});
  return <section className="owner-panel">
    <div className="owner-filters">
      <label className="owner-filter-wide">Account or project<input type="search" maxLength={100} value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} placeholder="Email or project name"/></label>
      <label>Job type<select value={kind} onChange={event=>{setKind(event.target.value);setPage(1);}}><option value="">All job types</option>{['metadata','transcription','render'].map(value=><option key={value} value={value}>{humanJob(value)}</option>)}</select></label>
      <label>Status<select value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}><option value="">All statuses</option>{['queued','running','retrying','completed','failed','cancelled','cancelling','stalled'].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Submitted<select value={days} onChange={event=>{setDays(event.target.value);setPage(1);}}><option value="">Any time</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>
    </div>
    {selected&&<form className="owner-form owner-panel" onSubmit={event=>{
      event.preventDefault();retry.mutate({id:selected._id,reason:String(new FormData(event.currentTarget).get('reason'))});
    }}><h3>Retry {humanJob(selected.kind).toLowerCase()}</h3><Reason/><div className="owner-actions">
      <button type="submit" disabled={retry.isPending}>Queue retry</button><button type="button" disabled={retry.isPending} onClick={()=>{setSelected(undefined);retry.reset();}}>Cancel</button></div></form>}
    {retry.error&&<p role="alert">{message(retry.error)}</p>}
    {retry.isSuccess&&<p role="status">Retry recorded.</p>}
    {query.data?<><JobTable jobs={query.data.rows} retry={query.data.cloudProcessing?setSelected:undefined}/><Pager page={page} setPage={setPage} more={query.data.more}/></>:<Load error={query.error} label="jobs"/>}
  </section>;
}
function BillingTables({subscriptions,payments}:{subscriptions:Subscription[];payments:Payment[]}) {
  return <>
    <section className="owner-panel"><h2>Subscriptions</h2><Table columns={['Account','Plan','Mode','Status','Paid through','Cancellation']} rows={subscriptions.map(row=>({id:row._id,
      cells:[row.owner?.email??'—',row.plan,row.mode,<Status key="status" value={row.status}/>,date(row.paidThrough),row.cancelScheduled?'Scheduled':'—']}))}/></section>
    <section className="owner-panel"><h2>Payments</h2><Table columns={['Account','Plan','Mode','Amount','Paid at']} rows={payments.map(row=>({id:row._id,
      cells:[row.owner?.email??'—',row.plan,row.mode,currency(row.amount,row.currency),date(row.paidAt)]}))}/></section>
  </>;
}
export function Billing() {
  const [page,setPage]=useState(1);
  const [mode,setMode]=useState('');
  const query=useQuery({queryKey:['admin','billing',page,mode],queryFn:()=>api<{subscriptions:Subscription[];payments:Payment[];more:boolean;configured:boolean}>('/admin/billing?'+new URLSearchParams({page:String(page),...(mode?{mode}:{})})),retry:false});
  return <>
    <div className="owner-filters"><label>Razorpay mode<select value={mode} onChange={event=>{setMode(event.target.value);setPage(1);}}><option value="">Test and live</option><option value="live">Live</option><option value="test">Test</option></select></label></div>
    {query.data?<>{!query.data.configured&&<p className="owner-note">Razorpay is unconfigured in this environment.</p>}
      <BillingTables {...query.data}/><Pager page={page} setPage={setPage} more={query.data.more}/></>:<Load error={query.error} label="billing"/>}
  </>;
}
export function Audit() {
  const [page,setPage]=useState(1);
  const query=useQuery({queryKey:['admin','audit',page],queryFn:()=>api<{more:boolean;rows:{_id:string;target:string;actor?:string;entry:{action:string;reason?:string;at:string;before?:unknown;after?:unknown}}[]}>('/admin/audit?page='+page),retry:false});
  return <section className="owner-panel">
    {query.data?<><Table columns={['Date','Administrator','Target','Action','Reason','Changes']} rows={query.data.rows.map(({_id,entry,actor,target},index)=>({id:_id+':'+index,
      cells:[date(entry.at),actor??'Unknown administrator',target,entry.action,entry.reason??'—',
        <details key="diff"><summary>View changes</summary><pre>{JSON.stringify({before:entry.before,after:entry.after},null,2)}</pre></details>]}))}/>
      <Pager page={page} setPage={setPage} more={query.data.more}/></>:<Load error={query.error} label="audit log"/>}
  </section>;
}
