# API

Routes are available beneath `/api/v1` and `/api`. Mutations require the configured frontend Origin header. Application sessions use HTTP-only cookies. Errors include an `error` string.

| Method and path | Request or purpose |
| --- | --- |
| GET /health | Redis and MongoDB connectivity |
| POST /auth/signup | name, email, password |
| POST /auth/login | email, password |
| GET /auth/options | Whether Google sign-in is configured |
| GET /auth/google, /auth/google/callback | Start Google sign-in and verify the callback |
| POST /auth/refresh, /auth/logout | Existing session cookie |
| POST /auth/forgot, /auth/reset | email, or token and password |
| GET /account | Current account, templates and usage |
| PATCH /account | name |
| PUT /account/templates | Array of name and style |
| POST /account/password | current, password |
| GET or POST /projects | Query search, sort, page, or body name. GET includes slotOccupied. POST returns 409 if another active project exists |
| GET, PATCH or DELETE /projects/:id | Read, rename or remove owned project |
| POST /projects/:id/duplicate | Legacy route returns 409 for an owned project because each account has one active slot |
| GET /account/usage | Storage breakdown, active jobs, provider usage and the account's monthly generation allowance |
| POST /projects/:id/upload | mime and bytes. Returns an upload token and an expiring PUT URL or a multipart plan |
| POST /projects/:id/upload/complete | Upload token and, for multipart, ordered part numbers and ETags. Verify the object and queue metadata |
| POST /projects/:id/upload/abort | Upload token. Cancel a reserved upload and remove staged data |
| PUT /projects/:id/editor | editor and revision |
| POST /projects/:id/transcribe | spoken, script and optional target language |
| POST /projects/:id/local-transcribe | Account preview only. Authenticated binary video upload to the local transcriber, with owner and monthly duration enforcement and a recorded completion. |
| POST /projects/:id/exports | revision, resolution, quality |
| GET /projects/:id/jobs | Job status and progress |
| GET /projects/:id/subtitles/:format | SRT, VTT, ASS or JSON attachment |
| GET /exports | Recent completed exports |
| GET /jobs/:id/download | Authorized redirect to a short-lived signed download |
| POST /jobs/:id/cancel | Request cancellation |
| GET /admin | Admin-only usage, worker count, 25 recent jobs and account activity. Optional search and page for the user list |
| PATCH /admin/users/:id | Updates disabled, jobLimit or storageLimit with an audit reason |
| GET /account/activity | Signed-in account generation and export history, with pagination and status filter |
| GET /admin/users/:id/activity | The same history for a selected account, protected by the admin role |
| GET /admin/users/:id | Account detail, quota, storage, projects, jobs and Razorpay records |
| POST /admin/users/:id/credits | Grants minutes for the current UTC month with a unique request key and reason |
| POST /admin/users/:id/revoke-sessions | Invalidates the account's existing access and refresh sessions |
| GET /admin/jobs | Paginated jobs filtered by account, project, kind, status and time window |
| POST /admin/jobs/:id/retry | Creates one replacement for a failed upload-processing or export job in cloud mode |
| GET /admin/billing | Paginated local Razorpay subscription and payment records, filterable by test and live mode |
| GET /admin/audit | Paginated administrator change history |
| GET /admin/onboarding | Full video catalog and current revision |
| PUT /admin/onboarding | Saves the video catalog with a matching revision |
| GET /onboarding-videos | Public published onboarding videos in configured order |

Editor contracts are in `shared/editor.ts`. Captions have unique string IDs, text, and chronological non-overlapping numerical start and end seconds.

Multipart transfers start at 32 MiB and use 8 MiB chunks except for the final part. The browser sends up to three PUTs concurrently, then reports ETags in order. R2 CORS must expose `ETag`. The API verifies part receipts and sizes before publishing the verified original.

