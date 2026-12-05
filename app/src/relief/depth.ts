/**
 * Turning a PHOTOGRAPH of a relief back into a height field.
 *
 * The naive rule "bright = high" is wrong for a photographed carving, because
 * brightness is not depth — it is shading. A flat, well-lit slab is bright but
 * has no height at all, and a single chiselled groove is bright on the wall
 * facing the light and dark on the wall facing away. Feeding that straight into
 * a displacement map gives every line a raised lip on one side and a trench on
 * the other, which is why the naive result reads as embossed foil rather than
 * carved stone.
 *
 * Two better readings live here:
 *
 *   carve  — undo the lighting, then treat what is left as material removed
 *            from a flat ground plane. Suits incised lines and sunk relief.
 *   shaded — treat brightness as a slope, not a height, and integrate those
 *            slopes back into a surface. Suits modelled relief, where the form
 *            is carried by smooth shading rather than by cut lines.
 */

export type HeightMode = "brightness" | "carve" | "shaded" | "photometric";

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Separable box blur, repeated to approximate a Gaussian. Edges clamp. */
export function boxBlur(
  src: Float32Array,
  w: number,
  h: number,
  radius: number,
  passes = 3
): Float32Array {
  if (radius < 1 || passes < 1) return Float32Array.from(src);
  let cur = Float32Array.from(src);
  const tmp = new Float32Array(cur.length);
  const win = radius * 2 + 1;

  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          sum += cur[row + Math.min(w - 1, Math.max(0, x + k))];
        }
        tmp[row + x] = sum / win;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          sum += tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x];
        }
        cur[y * w + x] = sum / win;
      }
    }
  }
  return cur;
}

/**
 * Stretch a field to 0..1 using percentiles rather than min/max, so one stray
 * specular highlight or one black crack cannot flatten everything else.
 */
export function autoLevels(f: Float32Array, loPct = 0.005, hiPct = 0.995) {
  const sorted = Float32Array.from(f).sort();
  const lo = sorted[Math.floor(sorted.length * loPct)];
  const hi = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * hiPct))];
  const span = hi - lo;
  if (span < 1e-6) {
    f.fill(0.5);
    return;
  }
  for (let i = 0; i < f.length; i++) f[i] = clamp01((f[i] - lo) / span);
}

/**
 * Remove the broad lighting gradient, keeping local contrast.
 *
 * Divides the image by a heavily blurred copy of itself. The blur is a model of
 * "how brightly is this REGION lit"; dividing it out leaves "how dark is this
 * pixel compared to its surroundings" — which, on a carving, is the chisel
 * work. This is what makes a flat lit slab read as flat instead of as a ramp.
 */
export function flattenLighting(
  lum: Float32Array,
  w: number,
  h: number,
  amount: number
): Float32Array {
  const a = clamp01(amount);
  const out = Float32Array.from(lum);
  if (a <= 0) return out;

  // Radius must be much larger than the chisel marks but smaller than the
  // lighting falloff, so a fixed fraction of the image works across sources.
  const radius = Math.max(2, Math.round(Math.min(w, h) * 0.14));
  const bg = boxBlur(lum, w, h, radius, 3);

  for (let i = 0; i < out.length; i++) {
    const b = Math.max(1e-3, bg[i]);
    // 0.5 re-centres the result on mid grey; without it the whole field
    // drifts with the average exposure.
    const flat = clamp01((lum[i] / b) * 0.5);
    out[i] = lum[i] * (1 - a) + flat * a;
  }
  autoLevels(out);
  return out;
}

/* ------------------------------------------------------------------ */
/* Carve                                                               */
/* ------------------------------------------------------------------ */

/**
 * Flat ground plane with material cut away where the image is dark.
 *
 * Returns 1 for untouched stone and less for cut material, so the top of the
 * model is a real plane and the marks go down into it.
 *
 * `threshold` sets how dark a pixel must be before any material is removed.
 * Without it, sensor noise and stone grain carve the whole surface into mush.
 */
