'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { landingMotion } from './landing-motion';
import { financeCaption, financeCues } from './finance-caption';
import { ExportReelIcon, ScriptBadgeIcon, TimelineSyncIcon, WaveformMarkIcon } from './landing-icons';

const chapters = [
  ['Upload', 'Bring a clip into the workspace.'],
  ['Generate', 'Read timestamped Hindi captions from the sample audio.'],
  ['Sync', 'Compare caption boundaries with the source waveform.'],
  ['Style', 'Switch from a clean caption to an active-word highlight.'],
  ['Timeline', 'Scrub the video and zoom in on the caption track.'],
  ['Export', 'Choose a subtitle format or continue to the editor.'],
] as const;

export function ProductDemo() {
  const section = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const manual = useRef(false);
  const [step, setStep] = useState(0);
  const [time, setTime] = useState(0);
  const [preset, setPreset] = useState<boolean | null>(null);
  const [zoom, setZoom] = useState(1);
  const [format,setFormat] = useState('SRT');
  const cue = financeCaption(0, time);
  function select(index: number) { manual.current = true; setStep(index); }

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const host = section.current;
    if (!host) return;
    const media = gsap.matchMedia();
    const settings = landingMotion.walkthrough;
    const desktop = matchMedia('(min-width: ' + settings.desktopMin + 'px)');
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    let visible = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    media.add('(min-width: ' + settings.desktopMin + 'px) and (prefers-reduced-motion: no-preference)', () => {
      ScrollTrigger.create({
        trigger: host, start: 'top 10%', end: settings.scrollDistance, pin: true,
        onUpdate: ({ progress }) => {
          if (!manual.current) setStep(Math.min(5, Math.floor(progress * 6)));
        },
      });
    });
    function update() {
      clearInterval(timer);
      const clip = video.current;
      if (!clip) return;
      if (!visible || document.hidden) { clip.pause(); return; }
      if (!motion.matches) return;
      void clip.play().catch(() => {});
      if (!desktop.matches && !manual.current) {
        timer = setInterval(() => {
          if (manual.current) { clearInterval(timer); return; }
          setStep(value => Math.min(value + 1, chapters.length - 1));
        }, settings.stepMilliseconds);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= settings.visibility;
      update();
    }, { threshold: settings.visibility });
    const clip = video.current;
    if (clip) observer.observe(clip);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
      media.revert();
    };
  }, []);

  return <section ref={section} className="cr-wrap cr-product-demo" id="product-demo" aria-labelledby="product-demo-title">
    <h2 id="product-demo-title">See it <em>work.</em> Start to export.</h2>
    <div className="cr-story-progress" aria-label="Project stages">{['Bring in a clip','Edit the captions','Export the result'].map((label,index) =>
      <span key={label} data-active={index === (step === 0 ? 0 : step === 5 ? 2 : 1)}>{label}</span>)}</div>
    <div className="cr-product-grid">
      <nav aria-label="Editor walkthrough">
        {chapters.map(([title, description], index) => <button key={title} aria-current={step === index ? 'step' : undefined} onClick={() => select(index)}>
          <span>{String(index+1).padStart(2,'0')}</span><strong>{title}</strong>
          {step === index && <small>{description}</small>}
        </button>)}
      </nav>
      <div className="cr-product-shell">
        <header><Link href="/">Captionroom</Link><span>mr-finance.mp4 · Sample project</span><button onClick={() => select(5)}><ExportReelIcon width={16} height={16}/> Export</button></header>
        <div className="cr-product-panels">
          <aside><h3><ScriptBadgeIcon width={16} height={16}/> Captions</h3><p>Spoken language <b>Hindi</b></p><p>Output script <b>Original</b></p>
            <button onClick={() => select(1)}>Show generated subtitles</button><button onClick={() => select(2)}><TimelineSyncIcon width={16} height={16}/> View audio sync</button>
            {step >= 1 && <ol>{financeCues[0].map(line => <li key={line.start} data-current={cue === line}>{line.words.map(word=>word.text).join(' ')}</li>)}</ol>}
          </aside>
          <div className="cr-product-preview">
            <video ref={video} controls muted loop playsInline preload="none" src="/videos/finance-0.mp4" poster="/videos/finance-0.webp" onTimeUpdate={event => setTime(event.currentTarget.currentTime)} />
            {step >= 1 && cue && <div className="cr-product-caption">{cue.words.map(word => <span key={word.start} data-highlight={(preset ?? step >= 3) && time >= word.start && time < word.end}>{word.text} </span>)}</div>}
          </div>
          <aside><h3>Style / Templates</h3><label>Appearance<select value={(preset ?? step >= 3) ? 'highlight' : 'clean'} onChange={event => setPreset(event.target.value === 'highlight')}><option value="clean">Clean captions</option><option value="highlight">Active word</option></select></label>
            {step === 5 && <div className="cr-product-formats"><label>Export preview<select value={format} onChange={event => setFormat(event.target.value)}>{['SRT','VTT','ASS','MP4'].map(item => <option key={item}>{item}</option>)}</select></label><Link href="/preview">Open editor to export ↗</Link></div>}
          </aside>
        </div>
        <div className="cr-product-timeline">
          <label><WaveformMarkIcon width={16} height={16}/> Playhead <input aria-label="Demo playhead" type="range" min="0" max="8" step=".05" value={time} onChange={event => { const next = Number(event.target.value); if(video.current) video.current.currentTime = next; setTime(next); }}/><output>{time.toFixed(2)} s</output></label>
          <label>Zoom<input aria-label="Demo timeline zoom" type="range" min="1" max="3" step=".1" value={zoom} onChange={event=>setZoom(Number(event.target.value))}/></label>
          <div className="cr-product-tracks"><div style={{width:zoom * 100 + '%'}}>
            {step >= 1 && <div className="cr-product-blocks">{financeCues[0].map(line=><span key={line.start} style={{left:line.start/8*100+'%',width:(line.end-line.start)/8*100+'%'}}>{line.words[0].text}</span>)}</div>}
            <div className="cr-product-filmstrip" aria-hidden="true" />
            {step >= 2 && <div className="cr-wave-track"><i style={{left:time/8*100+'%'}} /></div>}
          </div></div>
        </div>
      </div>
    </div>
  </section>;
}

