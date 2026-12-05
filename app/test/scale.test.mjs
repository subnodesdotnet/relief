/**
 * Tests for the scale function and the logarithmic height slider.
 *
 * The complaint these answer is "the relief is still way too even". Two
 * separate causes, so two separate checks:
 *   1. The height field bunches into a narrow band, so most of the depth range
 *      goes unused. Spread fixes that.
 *   2. The height-scale slider was linear over 0..20 while the model is 1 unit
 *      wide, so every usable value sat in the bottom 1% of its travel.
 */
import { spreadDepth, curveDepth, stretchDepth } from "../dist-test/depth.js";

let failures = 0;
function check(name, cond, detail = "") {
  console.log(`  ${cond ? "ok  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!cond) failures++;
}

// Mirrors store.ts. Kept here so the test does not need the React module.
const HEIGHT_MIN = 0.002, HEIGHT_MAX = 4;
const sliderToHeight = (t) => (t <= 0 ? 0 : HEIGHT_MIN * Math.pow(HEIGHT_MAX / HEIGHT_MIN, Math.min(1, t)));
const heightToSlider = (h) => (h <= HEIGHT_MIN ? 0 : Math.min(1, Math.max(0, Math.log(h / HEIGHT_MIN) / Math.log(HEIGHT_MAX / HEIGHT_MIN))));

function stats(f) {
  let lo = Infinity, hi = -Infinity, sum = 0;
  for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); sum += v; }
  const mean = sum / f.length;
  let sd = 0;
  for (const v of f) sd += (v - mean) ** 2;
  return { lo, hi, mean, sd: Math.sqrt(sd / f.length), range: hi - lo };
}

/** How evenly the range is used: fraction of 16 equal bands that are occupied. */
function coverage(f) {
  const B = 16, seen = new Set();
  for (const v of f) seen.add(Math.min(B - 1, Math.floor(Math.max(0, Math.min(1, v)) * B)));
  return seen.size / B;
}

console.log("Spread — opening up a bunched height field\n");
{
  // A stone surface: nearly all pixels in a narrow grey band, a few dark marks.
  const N = 4096;
  const bunched = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    bunched[i] = i % 97 === 0 ? 0.05 + Math.random() * 0.05 : 0.48 + Math.random() * 0.06;
  }

  const before = stats(bunched);
  const after = stats(spreadDepth(bunched, 1));
  check("bunched field starts with a tiny spread", before.sd < 0.12, `sd ${before.sd.toFixed(4)}`);
  check("spread increases the spread", after.sd > before.sd * 1.5,
    `sd ${before.sd.toFixed(4)} -> ${after.sd.toFixed(4)}`);
  check("spread uses more of the depth range",
    coverage(spreadDepth(bunched, 1)) > coverage(bunched),
    `coverage ${(coverage(bunched) * 100).toFixed(0)}% -> ${(coverage(spreadDepth(bunched, 1)) * 100).toFixed(0)}%`);

  // Partial amounts must land between the two, or the slider is not a blend.
  const half = stats(spreadDepth(bunched, 0.5));
  check("50% lands between off and full",
    half.sd > before.sd && half.sd < after.sd,
    `${before.sd.toFixed(4)} < ${half.sd.toFixed(4)} < ${after.sd.toFixed(4)}`);

  const off = spreadDepth(bunched, 0);
  let same = true;
  for (let i = 0; i < N; i++) if (Math.abs(off[i] - bunched[i]) > 1e-9) same = false;
  check("0% is a no-op", same);

  // Stretch alone cannot fix bunching: it only moves the two extremes.
  const stretched = stats(stretchDepth(bunched));
  check("stretch alone does NOT fix bunching", coverage(stretchDepth(bunched)) < coverage(spreadDepth(bunched, 1)),
    `stretch ${(coverage(stretchDepth(bunched)) * 100).toFixed(0)}% vs spread ${(coverage(spreadDepth(bunched, 1)) * 100).toFixed(0)}%`);
}

console.log("\nDepth curve\n");
{
  const f = new Float32Array([0, 0.25, 0.5, 0.75, 1]);
  const id = curveDepth(f, 1);
  check("gamma 1 changes nothing", [...id].every((v, i) => Math.abs(v - f[i]) < 1e-9));
  const deep = curveDepth(f, 2);
  check("gamma above 1 lowers the mid heights", deep[2] < f[2], `0.5 -> ${deep[2].toFixed(3)}`);
  const flat = curveDepth(f, 0.5);
  check("gamma below 1 raises the mid heights", flat[2] > f[2], `0.5 -> ${flat[2].toFixed(3)}`);
  check("gamma keeps the ends pinned",
    Math.abs(deep[0]) < 1e-9 && Math.abs(deep[4] - 1) < 1e-9 &&
    Math.abs(flat[0]) < 1e-9 && Math.abs(flat[4] - 1) < 1e-9);
}

console.log("\nHeight slider — the 0.0-0.2 range needs room\n");
{
  check("slider 0 gives 0", sliderToHeight(0) === 0);
  check("slider 1 gives the maximum", Math.abs(sliderToHeight(1) - HEIGHT_MAX) < 1e-9, `${sliderToHeight(1)}`);

  for (const h of [0.005, 0.02, 0.08, 0.2, 1, 4]) {
    const back = sliderToHeight(heightToSlider(h));
    check(`round-trips ${h}`, Math.abs(back - h) < h * 1e-6, `got ${back}`);
  }

  // The actual request: fine control below 0.2.
  const share = heightToSlider(0.2);
  check("0.0-0.2 gets at least 40% of the slider", share >= 0.4,
    `${(share * 100).toFixed(0)}% of travel`);

  // Compare with what the old linear slider gave.
  const oldShare = 0.2 / 20;
  check("that is a big gain over the old linear slider", share > oldShare * 20,
    `was ${(oldShare * 100).toFixed(1)}%, now ${(share * 100).toFixed(0)}%`);

  // One slider step must be a usable increment down there, not a jump.
  const step = 0.001;
  const t = heightToSlider(0.08);
  const jump = sliderToHeight(t + step) - sliderToHeight(t);
  check("one step near 0.08 is a fine increment", jump < 0.001, `step = ${jump.toFixed(6)}`);
}

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
process.exit(failures === 0 ? 0 : 1);
