# Relief — Project Rules

Image → 3D relief → STL. A single-purpose browser tool.

**Live: https://relief.subnodes.net**

## What this is

Upload an image. Its luminance becomes height. You get a 3D relief you can
orbit, and a binary STL you can download and 3D print.

Everything runs in the browser. There is **no server logic**: no login, no
database, no API key, no upload. The image never leaves the visitor's machine.

## Layout

```
Relief/
  app/          the current app — Next.js 16, static export
  260206/       ARCHIVE. The original 2026-02 vanilla-JS build. Do not develop here.
  features/     INDEX.md + specs (RLF-N)
  deploy/       nginx.conf + deploy.sh
  projects/     sample images and test output, not shipped
```

## Stack

- Next.js 16 with `output: "export"` — `npm run build` writes plain files to `app/out/`
- React Three Fiber v9 + Three.js + drei
- shadcn/ui (badge, button, label, slider, switch), Tailwind CSS v4
- Zustand for state

## Tests

```bash
cd app && npm test
```

`test:mesh` builds the geometry without a DOM and proves the exported solid is
watertight, has outward-facing normals, and that base thickness adds real
material (148 checks). `test:tiff` proves TIFF decoding works on a real file.

## Deploy

```bash
./deploy/deploy.sh
```

Builds, rsyncs `app/out/` to `/var/www/relief` on Hetzner (159.69.34.90),
then reloads Nginx. **No container and no port** — Nginx serves the files
straight from disk.

The HTTPS certificate for `relief.subnodes.net` already exists and Certbot
renews it.

## Gotchas

- **`add_header` in nginx does not merge.** A `location` block that calls
  `add_header` throws away every `add_header` inherited from the `server`
  block. So `snippets/security-headers.conf` must be re-included inside each
  `location` that adds a header. This silently dropped all security headers on
  the first deploy of RLF-6.
- **`next.config.mjs` `headers()` does nothing on a static export.** All
  response headers come from Nginx.
- **Do not set both `expires` and `add_header Cache-Control`** in one location,
  or nginx sends `Cache-Control` twice.
- **Relief also still lives inside helloWorld** as module HELLO-5
  (`helloWorld/src/modules/relief/`). The two copies are independent now. A fix
  in one does not reach the other. Decide per change whether both need it.
- **A stepped heightfield is not watertight if you only emit the step between
  neighbours.** At every corner where four columns of different heights meet,
  the step quads are perpendicular and their vertical edges never pair up,
  leaving a vertical slit. Pixel mode therefore emits each column as a complete
  closed box. `npm run test:mesh` catches this class of bug.
- **Watertight for a union of solids means edges are *balanced*, not unique.**
  Abutting boxes legitimately share a face, so requiring exactly two triangles
  per edge is the wrong test. Check that each directed edge has the same count
  as its reverse.
- **Height scale and base thickness are RATIOS to the model's width, which is 1
  unit.** So 0.08 means "8% as deep as the piece is wide". This was not obvious
  and the original defaults (height 5, base 1) were wildly outside any usable
  range — a relief five times deeper than it was wide. If a value looks like it
  belongs in millimetres, it is wrong.
- **Sliders over a ratio range need to be logarithmic.** A linear 0-20 slider
  put every usable relief depth in its bottom 1%. `sliderToHeight` /
  `heightToSlider` in `store.ts` handle the mapping.
- **Stretching a height field to full range does not stop it looking flat.**
  A photo of stone bunches nearly every pixel into one narrow band; stretching
  only moves the two end points. Histogram equalisation (`spreadDepth`) is what
  opens the middle up. Order is stretch, then spread, then gamma — bending a
  bunched field just moves the bunch.
- The relief mesh is normalised to **1 unit wide**, so the grid and camera here
  are much tighter than helloWorld's room-scale defaults.

## Conventions

- Feature IDs: `RLF-N`. Check `features/INDEX.md` for the next free one.
- Commits: `type(RLF-N): description`
- Copyright line: `© [year] subnodes.net`
