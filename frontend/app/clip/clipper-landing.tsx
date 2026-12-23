'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Download, Link2, Scissors, SlidersHorizontal, Subtitles, Upload } from 'lucide-react';
import { ThemeToggle } from '../theme';
import s from './clipper-landing.module.css';

export function ClipperLandingPage() {
  const router = useRouter();
  const [ytLink, setYtLink] = useState('');

  const handleYouTubeLaunch = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = ytLink.trim();
    if (!trimmed) {
      router.push('/clipper');
      return;
    }
    router.push(`/clipper?yt=${encodeURIComponent(trimmed)}`);
  };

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
          <Link href="/preview">Sample editor</Link>
          <Link className={s.primary} href="/clipper">
            Open Clipper
          </Link>
        </div>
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
            Upload a video from your device, review suggested moments, add synced Hindi or Hinglish subtitles, and download real captioned MP4s right in your browser.
          </p>

          <div className={s.heroCtaWrap}>
            <Link href="/clipper" className={s.primary}>
              Find clips in my video <ArrowRight size={16} aria-hidden="true" />
            </Link>

            <form className={s.ytSecondaryCard} onSubmit={handleYouTubeLaunch} aria-label="Secondary YouTube link input">
              <div className={s.ytRow}>
                <input
                  type="url"
                  value={ytLink}
                  onChange={e => setYtLink(e.target.value)}
                  placeholder="Or paste a YouTube link to discover timestamp ranges"
                  aria-label="YouTube link"
                />
                <button type="submit">
                  <Link2 size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  Open link
                </button>
              </div>
              <p className={s.ytReqNote}>
                For MP4 export, open the selected range with your original video file.
              </p>
            </form>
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
              <h2>Add subtitles</h2>
              <p>
                Generate synced Roman Hinglish, Hindi, or English captions for selected clips or all clips with Captionroom templates.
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
                <span className={s.previewCaption}>Apna ghar kharidne ka dream.</span>
              </div>
              <div className={s.waveBox} aria-hidden="true">
                <img src="/videos/finance-waveform.png" alt="" />
                <span className={s.waveSelection} />
              </div>
            </div>

            <div className={s.previewList}>
              <div className={s.previewClipRow} data-active="true">
                <strong>#1 · Apna ghar kharidne ka dream</strong>
                <span>00:10 – 00:18 (8s) · Score 9.4 · Subtitles ready</span>
              </div>
              <div className={s.previewClipRow}>
                <strong>#2 · Home loan EMI planning breakdown</strong>
                <span>00:20 – 00:31 (11s) · Score 9.1 · Ready to subtitle</span>
              </div>
              <div className={s.previewClipRow}>
                <strong>#3 · Quick approval checklist</strong>
                <span>00:33 – 00:43 (10s) · Score 8.8 · Ready to subtitle</span>
              </div>
              <Link href="/clipper" className={s.primary} style={{ marginTop: 6 }}>
                Find clips in my video <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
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
              <Link href="/preview">Sample editor</Link>
              <Link href="/#faq">FAQ</Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
