# Deployment

## Hostinger

Hostinger Web Hosting can serve the Next.js frontend. Its managed Node.js environment cannot run the persistent media worker, Redis, or Docker Compose. For the full stack on Hostinger, use a Linux VPS or connect the hosted frontend to separately deployed API and worker services.

Hostinger hPanel provides MySQL. The API and worker currently use MongoDB through Mongoose. Moving application data to hPanel MySQL requires a persistence migration and integration tests for accounts, sessions, projects, quotas, and jobs before deployment. Redis, private object storage, Gemini, and FFmpeg are separate dependencies.

## Single Linux VPS

Point DNS to the VPS, allow inbound 80 and 443, and install Docker Engine with Compose. Copy `.env.example` to `.env`, set `DOMAIN` and `FRONTEND_URL` to the real HTTPS deployment origin, and fill the Atlas, R2, Gemini, JWT and optional SMTP values. Authorize the VPS address in Atlas. Apply the example R2 bucket CORS policy with the actual frontend origin. Use separate credentials for production and development.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs -f backend worker
```

Caddy provisions HTTPS and sends `/api/*` directly to Express. Redis remains on the Docker network. Check `https://your-domain/api/health`, then complete a signup and export with an approved sample.

## Distributed deployment

### Vercel frontend and Render services

Push the workspace source to a Git repository. Leave local environment files, media, and database files out of the repository. Render and Vercel both need access to the same workspace source and the root lockfile.

| Service | Configuration |
| --- | --- |
| Vercel frontend | Next.js preset, Root Directory `frontend`, and external workspace source enabled so it can read `shared`. Use Node 24 and set `API_ORIGIN=https://<api>.onrender.com` before the build. |
| Render Express API | Docker Web Service. Keep the repository root as the service root and Docker build context. Use `backend/Dockerfile` and `/api/health` for health checks. Set values from `backend/.env.example`, with `FRONTEND_URL` as the exact HTTPS Vercel site origin. Render supplies `PORT`. |
| Render media worker | Docker Background Worker using `worker/Dockerfile` with the repository root as build context. Set values from `worker/.env.example`. Use `/tmp/captionroom` for temporary media. The image installs FFmpeg and includes bundled caption fonts. |

Give the API and worker the same Atlas database, private R2 bucket and Redis-compatible queue. Use a Redis `noeviction` policy for BullMQ. Authorize the applicable Render outbound addresses in Atlas and add the Vercel origin to the R2 CORS policy in `infrastructure/r2-cors.example.json`. Add distinct JWT secrets to the API and `GEMINI_API_KEY` to the worker. Configure runtime secrets in Render's dashboard.

Public `/preview` is the sample editor. Sign in to upload, generate subtitles, and export MP4 through the cloud worker. The local preview Gemini budget and Windows renderer are development-only. Render's free Web Service can host the API for testing, with cold starts. A Render Background Worker requires paid compute, or the worker can run on an existing Linux host. Free Render Web Services also block common outbound SMTP ports. [Render free plan](https://render.com/docs/free) · [Render monorepos](https://render.com/docs/monorepo-support) · [Vercel monorepo settings](https://vercel.com/docs/monorepos/monorepo-faq)

Before inviting users, check `/api/health` through both the API service and Vercel, then verify signup, session refresh, R2 upload, queued transcription, and MP4 download on the final Vercel domain. Use a stable preview domain if testing against a separate backend, since Express accepts writes from its configured `FRONTEND_URL` only.

## Backups and recovery

Enable Atlas point-in-time recovery where available. Retain Redis append-only data on a persistent volume, and back up the private R2 bucket according to the company media policy. Keep an encrypted copy of deployment secrets. During a restore, reconcile Redis jobs against MongoDB records before restarting workers. Replay jobs through the UI or an operator procedure after checking whether prior output objects exist. Add R2 lifecycle rules to abort incomplete multipart uploads and expire abandoned objects under `pending-uploads/` after one day. Media lifecycle expiry must account for active and duplicated projects.

The API checks expired upload reservations and stale job records every minute under a Redis lease. Set up the bucket CORS example with the real frontend origin and expose `ETag` for multipart PUTs. Lifecycle rules remain useful for orphaned uploads and maintenance outages. [R2 multipart documentation](https://developers.cloudflare.com/r2/objects/upload-objects/)

## Administration

Sign up through the normal UI, then set the approved account's role to `admin` in the Atlas `users` collection. Restrict database access to authorized operators.

