'use client';

import {formatGenerationMinutes as minutes} from './generation';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, AudioLines, CircleHelp, CreditCard, GraduationCap, House, LayoutDashboard, LogIn, Menu, Puzzle, Search, Shield, Users, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import gsap from 'gsap';
import type { StudioAccount } from './account-studio';
import { AccountMenu } from './account-menu';
import { ThemeToggle } from '../theme';
import surfaces from '../landing-elevation.module.css';
import { DashboardSwitch } from './dashboard-switch';
export { Avatar } from './account-menu';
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

export type MobileTabItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  active?: boolean;
  onClick?: () => void;
};

const megabytes = (bytes: number) => new Intl.NumberFormat(undefined, {maximumFractionDigits:1}).format(bytes / 1048576) + ' MB';

function AccountUsage({ account }: { account: StudioAccount }) {
  const { generation } = account;
  const adminUnlimited = account.role === 'admin' || Boolean(generation.unlimited);

  const rows = adminUnlimited ? [
    ['Storage', 0, 1, megabytes(account.bytes), 'Unlimited'],
    ['Transcription', 0, 1, minutes(generation.usedSeconds + generation.reservedSeconds), 'Unlimited'],
    ['Active jobs', account.activeJobs, Math.max(1, account.activeJobs + 1), account.activeJobs, 'Unlimited'],
  ] as const : [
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
  workspace?: {href:string;label:string;navigation:ReactNode;action?:ReactNode;mobileTabs?:readonly MobileTabItem[]};
}) {
  const path = usePathname();
  const content = useRef<HTMLElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [path]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setDrawerOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  useEffect(() => {
    if (!content.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tween = gsap.fromTo(content.current, {y: 7, opacity: .85}, {y: 0, opacity: 1, duration: .22, clearProps: 'transform,opacity'});
    return () => { tween.revert(); };
  }, [path]);

  const defaultMobileTabs: MobileTabItem[] = [
    { key: 'dashboard', label: 'Home', icon: LayoutDashboard, href: '/dashboard', active: path === '/dashboard' },
    { key: 'studio', label: 'Studio', icon: House, href: '/studio', active: path === '/studio' },
    { key: 'plans', label: 'Plans', icon: CreditCard, href: '/subscription', active: path === '/subscription' },
    account?.role === 'admin'
      ? { key: 'admin', label: 'Admin', icon: Shield, href: '/admin', active: path === '/admin' }
      : { key: 'support', label: 'Support', icon: CircleHelp, href: '/support', active: path === '/support' },
  ];
  const mobileTabs = workspace?.mobileTabs ?? defaultMobileTabs;

  return <div className={`desk ${surfaces.elevation}`}>
    {drawerOpen && <div className="desk-drawer-backdrop" aria-hidden="true" onClick={() => setDrawerOpen(false)} />}
    <aside className="desk-rail" data-open={drawerOpen || undefined} onClick={event => {
      if ((event.target as HTMLElement).closest('a,button')) setDrawerOpen(false);
    }}>
      <div className="desk-rail-head">
        <Link href="/" className="desk-brand"><span aria-hidden="true"><AudioLines size={17}/></span> Captionroom</Link>
        <button type="button" className="desk-drawer-close" aria-label="Close navigation menu" onClick={() => setDrawerOpen(false)}><X size={18}/></button>
      </div>
      {workspace ? workspace.navigation : <><nav aria-label="Studio">
        {links.map(([href, title, Icon]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}><span className="desk-nav-icon"><Icon size={18} /></span>{title}</Link>)}
        {account?.role === 'admin' && <Link href="/admin" aria-current={path === '/admin' ? 'page' : undefined}><span className="desk-nav-icon"><Shield size={18} /></span>Administration</Link>}
      </nav>
      {account && <div className="desk-rail-footer">
        <Link href="/subscription?tab=web" className="desk-button desk-primary desk-drawer-cta">Upgrade <ArrowUpRight size={15}/></Link>
        <AccountUsage account={account} />
      </div>}</>}
    </aside>
    <div className="desk-body">
      <header className="desk-toolbar">
        <div className="desk-toolbar-start">
          <button type="button" className="desk-menu-trigger" aria-label="Open navigation menu" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(open => !open)}>
            <Menu size={18} aria-hidden="true" />
          </button>
          <Link href="/" className="desk-mobile-brand" aria-label="Captionroom home">
            <AudioLines size={14} aria-hidden="true" />
          </Link>
        </div>
        <div className="desk-toolbar-center">
          <DashboardSwitch active={path.startsWith('/clipper') ? 'clipper' : 'captioner'} />
        </div>
        <div className="desk-toolbar-end">
          <ThemeToggle />
          <div className="desk-toolbar-desktop-action">
            {workspace ? workspace.action : account && <Link href="/subscription?tab=web" className="desk-button desk-primary">Upgrade <ArrowUpRight size={15}/></Link>}
          </div>
          {account ? <AccountMenu account={account} onLogout={onLogout} signingOut={signingOut}/>
            : <Link href="/login" className="desk-button desk-signin-btn"><LogIn size={16} /><span>Sign in</span></Link>}
        </div>
      </header>
      <main className="desk-main" ref={content}>{children}</main>
      <Link href="/support" className="desk-help" aria-label="Open support center"><CircleHelp size={20} /></Link>
      <nav className="desk-bottom-nav" aria-label="Mobile navigation">
        {mobileTabs.map(tab => {
          const Icon = tab.icon;
          if (tab.href) {
            return <Link key={tab.key} href={tab.href} aria-current={tab.active ? 'page' : undefined}>
              <Icon size={18} aria-hidden="true" /><span>{tab.label}</span>
            </Link>;
          }
          return <button key={tab.key} type="button" aria-current={tab.active ? 'page' : undefined} onClick={tab.onClick}>
            <Icon size={18} aria-hidden="true" /><span>{tab.label}</span>
          </button>;
        })}
        <button type="button" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}>
          <Menu size={18} aria-hidden="true" /><span>More</span>
        </button>
      </nav>
    </div>
  </div>;
}

export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="desk-search"><Search size={18} /><input type="search" maxLength={100} aria-label={label} placeholder={label} value={value} onChange={event => onChange(event.target.value)} /></label>;
}
