'use client';

import Link from 'next/link';
import { ArrowRight, AudioLines, Download, FileVideo, Languages, PlayCircle, Plus, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { LANDING_FAQ } from './landing-below-data';
import s from './landing-closing.module.css';

const faqs = [
  ...LANDING_FAQ,
  {
    id: 'video-privacy',
    question: 'Does my video get uploaded?',
    answer: 'Local editing in the browser keeps the footage on your device. Browser-first transcription sends an extracted audio track for processing. Projects that use cloud storage upload their source video.',
  },
  {
    id: 'caption-languages',
    question: 'Which languages can I caption in?',
    answer: 'Captionroom supports Hindi and English transcription. For Hindi, choose Devanagari or Roman Hinglish captions.',
  },
];

const faqIcons: Record<string, typeof AudioLines> = {
  'no-account': PlayCircle,
  'video-files': FileVideo,
  'no-transcript': AudioLines,
  'what-export': Download,
  'video-privacy': ShieldCheck,
  'caption-languages': Languages,
};

const waveBars = [0.32, 0.54, 0.82, 0.44, 0.96, 0.68, 0.42, 0.88, 0.58, 1, 0.72, 0.46, 0.84, 0.62, 0.36, 0.76, 0.52, 0.9, 0.48, 0.38];

export function LandingFaq() {
  const [openId, setOpenId] = useState<string | null>(faqs[0].id);
  useEffect(() => {
    const selectFromHash = () => {
      const match = faqs.find(item => window.location.hash === '#faq-' + item.id);
      if (match) setOpenId(match.id);
    };
    selectFromHash();
    window.addEventListener('hashchange', selectFromHash);
    return () => window.removeEventListener('hashchange', selectFromHash);
  }, []);
  return <section id="faq" className={s.faq} aria-labelledby="faq-heading">
    <div className={s.faqInner}>
      <div className={s.faqLeft}>
        <div className={s.faqWave} aria-hidden="true">
          {waveBars.map((scale, index) => (
            <span key={index} style={{ '--bar-scale': scale, '--bar-delay': `${index * 90}ms` } as React.CSSProperties} />
          ))}
        </div>
        <h2 id="faq-heading">Common <span>questions</span></h2>
        <div className={s.sampleCard}>
          <span className={s.sampleIcon} aria-hidden="true"><AudioLines size={18} /></span>
          <div className={s.sampleBody}>
            <h3>Try sample editor</h3>
            <p>Test captions, templates, and exports in your browser with no account required.</p>
          </div>
          <Link className={s.sampleLink} href="/preview">
            Try sample editor <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className={s.questions}>
        {faqs.map(item => {
          const open = openId === item.id;
          const Icon = faqIcons[item.id] ?? AudioLines;
          return <div className={s.question} id={'faq-' + item.id} key={item.id} data-open={open}>
            <h3>
              <button type="button" id={'faq-trigger-' + item.id} aria-expanded={open}
                aria-controls={'faq-panel-' + item.id} onClick={() => setOpenId(open ? null : item.id)}>
                <span className={s.questionIcon} aria-hidden="true"><Icon size={18} /></span>
                <span className={s.questionLabel}>{item.question}</span>
                <span className={s.plusIcon} aria-hidden="true"><Plus size={19} /></span>
              </button>
            </h3>
            <div className={s.answer} id={'faq-panel-' + item.id} role="region"
              aria-labelledby={'faq-trigger-' + item.id} inert={!open} aria-hidden={!open}>
              <div><p>{item.answer}</p></div>
            </div>
          </div>;
        })}
      </div>
    </div>
  </section>;
}

const words = ['Your', 'next', 'reel', 'starts', 'here.'];

export function LandingFinalCta() {
  const region = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLAnchorElement>(null);
  const buttonZone = useRef<HTMLDivElement>(null);
  const phrase = useRef<HTMLHeadingElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    const surface = canvas.current;
    const container = region.current;
    const context = surface?.getContext('2d');
    if (!surface || !container || !context) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let width = 0;
    let height = 0;

    function draw() {
      frame = 0;
      if (!context) return;
      context.clearRect(0, 0, width, height);
      const target = reduced.matches ? null : pointer.current;
      const gradient = context.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, 'rgba(76,125,255,.06)');
      gradient.addColorStop(.5, 'rgba(143,180,255,.68)');
      gradient.addColorStop(1, 'rgba(76,125,255,.07)');
      context.strokeStyle = gradient;
      context.lineWidth = 1;
      for (let bar = 0; bar < Math.floor(width / 5); bar++) {
        const x = bar * 5 + 2;
        const unit = x / Math.max(width, 1);
        const pulse = Math.sin(unit * 22) ** 2 * (.34 + Math.sin(bar * 1.23) ** 2 * .66);
        const near = target ? Math.exp(-(((x - target.x) / 102) ** 2)) : 0;
        const center = height * .65 + Math.sin(unit * 13) * 12 + (target ? (target.y - height / 2) * near * .13 : 0);
        const amplitude = 4 + pulse * height * .18 + near * height * .13;
        context.beginPath();
        context.moveTo(x, center - amplitude);
        context.lineTo(x, center + amplitude);
        context.stroke();
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function resize() {
      if (!surface || !context || !container) return;
      width = container.clientWidth;
      height = container.clientHeight;
      const ratio = Math.min(devicePixelRatio, 2);
      surface.width = Math.round(width * ratio);
      surface.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      schedule();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    redraw.current = schedule;
    const resetPreference = () => {
      pointer.current = null;
      button.current?.style.removeProperty('translate');
      phrase.current?.querySelectorAll<HTMLElement>('span').forEach(word => word.style.removeProperty('translate'));
      schedule();
    };
    reduced.addEventListener('change', resetPreference);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      reduced.removeEventListener('change', resetPreference);
      redraw.current = () => {};
    };
  }, []);

  function move(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointer.current = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    redraw.current();
    phrase.current?.querySelectorAll<HTMLElement>('span').forEach(word => {
      const box = word.getBoundingClientRect();
      const distance = Math.abs(event.clientX - box.left - box.width / 2);
      word.style.translate = '0 ' + (-4 * Math.max(0, 1 - distance / 120)) + 'px';
    });
    const zone = buttonZone.current?.getBoundingClientRect();
    if (!zone || !button.current) return;
    const x = event.clientX - zone.left - zone.width / 2;
    const y = event.clientY - zone.top - zone.height / 2;
    const distance = Math.hypot(x, y);
    const strength = distance < 105 ? Math.min(.09, 6 / Math.max(distance, 1)) : 0;
    button.current.style.translate = (x * strength) + 'px ' + (y * strength) + 'px';
  }

  function reset() {
    pointer.current = null;
    button.current?.style.removeProperty('translate');
    phrase.current?.querySelectorAll<HTMLElement>('span').forEach(word => word.style.removeProperty('translate'));
    redraw.current();
  }

  return <section className={s.cta} id="get-started" aria-labelledby="closing-heading" ref={region}
    onPointerMove={move} onPointerLeave={reset}>
    <canvas ref={canvas} aria-hidden="true"/>
    <h2 id="closing-heading" ref={phrase}>{words.map((word, i) => <span key={word}>{word}{i < words.length - 1 ? ' ' : ''}</span>)}</h2>
    <p>Try live templates, word timing, and exports in the sample editor.</p>
    <div className={s.buttonZone} ref={buttonZone}>
      <Link ref={button} className={s.ctaButton} href="/preview">Try sample editor <ArrowRight size={18} aria-hidden="true"/></Link>
    </div>
  </section>;
}