export function carveField(
  flat: Float32Array,
  threshold: number,
  hardness: number
): Float32Array {
  const out = new Float32Array(flat.length);
  const t = clamp01(threshold);
  // Above ~1 the edges of a groove turn vertical; below, they slope gently.
  const gamma = Math.max(0.2, 2.2 - hardness * 2);

  for (let i = 0; i < flat.length; i++) {
    const darkness = 1 - flat[i];
    // Smoothstep from the threshold to full dark, so shallow grain stays flat
    // and the cut deepens smoothly instead of stepping.
    let d = (darkness - t) / Math.max(1e-6, 1 - t);
    d = clamp01(d);
    d = d * d * (3 - 2 * d);
    out[i] = 1 - Math.pow(d, gamma);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Shape from shading                                                  */
/* ------------------------------------------------------------------ */

function downsample(f: Float32Array, w: number, h: number) {
  const cw = Math.max(1, w >> 1);
  const ch = Math.max(1, h >> 1);
  const out = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const x0 = Math.min(w - 1, x * 2);
      const x1 = Math.min(w - 1, x * 2 + 1);
      const y0 = Math.min(h - 1, y * 2);
      const y1 = Math.min(h - 1, y * 2 + 1);
      out[y * cw + x] =
        (f[y0 * w + x0] + f[y0 * w + x1] + f[y1 * w + x0] + f[y1 * w + x1]) / 4;
    }
  }
  return { data: out, w: cw, h: ch };
}

function upsample(
  f: Float32Array,
  cw: number,
  ch: number,
  w: number,
  h: number
) {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(ch - 1, y >> 1);
    for (let x = 0; x < w; x++) {
      out[y * w + x] = f[fy * cw + Math.min(cw - 1, x >> 1)];
    }
  }
  return out;
}

/** Gauss-Seidel sweeps for Laplace(z) = div, with Neumann (mirrored) edges. */
function relax(
  z: Float32Array,
  div: Float32Array,
  w: number,
  h: number,
  iters: number
) {
  const omega = 1.7; // over-relaxation; plain Gauss-Seidel crawls at this size
  for (let it = 0; it < iters; it++) {
    for (let y = 0; y < h; y++) {
      const ym = (y > 0 ? y - 1 : 0) * w;
      const yp = (y < h - 1 ? y + 1 : h - 1) * w;
      const yc = y * w;
      for (let x = 0; x < w; x++) {
        const xm = x > 0 ? x - 1 : 0;
        const xp = x < w - 1 ? x + 1 : w - 1;
        const sum = z[yc + xm] + z[yc + xp] + z[ym + x] + z[yp + x];
        const target = (sum - div[yc + x]) * 0.25;
        z[yc + x] += omega * (target - z[yc + x]);
      }
    }
  }
}

/**
 * Solve Laplace(z) = div coarse-to-fine.
 *
 * A single-level solver needs thousands of sweeps because information crawls
 * one cell per sweep. Solving a small copy first and using it as the starting
 * guess carries the low-frequency shape down in a handful of passes.
 */
export function solvePoisson(div: Float32Array, w: number, h: number): Float32Array {
  if (w <= 8 || h <= 8) {
    const z = new Float32Array(w * h);
    relax(z, div, w, h, 400);
    return z;
  }
  const c = downsample(div, w, h);
  // Halving the spacing scales the discrete Laplacian by four.
  for (let i = 0; i < c.data.length; i++) c.data[i] *= 4;
  const coarse = solvePoisson(c.data, c.w, c.h);
  const z = upsample(coarse, c.w, c.h, w, h);
  relax(z, div, w, h, 24);
  return z;
}

/** Divergence of a gradient field, with the edges held flat. */
export function divergence(gx: Float32Array, gy: Float32Array, w: number, h: number) {
  const div = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const xm = x > 0 ? i - 1 : i;
      const xp = x < w - 1 ? i + 1 : i;
      const ym = y > 0 ? i - w : i;
      const yp = y < h - 1 ? i + w : i;
      div[i] = (gx[xp] - gx[xm]) * 0.5 + (gy[yp] - gy[ym]) * 0.5;
    }
  }
  return div;
}

