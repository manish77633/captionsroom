'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, CircleHelp, CreditCard, Film, House } from 'lucide-react';
import { useState } from 'react';
import { api, message } from '../api';
import { Brand } from '../brand';
import { ThemeToggle } from '../theme';
import { AccountMenu } from '../studio-ui/account-menu';
import { DashboardSwitch } from '../studio-ui/dashboard-switch';
import type { StudioAccount } from '../studio-ui/account-studio';
import { loginLink } from '../../../shared/auth-destination';

export function useClipperAccount() {
  const account = useQuery({ queryKey: ['account'], queryFn: () => api<StudioAccount>('/account'), retry: false });
  const usage = useQuery({
    queryKey: ['clipper', 'usage'],
    queryFn: () => api<{ usedSeconds: number; limitSeconds: number; remainingSeconds: number; transcriptionAvailable: boolean }>('/clipper/usage'),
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
    <aside className="clipper-rail">
      <Brand />
      <nav aria-label="Clipper navigation">
        {([
          ['/clipper/dashboard', 'Home', House],
          ['/clipper', 'Clip workspace', Film],
          ['/subscription', 'Plans & usage', CreditCard],
          ['/support', 'Help & support', CircleHelp],
        ] as const).map(([href, title, Icon]) => <Link href={href} key={href} aria-current={path === href ? 'page' : undefined}><Icon size={17} />{title}</Link>)}
      </nav>
      <div className="clipper-rail-usage">
        <strong>Clipper allowance</strong>
        {usage.data ? <><span>{(usage.data.remainingSeconds / 60).toFixed(1)} min left</span>
          <progress aria-label="Clipper minutes used" value={usage.data.usedSeconds} max={usage.data.limitSeconds || 1} />
          <small>Monthly transcription</small></> : <small>{account.data ? (usage.isError ? 'Allowance unavailable' : 'Checking allowance…') : 'Sign in to view your balance'}</small>}
      </div>
    </aside>
    <header className="clipper-header clipper-shell-header">
      <div className="clipper-header-left">
        {path === '/clipper/dashboard' ? <DashboardSwitch active="clipper" /> : <Link href="/clipper/dashboard" className="clipper-header-title">Clipper workspace</Link>}
      </div>
      <div className="clipper-controls-left">
        <ThemeToggle compact />
        <Link href="/subscription" className="clipper-btn clipper-upgrade">Upgrade <ArrowUpRight size={14} /></Link>
        {account.data ? <AccountMenu account={account.data} onLogout={() => void logout()} signingOut={signingOut} />
          : <Link href={loginLink(path)} className="clipper-btn">Sign in</Link>}
      </div>
      {error && <span role="alert">{error}</span>}
    </header>
  </>;
}
