'use client';

import { useRef } from 'react';
import type { ClipperMediaItem } from '../../../shared/editor';
import { mediaLayerGeometry } from '../../../shared/media-layer';

type Handle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e';

type Props = {
  item: ClipperMediaItem;
  frameW: number;
  frameH: number;
  srcW: number;
  srcH: number;
  onChange: (patch: Partial<ClipperMediaItem>) => void;
};

const handles: { id: Handle; label: string }[] = [
  { id: 'nw', label: 'Resize top left' },
  { id: 'ne', label: 'Resize top right' },
  { id: 'sw', label: 'Resize bottom left' },
  { id: 'se', label: 'Resize bottom right' },
  { id: 'n', label: 'Crop top' },
  { id: 's', label: 'Crop bottom' },
  { id: 'w', label: 'Crop left' },
  { id: 'e', label: 'Crop right' },
];

export function MediaTransformOverlay({ item, frameW, frameH, srcW, srcH, onChange }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<Partial<ClipperMediaItem> | undefined>(undefined);
  const dragRef = useRef<{
    handle: Handle;
    startX: number;
    startY: number;
    baseMode: 'pip' | 'cutaway';
    baseX: number;
    baseY: number;
    baseScale: number;
    baseCrop: { left: number; right: number; top: number; bottom: number };
    baseGeom: ReturnType<typeof mediaLayerGeometry>;
  } | undefined>(undefined);

  const safeW = Math.max(1, frameW);
  const safeH = Math.max(1, frameH);
  const geom = mediaLayerGeometry(item, safeW, safeH, srcW, srcH);

  function applyBoxStyles(g: ReturnType<typeof mediaLayerGeometry>) {
    const el = boxRef.current;
    if (!el) return;
    el.style.left = (g.dx / safeW) * 100 + '%';
    el.style.top = (g.dy / safeH) * 100 + '%';
    el.style.width = (g.dw / safeW) * 100 + '%';
    el.style.height = (g.dh / safeH) * 100 + '%';
    el.style.transform = g.rotation ? `rotate(${g.rotation}deg)` : '';
  }

  function computePatch(clientX: number, clientY: number): Partial<ClipperMediaItem> | undefined {
    const state = dragRef.current;
    if (!state) return undefined;
    const dxPx = clientX - state.startX;
    const dyPx = clientY - state.startY;
    if (Math.abs(dxPx) < 2 && Math.abs(dyPx) < 2) return undefined;

    if (state.handle === 'move') {
      const nextX = Math.max(0.05, Math.min(0.95, state.baseX + dxPx / safeW));
      const nextY = Math.max(0.05, Math.min(0.95, state.baseY + dyPx / safeH));
      return {
        mode: 'pip',
        x: Math.round(nextX * 1000) / 1000,
        y: Math.round(nextY * 1000) / 1000,
        scale: state.baseScale,
      };
    }

    if (state.handle === 'nw' || state.handle === 'ne' || state.handle === 'sw' || state.handle === 'se') {
      const signX = state.handle === 'ne' || state.handle === 'se' ? 1 : -1;
      const signY = state.handle === 'sw' || state.handle === 'se' ? 1 : -1;
      const deltaW = (dxPx * signX + dyPx * signY * (state.baseGeom.dw / Math.max(1, state.baseGeom.dh))) / 2;
      const nextScale = Math.max(0.15, Math.min(1, state.baseScale + deltaW / safeW));
      return {
        mode: 'pip',
        x: state.baseX,
        y: state.baseY,
        scale: Math.round(nextScale * 1000) / 1000,
      };
    }

    const crop = { ...state.baseCrop };
    const boxW = Math.max(1, state.baseGeom.dw);
    const boxH = Math.max(1, state.baseGeom.dh);
    if (state.handle === 'w') crop.left = Math.max(0, Math.min(0.45, state.baseCrop.left + dxPx / boxW));
    if (state.handle === 'e') crop.right = Math.max(0, Math.min(0.45, state.baseCrop.right - dxPx / boxW));
    if (state.handle === 'n') crop.top = Math.max(0, Math.min(0.45, state.baseCrop.top + dyPx / boxH));
    if (state.handle === 's') crop.bottom = Math.max(0, Math.min(0.45, state.baseCrop.bottom - dyPx / boxH));
    return {
      crop: {
        left: Math.round(crop.left * 1000) / 1000,
        right: Math.round(crop.right * 1000) / 1000,
        top: Math.round(crop.top * 1000) / 1000,
        bottom: Math.round(crop.bottom * 1000) / 1000,
      },
    };
  }

  return (
    <div
      ref={boxRef}
      className="media-transform-overlay"
      role="region"
      aria-label={`Adjust ${item.name} in preview`}
      style={{
        left: (geom.dx / safeW) * 100 + '%',
        top: (geom.dy / safeH) * 100 + '%',
        width: (geom.dw / safeW) * 100 + '%',
        height: (geom.dh / safeH) * 100 + '%',
        transform: geom.rotation ? `rotate(${geom.rotation}deg)` : undefined,
      }}
      onPointerDown={event => {
        if (event.button !== 0) return;
        event.stopPropagation();
        const handle = ((event.target as HTMLElement).dataset.handle as Handle | undefined) ?? 'move';
        const rawScale = item.mode === 'pip' ? (item.scale ?? 0.38) : Math.max(0.15, Math.min(1, geom.dw / safeW));
        const baseScale = item.mode !== 'pip' && handle === 'move' ? Math.min(0.72, rawScale) : rawScale;
        const baseX = item.mode === 'pip' ? (item.x ?? 0.76) : (geom.dx + geom.dw / 2) / safeW;
        const baseY = item.mode === 'pip' ? (item.y ?? 0.24) : (geom.dy + geom.dh / 2) / safeH;
        dragRef.current = {
          handle,
          startX: event.clientX,
          startY: event.clientY,
          baseMode: item.mode ?? 'cutaway',
          baseX,
          baseY,
          baseScale,
          baseCrop: {
            left: item.crop?.left ?? 0,
            right: item.crop?.right ?? 0,
            top: item.crop?.top ?? 0,
            bottom: item.crop?.bottom ?? 0,
          },
          baseGeom: geom,
        };
        draftRef.current = undefined;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const patch = computePatch(event.clientX, event.clientY);
        if (!patch) return;
        draftRef.current = patch;
        applyBoxStyles(mediaLayerGeometry({ ...item, ...patch }, safeW, safeH, srcW, srcH));
      }}
      onPointerUp={event => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const finalPatch = computePatch(event.clientX, event.clientY) ?? draftRef.current;
        dragRef.current = undefined;
        draftRef.current = undefined;
        if (finalPatch) onChange(finalPatch);
        else applyBoxStyles(geom);
      }}
      onPointerCancel={() => {
        dragRef.current = undefined;
        draftRef.current = undefined;
        applyBoxStyles(geom);
      }}
    >
      {handles.map(h => (
        <span
          key={h.id}
          className={`media-transform-handle is-${h.id}`}
          data-handle={h.id}
          aria-label={h.label}
          role="slider"
          aria-valuenow={0}
          tabIndex={-1}
        />
      ))}
    </div>
  );
}
