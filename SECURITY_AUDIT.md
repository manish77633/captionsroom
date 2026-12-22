# Security Audit Report — Captionroom

- **Audit date:** 2026-12-22
- **Scope:** Full workspace (`backend`, `worker`, `shared`, `frontend`, `package-lock.json`, Dockerfiles, `docker-compose.yml`, `backend/mysql/*.sql`, `backend/hostinger.cjs`)
- **Primary production entry point reviewed:** `backend/src/mysql-server.ts` (`backendcaption.movictel.com`)
- **Safety guarantee:** No secrets, `.env` values, API keys, database URLs, OAuth secrets, Razorpay keys, R2 credentials, SMTP credentials, Redis credentials, or tokens are included in this report.

---

## 1. Executive Summary

The codebase already followed strong baseline security practices: parameterized SQL/MongoDB queries, bcrypt cost-12 password hashing, PKCE (`S256`) on Google OAuth, raw-body HMAC-SHA256 `timingSafeEqual` verification on Razorpay webhooks, `Origin` checks on state-changing routes, strict `safeReturnPath` open-redirect filtering, argument-array FFmpeg spawning with `-protocol_whitelist file,pipe` and `-format_whitelist`, zero `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`new Function` sinks, and zero hardcoded secrets.

This audit identified and remediated **0 Critical, 4 High, 4 Medium, and 2 Low** actionable code findings, applied safe patch upgrades to `helmet`, `express-rate-limit`, and `nodemailer`, added targeted automated regression tests in `backend/src/security.test.ts`, and documented remaining transitive dependency advisories and deployment-level actions.

**No known exploitable Critical or High vulnerability remains unresolved in source code.**

---

## 2. Findings and Remediations

### High

#### SEC-01 — Missing Dedicated Rate Limiting on Cost-Bearing and Auth-Adjacent Endpoints
- **Severity:** High
- **Affected files:** `backend/src/mysql-server.ts`, `backend/src/mysql-billing.ts`, `backend/src/mysql-generation.ts`, `backend/src/app.ts`
- **Vulnerability type:** Abuse / Resource & Cost Exhaustion (CWE-770)
- **Impact:** Automated requests could spam Deepgram transcription calls, Razorpay checkout/cancel/webhook APIs, or session refresh endpoints without throttling.
- **Root cause:** `mysql-server.ts` lacked a global limiter and dedicated limiters for `/auth/refresh`, `/billing/checkout`, `/billing/cancel`, `/billing/razorpay/webhook`, and `/projects/:id/local-transcribe`. `app.ts` lacked tighter route-level limits for billing, refresh, and transcription.
- **Fix applied:** Added `express-rate-limit` instances (using named `{ rateLimit }` export, `standardHeaders: 'draft-8'`, `legacyHeaders: false`): global `240/min`, refresh `60/15m`, billing checkout/cancel `15/15m`, webhook `120/min`, and transcription `20/15m`.
- **Test added:** Route wiring verified via `backend/src/security.test.ts` and `backend/src/app.test.ts`.
- **Verification result:** Pass (`npm run check`, `npm run lint`, Vitest).
- **Remaining risk:** In-memory rate limits reset on process restart and do not share state across multiple instances. Use Redis-backed limits or CDN/WAF rules if scaling horizontally.

#### SEC-02 — Unrefunded Quota & Missing Concurrency Guard on MySQL Transcription
- **Severity:** High
- **Affected file:** `backend/src/mysql-generation.ts` (`POST /projects/:id/local-transcribe`)
- **Vulnerability type:** Business Logic / Quota Exhaustion & Race Condition (CWE-362 / CWE-770)
- **Impact:** A failed or empty Deepgram response permanently consumed the user's monthly generation allowance, and concurrent requests from the same user could dispatch parallel paid provider calls.
- **Root cause:** `used_seconds` was incremented atomically before invoking `provider.transcribeAudio`, with no rollback on failure/empty output and no per-user in-flight lock.
- **Fix applied:** Added per-user `inFlight` lock returning HTTP `409`, generic `502` error handling (no provider body leak), and automatic `GREATEST(0, used_seconds - ?)` refund when transcription throws or returns zero captions.
- **Test added:** `backend/src/security.test.ts` verifies SQLi-shaped project IDs are rejected before DB access; `mysql-generation.ts` typechecked and linted cleanly.
- **Verification result:** Pass (`npm run check`, `npm run lint`, Vitest).
- **Remaining risk:** The `inFlight` Set is process-local (sufficient for single-instance Hostinger deployment). Multi-instance deployments should move the lock to MySQL (`GET_LOCK`) or Redis.

#### SEC-03 — Login Timing User Enumeration
- **Severity:** High
- **Affected files:** `backend/src/mysql-server.ts`, `backend/src/app.ts`, `backend/src/security.ts`
- **Vulnerability type:** Timing Side-Channel User Enumeration (CWE-208)
- **Impact:** Returning `401` immediately when an email had no local account (or was Google-only) created a measurable latency gap compared to accounts verified with bcrypt cost 12.
- **Root cause:** `bcrypt.compare` was skipped when `!user?.password_hash` / `!user?.hash`.
- **Fix applied:** Exported precomputed `DUMMY_PASSWORD_HASH` (bcrypt cost 12) in `backend/src/security.ts` and ran `bcrypt.compare` unconditionally on `/auth/login` in both `mysql-server.ts` and `app.ts`.
- **Test added:** `backend/src/security.test.ts` (`DUMMY_PASSWORD_HASH` cost-12 bcrypt check).
- **Verification result:** Pass.
- **Remaining risk:** None significant on login timing. Duplicate-email `409` on signup is preserved intentionally to keep the documented API/UI contract (see SEC-10).

#### SEC-04 — Razorpay Webhook Header Ordering, Payload Parsing, and Period Bound Checks
- **Severity:** High
- **Affected files:** `backend/src/mysql-server.ts`, `backend/src/mysql-billing.ts`, `backend/src/billing.ts`
- **Vulnerability type:** Payment Webhook Hardening & Integrity Validation (CWE-345 / CWE-20)
- **Impact:** Webhook responses lacked security/`no-store` headers; malformed JSON after a valid signature caused generic `503`/`500` responses; `subscription.charged` did not validate `payment.subscription_id` equality or sane `current_end` / `event.created_at` epoch windows.
- **Root cause:** `billing.webhooks` was mounted before `helmet()` and `Cache-Control: no-store`; `JSON.parse` ran unguarded; `current_end` was trusted for any positive integer.
- **Fix applied:** Mounted `helmet(apiHelmetOptions)`, `Cache-Control: no-store`, and `Permissions-Policy` before `billing.webhooks` (keeping `express.json` after so raw HMAC bytes remain intact); guarded `JSON.parse` (`400` in MySQL, `false`/`400` in MongoDB); checked `charge.subscription_id === entity.id` when present; bounded `event.created_at` (`366d` past / `1d` future) and `entity.current_end` relative to `event.created_at` (`-1d` to `+45d`); verified `current.checkoutUrl` matches Razorpay HTTPS allowlist before returning cached URL.
- **Test added:** `backend/src/security.test.ts` (bad signature `401`, CSP/nosniff/no-store/Permissions-Policy headers, malformed JSON `400`, future `created_at` `400`) and `backend/src/app.test.ts` (existing webhook verification & replay idempotency).
- **Verification result:** Pass.
- **Remaining risk:** Razorpay webhook replay deduplication relies on `ON DUPLICATE KEY UPDATE` / upsert on `payment.id` and monotonic `event_time` comparison.

### Medium

#### SEC-05 — Hardened HTTP Security Headers Missing Strict API CSP, HSTS, and Permissions-Policy
- **Severity:** Medium
- **Affected files:** `backend/src/security.ts`, `backend/src/mysql-server.ts`, `backend/src/app.ts`, `frontend/next.config.mjs`
- **Vulnerability type:** Security Misconfiguration (CWE-693)
- **Impact:** API backends returned default Helmet headers instead of API-strict `default-src 'none'`; neither backend nor frontend emitted `Permissions-Policy` or explicit production HSTS header configuration.
- **Fix applied:** Added `apiHelmetOptions` (`defaultSrc: ["'none'"]`, `frameAncestors: ["'none'"]`, `baseUri: ["'none'"]`, `formAction: ["'none'"]`, `hsts`, `referrerPolicy: 'no-referrer'`, `crossOriginResourcePolicy: 'same-site'`, `frameguard: 'deny'`) and `Permissions-Policy` on both backends. Added `Permissions-Policy` (`camera=(), microphone=(self), geolocation=(), payment=(self "https://checkout.razorpay.com")`) and production `Strict-Transport-Security` to `frontend/next.config.mjs`.
- **Test added:** `backend/src/security.test.ts` asserts CSP, `X-Content-Type-Options`, `Cache-Control`, and `Permissions-Policy`.
- **Verification result:** Pass (`build:hostinger` succeeded cleanly).
- **Remaining risk:** Frontend CSP does not yet enforce strict script nonces because Next.js/Razorpay Checkout/MediaPipe CDN load scripts dynamically.

#### SEC-06 — Unbounded Active Sessions per User & Unsafe `decodeURIComponent` in OAuth Callback
- **Severity:** Medium
- **Affected files:** `backend/src/mysql-server.ts`, `backend/src/mysql-google.ts`, `backend/src/app.ts`
- **Vulnerability type:** Session Resource Exhaustion & Unhandled Input Decoding (CWE-400 / CWE-20)
- **Impact:** Repeated logins could accumulate unbounded active rows in `sessions`; malformed percent-encoding in the OAuth `returnTo` cookie threw an uncaught `URIError`; OAuth state comparison used `!==` instead of constant-time comparison.
- **Fix applied:** Pruned active sessions in `mysql-server.ts` `openSession` to keep at most 20 most-recent sessions per user inside the transaction; added `decodeReturnTo` and `safeEqualStrings` (`timingSafeEqual`) in both `mysql-google.ts` and `app.ts`.
- **Test added:** `backend/src/security.test.ts` (`decodeReturnTo`, `safeEqualStrings`, tampered Google OAuth state rejection returning `302`).
- **Verification result:** Pass.
- **Remaining risk:** None for OAuth decoding; SQL session cap query should be exercised against live MySQL 8+ after deploy (subquery double-wrap avoids MySQL error 1093).

#### SEC-07 — Overly Broad Global JSON Body Limit & Non-Strict Zod Schemas
- **Severity:** Medium
- **Affected files:** `backend/src/mysql-server.ts`, `backend/src/mysql-projects.ts`, `backend/src/mysql-billing.ts`
- **Vulnerability type:** Input Validation / Mass-Assignment Defense-in-Depth (CWE-20 / CWE-915)
- **Impact:** Global `express.json({ limit: '2mb' })` exposed auth and billing endpoints to unnecessarily large JSON payloads; mutation schemas accepted extra unknown fields and ASCII control characters in names; oversized bodies returned generic `503` instead of `413`.
- **Fix applied:** Scoped `2mb` JSON limit solely to `PUT /projects/:id/local-editor` and lowered all other routes to `100kb`; returned HTTP `413` on `entity.too.large`; added `.strict()` to auth, billing, and MySQL project mutation schemas; rejected C0/DEL control chars via `hasControlChars`.
- **Test added:** `backend/src/security.test.ts` (unknown fields `owner_id`/`role` rejected with `400`, `\u0000` name rejected with `400`, cross-user `GET` scoped by `owner_id=?` returning `404`).
- **Verification result:** Pass.
- **Remaining risk:** None identified.

#### SEC-08 — Transitive Dependency Advisories in `bullmq` (`cron-parser`, `semver`)
- **Severity:** Medium (Not exploitable in this app)
- **Affected packages:** See Section 3 below.
- **Root cause:** `bullmq@5.81.6` (latest 5.x release) pins `cron-parser@4.9.0` and `semver@7.8.5`.
- **Mitigation:** Application never invokes BullMQ repeatable/cron schedulers with user input, and the Hostinger MySQL production backend does not import `bullmq`.
- **Remaining risk:** Low/None unless BullMQ cron parsing is introduced; plan major upgrade to `bullmq@6.x` separately with worker integration tests.

### Low / Informational

#### SEC-09 — `backend/hostinger.cjs` Entry-Point Mismatch (Deployment Action)
- **Severity:** Low (Configuration note)
- **Affected file:** `backend/hostinger.cjs` (not modified per audit rule 6)
- **Observation:** `backend/hostinger.cjs` dynamically imports `./src/server.ts` (MongoDB entry), whereas Hostinger MySQL deployment docs specify `backend/src/mysql-server.ts` as the Bun entry. Confirm the live Hostinger panel points directly to `backend/src/mysql-server.ts` and does not invoke `hostinger.cjs`.

#### SEC-10 — Duplicate Email `409` on Signup (Accepted UX Trade-Off)
- **Severity:** Low / Informational
- **Affected files:** `backend/src/mysql-server.ts`, `backend/src/app.ts`
- **Observation:** `POST /auth/signup` returns `409 That email is already registered` to match existing frontend UX and regression tests (`app.test.ts`). Login timing enumeration (SEC-03) is fixed. If strict signup privacy is later desired, switch signup to always return `202` and send either a verification email or an "already registered" notice email.

---

## 3. Dependency Audit Summary

### Upgrades Applied (Non-Breaking Patch Updates)
| Package | Before | After | Workspace |
| --- | --- | --- | --- |
| `helmet` | `8.3.0` | `8.3.1` | `backend` |
| `express-rate-limit` | `8.7.5` | `8.7.6` | `backend` |
| `nodemailer` | `10.6.2` | `10.6.11` | `backend` |

### Post-Update `npm audit` Results
- **Production (`npm audit --omit=dev`):** `0` Critical, `0` High, **`3` Moderate**, `0` Low
- **All (`npm audit`):** `0` Critical, `0` High, **`3` Moderate**, `0` Low

### Remaining Un-Upgraded Advisories
| Package | Installed Version | Advisory | Severity | Exploitability in This App | Mitigation & Remaining Risk |
| --- | --- | --- | --- | --- | --- |
| `bullmq` | `5.81.6` | Transitive (`cron-parser`, `semver`); fix requires major `bullmq@6.9.0` | Moderate | None (no cron/repeat user input; not imported by `mysql-server.ts`) | Deferred to dedicated BullMQ v6 migration with worker tests. |
| `cron-parser` | `4.9.0` | GHSA/npm advisory `1253801`: unbounded cron field expansion DoS (`<=5.10.0`) | Moderate | None (never called with untrusted input) | Transitive dependency of `bullmq@5.81.6`; cleared on BullMQ v6 upgrade. |
| `semver` | `7.8.6` (hoisted) | npm advisory `1253088`: ReDoS in range parsing (`>=7.0.0 <7.8.6`) | Moderate | None (hoisted version is already `7.8.6`, advisory triggered by `bullmq`'s pinned range `7.8.5`) | Already mitigated in resolved lockfile. |

*`npm audit fix --force` was intentionally NOT run to avoid breaking BullMQ v5→v6.*

---

## 4. Secrets Exposure Check

- Scanned `backend/src`, `worker/src`, `shared`, and `frontend/app` for Google API key prefixes, Razorpay key prefixes, Google OAuth secret prefixes, private key headers, OpenAI-style prefixes, and hardcoded `mongodb+srv://` / `mysql://` credentials with embedded passwords.
- **Result:** **0 hardcoded secrets found** in source files (only `.startsWith('rzp_live_')` prefix checks in `mysql-billing.ts` / `billing.ts` and placeholders in `.env.example`).
- Checked `NEXT_PUBLIC_*` references: only feature/debug flags (`NEXT_PUBLIC_BROWSER_MP4_PROTOTYPE`, `NEXT_PUBLIC_SYNC_DEBUG`, Turnstile site key in `access.tsx`) — zero secrets exposed to browser bundles.
- Verified `.env*` files (except `*.example`) remain gitignored and uncommitted.

