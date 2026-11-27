# Product Context: RSSI Sugarcane Leaf Scanner

## Summary
A mobile-first web application for cane growers, field scouts, and extension agronomists to scan or upload photos of sugarcane leaf blades and assess **RSSI** (*Red Stripe / Ring Spot Infection*).

## Audience & Real-World Scene
- **Primary users:** Sugarcane field scouts, growers, and agricultural researchers.
- **Physical scene:** Outdoors between sugarcane rows in bright tropical daylight (one-handed phone use with dusty thumbs, intermittent connectivity) and back at the extension desk on a laptop reviewing scouting batches.

## Core Mechanism
1. **Capture or Load:** Take a leaf photo directly from the mobile browser camera (`capture="environment"`), capture from a webcam, drag-and-drop / paste a photo, or run one of four synthetic severity presets (`Healthy`, `Mild`, `Moderate`, `Severe`).
2. **Localize & Calibrate:** Detect foliar lesions in-browser using a lightweight spatial chromatic + connected-component CV pipeline with YOLOv8n-compatible candidate NMS and instant threshold re-filtering (`Confidence` & `IoU`), structured so exported YOLOv8n web weights slot directly into the detector contract.
3. **Stage & Act:** Compute exact 2D geometric union foliar area, classify lesion morphotypes (*Red Stripe* vs *Ring Spot*), assign severity (`Healthy`, `Mild`, `Moderate`, `Severe`), present categorized agronomic prescriptions inline, and download `.txt`, `.json`, or `.csv` field reports.

## Brand & Experience Commitments
- **Field-daylight legibility first:** High-contrast botanical daylight ground for reading prescriptions outdoors, paired with a dark obsidian specimen stage so crimson/amber lesions stand out sharply against green chlorophyll.
- **Operate-mode restraint:** Immediate task access in the first viewport, tabular numerals on all telemetry, inline progressive disclosure instead of modal clutter, and zero heavy framework overhead.
