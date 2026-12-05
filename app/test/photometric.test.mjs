/**
 * Photometric stereo, tested the way it will be used.
 *
 * A known surface is given a patchy albedo — dark blotches and light blotches,
 * standing in for stone grain. It is then photographed under several lights.
 * The solver gets only those photographs and the light directions.
 *
 * The point of the test is the comparison: single-image shape-from-shading is
 * run on ONE of the same photographs. That is the method the owner has been
 * using, and the grain is exactly what defeats it.
 */
import { solveNormals, normalsToHeight, defaultLights, lightVector, lightQuality } from "../dist-test/photometric.js";
import { shapeFromShading, autoLevels } from "../dist-test/depth.js";

let failures = 0;
function check(name, cond, detail = "") {
  console.log(`  ${cond ? "ok  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!cond) failures++;
}

const W = 72, H = 72;

function field(fn) {
  const f = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f[y * W + x] = fn(x, y);
  return f;
}
function slopes(z) {
  const zx = new Float32Array(W * H), zy = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    zx[i] = (z[x < W - 1 ? i + 1 : i] - z[x > 0 ? i - 1 : i]) * 0.5;
    zy[i] = (z[y < H - 1 ? i + W : i] - z[y > 0 ? i - W : i]) * 0.5;
  }
  return { zx, zy };
}
/** Render the surface under one light, with a per-pixel albedo. */
function shoot(z, albedo, light, relief = 8) {
  const [lx, ly, lz] = lightVector(light);
  const { zx, zy } = slopes(z);
  const img = new Float32Array(W * H);
  for (let i = 0; i < img.length; i++) {
    const a = zx[i] * relief, b = zy[i] * relief;
    const len = Math.hypot(-a, -b, 1);
    const ndl = (-a * lx - b * ly + lz) / len;
    img[i] = Math.max(0, ndl) * albedo[i];
  }
  return img;
}
function pearson(a, b) {
  const n = a.length; let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let nu = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; nu += x * y; da += x * x; db += y * y; }
  return nu / Math.sqrt(da * db || 1e-12);
}

// A carving: a raised body with an incised line cut through it.
const truth = field((x, y) => {
  const dx = (x - W / 2) / (W * 0.3), dy = (y - H / 2) / (H * 0.35);
  const body = Math.max(0, 1 - (dx * dx + dy * dy)) * 0.7;
  const groove = Math.abs(y - H * 0.45) < 1.6 && x > W * 0.2 && x < W * 0.8 ? -0.35 : 0;
  return Math.max(0, body + groove);
});
autoLevels(truth);

// Stone grain: albedo varies a lot and has nothing to do with the shape.
const grain = field((x, y) =>
  0.55 + 0.35 * Math.sin(x * 1.7) * Math.cos(y * 2.3) + 0.12 * Math.sin(x * 0.4 + y * 0.7));
const flatAlbedo = field(() => 0.8);

console.log("Photometric stereo vs one photograph, on a grainy surface\n");
for (const n of [3, 4, 5, 6, 8]) {
  const lights = defaultLights(n, 35);
  const shots = lights.map((l) => shoot(truth, grain, l));
  const z = normalsToHeight(solveNormals(shots, lights, W, H), W, H);
  const r = pearson(truth, z);
  check(`${n} lights recover the surface`, r > 0.9, `correlation ${r.toFixed(3)}`);
}

{
  const lights = defaultLights(4, 35);
  const shots = lights.map((l) => shoot(truth, grain, l));
  const rPs = pearson(truth, normalsToHeight(solveNormals(shots, lights, W, H), W, H));
  // The single-image method gets one of the very same photographs.
  const rSfs = pearson(truth, shapeFromShading(shots[0], W, H, (lights[0].azimuth * Math.PI) / 180));
  check("photometric beats single-image by a wide margin", rPs > rSfs + 0.3,
    `single ${rSfs.toFixed(3)} vs photometric ${rPs.toFixed(3)}`);
}

console.log("\nGrain must not leak into the shape\n");
{
  const lights = defaultLights(4, 35);
  const withGrain = pearson(truth, normalsToHeight(solveNormals(lights.map((l) => shoot(truth, grain, l)), lights, W, H), W, H));
  const noGrain = pearson(truth, normalsToHeight(solveNormals(lights.map((l) => shoot(truth, flatAlbedo, l)), lights, W, H), W, H));
  check("grain barely changes the result", Math.abs(withGrain - noGrain) < 0.1,
    `plain ${noGrain.toFixed(3)} vs grainy ${withGrain.toFixed(3)}`);

  // Albedo is recovered as its own channel, which is what lets it cancel.
  const solved = solveNormals(lights.map((l) => shoot(truth, grain, l)), lights, W, H);
  check("recovered albedo tracks the real grain", pearson(grain, solved.albedo) > 0.85,
    `correlation ${pearson(grain, solved.albedo).toFixed(3)}`);
}

console.log("\nBad captures are detected, not silently accepted\n");
{
  check("3 lights in a ring score well", lightQuality(defaultLights(3, 35)) > 0.4,
    `${lightQuality(defaultLights(3, 35)).toFixed(2)}`);
  const bunched = [
    { azimuth: 10, elevation: 35 }, { azimuth: 20, elevation: 35 }, { azimuth: 30, elevation: 35 },
  ];
  check("lights bunched on one side score badly", lightQuality(bunched) < 0.15,
    `${lightQuality(bunched).toFixed(2)}`);
  let threw = false;
  try { solveNormals([new Float32Array(4), new Float32Array(4)], defaultLights(2), 2, 2); }
  catch { threw = true; }
  check("fewer than 3 photographs is refused", threw);
}

console.log("\nShadow rejection\n");
{
  const lights = defaultLights(5, 30);
  const shots = lights.map((l) => shoot(truth, grain, l));
  const clean = pearson(truth, normalsToHeight(solveNormals(shots, lights, W, H), W, H));
  // Throw a hard cast shadow across one shot, as a real lamp would.
  const shadowed = shots.map((s, i) => {
    if (i !== 2) return s;
    const c = Float32Array.from(s);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < W * 0.35) c[y * W + x] = 0;
    return c;
  });
  const withShadow = pearson(truth, normalsToHeight(solveNormals(shadowed, lights, W, H), W, H));
  check("a shadowed shot barely hurts", withShadow > clean - 0.08,
    `clean ${clean.toFixed(3)} vs shadowed ${withShadow.toFixed(3)}`);
}

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
process.exit(failures === 0 ? 0 : 1);
