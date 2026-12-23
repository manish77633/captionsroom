'use client';

import { useEffect, useState, type PointerEvent } from 'react';
import { formatPreciseClock } from '../../../shared/clipper';
import { readClipperFilmstrip } from './clipper-frames';

type Range = { start: number; end: number };
type Edge = keyof Range;

export function ClipperTrimTimeline({ file, range, duration, time, minimum, disabled, faceFollow, onTrim, onSeek }: {
  file?: File;
  range: Range;
  duration: number;
  time: number;
  minimum: number;
  disabled: boolean;
  faceFollow?: { active: boolean; tracking: boolean; onToggle: () => void };
  onTrim: (range: Partial<Range>) => void;
  onSeek: (time: number) => void;
}) {
  const [context, setContext] = useState<Range>();
  const [dragView, setDragView] = useState<Range>();
  const [filmstrip, setFilmstrip] = useState<{ file: File; start: number; end: number; frames: string[] }>();
  const { start, end } = dragView ?? (context ? {
    start: Math.min(context.start, range.start),
    end: Math.max(context.end, range.end),
  } : range);
  const span = Math.max(0.01, end - start);
  const offset = (value: number) => Math.max(0, Math.min(100, (value - start) / span * 100));

  useEffect(() => {
    if (!file) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void readClipperFilmstrip(file, start, end, controller.signal).then(frames => {
        if (!controller.signal.aborted) setFilmstrip({ file, start, end, frames });
      }).catch(() => {
        if (!controller.signal.aborted) setFilmstrip({ file, start, end, frames: [] });
      });
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [file, start, end]);

  function trim(edge: Edge, value: number) {
    if (disabled) return;
    const limit = edge === 'start' ? Math.max(0, range.end - minimum) : duration;
    const floor = edge === 'start' ? 0 : Math.min(duration, range.start + minimum);
    onTrim({ [edge]: Math.max(floor, Math.min(limit, Math.round(value * 100) / 100)) });
  }

  function beginDrag(edge: Edge, event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || disabled) return;
    event.stopPropagation();
    const handle = event.currentTarget;
    const track = handle.parentElement?.parentElement;
    if (!track) return;
    const bounds = track.getBoundingClientRect();
    handle.setPointerCapture(event.pointerId);
    setDragView({ start, end });
    const move = (moveEvent: globalThis.PointerEvent) => {
      const fraction = Math.max(0, Math.min(1, (moveEvent.clientX - bounds.left) / bounds.width));
      trim(edge, start + span * fraction);
    };
    const finish = () => {
      handle.removeEventListener('pointermove', move);
      setDragView(undefined);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', finish, { once: true });
  }

  const currentStrip = filmstrip?.file === file && filmstrip?.start === start && filmstrip?.end === end ? filmstrip : undefined;
  const frames = currentStrip?.frames ?? [];
  return <>
    <div className="clipper-timeline-head">
      <h3>Trim timeline</h3>
      <div className="clipper-trim-tools">
        {faceFollow && <button className="clipper-btn clipper-btn-sm" type="button"
          aria-pressed={faceFollow.active} disabled={disabled || faceFollow.tracking}
          onClick={faceFollow.onToggle}>
          {faceFollow.tracking ? 'Finding faces…' : 'Face follow'}
        </button>}
        <button type="button" className="clipper-btn clipper-btn-sm" disabled={disabled || Boolean(dragView)}
          onClick={() => setContext(context ? undefined : {
            start: Math.max(0, range.start - Math.max(4, span / 3)),
            end: Math.min(duration, range.end + Math.max(4, span / 3)),
          })}>
          {context ? 'Fit selected clip' : 'Show surrounding frames'}
        </button>
      </div>
      <span className="clipper-timecode">Source: {formatPreciseClock(duration)}</span>
    </div>
    <div className="clipper-trim-scale">
      <span>{context ? formatPreciseClock(start) : '00:00.0'}</span>
      <span>{formatPreciseClock(context ? end : span)}</span>
    </div>
    <div className="clipper-timeline-track" onPointerDown={event => {
      if (!file || disabled || event.button !== 0) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      onSeek(start + span * Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)));
    }}>
      {frames.length > 0 ? <div className="clipper-filmstrip" aria-hidden="true">
        {frames.map((frame, index) => <img key={index} src={frame} alt="" />)}
      </div> : <span className="clipper-strip-status">{!file ? 'Attach the original video to see frames'
        : currentStrip ? 'Frames unavailable. Use source in and out to trim.' : 'Preparing source frames…'}</span>}
      <div className="clipper-timeline-clip" data-active="true"
        style={{ left: `${offset(range.start)}%`, width: `${offset(range.end) - offset(range.start)}%` }}>
        {(['start', 'end'] as const).map(edge => <button key={edge} type="button"
          role="slider" aria-label={`Trim clip ${edge}`} aria-valuenow={range[edge]}
          aria-valuemin={edge === 'start' ? 0 : range.start + minimum}
          aria-valuemax={edge === 'start' ? range.end - minimum : duration}
          aria-valuetext={formatPreciseClock(range[edge])}
          className={`clipper-trim-handle clipper-trim-handle-${edge}`} disabled={disabled}
          onPointerDown={event => beginDrag(edge, event)}
          onKeyDown={event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            trim(edge, range[edge] + (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 1 : 0.1));
          }} />)}
      </div>
      {file && <div className="clipper-playhead" aria-hidden="true" style={{ left: `${offset(time)}%` }} />}
    </div>
    {file && <label className="clipper-scrub">
      <span>Playback position</span>
      <input aria-label="Clip playback position" type="range" min="0" max={range.end-range.start} step="0.01"
        value={Math.max(0, Math.min(range.end-range.start, time-range.start))} disabled={disabled}
        onChange={event => onSeek(range.start+Number(event.currentTarget.value))} />
    </label>}
    {file && <div className="clipper-controls-left">
      <button type="button" className="clipper-btn clipper-btn-sm"
        disabled={disabled || time <= range.start || time > range.end-minimum}
        onClick={() => trim('start', time)}>Trim start to playhead</button>
      <button type="button" className="clipper-btn clipper-btn-sm"
        disabled={disabled || time >= range.end || time < range.start+minimum}
        onClick={() => trim('end', time)}>Trim end to playhead</button>
    </div>}
  </>;
}
