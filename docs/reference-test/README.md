# Reference test — Amarna house-altar stele

The owner's actual reference, finally located at `~/Desktop/kalkstein-stele.jpg`
on 26 September. Egyptian **sunk relief**, limestone, Akhenaten and Nefertiti
under the Aten, c. 1345 BC.

Every image here is the height field produced by one mode, then **re-lit from a
raking light** so it can be judged as a relief rather than as a grey picture.

| File | What it shows |
|---|---|
| `reference-kalkstein-stele.jpg` | the photograph |
| `0-source.png` | its luminance, 420px |
| `1-brightness-mode.png` | Brightness mode |
| `2-carve-mode.png` | Carve mode |
| `3-shaded-mode.png` | Shaded mode, no mask |
| `4-shaded-plus-mask.png` | Shaded mode with the background mask |

## What the test established

**1. A quarter of the frame was wasted.** 26.7% of the pixels sit below 0.10
luminance — the black museum backdrop. Being the darkest thing in the frame, it
claimed the deepest end of the depth range and squeezed the entire stele into
what was left. The 25th percentile of the whole image is 0.06.

Fixed: `buildSubjectMask` keeps the largest bright connected region, fills
shadow holes inside it, and holds everything outside flat at the base. On this
image it keeps 72.6% as subject.

**2. Spread was shattering Shaded mode.** Histogram equalisation is built for a
field that bunches. A shape-from-shading field is already smooth and
continuous, so equalising it broke the modelled forms into fragments.

Fixed: `spread` now defaults to 0, and selecting Shaded mode forces it to 0.

**3. Carve mode traces outlines, not volumes.** Carve cuts where the image is
dark. On a photograph, dark means the shadow line at the edge of a cut — so it
carves a groove along every edge and leaves the figure itself flat. The result
reads as a rubbing or embossed foil, which is exactly the owner's complaint.
Carve suits genuinely incised line work, not modelled relief.

**4. The honest limit.** Shaded mode recovers the incised lines as trenches but
does NOT recover the modelled volume of the figures. On this photograph the
strongest signal by far is the sharp shadow-and-highlight pair at each cut
edge; the gentle shading across a figure's body, which is what carries the
modelling, is weaker than the limestone's own grain. So the integration is
dominated by edges and the output is close to an extruded edge map.

Smoothing the field first (radius 2, 4 and 7 were tried) does not recover the
volumes. The information is not being extracted, and no amount of downstream
filtering puts it back.

**This is a real limit of single-image shape-from-shading on a textured stone
surface, not a tuning problem.** Getting a true facsimile needs more than one
photograph — see the note on photometric stereo in `features/RLF-13`.
