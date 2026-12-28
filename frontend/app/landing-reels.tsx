'use client';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import s from './landing-reels.module.css';

type TemplateAnim =
  | 'jade-spotlight'
  | 'editorial-word-rise'
  | 'velocity-cut'
  | 'liquid-glass'
  | 'obsidian-gold'
  | 'clean-box-sweep'
  | 'electric-orbit'
  | 'emerald-bubbles'
  | 'editorial-hero'
  | 'rose-reverb'
  | 'signal-stack'
  | 'chrome-editorial'
  | 'mentor-gold'
  | 'midnight-rail';

type ShowcaseTemplate = {
  id: TemplateAnim;
  name: string;
  tag: string;
  poster: string;
  objectPosition: string;
  words: readonly string[];
  emphasisIndex?: number;
};

// Every template name matches a real built-in preset in shared/editor.ts or shared/advanced-presets.ts.
const templates: readonly ShowcaseTemplate[] = [
  {
    id: 'jade-spotlight',
    name: 'Jade spotlight',
    tag: 'Word pill',
    poster: '/videos/template-portrait.webp',
    objectPosition: '50% 20%',
    words: ['apna', 'ghar', 'lena', 'hai'],
    emphasisIndex: 1,
  },
  {
    id: 'editorial-word-rise',
    name: 'Editorial Word Rise',
    tag: 'Serif blur-rise',
    poster: '/use-cases/podcasts.webp',
    objectPosition: '50% 30%',
    words: ['every', 'voice', 'has', 'depth'],
  },
  {
    id: 'velocity-cut',
    name: 'Velocity Cut',
    tag: 'Kinetic punch',
    poster: '/videos/finance-0.webp',
    objectPosition: '50% 18%',
    words: ['make', 'every', 'cut', 'hit'],
    emphasisIndex: 3,
  },
  {
    id: 'liquid-glass',
    name: 'Liquid Glass',
    tag: 'Frosted sheen',
    poster: '/use-cases/captioner-template-studio.webp',
    objectPosition: '50% 26%',
    words: ['quiet', 'clarity', 'wins'],
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidian Gold',
    tag: 'Mixed serif',
    poster: '/munnar-creator.jpg',
    objectPosition: '50% 18%',
    words: ['stay', 'calm', 'build', 'loud'],
    emphasisIndex: 3,
  },
  {
    id: 'clean-box-sweep',
    name: 'Clean Box Sweep',
    tag: 'Box sweep',
    poster: '/videos/finance-3.webp',
    objectPosition: '50% 20%',
    words: ['save', 'first', 'spend', 'smart'],
    emphasisIndex: 3,
  },
  {
    id: 'electric-orbit',
    name: 'Electric Orbit',
    tag: 'Neon glow',
    poster: '/use-cases/coaching.webp',
    objectPosition: '36% 20%',
    words: ['think', 'ten', 'steps', 'ahead'],
    emphasisIndex: 1,
  },
  {
    id: 'emerald-bubbles',
    name: 'Emerald bubbles',
    tag: 'Pop bubbles',
    poster: '/use-cases/finance.webp',
    objectPosition: '46% 24%',
    words: ['keep', 'it', 'real', 'always'],
    emphasisIndex: 2,
  },
  {
    id: 'editorial-hero',
    name: 'Editorial Hero',
    tag: 'Hero accent',
    poster: '/videos/finance-5.webp',
    objectPosition: '50% 20%',
    words: ['space', 'built', 'to', 'last'],
    emphasisIndex: 3,
  },
  {
    id: 'rose-reverb',
    name: 'Rose Reverb',
    tag: 'Glow pop',
    poster: '/use-cases/small-business.webp',
    objectPosition: '50% 24%',
    words: ['craft', 'worth', 'sharing'],
    emphasisIndex: 2,
  },
  {
    id: 'signal-stack',
    name: 'Signal Stack',
    tag: 'Masked slice',
    poster: '/videos/finance-4.webp',
    objectPosition: '50% 24%',
    words: ['ship', 'fast', 'learn', 'faster'],
    emphasisIndex: 3,
  },
  {
    id: 'chrome-editorial',
    name: 'Chrome Editorial',
    tag: 'Float stack',
    poster: '/videos/finance-2.webp',
    objectPosition: '50% 18%',
    words: ['sign', 'once', 'grow', 'steady'],
    emphasisIndex: 3,
  },
  {
    id: 'mentor-gold',
    name: 'Mentor gold',
    tag: 'Bold drop',
    poster: '/use-cases/real-estate.webp',
    objectPosition: '50% 20%',
    words: ['lead', 'with', 'clear', 'focus'],
    emphasisIndex: 3,
  },
  {
    id: 'midnight-rail',
    name: 'Midnight Rail',
    tag: 'Mono rail',
    poster: '/videos/finance-6.webp',
    objectPosition: '50% 20%',
    words: ['line', 'by', 'line', 'timing'],
    emphasisIndex: 3,
  },
];

const TOTAL = templates.length;
const AUTOPLAY_MS = 2000;
const VISIBLE_RADIUS = 3;

function signedDelta(index: number, active: number, total: number): number {
  let diff = (index - active) % total;
  if (diff > total / 2) diff -= total;
  if (diff < -total / 2) diff += total;
  return diff;
}

