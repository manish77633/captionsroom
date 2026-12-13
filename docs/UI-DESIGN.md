# UI DESIGN

Captionroom uses a dark graphite workspace with lime accents and a three-panel editing layout. The caption list and timeline control the same playback clock.

On wide screens, the caption list and timeline share the left rail, the video preview is centered, and the right inspector opens on Templates. The default column proportions are approximately 52%, 24% and 23%, with room for the dividers. Users can drag the dividers or focus them and use arrow keys to resize panels.

The public `/preview` route uses the editor and stores sample edits in browser storage. The caption inspector supports cue and word timing, splitting at word boundaries or by word, character, and duration limits, whole-project or individual-caption styles, and current-word highlighting. An estimated timing label remains visible until timings are edited. Adjusting a shared word boundary updates both adjacent words. A cue move shifts its words. A trim keeps compatible timings and re-estimates them when words are trimmed entirely away.

The timeline includes a ruler and a common playhead across captions and a filmstrip sampled from the source video. For compatible media of at most 20 MiB, the browser decodes the audio and draws a peak waveform from the actual track. Browser codec or cross-origin access limitations may leave waveform data unavailable while caption editing and playback continue. On a focused timeline caption, Alt with the arrow keys moves it by 50 ms. Add Shift to adjust its start or Control to adjust its end. The caption timing fields are an alternative to timeline trimming.

The landing page plays an eight-second silent sample with English, Hindi and Roman Hindi captions. The source image was generated with the built-in image tool using this prompt.

> Photorealistic natural cinematic vertical 9:16 frame from an Indian travel creator short-form video. Young Indian woman in a deep red jacket, animated mid-sentence, overlooking moody blue-green hills in Munnar, light wind, late afternoon soft warm light on face, crisp editorial digital photography. Framed from mid waist up, face in upper third, lower third darker and low-detail to place HTML subtitles later. No captions, no text, no marks.

The source JPEG is `frontend/public/munnar-creator.jpg` and the FFmpeg-animated MP4 is `frontend/public/caption-example.mp4`.

The Templates panel uses `frontend/public/videos/template-portrait.webp` as its cover and a three-second FFmpeg camera-move loop at `frontend/public/videos/template-portrait.mp4`. The built-in image tool generated the portrait using this prompt.

> Single original photorealistic vertical 9:16 editorial portrait for a modern video caption template card. Fictional young adult South Asian woman with short softly waved black hair, dark teal tailored shirt, seated in a contemporary warm studio with soft amber practical lights and charcoal backdrop, holding a small handheld interview microphone near chest. Medium shot with head in upper third and dark uncluttered shirt area lower middle for caption overlays. Natural candid expression, subtle cinematic grain, polished contrast, warm authentic skin tones. No text, no watermarks, no labels, no logos. Distinct original composition.
