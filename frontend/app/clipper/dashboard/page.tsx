'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Film, Scissors } from 'lucide-react';
import { api, ApiError } from '../../api';
import { Brand } from '../../brand';
import { ThemeToggle } from '../../theme';
import { loadClipperSession, type PersistedClipperSession } from '../../preview/saved-captions';
import '../clipper.css';

export default function ClipperDashboard() {
  const account = useQuery({ queryKey: ['account'], queryFn: () => api<{ name: string }>('/account'), retry: false });
  const usage = useQuery({
    queryKey: ['clipper', 'usage'],
    queryFn: () => api<{ usedSeconds: number; limitSeconds: number; remainingSeconds: number; transcriptionAvailable: boolean }>('/clipper/usage'),
    enabled: account.isSuccess,
    retry: false,
  });
  const [draft, setDraft] = useState<PersistedClipperSession>();
  useEffect(() => {
    let mounted = true;
    void loadClipperSession().then(session => { if (mounted && session?.sourceKind === 'local' && session.localFile) setDraft(session); }).catch(() => {});
    return () => { mounted = false; };
  }, []);
  const signedOut = account.error instanceof ApiError && account.error.status === 401;

  return <div className="clipper-page">
    <header className="clipper-header">
      <div className="clipper-header-left">
        <Brand />
        <nav className="mode-switcher" aria-label="Workspace mode">
          <Link href="/dashboard">Captioner</Link>
          <Link href="/clipper/dashboard" aria-current="page"><Scissors size={14} />Clipper</Link>
        </nav>
      </div>
      <ThemeToggle compact />
    </header>
    <main className="clipper-container clipper-dashboard">
      <div className="clipper-dashboard-heading">
        <div><h1>Clipper Studio</h1><p>{account.data ? `${account.data.name} · Media stays on this device` : 'Find and export clips from your video.'}</p></div>
        <Link className="clipper-btn clipper-btn-primary" href="/clipper">Open workspace <ArrowUpRight size={15} /></Link>
      </div>
      {signedOut ? <div className="clipper-card clipper-dashboard-card">
        <h2>Clipper credits</h2><p>Sign in with your Captionroom account to see your Clipper balance.</p>
        <Link className="clipper-btn" href="/login?returnTo=%2Fclipper%2Fdashboard">Sign in</Link>
      </div> : <section className="clipper-card clipper-dashboard-card" aria-label="Clipper credits">
        <h2>Clipper credits</h2>
        {usage.data ? <>
          <strong>{(usage.data.remainingSeconds/60).toFixed(1)} min left</strong>
          <progress aria-label="Clipper minutes used" value={usage.data.usedSeconds} max={usage.data.limitSeconds} />
          <p>Monthly audio transcription allowance. Resets on the first day of each month at 00:00 UTC.</p>
          {!usage.data.transcriptionAvailable && <p>Cloud transcription is unavailable on this deployment.</p>}
        </> : <p role="status">{account.isError || usage.isError ? 'Credit balance unavailable.' : 'Loading credit balance…'}</p>}
      </section>}
      <section className="clipper-card clipper-dashboard-card">
        <h2><Film size={17} /> Local workspace</h2>
        {draft ? <><strong>{draft.localName ?? 'Saved draft'}</strong>
          <p>{draft.clips.length} clips · Saved in this browser</p></> : <p>Choose a video to start a draft on this device.</p>}
        <Link className="clipper-btn" href="/clipper">{draft ? 'Resume draft' : 'Find clips'}</Link>
      </section>
    </main>
  </div>;
}
