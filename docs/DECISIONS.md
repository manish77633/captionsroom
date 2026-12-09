# DECISIONS

Use original branding, same-origin cookies, numeric seconds in editor contracts and normalized caption positions for the browser and renderer.

## Local web workspace

- Use an original Captionroom shell informed by the reference navigation and upload workflow. Reference color measurements and original theme values are recorded in `frontend/src/styles/tokens.css`.
- Keep the public landing page at `/`, signed-in projects at `/dashboard`, and the keyless local workspace at `/workbench`. Local media uses the existing browser store and hands off to `/preview`. This supports one active video and rejects multi-file drops explicitly.
- Tutorials use the bundled sample video. Support provides a local FAQ. Existing account, queue and storage services remain the cloud path. The new workspace does not supply simulated billing, plugin licenses, referrals or user accounts.

## Original motion templates (2026-12-07)

- Use the attachments as caption-list evidence only. Word timing, audio synchronization and private video effects cannot be determined from static caption-list captures.
- Keep the original cue and word objects as the stored editing representation. A template ID lives with the style, and preview and ASS derive temporary groups from recorded word intervals. Untimed and translated cues keep their original grouping because no new word timing will be manufactured on template selection.
- Add motion templates alongside existing saved and built-in presets to avoid invalidating existing project IDs. Template selection leaves the stored captions intact. Selecting original grouping removes the motion template ID override.
- Use bundled open-license fonts and the shared layout engine for both output paths. Treat unsupported visual mechanics as explicit renderer approximations and record sampled evidence separately from implementation claims.
