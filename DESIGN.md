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
    fontFamily: "Big Shoulders Stencil Display, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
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

<!-- impeccable:design-map -->
Name: RSSI Check
Colors: primary: cane-green #2f6a45; secondary: young-leaf #86a95e; tertiary: verdict-early #6b5112; neutral: leaf-ground #eef2e8; primary: cane-green-deep #24553a; tertiary: verdict-likely #8a3a22 (+16 more in the sidecar)
Fonts: Big Shoulders Stencil Display (verdict); -apple-system (brand, title, body, button, confidence, label, stamp-meta, mark-tag)
Type sizes: verdict 1.9rem, brand 1rem, title 1.125rem, body 0.875rem, button 0.9375rem, confidence 0.8125rem, label 0.8125rem, stamp-meta 0.75rem, mark-tag 11px
Spacing: pad-x clamp(10px, 2.4vw, 28px), topbar-h 52px, sheet-max-w 540px, inspector-w clamp(350px, 30vw, 416px), shell-max-w 1600px
Radius: sm 10px, md 12px, lg 16px, sheet 18px, pill 999px
North Star: "The Sugar Sack Print"
Rules:
- The Colour Quarantine Rule. Hue lives in the photo plate and the verdict ink.
- The One Reversed Block Rule. Each result has exactly one reversed block: the cane-green confidence bar.
- The Stencil Once Rule. The stencil face prints the verdict heading and nothing else; a second stencil line on the screen makes it a theme instead of a stamp.
- The Print Capitals Rule. Copy is written in sentence case, with RSSI Check and Careful Check capitalised as product names.
- The Tabular Figures Rule. Counts, percentages, lot numbers and step numbers use tabular figures and sit right-aligned where they end a row.
- The Same-Screen Visibility Rule. On a phone, a scanned leaf's photo stays on top and the result sheet opens below it on the same screen: the verdict, meter, confidence and first step are readable without scrolling, and the full steps open on request.
- The Printed Sheet Rule. The result sheet is printed, not floating: a 1.5px ink rule and no shadow.
- (+3 more)
Don't:
- Don't use Title Case for labels, buttons or headings; write in sentence case, and keep product names (RSSI Check, Careful Check) capitalised.
- Don't use em dashes in interface copy; use a colon, semicolon or a new sentence.
- Don't nest cards or tinted panels inside the result sheet; the verdict stamp is its only bordered figure, and everything else sits on rules.
- Don't draw corner brackets or rounded pill labels on detections.
- Don't use the stencil face anywhere but the verdict heading, or set any other UI in a web font.
- Don't add a second reversed block, a shadow on the result sheet, or a label line above the verdict.
- Don't use detection colours (#e07a5f, #e9d47c) on buttons, backgrounds or headings.
Components (15): Buttons, Chips, Photo plate, Detection marks, Result sheet (signature), Toast, Primary Button, Secondary Button, Ghost Danger Button, Chip, Verdict Stamp, Confidence Bar, Sign Rows, Detection Mark, Stage Tool Button
Full: .impeccable/design-full.md (read a section when you need its detail)
