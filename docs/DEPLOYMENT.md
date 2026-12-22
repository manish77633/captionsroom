# Deployment

## Hostinger

### MySQL browser projects

The Hostinger API uses the repository root and `backend/src/mysql-server.ts` as its Bun entry. Use Express, Node 22 for dependency installation, npm and no build command. A source upload needs the MySQL entry, its backend and shared imports, the Deepgram implementation under `worker/src`, and the root workspace manifest and lockfile. Apply the SQL files in `backend/mysql` in order on the assigned MySQL database.

The API uses Hostinger's `DATABASE_URL`. Set `TRUST_PROXY_HOPS=1` when the API accepts traffic through the Hostinger CDN, which appends the connecting client's IP to the forwarded header. Review this setting if the ingress path changes. The Next.js frontend uses the API's HTTPS URL in `API_ORIGIN`. Keep `CAPTIONROOM_BROWSER_BETA=1` to also serve the standalone editor at `/preview`.

Signed-in projects store caption drafts and revisions in MySQL. Source media and MP4 rendering stay on the device. Generate needs `DEEPGRAM_API_KEY` on the backend and a verified account. It sends mono Ogg/Opus audio to Deepgram and supports short clips up to one minute. Subtitle translation and forced alignment are unavailable in this deployment.

Google sign-in on MySQL uses `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the backend. In Google Cloud, allow `<FRONTEND_URL>/api/auth/google/callback` on the OAuth client, then set `GOOGLE_AUTH_ENABLED=1` and restart the API. Existing email/password accounts keep their sign-in method.

The MySQL web subscription checkout requires Live `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` and at least one of `RAZORPAY_WEB_CREATOR_PLAN_ID` or `RAZORPAY_WEB_STUDIO_PLAN_ID`. Point the Razorpay subscription webhook at the API's `/api/billing/razorpay/webhook` endpoint. Browser export does not require Razorpay. The subscription charge updates the monthly Generate allowance after the signed webhook is processed.

### Standalone browser beta

Deploy the repository workspace as a Next.js app with root directory `frontend`, Node.js 24, npm, the `build:hostinger` script and the `.next` output directory. Set `CAPTIONROOM_BROWSER_BETA=1` before building and open `/preview` on the temporary HTTPS hostname. The build uses Webpack because the managed host cannot load the native Turbopack bindings.

The beta stores imported clips and edits in the browser and renders supported MP4 exports on the device. It accepts clips up to one minute. It needs no API origin, database, or media credentials. Account features, automatic transcription and forced alignment are outside this beta. The browser feature flag applies to `/preview` only.

For planned browser-first deployment without a dedicated VPS, see the [implementation plan](BROWSER-FIRST-IMPLEMENTATION-PLAN.md).

Hostinger Web Hosting can serve the Next.js frontend. Its managed Node.js environment cannot run the persistent media worker, Redis, or Docker Compose. For the full stack on Hostinger, use a Linux VPS or connect the hosted frontend to separately deployed API and worker services.

Hostinger hPanel provides MySQL. The API and worker currently use MongoDB through Mongoose. Moving application data to hPanel MySQL requires a persistence migration and integration tests for accounts, sessions, projects, quotas, and jobs before deployment. Redis, private object storage, Gemini, and FFmpeg are separate dependencies.

## Single Linux VPS

### Before provisioning

- Use a Linux VPS with Docker Engine and Compose. Hostinger offers an Ubuntu 24.04 Docker image. Start with one FFmpeg render and one transcription job at a time, then measure CPU, memory and disk usage before increasing concurrency. [Hostinger Docker VPS template](https://www.hostinger.com/support/8306612-how-to-use-the-docker-vps-template-at-hostinger/)
- Choose a domain or subdomain and point its DNS A record at the VPS public IPv4 address. Keep SSH available and allow inbound TCP 80 and 443 for Caddy. Leave Redis, the frontend and the API on the Compose network.
- Use a MongoDB Atlas database user scoped to an explicitly named production database. Authorize the VPS IPv4 address in Atlas and configure `MONGODB_URI` in the deployment environment. The local account preview uses a separate database and browser media storage. Plan any intentional transfer of test users, captions or videos before going live. [Atlas connection guide](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/)
- Create a private Cloudflare R2 bucket and issue an Object Read & Write token scoped to the bucket. Set `R2_ENDPOINT`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`. Apply the example CORS policy with the exact HTTPS frontend origin and expose `ETag`. [R2 setup](https://developers.cloudflare.com/r2/get-started/s3/)
- Set `REDIS_URL=redis://redis:6379` for the Compose Redis service. Configure `TRANSCRIPTION_PROVIDER=deepgram` with `DEEPGRAM_API_KEY`, or `TRANSCRIPTION_PROVIDER=gemini` with `GEMINI_API_KEY`. Use Linux container binaries with `FFMPEG_PATH=ffmpeg` and `FFPROBE_PATH=ffprobe`.
- Set `DOMAIN` to the hostname and `FRONTEND_URL` to the corresponding HTTPS origin. Generate two distinct JWT secrets of at least 32 characters. Store the deployment environment on the VPS with restricted permissions. Configure SMTP before testing production email signup. Enable Google OAuth and Razorpay when each feature is ready for its own test.
- Deploy the reviewed application commit. A VPS checkout of the remote branch only receives committed changes available on that branch.

Point DNS to the VPS, allow inbound 80 and 443, and install Docker Engine with Compose. Copy `.env.example` to `.env`, set `DOMAIN` and `FRONTEND_URL` to the real HTTPS deployment origin, and fill the Atlas, R2, transcription provider and JWT values. For email signup, also set `SMTP_URL` and `MAIL_FROM`. Authorize the VPS address in Atlas. Apply the example R2 bucket CORS policy with the actual frontend origin. Use separate credentials for production and development.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs -f backend worker
```

Caddy provisions HTTPS and sends `/api/*` directly to Express. Redis remains on the Docker network. Check `https://your-domain/api/health`, then complete a signup and export with an approved sample.

### Limited beta

Use a separate HTTPS subdomain, Atlas database and private R2 bucket for the beta. Restrict access to the invited testers at the hosting edge if signup must be private. Start with `MAX_VIDEO_DURATION_SECONDS=150`, `TRANSCRIPTION_CONCURRENCY=1` and `RENDER_CONCURRENCY=1`. These limits are a starting point for a short-clip smoke test.

Production email signup requires both `SMTP_URL` and `MAIL_FROM`. Google sign-in is available when its client credentials and callback are configured. A new free account needs configured Live Razorpay checkout to complete a cloud MP4 export. Verify generation and caption editing independently if checkout is pending.

The current **Fix sync** alignment calls the local preview service, which runs `worker/align-local.py` with WhisperX. Production Compose does not ship that service. Automated alignment in the hosted editor needs a production integration and a live Hindi/Hinglish smoke test.

### Optional Google sign-in

In Google Cloud, create a Web application OAuth client and register the exact redirect URI `https://your-domain/api/auth/google/callback`. For local full-stack testing register the callback on the same origin as `FRONTEND_URL`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the private deployment environment and restart the backend. Configure Google OAuth branding and test users as appropriate. The Google button appears when both values are set. Existing accounts with the same email keep their original sign-in method. Automatic linking is disabled.

Set `MONTHLY_GENERATION_MINUTES` to change the Free plan's default five monthly minutes. Creator and Studio include 120 and 300 minutes. UTC months are based on job creation. Accepted cloud jobs reserve rounded-up source duration and consume it once they reach a provider attempt. Provider retries and translations can affect the provider invoice separately. Pre-existing jobs without a duration reservation contribute to completed counts without consuming this allowance. Set `MAX_VIDEO_DURATION_SECONDS=900` on the API and worker to allow the Studio plan's full 15-minute clip limit. Production paid capabilities require an active Live subscription. Development uses the configured billing mode.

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

## Studio sign-in and Razorpay

Google and email sign-in land on /studio. Set the Google OAuth client ID and secret in the backend environment. For local development with FRONTEND_URL=http://localhost:3000, register http://localhost:3000/api/auth/google/callback as the OAuth redirect URI. Keep the frontend URL, actual browser origin and Google redirect on the same hostname. Start the API and worker with their configured MongoDB, Redis, R2 and transcription environments. Approve administrator accounts using the role instructions above.

Start Razorpay in Test mode. Configure RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and a separate RAZORPAY_WEBHOOK_SECRET in the backend environment. Create monthly plans with interval 1, currency INR, and the following total monthly charges. Enter their provider IDs in the matching environment variables.

Use the ignored `backend/.env` file for local development and `npm run preview:accounts`. The account preview reads only Test-mode Razorpay credentials and the mock runner keeps billing disabled. Use the ignored root `.env` file for Docker Compose. Restart the API after updating its configuration.

| Plan | Monthly amount | Backend variable |
| --- | ---: | --- |
| Web Creator | ₹499 | RAZORPAY_WEB_CREATOR_PLAN_ID |
| Web Studio | ₹999 | RAZORPAY_WEB_STUDIO_PLAN_ID |
| Plugin Editor | ₹670 | RAZORPAY_PLUGIN_EDITOR_PLAN_ID |
| Plugin Creator | ₹950 | RAZORPAY_PLUGIN_CREATOR_PLAN_ID |
| Plugin Studio | ₹2,400 | RAZORPAY_PLUGIN_STUDIO_PLAN_ID |

Register the public HTTPS backend URL ending in /api/billing/razorpay/webhook in Razorpay. Subscribe to subscription.authenticated, subscription.activated, subscription.charged, subscription.pending, subscription.halted, subscription.cancelled, subscription.completed, subscription.paused, subscription.resumed and subscription.updated. Use the same webhook secret in the backend and Razorpay. Confirm a captured test charge appears in Billing History, updates the signed-in user's web transcription allowance, and leaves a second account unchanged. Test cancel-at-period-end and webhook redelivery before switching web plans to Live keys. Keep Test and Live deployments on separate databases.

Plugin checkout is limited to Test keys while installers and licensing are coming soon. The web catalog uses a 12-cycle monthly subscription. Active web entitlements raise the calendar-month transcription allowance to 120 or 300 minutes, subject to the configured base allowance. Refunds and disputes require merchant reconciliation. Confirm the amounts and tax treatment with the business before enabling live purchases. Razorpay hosts payment collection and any available receipt, and the studio stores payment references and amounts.

Free MP4 export uses a ₹9 one-time Razorpay Order. Configure automatic capture so the API can confirm the order as paid before accepting a render. Use Test keys locally and Live keys in production. Creator and Studio retain their included MP4 exports. Standard Checkout opens with Captionroom branding. The merchant identity on the hosted fallback page is managed in Razorpay.

[Razorpay subscription setup](https://razorpay.com/docs/api/payments/subscriptions/create-subscription) · [Subscription webhook events](https://razorpay.com/docs/webhooks/subscriptions)
