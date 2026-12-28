'use client';

import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  AudioLines,
  Check,
  Crop,
  Download,
  FileVideo,
  Film,
  HelpCircle,
  Layers,
  LayoutGrid,
  Plus,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
  Upload,
  Wallet,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { api } from '../api';
import { ThemeToggle } from '../theme';
import { LandingWave } from '../landing-wave';
import { loginLink } from '../../../shared/auth-destination';
import s from './clipper-landing.module.css';

type AspectMode = '9:16' | '1:1' | '16:9';

const sampleClips = [
  {
    id: 0,
    num: '01',
    title: 'Apna ghar kharidne ka dream',
    range: '00:10 – 00:18',
    duration: '8s',
    score: '9.4',
    poster: '/videos/finance-0.webp',
    objectPosition: '50% 18%',
    leftPct: 12,
    widthPct: 24,
    tone: 'blue' as const,
  },
  {
    id: 1,
    num: '02',
    title: 'Home loan EMI planning breakdown',
    range: '00:20 – 00:31',
    duration: '11s',
    score: '9.1',
    poster: '/videos/finance-3.webp',
    objectPosition: '50% 20%',
    leftPct: 40,
    widthPct: 28,
    tone: 'cyan' as const,
  },
  {
    id: 2,
    num: '03',
    title: 'Quick approval checklist',
    range: '00:33 – 00:43',
    duration: '10s',
    score: '8.8',
    poster: '/videos/finance-5.webp',
    objectPosition: '50% 20%',
    leftPct: 72,
    widthPct: 22,
    tone: 'amber' as const,
  },
];

const flowSteps = [
  {
    id: 'upload',
    title: 'Upload a video',
    detail: 'Drop an MP4 or MOV from your device. Clipper reads it locally and maps speech peaks immediately.',
    Icon: Upload,
  },
  {
    id: 'discover',
    title: 'Review suggested clips',
    detail: 'Preview ranked moments on one shared player and timeline, or fine-tune start and end handles in seconds.',
    Icon: SlidersHorizontal,
  },
  {
    id: 'reframe',
    title: 'Reframe & polish',
    detail: 'Switch between 9:16, 1:1, and 16:9 crops with safe zones — or open any moment straight in Captioner.',
    Icon: Crop,
  },
  {
    id: 'export',
    title: 'Export as MP4',
    detail: 'Download one clip, a selected batch, or every cut directly in your browser without waiting in a queue.',
    Icon: Download,
  },
] as const;

const tools = [
  {
    title: 'Review at your pace',
    description: 'Switch between a grid, list or one-by-one review. Search clip titles and save favourites for later.',
    Icon: LayoutGrid,
  },
  {
    title: 'Trim with context',
    description: 'Use the whole-video timeline, individual frame strips and precise in/out points to refine boundaries.',
    Icon: SlidersHorizontal,
  },
  {
    title: 'Frame for every format',
    description: 'Preview portrait, square or widescreen crops, safe zones and optional face following.',
    Icon: Crop,
  },
  {
    title: 'From clip to editor',
    description: 'Open a moment in Captioner when you need captions, word timing or detailed styling.',
    Icon: Subtitles,
  },
  {
    title: 'Export your selections',
    description: 'Render a single clip or download selected clips in a batch as real MP4 files.',
    Icon: Layers,
  },
  {
    title: 'Separate Clipper allowance',
    description: 'Use the same Captionroom account and view Clipper transcription minutes independently.',
    Icon: Wallet,
  },
] as const;

const useCases = [
  {
    title: 'Talking-head videos',
    tag: 'Reels & Shorts',
    poster: '/videos/finance-0.webp',
    objectPosition: '50% 18%',
    description: 'Find a strong opening, a clear explanation or a complete answer from a longer recording.',
  },
  {
    title: 'Interviews & podcasts',
    tag: 'Multi-speaker',
    poster: '/use-cases/podcasts.webp',
    objectPosition: '50% 26%',
    description: 'Review moments with context and keep the best exchanges in your favourites.',
  },
  {
    title: 'Lessons & explainers',
    tag: 'Educational',
    poster: '/use-cases/coaching.webp',
    objectPosition: '38% 18%',
    description: 'Turn self-contained tips into short clips and take selected moments into the full editor.',
  },
] as const;

