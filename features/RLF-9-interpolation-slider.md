# RLF-9: Interpolation slider

## Status: In Review
**Created:** 2026-09-20

## Dependencies
- RLF-1 (Image-to-STL Converter)

## Context
Photographic sources carry sensor noise, and low-resolution sources carry hard
sample steps. Neither is always wanted, and neither was adjustable.

## User Stories
- As a maker, I want to control how much neighbouring heights blend so that I can choose between a crisp and a soft relief.

## Acceptance Criteria
- [x] An "Interpolation" slider runs 0–100%
- [x] 0% leaves the sampled heights untouched — hard steps, full detail
- [x] Higher values blend each sample with its neighbours, smoothing noise
- [x] The amount of softening looks the same at any resolution
- [x] The preview updates as the slider moves
- [x] The exported STL uses the same value as the preview

## Technical Notes
Implemented as a separable box blur over the height field, run twice. Two box
passes approximate a Gaussian, which is what makes the slider feel smooth
rather than boxy.

The slider maps onto a blur radius of `smoothing × resolution × 0.06`, so the
radius scales with the grid and the effect is resolution-independent.

Edges clamp to the border sample, so the outer rim keeps its own height instead
of fading toward zero.

The blur runs on heights only, not on colour — colour stays crisp in the preview.

## Out of Scope
- Choosing a different filter kernel
- Blurring the colour as well as the height
