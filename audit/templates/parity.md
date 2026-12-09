# Motion template parity

Frame files in each template directory show browser on the left and a frame extracted from a 30 fps H.264/libass export on the right. The automation asserts the selected browser word and the presence of the declared active color in the exported frame at 0.3, 0.6 and 0.9 seconds. It does not independently identify the export word from pixels or measure animated transitions frame by frame. ASS events use centisecond timecodes.

| Template | Entry | Exit | Active highlight | Other effects and fallback |
| --- | --- | --- | --- | --- |
| Pop Single | Approximated using lead-window scale sampled as ASS transforms | Not possible within this implementation, hard boundary | Shared one-word selection and color, sampled | Scale is an approximation. Strong outline chip uses glyph border in ASS. |
| Karaoke Sweep | Instant | Not implemented, hard boundary | Approximated as whole-word color on both outputs, sampled | Continuous sweep is omitted. |
| Pill Marker | Approximated using motion lead and ASS movement | Instant | Shared active word, sampled | Browser pill is approximated with an ASS colored glyph border. |
| Typewriter | Instant word reveal | Not implemented, hard boundary | Shared saved word boundaries, sampled | Grapheme-by-grapheme reveal is omitted to preserve shaping. Browser plate and ASS opaque box differ in geometry. |
| Spring Bounce | Approximate lead-window scale and drop sampled as ASS transforms | Not implemented, hard boundary | Shared active word color, sampled | Physics spring is omitted. |
| Editorial Softline | Approximated with lead-window opacity | Not implemented, hard boundary | Shared active word color and fixed underline, sampled for color | Underline sweep is omitted. |
| Neon Glow | Approximated with lead-window opacity | Not implemented, hard boundary | Shared active word color, sampled | CSS shadow blur and ASS blur layer approximate the halo. |
| Heavy Outline | Approximated with sampled horizontal displacement | Instant | Shared active yellow color, sampled | Stroke is CSS text stroke and ASS outline. Strong chip uses a glyph border in ASS. |
| Stacked Two-Line | Approximated using lead-window position | Not implemented, hard boundary | Shared active word color, sampled | Browser panel and ASS line boxes use different geometry. |
| Minimal Clean | Approximated using lead-window opacity | Not implemented, hard boundary | Shared active word color, sampled | Reduced motion suppresses the lead in browser playback. |

Only sampled active-color presence is verified by image pixels. Exact shape, layout, entry, exit, and independent exported keyword identification are **NOT VERIFIED**. Browser word-marker scale is represented by color and optional border/underline in ASS. Font files and licensing are documented in [specs.md](specs.md).