/** Central-difference slopes of a height field. */
function slopes(z: Float32Array, w: number, h: number) {
  const zx = new Float32Array(w * h);
  const zy = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const xm = x > 0 ? i - 1 : i;
      const xp = x < w - 1 ? i + 1 : i;
      const ym = y > 0 ? i - w : i;
      const yp = y < h - 1 ? i + w : i;
      zx[i] = (z[xp] - z[xm]) * 0.5;
      zy[i] = (z[yp] - z[ym]) * 0.5;
    }
  }
  return { zx, zy };
}

/** Lambertian shading of a height field, as the solver models it. */
function shade(
  z: Float32Array,
  w: number,
  h: number,
  lx: number,
  ly: number,
  lz: number
) {
  const { zx, zy } = slopes(z, w, h);
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) {
    const len = Math.sqrt(1 + zx[i] * zx[i] + zy[i] * zy[i]);
    out[i] = (-zx[i] * lx - zy[i] * ly + lz) / len;
  }
  return out;
}

/** Least-squares a,b for a*pred + b ≈ obs. Absorbs albedo and exposure. */
function affineFit(pred: Float32Array, obs: Float32Array) {
  const n = pred.length;
  let sp = 0, so = 0, spp = 0, spo = 0;
  for (let i = 0; i < n; i++) {
    sp += pred[i];
    so += obs[i];
    spp += pred[i] * pred[i];
    spo += pred[i] * obs[i];
  }
  const den = n * spp - sp * sp;
  const a = Math.abs(den) < 1e-9 ? 1 : (n * spo - sp * so) / den;
  const b = (so - a * sp) / n;
  return { a: Math.abs(a) < 1e-6 ? 1e-6 : a, b };
}

/**
 * Recover a surface from its shading.
 *
 * For a matte surface lit from one side, brightness varies with how much the
 * surface tilts toward the light. So brightness is a reading of SLOPE, not of
 * height: brighter than average means tilting toward the light, darker means
 * tilting away. Adding those slopes up gives the surface back.
 *
 * Two things make a single pass insufficient, and both are handled here.
 *
 * First, one image gives only ONE number per pixel, while a surface has two
 * slopes. The first pass therefore has to assume the slope runs along the light
 * direction, which is wrong wherever the surface turns across the light.
 *
 * Second, real shading is not linear in slope — it divides by the normal's
 * length, so steep areas darken faster than a straight reading predicts.
 *
 * So after the first guess we render the surface we have, compare it with the
 * photograph, and feed the difference back as a correction. Each round fixes
 * part of what the straight-line assumption got wrong, and because the render
 * uses the FULL slope field, the cross-light component is recovered too.
 */
