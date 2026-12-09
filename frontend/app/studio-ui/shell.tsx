'use client';

import {formatGenerationMinutes as minutes} from './generation';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, AudioLines, ChevronDown, CircleHelp, CreditCard, GraduationCap, House, LayoutDashboard, LogIn, LogOut, Puzzle, Search, Shield, UserRound, Users } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import type { StudioAccount } from './account-studio';
import './studio.css';

const links = [
  ['/studio', 'Projects', House],
  ['/dashboard', 'My dashboard', LayoutDashboard],
  ['/tutorials', 'Tutorials', GraduationCap],
  ['/subscription', 'Plans & usage', CreditCard],
  ['/plugins', 'Plugins', Puzzle],
  ['/refer', 'Invite an editor', Users],
  ['/support', 'Help & support', CircleHelp],
] as const;

const megabytes = (bytes: number) => new Intl.NumberFormat(undefined, {maximumFractionDigits:1}).format(bytes / 1048576) + ' MB';

export function Avatar({ name = '' }: { name?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  return <span className="desk-avatar" aria-hidden="true">{initials || <UserRound size={16} />}</span>;
}

function AccountUsage({ account }: { account: StudioAccount }) {
  const { generation } = account;

  const rows = [
    ['Storage', account.bytes, account.storageLimit, megabytes(account.bytes), megabytes(account.storageLimit)],
    ['Transcription', generation.usedSeconds + generation.reservedSeconds, generation.limitSeconds, minutes(generation.usedSeconds + generation.reservedSeconds), minutes(generation.remainingSeconds)+' left'],
    ['Active jobs', account.activeJobs, account.jobLimit, account.activeJobs, account.jobLimit],
  ] as const;
  return <section className="desk-panel desk-usage">
    <strong>Account usage</strong>
    {rows.map(([label, value, limit, used, available]) => <div key={label}>
      <div><span>{label}</span><span><strong className="desk-usage-used">{used}</strong><span> / {available}</span></span></div>
      <progress value={value} max={limit || 1} aria-label={label} />
    </div>)}
  </section>;
}

export function StudioShell({ children, account, onLogout, workspace, signingOut }: {
  children: ReactNode; account?: StudioAccount; onLogout?: () => void; signingOut?: boolean;
  workspace?: {href:string;label:string;navigation:ReactNode;action?:ReactNode};
}) {
  const path = usePathname();
  const content = useRef<HTMLElement>(null);
  const accountMenu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!content.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tween = gsap.fromTo(content.current, {y: 7, opacity: .85}, {y: 0, opacity: 1, duration: .22, clearProps: 'transform,opacity'});
    return () => { tween.revert(); };
  }, [path]);
  return <div className="desk">
    <aside className="desk-rail">
      <Link href={workspace?.href ?? "/studio"} className="desk-brand"><span aria-hidden="true"><AudioLines size={22}/></span> Captionroom</Link>
      {workspace ? workspace.navigation : <><nav aria-label="Studio">
        {links.map(([href, title, Icon]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}><span className="desk-nav-icon"><Icon size={19} /></span>{title}</Link>)}
        {account?.role === 'admin' && <Link href="/admin" aria-current={path === '/admin' ? 'page' : undefined}><span className="desk-nav-icon"><Shield size={19} /></span>Administration</Link>}
      </nav>
      {account && <div className="desk-rail-footer"><AccountUsage account={account} /></div>}</>}
    </aside>
    <div className="desk-body">
      <header className="desk-toolbar">
        <Link href={workspace?.href ?? "/studio"} className="desk-toolbar-label">{workspace?.label ?? "Caption workspace"}</Link>
        <div className="desk-toolbar-end">
          {workspace ? workspace.action : account && <Link href="/subscription?tab=web" className="desk-button desk-primary">Upgrade <ArrowUpRight size={15}/></Link>}
          {account ? <details className="desk-menu" ref={accountMenu} onKeyDown={event => {
            if (event.key === 'Escape' && accountMenu.current?.open) {
              accountMenu.current.open = false;
              accountMenu.current.querySelector('summary')?.focus();
            }
          }}>
            <summary aria-label="Account menu"><Avatar name={account.name} /><ChevronDown size={16} /></summary>
            <div className="desk-panel">
              <div><strong>{account.name}</strong><p>{account.email}</p></div>
              <Link href="/profile" onClick={() => { if (accountMenu.current) accountMenu.current.open = false; }}><UserRound size={17} /> Profile</Link>
              {workspace && <Link href="/dashboard"><LayoutDashboard size={17}/> My dashboard</Link>}
              <button type="button" disabled={signingOut} onClick={onLogout}><LogOut size={17} /> Log out</button>
            </div>
          </details> : <Link href="/login" className="desk-button"><LogIn size={17} /> Sign in</Link>}
        </div>
      </header>
      <main className="desk-main" ref={content}>{children}</main>
      <Link href="/support" className="desk-help" aria-label="Open support center"><CircleHelp size={20} /></Link>
    </div>
  </div>;
}

export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="desk-search"><Search size={18} /><input type="search" maxLength={100} aria-label={label} placeholder={label} value={value} onChange={event => onChange(event.target.value)} /></label>;
}
