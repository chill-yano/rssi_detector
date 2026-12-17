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
    rounded: "{rounded.pill}"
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
    rounded: "{rounded.pill}"
    padding: "4px 10px"
    height: "32px"
---

# Design System: RSSI Check (Mobile Plant Utility)

<!-- impeccable:design-map -->
Name: RSSI Check
Colors: primary: cane-green #116445; secondary: sev-healthy-bg #e4f5eb; tertiary: symptom-sooty-mold #f87171; neutral: paper-ground #f5f7f4; primary: cane-green-hover #0b4d34 (+19 more in the sidecar)
Fonts: -apple-system (verdict, title, brand, body, label, chip)
Type sizes: verdict 1.18rem, title 1.125rem, brand 1rem, body 0.875rem, label 0.8125rem, chip 0.78rem
Spacing: pad-x clamp(10px, 2.4vw, 28px), topbar-h 52px
Radius: sm 8px, md 12px, lg 18px, pill 999px
North Star: "Human-Crafted Mobile Plant Utility"
Rules:
- The Marks-Only Rule. Symptom hues appear only on detection marks and their chips, never on buttons, backgrounds or headings.
- The One Green Rule. Cane green is the only action color.
- The Weight-Carries-Rank Rule. Sizes stay close (14–19px) for a compact phone sheet; rank comes from weight (400 → 600 → 700 → 800), not from big size jumps.
- The Float-Only-Over-Photo Rule. A shadow means "this sits above the leaf photo".
Don't:
- Don't add glowing engine badges, bento telemetry grids or gradient blobs.
- Don't use symptom hues (#f87171, #fbbf24, #a78bfa) outside detection marks and their chips.
- Don't load web fonts; the app must work offline in the field.
- Don't call a clean scan "healthy" with certainty; say no signs were found and how sure the scan is.
Do:
- Do keep the verdict, confidence and first action visible without scrolling on a phone.
- Do pair every symptom color with its marker shape (circle, diamond, square).
- Do use cane green (#116445) for the single most important action on a screen.
- Do respect `prefers-reduced-motion` and keep focus outlines visible.
Components (13): Buttons, Chips, Severity pill, Result sheet (signature), Stage tools, Toast, Primary Button, Secondary Button, Ghost Danger Button, Chip, Severity Pill, Result Sheet, Stage Tool Button
Full: .impeccable/design-full.md (read a section when you need its detail)
