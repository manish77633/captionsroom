'use client';

import Link from 'next/link';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Activity,BookOpen,ClipboardList,CreditCard,Database,FolderOpen,LayoutDashboard,LayoutTemplate,RefreshCw,Users} from 'lucide-react';
import {MotionConfig,motion} from 'motion/react';
import {useRouter,useSearchParams} from 'next/navigation';
import {Suspense,useState} from 'react';
import {ApiError,api,message} from '../api';
import {StudioShell} from '../studio-ui/shell';
import type {StudioAccount} from '../studio-ui/account-studio';
import {Audit,Billing,Jobs,Overview,Storage,UsersView, type Report} from './operations';
import {VideoCatalog} from './videos';
import {TemplateOrderEditor} from './template-order';
import './admin.css';

const sections=[
  ['Overview',LayoutDashboard],['Users',Users],['Jobs',Activity],['Billing',CreditCard],
  ['Storage',Database],['Onboarding videos',BookOpen],['Templates',LayoutTemplate],['Audit log',ClipboardList],
] as const;
type Section=(typeof sections)[number][0];

export default function Admin() {
  return <Suspense fallback={<StudioShell><p>Loading administration…</p></StudioShell>}><AdminConsole/></Suspense>;
}

function AdminConsole() {
  const params=useSearchParams();
  const selected=params.get('user') ?? '';
  const current=selected?'Users':params.get('section');
  const section=sections.find(([label])=>label===current)?.[0] ?? 'Overview';
  function setSection(next:Section,user?:string) {
    const query=new URLSearchParams();
    if(next!=='Overview') query.set('section',next);
    if(user) query.set('user',user);
    window.history.pushState(null,'',query.size?'/admin?'+query:'/admin');
  }
  const [error,setError]=useState('');
  const [signingOut,setSigningOut]=useState(false);
  const router=useRouter(), client=useQueryClient();
  const account=useQuery({queryKey:['account'],queryFn:()=>api<StudioAccount>('/account'),retry:false,refetchInterval:30000});
  const allowed=account.data?.role==='admin' && !account.isError;
  const report=useQuery({queryKey:['admin','overview'],queryFn:()=>api<Report>('/admin'),enabled:allowed&&(section==='Overview'||section==='Storage'),refetchInterval:20000,retry:false});
  async function logout() {
    setError('');setSigningOut(true);
    try {
      await api('/auth/logout','POST');
      await client.cancelQueries();client.clear();router.replace('/');
    } catch(problem) { setError(message(problem));setSigningOut(false); }
  }
  if(!allowed) {
    const anonymous=account.error instanceof ApiError&&account.error.status===401;
    return <StudioShell workspace={{href:"/admin",label:"Administration",navigation:null}}><section className="desk-panel desk-empty"><h1>Captionroom Admin</h1>
      <p>{account.isPending?'Checking your session…':anonymous?'Sign in with your administrator account.':account.isError?message(account.error):'Administrator access required.'}</p>
      {anonymous?<Link className="desk-button desk-primary" href="/login">Sign in</Link>:account.isError?
        <button type="button" onClick={()=>void account.refetch()}>Retry</button>:!account.isPending&&<Link className="desk-button" href="/studio">Open Studio</Link>}
    </section></StudioShell>;
  }
  const workspace={
    href:'/admin',label:'Administration',
    navigation:<><nav aria-label="Administration">{sections.map(([label,Icon])=><button key={label} type="button"
      aria-current={section===label?'page':undefined} onClick={()=>setSection(label)}><span className="desk-nav-icon"><Icon size={19}/></span>{label}</button>)}</nav>
      <div className="desk-rail-footer"><nav aria-label="Workspace">
        <Link href="/dashboard"><span className="desk-nav-icon"><Activity size={19}/></span>My activity</Link>
        <Link href="/studio"><span className="desk-nav-icon"><FolderOpen size={19}/></span>Open Studio</Link>
      </nav></div></>,
    action:<button type="button" onClick={()=>void client.invalidateQueries({queryKey:['admin']})}><RefreshCw size={15}/> Refresh</button>,
    mobileTabs:[
      {key:'Overview',label:'Overview',icon:LayoutDashboard,active:section==='Overview',onClick:()=>setSection('Overview')},
      {key:'Users',label:'Users',icon:Users,active:section==='Users',onClick:()=>setSection('Users')},
      {key:'Jobs',label:'Jobs',icon:Activity,active:section==='Jobs',onClick:()=>setSection('Jobs')},
      {key:'Billing',label:'Billing',icon:CreditCard,active:section==='Billing',onClick:()=>setSection('Billing')},
    ],
  };
  return <MotionConfig reducedMotion="user"><StudioShell account={account.data} signingOut={signingOut} onLogout={()=>void logout()} workspace={workspace}>
    <div className="desk-container owner-console">
      <header className="desk-section-head owner-page-heading">
        <h1>{section}</h1>
        <button type="button" className="owner-mobile-refresh" aria-label="Refresh admin data" onClick={()=>void client.invalidateQueries({queryKey:['admin']})}><RefreshCw size={14}/> Refresh</button>
      </header>
      {error&&<p role="alert">{error}</p>}
      <motion.div key={section} initial={{opacity:0}} animate={{opacity:1}} transition={{duration:.16}} className="owner-content">
        {(section==='Overview'||section==='Storage')&&(report.error?<p role="alert">{message(report.error)}</p>:!report.data?<p role="status">Loading report…</p>:section==='Overview'?<Overview report={report.data}/>:<Storage report={report.data}/>)}
        {section==='Users'&&<UsersView email={account.data?.email ?? ''} selected={selected} onSelect={id=>setSection('Users',id)}/>}
        {section==='Jobs'&&<Jobs/>}
        {section==='Billing'&&<Billing/>}
        {section==='Onboarding videos'&&<VideoCatalog/>}
        {section==='Templates'&&<TemplateOrderEditor/>}
        {section==='Audit log'&&<Audit/>}
      </motion.div>
    </div>
  </StudioShell></MotionConfig>;
}
