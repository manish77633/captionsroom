'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Download, Scissors, SlidersHorizontal, Subtitles, Upload } from 'lucide-react';
import { api } from '../api';
import { ThemeSelect, ThemeToggle } from '../theme';
import { loginLink } from '../../../shared/auth-destination';
import s from './clipper-landing.module.css';

export function ClipperLandingPage() {
  const account = useQuery({ queryKey: ['landing-account'], queryFn: () => api<{role:string}>('/account'), retry: false });
  return (
    <div className={s.page}>
      <header className={s.header}>
        <div className={s.brandGroup}>
          <Link href="/" className={s.brand}>
            <b>C</b> Captionroom
          </Link>
          <nav className={s.modeSwitch} aria-label="Product mode">
            <Link href="/">Captioner</Link>
            <Link href="/clip" aria-current="page">
              <Scissors size={12} aria-hidden="true" />
              Clipper
            </Link>
          </nav>
        </div>

        <div className={s.navActions}>
          <ThemeToggle compact />
          <Link href="/clipper/dashboard">Dashboard</Link>
          <Link className={s.primary} href="/clipper">
            Open Clipper
          </Link>
        </div>
        <div className={s.mobileTheme}><ThemeSelect /></div>
      </header>

      <main className={s.wrap}>
        <section className={s.hero} aria-labelledby="clipper-landing-title">
          <span className={s.eyebrow}>
            <Scissors size={13} aria-hidden="true" />
            Browser-first Clip Discovery
          </span>
          <h1 id="clipper-landing-title">
            Turn one long video into <span>ready-to-post clips.</span>
          </h1>
          <p className={s.heroLead}>
            Upload a video from your device, review suggested moments, trim and reframe each clip, then render or polish it in Captioner.
          </p>

          <div className={s.heroCtaWrap}>
            <Link href="/clipper" className={s.primary}>
              Find clips in my video <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href={account.data ? '/clipper/dashboard' : loginLink('/clipper/dashboard')} className={s.heroAccount}>
              {account.data ? 'Clipper dashboard' : 'Sign in'}
            </Link>
          </div>
        </section>

        {/* 4-Step Story: Upload a video → Review suggested clips → Add subtitles → Download */}
        <section className={s.storySection} aria-label="How Clipper works">
          <div className={s.storyGrid}>
            <article className={s.storyCard}>
              <span className={s.stepNum}>
                <Upload size={13} aria-hidden="true" /> 01
              </span>
              <h2>Upload a video</h2>
              <p>
                Drop an MP4 or MOV from your device. Clipper reads it locally and starts finding the strongest moments right away.
              </p>
            </article>

            <article className={s.storyCard}>
              <span className={s.stepNum}>
                <SlidersHorizontal size={13} aria-hidden="true" /> 02
              </span>
              <h2>Review suggested clips</h2>
              <p>
                Preview ranked moments on one shared player and trim timeline, or adjust start and end handles in seconds.
              </p>
            </article>

            <article className={s.storyCard}>
              <span className={s.stepNum}>
                <Subtitles size={13} aria-hidden="true" /> 03
              </span>
              <h2>Polish in Captioner</h2>
              <p>
                Open the trimmed clip in the full editor to add captions, adjust words, style subtitles and make precise edits.
              </p>
            </article>

            <article className={s.storyCard}>
              <span className={s.stepNum}>
                <Download size={13} aria-hidden="true" /> 04
              </span>
              <h2>Download</h2>
              <p>
                Export one clip, a selected batch, or all clips directly in your browser — or open any clip in Captioner for fine edits.
              </p>
            </article>
          </div>
        </section>

        {/* Visual Product Story Preview */}
        <section className={s.previewSection} aria-label="Clipper workspace preview">
          <div className={s.previewCard}>
            <div className={s.previewMediaBox}>
              <div className={s.previewFrame}>
                <img src="/videos/finance-0.webp" alt="Sample creator frame in Clipper" />

              </div>
              <div className={s.waveBox} aria-hidden="true">
                <img src="/videos/finance-waveform.png" alt="" />
                <span className={s.waveSelection} />
              </div>
            </div>

            <div className={s.previewList}>
              <div className={s.previewClipRow} data-active="true">
                <strong>#1 · Apna ghar kharidne ka dream</strong>
                <span>00:10 – 00:18 (8s) · Score 9.4 · Ready to edit</span>
              </div>
              <div className={s.previewClipRow}>
                <strong>#2 · Home loan EMI planning breakdown</strong>
                <span>00:20 – 00:31 (11s) · Score 9.1 · Ready to edit</span>
              </div>
              <div className={s.previewClipRow}>
                <strong>#3 · Quick approval checklist</strong>
                <span>00:33 – 00:43 (10s) · Score 8.8 · Ready to edit</span>
              </div>
              <Link href="/clipper" className={s.primary} style={{ marginTop: 6 }}>
                Find clips in my video <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        <section className={s.contentSection} aria-labelledby="clipper-tools">
          <div className={s.sectionIntro}><span className={s.eyebrow}>Built for review</span><h2 id="clipper-tools">One place to find, compare and finish clips.</h2><p>Keep the source video in view while you decide which moments are worth sharing.</p></div>
          <div className={s.featureGrid}>
            {[
              ['Review at your pace', 'Switch between a grid, list or one-by-one review. Search clip titles and save favourites for later.'],
              ['Trim with context', 'Use the whole-video timeline, individual frame strips and precise in/out points to refine boundaries.'],
              ['Frame for every format', 'Preview portrait, square or widescreen crops, safe zones and optional face following.'],
              ['From clip to editor', 'Open a moment in Captioner when you need captions, word timing or detailed styling.'],
              ['Export your selections', 'Render a single clip or download selected clips in a batch as real MP4 files.'],
              ['Separate Clipper allowance', 'Use the same Captionroom account and view Clipper transcription minutes independently.'],
            ].map(([title, description]) => <article key={title} className={s.feature}><h3>{title}</h3><p>{description}</p></article>)}
          </div>
        </section>
        <section className={s.contentSection} aria-labelledby="clipper-use-cases">
          <div className={s.sectionIntro}><span className={s.eyebrow}>Made for creators and editors</span><h2 id="clipper-use-cases">Get more from footage you already have.</h2></div>
          <div className={s.useCases}>
            <article><img src="/videos/finance-0.webp" alt="Creator talking to the camera"/><h3>Talking-head videos</h3><p>Find a strong opening, a clear explanation or a complete answer from a longer recording.</p></article>
            <article><img src="/videos/finance-4.webp" alt="People in a recorded conversation"/><h3>Interviews & podcasts</h3><p>Review moments with context and keep the best exchanges in your favourites.</p></article>
            <article><img src="/videos/finance-2.webp" alt="Presenter explaining a topic"/><h3>Lessons & explainers</h3><p>Turn self-contained tips into short clips and take selected moments into the full editor.</p></article>
          </div>
        </section>
        <section className={s.contentSection} aria-labelledby="clipper-faq">
          <div className={s.sectionIntro}><h2 id="clipper-faq">Common questions</h2></div>
          <div className={s.faqGrid}>{[
            ['Do I need to upload my video to the cloud?', 'The source video and local clip drafts stay on your device. Cloud transcription sends extracted speech audio when available.'],
            ['Can I add captions to a clip?', 'Yes. Open the clip in Captioner to add subtitles, select styles and refine word timing.'],
            ['What if a transcript is unavailable?', 'Clipper can suggest ranges based on audio energy and pauses. Review the ranges manually for context.'],
            ['Can I use my Captioner account?', 'Yes. Both products use the same account. Clipper has its own monthly transcription allowance.'],
            ['Can I export multiple clips?', 'Yes. Select clips individually or download all available clips as MP4 files.'],
          ].map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
        </section>
        <section className={s.closing}>
          <div><h2>Your next short starts with a longer video.</h2><p>Explore the workspace with a sample reel or choose a video from your device.</p></div>
          <Link href="/clipper" className={s.primary}>Try Clipper <ArrowRight size={16}/></Link>
        </section>
      </main>

      <footer className={s.footer}>
        <div className={s.wrap}>
          <div className={s.footerRow}>
            <Link href="/" className={s.brand}>
              <b>C</b> Captionroom
            </Link>
            <nav className={s.footerNav} aria-label="Clipper footer navigation">
              <Link href="/">Captioner</Link>
              <Link href="/clipper">Clipper workspace</Link>
              <Link href="/clipper/dashboard">Clipper dashboard</Link>
              <Link href="/preview">Sample editor</Link>
              <Link href="#clipper-faq">FAQ</Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
