'use client';

import gsap from 'gsap';
import { Flip } from 'gsap/Flip';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  AudioLines,
  Captions,
  Check,
  Download,
  FileCode2,
  FileText,
  FileVideo,
  MousePointer2,
  Type,
  Upload,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import s from './landing-how-it-works.module.css';

// Real waveform path sampled from Captionroom's /videos/finance-timing-wave.svg
const WAVEFORM_PATH =
  'M2 35v2M6 35v2M10 35v2M14 35v2M18 35v2M22 35v2M26 35v2M30 34v4M34 33v6M38 33v6M42 33v6M46 33v6M50 33v6M54 33v6M58 33v6M62 33v6M66 33v6M70 5v62M74 7v58M78 7v58M82 9v54M86 26v20M90 30v12M94 34v4M98 33v6M102 33v6M106 33v6M110 33v6M114 31v10M118 18v36M122 16v40M126 15v42M130 14v44M134 15v42M138 11v50M142 10v52M146 11v50M150 13v46M154 13v46M158 15v42M162 14v44M166 16v40M170 17v38M174 15v42M178 15v42M182 19v34M186 21v30M190 26v20M194 15v42M198 26v20M202 20v32M206 19v34M210 17v38M214 15v42M218 14v44M222 16v40M226 13v46M230 11v50M234 10v52M238 11v50M242 9v54M246 10v52M250 17v38M254 15v42M258 15v42M262 21v30M266 28v16M270 33v6M274 33v6M278 19v34M282 22v28M286 27v18M290 24v24M294 19v34M298 17v38M302 17v38M306 13v46M310 11v50M314 11v50M318 16v40M322 21v30M326 14v44M330 13v46M334 13v46M338 15v42M342 16v40M346 14v44M350 13v46M354 15v42M358 21v30M362 23v26M366 23v26M370 24v24M374 25v22M378 20v32M382 17v38M386 15v42M390 14v44M394 15v42M398 14v44M402 14v44M406 14v44M410 16v40M414 16v40M418 17v38M422 23v26M426 30v12M430 32v8M434 22v28M438 16v40M442 12v48M446 13v46M450 13v46M454 14v44M458 16v40M462 20v32M466 19v34M470 23v26M474 25v22M478 23v26M482 24v24M486 21v30M490 22v28M494 14v44M498 10v52M502 7v58M506 9v54M510 25v22M514 29v14M518 33v6M522 33v6M526 33v6M530 33v6M534 33v6M538 33v6M542 27v18M546 19v34M550 18v36M554 18v36M558 18v36M562 12v48M566 12v48M570 12v48M574 12v48M578 13v46M582 13v46M586 13v46M590 14v44M594 21v30M598 26v20M602 31v10M606 33v6M610 33v6M614 27v18M618 16v40M622 14v44M626 14v44M630 14v44M634 16v40M638 15v42';

const POSTER_SRC = '/videos/template-portrait.webp';
const POSTER_ALT = 'Creator speaking into a studio microphone in a portrait video frame';
const CLIP_NAME = 'studio-reel.mp4';
const HINDI_WORDS = ['अपना', 'घर', 'खरीदने', 'का', 'सपना'] as const;
// Real template names verified from shared/editor.ts
const STYLE_TEMPLATES = [
  { id: 'jade', label: 'Jade spotlight' },
  { id: 'glass', label: 'Liquid Glass' },
  { id: 'editorial', label: 'Editorial Word Rise' },
] as const;

const EXPORT_FORMATS = [
  { id: 'mp4', label: 'MP4', sub: 'Video', Icon: FileVideo, primary: true },
  { id: 'srt', label: 'SRT', sub: 'SubRip', Icon: FileText, primary: false },
  { id: 'vtt', label: 'WebVTT', sub: 'Web', Icon: FileCode2, primary: false },
  { id: 'ass', label: 'ASS', sub: 'Styled', Icon: FileText, primary: false },
] as const;

const STEPS = [
  { id: 'upload', title: 'Upload', Icon: Upload, detail: 'Open a video from your device in Studio.' },
  { id: 'caption', title: 'Caption', Icon: Captions, detail: 'Generate a transcript, then review wording and timing.' },
  { id: 'style', title: 'Style', Icon: Type, detail: 'Pick a template and adjust typography or emphasis.' },
  { id: 'export', title: 'Export', Icon: Download, detail: 'Save a captioned MP4 or download SRT, WebVTT or ASS.' },
] as const;

// Normalized ScrollTrigger snap stops inside the 0..1 master scroll range
const STEP_STOPS = [0.22, 0.47, 0.72, 0.97] as const;
const RING_CIRCUMFERENCE = 289; // 2 * PI * 46

function InlineThumb() {
  return (
    <div className={s.inlineThumb} aria-hidden="true">
      <img src={POSTER_SRC} alt="" width={225} height={400} loading="lazy" />
      <span className={s.sharedThumbScrim} />
    </div>
  );
}

