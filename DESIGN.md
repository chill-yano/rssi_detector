---
name: RSSI Foliar Scanner
description: Sleek Botanical Liquid-Glass mobile-first web instrument that grades sugarcane foliar sickness (Yellowing and Sooty Mold) into RSSI infection severity stages.
colors:
  cane-emerald: "#0f6848"
  cane-emerald-hover: "#0a5238"
  canopy-mist: "#ecf4ef"
  crisp-lamina: "#ffffff"
  canopy-ink: "#0d2017"
  canopy-muted: "#3b5548"
  specimen-obsidian: "#070f0b"
  specimen-sage: "#a5c0b2"
  reticle-mint: "#22c55e"
  reticle-sooty: "#f87171"
  reticle-yellowing: "#fbbf24"
  status-healthy-ink: "#0a4b32"
  status-mild-ink: "#663c00"
  status-moderate-ink: "#762306"
  status-severe-ink: "#791313"
typography:
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    lineHeight: 1.18
    letterSpacing: "-0.022em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.03125rem"
    fontWeight: 700
    lineHeight: 1.18
    letterSpacing: "-0.022em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.86rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
rounded:
  sm: "10px"
  md: "14px"
  lg: "22px"
  xl: "26px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "16px"
  lg: "24px"
---

# Design System: RSSI Foliar Scanner (Botanical Liquid Glass)

## Overview

**Creative North Star: "Refractive Canopy Glass + Specimen Obsidian"**

Built as a sleek, mobile-first web scanner (`320px–520px` single-column mobile shell, expanding at `>=900px` to a `1140px` two-column workbench) for grading sugarcane foliar sickness (**Chlorotic Yellowing** and **Black Sooty Mold**) into **4 clinical RSSI Infection Stages** (`Stage 0: Healthy`, `Stage 1: Early RSSI`, `Stage 2: Moderate RSSI`, `Stage 3: Severe RSSI`).

## Material Physics & 60fps Liquid Glass Rules

1. **Single-Pass Refractive Shells (`.glass-shell`):**
   - Top-level surfaces (`.topbar-inner`, `.calibration-panel`, `.report-placeholder`, `.diagnosis-panel`, `.scouting-log`) apply `backdrop-filter: blur(15px) saturate(160%)` over a fixed GPU botanical light-field (`body::before`), paired with directional specular top rims (`inset 0 1px 0`) and optical drop shadows.
   - **Zero Nested `backdrop-filter` Rule:** Inner controls inside a `.glass-shell` use translucent `rgba()` fills + specular `inset 0 1px 0` highlights without a second `backdrop-filter`, maintaining locked 60fps on iOS Safari and Android Chrome.
   - Respects `@media (prefers-reduced-transparency: reduce)` and `@supports not (backdrop-filter: blur(1px))` with crisp opaque fallbacks.

2. **The Dual-Ground Rule:**
   - The specimen viewfinder and canvas remain locked to `#070f0b` **Specimen Obsidian** so `#fbbf24` dashed Yellowing reticles and `#f87171` solid Sooty Mold reticles register with laboratory contrast against green chlorophyll.

3. **Tabular Telemetry & Coarse Touch Geometry:**
   - Every numeric readout (`Severity / 100`, percentages, latency, slider outputs) enforces `font-variant-numeric: tabular-nums`.
   - Coarse-pointer touch targets enforce `44px–50px` minimums across `320px+` mobile screens.
