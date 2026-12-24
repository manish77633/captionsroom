'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { ClipperMediaItem } from '../../../shared/editor';
import { mediaGainAt, mediaLayerGeometry, mediaOpacityAt } from '../../../shared/media-layer';
import { listClipperAssets, saveClipperAsset, type ClipperAsset } from '../preview/saved-captions';
import { clipperStock } from './stock-catalog';

const stockPath = (asset: typeof clipperStock[number]) => '/clipper-stock/' + asset.id + '.' + asset.ext;

async function captureVideoThumb(url: string): Promise<string | undefined> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), 6000);
      video.onloadeddata = () => {
        if (video.duration > 0.1) video.currentTime = Math.min(0.1, video.duration / 2);
        else { clearTimeout(timer); resolve(); }
      };
      video.onseeked = () => { clearTimeout(timer); resolve(); };
      video.onerror = () => { clearTimeout(timer); reject(new Error('error')); };
    });
    if (!video.videoWidth || !video.videoHeight) return undefined;
    const w = Math.min(320, video.videoWidth);
    const h = Math.max(1, Math.round((w * video.videoHeight) / video.videoWidth));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(video, 0, 0, w, h);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.72));
    return blob ? URL.createObjectURL(blob) : undefined;
  } catch {
    return undefined;
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}