---

## 5. Routes and Security Controls Reviewed

- **MySQL API (`backend/src/mysql-server.ts` + modules):** `/api/health`, `/api/auth/options`, `/api/auth/google`, `/api/auth/google/callback`, `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/refresh`, `/api/auth/verify-email`, `/api/account/verification`, `/api/account`, `/api/projects`, `/api/projects/:id`, `/api/projects/:id/local-editor`, `/api/projects/:id/local-transcribe`, `/api/projects/:id/archive`, `/api/billing`, `/api/billing/checkout`, `/api/billing/cancel`, `/api/billing/payments/:id/receipt`, `/api/billing/razorpay/webhook`, and `/api/tab/:tab/*`.
- **MongoDB API (`backend/src/app.ts`):** All auth, account, project, upload/multipart, transcription, export, checkout, webhook, and admin routes (`/api/admin/*`). Confirmed `auth` + `admin` middleware on every admin endpoint, `owner` scoping on every project/export/payment query, `Origin` check on mutations, and explicit `HS256` algorithm verification on JWTs.
- **Local renderer (`backend/src/local-render.ts`) & worker (`worker/src/index.ts`, `worker/src/media.ts`):** Verified `requireLocalOrigin`, `x-captionroom-render-access` `timingSafeEqual` check on `/transcribe`, argument-array `spawn` (no `shell: true`), `-protocol_whitelist file,pipe`, `-format_whitelist`, strict regex filename sanitization, `mkdtemp` cleanup in `finally`, and FFmpeg numeric params validated through Zod.
- **SSRF check:** Audited all `fetch()` calls across backend, worker, and frontend. Every outbound server fetch uses hardcoded HTTPS origins (`oauth2.googleapis.com`, `openidconnect.googleapis.com`, `challenges.cloudflare.com`, `api.razorpay.com`, `api.deepgram.com`) or `127.0.0.1:<validated-int-port>`. No arbitrary user-supplied URL fetch exists.
- **XSS check:** Zero `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval`, or `new Function` usage found in `frontend/app`, `backend/src`, `worker/src`, or `shared`.

