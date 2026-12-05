# How to photograph a carving for Relief

Written for: whoever is holding the camera.

Photometric stereo works because **only the light changes between shots**. The
stone's colour, the grain, the dust — all identical in every frame, so they
cancel out. Everything that differs between the photographs was caused by the
shape.

That gives you one rule that matters more than all the others:

> **The camera must not move. The light must.**

---

## What you need

- A camera or phone
- Something to hold it still: a tripod, a clamp, a stack of books
- One movable light: a desk lamp, a torch, a phone torch
- 10 minutes

You do **not** need a good camera, a colour chart, or a light meter.

---

## The shoot

**1. Lock the camera down.**
Square on to the surface, as close to perpendicular as you can get. Once it is
set, do not touch it again — not to zoom, not to refocus.

**2. Turn off every other light.**
Overhead lights, windows, screens. Any light that stays the same between shots
is light the maths cannot cancel. Work at night or close the curtains.

**3. Fix the exposure.**
On a phone: tap and hold to lock AE/AF. On a camera: manual mode, fixed ISO,
fixed shutter, fixed aperture. If the camera re-meters between shots it will
brighten the dark ones and the solve will read that as shape.

**4. Take one shot per light position.**

Move the lamp around the object like the hours on a clock face, keeping it
roughly the same height and the same distance each time:

```
            12 o'clock
                 ·
      10 ·               · 2
                 ▣            ▣ = the carving
       8 ·               · 4
                 ·
             6 o'clock
```

- **Minimum: 3 shots**, evenly spread. 12, 4 and 8 o'clock.
- **Better: 6 shots**, every 2 hours.
- **8 is plenty.** More than that adds little.

**5. Keep the lamp low.**
About **30–40° above the surface**. Low, raking light is what makes shallow
carving readable. Straight-on light flattens everything.

---

## What ruins a capture

| Mistake | What happens |
|---|---|
| Camera moved | The solver is told two different points are the same point. Result is mush. |
| Auto-exposure left on | Brightness changes get read as shape. |
| Another light left on | That light does not cancel, so it bends every normal. |
| All lamps on one side | The surface is barely constrained across that direction. The app scores this and will warn you. |
| Lamp too close on a big object | The light direction is no longer the same across the frame. Back it off. |
| Shiny wet surface | Highlights break the matte model. Shoot dry and matte. |

---

## Shadows

A cast shadow does not obey the model. With **5 or more shots** Relief throws
away the darkest and brightest sample at each pixel automatically, which
removes most shadow and glint damage. Tested: one badly shadowed shot in five
costs about 0.05 of accuracy.

With 3 or 4 shots there is nothing to spare — every sample is needed — so avoid
deep cast shadows when shooting.

---

## In the app

1. Drag **all** the photographs in at once.
2. Relief sorts them by filename and spreads the lights evenly around the
   compass as a first guess.
3. Set each photo's slider to the side **its** light came from. Roughly is fine.
4. Set **Lamp height** to about where you held it.

The order only matters because it seeds the guess. What matters is that each
photo ends up labelled with the direction its own light came from.

---

## How much better is it?

Measured against a known surface with heavy grain painted on it:

| Method | Match with the true shape |
|---|---|
| One photograph, shape from shading | **0.50** |
| Photometric, 3 photographs | **0.97** |
| Photometric, 5 photographs | **0.98** |

Adding grain to the test surface changed the photometric result by **0.000**.
That is the whole point: the grain cancels.

Run `cd app && npm run test:photometric` to reproduce those numbers.
