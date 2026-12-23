import { NextResponse } from 'next/server';
import {
  parseYouTubeVideoId,
  suggestClipsFromTranscript,
  type ClipperTranscriptLang,
  type TranscriptCue,
  type YouTubeClipperPayload,
} from '../../../../../shared/clipper';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FETCH_TIMEOUT_MS = 6500;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface OEmbedResponse {
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
}

interface Json3Event {
  tStartMs?: number;
  dDurationMs?: number;
  segs?: Array<{ utf8?: string }>;
}

interface CaptionTrackInfo {
  baseUrl?: string;
  languageCode?: string;
  kind?: string;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function extractBalancedJson(source: string, anchor: string): string | null {
  const startIdx = source.indexOf(anchor);
  if (startIdx < 0) return null;
  const braceStart = source.indexOf('{', startIdx + anchor.length);
  if (braceStart < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = braceStart; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) return source.slice(braceStart, i + 1);
    }
  }
  return null;
}

function normalizeLangPref(raw: unknown): ClipperTranscriptLang {
  if (raw === 'en' || raw === 'hi' || raw === 'auto') return raw;
  return 'auto';
}

function pickCaptionTrack(
  tracks: CaptionTrackInfo[],
  langPref: ClipperTranscriptLang,
): CaptionTrackInfo | undefined {
  const valid = tracks.filter(t => typeof t.baseUrl === 'string' && t.baseUrl.startsWith('https://'));
  if (!valid.length) return undefined;

  const preferredLangs =
    langPref === 'en'
      ? ['en', 'en-IN', 'en-US', 'en-GB', 'hi']
      : langPref === 'hi'
        ? ['hi', 'en', 'en-IN', 'en-US', 'en-GB']
        : ['en', 'en-IN', 'en-US', 'en-GB', 'hi'];

  for (const lang of preferredLangs) {
    const exact = valid.find(t => t.languageCode === lang && t.kind !== 'asr');
    if (exact) return exact;
  }
  for (const lang of preferredLangs) {
    const prefix = valid.find(t => t.languageCode?.startsWith(lang));
    if (prefix) return prefix;
  }
  return valid[0];
}

function parseJson3Cues(payload: { events?: Json3Event[] }): TranscriptCue[] {
  const events = Array.isArray(payload?.events) ? payload.events : [];
  const cues: TranscriptCue[] = [];
  for (const event of events) {
    if (typeof event.tStartMs !== 'number' || !Array.isArray(event.segs)) continue;
    const raw = event.segs.map(seg => seg.utf8 ?? '').join('');
    const text = decodeHtmlEntities(raw).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const start = Number((event.tStartMs / 1000).toFixed(3));
    const dur = Math.max(0.4, (event.dDurationMs ?? 2400) / 1000);
    const end = Number((start + dur).toFixed(3));
    cues.push({ start, end, text });
  }
  return cues;
}

async function fetchSupadataTranscript(
  videoId: string,
  langPref: ClipperTranscriptLang,
): Promise<{ cues: TranscriptCue[]; language?: string }> {
  const apiKey = process.env.SUPADATA_API_KEY?.trim();
  if (!apiKey) return { cues: [] };
  try {
    const url = new URL('https://api.supadata.ai/v1/youtube/transcript');
    url.searchParams.set('videoId', videoId);
    if (langPref !== 'auto') url.searchParams.set('lang', langPref);
    const res = await fetch(url.toString(), {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return { cues: [] };
    const data = (await res.json()) as {
      lang?: string;
      content?: Array<{ offset?: number; duration?: number; text?: string }>;
    };
    if (!Array.isArray(data?.content)) return { cues: [] };
    const cues = data.content
      .filter(item => typeof item.text === 'string' && item.text.trim())
      .map(item => {
        const start = Number(((item.offset ?? 0) / 1000).toFixed(3));
        const dur = Math.max(0.4, (item.duration ?? 2400) / 1000);
        return {
          start,
          end: Number((start + dur).toFixed(3)),
          text: decodeHtmlEntities(item.text!.replace(/\s+/g, ' ').trim()),
        };
      });
    return { cues, language: data.lang };
  } catch {
    return { cues: [] };
  }
}

async function fetchInnerTubeData(
  videoId: string,
  langPref: ClipperTranscriptLang,
): Promise<{ duration: number | null; cues: TranscriptCue[]; language?: string; availableLanguages: string[] }> {
  let duration: number | null = null;
  let availableLanguages: string[] = [];
  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)',
      },
      body: JSON.stringify({
        videoId,
        context: {
          client: {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
            hl: langPref === 'hi' ? 'hi' : 'en',
            gl: 'IN',
          },
        },
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return { duration: null, cues: [], availableLanguages };
    const parsed = (await res.json()) as {
      videoDetails?: { lengthSeconds?: string };
      captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: CaptionTrackInfo[] } };
    };
    const lengthSec = Number(parsed.videoDetails?.lengthSeconds);
    duration = Number.isFinite(lengthSec) && lengthSec > 0 ? lengthSec : null;

    const tracks = parsed.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
    availableLanguages = [...new Set(tracks.map(t => t.languageCode).filter((l): l is string => Boolean(l)))];
    const track = pickCaptionTrack(tracks, langPref);
    if (!track?.baseUrl) return { duration, cues: [], availableLanguages };

    const timedUrl = new URL(track.baseUrl);
    timedUrl.searchParams.set('fmt', 'json3');
    const captionRes = await fetch(timedUrl.toString(), {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!captionRes.ok) return { duration, cues: [], availableLanguages };
    const text = await captionRes.text();
    if (!text.trim()) return { duration, cues: [], availableLanguages };
    const json3 = JSON.parse(text) as { events?: Json3Event[] };
    return { duration, cues: parseJson3Cues(json3), language: track.languageCode, availableLanguages };
  } catch {
    return { duration, cues: [], availableLanguages };
  }
}

