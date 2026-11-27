---
name: RSSI Sugarcane Leaf Scanner
description: Precision botanical field instrument for sugarcane Red Stripe and Ring Spot Infection detection.
colors:
  cane-emerald: "#0f6848"
  cane-emerald-hover: "#0a5238"
  field-paper: "#f4f8f5"
  crisp-lamina: "#ffffff"
  lamina-tint: "#ebf2ed"
  vein-hairline: "#d5e2d9"
  vein-strong: "#9eb6a7"
  canopy-ink: "#10231a"
  canopy-muted: "#415a4d"
  specimen-obsidian: "#070f0b"
  specimen-panel: "#101e16"
  specimen-border: "#243b2e"
  specimen-sage: "#a3bdb0"
  reticle-mint: "#22c55e"
  status-healthy-bg: "#e6f4ec"
  status-healthy-ink: "#0b4f35"
  status-mild-bg: "#fef5de"
  status-mild-ink: "#6b3f00"
  status-moderate-bg: "#fdebe2"
  status-moderate-ink: "#7a2608"
  status-severe-bg: "#fce7e7"
  status-severe-ink: "#7d1515"
typography:
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
  code:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.72rem"
    fontWeight: 400
rounded:
  sm: "8px"
  md: "12px"
  lg: "18px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.cane-emerald}"
    textColor: "{colors.crisp-lamina}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
  button-primary-hover:
    backgroundColor: "{colors.cane-emerald-hover}"
  button-secondary:
    backgroundColor: "{colors.crisp-lamina}"
    textColor: "{colors.canopy-ink}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
  sample-pill:
    backgroundColor: "{colors.crisp-lamina}"
    textColor: "{colors.canopy-ink}"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
  panel-surface:
    backgroundColor: "{colors.crisp-lamina}"
    textColor: "{colors.canopy-ink}"
    rounded: "{rounded.lg}"
    padding: "18px"
---

# Design System: RSSI Sugarcane Leaf Scanner

## Overview

**Creative North Star: "The Field Botanist's Specimen Stage"**

Designed for outdoor agronomic scouting between sugarcane rows in bright tropical daylight and rapid batch review back at the extension desk. The interface splits ambient light intentionally: surrounding navigation, controls, and agronomic prescriptions rest on cool high-contrast botanical paper so text stays effortless to read in direct sun, while the leaf viewport itself locks to deep specimen obsidian so crimson vascular Red Stripes and amber-margined Ring Spots register cleanly against green chlorophyll.

Density follows Operate-mode restraint. Capture controls, synthetic calibration samples, and the interactive canvas occupy the first viewport without splash screens, page-load choreography, or modal interruptions.

**Key Characteristics:**
- Daylight-legible botanical paper ground paired with a dedicated dark obsidian specimen stage.
- Single workhorse sans-serif family with tabular numerals across every confidence, area, latency, and risk readout.
- Flat-by-default bordered panels and hairline-divided data rows with zero nested cards.
- Coarse-pointer 44px–48px touch geometry for one-handed field phone operation.

## Colors

A restrained botanical palette anchored by Cane Emerald (`#0f6848`), cool chlorophyll-tinted neutrals, and four high-contrast clinical severity pairs.

### Primary
- **Cane Emerald** (`#0f6848`, hover `#0a5238`; dark mode `#14865c`): Primary capture CTA (`Scan Leaf`),Download Report CTA, active calibration preset, brand mark, and focus rings.

### Secondary
- **Reticle Mint** (`#22c55e`): Active HUD toggle borders and viewfinder framing brackets inside the obsidian specimen stage.

### Neutral
- **Field Paper** (`#f4f8f5` light / `#09110d` dark): Page canvas and input field ground.
- **Crisp Lamina** (`#ffffff` light / `#111d16` dark): Primary report, calibration, and scouting-log containers.
- **Lamina Tint** (`#ebf2ed` light / `#17271e` dark): Inactive calibration chips and sanitation tags.
- **Vein Hairline** (`#d5e2d9` light / `#23382c` dark): 1px structural borders and row dividers.
- **Canopy Ink & Muted** (`#10231a` / `#415a4d` light; `#edf5f0` / `#98b2a3` dark): Primary and hue-tinted secondary copy (all ≥6.4:1 contrast).
- **Specimen Obsidian** (`#070f0b` ground, `#101e16` toolbar, `#243b2e` border, `#a3bdb0` sage copy): Dedicated leaf inspection stage across both themes.

### Tertiary
- **Severity Pairs**: Healthy (`#e6f4ec` / `#0b4f35`), Mild (`#fef5de` / `#6b3f00`), Moderate (`#fdebe2` / `#7a2608`), and Severe (`#fce7e7` / `#7d1515`), each maintaining ≥8:1 text contrast in both daylight and shade themes.

### Named Rules
**The Dual-Ground Rule.** Never lighten the specimen stage in light mode or darken reading panels unnecessarily: the leaf lives on Specimen Obsidian (`#070f0b`) for lesion contrast, while clinical prose lives on high-contrast Field Paper / Crisp Lamina.

**The Tinted-Secondary Rule.** Secondary text on colored or dark surfaces is always tinted from the surface hue (`#415a4d`, `#a3bdb0`, `#98b2a3`), never neutral gray.

## Typography

