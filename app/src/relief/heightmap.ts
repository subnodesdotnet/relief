import {
  type HeightMode,
  flattenLighting,
  carveField,
  shapeFromShading,
  estimateLightAngle,
  spreadDepth,
  curveDepth,
  stretchDepth,
  buildSubjectMask,
  maskCoverage,
  levelsWithin,
  spreadWithin,
} from "./depth";

export type { HeightMode };

import {
  solveNormals,
  normalsToHeight,
  type LightDirection,
} from "./photometric";

export type ReliefMode = "smooth" | "pixels";

export interface HeightmapOpts {
  heightScale: number;
  resolution: number;
  /** Solid material below the lowest point of the relief. */
  baseThickness: number;
  invertHeight: boolean;
  /** "smooth" = displaced grid. "pixels" = one flat-topped column per sample. */
  mode: ReliefMode;
  /** How the image is read as depth. See depth.ts. */
  heightMode: HeightMode;
  /** carve mode: 0..1, how much of the lighting gradient to divide out. */
  flattenAmount: number;
  /** carve mode: 0..1, how dark before any material is removed. */
  carveThreshold: number;
  /** carve mode: 0..1, 1 gives near-vertical groove walls. */
  carveHardness: number;
  /** shaded mode: direction the light comes from, in radians. */
  lightAngle: number;
  /** Stretch the field so its own extremes reach the full depth range. */
  stretch: boolean;
  /** 0..1 blend toward a histogram-equalised field. Fixes a flat relief. */
  spread: number;
  /** Above 1 deepens the mid heights, below 1 flattens them. 1 = off. */
  gamma: number;
  /** Drop the dark backdrop a photographed object was shot against. */
  maskBackground: boolean;
  /** Luminance below this counts as backdrop, 0..1. */
  backgroundThreshold: number;
  /** Photometric mode: one entry per photograph, all from one camera position. */
  shots?: { url: string; azimuth: number }[];
  /** Photometric mode: how high the lamp was, shared by every shot. */
  lightElevation: number;
  /** 0 = raw samples (hard pixel steps). 1 = heavily blurred height field. */
  smoothing: number;
}

export interface HeightmapResult {
  positions: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  /** Grid columns sampled from the image. */
  width: number;
  /** Grid rows sampled from the image. */
  height: number;
  triangleCount: number;
  /** Fraction of the frame kept as subject, or 1 when masking is off. */
  subjectCoverage: number;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = url;
  });
}

/**
 * Separable box blur over the height field, run `passes` times.
 *
 * Repeated box blurs approximate a Gaussian, which is what makes the
 * interpolation slider feel smooth rather than boxy. `radius` is in grid cells.
 */
function blurHeights(
  src: Float32Array,
  w: number,
  h: number,
  radius: number,
  passes: number
): Float32Array {
  if (radius < 1 || passes < 1) return src;

  let cur = Float32Array.from(src);
  const tmp = new Float32Array(cur.length);
  const window = radius * 2 + 1;

  for (let p = 0; p < passes; p++) {
    // Horizontal pass: cur -> tmp
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          // Clamp at the edges so the border keeps its own height instead of
          // fading toward zero.
          const sx = Math.min(w - 1, Math.max(0, x + k));
          sum += cur[row + sx];
        }
        tmp[row + x] = sum / window;
      }
    }
    // Vertical pass: tmp -> cur
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const sy = Math.min(h - 1, Math.max(0, y + k));
          sum += tmp[sy * w + x];
        }
        cur[y * w + x] = sum / window;
      }
    }
  }

  return cur;
}

/**
 * Writes triangles into pre-allocated buffers.
 *
 * Quads are emitted as two triangles (p0,p1,p2) and (p0,p2,p3), so the caller
 * controls the winding — and therefore which way each face points — by the
 * order it passes the corners. Every face here is wound so its normal points
 * out of the solid, which is what a slicer needs to tell inside from outside.
 */
