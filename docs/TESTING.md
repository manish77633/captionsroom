# Testing

Run `npm run check`, `npm run lint`, `npm test`, and `npm run build` at the repository root. Vitest covers subtitle formats, validation, and Express request boundaries using Supertest.

Set `TEST_FFMPEG_PATH` and `TEST_FFPROBE_PATH` to opt into the real media test. The test encodes a portrait clip with generated audio and mixed-script captions, confirms that the cue produces visible pixels during its interval, and checks the exported audio and video streams with FFprobe.

Use `npm exec -w frontend -- playwright install chromium` and `npm exec -w frontend -- playwright test` for browser checks. Optionally set `PLAYWRIGHT_CHROMIUM_PATH` to use an installed Chromium-compatible browser.

For the real browser upload/download test, start `npm run dev:preview`, set `PLAYWRIGHT_EXISTING_URL=http://127.0.0.1:3000` and `TEST_FFPROBE_PATH`, then run Playwright. Set `TEST_FFMPEG_PATH` as well for English, Hindi, and Hinglish visual parity checks. The tested source video is a Wikitongues excerpt. [Source and license](https://commons.wikimedia.org/wiki/File:WIKITONGUES_Kavyanjali_speaking_Hindi.ogg)

## Live acceptance

After configuring the services, run with approved English, Hindi and Hinglish speech samples. Check transcription accuracy and drift against spoken words, private upload resumption behavior, signed downloads, original audio, caption styling and layout on portrait and landscape MP4s. Use two independent accounts to test project isolation and exercise cancellation and concurrent job limits. Review frame captures against the browser preview at matching timestamps.

