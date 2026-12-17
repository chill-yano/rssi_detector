---
name: RSSI Check
description: A sugarcane leaf scanner whose result is printed like the stencil mark on a raw-sugar sack, ink on leaf white with one stamped verdict.
colors:
  cane-green: "#2f6a45"
  cane-green-deep: "#24553a"
  leaf-ground: "#eef2e8"
  leaf-white: "#fbfcf7"
  leaf-wash: "#e5ebdd"
  hairline: "#cad5c3"
  hairline-strong: "#93a68c"
  ink-rule: "#22352a"
  ink: "#1d2a21"
  ink-muted: "#4b5c4f"
  young-leaf: "#86a95e"
  plate-black: "#0e1811"
  plate-ink: "#edf4ef"
  plate-muted: "#a3bcb0"
  verdict-early: "#6b5112"
  verdict-likely: "#8a3a22"
  verdict-high: "#8e2a22"
  verdict-no-leaf: "#1e3529"
  mark-mold: "#e07a5f"
  mark-yellowing: "#e9d47c"
  mark-scale: "#eef2e8"
  mark-tag-ink: "#08100b"
typography:
  verdict:
    fontFamily: "Big Shoulders Display, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.9rem"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "0.01em"
  brand:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 800
    letterSpacing: "0.04em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    letterSpacing: "-0.015em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  button:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
  confidence:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    letterSpacing: "0.03em"
    fontFeature: "tnum"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
  stamp-meta:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    letterSpacing: "0.04em"
    fontFeature: "tnum"
  mark-tag:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 600
rounded:
  sm: "10px"
  md: "12px"
  lg: "16px"
  sheet: "18px"
  pill: "999px"
spacing:
  pad-x: "clamp(10px, 2.4vw, 28px)"
  topbar-h: "52px"
  sheet-max-w: "540px"
  inspector-w: "clamp(350px, 30vw, 416px)"
  shell-max-w: "1600px"
components:
  button-primary:
    backgroundColor: "{colors.cane-green}"
    textColor: "#ffffff"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "50px"
  button-secondary:
    backgroundColor: "{colors.leaf-white}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "50px"
  button-sm:
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "7px 12px"
    height: "38px"
  button-ghost-danger:
    backgroundColor: "transparent"
    textColor: "{colors.verdict-high}"
    rounded: "{rounded.md}"
  chip:
    backgroundColor: "{colors.leaf-wash}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "5px 12px"
    height: "34px"
  chip-active:
    backgroundColor: "{colors.cane-green}"
    textColor: "#ffffff"
  result-sheet:
    backgroundColor: "{colors.leaf-white}"
    rounded: "{rounded.sheet}"
    width: "{spacing.sheet-max-w}"
  verdict-stamp:
    textColor: "{colors.cane-green-deep}"
    typography: "{typography.verdict}"
    rounded: "{rounded.sm}"
    padding: "7px 10px 6px"
  confidence-bar:
    backgroundColor: "{colors.cane-green}"
    textColor: "#ffffff"
    typography: "{typography.confidence}"
    rounded: "8px"
    padding: "6px 10px"
  sign-row:
    textColor: "{colors.ink-muted}"
    typography: "{typography.body}"
    padding: "7px 2px"
  detection-tag:
    backgroundColor: "{colors.mark-mold}"
    textColor: "{colors.mark-tag-ink}"
    typography: "{typography.mark-tag}"
    rounded: "0px"
    padding: "0 5px"
    height: "17px"
  stage-tool-button:
    backgroundColor: "transparent"
    textColor: "{colors.plate-muted}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
    height: "32px"
---

# Design System: RSSI Check

## Overview
**Creative North Star: "The Sugar Sack Print"**

The scan result is printed like the stencil mark on a 50-kg sack of Negros raw sugar: green-black ink on woven leaf white, with one stamped verdict. The photo plate sits on top in an ink frame; the result sheet below it reads like the printed side of the sack, with the stage stencilled in its own colour, a lot number, and fixed ruled rows that count each sign. It refuses the soft-card, floating-sheet phone-app default and anything that reads as a generic template or a demo.

