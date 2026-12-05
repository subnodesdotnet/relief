import { divergence, solvePoisson, autoLevels } from "./depth";

/**
 * Photometric stereo — real geometry from several photographs.
 *
 * One photograph cannot separate "this pixel is dark because the surface tilts
 * away from the light" from "this pixel is dark because the stone is darker
 * there". That ambiguity is why single-image shape-from-shading recovers the
 * chisel lines of a carving but not the modelled volume of its figures: on a
 * rough stone surface the grain is louder than the modelling.
 *
 * Take several photographs from ONE camera position and move only the light,
 * and the ambiguity disappears. The stone's own colour is the same in every
 * shot, so it cancels; the only thing that changed is the lighting, so every
 * difference between the shots is caused by the shape.
 *
 * For a matte surface each photograph obeys
 *
 *     I_i = albedo · (N · L_i)
 *
 * with N the surface normal and L_i the direction that light came from. Three
 * or more photographs give three or more equations for the three unknowns in
 * `albedo · N`, so every pixel can be solved directly by least squares. No
 * guessing, no integrability assumption, no bas-relief ambiguity.
 *
 * This is how carved surfaces are recorded in museums.
 */

export interface LightDirection {
  /** Compass direction the light came FROM, in degrees. */
  azimuth: number;
  /** Height of the light above the surface, in degrees. 0 = grazing. */
  elevation: number;
}

export interface NormalField {
  nx: Float32Array;
  ny: Float32Array;
  nz: Float32Array;
  albedo: Float32Array;
  /** Pixels where too few usable samples survived to solve. */
  unsolved: number;
}

export function lightVector(l: LightDirection): [number, number, number] {
  const a = (l.azimuth * Math.PI) / 180;
  const e = (l.elevation * Math.PI) / 180;
  const c = Math.cos(e);
  return [Math.cos(a) * c, Math.sin(a) * c, Math.sin(e)];
}

/**
 * Solve for the surface normal and albedo at every pixel.
 *
 * With four or more photographs the brightest and darkest sample at each pixel
 * are dropped. The darkest is usually a cast shadow and the brightest a
 * specular glint, and neither obeys the matte model — one shadowed pixel left
 * in will bend the normal badly. Three photographs leave nothing to spare, so
 * all three are used and shadows have to be avoided when shooting.
 */
export function solveNormals(
  images: Float32Array[],
  lights: LightDirection[],
  w: number,
  h: number
): NormalField {
  const n = images.length;
  if (n < 3) throw new Error("Photometric stereo needs at least 3 photographs.");
  if (lights.length !== n) throw new Error("Each photograph needs a light direction.");

  const L = lights.map(lightVector);
  const px = w * h;
  const nx = new Float32Array(px);
  const ny = new Float32Array(px);
  const nz = new Float32Array(px);
  const albedo = new Float32Array(px);
  let unsolved = 0;

  // Dropping two samples needs five to start with, or fewer than three are
  // left and the pixel cannot be solved at all.
  const drop = n >= 5;
  const vals = new Float64Array(n);
  const order = new Int32Array(n);

  for (let p = 0; p < px; p++) {
    for (let i = 0; i < n; i++) {
      vals[i] = images[i][p];
      order[i] = i;
    }

    let lo = -1;
    let hi = -1;
    if (drop) {
      let vmin = Infinity;
      let vmax = -Infinity;
      for (let i = 0; i < n; i++) {
        if (vals[i] < vmin) { vmin = vals[i]; lo = i; }
        if (vals[i] > vmax) { vmax = vals[i]; hi = i; }
      }
    }

    // Normal equations: A g = c, with A = sum L L^T and c = sum I L.
    let a00 = 0, a01 = 0, a02 = 0, a11 = 0, a12 = 0, a22 = 0;
    let c0 = 0, c1 = 0, c2 = 0;
    let used = 0;
    for (let i = 0; i < n; i++) {
      if (i === lo || i === hi) continue;
      const [lx, ly, lz] = L[i];
      const v = vals[i];
      a00 += lx * lx; a01 += lx * ly; a02 += lx * lz;
      a11 += ly * ly; a12 += ly * lz; a22 += lz * lz;
      c0 += v * lx; c1 += v * ly; c2 += v * lz;
      used++;
    }
    if (used < 3) { unsolved++; nz[p] = 1; continue; }

    // Analytic 3x3 inverse — faster than a general solver and this matrix is
    // the same for every pixel unless samples were dropped.
    const m00 = a11 * a22 - a12 * a12;
    const m01 = a02 * a12 - a01 * a22;
    const m02 = a01 * a12 - a02 * a11;
    const det = a00 * m00 + a01 * m01 + a02 * m02;
    if (Math.abs(det) < 1e-12) { unsolved++; nz[p] = 1; continue; }
    const inv = 1 / det;
    const m11 = a00 * a22 - a02 * a02;
    const m12 = a02 * a01 - a00 * a12;
    const m22 = a00 * a11 - a01 * a01;

    const gx = (m00 * c0 + m01 * c1 + m02 * c2) * inv;
    const gy = (m01 * c0 + m11 * c1 + m12 * c2) * inv;
    const gz = (m02 * c0 + m12 * c1 + m22 * c2) * inv;

    const len = Math.hypot(gx, gy, gz);
    albedo[p] = len;
    if (len < 1e-8) { nz[p] = 1; continue; }
    // Force the normal to face the camera: a surface we can photograph cannot
    // point away from it, and a sign flip here becomes a spike after integration.
    const sign = gz < 0 ? -1 : 1;
    nx[p] = (gx / len) * sign;
    ny[p] = (gy / len) * sign;
    nz[p] = (gz / len) * sign;
  }

  return { nx, ny, nz, albedo, unsolved };
}