const faqs = [
  {
    id: 'local-upload',
    question: 'Do I need to upload my video to the cloud?',
    answer: 'The source video and local clip drafts stay on your device. Cloud transcription sends extracted speech audio when available.',
    Icon: ShieldCheck,
  },
  {
    id: 'add-captions',
    question: 'Can I add captions to a clip?',
    answer: 'Yes. Open the clip in Captioner to add subtitles, select styles and refine word timing.',
    Icon: Subtitles,
  },
  {
    id: 'no-transcript',
    question: 'What if a transcript is unavailable?',
    answer: 'Clipper can suggest ranges based on audio energy and pauses. Review the ranges manually for context.',
    Icon: AudioLines,
  },
  {
    id: 'shared-account',
    question: 'Can I use my Captioner account?',
    answer: 'Yes. Both products use the same account. Clipper has its own monthly transcription allowance.',
    Icon: HelpCircle,
  },
  {
    id: 'batch-export',
    question: 'Can I export multiple clips?',
    answer: 'Yes. Select clips individually or download all available clips as MP4 files.',
    Icon: FileVideo,
  },
] as const;

const waveBars = [0.28, 0.56, 0.88, 0.42, 0.96, 0.64, 0.36, 0.82, 0.52, 1, 0.72, 0.44, 0.84, 0.6, 0.34, 0.76, 0.48, 0.9, 0.46, 0.32];

