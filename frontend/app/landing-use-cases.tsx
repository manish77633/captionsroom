'use client';

import Link from 'next/link';
import gsap from 'gsap';
import { Flip } from 'gsap/Flip';
import { ArrowRight, Building2, Captions, ChartNoAxesColumn, Download, GraduationCap, Mic, Pause, Play, ScanLine, Store, Type } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { templates, type Caption } from '../../shared/editor';
import { CaptionOverlay } from './editor/caption-tools';
import './editor/caption-overlay.css';
import s from './landing-use-cases.module.css';

const cases = [
  {
    id: 'finance', label: 'Finance creators', Icon: ChartNoAxesColumn, alt: 'Finance educator speaking at a desk with papers',
    quote: ['EMI se pehle', 'monthly budget', 'check karo.'],
    benefits: ['Highlight rates and payment terms.', 'Check the spelling of financial terms.', 'Export an SRT for longer explainers.'],
  },
  {
    id: 'real-estate', label: 'Real estate', Icon: Building2, alt: 'Real estate presenter showing a sunlit apartment',
    quote: ['Is flat mein', 'natural light', 'poore din aati hai.'],
    benefits: ['Keep room names readable during walkthroughs.', 'Emphasize dimensions and amenities as you say them.', 'Export a captioned MP4 for listing clips.'],
  },
  {
    id: 'coaching', label: 'Coaching', Icon: GraduationCap, alt: 'Teacher explaining a concept beside a whiteboard',
    quote: ['Pehle question ka', 'main idea', 'samjho.'],
    benefits: ['Match keywords to the moment you explain them.', 'Break long instructions into readable lines.', 'Use Hindi in Devanagari or Roman Hinglish.'],
  },
  {
    id: 'podcasts', label: 'Podcasts', Icon: Mic, alt: 'Two podcast hosts speaking into microphones',
    quote: ['Yahi tha episode ka', 'turning point', 'for me.'],
    benefits: ['Trim a longer recording into a short highlight.', 'Clean up transcript wording before sharing.', 'Export VTT for a web player.'],
  },
  {
    id: 'small-business', label: 'Small business', Icon: Store, alt: 'Shop owner packaging sweets at the counter',
    quote: ['Aaj ki', 'fresh batch', 'ready hai.'],
    benefits: ['Make product names easy to spot.', 'Use the same caption style across product reels.', 'Keep your pitch readable with sound muted.'],
  },
] as const;

const mobileTabsQuery = '(max-width: 700px)';
const previewMs = 5300;

const useCaseTemplates = ['Speech highlight','Clean Box Sweep','Editorial Word Rise','Liquid Glass','Jade spotlight'] as const;

function TemplateSample({item,index,playing,single}:{item:(typeof cases)[number];index:number;playing:boolean;single:boolean}){
  const frame=useRef<HTMLDivElement>(null);
  const [size,setSize]=useState({width:0,height:0});
  const [time,setTime]=useState(0);
  const caption=useMemo<Caption>(()=>{
    const words=item.quote.join(' ').split(' ').map((text,i)=>({text,start:i*.19,end:(i+1)*.19}));
    return {id:item.id,start:0,end:words.length*.19+.5,text:item.quote.join(' '),words};
  },[item]);
  useEffect(()=>{
    const el=frame.current;
    if(!el)return;
    const observer=new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}));
    observer.observe(el);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(!playing)return;
    const start=performance.now();
    const timer=window.setInterval(()=>{
      const elapsed=performance.now()-start;
      if(single){
        const progress=Math.min(elapsed/previewMs,1);
        setTime(progress*(caption.end-.01));
        if(progress===1) window.clearInterval(timer);
      }else setTime((elapsed/1000)%(caption.end+.22));
    },33);
    return ()=>window.clearInterval(timer);
  },[caption.end,playing,single]);
  return <div className={s.templateOverlay} ref={frame}>
    {size.width>0 && <CaptionOverlay caption={caption} style={templates[useCaseTemplates[index]]}
      timecode={playing?Math.min(time,caption.end-.01):caption.end-.01} width={size.width} height={size.height} paused={!playing}/>}
  </div>;
}