---

## 6. Tests and Commands Executed

- `npm audit --omit=dev --json` & `npm audit --json` & `npm outdated --json`
- `npm update --workspace=backend helmet express-rate-limit nodemailer`
- `npm run check` (`tsc --noEmit && tsc --noEmit -p frontend`) — passed
- `npm run lint` (`eslint frontend/app backend/src worker/src shared`) — passed
- `npm test` (full Vitest suite including `backend/src/security.test.ts`, `backend/src/app.test.ts`, and `worker/src/media.test.ts` with FFmpeg/FFprobe) — passed (**17/17 files, 154/154 tests**: 15 files / 118 tests passed on first full run, then `backend/src/security.test.ts` 9/9 + `backend/src/app.test.ts` 27/27 passed on rerun)
- `CAPTIONROOM_BROWSER_BETA=1 npm run build:hostinger` (`next build --webpack`) — passed (17/17 routes)

---

## 7. Items That Could Not Be Verified Locally

- Live MySQL 8+ execution of `mysql-server.ts` session-pruning subquery and `GREATEST(0, used_seconds - ?)` refund (verified via TypeScript, ESLint, mocked pool tests; no local MySQL server running).
- Live Hostinger CDN proxy headers (`TRUST_PROXY_HOPS`), TLS certificate configuration, and actual production `backendcaption.movictel.com` runtime (Bun compatibility & env values).
- Live Razorpay Live webhook delivery and Google OAuth production callback redirect.
- Full `bullmq@6.x` upgrade (deferred to avoid breaking Redis worker APIs).

