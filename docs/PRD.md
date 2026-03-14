# Product Requirements Document

## Vision

A free, browser-based tool that lets 3D printing enthusiasts, artists, and designers convert any image into a 3D-printable STL heightmap — no software to install, no account required. The image's brightness values drive extrusion height, enabling lithophanes, terrain models, and artistic relief prints in minutes.

## Target Users

| User | Needs | Pain Points |
|------|-------|-------------|
| 3D printing hobbyists | Quick image → STL pipeline with physical dimension control | Complex software (Blender, Photoshop) is overkill for simple heightmaps |
| Artists / makers | Preview before committing to a print | Trial-and-error waste of filament |
| Educators / students | Demonstrate 3D concepts from real images | Tools require installation and accounts |

## Core Features (Roadmap)

| Priority | Feature | Status |
|----------|---------|--------|
| P0 (MVP) | Image-to-STL Converter (upload → preview → export) | Deployed |
| P1 | Additional Export Formats (OBJ, PLY) | Planned |
| P1 | Preset Profiles (lithophane, terrain, logo relief) | Planned |
| P2 | Batch Processing (multiple images) | Planned |
| P2 | Channel-based Height (R/G/B/Alpha instead of luminance) | Planned |

## Success Metrics

- Time from landing page to first STL download < 2 minutes
- Works in Chrome, Firefox, and Safari without installation
- Mesh preview renders at < 3 seconds for default resolution (100px)
- Exported STL opens without errors in PrusaSlicer and Cura

## Constraints

- Browser-only: zero server infrastructure, zero cost to run
- No build step: deployable as a single static HTML file
- No CDN budget: all dependencies must be free public CDNs
- No auth/accounts: anonymous tool by design

## Non-Goals

- No cloud storage or user accounts
- No slicing or G-code generation (out of scope — use PrusaSlicer)
- No paid/premium tier in v1
- No mobile-native app (responsive web only)

---

Use `/requirements` to create detailed feature specifications for each item in the roadmap above.
