'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname,useRouter } from 'next/navigation';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ApiError, api, message } from '../api';
import { StudioShell } from './shell';
import { EmailVerification } from './email-verification';
import type {MediaLimits} from '../../../shared/export-policy';

export type StudioAccount = {
  accountPreview?: boolean;
  verificationRequired?: boolean;
  verificationEmailSentAt?: string;
  previewOwner?: string;
  mediaLimits?:MediaLimits;
  name: string; email: string; role: string; picture?:string; createdAt?:string; lastSeen?:string; googleAccount?: boolean;
  maxUploadBytes: number; profile?: Record<string,string>; bytes: number; storageLimit: number; activeJobs: number; jobLimit: number;
  generation: { usedSeconds: number; reservedSeconds: number; limitSeconds: number; remainingSeconds: number; completed: number; resetsAt: string; unlimited?: boolean };
};

export function AccountStudio({ children, admin = false, publicContent }: {
  children: (account: StudioAccount) => ReactNode; admin?: boolean; publicContent?: ReactNode;
}) {
  const router = useRouter();
  const pathname=usePathname();
  const client = useQueryClient();
  const [logoutError, setLogoutError] = useState('');
  const account = useQuery({
    queryKey: ['account'],
    queryFn: () => api<StudioAccount>('/account'),
    refetchInterval: 30000,
    retry: false,
  });
  async function logout() {
    setLogoutError('');
    try {
      await api('/auth/logout', 'POST');
      await client.cancelQueries();
      client.clear();
      router.replace('/');
    } catch (error) {
      setLogoutError(message(error));
    }
  }
  const signInRequired = account.error instanceof ApiError && account.error.status === 401;
  if (!account.data || signInRequired) {
    if (publicContent) return <StudioShell>{publicContent}</StudioShell>;
    return <StudioShell>
      <section className="desk-panel desk-empty">
        <h1>{account.isPending ? 'Loading your studio…' : signInRequired ? 'Sign in to your studio' : 'Studio unavailable'}</h1>
        {signInRequired ? <Link className="desk-button desk-primary" href="/login">Sign in</Link> : account.error && <>
          <p role="alert">{message(account.error)}</p>
          <button type="button" onClick={() => void account.refetch()}>Retry</button>
        </>}
      </section>
    </StudioShell>;
  }
  return <StudioShell account={account.data} onLogout={() => void logout()}>
    {account.data.verificationRequired && pathname!=='/account' &&
      <EmailVerification account={account.data}/>}
    {logoutError && <p role="alert">{logoutError}</p>}
    {admin && account.data.role !== 'admin'
      ? <section className="desk-panel desk-empty"><h1>Administrator access required</h1><Link href="/studio">Back to studio</Link></section>
      : children(account.data)}
  </StudioShell>;
}

export function PublicStudio({children}: {children: ReactNode}) {
  return <AccountStudio publicContent={children}>{() => children}</AccountStudio>;
}
