# RLF-11: Shading-aware depth modes (Carve + Shaded)

## Status: In Review
**Created:** 2026-09-20

## Dependencies
- RLF-10 (Solid watertight base)

## Context

Reported by the owner: the tool was technically correct but unusable for its
actual purpose — reproducing a stone relief carved roughly 4000 years ago.

The cause is that brightness is not depth. On a **photograph of a carving**,
brightness is shading:

- A flat, well-lit slab is bright but has no height at all, so `bright = high`
  lifts the untouched ground plane into a dome.
- A single chiselled groove is bright on the wall facing the light and dark on
  the wall facing away. Fed straight into a displacement map, every line gets a
  raised lip on one side and a trench on the other.

The result reads as embossed foil, not carved stone.

The owner's two sentences name both halves of the fix:
1. *"every darker pixel was chiselled out of the ground plane"* — the surface
   should start flat and have material **removed**, not built up.
2. *"look at how the light is cast onto the object, it tells you how the carving
   is made up"* — the lighting must be **interpreted**, not taken literally.

## User Stories
- As a maker copying a stone relief, I want untouched stone to stay a flat plane so that only the chisel marks appear in the model.
- As a maker, I want the tool to account for the direction the light came from so that a photograph is read as geometry rather than as brightness.

## Acceptance Criteria

A "Read image as" control offers three readings. Existing controls all still apply.

**Brightness** (unchanged, now labelled honestly)
- [x] Bright is high, dark is low — correct for a real height map, wrong for a photo

**Carve**
- [x] Divides out the lighting gradient, so a lit flat slab reads as flat
- [x] Cuts dark marks **down** from a flat top plane
- [x] "Flatten light" slider, 0–100%
- [x] "Cut threshold" slider — how dark before material is removed, so stone grain does not carve the whole surface
- [x] "Edge hardness" slider — sloped to near-vertical groove walls
- [x] Verified: on a lit slab with incised lines, the untouched stone comes back as one plane (spread 0.04 of full range, mean 0.98) while grooves cut to 0.03
- [x] Verified: with flattening off, the same slab's spread is 3.7× worse — the flattening is what does the work

**Shaded** (shape from shading)
- [x] Reads brightness as slope, then rebuilds the surface from those slopes
- [x] "Light from" slider, 0–359°, with a starting guess read off the image
- [x] "Flip in / out" button
- [x] Verified by round-trip: render a known relief, reconstruct it, compare
- [x] Beats brightness mode on every test shape by a wide margin (0.30–0.66 correlation vs 0.00–0.12)
- [ ] Tuned against the owner's actual reference image — **not yet supplied**

## Known limits — stated, not hidden

Single-image shape from shading cannot be exact, and no amount of tuning changes
that:

- **The bas-relief ambiguity.** A relief lit from the left is pixel-for-pixel
  identical to its own inverse lit from the right. One photograph cannot tell
  them apart. This is why there is a flip button instead of a cleverer
  estimator.
- **One equation, two unknowns.** Each pixel gives one brightness; a surface has
  two slopes. The gap is filled by assuming the slope runs along the light, then
  correcting by re-rendering.
- Measured correlation against known ground truth is 0.29–0.85 depending on the
  subject and light angle, against 0.00–0.12 for brightness mode. Relief depth
  barely affects this, so it is the ambiguity, not a shallow-slope limit.
- The automatic light-angle guess lands within ~20° about half the time on
  synthetic renders. It is a starting position for the slider, nothing more.

**For a carved stone relief, Carve mode is the one to reach for.** Shaded mode
suits modelled relief, where form is carried by smooth shading rather than by
cut lines.

## Technical Notes

`src/relief/depth.ts` holds the readings. The pipeline is now:

```
image → luminance → readDepth(mode) → 0..1 field → interpolation blur → mesh
```

Only `readDepth` differs per mode, so smoothing, base, walls and STL export are
shared.

- **Flattening** divides the image by a heavily blurred copy of itself (radius
  14% of the short side). The blur models "how brightly is this region lit";
  dividing it out leaves local contrast — the chisel work.
- **Carve** maps darkness through a threshold and a smoothstep, returning 1 for
  untouched stone, so the model's top is a real plane.
- **Shaded** builds a gradient field along the light direction, integrates it
  with a Poisson solve (multi-resolution Gauss-Seidel with over-relaxation),
  then refines: render the current surface, compare with the photo, feed the
  difference back. Each step is accepted only if it fits the photo better —
  without that guard the step overshoots on curved subjects and the result gets
  worse the longer it runs.

## Out of Scope
- Multiple light sources
- Recovering colour or albedo separately from shading
- Photometric stereo (needs several photos under different lights)
