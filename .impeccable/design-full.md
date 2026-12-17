---
name: RSSI Check
description: Human-crafted mobile-first sugarcane leaf scanner with a same-screen pop-up result sheet and beginner-friendly prevention guidance.
colors:
  cane-green: "#116445"
  cane-green-hover: "#0b4d34"
  paper-ground: "#f5f7f4"
  sheet-surface: "#ffffff"
  surface-alt: "#edf2ee"
  hairline: "#d8e2db"
  hairline-strong: "#9fb4a6"
  ink: "#112118"
  ink-muted: "#465b4e"
  stage-obsidian: "#08100b"
  stage-ink: "#edf4ef"
  stage-muted: "#a3bcb0"
  stage-accent: "#34d399"
  symptom-sooty-mold: "#f87171"
  symptom-yellowing: "#fbbf24"
  symptom-scale-insect: "#a78bfa"
  sev-healthy-bg: "#e4f5eb"
  sev-healthy-ink: "#0b4d33"
  sev-mild-bg: "#fef3d6"
  sev-mild-ink: "#663c00"
  sev-moderate-bg: "#fde8dc"
  sev-moderate-ink: "#782407"
  sev-severe-bg: "#fce3e3"
  sev-severe-ink: "#7b1414"
typography:
  verdict:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.18rem"
    fontWeight: 800
    lineHeight: 1.22
    letterSpacing: "-0.02em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    letterSpacing: "-0.015em"
  brand:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    letterSpacing: "-0.015em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
  chip:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 600
rounded:
  sm: "8px"
  md: "12px"
  lg: "18px"
  pill: "999px"
spacing:
  pad-x: "clamp(10px, 2.4vw, 28px)"
  topbar-h: "52px"
components:
  button-primary:
    backgroundColor: "{colors.cane-green}"
    textColor: "{colors.sheet-surface}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "50px"
  button-secondary:
    backgroundColor: "{colors.sheet-surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "50px"
  button-sm:
    rounded: "{rounded.md}"
    padding: "7px 12px"
    height: "38px"
  chip:
    backgroundColor: "{colors.surface-alt}"
    textColor: "{colors.ink}"
    typography: "{typography.chip}"
    rounded: "{rounded.sm}"
    padding: "5px 12px"
    height: "34px"
  chip-active:
    backgroundColor: "{colors.cane-green}"
    textColor: "{colors.sheet-surface}"
  severity-pill:
    backgroundColor: "{colors.sev-healthy-bg}"
    textColor: "{colors.sev-healthy-ink}"
    rounded: "{rounded.pill}"
    padding: "3px 10px"
  result-sheet:
    backgroundColor: "{colors.sheet-surface}"
    rounded: "{rounded.lg}"
    width: "540px"
  stage-tool-button:
    textColor: "{colors.stage-muted}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
    height: "32px"
---

# Design System: RSSI Check (Mobile Plant Utility)

## Overview
**Creative North Star: "Human-Crafted Mobile Plant Utility"**

Designed as a straightforward, human-crafted mobile camera utility (`max-width: 480px` single-screen viewport on `<860px`, clean 2-column split at `>=860px`) without AI-template clichés (no glowing engine badges, no multi-box telemetry bento grids, no decorative gradient blobs).

The photo is the subject. It sits on a near-black stage, and everything a grower needs to decide sits in one white sheet below it: the stage, how sure the scan is, and what to do next. Chrome stays quiet so the leaf and its marks carry the screen.

**Key Characteristics:**
- Dark photo stage, light paper interface; the two never blend.
- One green (cane green) for every primary action and active state.
- Four severity tints that read as a calm traffic light, never as alarms.
- System fonts only, so the app loads instantly in the field and offline.

## Core Mobile UX Rules
1. **Same-Screen Visibility Rule (`100dvh` Split):** When a leaf is scanned on mobile (`body[data-state="result"]`), the photo stage constrains to `42dvh` (`object-fit: contain`) while `.result-sheet` pops up immediately into the lower half of the **same screen**, showing the severity verdict, 4-step bar, plain-English summary, top action, and `"See all ways to prevent & stop spread"` button with zero initial page scroll.
2. **Expandable Prevention Sheet:** Tapping `"See all ways to prevent & stop spread"` or dragging the sheet handle smoothly expands `.sheet-more` upward while tucking the photo preview to `22dvh`.
3. **Plain-Language First:** Every label, badge, and checklist item uses everyday language understandable to non-experts.
4. **Symptom Marks:** Each RSSI sign keeps its own color and marker shape on the photo and in the chips (sooty mold: red circle; yellowing: amber diamond, dashed box; scale insects: violet square) so the three stay distinct without color vision.
5. **Say How Sure:** Every leaf result shows a confidence level (High / Medium / Low with a percentage) and the plain-language reasons behind the stage, directly under the description.

## Colors
A field-green utility palette: one deep cane green, warm-neutral paper, a near-black photo stage, and three bright symptom hues that only ever mark the leaf.

