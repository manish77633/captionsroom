# FEATURES

The first release targets upload, transcription, caption editing, and export. See PROGRESS.md for verification and pending scope.

## Caption editor polish

| Web plan | Max clip length for uploads, generation and MP4 export | Monthly generation | MP4 ceiling |
| --- | --- | --- | --- |
| Free | 1 minute | 5 minutes | 720p at 30 fps |
| Creator | 5 minutes | 120 minutes | 1080p at 60 fps |
| Studio | 15 minutes | 300 minutes | 4K at 60 fps |

Administrator accounts have unrestricted access across Captioner and Clipper (no clip duration, upload size, transcription minute, storage, job, or single-project slot restrictions). Their subscription history still reflects actual purchases. Normal users share one login account (7-day persistent session across tabs and restarts) while keeping separate Captioner and Clipper dashboards, plans, and usage allowances.

Match source respects the plan ceiling. Selecting an explicit higher resolution upscales the original. Selecting 60 fps for a slower source repeats frames. Paid plans provide both 30 and 60 fps options. Clip duration and export choices are checked before generation or rendering, and cloud uploads are checked against actual media metadata.

- [x] Reopen an exported video's original project from Export History to edit captions or generate a new transcript. Edit and playback require access to the source project and saved MP4, respectively.
- [x] Keep storage debits and generation history after export or project deletion. Reopening a project consumes no additional storage. Each successful new MP4 counts by its actual file size.

