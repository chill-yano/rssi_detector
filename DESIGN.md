---
name: RSSI Check
description: Human-crafted mobile-first sugarcane leaf scanner with a same-screen pop-up result sheet and beginner-friendly prevention guidance.
colors:
  cane-green: "#116445"
  cane-green-hover: "#0b4d34"
  paper-ground: "#f5f7f4"
  sheet-surface: "#ffffff"
  hairline: "#d8e2db"
  ink: "#112118"
  ink-muted: "#465b4e"
  stage-obsidian: "#08100b"
  symptom-sooty-mold: "#f87171"
  symptom-yellowing: "#fbbf24"
  symptom-scale-insect: "#a78bfa"
---

# Design System: RSSI Check (Mobile Plant Utility)

## Overview
Designed as a straightforward, human-crafted mobile camera utility (`max-width: 480px` single-screen viewport on `<860px`, clean 2-column split at `>=860px`) without AI-template clichés (no glowing engine badges, no multi-box telemetry bento grids, no decorative gradient blobs).

## Core Mobile UX Rules
1. **Same-Screen Visibility Rule (`100dvh` Split):** When a leaf is scanned on mobile (`body[data-state="result"]`), the photo stage constrains to `42dvh` (`object-fit: contain`) while `.result-sheet` pops up immediately into the lower half of the **same screen**, showing the severity verdict, 4-step bar, plain-English summary, top action, and `"See all ways to prevent & stop spread"` button with zero initial page scroll.
2. **Expandable Prevention Sheet:** Tapping `"See all ways to prevent & stop spread"` or dragging the sheet handle smoothly expands `.sheet-more` upward while tucking the photo preview to `22dvh`.
3. **Plain-Language First:** Every label, badge, and checklist item uses everyday language understandable to non-experts.
4. **Symptom Marks:** Each RSSI sign keeps its own color and marker shape on the photo and in the chips (sooty mold: red circle; yellowing: amber diamond, dashed box; scale insects: violet square) so the three stay distinct without color vision.
5. **Say How Sure:** Every leaf result shows a confidence level (High / Medium / Low with a percentage) and the plain-language reasons behind the stage, directly under the description.
