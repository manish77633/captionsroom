'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, AudioLines, CircleHelp, CreditCard, Film, House } from 'lucide-react';
import { useState } from 'react';
import { api, message } from '../api';
import { ThemeToggle } from '../theme';
import { AccountMenu } from '../studio-ui/account-menu';
import { DashboardSwitch } from '../studio-ui/dashboard-switch';
import type { StudioAccount } from '../studio-ui/account-studio';
import { loginLink } from '../../../shared/auth-destination';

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
      <Link href="/" className="clipper-brand"><span aria-hidden="true"><AudioLines size={22}/></span>Captionroom</Link>
      <nav aria-label="Clipper navigation">
        {([
          ['/clipper/dashboard', 'Home', House],
          ['/clipper', 'Clip workspace', Film],
          ['/clipper/plans', 'Plans & usage', CreditCard],
          ['/clipper/support', 'Help & support', CircleHelp],
        ] as const).map(([href, title, Icon]) => <Link href={href} key={href} aria-current={path === href ? 'page' : undefined}><Icon size={17} />{title}</Link>)}
      </nav>
      <div className="clipper-rail-usage">
        <strong>Clipper allowance</strong>
        {usage.data ? (usage.data.unlimited || account.data?.role === 'admin' ? <><span>Unlimited (Admin)</span><small>{(usage.data.usedSeconds / 60).toFixed(1)} min used this month</small></> : <><span>{(usage.data.remainingSeconds / 60).toFixed(1)} min left</span>
          <progress aria-label="Clipper minutes used" value={usage.data.usedSeconds} max={usage.data.limitSeconds || 1} />
          <small>Monthly transcription</small></>) : <small>{account.data ? (usage.isError ? 'Allowance unavailable' : 'Checking allowance…') : 'Sign in to view your balance'}</small>}
      </div>
    </aside>
    <header className="clipper-header clipper-shell-header">
      <div className="clipper-shell-switch"><DashboardSwitch active="clipper" /></div>
      <div className="clipper-controls-left">
        <ThemeToggle compact />
        <Link href="/clipper/plans" className="clipper-btn clipper-upgrade">Plans <ArrowUpRight size={14} /></Link>
        {account.data ? <AccountMenu clipper account={account.data} onLogout={() => void logout()} signingOut={signingOut} />
          : <Link href={loginLink(path)} className="clipper-btn">Sign in</Link>}
      </div>
      {error && <span role="alert">{error}</span>}
    </header>
  </>;
}
