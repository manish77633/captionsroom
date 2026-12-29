'use client';

import {formatGenerationMinutes as minutes} from '../studio-ui/generation';

import Link from 'next/link';
import {Activity,AudioLines,FolderOpen,UserRound} from 'lucide-react';
import {billingPlans} from '../../../shared/billing';
import {ActivityHistory} from '../activity/history';
import {AccountStudio,type StudioAccount} from '../studio-ui/account-studio';
import './dashboard.css';


const storage=(bytes:number)=>(bytes/1048576).toFixed(1)+' MiB';
const planLabel=(tier?:string)=>tier==='web-studio'?billingPlans['web-studio'].name:tier==='web-creator'?billingPlans['web-creator'].name:'Free';

export default function Dashboard() {
  return <AccountStudio>{account=><UserDashboard account={account}/>}</AccountStudio>;
}
function UserDashboard({account}:{account:StudioAccount}) {
  const {generation}=account;
  const unlimited=account.role==='admin'||generation.unlimited;
  const percent=(seconds:number)=>Math.min(100,Math.max(0,seconds/Math.max(1,generation.limitSeconds)*100));
  const used=percent(generation.usedSeconds);
  const reserved=Math.min(100-used,percent(generation.reservedSeconds));
  return <div className="desk-container my-dashboard">
    <header className="desk-section-head">
      <AudioLines className="my-dashboard-wave" size={180} strokeWidth={.75} aria-hidden="true"/>
      <div><h1>My dashboard</h1><p>{account.name} · {account.email} · {planLabel(account.mediaLimits?.tier)}</p></div>
      <div className="my-dashboard-actions">
        <Link className="desk-button" href="/profile"><UserRound size={16} strokeWidth={1.5}/> Edit profile</Link>
        <Link className="desk-button desk-primary" href="/studio"><FolderOpen size={16} strokeWidth={1.5}/> Open projects</Link>
      </div>
    </header>
    <section className="desk-panel my-dashboard-panel my-dashboard-usage">
      <h2><Activity size={18} aria-hidden="true"/> Monthly usage</h2>
      <div className="my-dashboard-balance">
        <strong>{unlimited?'Unlimited':minutes(generation.remainingSeconds)}</strong>
        <span>{unlimited?'Monthly allowance':'Remaining this month'}</span>
      </div>
      {!unlimited&&<div className="my-dashboard-meter" aria-hidden="true">
        <span style={{width:used+'%'}}/><span style={{width:reserved+'%'}}/>
      </div>}
      <dl>{[
        ['Successful generations',generation.completed],['Used',minutes(generation.usedSeconds)],
        ['Reserved',minutes(generation.reservedSeconds)],
        ...(!unlimited?[['Monthly allowance',minutes(generation.limitSeconds)]]:[]),
        ['Next reset',new Date(generation.resetsAt).toLocaleString()],
      ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
    <div className="desk-panel my-dashboard-panel my-dashboard-history">
      <ActivityHistory key={account.email} path="/account/activity" projectLinks localPreview={account.accountPreview}/>
    </div>
    <section className="desk-panel my-dashboard-panel my-dashboard-account">
      <h2>Account details</h2>
      <dl>{[
        ['Storage',account.role==='admin'?storage(account.bytes)+' / Unlimited':storage(account.bytes)+' / '+storage(account.storageLimit)],
        ['Active jobs',account.role==='admin'?String(account.activeJobs)+' / Unlimited':account.activeJobs+' / '+account.jobLimit],
        ['Joined',account.createdAt?new Date(account.createdAt).toLocaleDateString():'—'],
        ['Last sign-in',account.lastSeen?new Date(account.lastSeen).toLocaleString():'—'],
      ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
  </div>;
}
