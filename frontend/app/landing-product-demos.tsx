'use client';

import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, AudioLines, Captions, FileText, Film, Focus, Pause, Play, ScanLine, Scissors, Smile, Sparkles, Type } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { subtitleFile } from '../../shared/subtitles';
import { demoMedia, landingDemoEditor } from './preview/demo';
import s from './landing-product-demos.module.css';

const formats = ['MP4', 'SRT', 'VTT', 'ASS'] as const;
const looks = ['Editorial', 'Spotlight', 'Bold'] as const;
const emojiChoices = ['💡', '✨', '🎬'] as const;
const clipperPreview = '/videos/clipper-preview.mp4';
const subscribeToHydration = () => () => {};
const moments = [
  { name: 'The dream home', start: 0, end: 7.24, poster: '/videos/clipper-cut-1.webp' },
  { name: 'Planning a home loan', start: 7.24, end: 14.48, poster: '/videos/clipper-cut-2.webp' },
  { name: 'Introducing the offer', start: 15.6, end: 19.62, poster: '/videos/clipper-cut-3.webp' },
];

function useVisibleMotion(ref: RefObject<HTMLElement | null>) {
  const [running, setRunning] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const update = () => setRunning(visible && !preference.matches && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
    observer.observe(node);
    preference.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [ref]);
  return running;
}

function DemoCard({ className, title, icon: Icon, children }: { className?: string; title: string; icon: typeof Captions; children: ReactNode }) {
  const moveGlow = (event: PointerEvent<HTMLElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--glow-x', (event.clientX - bounds.left) + 'px');
    event.currentTarget.style.setProperty('--glow-y', (event.clientY - bounds.top) + 'px');
  };
  return <article className={[s.card, className].filter(Boolean).join(' ')} onPointerMove={moveGlow}>
    <h3><span className={s.cardIcon}><Icon size={20} aria-hidden="true"/></span>{title}</h3>{children}
  </article>;
}

const timingCue = landingDemoEditor.captions[0];
const timingWords = timingCue.words ?? [];
const timingIndex = Math.min(2, timingWords.length - 1);
const timingWord = timingWords[timingIndex];
const timingMin = timingWords[timingIndex - 1]?.end ?? timingCue.start;
const timingMax = timingWords[timingIndex + 1]?.start ?? timingCue.end;

