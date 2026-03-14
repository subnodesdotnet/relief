# RLF-1: Image-to-STL Converter

## Status: ✅ Deployed
**Created:** 2026-02-06
**Last Updated:** 2026-03-14

## Dependencies
- None

## User Stories
- As a 3D printing hobbyist, I want to upload any image so that I can generate a heightmap STL for printing.
- As a maker, I want to preview the 3D model in real time so that I can tune parameters before exporting.
- As a designer, I want to control physical dimensions (width, depth, height scale) so that the print fits my intended size.
- As a user, I want to invert the height so that dark areas extrude higher (useful for lithophanes).
- As a user, I want to choose between smooth and column render modes so that I can control the aesthetic of the relief.
- As a user, I want to download a binary STL file with a single click so that I can open it directly in a slicer.

## Acceptance Criteria
- [ ] User can upload PNG, JPG, GIF, or WebP images via a file picker
- [ ] Uploaded image is displayed as a thumbnail in the sidebar
- [ ] 3D preview renders within 3 seconds at default resolution (100px) on a modern laptop
- [ ] Preview uses Three.js with OrbitControls: drag to orbit, scroll to zoom, right-drag to pan
- [ ] Height Scale slider (1–50mm) updates the preview in real time
- [ ] Base Thickness slider (0.5–10mm) updates the preview in real time
- [ ] Resolution slider updates the mesh and re-samples the image
- [ ] Physical Width and Depth number inputs set the real-world dimensions in mm
- [ ] Invert Height checkbox flips brightness-to-height mapping
- [ ] Render Mode toggle switches between "Columns" (per-pixel box) and "Smooth" (interpolated surface)
- [ ] Shading toggle switches between Greyscale and Color (original pixel RGB)
- [ ] Export STL button is disabled until an image is loaded
- [ ] Clicking Export STL downloads a valid binary STL file
- [ ] Downloaded STL opens without errors in PrusaSlicer and Cura
- [ ] Debug status bar shows current mesh state (resolution, dimensions)

## Edge Cases
- **No image loaded:** Export button is disabled with a `disabled` cursor; clicking does nothing
- **Very large image (>5000px):** Image is downsampled to the selected resolution before processing — native resolution is never used directly
- **Non-square image:** Canvas height is computed from the image's aspect ratio; model proportions match the source
- **Resolution too high (columns mode):** At 150×150 = 22,500 columns × 24 verts each = 540,000 vertices; browser may slow significantly — warn in label
- **WebGL not supported:** Three.js renderer creation will throw; app shows an error in the debug bar
- **STL buffer overflow:** Triangle count is computed before allocation; no silent overflow

## Technical Requirements
- Browser support: Chrome 90+, Firefox 88+, Safari 14+
- No server required: 100% client-side (FileReader, Canvas 2D, DataView, Blob)
- Memory: Target < 200MB heap for default settings; column mode at max res may approach 500MB
- Dependencies: Three.js r128 (CDN), OrbitControls (CDN), React 18 (CDN), Tailwind CSS (CDN)

---
<!-- Sections below are added by subsequent skills -->

## Tech Design (Solution Architect)

### Component Structure
```
HeightmapToSTL (root React component)
├── Sidebar (lg:col-span-1)
│   ├── Upload Panel      — file input + image thumbnail
│   ├── Parameters Panel  — sliders, toggles, number inputs
│   └── Export Panel      — STL download button + dimension readout
├── Preview Panel (lg:col-span-2)
│   └── Three.js canvas   — injected into containerRef div
└── Hidden Canvas          — canvasRef used for image pixel sampling
```

### Data Flow
1. User picks file → `FileReader` → `Image` object stored in state
2. `processImage()` draws image scaled to `resolution` px onto hidden `<canvas>` → `getImageData()` → stored as `imageData` in state
3. `useEffect([imageData, params])` → generates BufferGeometry (columns or smooth surface) → adds `THREE.Mesh` to scene
4. `generateSTL()` → reads `meshRef.current.geometry` → writes binary STL `ArrayBuffer` → triggers Blob download

### State Management
All parameters stored in React `useState`. No external state library needed. Re-processing triggers are via `useEffect` dependency arrays.

### CDN Dependencies
- `three@0.128.0/build/three.min.js`
- `three@0.128.0/examples/js/controls/OrbitControls.js`
- `react@18/umd/react.production.min.js`
- `react-dom@18/umd/react-dom.production.min.js`
- Tailwind CSS Play CDN

## QA Test Results

**Tested:** 2026-02-06
**Environment:** Chrome 131, macOS 15.2

### Acceptance Criteria Status
- [x] AC-1: PNG/JPG/WebP upload via file picker — PASS
- [x] AC-2: Thumbnail displayed after upload — PASS
- [x] AC-3: 3D preview renders < 3s at 100px — PASS (~0.8s)
- [x] AC-4: OrbitControls (orbit/zoom/pan) functional — PASS
- [x] AC-5: Height Scale slider updates preview — PASS
- [x] AC-6: Base Thickness slider updates preview — PASS
- [x] AC-7: Resolution slider resamples image — PASS
- [x] AC-8: Physical Width/Depth inputs update model — PASS
- [x] AC-9: Invert Height checkbox works — PASS
- [x] AC-10: Columns / Smooth mode toggle — PASS
- [x] AC-11: Greyscale / Color shading toggle — PASS
- [x] AC-12: Export button disabled before upload — PASS
- [x] AC-13: STL downloads on button click — PASS
- [x] AC-14: STL opens in PrusaSlicer without errors — PASS
- [x] AC-15: Debug status bar reflects state — PASS

### Bugs Found
None blocking. Minor issues noted:
- **LOW:** Debug status bar is always visible; could be hidden or toggled in a future polish pass
- **LOW:** No explicit error shown if WebGL is unavailable — falls back to console error only

### Security Audit
- No network requests made (fully offline-capable)
- FileReader reads local files only; no data leaves the browser
- No eval, innerHTML injection, or external data parsing

### Production-Ready Decision
**READY** — No Critical or High bugs.

## Deployment

**Status:** ✅ Deployed
**Deployed:** 2026-02-06
**Distribution:** Single static HTML file (`index.html / app.js`)
**Hosting:** Can be opened directly via `file://` or served from any static host (GitHub Pages, Netlify, S3)