export function shapeFromShading(
  lum: Float32Array,
  w: number,
  h: number,
  lightAngle: number,
  iterations = 12
): Float32Array {
  // Elevation is not recoverable from one image, and the result is barely
  // sensitive to it, so assume a typical raking light.
  const elev = (50 * Math.PI) / 180;
  const lx = Math.cos(lightAngle) * Math.cos(elev);
  const ly = Math.sin(lightAngle) * Math.cos(elev);
  const lz = Math.sin(elev);
  const hyp = Math.hypot(lx, ly) || 1e-6;
  const ux = lx / hyp;
  const uy = ly / hyp;

  const sorted = Float32Array.from(lum).sort();
  const mid = sorted[sorted.length >> 1];

  // First guess: put all the slope along the light direction.
  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  for (let i = 0; i < lum.length; i++) {
    const sl = (mid - lum[i]) / hyp;
    gx[i] = sl * ux;
    gy[i] = sl * uy;
  }
  let z = solvePoisson(divergence(gx, gy, w, h), w, h);

  // Refine against the photograph.
  //
  // Each round is accepted only if it actually fits the photograph better.
  // Without that guard the step overshoots on strongly curved subjects — the
  // linearisation behind it assumes shallow slopes — and the result gets worse
  // the longer it runs.
  const corrX = new Float32Array(w * h);
  const corrY = new Float32Array(w * h);

  const fitError = (cand: Float32Array) => {
    const pred = shade(cand, w, h, lx, ly, lz);
    const { a, b } = affineFit(pred, lum);
    let err = 0;
    for (let i = 0; i < pred.length; i++) {
      const d = a * pred[i] + b - lum[i];
      err += d * d;
    }
    return err / pred.length;
  };

  let err = fitError(z);
  for (let it = 0; it < iterations; it++) {
    const pred = shade(z, w, h, lx, ly, lz);
    const { a, b } = affineFit(pred, lum);
    for (let i = 0; i < pred.length; i++) {
      const target = (lum[i] - b) / a;
      // Too bright in the photo means the surface should tilt further toward
      // the light, which means falling as we walk that way.
      const sl = -(target - pred[i]) / hyp;
      corrX[i] = sl * ux;
      corrY[i] = sl * uy;
    }
    const dz = solvePoisson(divergence(corrX, corrY, w, h), w, h);

    let accepted = false;
    for (let step = 0.6; step > 0.02; step *= 0.4) {
      const cand = new Float32Array(z.length);
      for (let i = 0; i < z.length; i++) cand[i] = z[i] + step * dz[i];
      const e = fitError(cand);
      if (e < err) {
        z = cand;
        err = e;
        accepted = true;
        break;
      }
    }
    if (!accepted) break; // converged, or the model cannot do better
  }

  const out = Float32Array.from(z);
  autoLevels(out);
  return out;
}

/**
 * A rough starting guess for the light direction, in radians.
 *
 * On a lit relief the image gradients tend to line up with the light: every
 * cut has a bright side and a dark side, and that step runs the same way
 * across the whole surface. The principal axis of the gradient scatter matrix
 * finds that line.
 *
 * Treat the result as a starting position for the slider, nothing more. Two
 * things put a hard limit on any automatic answer:
 *
 *   - The axis is ambiguous by 180 degrees, and so is the surface. A relief lit
 *     from the left is pixel-for-pixel identical to its own inverse lit from
 *     the right. No single photograph can tell those apart; this is the
 *     bas-relief ambiguity, and it is why the panel has a "flip in / out"
 *     button rather than a cleverer estimator.
 *   - A subject with strong structure of its own biases the scatter matrix
 *     toward that structure instead of toward the light.
 *
 * Measured against synthetic renders this lands within about 20 degrees
 * roughly half the time. A person looking at the photograph does better, which
 * is why the angle is a slider.
 */
export function estimateLightAngle(
  lum: Float32Array,
  w: number,
  h: number
): number {
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = (lum[i + 1] - lum[i - 1]) * 0.5;
      const gy = (lum[i + w] - lum[i - w]) * 0.5;
      sxx += gx * gx;
      sxy += gx * gy;
      syy += gy * gy;
    }
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);

  // Pick one of the two directions along that axis: shadows sit further from
  // mid grey than highlights do, so the darker tail points away from the light.
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  let third = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = (lum[i + 1] - lum[i - 1]) * 0.5;
      const gy = (lum[i + w] - lum[i - w]) * 0.5;
      const p = gx * ux + gy * uy;
      third += p * p * p;
    }
  }
  const a = third < 0 ? angle + Math.PI : angle;
  return ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
}

/* ------------------------------------------------------------------ */
/* Scale function — how the depth range is used                        */
/* ------------------------------------------------------------------ */

