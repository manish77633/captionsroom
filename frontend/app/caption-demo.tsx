'use client';

import { useRef, useState } from 'react';
import { Captions, Pause, Play } from 'lucide-react';

const lines = [
  { end: 2.5, text: 'Take the ', accent: 'scenic route.' },
  { end: 5.1, text: 'यह नज़ारा ', accent: 'याद रहेगा।' },
  { end: 8, text: 'Yeh view ', accent: 'yaad rahega.' },
];
const styles = ['Classic', 'Citrus', 'Editorial'] as const;
const format = (value: number) => '00:' + String(Math.floor(value)).padStart(2, '0');

export function CaptionDemo() {
  const media = useRef<HTMLVideoElement>(null);
  const [style, setStyle] = useState<(typeof styles)[number]>('Citrus');
  const [playing, setPlaying] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [ready, setReady] = useState(false);
  const line = lines.find(item => seconds < item.end) ?? lines[lines.length - 1];

  async function toggle() {
    const video = media.current;
    if (!video) return;
    if (!video.paused) video.pause();
    else await video.play().catch(() => setPlaying(false));
  }

  return <section className="showcase" aria-label="Caption style example">
    <div className="showbar"><span className="row"><Captions size={16}/> Caption preview</span><span>9:16</span></div>
    <div className="showstage">
      <div className={'poster poster-' + style.toLowerCase()}>
        <video ref={media} muted playsInline preload="metadata" src="/caption-example.mp4" poster="/munnar-creator.jpg"
          onLoadedMetadata={() => setReady(true)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)} onTimeUpdate={event => setSeconds(event.currentTarget.currentTime)}/>
        <div className="poster-caption">{line.text}<i>{line.accent}</i></div>
      </div>
    </div>
    <div className="showbar demo-controls">
      <button type="button" aria-label={playing ? 'Pause example' : 'Play example'} disabled={!ready} onClick={() => void toggle()}>{playing ? <Pause size={17}/> : <Play size={17}/>}</button>
      <input type="range" aria-label="Seek example" min={0} max={8} step={0.05} value={seconds} disabled={!ready}
        onChange={event => { const value = Number(event.currentTarget.value); if (media.current) media.current.currentTime = value; setSeconds(value); }}/>
      <span>{format(seconds)} / 00:08</span>
    </div>
    <div className="showbar demo-styles" aria-label="Example caption styles">{styles.map(item =>
      <button type="button" key={item} aria-pressed={item === style} onClick={() => setStyle(item)}>{item}</button>)}</div>
  </section>;
}
