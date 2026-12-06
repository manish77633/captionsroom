'use client';

import { ProductDemo } from './product-demo';

import { CustomerReviews } from './customer-reviews';



import { useEffect, useMemo, useRef, useState } from 'react';

import Link from 'next/link';

import gsap from 'gsap';

import Lenis from 'lenis';
import { landingMotion } from './landing-motion';

import dynamic from 'next/dynamic';

import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { SplitText } from 'gsap/SplitText';

import { AnimatePresence, motion } from 'motion/react';

import { Brand } from './brand';

import { landingContent } from './content';

import { financeCaption, financeCues } from './finance-caption';

import { LandingDetails, LandingReel, LandingWorkflow, CreatorUseCases, StudioStory, DevicePreview } from './landing-sections';

import {

  ArrowUpRightIcon,

  CheckNodeIcon,

  ExportReelIcon,

  PauseGlyphIcon,

  PlayGlyphIcon,

  SafeFrameIcon,

  ScriptBadgeIcon,

  SparkGlyphIcon,

  TimelineSyncIcon,

  WaveformMarkIcon,

  WordPillGlyphIcon,

} from './landing-icons';



gsap.registerPlugin(ScrollTrigger, SplitText);

const WorkflowCanvas = dynamic(() => import('./hero-canvas').then(module => module.HeroCanvas), { ssr: false });

const workflowIcons = [ExportReelIcon, WaveformMarkIcon, WordPillGlyphIcon, CheckNodeIcon];



const HERO_MODES = [

  { id: 'pill', label: 'Word pill', captionClass: 'style-pill' },

  { id: 'kinetic', label: 'Kinetic pop', captionClass: 'style-kinetic' },

  { id: 'backdrop', label: 'Backdrop', captionClass: 'style-backdrop' },

  { id: 'editorial', label: 'Editorial', captionClass: 'style-editorial' },

] as const;



const WORKFLOW_STEPS = [

  {

    num: '01',

    title: 'Upload clip & extract clean audio',

    summary: 'Drop MP4 or MOV up to 500 MiB locally or queue cloud media. FFprobe inspects streams and FFmpeg builds a 16 kHz mono track.',

    specs: ['H.264 / AAC', '16 kHz PCM/MP3', 'Browser waveform'],

    readout: 'ffmpeg -map 0:a:0 -af aresample=async=1:first_pts=0 -ar 16000',

  },

  {

    num: '02',

    title: 'Transcribe & lock acoustic word sync',

    summary: 'Generate Hindi, English, or Hinglish captions, then run local WhisperX alignment to refine the estimated word timings.',

    specs: ['Hindi · English · Hinglish', 'WhisperX word sync', 'Editable timings'],

    readout: 'Review aligned words against the source audio',

  },

  {

    num: '03',

    title: 'Style words, fonts & platform safe zones',

    summary: 'Switch between Word pill, Word bounce, or Reveal presets, drag captions directly on video, and check Reels or Shorts guides.',

    specs: ['9+ bundled fonts', 'Word pill & bounce', 'Reels / Shorts guides'],

    readout: 'Shared layout engine · captionPresentation(style, width, height)',

  },

  {

    num: '04',

    title: 'Burn frame-accurate MP4 or export timelines',

    summary: 'Export 720p, 1080p, or original resolution with libass burning the exact preview typography, or grab SRT, VTT, and ASS files.',

    specs: ['libass burn-in', '1080p MP4 + audio', 'SRT · VTT · ASS · JSON'],

    readout: 'Render complete · 1080x1920 H.264/AAC · preview parity verified',

  },

];



const MARQUEE_ITEMS = [

  { label: 'Instagram Reels 9:16', icon: SafeFrameIcon },

  { label: 'YouTube Shorts', icon: ExportReelIcon },

  { label: 'Devanagari देवनागरी', icon: ScriptBadgeIcon },

  { label: 'Roman Hinglish', icon: WaveformMarkIcon },

  { label: 'WhisperX Word Sync', icon: TimelineSyncIcon },

  { label: 'Animated Word Pills', icon: WordPillGlyphIcon },

  { label: '1080p libass Burn-in', icon: SparkGlyphIcon },

  { label: 'SRT · VTT · ASS Export', icon: CheckNodeIcon },

];