/**
 * Spread the height field evenly across its own range.
 *
 * This is the fix for a relief that comes out "too even". A photograph usually
 * bunches most of its pixels into a narrow band of tones — a stone surface is
 * mostly one grey — so a straight reading puts most of the model at one height
 * and leaves the depth range barely used.
 *
 * Histogram equalisation reassigns heights by RANK instead of by value: the
 * darkest tenth of the pixels gets the deepest tenth of the range whatever the
 * actual tones were. Detail that was squeezed into a few grey levels opens up.
 *
 * `amount` blends between the original and the equalised field, because full
 * equalisation also amplifies noise and can exaggerate a flat area into
 * texture. Partway is usually where it looks right.
 */
export function spreadDepth(f: Float32Array, amount: number): Float32Array {
  const a = clamp01(amount);
  const out = Float32Array.from(f);
  if (a <= 0) return out;

  const BINS = 512;
  const hist = new Float64Array(BINS);
  for (let i = 0; i < f.length; i++) {
    const b = Math.min(BINS - 1, Math.max(0, Math.round(clamp01(f[i]) * (BINS - 1))));
    hist[b]++;
  }

  // Cumulative distribution, normalised: cdf[b] is the fraction of the image
  // at or below bin b, which is exactly the height that bin should map to.
  const cdf = new Float64Array(BINS);
  let run = 0;
  for (let b = 0; b < BINS; b++) {
    run += hist[b];
    cdf[b] = run / f.length;
  }

  for (let i = 0; i < out.length; i++) {
    const v = clamp01(out[i]);
    const b = Math.min(BINS - 1, Math.max(0, Math.round(v * (BINS - 1))));
    out[i] = v * (1 - a) + cdf[b] * a;
  }
  return out;
}

/**
 * Bend the height field toward the deep end or the shallow end.
 *
 * `gamma` of 1 changes nothing. Above 1 pulls mid heights down, so mid-tones
 * cut deeper and the surface gains relief. Below 1 pushes them up, so only the
 * very darkest marks stay deep and the rest flattens out.
 *
 * Applied after spreading, because bending a bunched-up field just moves the
 * bunch — spreading has to open the range first for this to have anything to
 * work with.
 */
export function curveDepth(f: Float32Array, gamma: number): Float32Array {
  const g = Math.max(0.05, gamma);
  const out = Float32Array.from(f);
  if (Math.abs(g - 1) < 1e-4) return out;
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.pow(clamp01(out[i]), g);
  }
  return out;
}

/**
 * Stretch the field so its own darkest and brightest reach the full range.
 *
 * Runs before spreading. Without it a low-contrast photograph never reaches
 * either end of the depth range no matter what the height scale says.
 */
export function stretchDepth(f: Float32Array): Float32Array {
  const out = Float32Array.from(f);
  autoLevels(out);
  return out;
}

/* ------------------------------------------------------------------ */
/* Subject mask                                                        */
/* ------------------------------------------------------------------ */

/**
 * Separate the object from the background it was photographed against.
 *
 * A museum photograph is usually an object on a dark seamless backdrop. To a
 * height reader that backdrop is simply the darkest thing in the frame, so it
 * claims the deepest end of the range and everything on the object gets
 * squeezed into what is left. On the Amarna stele this was 27% of the frame:
 * more than a quarter of the available depth spent on empty space.
 *
 * Thresholding alone is not enough, because dark shadows inside the carving
 * would be cut out too. So the brightest connected region is taken as the
 * subject and holes inside it are filled back in — a shadow surrounded by
 * stone is still stone.
 */