class MeshBuilder {
  positions: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  private vCount = 0;
  private iCount = 0;

  constructor(maxTriangles: number) {
    // Worst case every triangle brings 3 fresh vertices.
    const maxVerts = maxTriangles * 3;
    this.positions = new Float32Array(maxVerts * 3);
    this.colors = new Float32Array(maxVerts * 3);
    this.indices = new Uint32Array(maxTriangles * 3);
  }

  vertex(x: number, y: number, z: number, r: number, g: number, b: number) {
    const i = this.vCount * 3;
    this.positions[i] = x;
    this.positions[i + 1] = y;
    this.positions[i + 2] = z;
    this.colors[i] = r;
    this.colors[i + 1] = g;
    this.colors[i + 2] = b;
    return this.vCount++;
  }

  tri(a: number, b: number, c: number) {
    this.indices[this.iCount++] = a;
    this.indices[this.iCount++] = b;
    this.indices[this.iCount++] = c;
  }

  /** Four corners in order; normal follows the right-hand rule. */
  quad(a: number, b: number, c: number, d: number) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  get triangleCount() {
    return this.iCount / 3;
  }

  finish(): Pick<HeightmapResult, "positions" | "colors" | "indices"> {
    return {
      positions: this.positions.subarray(0, this.vCount * 3),
      colors: this.colors.subarray(0, this.vCount * 3),
      indices: this.indices.subarray(0, this.iCount),
    };
  }
}

const BOTTOM_COLOR: [number, number, number] = [0.45, 0.45, 0.48];

/**
 * Build a closed, printable relief from an image.
 *
 * The mesh is a solid: a top surface, four outer walls dropping to z = 0, and
 * a flat bottom. `baseThickness` is the material under the lowest point, so it
 * is a real base — not just an offset that lifts the model into the air.
 *
 * Z is up. The caller rotates the mesh for display; the STL keeps Z up, which
 * is what slicers expect.
 */
export async function buildHeightmap(
  imageUrl: string,
  opts: HeightmapOpts
): Promise<HeightmapResult> {
  const img = await loadImage(imageUrl);
  const aspect = img.naturalHeight / img.naturalWidth;

  const gridW = Math.max(2, Math.round(opts.resolution));
  const gridH = Math.max(2, Math.round(opts.resolution * aspect));

  const canvas = document.createElement("canvas");
  canvas.width = gridW;
  canvas.height = gridH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D context unavailable");

  // In pixel mode the point is to see the individual samples, so downscale with
  // nearest-neighbour instead of letting the browser average them away.
  ctx.imageSmoothingEnabled = opts.mode !== "pixels";
  ctx.drawImage(img, 0, 0, gridW, gridH);
  const pixels = ctx.getImageData(0, 0, gridW, gridH).data;

  const cells = gridW * gridH;
  const lum = new Float32Array(cells);
  const rgb = new Float32Array(cells * 3);

  for (let i = 0; i < cells; i++) {
    const px = i * 4;
    const r = pixels[px] / 255;
    const g = pixels[px + 1] / 255;
    const b = pixels[px + 2] / 255;
    // Rec. 601 luma: matches how bright the eye judges each channel.
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
  }

  // A photographed object usually sits on a dark backdrop. Left in, that
  // backdrop is the darkest thing in the frame and claims the deepest end of
  // the range, squeezing the object into what is left.
  const mask = opts.maskBackground
    ? buildSubjectMask(lum, gridW, gridH, opts.backgroundThreshold)
    : null;
  const subjectCoverage = mask ? maskCoverage(mask) : 1;

  // Photometric stereo needs every photograph, so it cannot go through
  // readDepth, which only ever sees one.
  let rawHeights: Float32Array;
  if (opts.heightMode === "photometric") {
    const shots = opts.shots ?? [];
    if (shots.length < 3) {
      throw new Error(
        "Photometric stereo needs at least 3 photographs, each lit from a different side."
      );
    }
    rawHeights = await photometricField(
      shots,
      opts.lightElevation,
      gridW,
      gridH,
      mask
    );
  } else {
    rawHeights = readDepth(lum, gridW, gridH, opts);
  }

  // Scale function: decide how much of the available depth the field actually
  // uses, before it becomes geometry. Order matters — stretch opens the range,
  // spread redistributes inside it, gamma then bends what is there.
  if (opts.stretch) {
    rawHeights = mask
      ? levelsWithin(rawHeights, mask)
      : stretchDepth(rawHeights);
  }
  if (opts.spread > 0) {
    rawHeights = mask
      ? spreadWithin(rawHeights, mask, opts.spread)
      : spreadDepth(rawHeights, opts.spread);
  }
  if (Math.abs(opts.gamma - 1) > 1e-4) {
    rawHeights = curveDepth(rawHeights, opts.gamma);
  }
  // Hold the backdrop flat at the base whatever the curves did to it.
  if (mask) {
    for (let i = 0; i < rawHeights.length; i++) if (!mask[i]) rawHeights[i] = 0;
  }

  if (opts.invertHeight) {
    for (let i = 0; i < rawHeights.length; i++) {
      rawHeights[i] = 1 - rawHeights[i];
    }
  }

  // Map the 0..1 slider onto a blur radius that scales with the grid, so the
  // amount of softening looks the same at every resolution.
  const s = Math.min(1, Math.max(0, opts.smoothing));
  const maxRadius = Math.max(1, Math.round(opts.resolution * 0.06));
  const radius = Math.round(s * maxRadius);
  const heights =
    radius > 0 ? blurHeights(rawHeights, gridW, gridH, radius, 2) : rawHeights;

  const built = buildMeshFromHeights(heights, rgb, gridW, gridH, aspect, opts);
  return { ...built, subjectCoverage };
}

