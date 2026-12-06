'use client';

import { useEffect, useRef } from 'react';

const activeVideos = new Set<HTMLVideoElement>();
const MAX_ACTIVE_VIDEOS = 4;

type LandingVideoProps = {
  src: string;
  poster: string;
  className?: string;
  onTimeUpdate?: React.ReactEventHandler<HTMLVideoElement>;
  onLoadedMetadata?: React.ReactEventHandler<HTMLVideoElement>;
};

export function LandingVideo({ src, poster, className, onTimeUpdate, onLoadedMetadata }: LandingVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saveData = 'connection' in navigator && Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
    if (reduced || saveData || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || entry.intersectionRatio < 0.3) {
        video.pause();
        activeVideos.delete(video);
        return;
      }
      if (activeVideos.size >= MAX_ACTIVE_VIDEOS && !activeVideos.has(video)) return;
      activeVideos.add(video);
      void video.play().catch(() => activeVideos.delete(video));
    }, { threshold: [0, 0.3, 0.6] });

    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
      activeVideos.delete(video);
    };
  }, []);

  return (
    <video
      ref={ref}
      className={className}
      muted

      loop
      playsInline
      preload="metadata"
      poster={poster}
      disablePictureInPicture
      disableRemotePlayback
      controlsList="nodownload noplaybackrate noremoteplayback"
      tabIndex={-1}
      aria-hidden="true"


      onTimeUpdate={onTimeUpdate}
      onLoadedMetadata={onLoadedMetadata}
    >
      <source src={src} type="video/mp4" />
    </video>
  );
}