**Display & Body Font:** System UI Sans (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`)
**Label/Mono Font:** System UI Monospace (`ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`) — reserved strictly for CLI commands.

**Character:** Unadorned, high-x-height instrument typography with tight scale steps (`0.72rem` to `1.25rem`) and crisp numeric alignment.

### Hierarchy
- **Headline** (`800`, `1.25rem`, line-height `1.2`, tracking `-0.02em`): Diagnosis severity verdict (`Moderate RSSI`).
- **Title** (`700`, `1.0625rem`–`1.125rem`, line-height `1.2`, tracking `-0.02em`): Topbar brand title and empty-state headings.
- **Body** (`400`, `0.84375rem`–`0.875rem`, line-height `1.42`–`1.5`, max `65ch`): Clinical descriptions and agronomic protocol instructions.
- **Label** (`600`–`700`, `0.72rem`–`0.8125rem`, sentence case): Telemetry headers, action category pills, and stage toolbar buttons.

### Named Rules
**The Tabular Telemetry Rule.** Every numeric readout—lesion counts, confidence percentages, union area, latency, risk index, and slider outputs—sets `font-variant-numeric: tabular-nums` so figures never jitter during live threshold tuning.

**The No-Kicker Rule.** Headings never carry an uppercase eyebrow or kicker label above them; the heading and its semantic container carry hierarchy directly.

## Layout

Mobile-first single-column stack (`320px–859px`) with `16px` horizontal gutters and safe-area inset padding (`env(safe-area-inset-*)`). On narrow phones (`<560px`), synthetic sample pills form a balanced 2×2 grid (`grid-template-columns: repeat(2, minmax(0, 1fr))`); at `>=560px` they flow inline.

At `>=860px`, `.workbench` transitions to an asymmetric two-column CSS Grid (`minmax(0, 1.12fr) minmax(360px, 0.88fr)`, `max-width: 1160px`) with the specimen stage on the left and a sticky (`top: 72px`) clinical report and scouting log on the right.

## Elevation & Depth

Surfaces are flat at rest, separated by `1px solid` Vein Hairline borders (`#d5e2d9` / `#23382c`) and tonal shifts between Field Paper and Crisp Lamina.

### Shadow Vocabulary
- **Drag-Target Elevation** (`box-shadow: 0 8px 24px rgba(9, 24, 16, 0.08)` light / `0 10px 28px rgba(0, 0, 0, 0.36)` dark): Applied only when dragging an image file over the specimen stage.

### Named Rules
**The No-Nested-Cards Rule.** Inside a bordered panel (`.diagnosis-panel`, `.scouting-log`), child sections divide by `1px` hairlines (`border-top: 1px solid var(--color-border)`) rather than wrapping each item in another bordered card.

## Shapes

- **Panels & Specimen Stage:** `18px` radius (`--radius-lg`) with `1px` crisp perimeter stroke.
- **Buttons & Inputs:** `12px` radius (`--radius-md`), minimum height `46px` (`48px` on coarse touch pointers).
- **Stage Tools & Inspector:** `8px` radius (`--radius-sm`).
- **Sample, Lesion & Category Pills:** Full pill `999px` (`--radius-pill`).

## Components

### Buttons
- **Shape:** Rounded rectangle (`12px` radius), `46px` default height (`48px` on `@media (pointer: coarse)`), inline `1.75px`-stroke SVG icon + label.
- **Primary:** Cane Emerald fill (`#0f6848`), white text, darkens to `#0a5238` on hover, subtle `scale(0.985)` press feedback.
- **Secondary:** Crisp Lamina fill (`#ffffff`), `1px` Vein Hairline border, shifts border to `#9eb6a7` on hover.

### Chips
- **Sample Pills:** Full pill (`999px`), leading `8px` semantic stage dot, `1px` border; active preset tints with `rgba(15, 104, 72, 0.11)` and Cane Emerald border.
- **Lesion Selector Chips:** Dark specimen pills inside the stage footer; selected lesion highlights in `#eab308` gold with `#09110d` ink to match the active canvas reticle.

### Cards / Containers
- **Diagnosis & Log Panels:** `18px` radius, `1px` Vein Hairline border, zero drop shadow at rest, internal hairlines for telemetry and protocol rows.

### Inputs / Fields
- **Text Field:** `12px` radius, Field Paper fill (`#f4f8f5`) recessed against Crisp Lamina, `2px` Cane Emerald `:focus-visible` ring with `2px` offset.
- **Calibration Sliders:** Native `<input type="range">` accented in Cane Emerald with live tabular `<output>` percentage readouts.

### Specimen Canvas Reticles (Signature Component)
High-DPI `<canvas>` overlay drawing rounded translucent lesion boxes (`rgba(239, 68, 68, 0.11)`), `2.5px` rounded corner targeting brackets, and edge-clamped dark pill badges (`#1 Stripe 97%`). Tapping any box or chip switches that lesion to high-visibility `#facc15` gold and opens the single-line dimensional inspector bar.

## Do's and Don'ts

### Do:
- **Do** keep primary capture (`Scan Leaf`, `Upload Photo`) and synthetic test presets in the first viewport with zero modal gates.
- **Do** enforce `min-height: 44px` on all touch controls under `@media (pointer: coarse)` and `min-width: 0` on flex/grid containers down to `320px`.
- **Do** theme browser chrome (`::selection`, `caret-color`, scrollbars, `:focus-visible`) from Cane Emerald and Vein Strong tokens.

### Don't:
- **Don't** place uppercase eyebrow/kicker labels above headings.
- **Don't** nest bordered cards inside `.diagnosis-panel` or replace the hairline telemetry strip with a 4-card KPI box grid.
- **Don't** use one-sided colored left border stripes on protocol items or Unicode emojis in place of `1.75px` SVG icons.