const formatClock = (value: number) => '00:' + String(Math.floor(value)).padStart(2, '0');



export function LandingExperience() {

  const rootRef = useRef<HTMLDivElement>(null);

  const videoRef = useRef<HTMLVideoElement>(null);



  const [compactNav, setCompactNav] = useState(false);

  const [toolsOpen, setToolsOpen] = useState(false);

  const [heroMode, setHeroMode] = useState<(typeof HERO_MODES)[number]['id']>('pill');

  const [playing, setPlaying] = useState(false);

  const [videoReady, setVideoReady] = useState(false);

  const [seconds, setSeconds] = useState(0.8);

  const [safeZone, setSafeZone] = useState(true);

  const [promptIndex, setPromptIndex] = useState(0);

  const [prompt, setPrompt] = useState('');

  const mobileMenuTrigger = useRef<HTMLButtonElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);



  const workflowManual = useRef(false);

  const [activeAnchor, setActiveAnchor] = useState("");

  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {

    const id = window.setInterval(() => {

      setPromptIndex((prev) => (prev + 1) % landingContent.prompts.length);

    }, 2800);

    return () => window.clearInterval(id);

  }, []);



  useEffect(() => {

    const update = () => setCompactNav(window.scrollY > 72);

    update();

    window.addEventListener('scroll', update, { passive: true });

    const media = gsap.matchMedia();

    media.add('(min-width: 900px) and (prefers-reduced-motion: no-preference) and (pointer: fine)', () => {

      const lenis = new Lenis({ lerp: .085, anchors: { offset: -105 } });

      const frame = (seconds: number) => lenis.raf(seconds * 1000);

      lenis.on('scroll', ScrollTrigger.update);

      gsap.ticker.add(frame);

      return () => { gsap.ticker.remove(frame); lenis.destroy(); };

    });

    return () => { media.revert(); window.removeEventListener('scroll', update); };

  }, []);



  useEffect(() => {

    const clip = videoRef.current;

    if (!clip || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const observer = new IntersectionObserver(([entry]) => {

      if (entry.isIntersecting) void clip.play().catch(() => {});

      else clip.pause();

    }, { threshold: .45 });

    observer.observe(clip);

    return () => observer.disconnect();

  }, []);



  useEffect(() => {

    const targets = Array.from(document.querySelectorAll<HTMLElement>('#studio-bento,#template-reel,#access,#reviews,#workflow-rail'));

    const observer = new IntersectionObserver(entries => {

      const visible = entries.find(entry => entry.isIntersecting);

      if (visible) setActiveAnchor(visible.target.id);

      else setActiveAnchor(active => entries.some(entry => entry.target.id === active) ? '' : active);

    }, { rootMargin: '-25% 0px -55% 0px' });

    targets.forEach(target => observer.observe(target));

    return () => observer.disconnect();

  }, []);



  useEffect(() => {
    if (!mobileMenuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMobileMenuOpen(false);
      mobileMenuTrigger.current?.focus();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [mobileMenuOpen]);

  const submitPrompt = (event: React.FormEvent<HTMLFormElement>) => {

    event.preventDefault();

    const query = prompt.trim().toLowerCase();

    if (/hinglish|hindi|script/.test(query)) setHeroMode('editorial');

    else if (/word|sync|audio|podcast/.test(query)) setHeroMode('pill');

    else if (/style|template|brand/.test(query)) setHeroMode('kinetic');

    else setHeroMode('backdrop');

    document.querySelector('.cr-stage-shell')?.scrollIntoView({ behavior: 'smooth', block: 'center' });

    setPrompt('');

  };



  useEffect(() => {

    const root = rootRef.current;

    if (!root) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;



    const ctx = gsap.context(() => {

      const headline = SplitText.create('.cr-hero-title', { type: 'lines', mask: 'lines' });

      gsap.to('.cr-reading-progress', {

        scaleX: 1, ease: 'none',

        scrollTrigger: { start: 0, end: 'max', scrub: .25 },

      });

      gsap.to('.cr-origin-story', {

        '--story-progress': 1, ease: 'none',

        scrollTrigger: { trigger: '.cr-origin-story', start: 'top 80%', end: 'bottom 40%', scrub: .4 },

      });

      gsap.from(headline.lines, { yPercent: 110, duration: .95, stagger: .085, ease: 'expo.out' });

      gsap.from('.cr-hero-stagger:not(.cr-hero-title)', {

        y: 26,

        opacity: 0,

        duration: 0.72,

        stagger: 0.09,

        ease: 'power3.out',

        clearProps: 'transform,opacity',

      });



      gsap.utils.toArray<HTMLElement>('.cr-reveal-block').forEach((el) => {

        gsap.from(el, {

          y: 28,

          opacity: 0,

          duration: 0.65,

          ease: 'power2.out',

          clearProps: 'transform,opacity',

          scrollTrigger: {

            trigger: el,

            start: 'top 84%',

            once: true,

          },

        });

      });



      gsap.from('.cr-export-diagram > div', {

        scale: .94, opacity: 0, stagger: .15, duration: .55,

        scrollTrigger: { trigger: '.cr-export-diagram', start: 'top 80%', toggleActions: 'restart none none reset' },

      });



      gsap.fromTo('.cr-use-case-art path', { strokeDashoffset: 1 }, {

        strokeDashoffset: 0, stagger: landingMotion.revealStagger, duration: landingMotion.revealSeconds,

        scrollTrigger: { trigger: '.cr-creator-grid', start: 'top 77%', once: true },

      });

      gsap.from('.cr-export-pair > article', {

        y: 18, stagger: .15, duration: .5, clearProps: 'transform',

        scrollTrigger: { trigger: '.cr-export-pair', start: 'top 82%', once: true },

      });

      gsap.utils.toArray<HTMLElement>('.cr-step-row').forEach((row, index) => {

        ScrollTrigger.create({

          trigger: row,

          start: 'top 60%',

          end: 'bottom 45%',

          onEnter: () => { if (!workflowManual.current) setActiveStep(index); },

          onEnterBack: () => { if (!workflowManual.current) setActiveStep(index); },

        });

      });

    }, root);



    return () => ctx.revert();

  }, []);



  const currentHeroMode = useMemo(

    () => HERO_MODES.find((mode) => mode.id === heroMode) ?? HERO_MODES[0],

    [heroMode],

  );

  const currentCue = financeCaption(0, seconds);

  const togglePlayback = async () => {

    const media = videoRef.current;

    if (!media) return;

    if (!media.paused) {

      media.pause();

    } else {

      await media.play().catch(() => setPlaying(false));

    }

  };



  return (

    <div ref={rootRef} className="cr-landing">

      <div className="cr-reading-progress" aria-hidden="true" />

      <header className="cr-nav-shell" data-compact={compactNav}>

        <div className="cr-wrap cr-nav">

          <Brand />



          <nav className="cr-nav-links" aria-label="Primary navigation">

            <div

              onMouseLeave={() => setToolsOpen(false)}

              style={{ position: 'relative' }}

            >

              <button

                type="button"

                className="cr-nav-trigger"

                aria-expanded={toolsOpen}

                onClick={() => setToolsOpen((open) => !open)}

                onMouseEnter={() => setToolsOpen(true)}

              >

                Studio tools

                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">

                  <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />

                </svg>

              </button>



              <AnimatePresence>

                {toolsOpen && (

                  <motion.div

                    className="cr-nav-dropdown"

                    initial={{ opacity: 0, y: 8, scale: 0.98 }}

                    animate={{ opacity: 1, y: 0, scale: 1 }}

                    exit={{ opacity: 0, y: 6, scale: 0.98 }}

                    transition={{ duration: 0.18 }}

                  >

                    <Link href="/preview" className="cr-dropdown-item" onClick={() => setToolsOpen(false)}>

                      <span className="cr-dropdown-icon"><WaveformMarkIcon width={17} height={17} /></span>

                      <span><strong>Auto Subtitles</strong><span>Hindi, English &amp; Hinglish captions</span></span>

                    </Link>

                    <Link href="/preview" className="cr-dropdown-item" onClick={() => setToolsOpen(false)}>

                      <span className="cr-dropdown-icon"><TimelineSyncIcon width={17} height={17} /></span>

                      <span><strong>WhisperX Word Sync</strong><span>Lock words onto audio beats</span></span>

                    </Link>

                    <a href="#kinetic-styles" className="cr-dropdown-item" onClick={() => setToolsOpen(false)}>

                      <span className="cr-dropdown-icon"><WordPillGlyphIcon width={17} height={17} /></span>

                      <span><strong>Animated Presets</strong><span>Word pill, bounce &amp; reveal</span></span>

                    </a>

                    <a href="#workflow-rail" className="cr-dropdown-item" onClick={() => setToolsOpen(false)}>

                      <span className="cr-dropdown-icon"><ExportReelIcon width={17} height={17} /></span>

                      <span><strong>Burned MP4 Export</strong><span>1080p H.264 + SRT / VTT / ASS</span></span>

                    </a>

                  </motion.div>

                )}

              </AnimatePresence>

            </div>



            <a href="#studio-bento" className="cr-nav-link" aria-current={activeAnchor === "studio-bento" ? "location" : undefined}>Features</a>

            <a href="#template-reel" className="cr-nav-link" aria-current={activeAnchor === "template-reel" ? "location" : undefined}>Templates</a><a href="#access" className="cr-nav-link" aria-current={activeAnchor === "access" ? "location" : undefined}>Access</a><a href="#reviews" className="cr-nav-link" aria-current={activeAnchor === "reviews" ? "location" : undefined}>Reviews</a>

            <a href="#workflow-rail" className="cr-nav-link" aria-current={activeAnchor === "workflow-rail" ? "location" : undefined}>Workflow</a>

            <Link href="/preview" className="cr-nav-link">Editor</Link>

          </nav>



          <div className="cr-nav-actions">

            <button

              type="button"

              className="cr-mobile-menu-trigger"

              ref={mobileMenuTrigger} aria-expanded={mobileMenuOpen}

              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}

              onClick={() => setMobileMenuOpen((open) => !open)}

            >

              {mobileMenuOpen ? 'Close' : 'Menu'}

            </button>

            <Link href="/login" className="cr-nav-login">Log in</Link>

            <Link href="/signup" className="cr-cta-primary">{landingContent.primaryCta}</Link>

          </div>

        </div>

        <AnimatePresence>

          {mobileMenuOpen && (

            <motion.nav

              className="cr-mobile-menu"

              aria-label="Mobile navigation"

              initial={{ opacity: 0, y: -8 }}

              animate={{ opacity: 1, y: 0 }}

              exit={{ opacity: 0, y: -8 }}

            >

              <a href="#studio-bento" onClick={() => setMobileMenuOpen(false)}>Features</a>

              <a href="#kinetic-styles" onClick={() => setMobileMenuOpen(false)}>Templates</a>

              <a href="#workflow-rail" onClick={() => setMobileMenuOpen(false)}>Workflow</a><a href="#reviews" onClick={() => setMobileMenuOpen(false)}>Reviews</a>

              <Link href="/preview" onClick={() => setMobileMenuOpen(false)}>Open editor</Link>

            </motion.nav>

          )}

        </AnimatePresence>

      </header>



      <section className="cr-hero">

        <div className="cr-glyphs" aria-hidden="true">अ <span>A</span> क <span>आ</span></div>

        <div className="cr-wrap cr-hero-inner">

          <div>

            <div className="cr-proof-pill cr-hero-stagger">

              <SparkGlyphIcon className="cr-proof-stars" />

              <span>Early access · made for multilingual creators</span>

            </div>



            <h1 className="cr-hero-title cr-hero-stagger">

              Subtitles for videos<br className="cr-hero-break" />

              that <span className="cr-title-accent">speak your language.</span>

            </h1>



            <p className="cr-hero-sub cr-hero-stagger">

              Generate Hindi, English or Hinglish captions. Refine the timing, style each word and export your edit.

            </p>



            <div className="cr-hero-actions">

              <Link href="/preview" className="cr-cta-primary">Try the editor <ArrowUpRightIcon width={17} height={17} /></Link>

              <a href="#product-demo" className="cr-cta-secondary">Watch the walkthrough</a>

            </div>

            <form className="cr-prompt-box cr-hero-stagger" onSubmit={submitPrompt}>

              <label className="sr-only" htmlFor="landing-prompt">Describe a look to preview</label>

              <span className="cr-prompt-plus" title="Caption style preview"><SparkGlyphIcon width={15} height={15} /></span>

              <input

                aria-describedby="cr-prompt-hint"

                id="landing-prompt"

                value={prompt}

                onChange={(event) => setPrompt(event.currentTarget.value)}

                placeholder={landingContent.prompts[promptIndex]}

                maxLength={180}

              />

              <button type="submit" aria-label="Show a matching subtitle preview">

                <ArrowUpRightIcon width={18} height={18} />

              </button>

            </form>

            <small id="cr-prompt-hint" className="cr-prompt-hint">Explore caption looks on the demo clip.</small>



          </div>



          <motion.div

            className="cr-stage-shell"

            initial={{ y: 12 }}

            animate={{ opacity: 1, y: 0 }}

            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}

          >

            <div className="cr-stage-tabs" role="tablist" aria-label="Caption preview modes">

              {HERO_MODES.map((mode) => (

                <button

                  key={mode.id}

                  type="button"

                  role="tab"

                  aria-selected={heroMode === mode.id}

                  className={'cr-stage-tab' + (heroMode === mode.id ? ' is-active' : '')}

                  onClick={() => setHeroMode(mode.id)}

                >

                  {heroMode === mode.id && (

                    <motion.span

                      layoutId="hero-mode-pill"

                      className="cr-stage-tab-pill"

                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}

                    />

                  )}

                  <span>{mode.label}</span>

                </button>

              ))}

            </div>



            <div className="cr-stage-body">

              <div className="cr-stage-viewport">

                <video

                  ref={videoRef}

                  muted

                  playsInline

                  loop

                  preload="metadata"

                  src="/videos/finance-0.mp4"

                  poster="/videos/finance-0.webp"

                  onLoadedMetadata={() => setVideoReady(true)}

                  onPlay={() => setPlaying(true)}

                  onPause={() => setPlaying(false)}

                  onTimeUpdate={(event) => setSeconds(event.currentTarget.currentTime)}

                />

                {safeZone && <div className="cr-stage-safezone" />}



                <div className="cr-stage-caption-wrap">

                  <AnimatePresence mode="wait">

                    <motion.div

                      key={currentHeroMode.id}

                      className={'cr-stage-caption ' + currentHeroMode.captionClass}

                      initial={{ opacity: 0, y: 8, scale: 0.96 }}

                      animate={{ opacity: 1, y: 0, scale: 1 }}

                      exit={{ opacity: 0, y: -6 }}

                      transition={{ duration: 0.2 }}

                    >

                      {currentCue?.words.map((word, idx) => (

                        <span

                          key={word.start + idx}

                          className={seconds >= word.start && seconds < word.end ? 'is-word-active' : undefined}

                          style={{ marginInline: '0.16em', display: 'inline-block' }}

                        >

                          {word.text}

                        </span>

                      ))}

                    </motion.div>

                  </AnimatePresence>

                </div>

              </div>



              <div className="cr-stage-sidebar">

                <div>

                  <div className="cr-stage-sidebar-label">Timeline cues</div>

                  <div className="cr-mini-cue-list" style={{ marginTop: '0.55rem' }}>

                    {financeCues[0].map((cue) => {

                      const active = cue.end === currentCue?.end;

                      return (

                        <button type="button" key={cue.start} aria-current={active ? 'true' : undefined} onClick={() => { if (videoRef.current) videoRef.current.currentTime = cue.start; setSeconds(cue.start); }} className={'cr-mini-cue' + (active ? ' is-now' : '')}>

                          <small>{cue.start.toFixed(2) + 's'}</small>

                          {cue.words.map(word => word.text).join(' ')}

                        </button>

                      );

                    })}

                  </div>

                </div>



                <div style={{ display: 'grid', gap: '0.45rem' }}>

                  <button

                    type="button"

                    className="cr-safe-toggle"

                    aria-pressed={safeZone}

                    onClick={() => setSafeZone((v) => !v)}

                  >

                    <SafeFrameIcon width={14} height={14} />

                    {safeZone ? 'Safe zone: On' : 'Safe zone: Off'}

                  </button>

                  <Link href="/preview" className="cr-cta-secondary" style={{ minHeight: '2.1rem', fontSize: '0.76rem', padding: '0.35rem 0.6rem' }}>

                    Open clip in editor

                  </Link>

                </div>

              </div>

            </div>



            <div className="cr-stage-controls">

              <button

                type="button"

                className="cr-stage-play"

                aria-label={playing ? 'Pause studio preview' : 'Play studio preview'}

                disabled={!videoReady}

                onClick={() => void togglePlayback()}

              >

                {playing ? <PauseGlyphIcon width={16} height={16} /> : <PlayGlyphIcon width={16} height={16} />}

              </button>

              <input

                type="range"

                aria-label="Scrub studio preview"

                className="cr-stage-scrubber"

                min={0}

                max={8}

                step={0.05}

                value={seconds}

                disabled={!videoReady}

                onChange={(event) => {

                  const next = Number(event.currentTarget.value);

                  if (videoRef.current) videoRef.current.currentTime = next;

                  setSeconds(next);

                }}

              />

              <span className="cr-stage-time">{formatClock(seconds)} / 00:08</span>

            </div>

          </motion.div>

        </div>

      </section>



      <div className="cr-marquee-band" aria-label="Supported workflows">

        <p className="cr-marquee-caption">Engineered for fast-turnaround creators, editors &amp; studio teams</p>

        <div className="cr-marquee-track">

          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => {

            const Icon = item.icon;

            return (

              <span key={item.label + idx} className="cr-marquee-chip">

                <Icon />

                {item.label}

              </span>

            );

          })}

        </div>

      </div>





      <StudioStory />

      <CreatorUseCases />

      <LandingReel />

      <ProductDemo />

      <LandingWorkflow />

      <section id="workflow-rail" className="cr-section cr-workflow-band">

        <div className="cr-wrap">

          <div className="cr-section-head cr-reveal-block">

            <div>

              <div className="cr-eyebrow"><WaveformMarkIcon /> End-to-end pipeline</div>

              <h2 className="cr-section-title">From rough cut to feed-ready delivery.</h2>

            </div>

            <p className="cr-section-note">

              Follow the same clip from the first frame to the final caption file.

            </p>

          </div>



          <div className="cr-workflow-grid">

            <div className="cr-steps-list" style={{ "--journey": (activeStep + 1) / WORKFLOW_STEPS.length } as React.CSSProperties}>

              {WORKFLOW_STEPS.map((step, index) => (

                <button

                  key={step.num}

                  type="button"

                  className={'cr-step-row' + (activeStep === index ? ' is-active' : '')}

                  aria-pressed={activeStep === index} onClick={() => { workflowManual.current = true; setActiveStep(index); }}

                >

                  <span className="cr-step-num">{(() => { const Icon = workflowIcons[index]; return <Icon width={20} height={20} />; })()}</span>

                  <div>

                    <h3>{step.title}</h3>

                    <p>{step.summary}</p>

                  </div>

                </button>

              ))}

            </div>



            <div className="cr-workflow-monitor">

              <div className="cr-monitor-bar">

                <span>Stage {WORKFLOW_STEPS[activeStep].num} / 04</span>

                <span>Sample project</span>

              </div>



              <AnimatePresence mode="wait">

                <motion.div

                  key={activeStep}

                  className="cr-monitor-visual"

                  initial={{ opacity: 0, y: 10 }}

                  animate={{ opacity: 1, y: 0 }}

                  exit={{ opacity: 0, y: -10 }}

                  transition={{ duration: 0.22 }}

                >

                  <div style={{ fontFamily: 'var(--cr-display)', fontSize: '1.2rem', fontWeight: 700 }}>

                    {WORKFLOW_STEPS[activeStep].title}

                  </div>

                  <div className="cr-workflow-media">

                    <img src={'/videos/finance-' + activeStep + '.webp'} alt="" />

                    <div className="cr-workflow-scene">

                      {activeStep === 1 && <WorkflowCanvas />}

                      <span>{['SOURCE CLIP', 'TIMED TRANSCRIPT', 'CAPTION STYLE', 'DELIVERY'][activeStep]}</span>

                      <strong>{['Mr Finance', 'Words on the timeline', 'Preview the look', 'Ready to export'][activeStep]}</strong>

                      <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{duration: .7}} />

                    </div>

                  </div>

                  <div className="cr-spec-pills">

                    {WORKFLOW_STEPS[activeStep].specs.map((spec) => (

                      <span key={spec}>{spec}</span>

                    ))}

                  </div>

                </motion.div>

              </AnimatePresence>

            </div>

          </div>

        </div>

      </section>



      <DevicePreview />



      <CustomerReviews />

      <LandingDetails />

      <section className="cr-wrap cr-reveal-block" style={{ paddingBottom: '3.5rem' }}>

        <div className="cr-closing-banner">

          <div>

            <h2>Ready to give every word its moment?</h2>

            <p>

              Practice with a sample clip or create a cloud project for your own footage.

            </p>

          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>

            <Link href="/signup" className="cr-cta-primary">

              Get started

              <ArrowUpRightIcon width={17} height={17} />

            </Link>

            <Link href="/preview" className="cr-cta-secondary">

              Open sample editor

            </Link>

          </div>

        </div>

      </section>



      <footer className="cr-footer">

        <div className="cr-wrap">

          <div className="cr-footer-grid">

            <div style={{ display: 'grid', gap: '0.75rem', alignContent: 'start' }}>

              <Brand />

              <p style={{ color: 'var(--cr-muted)', fontSize: '0.88rem', maxWidth: '30ch' }}>

                Subtitle workspace for editors producing Hindi, English, and Hinglish videos.

              </p>

            </div>

            <div className="cr-footer-col">

              <h3>Studio</h3>

              <ul>

                <li><Link href="/preview">Sample editor</Link></li>

                <li><a href="#studio-bento">Script controls</a></li>

                <li><a href="#kinetic-styles">Animated templates</a></li>

                <li><a href="#audio-sync">Audio comparison</a></li><li><a href="#reviews">Customer reviews</a></li><li><a href="#faq">FAQ</a></li>

              </ul>

            </div>

            <div className="cr-footer-col">

              <h3>Exports</h3>

              <ul>

                <li><span>Burned 1080p MP4</span></li>

                <li><span>SubRip (.srt)</span></li>

                <li><span>WebVTT (.vtt)</span></li>

                <li><span>Styled ASS (.ass)</span></li>

              </ul>

            </div>

            <div className="cr-footer-col">

              <h3>Account</h3>

              <ul>

                <li><Link href="/login">Log in</Link></li>

                <li><Link href="/signup">Create account</Link></li>

                <li><Link href="/dashboard">Projects</Link></li>

              </ul>

            </div>

          </div>



          <div className="cr-footer-bottom">

            <span>Hindi · English · Hinglish</span>

            <span>Captionroom Subtitle Studio</span>

          </div>

        </div>

      </footer>

    </div>

  );

}




























