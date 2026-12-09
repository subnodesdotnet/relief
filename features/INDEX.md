# Relief — Feature Index

Standalone browser app: image → 3D relief → STL download.
Runs fully client-side. No login, no database, no server.

Live: https://relief.subnodes.net

> The original 2026-02 build is archived at `260206/` (vanilla JS).
> The current app is at `app/` (Next.js static export).

## Status Legend
- **Planned** — Requirements written, ready for development
- **In Progress** — Currently being built
- **In Review** — QA testing in progress
- **Deployed** — Live in production

## Features

| ID | Feature | Status | Spec | Created |
|----|---------|--------|------|---------|
| RLF-1 | Image-to-STL Converter | Deployed | [Spec](RLF-1-image-to-stl-converter.md) | 2026-02-06 |
| RLF-2 | Additional Export Formats (OBJ, PLY) | Planned | — | — |
| RLF-3 | Preset Profiles | Planned | — | — |
| RLF-4 | Batch Processing | Planned | — | — |
| RLF-5 | Channel-based Height Mapping | Planned | — | — |
| RLF-6 | Standalone App — extract Relief from the helloWorld suite | In Review | [Spec](RLF-6-standalone-app.md) | 2026-09-20 |
| RLF-7 | TIFF image input | In Review | [Spec](RLF-7-tiff-input.md) | 2026-09-20 |
| RLF-8 | Pixel extrude mode | In Review | [Spec](RLF-8-pixel-extrude-mode.md) | 2026-09-20 |
| RLF-9 | Interpolation slider | In Review | [Spec](RLF-9-interpolation-slider.md) | 2026-09-20 |
| RLF-10 | Solid watertight base | In Review | [Spec](RLF-10-solid-base.md) | 2026-09-20 |

| RLF-11 | Shading-aware depth modes (Carve + Shaded) | In Review | [Spec](RLF-11-shading-aware-depth.md) | 2026-09-20 |

| RLF-12 | Scale function + usable height slider | In Review | [Spec](RLF-12-scale-function.md) | 2026-09-23 |

| RLF-13 | Background mask + the limit of one photograph | In Review | [Spec](RLF-13-background-mask.md) | 2026-09-26 |
| RLF-14 | Photometric stereo — real geometry from 3+ lit photos | In Review | [Spec](RLF-14-photometric-stereo.md) | 2026-09-26 |
| RLF-15 | Desktop app (Mac, Windows, Linux) via Tauri | In Review | [Spec](RLF-15-desktop-app.md) | 2026-12-05 |
| RLF-16 | SEO basics (meta, robots, sitemap, share image) | In Review | [Spec](RLF-16-seo-basics.md) | 2026-12-09 |

<!-- Add features above this line -->

## Next Available ID: RLF-17

## Stack

- Next.js 16 (static export, `output: "export"`), TypeScript
- React Three Fiber v9, Three.js, drei
- shadcn/ui (badge, button, label, slider, switch), Tailwind CSS v4
- Zustand for module state
- `utif` for TIFF decoding (dynamically imported)

## Tests

`npm test` — `test:mesh` proves the exported solid is watertight with outward
normals and a real base (148 checks); `test:depth` round-trips known reliefs through the shading modes; `test:scale` proves the scale function opens up a bunched height field and that the log height slider gives the 0.0-0.2 range 61% of its travel; `test:photometric` proves photometric stereo recovers a grainy surface at 0.97 where a single photo manages 0.50; `test:tiff` proves TIFF decoding works.
- Deployed as static files to `/var/www/relief` on Hetzner, served by Nginx
- No container, no port, no runtime dependencies
