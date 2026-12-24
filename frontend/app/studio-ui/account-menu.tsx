'use client';

import Link from 'next/link';
import { ChevronDown, FolderOpen, LayoutDashboard, LogOut, Settings, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import './account-menu.css';

export function Avatar({name='',picture}:{name?:string;picture?:string}){
  const [failed,setFailed]=useState<string>();
  const initials=name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
  return <span className="desk-avatar" aria-hidden="true">
    {picture?.startsWith('https://') && failed!==picture
      ? <img src={picture} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(picture)}/>
      : initials || <UserRound size={16}/>}
  </span>;
}

export function AccountMenu({account,onLogout,signingOut,showProjects,clipper=false}:{account:{name:string;email:string;role:string;picture?:string;googleAccount?:boolean};onLogout?:()=>void;signingOut?:boolean;showProjects?:boolean;clipper?:boolean}){
  const menu=useRef<HTMLDetailsElement>(null);
  const close=()=>{if(menu.current)menu.current.open=false;};
  useEffect(()=>{
    const dismiss=(event:PointerEvent)=>{
      const details=menu.current;
      if(details?.open && event.target instanceof Node && !details.contains(event.target)) details.open=false;
    };
    document.addEventListener('pointerdown',dismiss);
    return ()=>document.removeEventListener('pointerdown',dismiss);
  },[]);
  return <details className="account-dropdown" ref={menu} onKeyDown={event=>{
    if(event.key==='Escape'&&menu.current?.open){
      event.stopPropagation();close();menu.current?.querySelector('summary')?.focus();
    }
  }}>
    <summary aria-label="Account menu"><Avatar name={account.name} picture={account.picture}/><ChevronDown size={13} aria-hidden="true"/></summary>
    <div className="account-dropdown-panel">
      <div className="account-dropdown-identity">
        <Avatar name={account.name} picture={account.picture}/>
        <div><strong>{account.name}</strong><p>{account.email}</p>{account.googleAccount && <small>Google account</small>}</div>
      </div>
      {showProjects && <Link href="/studio" onClick={close}><FolderOpen size={16}/> Projects</Link>}
      {!clipper && <Link href="/profile" onClick={close}><UserRound size={16}/> Profile</Link>}
      <Link href={clipper?'/clipper/dashboard':account.role==='admin'?'/admin':'/dashboard'} onClick={close}><LayoutDashboard size={16}/> Dashboard</Link>
      {!clipper && <Link href="/account" onClick={close}><Settings size={16}/> Account settings</Link>}
      {onLogout && <button type="button" disabled={signingOut} onClick={onLogout}><LogOut size={16}/> Log out</button>}
    </div>
  </details>;
}
