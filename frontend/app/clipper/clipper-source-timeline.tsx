'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { formatPreciseClock } from '../../../shared/clipper';
import type { PersistedClipperClip } from '../preview/saved-captions';
import { readClipperFilmstrip } from './clipper-frames';

function ClipFrames({ file, clip }: { file?: File; clip: PersistedClipperClip }) {
  const node = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [strip, setStrip] = useState<{ file: File; start: number; end: number; frames: string[] }>();
  const { start, end } = clip;
  useEffect(() => {
    if (!node.current || visible) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setVisible(true); });
    observer.observe(node.current);
    return () => observer.disconnect();
  }, [visible]);
  useEffect(() => {
    if (!file || !visible) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void readClipperFilmstrip(file, start, end, controller.signal, 4).then(frames => {
        if (!controller.signal.aborted) setStrip({ file, start, end, frames });
      }).catch(() => {});
    }, 220);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [file, start, end, visible]);
  const frames = strip?.file === file && strip?.start === start && strip?.end === end ? strip.frames : [];
  return <span ref={node} className="clipper-overview-frames" aria-hidden="true">
    {frames.length > 0 ? frames.map((frame, index) => <img key={index} src={frame} alt="" />)
      : <span>{file ? 'Source frames' : 'Frames after attachment'}</span>}
  </span>;
}

export function ClipperSourceTimeline({ file, clips, activeId, duration, currentTime, minimum, disabled, onSelect, onTrim }: {
  file?: File;
  clips: PersistedClipperClip[];
  activeId?: string;
  duration: number;
  currentTime: number;
  minimum: number;
  disabled: boolean;
  onSelect: (clip: PersistedClipperClip) => void;
  onTrim: (patch: { start?: number; end?: number }) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const ruler = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const active = clips.find(clip => clip.id === activeId);
  const viewStart = active?.start ?? 0;
  const span = Math.max(0.01, duration);
  useEffect(() => {
    const area = ruler.current;
    const lane = track.current;
    if (area && lane && !dragging.current) area.scrollLeft = viewStart / span * lane.offsetWidth - area.clientWidth / 3;
  }, [zoom, activeId, span, viewStart]);

  function trim(edge: 'start' | 'end', value: number) {
    if (!active || disabled) return;
    const second = Math.round(value * 100) / 100;
    onTrim(edge === 'start'
      ? { start: Math.max(0, Math.min(active.end - minimum, second)) }
      : { end: Math.max(active.start + minimum, Math.min(duration, second)) });
  }
  function drag(edge: 'start' | 'end', event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || disabled || !track.current || !active) return;
    const handle = event.currentTarget;
    const width = track.current.getBoundingClientRect().width;
    const x = event.clientX;
    dragging.current = true;
    handle.setPointerCapture(event.pointerId);
    const move = (next: globalThis.PointerEvent) => trim(edge, active[edge] + (next.clientX - x) / width * span);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', () => {
      dragging.current = false;
      handle.removeEventListener('pointermove', move);
    }, { once: true });
  }
  return <section className="clipper-card clipper-source-timeline" aria-label="All clips timeline">
    <header className="clipper-timeline-head">
      <h3>Your whole video</h3>
      <label className="clipper-timeline-zoom">Zoom
        <input aria-label="Source timeline zoom" type="range" min="1" max="24" value={zoom} onChange={event => setZoom(Number(event.currentTarget.value))} />
      </label>
    </header>
    <div className="clipper-source-scroll" ref={ruler}>
      <div className="clipper-source-track" ref={track} style={{ width: `${zoom * 100}%` }}>
        {[0, .25, .5, .75, 1].map(part => <span key={part} className="clipper-source-tick"
          style={{ left: `${part*100}%` }}>{formatPreciseClock(part*duration)}</span>)}
        {clips.map((clip, index) => <div key={clip.id} className="clipper-source-block"
          data-active={clip.id === activeId} style={{ left: `${clip.start/span*100}%`, width: `${(clip.end-clip.start)/span*100}%` }}>
          <button type="button" className="clipper-source-select" aria-label={`Select clip ${index+1} on source timeline`}
            aria-pressed={clip.id === activeId} disabled={disabled} title={clip.title} onClick={() => onSelect(clip)}>{index+1}</button>
          {clip.id === activeId && (zoom > 1 || (clip.end - clip.start) / span >= .06) &&
            (['start', 'end'] as const).map(edge => <button key={edge} type="button"
            className={`clipper-trim-handle clipper-trim-handle-${edge}`} aria-label={`Trim source clip ${edge}`}
            disabled={disabled} onPointerDown={event => drag(edge, event)}
            onKeyDown={event => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
              event.preventDefault();
              trim(edge, clip[edge] + (event.key === 'ArrowLeft' ? -.5 : .5));
            }} />)}
        </div>)}
        {file && <div className="clipper-playhead" aria-hidden="true" style={{ left: `${currentTime/span*100}%` }} />}
      </div>
    </div>
    <div className="clipper-source-strips" aria-label="Frames for all clips">
      {clips.map((clip, index) => <button key={clip.id} type="button" className="clipper-source-strip"
        aria-pressed={clip.id === activeId} disabled={disabled} onClick={() => onSelect(clip)}>
        <ClipFrames file={file} clip={clip} />
        <span><strong>Clip {index+1}</strong> <time>{formatPreciseClock(clip.start)} – {formatPreciseClock(clip.end)}</time></span>
      </button>)}
    </div>
  </section>;
}
