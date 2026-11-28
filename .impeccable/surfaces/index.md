# Surface Brief: RSSI Foliar Scanner (`index.html`)

- **Scope:** Single-page mobile-first Liquid Glass web application (`index.html`)
- **Mode:** Operate (Scanner-First)
- **Audience:** Sugarcane field scouts, growers, and agricultural researchers on phones in the field and laptops at the desk.
- **Primary Task:** Scan or upload a sugarcane leaf, localize foliar sickness (`0: sooty_mold`, `1: yellowing`) using calibrated on-device YOLOv8n ONNX (`WBF` + optional `2× Flip TTA`), view the resulting **RSSI Infection Severity Stage** (`Stage 0: Healthy` → `Stage 1: Early RSSI` → `Stage 2: Moderate RSSI` → `Stage 3: Severe RSSI`), and export `.txt` / `.json` / `.csv` reports.
- **Constraints:** Pure HTML/CSS/JS, mobile-first bounded shell (`320px–520px`, expanding at `>=900px`), single-pass 60fps Liquid Glass (`backdrop-filter: blur(15px) saturate(160%)` with zero nested blurs and `prefers-reduced-transparency` fallback), 44px–50px coarse touch geometry, zero modals.

## Direction contract

THESIS: A sleek botanical liquid-glass field scanner that translates visible sugarcane leaf sickness (chlorotic yellowing and honeydew sooty mold) directly into clinical RSSI infection stages in one thumb reach.

OWN-WORLD: Sunlit Canopy Mist (`#ECF4EF`) and translucent refractive Liquid Glass shells (`blur(15px) saturate(160%)`, crisp `inset 0 1px 0` specular rims) contrasted against a deep `#070F0B` Specimen Obsidian stage where dashed `#FBBF24` Yellowing (Early RSSI) and solid `#F87171` Sooty Mold (Active RSSI) reticles stand out cleanly.

FIRST VIEWPORT: Floating pill Liquid Glass topbar, tactile Emerald + Glass capture bar (`Scan Leaf` + `Upload Photo` at 50px touch height), and the rounded `#070F0B` Specimen Obsidian viewfinder ready for immediate camera or photo capture.
