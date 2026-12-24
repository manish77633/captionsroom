'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Film, Plus, Scissors } from 'lucide-react';
import { ApiError } from '../../api';
import { ClipperChrome, useClipperAccount } from '../clipper-chrome';
import { loadClipperSession, type PersistedClipperSession } from '../../preview/saved-captions';
import '../clipper.css';

export default function ClipperDashboard() {
  const { account, usage } = useClipperAccount();
  const [draft, setDraft] = useState<PersistedClipperSession>();
  useEffect(() => {
    let mounted = true;
    void loadClipperSession().then(session => { if (mounted && session?.sourceKind === 'local' && session.localFile) setDraft(session); }).catch(() => {});
    return () => { mounted = false; };
  }, []);
  const signedOut = account.error instanceof ApiError && account.error.status === 401;

  return <div className="clipper-page clipper-shell clipper-dashboard-shell">
    <ClipperChrome />
    <main className="clipper-container clipper-dashboard">
      <div className="clipper-dashboard-heading">
        <div><h1>My Clipper dashboard</h1><p>{account.data ? `${account.data.name} · Media stays on this device` : 'Find and export clips from your video.'}</p></div>
        <Link className="clipper-btn clipper-btn-primary" href="/clipper">Open workspace <ArrowUpRight size={15} /></Link>
      </div>
      <section className="clipper-dashboard-hero clipper-card">
        <div><span className="clipper-review-kicker">Your video workspace</span><h2>Find the next great moment.</h2><p>Upload a long video, review suggested clips, then render or open any clip in the caption editor.</p>
          <Link href="/clipper" className="clipper-btn clipper-btn-primary"><Plus size={16}/> {draft ? 'Continue workspace' : 'Start clipping'}</Link></div>
        <div className="clipper-dashboard-visual"><img src="/videos/finance-0.webp" alt="Sample clip preview"/><span><Scissors size={18}/> Clip discovery</span></div>
      </section>
      <div className="clipper-dashboard-grid">
      {signedOut ? <div className="clipper-card clipper-dashboard-card">
        <h2>Clipper credits</h2><p>Sign in with your Captionroom account to see your Clipper balance.</p>
        <Link className="clipper-btn" href="/login?returnTo=%2Fclipper%2Fdashboard">Sign in</Link>
      </div> : <section className="clipper-card clipper-dashboard-card" aria-label="Clipper credits">
        <h2>Clipper credits</h2>
        {usage.data ? (usage.data.unlimited || account.data?.role === 'admin' ? <>
          <strong>Unlimited (Admin)</strong>
          <p>{(usage.data.usedSeconds / 60).toFixed(1)} min used this month · No administrator restrictions.</p>
          {!usage.data.transcriptionAvailable && <p>Cloud transcription is unavailable on this deployment.</p>}
        </> : <>
          <strong>{(usage.data.remainingSeconds/60).toFixed(1)} min left</strong>
          <progress aria-label="Clipper minutes used" value={usage.data.usedSeconds} max={usage.data.limitSeconds} />
          <p>Monthly audio transcription allowance. Resets on the first day of each month at 00:00 UTC.</p>
          {!usage.data.transcriptionAvailable && <p>Cloud transcription is unavailable on this deployment.</p>}
        </>) : <p role="status">{account.isError || usage.isError ? 'Credit balance unavailable.' : 'Loading credit balance…'}</p>}
      </section>}
      <section className="clipper-card clipper-dashboard-card">
        <h2><Film size={17} /> Local workspace</h2>
        {draft ? <><strong>{draft.projectName || draft.localName || 'Saved draft'}</strong>
          <p>{draft.clips.length} clips · Saved in this browser</p></> : <p>Choose a video to start a draft on this device.</p>}
        <Link className="clipper-btn" href="/clipper">{draft ? 'Resume draft' : 'Find clips'}</Link>
      </section>
      <section className="clipper-card clipper-dashboard-card">
        <h2>Saved favourites</h2><strong>{draft?.clips.filter(clip => clip.favorite).length ?? 0}</strong>
        <p>Mark the clips you want to revisit in the workspace.</p>
        <Link className="clipper-btn" href="/clipper?favorites=1">View favourites</Link>
      </section>
      </div>
    </main>
  </div>;
}