export function ClipperLandingPage() {
  const headerRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const flowRef = useRef<HTMLElement>(null);
  const featuresRef = useRef<HTMLElement>(null);
  const useCasesRef = useRef<HTMLElement>(null);

  const account = useQuery({
    queryKey: ['landing-account'],
    queryFn: () => api<{ role: string }>('/account'),
    retry: false,
  });

  const [selectedClip, setSelectedClip] = useState(0);
  const [aspect, setAspect] = useState<AspectMode>('9:16');
  const [activeStep, setActiveStep] = useState(0);
  const [openFaq, setOpenFaq] = useState<string | null>(faqs[0].id);
  const [reduced, setReduced] = useState(false);

  const accountHref = account.data ? '/clipper/dashboard' : loginLink('/clipper/dashboard');
  const activeClip = sampleClips[selectedClip];

  // Header compact transition + reduced motion check
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);

    const onScroll = () => {
      if (headerRef.current) headerRef.current.dataset.compact = String(window.scrollY > 72);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      mq.removeEventListener('change', sync);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  // Gentle auto-cycle inside the hero Clipper workspace preview
  useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(() => {
      setSelectedClip(prev => (prev + 1) % sampleClips.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [reduced, selectedClip]);

  // Smooth scrolling (Lenis) synced to GSAP ScrollTrigger
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference) and (pointer: fine)', () => {
      const lenis = new Lenis({ autoRaf: false, anchors: true });
      const tick = (seconds: number) => lenis.raf(seconds * 1000);
      const unsub = lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(tick);
      return () => {
        gsap.ticker.remove(tick);
        unsub();
        lenis.destroy();
      };
    });
    return () => mm.revert();
  }, []);

  // Crafted GSAP motion choreography (hero entrance, pinned flow, staggered reveals)
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      // 1. Hero entrance
      if (heroRef.current) {
        const q = gsap.utils.selector(heroRef.current);
        gsap.timeline({ defaults: { ease: 'power3.out' } })
          .from(q('[data-hero-wave]'), { opacity: 0, duration: 1.0 }, 0)
          .from(q('[data-hero-eyebrow]'), { y: 12, opacity: 0, duration: 0.45 }, 0.08)
          .from(q('[data-hero-word]'), { yPercent: 105, opacity: 0, duration: 0.48, stagger: 0.055 }, 0.16)
          .from(q('[data-hero-actions]'), { y: 14, opacity: 0, duration: 0.42 }, 0.48)
          .from(q('[data-hero-stage]'), { y: 26, opacity: 0, scale: 0.985, duration: 0.65 }, 0.56);
      }

      // 2. Feature cards staggered entrance
      if (featuresRef.current) {
        const q = gsap.utils.selector(featuresRef.current);
        gsap.from(q('[data-feature-card]'), {
          y: 22,
          opacity: 0,
          duration: 0.5,
          stagger: 0.06,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: featuresRef.current,
            start: 'top 80%',
            once: true,
          },
        });
      }

      // 3. Use case cards reveal
      if (useCasesRef.current) {
        const q = gsap.utils.selector(useCasesRef.current);
        gsap.from(q('[data-use-card]'), {
          y: 24,
          opacity: 0,
          duration: 0.55,
          stagger: 0.09,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: useCasesRef.current,
            start: 'top 80%',
            once: true,
          },
        });
      }
    });

    // 4. Desktop pinned workflow stage (scrolls forward and back smoothly)
    mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      const flow = flowRef.current;
      if (!flow) return;
      const st = ScrollTrigger.create({
        trigger: flow,
        start: 'top top+=78',
        end: '+=240%',
        pin: true,
        scrub: 0.7,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const idx = Math.min(flowSteps.length - 1, Math.floor(self.progress * flowSteps.length));
          setActiveStep(prev => (prev === idx ? prev : idx));
          flow.style.setProperty('--flow-progress', self.progress.toFixed(4));
        },
      });
      ScrollTrigger.refresh();
      return () => st.kill();
    });

    return () => mm.revert();
  }, []);

  function jumpToStep(index: number) {
    setActiveStep(index);
  }

  return (
    <div className={s.page}>
      <header ref={headerRef} className={s.header}>
        <Link href="/" className={s.brand}>
          <AudioLines size={21} aria-hidden="true" />
          Captionroom
        </Link>
        <nav className={s.navLinks} aria-label="Main navigation">
          <Link href="/">Captioner</Link>
          <Link href="/clip" aria-current="page">
            <Scissors size={12} aria-hidden="true" />
            Clipper
          </Link>
          <Link href="#clip-flow">Workflow</Link>
          <Link href="#clip-faq">FAQ</Link>
        </nav>
        <div className={s.navActions}>
          <ThemeToggle />
          <span className={s.signInSlot}>
            <Link href={accountHref}>{account.data ? 'Dashboard' : 'Sign in'}</Link>
          </span>
          <Link className={s.primary} href="/clipper">
            Open Clipper
          </Link>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section ref={heroRef} className={s.hero} aria-labelledby="clipper-landing-title">
          <div className={s.wave} data-hero-wave aria-hidden="true">
            <LandingWave />
          </div>
          <div className={s.intro}>
            <span className={s.eyebrow} data-hero-eyebrow>
              <Scissors size={13} aria-hidden="true" />
              Browser-first Clip Discovery
            </span>
            <h1 id="clipper-landing-title">
              <span>
                {['Turn', 'one', 'long', 'video'].map(word => (
                  <span key={word}><span data-hero-word>{word}</span>{' '}</span>
                ))}
              </span>
              <span>
                {['into', 'ready-to-post', 'clips.'].map(word => (
                  <span key={word}><span data-hero-word>{word}</span>{' '}</span>
                ))}
              </span>
            </h1>
            <p className={s.heroLead} data-hero-actions>
              Upload a video from your device, review suggested moments, trim and reframe each clip, then render or polish it in Captioner.
            </p>
            <div className={s.actions} data-hero-actions>
              <Link href="/clipper" className={s.primary}>
                Find clips in my video <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link href={accountHref} className={s.outline}>
                {account.data ? 'Clipper dashboard' : 'Sign in'}
              </Link>
            </div>
          </div>

          {/* Real Interactive Clipper Stage */}
          <div className={s.stage} data-hero-stage>
            <div className={s.console} role="region" aria-label="Interactive Clipper workspace preview">
              <div className={s.consoleChrome}>
                <div className={s.consoleFile}>
                  <Film size={15} aria-hidden="true" />
                  <span>mr-finance-demo.mp4</span>
                  <time>00:43</time>
                </div>
                <div className={s.aspectSwitch} role="group" aria-label="Preview aspect ratio">
                  {(['9:16', '1:1', '16:9'] as const).map(mode => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={aspect === mode}
                      onClick={() => setAspect(mode)}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <Link href="/clipper" className={s.consoleLink}>
                  Open workspace <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>

              <div className={s.consoleBody}>
                <div className={s.consolePreviewPane}>
                  <div className={s.previewViewport} data-aspect={aspect}>
                    <img
                      key={activeClip.poster}
                      src={activeClip.poster}
                      alt="Sample creator frame in Clipper"
                      style={{ objectPosition: activeClip.objectPosition }}
                    />
                    <div className={s.safeGuide} aria-hidden="true" />
                    <span className={s.previewBadge} data-tone={activeClip.tone}>
                      #{activeClip.num} · Score {activeClip.score}
                    </span>
                    <div className={s.previewBottomLabel}>
                      <strong>{activeClip.title}</strong>
                      <span>{activeClip.range} · {aspect}</span>
                    </div>
                  </div>
                </div>

                <div className={s.consoleSidebar}>
                  <div className={s.sidebarHeader}>
                    <span>Suggested moments</span>
                    <b>{sampleClips.length} cuts</b>
                  </div>
                  <div className={s.clipList}>
                    {sampleClips.map(clip => {
                      const isActive = clip.id === selectedClip;
                      return (
                        <button
                          key={clip.id}
                          type="button"
                          className={s.clipRow}
                          data-active={isActive}
                          data-tone={clip.tone}
                          aria-pressed={isActive}
                          onClick={() => setSelectedClip(clip.id)}
                        >
                          <span className={s.clipRowNum}>{clip.num}</span>
                          <span className={s.clipRowText}>
                            <strong>{clip.title}</strong>
                            <small>{clip.range} ({clip.duration}) · Score {clip.score}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <Link href="/clipper" className={s.sidebarCta}>
                    <Subtitles size={15} aria-hidden="true" />
                    Polish selected clip in Captioner
                  </Link>
                </div>
              </div>

              {/* Source Waveform Timeline */}
              <div className={s.consoleTimeline}>
                <div className={s.timelineWave} aria-hidden="true">
                  <img src="/videos/finance-waveform.png" alt="" />
                  {sampleClips.map(clip => (
                    <button
                      key={clip.id}
                      type="button"
                      tabIndex={-1}
                      className={s.waveSegment}
                      data-tone={clip.tone}
                      data-active={clip.id === selectedClip}
                      style={{ left: `${clip.leftPct}%`, width: `${clip.widthPct}%` }}
                      onClick={() => setSelectedClip(clip.id)}
                    >
                      <span>{clip.num}</span>
                    </button>
                  ))}
                  <span
                    className={s.playhead}
                    style={{ left: `${activeClip.leftPct + activeClip.widthPct * 0.45}%` }}
                  />
                </div>
                <div className={s.timelineRuler} aria-hidden="true">
                  <span>0:00</span><span>0:10</span><span>0:20</span><span>0:30</span><span>0:43</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pinned 4-Step Flow */}
        <section
          ref={flowRef}
          id="clip-flow"
          className={s.flowSection}
          aria-labelledby="clip-flow-heading"
          style={{ '--flow-progress': activeStep / Math.max(flowSteps.length - 1, 1) } as CSSProperties}
        >
          <div className={s.flowInner}>
            <div className={s.flowLeft}>
              <AudioLines size={24} className={s.flowIcon} aria-hidden="true" />
              <h2 id="clip-flow-heading">How Clipper works</h2>
              <p className={s.flowLead}>From one source file to trimmed, ready-to-share cuts.</p>

              <ol className={s.flowSteps}>
                <span className={s.flowRailTrack} aria-hidden="true" />
                <span className={s.flowRailFill} aria-hidden="true" />
                {flowSteps.map((step, index) => {
                  const state = index < activeStep ? 'done' : index === activeStep ? 'active' : 'upcoming';
                  const Icon = step.Icon;
                  return (
                    <li key={step.id} className={s.flowItem} data-state={state}>
                      <span className={s.flowNode} aria-hidden="true">
                        {state === 'done' ? <Check size={16} /> : <Icon size={16} />}
                      </span>
                      <button
                        type="button"
                        className={s.flowButton}
                        aria-current={state === 'active' ? 'step' : undefined}
                        onClick={() => jumpToStep(index)}
                      >
                        <span className={s.flowTitle}>{step.title}</span>
                        <span className={s.flowDetail}>{step.detail}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className={s.flowRight}>
              <div className={s.flowStage} aria-hidden="true">
                <div className={s.stageTopbar}>
                  <span><Scissors size={14} /> Clipper pipeline</span>
                  <b>Step {activeStep + 1} / {flowSteps.length}</b>
                </div>

                {/* Panel 0: Upload */}
                <div className={s.stagePanel} data-active={activeStep === 0}>
                  <div className={s.uploadCard}>
                    <div className={s.dropZone}>
                      <div className={s.fileChip}>
                        <FileVideo size={22} />
                        <div>
                          <strong>podcast-session.mp4</strong>
                          <span>1080p · 42:18 · Local file</span>
                        </div>
                      </div>
                      <p>Reading audio track locally on your device</p>
                      <div className={s.uploadBar}><span /></div>
                    </div>
                  </div>
                </div>

                {/* Panel 1: Discover */}
                <div className={s.stagePanel} data-active={activeStep === 1}>
                  <div className={s.discoverDemo}>
                    <div className={s.scanWave}>
                      <img src="/videos/finance-waveform.png" alt="" />
                      <span className={s.scanBeam} />
                      <span className={s.scanTag} style={{ left: '12%', width: '24%' }}>Hook · 9.4</span>
                      <span className={s.scanTag} style={{ left: '41%', width: '27%' }}>Key tip · 9.1</span>
                      <span className={s.scanTag} style={{ left: '72%', width: '22%' }}>CTA · 8.8</span>
                    </div>
                    <div className={s.rankCards}>
                      {sampleClips.map(clip => (
                        <div key={clip.id} className={s.rankCard}>
                          <img src={clip.poster} alt="" style={{ objectPosition: clip.objectPosition }} />
                          <div>
                            <strong>{clip.title}</strong>
                            <span>{clip.range} · Score {clip.score}</span>
                          </div>
                          <b>{clip.num}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Panel 2: Reframe */}
                <div className={s.stagePanel} data-active={activeStep === 2}>
                  <div className={s.reframeDemo}>
                    <div className={s.reframeFrame}>
                      <img src="/videos/finance-3.webp" alt="" style={{ objectPosition: '50% 18%' }} />
                      <span className={s.cropMask} />
                      <span className={s.cropBadge}>9:16 Face-follow lock</span>
                    </div>
                    <div className={s.reframeChips}>
                      <span><Sparkles size={13} /> Safe margins</span>
                      <span><Subtitles size={13} /> Open in Captioner</span>
                    </div>
                  </div>
                </div>

                {/* Panel 3: Export */}
                <div className={s.stagePanel} data-active={activeStep === 3}>
                  <div className={s.exportDemo}>
                    {sampleClips.map((clip, i) => (
                      <div key={clip.id} className={s.exportCard} style={{ '--idx': i } as CSSProperties}>
                        <img src={clip.poster} alt="" style={{ objectPosition: clip.objectPosition }} />
                        <div className={s.exportInfo}>
                          <strong>clip-{clip.num}.mp4</strong>
                          <span>1080×1920 · {clip.duration}</span>
                        </div>
                        <span className={s.exportDone}><Check size={14} /> Ready</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Bento */}
        <section ref={featuresRef} className={s.contentSection} aria-labelledby="clipper-tools">
          <div className={s.sectionIntro}>
            <span className={s.eyebrow}><SlidersHorizontal size={13} aria-hidden="true" /> Built for review</span>
            <h2 id="clipper-tools">One place to find, compare and finish clips.</h2>
            <p>Keep the source video in view while you decide which moments are worth sharing.</p>
          </div>
          <div className={s.featureGrid}>
            {tools.map(({ title, description, Icon }) => (
              <article key={title} className={s.featureCard} data-feature-card>
                <span className={s.featureIcon} aria-hidden="true"><Icon size={18} /></span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Creator Use Cases */}
        <section ref={useCasesRef} className={s.contentSection} aria-labelledby="clipper-use-cases">
          <div className={s.sectionIntro}>
            <span className={s.eyebrow}><Film size={13} aria-hidden="true" /> Made for creators and editors</span>
            <h2 id="clipper-use-cases">Get more from footage you already have.</h2>
          </div>
          <div className={s.useCasesGrid}>
            {useCases.map(item => (
              <article key={item.title} className={s.useCaseCard} data-use-card>
                <div className={s.useCaseMedia}>
                  <img src={item.poster} alt={item.title} style={{ objectPosition: item.objectPosition }} />
                  <span>{item.tag}</span>
                </div>
                <div className={s.useCaseBody}>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* FAQ (matches Captioner FAQ section) */}
        <section id="clip-faq" className={s.faqSection} aria-labelledby="clipper-faq-heading">
          <div className={s.faqInner}>
            <div className={s.faqLeft}>
              <div className={s.faqWave} aria-hidden="true">
                {waveBars.map((scale, index) => (
                  <span
                    key={index}
                    style={{ '--bar-scale': scale, '--bar-delay': `${index * 90}ms` } as CSSProperties}
                  />
                ))}
              </div>
              <h2 id="clipper-faq-heading">Common <span>questions</span></h2>
              <div className={s.faqCard}>
                <span className={s.faqCardIcon} aria-hidden="true"><Scissors size={18} /></span>
                <h3>Try Clipper now</h3>
                <p>Open the workspace with a sample reel or pick a video straight from your device.</p>
                <Link className={s.primary} href="/clipper">
                  Open Clipper <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className={s.faqList}>
              {faqs.map(({ id, question, answer, Icon }) => {
                const open = openFaq === id;
                return (
                  <div key={id} className={s.faqItem} data-open={open}>
                    <h3>
                      <button
                        type="button"
                        id={`clip-faq-trigger-${id}`}
                        aria-expanded={open}
                        aria-controls={`clip-faq-panel-${id}`}
                        onClick={() => setOpenFaq(open ? null : id)}
                      >
                        <span className={s.faqItemIcon} aria-hidden="true"><Icon size={17} /></span>
                        <span className={s.faqItemLabel}>{question}</span>
                        <span className={s.faqPlus} aria-hidden="true"><Plus size={18} /></span>
                      </button>
                    </h3>
                    <div
                      id={`clip-faq-panel-${id}`}
                      className={s.faqAnswer}
                      role="region"
                      aria-labelledby={`clip-faq-trigger-${id}`}
                      inert={!open}
                      aria-hidden={!open}
                    >
                      <div><p>{answer}</p></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer matching Captioner footer */}
      <footer className={s.footer}>
        <div className={s.footerInner}>
          <div className={s.footerCta}>
            <div className={s.footerCtaCopy}>
              <h2>Your next short starts with a longer video.</h2>
              <p>Explore the workspace with a sample reel or choose a video from your device.</p>
            </div>
            <Link href="/clipper" className={s.primary}>
              Try Clipper <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>

          <div className={s.footerMiddle}>
            <div className={s.footerBrand}>
              <Link href="/" className={s.footerBrandLink}>
                <span className={s.footerBrandIcon} aria-hidden="true"><AudioLines size={19} /></span>
                <span>Captionroom</span>
              </Link>
              <p>Find the sharpest moments in long recordings, reframe cleanly, and finish subtitles in Captioner.</p>
            </div>
            <nav className={s.footerLinks} aria-label="Clipper footer navigation">
              <div>
                <h2>Clipper</h2>
                <ul>
                  <li><Link href="/clipper">Clipper workspace</Link></li>
                  <li><Link href="/clipper/dashboard">Clipper dashboard</Link></li>
                  <li><a href="#clip-flow">Workflow</a></li>
                  <li><a href="#clip-faq">FAQ</a></li>
                </ul>
              </div>
              <div>
                <h2>Captioner</h2>
                <ul>
                  <li><Link href="/">Overview</Link></li>
                  <li><Link href="/preview">Sample editor</Link></li>
                  <li><Link href="/#templates">Templates</Link></li>
                  <li><Link href="/subscription">Plans</Link></li>
                </ul>
              </div>
              <div>
                <h2>Resources</h2>
                <ul>
                  <li><Link href="/tutorials">Tutorials</Link></li>
                  <li><Link href="/support">Support</Link></li>
                </ul>
              </div>
              <div>
                <h2>Account</h2>
                <ul>
                  <li><Link href={accountHref}>{account.data ? 'Dashboard' : 'Sign in'}</Link></li>
                  <li><Link href="/account">Account & data</Link></li>
                </ul>
              </div>
            </nav>
          </div>

          <div className={s.wordmarkWrap} aria-hidden="true">
            <div className={s.wordmark}>captionroom</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
