# Progress

## Deepgram provider preparation (2026-12-07)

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
