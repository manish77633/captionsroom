'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { financeCaption, financeCues, subtitleClock } from './finance-caption';
import { LandingVideo } from './landing-video';
import { financeMedia } from './media';
import { AudioComparison } from './audio-comparison';

const looks = [
  ['Emerald bubbles', '#8affcf'], ['Reading focus', '#9bf0d1'], ['Crimson kinetic', '#ffa193'],
  ['Summit bounce', '#f8e676'], ['Metro glow', '#aff9ff'], ['Maalik script', '#ffd7a3'],
  ['Backdrop ghost', '#f1eadf'],
] as const;

const questions = [
  ['How accurate is transcription?', 'Accuracy varies with the recording, background noise and speech. Review the words and timing against the source audio.'],
  ['Can I edit the transcription?', 'Yes. Edit cue text, split captions and adjust individual word boundaries in the timeline.'],
  ['What can I export?', 'Download SRT, WebVTT or ASS. Cloud projects also support captioned MP4 exports.'],
  ['Can I customize templates?', 'Yes. Change the font, color, placement and animation, then save the style as a preset.'],
  ['Can I try the editor without an account?', 'Yes. The sample editor opens directly and lets you edit the included clip and export subtitle files.'],
] as const;

export function LandingReel() {
  const [active, setActive] = useState(0);
  const [sameClip, setSameClip] = useState(false);
  const [reelTime, setReelTime] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const host = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const section = host.current;
    if (!section) return;
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.set(section, { '--spread': 0 });
      setOpen(false);
      gsap.to(section, {
        delay: .15, '--spread': 1, ease: 'power3.out', duration: .9,
        scrollTrigger: { trigger: section.querySelector('.cr-coverflow'), start: 'center 55%', toggleActions: 'restart none none reverse',
          onEnter: () => setOpen(true), onLeaveBack: () => setOpen(false) },
      });
    });
    return () => media.revert();
  }, []);
  const step = (direction: number) => { setReelTime(0); setActive(index => (index + direction + looks.length) % looks.length); };

  return <section ref={host} className="cr-reel" id="template-reel" aria-labelledby="reel-title">
    <div className="cr-wrap cr-reveal-block">
      <h2 id="reel-title">Find your <em>caption style.</em></h2>
      <p>Seven looks across scenes from the finance sample. Pick a style to see how it reads on video.</p>
    </div>
    <div className="cr-coverflow"
      onPointerDown={event => {
        if (event.pointerType === 'touch') touchStart.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerCancel={() => { touchStart.current = null; }}
      onPointerUp={event => {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start || !open) return;
        const x = event.clientX - start.x;
        const y = event.clientY - start.y;
        if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.4) step(x < 0 ? 1 : -1);
      }}
      onKeyDown={event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }}>
      {looks.map(([name, color], index) => {
        const offset = (index - active + 10) % looks.length - 3;
        const scene = sameClip ? 0 : index;
        return <button key={name} type="button" className="cr-cover-card"
          style={{ '--slot': offset, '--distance': Math.abs(offset), '--word-color': color, backgroundImage: 'url(' + financeMedia[scene].poster + ')' } as React.CSSProperties}
          disabled={!open && offset !== 0} aria-pressed={offset === 0} aria-label={name} onClick={() => { if (index !== active) { setReelTime(0); setActive(index); } }}>
          {offset === 0 && <LandingVideo key={scene} src={financeMedia[scene].src} poster={financeMedia[scene].poster} onTimeUpdate={event => setReelTime(event.currentTarget.currentTime)} />}
          <strong className={'cr-cover-line look-' + index}>{(offset === 0 ? financeCaption(scene, reelTime) : financeCaption(scene, 1))?.words.map(word => <span key={word.start} data-spoken={offset === 0 && reelTime >= word.start && reelTime < word.end}>{word.text} </span>)}</strong>
        </button>;
      })}
    </div>
    <div className="cr-reel-controls">
      <button onClick={() => step(-1)} aria-label="Previous template">‹</button>
      <div aria-live="polite"><strong>{looks[active][0]}</strong><small>Preset {active + 1} / {looks.length}</small></div>
      <button onClick={() => step(1)} aria-label="Next template">›</button>
    </div>
    <div className="cr-reel-compare"><button type="button" aria-pressed={sameClip} onClick={() => { setReelTime(0); setSameClip(!sameClip); }}>Compare on the same clip</button></div>
  </section>;
}