Colour is quarantined. It lives in the photo plate (the leaf and its detection marks) and in the verdict ink; everything else is ink on leaf white. Rank comes from weight, capitals and a single reversed cane-green block, not from size jumps or tints. Corners are rounded (10 to 18px) for a calmer, natural cane feel, and nothing in the sheet is glossy.

The same screen works in a sunny field and on a classroom projector: the photo, the verdict, how sure the scan is and the first step share one phone screen without scrolling.

**Key Characteristics:**
- Ink on leaf white: 1.5px green-black rules frame the top bar, the photo plate, the sheet and the sign rows.
- One stamped verdict per result, in the tall condensed face and the stage's ink.
- One reversed block per result: the cane-green confidence bar.
- Detection colour only on the photo plate and the sign glyphs.
- System sans for everything except the verdict heading.

## Colors
Calm cane greens and a pale leaf-white ground, with colour confined to the photo plate and the stage ink of the verdict.

### Primary
- **Cane Green** (#2f6a45): primary buttons, active chips, the reversed confidence bar, focus ring, slider and checkbox accent.
- **Cane Green Deep** (#24553a): tag ink (first-step label, step numbers, active control text) and the clear-stage verdict ink.

### Neutral
- **Leaf Ground** (#eef2e8): app background, inputs and log rows.
- **Leaf White** (#fbfcf7): top bar, result sheet, drawers, secondary buttons.
- **Leaf Wash** (#e5ebdd): resting chips, the sheet's minimize control and the unreached meter track.
- **Hairline** (#cad5c3) and **Hairline Strong** (#93a68c): quiet 1px dividers in drawers and the tutorial; strong marks the cane-node joints in the stage meter and the sheet grabber.
- **Ink Rule** (#22352a): the 1.5px print rules on the top bar, photo plate, result sheet, secondary buttons and the sign rows.
- **Ink** (#1d2a21) and **Ink Muted** (#4b5c4f): body and secondary text; ink muted is the resting colour of a sign row.
- **Young Leaf** (#86a95e): the brand leaf, the camera reticle, the loading ring and the active state on the photo plate's tools.
- **Plate Black** (#0e1811) with **Plate Ink** (#edf4ef) and **Plate Muted** (#a3bcb0): the photo plate and its toolbar, the only dark surface in the light theme.

### Verdict inks
One ink per stage, applied through `--verdict-ink` to the stamp border and text, the reached meter segments and any found sign row: clear uses Cane Green Deep, **Early** (#6b5112, ochre), **Likely** (#8a3a22, brick), **High** (#8e2a22, deep brick red), **No leaf** (#1e3529).

### Detection marks
Drawn on the photo only: **Mold** (#e07a5f, light brick), **Yellowing** (#e9d47c, straw), **Scale** (#eef2e8, leaf white), each with **Tag Ink** (#08100b) text on its flush tag.

### Dark sack
The dark theme keeps the same roles: ground #0e1611, surface #152119, wash #1c2b21, hairline #2a3d30, ink #e6efe5, ink muted #9db3a2, cane green #3f8a5a, tag ink #a9cf8f, ink rule #6f8d76; verdict inks lift to #a9cf8f, #e3d08a, #eda88f, #f0a79c and #c5d6c8.

**The Colour Quarantine Rule.** Hue lives in the photo plate and the verdict ink. Buttons are cane green, everything else is ink on leaf white; a tinted card, badge or background anywhere in the sheet breaks the print.

**The One Reversed Block Rule.** Each result has exactly one reversed block: the cane-green confidence bar. Filled cane-green buttons are controls, not reversed blocks.

## Typography
**Display Font:** Big Shoulders Display 800 (SIL OFL), self-hosted as a latin woff2 and precached by the service worker; it appears only on the verdict heading.
**Body Font:** the system sans stack (-apple-system, Segoe UI, Roboto, Helvetica Neue, Arial) for all other UI, familiar on every grower's phone and free to load.

### Hierarchy
- **Verdict** (800, 1.9rem, 0.95, 0.01em, capitals by transform): the stamped stage heading; 1.75rem on phones, 1.25rem when the sheet is minimized.
- **Brand** (800, 1rem, 0.04em, capitals by transform): RSSI Check in the top bar.
- **Title** (700, 1.125rem, -0.015em): the empty-plate prompt; section headings in the sheet use 700 at 0.95rem.
- **Body** (400, 0.875rem, 1.45): descriptions, sign rows, steps, reasons (reasons run 0.8rem).
- **Button** (600, 0.9375rem): full-size buttons.
- **Confidence** (700, 0.8125rem, 0.03em, capitals, tabular figures): the reversed confidence bar.
- **Label** (600, 0.8125rem): small buttons, drawer labels, toasts.
- **Stamp meta** (700, 0.75rem, 0.04em, capitals, tabular figures): stage label and lot number inside the stamp.
- **Mark tag** (600, 11px): detection tags drawn on the canvas.

**The Tall Face Once Rule.** The tall condensed face prints the verdict heading and nothing else; a second line in it on the screen makes it a theme instead of a stamp.

**The Print Capitals Rule.** Copy is written in sentence case, with RSSI Check and Careful Check capitalised as product names. Capitals appear only as a CSS transform on the brand name, the verdict stamp and the confidence bar; the source text stays sentence case.

**The Tabular Figures Rule.** Counts, percentages, lot numbers and step numbers use tabular figures and sit right-aligned where they end a row.

## Layout
- Full-height app shell (`100dvh`, no page scroll): the photo plate on top, the result sheet below.
- Horizontal padding `clamp(10px, 2.4vw, 28px)`; top bar 52px plus the safe-area inset; content capped at 1600px.
- Under 880px the result sheet floats above the bottom safe area (max 540px wide) in three modes: minimized, peek and expanded. In peek the plate keeps `min(46dvh, 290px)` of clearance and the sheet is capped at `min(50dvh, 330px)`.
- From 880px the sheet docks on the right at `clamp(350px, 30vw, 416px)` and shows everything at once, including the prevention steps.
- From 640px the settings and recent-scans drawers dock right at 420px. At 380px and below the capture bar and sliders restack; at 350px the no-leaf actions stack.
- `pointer: coarse` raises icon buttons, chips, stage tools and the sheet controls to 44px, and retry to 48px.
- Phone peek order: stamp, stage meter, confidence bar, first step, sign rows, then description and reasons.

**The Same-Screen Visibility Rule.** On a phone, a scanned leaf's photo stays on top and the result sheet opens below it on the same screen: the verdict, meter, confidence and first step are readable without scrolling, and the full steps open on request.

## Elevation & Depth
Flat print. The top bar, photo plate and result sheet carry ink rules and no shadow. Shadows exist only on transient layers that sit over the screen.

**Shadow Vocabulary**
- Drawers (settings, recent scans): `0 14px 32px rgba(8, 20, 13, 0.20)`.
- Tutorial card: `0 20px 46px rgba(6, 14, 10, 0.28)`.
- Toast: `0 8px 24px rgba(0, 0, 0, 0.24)`.
- Loading pill on the photo: `0 10px 26px rgba(0, 0, 0, 0.34)`.

**The Printed Sheet Rule.** The result sheet is printed, not floating: a 1.5px ink rule and no shadow. Shadows belong only to drawers, the tutorial, the toast and the loading pill.

## Shapes
Rounded for a calm, natural cane feel: 10px for chips, stage tools, the verdict stamp and the photo canvas; 12px for buttons, inputs and log rows; 16px for the photo plate, drawers and tutorial card; 18px for the result sheet; 8px for the confidence bar. Full pills only for the count badge, the toast, the loading pill, the camera hint and the grabber.

Rules are the main form language: 1.5px ink rules for the print frame and the first sign row, 1px ink rules between sign rows, 2px for the verdict stamp border. Detection boxes and their tags are square.

**The Ruled Rows Rule.** Signs sit in fixed ruled rows, one per sign, always all three, in the same order, with the count right-aligned. Rows are separated by rules, never boxed.

## Components
### Buttons
Thumb-sized and plain.
- **Primary:** cane green fill, white text, 12px radius, 50px min height, 10px 16px padding. One per screen state: Scan leaf before a scan, Scan another leaf in the expanded sheet.
- **Secondary:** leaf white fill, ink text, 1.5px ink rule.
- **Small:** 38px, 7px 12px, label type.
- **Ghost danger:** transparent, high-verdict ink text with a lighter brick border (#d48e86) (Reset, Clear all).
- **States:** no hover colour; press scales to 0.985 over 100ms; focus shows a 2px cane-green outline at 2px offset.

### Chips
Settings presets and toggles: 10px corners, leaf-wash fill, hairline border, 34px tall, 600 weight at 0.78rem. Active flips to cane green with white text.

### Photo plate
Plate-black, 16px corners inside a 1.5px ink rule, with a toolbar (source name, Boxes, Labels, New scan) and a strip of detection chips. Stage tools are transparent, 10px corners, plate-muted text, 32px tall; active tools take a young-leaf tint.

### Detection marks
Plain rectangles stroked in the sign's colour (1.75px, 2.5px white when selected) over a faint fill of the same colour, yellowing dashed (5, 4). Each label is a square tag flush to the box edge, filled with the sign's colour, holding the sign's marker shape and `name NN%` in tag ink.

**The Shape Carries the Sign Rule.** Each sign keeps its marker shape everywhere it appears (mold a circle, yellowing a diamond, scale insects a square) on the tags, the chips and the sign rows, so the signs stay distinct without colour.

### Result sheet (signature)
Leaf white, 18px corners, 1.5px ink rule, no shadow. Header: grabber, the verdict stamp and the minimize control. Body: stage meter, confidence bar with reasons, first step, sign rows, description, then the prevention steps as ruled items.
- **Verdict stamp:** a 2px border and text in the verdict ink, 10px corners; the tall condensed heading above a stamp-meta line with the stage label left and the lot number (`Lot MMDD-NN`) right. Minimized, the border and meta drop and the heading shrinks to 1.25rem.
- **Stage meter:** four 9px segments drawn as a cane stalk with darker node joints; reached segments fill with the verdict ink, the current label bolds.
- **Confidence bar:** the reversed block; level on the left, percentage on the right.
- **Sign rows:** ruled table rows; a found sign takes the verdict ink and bold weight.

**The Say How Sure Rule.** Every leaf result shows a confidence level with its percentage and the plain-language reasons behind the stage; a clean scan says no signs were found and how sure the scan is, never a certain "healthy".

### Toast
A dark pill at the top centre with light text and the toast shadow, announced politely to screen readers.

## Do's and Don'ts
### Do:
- **Do** keep the photo on top and the verdict, confidence and first step visible below it without scrolling on a phone.
- **Do** ink the stamp, reached meter segments and found sign rows with the stage's verdict ink.
- **Do** draw detections as plain boxes with a square flush tag in the sign's colour, and pair every sign with its marker shape (circle, diamond, square).
- **Do** use tabular figures for counts, percentages and lot numbers.
- **Do** respect `prefers-reduced-motion` and keep focus outlines visible.

### Don't:
- **Don't** use Title Case for labels, buttons or headings; write in sentence case, and keep product names (RSSI Check, Careful Check) capitalised.
- **Don't** use em dashes in interface copy; use a colon, semicolon or a new sentence.
- **Don't** nest cards or tinted panels inside the result sheet; the verdict stamp is its only bordered figure, and everything else sits on rules.
- **Don't** draw corner brackets or rounded pill labels on detections.
- **Don't** use the tall condensed face anywhere but the verdict heading, or set any other UI in a web font.
- **Don't** add a second reversed block, a shadow on the result sheet, or a label line above the verdict.
- **Don't** use detection colours (#e07a5f, #e9d47c) on buttons, backgrounds or headings.