export function LandingUseCases() {
  const root = useRef<HTMLElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const snapshot = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const animation = useRef<ReturnType<typeof Flip.from> | null>(null);
  const imageFade = useRef<gsap.core.Tween | null>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [visible, setVisible] = useState(false);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const [mobile, setMobile] = useState(false);
  const chosen = cases[active];
  const running = visible && motionEnabled && !paused && !held;
  const benefitIcons = [ScanLine, Type, Download];

  const select = useCallback((index: number) => {
    if (index === active || !root.current) return;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && !window.matchMedia(mobileTabsQuery).matches) {
      gsap.registerPlugin(Flip);
      snapshot.current = Flip.getState(root.current.querySelectorAll('[data-flip-id]'));
    }
    setActive(index);
  }, [active]);

  useEffect(() => {
    const section = root.current;
    if (!section) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const viewport = window.matchMedia(mobileTabsQuery);
    const update = () => {
      setMotionEnabled(!preference.matches && !document.hidden);
      setMobile(viewport.matches);
    };
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .25 });
    observer.observe(section);
    update();
    preference.addEventListener('change', update);
    viewport.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', update);
      viewport.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => select((active + 1) % cases.length), previewMs);
    return () => window.clearTimeout(timer);
  }, [active, running, select]);

  useLayoutEffect(() => {
    if (!snapshot.current || !root.current) return;
    animation.current?.kill();
    animation.current = Flip.from(snapshot.current, {
      targets: root.current.querySelectorAll('[data-flip-id]'),
      duration: .36,
      ease: 'power2.out',
      scale: true,
      clearProps: true,
    });
    imageFade.current?.kill();
    imageFade.current = gsap.from(root.current.querySelector('[role="tabpanel"]:not([hidden]) img'), {
      opacity: .35, duration: .36, ease: 'power2.out', clearProps: 'opacity',
    });
    snapshot.current = null;
  }, [active]);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finish = () => {
      if (!preference.matches) return;
      animation.current?.progress(1);
      imageFade.current?.progress(1);
    };
    preference.addEventListener('change', finish);
    return () => {
      preference.removeEventListener('change', finish);
      animation.current?.kill();
      imageFade.current?.kill();
    };
  }, []);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, number> = {
      ArrowLeft: (index + cases.length - 1) % cases.length,
      ArrowRight: (index + 1) % cases.length,
      Home: 0,
      End: cases.length - 1,
    };
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPaused(true);
    select(next);
    tabs.current[next]?.focus();
  }

  return <section className={s.section} id="use-cases" aria-labelledby="use-cases-title" ref={root} data-running={running} data-preview={visible && motionEnabled}
    onFocusCapture={event => setHeld(!event.target.closest('[data-rotation]') && (!mobile || event.target.matches(':focus-visible')))}
    onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false); }}>
    <h2 id="use-cases-title">Captions for what you create.</h2>
    <div className={s.tabBar}>
    <div className={s.tabs} role="tablist" aria-label="Creator use cases">
      {cases.map(({ id, label, Icon }, index) => <button key={id} type="button" role="tab"
        ref={element => { tabs.current[index] = element; }}
        id={id + '-tab'} aria-label={label} aria-controls={id + '-panel'} aria-selected={active === index} tabIndex={active === index ? 0 : -1}
        onClick={event => {
          if (!window.matchMedia(mobileTabsQuery).matches) setPaused(true);
          else if (event.detail > 0) setHeld(false);
          select(index);
        }} onKeyDown={event => navigate(event, index)}>
        {active === index && <span className={s.indicator} data-flip-id="use-case-indicator" aria-hidden="true"/>}
        <Icon size={17} aria-hidden="true"/><span className={s.tabLabel}>{label}</span>
      </button>)}
    </div>
    {motionEnabled && <button className={s.rotation} data-rotation type="button" aria-label={paused?'Resume automatic previews':'Pause automatic previews'} onClick={()=>setPaused(value=>!value)}>
      {paused?<Play size={17} aria-hidden="true"/>:<Pause size={17} aria-hidden="true"/>}
    </button>}
    </div>
    {cases.map(item => <div key={item.id} role="tabpanel" id={item.id + '-panel'} aria-labelledby={item.id + '-tab'}
      hidden={chosen.id !== item.id} className={s.panel}>
      {chosen.id === item.id && <>
        <figure className={s.visual} data-case={item.id}>
          <img src={'/use-cases/' + item.id + '.webp'} alt={item.alt} width={500} height={500} loading="lazy"/>
          <span className={s.look}><Captions size={16} aria-hidden="true"/>{useCaseTemplates[active]}</span>
          <TemplateSample item={item} index={active} playing={visible && motionEnabled && (!mobile || !paused)} single={mobile}/>
          <div className={s.captionProgress} aria-hidden="true"><i/></div>
        </figure>
        <div className={s.details}>
          <h3>{item.label}</h3>
          <ul>{item.benefits.map((benefit,index) => {
            const Icon=benefitIcons[index];
            return <li key={benefit} style={{'--entry-delay':(index*.09)+'s'} as CSSProperties}><Icon size={19} aria-hidden="true"/><span>{benefit}</span></li>;
          })}</ul>
          <Link href="/preview">Try the sample editor <ArrowRight size={16} aria-hidden="true"/></Link>
        </div>
      </>}
    </div>)}
  </section>;
}

export { LandingSteps } from './landing-how-it-works';