function TimingDemo() {
  const [start, setStart] = useState(timingWord.start);
  const [end, setEnd] = useState(timingWord.end);
  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [autoPaused, setAutoPaused] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const timingView = useRef<HTMLDivElement>(null);
  const running = useVisibleMotion(timingView);
  const clipEnd = Math.max(timingCue.end, .1);
  useEffect(() => {
    if (!running || autoPaused || playing) return;
    let frame=0;
    let lastPaint=0;
    const started=performance.now();
    const tick=(now:number)=>{
      if(now-lastPaint>=40){
        lastPaint=now;
        setCursor(((now-started)/1300)%(clipEnd+.35));
      }
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[autoPaused,clipEnd,playing,running]);
  useEffect(() => {
    if (!playing) return;
    const player = audio.current;
    const track = () => {
      if (!player) return;
      setCursor(player.currentTime);
      if (player.currentTime >= clipEnd) player.pause();
    };
    const update = window.setInterval(track, 32);
    const stop = () => player?.pause();
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) stop(); });
    if (player?.parentElement) observer.observe(player.parentElement);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.clearInterval(update);
      observer.disconnect();
      document.removeEventListener('visibilitychange', stop);
    };
  }, [clipEnd, playing]);
  const percent = (time: number) => (time / clipEnd * 100) + '%';
  return <DemoCard className={s.timing} title="Time each word precisely" icon={AudioLines}>
    <p>Drag either handle to retime “{timingWord.text}”. Play the line to check the new timing.</p>
    <div className={s.waveControls} ref={timingView}>
      <div className={s.waveRuler} aria-hidden="true">{[0,.25,.5,.75,1].map(point=><span key={point}>{(point*clipEnd).toFixed(2)}s</span>)}</div>
      <div className={s.wordWave}>
        <div className={s.waveCrop} aria-hidden="true">
          <img src="/videos/finance-timing-wave.svg" alt=""/>
        </div>
        <span className={s.selection} style={{ left: percent(start), width: percent(end - start) }}/>
        {cursor !== null && <span className={s.playhead} style={{ left: percent(Math.min(clipEnd,cursor)) }}/>}
        <label className={s.handle}>
          <input type="range" aria-label="Word start" min={0} max={clipEnd} step=".01" value={start}
            onChange={event => setStart(Math.min(end - .04, Math.max(timingMin, event.currentTarget.valueAsNumber)))}/>
        </label>
        <label className={s.handle}>
          <input type="range" aria-label="Word end" min={0} max={clipEnd} step=".01" value={end}
            onChange={event => setEnd(Math.max(start + .04, Math.min(timingMax, event.currentTarget.valueAsNumber)))}/>
        </label>
      </div>
      <div className={s.wordRow}>{timingWords.map((word, index) => <span key={index}
        data-current={cursor !== null && cursor >= (index === timingIndex ? start : word.start) && cursor < (index === timingIndex ? end : word.end)}>{word.text}</span>)}</div>
      <div className={s.demoActions}>
        <button type="button" aria-label={autoPaused?'Resume timing animation':'Pause timing animation'} onClick={()=>setAutoPaused(value=>!value)}>
          {autoPaused?<Play size={15} aria-hidden="true"/>:<Pause size={15} aria-hidden="true"/>}
        </button>
        <button type="button" onClick={() => {
          const player = audio.current;
          if (!player) return;
          if (!player.paused) player.pause();
          else {
            player.currentTime = 0;
            void player.play().catch(() => {});
          }
        }}>{playing ? 'Pause line' : 'Play line'}</button>
        <output>{start.toFixed(2)}s – {end.toFixed(2)}s</output>
      </div>
    </div>
    <audio ref={audio} src="/videos/finance-enhanced.m4a" preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}/>
  </DemoCard>;
}

function StyleDemo() {
  const stage = useRef<HTMLDivElement>(null);
  const running = useVisibleMotion(stage);
  const [look, setLook] = useState(0);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (!running || manual) return;
    const timer = window.setInterval(() => setLook(index => (index + 1) % looks.length), 2000);
    return () => window.clearInterval(timer);
  }, [manual, running]);
  return <DemoCard className={s.styles} title="Try a caption template" icon={Type}>
    <div className={s.styleSample} data-look={look} ref={stage}>
      <img src="/use-cases/captioner-template-studio.webp" width={900} height={600} loading="lazy" alt="Creator recording in a blue-lit studio"/>
      <ScanLine className={s.templateFocus} size={21} aria-hidden="true"/>
      <p key={look} data-running={running}>Make every <strong>word</strong> count.</p>
    </div>
    <div className={s.demoActions}>{looks.map((name, index) => <button key={name} type="button" aria-pressed={look === index}
      onClick={() => { setManual(true); setLook(index); }}>{name}</button>)}</div>
  </DemoCard>;
}

function EmphasisDemo() {
  const [enabled, setEnabled] = useState(true);
  const sample=useRef<HTMLParagraphElement>(null);
  const running=useVisibleMotion(sample);
  return <DemoCard className={s.emphasis} title="Auto emphasis" icon={Focus}>
    <p ref={sample} className={s.emphasisSample} data-enabled={enabled} data-running={running}>Give the <strong>hook</strong> more weight.</p>
    <button type="button" aria-pressed={enabled} onClick={() => setEnabled(value => !value)}>Auto emphasis</button>
  </DemoCard>;
}

