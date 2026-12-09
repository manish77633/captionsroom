# Phase 0.1 template observations

Both attachments show the caption list and timeline controls. The video preview is outside the captured area.

| Evidence | Visible rows and grouping | Visible cue labels | Visible keyword chips and controls |
| --- | --- | --- | --- |
| A — `Screenshot 2026-12-07 181618.png` | Approximately rows 11–18. Several numbered rows contain multiple sub-lines. The line containing “apni jama” is followed by “poonji” as a sub-line. | The right column shows “Callout” and “Escalate”. | Soft green fill on words including “jama”, “personal”, “kagzi”, “ghar” and “taiyar”. Green outline on “poonji”, “loan” and “hunar”. |
| B — `Screenshot 2026-12-07 181627.png` | Approximately rows 12–33, with mostly one short phrase per row. Examples include “par is baar sirf aas”, “pure” and “mat”. | No Callout or Escalate labels are visible in the captured rows. | Soft green fill appears on “pados”, “saaman” and “jama”. Green outline appears on “achar”, “papad”, “jaipur”, “paise” and “poonji”. The lower bar shows the WORD/LINE toggle with WORD selected, “+ Word” and zoom controls. |
| Shared text | The phrase “apni jama poonji mat khatm kar dena” is visible in both, with a different row or sub-line grouping. | The effect of the labels on video playback is **NOT OBSERVED**. | Chip colors and shapes describe the caption list only. |

The shared excerpt establishes that the visible words can appear in different groups. Audio sync and identical saved timestamps are **NOT OBSERVED** in still screenshots. Those properties require separate tests against the local implementation.

| Item | Observation status |
| --- | --- |
| Private editor gallery, every template name, phrase mode, group maximum and line-break rules | **NOT OBSERVED**. The attached files show caption rows, no private-editor logged-in session was exposed to the audit, and no gallery view was attached. |
| Video font, text size or case, weight, highlight colors and mechanics, video position, entry/exit, per-word movement, and first/middle/last template frames | **NOT OBSERVED**. `Test-Path -LiteralPath measure/in/templates/preview` returned `False`. The two attached images contain no video preview. |
| Semantics of Callout and Escalate | **NOT OBSERVED**. The labels are visible in A, without an explanation or video playback. |

Attachment evidence was identified with `Get-FileHash -Algorithm SHA256 -LiteralPath <attachment>`. The image files were inspected as supplied and were kept outside the repo.

- A — `CB65296527A921F88E8F1F23048E306910011F850774F42D3339D5EC6EA8FC82`
- B — `C0293A83DD1AE2BBB1E762A97CAD569E4EC6E5BEBB18BA373072E5FBA366504C`
