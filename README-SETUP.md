# Captionroom — New System Setup Guide

## Continue on another machine

After syncing `main`, install Node.js 24 and run `npm ci` from the repository root. Restore the private environment files to the locations below over a secure channel. Install FFmpeg and FFprobe on PATH or update the machine-specific paths in those files. Ensure the configured database and Redis are reachable.

Run `npm run check` and `npm run dev`. Open `http://localhost:3000/preview`, then verify a template, generate a short caption, and download an MP4. For the frontend and local preview renderer alone, use `npm run dev:preview`.

Git carries the source, built-in presets, and bundled fonts. Transfer source videos separately. For local custom presets, use **Templates > Share file** on the old browser and **Import** on the new browser. Local drafts depend on browser storage. Export subtitles from the old browser for a portable caption copy.


Use this guide when setting up **Captionroom** on a fresh machine after cloning from Git.  
If the user places all `.env*` files in a temporary folder (for example `./env-backup/` or the repo root), an AI agent or developer can follow this file to place each `.env` file in its exact target path, install required runtimes/tools, fix machine-specific paths, and verify the app.

---

## 1. Where Each `.env` File Must Be Placed

Never commit `.env*` files to Git (they are ignored in `.gitignore`). Identify each file by its filename or its keys and move/copy it to the exact path below:

| Source File / Signature Keys | Required Destination Path | Used By |
| --- | --- | --- |
| `.env.preview` (`LOCAL_PREVIEW_ORIGINS`, `FFMPEG_PATH`, `GEMINI_API_KEY`) | `<repo-root>/.env.preview` | Local preview renderer (`npm run dev:preview`, port `5001`) |
| `frontend.env.local` / `.env.local` (`API_ORIGIN=http://localhost:5000`) | `<repo-root>/frontend/.env.local` | Next.js frontend dev/proxy |
| `backend.env` (`PORT=5000`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `FRONTEND_URL`) | `<repo-root>/backend/.env` | Express API server (`port 5000`) |
| `worker.env` (`TRANSCRIPTION_CONCURRENCY`, `RENDER_CONCURRENCY`, `TEMP_STORAGE_PATH`) | `<repo-root>/worker/.env` | BullMQ media & transcription worker |
| Root `.env` (`DOMAIN=`, combined deployment/Docker vars) | `<repo-root>/.env` | Docker / full-stack compose (optional for local dev) |

> **Reusing the same credentials on the new system:**
> - **Works out of the box across machines:** `GEMINI_API_KEY`, `DEEPGRAM_API_KEY`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` (as long as no IP restriction is set on the provider dashboard).
> - **MongoDB Atlas (`MONGODB_URI`):** Same URI works, just allow the new machine's public IP in **MongoDB Atlas → Network Access** (or allow `0.0.0.0/0` during dev).
> - **Google OAuth (`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`):** Works on the new machine if `http://localhost:3000` / `http://127.0.0.1:3000` callback URLs match Google Cloud Console. Note: if running full-stack `backend/.env`, verify `GOOGLE_CLIENT_ID`, `RAZORPAY_KEY_ID`, and `RAZORPAY_KEY_SECRET` are synced from `.env.preview` (they are set in `.env.preview`, while `backend/.env` currently still has placeholders for those keys).
> - **Cloudflare R2 / SMTP / Razorpay Plan IDs:** Currently `backend/.env` and `worker/.env` still hold `replace-me` / `REPLACE_ME` placeholders for `R2_*`, `SMTP_URL`, and `RAZORPAY_*_PLAN_ID` — fill those in when enabling cloud media uploads, email recovery, or subscription plans.

---

## 2. Machine-Specific Paths to Update After Copying `.env` Files

1. **`.env.preview` (`FFMPEG_PATH`, `FFPROBE_PATH`, `LOCAL_PREVIEW_ORIGINS`)**:
   - The previous Windows machine pointed to `E:/kalakar/storage/tools/ffmpeg/...` (`storage/` is gitignored).
   - Either copy `storage/tools/ffmpeg` to the new system **or** install FFmpeg (with `libass` enabled) on `PATH` and update `.env.preview`:
     ```env
     FFMPEG_PATH=ffmpeg
     FFPROBE_PATH=ffprobe
     LOCAL_PREVIEW_ORIGINS=http://127.0.0.1:3000,http://localhost:3000,http://127.0.0.1:3001,http://localhost:3001
     ```
2. **`worker/.env` (`TEMP_STORAGE_PATH`)**:
   - Replace any old user-specific path (e.g. `C:/Users/manis/AppData/Local/Temp/captionroom-worker`) with a valid temp folder on the new machine, or remove the line so Node's `os.tmpdir()` is used automatically.

---

## 3. Dependencies & Tools to Install

### Required for All Modes (Preview + Full Stack)
1. **Node.js `>= 22`** and npm:
   ```powershell
   npm install
   ```
2. **FFmpeg (with `libass` / `ass` filter) and FFprobe**:
   - Verify both run and support `libass`:
     ```powershell
     ffmpeg -version
     ffmpeg -filters | Select-String " ass "
     ffprobe -version
     ```
   - Bundled caption fonts are already in the repository under `frontend/public/caption-fonts/`.

### Optional — Required for "Fix sync with audio" (Local WhisperX Alignment)
The `/preview` **Fix sync with audio** button uses `worker/align-local.py` with Python `3.12` and `whisperx==3.8.6` (`.venv-whisperx/` and `storage/alignment-models/` are gitignored):

- **Windows (PowerShell):**
  ```powershell
  uv venv .venv-whisperx --python 3.12
  uv pip install --python .venv-whisperx/Scripts/python.exe whisperx==3.8.6
  ```
- **Linux / macOS:**
  ```bash
  uv venv .venv-whisperx --python 3.12
  uv pip install --python .venv-whisperx/bin/python whisperx==3.8.6
  ```
*(First alignment run downloads the speech/alignment models automatically, or copy `storage/alignment-models/` from the old machine if you want offline/instant startup.)*

### Required Only for Full-Stack Mode (`npm run dev`: Auth, Projects, Worker)
1. **Redis** running locally on `127.0.0.1:6379` (matching `REDIS_URL=redis://localhost:6379` in `backend/.env` and `worker/.env`), or update `REDIS_URL` to your Redis instance.
2. **MongoDB Atlas IP Allowlist**: Ensure the new machine's public IP is allowed in MongoDB Atlas Network Access (or use a local MongoDB URI).
3. **Cloudflare R2** bucket credentials + CORS configured for your frontend origin (replace any `replace-me` values in `backend/.env` and `worker/.env`).

---

## 4. Start & Verify

### Option A: Local Preview Studio (Frontend + Local FFmpeg/Gemini Renderer)
```powershell
npm run dev:preview
```
- Frontend & landing page: `http://127.0.0.1:3000` (Editor: `http://127.0.0.1:3000/preview`)
- Local renderer health check: `http://127.0.0.1:5001/api/local-preview/health` → `200 {"available":true,...}`
- If another process on the machine uses port `3000`, pass `-- --port 3001` (and ensure port `3001` is in `LOCAL_PREVIEW_ORIGINS` inside `.env.preview`).

### Option B: Full Stack (Frontend + Express API on `5000` + BullMQ Worker)
```powershell
npm run dev
```

### Verification Commands
```powershell
npm run check
npm run lint
npm test
npm run build
```
To run real FFmpeg/FFprobe render tests inside Vitest, set `TEST_FFMPEG_PATH` and `TEST_FFPROBE_PATH` to your `ffmpeg`/`ffprobe` executables before running `npm test`.
