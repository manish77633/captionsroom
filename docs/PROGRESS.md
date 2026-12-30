# Progress

## Mobile filter and effects categories

- Moved the category buttons into an icon rail to the left of both galleries on mobile. Desktop keeps the horizontal category bar. Edge verified both rails at 390 px, category switching, and the desktop MP4 export. Both mobile rails use flat icon labels and the bottom bar’s 46 px touch targets, verified in Edge. TypeScript and 245 unit tests passed.

## Timed video effects

- Effect cards automatically loop their preset on the shared source thumbnail. Edge verified simultaneous looping in the Light category and the existing MP4 export.

- Added 16 presets in an Effects tab on desktop and mobile. Effects apply to the source video at the playhead, appear in timeline tracks above the video, and support moving, trimming, intensity changes, and removal. Filter and effect cards share one captured source frame across seeks and tab changes.
- Edge verified thumbnail reuse, the Effects track, persisted settings, and the Soft Dim timing in preview and decoded browser MP4 alongside an existing video grade and Liquid Glass captions.

## Editor error notices

- Updated the editor and export notices with a warning icon, clearer typography, and a compact dismiss control where available. Service-unavailable notices include retry guidance. TypeScript passed and Edge verified the dismissible notice at 1440 and 390 px.

## Source-frame video filters

- Replaced the mobile Animation shortcut with Filters. Caption motion and word edits remain available from Text, and desktop Animation remains available. Video retains transform, crop, and compositing controls.
- Filters groups 54 distinct looks into five categories, with an All tab. Edge verified the full gallery and a newly added live grade on mobile. The cards reuse a frame captured from the current source video. Existing shared grading applies the selected look in preview and export.
- TypeScript passed. Edge verified the mobile shortcuts, thumbnail, and Text Motion. A browser export test verified that two looks use the same uploaded frame and the selected monochrome grade appears in the decoded MP4.

## Mobile-only Text rail

- Scoped the vertical icon rail and card styling to mobile widths. Edge verified horizontal desktop tabs at 1440 px and the mobile icon rail at 390 px. Verified white labels and tab text in the mobile dark theme.

## Text rail icons and styling

- Added distinct icons, an active accent, and subtle section-header tints to the Text inspector. Edge verified the rail at 1440 and 390 px, with no horizontal overflow.

## Compact template editing cards

- Text categories sit in a compact left rail with light labels. Existing font, color, effect, and layout controls appear in the right column. Hero and small-text typography have separate cards, sliders use a full row, and Colors shows a preview of the selected gradient. Edge verified the layout and controls at 1440 and 390 px.

## Text inspector categories

- The Text inspector uses a compact top strip for Fonts, Layout, Colors, Effects, Motion, and Words. Existing controls retain their preview and export behavior. Edge verified Gold Stack tab visibility on desktop and mobile, and Rising Words controls and reset passed. Kept the category strip in the scrolling inspector so the desktop grid cannot stretch it. Edge measured a 40 px strip with visible controls at 1440 and 390 px.

## Compact mobile caption actions

- Text groups Add, Split, and Merge in one row and moves preset management into the menu beside Apply styles to. Templates opens directly into the gallery. Edge verified preset reset, a single action row, and the gallery without preset controls at 390 px.

## Compact editor library and timeline

- Kept Export and Delete on the same preview toolbar row at the resize limit. Edge verified the icon-only Export control with no overflow at 330 px of toolbar width.

- Moved the expanded desktop preview to the right of the captions panel. Edge verified the full-width timeline below it and the hidden template category scrollbar.
- Aligned the expanded captions column with its resize handle limits. Edge verified the preview could shrink from 729 px to 190 px at a 1440 px viewport.

- Put regular font controls at the top of Text and surfaced Hero Stack's two font selectors. Hero Stack dropdowns now receive option elements that the shared picker can read, including installed custom fonts.
- Replaced the template filter block with category chips, search across built-in and motion templates, adaptive thumbnail sizing and collapsible preset actions. Existing Admin ordering, scope, import and sharing remain available.
- Added compact timeline editing, fit and track size controls, playhead snapping and supported export frame-rate shortcuts. The expanded timeline spans the full editor width beneath preview and side panels. The track menu uses the existing caption, effects, audio and video/image tools.
- Brave verified font changes, category search, word insertion and undo, full-width geometry and SRT export at 1440 and 390 px. A signed-in 8-second project generated real browser-audio captions and downloaded a captioned AVC/AAC MP4 without FFmpeg.

## Gold Stack caption template (2026-12-30)