function EmojiDemo() {
  const [selection, setSelection] = useState<(typeof emojiChoices)[number] | null>();
  const sample=useRef<HTMLDivElement>(null);
  const running=useVisibleMotion(sample);
  const shown=selection===undefined?(running?emojiChoices[0]:null):selection;
  return <DemoCard className={s.emoji} title="Add an emoji" icon={Smile}>
    <div ref={sample} className={s.emojiSample} data-running={running}>Here’s an <strong>idea{shown && <span key={shown}>{shown}</span>}</strong>.</div>
    <div className={s.demoActions}>{emojiChoices.map(emoji => <button key={emoji} type="button" aria-pressed={emoji === shown}
      onClick={() => setSelection(shown === emoji ? null : emoji)}>{emoji}</button>)}</div>
  </DemoCard>;
}

const traces=[
  { path:'M0 22h50l35 30h135', junction:[50,22] },
  { path:'M0 67h86l28 18h106', junction:[86,67] },
  { path:'M0 116h92l26-13h102', junction:[92,116] },
  { path:'M0 164h57l34-33h129', junction:[57,164] },
];

function CircuitTraces({running,side}:{running:boolean;side:'left'|'right'}){
  return <svg className={s.traces} data-side={side} viewBox="0 0 220 186" preserveAspectRatio="none">
    {traces.map(({path,junction:[x,y]},index)=>{
      const delay=(index*.32+(side==='right'?.16:0))+'s';
      return <g key={path}>
        <path d={path}/>
        <circle className={s.junction} cx={x} cy={y} r="2.8"/>
        {running && <g opacity="0">
          <circle className={s.signalHalo} r="8"/>
          <circle className={s.signalDot} r="3.6"/>
          <animateMotion path={path} dur="2s" begin={delay} repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.13;.88;1" dur="2s" begin={delay} repeatCount="indefinite"/>
        </g>}
      </g>;
    })}
  </svg>;
}

function ExportCircuit({running}:{running:boolean}) {
  return <div className={s.circuit} aria-hidden="true">
    <CircuitTraces running={running} side="left"/>
    <div className={s.chip}><strong>4K</strong></div>
    <CircuitTraces running={running} side="right"/>
  </div>;
}

