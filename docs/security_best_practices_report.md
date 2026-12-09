# Route and security review

## Summary

The review covers the Next.js frontend, Express API, tab-scoped sessions, owner checks, administrator operations, media handoff and npm dependency advisories. Every administrator API route requires an administrator session. Private project and job routes use the authenticated account as the owner. The Next.js routes for protected pages can return an HTML page shell and present a sign-in or access notice, while their account and admin data comes from the protected API.

Public routes include the landing page, login and account recovery screens, the sample preview, the published onboarding catalog, aggregate template usage and health checks. The Razorpay webhook uses a signature instead of an account session. The development renderer binds to loopback, checks the configured origin for processing requests, and is proxied only by the development frontend.

## Fixed in this review

1. **Medium · Outdated sessions during password changes.** Password changes and password resets now increment the account session version in the same database operation that replaces the password. Old access and refresh sessions then fail even if refresh and password changes overlap. A password change also clears outstanding reset links. See [app.ts](../backend/src/app.ts#L364) and [app.ts](../backend/src/app.ts#L450).
2. **Medium · Missing anti-framing headers on frontend pages.** Added a framing restriction, MIME sniffing protection, referrer policy and disabled the Next.js version-identifying response header. See [next.config.mjs](../frontend/next.config.mjs#L1).
3. **Low · Private cache directives differed between API aliases.** Authenticated API responses and access denials now use private, no-store across the supported prefixes. Disallowed origins and rate limits are handled before ordinary API JSON parsing. See [app.ts](../backend/src/app.ts#L97) and [app.ts](../backend/src/app.ts#L236).

## Verification

- All 40 private routes returned 401 without a session under each of the three API prefixes. Regular sessions returned 403 for all 13 admin routes in the route matrix. Foreign projects and exports returned 404 in the ownership regression tests.
- Edge passed three scenarios covering admin and client operations, tab separation, and password-change revocation. TypeScript, lint and the production build passed. The unit suite reported 71 passed and two skipped. npm audit reported zero advisories for the checked dependency tree.

## Before public deployment

1. Configure and verify production HTTPS, secure cookies, the real proxy path and rate limits, database and Redis reachability, R2 bucket privacy and CORS, and worker isolation on the deployment. Verify backup, restore and monitoring. Existing signed media URLs expire based on the configured TTL.
2. Add administrator MFA or deployment-side identity enforcement before opening privileged access widely. Consider a shared rate-limit store when running multiple API instances, and verify alerting for suspicious auth and billing events.
3. Run live staging tests for Google sign-in, SMTP password recovery, Razorpay test and live webhooks, and two-account cloud upload → transcription → export, including cloud job retry.
4. Pending functionality includes persistent storage and publishing for uploaded onboarding files, website page editing in admin, and native plugin installers and licensing. Local preview jobs remain outside the cloud account history.
