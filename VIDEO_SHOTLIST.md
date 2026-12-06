# Captionroom landing video shot list

Landing demo slots should use original footage, not third-party brand media. Until each clip is produced, the UI should show a designed placeholder from frontend/public/videos/manifest.json; it must not request a missing file.

All clips: portrait 9:16, 6–10 seconds, 720p, 24 fps, silent, WebM VP9 no more than 2.5 MB and MP4 H.264 no more than 3 MB. Keep subtitle-safe negative space in the lower third. Use a real camera, natural window light, handheld framing, shallow depth of field, natural skin texture and imperfections. Do not include text, logos, watermarks, or baked-in subtitles.

## Slots

1. munnar-caption-demo — 9:16, 8 seconds. A travel creator speaks to camera on a misty Munnar hillside; warm late-afternoon light and a calm, steady handheld push. Existing sample media is credited in docs/UI-DESIGN.md.
2. editorial-caption-demo — 9:16, 6–8 seconds. An Indian cookbook creator explains a recipe in a bright home kitchen; medium close-up, hands briefly enter frame, soft window light.
3. kinetic-caption-demo — 9:16, 6–8 seconds. A young Indian streetwear creator talks directly to camera in a sunlit studio; expressive but natural gestures, gentle handheld framing.
4. podcast-caption-demo — 9:16, 8–10 seconds. Two Indian podcast hosts in a small recording room, one speaking while the other reacts; warm practical lights and a slow camera drift.
5. shorts-caption-demo — 9:16, 6–8 seconds. A fitness instructor demonstrates one controlled movement and gives a short cue to camera; natural gym daylight and realistic motion.

## Encoding

    ffmpeg -i source.mov -an -vf "scale=720:-2,fps=24,format=yuv420p" -c:v libvpx-vp9 -crf 38 -b:v 0 -deadline good -row-mt 1 output.webm
    ffmpeg -i source.mov -an -vf "scale=720:-2,fps=24,format=yuv420p" -c:v libx264 -crf 30 -preset slow -movflags +faststart output.mp4

Check output size before adding it to the manifest. Keep a local source master outside the web bundle.
