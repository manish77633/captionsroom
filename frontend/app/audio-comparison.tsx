'use client';

import { useRef, useState } from 'react';
import { financeCaption } from './finance-caption';
import { WaveformMarkIcon } from './landing-icons';

export function AudioComparison() {
  const player = useRef<HTMLVideoElement>(null);
  const alternate = useRef<HTMLAudioElement>(null);
  const [enhanced, setEnhanced] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [message, setMessage] = useState('');
  const cue = financeCaption(0, time);
  const track = enhanced ? 'Enhanced audio' : 'Raw audio';

  function align(video: HTMLVideoElement, force = false) {
    const audio = alternate.current;
    if (!audio || !audio.readyState) return;
    if (force || Math.abs(audio.currentTime - video.currentTime) > .14) audio.currentTime = video.currentTime;
  }

  async function chooseTrack() {
    const video = player.current;
    const audio = alternate.current;
    if (!video || !audio) return;
    const next = !enhanced;
    setMessage('');
    if (next && !video.paused) {
      align(video, true);
      try { await audio.play(); }
      catch { setMessage('Enhanced audio could not start. Try again.'); return; }
      if (video.paused) audio.pause();
    }
    video.muted = next;
    audio.muted = !next;
    if (!next) audio.pause();
    setEnhanced(next);
  }

  async function togglePlayback() {
    const video = player.current;
    const audio = alternate.current;
    if (!video || !audio) return;
    if (!video.paused) { video.pause(); return; }
    setMessage('');
    try {
      align(video, true);
      await Promise.all([video.play(), enhanced ? audio.play() : Promise.resolve()]);
    } catch {
      video.pause();
      audio.pause();
      setMessage('Playback could not start. Try again.');
    }
  }

  return <section id="audio-sync" className="cr-wrap cr-audio-feature cr-reveal-block" aria-labelledby="audio-comparison-heading">
    <div className="cr-audio-copy">
      <span className="cr-audio-kicker"><WaveformMarkIcon width={18} height={18} /> Audio comparison</span>
      <h2 id="audio-comparison-heading">Hear the <em>difference.</em></h2>
      <p>Play the clip and switch tracks. The enhanced version uses noise reduction and compression to even out the voice.</p>
      <div className="cr-audio-mode">
        <span>Raw</span>
        <button type="button" role="switch" aria-label="Enhanced audio" aria-checked={enhanced} onClick={() => void chooseTrack()}><span /></button>
        <span>Enhanced</span>
      </div>
      <small role="status">{message || track + ' selected'}</small>
    </div>
    <div className="cr-audio-player">
      <div className="cr-audio-frame">
        <video ref={player} src="/videos/finance-0.mp4" poster="/videos/finance-0.webp" muted={enhanced}
          playsInline preload="metadata" aria-label="Mr Finance audio comparison"
          onPlay={() => setPlaying(true)}
          onPause={() => { alternate.current?.pause(); setPlaying(false); }}
          onEnded={() => alternate.current?.pause()}
          onSeeked={event => align(event.currentTarget, true)}
          onTimeUpdate={event => { setTime(event.currentTarget.currentTime); if (enhanced) align(event.currentTarget); }} />
        <audio ref={alternate} src="/videos/finance-enhanced.m4a" preload="auto" muted={!enhanced} />
        <span className="cr-audio-track-badge">{track}</span>
        {cue && <div className="cr-audio-subtitle">{cue.words.map(word => word.text).join(' ')}</div>}
      </div>
      <div className="cr-audio-waveform" aria-hidden="true" data-enhanced={enhanced}><i style={{left: Math.min(100,time / 8 * 100) + '%'}} /></div>
      <div className="cr-audio-playbar">
        <button type="button" onClick={() => void togglePlayback()}>{playing ? 'Pause' : 'Play to compare'}</button>
        <input type="range" aria-label="Audio comparison position" min={0} max={8} step={.05} value={time} onChange={event => {
          if (player.current) player.current.currentTime = Number(event.target.value);
        }} />
      </div>
    </div>
  </section>;
}
