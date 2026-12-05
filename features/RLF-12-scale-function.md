# RLF-12: Scale function and a usable height slider

## Status: In Review
**Created:** 2026-09-23

## Dependencies
- RLF-11 (Shading-aware depth modes)

## Context

Reported by the owner: *"the relief is still way too even. I'm hoping that
scaling the image helps. also the height scale should be finer in the 0.0 – 0.2
range."*

Two separate causes, and the second one explains the first.

**The height slider was mis-scaled.** The mesh is normalised to **1 unit wide**,
so height scale is a *ratio to the model's width*. The slider ran 0–20 linearly
with a default of 5 — a relief five times deeper than the piece is wide.
Everything usable sat in the bottom **1%** of the travel, at values the slider
could not even resolve. Base thickness had the same fault: it defaulted to 1,
twelve times the relief it sat under.

**The height field bunches.** A photograph of stone is mostly one grey. Even
after stretching the extremes to the full range, nearly every pixel still lands
in a narrow band in the middle, so most of the depth range goes unused and the
model reads as one flat plateau. Stretching cannot fix this — it only moves the
two end points.

## User Stories
- As a maker, I want fine control over shallow reliefs so that I can set a depth of a few percent of the width.
- As a maker, I want the mid-tones of my photograph to occupy real depth so that the relief is not a flat plateau with a few deep marks.

## Acceptance Criteria

**Scale function** (new group, placed above height scale)
- [x] "Use full range" toggle — stretches the field's own extremes to the ends of the range
- [x] "Spread" slider 0–100% — histogram equalisation, giving equal depth to equal numbers of pixels
- [x] "Depth curve" slider 0.25–4 — gamma; above 1 cuts mid-tones deeper, below 1 flattens them
- [x] Applied in the order stretch → spread → curve, so the range is opened before it is redistributed and bent
- [x] Verified: on a bunched field, spread raises the spread 6× (sd 0.047 → 0.289) and range coverage 25% → 100%
- [x] Verified: stretch alone leaves coverage at 25% — it genuinely cannot fix bunching
- [x] Verified: 50% lands between off and full; 0% is an exact no-op
- [x] Verified: gamma 1 is identity and both ends stay pinned at 0 and 1

**Height slider**
- [x] Logarithmic, 0 to 4, with 0 reachable exactly
- [x] The 0.0–0.2 range now gets **61%** of the travel, against 1% before
- [x] One slider step near 0.08 moves the value by 0.0006 — a real increment, not a jump
- [x] Round-trips exactly at 0.005, 0.02, 0.08, 0.2, 1 and 4
- [x] Value display adapts its precision, so 0.0800 does not read as "0.1"
- [x] The hint states the value as a percentage of the model's width
- [x] Default changed 5 → **0.08**; base thickness default 1 → **0.02**, range 0–5 → 0–1

## Out of Scope
- Expressing depth in millimetres (needs a physical size for the model, which the app does not ask for)
- A visible histogram of the depth field
- Per-channel or masked depth adjustment

## Technical Notes

`spreadDepth` builds a 512-bin histogram, integrates it to a CDF, and remaps
each height by its rank rather than its value. The `amount` parameter blends
with the original, because full equalisation also amplifies sensor noise and can
turn a genuinely flat area into texture.

`sliderToHeight` / `heightToSlider` in `store.ts` map slider position to value
as `HEIGHT_MIN · (HEIGHT_MAX/HEIGHT_MIN)^t` with `HEIGHT_MIN = 0.002` and
`HEIGHT_MAX = 4`. `t = 0` returns exactly 0.

Order matters and is asserted in the spec above: bending a bunched field only
moves the bunch, so gamma is useless until spread has opened the range.

Tests: `npm run test:scale` — 21 checks.

## Note on defaults

Changing the height-scale and base-thickness defaults changes what a fresh
upload looks like. This is deliberate: the old defaults were outside any usable
range, which is what made every result look wrong.