export function LandingDetails() {
  return <>
    <section id="about" className="cr-wrap cr-editorial cr-reveal-block">
      <h2>Made for the way <em>you speak.</em></h2>
      <div className="cr-origin-story">
        <p><strong>Listen.</strong> A sentence can move between Hindi and English without missing a beat.</p>
        <p><strong>Refine.</strong> Time the words against the original voice and shape the caption to fit the frame.</p>
        <p><strong>Deliver.</strong> Carry the same edit into a subtitle file or a captioned video.</p>
      </div>
      <div className="cr-proof-strip"><span><b>3</b> language modes</span><span><b>4</b> export formats</span><span><b>1</b> shared timeline</span></div>
    </section>
    <section id="access" className="cr-wrap cr-editorial cr-reveal-block">
      <h2>Open the <em>studio.</em></h2>
      <div className="cr-access-grid">
        <article><h3>Sample editor</h3><p>Try the timeline, style a caption and download subtitles using the included clip.</p><Link href="/preview" className="cr-cta-secondary">Try the editor</Link></article>
        <article><h3>Cloud workspace</h3><p>Create an account to manage your own project, generate captions and queue an MP4 export.</p><Link href="/signup" className="cr-cta-primary">Create an account</Link></article>
      </div>
    </section>
    <section id="faq" className="cr-wrap cr-editorial cr-reveal-block">
      <h2>Frequently asked <em>questions.</em></h2>
      <div className="cr-faq">{questions.map(([question, answer]) =>
        <details key={question} name="captionroom-faq"><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>
      )}</div>
    </section>
  </>;
}

const creatorFormats = [
  ['Reels & Shorts', 'Keep each beat readable on a vertical screen.'],
  ['Podcasts', 'Turn a conversation into clips with word highlights.'],
  ['Tutorials', 'Make every instruction easy to follow with sound off.'],
  ['Client edits', 'Save a caption style and reuse it across deliveries.'],
] as const;

export function CreatorUseCases() {
  return <section className="cr-wrap cr-editorial cr-reveal-block" aria-labelledby="creator-heading">
    <h2 id="creator-heading">Built for <em>your next cut.</em></h2>
    <div className="cr-creator-grid">{creatorFormats.map(([title, description], index) =>
      <article key={title} className="cr-use-case">
        <div className="cr-use-case-art" aria-hidden="true">{featureIcon(index)}<span>{['09:16','VOICE','01 / 03','SRT + MP4'][index]}</span>{index === 0 && <img src="/videos/finance-2.webp" alt="" loading="lazy" />}</div>
        <h3>{title}</h3><p>{description}</p>
      </article>
    )}</div>
  </section>;
}

function featureIcon(index: number) {
  const paths = ['M7 3h10v18H7z M10 17h4', 'M4 10v4m4-7v10m4-14v18m4-14v10m4-7v4', 'M3 5h18v14H3z M10 9l5 3-5 3z', 'M4 6h7l2 3h7v10H4z'];
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path pathLength="1" d={paths[index]} /></svg>;
}

export function LandingWorkflow() {
  return <>
    <ExportPreview />
    <AudioComparison />
  </>;
}



const exampleSrt = financeCues[0].map((line, index) =>
  (index + 1) + '\n' + subtitleClock(line.start) + ' --> ' + subtitleClock(line.end) + '\n' +
  line.words.map(word => word.text).join(' ')
).join('\n\n') + '\n';