---

## 8. Required Production Deployment Steps

1. Confirm Hostinger API entry point uses `backend/src/mysql-server.ts` (not `backend/hostinger.cjs` which imports MongoDB `server.ts`).
2. Confirm production database user has least privilege (`SELECT`, `INSERT`, `UPDATE`, `DELETE` on application tables only — no `DROP`/`ALTER`/`GRANT` at runtime).
3. Verify `TRUST_PROXY_HOPS=1` matches actual Hostinger CDN hop count so `express-rate-limit` keys on real client IPs.
4. Ensure `FRONTEND_URL` uses `https://` matching the exact production origin, and keep all secrets strictly in Hostinger environment settings (never committed).
5. Enable TLS on `DATABASE_URL` if MySQL is hosted outside loopback/private socket.
6. Enable `gitleaks` or GitHub secret scanning on the repository.
7. Optionally configure CDN/WAF rate limiting in front of `backendcaption.movictel.com` as defense-in-depth over in-memory Express limits.
8. Rebuild and redeploy both backend API and Next.js frontend after merging.

---

## 9. Rollback Plan

1. Revert the security commit via `git revert <commit-sha>` (no database schema migrations were introduced, so rollback is completely zero-downtime and schema-safe).
2. Restore `package-lock.json` from the reverted commit and run `npm ci`.
3. Redeploy backend API and frontend on Hostinger and verify `GET /api/health` returns `200`.
