// DOWNRIVER — flora & stone kit. Faceted, vertex-coloured, AO baked into
// the paint (undersides darker, crowns lighter). Shared materials only.
import * as THREE from "three";
import { vnoise, fbm } from "./noise.js";
import { vcMaterial, grassMaterial, paint } from "./materials.js";
import { bake } from "./bake.js";

const MAT = {};
const mat = (k, opts) => (MAT[k] ||= vcMaterial(opts));

function blob(r, detail, rough, seed) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = x.toFixed(3) + y.toFixed(3) + z.toFixed(3);
    let s = seen.get(k);
    if (s === undefined) {
      s = 1 + (vnoise(x * 3.1 + seed, z * 3.1 + y * 2.3) - 0.5) * rough;
      seen.set(k, s);
    }
    p.setXYZ(i, x * s, y * s, z * s);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- cottonwood
const SUMMER = ["#5f7f35", "#76943f", "#8fa84c"];
const AUTUMN = ["#a8892c", "#c49d34", "#d9b84a"];

export function makeTree(rnd) {
  const autumn = rnd() < 0.32;
  const pal = (autumn ? AUTUMN : SUMMER).map((h) => new THREE.Color(h));
  const g = new THREE.Group();

  // trunk: tapered, gently bent, flared roots
  const tg = new THREE.CylinderGeometry(0.1, 0.2, 1.8, 7, 4);
  tg.translate(0, 0.9, 0);
  const bend = (rnd() - 0.5) * 0.35, bendZ = (rnd() - 0.5) * 0.25;
  const tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    const flare = y < 0.25 ? 1 + (0.25 - y) * 1.6 : 1;
    tp.setXYZ(i, tp.getX(i) * flare + bend * y * y * 0.3, y, tp.getZ(i) * flare + bendZ * y * y * 0.3);
  }
  tg.computeVertexNormals();
  const bark = new THREE.Color("#6a4a33"), barkD = new THREE.Color("#3f2b1e");
  paint(tg, (c, x, y, z) => c.copy(bark).lerp(barkD, vnoise(Math.atan2(z, x) * 3, y * 6) * 0.6 + (y < 0.3 ? 0.3 : 0)));
  const trunk = new THREE.Mesh(tg, mat("bark"));
  trunk.castShadow = true;
  g.add(trunk);

  // two limbs reaching for the light
  for (let b = 0; b < 2; b++) {
    const lg = new THREE.CylinderGeometry(0.04, 0.08, 0.9, 5);
    lg.translate(0, 0.45, 0);
    paint(lg, (c) => c.copy(bark));
    const limb = new THREE.Mesh(lg, mat("bark"));
    const a = rnd() * Math.PI * 2;
    limb.position.set(bend * 0.4, 1.15 + b * 0.25, bendZ * 0.4);
    limb.rotation.set(Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8);
    limb.castShadow = true;
    g.add(limb);
  }

  // canopy in three tiers (chopping takes them from the top)
  const tiers = [];
  const spec = [
    { n: 3, y: 1.95, r: 0.72, spread: 0.55 },
    { n: 2, y: 2.6, r: 0.62, spread: 0.38 },
    { n: 1, y: 3.15, r: 0.5, spread: 0 },
  ];
  const shadow = new THREE.Color("#2f3d22");
  spec.forEach((s, ti) => {
    const tier = new THREE.Group();
    for (let i = 0; i < s.n; i++) {
      const a = (i / s.n) * Math.PI * 2 + rnd();
      const geo = blob(s.r * (0.85 + rnd() * 0.3), 1, 0.38, rnd() * 50);
      geo.scale(1, 0.82, 1);
      const base = pal[Math.floor(rnd() * 3)].clone();
      paint(geo, (c, x, y, z, nx, ny) => {
        c.copy(base).lerp(pal[2], Math.max(0, ny) * 0.45);           // sunlit crown
        c.lerp(shadow, Math.max(0, -ny) * 0.55 + (ti === 0 ? 0.08 : 0)); // shaded belly
        c.multiplyScalar(0.92 + vnoise(x * 5 + z, y * 5) * 0.16);
      });
      const m = new THREE.Mesh(geo, mat("leaf"));
      m.position.set(Math.cos(a) * s.spread + bend * 0.5, s.y + (rnd() - 0.5) * 0.2, Math.sin(a) * s.spread + bendZ * 0.5);
      m.castShadow = true;
      tier.add(m);
    }
    tier.userData.phase = rnd() * 6.28;
    g.add(tier);
    tiers.push(tier);
  });
  g.scale.setScalar(0.95 + rnd() * 0.25);
  g.rotation.y = rnd() * 6.28;
  return { group: g, trunk, blobs: tiers, autumn };
}

