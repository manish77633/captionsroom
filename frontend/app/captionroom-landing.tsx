'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Captions, Clapperboard, Scissors } from 'lucide-react';
import { api } from './api';
import { ThemeSelect, ThemeToggle } from './theme';
import { PreviewWorkspace } from './preview/workspace';
import {
  ClipWorkflowSection,
  StartingPointSection,
  TemplateGallerySection,
} from './landing-sections-core';
import {
  ExportDeliverySection,
  FaqAndClosingSection,
  LandingCompactFooter,
} from './landing-sections-more';
import s from './captionroom-landing.module.css';

export function CaptionroomLanding({browserBeta}:{browserBeta:boolean}) {
  const account = useQuery({queryKey:['landing-account'],queryFn:()=>api<{role:string}>('/account'),retry:false});
  const studio = account.data ? account.data.role === 'admin' ? '/admin' : '/dashboard' : '/signup';

  return <div className={s.page}>
    <header className={s.header}>
      <div className={s.brandGroup}>
        <Link href="/" className={s.brand}><b>C</b> Captionroom</Link>
        <nav className={s.modeSwitch} aria-label="Product mode">
          <Link href="/" aria-current="page">Captioner</Link>
          <Link href="/clip"><Scissors size={12} aria-hidden="true"/>Clipper</Link>
        </nav>
      </div>
      <nav aria-label="Main navigation"><a href="#workspace">Workspace demo</a><Link href="/preview">Sample editor</Link></nav>
      <div className={s.navActions}>
        <ThemeToggle compact />
        {!account.data && <Link href="/login">Sign in</Link>}
        <Link className={s.primary} href={studio}>Open Studio</Link>
      </div>
      <div className={s.mobileTheme}><ThemeSelect /></div>
    </header>
    <main>
      <section className={s.hero} aria-labelledby="landing-title">
        <div className={s.intro}>
          <div className={s.eyebrow}>Multilingual Caption Studio</div>
          <h1 id="landing-title">Good captions <span>change the cut.</span></h1>
          <p>Generate subtitles, refine every word, and export captioned MP4s.</p>
          <div className={s.actions}>
            <Link className={s.primary} href={studio}>Start captioning <ArrowRight size={16} aria-hidden="true"/></Link>
            <Link className={s.outline} href="/preview">Try sample editor</Link>
          </div>
          <p className={s.demoNote}>Free browser demo <span aria-hidden="true">·</span> 9:16 Reels &amp; Shorts <span aria-hidden="true">·</span> No account required</p>
        </div>
        <div className={s.stage}>
          <div id="workspace" className={s.workspace} role="region" aria-label="Interactive Captionroom editor">
            <PreviewWorkspace embedded browserBeta={browserBeta}/>
          </div>
          <span className={s.stageLabel}><Captions size={15} aria-hidden="true"/> Live caption editing</span>
          <span className={s.stageLabel}><Clapperboard size={15} aria-hidden="true"/> Captioned MP4 export</span>
        </div>
      </section>

      <StartingPointSection />
      <ClipWorkflowSection />
      <TemplateGallerySection />
      <ExportDeliverySection />
      <FaqAndClosingSection />
    </main>
    <LandingCompactFooter studioHref={studio} />
  </div>;
}
