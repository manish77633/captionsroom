'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ArrowUp, AudioLines, Scissors } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { api } from './api';
import { ThemeToggle } from './theme';
import { LandingWave } from './landing-wave';
import { LandingReels } from './landing-reels';
import { CaptionerBento, ClipperStory } from './landing-product-demos';
import { LandingSteps, LandingUseCases } from './landing-use-cases';
import { LandingFaq, LandingFinalCta, LandingFooter } from './landing-closing';
import s from './captionroom-landing.module.css';

const EmbeddedPreview = dynamic(() => import('./preview/workspace').then(module => module.PreviewWorkspace), {
  ssr: false,
  loading: () => <div className={s.editorLoading} role="status">Opening sample editor…</div>,
});

export function CaptionroomLanding({browserBeta}:{browserBeta:boolean}) {
  const header = useRef<HTMLElement>(null);
  const hero = useRef<HTMLElement>(null);
  const [pastHero, setPastHero] = useState(false);
  const account = useQuery({queryKey:['landing-account'],queryFn:()=>api<{role:string}>('/account'),retry:false});
  const studio = account.data ? '/studio' : '/signup';

  useEffect(() => {
    const update = () => { if (header.current) header.current.dataset.compact = String(window.scrollY > 80); };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  useEffect(() => {
    const section = hero.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => {
      setPastHero(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const preference = gsap.matchMedia();
    preference.add('(prefers-reduced-motion: no-preference) and (pointer: fine)', () => {
      const lenis = new Lenis({
        autoRaf: false,
        anchors: true,
        prevent: node => node.matches('#workspace .pane-body, #workspace .timeline-window, .editor-select-options'),
      });
      const tick = (seconds: number) => lenis.raf(seconds * 1000);
      const unsubscribe = lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(tick);
      return () => {
        gsap.ticker.remove(tick);
        unsubscribe();
        lenis.destroy();
      };
    });
    return () => preference.revert();
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const motion = gsap.matchMedia();
    motion.add('(prefers-reduced-motion: no-preference)', () => {
      const root = hero.current;
      if (!root) return;
      const select = gsap.utils.selector(root);
      gsap.timeline()
        .from(select('[data-hero-wave]'), { opacity: 0, duration: 1.2 }, 0)
        .from(select('[data-hero-word]'), { yPercent: 105, opacity: 0, duration: .44, stagger: .06 }, .2)
        .from(select('[data-hero-actions]'), { y: 12, opacity: 0, duration: .36 }, .6);
    });
    return () => motion.revert();
  }, []);

  return <div className={s.page}>
    <header ref={header} className={s.header}>
      <a href="#top" className={s.brand}><AudioLines size={21} aria-hidden="true"/>Captionroom</a>
      <nav className={s.navLinks} aria-label="Main navigation">
        <Link href="/" aria-current="page">Captioner</Link>
        <Link href="/clip"><Scissors size={12} aria-hidden="true"/>Clipper</Link>
        <Link href="#templates">Templates</Link>
        <Link href="#faq">FAQ</Link>
      </nav>
      <div className={s.navActions}>
        <ThemeToggle />
        <span className={s.signInSlot}>
          {account.data ? <Link href="/dashboard">Dashboard</Link> : <Link href="/login">Sign in</Link>}
        </span>
        <Link className={s.primary} href={studio}>Open Studio</Link>
      </div>
    </header>
    <main>
      <section ref={hero} className={s.hero} aria-labelledby="landing-title">
        <div className={s.wave} data-hero-wave><LandingWave/></div>
        <div className={s.intro}>
          <h1 id="landing-title">
            <span>{['Good', 'captions'].map(word => <span key={word}><span data-hero-word>{word}</span>{' '}</span>)}</span>
            <span>{['change', 'the', 'cut.'].map(word => <span key={word}><span data-hero-word>{word}</span>{' '}</span>)}</span>
          </h1>
          <p>Generate subtitles, refine every word, and export captioned MP4s.</p>
          <div className={s.actions} data-hero-actions>
            <Link className={s.primary} href={studio}>Start captioning <ArrowRight size={16} aria-hidden="true"/></Link>
            <Link className={s.outline} href="/preview">Try sample editor</Link>
          </div>
        </div>
        <div className={s.stage}>
          <div id="workspace" className={s.workspace} role="region" aria-label="Interactive Captionroom editor">
            <EmbeddedPreview embedded browserBeta={browserBeta}/>
          </div>
        </div>
      </section>

      <LandingReels />
      <CaptionerBento />
      <ClipperStory />
      <LandingUseCases />
      <LandingSteps />
      <LandingFaq />
      <LandingFinalCta />
    </main>
    <LandingFooter studioHref={studio} />
    {pastHero && <a href="#top" className={s.backToTop} aria-label="Back to top">
      <ArrowUp size={20} aria-hidden="true"/>
    </a>}
  </div>;
}
