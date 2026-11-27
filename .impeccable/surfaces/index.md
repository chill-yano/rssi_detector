# Surface Brief: Field Scanner Workbench (`index.html`)

- **Scope:** Single-page mobile-first web application (`index.html`)
- **Mode:** Operate
- **Audience:** Sugarcane field scouts, growers, and extension agronomists on phones in bright daylight and laptops at the desk.
- **Primary Task:** Photograph or upload a sugarcane leaf, inspect localized RSSI lesions on an interactive canvas, read severity & agronomic actions inline, and export `.txt` / `.json` / `.csv` reports.
- **Constraints:** Pure HTML/CSS/JS (zero build bloat), spatial CV fallback with YOLOv8n-compatible NMS & tensor parser, synthetic demo presets clearly labeled synthetic, 44px+ coarse touch targets, safe-area support, zero modals for core workflow.

## Direction contract

THESIS: A precision botanical field instrument that puts live leaf capture and specimen inspection directly in the first viewport, refusing both generic SaaS metric-card grids and modal-heavy mobile-wrapper chrome.

OWN-WORLD: Restrained botanical daylight surfaces (`#F4F8F5` cool field paper, `#FFFFFF` Crisp Lamina panels, `#10231A` deep canopy ink, `#0F6848` cane emerald primary action) contrasted against a dedicated `#070F0B` obsidian specimen stage where crimson Red Stripes (`#E53935`) and amber Ring Spots (`#F59E0B`) register with laboratory clarity; crisp `1.75px` inline SVG iconography and tabular numerals throughout.

STORY: A scout opens the URL in the field, snaps or taps a leaf sample in one thumb reach, sees corner-reticle lesion boxes and exact foliar union coverage immediately, taps any lesion to inspect its morphotype, and downloads a clinical report or session CSV without opening a single modal.

FIRST VIEWPORT: Compact top bar (brand mark, title, live engine status pill, sun/shade toggle), primary two-button capture bar (`Scan Leaf` + `Upload Photo` at 48px touch height) paired with a 4-pill synthetic sample lab strip (`Healthy`, `Mild`, `Moderate`, `Severe`), and the obsidian specimen canvas ready for immediate touch/drop inspection; at `>=860px`, the inline clinical report docks beside the stage as a two-column workbench.

FORM: Precision Field Specimen Workbench; `seed: none (pinned)` — pinned by user brief ("make it a mobile-first web app so that i can launch it there", "keeping the essence of the application", "Rebuild as a lightweight HTML/CSS/JS web app", "Streamlined field tool — scan/upload immediately, inline diagnosis & actions, file downloads, minimal modals").

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
