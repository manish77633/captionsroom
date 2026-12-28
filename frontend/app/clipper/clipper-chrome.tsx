'use client';

import '@fontsource-variable/outfit';
import '@fontsource-variable/jetbrains-mono';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, AudioLines, CircleHelp, CreditCard, Film, House, LogIn, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, message } from '../api';
import { ThemeToggle } from '../theme';
import { AccountMenu } from '../studio-ui/account-menu';
import { DashboardSwitch } from '../studio-ui/dashboard-switch';
import type { StudioAccount } from '../studio-ui/account-studio';
import { loginLink } from '../../../shared/auth-destination';

const clipperNav = [
  ['/clipper/dashboard', 'Home', 'Home', House],
  ['/clipper', 'Clip workspace', 'Clipper', Film],
  ['/clipper/plans', 'Plans & usage', 'Plans', CreditCard],
  ['/clipper/support', 'Help & support', 'Support', CircleHelp],
] as const;

export function useClipperAccount() {
  const account = useQuery({ queryKey: ['account'], queryFn: () => api<StudioAccount>('/account'), retry: false });
  const usage = useQuery({
    queryKey: ['clipper', 'usage'],
    queryFn: () => api<{ usedSeconds: number; limitSeconds: number; remainingSeconds: number; transcriptionAvailable: boolean; unlimited?: boolean }>('/clipper/usage'),
    enabled: account.isSuccess, retry: false, refetchInterval: 30000,
  });
  return { account, usage };
}

export function ClipperChrome() {
  const path = usePathname();
  const router = useRouter();
  const client = useQueryClient();
  const { account, usage } = useClipperAccount();
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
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

  async function logout() {
    setSigningOut(true);
    try {
      await api('/auth/logout', 'POST');
      await client.cancelQueries();
      client.clear();
      router.replace('/clip');
    } catch (problem) {
      setError(message(problem));
    } finally {
      setSigningOut(false);
    }
  }

  return <>
    {drawerOpen && <div className="clipper-drawer-backdrop" aria-hidden="true" onClick={() => setDrawerOpen(false)} />}
    <aside className="clipper-rail" data-open={drawerOpen || undefined} onClick={event => {
      if ((event.target as HTMLElement).closest('a')) setDrawerOpen(false);
    }}>
      <div className="clipper-rail-head">
        <Link href="/" className="clipper-brand"><span aria-hidden="true"><AudioLines size={17}/></span>Captionroom</Link>
        <button type="button" className="clipper-drawer-close" aria-label="Close navigation menu" onClick={() => setDrawerOpen(false)}><X size={18}/></button>
      </div>
      <nav aria-label="Clipper navigation">
        {clipperNav.map(([href, title, , Icon]) => <Link href={href} key={href} aria-current={path === href ? 'page' : undefined}><Icon size={17} />{title}</Link>)}
      </nav>
      <div className="clipper-drawer-tools">
        <ThemeToggle />
        <Link href="/clipper/plans" className="clipper-btn clipper-upgrade">Plans <ArrowUpRight size={14} /></Link>
      </div>
      <div className="clipper-rail-usage">
        <strong>Clipper allowance</strong>
        {usage.data ? (usage.data.unlimited || account.data?.role === 'admin' ? <><span>Unlimited (Admin)</span><small>{(usage.data.usedSeconds / 60).toFixed(1)} min used this month</small></> : <><span>{(usage.data.remainingSeconds / 60).toFixed(1)} min left</span>
          <progress aria-label="Clipper minutes used" value={usage.data.usedSeconds} max={usage.data.limitSeconds || 1} />
          <small>Monthly transcription</small></>) : <small>{account.data ? (usage.isError ? 'Allowance unavailable' : 'Checking allowance…') : 'Sign in to view your balance'}</small>}
      </div>
    </aside>
    <header className="clipper-header clipper-shell-header">
      <div className="clipper-shell-start">
        <button type="button" className="clipper-menu-trigger" aria-label="Open navigation menu" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(open => !open)}>
          <Menu size={18} aria-hidden="true" />
        </button>
        <Link href="/" className="clipper-mobile-brand" aria-label="Captionroom home">
          <AudioLines size={14} aria-hidden="true" />
        </Link>
      </div>
      <div className="clipper-shell-switch"><DashboardSwitch active="clipper" /></div>
      <div className="clipper-controls-left">
        <ThemeToggle />
        <span className="clipper-desktop-actions">
          <Link href="/clipper/plans" className="clipper-btn clipper-upgrade">Plans <ArrowUpRight size={14} /></Link>
        </span>
        {account.data ? <AccountMenu clipper account={account.data} onLogout={() => void logout()} signingOut={signingOut} />
          : <Link href={loginLink(path)} className="clipper-btn clipper-signin-btn" aria-label="Sign in"><LogIn size={15} /><span>Sign in</span></Link>}
      </div>
      {error && <span role="alert">{error}</span>}
    </header>
    <nav className="clipper-bottom-nav" aria-label="Clipper mobile navigation">
      {clipperNav.map(([href, , shortLabel, Icon]) => (
        <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
          <Icon size={18} aria-hidden="true" /><span>{shortLabel}</span>
        </Link>
      ))}
    </nav>
  </>;
}