export function useClipperLibrary(enabled: boolean) {
  const [assets, setAssets] = useState<ClipperAsset[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const urlsRef = useRef<Record<string, string>>({});
  const thumbsRef = useRef<Record<string, string>>({});
  const mounted = useRef(false);

  const register = useCallback((asset: ClipperAsset) => {
    const url = (urlsRef.current[asset.id] ??= URL.createObjectURL(asset.file));
    if (asset.kind === 'video' && !thumbsRef.current[asset.id]) {
      thumbsRef.current[asset.id] = 'pending';
      void captureVideoThumb(url).then(thumb => {
        if (!mounted.current || !thumb) return;
        thumbsRef.current[asset.id] = thumb;
        setThumbs(prev => ({ ...prev, [asset.id]: thumb }));
      });
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    mounted.current = true;
    let active = true;
    void listClipperAssets()
      .then(items => {
        if (!active) return;
        items.forEach(register);
        setAssets(previous => [...previous, ...items.filter(item => !previous.some(existing => existing.id === item.id))]);
        setUrls({ ...urlsRef.current });
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
      mounted.current = false;
      Object.values(urlsRef.current).forEach(url => URL.revokeObjectURL(url));
      Object.values(thumbsRef.current).forEach(url => {
        if (url && url !== 'pending') URL.revokeObjectURL(url);
      });
      urlsRef.current = {};
      thumbsRef.current = {};
    };
  }, [enabled, register]);

  const add = useCallback(async (file: File, category: 'audio' | 'broll', stockId?: string) => {
    const kind = category === 'audio' ? 'audio' : file.type.startsWith('image/') ? 'image' : 'video';
    if (!file.size || file.size > 250 * 1024 * 1024) throw new Error('Choose a media file up to 250 MB.');
    let duration = 900;
    if (kind === 'image') {
      const image = await createImageBitmap(file);
      image.close();
    } else {
      const player = document.createElement(kind);
      const url = URL.createObjectURL(file);
      try {
        duration = await new Promise<number>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Could not read media duration.')), 10000);
          player.onloadedmetadata = () => { clearTimeout(timer); resolve(player.duration); };
          player.onerror = () => { clearTimeout(timer); reject(new Error('This media file cannot be opened.')); };
          player.preload = 'metadata';
          player.src = url;
        });
      } finally {
        player.removeAttribute('src');
        player.load();
        URL.revokeObjectURL(url);
      }
      if (!Number.isFinite(duration) || duration < 0.05) throw new Error('This media file has no usable duration.');
    }
    const asset: ClipperAsset = { id: crypto.randomUUID(), kind, duration, file, stockId };
    await saveClipperAsset(asset);
    if (!mounted.current) return asset;
    register(asset);
    setAssets(previous => [asset, ...previous]);
    setUrls({ ...urlsRef.current });
    return asset;
  }, [register]);

  const favorite = useCallback(async (asset: ClipperAsset) => {
    const next = { ...asset, favorite: !asset.favorite };
    await saveClipperAsset(next);
    setAssets(previous => previous.map(item => (item.id === next.id ? next : item)));
  }, []);

  return useMemo(() => ({ assets, urls, thumbs, loaded, add, favorite }), [assets, urls, thumbs, loaded, add, favorite]);
}

export const ClipperMediaGallery = memo(function ClipperMediaGallery({
  category,
  library,
  onInsert,
}: {
  category: 'audio' | 'broll';
  library: ReturnType<typeof useClipperLibrary>;
  onInsert: (asset: ClipperAsset) => void;
}) {
  const [source, setSource] = useState<'stock' | 'local'>('stock');
  const [search, setSearch] = useState('');
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [visualKind, setVisualKind] = useState<'video' | 'image' | 'all'>('video');
  const query = search.trim().toLowerCase();
  const matchesKind = (kind: ClipperAsset['kind']) =>
    category === 'audio' ? kind === 'audio' : kind !== 'audio' && (visualKind === 'all' || kind === visualKind);
  const assets = library.assets.filter(
    asset => matchesKind(asset.kind) && (!favoritesOnly || asset.favorite) && asset.file.name.toLowerCase().includes(query),
  );
  const stock = clipperStock.filter(
    asset => matchesKind(asset.kind) && (asset.title + ' ' + asset.author).toLowerCase().includes(query),
  );
  return (
    <section className="pane-body clipper-media-gallery" data-category={category} aria-label={category === 'audio' ? 'Audio gallery' : 'B-roll gallery'}>
      <div role="group" aria-label="Gallery source" className="row">
        <button type="button" aria-pressed={source === 'stock'} onClick={() => { setSource('stock'); setPreview(undefined); }}>
          {category === 'broll' ? 'Stock footage' : 'Stock'}
        </button>
        <button type="button" aria-pressed={source === 'local'} onClick={() => { setSource('local'); setPreview(undefined); }}>
          {category === 'broll' ? 'Your uploads' : 'Your media'}
        </button>
      </div>
      {category === 'broll' && (
        <div role="group" aria-label="B-roll format" className="row">
          {(['video', 'image', 'all'] as const).map(kind => (
            <button key={kind} type="button" aria-pressed={visualKind === kind} onClick={() => { setVisualKind(kind); setPreview(undefined); }}>
              {kind === 'video' ? 'Videos' : kind === 'image' ? 'Images' : 'All'}
            </button>
          ))}
        </div>
      )}
      <div className="row">
        <input aria-label="Search media library" placeholder={source === 'stock' ? 'Search stock' : 'Search your media'} value={search} onChange={event => setSearch(event.target.value)} />
        {source === 'local' && <button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(value => !value)}>Favourites</button>}
        <label className="button">Upload {category === 'audio' ? 'audio' : 'B-roll'}
          <input
            className="sr-only"
            type="file"
            aria-label={category === 'audio' ? 'Upload audio' : 'Upload B-roll'}
            accept={category === 'audio' ? 'audio/*' : 'image/*,video/*'}
            disabled={busy}
            onChange={async event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (!file) return;
              setBusy(true);
              setError('');
              try {
                const asset = await library.add(file, category);
                if (asset.kind !== 'audio') setVisualKind(asset.kind);
                setSource('local');
                setSearch('');
                setFavoritesOnly(false);
              } catch (problem) {
                setError(problem instanceof Error ? problem.message : 'Could not import media.');
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Reading media…</p>}
      {source === 'stock' && (
        <>
          {!stock.length && <p className="hint">No matching stock media.</p>}
          <ul className="clipper-gallery-list">
            {stock.map(asset => (
              <li key={asset.id}>
                {asset.kind !== 'audio' && preview !== asset.id && (
                  <img className="clipper-stock-thumbnail" src={'/clipper-stock/' + asset.id + '.jpg'} alt="" loading="lazy" />
                )}
                <span>
                  <strong>{asset.title}</strong>
                  <small>{asset.author} · <a href={asset.source} target="_blank" rel="noreferrer">{asset.license} source</a></small>
                </span>
                <button type="button" aria-label={'Preview ' + asset.title} aria-pressed={preview === asset.id} onClick={() => setPreview(value => (value === asset.id ? undefined : asset.id))}>
                  Preview
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={'Add ' + asset.title + ' to timeline'}
                  onClick={async () => {
                    setBusy(true);
                    setError('');
                    try {
                      const local = library.assets.find(item => item.stockId === asset.id);
                      if (local) { onInsert(local); return; }
                      const response = await fetch(stockPath(asset), { signal: AbortSignal.timeout(30000) });
                      if (!response.ok) throw new Error('Could not fetch this stock asset. Try again.');
                      const file = new File([await response.blob()], asset.title + '.' + asset.ext, { type: asset.type });
                      onInsert(await library.add(file, category, asset.id));
                    } catch (problem) {
                      setError(problem instanceof Error ? problem.message : 'Could not import stock media.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Add
                </button>
                {preview === asset.id &&
                  (asset.kind === 'audio' ? (
                    <audio src={stockPath(asset)} controls autoPlay onError={() => setError('Stock preview unavailable.')} />
                  ) : asset.kind === 'image' ? (
                    <img src={stockPath(asset)} alt={asset.title} />
                  ) : (
                    <video src={stockPath(asset)} controls muted playsInline onError={() => setError('Stock preview unavailable.')} />
                  ))}
              </li>
            ))}
          </ul>
        </>
      )}
      {source === 'local' && !assets.length && (
        <p className="hint">{favoritesOnly || query ? 'No matching media.' : 'Upload your own media to add it to this clip.'}</p>
      )}
      {source === 'local' && (
        <ul className="clipper-gallery-list">
          {assets.map(asset => {
            const thumb = asset.kind === 'image' ? library.urls[asset.id] : library.thumbs[asset.id];
            return (
              <li key={asset.id}>
                {asset.kind !== 'audio' && thumb && thumb !== 'pending' && preview !== asset.id && (
                  <img className="clipper-stock-thumbnail" src={thumb} alt="" loading="lazy" />
                )}
                <span title={asset.file.name}>{asset.file.name}</span>
                <button
                  type="button"
                  aria-label={'Favourite ' + asset.file.name}
                  aria-pressed={Boolean(asset.favorite)}
                  onClick={() => void library.favorite(asset).catch(() => setError('Could not save favourite.'))}
                >
                  {asset.favorite ? '★' : '☆'}
                </button>
                <button type="button" aria-label={'Preview ' + asset.file.name} aria-pressed={preview === asset.id} onClick={() => setPreview(value => (value === asset.id ? undefined : asset.id))}>
                  Preview
                </button>
                <button type="button" aria-label={'Add ' + asset.file.name + ' to timeline'} onClick={() => onInsert(asset)}>
                  Add
                </button>
                {preview === asset.id &&
                  (asset.kind === 'audio' ? (
                    <audio src={library.urls[asset.id]} controls autoPlay />
                  ) : asset.kind === 'image' ? (
                    <img src={library.urls[asset.id]} alt="" />
                  ) : (
                    <video src={library.urls[asset.id]} controls muted playsInline />
                  ))}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
});

type TimeSub = { get: () => number; subscribe: (fn: (t: number) => void) => () => void };

export function ClipperTrackLayers({
  items,
  urls,
  time,
  playing,
  rate,
  volume,
  kind,
  frameW = 640,
  frameH = 360,
  onAssetDimensions,
}: {
  items: ClipperMediaItem[];
  urls: Record<string, string>;
  time: number;
  playing: boolean;
  rate: number;
  volume: number;
  kind: 'audio' | 'visual';
  frameW?: number;
  frameH?: number;
  onAssetDimensions?: (assetId: string, w: number, h: number) => void;
}) {
  const timeRef = useRef(time);
  timeRef.current = time;
  const listeners = useRef(new Set<(t: number) => void>());

  useEffect(() => {
    listeners.current.forEach(fn => fn(time));
  }, [time]);

  const timeSub = useMemo<TimeSub>(
    () => ({
      get: () => timeRef.current,
      subscribe: fn => {
        listeners.current.add(fn);
        return () => { listeners.current.delete(fn); };
      },
    }),
    [],
  );

  const candidates = items
    .filter(item => {
      const matchesKind = kind === 'audio' ? item.kind === 'audio' || (item.kind === 'video' && item.muted === false) : item.kind !== 'audio';
      return matchesKind && urls[item.assetId] && time >= item.start - 1.5 && time < item.end + 1.0;
    })
    .sort((a, b) => (a.lane ?? 0) - (b.lane ?? 0));

  let videoCount = 0;
  const mounted = candidates.filter(item => {
    if (item.kind !== 'video') return true;
    const isActive = time >= item.start && time < item.end;
    if (isActive) {
      if (videoCount >= 4) return false;
      videoCount++;
      return true;
    }
    if (videoCount >= 4) return false;
    videoCount++;
    return true;
  });

  if (kind === 'visual') {
    return (
      <div className="broll-layer-stack">
        {mounted.map(item => (
          <TrackLayer
            key={item.id}
            item={item}
            url={urls[item.assetId]}
            active={time >= item.start && time < item.end}
            timeSub={timeSub}
            playing={playing}
            rate={rate}
            volume={volume}
            kind={kind}
            frameW={frameW}
            frameH={frameH}
            onAssetDimensions={onAssetDimensions}
          />
        ))}
      </div>
    );
  }

  return mounted.map(item => (
    <TrackLayer
      key={item.id}
      item={item}
      url={urls[item.assetId]}
      active={time >= item.start && time < item.end}
      timeSub={timeSub}
      playing={playing}
      rate={rate}
      volume={volume}
      kind={kind}
      frameW={frameW}
      frameH={frameH}
    />
  ));
}

type VideoFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

const TrackLayer = memo(function TrackLayer({
  item,
  url,
  active,
  timeSub,
  playing,
  rate,
  volume,
  kind,
  frameW,
  frameH,
  onAssetDimensions,
}: {
  item: ClipperMediaItem;
  url: string;
  active: boolean;
  timeSub: TimeSub;
  playing: boolean;
  rate: number;
  volume: number;
  kind: 'audio' | 'visual';
  frameW: number;
  frameH: number;
  onAssetDimensions?: (assetId: string, w: number, h: number) => void;
}) {
  const player = useRef<HTMLMediaElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const seekRaf = useRef<number | undefined>(undefined);
  const [srcSize, setSrcSize] = useState<{ w: number; h: number }>({ w: frameW, h: frameH });

  const applyTime = useCallback(
    (t: number) => {
      const isNowActive = t >= item.start && t < item.end;
      const opacity = isNowActive ? mediaOpacityAt(item, t) : 0;
      if (boxRef.current) boxRef.current.style.opacity = String(opacity);
      if (backdropRef.current) backdropRef.current.style.opacity = String(opacity);

      const media = player.current;
      if (!media || media.readyState === 0) return;
      const targetOffset = isNowActive ? item.offset + t - item.start : item.offset;
      const clampedOffset = Number.isFinite(media.duration)
        ? Math.max(0, Math.min(media.duration - 0.01, targetOffset))
        : Math.max(0, targetOffset);

      media.playbackRate = rate;
      const gain = kind === 'audio' && isNowActive ? mediaGainAt(item, t) : 0;
      media.volume = Math.max(0, Math.min(1, volume * gain));

      if (playing && isNowActive) {
        if (Math.abs(media.currentTime - clampedOffset) > 0.15) media.currentTime = clampedOffset;
        if (media.paused) void media.play().catch(() => {});
      } else {
        if (!media.paused) media.pause();
        if (Math.abs(media.currentTime - clampedOffset) > 0.015) {
          if (seekRaf.current !== undefined) cancelAnimationFrame(seekRaf.current);
          seekRaf.current = requestAnimationFrame(() => {
            seekRaf.current = undefined;
            if (player.current && Math.abs(player.current.currentTime - clampedOffset) > 0.015) {
              player.current.currentTime = clampedOffset;
            }
          });
        }
      }
    },
    [item, kind, playing, rate, volume],
  );

  useEffect(() => {
    applyTime(timeSub.get());
    return timeSub.subscribe(applyTime);
  }, [applyTime, timeSub]);

  useEffect(() => {
    const media = player.current as VideoFrameCallback | null;
    if (!media || !playing || !active || !media.requestVideoFrameCallback) return;
    let handle = 0;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const t = timeSub.get();
      const targetOffset = item.offset + t - item.start;
      if (media.readyState > 0 && Math.abs(media.currentTime - targetOffset) > 0.15) {
        media.currentTime = targetOffset;
      }
      handle = media.requestVideoFrameCallback!(tick);
    };
    handle = media.requestVideoFrameCallback(tick);
    return () => {
      cancelled = true;
      media.cancelVideoFrameCallback?.(handle);
    };
  }, [active, item.offset, item.start, playing, timeSub]);

  useEffect(
    () => () => {
      if (seekRaf.current !== undefined) cancelAnimationFrame(seekRaf.current);
    },
    [],
  );

  if (kind === 'audio') {
    return <audio ref={node => { player.current = node; }} src={url} preload="auto" onLoadedMetadata={() => applyTime(timeSub.get())} />;
  }

  const safeW = Math.max(1, frameW);
  const safeH = Math.max(1, frameH);
  const geom = mediaLayerGeometry(item, safeW, safeH, srcSize.w, srcSize.h);
  const initialOpacity = active ? mediaOpacityAt(item, timeSub.get()) : 0;
  const mode = item.mode ?? 'cutaway';
  const boxStyle: CSSProperties = {
    left: (geom.dx / safeW) * 100 + '%',
    top: (geom.dy / safeH) * 100 + '%',
    width: (geom.dw / safeW) * 100 + '%',
    height: (geom.dh / safeH) * 100 + '%',
    borderRadius: geom.radius > 0 ? `${(geom.radius / Math.max(1, geom.dw)) * 100}% / ${(geom.radius / Math.max(1, geom.dh)) * 100}%` : undefined,
    transform: `${geom.rotation ? `rotate(${geom.rotation}deg) ` : ''}${geom.flipX || geom.flipY ? `scale(${geom.flipX ? -1 : 1},${geom.flipY ? -1 : 1})` : ''}`.trim() || undefined,
    opacity: initialOpacity,
    visibility: active ? 'visible' : 'hidden',
    zIndex: item.lane ?? 0,
  };
  const mediaStyle: CSSProperties = {
    width: (srcSize.w / Math.max(1, geom.sw)) * 100 + '%',
    height: (srcSize.h / Math.max(1, geom.sh)) * 100 + '%',
    left: -(geom.sx / Math.max(1, geom.sw)) * 100 + '%',
    top: -(geom.sy / Math.max(1, geom.sh)) * 100 + '%',
  };
  return (
    <>
      {mode === 'cutaway' && item.fit === 'contain' && (
        <div
          ref={backdropRef}
          className="broll-layer-backdrop"
          style={{ opacity: initialOpacity, visibility: active ? 'visible' : 'hidden', zIndex: item.lane ?? 0 }}
        />
      )}
      <div ref={boxRef} className={`broll-layer-box is-${mode}`} style={boxStyle}>
        {item.kind === 'image' ? (
          <img
            className="broll-layer-media"
            src={url}
            style={mediaStyle}
            alt=""
            onLoad={e => {
              const w = e.currentTarget.naturalWidth || safeW;
              const h = e.currentTarget.naturalHeight || safeH;
              setSrcSize({ w, h });
              onAssetDimensions?.(item.assetId, w, h);
            }}
          />
        ) : (
          <video
            className="broll-layer-media"
            ref={node => { player.current = node; }}
            src={url}
            style={mediaStyle}
            preload="auto"
            playsInline
            muted
            onLoadedMetadata={e => {
              const w = e.currentTarget.videoWidth || safeW;
              const h = e.currentTarget.videoHeight || safeH;
              setSrcSize({ w, h });
              onAssetDimensions?.(item.assetId, w, h);
              applyTime(timeSub.get());
            }}
          />
        )}
      </div>
    </>
  );
});