// ---------------------------------------------------------------- berry bush
export function makeBush(rnd) {
  const g = new THREE.Group();
  const leaf = [new THREE.Color("#4f6a2e"), new THREE.Color("#6b8a3a")];
  for (let i = 0; i < 4; i++) {
    const geo = blob(0.32 + rnd() * 0.12, 1, 0.35, rnd() * 40);
    geo.scale(1, 0.8, 1);
    paint(geo, (c, x, y, z, nx, ny) => {
      c.copy(leaf[0]).lerp(leaf[1], Math.max(0, ny) * 0.8);
      c.multiplyScalar(0.85 + vnoise(x * 6, z * 6) * 0.2);
    });
    const m = new THREE.Mesh(geo, mat("leaf"));
    const a = i * 1.7;
    m.position.set(Math.cos(a) * 0.25, 0.28 + (i === 3 ? 0.2 : 0), Math.sin(a) * 0.25);
    m.castShadow = true;
    g.add(m);
  }
  const leaves = bake(g, mat("leaf"));
  leaves.castShadow = true;
  const bg = new THREE.Group();
  const bm = new THREE.MeshStandardMaterial({ color: 0xe0452c });
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), bm);
    const a = rnd() * Math.PI * 2, r = 0.38 + rnd() * 0.12;
    b.position.set(Math.cos(a) * r, 0.22 + rnd() * 0.4, Math.sin(a) * r);
    bg.add(b);
  }
  const berryMesh = bake(bg, mat("berry", { roughness: 0.35, flat: false }));
  const out = new THREE.Group();
  out.add(leaves, berryMesh);
  return { group: out, berries: [berryMesh] };
}

// ---------------------------------------------------------------- stones
const STONE = {
  cobble: ["#b49a7a", "#8f7a62"],
  slate: ["#5a5f60", "#3c4042"],
  clay: ["#8e6248", "#6a4634"],
  flint: ["#6d7378", "#3e4347"],
  basalt: ["#3d393c", "#2a2729"],
};

export function rockGeo(r, kind, seed, flatten = 0.75) {
  const geo = blob(r, 1, 0.5, seed);
  geo.scale(1, flatten, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -r * 0.25) p.setY(i, -r * 0.25 - (p.getY(i) + r * 0.25) * 0.15);
  geo.computeVertexNormals();
  const [a, b] = STONE[kind].map((h) => new THREE.Color(h));
  const dust = new THREE.Color("#d8bd92");
  paint(geo, (c, x, y, z, nx, ny) => {
    c.copy(a).lerp(b, vnoise(x * 4 + seed, z * 4 + y * 3) * 0.7);
    c.lerp(dust, Math.max(0, ny) * 0.25);
    c.multiplyScalar(ny < -0.2 ? 0.6 : 1);
  });
  return geo;
}

