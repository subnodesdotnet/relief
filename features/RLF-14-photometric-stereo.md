# RLF-14: Photometric stereo

## Status: In Review
**Created:** 2026-09-26

## Dependencies
- RLF-13 (Background mask, and the limit of one photograph)

## Context

RLF-13 established, with the owner's own reference image, that single-image
shape-from-shading recovers the incised lines of a carving but not the modelled
volume of its figures. On rough stone the grain is a louder signal than the
modelling, so the integration is dominated by edges.

The owner chose to shoot their own photographs rather than accept a stylised
result.

## The idea

One photograph cannot separate "dark because the surface tilts away" from "dark
because the stone is darker there". Several photographs from **one camera
position with only the light moved** can: the stone's colour is identical in
every frame and cancels, so every difference between frames is caused by shape.

For a matte surface each photograph obeys `I = albedo · (N · L)`. Three or more
photographs give three or more equations for the three unknowns in `albedo · N`,
so every pixel is solved directly by least squares — no guessing, no
integrability assumption, and no bas-relief ambiguity.

## User Stories
- As a maker with access to the object, I want to photograph it under several lights and get real geometry rather than an interpretation.

## Acceptance Criteria
- [x] Dropping 3 or more images in at once starts a photometric capture
- [x] Files are sorted by name and lights spread evenly around the compass as a first guess
- [x] Each photo gets its own light-direction slider, with a thumbnail and its filename
- [x] One shared "Lamp height" control, because the lamp keeps roughly one height in practice
- [x] Photos may differ in pixel size; all are resampled to the working grid
- [x] Individual shots can be removed; dropping below 3 falls back to Shaded rather than failing silently
- [x] Fewer than 3 photographs is refused with a message that says what to do
- [x] With 5+ shots the brightest and darkest sample per pixel are discarded, removing most glint and cast shadow
- [x] Normals are forced to face the camera, so a sign flip cannot become a spike
- [x] Albedo is recovered as its own channel — verified at 0.999 correlation with the painted-on grain
- [x] `lightQuality` scores a light set; a ring scores 0.99, three lights bunched within 20° score 0.04
- [x] Background mask applies, so the backdrop stays flat

## Measured results

Against a known surface with heavy grain painted on it, `npm run test:photometric`:

| Method | Correlation with truth |
|---|---|
| One photograph, shape from shading | 0.50 |
| Photometric, 3 lights | 0.97 |
| Photometric, 4 lights | 0.97 |
| Photometric, 5 lights | 0.98 |
| Photometric, 8 lights | 0.97 |

Grain changes the photometric result by **0.000** (0.972 plain, 0.972 grainy).
One badly shadowed shot in five costs 0.05.

## Bug the test caught

The first version dropped the brightest and darkest sample whenever there were
4 or more photographs. With exactly 4 that leaves 2 equations for 3 unknowns, so
every pixel failed to solve and the output was empty — correlation 0.000, while
3 and 6 lights both worked. The threshold is now 5.

## Out of Scope
- Estimating the light directions automatically (uncalibrated photometric stereo carries a generalised bas-relief ambiguity of its own)
- Aligning photographs taken from slightly different positions
- Modelling specular surfaces properly, beyond discarding the brightest sample

## Documentation

`docs/SHOOTING-GUIDE.md` — written for whoever holds the camera.
