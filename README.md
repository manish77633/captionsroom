# Captionroom

Captionroom is an in-house subtitle workspace for editors producing Hindi, English, and Hinglish videos. It combines cloud speech transcription with on-device video editing and MP4 export.

## Features

- Email and password accounts, session rotation, and optional SMTP password recovery.
- Private project slot per account, search, sort, rename, and export history.
- Signed single-part and multipart video uploads, FFprobe metadata, thumbnail and playback proxy generation.
- Gemini transcription with language and script preferences and estimated segment and word timing.
- Caption and word timing edits, advanced splits, per-caption styling, undo, redo, and autosave.
- Explore caption presets, save personal templates, and position captions on the video.
- Queue MP4 exports with resolution and quality settings, or download SRT, WebVTT, and ASS.
- Account storage and Gemini usage, admin job summaries, expired upload cleanup, and stalled job recovery.

## Architecture

Browser → Next.js → Express → MongoDB Atlas and Cloudflare R2. Express also queues work through Redis and BullMQ. The Node.js worker reads private media, sends extracted audio to Gemini, and renders MP4 with FFmpeg and libass.

| Directory | Responsibility |
| --- | --- |
| frontend | App Router pages, Tailwind and CSS, React Query, Zustand, Radix controls |
| backend | Express API, auth, account, project ownership, signed URLs and job submission |
| worker | FFprobe, FFmpeg, Gemini provider, rendering and media cleanup |
| shared | Mongoose models, configuration, Zod editor contracts and subtitle serialization |
| infrastructure | Reverse proxy and example R2 bucket CORS |

## Run the frontend preview

Install Node.js 24 and npm. From the repository root:

```powershell
npm install
npm run dev -w frontend
```

Open [Captionroom locally](http://localhost:3000) or [try the editor with a sample clip](http://localhost:3000/preview). The sample editor saves edits in the browser and exports subtitle files. Authenticated project actions require the configured backend.

Open [the sample editor](http://localhost:3000/preview) without an account. Sign in and open Studio to choose a local video. Studio keeps the video in this browser, sends extracted speech for transcription, and renders MP4 on this device. Open a draft created with the previous cloud editor and choose the original video from your device to continue editing. Run `npm run e2e` for the browser suite after installing its browser dependencies.

To render a local Studio project, run the frontend, account preview API, and local renderer. The renderer accepts browser-playable video within the account's clip limit and the 500 MiB request limit. It binds to loopback. Set `FFMPEG_PATH` and `FFPROBE_PATH` in the ignored `.env.preview` file if the executables are outside PATH.

The editor opens the 44-second portrait Mr Finance reel with bundled Gemini captions.

Use **Replace video** at the top of the local preview pane to switch clips. The active video and its edits are saved in this browser and restored on reload. Select the same file again, including a renamed copy with identical contents, to restore its edits. Use **Remove video** and then **Load demo** to return to the demo. Signed-in accounts can create one active project. Delete it to free the slot and queue cloud media cleanup. Existing projects are retained until deleted by their owner.

### Generate subtitles in the local editor

Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey). Add `GEMINI_API_KEY=your-key` to the ignored root `.env.preview` file, then restart the local renderer with `npm run preview:render`. If the frontend uses a custom port, set `LOCAL_PREVIEW_ORIGINS` in the same file to its exact origin. Keep the key on the server.

Upload a video, choose the spoken language and output script, and select **Generate subtitles**. The local service sends extracted audio to Gemini. Gemini estimates when phrases and words are spoken. Review timing in the word editor and apply a preset such as **Speech highlight**, **Ice blue**, or **Rose editorial**. Preview and captioned MP4 share the word intervals. The local flow needs a Gemini key and FFmpeg. Account-based projects additionally need the services below.

To opt into Deepgram Nova-3 Multilingual, set `TRANSCRIPTION_PROVIDER=deepgram` and `DEEPGRAM_API_KEY=your-key` in the ignored root `.env.preview` and restart the local renderer. For account projects, set the same variables in the worker's private environment and restart that worker. [Provider setup and next test](docs/AI-INTEGRATION.md#deepgram-trial-and-handoff)

## Configure the full stack

Install FFmpeg with libass and ensure both `ffmpeg` and `ffprobe` are on PATH, or set the corresponding absolute paths in the worker environment. Install the fonts listed in the worker Dockerfile for comparable local exports.

```powershell
Copy-Item frontend/.env.example frontend/.env.local
Copy-Item backend/.env.example backend/.env
Copy-Item worker/.env.example worker/.env
npm run dev
```

Fill in MongoDB Atlas, Redis, and R2 values in both service files. Set separate, randomly generated JWT secrets of at least 32 characters in the API file. Add the selected transcription provider's key to the worker file. Set SMTP values in the API file to enable email recovery. Allow your frontend origin in the R2 bucket CORS configuration. Keep the R2 bucket private.

To generate Clipper subtitles with the local Express API, set `LOCAL_CLIPPER_TRANSCRIPTION=1` in `backend/.env`, restart the API, and run `npm run preview:render` with a transcription provider configured in `.env.preview`. Clipper sends browser-extracted audio through the signed-in API and charges the account's Clipper allowance.

In the Clipper editor, open **Audio gallery** or **B-roll** in the left rail. **Stock** contains a bundled starter catalog with credits and source licences. **Your media** contains uploads and stock assets you have added. The stock audio entries are ambience recordings.

## Verification commands

```powershell
npm run check
npm run lint
npm test
npm run build
npm exec -w frontend -- playwright install chromium
npm exec -w frontend -- playwright test
```

See [progress](docs/PROGRESS.md) for verified results and outstanding acceptance. Deploy with the [Linux VPS or Vercel instructions](docs/DEPLOYMENT.md). The reference workflow and REA setup are covered in [research](docs/RESEARCH.md).

## Documentation

- [Browser-first implementation plan](docs/BROWSER-FIRST-IMPLEMENTATION-PLAN.md)

- [NEW SYSTEM SETUP](README-SETUP.md)
- [RESEARCH](docs/RESEARCH.md)
- [ARCHITECTURE](docs/ARCHITECTURE.md)
- [FEATURES](docs/FEATURES.md)
- [UI-DESIGN](docs/UI-DESIGN.md)
- [DATABASE](docs/DATABASE.md)
- [API](docs/API.md)
- [WORKFLOW](docs/WORKFLOW.md)
- [AI-INTEGRATION](docs/AI-INTEGRATION.md)
- [VIDEO-PROCESSING](docs/VIDEO-PROCESSING.md)
- [DEPLOYMENT](docs/DEPLOYMENT.md)
- [SECURITY](docs/SECURITY.md)
- [TESTING](docs/TESTING.md)
- [PROGRESS](docs/PROGRESS.md)
- [CHANGELOG](docs/CHANGELOG.md)
- [DECISIONS](docs/DECISIONS.md)

## Landing browser audit

With the frontend running, run `npx tsx scripts/check-media.ts` and `npx tsx scripts/audit.ts` from the workspace root. Set `PLAYWRIGHT_EXISTING_URL` if the site uses a port other than 3001. The browser audit uses Microsoft Edge and writes screenshots to `output/playwright`.
