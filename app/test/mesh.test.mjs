/**
 * Proves the relief mesh is a printable solid.
 *
 * Two properties matter to a slicer:
 *   1. Watertight — every triangle edge is shared by exactly one other
 *      triangle, running the opposite way. No holes, no doubled faces.
 *   2. Outward-facing — the signed volume is positive, so "inside" is where
 *      the material is. A negative volume means the normals are inverted.
 *
 * Volume is the divergence-theorem sum over the triangles; it also gives us a
 * cheap check that baseThickness really adds material instead of just lifting
 * the model into the air.
 */
import { buildMeshFromHeights } from "../dist-test/heightmap.js";

let failures = 0;
function check(name, cond, detail = "") {
  if (cond) {
    console.log(`  ok   ${name}`);
  } else {
    console.log(`  FAIL ${name}${detail ? " — " + detail : ""}`);
    failures++;
  }
}

function analyse(mesh) {
  const { positions, indices } = mesh;
  const triCount = indices.length / 3;

  // Weld by exact coordinates. The builders emit shared border coordinates
  // deliberately, so an exact key is the right test: if two faces were meant
  // to meet and do not agree to the bit, that IS the bug.
  const keyOf = new Map();
  const vid = new Uint32Array(positions.length / 3);
  for (let v = 0; v < positions.length / 3; v++) {
    const k = `${positions[v * 3]},${positions[v * 3 + 1]},${positions[v * 3 + 2]}`;
    let id = keyOf.get(k);
    if (id === undefined) {
      id = keyOf.size;
      keyOf.set(k, id);
    }
    vid[v] = id;
  }

  const edges = new Map();
  let volume = 0;
  let degenerate = 0;

  for (let t = 0; t < triCount; t++) {
    const a = indices[t * 3], b = indices[t * 3 + 1], c = indices[t * 3 + 2];
    const A = vid[a], B = vid[b], C = vid[c];
    if (A === B || B === C || A === C) { degenerate++; continue; }

    for (const [p, q] of [[A, B], [B, C], [C, A]]) {
      const fwd = `${p}>${q}`;
      const rev = `${q}>${p}`;
      edges.set(fwd, (edges.get(fwd) ?? 0) + 1);
      edges.set(rev, edges.get(rev) ?? 0);
    }

    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
    const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2];
    volume +=
      (ax * (by * cz - bz * cy) -
        ay * (bx * cz - bz * cx) +
        az * (bx * cy - by * cx)) / 6;
  }

  // Watertight means every directed edge is balanced by the same number of
  // edges running the other way. Requiring exactly one of each would be the
  // test for a single manifold shell — too strict here, because pixel mode is
  // a union of abutting boxes and neighbours legitimately share a face.
  let unmatched = 0;
  let nonManifold = 0;
  for (const [e, n] of edges) {
    const [p, q] = e.split(">");
    const back = edges.get(`${q}>${p}`) ?? 0;
    if (n !== back) unmatched++;
    if (n > 1) nonManifold++;
  }

  return { triCount, volume, unmatched, degenerate, nonManifold };
}

function field(gw, gh, fn) {
  const h = new Float32Array(gw * gh);
  const rgb = new Float32Array(gw * gh * 3);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      h[i] = fn(x, y, gw, gh);
      rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = h[i];
    }
  }
  return { h, rgb };
}

const FIELDS = {
  ramp: (x, _y, gw) => x / (gw - 1),
  flat: () => 0.5,
  zero: () => 0,
  checker: (x, y) => ((x + y) % 2 === 0 ? 1 : 0),
  bumps: (x, y) => 0.5 + 0.5 * Math.sin(x * 0.7) * Math.cos(y * 0.5),
};

console.log("Relief mesh — solidity checks\n");

for (const mode of ["smooth", "pixels"]) {
  for (const [fname, fn] of Object.entries(FIELDS)) {
    for (const [gw, gh] of [[2, 2], [5, 4], [16, 9], [33, 17]]) {
      const { h, rgb } = field(gw, gh, fn);
      const mesh = buildMeshFromHeights(h, rgb, gw, gh, gh / gw, {
        baseThickness: 1,
        heightScale: 5,
        mode,
      });
      const r = analyse(mesh);
      const label = `${mode}/${fname}/${gw}x${gh}`;
      check(`${label} watertight`, r.unmatched === 0, `${r.unmatched} unbalanced edges`);
      if (mode === "smooth") {
        check(`${label} single shell`, r.nonManifold === 0, `${r.nonManifold} shared edges`);
      }
      check(`${label} outward normals`, r.volume > 0, `volume=${r.volume.toFixed(6)}`);
      check(`${label} no degenerate tris`, r.degenerate === 0, `${r.degenerate}`);
    }
  }
}

// baseThickness must ADD material, not just lift the model.
console.log("\nbaseThickness adds material\n");
for (const mode of ["smooth", "pixels"]) {
  const gw = 12, gh = 8;
  const { h, rgb } = field(gw, gh, FIELDS.bumps);
  const vol = (bt) => {
    const m = buildMeshFromHeights(h, rgb, gw, gh, gh / gw, {
      baseThickness: bt, heightScale: 5, mode,
    });
    return analyse(m).volume;
  };
  const v0 = vol(0), v1 = vol(1), v2 = vol(2);
  check(`${mode}: volume grows with base`, v1 > v0 && v2 > v1, `${v0.toFixed(4)} -> ${v1.toFixed(4)} -> ${v2.toFixed(4)}`);
  // A pure lift would leave volume unchanged; a real base adds planeW*planeH*bt.
  const expected = 1 * (gh / gw) * 1;
  check(`${mode}: added volume matches a full slab`, Math.abs((v1 - v0) - expected) < 1e-5, `got ${(v1 - v0).toFixed(6)}, want ${expected.toFixed(6)}`);
}

// A zero-height field with a base must still be a solid slab, not a flat sheet.
console.log("\nflat image still gives a solid slab\n");
for (const mode of ["smooth", "pixels"]) {
  const gw = 9, gh = 6;
  const { h, rgb } = field(gw, gh, FIELDS.zero);
  const m = buildMeshFromHeights(h, rgb, gw, gh, gh / gw, {
    baseThickness: 2, heightScale: 0, mode,
  });
  const r = analyse(m);
  const expected = 1 * (gh / gw) * 2;
  check(`${mode}: slab watertight`, r.unmatched === 0);
  check(`${mode}: slab volume correct`, Math.abs(r.volume - expected) < 1e-5, `got ${r.volume.toFixed(6)}, want ${expected.toFixed(6)}`);
}

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
process.exit(failures === 0 ? 0 : 1);