async function fetchWatchPageData(
  videoId: string,
  langPref: ClipperTranscriptLang,
): Promise<{ duration: number | null; cues: TranscriptCue[]; language?: string; availableLanguages: string[] }> {
  let duration: number | null = null;
  let availableLanguages: string[] = [];
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'en-IN,en;q=0.9,hi;q=0.8',
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return { duration: null, cues: [], availableLanguages };
    const html = await res.text();
    const jsonText =
      extractBalancedJson(html, 'var ytInitialPlayerResponse =') ??
      extractBalancedJson(html, 'ytInitialPlayerResponse =');
    if (!jsonText) return { duration: null, cues: [], availableLanguages };

    const parsed = JSON.parse(jsonText) as {
      videoDetails?: { lengthSeconds?: string };
      captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: CaptionTrackInfo[] } };
    };
    const lengthSec = Number(parsed.videoDetails?.lengthSeconds);
    duration = Number.isFinite(lengthSec) && lengthSec > 0 ? lengthSec : null;

    const tracks = parsed.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
    availableLanguages = [...new Set(tracks.map(t => t.languageCode).filter((l): l is string => Boolean(l)))];
    const track = pickCaptionTrack(tracks, langPref);
    if (!track?.baseUrl) return { duration, cues: [], availableLanguages };

    const timedUrl = new URL(track.baseUrl);
    timedUrl.searchParams.set('fmt', 'json3');
    const captionRes = await fetch(timedUrl.toString(), {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!captionRes.ok) return { duration, cues: [], availableLanguages };
    const text = await captionRes.text();
    if (!text.trim()) return { duration, cues: [], availableLanguages };
    const json3 = JSON.parse(text) as { events?: Json3Event[] };
    return { duration, cues: parseJson3Cues(json3), language: track.languageCode, availableLanguages };
  } catch {
    return { duration, cues: [], availableLanguages };
  }
}

async function handleYouTubeLookup(urlInput: string, langPref: ClipperTranscriptLang) {
  const videoId = parseYouTubeVideoId(urlInput);
  if (!videoId) {
    return NextResponse.json({ error: 'Enter a valid YouTube link or 11-character video ID.' }, { status: 400 });
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const [oembed, innerTube, supadata] = await Promise.all([
    fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
      .then(r => (r.ok ? (r.json() as Promise<OEmbedResponse>) : null))
      .catch(() => null),
    fetchInnerTubeData(videoId, langPref),
    fetchSupadataTranscript(videoId, langPref),
  ]);

  let cues = supadata.cues.length ? supadata.cues : innerTube.cues;
  let transcriptLanguage = supadata.cues.length ? supadata.language : innerTube.language;
  let duration = innerTube.duration;
  let availableLanguages = innerTube.availableLanguages;

  if (!cues.length || !duration) {
    const watchData = await fetchWatchPageData(videoId, langPref);
    if (!cues.length && watchData.cues.length) {
      cues = watchData.cues;
      transcriptLanguage = watchData.language;
    }
    if (!duration && watchData.duration) duration = watchData.duration;
    if (!availableLanguages.length && watchData.availableLanguages.length) {
      availableLanguages = watchData.availableLanguages;
    }
  }

  const derivedDuration =
    duration ?? (cues.length ? Math.ceil(cues[cues.length - 1].end) : null);
  const clips = cues.length ? suggestClipsFromTranscript(cues, derivedDuration, 5) : [];

  const payload: YouTubeClipperPayload = {
    videoId,
    title: oembed?.title || `YouTube video (${videoId})`,
    author: oembed?.author_name || 'YouTube',
    thumbnailUrl: oembed?.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    duration: derivedDuration,
    transcriptAvailable: cues.length > 0,
    ...(transcriptLanguage ? { transcriptLanguage } : {}),
    ...(availableLanguages.length ? { availableLanguages } : {}),
    cues,
    clips,
    ...(cues.length === 0
      ? { note: 'Transcript unavailable for this video. Set start and end manually on the trim timeline.' }
      : {}),
  };

  return NextResponse.json(payload, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { url?: unknown; lang?: unknown } | null;
    if (!body || typeof body.url !== 'string') {
      return NextResponse.json({ error: 'Provide a YouTube link.' }, { status: 400 });
    }
    return await handleYouTubeLookup(body.url, normalizeLangPref(body.lang));
  } catch {
    return NextResponse.json({ error: 'Could not inspect this YouTube link right now.' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const url = searchParams.get('url') ?? '';
  const lang = normalizeLangPref(searchParams.get('lang'));
  return await handleYouTubeLookup(url, lang);
}
