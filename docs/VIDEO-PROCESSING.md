# Video processing

The worker downloads originals to isolated temporary directories. FFprobe checks supported containers, dimensions, duration and audio availability. FFmpeg writes a thumbnail and a seekable H.264/AAC browser proxy. It extracts 16 kHz mono PCM WAV for Deepgram or compressed MP3 for Gemini, with audio aligned to the start of the source timeline.

Exports render an immutable editor snapshot using ASS/libass and encode H.264 and AAC. They preserve the input aspect ratio and audio content. Progress reflects FFmpeg's encoded output time. Media is streamed off disk into private R2 storage.

The editor defaults to Original resolution and Maximum quality. Cloud exports read the original R2 object. Local exports read the original browser file and send replacement audio separately when selected. The edited picture is encoded once for delivery at H.264 CRF 15 with AAC up to 320 kbps at Maximum. Source cadence is retained unless a different playback speed is selected. The export is a newly encoded MP4.

Liquid Glass draws its pill and timed word colors in ASS. The MP4 pipeline uses additional rounded, time-faded masks to blend blurred and saturated video into the pill area before drawing the caption. Standalone ASS contains the pill and word animation. The localized background effect is rendered by the MP4 pipeline.

The Liquid Glass pill and backdrop mask share bounds calculated from the selected bundled font's ASCII advance widths, letter spacing, and box padding. Non-ASCII glyphs use the existing width estimate.

Local MP4 exports can optionally use the selected preview speed. ASS is burned against source timestamps before FFmpeg retimes the video frames, and an audio tempo filter applies the same rate. Standalone subtitle downloads keep source timestamps.

The browser and ASS export use the same cue anchors, per-caption styles, grapheme-aware line breaks, font files and timed-word selection. FFmpeg stages the bundled TrueType files in its render directory. ASS font sizes account for libass's Windows ascender and descender metrics so Devanagari glyphs retain their browser size. Noto Sans Devanagari is the explicit fallback for Devanagari words in Latin-first styles.

The timeline zooms the ruler, captions, video filmstrip, and audio waveform together from 1× to 12× and keeps the playhead in view. The local renderer extracts waveform peaks with FFmpeg for uploaded videos on the source timeline. The browser can decode smaller media for the waveform when the local renderer is unavailable.

Caption appearance supports full-phrase display, gradual word reveal, one word at a time, fade in and rise in. Word reveal and single-word display follow saved word intervals when available. They otherwise space words evenly inside the caption cue. Fade and rise use the first 200 ms of a cue, or its full duration for shorter cues. Browser preview uses media time and MP4 uses matching ASS events. SRT and VTT retain the original cue text and timestamps for use as plain subtitles.

Case and underline are display styles and leave the transcript and word timings intact. An emphasis font can be applied to the active word when word highlighting is enabled. Devanagari uses the bundled fallback in both the browser and ASS output.

The opt-in Playwright parity test compares visible text bounds from Chromium screenshots and decoded MP4 frames for English, Hindi and Hinglish. Run it with `TEST_FFMPEG_PATH` set using `npm exec -w frontend -- playwright test tests/caption-parity.spec.ts`. Antialiasing, synthetic italics, shadows and background edges may still differ between the browser and libass. The worker media test checks the English and Hindi highlight colors at separate timestamps and verifies the AAC stream.

Bundled font licenses are in `frontend/public/caption-fonts`. [Noto Sans Devanagari](https://notofonts.github.io/devanagari/) · [DejaVu](https://github.com/dejavu-fonts/dejavu-fonts/releases/tag/version_2_37)