export function makeRock(r, kind, seed) {
  const m = new THREE.Mesh(rockGeo(r, kind, seed), mat("stone", { roughness: 0.92 }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- juniper (rim silhouettes)
export function makeJuniper(rnd) {
  const g = new THREE.Group();
  const tg = new THREE.CylinderGeometry(0.06, 0.14, 0.9, 5);
  tg.translate(0, 0.45, 0);
  paint(tg, (c) => c.set("#4a3626"));
  const t = new THREE.Mesh(tg, mat("bark"));
  t.rotation.z = (rnd() - 0.5) * 0.6;
  g.add(t);
  const dk = new THREE.Color("#2f4a33"), lt = new THREE.Color("#4f6c45");
  for (let i = 0; i < 3; i++) {
    const geo = blob(0.42 + rnd() * 0.2, 1, 0.45, rnd() * 30);
    geo.scale(1.2, 0.6, 1);
    paint(geo, (c, x, y, z, nx, ny) => c.copy(dk).lerp(lt, Math.max(0, ny) * 0.7));
    const m = new THREE.Mesh(geo, mat("leaf"));
    m.position.set((rnd() - 0.5) * 0.6, 0.75 + i * 0.25, (rnd() - 0.5) * 0.6);
    g.add(m);
  }
  g.scale.setScalar(1.2 + rnd() * 1.4);
  return bake(g, mat("leaf"));
}

// ---------------------------------------------------------------- grass
function bladeCluster() {
  const pos = [], col = [];
  const base = new THREE.Color("#6a7a3a"), tip = new THREE.Color("#c8c27a"), dry = new THREE.Color("#d8c08a");
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + i * 0.4;
    const h = 0.22 + ((i * 37) % 10) / 10 * 0.3;
    const w = 0.035;
    const ox = Math.cos(a) * 0.07, oz = Math.sin(a) * 0.07;
    const lx = Math.cos(a + 1.57) * w, lz = Math.sin(a + 1.57) * w;
    const lean = 0.08;
    pos.push(ox - lx, 0, oz - lz, ox + lx, 0, oz + lz, ox + Math.cos(a) * lean, h, oz + Math.sin(a) * lean);
    const tc = i % 3 === 0 ? dry : tip;
    col.push(base.r, base.g, base.b, base.r, base.g, base.b, tc.r, tc.g, tc.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function makeGrassField(landings, top, rnd) {
  const geo = bladeCluster();
  const spots = [];
  for (const L of landings) {
    for (let k = 0; k < 1500; k++) {
      const x = -14.7 + rnd() * 6.0;
      const z = L.z0 + 0.6 + rnd() * (L.z1 - L.z0 - 1.2);
      const meadow = fbm(x * 0.25, z * 0.12, 3);
      const keep = meadow > 0.5 ? 0.95 : 0.18;
      if (rnd() > keep || x > -8.9) continue;
      spots.push([x, z, 0.45 + rnd() * 0.45 + (meadow > 0.55 ? 0.25 : 0), rnd() * 6.28]);
    }
  }
  const inst = new THREE.InstancedMesh(geo, grassMaterial(), spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, z, sc, a], i) => {
    q.setFromAxisAngle(up, a);
    s.set(sc, sc * (0.8 + (i % 7) / 14), sc);
    m.compose(v.set(x, top - 0.03, z), q, s);
    inst.setMatrixAt(i, m);
  });
  inst.receiveShadow = true;
  return inst;
}

// ---------------------------------------------------------------- hanging gardens
// seeps where groundwater weeps out of the far wall: moss, maidenhair, a wet streak
export function makeSeep(x, y, z, rnd) {
  const g = new THREE.Group();
  const moss = new THREE.Color("#4f6d34"), mossL = new THREE.Color("#7f9a4a");
  for (let i = 0; i < 5; i++) {
    const geo = blob(0.35 + rnd() * 0.35, 1, 0.4, rnd() * 99);
    geo.scale(0.35, 0.7 + rnd() * 0.5, 1.4);
    paint(geo, (c, vx, vy, vz, nx, ny) => c.copy(moss).lerp(mossL, Math.max(0, ny) * 0.9 + vnoise(vz * 5, vy * 5) * 0.3));
    const m = new THREE.Mesh(geo, mat("leaf"));
    m.position.set(0, (rnd() - 0.4) * 2.2, (rnd() - 0.5) * 2.6);
    g.add(m);
  }
  // drooping fern fronds
  const fern = new THREE.Color("#6f9a3e");
  for (let i = 0; i < 9; i++) {
    const fg = new THREE.ConeGeometry(0.05, 0.6 + rnd() * 0.4, 4);
    fg.translate(0, -0.3, 0);
    paint(fg, (c) => c.copy(fern).multiplyScalar(0.8 + rnd() * 0.4));
    const f = new THREE.Mesh(fg, mat("leaf"));
    f.position.set(-0.15, 0.6 + (rnd() - 0.5) * 1.6, (rnd() - 0.5) * 2.4);
    f.rotation.set((rnd() - 0.5) * 0.6, 0, -0.5 - rnd() * 0.6);
    g.add(f);
  }
  // the wet streak below
  const streak = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, y + 1.5),
    new THREE.MeshStandardMaterial({ color: 0x3a2214, transparent: true, opacity: 0.35, roughness: 0.3, depthWrite: false })
  );
  streak.rotation.y = -Math.PI / 2;
  streak.position.set(0.05, -(y + 1.5) / 2, 0);
  g.add(streak);
  g.position.set(x, y, z);
  const garden = bake(g, mat("leaf"), { skip: (o) => o === streak });
  const out = new THREE.Group();
  out.add(garden);
  streak.position.add(g.position);
  out.add(streak);
  return out;
}