/** Sample one image to the working grid and return its luminance. */
async function sampleLuminance(
  url: string,
  gw: number,
  gh: number
): Promise<Float32Array> {
  const img = await loadImage(url);
  const canvas = document.createElement("canvas");
  canvas.width = gw;
  canvas.height = gh;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D context unavailable");
  ctx.drawImage(img, 0, 0, gw, gh);
  const px = ctx.getImageData(0, 0, gw, gh).data;
  const out = new Float32Array(gw * gh);
  for (let i = 0; i < out.length; i++) {
    out[i] =
      (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
  }
  return out;
}

/**
 * Solve a height field from several photographs lit from different sides.
 *
 * Every shot is resampled to the same working grid, so the photographs only
 * need to be framed the same — they do not have to be the same pixel size.
 * They DO have to be taken from one camera position; if the camera moved, the
 * solver is being told that two different points are the same point.
 */
async function photometricField(
  shots: { url: string; azimuth: number }[],
  elevation: number,
  gw: number,
  gh: number,
  mask: Uint8Array | null
): Promise<Float32Array> {
  const images = await Promise.all(
    shots.map((s) => sampleLuminance(s.url, gw, gh))
  );
  const lights: LightDirection[] = shots.map((s) => ({
    azimuth: s.azimuth,
    elevation,
  }));
  return normalsToHeight(solveNormals(images, lights, gw, gh), gw, gh, mask);
}

/**
 * Turn sampled brightness into a 0..1 height field.
 *
 * This is the step that decides what the picture MEANS. Everything downstream
 * — smoothing, base, walls, STL — is the same whichever reading is chosen.
 */
function readDepth(
  lum: Float32Array,
  w: number,
  h: number,
  opts: HeightmapOpts
): Float32Array {
  switch (opts.heightMode) {
    case "carve": {
      const flat = flattenLighting(lum, w, h, opts.flattenAmount);
      return carveField(flat, opts.carveThreshold, opts.carveHardness);
    }
    case "shaded":
      return shapeFromShading(lum, w, h, opts.lightAngle);
    case "brightness":
    default:
      return Float32Array.from(lum);
  }
}

/**
 * Sample an image and guess which way the light was coming from, so the panel
 * can offer a sensible starting angle instead of an arbitrary one.
 *
 * Runs once when an image is loaded; it is not part of the rebuild loop, which
 * keeps the estimate from fighting the user's own adjustments.
 */
export async function estimateLightAngleFromUrl(
  imageUrl: string,
  sampleSize = 128
): Promise<number> {
  const img = await loadImage(imageUrl);
  const aspect = img.naturalHeight / img.naturalWidth;
  const w = Math.max(8, Math.round(sampleSize));
  const h = Math.max(8, Math.round(sampleSize * aspect));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D context unavailable");
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;

  const lum = new Float32Array(w * h);
  for (let i = 0; i < lum.length; i++) {
    lum[i] =
      (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
  }
  return estimateLightAngle(lum, w, h);
}

/**
 * Geometry half of the pipeline, split out so it can be exercised without a
 * DOM. Takes a 0..1 height field plus per-cell colours and returns the solid.
 */
export function buildMeshFromHeights(
  heights: Float32Array,
  rgb: Float32Array,
  gridW: number,
  gridH: number,
  aspect: number,
  opts: Pick<HeightmapOpts, "baseThickness" | "heightScale" | "mode">
): HeightmapResult {
  const planeW = 1;
  const planeH = aspect;

  const zAt = (i: number) =>
    opts.baseThickness + heights[i] * opts.heightScale;

  return opts.mode === "pixels"
    ? buildPixels(gridW, gridH, planeW, planeH, zAt, rgb)
    : buildSmooth(gridW, gridH, planeW, planeH, zAt, rgb);
}

/* ------------------------------------------------------------------ */
/* Smooth mode                                                         */
/* ------------------------------------------------------------------ */

function buildSmooth(
  gw: number,
  gh: number,
  planeW: number,
  planeH: number,
  zAt: (i: number) => number,
  rgb: Float32Array
): HeightmapResult {
  const stepX = planeW / (gw - 1);
  const stepY = planeH / (gh - 1);
  const x0 = -planeW / 2;
  const y0 = -planeH / 2;

  // Grid point (ix, iy) in world space. iy = 0 is the TOP row of the image, so
  // it maps to the largest Y and the picture reads upright from +Z.
  const wx = (ix: number) => x0 + ix * stepX;
  const wy = (iy: number) => y0 + (gh - 1 - iy) * stepY;

  const quads = (gw - 1) * (gh - 1);
  const maxTris = quads * 2 /* top */ + quads * 2 /* bottom */ + (gw - 1) * 4 + (gh - 1) * 4;
  const mb = new MeshBuilder(maxTris);

  // --- Top surface: one shared vertex per grid point, so normals average
  // across neighbours and the surface shades smoothly.
  const topIdx = new Uint32Array(gw * gh);
  for (let iy = 0; iy < gh; iy++) {
    for (let ix = 0; ix < gw; ix++) {
      const i = iy * gw + ix;
      topIdx[i] = mb.vertex(
        wx(ix),
        wy(iy),
        zAt(i),
        rgb[i * 3],
        rgb[i * 3 + 1],
        rgb[i * 3 + 2]
      );
    }
  }
  for (let iy = 0; iy < gh - 1; iy++) {
    for (let ix = 0; ix < gw - 1; ix++) {
      const v00 = topIdx[iy * gw + ix];
      const v10 = topIdx[iy * gw + ix + 1];
      const v01 = topIdx[(iy + 1) * gw + ix];
      const v11 = topIdx[(iy + 1) * gw + ix + 1];
      // Counter-clockwise seen from +Z => normal points up.
      mb.quad(v01, v11, v10, v00);
    }
  }

  // --- Bottom: same grid at z = 0 so its border vertices line up exactly with
  // the wall vertices. No T-junctions, so the solid stays watertight.
  const botIdx = new Uint32Array(gw * gh);
  for (let iy = 0; iy < gh; iy++) {
    for (let ix = 0; ix < gw; ix++) {
      botIdx[iy * gw + ix] = mb.vertex(
        wx(ix),
        wy(iy),
        0,
        BOTTOM_COLOR[0],
        BOTTOM_COLOR[1],
        BOTTOM_COLOR[2]
      );
    }
  }
  for (let iy = 0; iy < gh - 1; iy++) {
    for (let ix = 0; ix < gw - 1; ix++) {
      const v00 = botIdx[iy * gw + ix];
      const v10 = botIdx[iy * gw + ix + 1];
      const v01 = botIdx[(iy + 1) * gw + ix];
      const v11 = botIdx[(iy + 1) * gw + ix + 1];
      // Reversed winding => normal points down.
      mb.quad(v00, v10, v11, v01);
    }
  }

  // --- Outer walls. Walking the border counter-clockwise (seen from +Z) and
  // emitting (startBottom, endBottom, endTop, startTop) always yields an
  // outward normal.
  const wall = (
    ia: number,
    ib: number,
    ax: number,
    ay: number,
    bx: number,
    by: number
  ) => {
    const c = BOTTOM_COLOR;
    const sb = mb.vertex(ax, ay, 0, c[0], c[1], c[2]);
    const eb = mb.vertex(bx, by, 0, c[0], c[1], c[2]);
    const et = mb.vertex(bx, by, zAt(ib), rgb[ib * 3], rgb[ib * 3 + 1], rgb[ib * 3 + 2]);
    const st = mb.vertex(ax, ay, zAt(ia), rgb[ia * 3], rgb[ia * 3 + 1], rgb[ia * 3 + 2]);
    mb.quad(sb, eb, et, st);
  };

  const bottomRow = gh - 1; // smallest Y
  const topRow = 0; // largest Y
  // Bottom edge (-Y): left -> right
  for (let ix = 0; ix < gw - 1; ix++) {
    const a = bottomRow * gw + ix;
    const b = bottomRow * gw + ix + 1;
    wall(a, b, wx(ix), wy(bottomRow), wx(ix + 1), wy(bottomRow));
  }
  // Right edge (+X): bottom -> top
  for (let iy = gh - 1; iy > 0; iy--) {
    const a = iy * gw + (gw - 1);
    const b = (iy - 1) * gw + (gw - 1);
    wall(a, b, wx(gw - 1), wy(iy), wx(gw - 1), wy(iy - 1));
  }
  // Top edge (+Y): right -> left
  for (let ix = gw - 1; ix > 0; ix--) {
    const a = topRow * gw + ix;
    const b = topRow * gw + ix - 1;
    wall(a, b, wx(ix), wy(topRow), wx(ix - 1), wy(topRow));
  }
  // Left edge (-X): top -> bottom
  for (let iy = 0; iy < gh - 1; iy++) {
    const a = iy * gw;
    const b = (iy + 1) * gw;
    wall(a, b, wx(0), wy(iy), wx(0), wy(iy + 1));
  }

  const out = mb.finish();
  return {
    ...out,
    width: gw,
    height: gh,
    triangleCount: mb.triangleCount,
    subjectCoverage: 1,
  };
}

/* ------------------------------------------------------------------ */
/* Pixel mode                                                          */
/* ------------------------------------------------------------------ */

function buildPixels(
  gw: number,
  gh: number,
  planeW: number,
  planeH: number,
  zAt: (i: number) => number,
  rgb: Float32Array
): HeightmapResult {
  // Each sample becomes a cell of real width, so the plane is gw cells across.
  const stepX = planeW / gw;
  const stepY = planeH / gh;
  const x0 = -planeW / 2;
  const y0 = -planeH / 2;

  // Cell (ix, iy) spans [xl, xr] x [yb, yt]. iy = 0 is the image's top row.
  const xLf = (ix: number) => x0 + ix * stepX;
  const xRf = (ix: number) => x0 + (ix + 1) * stepX;
  const yTf = (iy: number) => y0 + (gh - iy) * stepY;
  const yBf = (iy: number) => y0 + (gh - iy - 1) * stepY;

  const cells = gw * gh;
  // Every column is a closed box: top, bottom and four full-height sides.
  const mb = new MeshBuilder(cells * 12);

  const bc = BOTTOM_COLOR;

  for (let iy = 0; iy < gh; iy++) {
    for (let ix = 0; ix < gw; ix++) {
      const i = iy * gw + ix;
      const z = zAt(i);
      // Zero or negative height means there is no material in this cell, so
      // emit nothing rather than a flat degenerate box.
      if (z <= 0) continue;

      const r = rgb[i * 3];
      const g = rgb[i * 3 + 1];
      const b = rgb[i * 3 + 2];
      const xl = xLf(ix);
      const xr = xRf(ix);
      const yb = yBf(iy);
      const yt = yTf(iy);

      // Top, counter-clockwise from +Z => normal up.
      const t0 = mb.vertex(xl, yb, z, r, g, b);
      const t1 = mb.vertex(xr, yb, z, r, g, b);
      const t2 = mb.vertex(xr, yt, z, r, g, b);
      const t3 = mb.vertex(xl, yt, z, r, g, b);
      mb.quad(t0, t1, t2, t3);

      // Bottom at z = 0, reversed winding => normal down.
      const b0 = mb.vertex(xl, yb, 0, bc[0], bc[1], bc[2]);
      const b1 = mb.vertex(xr, yb, 0, bc[0], bc[1], bc[2]);
      const b2 = mb.vertex(xr, yt, 0, bc[0], bc[1], bc[2]);
      const b3 = mb.vertex(xl, yt, 0, bc[0], bc[1], bc[2]);
      mb.quad(b3, b2, b1, b0);

      // Four side walls, each running the full height of the column.
      //
      // Walls span 0..z rather than only the step up to a shorter neighbour.
      // Partial walls look cheaper, but they leave a vertical slit at every
      // cell corner where four columns of different heights meet: the step
      // quads there are perpendicular and their vertical edges never pair up.
      // Full-height walls make each column a self-contained closed box, so the
      // whole model is watertight. Neighbouring boxes share coincident faces,
      // which is what a union of solids looks like and what slicers expect.
      //
      // +X face
      mb.quad(
        mb.vertex(xr, yb, 0, r, g, b),
        mb.vertex(xr, yt, 0, r, g, b),
        mb.vertex(xr, yt, z, r, g, b),
        mb.vertex(xr, yb, z, r, g, b)
      );
      // -X face
      mb.quad(
        mb.vertex(xl, yt, 0, r, g, b),
        mb.vertex(xl, yb, 0, r, g, b),
        mb.vertex(xl, yb, z, r, g, b),
        mb.vertex(xl, yt, z, r, g, b)
      );
      // +Y face
      mb.quad(
        mb.vertex(xr, yt, 0, r, g, b),
        mb.vertex(xl, yt, 0, r, g, b),
        mb.vertex(xl, yt, z, r, g, b),
        mb.vertex(xr, yt, z, r, g, b)
      );
      // -Y face
      mb.quad(
        mb.vertex(xl, yb, 0, r, g, b),
        mb.vertex(xr, yb, 0, r, g, b),
        mb.vertex(xr, yb, z, r, g, b),
        mb.vertex(xl, yb, z, r, g, b)
      );
    }
  }

  const out = mb.finish();
  return {
    ...out,
    width: gw,
    height: gh,
    triangleCount: mb.triangleCount,
    subjectCoverage: 1,
  };
}
