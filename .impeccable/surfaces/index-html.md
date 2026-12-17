---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Surface Brief: RSSI Check (`index.html`)

- **Scope:** Mobile-first single-screen web application (`index.html`), Operate mode.
- **Audience:** Everyday sugarcane growers, students, and field scouts on mobile phones; also shown to professors in class.
- **Primary Task:** Scan or pick a sugarcane leaf photo, see the RSSI risk level immediately in a same-screen pop-up sheet, and expand practical steps to prevent and stop spread.
- **UX Law Enforced:** Zero hidden off-screen results: photo (`42dvh`) and pop-up result peek (`~48dvh`) share the exact same `100dvh` mobile viewport immediately after scanning, with an explicit expand control for full prevention steps.
- **Steer (user, 2026-12-17):** sugar sack print, but with more roundedness, calmer and greener colours, and a more natural sugarcane look.
- **Constraints (user, 2026-12-17):** keep the screen layout (photo on top, result sheet below); used equally in the field and in class; must stop reading as a generic, too-smooth app template or a demo.

## Direction contract

- **THESIS:** The scan result is printed like the stencil mark on a 50-kg sack of Negros raw sugar: ink on woven white, one stamped verdict. It refuses the soft-card, rounded, floating-sheet phone-app default.
- **OWN-WORLD:** Pale cane-leaf white ground (#f1f4ec), green-black ink rules (1.5px, #22352a), calm cane green (#2f6a45) for actions and labels, young-leaf green (#86a95e) and cane-straw (#d8c983) as quiet accents. Rounded corners (10-16px), no glossy shadows. System sans for all UI; a self-hosted stencil face only on the verdict mark, inked in the stage colour (green clear, ochre early, brick red likely/high). Colour lives in the photo plate and the verdict mark; everything else is ink on leaf white. Rank by weight, capitals and one reversed green block per screen.
- **STORY:** The grower sees the photo with marked spots, reads the stamped stage and how sure it is, sees each sign's count in fixed ruled rows, and does the first step or scans another leaf.
- **FIRST VIEWPORT:** Ink-ruled top bar (name, scan lot number); rounded photo plate with an ink frame; result sheet with the stage-coloured tall-capitals verdict box (stage + label, date and lot right-aligned), the reversed green confidence bar, ruled sign rows with right-aligned tabular counts, first step, cane-green primary button.
- **FORM:** Sugar sack print, position 5 of 7 grounded directions; seed:65da7c61cf0b2d37. Raises: colour quarantine (lexicon), one type size + reversal for rank (timetable), fixed ruled rows (split-flap), right-aligned tabular figures (j-card), scan lot numbers (Saville).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Recorded adaptations (finish review, 2026-12-17)

- The lot number lives in the verdict stamp, not the top bar; it encodes month-day plus scan number and stands in for the date (the top bar stays name + controls).
- The stage label is printed inside the stamp under the verdict; there is no pill or summary line above the heading.
- Phone peek order: stamp, meter, reversed confidence, first step, sign rows, then description and reasons (reasons stay, by the user's original requirement). Desktop shows all of it at once.
- "One reversed block" means the confidence bar inside the result; filled cane-green buttons (Scan leaf, Scan another leaf) are controls, not reversed blocks. The pre-scan screen's primary action is Scan leaf; Scan another leaf lives in the expanded sheet.
- Detection marks on the photo use world inks: mold #e07a5f (brick, light), yellowing #e9d47c (straw), scale #eef2e8 (leaf white), dark tag text; marker shapes still separate the signs.
- User steer: the verdict face is Big Shoulders Display 800 (tall, condensed, no stencil cuts) for legibility, the free stand-in for Tungsten.
- Brand mark: a straw cane stalk (#e9d47c) with two nodes and two leaves (#86a95e, #a9cf8f) on a cane-green tile; favicon and PWA icons use the same mark.