export function LandingReels() {
  const section = useRef<HTMLElement>(null);
  const swipeStart = useRef<number | null>(null);
  const didSwipe = useRef(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const root = section.current;
    if (!root) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReduced(motion.matches);
    syncMotion();
    motion.addEventListener('change', syncMotion);

    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.25 },
    );
    observer.observe(root);

    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      root.style.setProperty('--spread', '0.78');
      const state = { spread: 0.78 };
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: root,
          start: () => 'top top+=' + (window.innerHeight < 740 ? 78 : 90),
          end: '+=60%',
          pin: true,
          scrub: 0.7,
          invalidateOnRefresh: true,
        },
        onUpdate: () => {
          root.style.setProperty('--spread', state.spread.toFixed(4));
        },
      });
      tl.to(state, { spread: 1, duration: 1, ease: 'power2.out' }, 0);
      ScrollTrigger.refresh();
    });

    media.add('(max-width: 767px), (prefers-reduced-motion: reduce)', () => {
      root.style.setProperty('--spread', '1');
    });

    return () => {
      media.revert();
      observer.disconnect();
      motion.removeEventListener('change', syncMotion);
    };
  }, []);

  useEffect(() => {
    if (!visible || reduced) return;
    const timer = window.setInterval(() => {
      setActiveIndex(prev => (prev + 1) % TOTAL);
      setCycle(prev => prev + 1);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [visible, reduced, cycle]);

  function selectIndex(index: number) {
    const normalized = ((index % TOTAL) + TOTAL) % TOTAL;
    setActiveIndex(normalized);
    setCycle(prev => prev + 1);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    swipeStart.current = event.clientX;
    didSwipe.current = false;
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (swipeStart.current === null) return;
    const dx = event.clientX - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(dx) > 44) {
      didSwipe.current = true;
      selectIndex(activeIndex + (dx < 0 ? 1 : -1));
    }
  }

  function handleCardKey(event: KeyboardEvent<HTMLElement>, index: number) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectIndex(index);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      selectIndex(activeIndex + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      selectIndex(activeIndex - 1);
    }
  }

  const activeTemplate = templates[activeIndex];
  const progressKey = reduced ? 'reduced' : `tick-${cycle}`;

  return (
    <section
      className={s.section}
      id="templates"
      ref={section}
      aria-labelledby="reel-heading"
      data-reduced={reduced}
      style={{ '--spread': 1 } as CSSProperties}
    >
      <div className={s.glow} aria-hidden="true" />
      <div className={s.shell}>
        <header className={s.heading}>
          <h2 id="reel-heading">Find your caption style.</h2>
          <p>{TOTAL} built-in subtitle templates — rotating live every 2 seconds.</p>
        </header>

        <div
          className={s.track}
          role="region"
          aria-roledescription="carousel"
          aria-label="Subtitle template showcase"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => { swipeStart.current = null; }}
        >
          {templates.map((tpl, index) => {
            const offset = signedDelta(index, activeIndex, TOTAL);
            const parked = !reduced && Math.abs(offset) > VISIBLE_RADIUS;
            const isActive = offset === 0;
            const captionKey = isActive ? `${tpl.id}-${cycle}` : `${tpl.id}-idle`;
            return (
              <article
                key={tpl.id}
                className={s.card}
                data-offset={offset}
                data-active={isActive}
                data-tpl={tpl.id}
                hidden={parked}
                role="button"
                tabIndex={Math.abs(offset) <= 2 || reduced ? 0 : -1}
                aria-label={`${tpl.name} template — ${tpl.tag}`}
                aria-current={isActive ? 'true' : undefined}
                onClick={event => { if (event.detail === 0 || !didSwipe.current) selectIndex(index); }}
                onKeyDown={event => handleCardKey(event, index)}
              >
                <div className={s.frame}>
                  <img
                    className={s.media}
                    src={tpl.poster}
                    alt=""
                    loading="eager"
                    fetchPriority={index === 0 ? 'auto' : 'low'}
                    decoding="async"
                    draggable={false}
                    style={{ objectPosition: tpl.objectPosition }}
                  />
                  <div className={s.scrim} aria-hidden="true" />
                  <div className={s.captionStage} aria-hidden="true">
                    <div key={captionKey} className={s.caption} data-anim={tpl.id} data-live={isActive}>
                      {tpl.words.map((word, wordIdx) => (
                        <span
                          key={`${tpl.id}-${wordIdx}`}
                          className={s.word}
                          data-emphasis={tpl.emphasisIndex === wordIdx}
                          style={{
                            '--w-index': wordIdx,
                            '--w-count': tpl.words.length,
                          } as CSSProperties}
                        >
                          {word}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div className={s.meta}>
                  <h3>{tpl.name}</h3>
                  <span>{tpl.tag}</span>
                </div>
              </article>
            );
          })}
        </div>

        <div className={s.controls}>
          <div className={s.progressMeta} aria-live="polite">
            <span className={s.counter}>
              {String(activeIndex + 1).padStart(2, '0')} / {String(TOTAL).padStart(2, '0')}
            </span>
            <span className={s.activeBadge}>{activeTemplate.name}</span>
          </div>
          {!reduced && (
            <div className={s.progressRail} aria-hidden="true">
              <span
                key={progressKey}
                className={s.progressFill}
                data-running={visible}
              />
            </div>
          )}
          <div className={s.dots} role="tablist" aria-label="Choose a subtitle template">
            {templates.map((tpl, index) => (
              <button
                key={tpl.id}
                type="button"
                role="tab"
                aria-label={`Show ${tpl.name}`}
                aria-selected={index === activeIndex}
                data-active={index === activeIndex}
                onClick={() => selectIndex(index)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
