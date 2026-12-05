# RLF-8: Pixel extrude mode

## Status: In Review
**Created:** 2026-09-20

## Dependencies
- RLF-10 (Solid watertight base) — shares the mesh builder

## Context
Smooth mode interpolates between samples, so individual pixels disappear into a
continuous surface. Some work wants the opposite: every pixel as a real,
visible block.

## User Stories
- As a designer, I want each pixel extruded as its own column so that the image reads as pixels in the print.

## Acceptance Criteria
- [x] A "Shape" toggle switches between **Smooth** and **Pixels**
- [x] In pixel mode each sample becomes a square column with a flat top and vertical sides
- [x] Pixel mode samples the image with nearest-neighbour, so the browser does not average the pixels away before they are extruded
- [x] The result is watertight and printable (see RLF-10)
- [x] Resolution is capped lower in pixel mode (140 vs 200), because each sample costs 12 triangles instead of 2
- [x] Switching mode pulls an out-of-range resolution down instead of leaving it invalid
- [x] The panel shows the live triangle count and warns above 400,000

## Technical Notes
Each column is emitted as a **complete closed box** — top, bottom and four
full-height sides.

The cheaper approach, emitting only the step between neighbours of different
height, is not watertight: at every corner where four columns of different
heights meet, the step quads are perpendicular and their vertical edges never
pair up, leaving a vertical slit. The mesh test caught exactly this.

Full-height sides mean neighbouring boxes share coincident faces. That is what
a union of solids looks like and is what slicers expect.

## Out of Scope
- Merging coplanar faces to shrink the triangle count
