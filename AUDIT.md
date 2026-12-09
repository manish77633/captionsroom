# Landing audit

## Local workspace

- `npm run check`: exit 0.
- `npm run lint`: exit 0.
- `npm test`: 65 passed, 2 skipped.
- `npm run e2e -- workbench.spec.ts` with Edge and localhost: 2 passed on rerun.
- `npm run build` with isolated Next output: exit 0.
- Full workflow matrix, axe, console/network crawl, and pixel diff: NOT VERIFIED.

## Round 1

Added the six-step product demo with a pinned desktop walkthrough, live finance video, source captions and waveform, playback scrubbing and timeline zoom. TypeScript, lint and the production build passed. Browser audit found a step button overlapped by the studio panel. The media audit found the seven carousel excerpts had a 540 px short edge.

## Round 2

Constrained navigation columns and enabled wrapping for step descriptions. Re-encoded the excerpts at 720 × 1280. Media HEAD checks passed for all seven videos and posters. Playwright reached all six steps at 1440 × 900, 1024 × 768 and 390 × 844, and at 390 × 844 with reduced motion. Those runs found no uncaught page errors or horizontal page overflow. Screenshots are in output/playwright.

## Remaining acceptance

The seven files are excerpts from one approved finance recording. Other homepage sections reuse that recording. Distinct recordings across all slots, per-section subjective scores, Lighthouse, axe contrast, browser console warning checks, trigger leak checks and the scroll-through recording remain outstanding. The demo uses existing timed data and sends users to the editor to perform real exports. The scripted cursor and per-word timeline trimming are beyond the current demo controls.