- Added **Gold Stack** on the shared Hero Stack engine ([hero-stack.ts](file:///d:/kalakar/shared/hero-stack.ts), [editor.ts](file:///d:/kalakar/shared/editor.ts), [hero-stack-controls.tsx](file:///d:/kalakar/frontend/app/editor/hero-stack-controls.tsx)) without duplicating code or changing other templates.
- Defaults: staggered two-tier uppercase layout (up to 4 words/line; short cues use only the centered white top line; two-line cues shift top right `+1.8%` and bottom left `-1.8%` width, computed once per cue with zero word shift) — top line in `Inter 700` white (`3.4%` width, `-0.01em` tracking), bottom line in `Inter 800` (`4.5%` width, `-0.01em` tracking, continuous whole-line horizontal gradient `#D89A1E → #F5F06A`), very tight line gap (`-0.04em`), soft dark shadow, no glow, `200 ms` ease-out word-by-word rise (`0.25×` font size), hard-cut exit.
- Extended the shared Hero Stack schema and inspector with `lineStagger` (`-15%..15%`), `tiers.shortLine` (`'hero' | 'top'`), and per-line `gradientAngle` (`0–360°`) + `gradientScope` (`'word' | 'line'`), baking each word's slice of a whole-line gradient into `HeroStackSpriteCache` so animating and settled frames reuse cached sprites with zero re-rasterization.
- Verified: `npm run check`, scoped `eslint`, 46 unit tests (`36` in [hero-stack.test.ts](file:///d:/kalakar/shared/hero-stack.test.ts) + `10` in [template-rendering.test.ts](file:///d:/kalakar/shared/template-rendering.test.ts), covering 9:16 & 16:9 fit, short top-only cue, line stagger, whole-line gradient span, Hindi Devanagari shaping, and settled-frame sprite cache hits), and live Chrome verification ([gold-stack.spec.ts](file:///d:/kalakar/frontend/tests/gold-stack.spec.ts)) on a 4 s `1280×720` 30 fps High clip: preview/export matched within `0.06%–0.30%` centroid delta across 2-line staggered English (`WILL NOT BE ABLE / TO GO FAR`), top-only short cue (`AND THAT WALL`), hard cut, and Hindi Devanagari (`जब तक तुम्हारे पास / अंदरूनी ज्ञान नहीं`), with confirmed whole-line left-to-right gold gradient (`leftAvgG 168 → rightAvgG 239–241`); export completed in **6.78 s** (`6,776 ms`).

- Main handoff recheck: TypeScript and 245 Vitest tests passed (4 skipped). The Gold Stack browser parity check passed again, with a 2.71 s export on the same 4-second fixture. See [machine setup](../README-SETUP.md) for the handoff.

## Compact editor typography (2026-12-30)

- Reduced the weight of editor controls and caption-list words, and tightened dropdown typography and desktop option rows. Edge verified caption row weight, dropdown sizing, and playback speed selection. Caption rendering and export settings are outside the CSS scope.

## Compact caption editor tools (2026-12-30)

- Compact inspector styling and direct Text, Templates, Video, Audio, Speed, and Animation navigation. The Video tool opens the existing Clipper trim workspace. Speed uses the existing preview and export controls.
- Hero templates have six one-click three-color gradients with a still mode and three animation speeds. The shared Canvas renderer clips the gradient to cached glyph masks and uses the render timestamp in preview and MP4 export.
- TypeScript passed. Edge verified the inspector tools, palette application, 60 fps Hero preview/export parity with the Lagoon palette, video grading export, and the generation-to-export flow with a transcription fixture. Live speech provider calls were outside this UI check.

## Responsive template gallery (2026-12-30)

- Template cards use the available panel width to set their column count and render previews at a wider 5:6 ratio. Edge verified one, two, three, and five columns at 250, 360, 610, and 830 px, plus row-aware keyboard navigation. Reduced the card minimum width to 120 px. Edge verified four columns at 610 px and six at 830 px.

## Template selection and Text controls (2026-12-30)

- The Templates gallery applies presets and keeps the gallery visible. The Text tab contains preset-specific controls, reset and removal actions, caption wording, and playback layout. This applies to built-in, saved, and motion-template galleries.
- TypeScript passed. Edge verified that Purple Shimmer stays selected when switching between Templates and Text, with its controls visible only in Text. Rising Words desktop and mobile settings and Ribbon Trace ink controls also passed.

## Red Neon caption template (2026-12-30)

- Added **Red Neon** on the shared Hero Stack engine ([hero-stack.ts](file:///d:/kalakar/shared/hero-stack.ts), [editor.ts](file:///d:/kalakar/shared/editor.ts), [hero-stack-controls.tsx](file:///d:/kalakar/frontend/app/editor/hero-stack-controls.tsx)) without duplicating code or changing other templates.
- Defaults: centered two-tier uppercase layout (top line only on short cues, pause/punctuation split on longer cues, invariant precomputed word positions) — top line in `Bebas Neue` (`6.5%` width, `75%` max, `#FF5A5A` core, `#E10600` neon edge, 2-layer wide `#C40000` glow); second line in `Montserrat` 800 (`3%` width, `#FFFFFF` with soft white glow); tight line gap (`0.04em`); `300 ms` ease-out word-by-word rise from `0.5×` height below; hard-cut exit.
- Extended the shared Hero Stack schema and inspector with `glowLayers` (`1–3`) per line, entry `direction` (`up`/`down`/`left`/`right`), and deterministic timestamp-driven `flicker` (`enabled` off by default, `strength`, `speed`, never `Math.random`), reusing cached per-word glow sprites so animations only move and fade sprites; fixed multi-word hero spacing width in `measureHero`.
- Verified: `npm run check`, scoped `eslint`, 42 unit tests (`32` in [hero-stack.test.ts](file:///d:/kalakar/shared/hero-stack.test.ts) + `10` in [template-rendering.test.ts](file:///d:/kalakar/shared/template-rendering.test.ts), covering 9:16 & 16:9 fit, pause/punctuation splits, Hindi Devanagari fallback, deterministic flicker), and live Chrome verification ([red-neon.spec.ts](file:///d:/kalakar/frontend/tests/red-neon.spec.ts)) on a 4 s `1280×720` 30 fps High clip: preview/export matched within `0.02%`–`0.13%` centroid delta across 2-line English, top-only short cue, hard cut, and Hindi Devanagari (`हमारा / कोई प्रतिद्वंद्वी नहीं है`); crisp `#FF5A5A`/`#E10600` red edges remained clearly legible after H.264 export; export completed in **8.57 s** (`8,572 ms`, including cold first-run worker bundle in dev server).

## Serif Glow caption template (2026-12-30)

- Added **Serif Glow** on the shared Hero Stack engine ([hero-stack.ts](file:///d:/kalakar/shared/hero-stack.ts), [editor.ts](file:///d:/kalakar/shared/editor.ts), [hero-stack-controls.tsx](file:///d:/kalakar/frontend/app/editor/hero-stack-controls.tsx)) without duplicating code or changing other templates.
- Bundled `Playfair Display` variable TTFs (`400–900`, regular + italic, OFL) in `frontend/public/caption-fonts/`, loaded in [caption-fonts.css](file:///d:/kalakar/frontend/app/caption-fonts.css) and [render.worker.ts](file:///d:/kalakar/frontend/app/preview/browser-export/render.worker.ts). Defaults: Playfair Display 800 italic `#5DE6A0` hero (`6.5%` width, `75%` max, soft green glow), Inter 700 white small text (`4%` width, `-0.02em` tracking), tight negative line gap (`-0.18em` slight overlap), 330 ms 6 px→0 cross-faded blur-rise hero reveal, 180 ms 0.5× rise small words, hard-cut exit, and cached dithered radial-gradient halo (white near small words, green around hero, growing smoothly word-by-word with zero per-frame blur).
- Verified: `npm run check`, scoped `eslint`, 28 tests in [hero-stack.test.ts](file:///d:/kalakar/shared/hero-stack.test.ts) (incl. 9:16 & 16:9 fit, Hindi fallback, layouts), and live Chrome verification ([serif-glow.spec.ts](file:///d:/kalakar/frontend/tests/serif-glow.spec.ts)) on a 4 s `1280×720` 30 fps High clip: preview/export matched within `0.02%`–`0.19%` centroid delta across English, Hindi Devanagari (`प्रतिद्वंद्वी`), and hard cut; smooth H.264 radial halo (`maxHaloStep = 2`, zero banding); export completed in **2.34 s** (`2,337 ms`).

## Hero Clean and Neon Two-Tier caption templates (2026-12-30)

- Added two separate presets on Hero Stack. Hero Clean has six layout modes plus Auto, with inline fitting and an automatic stack fallback. Neon Two-Tier uses a centered two-tier layout with width, pause, punctuation and per-cue split controls.
- The Hero inspector shares typography, effects, composition and motion controls across presets. Existing presets retain their default render paths. Preview and export load the bundled font faces, shape Hindi using Noto Sans Devanagari, and reuse layout, timing and cached sprites.
- TypeScript and 28 targeted tests passed. Geometry checks fit both presets at 1080 × 1920 and 1920 × 1080. One browser test compared preview against decoded 720 × 1280 MP4 frames at 60 fps, including Latin, Hindi and the cue cut.
- Export click to download start for the 2.5-second portrait fixture was 2.01 s for Hero Clean and 1.61 s for Neon Two-Tier. Landscape verification covered layout geometry.

## Purple Shimmer, Fire Burn, and Bounce Wave caption templates (2026-12-30)

- Added three separate Hero Stack presets with shared per-line and per-word controls. Long tiers form timed display groups at their configured word limits. Per-cue split choices retain stored words and timings.
- Motion references were inspected as frames. Hero Type at 1.47–2.03 s reveals letters into fixed slots. Hero Clean at 10.75–11.00 s softens and settles the whole hero. Neon at 3.00–3.58 s reveals later words while earlier words stay anchored. Purple at 9.07–9.30 s lifts the incoming word toward settled words, moves light inside the glyphs, then fades the cue. Fire at 3.03–3.28 s opens holes and leaves bright fragments before clearing. Bounce Wave shares Fire's attached recording, so its alternating entrances and sine hold follow the written brief.
- Purple uses a cached glyph mask for the moving bands. Fire reuses a seeded texture and its cached threshold masks for the moving tint and the burn. Bounce changes the positions of cached sprites and reserves space for maximum float in both directions. Export duplicate-frame reuse is disabled during moving effects.
- Layout checks covered 1080 × 1920, 1920 × 1080 and 2160 × 3840, including Bounce Wave's full float clearance. Frame checks compared preview with decoded MP4s at 60 fps for Latin and Hindi cues, and a native 2160 × 3840 Fire Burn export checked the burn at 30 fps.
- Final 2.5-second portrait comparison at 720p/60 fps, click to download start: Neon Two-Tier 1.96 s, Purple Shimmer 1.78 s, Fire Burn 1.85 s, Bounce Wave 1.75 s. The separate 0.7-second native 4K Fire Burn export took 1.52 s. TypeScript, 56 targeted unit checks, and both browser checks passed.

## Hero Type caption template (2026-12-30)

- Added Hero Type as a separate preset on the shared Hero Stack engine. It defaults to one hero word and supports two consecutive words. Automatic lower alignment centers the lower line when the hero is narrower than 45% of the frame and right-aligns it otherwise.
- Preview and browser MP4 export load Inter from the same assets. Latin reveals slice fully shaped word sprites, and Devanagari reveals clip whole words. The shared sprite cache stores four nonzero blur levels.
- TypeScript checks passed, and Vitest reported 234 passed and 4 skipped. Two Edge browser export tests passed. The Hero Type test compared red caption pixels at six matching preview and decoded MP4 timestamps, covering the Latin reveal, a Hindi cue and the hard cut.
- A single 3-second portrait fixture at 720p and 30 fps took 2.03 s for Hero Type and 1.86 s for Hero Stack, measured from the export click to the download starting. Longer and higher-resolution exports were outside this benchmark.

## Hero Stack caption template (2026-12-30)

- Added the built-in **Hero Stack** kinetic caption template without modifying other templates, sharing a single deterministic Canvas2D layout and draw pipeline ([hero-stack.ts](file:///d:/kalakar/shared/hero-stack.ts)) between live preview ([caption-tools.tsx](file:///d:/kalakar/frontend/app/editor/caption-tools.tsx)) and browser MP4 export ([render.worker.ts](file:///d:/kalakar/frontend/app/preview/browser-export/render.worker.ts)).
- Bundled static `Montserrat` TTF faces (`400`–`900`, regular + italic, plus `Montserrat-OFL.txt`) in `frontend/public/caption-fonts/`, added `900: 'Black'` weight support in [editor.ts](file:///d:/kalakar/shared/editor.ts) and [caption-fonts.css](file:///d:/kalakar/frontend/app/caption-fonts.css), and pre-loaded `Montserrat` + `Noto Sans Devanagari` inside the export worker before computing cue layouts.
- Added full customization UI in [hero-stack-controls.tsx](file:///d:/kalakar/frontend/app/editor/hero-stack-controls.tsx) wired into [studio.tsx](file:///d:/kalakar/frontend/app/editor/studio.tsx) and [word-popover.tsx](file:///d:/kalakar/frontend/app/editor/word-popover.tsx) (separate hero/small font, weight, size, case, solid/gradient colors, outline, shadow; glow on/off, color, size, strength; X/Y position, line gap, hero width limit, upper/lower alignment; animation type/duration/strength/exit style; auto/manual/none hero word picking with click-on-video selection where manual wins; live preview, project save, custom preset save, and reset to default).
- Verified with `npm run check`, `npm run lint`, `npm test` (including 23 Hero Stack unit tests in [hero-stack.test.ts](file:///d:/kalakar/shared/hero-stack.test.ts)), and live Chrome Playwright verification ([hero-stack.spec.ts](file:///d:/kalakar/frontend/tests/hero-stack.spec.ts)) on an 8 s `720×1280` 30 fps clip: confirmed preview-vs-export parity across 5 frames (partial reveal, full cue zero-shift, no-hero cue, wrapped lower line, Hindi Devanagari; max hero centroid delta `0.24%`), `h264`+`aac` output, and export time **3.01 s** (warmed with outline **3.08 s**) vs **2.75 s** for **Kinetic Glow**.

## Production-ready browser MP4 export — Step 4 (No stalls or memory leaks)

- Committed Step 3 at `76eb53d`.
- Implemented Step 4 stall watchdog, live ETA, leak hardening, and main-thread lifecycle guards in [watchdog.ts](file:///d:/kalakar/frontend/app/preview/browser-export/watchdog.ts) + [watchdog.test.ts](file:///d:/kalakar/frontend/app/preview/browser-export/watchdog.test.ts) and [export-guards.ts](file:///d:/kalakar/frontend/app/preview/browser-export/export-guards.ts) + [export-guards.test.ts](file:///d:/kalakar/frontend/app/preview/browser-export/export-guards.test.ts), wired into [render.worker.ts](file:///d:/kalakar/frontend/app/preview/browser-export/render.worker.ts), [client.ts](file:///d:/kalakar/frontend/app/preview/browser-export/client.ts), [audio-media.ts](file:///d:/kalakar/frontend/app/preview/browser-export/audio-media.ts), [auto-quality.ts](file:///d:/kalakar/frontend/app/preview/browser-export/auto-quality.ts), [workspace.tsx](file:///d:/kalakar/frontend/app/preview/workspace.tsx), [export-progress.tsx](file:///d:/kalakar/frontend/app/editor/export-progress.tsx), [studio.tsx](file:///d:/kalakar/frontend/app/editor/studio.tsx), and [clipper-workspace.tsx](file:///d:/kalakar/frontend/app/clipper/clipper-workspace.tsx):
  - **Main-thread stall watchdog** driven strictly by real worker progress heartbeats (decoded/encoded frames, audio progress, and OPFS byte writes via metered `WritableStream`). Terminates worker and falls through the shared 4-attempt fallback ladder after 15 s of zero forward progress during configure/rendering/flush; uses byte-write heartbeats plus a size-based `finalize()` timeout (`15 s`–`120 s` scaled at `+1 s / 25 MiB`) for large MP4 disk flushes.
  - **Sleep / tab-freeze immunity**: ignores Page Lifecycle `freeze`/`resume` windows and >4 s OS sleep timer jumps (applying post-wake grace) and tracks accurate awake `activeMs` for live ETA (`ExportProgressCard`).
  - **Memory & queue hardening**: paced direct audio within 2 s of video output time so Mediabunny's MP4 interleaver never buffers 15 minutes of AAC packets in RAM; wrapped remaining `AudioSample` / `AudioSampleSink` loops in `try/finally` across `render.worker.ts` and `audio-media.ts`; shrunk B-roll `CanvasSink` pool to `2`; zeroed 4K `OffscreenCanvas` buffers in `finally`; added one-time orphaned OPFS render sweep (`sweepOrphanedOpfsRenders`), size-scaled post-download OPFS release (`4–30 s`), and graceful session-handle fallback for 1.5+ GiB source videos that exceed Chromium's IndexedDB blob cap.
  - **Main-thread guards**: Screen Wake Lock (`navigator.wakeLock.request('screen')`) with automatic `visibilitychange` re-acquisition, `beforeunload` warning active only while exporting, and `Cancelling…` state on the Cancel button.
- Verified: `npm run check`, `npm run lint`, `npm test` (26 passed / 209 passed, 4 skipped), Step 3 regression suite [export-fallback.spec.ts](file:///d:/kalakar/frontend/tests/export-fallback.spec.ts) (`9/9` passed), and all 7 Step 4 live Chrome tests in [export-watchdog.spec.ts](file:///d:/kalakar/frontend/tests/export-watchdog.spec.ts):
  - Injected hangs at **decode** (`18.2 s`), **encode** (`18.1 s`), **flush** (`19.0 s`), and **finalize** (`20.9 s`) all tripped the watchdog cleanly, terminated Worker #1, deleted the partial OPFS file, recovered on Worker #2 (`no-preference`), and passed `ffprobe` (`1280×720`, `150/150` frames, `5.000 s`).
  - Slow but progressing export (`20.4 s`, exceeding the 15 s threshold) survived on **1 attempt** without a watchdog kill, showed live ETA, acquired/released Wake Lock, and cleared `beforeunload` on finish.
  - **10 back-to-back exports** kept flat JS heap (`17.43 MB` after warmup → `18.41 MB` on run 10, peak `18.41 MB`), terminated all 10 workers, and left `1` OPFS file (reusable cache).
  - **Real 15-minute 4K30 captioned export** (`899.53 s`, `3840×2160`, `26,972` frames, `2.21 GB` input, 179 captions, persistent disk-backed Chrome profile): completed in **`299.4 s` (`4m 59.4s`, ~90.1 FPS)** on **1 attempt** with **peak JS heap `147.3 MB`**, **peak Chrome working set `1,706 MB`** (steady `1,418–1,534 MB` from 10% to 92%), and `ffprobe`-verified `2,341.49 MB` `3840×2160` `h264`+`aac` output (`26,972/26,972` frames, `899.60 s` v / `899.51 s` a).

## Production-ready browser MP4 export — Step 3 (Fallback ladder)

- Committed Step 2 at `933ab53` after adding the `>= 15%` Fast auto-select threshold and `"Smaller file"` label when Fast (720p30) is not clearly faster than Balanced (1080p30).
- Implemented the Step 3 fallback ladder and structured error recovery in [fallback-ladder.ts](file:///d:/kalakar/frontend/app/preview/browser-export/fallback-ladder.ts) + [fallback-ladder.test.ts](file:///d:/kalakar/frontend/app/preview/browser-export/fallback-ladder.test.ts), wired into [preflight.ts](file:///d:/kalakar/frontend/app/preview/browser-export/preflight.ts), [render.worker.ts](file:///d:/kalakar/frontend/app/preview/browser-export/render.worker.ts), [client.ts](file:///d:/kalakar/frontend/app/preview/browser-export/client.ts), [workspace.tsx](file:///d:/kalakar/frontend/app/preview/workspace.tsx), [studio.tsx](file:///d:/kalakar/frontend/app/editor/studio.tsx), [export-progress.css](file:///d:/kalakar/frontend/app/editor/export-progress.css), [clipper-media.ts](file:///d:/kalakar/frontend/app/clipper/clipper-media.ts), and [clipper-workspace.tsx](file:///d:/kalakar/frontend/app/clipper/clipper-workspace.tsx):
  - Ordered fallback ladder (`prefer-hardware` → `no-preference` → `prefer-software` → `fps 30` → `1080p` → `720p`), skipping steps that do not change effective acceleration/resolution/FPS, never upscaling, dynamically refining remaining steps from worker-probed `sourceWidth`/`sourceHeight`/`sourceFps`, and capping at `MAX_EXPORT_ATTEMPTS = 4`.
  - Retries only codec/GPU/worker failures (`codec-error`, `worker-crashed`, WebCodecs `DOMException`s); never retries user cancel, low storage (`QuotaExceededError`/`low-storage`), unreadable/corrupt source files (`unreadable-source`/`NotReadableError`), missing features, OPFS errors, AAC fallback errors, or plan limits.
  - Before each retry: strictly terminates the previous worker, awaits deletion of the partial OPFS temp file (with lock-release backoff and deferred `createWritable()` until after preflight probes pass), disables zero-copy video passthrough on retries, and spawns a fresh worker with a fresh OPFS file.
  - Surfaces a clear quality-lowered notice in Captioner & Clipper when resolution/FPS was stepped down automatically, and displays a clear error + `"Copy error details"` button (safe technical diagnostics: browser version, stage, error name/code, codec, attempt log — never caption text or video content) while preserving all captions and edits.
- Verified: `npm run check`, `npm run lint`, `npm test` (24 passed / 202 passed, 4 skipped), and all 9 live Chrome failure-injection + `ffprobe` tests in [export-fallback.spec.ts](file:///d:/kalakar/frontend/tests/export-fallback.spec.ts):
  - Injected failures at **start (`configure`)**, **mid-export (`rendering`, frame 30)**, **flush (`VideoEncoder.flush`)**, and **finalize (`WritableStreamDefaultWriter.close`)** all terminated Worker #1, deleted the partial OPFS file, recovered cleanly on Worker #2 (`no-preference`), preserved captions, and produced valid `h264`+`aac` MP4s (`1920×1080`, `180/180` frames, `30/1` fps, `6.000 s` video / `6.016 s` audio, A/V sync skew `+1 ms` at `1 s / 3 s / 5 s`).
  - 3 consecutive failures stepped down `prefer-hardware@1080` → `no-preference@1080` → `prefer-software@1080` → `prefer-software@720`, deleted all 3 partial OPFS files, notified the user (`Quality was lowered automatically to 720p · 30 fps`), and produced a valid `1280×720` `180/180`-frame MP4 (`+1 ms` A/V skew).
  - 4 consecutive failures stopped at `4/4` attempts with `0` leftover OPFS files, `"Copy error details"` copied safe diagnostics (`Browser: Chrome/159`, `Stage: configure`, `Error: EncodingError (codec-error)`, `Attempts (4/4)`, no caption text), and non-retryable **low storage (`QuotaExceededError`)**, **unreadable source**, and **user cancel** all stopped after `1` attempt with `0` leftover OPFS files and preserved captions.

## Production-ready browser MP4 export — Step 2 (Auto quality)

- Committed Step 1 at `06c5b76` after adding the Windows 4K60 omitted-framerate preflight regression test and splitting `navigator.storage.estimate()` into warn-but-allow (tight storage, 55%–100% of comfortable estimate) vs hard block (<55% / clearly too low) in [preflight.ts](file:///d:/kalakar/frontend/app/preview/browser-export/preflight.ts) and [preflight.test.ts](file:///d:/kalakar/frontend/app/preview/browser-export/preflight.test.ts).
- Implemented Step 2 auto-quality calibration & preset system in [auto-quality.ts](file:///d:/kalakar/frontend/app/preview/browser-export/auto-quality.ts) + [auto-quality.test.ts](file:///d:/kalakar/frontend/app/preview/browser-export/auto-quality.test.ts), wired into [render.worker.ts](file:///d:/kalakar/frontend/app/preview/browser-export/render.worker.ts), [client.ts](file:///d:/kalakar/frontend/app/preview/browser-export/client.ts), [workspace.tsx](file:///d:/kalakar/frontend/app/preview/workspace.tsx), [studio.tsx](file:///d:/kalakar/frontend/app/editor/studio.tsx), and [export-progress.css](file:///d:/kalakar/frontend/app/editor/export-progress.css):
  - Real-pipeline worker benchmark (`kind: 'benchmark'`): decodes user's actual video, draws caption overlay on `OffscreenCanvas`, and encodes via `VideoSampleSource` into `NullTarget()` (deduplicating identical never-upscale presets, 10 s hard timeout falling back silently to `Balanced`, never blocking export).
  - Persistent `localStorage` FPS cache keyed by `${browserVersion}|${sourceCodec}|${sourceWidth}x${sourceHeight}|${preset}` (`Chrome/159|avc|3840x2160|...`), with automatic drift refresh whenever a real export runs `< 65%` of predicted FPS.
  - Three never-upscale presets (`Fast` / `Smaller file`: 720p30 Standard, `Balanced`: 1080p30 High, `High`: source High) with approximate ETA (`~Xs`), preselected by measured FPS (auto-selecting `Fast` only when its measured FPS is ≥15% higher than `Balanced`, otherwise labeling it `Smaller file`; defaulting to `Balanced` before calibration or on timeout/failure), always user-overridable via preset buttons or Resolution/FPS/Quality dropdowns.
- Verified: `npm run check`, `npm run lint`, `npm test` (23 files / 198 passed, 4 skipped), and live Chrome Playwright verification:
  - 60 s 4K 30 fps clip (`1,800 frames`, kinetic captions on, RTX 3050 + i7-11700F): **Fast (720p30 Standard) = `12.59 s` (`143.0 FPS`, `13.0 MB`)**, **Balanced (1080p30 High) = `11.98 s` (`150.3 FPS`, `44.3 MB`)**, **High (4K30 High) = `19.91 s` (`90.4 FPS`, `158.1 MB`)** — confirming 4K decode is the shared bottleneck between 720p and 1080p on a dedicated GPU (so `Fast` shrinks file size 3.4× rather than beating `Balanced` on RTX 3050, while `Balanced` is 40% faster than `High`).
  - Verified never-upscale on a `360×640` clip (all 3 presets stayed `360p` and exported `360×640`), verified simulated benchmark failure fell back cleanly to `Balanced` without blocking export, and verified calibration cache keys (`Chrome/159|avc|3840x2160|fast|balanced|high`, ~`3.77 s` end-to-end incl. dev worker load).

## Production-ready browser MP4 export — Step 1 (Check before export)

- Added modular pre-export verification in [preflight.ts](file:///d:/kalakar/frontend/app/preview/browser-export/preflight.ts) with unit tests in [preflight.test.ts](file:///d:/kalakar/frontend/app/preview/browser-export/preflight.test.ts), installed `@mediabunny/aac-encoder@1.66.8` in [frontend/package.json](file:///d:/kalakar/frontend/package.json), and wired preflight checks into [client.ts](file:///d:/kalakar/frontend/app/preview/browser-export/client.ts), [render.worker.ts](file:///d:/kalakar/frontend/app/preview/browser-export/render.worker.ts), [workspace.tsx](file:///d:/kalakar/frontend/app/preview/workspace.tsx), [clipper-media.ts](file:///d:/kalakar/frontend/app/clipper/clipper-media.ts), [studio.tsx](file:///d:/kalakar/frontend/app/editor/studio.tsx), and [clipper-workspace.tsx](file:///d:/kalakar/frontend/app/clipper/clipper-workspace.tsx).
- Preflight checks executed before starting export (and shown directly in Captioner/Clipper Export panels before clicking Export):
  - Feature-detects WebCodecs (`VideoDecoder`, `VideoEncoder`, `VideoFrame`), `OffscreenCanvas` (`2d`), `Worker`, and writable OPFS (`navigator.storage.getDirectory` + `createWritable` probe), recommending latest Chrome or Edge when missing.
  - Checks free browser storage via `navigator.storage.estimate()` against the estimated output MP4 bytes for the chosen resolution/quality/duration/speed before allocating OPFS temp files.
  - Verifies exact `VideoDecoder.isConfigSupported` (source track config) and `VideoEncoder.isConfigSupported` (exact output dimensions, bitrate, and AVC level/profile) inside the worker before `output.start()`.
  - Checks exact `AudioEncoder.isConfigSupported` (`mp4a.40.2`, matching sample rate/channels/bitrate) whenever audio must be encoded (non-AAC input, custom audio mix/speed/volume, or non-AAC trim) and dynamically registers `@mediabunny/aac-encoder` (with AAC sample-rate normalization) when native WebCodecs AAC encoding is unsupported.
- Verified: `npm run check`, `npm run lint`, `npm test` (22 files / 193 passed, 4 skipped), and live Chrome Playwright verification of missing WebCodecs pre-export blocking (captions preserved), low-storage blocking (`5 MB available`), forced `@mediabunny/aac-encoder` WASM fallback producing valid `h264` + `aac` (48 kHz stereo) MP4 via `ffprobe`, plus existing `clip transforms` (`6.8 s`) and `word color` (`1.44 s` / `269 ms` repeat) export regressions.

## Fast hardware-accelerated browser MP4 export

- Audited recent commits (`a1e4019..76f6de7`) and uncommitted Codex changes in [render.worker.ts](file:///d:/kalakar/frontend/app/preview/browser-export/render.worker.ts) and [studio.tsx](file:///d:/kalakar/frontend/app/editor/studio.tsx) to trace why browser MP4 export slowed down dramatically on high-resolution / 60 fps clips.
- Root causes fixed in [render.worker.ts](file:///d:/kalakar/frontend/app/preview/browser-export/render.worker.ts) and [studio.tsx](file:///d:/kalakar/frontend/app/editor/studio.tsx):
  - Switched `exportQuality` from default quantizer-preferring `Quality` (which triggered software rate-control fallbacks) to hardware-native VBR (`preferBitrate: true, bitrateMode: 'variable'`).
  - Replaced `Conversion.init` (which omitted `fullCodecString`, ran a 3–5 s throwaway Frame-0 probe, and triggered an upfront full-track packet scan) and slow `samplesAtTimestamps` with a unified direct `Output` + `VideoSampleSource` + `VideoSampleSink` streaming 1-frame lookahead pipeline (`StreamTarget` chunk size raised to 4 MiB).
  - Fixed Windows Chromium WebCodecs 4K/60 hardware encoder fallback: Windows Media Foundation H.264 HW encoders reject `prefer-hardware` when `framerate: 60` is passed at 4K even though they encode 60 fps `VideoFrame` timestamps at >100 fps when `framerate` is omitted on `VideoEncoderConfig`. `pickVideoEncoderOptions` now probes strict `prefer-hardware` across all resolutions with level-matched AVC strings (`avc1.640034` / `avc1.640033` / `avc1.64002a` / `avc1.640028` / `avc1.64001f`), and falls back to `prefer-hardware` with `onEncoderConfig` omitting `framerate` before dropping to software.
  - Added zero-copy H.264 video packet passthrough (`EncodedPacketSink` → `EncodedVideoPacketSource('avc')`) when exporting unedited, captionless AVC clips at matching resolution and FPS — verified live in Chrome on the 44.3 MB 18 s 4K excerpt (`1.56 s` end-to-end download, exact 3840×2160 `30/1` H.264 + AAC).
  - Added zero-copy AAC audio passthrough via `EncodedPacketSink` → `EncodedAudioPacketSource('aac')` running concurrently with video when audio is unmodified (with clean fallback to `AudioSampleSource` for non-AAC or custom audio/speed/cleanup mixes).
  - Added a tightly-cropped 4-slot reusable OffscreenCanvas caption sprite cache inside `drawCue` (bypassed during Liquid Glass, Ink Loop, and active word/cue/emoji animations), O(1) active-cue cursors, plain GPU `VideoSample` passthrough on non-caption frames, GPU `VideoSample` reuse across repeated upsampled CFR ticks, and conditional skip of full-frame `fillRect` clears.
  - Changed Studio/Admin default export quality from `maximum` to `high` when available (`Maximum` remains selectable in the dropdown); excluded `storage/**` from [vitest.config.ts](file:///d:/kalakar/vitest.config.ts) and updated the stale `Playback speed` `<EditorSelect>` selector in [browser-export.spec.ts](file:///d:/kalakar/frontend/tests/browser-export.spec.ts).
- Verified live in Chrome against the running dev servers (`http://localhost:3000`, `http://127.0.0.1:5000`, `http://127.0.0.1:5001`):
  - **18 s 4K 30 fps excerpt (`storage/temp/chrome-4k-short.mp4`) at 4K / 60 fps / Maximum (with cancel at 5% + retry):** **12.96 s** (`12,957 ms`, ~83 FPS, 40.5 Mbps H.264 `3840×2160` `60/1` + AAC), down from **45.8 s** (**3.54× faster**, cancel at 5% in `2.41 s`, zero tab crashes).
  - **18 s 4K excerpt at 4K / 30 fps / High (new default):** **7.41 s** (`7,407 ms`, ~73 FPS, 22.2 Mbps `30/1` + AAC).
  - **18 s 4K excerpt at 1080p / 30 fps / High:** **5.02 s** (`5,019 ms`, ~108 FPS, 6.3 Mbps `30/1` + AAC).
  - **3 s captioned MP4:** **1.37 s** (`1,371 ms`, down from **4.8 s**; repeat download `281 ms`).
  - **30 s / 60 s / 150 s Hindi FFmpeg parity suite:** 30 s (`4.54 s` vs FFmpeg `4.80 s`, `30/1`), 60 s rotated VFR (`8.65 s` vs FFmpeg `8.94 s`, `30/1`, skew `<= 32 ms`), 150 s 60 fps rotated VFR (`41.22 s`, ~218 FPS, `60/1`), plus Liquid Glass + filters, Afterlight / Emerald bubbles / Editorial Word Rise + emojis, clip transforms + 1.5× speed + volume, basic fallback, and unsupported-effects checks all passed.
  - `npm run check`, `npm run lint`, and `npm test` (21 files / 186 passed, 4 skipped) passed. Also prioritized H.264 Main profile (`avc1.4d...`) on 1080p/60 and 4K hardware probes and extended duplicate CFR frame reuse to settled kinetic captions (`Clean Box Sweep` / `colorSweep` etc.); verified on `chrome-4k-short.mp4` (`1080p/60 High`: `7.21 s`, `1080p/30 High`: `5.23 s`, `4K/30 High`: `7.32 s`, `4K/60 Maximum`: `13.64 s`; raw RTX 3050 NVDEC 4K decode alone measured `3.94 s` = ~80 s for 366 s, CPU 16-thread decode `3.42 s` = ~70 s). Verification gap: the full 366 s 930 MB local source file was not present in `storage/temp`.

## Chromium export crash recovery

- Reproduced the reported renderer breakpoint in Chrome at 4K/60 fps Maximum, including on an 18-second excerpt copied from the original local video. The crash persisted with the duplicate-frame optimization bypassed. Disabling automatic preview proxies for 4K-class sources allowed the same excerpt to export. Export also unloads preview media, pauses timeline decoding, restores the paused playhead, and gives the browser conversion time to cancel before terminating its worker.
- On the final code, Chrome cancelled the excerpt export at 5%, restored the preview, then downloaded the full excerpt on retry in 45.8 seconds at 4K/60 fps Maximum. The duplicate-frame optimization and browser-only output remain enabled. TypeScript, ESLint, and diff checks passed. The full six-minute source was not exported to completion in this verification.

## Browser-only MP4 export

- Studio and Clipper render new MP4s in the browser. Removed the separate FFmpeg editor, local MP4 render endpoint, cloud MP4 submission and retry, and R2 output writes from the export worker. Existing export history remains readable. Other legacy media services still use FFmpeg and R2.
- On the same 60-second 720p/30 fps Standard fixture, Edge started downloading in 7.4 seconds on `98292af` and 8.2 seconds on `76f6de7` before the cleanup. A separate post-change test opened the old renderer URL and downloaded a browser MP4 without a media upload. The reported six-minute project was not available for the comparison.
- TypeScript, ESLint, 28 API tests and the browser download smoke test passed. The local media service health check returned HTTP 200 and its retired MP4 render endpoint returned HTTP 404.
- Long-export review identified separate costs for Clipper's intermediate trim, per-frame caption and effects composition, and audio work after 88% in the manual pipeline. Pending measurement uses one six-minute source with fixed settings, one variable per run and separate preparation, frame processing, audio and finalization timings. No export performance changes were made in this cleanup.
- Reproduced slow Captioner rendering using the reported 366-second local AVC source (3840 × 2160, 30 fps, 930 MB), with 234 plain fixture captions in Edge. At 4K Maximum, 60 fps took 6.1 seconds to prepare and 30.5 seconds of rendering to reach 3%. A fresh Edge run at 30 fps took 6.7 seconds to prepare and 6.9 seconds of rendering to reach 3%. Both renders were cancelled at 3%. The first test tab crashed when starting a second export after cancellation. A GPU counter sample showed both hardware decode and encode active. Full export time, the saved caption styling and the earlier 8–9 second run were not verified.
- Captioner now reuses the composed canvas for eligible repeated AVC pictures during FPS upsampling. It verifies unique source picture timestamps, rerenders across caption and word boundaries, and uses normal composition for active animation, subject masks and visual overlays. The output resolution, frame rate, quality and audio configuration are preserved. TypeScript, ESLint and an Edge smoke test passed. The smoke test exported a 24 fps input as 720 × 1280 H.264/AAC at 60 fps and Maximum without contacting a legacy render endpoint. End-to-end 4K/60 performance and visual comparison on the 366-second source are pending. Compare time to 10% against the user's 72-second baseline.

## Light workspace and landing editor polish

- Fixed light-mode project drop, search, billing tabs, plan gradients and feature text, plus nearby workspace form and card surfaces. The landing editor now uses the shared raised editor styling. The Text inspector uses readable label colors and distinct backgrounds for normal and selected controls.
- Edge checked light workspace surfaces at 390 and 1440 px. TypeScript and scoped ESLint passed. Five browser regressions passed, covering dashboard and admin bounds, mobile landing previews, and real Clipper upload through edit and reopen.
- Added padded, rounded card footers to the template gallery and Studio project, export, and sample video cards. Edge checked project options, sample playback dialog, template selection and SRT download at 390 and 1440 px.
- Investigated the editor's service error. The frontend log recorded connection resets and refusals when proxying editor saves to the local API. The next authenticated check returned HTTP 200 for account, templates, projects and billing, and Studio opened normally.
- Performance review found that browser import waits for file fingerprinting and IndexedDB persistence, preview proxies already exist, generation already uploads compressed speech, and browser export already has hardware encoder probes and a composition bypass. Remaining benchmarks should separate tab readiness, import-to-first-frame, audio preparation, provider response and export wall time for 150-second native 4K60 and 15-minute media.

## Clipper handoff and signed-in homepage

- Updated the Clipper acceptance test to upload a real MP4 through its workspace. The previous test waited for a file input unavailable on the public sample editor. Edge opened a trimmed seven-second clip in Captioner, saved a manual caption, returned to Clipper, reloaded, and reopened the clip with the saved caption. The public sample remained separate.
- Captioner's landing header shows Dashboard for signed-in accounts and Open Studio leads to the studio workspace. Verified signed-in user, administrator, and signed-out header states at 320, 390 and 1440 px with account fixtures.

## Editor control elevation

- Applied borderless raised controls and panels to standalone Captioner and Clipper editors in both themes. Kept the edit overlays and timeline affordances intact. Fixed tablet header overflow that clipped Clipper's Redo button at 768 px.
- Edge checked the main toolbar button bounds, overlap, and hit targets at 320, 390, 768, 1024 and 1440 px in both themes, plus mobile pane switching, Safe View, aspect ratio and export settings. Clipper checks used a seeded saved clip and exercised the audio and B-roll gallery controls. TypeScript, scoped ESLint and the playback/timeline handles test passed.
- Broader editor tests still have selector and layout expectation mismatches. The full Clipper handoff test stopped at the standalone upload selector before reaching handoff.

## Dashboard and Admin redesign

- Added one-click theme switching to the shared theme control. Captioner and Admin use theme-aware workspace surfaces and reusable elevation. Captioner now places activity beside usage on desktop, Clipper shows the local draft and favourites, and Admin adds KPI cards, generation and storage breakdowns, queue health, and expandable job errors. Desktop columns reflow for mobile.
- TypeScript, scoped ESLint and both existing mobile bounds tests passed. Edge verified theme switching on both dashboards, Admin and Clipper landing at 390 px and 1440 px, all eight Admin sections in both themes at 1440 px, and theme persistence on reload. Fixture-backed checks covered a saved Clipper draft and favourite, a finite Clipper allowance, and the Captioner usage meter.

## Dashboard visual audit

- Reviewed fixture-backed Captioner, Clipper and Admin screenshots at 1440 px and 390 px. Captioner light-mode panels inherit pale text on white surfaces. Clipper repeats workspace actions and uses sample imagery even when the dashboard has room for a draft-led layout. Admin metrics and job details compete for attention at the same visual weight.
- Both existing mobile bounds tests passed at 320 px and 390 px. Remaining design work is theme contrast, action hierarchy, readable mobile layouts and visualizations backed by existing data. Daily trend charts would require time-series data.
- Desktop review at 1440 px identified three layout changes. Give Captioner activity a wide column and usage a compact rail. Center Clipper around a draft or first-use action with credits alongside. Group Admin KPIs into a consistent row, place queue health beside generation outcomes, and preserve the full-width jobs table.

## Clipper landing elevation

- Applied the shared Captioner shadow levels to Clipper landing controls, cards, and panels in both themes. Selected demo controls keep a tinted fill.
- Edge verified 12 representative surfaces, FAQ interaction, and page bounds in each theme at 1440 px and 390 px. Captioner still resolves the shared elevation styles.

## Landing dark theme elevation

- Extended the borderless raised treatment to dark mode with darker shadows and theme-aware selected fills. Edge verified 15 representative surfaces in both themes at 1440 px and 390 px.

## Landing light theme elevation

- Replaced visible surface borders with three levels of shadow for landing controls, cards, and larger panels in light mode. Selected controls use tinted fills, and keyboard focus keeps its outline.
- Edge verified 15 representative surfaces and theme switching at 1440 px and 390 px with no horizontal overflow. Reviewed the mobile card and button styling in a browser screenshot.

## Landing navigation and theme

- The header and footer logos return to the hero. A floating Back to top link appears after the hero scrolls out of view. The landing theme button switches between light and dark in one click and saves the selection.
- Edge verified both logos, keyboard activation and visibility of Back to top, and theme switching across reload at 1440 px and 390 px. TypeScript and scoped ESLint passed.

## Local development startup

- Pulled `origin/main` through `76f6de7` and restored dependencies with `npm ci`. Verified HTTP 200 from the frontend and sample editor on port 3000, the Express API health endpoint on port 5000, and the renderer health endpoint on port 5001. Redis was unavailable on port 6379, so the worker reported ready using its MongoDB fallback. No transcription or export job was run.

- Verified HTTP 200 from the frontend and sample editor on port 3000, the Express health endpoint on port 5000, and the renderer health endpoint on port 5001. Local MongoDB was already listening on port 27017. Started Memurai on loopback port 6379, verified `PONG`, and restarted the worker to confirm Redis-backed readiness.

## Mobile landing previews

- The Clipper timeline shows three color-matched, playable portrait cuts side by side on mobile, with eager posters and an explicit visible layout independent of desktop scroll animation.
- Mobile use-case tabs keep one row with the active name in full and inactive labels shortened with ellipses. One animated preview plays per selection and the next category takes over automatically. Manual taps select a category and keep automatic rotation available. Playback buttons become interactive when the Clipper section hydrates.
- Edge verified the three Clipper cards and second-cut playback at 390 px and the single-line category controls, one visible preview and automatic transition at 320 px. The desktop scroll pin still revealed all three cuts at 1440 px. Production build, TypeScript, scoped lint and five landing media tests passed.

## Repeat browser MP4 exports

- Keep the latest completed browser render available for two minutes. Matching source, caption/overlay state, assets, fonts, plan and export settings reuse the exact MP4. Keep its temporary file until active downloads release it. Clipper also reuses the latest identical trim.
- Source-size AVC frames with no active captions or other visual edits bypass canvas composition. Frames with changes still use the caption renderer.
- Edge exported a three-second clip, downloaded it again byte-for-byte, and confirmed a changed caption color produced a distinct MP4 with the new color in the encoded frame. Download started in 4.8 seconds for the first render and 0.5 seconds for the unchanged repeat on the local test machine. The same hosted fixture measured 5.6 seconds and 0.11 seconds respectively.

## Landing media reuse

- The caption style carousel loads all 14 posters at startup with background priority for the inactive posters and keeps the original image elements mounted through swipes. The click following a drag no longer reselects the swipe's starting card.
- Clipper shares one 1.33 MB silent preview across its three cut players. It fetches the preview when the section comes into view and retains opened players when switching cuts. Poster images remain visible while a player buffers.
- The embedded landing editor uses a 2.95 MB fast-start preview with an immediate poster. Its underlying full-resolution editor sample is 19.1 MB.
- Bundled public media and caption fonts advertise a one-hour browser cache and one-day shared cache. Edge verified ten rapid forward/back swipes with zero repeat poster requests, one MP4 request across three cut selections, and cache headers on image and partial video responses.

## Browser-only Studio media rollout

- Studio defaults to browser media in Express and uses the existing browser-project path on Hostinger MySQL. The browser mode rejects cloud source uploads, cloud transcription jobs, and server MP4 checkout and rendering requests. Transcription accepts browser-extracted Opus audio.
- Older Express project records keep their captions and revision. Open the draft and choose its original local file to continue. Existing cloud assets remain available to the existing account and project cleanup paths.
- The Hostinger Webpack build generated all 24 pages after moving the Lenis HTML rule to the global stylesheet. TypeScript, ESLint and 186 Vitest cases passed, with four configured skips. The Edge editor test verified live word color, generation feedback and a browser-generated H.264/AAC MP4 with the selected color in the encoded frame.

## Captioner live word color and processing dialogs

- Word color updates on picker input. Selecting a word seeks into its spoken interval and pauses caption motion so its color stays visible while editing. Browser export uses the saved word style.
- Subtitle generation replaces the options in the open dialog with an animated waveform and a cancel action. Export opens a viewport-wide overlay and reports the renderer's current stage and progress. Both use the landing palette and respect reduced-motion preferences.
- Browser export loads the worker client alongside plan verification, loads required fonts together without duplicate fallback loads, and skips custom frame composition when the source needs no overlays, grading, crop or transform.
- Edge verified the picker updating the paused video and persisted draft, the generation animation and reduced-motion state with a test speech response, and the export overlay, MP4 codecs and rendered word color. The three-second test clip started downloading in 3.3 seconds. TypeScript, scoped ESLint and 30 shared caption tests passed. The separate caption-emphasis browser test timed out at the Grouping and emphasis controls. Live provider latency and long-clip export speed were outside this run.

## Animated use-case showcase

- Replaced demo-only caption styling with the editor's real CaptionOverlay and five built-in templates. Tab rotation now runs every 5.3 seconds, and demo word intervals are 190 ms.
- Added viewport-gated tab rotation, a pause control, five animated caption treatments and textured benefit rows with SVG icons. Keyboard and manual selection stop rotation. Reduced motion keeps the previews static.

## Clipper timeline motion

- Rebuilt the landing Clipper demo with a source-audio SVG waveform, three numbered color-matched selections, and portrait previews captured from the actual source ranges. Each card grows from its selection with a scrubbed highlight and sheen. Its poster remains in place while the video buffers.
- Edge confirmed all three animation origins align within 2 px of their waveform selections. Forward and reverse scrub, playback handoff, mobile layout and reduced motion passed. TypeScript and scoped ESLint passed.

## Animated Captioner bento

- Replaced the export circuit's moving dashes with luminous dots traveling inward on eight SVG paths. The central 4K label now has a clear face and a pulsing rim. Edge verified inward motion at 390 and 1440 px, visible pulses, and a static chip in reduced motion.
- Redesigned the Captioner cards with a generated studio still, SVG feature icons and a circuit illustration. The timing card uses an SVG waveform sampled from the actual demo line, with a silent autoplay playhead and working drag handles. Template, emphasis, emoji and export motion runs in view and respects reduced motion.
- The export card names Creator and Studio 4K availability and links MP4 to the existing editor. Edge verified autoplay and pause, template selection, image loading, SRT download, reduced motion and horizontal bounds at 390 and 1440 px. TypeScript and scoped ESLint passed.

## Landing editor layout restoration

- Fixed the embedded desktop caption divider so dragging it back down restores the timeline to its natural height. The resize limit now uses the rendered toolbar and tracks instead of an estimated timeline height. Edge verified the up-and-down pointer drag and Home/End resizing at 1280 and 1440 px. The restored gap is about 9 px of panel padding.
- Removed the hero editor's scroll tilt and entry movement. Restored the pre-screenshot desktop pane proportions, responsive inspector and timeline toolbar sizing, and placed the transport 4 px beneath the preview frame.
- Edge verified a flat, interactive editor, the frame-to-transport gap, playback, caption visibility, keyboard seeking and horizontal bounds at 360, 768, 1280 and 1440 px. Scoped ESLint passed.

## Live hero editor and final contrast QA

- Restored the interactive sample Studio in the landing hero in place of the screenshot. The live editor loads in a reserved frame, starts paused, and retains the scroll tilt. Studio pane measurements run before the embedded editor's first paint.
- Sampled rendered text backgrounds for the hero, all five reels and use cases, the live editor's default caption, and the closing CTA at 360 and 1440 px in both themes. Added a solid background to the embedded default caption and hero description, and softened the hero waveform behind the heading. The measured text passed 4.5:1 after the fixes.
- Edge checked live playback, both themes and layout bounds at 360, 768, 1280 and 1440 px. The live-hero production build passed. A repeat throttled 360 px lab run measured 1.50 s LCP. The highest desktop CLS measured after restoring and stabilizing the live editor was 0.076.

## Landing redesign Phase 6

- Connected desktop Lenis scrolling to ScrollTrigger through the GSAP ticker. Touch and reduced-motion users keep native scrolling, and route changes release the ticker, Lenis instance and scroll triggers.
- Contained the initial 3D tilt inside the hero viewport, reserved the navbar sign-in slot, added contrast backplates for captions and CTA copy, and made the initial navbar colors follow the system theme before hydration. Added 640 px and 960 px hero images and deferred the Three.js module until after page load.
- Production Edge QA found no horizontal overflow at 360, 768, 1280 or 1440 px, including the initial tilt and lower sections. Verified wheel scrolling, FAQ anchor offset, reduced-motion changes and cleanup on navigation. Axe reported zero automatically detected text-contrast violations in both themes. Gradient and image backgrounds require separate review.
- Local production cold-load lab runs at 360 px, with 4× CPU slowdown, 150 ms latency and 1.6 Mbps download, measured median LCP of 1.36 s across three runs, down from 3.34 s. Largest measured CLS was 0.019, with residual font-swap movement. Production field metrics are pending.

## Landing redesign Phase 5

- Added a two-column FAQ with a keyboard-accessible 300 ms accordion, a closing CTA with a pointer-reactive canvas waveform and magnetic movement capped at 6 px, and a four-column footer above the outline wordmark. The Legal column links to the video/privacy FAQ and account page.
- Edge verified keyboard toggling, accordion duration, canvas response, magnetic travel, the footer privacy link, reduced motion and horizontal bounds at 360, 768, 1280 and 1440 px. TypeScript and scoped ESLint passed.

## Landing redesign Phase 4

- Added five keyboard-accessible use-case tabs with GSAP Flip, distinct generated WebP illustrations, live caption samples and three benefits per use case. Added an Upload, Caption, Style and Export rail driven by ScrollTrigger, with a static reduced-motion layout.
- Edge verified all five images and captions, arrow-key and End navigation, activation of all four workflow steps, reduced motion and horizontal bounds at 360, 768, 1280 and 1440 px. TypeScript and scoped ESLint passed.

## Landing redesign Phase 3

- Added the Captioner bento with draggable word timing and audio playback, viewport-gated template cycling, emphasis and emoji controls, and sample SRT, WebVTT and ASS downloads. The MP4 action opens the existing sample editor to export.
- Added a scroll-pinned Clipper story that scrubs a real waveform, highlights three source ranges and lifts them into playable portrait previews. Narrow, short and reduced-motion viewports use the static layout.
- Edge verified keyboard and pointer timing controls, audio playback, template/emphasis/emoji selection, subtitle downloads, the three clip reveals and range playback, and horizontal bounds from 360 to 1440 px. TypeScript and scoped ESLint passed.

## Landing redesign Phase 2

- Centered the reel heading and track inside a dedicated inner wrapper while ScrollTrigger pins the full-width section. Edge verified alignment before, during and after pinning at 768, 1440 and 1920 px, plus the centered mobile carousel at 390 px.
- Replaced the landing template grid with five distinct bundled videos and caption treatments. The desktop section pins for 180% of the viewport and fans out the cards with scroll. On mobile and with reduced motion, the reels use a swipeable snap carousel. Only the visible active reel loads video. It autoplays muted when motion is enabled and can be paused.
- The finance reel uses its timed transcript. The other four reels show timed sample copy to demonstrate their caption styles. Edge verified desktop pinning, muted playback, selection, pause, the mobile carousel and reduced motion. TypeScript and scoped ESLint passed.

## Landing redesign Phase 1

- Replaced the homepage's embedded hero editor with a fresh screenshot from the running sample Studio at `/preview`. Added the floating navigation, 32 px grid, Three.js particle waveform, timed hero intro, and GSAP scroll tilt from 14° to flat. The live editor is available from **Try sample editor**.
- TypeScript and scoped ESLint passed. Edge verified the screenshot and waveform load, nav compaction, scroll tilt, the FAQ anchor, reduced-motion behavior and horizontal bounds at 360, 768, 1280 and 1440 px. Production LCP remains unmeasured.

## Landing redesign foundation

- Added the Phase 0 design review at `/landing-tokens`, with the Pro Studio palette, Bricolage Grotesque, Inter, Noto Sans Devanagari and reusable Button, Card and SectionHeading components. GSAP and Lenis were already installed.
- Scoped ESLint passed. Edge verified all eight swatches, keyboard focus and horizontal bounds at 360, 768, 1280 and 1440 px. The navbar and hero are the next phase after the design review.

## Sign-in reference layout

- Updated the access page for the cinematic purple reference with a generated WebP background, live feature copy and sign-in form, and a square-corner 16:9 player. The demo autoplays muted and respects reduced motion. Edge checked autoplay, player geometry, background loading, password visibility and viewport bounds from 320 to 1774 px. Google availability was mocked for the UI check.
- Removed the blurred side panels so the 9:16 reel fills the player edge to edge. Edge verified the video ratio and checked for playback toolbar and page overflow at 320, 390, 1440 and 1536 px.
- Compared dark and light Edge screenshots at 1536 × 513 with the supplied reference, then adjusted the two-column alignment, panel proportions, form spacing and film-ribbon treatment. The live demo uses the bundled portrait reel in a 9:16 frame within the wider player.
- Edge verified both themes, 9:16 preview geometry and horizontal bounds from 320 to 1536 px, plus password visibility and navigation to registration and password recovery. The browser check mocked Google availability to verify its button. TypeScript and scoped ESLint checks passed.

## Desktop editor panel layout

- Reordered the standalone Captioner and Clipper editor workspace into a vertical tool rail, tool settings, captions, and a full-height preview on the right. Timeline and frames span the left below the panels. The existing dividers resize the main panels and timeline. The mobile, embedded, and expanded timeline layouts keep their existing structure.
- Edge checked desktop geometry at 1440 and 1061 px, mobile at 390 px, Edit-to-Templates navigation and keyboard resizing of the inspector.

## Hosted Studio project creation regression

- The admin create path introduced an empty active owner on unarchived projects, violating the existing browser project slot constraint. Restored owner assignment and slot reporting across roles. Hostinger logs showed error 4025, which MariaDB uses for constraint failures. The patch is local and still needs a hosted upload check after deployment.

## Mobile web-app navigation shell for Captioner, Admin & Clipper

- Redesigned mobile navigation in [shell.tsx](../frontend/app/studio-ui/shell.tsx), [studio.css](../frontend/app/studio-ui/studio.css), [account-menu.css](../frontend/app/studio-ui/account-menu.css), [dashboard-switch.module.css](../frontend/app/studio-ui/dashboard-switch.module.css), [admin/page.tsx](../frontend/app/admin/page.tsx), [admin.css](../frontend/app/admin/admin.css), [clipper-chrome.tsx](../frontend/app/clipper/clipper-chrome.tsx), and [clipper.css](../frontend/app/clipper/clipper.css) into a native mobile web-app layout:
  - Replaced the stacked top sidebar/tab dump with a single compact sticky 3-column mobile app header (`[Menu + 26px logo icon]` left · centered `[Captioner | Clipper]` pill · circular account avatar / sign-in right), shrunk desktop/mobile brand marks proportionally, moved the full sidebar into a frosted slide-over drawer, and added a fixed mobile bottom tab bar (`Home`, `Studio`, `Plans`, `Admin`/`Support`, `More` on Captioner; `Overview`, `Users`, `Jobs`, `Billing`, `More` on Admin; `Home`, `Clipper`, `Plans`, `Support` on Clipper).
  - Moved Admin's mobile `Refresh` action beside the section heading, hid the overlapping floating `?` help button on mobile, and converted all Admin and Activity tables (`operations.tsx`, `activity/history.tsx`) into compact zero-horizontal-scroll mobile cards (`admin.css`, `history.css`) with tighter mobile typography (`10.5px–12px`), 2-column compact filter/stat grids, wrapping template-order rows, and strict `overflow-wrap: anywhere` containment across all 8 Admin tabs (`Overview`, `Users` + User Detail, `Jobs`, `Billing`, `Storage`, `Onboarding videos`, `Templates`, `Audit log`).
  - Fixed `.desk-drop-button` text wrapping (`white-space: normal; overflow-wrap: anywhere; overflow: hidden`) so `/studio` upload dropzone instructions stay inside the dashed card, added active `aria-pressed` states on `/studio` filter tabs (`All projects` / `Saved drafts` / `Export history`), tightened mobile search+sort/video-card grids, made `/subscription` tab pills wrap cleanly with zero horizontal scroll, and hardened `account/page.tsx` against missing `templates`.
- Verified live in the browser across `390x844`, `320x720`, and desktop `1440x900` plus automated Playwright mobile bounds check ([admin-mobile.spec.ts](../frontend/tests/admin-mobile.spec.ts)) covering all 8 Admin tabs + User Detail and all 12 Captioner/Clipper user routes (`/studio`, `/dashboard`, `/subscription`, `/subscription?tab=web`, `/tutorials`, `/plugins`, `/support`, `/profile`, `/account`, `/clipper/dashboard`, `/clipper/plans`, `/clipper/support`) at both `390x844` and `320x720`: `0` JS/console errors, zero page overflow, zero horizontal table scroll, and zero text/button/dropzone clipping. Also verified with `npm run check`, `npm run lint`, and `npm test`.

## Captioner auto-emphasis, Apply-to-all word styling, customizable Text Box & 4 kinetic templates

- Enabled **auto-emphasis in Captioner** as well as Clipper: newly generated captions in [studio.tsx](../frontend/app/editor/studio.tsx), cloud transcriptions in [worker/src/index.ts](../worker/src/index.ts), and the demo reel in [demo.ts](../frontend/app/preview/demo.ts) automatically apply `addAutoEmphasis` ([caption-emphasis.ts](../shared/caption-emphasis.ts)), and the Captions rail quick-action bar provides one-click **Auto emphasis (`N`)** and **Clear emphasis** buttons.
- Upgraded [word-popover.tsx](../frontend/app/editor/word-popover.tsx) and [studio.tsx](../frontend/app/editor/studio.tsx) for both Captioner and Clipper with a compact, icon-driven scope switcher (**This word** vs **All emphasized (`N`)**), a one-click **Apply to all emphasized** action (copies color, highlight, word box, font, italic, underline, size, spotlight, tilt, and motion to all emphasized words while preserving each word's text, timing, position, and emoji), per-word box color (`background`) and `underline`, and scope-aware reset.
- Added customizable **Text Background Box** parameters (`boxPaddingX`, `boxPaddingY`, `boxRadius` alongside `background` and `backgroundOpacity`) in [editor.ts](../shared/editor.ts) and shared `captionBoxMetrics` in [subtitles.ts](../shared/subtitles.ts), rendered consistently across live preview ([caption-tools.tsx](../frontend/app/editor/caption-tools.tsx)), browser WebCodecs MP4 export ([render.worker.ts](../frontend/app/preview/browser-export/render.worker.ts)), and ASS export ([subtitles.ts](../shared/subtitles.ts)). Added compact, icon-driven, theme-matched `<TextBoxControls>` ([text-inspector.tsx](../frontend/app/editor/text-inspector.tsx), [inspector.css](../frontend/app/editor/inspector.css)) available in both `Text -> Effects` and every template's settings drawer ([studio.tsx](../frontend/app/editor/studio.tsx), [template-gallery.tsx](../frontend/app/editor/template-gallery.tsx)).
- Analyzed live Kalakar templates/motions and implemented **4 original high-craft templates** at the top of `Built-in` templates (`Clean Box Sweep`, `Clean Rise`, `Editorial Hero`, `Kinetic Glow`) plus smooth cubic ease-out / spring overshoot (`easeOutBack`) motion physics (`colorSweep`, `smoothRise`, `springPop`, `heroEmphasis`, `bounce`, `blurRise`, `slam`, and Hold `float`) across [editor.ts](../shared/editor.ts), [subtitles.ts](../shared/subtitles.ts), [transition-inspector.tsx](../frontend/app/editor/transition-inspector.tsx), [word-motion-inspector.tsx](../frontend/app/editor/word-motion-inspector.tsx), preview, and browser MP4 export.
- Verified with `npm run check`, `npm run lint`, and `npm test` (21 test files, 186 tests passed; 4 skipped in `worker/src/media.test.ts`), plus live browser QA on `http://localhost:3000/preview` with **0 JS/page errors**: Auto emphasis / Clear emphasis (`28` words), single-word edits vs `Apply to all emphasized` + `Reset all`, all 4 new templates rendering cleanly, and toggling/resizing `Text box` (`BG`, `W`, `H`, `Radius`, `Opacity`) on `Editorial Hero` updating `.video-caption` live. Note: existing saved browser drafts in `localStorage` without emphasis keep their saved words until `Auto emphasis` is clicked once.

## Editor separation, unrestricted Admin, and 7-day persistent login

- Scoped B-roll gallery, Audio gallery, multi-lane `Video 1..N` / `Audio 1..N` timeline tracks, direct preview transform handles, `MediaInspector`, and `MediaInOutDialog` strictly to the **Clipper editor** (`/clipper/editor/[clipId]`) in [studio.tsx](../frontend/app/editor/studio.tsx); the **Captioner editor** (`/editor/[id]` and `/preview`) stays dedicated to captions and source media.
- Removed restrictions for administrator accounts (`role === 'admin'`) across both the Express/MongoDB API ([app.ts](../backend/src/app.ts), [local-render.ts](../backend/src/local-render.ts)) and Hostinger MySQL API ([mysql-billing.ts](../backend/src/mysql-billing.ts), [mysql-generation.ts](../backend/src/mysql-generation.ts), [mysql-projects.ts](../backend/src/mysql-projects.ts), [mysql-server.ts](../backend/src/mysql-server.ts)) — unlimited Captioner/Clipper transcription usage, up to 10-hour clip duration (`36000 s`), no storage/job/1-project slot cap, and no local file-size cap ([studio/page.tsx](../frontend/app/studio/page.tsx)), with matching `Unlimited (Admin)` UI across [dashboard/page.tsx](../frontend/app/dashboard/page.tsx), [subscription/screen.tsx](../frontend/app/subscription/screen.tsx), [clipper/dashboard/page.tsx](../frontend/app/clipper/dashboard/page.tsx), [clipper/plans/page.tsx](../frontend/app/clipper/plans/page.tsx), and [clipper-chrome.tsx](../frontend/app/clipper/clipper-chrome.tsx). Normal users continue to share one account across Captioner (`/dashboard`, `/studio`, `/subscription`) and Clipper (`/clipper/dashboard`, `/clipper`, `/clipper/plans`) with independent usage ledgers and plans.
- Switched login sessions to persist for **7 days** across tabs, Captioner ↔ Clipper navigation, and browser restarts (`refreshAge = 7 * 24 * 3600` in [app.ts](../backend/src/app.ts), `sessionAge = 7d` in [mysql-server.ts](../backend/src/mysql-server.ts), shared `/api` cookie scope in [tab-session.ts](../frontend/app/tab-session.ts), and `localStorage` in [api.ts](../frontend/app/api.ts)). Also raised Hostinger MySQL `/local-transcribe` body cap to `8mb` and plan-based clip duration limits in [mysql-generation.ts](../backend/src/mysql-generation.ts).
- Verified with `npm run check`, `npm run lint`, and `npm test` (21 test files, 185 tests passed; 4 skipped in `worker/src/media.test.ts`), live local API E2E (admin login `cr_refresh` `Max-Age=604800`, concurrent project creation, 10 s Opus transcription in 3.3 s returning 6 Hinglish captions, cleanup), and browser QA on `http://localhost:3000`: `/preview` has no B-roll/Audio tabs or lanes, `/clipper/editor/suggested-1` has B-roll/Audio tabs and lanes with Edit inspector and **2.63 s** WebCodecs MP4 export, and `/dashboard`, `/subscription`, `/clipper/dashboard`, and `/clipper/plans` load with HTTP 200 and zero console errors. Remaining gap: paid Clipper Razorpay checkout stays disabled ("Checkout coming soon") until Clipper plan IDs are configured, and Hostinger production MySQL deployment still needs `backend/mysql/005-clipper-usage.sql` applied on deploy.

## Browser-first Studio mode without R2

- Added `BROWSER_FIRST_MEDIA=1` support in [app.ts](../backend/src/app.ts) and enabled it in `backend/.env` so new Studio projects stay browser-local in IndexedDB (instant preview, ~1.7 MB Opus OGG `/projects/:id/local-transcribe`, browser WebCodecs MP4 export with B-roll/audio layers, zero R2 uploads) while existing R2 projects (`source` set) remain readable.
- Raised local Studio upload cap to respect `maxUploadBytes` (1024 MiB) in [studio/page.tsx](../frontend/app/studio/page.tsx) and requested persistent browser storage (`navigator.storage.persist()`) in [saved-captions.ts](../frontend/app/preview/saved-captions.ts) when saving local videos.
- Verified live `/account` (`accountPreview: true`, `clipSeconds: 900`, `maxUploadMB: 1024`), existing R2 project compatibility, and `npm run check`, `npm run lint`, and `npm test` (21 test files, 185 tests passed, including a new browser-first boundary test in [app.test.ts](../backend/src/app.test.ts)).

## Local admin sync, Redis-free worker fallback, and Clipper transcription

- Added MongoDB administrator sync on API startup ([mongo-admin.ts](../backend/src/mongo-admin.ts), [server.ts](../backend/src/server.ts)) from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (falling back to `backend/.env.account-preview` in development) and allowed `localhost`/`127.0.0.1` origins in non-production ([app.ts](../backend/src/app.ts)).
- Added an offline-safe BullMQ timeout/circuit-breaker in [app.ts](../backend/src/app.ts) so `/admin` and job submission never hang when Redis is unreachable, and added a development-only MongoDB polling fallback in [worker/src/index.ts](../worker/src/index.ts) so uploaded Studio videos complete `metadata`, `transcription`, `render`, and `cleanup` jobs against R2, FFmpeg, and Deepgram/Gemini without requiring a local Redis daemon.
- Included `npm run preview:render` in the root `dev` script ([package.json](../package.json)), fixed local FFmpeg/temp paths in `backend/.env` and `worker/.env`, and surfaced failed subtitle messages in [clipper-workspace.tsx](../frontend/app/clipper/clipper-workspace.tsx) discovery notices.
- Verified admin login (`200`), `/admin` report (`200`, ~358 ms), automatic processing of an uploaded 4K 108-second Studio project (`duration`, `thumbnail`, and `preview` MP4 streaming HTTP `206` from R2), 125-second `/clipper/transcribe` via Deepgram (`200`, 65 captions), and `npm run check`, `npm run lint`, and `npm test` (21 files, 184 tests passed).

## Multi-lane B-roll and Audio editing in Captioner

- Enabled the **Audio gallery** and **B-roll** tabs and multi-lane timeline (`Video 1..N` above Captions, `Audio 1..N` below Audio, plus an empty lane) in both the main Captioner editor and Clipper.
- Extended `clipperMediaItemSchema` (`shared/editor.ts`) with optional `lane`, `fit` (`cover`/`contain`), `rotation`, `flipX`, `flipY`, `crop`, `radius`, `opacity`, `fadeIn`, `fadeOut`, and `muted`, raised the layer cap to 60, and added `shared/media-layer.ts` (`mediaLayerGeometry`, `mediaGainAt`, `mediaOpacityAt`) so preview CSS and `render.worker.ts` share exact layout, crop, rotation, flips, rounded corners, and linear fades.
- Added timeline body drag (preserving source `offset`), 6 px snapping to caption boundaries and the playhead, split at playhead, duplicate, lane up/down, delete (and `Delete`/`Backspace`), a missing-device indicator when IndexedDB assets are absent, and a centered **In/Out points** modal dialog (`media-inout-dialog.tsx`).
- Added direct preview transform handles (`media-transform-overlay.tsx`, zero store writes during drag), the **Edit → MediaInspector** panel (`media-inspector.tsx`) with Placement (`Full frame` hiding the original video in cover/contain or `Picture in picture`), Transform, Crop, Shape, Composite, and Audio (including unmuting video B-roll's own audio), plus smooth playback optimizations (`requestVideoFrameCallback`, 1.5 s pre-mounting capped at 4 video elements, memoised gallery/layers, and cached canvas video thumbnails).
- Added a non-browser export guard in `studio.tsx` when cloud export is triggered with `clipperMedia` layers.
- Verified with `npm run check`, `npm run lint`, and `npm test` (20 test files, 181 tests passed, including 6 new tests in `shared/media-layer.test.ts`), plus browser QA on `http://localhost:3000/preview` and `http://localhost:3000/clipper/editor/suggested-1` (stock B-roll/audio insertion, move/trim/split, preview handles, full-frame original hiding, crop/rotation/opacity, centered In/Out dialog, reload persistence, and browser MP4 export). Remaining gaps: media assets live in browser IndexedDB only, server/worker FFmpeg export does not support `clipperMedia`, and long-clip / 4K multi-layer throughput is not measured.

## Visible Clipper stock galleries and 4K benchmark

- The B-roll tab opens a video-card grid on Stock footage → Videos. Clips can switch to Images or All, and Your uploads shows image thumbnails or video poster frames. Added the CC0 Rainbow over Murchison Falls footage. Local Edge verified video cards, format switching, uploaded video thumbnails and video B-roll export.
- Put Audio gallery and B-roll next to Captions in the left editor rail. Added searchable Stock and Your media views, B-roll thumbnails, playable previews, uploads, and one-click timeline insertion. The bundled starter catalog uses credited CC0 ambience, CC0 footage, and a NASA public-domain image. It loads locally and avoids third-party preview and import stalls. Sources and benchmark instructions are in [Clipper stock media](CLIPPER-STOCK.md).
- Replaced repeated B-roll decoder seeks with sequential decoding and pooled canvases. Added the correct AVC level probes for 4K at 30 and 60 fps.
- A 65-second local Edge benchmark with two added audio layers and moving picture-in-picture B-roll exported at 2160 × 3840 and 30 fps in 36.1 seconds versus 63.7 seconds before the optimization on an i7-11700F and RTX 3050. The encoded H.264 and AAC streams matched between runs. Longer projects, 4K60 throughput, and other devices were outside this measurement.

## Clipper media tracks and local galleries

- Added searchable, persistent local Audio and B-roll galleries with upload, preview and favourites. The Clipper editor has independent timeline lanes with drag, edge trim, keyboard adjustments, exact start and end fields, audio volume, and full-frame or positioned picture-in-picture B-roll.
- The editor preview, Clipper review and browser export use the same saved media placements and source offsets. Browser export mixes added audio with source speech and composites image or muted video B-roll below captions. Changing the source trim rebases media while keeping library files intact.
- Reopening an unchanged clip reuses its prepared video. The browser skips redundant framing passes on matching aspect ratios, reuses local media files, and runs export in a worker. Long-clip and 4K multi-track performance have still to be measured.
- Local Edge tests passed media upload, drag and trim, preview, reload, reopen, image and video B-roll MP4 export, and measured audio mix gain. The prior captioned and batch export and mobile/editor handoff checks also passed. TypeScript, ESLint and 17 focused tests passed.

## Dedicated Clipper editor and word emphasis

- Clipper opens a dedicated editor route with the shared Captioner workspace and clip-specific local media storage. Legacy handoff URLs and the existing Clipper session format remain readable.
- Templates can apply the current project style to all other clips in one IndexedDB transaction. Batch apply keeps caption text, timing, and individual overrides. Batch undo restores the other clips' previous project styles.
- New Clipper captions suggest emphasis using Unicode numeric tokens and meaningful-word heuristics. Existing drafts can opt in with Suggest emphasis. Word controls can target a selected word or all currently emphasized words in the clip. Preview and browser export consume the same stored word metadata.
- Local Edge passed template batch apply and undo, grouped and individual word effects, draft reload, captioned MP4 re-export, and the upload and Editor handoff regression. TypeScript, ESLint, and 17 focused tests passed. Independent audio and B-roll tracks are pending.

## Clipper MP4 export and Editor panels

- Clipper now applies the same trim and framing step as Editor handoff before exporting through the shared caption renderer. The renderer clears each frame before compositing, so old captions cannot remain in uncovered pixels.
- Single and batch exports prompt for resolution, frame rate, and quality. The Editor's outer panels and caption rows use borderless surfaces with selection and keyboard focus indicators.
- Edge rendered a captioned 720 × 1280 MP4 at 60 fps, then exported a batch and handed the captioned clip to the Editor. Sampled frames showed the video filling the frame and captions clearing between cues. Browser checks also verified the Editor panel and row borders.

## Local Clipper subtitle regeneration

- Enabled the signed-in Clipper transcription relay as a development opt-in for the Express API. Regeneration surfaces sign-in, service availability, allowance, and transcription errors. The light-theme Plans button uses white text.
- A signed-in local API smoke test returned six Deepgram captions from bundled sample audio and recorded 11 seconds in the Clipper allowance. The temporary account and session were removed.

## Clipper preview controls

- Matched the Editor preview structure with an action toolbar above the picture and a separate playback bar below it. The toolbar includes Safe View, framing, captions, editing, and export. Playback includes clip-relative seeking, repeat, volume, speed, and fullscreen.
- Made toolbar controls icon-only and constrained the grid and aspect selectors to icon width. The seek bar uses a 2 px progress track aligned to the picture, with a thumb on hover or keyboard focus. Browser acceptance verified compact aspect selection and seeking with the styled slider.
- TypeScript, ESLint, and the Clipper browser acceptance test passed. The browser test verified toolbar and playback placement, Safe View selection, aspect switching, seeking, playback speed, stopping at the trim end, and Editor handoff.

## Local sign-in verification

- Configured the ignored local backend environment for Google OAuth. The frontend auth endpoint enabled Google, and the localhost callback reached Google's account sign-in screen. Interactive consent is pending.
- The local MongoDB backend returned HTTP 401 for invalid email and password credentials. Successful sign-in with an existing account remains unverified. Local password reset email requires SMTP configuration. All 27 backend app tests passed.

## Clipper product routes and usage

- Clipper plans and support stay in the Clipper shell. Clip editing keeps the shared templates and saves back to the Clipper draft.
- MySQL now uses a dedicated Clipper monthly transcription ledger. Apply `backend/mysql/005-clipper-usage.sql` before deploying the API. The existing 30-minute monthly allowance is used for Clipper Free, and browser export has a fixed Clipper policy independent of Captioner subscriptions. Paid Clipper checkout and separate admin reports remain pending.

## Product switch shell alignment

- Removed the Clipper Studio link from the Captioner sidebar and placed the Captioner/Clipper switch in the centered top toolbar across Captioner, Clipper, and admin shell routes. Removed the toolbar fill and separator and hid the Clipper rail scrollbar indicator.
- `npm run check` and `npm run lint` passed.
- Product accounting remains only partly separated: the local Express Clipper transcription path uses `users.clipperUsage`, but the Hostinger MySQL server has no Clipper transcription or usage routes. Admin reporting does not expose Clipper usage yet. Clipper plan pricing, allowances, and Razorpay plan IDs are not specified, so separate paid plans and production admin views remain pending.

## Borderless product sections

- Removed outlines and shadows from account/dashboard panels, admin content panels and stats, pricing cards, Clipper cards, and dashboard detail tiles. Controls and table row separators retain their own affordances.
- `git diff --check` passed.

## Clipper branding alignment

- Matched the dark Clipper shell and dashboard to Captioner's neutral surfaces and mint-green accent. Replaced Clipper's lowercase sidebar wordmark with the Captionroom icon and title case mark.
- Root/frontend TypeScript, ESLint, and `git diff --check` passed.

## Clipper dashboard surface polish

- Updated the Clipper dashboard with a near-black dark background, borderless cards and inset navigation, and reduced main-content spacing. Checked dark and light desktop screenshots, card border widths, and 320 px layout. The focused Clipper review/dashboard regression and diff check passed.

## Dashboard product switch

- Added the shared Captioner/Clipper switch to the two dashboard headers. Removed the mode switch from the editor and Clipper review workspace, retaining editor handoff return navigation. Two focused Edge scenarios passed, including both dashboard directions and editor round-trip. Verified the switch fits at 320 px in both dashboards. Frontend TypeScript, targeted ESLint and the diff check passed.

## Public workflow cards redesign

- Redesigned the Captioner and Clipper starting-point cards with prominent product links, balanced preview layouts, and selectable clip examples that update the displayed frame and source range. Light and dark desktop and 320 px mobile layouts were visually checked. All four landing browser scenarios passed across the suite and desktop rerun. Frontend TypeScript, targeted ESLint and the diff check passed.

## Clipper timeline hover and settings alignment

- Made frame-strip and source-ruler hover colors theme-aware, and aligned clip-length, count, and Apply changes controls using the available panel width. Edge passed the two focused Clipper cases and the hover/alignment regression rerun in light and dark themes. Checked 1920, 1440, 1024, and 320 px without overflow.

## Clipper dashboard and review-first workflow

- Added a dedicated Clipper dashboard and review shell with a shared account menu, product navigation, Clipper-only monthly transcription balance, local draft and favourite summaries. The existing account export-plan limits still apply to MP4 rendering.
- Moved the whole-video timeline above the review area. Added a compact one-by-one layout, grid and list views, clip search, persistent favourites, editable workspace name, playback/render keyboard shortcuts, and platform post-text copy controls. Removed the Clipper template gallery and subtitle-generation buttons. Captioner handoff retains saved subtitles and can generate new ones using Clipper's audio-transcription allowance.
- Added a complete public Clipper landing story with review features, use cases and product FAQ, and corrected light-theme frame placeholders, dashboard controls and responsive layout. Existing local drafts remain single-workspace records.
- Localhost Edge passed all nine Clipper and landing tests, including real single/batch MP4 inspection, Captioner round-trip, review filters, saved names/favourites, 4-to-8 clip discovery, and desktop/320 px mobile light/dark checks. The dashboard account balance was verified with an account fixture. Root/frontend TypeScript, targeted ESLint and 43 focused Vitest cases passed. Live cloud transcription was not exercised; hosted Clipper transcription still depends on the deployment relay.

## Clipper settings and caption preview

- Removed the collapsible Setup panel. Caption and video settings are always visible beneath the source timeline, with Apply changes dedicated to clip length and count (including the new four-clip option). Captions default to plain text, and the active clip's template strip appears directly below the preview after subtitle generation.
- Re-finding clips preserves existing same-range editors and rebuilds subtitles for new overlapping ranges from the source cues. Template and alignment changes apply to the clip immediately and persist. Paused previews use a visible cue, and playback uses the same caption blocks as export. Shared overlay styles now load directly with the caption renderer, correcting broken line wrapping in Clipper.
- Aligned preview controls and the trim toolbar, fixed theme-aware clip title inputs, and made the mobile header and suggested clip list more compact.
- Localhost Edge passed all five Clipper scenarios, including the 4-to-8 clip change without losing ready subtitles, live template changes, paused playback, refresh persistence, light/dark desktop and 320 px mobile layouts, real single and batch MP4 exports using the Studio-plan fixture, and the Captioner round-trip with browser beta enabled. All four landing regression scenarios also passed. Root and frontend TypeScript, targeted ESLint, 43 focused Vitest cases and the diff check passed. Subtitle generation checks reused the bundled transcript; live cloud transcription was not exercised.

## Landing navigation and hover polish

- Widened both landing product switches, styled theme controls, and corrected CTA, workflow, export-format, size and accent hover contrast. Workflow descriptions wrap inside each tab and accent swatches are circular.
- Localhost Edge checks passed all five focused landing scenarios, with desktop and 320 px mobile navigation verified in light and dark themes. Frontend TypeScript, targeted ESLint and the diff check passed.

## Main branch verification

- The production webpack build generated all 20 routes. Root and frontend TypeScript, ESLint and 36 focused Vitest cases passed.
- The Edge run passed seven Clipper and landing scenarios. The trim test now scrolls the handle into view before dragging and passed two focused reruns.

## Compact mobile landing navigation

- The Captioner and Clipper public landing headers fit the brand, product switch and one Light/Dark/System theme control in one row on mobile. Clipper's hero links to sign-in and returns signed-in users to the Clipper dashboard.
- Four targeted Edge landing checks passed, including both 320 px headers, theme switching, the hero sign-in destination and desktop/tablet/mobile layouts. Frontend TypeScript and targeted ESLint passed.

## Upload-only Clipper

- Removed link entry points, link playback prompts, and the YouTube walkthrough from the Clipper workspace and landing pages. Old `?yt=` URLs open the file picker screen without querying YouTube. Saved drafts with local video files still restore.
- All eight Clipper and landing Edge scenarios passed, including local upload, frame strips, trimming, subtitle generation, Captioner handoff, and real single and batch MP4 export. Frontend TypeScript, targeted ESLint, and the diff check passed.

## Whole-video timeline and Clipper preview controls

- Added a zoomable source timeline with every clip range and a whole-video playhead. Scrollable frame strips sample each clip from the attached file and switch the active preview. The selected clip can be trimmed from the source ruler or the detailed trim strip using pointer or keyboard controls.
- Made Play clip visible after attachment and exposed Attach video to play in the same toolbar for transcript-only sources. Added Captioner Safe View presets and opacity, center and thirds alignment guides, aspect ratio, volume and mute, and caption alignment for generated clips. Fixed the selected clip button surface in light mode.
- Five Clipper Edge scenarios passed, including real frame strips, clip switching, clip-bound playback and Captioner handoff. The focused rerun verified source-ruler trimming and caption alignment. Frontend TypeScript, targeted ESLint and the diff check passed. YouTube imports still require a local video file for playback and frame sampling.

## Local stack restart

- Stopped the competing CareAcross frontend on port 3000 and restarted Captionroom on 3000, its media renderer on 5001, and its account API on 5002. The Captionroom homepage, Clipper, login page, and both proxied health routes returned HTTP 200 through `localhost:3000`.

## Linked clips, bounded playback and trim workbench (2026-12-23)

- Removed the YouTube embed from Clipper. A link supplies transcript suggestions. Attaching the original video once keeps the suggested ranges, enables local playback and export, and opens the trimmed file directly in Captioner. If browser storage cannot retain a linked source, the suggestions and edits are saved so the source can be reattached.
- The selected clip now has a local playback clock and scrubber, ten decoded source frames, and a moving playhead. Playback stops at the trim out-point. Drag or keyboard trim handles adjust the source range, the playhead can set either trim boundary, and the surrounding-frames control exposes nearby source footage.
- Selected aspect ratio applies to the native preview, Clipper MP4 and Captioner handoff. The handoff exports only the selected range with its crop and rebases captions to the trimmed clip. Clip cards constrain long titles and reasons.
- All five Clipper Edge cases passed, including drag and keyboard trimming, rejecting a short attachment, real source frames, stopping at the selected out-point, and handing off a 3-second square clip with the original attachment surviving return and reload. The YouTube metadata response used a fixture. Frontend TypeScript, targeted ESLint and 12 focused Vitest tests passed.

## Clipper Studio, local media and face follow (2026-12-23)

- Restarted Captionroom on port 3000 with the local renderer on 5001 and the account preview on 5002. Browser login redirected to the Clipper dashboard, and the same tab reached the administrator API with HTTP 200.
- Added the Clipper dashboard using the Captionroom session and a separate 30-minute monthly audio balance. Source video and drafts stay in the browser. The local account preview accepts extracted Opus speech for cloud transcription. A real Hindi request returned four cues, charged eight Clipper seconds, and left Captioner credits unchanged. Hosted Clipper transcription requires a backend deployment with the transcription relay.
- Added decoded source frames to the trim timeline, rendered template captions with the editor overlay, refined clip cards and mobile landing typography, and bundled DM Serif Text and Space Mono for preview and export.
- Transcript suggestions prioritize complete endings and independent starts and reject overlapping ranges. Audio-only fallback identifies candidates by energy and pauses. Silent ranges are marked for manual review.
- Face follow samples the selected clip in the browser and tracks one face with a smoothed crop. The track is saved per clip and reused for direct Clipper MP4 export. Edge activated face follow on real footage and exported a 720 × 720, 5.01-second MP4 that matched the square preview. Active-speaker switching and transferring the crop into Captioner are pending.
- Edge passed 8 Clipper and landing scenarios. The loaded workspace and dashboard fit 320 px. TypeScript, targeted ESLint and the focused Vitest suite passed.

## Local admin login on custom ports (2026-12-23)

- Fixed the account preview origin check for the alternate loopback hostname on the configured port. After restarting the account preview, real admin login, account and admin API requests returned HTTP 200 through both `localhost:3100` and `127.0.0.1:3100`. A different port still returned HTTP 403. Root TypeScript and targeted ESLint passed.

## Compact Clipper and mobile homepage navigation (2026-12-23)

- Fixed Clipper's dark palette selector and prevented global button hover styling from covering clip titles. Tightened the source, batch controls, preview, trim and results layout. Setup details now stay collapsed until opened.
- Added a mobile homepage menu for the workspace demo, sample editor and sign-in. The product switch, theme controls and Studio entry remain directly accessible.
- Edge passed all five Clipper scenarios on port 3100, including computed dark background and hover checks, the loaded workspace and homepage menu at 320 px, and real MP4 export with a Studio plan fixture. Frontend TypeScript, targeted ESLint and the diff check passed. Live cloud transcription remains unverified.

## Local Clipper acceptance check (2026-12-23)

- Restarted Captionroom at `http://localhost:3100/clipper` with browser beta enabled. Port `3000` was serving CareAcross. The frontend proxies to the local media service on `5001` and the account preview on `5002`. Both proxied health endpoints and `/clipper` returned HTTP 200.
- Edge verified local upload and suggestions, independent trims, sample subtitles and preview, the Captioner round-trip and reload persistence, and real single and batch MP4 exports. The landing, mobile, theme persistence and YouTube fixture test passed after replacing network-idle waits with page readiness assertions. All five Clipper scenarios passed across the suite run and the focused rerun. The two related Vitest files passed all 12 tests.
- MP4 tests used a Studio plan fixture, and the YouTube test used a transcript fixture. Live cloud transcription and signed-in export remain unverified. Turbopack warned about the dark theme selector in `clipper.css`.

## Complete Captionroom Clipper flow, round-trip persistence, `/clip` landing, and Light/Dark/System themes (2026-12-23)

- **Separate public landing pages & mode switcher:** Added a visible `Captioner | Clipper` switch to the public homepage header (`/` in `frontend/app/captionroom-landing.tsx`) and created a dedicated Clipper public landing page at `/clip` (`frontend/app/clip/page.tsx`, `frontend/app/clip/clipper-landing.tsx`, `frontend/app/clip/clipper-landing.module.css`) telling the 4-step story (`Upload a video` → `Review suggested clips` → `Add subtitles` → `Download`) with primary CTA **Find clips in my video** (`/clipper`) and secondary YouTube link input (`?yt=...`) displaying `"For MP4 export, open the selected range with your original video file."`.
- **Auto-discovery & review workspace (`frontend/app/clipper/clipper-workspace.tsx`, `frontend/app/clipper/clipper-media.ts`):**
  - Prominent local video drop zone + **Choose video** lead (with filename, duration, and captured frame thumbnail), automatic clip discovery (`Reading video` → `Transcribing audio` → `Finding clips`, with Cancel/Retry and manual fallback), single-pass transcription reuse when signed in (`transcribeSourceVideoOnce`) with on-device audio peak/pause fallback (`browserAnalyzeAudioEnergy` + `suggestClipsFromAudioEnergy`), and a lightweight **collapsible setup panel** (language, writing system, clip length, clip count, aspect ratio, and Captionroom templates).
  - Review banner above results, per-clip thumbnails, selection checkboxes, `Select all`, subtitle/export statuses, one active player with live `CaptionOverlay` preview, and shared draggable trim timeline (preserving other clips/selections/subtitles when editing one clip, and flagging edited clips as stale with explicit regeneration if re-trimmed).
  - **Generate subtitles for selected clips (K)** and **Generate subtitles for all clips (N)** with per-clip status/retry.
  - **Download MP4** per clip + **Download selected (K)** + **Download all (N)** with bounded concurrency (`1` WebCodecs worker at a time), per-clip progress/cancel/retry, explicit modal choice (`Generate subtitles first` vs `Download without subtitles`) when clips lack subtitles, plan-limit checks via `browserExportIssue`, and a **"Ready to save"** fallback tray if the browser blocks multi-download.
- **Captioner round-trip persistence (`frontend/app/preview/saved-captions.ts`, `frontend/app/preview/workspace.tsx`, `frontend/app/editor/studio.tsx`):**
  - Persisted Clipper session state in IndexedDB (`captionroom-clipper-session-v1`). Clicking **Open in Captioner** trims the clip to `00:00` into the isolated `captionroom-clipper-draft` scope (`/preview?from=clipper&clipId=...`) without touching the standalone `/preview` draft. Editing in Captioner syncs updated captions & template back to the exact clip via `syncClipperClipEditor`, with a **← Back to Clipper** header button.
- **Light / Dark / System theme (`frontend/app/theme.tsx`, `frontend/app/providers.tsx`):** Persists `captionroom-theme` in `localStorage`, applies `html[data-theme="light" | "dark"]`, and styles `/`, `/clip`, and `/clipper` consistently across both themes.
- **Verified results:**
  - `npm run check`, `npm run lint` (0 errors), Vitest (**4/4 files, 41/41 tests**), and Hostinger production build (`CAPTIONROOM_BROWSER_BETA=1 npm run build:hostinger`, **19/19 routes in 13 s**) passed.
  - Real Microsoft Edge Playwright suites (`frontend/tests/clipper.spec.ts` + `frontend/tests/landing-below-hero.spec.ts` against production build `http://localhost:3108`): **8/8 passed (45.4 s)**:
    - **Verified with real media (unmocked media/WebCodecs/IndexedDB):** local `mr-finance-demo.mp4` upload & audio-peak multi-clip detection (`1.6 s`), editing Clip #1 (`10s–18s`) while Clip #2 stays untouched, selected vs all subtitle generation + live `CaptionOverlay` preview (`1.4 s`), Captioner round-trip edit + `← Back to Clipper` + reload persistence + standalone `/preview` 44s draft isolation (`5.9 s`), real single middle-clip (`10s–18s`) WebCodecs MP4 export inspected via `mediabunny` (`H.264 + AAC`, `~8.0 s`) + Edge `AudioContext.decodeAudioData` (non-silent speech energy) AND 2-clip batch `Download selected (2)` → `Ready to save (2 MP4s)` (`10.0 s`), both public landing URLs (`/` and `/clip`), switcher navigation + Back/refresh, Light/Dark theme persistence, and 1440/1024/390px zero horizontal overflow (`17.7 s`).
    - **Mocked in automated tests:** `/api/account` returned a fixture `web-studio` plan in Test 5 so browser MP4 export ran without live billing login; `/api/clipper/youtube` returned a deterministic fixture in Test 6 for the short-file (`01:00` vs `00:43`) guard (live unmocked YouTube InnerTube transcript extraction was verified separately earlier on `UF8uR6Z6KLc`, `arj7oStGLkU`, and `LXb3EKWsInQ`).

## Landing sections below Captionroom hero (2026-12-23)

- Preserved the existing hero (`frontend/app/captionroom-landing.tsx` headline, floating navigation, and embedded `PreviewWorkspace`) and built all 6 responsive sections below it using the hero's visual system (`#FAFBFA` canvas, `#141C2D` ink, `#205E4D` forest green, `#E0F4EA` pale mint, `#DCE5E1` border, `#485364` muted slate, `Bricolage Grotesque` + `Inter`) across `frontend/app/landing-below-data.ts`, `frontend/app/landing-sections-core.tsx`, `frontend/app/landing-sections-more.tsx`, and `frontend/app/landing-below-hero.module.css`:
  1. **Choose your starting point** (`Start with a clip or a full video.`): Equal-height **Captioner** (portrait video, active caption row, 3 live editable controls, playhead highlight) and **Clipper** (wide source frame, real `/videos/finance-waveform.png`, animated mint trim selection).
  2. **Follow one clip through the workflow** (`From raw footage to a finished reel.`): Clickable & Arrow-key operable 3-step panel (`Find the moment` → `Refine the captions` → `Export the reel`) with thin progress line, stationary portrait video frame, and step-specific motions (trim handles, `00:00` word highlights, one-shot export progress + drawn checkmark).
  3. **Animated template gallery** (`Find your caption style.`): 4 equal 9:16 cards using the real `CaptionOverlay` renderer (`Editorial Word Rise`, `Rising Words, 2 lines`, `Liquid Glass`, `Jade Spotlight`) on the same sample reel (`/videos/finance-0.mp4` + `/videos/finance-0.webp`), hover/focus muted playback with offscreen auto-pause, and accessible 9:16 phone modal (`Escape` close + focus return to triggering card).
  4. **Start with a YouTube link**: Split card with pasted link, `Auto` / `English` / `Hindi` transcript language selector, thin mint animated bridge, `Transcript available` (sequential suggestions updating trim range) and `Transcript unavailable` (persistent preview + manual range sliders) states, and visible MP4 original-file notice.
  5. **Ready for the next cut**: Portrait reel paired with selectable `Captioned MP4`, `SRT`, `WebVTT`, and `ASS` delivery panel with one-shot export arrow + drawn check, linking directly to the editor's existing access rules.
  6. **FAQ, closing CTA, and compact footer**: 4-question accordion, pale-mint closing panel (`Your next reel starts here.`) with mini finished reel + `Try sample editor`, and compact footer (`Studio`, `Clipper`, `Templates`, `FAQ`).
- **Verified results:**
  - `npm run check`, `npm run lint` (0 errors), and fresh Hostinger production build (`CAPTIONROOM_BROWSER_BETA=1 npm run build:hostinger`, 18/18 routes in 13 s) passed.
  - Microsoft Edge Playwright suite (`frontend/tests/landing-below-hero.spec.ts` against production build): **3/3 passed (18.0 s)** across **1440px** (hero preserved, equal-height cards, stationary workflow video frame, template modal `Escape` + focus return, YouTube available/unavailable + Hindi titles, delivery formats, 4 FAQs, zero overflow), **1024px** (2-column template gallery, zero overflow), and **390px + `prefers-reduced-motion: reduce`** (stacked cards, immediate completed states, ≥44px tap targets, zero overflow).

## Clipper v1 (zero-VPS browser-first flow) (2026-12-23)

- Added the standalone `/clipper` workspace (`frontend/app/clipper/page.tsx`, `frontend/app/clipper/clipper-workspace.tsx`, `frontend/app/clipper/clipper.css`) with a non-intrusive `Captioner | Clipper` switcher in the non-embedded studio header (`frontend/app/editor/studio.tsx`).
- **Set up your clips pre-generation screen (2026-12-23):** Added `frontend/app/clipper/clipper-setup.tsx` (matching Captionroom's white/mint visual language) shown after selecting a local video or YouTube link and before clicking **Get clips →**. Supports **Spoken language** (`Auto`, `English`, `Hindi`), **Writing system** (`Roman Hinglish`, `Devanagari`), **Clip length** (`Auto`, `Under 30s`, `30s to 60s`, `60s to 90s`), **Number of clips** (`Auto`, `3`, `5`, `8`), **Aspect ratio** (`9:16`, `1:1`, `16:9`), and **Starting Template** (`No template`, `Shadow plate`, `Editorial Word Rise`, `Rising Words, 2 lines`, `Liquid Glass`, `Jade spotlight`). Clicking **Open in Captioner** applies the chosen template and script directly in `buildClipEditorDraft`. Verified with `npm run check`, `npm run lint`, Vitest (`41/41`), and Edge Playwright (`frontend/tests/clipper.spec.ts` **4/4 passed in 33.9 s**).
- **Local video auto multi-clip detection (2026-12-23):** Added streaming audio RMS envelope scanning (`kind: 'analyze'` in `frontend/app/preview/browser-export/render.worker.ts` + `browserAnalyzeAudioEnergy` in `client.ts`) and `suggestClipsFromAudioEnergy` in `shared/clipper.ts`. Uploading any local video without saved captions automatically detects 3–5 non-overlapping best-moment clips directly in the browser (snapping start/end to nearby speech pauses, with silent-video fallback) in ~2s with zero server load. Verified with `npm run check`, `npm run lint`, Vitest (`41/41` tests including `suggestClipsFromAudioEnergy`), and Edge Playwright (`frontend/tests/clipper.spec.ts` **4/4 passed in 40.6 s**, Test 4 auto-detected 3+ scored clips in **2.1 s**).
- **Local video flow:** Select a local video (or load the bundled sample reel), preview inside a single player synced to the active clip bounds, trim clip start/end with draggable timeline handles or numeric inputs, and click **Open in Captioner**.
- **Browser-side trim & timestamp rebasing:** Added `kind: 'trim'` to `frontend/app/preview/browser-export/render.worker.ts` and `browserTrimClip` in `frontend/app/preview/browser-export/client.ts` using `mediabunny`'s `Conversion.init(..., trim: { start, end })` so trimmed MP4s start video and audio at `0.00s` from the chosen timestamp. Added `shared/clipper.ts` (`rebaseCaptionsForClip`, `buildClipEditorDraft`, `clampClipRange`, `parseYouTubeVideoId`, `suggestClipsFromTranscript`) so overlapping captions and word timings shift to `0.00s` before opening in `/preview?from=clipper` (or `/editor/<scope>`).
- **YouTube link discovery (zero VPS):** Added `frontend/app/api/clipper/youtube/route.ts` to validate YouTube URLs, fetch oEmbed metadata + transcript tracks (with optional `SUPADATA_API_KEY` support), suggest 3–5 clips when transcript is available, and fall back cleanly to manual clip selection on the trim timeline when unavailable. Clicking **Select original video & Open in Captioner** applies the selected timestamps and rebased captions to the user's original local MP4 for browser export.
- **Transcript language preference:** Added `Auto (EN/HI)` / `English` / `Hindi (हिन्दी)` selector in `frontend/app/clipper/clipper-workspace.tsx` and `lang` parameter handling in `frontend/app/api/clipper/youtube/route.ts` + `shared/clipper.ts` (`Auto` defaults to English-first with Hindi fallback; switching language auto-reloads the loaded YouTube clip suggestions).
- **Verified results:**
  - `npm run check` (`tsc --noEmit` root + frontend), `npm run lint` (0 errors), and Vitest (`shared/clipper.test.ts`, `frontend/app/preview/browser-export/client.test.ts`, `shared/subtitles.test.ts`, `shared/caption-features.test.ts`: 4/4 files, 39/39 tests) passed.
  - Fresh Hostinger production Webpack build (`CAPTIONROOM_BROWSER_BETA=1 npm run build:hostinger` after the `route.ts` InnerTube + language-selector updates): **passed (18/18 routes in 29 s, including `/clipper` and `/api/clipper/youtube`)**.
  - Unmocked Edge smoke test against the built production server (`next start -p 3105` with `CAPTIONROOM_BROWSER_BETA=1`):
    - `arj7oStGLkU` (`Auto/EN`): **5 English clips** (`"But then, actually, the paper would come along, and"`).
    - Switched dropdown to `Hindi (हिन्दी)`: **5 Hindi clips** (`"लेकिन फिर, वास्तव में, पेपर आता है, और फिर"`).
    - `LXb3EKWsInQ` (no captions): graceful manual fallback notice (`Transcript unavailable for this video. Set start and end manually on the trim timeline.`), `1` manual clip, and YouTube embed preview.
  - Full Microsoft Edge WebCodecs Playwright suite (`frontend/tests/clipper.spec.ts`) against the built production server (`http://localhost:3105`): **3/3 passed (17.6 s)** — local middle trim (`10s–18s`) + template + WebCodecs MP4 export + Edge audio/video check (`7.5 s`), YouTube paths + short-file error + original MP4 handoff (`3.5 s`), and handoff isolation + reload persistence (`4.5 s`).
  - **Remaining staging gate before publish:** Because YouTube InnerTube is undocumented and datacenter IPs can be rate-limited differently from local IPs, deploy to a Hostinger staging/preview URL first and repeat the unmocked `arj7oStGLkU` + `LXb3EKWsInQ` smoke test from Hostinger's IP (configure `SUPADATA_API_KEY` if Hostinger's IP is rate-limited by YouTube). No commit, push, or deploy has been made yet.
  - Live verification caught and fixed 5 real defects before release: (1) `./editor.ts` import extension for Next.js Turbopack/Webpack parity, (2) clamping rebased caption `end` to actual encoded `trimmedInfo.duration - 0.01`, (3) setting `timingSource: 'estimated'` + strict token-aligned word timings to satisfy `editorSchema`, (4) loading signed-in account `mediaLimits` in `PreviewWorkspace` so Creator/Studio users can export directly from `/preview?from=clipper`, and (5) using YouTube's InnerTube `ANDROID` player endpoint because web watch-page `timedtext` URLs returned empty 0-byte bodies.

## Captionroom landing page redesign

- The hero embeds the same interactive workspace used by the standalone sample editor, with a white palette and wider video pane. The hero is the only landing section.
- The embedded workspace loads a session-only Roman Hinglish sample with the original word timings. It uses the editor's real audio waveform, timeline, controls, and template catalog.
- Verified mobile layout, signup and recovery navigation, standalone sample editing and SRT export, and embedded playback, waveform rendering, caption editing, and template selection with Playwright.
- The landing editor enforces desktop minimum widths for both side panes and reserves timeline height based on track size. Browser checks cover the resize limits, visible video and audio tracks, and inspector tab label fit.
- The public hero follows the supplied reference with floating navigation, Bricolage Grotesque display typography, a two-tone headline, and a dotted mint-and-slate backdrop. The workspace retains its existing layout and controls.

## Full browser-only MP4 export parity & Hostinger deployment (2026-12-22)

- **Batch 1 (video B-Roll, clip transforms, audio volume):** Upgraded `frontend/app/preview/browser-export/render.worker.ts` with lazy `CanvasSink` decoding for video B-Roll overlays (aspect-preserving cover crop, rounded PiP / cutaway), full `clipMask` transforms matching `videoClipStyle` (`zoomX`/`zoomY`, `x`/`y`, `rotation`, `flipX`/`flipY`, `left`/`right`/`top`/`bottom` crop, `softness` feather mask, `rounded`, `opacity`, and `videoFilter`), and planar Float32 PCM volume gain.
- **Batch 2 (audio replacement, speech cleanup, pitch-safe speed):** Added pure-TypeScript DSP (`frontend/app/preview/browser-export/audio-dsp.ts`: gain clamp, 80 Hz Butterworth high-pass + soft gate + 3:1 compressor/limiter, and WSOLA pitch-preserving time-stretch `0.5×–2.0×`), browser-only stream-copy helpers (`frontend/app/preview/browser-export/audio-media.ts`: `cleanAudioInBrowser`, `replaceAudioInBrowser`), and a timestamp-scaled `VideoSampleSink` → `CanvasSource` + `AudioSampleSource` pipeline in `render.worker.ts` when speed/audio DSP/replacement are active.
- **Batch 3 (in-browser AI subject masking):** Added lazy-loaded `@mediapipe/tasks-vision` person segmentation (`frontend/app/preview/browser-export/subject-mask.ts`, GPU WebGL with CPU fallback, WASM loaded on-demand from jsDelivr CDN, feathered grayscale H.264 `mask.mp4` output compatible with `<SubjectMaskCanvas>` and WebCodecs/FFmpeg export). Enabled `onGenerateMask`, `onCleanAudio`, and `onImportAudio` in `browserOnly` / `browserBeta` modes (`frontend/app/preview/workspace.tsx`).
- **Remaining guards in `client.ts`:** Plan checks, missing B-Roll files (`Re-attach "..."`), and unmasked `Head Accent` cues (no server round-trip or false template fallback).
- **Verified results:**
  - `npm run check`, `npm run lint`, and Vitest (**7/7 files, 74/74 tests**: `audio-dsp.test.ts`, `client.test.ts`, `subtitles.test.ts`, `caption-features.test.ts`, `deepgram.test.ts`, `gemini.test.ts`, `account-purge.test.ts`) passed.
  - Real Edge WebCodecs Playwright suite (`frontend/tests/browser-export.spec.ts` against `http://127.0.0.1:3100`): **3/3 passed (45.3 s)** — `advanced templates, ink loop, word pill, per-word styles and emojis` (26.3 s), `clip transforms, audio volume, cleanup, and pitch-safe speed` (7.8 s), and `basic browser export` missing-file fallback (7.8 s).
  - Hostinger production Webpack build (`CAPTIONROOM_BROWSER_BETA=1 npm run build:hostinger` using `tsconfig.build.json`): **passed cleanly (17/17 routes, 1m 14s)**.
  - *Note:* Live in-browser MediaPipe mask generation downloads its WASM/model on first button click in a user browser (not exercised end-to-end offline inside Playwright); all TypeScript types, dynamic import bundling, and downstream `mask.mp4` compositing are verified.

## Browser export parity for templates, effects, emojis, fonts, and image B-Roll (2026-12-22)

- **Root cause:** On Hostinger (`https://painted-floralwhite-coyote-93.hostingersite.com`), exports run in the browser WebCodecs worker (`frontend/app/preview/browser-export/render.worker.ts`), and `browserExportIssue` in `frontend/app/preview/browser-export/client.ts` blocked `templateId`, `editorialRise`, `risingWords`, `wordPill`, `wordSpotlight`, `softReveal`, `decoration: 'inkLoop'` (`Afterlight`/`Ribbon Trace`), `layer !== 'front'`, per-word styles/emphasis, inline emojis, custom fonts, and B-Roll — forcing users onto `"Download MP4 with basic captions"`.
- **Fix:**
  - Updated `frontend/app/preview/browser-export/render.worker.ts` to reuse the shared `shared/subtitles.ts` and `shared/caption-ink.ts` helpers natively on `OffscreenCanvas`: motion templates (`templateId`), `wordPill`, `wordSpotlight`, `softReveal`, `editorialRise` + `risingWords` (blur/offset/scale/gradient/spotlight/shadow), `inkLoop` ribbon trace, `positionedCaptionLayers` + overlapping multi-cue rendering, per-word typography/color/highlightColor/scale/tilt/motion/emphasis (`untimedWordStyles`/`untimedEmphasis` hydration via `estimateWordTimings`), animated color emoji badges + inline emojis, custom font `ArrayBuffer` loading (skipping `/caption-fonts/` fetch for custom families), safe bundled weight snapping via `captionFontFaces` (avoiding `Instrument Serif` bold 404s), aspect-preserving image B-Roll overlays (under captions), and optional `subjectMask` `CanvasSink` foreground compositing (`layer: 'behind'` gracefully renders in front without a mask, matching preview).
  - Updated `frontend/app/preview/browser-export/client.ts` and `frontend/app/preview/workspace.tsx` to pass `customFonts`, `subjectMask`, and `brollAssets` into the worker. `browserExportIssue` now rejects only plan/clip/audio mismatches, video B-Roll, unattached image B-Roll files, or unmasked Head Accent cues.
- **Verified results:**
  - `npm run check`, `npm run lint`, and Vitest (`shared/subtitles.test.ts`, `shared/caption-features.test.ts`, `frontend/app/preview/browser-export/client.test.ts`, `worker/src/deepgram.test.ts`, `worker/src/gemini.test.ts`: 5/5 files, 69/69 tests) passed.
  - Real Edge WebCodecs Playwright verification against `http://127.0.0.1:3100` (`frontend/tests/browser-export.spec.ts`): `advanced templates, ink loop, word pill, per-word styles and emojis export directly in browser` **passed (24.0 s)** producing H.264/AAC MP4s for `Afterlight`, `Emerald bubbles`, and `Editorial Word Rise` with zero fallback warning; `basic browser export keeps the original advanced caption draft` (using video B-Roll) **passed (7.3 s)**.
- **Note for Hostinger:** Rebuild and redeploy the frontend (`npm run build:hostinger` with `CAPTIONROOM_BROWSER_BETA=1`) so the live site serves the updated worker.

## Hostinger Google OAuth preflight

- Activated Google OAuth with the replacement client and secret in Hostinger. Google accepted the credential pair during the token endpoint preflight. After a MySQL backend redeploy, the live login form showed the Google button and Edge reached Google's account sign-in screen with the expected frontend callback. Completing consent and checking the resulting account session are pending.

- Added and deployed Google OAuth routes for the MySQL API, with verified Google identity linked to its own MySQL account. Hostinger has the Google credential pair. Local tests checked the authorization URL, PKCE cookie and rejected callback without state proof. TypeScript passed.
- Google preflight accepts the localhost callback and rejects the current Hostinger frontend callback with `redirect_uri_mismatch`. `GOOGLE_AUTH_ENABLED=0` keeps the button disabled until the frontend callback is registered. An interactive Google sign-in remains pending.
- Audited hosted env key names for the current MySQL, browser, email, Deepgram and billing paths. Razorpay credentials are Test mode. Payment activation still requires Live credentials, and SMTP delivery is unverified.

## Hostinger MySQL backend redeploy

- Restored the MySQL backend after another deployment selected the legacy `server.ts` entry. Verified both health URLs and explicitly saved `backend/src/mysql-server.ts` as the Hostinger build default. Git auto-deploy remains configured and the MySQL implementation is available in the uploaded source archive. The deployed Google env still contains the old client pair.

- Rebuilt the source archive from the workspace and redeployed with the repository root and `backend/src/mysql-server.ts` as the Bun entry. The previous upload was configured with the legacy MongoDB entry. Hostinger completed the new Node 22/npm deployment.
- Confirmed Hostinger CDN on the production API and set `TRUST_PROXY_HOPS=1`. The live backend and frontend proxy health checks returned HTTP 200. Login and signup validation returned the expected 401 and 400, with zero forwarded-header warnings in the current deployment log. TypeScript and 43 focused tests passed.

## MySQL browser projects, Generate and subscriptions

- Applied the browser projects, usage, subscription and payment schemas on Hostinger MySQL. Deployed the API and frontend. No MongoDB records were imported and no VPS was used.
- Edge signed in with a temporary verified smoke account, created a project, submitted browser-extracted mono Ogg audio and received 23 Deepgram captions. It downloaded a browser-rendered MP4 and restored the local video and MySQL captions on reload. The original source video was never uploaded. The temporary account and its project and usage rows were removed.
- Verified the signed-in Razorpay catalog with checkout disabled. Live merchant credentials and web plan IDs were unavailable. Payment capture, webhook fulfillment and cancellation still need live credentials and acceptance checks. TypeScript passed.

## Hostinger API database change

- Hostinger published the API from the repository root and resolved the shared-module path. Its CommonJS launcher then failed to require the asynchronous TypeScript entry. A dynamic-import launcher passed a local syntax check and was packaged, with live verification pending.
- Provisioned a fresh Hostinger MySQL database for `backendcaption.movictel.com`. Hostinger confirmed `DATABASE_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` and `DB_PASSWORD` were attached to the site. No existing data import is planned.
- Applied the [users and sessions schema](../backend/mysql/001-accounts.sql) after handling the quotes in the Hostinger env file. Both tables started empty. No password reset or MongoDB data import was required.
- Published the [MySQL account service](../backend/src/mysql-server.ts) at `backendcaption.movictel.com` using the repo root and the direct TypeScript entry under Bun. Live HTTPS checks passed for health, signup, incorrect-password rejection, login, session-scoped account lookup and logout. The repository TypeScript check passed.
- Redeployed the Hostinger frontend with `API_ORIGIN=https://backendcaption.movictel.com` and `CAPTIONROOM_BROWSER_BETA=1`. The public frontend proxy health returned HTTP 200. Edge submitted the live signup and login forms, reached the account page, and confirmed the MySQL session. The test account was removed.
- The live browser editor imported a video, added a caption, downloaded an MP4 and restored the video after reload without API requests. The hosted MySQL deployment covers the account endpoints exercised above. Project persistence, billing, admin, account recovery and worker integration remain pending.

## Hostinger browser beta

- Published the [standalone browser preview](https://painted-floralwhite-coyote-93.hostingersite.com/preview) on Hostinger managed Node.js with Node 24 and npm. The Webpack production build passed locally and on Hostinger after excluding browser-test fixtures from the production TypeScript project.
- Edge against the live HTTPS URL imported a short MP4, added a caption, downloaded a browser-rendered MP4 and restored the local video after reload. The flow sent no API requests. All 24 subtitle unit tests passed.
- The separately provisioned temporary API site is idle. The browser beta uses no backend or VPS. Automatic transcription, forced alignment and account features remain outside the beta.

## Hostinger limited beta preflight

- On `e35ebbf`, the Next.js production build passed. The local production landing-page audit passed across 1440, 1024 and 390 px, including reduced motion. The audit exercises the product demo, including its Sync step.
- The hosted editor still needs a production integration for WhisperX Fix sync. Email signup needs SMTP, and cloud MP4 export for free accounts needs Live Razorpay checkout. See the [limited beta setup](DEPLOYMENT.md#limited-beta).
- The Hostinger connector is configured. Account sign-in and a target beta hostname are pending. Live Compose startup and authenticated media processing remain unverified.

## Browser media workflow expansion

- The local browser mode uses its own MP4 action. Unsupported codecs, effects and device capabilities surface an error in that mode. The **Open separate FFmpeg editor** action saves the draft before opening the legacy editor at `?renderer=ffmpeg`. Both modes use the existing draft and account rules.
- Import keeps the original file for export and generates a local preview up to 640 pixels on its long edge. The editor switches to the proxy without changing the stored source dimensions, duration or caption timeline. Export reads the original, preserves the plan's resolution, quality and frame-rate controls, and streams its MP4 into browser-private storage.
- Browser mode extracts sample-aligned audio, including leading silence and gaps. Generate now encodes it to mono Ogg/Opus at 32 kbps and sends only that audio through the authenticated API. Sync sends a 16 kHz mono WAV to the existing local alignment model, and the waveform is computed in the browser from the WAV samples. Generate transcribes speech through the configured provider.
- Browser export covers basic caption presets, per-line styling, word timing, highlight, and supported entrance/exit motion. Complex motion presets, subject masks, B-roll, custom fonts, audio replacement/cleanup, and timing or clip effects outside the supported set still need browser implementations. The legacy editor retains those tools.
- Edge generated a 640 × 360 preview from a 4K fixture and exported its original at 3840 × 2160, 60 fps, High quality, with H.264 and AAC. That fixture was 3 seconds and used a fixture caption response. A separate 150-second Hindi/Hinglish VFR and rotated clip exported at 720 × 1282, 60 fps, carried its source AAC offset, and played in Edge at 1, 75 and 149 seconds. Saved caption and word timestamps were unchanged on reload.
- On the 150-second clip, audio-minus-video flash skew was −1 / −41 / −49 ms in the source, +8 / −32 / −49 ms in the browser MP4, and −9 / −49 / −49 ms in the FFmpeg reference. Browser skew differed from the source by 9 / 9 / 0 ms. The test's initial playback assertion sampled the first displayed frame before its clock advanced. A separate check decoded advancing frames at all three points and measured the downloaded output.
- A 150-second test verified browser-generated WAV and real Sync with confidently aligned words, using fixture captions for Generate. Live Generate accepted short browser audio, but a direct diagnostic for the 150-second WAV returned Deepgram HTTP 408 `SLOW_UPLOAD`. The Ogg/Opus change addresses upload size. Its live Playwright run was stopped at the user's request before a result. TypeScript and ESLint passed after the Opus change. The 65 focused provider/caption/FFmpeg tests passed before that change. The separate FFmpeg editor was also exercised after a browser rejection and downloaded an MP4.

### Handoff to another system

The browser media workflow is a development-only checkpoint from `codex/browser-export-phase-1`. Set up the existing account API, speech credentials, alignment model and local renderer on the next system, and keep environment files and credentials private. Enable `NEXT_PUBLIC_BROWSER_MP4_PROTOTYPE=1` on the local frontend. The following checks include the remaining live acceptance work.

1. From the repo root, run `npm ci`, `npm run check`, `npm run lint`, and `node node_modules/vitest/vitest.mjs run worker/src/deepgram.test.ts worker/src/gemini.test.ts shared/subtitles.test.ts worker/src/media.test.ts`.
2. Set `TEST_BROWSER_EXPORT=1`, `PLAYWRIGHT_EXISTING_URL`, `PLAYWRIGHT_CHROMIUM_PATH`, `TEST_FFMPEG_PATH`, and `TEST_FFPROBE_PATH`. From `frontend`, run `node ../node_modules/@playwright/test/cli.js test browser-export.spec.ts --workers=1`. This checks the browser-only rejection and separate renderer, short 4K/60, and the 30-, 60- and 150-second export fixtures. The 150-second assertion accounts for the VFR skew already present in the source. Playback and skew were checked separately on the saved output after correcting the test's playback assertion.
3. With `TEST_BROWSER_LIVE_SPEECH=1` and `TEST_BROWSER_LIVE_SYNC=1`, run the same Playwright command with `-g '150s Hindi speech'`. Confirm that the Opus request is accepted and that live Generate, Sync, template selection, saved timings and original-source MP4 export all complete on the same 150-second clip.
4. Check a single 150-second native 4K/60 export on the target device. Verify seek and playback, audio/video and caption timing at the start, middle and end, and browser storage usage. Keep 15-minute acceptance for the later milestone. Review unsupported presets and effects before treating browser mode as full editor parity.

## Phase 1 browser MP4 prototype

Branch `codex/browser-export-phase-1` starts at `ebea5ee`. Rollback reference is `codex/ffmpeg-baseline-2026-12-21` at `5b2c012`. Set `NEXT_PUBLIC_BROWSER_MP4_PROTOTYPE=1` for local development. The existing MP4 button tries the browser worker on eligible local Creator and Studio drafts after saving and checking current account limits. It supports Shadow plate with original H.264/AAC MP4 media up to 60 seconds at Standard quality, 720p or 1080p, and 30 fps. Free checkout and cloud exports continue through their existing paths. A browser download stays on the device and has no server export-history record. The flag is off by default and the prototype requires development mode.

The focused Playwright spec uses the repository Hindi/Hinglish finance demo with its saved captions and speech, adds flash and tone markers, and compares against the existing FFmpeg/libass render arguments. The 60-second variant repeats the source, drops selected video frames, adds 90° rotation metadata and delays original audio. Measurements use FFprobe video timestamps and marker detection in decoded video and PCM. Skew is audio onset minus video onset, in milliseconds.

| Fixture | Source start / middle / end | Browser start / middle / end | FFmpeg start / middle / end | Browser / FFmpeg wall time |
| --- | --- | --- | --- | --- |
| 30 s with leading silence | −1 / +1 / −16 | +8 / +1 / +1 | +8 / +1 / −32 | 8.7 s / 5.6 s |
| 60 s with VFR, rotation and audio offset | −1 / +1 / −57 | +8 / +1 / −32 | +8 / +1 / −66 | 14.1 s / 9.2 s |

- Edge 159 on Windows played both H.264/AAC outputs at 720 × 1282, 30 fps. The browser results stayed within a 30 fps frame at all six markers. The 60-second source already had a late final flash after a dropped frame. Browser AAC retained the source's 158.7 ms track start. The first 0.5 seconds were silent and decoded PCM from seconds 4–14 matched the source in both fixtures. The 30-second browser audio track reported 16 ms more trailing duration than the source.
- Saved caption start/end and word timestamps matched exactly after template application, export and draft reload. The first highlight switched on the browser frame at 0.467 s for a saved 0.46 s boundary. Sampled frames showed the caption gap and both Latin and Devanagari text with the expected active-word color. The sampled plate geometry differs from libass, particularly in vertical padding and the width of partially revealed lines.
- All three Phase 1 browser tests passed. In-flight Cancel closed the worker, produced no download and allowed a successful retry. VP9/AAC MP4 showed the incompatibility and used the real local FFmpeg renderer to download an H.264/AAC MP4. TypeScript, ESLint, 27 subtitle/FFmpeg tests, the saved-draft replacement browser regression and the focused ₹9 checkout replay/ownership test passed.
- The existing replacement-audio-to-export browser regression did not complete. It failed at either the replacement-audio label or the preview-volume assertion. The `0.165` preview volume also follows the baseline calculation of 55% clip gain × 30% monitor volume. Live Generate/Sync and payments, 1080p output, other browsers and peak memory remain outside verified coverage.

To reproduce, run the local frontend with the flag and the local renderer with that frontend origin allowed. Set `TEST_BROWSER_EXPORT=1`, `PLAYWRIGHT_EXISTING_URL`, `PLAYWRIGHT_CHROMIUM_PATH` for desktop Edge, and `TEST_FFMPEG_PATH` / `TEST_FFPROBE_PATH`. From `frontend`, run `node ../node_modules/@playwright/test/cli.js test browser-export.spec.ts --workers=1`. Artifacts are written to the Playwright test results directory.

Next milestone is review of the Phase 1 outputs and timing measurements before Phase 2 audio-only generation and the lightweight backend. No deployment was made.

- Preserved the FFmpeg baseline on local branch `codex/ffmpeg-baseline-2026-12-21` and saved the [browser-first implementation plan](BROWSER-FIRST-IMPLEMENTATION-PLAN.md). This is a planning milestone; implementation and hosting acceptance remain pending.

- Restored the Safe View guide above the preview video and made preset selection turn it on. Edge verified the toggle, guide stacking, preset selection and opacity at desktop and mobile widths.

- Rebuilt the local Turbopack dev cache after an old browser tab referenced the removed ChevronUp chunk. A fresh Edge session opened the preview and word inspector without runtime errors.

- Replaced expanding caption controls and the video word popup with a compact leaf-green caption list, persistent row icons and a docked inspector. Word actions include masking, emphasis, track navigation and split or move operations that retain word timing. Motion is organized by entrance, hold and exit. The preview template gallery now rounds Ribbon Trace polygon coordinates consistently across server and browser rendering.
- Ten targeted Edge checks passed across the editor and follow-up runs. A 390 px preview showed no horizontal overflow, floating word inspector or hydration warnings. TypeScript, ESLint and 32 subtitle and FFmpeg tests passed. Local export returned MP4 for a word with slide-in, slide-out, pulse and highlighting.

- Added a leaf-green slide-out rail for caption tools, scoped line template selection, word effects in the right inspector and grouped word buttons in the caption row. Full phrase, single word, two-row and four-row modes use the shared subtitle layout. Spotlight starts a separate group and subsequent words restart the stack. The editor preserves source caption timings.
- TypeScript, ESLint and 32 subtitle and FFmpeg tests passed. Six targeted Edge checks covered the action rail, word inspector, line styles, template switching and masking. A real local MP4 rendered with stack, Spotlight, Fade, Pulse, Tilt and Arc. Pixel-level comparison across fonts, every preset and mobile playback performance remain unverified.

- Added caption row controls for a manually masked word or whole line. The row shows the masked text separately, and clicking its preview pauses playback and focuses the mask settings. Each mask can keep its own wording, static template appearance, position, size, colors, box and shadow alongside the project template.
- TypeScript, ESLint, 31 subtitle and FFmpeg tests, and three Edge masking checks passed. The browser interaction check used a fixture mask. The local renderer also returned an MP4 for a whole-line mask with custom colors and box shadow using a real two-second sample and its generated subject mask.

- Added Head Accent with separate subtitle and masked word layers. Automatic placement scores words from the transcript and samples the subject mask at candidate timings. Typed commands and browser speech recognition share a parser for a word, position and size. Preview masks the accent pixels without redrawing the source video. Export uses the same saved timing and placement in the existing FFmpeg layers.
- TypeScript, ESLint, 30 subtitle and real FFmpeg tests, and two Edge checks passed. Edge verified preset selection and a typed command. Microphone capture, placement quality on the user's footage, and a full-site performance profile remain unverified.

- Subject masking now uses frames at the size prepared by FFmpeg, avoiding a second upscale before inference. The editor reports a clear error if masking reaches the time limit. The localhost endpoint returned a 67,232-byte MP4 mask for a two-second sample in 8.1 seconds. The user's full clip and mask edge quality remain unverified.

## Five creator editing features (2026-12-19)

- **Quick on-word click menu:** Clicking any word on the video canvas pauses playback and opens `frontend/app/editor/word-popover.tsx` anchored to that word (`Edit word`, `Normal`/`Emphasize`/`Strong`, `Spotlight`, `Italic`, size `-/+`, text color, 1-click suggested emoji add/remove, emoji grid picker, `Reset word`, `Escape` to close). Pointer drag (`>= 3px`) closes the popover and moves/snaps the caption normally.
- **Per-line color, highlight color, and copy/paste style:** Extended `CaptionRowStyle` (`frontend/app/editor/caption-row-style.tsx`) with line/word text color and highlight color pickers plus `Copy`, `Paste`, `To next`, and `To all` style propagation.
- **AI / manual emoji pop (1-click add & remove):** Added bilingual English/Hindi/Hinglish keyword rules in `shared/caption-emoji.ts` (including Devanagari combining marks `\p{M}` fix so Hindi words match accurately), toolbar 1-click `Add emojis` / `Remove emojis` (all lines), per-line `Auto-add emojis` / `Remove line emojis`, per-word badge `×` 1-click removal in `caption-tools.tsx` (kept visible while editing and stopped parent `onFocus` bubbling so clicking `×` never unmounts the badge mid-click), and transparent RGBA PNG rendering in `worker/render-emojis.py` composited in FFmpeg MP4 exports.
- **Custom font upload (`.ttf`/`.otf`):** Added binary magic-byte and `name`/`OS/2`/`hhea`/`head` table parser in `shared/custom-font.ts` (`assScale` extraction), IndexedDB persistence + `FontFace` registration in `frontend/app/editor/custom-fonts.ts`, `My fonts` optgroups in `TextInspector` and `CaptionRowStyle`, fallback cleanup on delete, and multipart `customFont` staging into FFmpeg `caption-fonts/` in `backend/src/local-render.ts`. Fixed custom font IDs to match the `cf-` schema prefix and returned HTTP 400 for invalid font uploads.
- **Behind-subject masking, `Behind Subject` template, and local B-Roll overlays:** Added the `Behind Subject` template (`Anton`, `wordPop`, `layer: 'behind'`, uppercase, `#dcfa7b` highlight) and reset `layer: 'front'` when switching presets in `applyPreset`. Added real local person segmentation in `worker/mask-subject.py` (`deeplabv3_mobilenet_v3_large`, weights cached in `storage/mask-models`), `POST /api/local-preview/subject-mask`, live synced `<SubjectMaskCanvas>` compositing in preview, two-layer `captions-behind.ass` / `captions-front.ass` + `alphamerge` FFmpeg compositing, and local image/video B-Roll overlays (`pip` / `cutaway`, rendered under captions with aspect-preserving crop in both preview and FFmpeg export, plus keyword topic ideas). External stock B-Roll auto-fetch remains unavailable until a Pexels/Pixabay API key is configured.
- **Verified results:**
  - `npm run lint` and root/frontend `tsc --noEmit` passed (note: `frontend/tsconfig.json` includes `.next-test/dev/types/**/*.ts` when Playwright runs without `PLAYWRIGHT_EXISTING_URL`).
  - Vitest: 13/13 files, 129/129 tests passed (`shared/caption-features.test.ts` 5/5 including real `Poppins-Regular.ttf` parsing and Hindi emoji matching; `worker/src/media.test.ts` 4/4 including real FFmpeg `alphamerge` behind-subject + emoji + B-Roll compositing in 1.30s).
  - Python smoke tests: `worker/render-emojis.py` rendered `🔥` PNG (`5,863` bytes, exit 0). `worker/mask-subject.py` downloaded the 42.3 MB weights in 5s and generated a 1080×1920 12fps 44.00s feathered mask (`1.36 MB`, 44.1% foreground at `t=2s`) from `mr-finance-demo.mp4` in **319.01s** on CPU-only PyTorch (~7.25s per video second; CUDA torch is not installed in `.venv-whisperx`).
  - Local FFmpeg renderer (`127.0.0.1:5001`) restarted with updated routes.
  - Playwright Edge against `http://127.0.0.1:3000`: all 5/5 tests in `frontend/tests/creator-features.spec.ts` passed (popover, per-line color/copy-paste, 1-click emoji add/remove per word & globally after fixing the `onFocus` unmount race, custom font upload/remove, and `Behind Subject` template layer switching).

## Project-wide caption templates (2026-12-19)

- Added a per-line edit icon (`Pencil`) in `.caption-row-actions` on every caption row in `frontend/app/editor/studio.tsx` so users can directly expand a line, seek to its start, and open `Edit line or word style`. Added an override indicator dot (`.has-override`), a `Reset line style` button, a per-line `Line template` picker (built-in presets, motion templates, and saved presets), and a `Browse templates for line` shortcut directly inside `caption-row-style.tsx`. Fixed `caption-row-style.tsx` (strip `undefined` keys when resetting word fields, sync `bold` with whole-line `fontWeight`, controlled `open`/`onToggle`), `shared/editor.ts` (`splitParts` clears stale `untimedWordStyles`), and `frontend/app/editor/caption-tools.tsx` (`mergeCaptionPair` preserves `untimedWordStyles` above 250 words; `editorialRise` honors explicit whole-line `fontWeight`).
- Verified `npm run check`, `npm run lint`, and all 123 Vitest tests across 12 files (including real FFmpeg & Liquid Glass renders). Edge passed both the updated `caption row edit icon` test (per-line `Crimson kinetic` override without altering other rows or `Whole project` scope) and the `whole-project template` test (`2 passed`, 21.3 s) against `http://127.0.0.1:3000`. Earlier full run of `tests/editor-tools.spec.ts` showed 3 pre-existing failures (`Liquid Glass` timing assertion, `fullscreen` resize width `471.2` vs `> 507.2`, and `Afterlight` missing `\t(0,\d+,\1a` alpha tween).

- Choosing a template for Whole project now replaces older per-caption template settings in existing drafts. Ordinary caption presets retain manual sizing, alignment and placement. Selected caption still targets one line.
- Edge verified switching a three-caption draft from a line-specific Crimson kinetic style to project-wide Shadow plate, including undo, redo, reload and seeking to each caption. The generated ASS used the Shadow plate font throughout. TypeScript, ESLint and all 19 shared subtitle tests passed.

- Fixed the account editor layout so the project banner and editor share the viewport height. Edge reproduced the clipped playback and Export controls before the fix, then verified the complete controls fit at 1917 × 942, 1440 × 720 and 390 × 740 in both the account editor and sample preview. The account check used a fixture project with a real local video and exercised play, pause and playback speed. TypeScript and ESLint passed.

## Local service startup (2026-12-19)

- Started Next.js on port 3001, the MongoDB-backed account preview API on port 5000, and the local FFmpeg renderer on port 5001. Movictel CRM was already serving port 3000.
- The home page, sample editor, and both proxied health endpoints returned HTTP 200. The configured FFmpeg and FFprobe executables reported their versions. Live transcription and MP4 export were outside this startup check.
- Stopped Movictel CRM and the three Captionroom services, then restarted Captionroom on port 3000 with its account API and renderer. The home page, sample editor, and both proxied health endpoints returned HTTP 200. Port 3001 was free.

- Demo Replace video and Generate lead to login or Studio, with Studio retained as the destination through signup and login. The public sample has no local video picker. The local transcription renderer also requires an internal credential supplied by the authenticated account API. Browser checks covered both guest redirects, the signed-in project fixtures, and the Workbench entry. Direct anonymous calls to both transcription routes returned HTTP 401. TypeScript and ESLint passed.

- Removed transcription vendor names and implementation details from customer-facing copy, generation errors, and API payloads. Generation usage exposes availability and quota fields. Development diagnostics require an admin account and are disabled in production. Verified the new usage endpoint, the retired endpoint's HTTP 404, unauthenticated diagnostics rejection, and the browser generation flow. TypeScript and lint passed.

- Simplified Generate subtitles language and Hindi writing labels. Playwright verified the default, English and Roman Hindi examples, conditional script visibility, and the Roman Hindi request parameter.

## GPU export, repeat playback and timeline handles

- Clicking the video toggles playback with the same behavior as the transport button and Space shortcut. Playwright verified click-to-pause and click-to-resume.

- Timeline clips display caption text with a grab cursor in the middle and resize cursors at both edges. Playwright verified the cursor zones, absence of inline icons and keyboard trimming.

- Repeat playback uses the loop icon and Replace video uses the circular arrows. The repeat and pause browser test passed.

- Local Standard and High MP4 exports probe for NVENC and use it on eligible resolutions. Hardware failures retry on CPU. Maximum and hosted worker exports use the CPU encoder. A four-second 1080 × 1920 High test on RTX 3050 measured Classic at 2.60 seconds on CPU and 0.93 seconds on GPU. Liquid Glass took 3.43 seconds on CPU and 2.92 seconds on GPU. GPU test files were about twice as large and visual quality was not scored.
- The editor starts muted and repeats playback. Pause stops playback and clears repeat. Line and Word timeline modes expose move and trim handles with keyboard equivalents. Word edits stay within their source cue and adjacent word boundaries.
- TypeScript, ESLint, and 122 Vitest tests passed. Playwright verified automatic looping, pause and the timeline handles. Hosted GPU workers remain pending.

- Deepgram cleanup now parses compound Hindi numbers with exact integer arithmetic. Fixtures cover 300, 400, 500, lakhs, numbers beyond JavaScript's safe integer range, decimals, negatives and a phone number with a leading zero. Merged values span the source word timings. Known place spellings and configurable name hints are supported. The local renderer restarted, and all 122 tests passed with FFmpeg enabled. Live recognition remains unverified.

## Hindi number cleanup and export parallelism

- The shared MP4 encoder now uses faster libx264 presets for High and Maximum across all templates. Standard retains its existing veryfast preset. In a four-second 1080 × 1920 30 fps comparison averaged over two runs per setting, Classic High went from 2.30 to 1.55 seconds and Maximum from 2.88 to 2.44. Liquid Glass High went from 3.77 to 3.32 seconds and Maximum from 4.53 to 4.04. The benchmark measures rendering, excluding upload and download. All 122 Vitest tests passed with FFmpeg enabled.

- Deepgram now applies known place-name cleanup and converts clear standalone hundred amounts in Roman Hindi and Devanagari while preserving word intervals. Regression fixtures cover a year phrase and both scripts.
- FFmpeg uses bounded CPU-based thread counts for H.264 and the Liquid Glass filter graph. A six-second 1080 × 1920 Maximum-quality Liquid Glass comparison took 11.95 seconds with two encoder threads and one filter thread, and 6.43 seconds with eight encoder threads and four filter threads. Resolution, frame rate and quality settings were identical. Live Deepgram accuracy and full-length export time remain unverified.

## Replace a local draft video and keep subtitles (2026-12-14)

- The Replace video dialog uses a wider Figtree card with stacked primary actions and a wrapping footer. Playwright verified all four action labels and no overflow at viewport widths of 360 and 1440 pixels.

- Account preview drafts can accept a different source video while keeping saved subtitle text, timings, and styles. Source-specific clip adjustments reset for the replacement. A video that ends before the final subtitle is rejected with the minimum required duration.
- Playwright exercised a saved draft with an intercepted account API and real video files. It verified the short-file error, unchanged caption data in the account save, and subtitle restoration after reload. The existing anonymous local upload test, TypeScript, and ESLint passed.

## Roman Hindi cleanup and faster MP4 rendering (2026-12-14)

- Deepgram Nova-3 requests now include Delhi and Jaipur keyterms for Roman Hindi. Post-processing normalizes their known spellings and converts standalone `sau` to `100` while retaining cue and word timing. A provider fixture verified the mappings, punctuation and timings, including leaving `do sau` intact. Live transcription was not run for this change.
- Standard and High use faster H.264 encoder presets. Liquid Glass runs the broad blur at half width and height and composites its mask at full resolution. One local six-second 1080 × 1920 Maximum comparison took 22.87 seconds with the old blur and 12.00 seconds with the new blur. No timing was measured for the user's full clip.
- TypeScript, ESLint, and all 112 Vitest tests passed with FFmpeg and FFprobe enabled. The restarted renderer returned HTTP 200.

## Liquid Glass export fit (2026-12-14)

- Liquid Glass now reduces oversized text to fit the padded pill within the video. The MP4 text shares the pill's rounded boundary with the frost mask. Browser and real FFmpeg tests verified the reported line at the maximum font-size setting, including side padding in the exported frame. All 112 Vitest tests passed with FFmpeg enabled. TypeScript and ESLint passed.
- MP4 export now sizes the Liquid Glass pill and blur mask using the bundled font face's Latin glyph widths, tracking, and configured padding. Browser preview continues to fit the pill to the rendered line.
- Real FFmpeg frame checks verified at least eight pixels of padding on both sides of “AGE JO BATANE VALA HOON WOH” at 360 × 640 in Medium and Bold. All 110 Vitest tests passed with FFmpeg enabled.
- The Text inspector's Aa button now capitalizes the first cased letter in the caption layout and ASS/MP4 output. Original case remains available, and saved caption wording stays intact.

## Plan-based clip lengths, resolution and FPS

- Administrator accounts now receive Studio web limits through their role. The running preview API returned a 900-second clip limit and an 18,000-second monthly generation allowance for the admin. The API regression test covers Studio exports for an admin without a paid subscription, including rejection at 901 seconds.

- Free supports one-minute clips, five generation minutes per UTC month, and 720p at up to 30 fps. Creator supports five-minute clips, 120 monthly minutes and 1080p at up to 60 fps. Studio supports 15-minute clips, 300 monthly minutes and 4K at up to 60 fps. Paid limits use Razorpay entitlement and the configured billing mode.
- Verified Free rejects 4K/60 fps and a 61-second clip. Real FFmpeg renders from a 720p/30 fps source returned 720p/30 fps, 1080p/60 fps and 4K/60 fps for their respective plans. API regression coverage verifies the 60-, 300- and 900-second boundaries. The running account API returned the five-minute base allowance, and retained the admin's prior 318 seconds of usage.
- TypeScript and all 109 Vitest tests passed with FFmpeg and FFprobe enabled. Live paid checkout and 15-minute Deepgram generation on the VPS remain unverified.

## Source-quality MP4 exports (2026-12-13)

- The editor defaults to Original resolution and Maximum quality. Local audio replacement sends the original video and the uploaded audio as distinct inputs for final rendering. The cloud worker continues to render from the verified original in R2.
- The real local render endpoint returned HTTP 200 for a captioned Maximum-quality export with replacement audio. FFprobe confirmed the original 3840 × 2160 resolution, 60 fps, and AAC padded to the original clip duration. All 108 Vitest tests passed with FFmpeg and FFprobe enabled. End-to-end VPS export remains pending.

## Re-edit exports and retain storage usage (2026-12-13)

- Export History offers Edit project and Delete MP4. Editing uses the existing source project, editor snapshot, and metered generation routes. Deleting the MP4 removes it from the playable library and keeps its byte count and activity record.
- The account storage allowance counts stored source, derived media, and successful export bytes after deletion. New renders count their actual MP4 bytes. The cloud worker checks the final size under the same account quota lease as the API. Previously deleted cloud exports whose bytes were already erased cannot be reconstructed from the job record.
- Edge with intercepted responses verified the original-project edit link and that deleting an export refreshes the list. The API regression test verified owner scoping, retry, and preservation of job bytes. Live VPS and R2 export and deletion remain pending.
- TypeScript, ESLint, and 106 Vitest tests passed, with two skipped. After the backend restart, account, export history, and deleted-export activity returned HTTP 200.

## Account library and export playback (2026-12-13)

- Studio exposes all projects, saved drafts, and export history. Save draft archives the project and frees the active slot. Account export history includes the originating project and uses authenticated playback for available MP4s. Admin user details label saved drafts and retain separate generation and export activity.
- Verified the admin account has five generation records, three titled export records with missing MP4 files, and zero archived drafts. The local preview and normal backend use separate databases. Existing Google account records are owner-scoped. The missing files cannot be recovered from MongoDB metadata.
- TypeScript, ESLint, and 105 Vitest tests passed, with two skipped. The running account API returned the expected draft and export counts and HTTP 404 for a missing MP4.
- Edge with intercepted account responses verified the saved drafts filter, the missing-file label and playback in the export dialog using a real sample MP4.

## Default editor layout and database headroom (2026-12-13)

- At 1916 px, Edge measured the editing rail, video preview and inspector at 990, 455 and 438 px. Templates opens by default, and pointer and keyboard resizing work. The local Save draft and Replace video flow passed the intercepted browser check after the GitHub update.
- The MongoDB cluster reported 10.6 MB of documents and indexes across application databases. Draft document measurements and projected capacity are in DATABASE.md.
- TypeScript and ESLint passed. Vitest reported 105 passed and two skipped.
- The editor browser checks passed for the layout, draft prompt, uploaded-video editing, template search and Ribbon Trace export. The Afterlight ASS check still lacks the expected alpha tween. The real MP4 browser test was skipped because FFmpeg and FFprobe test paths were unset.

## Liquid Glass preset (2026-12-11)

- Added a rounded frosted pill with bundled Figtree Medium and a cumulative timed word light-up. Long cues split into single-row displays of up to six words without changing saved captions or subtitle text exports. Box, typography, word timing and placement settings are editable.
- The browser uses a CSS backdrop filter. Local and worker MP4 renders use timed rounded masks to blur and saturate the source behind each box. ASS uses estimated font advances for the box width and narrow bands for the sheen.
- Playwright verified the preset, a single-row preview, dim upcoming words and adjustable backdrop blur. The live renderer returned HTTP 200 with a captioned MP4 and the extracted frame showed the box and word states. TypeScript, ESLint and all 107 Vitest tests with FFmpeg enabled passed.

## Rising Words, 2 lines (2026-12-11)

- Added a built-in preset that pairs consecutive timed caption rows for playback and MP4 export. The editor, SRT and WebVTT retain the original rows and timestamps. A final unpaired row plays on its own. Estimated word starts use punctuation-weighted spacing when saved word timings are unavailable.
- The preset exposes grouping, typography, positioning, solid and gradient fills, shadow, spotlight, and word-entry timing. Where a gap is too short, the fade or hold yields to the next spoken onset. The browser clips a block-sized gradient to the words. ASS samples that gradient per word and uses vertical scaling during the entry to keep horizontal spacing stable.
- Playwright verified switching between one and two rows, spotlight and fill controls, and unchanged source row count. All 106 Vitest tests passed with FFmpeg and FFprobe enabled. The running local renderer returned HTTP 200 with a captioned MP4 for the new preset. TypeScript and ESLint passed.

## Portrait template cards (2026-12-11)

- Stretched the portrait cover to the full width of each card column. Playwright verified that each cover matches its card width and keeps a 9:16 ratio after preset selection.
- Motion templates, built-in presets and saved presets share the same full-width card layout. Editorial Word Rise appears first in the built-in grid. Names sit below the covers, and selected preset controls have their own panel.
- Playwright verified equal card dimensions after selection, Editorial Word Rise ordering and hover playback, and saving and reapplying a custom preset. TypeScript and ESLint passed.
- Both Templates grids use 9:16 portrait covers with names below. On hover or keyboard focus the muted sample loops and the caption animation follows its video clock. Reduced-motion users keep the still preview.
- Retired the Wikitongues sample MP4 and its derivatives. Reviews and onboarding now use existing replacement clips, including saved onboarding entries that referenced the retired asset.
- Restarted the local account API and renderer after the caption schema change. Verified Editorial Word Rise MP4 export returned HTTP 200, the retired asset returned HTTP 404, and the onboarding endpoint advertised current assets. Playwright verified hover playback and preset selection. TypeScript and ESLint passed. Vitest reported 103 passed and two skipped.

## Editorial Word Rise preset (2026-12-11)

- Added the preset to the editor's Templates panel. It uses Instrument Serif Italic, width-relative sizing, and word-timed entrances in place. The fade follows the last word where the cue has room, and starts earlier for short cues. MP4 scales the entering word vertically to preserve horizontal spacing.
- Playwright confirmed the preset can be applied. All 105 Vitest tests passed with the bundled FFmpeg and FFprobe, including frame checks for the preset's reveal and exit.
## Account activity and local draft replacement (2026-12-13)

- The admin console links to the signed-in account's generation and MP4 history. Account activity checks whether each local MP4 still exists on the backend host. The existing admin account returned five completed generations and three completed MP4 records, with all three files missing from this host. Signed-in users are directed to Studio for account-tracked MP4 exports.
- Local project replacement offers Save draft and continue, Discard project, and Cancel. Saving preserves the caption snapshot in Studio and releases the active slot. A different browser can reattach the original video or use Replace video to open a new slot.
- TypeScript and all 20 backend API tests passed. Edge with intercepted project responses verified opening and cancelling the replacement dialog, the archive request, and the redirect to Studio. Live cross-device generation and rendering were not repeated.

## Razorpay Test configuration (2026-12-12)

- The Test API credentials found in the ignored renderer environment authenticated against Razorpay's plans endpoint (HTTP 200). The account returned zero plans, and the existing configured plan references returned HTTP 404. The verified pair is now in the ignored backend and Compose environments.
- The local account preview accepts Test billing configuration, with billing disabled in mock mode. Checkout is pending a Test plan ID for each enabled tier, a matching webhook secret, and a reachable HTTPS webhook. Hosted checkout, test payment capture, and entitlement activation remain unverified.
- TypeScript checks and all 20 backend API tests passed, including the signed billing webhook test.

## Save, replace and export projects (2026-12-09)

- The cloud editor has an explicit Save action. Replace video offers Save and continue or Discard project. Saving keeps the project in Studio and releases the active project slot. Studio project menus open the saved editor's export panel.
- TypeScript and ESLint passed. Vitest reported 102 passed and two skipped. Browser acceptance for archive, new upload and export remains pending.

## Release preflight (2026-12-09)

- Fixed the selected-file state type in the Studio-to-editor handoff. TypeScript, ESLint and the production frontend build passed. Vitest reported 102 passed and two skipped.
- Production Compose startup and the signed-in upload, transcription, export and download flow on the production HTTPS origin remain unverified.

## Account persistence and deployment preflight (2026-12-09)

- The local account editor saves its caption snapshot and video fingerprint to MongoDB. Existing browser captions can initialize a project without a server snapshot. The source video stays in browser storage and can be reselected on another browser to recover its server-saved captions.
- Signed-in local exports are rendered by FFmpeg, stored on the account server's local disk, and recorded in MongoDB. Studio and account activity show these exports and permit owner-only download. Older exports held by IndexedDB remain in Studio under Browser copies.
- Verified against the running local services using an isolated test account. A new sign-in recovered saved caption text and an identical MP4 from account history. Anonymous download returned HTTP 401.
- Confirmed the Linux Compose includes frontend, API, worker, Redis, and Caddy. The current root environment still needs a production hostname and HTTPS origin, private R2 bucket credentials, and the configured production transcription provider key. Live deployment requires a VPS and DNS access.

## Editable motion templates and editor profiles (2026-12-09)

- The editor lets users change caption wording from both Text and Templates. Explicit motion-template font, color, size, and position changes survive template rendering and ASS export. Source videos with embedded text still need a separate editable caption track.
- The dashboard logo links to the landing page. Signed-in editors have an account menu with profile, dashboard, settings, and logout. The avatar uses the Google account picture when available and falls back to initials.
- Browser checks covered dashboard navigation, motion caption wording and color changes, and the profile menu with a simulated Google image response. All 104 Vitest tests passed with FFmpeg enabled.

## OAuth credentials and logout (2026-12-09)

- Replaced the mismatched backend Google OAuth pair with the matching local preview pair. The live Google token endpoint accepted the client credentials and rejected a deliberately invalid authorization code. Completing consent and exchanging a real code still requires a Google account session.
- Google client credential rejection now has its own sign-in message. Browser checks verified that administrator and demo logout both reach the anonymous landing page.

## Navigation, Google sign-in and caption editing (2026-12-09)

- The administrator logo opens the landing page. The landing page uses the active tab session to show the appropriate dashboard and hide sign-in and signup links.
- The account preview server loads Google OAuth configuration from the backend environment. The local Google button hands off to the registered localhost callback when the page was opened at 127.0.0.1. Verified Google's sign-in page and the callback URL. Completing Google consent requires a Google account session.
- Motion templates and caption presets use video preview cards. Browser checks verified muted playback with a caption overlay on hover and video removal after leaving the card.
- Preview drag now snaps caption centers and edges to alignment guides. The editor saves the snapped coordinates for export. Hold Alt to move freely. Verified both center guides and their cleanup after dropping a caption.

## Local account credentials (2026-12-09)

- Account preview now loads both administrator and optional demo credentials from `backend/.env.account-preview` at startup. Verified administrator sign-in through `localhost:3000` and demo sign-in through `127.0.0.1:3000` with their expected roles.

## Preview hydration (2026-12-09)

- Scoped hydration warning suppression to the root body. Edge loaded the editor without a hydration warning when the HTML response contained the browser-injected `cz-shortcut-listen` attribute.

## Account preview generation accounting (2026-12-08)

- Signed-in account preview transcription now goes through the owner-scoped API. The renderer measures clip duration with FFprobe, checks the remaining allowance before provider use, and the account API records a successful result in the same transcription ledger read by the user dashboard, activity history and admin views. The free allowance remains 30 minutes.
- A fresh local preview account sent an eight-second video through live Deepgram. The provider returned three captions. User and both admin views agreed on one completion, eight seconds used and 1,792 seconds remaining. Older standalone or account-preview requests that bypassed the account API did not record project ownership and cannot be attributed retrospectively.
- Verified two separate preview accounts through live transcription. Each received one completion and its own eight-second deduction. After the first generation the second account still showed zero used seconds. Signed-in standalone preview now directs generation to Studio, verified in Edge. Usage updates notify other open tabs to refetch their own account and admin data.

## Route access and security review (2026-12-07)

- Local checks denied anonymous access to all 40 private API routes across three prefixes. Regression tests cover regular-user denial for all 13 admin endpoints, project and export ownership, and reuse of an access token under another tab path.
- Added private API cache controls and frontend security headers. Password reset and change now invalidate existing session versions atomically. Three Edge scenarios passed, including password-change revocation, multi-tab separation and the admin/account flow.
- TypeScript, lint, production build and 71 unit tests passed, with two skipped. npm audit reported no known advisories. The [security review](security_best_practices_report.md) records live deployment checks and pending functionality.

## Independent browser tab sessions (2026-12-07)

- Each web tab uses a separate API path and HttpOnly access and refresh cookies. Login, session refresh, downloads, and logout use that tab's session. Reload retains the tab's account, and a new tab that inherits storage from an opener gets its own scope when browser locks are available.
- Google OAuth binds PKCE proof to each attempt at the fixed callback and issues cookies for the originating tab. The mocked callback test covers scoped and legacy sessions. Live Google OAuth requires configured credentials.
- The browser app uses scoped sessions for new logins. Existing browser-wide sessions require signing in again.
- Edge verified two client accounts and one administrator in the same browser context, with independent reload, access-cookie refresh, new-tab isolation and logout. The account and onboarding regression test also passed. TypeScript, lint and 69 unit tests passed, with two skipped.

## Admin visual alignment and video picker (2026-12-07)

- The role-gated /admin route now uses the user Studio shell, typography, navigation styling, surfaces, and account menu, with its own administration navigation.
- Onboarding Videos includes a file picker and drag-and-drop area with local browser playback and removal. Publishing continues to use a video URL while upload storage is pending review.
- Edge verified shared canvas and font, MP4 selection, playback and removal, and the layout at 390 px. TypeScript and lint passed.

## Separate user and admin dashboards (2026-12-07)

- Regular login opens /dashboard, which shows the signed-in user's account, current monthly allowance and paginated generation and MP4 export history. Projects remain in /studio.
- Owner login opens /admin. User detail uses a reloadable admin URL and shows the selected user's profile, quota and the same account activity inside the console. Customers can only retrieve their own activity. Local preview processing is outside server job history.
- Edge verified the existing Demo Editor detail stays inside /admin after refresh and that /dashboard opens separately. The isolated browser test used a completed job fixture to verify matching generation history on both screens, the status filter, and server-side access denial. TypeScript, lint, the production build and 68 unit tests passed. Two unit tests were skipped.

## Owner console and onboarding (2026-12-07)

- Added a dedicated /admin shell and role-based login routing. The console covers account details, monthly allowance and reservations, session revocation, audited limit and credit changes, job history, Razorpay record visibility, storage and queue health.
- Studio and Tutorials read the published onboarding catalog. Admins can add direct HTTPS or bundled video assets, edit descriptions and posters, select placement, reorder, preview, publish, unpublish, and remove entries. Catalog revisions prevent stale writes. Website page editing is deferred.
- Kept one active project. Studio now links directly to the current project, and Home upload can populate an empty project in place. The existing Demo Editor was checked in Edge with one project and 30 generation minutes remaining.
- The isolated MongoDB account preview passed the browser flow for owner and regular-user access, one-slot enforcement, uploading into the existing empty project, limit and credit updates, catalog publication in both surfaces, stale-revision rejection, unpublishing, log review, session revocation for access and refresh cookies, and 390 px layout. TypeScript, ESLint, production build and 68 unit tests passed, with two unit tests skipped.
- Live Razorpay payments, external hosted onboarding assets, and cloud queue retries still require verification with those services. Upload-processing and export retries are available in cloud mode. Billing views show stored records and subscription status.

## Account studio and Razorpay (2026-12-07)

- Unified project, sample, and local export cards around the same square video preview, muted hover playback, and outlined play icon. Reduced heading, control, and icon weights across account pages, auth screens, and the editor. Edge verified square sample and export cards, hover playback, both playback dialogs, and computed text and icon weights.

- Changed Recent Videos to square project cards with muted mouse-hover playback, duration and file details, edited dates, and a three-dot menu for rename and delete. Usage indicators now distinguish consumed amounts and remaining or total limits, with mint progress fills. Edge verified square dimensions, hover play and pause, usage color, rename, and delete with a signed-in test account. Cloud cards use owner-scoped signed previews when available.

- Polished both pricing catalogs with tier-specific Lucide SVGs, an editorial timeline motif, clearer price and button typography, and verified feature details. Edge checked web and plugin plans, hover motion, reduced motion, and a 390 px mobile layout. TypeScript and lint passed.

- Aligned the dashboard, billing, and sign-in colors with the editor’s dark surfaces and mint accent. Restyled the sidebar, plan tabs, and web and plugin pricing cards. Added password visibility to sign-in, signup, and password reset. Edge verified reveal and mask, demo login, both pricing catalogs, card hover, and the mobile layout at 390 px.

- Samples can play on the dashboard while a project occupies the account slot. Local MP4 exports are stored by account in this browser and appear in Recent exports and Export history. An existing downloaded MP4 can be added to local history. The editor now shows export settings, progress, cancellation, and completion in the right inspector with reduced-motion support. Profile opens with personal details first. Edge verified sample playback, profile navigation, real FFmpeg MP4 rendering, export playback after reload, adding a previous download, and account separation in the same browser. Cloud export UI shares the inspector, with the live cloud worker still pending R2 and Redis.

- Account-preview projects now open the local editor and store video files and caption edits in IndexedDB under their project ID. The dashboard upload and sample controls use the same project-scoped local storage. Both supported loopback frontend origins can call the local FFmpeg renderer. Edge verified video import, reload persistence, a captioned MP4 download, and opening a dashboard sample in its signed-in project. The cloud project upload path still uses R2.

- Verified demo login on both local hostnames. The account preview accepts `localhost:3000` and `127.0.0.1:3000` for browser writes.

- Added `npm run preview:accounts` for testing account screens while R2 and Redis are pending. The loopback API uses a separate MongoDB database, `captionroom_local_account_preview`, and seeds an administrator whose credentials are stored in the ignored `backend/.env.account-preview` file. It supports real email/password registration and login, private empty projects, and admin views. Video processing, OAuth, and billing require the normal cloud stack. Edge verified signup, private project creation, regular-user admin denial, and administrator login with the new user listed in the report.

- Populated ignored local environment files and the Docker Compose environment file from their templates. Verified every template key parses with a value and Git ignores all four files. External credentials are placeholders until real service values are supplied. Existing nonempty values were preserved.

- Verified the signup outage in Edge. The form now identifies an unavailable account server. Express on port 5000 cannot start without MongoDB and R2 configuration in `backend/.env`. No Redis service is responding on the configured local port 6379. The local renderer health check remains available on port 5001.

- Google and email sign-in now land in the shared account studio. The studio lists private projects and imports bundled sample videos through the same authenticated upload and processing path as user videos. Profile fields save to the current account. Administration uses the shared visual shell with server-side role enforcement. Tutorials use bundled clips, and Plugins shows the upcoming integrations with generated artwork.
- Added Razorpay hosted subscriptions, account-scoped payment history and receipts, cancellation, signed webhook processing, and paid web transcription allowances. Plugin checkout uses Razorpay Test mode while native installers and licensing remain pending. The initial web prices are ₹499 and ₹999 per month. The plugin catalog uses ₹670, ₹950, and ₹2,400 per month. Setup and activation checks are in DEPLOYMENT.md.
- Verified the production build, TypeScript, lint, 68 passing unit tests (two skipped), two existing workspace browser tests, and an Edge account-flow check with mocked API responses. The account-flow check covered anonymous and regular-user access, private sample upload handoff, profile save and reload, both plan tabs, plugin artwork, and the admin report. Live OAuth, MongoDB-backed account and media processing, and Razorpay test and live payment verification require configured services. The frontend and local FFmpeg renderer continue to run independently.

## Studio UI preview (2026-12-07)

- Added `/studio`, `/profile`, `/subscription`, `/plugins`, and `/refer` with a shared Captionroom shell. Tutorials and support use the same navigation. The profile uses a fictional account. Billing, licensing, downloads, referral actions, and profile persistence remain UI preview scope. The studio upload panel links to the existing local upload flow.
- Verified the local FFmpeg renderer health endpoint, 65 passing unit tests (two skipped), two existing workbench browser tests, and an Edge smoke check across profile, all five subscription tabs, plugins, referrals, and mobile tutorials and support. The cloud API startup failed because its local environment file and MongoDB, Redis, R2, frontend origin, and JWT configuration are missing.

- Added a keyless local workspace with file picker, drop zone, bundled sample, tutorial and support pages. Valid files hand off to the existing preview through its browser store. TypeScript, lint, production build, 65 unit tests and two focused Edge tests passed. Two unit tests were skipped. Local account, billing and external integration mocks remain pending.

- Made the admin layout render overview, users, jobs and storage when account data is unavailable, using placeholders instead of zero counts. Localhost returned HTTP 200 for the page with all four sections present. The admin API still requires the full account backend, which was not listening on port 5000 and had no local environment configuration.

- Extended the admin dashboard with monthly generation totals, recent processing jobs, searchable account pages and per-account generation and export activity. Existing account enable/disable and job and storage limit controls remain available. TypeScript, lint and 11 API tests passed, including signed-in regular-user denial. Live hosted metrics remain unverified.

## Account generation beta

- Added a UTC monthly allowance for signed-in accounts, configurable via `MONTHLY_GENERATION_MINUTES` (default 30). Usage is scoped to the authenticated account. A queued job reserves duration, and a job that reaches a provider attempt consumes its reservation once. The dashboard shows completed generations, used and remaining minutes, and the reset date.
- Added optional Google sign-in using the existing session system, verified Google profile data, state, and PKCE. Existing email collisions require the original sign-in method. TypeScript, ESLint and 21 focused tests passed. Live Google OAuth and a two-account upload, transcription and export run remain pending with staging configuration.

- Fixed mixed Hindi-English generation with Hindi / Roman Hindi output so the provider preserves word timestamps. Translated captions can use phrase-level appearances and transitions. After restarting the local renderer, a live Deepgram sample produced three cues with word timing in all three. The focused suite passed 41 tests. The reported clip has not been rechecked.

## Playback highlight timing (2026-12-07)

- Bracketed browser highlight commits with frame callbacks from the same playback epoch, recorded rAF intervals, and logged pairings more than one source frame early. The new V0/V0 controls used 30 and 60 fps fixtures, with two runs per arm at each speed. Each arm and speed accepted 40 pairs. The 30 fps run logged one rejected early commit and the 60 fps run logged zero. A 90-second synthetic 2× export measured a 15.011 ms video/audio tail difference, compared with 18.911 ms for the five-second fixture. Local FFmpeg waveform correlation found a 33.0625 ms MP3 decode offset on the Hindi control. Deepgram decoder behavior and real spoken onsets remain unmeasured. TypeScript and lint passed, with 63 Vitest and five Python tests.

- Added the opt-in `NEXT_PUBLIC_SYNC_DEBUG=1` browser benchmark and timestamped evidence under `measure/out`. The run report includes the input inventory, a Deepgram and WhisperX control clip comparison, an Edge synthetic smoke matrix, a synthetic FFmpeg export matrix, and regression logs. The user's problem clip, onset labels, and high-speed recording were absent. The experimental DOM variants are limited to plain phrase highlighting.
- Added a local onset capture/report CLI and opt-in browser timing logging. The bundled Hindi sample produced 17 timed words in each Deepgram format and direct alignment. Fallback produced zero accepted words on that fixture. A synthetic label report verified signed and absolute error, p95, drift, and misses. Edge recorded frame and highlight events at 1×, 1.5×, and 2×, and the logger stayed off on the normal preview URL. Independent labels for the user's fast-speech clip remain pending.

- Switched Deepgram to PCM WAV. In a live A/B test on the same eight-second Hindi sample, 15 of 17 matching words started 80 ms earlier with WAV and two were unchanged. This comparison does not establish absolute spoken onsets. Live generation returned three cues with 17 timed words, and the latest local Hindi Sync request returned three cues with updated bounds.
- Kept ordinary word highlights on an independent media clock and committed changes at word boundaries. Word Spotlight and highlighted Soft Reveal words show at full foreground opacity at onset, subject to cue transitions. Translated captions now render as whole cues. A five-second browser run at 2× observed all 15 sampled words after the change, compared with 11 of 15 in one earlier run. Occasional delays remain.
- Verified local 2× MP4 export from the eight-second fixture. Video duration was 4.017 s and audio duration was 4.006 s. FFmpeg frame checks verified word highlights at the expected frames at 1× and 2×. TypeScript and lint passed, with 60 Vitest tests including FFmpeg and five Python alignment tests. The user's fast-speech source clip and absolute onset accuracy remain unverified.

- Reproduced late highlight updates during continuous browser playback. The preview overlay now samples the media clock independently of the main editor controls and decoded video frames. In a five-second Edge demo sample at normal speed, the median first-observed highlight delay relative to saved word starts fell from 41 ms to 24 ms. The detailed post-change run observed all 15 words, with a 128 ms maximum in that run. A 1.5× run also observed all 15 words but retained occasional longer delays. These measurements compare against the saved word timeline. Acoustic accuracy on the user's clip remains unverified. TypeScript, lint and 58 unit tests passed with two media tests skipped.

## Deepgram provider preparation (2026-12-07)

- Reproduced intermittent incomplete or blank Gemini translations on the Mr Finance demo. Translation now retries missing cues by index and preserves their source intervals. Live Hindi-to-English and Hindi-to-Malayalam requests each returned 23 translated cues. The same demo returned the brand name in both original Hinglish and Roman Hindi on the latest runs. TypeScript, lint and 58 unit tests passed with two media tests skipped.
- Verified live browser generation on the Mr Finance demo with 23 Hindi captions. Browser seeks at sampled caption word midpoints showed the expected current word. Live Roman Hindi transcriptions of a sample and a copy with four seconds of leading silence matched all 17 words, with at most 80 ms deviation from the expected onset shift. This measures relative timing on one fixture. All 59 Vitest tests passed with FFmpeg and FFprobe enabled, including burned-in highlight frame and audio stream checks.
- Enabled uncapped local generation with the routine cooldown disabled for testing. The renderer still backs off when the provider returns HTTP 429. TypeScript and lint passed, and Vitest reported 57 passed and two skipped. The current Deepgram key can discover its project, but its billing balance endpoint returns HTTP 403.
- Enabled Deepgram on localhost using the private preview environment. A live Hindi request through the local renderer returned three Devanagari captions with 17 words and provider timing on all three cues. Translation and broader footage comparisons remain pending.
- Added same-language and translated subtitle output to the local and queued flows. Deepgram provides source word timings, and Gemini receives only cue text when a separate output language is selected. Translated cues retain start and end times. TypeScript, lint and 56 unit tests passed with two skipped, including a Hindi-to-Malayalam fixture that verifies cue timing. Live Deepgram and translation verification remain pending.
- Added the general-purpose Nova-3 batch language and regional options to the editor, local transcription and queued jobs. The Hindi script choices retain provider word intervals in Devanagari and Roman Hindi. TypeScript and lint passed, and Vitest reported 55 passed and two skipped. The local preview and renderer health endpoint returned HTTP 200. Live Deepgram transcription remains pending a configured key.
- Added opt-in Deepgram Nova-3 Multilingual for local preview and the signed-in worker, including Docker Compose. Gemini remains the default. Deepgram word timestamps feed the existing caption editor and export pipeline. Roman Hindi changes word spelling while retaining intervals. Each local provider has its own generation ledger.
- TypeScript and lint passed. Vitest reported 50 passed and two skipped. Provider fixtures verify bilingual hints, native word timing, Roman Hindi, and rate-limit errors. An isolated local startup confirmed Deepgram selection with the key absent. A live request and footage comparison are pending the API key.
- The provider trial and its remaining acceptance checks are documented in the project handoff. [Trial and handoff](AI-INTEGRATION.md#deepgram-trial-and-handoff)

## Caption script regression coverage (2026-12-06)

- Removed the whole-transcript Roman Hindi rejection triggered by any non-Latin letter or empty converted token. The shared provider now romanizes Devanagari in caption text and timed words before validating their match. Other scripts and emoji are preserved, and standalone formatting tokens are ignored without shifting word timestamps.
- Added a fixture matrix for the four spoken-language choices and three output scripts. Tests verify preferences reach Gemini and check normalized output. Regression cases cover foreign-script words, emoji joiners, formatting-only tokens, and matched versus genuinely mismatched word intervals. Empty provider results no longer overwrite cloud captions.
- TypeScript and lint passed. Vitest reported 47 passed and two skipped. The browser regression test passed with an intercepted API. A live browser run on the bundled speech sample consumed one successful local generation, but the browser inspector dropped the response before the automation could verify on-screen text. The reported clip was unavailable. The local renderer was restarted with the updated code.

## Roman Hindi generation (2026-12-06)

- Reproduced the issue through the local API with the Mr Finance demo. Gemini returned 26 Devanagari captions even though the request selected mixed Hindi-English and Roman Hindi.
- Made the Gemini prompt specific to the selected script and added a local Devanagari-to-Latin fallback for Roman Hindi. Existing English text, cue boundaries, and available word timings are preserved. Unsupported script output surfaces an error before replacing captions.
- After restarting the local renderer, a live request through the frontend proxy returned 27 captions with no Devanagari. The first line was “apna ghar kharidne ka sapna.” The browser test verified the settings reach the API and the new caption appears after Regenerate. TypeScript and lint passed. Vitest reported 35 passed and two skipped.

## Ribbon Trace preset (2026-12-06)

- Added an original mint double-loop stroke under a timed word reveal. The built-in card previews the drawing on hover and keyboard focus and exposes the primary text color and reset. Preview and ASS export share the stroke geometry. The recording's alignment guides were excluded.
- TypeScript, lint, and the focused Ribbon Trace browser test passed. Vitest reported 33 passed and two skipped. FFmpeg rendered the caption and its double-loop drawing into a sample MP4.
- Confirmed the Generate panel already supports Roman Hindi output. The Gemini prompt requests Hindi phonetically in Latin letters and preserves spoken English. No live transcription call was made for this check.

## Afterlight preset (2026-12-06)

- Reviewed the supplied 15-second reference. Afterlight uses a timed word fade into an accumulating line with cool emphasis and a short line fade-out. The sample animates on hover or keyboard focus. Expanded controls set the primary and emphasis colors, word spotlight, and glow.
- TypeScript and ESLint passed. Vitest reported 33 passed and two skipped. Playwright verified hover before and after applying Afterlight, editable emphasis and spotlight, and ASS download. FFmpeg rendered a sample MP4 and sampled frames showed the caption accumulating one word at a time. Gradient stops and character-level emphasis from the reference have no matching export controls.

## Editor confirmations and template usage (2026-12-06)

- Replaced browser prompts with editor dialogs for subtitle regeneration, replacement imports, saving presets and sharing preset files. First-time subtitle generation starts directly.
- Built-in template attribution is saved in project and caption history. The render worker records attribution when the MP4 completes, and the public endpoint counts distinct accounts per template. Local demo exports and existing render records without attribution are outside these totals.
- TypeScript and ESLint passed. Vitest reported 33 passed and two skipped. Eight desktop editor browser tests passed, followed by a focused rerun that verified the usage label with a mocked API. A deployed cloud render against shared MongoDB remains unverified.

## Built-in preset cleanup (2026-12-06)

- Reduced the built-in catalog from 57 presets to 24 by comparing motion, word visibility, and layout. Removed overlapping color and typography variants. The catalog has no preset-level usage telemetry, so this cleanup is based on functionality and visual overlap.
- Retained distinct word highlight, pill, pop, spotlight, reveal, bounce, phrase animation and typography options. Project captions and personal presets store style values independently of built-in names.
- All 24 remaining presets passed schema validation. TypeScript, lint, 33 automated tests, and two browser preset tests passed.

## Editor history and motion presets (2026-12-06)

- Audio removal, restore, replacement and cleanup take part in the same Undo/Redo history as caption and clip edits. Media sources remain available while referenced by local history.
- Added a separate caption collapse action and gave timeline toolbar icons larger targets and more spacing.
- Added original Reading focus, Editorial underline, and Soft headline presets. They use word dimming, timed underline, and phrase entrance/hold/exit motion with corresponding preview and ASS export support.
- Verified the caption collapse interaction and real audio replacement/removal Undo and Redo in Edge, including H.264/AAC export. All public browser checks passed on rerun after correcting a test fixture. TypeScript, ESLint, and the three preset ASS behavior checks passed.
- Before charging for accounts, validate the authenticated upload-to-export flow against live storage, database and queue services. Next add plan entitlements, transcription-minute and storage enforcement, billing reconciliation, and operational limits. The public competitor advertises multiple transcription and storage tiers, while Captionroom's current account limit is one active project. [Kalakar public plans](https://www.kalakar.io/#pricing)

## Timeline resizing and style controls (2026-12-06)

- Increased timeline icon size and grouped the toolbar controls with more spacing. Expanded mode retains its horizontal divider and both column dividers.
- Zero strength keeps an enabled effect's controls visible. Presets preserve caption font size, position and alignment while applying their own typography and effects.
- All eight editor browser tests, TypeScript and ESLint passed, including expanded divider resizing and zero-value preset regression checks.

## Expanded timeline and demo timing (2026-12-06)

- Replaced the timeline time readout and duplicate scrub slider with an icon toolbar. The full-width view spans the caption and preview columns and keeps a compact preview above it. Animated zoom keeps the playhead position and reuses the loaded filmstrip.
- Added a graphite and mint editor theme, a white preview progress line and compact slider controls. Brought Sync back to the Captions header for the demo and uploaded videos.
- Retimed the Mr Finance captions using local Faster-Whisper word timestamps from the reel. Preserved clean Gemini phrasing where it matched, removed duplicate phrases, and regrouped the transcript into 28 cues. Four cues with merged acoustic tokens remain flagged for timing review. The revised demo uses a new browser save key so the old baseline does not override the correction.
- All 13 Edge browser tests, TypeScript and ESLint passed. Browser coverage includes expanded layout geometry, zoom controls, the Sync UI and real MP4 export.

## Safe View and preview audio (2026-12-06)

- Safe View toggles a translucent green platform guide. The adjacent arrow selects the preset and exposes guide opacity. The speaker opens preview volume and mute controls, and the seek bar is centered under the reel.
- Verified preset switching, visibility toggling, volume adjustment, and the surrounding editor workflow in Edge. All 12 Playwright tests, TypeScript and ESLint passed.

## Mr Finance demo and compact preview (2026-12-06)

- The editor's default is the supplied Mr Finance reel, bundled as a 1080 × 1920 H.264/AAC MP4 with 27 Devanagari captions generated by Gemini from the reel. Demo edits are stored separately from earlier sample edits.
- IndexedDB retains the active uploaded video and restores its editor state on reload. Removing a video persists an empty workspace until a new clip is chosen or the demo is loaded. Earlier caption edits remain available when their source file is reopened.
- Removed the separate media bar and preview heading. Preview actions now sit above the reel, with icon-based playback, mute, speed and fullscreen controls below it.
- Verified the live Gemini response, browser playback and replacement persistence, removal across reload, return to the demo, and MP4 export. All 12 browser tests and the production build passed. Seventeen demo cues carry the word-timing review flag.

## Clip editing and panel gestures (2026-12-06)

- Extended both desktop dividers to allow the preview pane to contract to 170 px. Timeline pinch adjusts horizontal zoom, and pinch over a divider or Track height adjusts its size without changing browser zoom.
- Moved subtitle setup behind Generate in the Captions header. Verified the generated list returns with a controlled transcription response.
- Added persisted video transforms, crop with feathering and rounded edges, opacity, mute and volume. Local and worker exports use shared clip settings. The renderer reuses a static alpha mask for cropped video.
- All 12 Edge browser tests passed, including a real transformed H.264/AAC MP4 export with crop, rotation, flip, opacity and volume. All 33 Vitest tests, TypeScript and ESLint passed.

## Responsive editor viewport (2026-12-06)

- The workspace fills the viewport. Caption lists, the timeline and inspector overflow scroll within their panels. Scrolling the inspector leaves the video and editing rail in place.
- Desktop and tablet keep all three columns visible with compact controls. Phones keep the preview visible above a Captions, Timeline and Inspector switcher.
- Verified in Edge at 1440 × 900, 1024 × 768 and 390 × 740. All 11 browser tests passed, including independent inspector scrolling, timeline track visibility, and mobile pane switching. TypeScript and ESLint passed.

## Editor workspace and inspector (2026-12-06)

- Desktop layout places compact captions above the timeline on the left, a full-height video preview in the center, and the scrollable inspector with a fixed Export footer on the right. The side dividers resize the columns, and the horizontal divider reallocates height between captions and timeline. The center preview enters fullscreen with its caption overlay.
- Timeline drag and ruler scrolling seek the same media clock. Local track actions can remove or add a video and replace, mute, or restore audio. Replacement and cleanup are session-scoped. The local audio cleaner uses FFmpeg filters, and the same cleanup runs during MP4 export.
- Text controls include separate emphasis typography and spacing, glow, depth and directional shadow. Instrument Serif and Anton are bundled for preview and worker rendering. Templates support editable colors, named personal presets and import/export. In, Hold and Out transitions use shared preview and ASS timing.
- Verified in Edge at 1440 × 900 and 390 × 844. All 10 Playwright tests passed, covering preview and MP4 caption parity, fullscreen captions, timeline scrubbing, resizing, preset save, real audio replacement, cleanup and H.264/AAC export. A focused MP4 check with glow and depth also passed. All 33 Vitest tests, TypeScript, ESLint and the production build passed.
- The local workspace currently supports one source video and one replaceable soundtrack. Multiclip mixing, hosted audio cleanup, gradient stops, text arcs, per-letter boxes, community publishing and additional transition effects remain pending.
- The proposed production transcription workflow and evaluation criteria are in [AI integration](AI-INTEGRATION.md). A paid-provider comparison on representative user clips and subject masking remain pending.

## Implemented

- Responsive landing and public editor preview with an original sample clip.
- Email and password sessions, private projects, revisions, optional SMTP recovery, and account and admin controls.
- Direct, verified signed R2 upload and immutable original copy, worker metadata and proxy generation, queued Gemini transcription and queued FFmpeg rendering.
- Editable caption and word timings, word highlighting, segmentation by word/character/duration limits, and per-caption style overrides.
- Editing timeline with ruler, common playhead, selectable and trimmable captions, video filmstrip, and a waveform decoded from the audio track.
- Multipart R2 uploads with signed parts, retries and cancellation. Account/admin usage breakdowns, expired staging cleanup and queue reconciliation.
- Local real-video upload and MP4 render with source audio through the loopback development renderer. A credited real Hindi speech clip is included.
- Local preview download, authenticated subtitle and MP4 downloads, job progress and cancellation, and deployment examples.
- Public Kalakar review with Playwright and REA. Codex REA configuration is installed and requires an app restart to become available.

## Verified

- Hostinger preflight on 2026-12-04 passed the Next.js production build. The connected account showed Web Hosting and no VPS. Full-stack deployment is pending a worker host, a confirmed target domain, and the requested MySQL migration. No existing site was modified.

- TypeScript, ESLint, and Next.js production build.
- 26 Vitest tests with FFmpeg enabled, including multipart and recovery logic, Gemini response validation, and libass render checks.
- Browser tests cover public navigation, mobile width, sample edits, subtitle download and persistence, real video import, a downloaded H.264/AAC MP4, and caption timing and timeline controls.
- English, Hindi and mixed-script browser and MP4 tests compare line breaks and rendered text bounds with explicit tolerances.
- npm production dependency audit reported zero vulnerabilities.

## Animated caption templates and word effects (2026-12-05)

- Added two new shared appearance modes with browser preview and ASS/FFmpeg parity: `wordPill` (`Word pill`, highlighting the active spoken word in a pill while keeping the full phrase visible) and `wordZoom` (`Word bounce`, scaling each spoken word in smoothly).
- Added thirteen new original templates in `shared/editor.ts`: `Emerald bubbles`, `Slate pill`, `Crimson kinetic`, `Summit bounce`, `Metro glow`, `Studio duo`, `Mentor gold`, `Maalik script`, `Creator mono`, and four background-styled templates (`Backdrop ghost`, `Shadow plate`, `Frost backdrop`, and `Ambient cinema`) with matching preset cards and opacity previews.
- Redesigned the public landing page (`frontend/app/page.tsx`, `frontend/app/landing-experience.tsx`, `frontend/app/hero-canvas.tsx`, `frontend/app/landing-icons.tsx`, `frontend/app/landing.css`) with a VEED-inspired layout using Three.js WebGL ambient wave particles, GSAP ScrollTrigger workflow/reveal motion, Framer Motion interactive studio tabs and template/script demos, Bricolage Grotesque typography, and custom inline SVG icons.
- Verified with `npm run check`, `npm run lint`, `npm run build` (prior to landing CTA animation tweak), all 33 Vitest tests (including real FFmpeg frame checks for `wordPill` and `wordZoom` and ASS assertions for `Backdrop ghost`), and 6 Playwright browser tests in Edge against `http://127.0.0.1:3000` (landing flows, 390 px mobile viewport, `/preview` edits/exports, and editor tools). The conditional local MP4 upload test timed out on port `3000` because `.env.preview` restricts `LOCAL_PREVIEW_ORIGINS` to port `3001`.

## Track controls and template library (2026-12-04)

- Added Electric pop and Jade spotlight. Each enters on every word interval, and the built-in cards animate through a short word sequence. Edge verified the cards and single-word preview. FFmpeg frame checks verified that both effects restart on the second word. TypeScript, ESLint, and all 32 Vitest tests passed.

- The timeline has a shared track height control and a full-width view with the zoom controls. Edge verified resizing the tracks and entering and leaving the full-width view.
- In the local editor, Remove audio hides the waveform, silences playback, and omits the audio stream in exported MP4s. Restore audio reverses the edit in the open session. Edge verified both preview states and FFprobe verified a video-only export.
- Remove video closes the uploaded clip and returns to the sample. Edge verified that the saved caption edits returned when the same file was reopened.
- Added six original presets and documented how to create, save, and ship new ones. Edge applied Plum spotlight. TypeScript, ESLint, and all 32 Vitest tests passed.

## Local audio sync verification (2026-12-03)

- Fix sync with audio shows elapsed time from upload through alignment and freezes it on completion, failure, or cancellation. Chromium verified a real successful sync on the short Hindi clip in 35 seconds and a canceled run with the timer frozen at 6 seconds. No alignment subprocess remained after cancellation in the Windows check.
- The recognizer keeps each speech region on the source timeline and WhisperX applies acoustic word timings to confident text matches. Preview updates caption timing on each video frame, with a playback-clock fallback. Uncertain text stays marked for review.
- The running localhost aligner processed a four-minute fixture with the same Hindi speech excerpt at three known offsets. All nine target words aligned in 52 seconds. Cue starts were 4.383 s, 119.393 s, and 235.393 s, within 10 ms of the fixture's relative speech spacing. This fixture tests timing drift across gaps. Dense speech, Roman Hindi, and the user's original video still need acceptance.
- TypeScript, ESLint, both Python matcher tests, and all 33 Vitest tests passed with real FFmpeg enabled.

## Generation timing and timeline verification (2026-12-03)

- The local editor shows separate elapsed timers for subtitle generation and audio sync. The cooldown has a static status. A generation sends one request to Gemini, has bounded processing time, and uses one local generation only when it returns captions.
- Chromium received five captions from a live Gemini test in five elapsed seconds. The generation timer stayed fixed afterward, and the local count advanced by one. Canceling audio sync at three seconds froze its timer independently. The user's original clip was unavailable for this test.
- Chromium displayed the FFmpeg waveform for an MP4 over 22 MiB and expanded the shared track width from 549 px to 6,592 px at 12× zoom. TypeScript, ESLint and all 32 Vitest tests passed.

## Editor and template polish (2026-12-03)

- Added local SRT import, an undoable offset for all captions and timed words, six original presets, and two entrance effects. Chromium imported an SRT, shifted its cue by 500 ms, and applied Coral drop. FFmpeg tests verified both new effects in rendered frames.
- Refined typography, focus styles and layout across the shared UI. Playback reuses the waveform, filmstrip and ruler rendering between playhead updates. Mobile layout, account navigation, editing, MP4 download and mixed-script preview and export checks passed. The account navigation test passed on an isolated rerun after a timeout during the initial parallel run.
- The local matcher now accepts a small spelling difference between exact acoustic anchors. Four matcher tests passed and all three target cues aligned on the four-minute Hindi fixture. Roman Hindi and the original user clip remain unverified.
- TypeScript, ESLint and all 32 Vitest tests passed. Live Gemini comparison results are in [AI integration](AI-INTEGRATION.md).

## Local Windows verification (2026-12-02)

- The copied workspace contains the frontend, API, worker and shared modules. Git history is unavailable in this folder, so the changes from the previous laptop could not be isolated.
- Started the Next.js preview on `http://127.0.0.1:3001` because another project uses port 3000. The home page, `/preview`, and the renderer health endpoint through Next.js returned HTTP 200. The local renderer uses the bundled FFmpeg and FFprobe on loopback port 5001.
- TypeScript and ESLint passed. All 26 Vitest tests passed with the bundled media tools enabled, including the MP4 caption and audio test.
- Browser acceptance was not rerun. The API and worker require local service environment files for signed-in projects, cloud uploads, and live transcription.

## Local AI subtitle generation (2026-12-02)

- Local export displays upload, FFmpeg encoding, finalization and download progress. Increased the development proxy timeout to allow the renderer's five-minute encoding window. A 125-second 1080p Maximum-quality export completed through Next.js in 81 seconds with intermediate FFmpeg percentages, and the browser MP4 download test passed.
- Increased the local upload limit to 200 MiB. A 200 MiB test MP4 passed through the Next.js proxy and rendered successfully, with FFprobe confirming H.264 video and AAC audio.
- Raised the local upload limit to 500 MiB. A 500 MiB test MP4 passed through Next.js and exported H.264 video with AAC audio. The transcription endpoint accepted the same request body size and reached language validation without spending a Gemini attempt.
- The local editor can submit a video for Gemini transcription in Hindi, English or Hinglish with script controls. The loopback renderer extracts audio with FFmpeg. Generated captions use editable timing and enable current-word highlighting where Gemini supplies valid word intervals.
- Added Speech highlight, Ice blue and Rose editorial presets to the shared browser and MP4 styling flow.
- TypeScript, ESLint and all 26 Vitest tests passed with the real FFmpeg export check. Edge confirmed the generation controls, preset list and missing-key message. The local endpoint returned HTTP 403 for an origin outside the configured list.

## Single-video storage

- Local preview edits one video at a time. Replace video opens another clip in a fresh caption session. Playwright verified direct replacement after editing captions.
- Signed-in accounts have one active project slot. Project creation uses the existing account quota lease and returns HTTP 409 while the slot is occupied. Existing projects remain available until deleted, and new uploads on legacy accounts with multiple projects require clearing the others. The authenticated route test passed with mocked persistence. Live Atlas, Redis, and R2 acceptance remains pending.

## Pending

- Live Gemini transcription succeeded for the bundled eight-second Hindi clip after configuring `.env.preview`. Gemini supplied phrase intervals on the final check, and the local service spaced words inside those intervals and generated four short captions. Word-onset accuracy and other languages still need review against real clips.

- Live Gemini, Atlas, R2, Redis, SMTP, and multi-user integration acceptance. Supply credentials via local environment files after implementation review.
- Signed-in Kalakar editor review, deployment acceptance and production load testing.
- Live cloud multipart uploads, Gemini timing quality, and maintenance on deployed services require real credentials and running services.
- Browser-only waveform fallback supports decodable media up to 20 MiB. Local video uploads use FFmpeg waveform extraction.
- Gemini word timings are estimates when available. Review and adjust them against the source speech.
- Production quota accounting measures completed render bytes after encoding. Existing projects do not gain a byte count for old previews until the assets are regenerated. Active original videos and completed exports follow user deletion and bucket retention settings.

## Editor polish verification (2026-12-02)

- Added local caption autosave backed by IndexedDB and whole-file content fingerprints. Playwright verified restoring text and font after replacement and page reload. Captionroom JSON backups can be imported into a local project.
- Added a local WhisperX sync action. It preserves existing text and styles, applies audio-aligned timestamps to matching cues, and flags unmatched cues. Python matching tests, TypeScript, ESLint and 33 Vitest tests passed.
- Ran local WhisperX on the supplied Ramji clip and prepared an importable draft with 68 cues and 375 timed words. Forty cues are marked for timing review, and timed output ends at 2:02.519 in the 2:17.683 source. No original subtitle draft was available for a drift comparison. Local preview, renderer health, and the new favicon returned HTTP 200.
- Added six bundled font families and three presets. The editor provides searchable font families, available faces, numeric font size in source pixels, alignment, and editable X/Y percentages with reset controls. Playwright verified Poppins Semi Bold, a 36 px size, X positioning, and MP4 download. FFmpeg selected the exact Poppins Semi Bold face for mixed English and Hindi text.
- Reviewed Vercel and Render deployment settings, excluded local media and secret files from Docker build context, and hid development-only upload and generation controls in the production sample editor. The optimized Next.js build and production sample output passed local checks. Render Docker builds and authenticated cloud acceptance are pending. This workspace has no Git checkout yet.
- Diagnosed recurring local transcription failures as upstream Gemini HTTP 503 responses after audio extraction. Added one quota-aware retry after the cooldown and separate error messages for provider outages, access failures and audio preparation failures. The live Hindi sample returned three captions with no phrase-only fallbacks. TypeScript, ESLint and all 33 tests passed, including simulated 503 recovery and cancellation.
- The local Gemini counter showed 10 of 10 attempts before any new generation. Counter persistence, midnight rollover, cooldown and rejected upload handling were verified without using the configured Google quota.
- Added preview positioning, resizing and text editing, platform safe guides, the word timeline, and searchable presets with saving. The caption panel now scrolls within its own height. Playwright covered the new controls and confirmed that the caption scroll area reaches the bottom of the panel.
- Added six original presets and five appearance modes. Real FFmpeg tests verified timed reveal, one-word gaps, fade and rise. The browser suite covered English, Hindi and Hinglish preview/export alignment and local video download.
- See [the editor task list](FEATURES.md) for remaining reference features.


## White landing media stories

- Replaced the capabilities grid with a shared video, script controls, waveform and playback scrubber. Added a scroll-driven template fan and a reversible import-to-export walkthrough.
- Landing playback uses the bundled Wikitongues sample. The new WebP poster and waveform PNG are derived from that MP4. Caption demonstration text is illustrative. The carousel compares presets on the same licensed video while unique approved portrait clips are pending.

- Generated 137 timestamped Hindi words locally from the supplied Mr Finance recording and corrected recurring spelling errors. Landing demos derive clip-relative cues from that transcript. Browser verification covered the centered carousel reveal, switching templates and automatic progression to the export stage with real Hindi cues. TypeScript and lint passed. Word timing and remaining transcription errors have not been manually audited against every frame.

- Added the six-step homepage editor walkthrough. See AUDIT.md for browser checks, fixes and remaining acceptance.

- Added the homepage customer reviews layout with video and written review states. No approved testimonials were supplied. Publish approved videos, captions and quotes through the customer reviews component.

- Rebuilt the homepage audio comparison with original and FFmpeg-processed Mr Finance tracks, matching waveforms and timed captions. Playwright verified switching both directions at 3 seconds while preserving the paused playback position.

## Landing interaction polish

- Removed the texture behind the hero headline and tightened the opening layout. Demo cues seek to the original spoken line. The template carousel has a same-clip comparison.
- Separated the timed transcript, pinned editor walkthrough and export sample. The export section downloads an SRT made from the demo transcript. Framing controls keep one video mounted as its preview ratio changes.
- The audio comparison keeps the video source mounted and aligns the processed audio to its clock. Reviews includes two playable clips explicitly marked as editing samples pending approved customer testimonials.
- Playwright verified sample playback, an in-place enhanced audio switch, the SRT download, wide framing and no page overflow at 390 px.

## Landing and dashboard design pass

- Updated the landing CTA, shortened heading scale, added the three-stage progress rail to the editor walkthrough and keyboard Escape handling for the mobile menu. The walkthrough pauses video and its automatic advance when the tab is hidden.
- Added a scoped light workspace style for Projects, Account and Admin. Projects shows live project-slot state, a paginated record count and project rows with the existing actions. The editor retains its current workspace style.
- Local Playwright checked 320, 375, 390, 768, 1024 and 1440 px, opened login and preview, and verified search, sort, rename, occupied slot, regular-user admin visibility and export history with intercepted API responses. Live sign-in and storage workflows were outside the fixture.
- Production build and lint/type checks passed. Vitest reported 31 passed and two skipped. Desktop and mobile screenshots are saved in output/playwright.

## Local service startup (2026-12-11)

- Started Next.js on port 3000, the MongoDB-backed account preview API on port 5000, and the local FFmpeg renderer on port 5001. The home page, editor preview, proxied API and renderer health endpoints, and direct account API health endpoint returned HTTP 200.
- The full API configuration needs valid JWT signing secrets and a frontend URL. The worker started with local media and temp paths but its queues reported connection errors. Local Redis was absent, so cloud job processing remains pending.
- Updated local main to 81930b0 and restarted the account preview API. Added Save draft to local editors with a selected video, including signed-in account preview, using the existing persistence handler. Playwright verified the button on an uploaded local clip. The separate mobile Tutorials test could not find its expected heading. Vitest reported 102 passed and two skipped.

## Signup email verification

- Added SMTP verification, a resend cooldown, and backend upload and transcription checks. Optional Turnstile protects password signup when configured.
- All 23 backend API tests passed, including verification link issuance, token redemption and reuse rejection, and media route gating. The configured SMTP hostname is a placeholder and failed DNS lookup. Inbox delivery and live Turnstile validation remain pending.

- Studio and Account settings show verification send and resend controls with pending, SMTP accepted, and error states. The preview API restarted and its proxied health check and all 23 API tests passed. Inbox delivery and visual browser acceptance remain unverified.

- Removed sticky positioning from the Templates scope controls so they scroll with the template cards. The focused Edge check verified that the controls scroll out of view, the Templates tab stays visible, and applying a project template still updates preview and subtitle export.

- Restored the local subtitle renderer on port 5001 after requests failed with a refused connection. Proxied health and provider configuration checks passed, and live transcription of the bundled Hindi demo returned HTTP 200 with 23 captions. The user's clip was not used in the check.

- Removed the Back to projects banner from the account editor to give the editing panes more height. Two focused Edge checks passed for editor scrolling, narrow layouts, and account preview generation controls.

- Moved active template controls beneath the selected card row. Added scope-aware defaults reset and compact edit, reset, and remove icons. Three focused Edge checks passed, including restoring Rising Words defaults and keeping the icon buttons on one row at 390 px.

- Added Admin Templates ordering for built-in presets and motion templates. Drag handles and move arrows update the draft, and saving publishes the order to the editor. The 24 API tests passed. Edge verified drag, mobile arrows, and gallery order using a simulated save response. The default monitor volume is 30%, verified in the browser.

- Replaced the caption Curve button's rotation arrow with an arc icon. Edge verified that the button opens the Line arc control.

## Mobile editor and administrator account controls

- Added a touch and keyboard resize handle between the mobile preview and the lower panels, kept the header controls on one row at 320 px, moved Export to the preview toolbar, and added a live curve slider. Edge verified touch resize, header spacing at 320 and 390 px, live curve rendering, and the mobile Export icon. Both focused editor layout tests passed.
- Added administrator-only manual Creator and Studio access, with server-side use in media and generation limits. Admin deletion requires an email confirmation and removes account records and owned storage. It waits for active jobs, unexpired upload links and nonterminal subscriptions. TypeScript, ESLint and 28 backend tests passed. Edge exercised the admin forms with intercepted writes. R2 cleanup used a mocked client and no live account was deleted.

## Free MP4 checkout

- Added a server-verified ₹9 Razorpay order per Free MP4 export. Captured orders bind to the signed-in owner and can only fund one export at a time. Paid plans and subtitle downloads do not use this charge. The development renderer rejects unsigned MP4 requests.
- Added a mobile subscription review and branded Razorpay Standard Checkout. The 27 API tests passed, including exact amount verification and replay rejection. Edge passed mobile subscription and MP4 checkout with simulated provider responses. Live payment and merchant dashboard branding remain unverified.

- Subscription and resume buttons now open the branded Razorpay checkout directly. The hosted link appears only if the embedded checkout fails to open. Edge verified the one-click flow at 390 px with simulated checkout.


## Windows local setup (2026-12-21)

- Set up the new Windows checkout of `main` at `5841961`. The expected `codex/browser-export-phase-1` branch was absent locally and on origin. The browser media workflow expansion and handoff sections, dedicated browser media worker, Ogg/Opus path, and browser MP4 prototype implementation were unavailable. No browser implementation was recreated.
- Installed workspace dependencies with Node 24.24.0 and npm 10.7.0 using the lockfile. Located Microsoft Edge and configured machine-local FFmpeg and FFprobe paths (FFmpeg includes the ASS filter). All four private environment files are at their expected ignored paths. Enabled the browser prototype environment flag and configured local origins and API routing.
- Started frontend port 3000, account preview API port 5000, and local media service port 5001. Login, direct health endpoints and frontend proxy health endpoints returned HTTP 200.
- TypeScript and ESLint passed on the available checkout. Four targeted Edge Playwright tests passed (template replacement, word timing/split, mocked generation, and mocked sync). These checks apply to the existing editor only.
- The Python 3.12 virtual environment was recreated. WhisperX 3.8.6 installation is in progress after the initial pip download timed out. Alignment models and live Sync remain unverified.
- Pending the latest source handoff: the same 150-second Hindi/Hinglish Generate/Sync/template/draft/export flow, the native 150-second 4K/60 browser export with FFprobe and playback checks, and targeted browser-specific tests. The 15-minute and advanced template parity tests are deferred. No deployment or push was performed.

## Latest browser workflow on Windows (2026-12-22)

- Fast-forwarded main to 502324e. The browser export worker, Ogg/Opus generation, separate FFmpeg editor and UI updates are now present. Refreshed npm dependencies and local services. Installed FFmpeg and FFprobe 8.1.3 with ASS support and updated the local paths. All account and media credentials remain private.
- TypeScript, ESLint and all 65 focused provider, subtitle and FFmpeg tests passed with the updated media tools. Six existing editor Playwright checks passed, including the generation control after an isolated retry.
- Short browser export produced H.264/AAC at 3840 x 2160 and 60 fps. The parallel Playwright run had an output-directory collision, so the downloaded result was verified separately using FFprobe. The 150-second browser Ogg/Opus upload was 613,481 bytes. Deepgram initially failed with a fetch error. A direct retry returned HTTP 200 and 455 timed words over 150.0135 seconds. An isolated live browser Generate test subsequently passed. The separate live Sync stage was disabled for that run.
- WhisperX 3.8.6 and CPU Torch 2.8.0 are installed. The Whisper and acoustic alignment model downloads are still in progress after repeated CDN timeouts. Full live Sync, template, draft reload and browser export remain pending. Extended the acceptance spec to verify saved caption timings after reload and added an explicitly enabled native 150-second 4K/60 test using native-resolution generated segments. The first run timed out after four minutes waiting for the complete preview proxy. The test now permits immediate original playback and export without waiting for that background proxy. The long retest is deferred at the user's request.
- The isolated browser rejection test passed, including the explicit legacy FFmpeg editor and its download, with no FFmpeg request from the browser-only rejection.
- No production deployment or Git push was performed. The 15-minute test and advanced effect parity remain deferred.

## Advanced motion library and browser responsiveness (2026-12-22)

The current work covers the new template library, darker Leaf/Black editor theme, immediate local preview, drag-and-drop import, and reduced duplicate audio and rendering work. The user requested implementation-first verification and deferred lengthy acceptance tests.

Public template research: the seven Kalakar captioner carousel examples were opened individually and confirmed to advance from their starting frames. The recording and playback observations are stored under `output/template-research/`. The examples informed word-level scale, emphasis, stacked typography, contrasting boxes, outline depth and kinetic transitions. Cortexflow.com and its www variant timed out in the browser and could not be inspected.

New editable presets available in the Advanced library:

| Template | Design and motion |
| --- | --- |
| Velocity Cut | Condensed word pop, side-to-side motion and colored extrusion |
| Electric Orbit | Zoom, pulse and blue glow |
| Chrome Editorial | Mixed serif/condensed emphasis, stacked rise and soft exit |
| Signal Stack | Two-line reveal, active-word scale and green depth |
| Peach Voltage | Curved comic word bounce and warm extrusion |
| Midnight Rail | Monospaced multi-word reveal on a deep plate |
| Rose Reverb | Pink glow, word pop and pulse |
| Obsidian Gold | Mixed-font two-line gold emphasis and dimensional lettering |
| Prism Marquee | Full-phrase emphasis, curved glow and underline |
| Citrus Rally | Slanted uppercase bounce with green extrusion |
| Polar Mosaic | Cool stacked plate, scaled emphasis and two-axis transitions |
| Ink Pressure | Heavy curved lettering, layered depth and pulse |

- The presets use the existing style schema, caption/word timing, grouping controls and live template cards, and work with the existing administrator ordering. A dedicated Advanced filter provides quick access. Added Canvas glow, depth and curve rendering support for local browser export. Complex effects outside the supported renderer still show the explicit unsupported-feature error.
- Darkened the editor, account and authentication surfaces while preserving the Leaf accent and readable text.
- Display the original video in the editor after metadata validation while fingerprinting and draft storage complete. Added direct video drag-and-drop. Fingerprinting retains the same content hash with bounded parallel reads. Proxies remain background work, use a lower preview frame rate on long clips, and yield during Generate, Sync and export.
- Reuse decoded local WAV speech across waveform, Opus generation and Sync. Concurrent callers share extraction with independent cancellation. Export caches caption measurements until the active word changes. Offscreen gallery cards defer overlay layout and video playback; focused/hovered cards animate even if their sample video has not loaded.
- All twelve new presets passed schema validation. TypeScript and ESLint passed and the restarted local login and health endpoints returned HTTP 200. Detailed playback/export acceptance of the new templates and long 4K retest remain pending. The browser workflow remains the local opt-in development workflow; Hostinger deployment and production storage choices are deferred.

### 2026-12-22 | Caption controls, Liquid Glass and video filters

- Template selection and reset now load the preset's layout, size, alignment and position. The explicit Keep line styles option still preserves individual overrides. Motion cards preview their own defaults. Added filtering for backgrounds, word focus, glow/depth and curved text.
- Preview clicks open inline caption editing and dragging adjusts position. Left caption word buttons open Transitions. Layout controls support full phrases, single words, one to four rows and one to eight words per row. Grouping leaves source caption and word times unchanged.
- Liquid Glass stays visible when paused and in custom layouts. Browser MP4 draws the cropped backdrop, tint, sheen, edge, shadow and timed word lighting. Updated multi-row glass dimensions, masks and ASS line breaks in the separate renderer.
- Edit > Video filters offers eight looks and Original with intensity, brightness, contrast, saturation and warmth. Grades affect video before caption compositing. The preview and browser worker use the same filter values. FFmpeg has a separate approximation.
- TypeScript and ESLint passed. Vitest passed 28 subtitle/media tests with FFmpeg tools enabled. Eight distinct Edge Playwright cases passed across focused runs, including a two-second browser MP4 frame check for monochrome output and glass captions, explicit unsupported-effect handling without automatic fallback, inline editing, template reset, undo/redo, reload and Rising Words. Two old placement assertions were updated for the requested default reset and passed on rerun. Login and both health endpoints returned HTTP 200.
- Reference scope was the public CutXflow site and Kalakar overview. Private editor parity, pixel matching across all looks, the live 150-second Sync chain and native long 4K/60 retest remain unverified. No push or deployment.

### 2026-12-24 | Caption generation and emphasis polish

- Generate opens a focused language dialog with automatic speech detection, Hinglish, Hindi Devanagari, Hindi in English letters, English, and additional supported languages. Regeneration still confirms before replacing captions.
- Auto emphasis and emoji actions each toggle from one button. Emphasis keeps each template's own treatment; templates without a designed chip no longer inherit a background box. Curve placement follows a bounded circular segment so short lines no longer rotate into a steep zig-zag.
- Centered the Captioner/Clipper switch in the Clipper landing header and aligned its hover treatment with Captioner's dark-green hover. Tightened template-card hover behavior to avoid the rounded green fill.
- Clear audio works in local preview and MP4 export. It applies an 80 Hz high-pass, a soft gate for quiet passages, and linked-channel 3:1 speech compression. It reduces rumble and steadier noise; it does not isolate speech from changing background sounds.
- `npm run check`, `npm run lint`, and `git diff --check` passed. Browser interaction checks were not run because local services were stopped at the user's request.

- Moved caption import beside Sync, added searchable language pickers, and exposed the shared Light, Dark and System theme controls in the editor toolbar. TypeScript passed.

- Matched the light editor chrome to the homepage palette, including selected controls, search fields, timeline lanes and export contrast.

- Updated light editor and dialog control hover colors to maintain readable contrast.

- Matched the editor toolbar theme switch to the dark palette, including hover and selection.

- Made the mobile template gallery more compact with shorter previews, tighter gaps and smaller card labels.

- Compacted the mobile Inspector with smaller typography and side-by-side labels and dropdowns.

- Refined Inspector typography, added visible dropdown indicators and themed option colors, and stacked settings on narrow screens.

- Compacted the mobile Export panel header and aligned export settings into label and dropdown rows.

- Replaced editor native selects with themed in-app option dialogs and compacted mobile editor dialogs with Instrument Sans.

- Edge mobile emulation at 320 and 390 px confirmed one-row playback controls, an in-viewport speed dialog, changing playback speed, and muted autoplay for visible template cards.

- Replaced theme controls with a single icon in Captioner and Clipper headers, dashboards and editors. Edge verified both landing pages at mobile widths and the preview editor at 320 and 1280 px.

- Edge confirmed single-row Clipper dashboard and sample editor headers with one working theme icon at 320 and 390 px. Liquid Glass settings fit at both widths.

- Added the six-tool mobile editor bottom bar and a Timeline shortcut beside the preview resize handle. Edge verified all six destinations, active states, 44 px touch targets and Timeline at 320 and 390 px in the Clipper sample editor.

- Added a ratio picker beside Safe View for browser export editors. Edge verified 1:1 at 320 px and 16:9 at 390 px in Clipper, with the controls in one row. FFprobe confirmed a 1080 x 608 MP4 for the 16:9 export.

- Exposed the ratio picker in Captioner preview and added matching crop dimensions to FFmpeg exports. Edge verified square preview at 320 px, and all four existing FFmpeg media tests passed.

- Applied the editor palette from the design brief, with electric blue for primary controls, violet for AI and caption selection, and warm orange for timing markers. Added Inter, Outfit and JetBrains Mono to the editor UI and updated the caption and editing icons.

## Local editor ratio and product styling check

- Checked the Captioner and Clipper preview controls in Edge on localhost. The sampled toolbar, dashboard, and editor controls had no remaining green computed colors after removing the legacy pressed-state styles.
- Captioner browser export used a local Studio plan fixture. The 16:9 preview measured 512 × 288 and FFprobe reported a 360 × 202 H.264 MP4, with even-pixel rounding. Clipper's 1:1 preview measured 492 × 492 and its downloaded H.264 MP4 measured 720 × 720.
- The Captioner and Clipper landing routes and Clipper dashboard returned HTTP 200. The signed-in Captioner dashboard and production deployment were not verified.
