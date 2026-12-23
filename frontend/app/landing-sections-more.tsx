'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChevronDown,
  FileCode2,
  FileText,
  Film,
  Link2,
  Sparkles,
  Subtitles,
} from 'lucide-react';
import {
  DELIVERY_FORMATS,
  LANDING_FAQ,
  RECURRING_CAPTION_TEXT,
  SAMPLE_POSTER_SRC,
  SAMPLE_WAVEFORM_SRC,
  YOUTUBE_DEMO_DURATION,
  YOUTUBE_DEMO_SUGGESTIONS,
  type DeliveryFormatOption,
  type DemoTranscriptLang,
} from './landing-below-data';
import s from './landing-below-hero.module.css';

function useReducedMotionPref(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return reduced;
}

function useInViewOnce(ref: React.RefObject<HTMLElement | null>, threshold = 0.2): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || seen) return;
    if (typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, seen, threshold]);
  return seen;
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = String(Math.floor(safe / 60)).padStart(2, '0');
  const rem = String(safe % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

/* ============================================================================
   SECTION 4: Show what a YouTube link can do
   ============================================================================ */
export function YouTubeLinkSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useInViewOnce(sectionRef, 0.2);
  const reduced = useReducedMotionPref();

  const [transcriptState, setTranscriptState] = useState<'available' | 'unavailable'>('available');
  const [lang, setLang] = useState<DemoTranscriptLang>('auto');
  const [selectedSuggestionId, setSelectedSuggestionId] = useState(YOUTUBE_DEMO_SUGGESTIONS[0].id);
  const [manualStart, setManualStart] = useState(10);
  const [manualEnd, setManualEnd] = useState(18);

  const selectedSuggestion =
    YOUTUBE_DEMO_SUGGESTIONS.find(item => item.id === selectedSuggestionId) ?? YOUTUBE_DEMO_SUGGESTIONS[0];

  const activeStart = transcriptState === 'available' ? selectedSuggestion.start : manualStart;
  const activeEnd = transcriptState === 'available' ? selectedSuggestion.end : manualEnd;
  const leftPct = (activeStart / YOUTUBE_DEMO_DURATION) * 100;
  const widthPct = Math.max(8, ((activeEnd - activeStart) / YOUTUBE_DEMO_DURATION) * 100);

  return (
    <section
      ref={sectionRef}
      id="youtube-link"
      className={s.section}
      data-visible={inView || reduced}
      aria-labelledby="yt-heading"
    >
      <div className={s.container}>
        <header className={s.sectionHeader}>
          <p className={s.kicker}>Zero-VPS link discovery</p>
          <h2 id="yt-heading" className={s.sectionTitle}>
            Start with a YouTube link.
          </h2>
        </header>

        <div className={s.ytSplitCard} data-connected={inView || reduced}>
          {/* Left column: link field + language selector + state toggle */}
          <div className={s.ytLeftCol}>
            <div className={s.ytInputCard}>
              <label className={s.ytFieldLabel} htmlFor="landing-yt-demo-url">
                <Link2 size={14} aria-hidden="true" />
                <span>YouTube link</span>
              </label>
              <input
                id="landing-yt-demo-url"
                type="text"
                readOnly
                value="https://youtu.be/mr-finance-home-guide"
                className={s.ytReadonlyInput}
              />

              <div className={s.ytLangRow}>
                <span className={s.ytFieldLabel}>Transcript language</span>
                <div className={s.segmentedMini} role="group" aria-label="YouTube demo transcript language">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'en', label: 'English' },
                      { id: 'hi', label: 'Hindi' },
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={lang === opt.id}
                      onClick={() => setLang(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={s.ytStateToggle} role="group" aria-label="Transcript availability preview">
                <button
                  type="button"
                  aria-pressed={transcriptState === 'available'}
                  onClick={() => setTranscriptState('available')}
                >
                  Transcript available
                </button>
                <button
                  type="button"
                  aria-pressed={transcriptState === 'unavailable'}
                  onClick={() => setTranscriptState('unavailable')}
                >
                  Transcript unavailable
                </button>
              </div>
            </div>

            <div className={s.ytExportRequirement}>
              <Link href="/clipper" className={s.ytPrimaryBtn}>
                Open in Clipper <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <p>For MP4 export, open the selected range with your original video file.</p>
            </div>
          </div>

          {/* Animated thin mint bridge line */}
          <div className={s.ytBridgeWrap} aria-hidden="true">
            <span className={s.ytBridgeLine} data-drawn={inView || reduced} />
            <span className={s.ytBridgeDot} />
          </div>

          {/* Right column: embedded preview + trim range + suggestions or manual controls */}
          <div className={s.ytRightCol}>
            <div className={s.ytEmbedBox}>
              <div className={s.ytEmbedFrame}>
                <img
                  src={SAMPLE_POSTER_SRC}
                  alt="Embedded YouTube preview of sample creator"
                  className={s.ytEmbedImg}
                />
                <span className={s.ytEmbedBadge}>
                  Preview · {formatClock(activeStart)} – {formatClock(activeEnd)}
                </span>
                <span className={s.ytEmbedCaption}>
                  {transcriptState === 'available'
                    ? selectedSuggestion.captionPreview
                    : RECURRING_CAPTION_TEXT}
                </span>
              </div>

              {/* Active trim bar */}
              <div className={s.ytTrimBar}>
                <div className={s.waveformMetaRow}>
                  <span>Start: {formatClock(activeStart)}</span>
                  <span className={s.waveformHighlightText}>{activeEnd - activeStart}s selected</span>
                  <span>End: {formatClock(activeEnd)}</span>
                </div>
                <div className={s.ytTrack}>
                  <img
                    src={SAMPLE_WAVEFORM_SRC}
                    alt=""
                    aria-hidden="true"
                    className={s.waveformImage}
                  />
                  <div
                    className={s.ytTrackRange}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  >
                    <span className={`${s.trimHandle} ${s.trimHandleLeft}`} />
                    <span className={`${s.trimHandle} ${s.trimHandleRight}`} />
                  </div>
                </div>
              </div>
            </div>

            {transcriptState === 'available' ? (
              <div className={s.ytSuggestionsList} role="list" aria-label="Suggested clip moments">
                {YOUTUBE_DEMO_SUGGESTIONS.map((item, idx) => {
                  const selected = item.id === selectedSuggestion.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={s.ytSuggestionItem}
                      data-selected={selected}
                      style={{ transitionDelay: reduced ? '0ms' : `${idx * 90}ms` }}
                      onClick={() => setSelectedSuggestionId(item.id)}
                    >
                      <span className={s.ytSuggestionTop}>
                        <span>
                          {formatClock(item.start)} – {formatClock(item.end)}
                        </span>
                        <span className={s.ytScoreChip}>
                          <Sparkles size={11} aria-hidden="true" /> {item.score}
                        </span>
                      </span>
                      <strong>{item.titles[lang]}</strong>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className={s.ytManualBox} role="status">
                <p className={s.ytManualHeading}>
                  Transcript unavailable — preview stays open for manual selection.
                </p>
                <div className={s.ytManualSliders}>
                  <label>
                    <span>Start ({formatClock(manualStart)})</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(2, manualEnd - 4)}
                      value={manualStart}
                      onChange={e => setManualStart(Number(e.target.value))}
                    />
                  </label>
                  <label>
                    <span>End ({formatClock(manualEnd)})</span>
                    <input
                      type="range"
                      min={Math.min(YOUTUBE_DEMO_DURATION, manualStart + 4)}
                      max={YOUTUBE_DEMO_DURATION}
                      value={manualEnd}
                      onChange={e => setManualEnd(Number(e.target.value))}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
   SECTION 5: Export and delivery
   ============================================================================ */
export function ExportDeliverySection() {
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useInViewOnce(sectionRef, 0.25);
  const reduced = useReducedMotionPref();

  const [formatId, setFormatId] = useState<DeliveryFormatOption['id']>('mp4');
  const [pulseCount, setPulseCount] = useState(0);

  const selected = DELIVERY_FORMATS.find(f => f.id === formatId) ?? DELIVERY_FORMATS[0];

  const iconForFormat = (id: DeliveryFormatOption['id']) => {
    if (id === 'mp4') return <Film size={16} aria-hidden="true" />;
    if (id === 'srt') return <Subtitles size={16} aria-hidden="true" />;
    if (id === 'vtt') return <FileText size={16} aria-hidden="true" />;
    return <FileCode2 size={16} aria-hidden="true" />;
  };

  return (
    <section
      ref={sectionRef}
      id="delivery"
      className={s.section}
      data-visible={inView || reduced}
      aria-labelledby="delivery-heading"
    >
      <div className={s.container}>
        <header className={s.sectionHeader}>
          <p className={s.kicker}>Export parity</p>
          <h2 id="delivery-heading" className={s.sectionTitle}>
            Ready for the next cut.
          </h2>
        </header>

        <div className={s.deliveryCard}>
          <div className={`${s.deliveryPreviewCol} ${s.dottedWell}`}>
            <div className={s.deliveryPortrait}>
              <img
                src={SAMPLE_POSTER_SRC}
                alt="Portrait reel preview ready for export"
                className={s.portraitImg}
              />
              <span className={s.frameTimeBadge}>9:16 · 00:08</span>
              <div className={s.stationaryCaption}>
                <span>Apna</span>
                <span>ghar</span>
                <span className={s.stationaryWordActive}>kharidne</span>
                <span>ka</span>
                <span>dream.</span>
              </div>
            </div>
          </div>

          <div className={s.deliveryPanelCol}>
            <div className={s.formatGrid} role="radiogroup" aria-label="Export formats">
              {DELIVERY_FORMATS.map(fmt => {
                const active = fmt.id === selected.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={s.formatTile}
                    data-active={active}
                    onClick={() => {
                      setFormatId(fmt.id);
                      setPulseCount(c => c + 1);
                    }}
                  >
                    <span className={s.formatTileHead}>
                      {iconForFormat(fmt.id)}
                      <strong>{fmt.label}</strong>
                    </span>
                    <span className={s.formatExt}>{fmt.ext}</span>
                  </button>
                );
              })}
            </div>

            <div className={s.deliverySummary}>
              <div className={s.deliveryStatusRow}>
                <span className={s.scenePill}>{selected.meta}</span>
                <span className={s.deliveryCheckWrap} key={pulseCount}>
                  <svg
                    className={s.exportArrowSvg}
                    width="18"
                    height="18"
                    viewBox="0 0 20 20"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M10 4v9m0 0l-3.5-3.5M10 13l3.5-3.5M4.5 16h11"
                      stroke="#205E4D"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <svg
                    className={s.checkDrawSvg}
                    width="18"
                    height="18"
                    viewBox="0 0 20 20"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle cx="10" cy="10" r="8.5" stroke="#205E4D" strokeWidth="1.5" fill="#E0F4EA" />
                    <path
                      className={s.checkDrawPath}
                      d="M6.2 10.3L8.8 12.9L14 7.5"
                      stroke="#205E4D"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>Ready</span>
                </span>
              </div>

              <p className={s.deliveryDetail}>{selected.detail}</p>

              <div className={s.deliveryActionRow}>
                <Link href={selected.href} className={s.ytPrimaryBtn}>
                  {selected.actionLabel} <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <span className={s.deliveryPolicyNote}>
                  {selected.id === 'mp4'
                    ? 'Browser MP4 export follows your account plan limits.'
                    : 'Subtitle files export directly in the sample editor.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
   SECTION 6: FAQ, Closing CTA, and Compact Footer
   ============================================================================ */
export function FaqAndClosingSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useInViewOnce(sectionRef, 0.15);
  const reduced = useReducedMotionPref();
  const [openId, setOpenId] = useState<string | null>(LANDING_FAQ[0].id);

  return (
    <>
      <section
        ref={sectionRef}
        id="faq"
        className={s.section}
        data-visible={inView || reduced}
        aria-labelledby="faq-heading"
      >
        <div className={s.container}>
          <header className={s.sectionHeader}>
            <p className={s.kicker}>Questions</p>
            <h2 id="faq-heading" className={s.sectionTitle}>
              Common questions
            </h2>
          </header>

          <div className={s.faqList}>
            {LANDING_FAQ.map(item => {
              const isOpen = openId === item.id;
              return (
                <div key={item.id} className={s.faqItem} data-open={isOpen}>
                  <h3 className={s.faqHeading}>
                    <button
                      type="button"
                      className={s.faqTrigger}
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${item.id}`}
                      onClick={() => setOpenId(isOpen ? null : item.id)}
                    >
                      <span>{item.question}</span>
                      <ChevronDown size={18} className={s.faqChevron} aria-hidden="true" />
                    </button>
                  </h3>
                  <div
                    id={`faq-panel-${item.id}`}
                    className={s.faqCollapse}
                    data-open={isOpen}
                  >
                    <div className={s.faqAnswer}>
                      <p>{item.answer}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Closing CTA pale-mint panel */}
      <section className={s.closingSection} aria-labelledby="closing-heading">
        <div className={s.container}>
          <div className={s.closingPanel}>
            <div className={s.closingCopy}>
              <h2 id="closing-heading">Your next reel starts here.</h2>
              <p>
                Open the sample editor to test live templates, word timing, and exports right in your browser.
              </p>
              <Link href="/preview" className={s.ytPrimaryBtn}>
                Try sample editor <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>

            <div className={s.closingMiniReel} aria-hidden="true">
              <img
                src={SAMPLE_POSTER_SRC}
                alt=""
                className={s.portraitImg}
              />
              <span className={s.closingReelCaption}>{RECURRING_CAPTION_TEXT}</span>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function LandingCompactFooter({ studioHref }: { studioHref: string }) {
  return (
    <footer className={s.footer}>
      <div className={s.container}>
        <div className={s.footerRow}>
          <Link href="/" className={s.footerBrand}>
            <b>C</b> Captionroom
          </Link>
          <nav className={s.footerNav} aria-label="Footer navigation">
            <Link href={studioHref}>Studio</Link>
            <Link href="/clipper">Clipper</Link>
            <a href="#templates">Templates</a>
            <a href="#faq">FAQ</a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
