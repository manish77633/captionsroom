'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Captions,
  Check,
  Download,
  Pause,
  Play,
  Scissors,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CaptionOverlay } from './editor/caption-tools';
import {
  RECURRING_CAPTION_TEXT,
  recurringCaption,
  SAMPLE_POSTER_SRC,
  SAMPLE_VIDEO_SRC,
  SAMPLE_WAVEFORM_SRC,
  TEMPLATE_SHOWCASE,
  WORKFLOW_STEPS,
  type TemplateShowcaseItem,
  type WorkflowStepItem,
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

function useInViewOnce(ref: React.RefObject<HTMLElement | null>, threshold = 0.25): boolean {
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
        if (entries.some(entry => entry.isIntersecting)) {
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

function formatSec(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  const m = String(Math.floor(whole / 60)).padStart(2, '0');
  const rem = String(whole % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

/* ============================================================================
   SECTION 1: Choose your starting point
   ============================================================================ */
export function StartingPointSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useInViewOnce(sectionRef, 0.2);
  const reduced = useReducedMotionPref();

  const [captionerActive, setCaptionerActive] = useState(false);
  const [clipperActive, setClipperActive] = useState(false);
  const [selectedClip, setSelectedClip] = useState(0);
  const [isCompactViewport, setIsCompactViewport] = useState(false);

  // Interactive editable controls inside the Captioner preview card
  const [fontChoice, setFontChoice] = useState<'Figtree' | 'Poppins' | 'Instrument Serif'>('Figtree');
  const [sizeChoice, setSizeChoice] = useState<'S' | 'M' | 'L'>('M');
  const [accentChoice, setAccentChoice] = useState<'#605093' | '#141C2D' | '#486186'>('#605093');

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px)');
    const sync = () => setIsCompactViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const captionerEngaged = reduced || (isCompactViewport && inView) || captionerActive;
  const clipperEngaged = reduced || (isCompactViewport && inView) || clipperActive;

  const clips = [
    { title: 'Find your dream home', start: 10, end: 18, image: '/videos/finance-2.webp' },
    { title: 'Plan your home loan', start: 20, end: 31, image: '/videos/finance-4.webp' },
    { title: 'Get in touch', start: 33, end: 43, image: '/videos/finance-6.webp' },
  ];
  const clip = clips[selectedClip];
  const words = ['Apna', 'ghar', 'kharidne', 'ka', 'dream.'];
  const activeWordIdx = captionerEngaged ? 2 : 0;

  return (
    <section
      ref={sectionRef}
      id="starting-point"
      className={s.section}
      data-visible={inView || reduced}
      aria-labelledby="start-heading"
    >
      <div className={s.container}>
        <header className={s.sectionHeader}>
          <p className={s.kicker}>Two focused workflows</p>
          <h2 id="start-heading" className={s.sectionTitle}>
            Start with a clip or a full video.
          </h2>
        </header>

        <div className={s.startGrid}>
          {/* Card 1: Captioner */}
          <article
            className={s.startCard}
            data-product="captioner"
            data-engaged={captionerEngaged}
            onMouseEnter={() => setCaptionerActive(true)}
            onMouseLeave={() => setCaptionerActive(false)}
            onFocusCapture={() => setCaptionerActive(true)}
            onBlurCapture={event => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setCaptionerActive(false);
              }
            }}
          >
            <div className={s.startCardBody}>
              <div className={s.startCardTitleRow}>
                <span className={s.workflowIcon} data-filled={captionerEngaged} aria-hidden="true">
                  <Captions size={18} />
                </span>
                <h3>Captioner</h3>
                <Link href="/preview" className={s.cardActionLink}>
                  Open Captioner <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              <p>Fine-tune captions, timing and typography with an instant preview.</p>
            </div>
            <div className={s.visualWell}>
              <div className={s.captionerMock}>
                <div className={s.portraitStage}>
                  <img
                    src={SAMPLE_POSTER_SRC}
                    alt="Sample creator portrait in Captioner preview"
                    className={s.portraitImg}
                  />
                  <div
                    className={s.miniCaptionPill}
                    style={{
                      fontFamily: fontChoice,
                      fontSize: sizeChoice === 'S' ? '11px' : sizeChoice === 'L' ? '14px' : '12.5px',
                    }}
                  >
                    {words.map((word, idx) => (
                      <span
                        key={word}
                        className={idx === activeWordIdx ? s.miniWordActive : undefined}
                        style={
                          idx === activeWordIdx
                            ? { background: accentChoice === '#605093' ? '#E9E3F7' : accentChoice, color: accentChoice === '#605093' ? '#141C2D' : '#FFFFFF' }
                            : undefined
                        }
                      >
                        {word}
                      </span>
                    ))}
                  </div>
                </div>

                <div className={s.captionerControlsPane}>
                  <div className={s.selectedCueRow}>
                    <div className={s.cueMeta}>
                      <span>00:01.2</span>
                      <span className={s.cueBadge}>Active row</span>
                    </div>
                    <div className={s.cueWordsBar}>
                      {words.map((word, idx) => (
                        <span
                          key={word}
                          className={idx === activeWordIdx ? s.cueWordHighlight : s.cueWord}
                        >
                          {word}
                        </span>
                      ))}
                      <span
                        className={s.miniPlayhead}
                        style={{ left: captionerEngaged ? '54%' : '12%' }}
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  {/* Three editable style controls */}
                  <div className={s.threeControls} aria-label="Captioner quick style controls">
                    <label className={s.controlRow}>
                      <span>Font</span>
                      <select
                        aria-label="Captioner demo font"
                        value={fontChoice}
                        onChange={e => setFontChoice(e.target.value as typeof fontChoice)}
                      >
                        <option value="Figtree">Figtree</option>
                        <option value="Poppins">Poppins</option>
                        <option value="Instrument Serif">Instrument Serif</option>
                      </select>
                    </label>

                    <div className={s.controlRow}>
                      <span>Size</span>
                      <div className={s.segmentedMini} role="group" aria-label="Captioner demo size">
                        {(['S', 'M', 'L'] as const).map(sz => (
                          <button
                            key={sz}
                            type="button"
                            aria-pressed={sizeChoice === sz}
                            onClick={() => setSizeChoice(sz)}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className={s.controlRow}>
                      <span>Accent</span>
                      <div className={s.swatchGroup} role="group" aria-label="Captioner demo accent">
                        {(
                          [
                            { hex: '#605093', name: 'Muted violet' },
                            { hex: '#141C2D', name: 'Deep ink' },
                            { hex: '#486186', name: 'Slate blue' },
                          ] as const
                        ).map(sw => (
                          <button
                            key={sw.hex}
                            type="button"
                            aria-label={sw.name}
                            aria-pressed={accentChoice === sw.hex}
                            className={s.swatchBtn}
                            style={{ background: sw.hex }}
                            onClick={() => setAccentChoice(sw.hex)}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </article>

          {/* Card 2: Clipper */}
          <article
            className={s.startCard}
            data-product="clipper"
            data-engaged={clipperEngaged}
            onMouseEnter={() => setClipperActive(true)}
            onMouseLeave={() => setClipperActive(false)}
            onFocusCapture={() => setClipperActive(true)}
            onBlurCapture={event => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setClipperActive(false);
              }
            }}
          >
            <div className={s.startCardBody}>
              <div className={s.startCardTitleRow}>
                <span className={s.workflowIcon} data-filled={clipperEngaged} aria-hidden="true">
                  <Scissors size={18} />
                </span>
                <h3>Clipper</h3>
                <Link href="/clipper" className={s.cardActionLink}>
                  Open Clipper <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              <p>Find promising moments, compare clips and refine the cut.</p>
            </div>
            <div className={s.visualWell}>
              <div className={s.clipperMock}>
                <div className={s.clipperReviewDemo}>
                  <div className={s.wideStage}>
                    <img src={clip.image} alt="Selected sample clip" className={s.wideImg} />
                    <span className={s.wideBadge}>{formatSec(clip.start)} – {formatSec(clip.end)}</span>
                  </div>
                  <div className={s.demoClipList} role="group" aria-label="Clipper demo clips">
                    <div className={s.demoListHeading}><strong>Suggested clips</strong><span>{clips.length} clips</span></div>
                    {clips.map((item, index) => (
                      <button key={item.title} type="button" aria-pressed={selectedClip === index}
                        className={s.demoClipChoice} onClick={() => setSelectedClip(index)}>
                        <img src={item.image} alt="" />
                        <span><strong>{item.title}</strong><small>{formatSec(item.start)} – {formatSec(item.end)} · {item.end - item.start}s</small></span>
                        {selectedClip === index && <Check size={14} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={s.waveformTimelineBox} aria-label="Source clip timeline">
                  <div className={s.waveformMetaRow}>
                    <span>00:00</span>
                    <span className={s.waveformHighlightText}>{clip.end - clip.start}s selected</span>
                    <span>00:44</span>
                  </div>
                  <div className={s.waveformTrack}>
                    <img src={SAMPLE_WAVEFORM_SRC} alt="" aria-hidden="true" className={s.waveformImage} />
                    <div className={s.trimSelection} data-drawn="true" aria-hidden="true"
                      style={{ left: `${clip.start / 44 * 100}%`, width: `${(clip.end - clip.start) / 44 * 100}%` }}>
                      <span className={`${s.trimHandle} ${s.trimHandleLeft}`} />
                      <span className={`${s.trimHandle} ${s.trimHandleRight}`} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </article>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
   SECTION 2: Follow one clip through the workflow
   ============================================================================ */
export function ClipWorkflowSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useInViewOnce(sectionRef, 0.25);
  const reduced = useReducedMotionPref();

  const [step, setStep] = useState<WorkflowStepItem['id']>('find');
  const [userControlled, setUserControlled] = useState(false);
  const [highlightedWord, setHighlightedWord] = useState(2);

  // Subtle playhead progression in step 2 (pauses if reduced motion or step changes)
  useEffect(() => {
    if (step !== 'refine') return;
    if (reduced) {
      setHighlightedWord(2);
      return;
    }
    setHighlightedWord(0);
    const id = window.setInterval(() => {
      setHighlightedWord(prev => (prev + 1) % 5);
    }, 650);
    return () => window.clearInterval(id);
  }, [step, reduced]);

  // Ensure scene intro respects user control once interacted
  const selectStep = (next: WorkflowStepItem['id']) => {
    setUserControlled(true);
    setStep(next);
  };

  const stepIndex = WORKFLOW_STEPS.findIndex(item => item.id === step);
  const words = ['Apna', 'ghar', 'kharidne', 'ka', 'dream.'];
  const progressPct = stepIndex === 0 ? 0 : stepIndex === 1 ? 50 : 100;

  return (
    <section
      ref={sectionRef}
      id="workflow"
      className={s.section}
      data-visible={inView || reduced}
      aria-labelledby="workflow-heading"
    >
      <div className={s.container}>
        <header className={s.sectionHeader}>
          <p className={s.kicker}>One clip, start to finish</p>
          <h2 id="workflow-heading" className={s.sectionTitle}>
            From raw footage to a finished reel.
          </h2>
        </header>

        <div className={s.workflowPanel} data-user-controlled={userControlled}>
          {/* Step switcher bar with thin progress line */}
          <div className={s.stepBarWrap}>
            <div className={s.stepProgressTrack} aria-hidden="true">
              <span className={s.stepProgressFill} style={{ width: `${progressPct}%` }} />
            </div>
            <div className={s.stepTabs} role="tablist" aria-label="Clip workflow steps">
              {WORKFLOW_STEPS.map((item, idx) => {
                const active = item.id === step;
                const completed = idx < stepIndex;
                return (
                  <button
                    key={item.id}
                    id={`workflow-tab-${item.id}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls={`workflow-panel-${item.id}`}
                    tabIndex={active ? 0 : -1}
                    className={s.stepTab}
                    data-active={active}
                    data-completed={completed}
                    onClick={() => selectStep(item.id)}
                    onKeyDown={e => {
                      if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        const next = WORKFLOW_STEPS[(idx + 1) % WORKFLOW_STEPS.length];
                        selectStep(next.id);
                        document.getElementById(`workflow-tab-${next.id}`)?.focus();
                      } else if (e.key === 'ArrowLeft') {
                        e.preventDefault();
                        const prev = WORKFLOW_STEPS[(idx - 1 + WORKFLOW_STEPS.length) % WORKFLOW_STEPS.length];
                        selectStep(prev.id);
                        document.getElementById(`workflow-tab-${prev.id}`)?.focus();
                      }
                    }}
                  >
                    <span className={s.stepNum}>
                      {completed ? <Check size={13} aria-hidden="true" /> : item.number}
                    </span>
                    <span className={s.stepTabText}>
                      <strong>{item.label}</strong>
                      <small>{item.summary}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product panel: stationary video frame on left + changing stage on right */}
          <div
            id={`workflow-panel-${step}`}
            role="tabpanel"
            aria-labelledby={`workflow-tab-${step}`}
            className={s.workflowBody}
          >
            {/* Stationary portrait video frame */}
            <div className={s.workflowVideoColumn}>
              <div className={s.stationaryFrame}>
                <img
                  src={SAMPLE_POSTER_SRC}
                  alt="Sample creator reel preview"
                  className={s.portraitImg}
                />
                <span className={s.frameTimeBadge}>
                  {step === 'find' ? '00:10 – 00:18' : step === 'refine' ? '00:01.4 / 00:08' : '1080×1920 · 00:08'}
                </span>

                {step !== 'find' && (
                  <div className={s.stationaryCaption}>
                    {words.map((word, idx) => (
                      <span
                        key={word}
                        className={
                          step === 'refine' && idx === highlightedWord
                            ? s.stationaryWordActive
                            : step === 'export' && idx === 2
                              ? s.stationaryWordActive
                              : undefined
                        }
                      >
                        {word}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Dynamic companion workspace panel */}
            <div className={s.workflowDetailColumn}>
              {step === 'find' && (
                <div className={s.stepScene} key="scene-find">
                  <div className={s.sceneHead}>
                    <span className={s.scenePill}>Source clip · 00:44</span>
                    <span className={s.sceneTimeRange}>10.0s → 18.0s (8.0s)</span>
                  </div>
                  <div className={s.waveformTrackLarge}>
                    <img
                      src={SAMPLE_WAVEFORM_SRC}
                      alt=""
                      aria-hidden="true"
                      className={s.waveformImage}
                    />
                    <div
                      className={`${s.trimSelection} ${s.trimSelectionAnimate}`}
                      data-drawn={inView || reduced}
                      aria-hidden="true"
                    >
                      <span className={`${s.trimHandle} ${s.trimHandleLeft}`} />
                      <span className={`${s.trimHandle} ${s.trimHandleRight}`} />
                    </div>
                  </div>
                  <div className={s.sceneFooterNote}>
                    <span>Clip range marked on the source audio waveform</span>
                    <button type="button" className={s.stepNextBtn} onClick={() => selectStep('refine')}>
                      Open at 00:00 <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {step === 'refine' && (
                <div className={s.stepScene} key="scene-refine">
                  <div className={s.sceneHead}>
                    <span className={s.scenePill}>Trimmed clip · starts at 00:00</span>
                    <span className={s.sceneTimeRange}>00:00 – 00:08</span>
                  </div>

                  <div className={s.refineTranscriptCard}>
                    <div className={s.cueMeta}>
                      <span>00:00.0 – 00:03.2</span>
                      <span className={s.cueBadge}>Synced words</span>
                    </div>
                    <div className={s.refineWordRow}>
                      {words.map((word, idx) => (
                        <span
                          key={word}
                          className={idx === highlightedWord ? s.cueWordHighlight : s.cueWord}
                        >
                          {word}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className={s.shortTimeline}>
                    <div className={s.shortTimelineBar}>
                      <span className={s.shortClipBlock}>00:00 · {RECURRING_CAPTION_TEXT}</span>
                      <span
                        className={s.shortPlayhead}
                        style={{ left: `${16 + highlightedWord * 16}%` }}
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div className={s.refineStyleRow}>
                    <span><SlidersHorizontal size={14} aria-hidden="true" /> Figtree · 52px</span>
                    <span>Highlight: Mint</span>
                    <button type="button" className={s.stepNextBtn} onClick={() => selectStep('export')}>
                      Preview export <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {step === 'export' && (
                <div className={s.stepScene} key="scene-export">
                  <div className={s.sceneHead}>
                    <span className={s.scenePill}>Browser MP4 &amp; subtitle export</span>
                    <span className={s.sceneTimeRange}>H.264 · AAC · 8.0s</span>
                  </div>

                  <div className={s.exportOptionPills}>
                    <span className={s.exportPillActive}>Captioned MP4</span>
                    <span className={s.exportPill}>SRT</span>
                    <span className={s.exportPill}>WebVTT</span>
                    <span className={s.exportPill}>ASS</span>
                  </div>

                  <div className={s.exportProgressBox}>
                    <div className={s.exportProgressHead}>
                      <span>Rendering captioned MP4</span>
                      <span className={s.exportDoneLabel}>
                        <svg
                          className={s.checkDrawSvg}
                          width="18"
                          height="18"
                          viewBox="0 0 20 20"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle cx="10" cy="10" r="8.5" stroke="#605093" strokeWidth="1.5" fill="#E9E3F7" />
                          <path
                            className={s.checkDrawPath}
                            d="M6.2 10.3L8.8 12.9L14 7.5"
                            stroke="#605093"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        Ready
                      </span>
                    </div>
                    <div className={s.exportBarTrack}>
                      <span className={s.exportBarFill} />
                    </div>
                  </div>

                  <div className={s.sceneFooterNote}>
                    <span>Preview and exported file share the same timing</span>
                    <Link href="/preview" className={s.stepNextBtn}>
                      <Download size={14} aria-hidden="true" /> Try sample editor
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
   SECTION 3: Animated template gallery (real CaptionOverlay renderer)
   ============================================================================ */
function TemplateCard({
  item,
  isPlaying,
  reduced,
  onActivate,
  onDeactivate,
  onOpenModal,
  registerTrigger,
}: {
  item: TemplateShowcaseItem;
  isPlaying: boolean;
  reduced: boolean;
  onActivate: () => void;
  onDeactivate: () => void;
  onOpenModal: () => void;
  registerTrigger: (el: HTMLButtonElement | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 270, height: 480 });
  const [timecode, setTimecode] = useState(item.stillTime);
  const [hasLoadedVideo, setHasLoadedVideo] = useState(false);

  // Measure actual card stage dimensions for exact CaptionOverlay layout
  useEffect(() => {
    const node = frameRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setBox({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  // Play muted on hover/focus; pause and freeze at representative stillTime otherwise
  useEffect(() => {
    const video = videoRef.current;
    if (!isPlaying || reduced) {
      if (video && !video.paused) video.pause();
      setTimecode(item.stillTime);
      return;
    }

    setHasLoadedVideo(true);
    let rafId = 0;
    const startTs = performance.now();
    const loopDuration = recurringCaption.end;

    const tick = (now: number) => {
      const elapsed = ((now - startTs) / 1000) % loopDuration;
      setTimecode(elapsed);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    if (video) {
      video.currentTime = 0;
      void video.play().catch(() => {});
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      if (video && !video.paused) video.pause();
    };
  }, [isPlaying, reduced, item.stillTime]);

  return (
    <div className={s.templateCardWrap}>
      <button
        ref={registerTrigger}
        type="button"
        className={s.templateCardBtn}
        data-playing={isPlaying}
        aria-label={`Preview ${item.label} template`}
        onMouseEnter={onActivate}
        onMouseLeave={onDeactivate}
        onFocus={onActivate}
        onBlur={onDeactivate}
        onClick={onOpenModal}
      >
        <div ref={frameRef} className={s.templateStage}>
          <img
            src={SAMPLE_POSTER_SRC}
            alt=""
            aria-hidden="true"
            className={s.templatePoster}
          />
          {(isPlaying || hasLoadedVideo) && (
            <video
              ref={videoRef}
              src={SAMPLE_VIDEO_SRC}
              poster={SAMPLE_POSTER_SRC}
              muted
              loop
              playsInline
              preload="metadata"
              className={s.templateVideo}
              data-visible={isPlaying}
            />
          )}

          <div className={s.templateOverlayLayer} aria-hidden="true">
            <CaptionOverlay
              caption={recurringCaption}
              style={item.style}
              timecode={timecode}
              width={box.width}
              height={box.height}
              paused={!isPlaying || reduced}
              liveMotion={isPlaying && !reduced}
            />
          </div>

          <span className={s.templateHintChip}>
            {isPlaying && !reduced ? 'Playing muted' : 'Preview'}
          </span>
        </div>
      </button>

      <div className={s.templateMeta}>
        <h3>{item.label}</h3>
        <p>{item.description}</p>
      </div>
    </div>
  );
}

function TemplatePhoneModal({
  item,
  reduced,
  onClose,
}: {
  item: TemplateShowcaseItem;
  reduced: boolean;
  onClose: () => void;
}) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(!reduced);
  const [timecode, setTimecode] = useState(item.stillTime);
  const [box, setBox] = useState({ width: 320, height: 568 });

  useEffect(() => {
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const node = stageRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setBox({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!playing) {
      if (video && !video.paused) video.pause();
      return;
    }
    let rafId = 0;
    const startTs = performance.now();
    const loopDur = recurringCaption.end;

    const tick = (now: number) => {
      setTimecode(((now - startTs) / 1000) % loopDur);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    if (video) {
      void video.play().catch(() => {});
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      if (video && !video.paused) video.pause();
    };
  }, [playing]);

  return (
    <div
      className={s.modalBackdrop}
      role="presentation"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={s.phoneModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="template-modal-title"
      >
        <div className={s.modalHeader}>
          <div>
            <h3 id="template-modal-title">{item.label}</h3>
            <p>{item.description}</p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className={s.modalCloseBtn}
            aria-label="Close template preview"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div ref={stageRef} className={s.phoneStage}>
          <video
            ref={videoRef}
            src={SAMPLE_VIDEO_SRC}
            poster={SAMPLE_POSTER_SRC}
            muted
            loop
            playsInline
            className={s.phoneVideo}
          />
          <div className={s.templateOverlayLayer} aria-hidden="true">
            <CaptionOverlay
              caption={recurringCaption}
              style={item.style}
              timecode={timecode}
              width={box.width}
              height={box.height}
              paused={!playing}
              liveMotion={playing}
            />
          </div>
        </div>

        <div className={s.modalFooter}>
          <button
            type="button"
            className={s.modalPlayBtn}
            onClick={() => setPlaying(prev => !prev)}
          >
            {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
            <span>{playing ? 'Pause' : 'Play'}</span>
          </button>
          <span className={s.modalTime}>{formatSec(timecode)} / 00:03</span>
          <Link href="/preview" className={s.modalCta}>
            Try sample editor <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function TemplateGallerySection() {
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useInViewOnce(sectionRef, 0.15);
  const reduced = useReducedMotionPref();

  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [modalItem, setModalItem] = useState<TemplateShowcaseItem | null>(null);
  const [offscreen, setOffscreen] = useState(false);
  const triggersRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const lastTriggerIdRef = useRef<string | null>(null);

  // Pause active preview whenever the gallery scrolls offscreen
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      entries => {
        const visible = entries.some(e => e.isIntersecting);
        setOffscreen(!visible);
        if (!visible) setActiveCardId(null);
      },
      { threshold: 0.05 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const closeModal = () => {
    const returnId = lastTriggerIdRef.current;
    setModalItem(null);
    if (returnId) {
      window.requestAnimationFrame(() => {
        triggersRef.current[returnId]?.focus();
      });
    }
  };

  return (
    <section
      ref={sectionRef}
      id="templates"
      className={s.section}
      data-visible={inView || reduced}
      aria-labelledby="templates-heading"
    >
      <div className={s.container}>
        <header className={s.sectionHeader}>
          <p className={s.kicker}>Live caption renderer</p>
          <h2 id="templates-heading" className={s.sectionTitle}>
            Find your caption style.
          </h2>
          <p className={s.sectionSub}>
            Hover or focus any card to preview the animation on the same sample reel. Click to open full phone preview.
          </p>
        </header>

        <div className={s.templateGrid}>
          {TEMPLATE_SHOWCASE.map(item => (
            <TemplateCard
              key={item.id}
              item={item}
              isPlaying={!offscreen && !modalItem && activeCardId === item.id}
              reduced={reduced}
              onActivate={() => setActiveCardId(item.id)}
              onDeactivate={() => setActiveCardId(prev => (prev === item.id ? null : prev))}
              onOpenModal={() => {
                lastTriggerIdRef.current = item.id;
                setActiveCardId(null);
                setModalItem(item);
              }}
              registerTrigger={el => {
                triggersRef.current[item.id] = el;
              }}
            />
          ))}
        </div>
      </div>

      {modalItem && (
        <TemplatePhoneModal item={modalItem} reduced={reduced} onClose={closeModal} />
      )}
    </section>
  );
}
