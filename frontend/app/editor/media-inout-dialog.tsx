'use client';

import * as Dialog from '@radix-ui/react-dialog';
import * as Slider from '@radix-ui/react-slider';
import { Pause, Play, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ClipperMediaItem } from '../../../shared/editor';
import { time } from '../api';

type Props = {
  open: boolean;
  item: ClipperMediaItem;
  url?: string;
  duration: number;
  onClose: () => void;
  onSave: (patch: Partial<ClipperMediaItem>) => void;
};

export function MediaInOutDialog({ open, item, url, duration, onClose, onSave }: Props) {
  const initialIn = Math.max(0, Math.min(item.sourceDuration - 0.05, item.offset));
  const initialOut = Math.max(initialIn + 0.05, Math.min(item.sourceDuration, item.offset + (item.end - item.start)));
  const [range, setRange] = useState<[number, number]>([initialIn, initialOut]);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(initialIn);
  const mediaRef = useRef<HTMLMediaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const i = Math.max(0, Math.min(item.sourceDuration - 0.05, item.offset));
    const o = Math.max(i + 0.05, Math.min(item.sourceDuration, item.offset + (item.end - item.start)));
    setRange([i, o]);
    setCurrent(i);
    setPlaying(false);
  }, [open, item.id, item.offset, item.start, item.end, item.sourceDuration]);

  const [inPoint, outPoint] = range;
  const maxSpan = Math.max(0.05, Math.min(item.sourceDuration, duration - item.start));

  function seekPreview(t: number) {
    setCurrent(t);
    if (mediaRef.current) mediaRef.current.currentTime = t;
  }

  function handleRangeChange(values: number[]) {
    if (values.length < 2) return;
    let nextIn = Math.max(0, Math.min(item.sourceDuration - 0.05, values[0]));
    let nextOut = Math.max(nextIn + 0.05, Math.min(item.sourceDuration, values[1]));
    if (nextOut - nextIn > maxSpan) {
      if (Math.abs(nextIn - inPoint) > Math.abs(nextOut - outPoint)) nextOut = nextIn + maxSpan;
      else nextIn = nextOut - maxSpan;
    }
    setRange([nextIn, nextOut]);
    seekPreview(Math.abs(nextIn - inPoint) > Math.abs(nextOut - outPoint) ? nextIn : nextOut);
  }

  function togglePlay() {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) {
      if (el.currentTime < inPoint || el.currentTime >= outPoint) el.currentTime = inPoint;
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }

  function commit() {
    const span = Math.max(0.05, Math.min(outPoint - inPoint, duration - item.start));
    const nextEnd = Math.min(duration, item.start + span);
    onSave({
      offset: Math.round(inPoint * 1000) / 1000,
      end: Math.round(nextEnd * 1000) / 1000,
    });
    onClose();
  }

  return (
    <Dialog.Root open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="panel modal media-inout-dialog" aria-describedby={undefined}>
          <div className="row spaced">
            <Dialog.Title>In/Out points</Dialog.Title>
            <button type="button" aria-label="Close" onClick={onClose}><X size={16} /></button>
          </div>
          <p className="hint">Choose where “{item.name}” starts and ends in the source clip.</p>

          {url ? (
            item.kind === 'video' ? (
              <video
                ref={node => { mediaRef.current = node; }}
                src={url}
                playsInline
                className="media-inout-player"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={e => {
                  const t = e.currentTarget.currentTime;
                  setCurrent(t);
                  if (t >= outPoint) {
                    e.currentTarget.pause();
                    e.currentTarget.currentTime = inPoint;
                  }
                }}
              />
            ) : item.kind === 'audio' ? (
              <audio
                ref={node => { mediaRef.current = node; }}
                src={url}
                controls
                className="media-inout-audio"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={e => {
                  const t = e.currentTarget.currentTime;
                  setCurrent(t);
                  if (t >= outPoint) {
                    e.currentTarget.pause();
                    e.currentTarget.currentTime = inPoint;
                  }
                }}
              />
            ) : (
              <img src={url} alt={item.name} className="media-inout-player" />
            )
          ) : (
            <p className="error">Media missing on this device.</p>
          )}

          {item.kind !== 'image' && url && (
            <div className="row spaced">
              <button type="button" onClick={togglePlay}>
                {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? 'Pause' : 'Play'}
              </button>
              <span className="hint">{time(current)} / {time(item.sourceDuration)}</span>
            </div>
          )}

          <Slider.Root
            className="slider media-inout-slider"
            value={[inPoint, outPoint]}
            min={0}
            max={item.sourceDuration}
            step={0.05}
            minStepsBetweenThumbs={1}
            onValueChange={handleRangeChange}
          >
            <Slider.Track className="track">
              <Slider.Range className="range" />
            </Slider.Track>
            <Slider.Thumb className="thumb" aria-label="In point" />
            <Slider.Thumb className="thumb" aria-label="Out point" />
          </Slider.Root>

          <div className="row spaced">
            <span>Start <strong>{time(inPoint)}</strong></span>
            <span>End <strong>{time(outPoint)}</strong></span>
            <span>Length <strong>{time(outPoint - inPoint)}</strong></span>
          </div>

          <div className="row spaced">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="button" className="accent" onClick={commit}>Save</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