function CaptionFrame({ ratio = 'vertical', live = false }: { ratio?: string; live?: boolean }) {
  const [time, setTime] = useState(0);
  const line = live ? financeCaption(0, time) : financeCues[0][0];
  return <figure className="cr-caption-frame" data-ratio={ratio}>
    {live ? <LandingVideo src={financeMedia[0].src} poster={financeMedia[0].poster} onTimeUpdate={event => setTime(event.currentTarget.currentTime)} />
      : <img src="/videos/finance-0.webp" alt="Mr Finance sample video frame" loading="lazy" />}
    {line && <figcaption>{line.words.map(word => word.text).join(' ')}</figcaption>}
  </figure>;
}

function ExportPreview() {
  return <section id="exports" className="cr-wrap cr-editorial cr-reveal-block cr-export-preview">
    <h2>Take captions into <em>your edits.</em></h2>
    <p>One timeline, two ways to deliver it.</p>
    <div className="cr-export-pair">
      <article><h3>Subtitle file <span>.SRT</span></h3><pre>{exampleSrt}</pre>
        <a className="cr-cta-secondary" download="mr-finance-sample.srt" href={'data:application/x-subrip;charset=utf-8,' + encodeURIComponent(exampleSrt)}>Download sample SRT</a>
      </article>
      <article><h3>Captioned video <span>.MP4</span></h3><CaptionFrame />
        <Link className="cr-cta-primary" href="/preview">Open editor</Link>
      </article>
    </div>
  </section>;
}

export function DevicePreview() {
  const [ratio, setRatio] = useState('vertical');
  const [guides, setGuides] = useState(false);
  return <section id="formats" className="cr-wrap cr-editorial cr-reveal-block cr-device-preview">
    <h2>One caption. <em>Three frames.</em></h2>
    <p>See how the same caption fits a vertical clip, square post or wide video.</p>
    <div className="cr-device-toolbar" role="group" aria-label="Preview framing">
      {[['vertical','9:16'],['square','1:1'],['wide','16:9']].map(([key,label]) => <button type="button" key={key} aria-pressed={ratio === key} onClick={() => setRatio(key)}>{label}</button>)}
      <button type="button" aria-pressed={guides} onClick={() => setGuides(!guides)}>Safe guides</button>
    </div>
    <div className="cr-device-stage" data-guides={guides}><CaptionFrame ratio={ratio} live /></div>
  </section>;
}

export function StudioStory() {
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [highlight, setHighlight] = useState(true);
  const cue = financeCaption(0, time);
  const seek = (next: number) => {
    if (video.current) video.current.currentTime = next;
    setTime(next);
  };

  return <section id="studio-bento" className="cr-wrap cr-story cr-reveal-block">
    <div className="cr-story-heading">
      <h2>Give every word its frame.</h2>
      <p>Choose a timestamp to hear where that caption starts.</p>
    </div>
    <div className="cr-story-frame" id="kinetic-styles">
      <div className="cr-story-toolbar"><span>{featureIcon(2)} Mr Finance sample</span><button type="button" aria-pressed={highlight} onClick={() => setHighlight(!highlight)}>Highlight spoken word</button></div>
      <div className="cr-story-grid">
        <div className="cr-story-media">
          <video ref={video} src="/videos/finance-0.mp4" poster="/videos/finance-0.webp" preload="none" playsInline controls onTimeUpdate={event => setTime(event.currentTarget.currentTime)} />
          {cue && <div className="cr-story-caption">{cue.words.map(word => <span key={word.start} data-spoken={highlight && time >= word.start && time < word.end}>{word.text} </span>)}</div>}
        </div>
        <div className="cr-story-panel">
          <h3>Timed transcript</h3>
          <div className="cr-cue-stack">{financeCues[0].map(line => <button key={line.start} type="button" aria-current={cue === line ? 'true' : undefined} onClick={() => seek(line.start)}><time>{line.start.toFixed(2)}s</time><span>{line.words.map(word => word.text).join(' ')}</span></button>)}</div>
        </div>
      </div>
      <div className="cr-wave-track" aria-hidden="true"><i style={{left: (time / 8 * 100) + '%'}} /></div>
      <div className="cr-story-play"><input type="range" aria-label="Sample playhead" min="0" max="8" step=".05" value={time} onChange={event => seek(Number(event.target.value))} /><time>{time.toFixed(2)} / 8.00</time></div>
    </div>
  </section>;
}