function StepDemoContent({
  index,
  inlineThumb,
  clipPrefix,
}: {
  index: number;
  inlineThumb: boolean;
  clipPrefix: string;
}) {
  if (index === 0) {
    return (
      <div className={s.uploadWrap} data-demo="upload">
        <div className={s.dropZone} data-drop-zone>
          <span className={s.dropGlow} data-drop-glow aria-hidden="true" />
          <div className={s.dropPrompt} data-drop-prompt>
            <span className={s.dropIcon} aria-hidden="true">
              <Upload size={22} />
            </span>
            <p className={s.dropTitle}>Drop a video into Studio</p>
            <p className={s.dropHint}>MP4, MOV or WebM from your device</p>
          </div>
          <div className={s.uploadThumbSlot} data-thumb-slot="0" aria-hidden="true">
            {inlineThumb && <InlineThumb />}
          </div>
          <div className={s.uploadMeter} data-upload-meter>
            <div className={s.uploadMeterHead}>
              <span>{CLIP_NAME}</span>
              <span className={s.uploadPercent} data-upload-pct>0%</span>
            </div>
            <div className={s.uploadBarTrack}>
              <span className={s.uploadBarFill} data-upload-bar />
            </div>
          </div>
          <div className={s.uploadReady} data-upload-ready>
            <Check size={14} aria-hidden="true" />
            <span>Loaded in Studio</span>
          </div>
        </div>
        <div className={s.fileCard} data-file-card aria-hidden="true">
          <span className={s.fileIcon}>
            <FileVideo size={18} />
          </span>
          <span>
            <span className={s.fileName}>{CLIP_NAME}</span>
            <span className={s.fileMeta}>Portrait video</span>
          </span>
        </div>
      </div>
    );
  }

  if (index === 1) {
    const clipId = `${clipPrefix}-wave-clip`;
    return (
      <div className={s.captionCard} data-demo="caption">
        <div className={s.captionHeader}>
          <div className={s.captionThumbSlot} data-thumb-slot="1" aria-hidden="true">
            {inlineThumb && <InlineThumb />}
          </div>
          <div className={s.captionMeta}>
            <p className={s.captionTitle}>{CLIP_NAME}</p>
            <span className={s.captionStatus}>
              <span className={s.statusDot} aria-hidden="true" />
              Word-timed transcript
            </span>
          </div>
        </div>

        <div className={s.waveBox}>
          <svg
            className={s.waveSvg}
            viewBox="0 0 640 72"
            preserveAspectRatio="none"
            role="img"
            aria-label="Audio waveform synchronized with Hindi word chips"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x="0" y="0" width="640" height="72" data-wave-clip style={{ transformOrigin: 'left center' }} />
              </clipPath>
            </defs>
            <path d={WAVEFORM_PATH} fill="none" stroke="#252d40" strokeWidth="1.9" strokeLinecap="round" />
            <g clipPath={`url(#${clipId})`}>
              <path d={WAVEFORM_PATH} fill="none" stroke="#8fb4ff" strokeWidth="2.1" strokeLinecap="round" />
            </g>
          </svg>
          <div className={s.playheadWrap} aria-hidden="true">
            <span className={s.playhead} data-playhead />
          </div>
        </div>

        <div className={s.chipRow} role="list" aria-label="Detected Hindi words">
          {HINDI_WORDS.map((word, wordIdx) => (
            <span
              key={word}
              role="listitem"
              className={s.wordChip}
              data-word-chip={wordIdx}
              data-handles={wordIdx === 2 ? 'true' : undefined}
              data-active={wordIdx === 4 ? 'true' : undefined}
            >
              {wordIdx === 2 && <span className={s.handleLeft} data-timing-handle aria-hidden="true" />}
              <span>{word}</span>
              {wordIdx === 2 && <span className={s.handleRight} data-timing-handle aria-hidden="true" />}
            </span>
          ))}
        </div>

        <p className={s.captionHint}>Drag handles on any word to fine-tune start and end timing.</p>
      </div>
    );
  }

  if (index === 2) {
    return (
      <div className={s.styleWrap} data-demo="style" data-style-wrap>
        <div className={s.styleStage} data-thumb-slot="2">
          {inlineThumb && <InlineThumb />}
          <div className={s.styleCaptionLayer} aria-hidden="true">
            <div className={`${s.captionSample} ${s.sampleJade}`} data-sample="jade">
              {HINDI_WORDS.map((word, wordIdx) => (
                <span key={word} className={wordIdx === 2 ? s.jadeActive : undefined}>{word}</span>
              ))}
            </div>
            <div className={`${s.captionSample} ${s.sampleGlass}`} data-sample="glass">
              {HINDI_WORDS.map((word, wordIdx) => (
                <span key={word} className={wordIdx > 2 ? s.glassMuted : undefined}>{word}</span>
              ))}
            </div>
            <div className={`${s.captionSample} ${s.sampleEditorial}`} data-sample="editorial">
              {HINDI_WORDS.map((word, wordIdx) => (
                <span key={word} data-editorial-word={wordIdx}>{word}</span>
              ))}
            </div>
          </div>
        </div>

        <div className={s.templatePills} role="group" aria-label="Captionroom caption templates">
          {STYLE_TEMPLATES.map((tpl, idx) => (
            <span
              key={tpl.id}
              className={s.templatePill}
              data-template-pill={tpl.id}
              data-active={idx === 2 ? 'true' : undefined}
            >
              {tpl.label}
            </span>
          ))}
        </div>

        <MousePointer2 className={s.cursor} data-style-cursor aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className={s.exportWrap} data-demo="export" data-export-wrap>
      <div className={s.exportTop}>
        <div className={s.exportThumbSlot} data-thumb-slot="3" aria-hidden="true">
          {inlineThumb && <InlineThumb />}
        </div>
        <div className={s.exportAction}>
          <div>
            <p className={s.exportActionTitle}>{CLIP_NAME}</p>
            <p className={s.exportActionSub}>Editorial Word Rise</p>
          </div>
          <span className={s.exportButton} data-export-btn aria-hidden="true">
            <Download size={16} />
            Export video &amp; subtitles
          </span>
        </div>
      </div>

      <div className={s.exportDeck}>
        <div className={s.progressRingWrap} data-export-ring aria-hidden="true">
          <svg className={s.progressRingSvg} viewBox="0 0 116 116">
            <circle className={s.ringTrack} cx="58" cy="58" r="46" />
            <circle className={s.ringFill} data-ring-fill cx="58" cy="58" r="46" />
          </svg>
          <span className={s.ringLabel} data-export-pct>0%</span>
        </div>

        <div className={s.formatCards} aria-label="Exported formats">
          {EXPORT_FORMATS.map(({ id, label, sub, Icon, primary }, cardIdx) => (
            <div key={id} className={s.formatCard} data-format-card={cardIdx} data-primary={primary || undefined}>
              <span className={s.formatIcon} aria-hidden="true">
                <Icon size={18} />
              </span>
              <span className={s.formatName}>{label}</span>
              <span className={s.formatCheck}>
                <Check size={13} aria-hidden="true" />
                {sub}
              </span>
            </div>
          ))}
        </div>
      </div>

      <MousePointer2 className={s.cursor} data-export-cursor aria-hidden="true" />
    </div>
  );
}

function addUploadTimeline(tl: gsap.core.Timeline, scope: HTMLElement, at: number, dur: number, hasInlineThumb: boolean) {
  const dropGlow = scope.querySelector('[data-drop-glow]');
  const dropPrompt = scope.querySelector('[data-drop-prompt]');
  const fileCard = scope.querySelector('[data-file-card]');
  const meter = scope.querySelector('[data-upload-meter]');
  const bar = scope.querySelector('[data-upload-bar]');
  const pctEl = scope.querySelector('[data-upload-pct]');
  const ready = scope.querySelector('[data-upload-ready]');
  const zone = scope.querySelector('[data-drop-zone]');
  const slotThumb = hasInlineThumb ? scope.querySelector('[data-thumb-slot="0"]') : null;
  if (!dropGlow || !fileCard || !meter || !bar || !pctEl || !ready || !zone) return;

  const zoneRect = zone.getBoundingClientRect();
  const cardRect = fileCard.getBoundingClientRect();
  const dx = Math.round(zoneRect.left + zoneRect.width / 2 - (cardRect.left + cardRect.width / 2));
  const dy = Math.round(zoneRect.top + zoneRect.height * 0.42 - (cardRect.top + cardRect.height / 2));
  const proxy = { p: 0 };

  gsap.set(fileCard, { x: 0, y: 0, scale: 1, opacity: 1 });
  gsap.set(dropGlow, { opacity: 0 });
  gsap.set(dropPrompt, { opacity: 1, y: 0 });
  gsap.set(meter, { opacity: 0, y: 10 });
  gsap.set(bar, { scaleX: 0 });
  gsap.set(ready, { opacity: 0, y: 8 });
  if (slotThumb) gsap.set(slotThumb, { opacity: 0, scale: 0.92 });
  pctEl.textContent = '0%';

  tl.to(fileCard, { x: dx, y: dy, scale: 0.94, duration: dur * 0.34, ease: 'power3.out' }, at)
    .to(dropGlow, { opacity: 1, duration: dur * 0.2, ease: 'power2.out' }, at + dur * 0.14)
    .to(dropPrompt, { opacity: 0, y: -8, duration: dur * 0.16, ease: 'power2.out' }, at + dur * 0.24)
    .to(meter, { opacity: 1, y: 0, duration: dur * 0.16, ease: 'power3.out' }, at + dur * 0.26)
    .to(bar, { scaleX: 1, duration: dur * 0.44, ease: 'none' }, at + dur * 0.30)
    .to(proxy, {
      p: 100,
      duration: dur * 0.44,
      ease: 'none',
      onUpdate: () => {
        pctEl.textContent = `${Math.round(proxy.p)}%`;
      },
    }, at + dur * 0.30)
    .to([fileCard, meter], { opacity: 0, y: -6, duration: dur * 0.14, ease: 'power2.out' }, at + dur * 0.76)
    .to(ready, { opacity: 1, y: 0, duration: dur * 0.16, ease: 'power3.out' }, at + dur * 0.84);
  if (slotThumb) {
    tl.to(slotThumb, { opacity: 1, scale: 1, duration: dur * 0.18, ease: 'power3.out' }, at + dur * 0.76);
  }
}

function addCaptionTimeline(tl: gsap.core.Timeline, scope: HTMLElement, at: number, dur: number) {
  const waveClip = scope.querySelector('[data-wave-clip]');
  const playhead = scope.querySelector('[data-playhead]');
  const playheadWrap = playhead?.parentElement;
  const chips = Array.from(scope.querySelectorAll<HTMLElement>('[data-word-chip]'));
  const handles = scope.querySelectorAll('[data-timing-handle]');
  if (!waveClip || !playhead || !playheadWrap || !chips.length) return;

  const travel = Math.max(0, playheadWrap.getBoundingClientRect().width - 2);
  gsap.set(waveClip, { scaleX: 0 });
  gsap.set(playhead, { x: 0 });
  gsap.set(chips, { opacity: 0, y: 10 });
  gsap.set(handles, { opacity: 0 });

  const setActiveChip = (idx: number) => {
    chips.forEach((chip, i) => {
      if (i === idx) chip.dataset.active = 'true';
      else delete chip.dataset.active;
    });
  };
  setActiveChip(-1);

  const sweepProxy = { p: 0 };
  tl.to(waveClip, { scaleX: 1, duration: dur * 0.82, ease: 'none' }, at)
    .to(playhead, { x: travel, duration: dur * 0.82, ease: 'none' }, at)
    .to(sweepProxy, {
      p: 1,
      duration: dur * 0.82,
      ease: 'none',
      onUpdate: () => {
        const idx = sweepProxy.p < 0.08 ? -1 : Math.min(chips.length - 1, Math.floor((sweepProxy.p - 0.08) / 0.18));
        setActiveChip(idx);
      },
    }, at);

  chips.forEach((chip, idx) => {
    tl.to(
      chip,
      { opacity: 1, y: 0, duration: dur * 0.18, ease: 'power3.out' },
      at + dur * (0.08 + idx * 0.14),
    );
  });

  tl.to(handles, { opacity: 1, duration: dur * 0.16, ease: 'power2.out' }, at + dur * 0.44);
}

function addStyleTimeline(tl: gsap.core.Timeline, scope: HTMLElement, at: number, dur: number) {
  const wrap = scope.querySelector<HTMLElement>('[data-style-wrap]');
  const cursor = scope.querySelector<HTMLElement>('[data-style-cursor]');
  const pills = Array.from(scope.querySelectorAll<HTMLElement>('[data-template-pill]'));
  const jade = scope.querySelector<HTMLElement>('[data-sample="jade"]');
  const glass = scope.querySelector<HTMLElement>('[data-sample="glass"]');
  const editorial = scope.querySelector<HTMLElement>('[data-sample="editorial"]');
  const editorialWords = Array.from(scope.querySelectorAll<HTMLElement>('[data-editorial-word]'));
  if (!wrap || !cursor || pills.length < 3 || !jade || !glass || !editorial) return;

  const wrapRect = wrap.getBoundingClientRect();
  const centerOf = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.left + r.width * 0.52 - wrapRect.left),
      y: Math.round(r.top + r.height * 0.62 - wrapRect.top),
    };
  };
  const p0 = centerOf(pills[0]);
  const p1 = centerOf(pills[1]);
  const p2 = centerOf(pills[2]);

  const setActivePill = (activeId: string) => {
    pills.forEach(pill => {
      if (pill.dataset.templatePill === activeId) pill.dataset.active = 'true';
      else delete pill.dataset.active;
    });
  };

  gsap.set(cursor, { x: p0.x - 28, y: p0.y + 34, opacity: 0, scale: 1 });
  gsap.set([jade, glass, editorial], { opacity: 0, y: 12 });
  gsap.set(editorialWords, { opacity: 0, y: 12 });
  setActivePill('');

  const proxy = { t: 0 };
  tl.to(proxy, {
    t: 1,
    duration: dur,
    ease: 'none',
    onUpdate: () => {
      if (proxy.t < 0.14) setActivePill('');
      else if (proxy.t < 0.44) setActivePill('jade');
      else if (proxy.t < 0.72) setActivePill('glass');
      else setActivePill('editorial');
    },
  }, at)
    // Pick Jade spotlight
    .to(cursor, { x: p0.x, y: p0.y, opacity: 1, duration: dur * 0.14, ease: 'power3.out' }, at + dur * 0.02)
    .to(cursor, { scale: 0.86, duration: dur * 0.04, ease: 'power2.out' }, at + dur * 0.16)
    .to(cursor, { scale: 1, duration: dur * 0.05, ease: 'power2.out' }, at + dur * 0.20)
    .to(jade, { opacity: 1, y: 0, duration: dur * 0.12, ease: 'power3.out' }, at + dur * 0.18)
    // Pick Liquid Glass
    .to(cursor, { x: p1.x, y: p1.y, duration: dur * 0.14, ease: 'power3.out' }, at + dur * 0.30)
    .to(cursor, { scale: 0.86, duration: dur * 0.04, ease: 'power2.out' }, at + dur * 0.44)
    .to(cursor, { scale: 1, duration: dur * 0.05, ease: 'power2.out' }, at + dur * 0.48)
    .to(jade, { opacity: 0, y: -8, duration: dur * 0.08, ease: 'power2.out' }, at + dur * 0.43)
    .to(glass, { opacity: 1, y: 0, duration: dur * 0.12, ease: 'power3.out' }, at + dur * 0.45)
    // Pick Editorial Word Rise
    .to(cursor, { x: p2.x, y: p2.y, duration: dur * 0.14, ease: 'power3.out' }, at + dur * 0.58)
    .to(cursor, { scale: 0.86, duration: dur * 0.04, ease: 'power2.out' }, at + dur * 0.72)
    .to(cursor, { scale: 1, duration: dur * 0.05, ease: 'power2.out' }, at + dur * 0.76)
    .to(glass, { opacity: 0, y: -8, duration: dur * 0.08, ease: 'power2.out' }, at + dur * 0.71)
    .to(editorial, { opacity: 1, y: 0, duration: dur * 0.08, ease: 'power2.out' }, at + dur * 0.73)
    .to(
      editorialWords,
      { opacity: 1, y: 0, duration: dur * 0.14, stagger: dur * 0.025, ease: 'power3.out' },
      at + dur * 0.73,
    )
    .to(cursor, { opacity: 0, duration: dur * 0.1, ease: 'power2.out' }, at + dur * 0.90);
}

