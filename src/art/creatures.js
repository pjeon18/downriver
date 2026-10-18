// DOWNRIVER — creatures. The snapper: an alligator-snapping-turtle of a
// thing — ridged domed shell, hooked beak, amber eyes, spiked tail. It
// lurks with only the shell crest and eyes above the water.
import * as THREE from "three";
import { vnoise } from "./noise.js";
import { vcMaterial, paint } from "./materials.js";
import { bake } from "./bake.js";

const OLIVE = new THREE.Color("#4a5638"), OLIVE_D = new THREE.Color("#2d3523");
const OLIVE_L = new THREE.Color("#6f7a4c"), BEAK = new THREE.Color("#8d8a68"), BELLY = new THREE.Color("#a49a6a");

function lump(r, sx, sy, sz, seed, rough = 0.25) {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (vnoise(x * 4 + seed, z * 4 + y * 3) - 0.5) * rough;
    p.setXYZ(i, x * sx * k, y * sy * k, z * sz * k);
  }
  g.computeVertexNormals();
  return g;
}

export function makeSnapper(size = 1, seed = 1) {
  const root = new THREE.Group();
  const body = new THREE.Group();

  // shell: low dome, plated
  const shell = lump(0.62, 1, 0.42, 1.3, seed, 0.18);
  paint(shell, (c, x, y, z, nx, ny) => {
    const plate = Math.abs(Math.sin(x * 9 + seed) * Math.sin(z * 7)) > 0.82 ? 0.75 : 1;
    c.copy(OLIVE).lerp(OLIVE_L, Math.max(0, ny) * 0.5).multiplyScalar(plate);
    if (ny < -0.2) c.copy(BELLY);
  });
  body.add(new THREE.Mesh(shell));
  // three keels of spikes along the shell
  for (const kx of [-0.32, 0, 0.32]) {
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.ConeGeometry(0.07, 0.2 - Math.abs(kx) * 0.2, 4);
      paint(sp, (c) => c.copy(OLIVE_D));
      const m = new THREE.Mesh(sp);
      const z = -0.6 + i * 0.3;
      m.position.set(kx, 0.25 - Math.abs(kx) * 0.35 - Math.abs(z) * 0.12, z);
      m.rotation.x = -0.3;
      body.add(m);
    }
  }
  // head: heavy wedge with a hooked beak
  const head = lump(0.3, 1.25, 0.75, 1.5, seed + 9, 0.15);
  paint(head, (c, x, y, z, nx, ny) => c.copy(OLIVE).lerp(OLIVE_D, Math.max(0, -ny) * 0.4 + 0.1));
  const hm = new THREE.Mesh(head);
  hm.position.set(0, 0.02, 0.98);
  body.add(hm);
  const beak = new THREE.ConeGeometry(0.11, 0.28, 5);
  beak.rotateX(Math.PI / 2 + 0.55);
  paint(beak, (c) => c.copy(BEAK));
  const bm = new THREE.Mesh(beak);
  bm.position.set(0, -0.04, 1.42);
  body.add(bm);
  // brow ridges over the eyes
  for (const dx of [-0.17, 0.17]) {
    const brow = lump(0.08, 1.3, 0.6, 1, seed + dx * 10, 0.1);
    paint(brow, (c) => c.copy(OLIVE_D));
    const b = new THREE.Mesh(brow);
    b.position.set(dx, 0.2, 1.05);
    body.add(b);
  }
  // paddle feet
  for (const [fx, fz] of [[-0.62, 0.5], [0.62, 0.5], [-0.55, -0.55], [0.55, -0.55]]) {
    const foot = lump(0.18, 1.3, 0.35, 1, seed + fx + fz, 0.2);
    paint(foot, (c) => c.copy(OLIVE_D).lerp(OLIVE, 0.4));
    const f = new THREE.Mesh(foot);
    f.position.set(fx, -0.08, fz);
    f.rotation.y = fx * 0.6;
    body.add(f);
  }

  const bodyMat = vcMaterial({ roughness: 0.6 });
  const baked = bake(body, bodyMat);
  baked.castShadow = true;
  root.add(baked);

  // eyes stay separate so they can change colour (calm amber → hunting red)
  const eyes = [];
  for (const dx of [-0.17, 0.17]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf0b04a }));
    e.position.set(dx, 0.17, 1.12);
    root.add(e);
    eyes.push(e);
  }

  // tail: pivots at the shell rim, spiked ridge on top
  const tail = new THREE.Group();
  const tg = new THREE.Group();
  const tcone = new THREE.ConeGeometry(0.16, 1.1, 6);
  tcone.rotateX(-Math.PI / 2);
  tcone.translate(0, 0, -0.55);
  paint(tcone, (c, x, y) => c.copy(OLIVE).lerp(OLIVE_D, Math.max(0, -y * 4)));
  tg.add(new THREE.Mesh(tcone));
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.ConeGeometry(0.045, 0.14, 4);
    paint(sp, (c) => c.copy(OLIVE_D));
    const m = new THREE.Mesh(sp);
    m.position.set(0, 0.1 - i * 0.02, -0.2 - i * 0.22);
    tg.add(m);
  }
  const tailMat = vcMaterial({ roughness: 0.6 });
  tail.add(bake(tg, tailMat));
  tail.position.set(0, 0, -0.78);
  root.add(tail);

  root.scale.setScalar(size);
  return { g: root, tail, eyes, mats: [bodyMat, tailMat] };
}
