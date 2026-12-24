'use client';

import { ArrowLeft, FlipHorizontal2, FlipVertical2, SlidersHorizontal, Trash2, Volume2, VolumeX } from 'lucide-react';
import type { ClipperMediaItem } from '../../../shared/editor';
import { Measurement, Section } from './text-inspector';

type Props = {
  item: ClipperMediaItem;
  duration: number;
  missing?: boolean;
  onChange: (patch: Partial<ClipperMediaItem>) => void;
  onOpenInOut: () => void;
  onRemove: () => void;
  onBack: () => void;
};

export function MediaInspector({ item, duration, missing, onChange, onOpenInOut, onRemove, onBack }: Props) {
  const isAudio = item.kind === 'audio';
  const mode = item.mode ?? 'cutaway';
  const crop = item.crop ?? { left: 0, right: 0, top: 0, bottom: 0 };
  const maxEnd = Math.min(duration, item.start + item.sourceDuration - item.offset);
  const minStart = Math.max(0, item.start - item.offset);

  return (
    <div className="text-inspector video-inspector media-inspector" aria-label="Selected media inspector">
      <div className="row spaced">
        <button type="button" onClick={onBack} title="Edit background video"><ArrowLeft size={14} /> Main video</button>
        <button type="button" onClick={onOpenInOut}><SlidersHorizontal size={14} /> In / Out</button>
      </div>
      <strong className="media-inspector-title" title={item.name}>{item.name}</strong>
      {missing && <p className="error" role="alert">Media missing on this device.</p>}

      <Section title="Timing" onReset={() => onChange({ start: 0, offset: 0, end: Math.min(duration, item.sourceDuration) })}>
        <div className="row">
          <label>Start (s)
            <input
              type="number"
              step=".05"
              min={minStart}
              max={item.end - 0.05}
              value={Number(item.start.toFixed(3))}
              onChange={event => {
                const v = event.currentTarget.valueAsNumber;
                if (!Number.isFinite(v)) return;
                const start = Math.max(minStart, Math.min(item.end - 0.05, v));
                onChange({ start, offset: Math.max(0, item.offset + start - item.start) });
              }}
            />
          </label>
          <label>End (s)
            <input
              type="number"
              step=".05"
              min={item.start + 0.05}
              max={maxEnd}
              value={Number(item.end.toFixed(3))}
              onChange={event => {
                const v = event.currentTarget.valueAsNumber;
                if (!Number.isFinite(v)) return;
                onChange({ end: Math.max(item.start + 0.05, Math.min(maxEnd, v)) });
              }}
            />
          </label>
        </div>
      </Section>

      {!isAudio && (
        <>
          <Section title="Placement" onReset={() => onChange({ mode: 'cutaway', fit: 'cover' })}>
            <div className="text-segment" role="group" aria-label="Placement mode">
              <button type="button" aria-pressed={mode === 'cutaway'} onClick={() => onChange({ mode: 'cutaway' })}>
                Full frame
              </button>
              <button type="button" aria-pressed={mode === 'pip'} onClick={() => onChange({ mode: 'pip' })}>
                Picture in picture
              </button>
            </div>
            {mode === 'cutaway' && (
              <div className="text-segment" role="group" aria-label="Full frame fit">
                <button type="button" aria-pressed={(item.fit ?? 'cover') === 'cover'} onClick={() => onChange({ fit: 'cover' })}>
                  Cover
                </button>
                <button type="button" aria-pressed={item.fit === 'contain'} onClick={() => onChange({ fit: 'contain' })}>
                  Contain
                </button>
              </div>
            )}
          </Section>

          <Section title="Transform" onReset={() => onChange({ scale: 0.38, x: 0.76, y: 0.24, rotation: 0, flipX: false, flipY: false })}>
            <Measurement
              label="Zoom"
              unit="%"
              min={15}
              max={100}
              value={(item.scale ?? (mode === 'pip' ? 0.38 : 1)) * 100}
              onChange={v => onChange({ mode: 'pip', scale: v / 100 })}
              onReset={() => onChange({ scale: 0.38 })}
            />
            <Measurement
              label="Position X"
              unit="%"
              min={5}
              max={95}
              value={(item.x ?? (mode === 'pip' ? 0.76 : 0.5)) * 100}
              onChange={v => onChange({ mode: 'pip', x: v / 100 })}
              onReset={() => onChange({ x: 0.76 })}
            />
            <Measurement
              label="Position Y"
              unit="%"
              min={5}
              max={95}
              value={(item.y ?? (mode === 'pip' ? 0.24 : 0.5)) * 100}
              onChange={v => onChange({ mode: 'pip', y: v / 100 })}
              onReset={() => onChange({ y: 0.24 })}
            />
            <Measurement
              label="Rotation"
              unit="°"
              min={-180}
              max={180}
              value={item.rotation ?? 0}
              onChange={v => onChange({ rotation: v })}
              onReset={() => onChange({ rotation: 0 })}
            />
            <div className="text-segment" role="group" aria-label="Flip layer">
              <button type="button" aria-pressed={Boolean(item.flipX)} onClick={() => onChange({ flipX: !item.flipX })}>
                <FlipHorizontal2 size={15} /> Horizontal
              </button>
              <button type="button" aria-pressed={Boolean(item.flipY)} onClick={() => onChange({ flipY: !item.flipY })}>
                <FlipVertical2 size={15} /> Vertical
              </button>
            </div>
          </Section>

          <Section title="Crop" onReset={() => onChange({ crop: { left: 0, right: 0, top: 0, bottom: 0 } })}>
            {(['left', 'right', 'top', 'bottom'] as const).map(side => (
              <Measurement
                key={side}
                label={`Crop ${side}`}
                unit="%"
                min={0}
                max={45}
                value={crop[side] * 100}
                onChange={v => onChange({ crop: { ...crop, [side]: v / 100 } })}
                onReset={() => onChange({ crop: { ...crop, [side]: 0 } })}
              />
            ))}
          </Section>

          <Section title="Shape" onReset={() => onChange({ radius: undefined })}>
            <Measurement
              label="Rounded"
              unit="%"
              min={0}
              max={50}
              value={(item.radius ?? (mode === 'pip' ? 0.06 : 0)) * 100}
              onChange={v => onChange({ radius: v / 100 })}
              onReset={() => onChange({ radius: undefined })}
            />
          </Section>

          <Section title="Composite" onReset={() => onChange({ opacity: 1, fadeIn: 0, fadeOut: 0 })}>
            <Measurement
              label="Opacity"
              unit="%"
              min={0}
              max={100}
              value={(item.opacity ?? 1) * 100}
              onChange={v => onChange({ opacity: v / 100 })}
              onReset={() => onChange({ opacity: 1 })}
            />
            <Measurement
              label="Fade in"
              unit="s"
              min={0}
              max={10}
              value={item.fadeIn ?? 0}
              onChange={v => onChange({ fadeIn: v })}
              onReset={() => onChange({ fadeIn: 0 })}
            />
            <Measurement
              label="Fade out"
              unit="s"
              min={0}
              max={10}
              value={item.fadeOut ?? 0}
              onChange={v => onChange({ fadeOut: v })}
              onReset={() => onChange({ fadeOut: 0 })}
            />
          </Section>
        </>
      )}

      {(isAudio || item.kind === 'video') && (
        <Section title="Audio" onReset={() => onChange({ volume: 0.6, muted: isAudio ? false : true, fadeIn: 0, fadeOut: 0 })}>
          {item.kind === 'video' && (
            <button
              type="button"
              aria-pressed={item.muted ?? true}
              onClick={() => onChange({ muted: !(item.muted ?? true) })}
            >
              {(item.muted ?? true) ? <VolumeX size={15} /> : <Volume2 size={15} />}
              {(item.muted ?? true) ? ' Unmute own audio' : ' Mute own audio'}
            </button>
          )}
          <Measurement
            label="Volume"
            unit="%"
            min={0}
            max={100}
            value={(item.volume ?? 0.6) * 100}
            onChange={v => onChange({ volume: v / 100 })}
            onReset={() => onChange({ volume: 0.6 })}
          />
          {isAudio && (
            <>
              <Measurement
                label="Fade in"
                unit="s"
                min={0}
                max={10}
                value={item.fadeIn ?? 0}
                onChange={v => onChange({ fadeIn: v })}
                onReset={() => onChange({ fadeIn: 0 })}
              />
              <Measurement
                label="Fade out"
                unit="s"
                min={0}
                max={10}
                value={item.fadeOut ?? 0}
                onChange={v => onChange({ fadeOut: v })}
                onReset={() => onChange({ fadeOut: 0 })}
              />
            </>
          )}
        </Section>
      )}

      <button type="button" className="caption-inspector-delete" onClick={onRemove}>
        <Trash2 size={14} /> Remove from timeline
      </button>
    </div>
  );
}