function addExportTimeline(
  tl: gsap.core.Timeline,
  scope: HTMLElement,
  at: number,
  dur: number,
  isMobile: boolean,
) {
  const wrap = scope.querySelector<HTMLElement>('[data-export-wrap]');
  const btn = scope.querySelector<HTMLElement>('[data-export-btn]');
  const cursor = scope.querySelector<HTMLElement>('[data-export-cursor]');
  const ringWrap = scope.querySelector<HTMLElement>('[data-export-ring]');
  const ringFill = scope.querySelector<SVGCircleElement>('[data-ring-fill]');
  const pctEl = scope.querySelector<HTMLElement>('[data-export-pct]');
  const cards = Array.from(scope.querySelectorAll<HTMLElement>('[data-format-card]'));
  if (!wrap || !btn || !cursor || !ringWrap || !ringFill || !pctEl || cards.length < 4) return;

  const wrapRect = wrap.getBoundingClientRect();
  const btnRect = btn.getBoundingClientRect();
  const bx = Math.round(btnRect.left + btnRect.width * 0.52 - wrapRect.left);
  const by = Math.round(btnRect.top + btnRect.height * 0.56 - wrapRect.top);
  const proxy = { p: 0 };

  gsap.set(cursor, { x: bx + 42, y: by + 34, opacity: 0, scale: 1 });
  gsap.set(btn, { scale: 1 });
  gsap.set(ringWrap, { opacity: 0, scale: 0.9 });
  gsap.set(ringFill, { strokeDashoffset: RING_CIRCUMFERENCE });
  gsap.set(cards, { opacity: 0, x: 0, y: 18, rotation: 0, scale: 0.88 });
  pctEl.textContent = '0%';

  tl.to(cursor, { x: bx, y: by, opacity: 1, duration: dur * 0.14, ease: 'power3.out' }, at)
    .to([cursor, btn], { scale: 0.94, duration: dur * 0.05, ease: 'power2.out' }, at + dur * 0.14)
    .to([cursor, btn], { scale: 1, duration: dur * 0.06, ease: 'power2.out' }, at + dur * 0.19)
    .to(cursor, { opacity: 0, duration: dur * 0.08, ease: 'power2.out' }, at + dur * 0.25)
    .to(ringWrap, { opacity: 1, scale: 1, duration: dur * 0.12, ease: 'power3.out' }, at + dur * 0.22)
    .to(ringFill, { strokeDashoffset: 0, duration: dur * 0.34, ease: 'none' }, at + dur * 0.24)
    .to(proxy, {
      p: 100,
      duration: dur * 0.34,
      ease: 'none',
      onUpdate: () => {
        pctEl.textContent = `${Math.round(proxy.p)}%`;
      },
    }, at + dur * 0.24)
    .to(ringWrap, { opacity: 0, scale: 0.92, duration: dur * 0.10, ease: 'power2.out' }, at + dur * 0.60);

  if (isMobile) {
    tl.to(
      cards,
      { opacity: 1, x: 0, y: 0, rotation: 0, scale: 1, duration: dur * 0.24, stagger: dur * 0.04, ease: 'power3.out' },
      at + dur * 0.64,
    );
  } else {
    const rowWidth = cards[0].parentElement?.getBoundingClientRect().width || 440;
    const cardWidth = cards[0].getBoundingClientRect().width || 116;
    const maxSpread = Math.min(174, Math.max(82, (rowWidth - cardWidth) / 2 - 4));
    const fan = [
      { x: Math.round(-maxSpread), y: 12, rotation: -6 },
      { x: Math.round(-maxSpread * 0.34), y: -6, rotation: -2 },
      { x: Math.round(maxSpread * 0.34), y: -6, rotation: 2 },
      { x: Math.round(maxSpread), y: 12, rotation: 6 },
    ];
    cards.forEach((card, idx) => {
      tl.to(
        card,
        {
          opacity: 1,
          x: fan[idx].x,
          y: fan[idx].y,
          rotation: fan[idx].rotation,
          scale: 1,
          duration: dur * 0.28,
          ease: 'power3.out',
        },
        at + dur * (0.64 + idx * 0.045),
      );
    });
  }
}

