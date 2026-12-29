'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Film, Heart, Plus, Scissors } from 'lucide-react';
import { ApiError } from '../../api';
import { ClipperChrome, useClipperAccount } from '../clipper-chrome';
import { loadClipperSession, type PersistedClipperSession } from '../../preview/saved-captions';
import surfaces from '../../landing-elevation.module.css';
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
  const favourites = draft?.clips.filter(clip => clip.favorite) ?? [];
  const preview = draft?.sourceThumbnail ?? (draft ? undefined : '/videos/finance-0.webp');

  return <div className={`clipper-page clipper-shell clipper-dashboard-shell ${surfaces.elevation}`}>
    <ClipperChrome />
    <main className="clipper-container clipper-dashboard">
      <div className="clipper-dashboard-heading">
        <div><h1>My Clipper dashboard</h1><p>{account.data ? `${account.data.name} · Media stays on this device` : 'Find and export clips from your video.'}</p></div>
      </div>
      <div className="clipper-dashboard-grid">
      <section className="clipper-dashboard-hero clipper-card">
        <div><h2>{draft ? draft.projectName || draft.localName || 'Saved draft' : 'Find the next great moment.'}</h2>
          <p>{draft ? `${draft.clips.length} clips · Saved in this browser` : 'Upload a video to discover clips and open them in the caption editor.'}</p>
          <Link href="/clipper" className="clipper-btn clipper-btn-primary"><Plus size={16}/> {draft ? 'Resume draft' : 'Start clipping'}</Link></div>
        <div className="clipper-dashboard-visual">{preview ? <img src={preview} alt={draft ? 'Draft preview' : 'Sample clip preview'}/> : <Film size={42} aria-hidden="true"/>}
          <span><Scissors size={16} aria-hidden="true"/> {draft ? 'Local workspace' : 'Sample clip'}</span></div>
      </section>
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
      <section className="clipper-card clipper-dashboard-card clipper-dashboard-favourites">
        <h2><Heart size={17} aria-hidden="true"/> Saved favourites{favourites.length>0&&` · ${favourites.length}`}</h2>
        {favourites.length>0 ? <>
          <ul>{favourites.slice(0,6).map(clip=><li key={clip.id}>
            {clip.thumbnailDataUrl ? <img src={clip.thumbnailDataUrl} alt=""/> : <Film size={19} aria-hidden="true"/>}
            <span>{clip.title}</span>
          </li>)}</ul>
          <Link className="clipper-btn" href="/clipper?favorites=1">View favourites</Link>
        </> : <p>Favourite clips in the workspace to see them here.</p>}
      </section>
      </div>
    </main>
  </div>;
}
