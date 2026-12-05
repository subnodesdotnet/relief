import * as THREE from "three";

/**
 * Export a BufferGeometry as a binary STL file and trigger a browser download.
 */
export function exportSTL(
  geometry: THREE.BufferGeometry,
  filename = "relief.stl"
) {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry;
  const positions = nonIndexed.attributes.position;
  const triangles = positions.count / 3;

  const buffer = new ArrayBuffer(80 + 4 + triangles * 50);
  const view = new DataView(buffer);

  view.setUint32(80, triangles, true);

  for (let i = 0; i < triangles; i++) {
    const base = 84 + i * 50;
    const a = new THREE.Vector3().fromBufferAttribute(positions, i * 3);
    const b = new THREE.Vector3().fromBufferAttribute(positions, i * 3 + 1);
    const c = new THREE.Vector3().fromBufferAttribute(positions, i * 3 + 2);
    const n = new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3());

    view.setFloat32(base, n.x, true);
    view.setFloat32(base + 4, n.y, true);
    view.setFloat32(base + 8, n.z, true);

    [a, b, c].forEach((v, j) => {
      const o = base + 12 + j * 12;
      view.setFloat32(o, v.x, true);
      view.setFloat32(o + 4, v.y, true);
      view.setFloat32(o + 8, v.z, true);
    });

    view.setUint16(base + 48, 0, true);
  }

  const blob = new Blob([buffer], { type: "application/octet-stream" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
