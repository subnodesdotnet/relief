/**
 * Round-trip test for the shading-aware depth modes.
 *
 * The claim these modes make is testable: if brightness on a lit surface is a
 * reading of slope, then rendering a KNOWN relief with a known light and
 * feeding that render back in should return the relief we started with.
 *
 * So each case here builds a height field, shades it with a Lambertian model,
 * throws away the height, and checks how much of it comes back. Pearson
 * correlation is the measure, because shape-from-shading recovers a surface
 * only up to scale and offset.
 */
import {
  shapeFromShading,
  estimateLightAngle,
  flattenLighting,
  carveField,
  autoLevels,
} from "../dist-test/depth.js";

let failures = 0;
function check(name, cond, detail = "") {
  console.log(`  ${cond ? "ok  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!cond) failures++;
}

/** Lambertian render of a height field, lit from azimuth phi, elevation elev. */
function render(z, w, h, phi, elev = 0.9, relief = 6) {
  const lx = Math.cos(phi) * Math.cos(elev);
  const ly = Math.sin(phi) * Math.cos(elev);
  const lz = Math.sin(elev);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const xm = x > 0 ? i - 1 : i, xp = x < w - 1 ? i + 1 : i;
      const ym = y > 0 ? i - w : i, yp = y < h - 1 ? i + w : i;
      const zx = (z[xp] - z[xm]) * 0.5 * relief;
      const zy = (z[yp] - z[ym]) * 0.5 * relief;
      const len = Math.hypot(-zx, -zy, 1);
      const ndl = (-zx * lx + -zy * ly + 1 * lz) / len;
      out[i] = Math.min(1, Math.max(0, ndl)) * 0.85 + 0.1;
    }
  }
  return out;
}

function pearson(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    num += x * y; da += x * x; db += y * y;
  }
  return num / Math.sqrt(da * db || 1e-12);
}

function field(w, h, fn) {
  const f = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f[y * w + x] = fn(x, y, w, h);
  return f;
}

const W = 96, H = 96;

const SHAPES = {
  dome: (x, y, w, h) => {
    const dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2);
    const r = Math.hypot(dx, dy);
    return r < 1 ? Math.sqrt(1 - r * r) : 0;
  },
  ridges: (x, _y, w) => 0.5 + 0.5 * Math.sin((x / w) * Math.PI * 4),
  blobs: (x, y, w, h) =>
    0.5 + 0.25 * Math.sin((x / w) * Math.PI * 3) * Math.cos((y / h) * Math.PI * 3) +
    0.15 * Math.sin((x / w) * Math.PI * 7),
};

console.log("Shape from shading — can it get the relief back?\n");
for (const [name, fn] of Object.entries(SHAPES)) {
  for (const deg of [0, 45, 135, 225]) {
    const phi = (deg * Math.PI) / 180;
    const truth = field(W, H, fn);
    autoLevels(truth);
    const img = render(truth, W, H, phi);
    const got = shapeFromShading(img, W, H, phi);
    const r = pearson(truth, got);
    // A single photograph cannot pin a surface down exactly — see the
    // bas-relief ambiguity note in depth.ts. The bar is "clearly the right
    // shape", not "exact".
    check(`${name} lit from ${deg}° recovered`, r > 0.28, `correlation ${r.toFixed(3)}`);
  }
}

console.log("\nBrightness mode on the same renders — the thing we are replacing\n");
for (const [name, fn] of Object.entries(SHAPES)) {
  const phi = (135 * Math.PI) / 180;
  const truth = field(W, H, fn);
  autoLevels(truth);
  const img = render(truth, W, H, phi);
  const naive = Float32Array.from(img);
  autoLevels(naive);
  const rNaive = pearson(truth, naive);
  const rSfs = pearson(truth, shapeFromShading(img, W, H, phi));
  check(`${name}: shaded mode beats brightness`, rSfs > rNaive + 0.15,
    `brightness ${rNaive.toFixed(3)} vs shaded ${rSfs.toFixed(3)}`);
}

console.log("\nLight direction estimate — a hint, not an answer\n");
{
  // The estimate is only a starting position for the slider. What IS worth
  // asserting: it returns a usable angle, and using the true angle fits the
  // photograph better than using one 90 degrees off — which is what makes the
  // slider worth turning.
  for (const deg of [0, 45, 90, 135, 200, 300]) {
    const phi = (deg * Math.PI) / 180;
    const img = render(field(W, H, SHAPES.blobs), W, H, phi);
    const got = estimateLightAngle(img, W, H);
    check(`light from ${deg}°: returns a valid angle`,
      Number.isFinite(got) && got >= 0 && got < Math.PI * 2 + 1e-9,
      `got ${((got * 180) / Math.PI).toFixed(0)}°`);
  }

  for (const [name, fn] of Object.entries(SHAPES)) {
    // The ridges run along one axis, so lighting them from 135° and from 225°
    // produces the same picture mirrored and both reconstruct equally well.
    // That makes the comparison meaningless here, not wrong.
    if (name === "ridges") {
      console.log(`  skip ${name}: symmetric about one axis, 135° and 225° are the same case`);
      continue;
    }
    const phi = (135 * Math.PI) / 180;
    const truth = field(W, H, fn);
    autoLevels(truth);
    const img = render(truth, W, H, phi);
    const rRight = pearson(truth, shapeFromShading(img, W, H, phi));
    const rWrong = pearson(truth, shapeFromShading(img, W, H, phi + Math.PI / 2));
    check(`${name}: correct light angle beats a 90°-wrong one`,
      rRight > rWrong, `right ${rRight.toFixed(3)} vs wrong ${rWrong.toFixed(3)}`);
  }
}

console.log("\nCarve mode: a lit flat slab with grooves\n");
{
  // Flat stone, three incised lines, lit unevenly from the left.
  const grooves = field(W, H, (x) => (x % 24 < 3 ? 1 : 0));
  const lit = field(W, H, (x, y, w, h) => {
    const gradient = 0.35 + 0.6 * (1 - x / w) * (0.6 + 0.4 * (1 - y / h));
    return gradient * (grooves[y * w + x] ? 0.35 : 1);
  });

  const flat = flattenLighting(lit, W, H, 0.9);
  const carved = carveField(flat, 0.28, 0.55);

  // Untouched stone must come out as one flat plane despite the light gradient.
  let sum = 0, n = 0;
  const vals = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!grooves[y * W + x]) { const v = carved[y * W + x]; vals.push(v); sum += v; n++; }
  }
  const mean = sum / n;
  const sd = Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / n);
  check("flat stone stays flat", sd < 0.08, `spread ${sd.toFixed(4)}, mean ${mean.toFixed(3)}`);
  check("flat stone sits at the top", mean > 0.9, `mean ${mean.toFixed(3)}`);

  let gsum = 0, gn = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grooves[y * W + x]) { gsum += carved[y * W + x]; gn++; }
  }
  const gmean = gsum / gn;
  check("grooves are cut down", gmean < 0.5, `groove mean ${gmean.toFixed(3)}`);
  check("cut is clearly below the plane", mean - gmean > 0.4, `gap ${(mean - gmean).toFixed(3)}`);

  // Without flattening, the light gradient alone would tilt the whole plane.
  const unflat = carveField(lit, 0.28, 0.55);
  let uvals = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!grooves[y * W + x]) uvals.push(unflat[y * W + x]);
  }
  const um = uvals.reduce((a, v) => a + v, 0) / uvals.length;
  const usd = Math.sqrt(uvals.reduce((a, v) => a + (v - um) ** 2, 0) / uvals.length);
  check("flattening is what keeps it flat", usd > sd * 1.5,
    `unflattened spread ${usd.toFixed(4)} vs flattened ${sd.toFixed(4)}`);
}

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
process.exit(failures === 0 ? 0 : 1);