export function LandingSteps() {
  const sectionRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const sharedThumbRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<ScrollTrigger | null>(null);
  const desktopPanelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mobileDemoRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stepButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const stepFillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const clipBaseId = useId().replace(/:/g, '');

  const [active, setActive] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    const list = listRef.current;
    const viewport = viewportRef.current;
    const thumb = sharedThumbRef.current;
    if (!section || !list) return;

    gsap.registerPlugin(ScrollTrigger, Flip);
    const mm = gsap.matchMedia();

    const measureRail = () => {
      const nodes = Array.from(list.querySelectorAll<HTMLElement>('[data-hiw-node]'));
      if (nodes.length < 2) return;
      const listTop = list.getBoundingClientRect().top;
      const first = nodes[0].getBoundingClientRect();
      const last = nodes[nodes.length - 1].getBoundingClientRect();
      const startY = first.top + first.height / 2 - listTop;
      const endY = last.top + last.height / 2 - listTop;
      list.style.setProperty('--hiw-rail-top', `${startY}px`);
      list.style.setProperty('--hiw-rail-len', `${Math.max(0, endY - startY)}px`);
    };

    const setStepProgress = (progress: number, totalDuration = 3.99) => {
      const clamped = Math.max(0, Math.min(1, progress));
      list.style.setProperty('--hiw-rail-progress', String(clamped));
      const stepIndex = clamped < 0.25 ? 0 : clamped < 0.5 ? 1 : clamped < 0.75 ? 2 : 3;
      setActive(prev => (prev === stepIndex ? prev : stepIndex));
      stepFillRefs.current.forEach((fill, idx) => {
        if (!fill) return;
        const local = Math.max(0, Math.min(1, (clamped - idx * 0.25) / 0.25));
        fill.style.transform = `scaleX(${local})`;
      });
      // Sync live numeric readouts deterministically during forward and backward scrubs
      const timelineTime = clamped * totalDuration;
      const upPctEl = desktopPanelRefs.current[0]?.querySelector('[data-upload-pct]');
      if (upPctEl) {
        const upLocal = Math.max(0, Math.min(1, (timelineTime - 0.92 * 0.30) / (0.92 * 0.44)));
        upPctEl.textContent = `${Math.round(upLocal * 100)}%`;
      }
      const expPctEl = desktopPanelRefs.current[3]?.querySelector('[data-export-pct]');
      if (expPctEl) {
        const expLocal = Math.max(0, Math.min(1, (timelineTime - (3.04 + 0.90 * 0.24)) / (0.90 * 0.34)));
        expPctEl.textContent = `${Math.round(expLocal * 100)}%`;
      }
      const captionChips = desktopPanelRefs.current[1]?.querySelectorAll<HTMLElement>('[data-word-chip]');
      if (captionChips?.length) {
        const capLocal = (timelineTime - 1.04) / (0.88 * 0.82);
        const activeWord = capLocal < 0.08 ? -1 : capLocal > 1.25 ? -1 : Math.min(captionChips.length - 1, Math.floor((capLocal - 0.08) / 0.18));
        captionChips.forEach((chip, i) => {
          if (i === activeWord) chip.dataset.active = 'true';
          else delete chip.dataset.active;
        });
      }
      const stylePills = desktopPanelRefs.current[2]?.querySelectorAll<HTMLElement>('[data-template-pill]');
      if (stylePills?.length) {
        const styleLocal = (timelineTime - 2.04) / 0.88;
        const activeId = styleLocal < 0.14 ? '' : styleLocal < 0.44 ? 'jade' : styleLocal < 0.72 ? 'glass' : 'editorial';
        stylePills.forEach(pill => {
          if (pill.dataset.templatePill === activeId) pill.dataset.active = 'true';
          else delete pill.dataset.active;
        });
      }
    };

    // Desktop (>= 768px): pinned ScrollTrigger scrub with GSAP Flip shared thumbnail
    mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      if (!viewport || !thumb) return;
      const panels = desktopPanelRefs.current.filter((el): el is HTMLDivElement => el !== null);
      if (panels.length !== 4) return;

      let tl: gsap.core.Timeline | undefined;
      let st: ScrollTrigger | undefined;
      let activeProgress = 0;

      const build = () => {
        activeProgress = st?.progress ?? activeProgress;
        tl?.kill();
        st?.kill();
        measureRail();

        // Measure all 4 thumbnail slots via GSAP Flip from thumb identity transform
        gsap.set(thumb, { x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1 });
        const slotVars = [0, 1, 2, 3].map(idx => {
          const slot = viewport.querySelector<HTMLElement>(`[data-thumb-slot="${idx}"]`);
          if (!slot) return { x: 0, y: 0, scaleX: 1, scaleY: 1 };
          return Flip.fit(thumb, slot, { scale: true, getVars: true }) as gsap.TweenVars;
        });

        tl = gsap.timeline({ paused: true });

        // Reset panels: panel 0 visible immediately at t=0
        panels.forEach((panel, idx) => {
          gsap.set(panel, { opacity: idx === 0 ? 1 : 0, y: idx === 0 ? 0 : 16 });
        });

        // Thumbnail starts gently inside Upload drop zone after upload finishes
        gsap.set(thumb, { ...slotVars[0], opacity: 0, scale: (Number(slotVars[0].scaleX) || 0.64) * 0.92 });

        // Segment 0: Upload (0.0 -> 1.0)
        addUploadTimeline(tl, panels[0], 0.0, 0.92, false);
        tl.to(
          thumb,
          { opacity: 1, scaleX: slotVars[0].scaleX, scaleY: slotVars[0].scaleY, duration: 0.16, ease: 'power3.out' },
          0.70,
        );

        // Transition 0 -> 1 + GSAP Flip carry to Caption
        tl.to(panels[0], { opacity: 0, y: -16, duration: 0.14, ease: 'power2.out' }, 0.94)
          .fromTo(panels[1], { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.18, ease: 'power3.out' }, 0.98)
          .to(thumb, { ...slotVars[1], duration: 0.28, ease: 'power3.out' }, 0.94);

        // Segment 1: Caption (1.0 -> 2.0)
        addCaptionTimeline(tl, panels[1], 1.04, 0.88);

        // Transition 1 -> 2 + GSAP Flip carry to Style 9:16 frame
        tl.to(panels[1], { opacity: 0, y: -16, duration: 0.14, ease: 'power2.out' }, 1.94)
          .fromTo(panels[2], { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.18, ease: 'power3.out' }, 1.98)
          .to(thumb, { ...slotVars[2], duration: 0.30, ease: 'power3.out' }, 1.94);

        // Segment 2: Style (2.0 -> 3.0)
        addStyleTimeline(tl, panels[2], 2.04, 0.88);

        // Transition 2 -> 3 + GSAP Flip carry to Export header
        tl.to(panels[2], { opacity: 0, y: -16, duration: 0.14, ease: 'power2.out' }, 2.94)
          .fromTo(panels[3], { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.18, ease: 'power3.out' }, 2.98)
          .to(thumb, { ...slotVars[3], duration: 0.28, ease: 'power3.out' }, 2.94);

        // Segment 3: Export (3.0 -> 4.0)
        addExportTimeline(tl, panels[3], 3.04, 0.90, false);

        tl.progress(activeProgress);

        st = ScrollTrigger.create({
          trigger: section,
          start: 'top top',
          end: '+=520%',
          pin: true,
          scrub: 1.25,
          anticipatePin: 1,
          // Refresh after preceding pinned sections (#templates at 0, #workflow at -1) reserve their scroll height.
          refreshPriority: -2,
          snap: {
            snapTo: [...STEP_STOPS],
            duration: { min: 0.5, max: 0.9 },
            delay: 0.65,
            ease: 'power1.inOut',
          },
          animation: tl,
          onUpdate: self => setStepProgress(self.progress, tl?.duration()),
          onRefresh: self => setStepProgress(self.progress, tl?.duration()),
        });
        triggerRef.current = st;
        ScrollTrigger.refresh();
        setStepProgress(st.progress, tl.duration());
      };

      build();
      const onLoad = () => ScrollTrigger.refresh();
      window.addEventListener('load', onLoad, { once: true });
      let lastWidth = viewport.getBoundingClientRect().width;
      let lastHeight = viewport.getBoundingClientRect().height;
      const ro = new ResizeObserver(() => {
        const rect = viewport.getBoundingClientRect();
        if (Math.abs(rect.width - lastWidth) < 2 && Math.abs(rect.height - lastHeight) < 2) return;
        lastWidth = rect.width;
        lastHeight = rect.height;
        build();
      });
      ro.observe(viewport);

      return () => {
        window.removeEventListener('load', onLoad);
        ro.disconnect();
        st?.kill();
        tl?.kill();
        triggerRef.current = null;
        list.removeAttribute('style');
      };
    });

    // Mobile (< 768px): no pin, each inline demo plays once on view
    mm.add('(max-width: 767px) and (prefers-reduced-motion: no-preference)', () => {
      const created: (gsap.core.Timeline | ScrollTrigger)[] = [];
      mobileDemoRefs.current.forEach((demo, idx) => {
        if (!demo) return;
        const tl = gsap.timeline({ paused: true });
        if (idx === 0) addUploadTimeline(tl, demo, 0, 1.45, true);
        else if (idx === 1) addCaptionTimeline(tl, demo, 0, 1.55);
        else if (idx === 2) addStyleTimeline(tl, demo, 0, 2.2);
        else addExportTimeline(tl, demo, 0, 1.8, true);

        const st = ScrollTrigger.create({
          trigger: demo,
          start: 'top 82%',
          once: true,
          onEnter: () => {
            setActive(idx);
            tl.play();
          },
        });
        created.push(tl, st);
      });
      return () => {
        created.forEach(item => item.kill());
      };
    });

    // Reduced motion: show final static states cleanly without pinning
    mm.add('(prefers-reduced-motion: reduce)', () => {
      measureRail();
      setActive(3);
      return () => list.removeAttribute('style');
    });

    return () => mm.revert();
  }, []);

  function goToStep(index: number) {
    const st = triggerRef.current;
    if (st && window.innerWidth >= 768 && !reducedMotion) {
      const target = st.start + (st.end - st.start) * STEP_STOPS[index];
      window.scrollTo({ top: target, behavior: 'smooth' });
      return;
    }
    setActive(index);
    stepButtonRefs.current[index]?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }

  return (
    <section
      ref={sectionRef}
      id="how-it-works"
      className={`${s.section} ${s.pinned}`}
      aria-labelledby="how-it-works-title"
    >
      <div className={s.inner}>
        <div className={s.left}>
          <AudioLines className={s.eyebrowIcon} size={26} aria-hidden="true" />
          <h2 id="how-it-works-title" className={s.heading}>How it works</h2>
          <p className={s.lead}>From your first cut to a captioned export.</p>

          <ol ref={listRef} className={s.steps}>
            <span className={s.railTrack} aria-hidden="true" />
            <span className={s.railFill} aria-hidden="true" />
            {STEPS.map(({ id, title, Icon, detail }, index) => {
              const state = reducedMotion
                ? 'done'
                : index === active
                  ? 'active'
                  : index < active
                    ? 'done'
                    : 'upcoming';
              return (
                <li key={id} className={s.stepItem} data-state={state}>
                  <span className={s.node} data-hiw-node aria-hidden="true">
                    <span className={s.nodeIcon}><Icon size={18} /></span>
                    <span className={s.nodeCheck}><Check size={18} /></span>
                  </span>
                  <div className={s.stepCardColumn}>
                    <button
                      ref={el => { stepButtonRefs.current[index] = el; }}
                      type="button"
                      className={s.stepButton}
                      aria-current={index === active ? 'step' : undefined}
                      onClick={() => goToStep(index)}
                    >
                      <span className={s.stepTitle}>{title}</span>
                      <span className={s.stepDetail}>{detail}</span>
                      <span className={s.stepProgressTrack} aria-hidden="true">
                        <span
                          ref={el => { stepFillRefs.current[index] = el; }}
                          className={s.stepProgressFill}
                        />
                      </span>
                    </button>

                    <div
                      ref={el => { mobileDemoRefs.current[index] = el; }}
                      className={s.mobileDemo}
                      aria-hidden="true"
                    >
                      <StepDemoContent
                        index={index}
                        inlineThumb
                        clipPrefix={`${clipBaseId}-m${index}`}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className={s.right}>
          <div className={s.stage} role="region" aria-label="Interactive walkthrough preview">
            <div className={s.stageChrome}>
              <span className={s.chromeLeft}>
                <AudioLines className={s.chromeIcon} size={17} aria-hidden="true" />
                <span>{CLIP_NAME}</span>
              </span>
              <span className={s.chromeStep}>
                {`Step ${active + 1} of ${STEPS.length} · ${STEPS[active].title}`}
              </span>
            </div>

            <div ref={viewportRef} className={s.stageViewport}>
              {/* One continuous project thumbnail carried across steps 1→4 via GSAP Flip */}
              <div ref={sharedThumbRef} className={s.sharedThumb} data-hiw-thumb aria-hidden="true">
                <img src={POSTER_SRC} alt={POSTER_ALT} width={225} height={400} />
                <span className={s.sharedThumbScrim} />
              </div>

              {STEPS.map((step, index) => (
                <div
                  key={step.id}
                  ref={el => { desktopPanelRefs.current[index] = el; }}
                  className={s.stagePanel}
                  data-stage-panel={index}
                  data-visible={reducedMotion || index === active ? 'true' : 'false'}
                >
                  <StepDemoContent
                    index={index}
                    inlineThumb={reducedMotion}
                    clipPrefix={`${clipBaseId}-d${index}`}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
