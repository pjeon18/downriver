// Merge every mesh under a group into ONE vertex-coloured mesh (one draw
// call instead of dozens). Plain-coloured materials are baked into the
// vertex colours; uvs are dropped (the vertex-colour look doesn't use them).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const m4 = new THREE.Matrix4(), inv = new THREE.Matrix4();

export function bake(root, material, { skip } = {}) {
  root.updateMatrixWorld(true);
  inv.copy(root.matrixWorld).invert();
  const geos = [];
  root.traverse((o) => {
    if (!o.isMesh || (skip && skip(o))) return;
    let g = o.geometry.clone();
    g.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "color") g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.color) {
      const c = o.material.color || new THREE.Color(1, 1, 1);
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    }
    geos.push(g);
  });
  const merged = mergeGeometries(geos, false);
  const mesh = new THREE.Mesh(merged, material);
  mesh.position.copy(root.position);
  mesh.quaternion.copy(root.quaternion);
  mesh.scale.copy(root.scale);
  return mesh;
}