export function buildSubjectMask(
  lum: Float32Array,
  w: number,
  h: number,
  threshold: number
): Uint8Array {
  const seed = new Uint8Array(w * h);
  for (let i = 0; i < seed.length; i++) seed[i] = lum[i] > threshold ? 1 : 0;

  // Largest 4-connected component, found iteratively — a recursive flood fill
  // overflows the stack on a full-resolution image.
  const label = new Int32Array(w * h).fill(-1);
  const stack = new Int32Array(w * h);
  let best = -1;
  let bestSize = 0;
  let next = 0;

  for (let s = 0; s < seed.length; s++) {
    if (!seed[s] || label[s] >= 0) continue;
    let sp = 0;
    let size = 0;
    stack[sp++] = s;
    label[s] = next;
    while (sp > 0) {
      const i = stack[--sp];
      size++;
      const x = i % w;
      const y = (i / w) | 0;
      if (x > 0 && seed[i - 1] && label[i - 1] < 0) { label[i - 1] = next; stack[sp++] = i - 1; }
      if (x < w - 1 && seed[i + 1] && label[i + 1] < 0) { label[i + 1] = next; stack[sp++] = i + 1; }
      if (y > 0 && seed[i - w] && label[i - w] < 0) { label[i - w] = next; stack[sp++] = i - w; }
      if (y < h - 1 && seed[i + w] && label[i + w] < 0) { label[i + w] = next; stack[sp++] = i + w; }
    }
    if (size > bestSize) { bestSize = size; best = next; }
    next++;
  }

  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = label[i] === best ? 1 : 0;

  // Fill holes: a dark pixel ringed by subject is a shadow in the carving, not
  // background. Several passes so larger shadows close from the edges inward.
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (mask[i]) continue;
        const n = mask[i - 1] + mask[i + 1] + mask[i - w] + mask[i + w];
        if (n >= 3) { mask[i] = 1; changed = true; }
      }
    }
    if (!changed) break;
  }
  return mask;
}

/** Fraction of the frame the mask keeps. */
export function maskCoverage(mask: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < mask.length; i++) n += mask[i];
  return n / mask.length;
}

/**
 * Stretch to full range using only the masked pixels to decide the ends, then
 * hold everything outside the mask at the base level.
 *
 * Gentler percentiles than autoLevels on purpose: a shape-from-shading field is
 * already smooth and continuous, and clipping its tails hard breaks the modelled
 * forms into fragments.
 */
export function levelsWithin(
  f: Float32Array,
  mask: Uint8Array | null,
  loPct = 0.02,
  hiPct = 0.98
): Float32Array {
  const vals: number[] = [];
  for (let i = 0; i < f.length; i++) if (!mask || mask[i]) vals.push(f[i]);
  if (!vals.length) return Float32Array.from(f);
  vals.sort((a, b) => a - b);
  const lo = vals[Math.floor(vals.length * loPct)];
  const hi = vals[Math.min(vals.length - 1, Math.floor(vals.length * hiPct))];
  const span = hi - lo;
  const out = new Float32Array(f.length);
  if (span < 1e-6) {
    for (let i = 0; i < f.length; i++) out[i] = !mask || mask[i] ? 0.5 : 0;
    return out;
  }
  for (let i = 0; i < f.length; i++) {
    out[i] = !mask || mask[i] ? clamp01((f[i] - lo) / span) : 0;
  }
  return out;
}

/** Histogram equalisation computed over the masked pixels only. */
export function spreadWithin(
  f: Float32Array,
  mask: Uint8Array | null,
  amount: number
): Float32Array {
  const a = clamp01(amount);
  const out = Float32Array.from(f);
  if (a <= 0) return out;

  const BINS = 512;
  const hist = new Float64Array(BINS);
  let n = 0;
  for (let i = 0; i < f.length; i++) {
    if (mask && !mask[i]) continue;
    hist[Math.min(BINS - 1, Math.max(0, Math.round(clamp01(f[i]) * (BINS - 1))))]++;
    n++;
  }
  if (!n) return out;
  const cdf = new Float64Array(BINS);
  let run = 0;
  for (let b = 0; b < BINS; b++) { run += hist[b]; cdf[b] = run / n; }

  for (let i = 0; i < out.length; i++) {
    if (mask && !mask[i]) { out[i] = 0; continue; }
    const v = clamp01(out[i]);
    const b = Math.min(BINS - 1, Math.max(0, Math.round(v * (BINS - 1))));
    out[i] = v * (1 - a) + cdf[b] * a;
  }
  return out;
}
