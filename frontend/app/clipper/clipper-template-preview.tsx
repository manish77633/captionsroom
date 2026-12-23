'use client';

import { useEffect, useRef, useState } from 'react';
import { templates, type BuiltInTemplate } from '../../../shared/editor';
import { CaptionOverlay } from '../editor/caption-tools';

export function ClipperTemplatePreview({ template }: { template: BuiltInTemplate | 'none' }) {
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = stage.current;
    if (!element || template === 'none') return;
    const observer = new ResizeObserver(([entry]) => setSize({
      width: entry.contentRect.width,
      height: entry.contentRect.height,
    }));
    observer.observe(element);
    return () => observer.disconnect();
  }, [template]);

  return <div ref={stage} className="clipper-tpl-media" aria-hidden="true">
    <img src="/videos/finance-0.webp" alt="" />
    {template !== 'none' && size.width > 0 && <div className="clipper-caption-overlay">
      <CaptionOverlay caption={{ id: 'template-preview', start: 0, end: 2, text: 'Make the moment count' }}
        style={templates[template]} timecode={1} width={size.width} height={size.height} paused />
    </div>}
  </div>;
}