export function LandingFooter({ studioHref }: { studioHref: string }) {
  const groups = [
    { title: 'Product', links: [['Studio', studioHref], ['Clipper', '/clipper'], ['Templates', '#templates'], ['Plans', '/subscription']] },
    { title: 'Resources', links: [['Sample editor', '/preview'], ['How it works', '#how-it-works'], ['Tutorials', '/tutorials'], ['FAQ', '#faq']] },
    { title: 'Company', links: [['Captionroom', '/'], ['Support', '/support']] },
    { title: 'Legal', links: [['Video and privacy FAQ', '#faq-video-privacy'], ['Account and data', '/account']] },
  ];
  return <footer className={s.footer}>
    <div className={s.footerInner}>
      <div className={s.footerCta}>
        <div className={s.footerCtaCopy}>
          <h2>Try Captionroom right in your browser.</h2>
          <p>Test templates, word timing, and exports with no account required.</p>
        </div>
        <Link className={s.footerCtaBtn} href="/preview">
          Try sample editor <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>

      <div className={s.footerMiddle}>
        <div className={s.footerBrand}>
          <Link href="/" className={s.footerBrandLink}>
            <span className={s.footerBrandIcon} aria-hidden="true"><AudioLines size={19} /></span>
            <span>Captionroom</span>
          </Link>
          <p>Generate, refine, and export crisp subtitles for Hindi, Hinglish, and English reels.</p>
        </div>
        <nav className={s.footerLinks} aria-label="Footer navigation">
          {groups.map(group => <div key={group.title}>
            <h2>{group.title}</h2>
            <ul>{group.links.map(([label, href]) => <li key={label}>{href.startsWith('#')
              ? <a href={href}>{label}</a>
              : <Link href={href}>{label}</Link>}</li>)}</ul>
          </div>)}
        </nav>
      </div>

      <div className={s.wordmarkWrap} aria-hidden="true">
        <div className={s.wordmark}>captionroom</div>
      </div>
    </div>
  </footer>;
}