- [x] Show the local Gemini daily budget, remaining attempts and cooldown next to Generate subtitles. The active Google project quota is available in AI Studio.
- [x] Edit one video at a time in the local editor and switch clips with Replace video. Signed-in accounts have one active project slot.
- [x] Save the active local video and its caption edits across reloads. Import Captionroom JSON backups to resume earlier work.
- [x] Realign existing local captions with WhisperX acoustic word timings and mark uncertain cues for review.
- [x] Keep the caption list scrollable to the bottom without the empty panel below it.
- [x] Move and resize captions directly in the preview. Double-click or choose Edit on video to change the text. Arrow-key controls support moving and resizing.
- [x] Switch the timeline between caption lines and individual words. The video filmstrip, waveform, seek, trim, and split tools remain available.
- [x] Resize timeline lanes and open a full-width timeline. Remove or restore local audio in preview and MP4 exports. Remove an uploaded video to return to the sample.
- [x] Import SRT or Captionroom JSON in the local editor. Shift the entire caption track and its timed words earlier or later with an undoable offset.
- [x] Show adjustable title-safe guides for standard video, Instagram Reels, Story and Feed, TikTok, and YouTube Shorts. The profiles are editing guides and platform overlays can vary by device.
- [x] Offer searchable built-in presets and saved presets. The appearance modes include full phrase, word reveal, one word at a time, fade, rise, drop, and fade with rise. Browser preview and MP4 export use shared timing and layout logic.
- [x] Apply letter case, underline, and a separate font to the highlighted word using bundled fonts.
- [x] Tap a caption word or a word on the video to open its inspector. Edit the word, emphasize, highlight, spotlight, mask, add emoji, word box color, font, underline, or adjust smooth motion (`Bounce`, `Blur rise`, `Slam`, `Float`) and position. Toggle **This word** vs **All emphasized** or click **Apply to all emphasized** to copy styling across every emphasized word in one click. Split at its timestamp, move an edge word to the adjacent caption, find the word in the transcript, or show it on the word track.
- [x] **Auto-emphasis** in both Captioner and Clipper (runs automatically on newly generated captions, with one-click **Auto emphasis** and **Clear emphasis** controls in the Captions rail).
- [x] Compact, icon-driven **Text box** controls (**BG color**, **Opacity**, **Width**, **Height**, **Radius**) available on **any template** (in both `Text -> Effects` and every template's settings panel) with matching live preview and browser MP4 export.
- [x] Four kinetic creator templates (**Clean Box Sweep**, **Clean Rise**, **Editorial Hero**, **Kinetic Glow**) with smooth cubic ease-out and spring overshoot word/line animations.
- [x] Per-line text color, highlight color, and copy/paste style (`Copy`, `Paste`, `To next`, `To all`).
- [x] Bilingual EN/HI/Hinglish suggested and manual emoji overlays with 1-click add and 1-click remove (per-word, per-line, and global), rendered via Pillow PNG overlays in MP4 export.
- [x] Custom `.ttf`/`.otf` font upload stored in IndexedDB with `FontFace` preview and matching `caption-fonts/` + `assScale` FFmpeg export.
- [x] Behind-subject person masking (`Behind Subject` template, local DeepLabV3 segmentation, live `<SubjectMaskCanvas>`, and FFmpeg `alphamerge` two-layer compositing) plus local image/video B-Roll overlays (`pip` / `cutaway`) with keyword topic ideas.
- [x] **Head Accent** keeps the full subtitle in front. Generate a subject mask to sample the silhouette at candidate word timings and place occasional large accents behind the subject. In **Text**, select a subtitle line and enter a command such as `"Maya" top left 12%`. Use the microphone where browser speech recognition is available, then confirm the transcript with **Apply command**.
- [x] Use **Mask caption** in any caption row to mask a word or a whole line. The mask editor controls wording, template appearance, position, size, color, box and shadow. Click the masked text in preview to pause and open its caption row. The main subtitle and source media keep playing through their existing paths.
- [x] Use the persistent caption row icons for line style, masking, curve, timing and line template. Caption settings open in the inspector. Word motion offers fade, pop, zoom, scale, slides, pulse, tilt and position. Choose a full phrase, single word, two-row stack or four-row stack under **Playback layout**. A spotlight word gets its own group in stack layouts.
- [ ] Stock B-Roll API auto-fetching (requires a Pexels/Pixabay API key), community preset publishing, and GPU-accelerated (CUDA) PyTorch subject masking in `.venv-whisperx`.

## Create a reusable caption template

1. Apply a starting preset under **Templates**, or open **Template builder**. Under **Text**, set **Apply styles to** to **Whole project**.
2. Set the font, size, position, spacing, colors, and effects. Use **Transitions** to set In, Hold, and Out effects, or switch to **Words** for word reveal, pop, spotlight, and other word effects. Preview the result.
3. Choose **Templates → Save preset**, give it a name, and reuse it under **My presets**. Use the same name to update it. Local presets stay in the current browser. Signed-in presets belong to the account. Use **Share file** or **Import** to exchange preset JSON.
4. Check long text and mixed Hindi and English, then export a short MP4 to review spacing and motion. Caption JSON backs up the project's captions and applied styles.
5. To make a preset available to all users, add a named entry to the shared `templates` object in `shared/editor.ts`. Extend the default style, use bundled fonts, and reuse an existing appearance. New effects need browser and ASS playback support.

Built-in template keys are durable identifiers for saved projects and usage history.

The reference screenshots show a captions list, a word or line timeline, platform safe guides, style controls, template search, and personal presets. Public references also document per-caption styling, reusable styles and word emphasis. [Kalakar editor overview](https://www.kalakar.io/blogs/kalakar-overview) · [Premiere caption styles](https://helpx.adobe.com/premiere/desktop/add-text-images/insert-captions/create-styles-for-captions.html) · [CapCut caption types](https://www.capcut.com/resource/types-of-captions)

## Local media tracks

The desktop editor places captions and the timeline in the left rail, the reel in the center, and the inspector and Export button on the right. Drag the dividers to resize. **Fullscreen preview** includes rendered captions. **Full-width timeline** moves tracks below the captions and compact preview inside the editor. Drag the timeline ruler, filmstrip, or waveform to seek, or scroll over the ruler with a trackpad. **Word** and **Line** select what the caption track displays.

The workspace stays within the viewport. Scroll longer caption and inspector lists inside their panels. On phones, use the **Captions**, **Timeline**, and **Inspector** buttons below the preview.

Use **Collapse caption controls** beside an expanded caption to close its timing fields and keep the caption. The editor history combines caption and video edits with audio removal, replacement, restoration and cleanup. Local audio history lasts for the open editor session.

**Safe View** toggles a translucent platform guide. Its arrow opens preset and opacity controls. The speaker opens playback volume and mute controls. These controls affect the preview; the clip's audio settings for export are under **Edit**.

Use **Generate** in the Captions header to show language, script and transcription controls. The list returns to its first captions after generation succeeds.

Choose **Hindi** with **Hindi (देवनागरी)** or **Hindi (English letters)**. For Hinglish choose **mixed Hindi-English**. The **More languages** group includes the languages and regional variants documented for Deepgram Nova-3 batch transcription.

**Subtitle language** defaults to **Same as spoken**. Select another language to translate while retaining cue start and end times. The Hindi writing options and sample appear when relevant.

On localhost, **Sync** in the same header aligns captions to the current audio for both the demo and uploaded clips. Captions without confident matches remain flagged for review.

Drag the dividers to change panel width and caption-list height. Pinch over the timeline to adjust horizontal zoom, or pinch over **Track height** to resize the lanes. Pinch over a divider to resize its panel. Ctrl + wheel also works over these controls.

Use **Edit** to change the source clip's linked or independent zoom, position, rotation, flip, crop, edge softness, rounded corners, opacity, mute and volume. Captions remain anchored to the output canvas. Clip settings save with the editor and apply to MP4 exports.

The expanded desktop timeline keeps the resize dividers. An enabled text effect keeps its controls visible at zero. Applying a preset keeps the current caption's size, position and alignment while applying the preset's appearance.

On localhost, use **Add audio** to replace the video's soundtrack with an uploaded audio file. The input starts at the video start and is padded or trimmed to its duration. Hover or focus a track label to remove it. **Restore audio** re-enables the active soundtrack. **Use source audio** discards the replacement. Video removal clears the workspace with saved captions retained for reopening the same input. Imported soundtracks and audio cleanup are session-scoped. **AI Audio** runs local FFmpeg noise reduction and compression with an A/B toggle, and MP4 export uses the same filter when enabled.

## Multi-lane B-roll and Audio editing (Clipper editor)

- [x] **B-roll** and **Audio gallery** tabs in the Clipper editor left rail (searchable Stock and Your uploads/Your media, cached video thumbnails, favourites, preview, and one-click timeline insertion). The main Captioner editor remains focused on captions.
- [x] Multi-lane timeline (`Video 1..N` above captions and `Audio 1..N` below audio) with body-drag move, edge trim, 6 px playhead/caption snapping, split at playhead, duplicate, lane up/down, delete, and an **In/Out points** source trim modal.
- [x] Direct preview transform bounding box with corner resize and edge crop handles, **Full frame** mode (`cover` / `contain`) to hide the original background video, **Picture in picture**, rotation, horizontal/vertical flips, rounded corners, opacity, linear fade-in/out, and optional unmuting of B-roll video audio with matching browser MP4 export.
- [ ] Cloud/server FFmpeg export and cross-device media sync for IndexedDB B-roll/audio assets.