function ExportDemo() {
  const stack = useRef<HTMLDivElement>(null);
  const running = useVisibleMotion(stack);
  function download(format: 'SRT' | 'VTT' | 'ASS') {
    const extension = format.toLowerCase() as 'srt' | 'vtt' | 'ass';
    const file = subtitleFile(extension, landingDemoEditor, demoMedia.width, demoMedia.height);
    const url = URL.createObjectURL(new Blob([file], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'captionroom-sample.' + extension;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <DemoCard className={s.export} title="Export up to 4K" icon={Film}>
    <p>4K MP4 on Creator and Studio plans, subject to source and device limits.</p>
    <div className={s.exportPreview} ref={stack} data-running={running}>
      <ExportCircuit running={running}/>
      <div className={s.fileStack} data-running={running}>
      {formats.map(format => format === 'MP4'
        ? <Link key={format} href="/preview" aria-label="Open the editor to export MP4"><Film size={18} aria-hidden="true"/>{format}</Link>
        : <button key={format} type="button" aria-label={'Download sample ' + format} onClick={() => download(format)}><FileText size={18} aria-hidden="true"/>{format}</button>)}
    </div>
    </div>
  </DemoCard>;
}

export function CaptionerBento() {
  return <section className={s.section} id="captioner-demos" aria-labelledby="captioner-demos-title">
    <header className={s.heading}>
      <span><Sparkles size={16} aria-hidden="true"/> Captioner</span>
      <h2 id="captioner-demos-title">Fine-tune every word.</h2>
      <Link href="/preview">Try the sample editor <ArrowRight size={16} aria-hidden="true"/></Link>
    </header>
    <div className={s.bento}><TimingDemo/><StyleDemo/><EmphasisDemo/><EmojiDemo/><ExportDemo/></div>
  </section>;
}

function clock(time: number) {
  return '0:' + String(Math.floor(time)).padStart(2, '0');
}

function layoutOffset(element: HTMLElement, root: HTMLElement, axis: 'x'|'y') {
  let position=0;
  for(let node: HTMLElement|null=element;node && node!==root;node=node.offsetParent as HTMLElement|null) {
    position+=axis==='x'?node.offsetLeft:node.offsetTop;
  }
  return position;
}

export function ClipperStory() {
  const interactive = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const section = useRef<HTMLElement>(null);
  const story = useRef<HTMLDivElement>(null);
  const media = useRef<HTMLVideoElement>(null);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const [opened, setOpened] = useState<number[]>([]);
  const [warmPreview, setWarmPreview] = useState(false);
  const [previewSource, setPreviewSource] = useState<string>();
  const [active, setActive] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const inMotion=useVisibleMotion(story);
  const duration = demoMedia.duration;
  const width = (seconds: number) => (seconds / duration * 100) + '%';

  useLayoutEffect(() => {
    const panel = story.current;
    if (!panel || !section.current) return;
    gsap.registerPlugin(ScrollTrigger);
    const motion = gsap.matchMedia();
    motion.add('(min-width: 768px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)', () => {
      const markers = gsap.utils.toArray<HTMLElement>('[data-moment]', panel);
      const clips = gsap.utils.toArray<HTMLElement>('[data-clip]', panel);
      const playhead = panel.querySelector('[data-clipper-playhead]');
      const tl = gsap.timeline({ scrollTrigger: {
        trigger: section.current, start: 'top top+=96', end: '+=185%', pin: true, scrub: .55, invalidateOnRefresh: true, refreshPriority: -1,
      }, onUpdate:()=>{
        const video=media.current;
        const card=video?.closest('[data-clip]');
        if(video && !video.paused && card && Number(gsap.getProperty(card,'opacity'))<.15) video.pause();
      } });
      gsap.set(clips,{transformOrigin:'50% 0%',force3D:true});
      tl.fromTo(playhead,{left:'0%'},{left:width(20),duration:.73,ease:'none'},0);
      tl.to(playhead,{left:'100%',duration:.27,ease:'none'},.73);
      markers.forEach((marker, index) => {
        const clip = clips[index];
        const moment = moments[index];
        const frame=clip.firstElementChild as HTMLElement;
        const reveal = moment.end / 20 * .73;
        const labels=clip.querySelectorAll('[data-clip-detail]');
        tl.fromTo(marker, { '--moment-charge':0 }, { '--moment-charge':1, duration:.095, ease:'power2.out' }, moment.start / 20 * .73);
        tl.fromTo(clip, {
          x: () => layoutOffset(marker,panel,'x') + marker.offsetWidth/2 - layoutOffset(clip,panel,'x') - clip.offsetWidth/2,
          y: () => layoutOffset(marker,panel,'y')+(marker.offsetHeight-Math.min(17,marker.offsetHeight))/2-layoutOffset(clip,panel,'y'),
          scaleX:()=>Math.max(.12,marker.offsetWidth/clip.offsetWidth),
          scaleY:()=>Math.min(17,marker.offsetHeight)/frame.offsetHeight,
          autoAlpha:0,
        }, { x:0,y:0,scaleX:1,scaleY:1,autoAlpha:1,duration:.25,ease:'power2.inOut' },reveal);
        tl.fromTo(labels,{autoAlpha:0,y:7},{autoAlpha:1,y:0,duration:.13,ease:'power2.out'},reveal+.11);
        tl.fromTo(frame,{'--clip-sheen':'-115%'},{'--clip-sheen':'115%',duration:.18,ease:'power1.inOut'},reveal+.11);
      });
    }, panel);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setWarmPreview(true);
      else media.current?.pause();
    }, { threshold: .25 });
    observer.observe(panel);
    return () => { motion.revert(); observer.disconnect(); };
  }, [duration]);

  useEffect(() => {
    if (!warmPreview) return;
    const controller = new AbortController();
    let url: string | undefined;
    void fetch(clipperPreview, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Preview unavailable');
      const file = await response.blob();
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(file);
      setPreviewSource(url);
    }).catch(() => {
      if (!controller.signal.aborted) setPreviewSource(clipperPreview);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [warmPreview]);

  return <section className={s.clipperPin} aria-labelledby="clipper-story-title" id="workflow" ref={section}>
    <div className={s.clipperInner}>
    <header className={s.heading}>
      <span><Scissors size={16} aria-hidden="true"/> Clipper</span>
      <h2 id="clipper-story-title">One video. Three cuts.</h2>
      <Link href="/clipper">Open Clipper <ArrowRight size={16} aria-hidden="true"/></Link>
    </header>
    <div className={s.story} ref={story} data-running={inMotion}>
      <div className={s.source}>
        <div className={s.sourceMeta}><span><AudioLines size={17} aria-hidden="true"/> Source timeline</span><time>{clock(duration)}</time></div>
        <div className={s.ticks} aria-hidden="true">{[0, 10, 20, 30, 40].map(second => <time key={second} style={{ left: width(second) }}>{clock(second)}</time>)}</div>
        <div className={s.sourceWave}>
          <img src="/videos/finance-clipper-wave.svg" alt="Audio waveform for the source video"/>
          {moments.map((moment,index) => <span key={moment.start} data-moment data-tone={index} style={{ left: width(moment.start), width: width(moment.end - moment.start) }}>
            <span aria-hidden="true">{String(index+1).padStart(2,'0')}</span>
          </span>)}
          <span className={s.playhead} data-clipper-playhead aria-hidden="true"/>
        </div>
      </div>
      <div className={s.clipRow}>
        {moments.map((moment, index) => <article className={s.clip} key={moment.start} data-clip data-tone={index} data-playing={active===index && playing}>
          <div className={s.clipFrame}>
            <img src={moment.poster} alt="" loading="eager" fetchPriority="low"/>
            {previewSource && opened.includes(index) && <video ref={video => {
                videos.current[index] = video;
                if (active === index && video) media.current = video;
              }} src={previewSource + '#t=' + moment.start + ',' + moment.end} muted autoPlay={active === index}
                playsInline data-ready={active === index && videoReady}
                onTimeUpdate={event => { if (event.currentTarget.currentTime >= moment.end) event.currentTarget.pause(); }}
                onPlaying={event => { if (media.current === event.currentTarget) setVideoReady(true); }}
                onWaiting={event => { if (media.current === event.currentTarget) setVideoReady(false); }}
                onPlay={event => { if (media.current === event.currentTarget) setPlaying(true); }}
                onPause={event => { if (media.current === event.currentTarget) setPlaying(false); }}/>}
            <span data-clip-detail className={s.clipIndex}>{String(index+1).padStart(2,'0')}</span>
            <button type="button" data-clip-detail disabled={!interactive} aria-label={(active === index && playing ? 'Pause ' : 'Play ') + moment.name} onClick={() => {
              if (active !== index) {
                media.current?.pause();
                const video = videos.current[index];
                media.current = video ?? null;
                setPlaying(false);
                setVideoReady(false);
                setActive(index);
                setWarmPreview(true);
                if (video) {
                  video.currentTime = moment.start;
                  void video.play().catch(() => {});
                } else {
                  setOpened(previous => [...previous, index]);
                }
              } else if (media.current) {
                const video = media.current;
                if (!video.paused) video.pause();
                else {
                  if (video.currentTime >= moment.end - .1) video.currentTime = moment.start;
                  void video.play().catch(() => {});
                }
              }
            }}>{active === index && playing ? <Pause size={16} aria-hidden="true"/> : <Play size={16} aria-hidden="true"/>}</button>
          </div>
          <div data-clip-detail className={s.clipDetail}><h3>{moment.name}</h3>
          <p>{clock(moment.start)}–{clock(moment.end)}</p></div>
        </article>)}
      </div>
    </div>
    </div>
  </section>;
}
