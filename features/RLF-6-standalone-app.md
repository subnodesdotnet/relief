# RLF-6: Standalone App — extract Relief from the helloWorld suite

## Status: In Review
**Created:** 2026-09-20
**Last Updated:** 2026-09-20

## Dependencies
- RLF-1 (Image-to-STL Converter) — the feature being extracted

## Context

Relief was folded into the helloWorld suite on 2026-08-22 as module HELLO-5.
`relief.subnodes.net` was retired to a 301 redirect pointing at
`helloworld.subnodes.net`, which requires a sign-in. That put a tool with no
server-side needs behind a login.

Relief does all its work in the browser: read an image, sample luminance into a
height grid, build a displaced plane, write a binary STL. It needs no auth, no
database and no API key.

## User Stories
- As a visitor, I want to open relief.subnodes.net and use the tool immediately, so that I do not need an account.
- As a visitor, I want my image to stay on my own machine, so that I keep control of my files.
- As the owner, I want the app to cost no server RAM, so that it does not compete with the other 19 apps on the box.

## Acceptance Criteria
- [x] `relief.subnodes.net` serves the Relief app directly, with no redirect and no sign-in
- [x] The app is a Next.js static export (`output: "export"`) — plain HTML/JS/CSS
- [x] Nginx serves the files from `/var/www/relief`; no container and no port are used
- [x] Existing HTTPS certificate for `relief.subnodes.net` is reused
- [x] Security headers come from the Nginx `snippets/security-headers.conf` include
- [x] Upload accepts PNG, JPEG and WebP; a non-image file shows an error message
- [x] Height scale, resolution, base thickness and invert all update the 3D preview
- [x] "Export STL" downloads a binary STL named `relief.stl`
- [x] A browser without WebGL shows a readable message instead of a blank canvas
- [x] Relief stays available inside helloWorld as module HELLO-5 (not removed)
- [ ] Responsive pass at 375 / 768 / 1440 px
- [ ] Verified on a real 3D print or slicer import

## Out of Scope
- Removing the relief module from helloWorld
- Any server-side processing
- Accounts, saved projects, or project history

## Technical Notes

Copied from `helloWorld/src/modules/relief/` with two changes:
1. `useModuleScene(ReliefScene)` removed. helloWorld used a shared canvas that
   modules registered into via a scene slot. Relief is the only scene here, so
   `src/components/ReliefCanvas.tsx` mounts `ReliefScene` directly.
2. The `HELLO-5` badge became `RLF-6`.

The grid was retuned (`cellSize` 1 → 0.2, `sectionSize` 5 → 1) and the camera
moved closer, because the relief mesh is normalised to 1 unit wide, while the
helloWorld grid was sized for room-scale models.

`next.config.mjs` `headers()` does not run on a static export, so the security
headers are left to Nginx.

## Files

```
app/
  next.config.mjs             output: "export"
  src/app/layout.tsx          metadata, dark theme
  src/app/page.tsx            canvas + panel + header
  src/components/ReliefCanvas.tsx   own R3F Canvas (replaces the shared one)
  src/relief/Panel.tsx        UI controls
  src/relief/Scene.tsx        the mesh
  src/relief/heightmap.ts     image → displaced grid
  src/relief/stlExport.ts     binary STL writer
  src/relief/store.ts         zustand state
  src/components/ui/          badge, button, label, slider, switch
```
