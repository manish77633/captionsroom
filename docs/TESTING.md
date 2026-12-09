# Testing

Run `npm run check`, `npm run lint`, `npm test`, and `npm run build` at the repository root. Vitest covers subtitle formats, validation, and Express request boundaries using Supertest.

Set `TEST_FFMPEG_PATH` and `TEST_FFPROBE_PATH` to opt into the real media test. The test encodes a portrait clip with generated audio and mixed-script captions, confirms that the cue produces visible pixels during its interval, and checks the exported audio and video streams with FFprobe.

Use `npm exec -w frontend -- playwright install chromium` and `npm exec -w frontend -- playwright test` for browser checks. Optionally set `PLAYWRIGHT_CHROMIUM_PATH` to use an installed Chromium-compatible browser.

For the real browser upload/download test, start `npm run dev:preview`, set `PLAYWRIGHT_EXISTING_URL=http://127.0.0.1:3000` and `TEST_FFPROBE_PATH`, then run Playwright. Set `TEST_FFMPEG_PATH` as well for English, Hindi, and Hinglish visual parity checks. The tested source video is a Wikitongues excerpt. [Source and license](https://commons.wikimedia.org/wiki/File:WIKITONGUES_Kavyanjali_speaking_Hindi.ogg)

## Live acceptance

After configuring the services, run with approved English, Hindi and Hinglish speech samples. Check transcription accuracy and drift against spoken words, private upload resumption behavior, signed downloads, original audio, caption styling and layout on portrait and landscape MP4s. Use two independent accounts to test project isolation and exercise cancellation and concurrent job limits. Review frame captures against the browser preview at matching timestamps.

## Caption timing diagnostics

Label a fast section using timestamps in seconds on the same source timeline that you capture. Use the CSV header `word,start,end`. The `end` column is optional and enables duration buckets. Keep the video intact if possible. If you extract a sample, re-encode it and label the extracted file's timeline.

```powershell
node --env-file=.env.preview --import tsx scripts/gap1-onsets.ts capture clip.mp4 capture.json Hindi
node --import tsx scripts/gap1-onsets.ts report labels.csv capture.json
```

Capture makes two Deepgram requests and runs direct and fallback alignment separately. Its JSON contains source stream timing, raw Deepgram word timestamps and confidence, saved word intervals, and alignment scores. Keep the capture private when it contains speech from a private clip. The report matches normalized words in time order within 750 ms. It reports signed error, absolute error, drift and unmatched labels. Review unmatched and repeated words manually before interpreting the statistics.

Start the development frontend with `NEXT_PUBLIC_SYNC_DEBUG=1`, then open `/preview?timingDiagnostics=1` and enable word highlight. In the browser console run `window.kalakarTiming.clear()`, play the section, then run `copy(JSON.stringify(window.kalakarTiming.read(), null, 2))`. Repeat at 1×, 1.5× and 2×. Compare `highlight` events' `mediaTime` with `wordStart` and use `video-frame`, `expectedDisplayMs`, and `droppedFrames` for context. Keep startup and seek events separate from steady playback. These observations measure DOM updates and browser frame callbacks. A screen and speaker recording is needed to measure what a viewer actually sees and hears.

```powershell
node --env-file=.env.preview --import tsx scripts/gap1-onsets.ts measure
node --env-file=.env.preview --import tsx scripts/gap2-browser.ts measure/in/clip.mp4 <gap1-run>/editor.json
node --env-file=.env.preview --import tsx scripts/gap3-export.ts
node --env-file=.env.preview --import tsx scripts/measure-regression.ts
```

Measurement commands write private artifacts under `measure/out`. The browser matrix runs V0 and V1 with plain and animated styles. Experimental DOM variants V2 and V3 are tested with plain phrase highlighting. Use `--smoke` for a three-second browser check with one run per cell. Gap 3 creates a controlled synthetic MP4 at each target rate and uses the production FFmpeg render arguments and ASS writer.

Generate matched 30 and 60 fps browser controls with `node --env-file=.env.preview --import tsx scripts/gap2-fixture.ts`. Run each generated source with its `editor.json` using `gap2-browser.ts <source> <editor> --aa --runs=2 --seconds=5`. A/A alternates two arms of the same V0 clock. The browser report saves nearby frame callbacks, the DOM change's media clock, raw rAF intervals, and rejected pairs. Seek, pause, and rate transitions start new pairing epochs. An early pairing more than one source frame before the word is logged separately. A drift slope is reported only when there are at least ten distinct word starts spanning at least ten seconds.

Run `gap1-codec-check.ts <video>` under the same Node environment to compare the decoded local MP3 and WAV waveforms. It measures the local FFmpeg decode path. Run `gap3-duration-check.ts` to compare the audio and video stream durations of a short and a longer 2× synthetic export.

