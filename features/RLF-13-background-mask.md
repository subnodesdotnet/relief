# RLF-13: Background mask, and the limit of one photograph

## Status: In Review
**Created:** 2026-09-26

## Dependencies
- RLF-11 (Shading-aware depth modes)
- RLF-12 (Scale function)

## Context

Owner: *"not happy. it does not look anything like the real relief."*

This is the third round of changes made without the reference image. On
26 September it was found on the owner's own Desktop as `kalkstein-stele.jpg`:
the Amarna house-altar stele, Egyptian sunk relief, limestone, c. 1345 BC.

With the image in hand the pipeline was run against it and the output re-lit
from a raking light so it could be judged as a relief. See
`docs/reference-test/`.

## What the image showed

- **26.7% of the frame is black museum backdrop.** As the darkest thing present
  it took the deepest end of the depth range; the stele was compressed into
  what remained. The whole image's 25th percentile is 0.06.
- **Spread was breaking Shaded mode.** Equalisation is for fields that bunch. A
  shape-from-shading field is smooth, and equalising it fragmented the forms.
- **Carve traces outlines, not volumes.** It cuts where dark; on a photograph
  dark is the shadow line at a cut edge. So it grooves every edge and leaves the
  figure flat — a rubbing, which is what the owner was seeing.

## User Stories
- As a maker working from a museum photograph, I want the backdrop ignored so that the whole depth range goes to the object.

## Acceptance Criteria
- [x] "Ignore background" toggle, on by default
- [x] "Background is darker than" threshold slider, 0–60%
- [x] Largest bright connected region is taken as the subject; shadow holes inside it are filled back in
- [x] Everything outside the mask is held flat at the base
- [x] Stretch and Spread compute their levels over the subject only
- [x] The panel reports the kept fraction — 72.6% on the reference image
- [x] Spread defaults to 0, and selecting Shaded mode forces it to 0
- [x] All four test suites still pass

## The limit, stated plainly

Shaded mode recovers the incised lines as trenches. It does **not** recover the
modelled volume of the figures.

On this photograph the strongest signal is the sharp shadow-and-highlight pair
at each cut edge. The gentle shading across a figure's body — the thing that
carries the modelling — is weaker than the limestone's own grain. The
integration is therefore dominated by edges, and the output approximates an
extruded edge map. Pre-smoothing at radius 2, 4 and 7 was tried; it removes
detail without returning volume, because the volume was never extracted.

**This is a limit of single-image shape-from-shading on a textured stone
surface, not a tuning problem.** No further adjustment of the existing controls
will close it.

## The realistic route to a facsimile: photometric stereo

Three or more photographs of the same object from the same camera position,
each lit from a different direction, determine the true surface normal at every
pixel. Texture and albedo cancel out, because only the lighting changes between
shots. Integrating those normals gives real geometry.

This is the standard technique for recording carved surfaces in museums, and it
is well within reach for this app: the maths is close to what `shapeFromShading`
already does, minus the guessing. It needs access to the physical object, or a
published multi-light capture of it.

Proposed as **RLF-14**, not started.

## Out of Scope
- Learned monocular depth estimation (a large model, poor fit for a static page)
- Manual depth painting