/**
 * Turn a field of surface normals into heights.
 *
 * A normal says which way the surface tilts, so it gives the slope directly:
 * for a height field z, the normal is proportional to (-zx, -zy, 1), and
 * therefore zx = -nx/nz and zy = -ny/nz.
 *
 * Those measured slopes never quite agree with each other — noise means walking
 * to a point by two different routes gives two different heights. The Poisson
 * solve finds the single surface whose own slopes come closest to all of them
 * at once.
 *
 * `nz` is clamped away from zero because a surface turning to face edge-on
 * would otherwise demand an infinite slope.
 */
export function normalsToHeight(
  field: NormalField,
  w: number,
  h: number,
  mask?: Uint8Array | null
): Float32Array {
  const { nx, ny, nz } = field;
  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  const MIN_NZ = 0.05;

  for (let i = 0; i < gx.length; i++) {
    if (mask && !mask[i]) continue;
    const d = Math.max(MIN_NZ, nz[i]);
    gx[i] = -nx[i] / d;
    gy[i] = -ny[i] / d;
  }

  const z = solvePoisson(divergence(gx, gy, w, h), w, h);
  const out = Float32Array.from(z);
  autoLevels(out);
  if (mask) {
    for (let i = 0; i < out.length; i++) if (!mask[i]) out[i] = 0;
  }
  return out;
}

/**
 * A sensible ring of light directions for n shots.
 *
 * Evenly spaced around the compass at a raking elevation. Even spacing is what
 * makes the least-squares solve well conditioned: three lights bunched on one
 * side leave the surface's tilt across that direction barely constrained.
 */
export function defaultLights(n: number, elevation = 35): LightDirection[] {
  return Array.from({ length: n }, (_, i) => ({
    azimuth: (360 / n) * i,
    elevation,
  }));
}

/**
 * How well a set of light directions pins a surface down.
 *
 * The smallest singular value of the light matrix, scaled to 0..1. Near zero
 * means the lights are nearly coplanar or bunched and the normals will be
 * unreliable no matter how good the photographs are.
 */
export function lightQuality(lights: LightDirection[]): number {
  if (lights.length < 3) return 0;
  const L = lights.map(lightVector);
  let a00 = 0, a01 = 0, a02 = 0, a11 = 0, a12 = 0, a22 = 0;
  for (const [x, y, z] of L) {
    a00 += x * x; a01 += x * y; a02 += x * z;
    a11 += y * y; a12 += y * z; a22 += z * z;
  }
  // Smallest eigenvalue of the 3x3 symmetric matrix, by iteration on its
  // inverse-free characteristic polynomial via simple power iteration on
  // (trace·I − A), which converges to the smallest eigenvalue's direction.
  const tr = a00 + a11 + a22;
  let vx = 1, vy = 1, vz = 1;
  for (let it = 0; it < 64; it++) {
    const bx = tr * vx - (a00 * vx + a01 * vy + a02 * vz);
    const by = tr * vy - (a01 * vx + a11 * vy + a12 * vz);
    const bz = tr * vz - (a02 * vx + a12 * vy + a22 * vz);
    const len = Math.hypot(bx, by, bz) || 1;
    vx = bx / len; vy = by / len; vz = bz / len;
  }
  const ax = a00 * vx + a01 * vy + a02 * vz;
  const ay = a01 * vx + a11 * vy + a12 * vz;
  const az = a02 * vx + a12 * vy + a22 * vz;
  const smallest = ax * vx + ay * vy + az * vz;
  const largest = tr - smallest > 0 ? tr : 1;
  return Math.max(0, Math.min(1, (smallest / largest) * 3));
}
