'use client';
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AccountStudio } from '../studio-ui/account-studio';
import { EmailVerification } from '../studio-ui/email-verification';
import { api,message } from '../api';
import type { Style } from '../../../shared/editor';
import type { MediaLimits } from '../../../shared/export-policy';
import { billingPlans } from '../../../shared/billing';

type Account={
  name:string;email:string;verificationRequired?:boolean;verificationEmailSentAt?:string;role?:string;googleAccount?:boolean;bytes:number;storageLimit:number;jobs:number;
  sourceBytes:number;previewBytes:number;exportBytes:number;pendingBytes:number;
  activeJobs:number;jobLimit:number;mediaLimits?:MediaLimits;
  templates:{name:string;style:Style}[];
};
const megabytes=(bytes:number)=>(bytes/1048576).toFixed(1)+' MB';
export default function Account(){
  return <AccountStudio>{() => <AccountSettings />}</AccountStudio>;
}

function AccountSettings(){
  const details=useQuery({queryKey:['account'],queryFn:()=>api<Account>('/account')});
  const [status,setStatus]=useState(''), [error,setError]=useState(''), [busy,setBusy]=useState(false);
  async function run(work:()=>Promise<unknown>,success:string){
    setStatus('');setError('');setBusy(true);
    try{await work();await details.refetch();setStatus(success);}
    catch(e){setError(message(e));}finally{setBusy(false);}
  }
  const submit=(e:FormEvent<HTMLFormElement>,path:string,method:string,ok:string)=>{
    e.preventDefault();const form=e.currentTarget;
    void run(async()=>{await api(path,method,Object.fromEntries(new FormData(form)));if(method==='POST')form.reset();},ok);
  };
  const account=details.data;
  return <section className="desk-container desk-settings">
    <h1>Account settings</h1>
    {account?.verificationRequired && <EmailVerification account={account}/>}
    {account?.role==='admin' && <p className="quiet">Administrator accounts can use Captionroom without email verification.</p>}
    {details.isPending && <p>Loading account…</p>}{details.error && <p className="error" role="alert">{message(details.error)} <Link href="/login">Log in</Link></p>}
    {error && <p className="error" role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    {account && <div className="cards">
      <article className="panel pane-body"><h2>Profile</h2><p>{account.email}</p><form className="stack" onSubmit={e=>submit(e,'/account','PATCH','Profile saved')}>
        <label>Name<input name="name" key={account.name} defaultValue={account.name} required maxLength={100}/></label><button className="accent" disabled={busy}>Save profile</button></form></article>
      {!account.googleAccount && <article className="panel pane-body"><h2>Change password</h2><form className="stack" onSubmit={e=>submit(e,'/account/password','POST','Password updated')}>
        <label>Current password<input name="current" type="password" required autoComplete="current-password"/></label>
        <label>New password<input name="password" type="password" required minLength={10} maxLength={72} autoComplete="new-password"/></label>
        <button disabled={busy}>Update password</button></form></article>}
      <article className="panel pane-body stack"><h2>Usage</h2><p>{megabytes(account.bytes)} of {megabytes(account.storageLimit)} used</p>
        <progress aria-label="Storage used" value={account.bytes} max={account.storageLimit || 1}/>
        <dl className="stack">
          {([
            ['Current web plan',account.mediaLimits?.tier==='web-studio'?billingPlans['web-studio'].name:account.mediaLimits?.tier==='web-creator'?billingPlans['web-creator'].name:'Free'],
            ['Original videos',megabytes(account.sourceBytes ?? 0)],['Previews and thumbnails',megabytes(account.previewBytes ?? 0)],
            ['Rendered exports',megabytes(account.exportBytes ?? 0)],['Reserved uploads',megabytes(account.pendingBytes ?? 0)],
            ['Active jobs',(account.activeJobs ?? 0)+' / '+(account.jobLimit ?? '—')],['Transcription and render jobs',account.jobs],
          ] as const).map(([label,value])=><div className="row spaced" key={label}><dt className="quiet">{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </article>
      <article className="panel pane-body"><h2>Saved templates</h2>{(account.templates??[]).length?(account.templates??[]).map((t,i)=><div className="row spaced" key={i}><span>{t.name}</span>
        <button disabled={busy} onClick={()=>void run(()=>api('/account/templates','PUT',(account.templates??[]).filter((_,n)=>n!==i)),'Template removed')}>Remove</button></div>):<p>Save a style from the editor to use it across projects.</p>}</article>
    </div>}
  </section>;
}

