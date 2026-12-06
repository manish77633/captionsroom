# API

Routes are available beneath `/api/v1` and `/api`. Mutations require the configured frontend Origin header. Application sessions use HTTP-only cookies. Errors include an `error` string.

| Method and path | Request or purpose |
| --- | --- |
| GET /health | Redis and MongoDB connectivity |
| POST /auth/signup | name, email, password |
| POST /auth/login | email, password |
| POST /auth/refresh, /auth/logout | Existing session cookie |
| POST /auth/forgot, /auth/reset | email, or token and password |
| GET /account | Current account, templates and usage |
| PATCH /account | name |
| PUT /account/templates | Array of name and style |
| POST /account/password | current, password |
| GET or POST /projects | Query search, sort, page, or body name. GET includes slotOccupied. POST returns 409 if another active project exists |
| GET, PATCH or DELETE /projects/:id | Read, rename or remove owned project |
| POST /projects/:id/duplicate | Legacy route returns 409 for an owned project because each account has one active slot |
| GET /account/usage | Storage breakdown, reserved uploads, active jobs and Gemini usage |
| POST /projects/:id/upload | mime and bytes. Returns an upload token and an expiring PUT URL or a multipart plan |
| POST /projects/:id/upload/complete | Upload token and, for multipart, ordered part numbers and ETags. Verify the object and queue metadata |
| POST /projects/:id/upload/abort | Upload token. Cancel a reserved upload and remove staged data |
| PUT /projects/:id/editor | editor and revision |
| POST /projects/:id/transcribe | spoken and script |
| POST /projects/:id/exports | revision, resolution, quality |
| GET /projects/:id/jobs | Job status and progress |
| GET /projects/:id/subtitles/:format | SRT, VTT, ASS or JSON attachment |
| GET /exports | Recent completed exports |
| GET /jobs/:id/download | Authorized redirect to a short-lived signed download |
| POST /jobs/:id/cancel | Request cancellation |
| GET /admin | Usage, worker health and user summary |
| PATCH /admin/users/:id | Optional disabled, jobLimit, storageLimit |

Editor contracts are in `shared/editor.ts`. Captions have unique string IDs, text, and chronological non-overlapping numerical start and end seconds.

Multipart transfers start at 32 MiB and use 8 MiB chunks except for the final part. The browser sends up to three PUTs concurrently, then reports ETags in order. R2 CORS must expose `ETag`. The API verifies part receipts and sizes before publishing the verified original.

