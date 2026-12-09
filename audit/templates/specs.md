# Original caption template specifications

These are design inputs. The rendering and frame audit records which inputs each renderer implements, how fallbacks behave, and which outputs were compared. No preview appearance is inferred from the supplied third-party caption-list screenshots.

| Template | Display grouping | Active treatment | Decorative entry | Decorative exit |
| --- | --- | --- | --- | --- |
| [Pop Single](../../shared/templates/pop-single.ts) | One word at a time | Scale + lime color | 115 ms pop, 90 ms lead | 65 ms fade |
| [Karaoke Sweep](../../shared/templates/karaoke-sweep.ts) | Natural phrases, at most 6 words | Gold sweep, with whole-word color fallback | Instant | 100 ms fade |
| [Pill Marker](../../shared/templates/pill-marker.ts) | Short lines, at most 4 words | Blue active pill | 135 ms slide, 100 ms lead | Instant |
| [Typewriter](../../shared/templates/typewriter.ts) | Short lines, at most 5 words | Timed whole-word reveal with a mono Latin face | Instant | 135 ms fade |
| [Spring Bounce](../../shared/templates/spring-bounce.ts) | Balanced phrases, at most 3 words | Scale + pink color | 165 ms spring, 115 ms lead | 90 ms slide |
| [Editorial Softline](../../shared/templates/editorial-softline.ts) | Balanced phrases, at most 7 words | Active lavender underline, with fixed active underline fallback | 165 ms fade, 135 ms lead | 160 ms fade |
| [Neon Glow](../../shared/templates/neon-glow.ts) | Natural phrases, at most 5 words | Bright aqua glow + dim inactive words | 120 ms fade, 95 ms lead | 140 ms fade |
| [Heavy Outline](../../shared/templates/heavy-outline.ts) | Short lines, at most 3 words | Thick stroke and yellow active color | 120 ms shake, 95 ms lead | Instant |
| [Stacked Two-Line](../../shared/templates/stacked-two-line.ts) | At most 8 words, balanced into lines | Warm active color on a plate | 135 ms slide, 105 ms lead | 120 ms slide |
| [Minimal Clean](../../shared/templates/minimal-clean.ts) | Natural phrases, at most 8 words | Subdued base and light active color, low placement | 165 ms fade, 120 ms lead | 140 ms fade |

The source files record exact colors, safe anchors, width-relative type sizes, weight and case, easing, box geometry, and separate treatments for soft and strong emphasis and both cue tags. They partition long cues and request grapheme-aware handling for long words and Hindi conjuncts. The existing legacy **Editorial** preset retains its name and ID. The separate **Editorial Softline** name avoids ambiguity.

## Font assets and licences

| Use | Existing bundled files | Licence bundled beside the files |
| --- | --- | --- |
| Pop Single, Heavy Outline | BarlowCondensed-ExtraBold.ttf | BarlowCondensed-OFL.txt |
| Spring Bounce, Stacked Two-Line | Barlow-ExtraBold.ttf, Barlow-Bold.ttf | Barlow-OFL.txt |
| Editorial Softline | InstrumentSerif-Regular.ttf | InstrumentSerif-OFL.txt |
| Karaoke Sweep, Pill Marker | Poppins-SemiBold.ttf, Poppins-Bold.ttf | Poppins-OFL.txt |
| Typewriter | DejaVuSansMono.ttf | DejaVu-LICENSE.txt |
| Neon Glow, Minimal Clean and Latin fallback | DejaVuSans-Bold.ttf, DejaVuSans.ttf | DejaVu-LICENSE.txt |
| Devanagari fallback | NotoSansDevanagari-Regular.ttf, NotoSansDevanagari-Bold.ttf | Noto-OFL.txt |

The two Poppins face files used here matched the respective bytes fetched from the Google Fonts repository. The matching [Poppins licence](https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/OFL.txt) was bundled in the same font directory. The worker stages bundled TTF files through [caption-fonts.ts](../../worker/src/caption-fonts.ts). Per-frame font selection is covered only where cited by the rendering audit.
