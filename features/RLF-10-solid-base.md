# RLF-10: Solid watertight base

## Status: In Review
**Created:** 2026-09-20

## Dependencies
- RLF-1 (Image-to-STL Converter)

## Context
The exported STL was **not a solid**. It was a single displaced surface: a top
skin with no sides and no bottom. `baseThickness` added a constant offset to
every vertex, so it only lifted that skin into the air. It never created
material underneath.

An open shell is not reliably printable. Slicers have to guess where "inside"
is, and different slicers guess differently.

## User Stories
- As a maker, I want the STL to be a closed solid so that any slicer prints it the same way.
- As a maker, I want base thickness to add real material under the relief so that the print has a floor.

## Acceptance Criteria
- [x] The mesh is closed: a top surface, four outer walls down to z = 0, and a flat bottom
- [x] Every face is wound so its normal points **out** of the solid
- [x] `baseThickness` is the material under the **lowest** point, not an offset
- [x] Raising base thickness by 1 adds exactly one slab of volume (checked numerically)
- [x] A completely flat image still produces a solid slab, not a flat sheet
- [x] Works in both smooth and pixel mode
- [x] Smooth mode is a single manifold shell (each edge shared by exactly two triangles)
- [x] Verified by an automated test: `npm run test:mesh`
- [ ] Confirmed by a real slicer import

## Technical Notes
The bottom is a full grid matching the top, not one big rectangle. A single
rectangle would leave T-junctions where the wall vertices meet its edge, which
some slicers treat as a hole.

`npm run test:mesh` runs 148 checks across both modes, five height fields and
four grid sizes. It verifies three things:
1. **Watertight** — every directed edge is balanced by an edge running the other way.
2. **Outward normals** — the signed volume (divergence theorem) is positive.
3. **Real material** — volume grows with base thickness by exactly the slab amount.

A pure lift would leave the volume unchanged. That check is what proves the
base is real.

## Out of Scope
- Hollowing the base to save material
- A raised rim or frame around the relief