### Primary
- **Cane Green** (#116445): primary buttons, active chips, focus ring, slider accent. Dark theme lifts it to #188a5f.
- **Cane Green Hover** (#0b4d34): reserved hover/pressed tone; the current CSS relies on the press scale rather than a hover color.

### Neutral
- **Paper Ground** (#f5f7f4): app background and log rows.
- **Sheet Surface** (#ffffff): result sheet, drawers, secondary buttons.
- **Surface Alt** (#edf2ee): resting chip fill.
- **Hairline** (#d8e2db) and **Hairline Strong** (#9fb4a6): 1px borders; strong only where a control needs a visible edge.
- **Ink** (#112118) and **Ink Muted** (#465b4e): body and secondary text.
- **Stage Obsidian** (#08100b) with **Stage Ink** (#edf4ef), **Stage Muted** (#a3bcb0) and **Stage Accent** (#34d399): the camera/photo stage and its overlay tools.

### Severity and symptoms
- **Severity tints** (healthy #e4f5eb / mild #fef3d6 / moderate #fde8dc / severe #fce3e3, each with its own dark ink and border): the stage pill, verdict and log dots. Dark theme swaps to deep tints with light inks.
- **Symptom hues** (sooty mold #f87171, yellowing #fbbf24, scale insect #a78bfa): boxes and markers drawn on the photo and the matching chips.

**The Marks-Only Rule.** Symptom hues appear only on detection marks and their chips, never on buttons, backgrounds or headings.

**The One Green Rule.** Cane green is the only action color. A second accent means something is wrong.

## Typography
**Font:** the platform system stack (-apple-system, Segoe UI, Roboto, Helvetica Neue, Arial). It is free, offline, and familiar to every grower's phone.

### Hierarchy
- **Verdict** (800, 1.18rem, 1.22, -0.02em): the result headline in the sheet; shrinks to 0.98rem when the sheet is minimized.
- **Title** (700, 1.125rem, -0.015em): the empty-stage prompt; the tutorial title uses 750 at 1.1rem.
- **Brand** (700, 1rem, -0.015em): the top bar name.
- **Body** (400, 0.875rem, 1.45): descriptions, reasons, steps.
- **Label** (600, 0.8125rem): small buttons, log rows, toasts.
- **Chip** (600, 0.78rem): preset and toggle chips; the severity pill uses 700 at 0.76rem.

**The Weight-Carries-Rank Rule.** Sizes stay close (14–19px) for a compact phone sheet; rank comes from weight (400 → 600 → 700 → 800), not from big size jumps.

## Layout
- Full-height app shell (`100dvh`, no page scroll); the stage and the sheet split the screen.
- Horizontal padding `clamp(10px, 2.4vw, 28px)`; top bar 52px plus the safe-area inset.
- Breakpoints: under 880px is the phone layout with the floating sheet; 880px and up shows a full-width stage with the result card docked on the right. From 640px the settings and history drawers dock to the right at 420px wide. At 380px and below the capture bar and sliders restack.
- `pointer: coarse` raises chips, stage tools and icon buttons to 44px touch targets.

## Elevation & Depth
Mostly flat with hairline borders; shadows are kept for things that float over the photo.

**Shadow Vocabulary**
- Result sheet: `0 12px 34px rgba(8,16,11,0.26), 0 2px 8px rgba(8,16,11,0.12)`.
- Drawers and overlays: `0 14px 32px rgba(8,20,13,0.20)` to `0 20px 46px rgba(6,14,10,0.28)`.
- Toast: `0 8px 24px rgba(0,0,0,0.24)`.

**The Float-Only-Over-Photo Rule.** A shadow means "this sits above the leaf photo". Inline cards and rows stay flat.

## Shapes
Gently rounded: 8px for chips, small controls and stage tools, 12px for buttons and rows, 18px for the result sheet and drawers. Full pills only for the severity pill, count badge and toast. Borders are always 1px.

## Components
### Buttons
Big, plain, thumb-sized.
- **Primary:** cane green fill, white text, 12px radius, 50px min height, 10px 16px padding, 600 weight.
- **Secondary:** white fill, ink text, hairline border.
- **Small:** 38px min height, 7px 12px padding, 0.8125rem.
- **Ghost danger:** transparent, severe ink text and severe border (Reset, Clear All).
- **States:** press scales to 0.985 (100ms); focus shows a 2px cane-green outline at 2px offset.

### Chips
Toggles for presets and options: 8px corners, surface-alt fill, hairline border, 34px tall. Active chips flip to cane green with white text. Toggle chips use `aria-pressed`.

### Severity pill
A small pill (3px 10px, 700 weight) tinted with the stage's severity background, border and ink: "Stage 0 · Clear" through "Stage 3".

### Result sheet (signature)
A floating white card pinned above the bottom safe area (max 540px wide, 18px radius, sheet shadow). It has three modes (minimized, peek and expanded) controlled by the grabber and the minimize button.

### Stage tools
Transparent 8px-corner buttons on the dark stage (stage border, stage-muted text, 32px tall) for Boxes, Labels and New Scan.

### Toast
A dark ink pill at the top centre with light text and the toast shadow. It is announced politely to screen readers.

## Do's and Don'ts
### Do:
- **Do** keep the verdict, confidence and first action visible without scrolling on a phone.
- **Do** pair every symptom color with its marker shape (circle, diamond, square).
- **Do** use cane green (#116445) for the single most important action on a screen.
- **Do** respect `prefers-reduced-motion` and keep focus outlines visible.

### Don't:
- **Don't** use Title Case for labels, buttons or headings; write in sentence case, and keep product names (RSSI Check, Careful Check) capitalised.
- **Don't** use em dashes in interface copy; use a colon, semicolon or a new sentence.
- **Don't** nest a bordered box inside the result sheet, or wrap step headings in tinted tag pills.
- **Don't** draw corner brackets or rounded pill labels on detections; use a plain box with a square tag in the sign's colour.
- **Don't** add glowing engine badges, bento telemetry grids or gradient blobs.
- **Don't** use symptom hues (#f87171, #fbbf24, #a78bfa) outside detection marks and their chips.
- **Don't** load web fonts; the app must work offline in the field.
- **Don't** call a clean scan "healthy" with certainty; say no signs were found and how sure the scan is.
