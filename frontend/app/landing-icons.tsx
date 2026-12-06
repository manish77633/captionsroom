import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function WaveformMarkIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <rect x="2.5" y="9" width="2.4" height="6" rx="1.2" fill="currentColor" />
      <rect x="7" y="5" width="2.4" height="14" rx="1.2" fill="currentColor" />
      <rect x="11.5" y="2.5" width="2.4" height="19" rx="1.2" fill="currentColor" />
      <rect x="16" y="6.5" width="2.4" height="11" rx="1.2" fill="currentColor" />
      <rect x="20.5" y="9.5" width="2.4" height="5" rx="1.2" fill="currentColor" />
    </svg>
  );
}

export function StarClusterIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 88 16" fill="none" aria-hidden="true" {...props}>
      {[0, 18, 36, 54, 72].map((offset) => (
        <path
          key={offset}
          d={`M${offset + 8} 1.2l2.06 4.17 4.6.67-3.33 3.25.79 4.58L${offset + 8} 11.7l-4.12 2.17.79-4.58L${offset + 1.34} 6.04l4.6-.67L${offset + 8} 1.2Z`}
          fill="currentColor"
        />
      ))}
    </svg>
  );
}

export function SparkGlyphIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M12 2.5L14.3 9.7L21.5 12L14.3 14.3L12 21.5L9.7 14.3L2.5 12L9.7 9.7L12 2.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ScriptBadgeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path d="M4 6h9M8.5 4v2m-2.8 0c.4 3.8 2.4 6.9 5.5 9M11.2 9.5c-.8 2.6-2.8 4.8-5.7 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M13.5 19l3.5-9 3.5 9m-5.8-2.6h4.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function WordPillGlyphIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <rect x="2.5" y="6.5" width="19" height="11" rx="5.5" stroke="currentColor" strokeWidth="1.7" />
      <rect x="5" y="9" width="7" height="6" rx="3" fill="currentColor" />
      <path d="M14.5 12h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function SafeFrameIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <rect x="5" y="2.5" width="14" height="19" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8.5 7.5h7M8.5 16.5h7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeDasharray="2 2" />
      <rect x="8.2" y="13.2" width="7.6" height="2.4" rx="1" fill="currentColor" />
    </svg>
  );
}

export function TimelineSyncIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path d="M12 3v18M12 3l-2.5 3h5L12 3Z" fill="currentColor" />
      <rect x="3" y="8" width="6.5" height="3.5" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
      <rect x="14.5" y="12.5" width="6.5" height="3.5" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function ExportReelIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <rect x="3" y="4" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="1.7" />
      <path d="M10 9.5l5 2.5-5 2.5v-5Z" fill="currentColor" />
      <path d="M7 4v3m5-3v3m5-3v3M7 17v3m5-3v3m5-3v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ArrowUpRightIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M5.5 14.5L14.5 5.5M8 5.5h6.5V12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PlayGlyphIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M6.5 4.8L15.5 10l-9 5.2V4.8Z" fill="currentColor" />
    </svg>
  );
}

export function PauseGlyphIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <rect x="5.5" y="4.5" width="3.2" height="11" rx="1" fill="currentColor" />
      <rect x="11.3" y="4.5" width="3.2" height="11" rx="1" fill="currentColor" />
    </svg>
  );
}

export function CheckNodeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.6" />
      <path d="M6.7 10.2l2.1 2.1 4.6-4.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

