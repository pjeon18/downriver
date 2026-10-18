// DOWNRIVER — sculpted canyon geometry. Walls are displaced grids with
// terraced benches and buttresses; shores are shaped sand spits; everything
// rock shares the strata shader so the geology reads as one formation.
import * as THREE from "three";
import { fbm, vnoise, smooth } from "./noise.js";
import { rockMaterial, vcMaterial, paint } from "./materials.js";
import { bake } from "./bake.js";

const Z0 = -60, Z1 = 460;

// ---------------------------------------------------------------- wall profiles
// FAR wall (x = +15, faces −x): benches step back as the wall rises
export function farWallX(y, z) {
  const wob = (fbm(z * 0.02, 7.3) - 0.5) * 3;
  let off = 0;
  off += smooth(y, 8.5 + wob * 0.4, 0.7) * (1.4 + fbm(z * 0.05, 1.1) * 1.4);
  off += smooth(y, 16 + wob * 0.6, 0.8) * (1.8 + fbm(z * 0.04, 2.7) * 2.2);
  off += smooth(y, 25 + wob, 1.0) * (2.6 + fbm(z * 0.03, 5.9) * 3);
  off += smooth(y, 34 + wob * 0.5, 0.9) * (1.6 + fbm(z * 0.05, 8.2) * 2);
  off += smooth(y, 41, 1.6) * 14; // the rim rolls back into the plateau
  // buttresses & alcoves, gentle at the foot so the river keeps its width
  const butt = (fbm(z * 0.045, 3.1, 3) - 0.5) * 5;
  off += butt * smooth(y, 4, 3);
  off += (fbm(z * 0.16, y * 0.09, 3) - 0.5) * 1.5;
  off += Math.max(0, -butt) * 0; // no undercut
  return 15 + Math.max(-0.35, off);
}

// BUILD wall (x = −15, faces +x). Below the band top it hides behind the
// per-cell band (that hidden face is the back of every carved alcove).
export const BAND_TOP = 19.2;
export function rightWallX(y, z) {
  if (y < BAND_TOP) return -15 - 1.62;
  const above = y - BAND_TOP;
  let rec = 0;
  rec += smooth(above, 0.6, 0.6) * (0.3 + fbm(z * 0.06, 4.4) * 0.9);
  rec += smooth(y, 25 + (fbm(z * 0.02, 9.1) - 0.5) * 3, 0.9) * (1.8 + fbm(z * 0.04, 6.6) * 2.4);
  rec += smooth(y, 33, 1.0) * (1.5 + fbm(z * 0.05, 0.3) * 2);
  rec += smooth(y, 41, 1.6) * 14;
  rec += (fbm(z * 0.15, y * 0.1, 3) - 0.5) * 1.2 * smooth(above, 1, 1);
  return -15 - Math.max(0, rec);
}

function wallGeometry(xFn, y0, y1, dz, dy, facesPlusX) {
  const nz = Math.ceil((Z1 - Z0) / dz), ny = Math.ceil((y1 - y0) / dy);
  const pos = new Float32Array((nz + 1) * (ny + 1) * 3);
  let k = 0;
  for (let i = 0; i <= nz; i++) {
    for (let j = 0; j <= ny; j++) {
      const z = Z0 + i * dz, y = y0 + j * dy;
      pos[k++] = xFn(y, z); pos[k++] = y; pos[k++] = z;
    }
  }
  const idx = [];
  const at = (i, j) => i * (ny + 1) + j;
  for (let i = 0; i < nz; i++) {
    for (let j = 0; j < ny; j++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      if (facesPlusX) idx.push(a, d, b, b, d, c);
      else idx.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildCanyonWalls(scene) {
  const far = new THREE.Mesh(wallGeometry(farWallX, -3, 46, 2.4, 0.9, false), rockMaterial({ tint: 0.9 }));
  far.receiveShadow = true;
  const right = new THREE.Mesh(wallGeometry(rightWallX, -3, 46, 2.4, 0.9, true), rockMaterial({ tint: 1 }));
  right.receiveShadow = true;
  scene.add(far, right);
  return { far, right };
}

// ---------------------------------------------------------------- the build band
// One box PER CELL so carving can remove exactly one. A whisper of per-cell
// tone variation hints at the grid without drawing it.
export function buildBand(scene, keyFn, CY, CZ, rows, gz0, gz1) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const count = (gz1 - gz0 + 1) * rows;
  const inst = new THREE.InstancedMesh(box, rockMaterial({ tint: 1 }), count);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  const index = new Map();
  let i = 0;
  for (let gz = gz0; gz <= gz1; gz++) {
    for (let gy = 0; gy < rows; gy++) {
      m.makeScale(1.5, CY + 0.002, CZ + 0.002);
      m.setPosition(-15 - 0.75, (gy + 0.5) * CY, (gz + 0.5) * CZ);
      inst.setMatrixAt(i, m);
      const v = 0.95 + vnoise(gz * 0.9, gy * 1.7) * 0.08;
      inst.setColorAt(i, col.setRGB(v, v * 0.995, v * 0.99));
      index.set(keyFn(gy, gz), i);
      i++;
    }
  }
  inst.receiveShadow = true;
  scene.add(inst);
  return { inst, index };
}

// ---------------------------------------------------------------- shores
const SAND = new THREE.Color("#dcb98a"), WETSAND = new THREE.Color("#9f7f58");
const DUST = new THREE.Color("#c8a074"), MEADOW = new THREE.Color("#a3a35f");

export function shoreMesh(L, top) {
  const x0 = -15.4, x1 = -7.0, step = 0.42;
  const z0 = L.z0 - 3.5, z1 = L.z1 + 3.5;
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / 0.8);
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
  geo.rotateX(-Math.PI / 2);
  geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = geo.attributes.position;
  const dist = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const edgeX = -8.5 + (vnoise(z * 0.35, 1.7) - 0.5) * 0.9;
    const dx = Math.max(0, x - edgeX);
    const dz = Math.max(0, L.z0 - z, z - L.z1);
    const d = Math.hypot(dx, dz) + (vnoise(x * 0.8, z * 0.8) - 0.5) * 0.35;
    dist[i] = d;
    const drop = smooth(d, 0.7, 0.7);
    const bumps = (fbm(x * 0.6, z * 0.4, 3) - 0.5) * 0.08 * (1 - drop);
    p.setY(i, top - 0.02 + bumps - drop * (top + 0.65));
  }
  geo.computeVertexNormals();
  const tmp = new THREE.Color();
  paint(geo, (c, x, y, z, nX, nY, nZ, i) => {
    const d = dist[i];
    c.copy(SAND);
    const mead = smooth(fbm(x * 0.25, z * 0.12, 3), 0.55, 0.08) * smooth(-x, 10.5, 1.2);
    c.lerp(MEADOW, mead * 0.75);
    c.lerp(DUST, smooth(-x, 14.2, 0.6) * 0.5);
    c.lerp(WETSAND, smooth(d, 0.75, 0.35));
    c.multiplyScalar(0.94 + vnoise(x * 4.1, z * 4.1) * 0.1);
    if (y < -0.1) c.lerp(tmp.set("#6e6650"), 0.5);
  });
  const mesh = new THREE.Mesh(geo, vcMaterial({ roughness: 1 }));
  mesh.receiveShadow = true;
  return mesh;
}

// rocky ledge shelf with a dead-flat walkable top
export function ledgeMesh(lz, len, top) {
  const geo = new THREE.BoxGeometry(3.0, top + 0.5, len, 4, 3, 4);
  geo.translate(-13.5, (top + 0.5) / 2 - 0.5, lz + len / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > top - 0.01) continue;
    const x = p.getX(i), z = p.getZ(i);
    p.setX(i, x + (vnoise(z * 1.7, y * 2.1) - 0.5) * 0.45 * (x > -14.9 ? 1 : 0));
    p.setZ(i, z + (vnoise(x * 1.9, y * 1.3 + 4) - 0.5) * 0.35);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, rockMaterial({ tint: 1.04 }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// shingle bars: flattened, lumpy, speckled
export function barMesh(x, z, rx, rz, top, color = "#a8977a") {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
    const r = 0.86 + vnoise(vx * 2.3 + x, vz * 2.3 + z) * 0.28;
    p.setXYZ(i, vx * rx * r, Math.max(vy, -0.2) * 0.22 + 0.04 * vnoise(vx * 6, vz * 6), vz * rz * r);
  }
  geo.computeVertexNormals();
  const base = new THREE.Color(color), dark = new THREE.Color("#6f6352"), wet = new THREE.Color("#5c5446");
  paint(geo, (c, vx, vy, vz) => {
    c.copy(base).lerp(dark, vnoise(vx * 11 + x, vz * 11) * 0.7);
    if (Math.hypot(vx, vz) > 0.8) c.lerp(wet, 0.5);
  });
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, vcMaterial());
  m.receiveShadow = true;
  g.add(m);
  // scattered pebbles so the bar reads as shingle, not a slab
  const pg = new THREE.DodecahedronGeometry(1, 0);
  const pcol = [new THREE.Color("#b9aa8e"), new THREE.Color("#8d8170"), new THREE.Color("#a58a6e")];
  for (let i = 0; i < 26; i++) {
    const a = vnoise(i * 3.1 + x, z) * Math.PI * 2, rr = Math.sqrt(vnoise(i * 7.7, x + z));
    const pe = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: pcol[i % 3], roughness: 0.9, flatShading: true }));
    const sc = 0.05 + vnoise(i, 9) * 0.09;
    pe.scale.set(sc * 1.3, sc * 0.6, sc);
    const f = rr * 0.85;
    pe.position.set(Math.cos(a) * f * rx, 0.22 * Math.sqrt(1 - f * f) + 0.01, Math.sin(a) * f * rz);
    pe.rotation.y = a * 3;
    g.add(pe);
  }
  g.position.set(x, top - 0.18, z);
  const baked = bake(g, vcMaterial());
  baked.receiveShadow = true;
  return baked;
}

// ---------------------------------------------------------------- light shafts
// Long additive planes slanting down from the far rim: afternoon light
// raking through dust. Fades with night, rain, and when the camera is inside.
function shaftTexture() {
  const cv = document.createElement("canvas");
  cv.width = 64; cv.height = 256;
  const cx = cv.getContext("2d");
  const g = cx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "rgba(255,236,200,0)");
  g.addColorStop(0.15, "rgba(255,236,200,0.85)");
  g.addColorStop(0.7, "rgba(255,226,180,0.35)");
  g.addColorStop(1, "rgba(255,220,170,0)");
  cx.fillStyle = g;
  cx.fillRect(0, 0, 64, 256);
  // soft side falloff
  const s = cx.createLinearGradient(0, 0, 64, 0);
  s.addColorStop(0, "rgba(0,0,0,1)"); s.addColorStop(0.35, "rgba(0,0,0,0)");
  s.addColorStop(0.65, "rgba(0,0,0,0)"); s.addColorStop(1, "rgba(0,0,0,1)");
  cx.globalCompositeOperation = "destination-out";
  cx.fillStyle = s;
  cx.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildShafts(scene, rnd) {
  const tex = shaftTexture();
  const shafts = [];
  for (let i = 0; i < 16; i++) {
    const w = 2 + rnd() * 4.5, h = 46;
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const z = -10 + i * 26 + rnd() * 14;
    // a slanted sheet across the canyon: rises toward the sunlit far rim
    m.position.set(1, 21, z);
    m.rotation.set(0, (rnd() - 0.5) * 0.5, -0.62 - rnd() * 0.14);
    m.renderOrder = 5;
    scene.add(m);
    shafts.push({ m, base: 0.05 + rnd() * 0.07, ph: rnd() * 6 });
  }
  return shafts;
}

export function updateShafts(shafts, t, day, wet, cam) {
  for (const s of shafts) {
    const near = Math.min(1, Math.abs(cam.z - s.m.position.z) / 10);
    s.m.material.opacity = s.base * day * (1 - wet) * near * (0.75 + 0.25 * Math.sin(t * 0.25 + s.ph));
    s.m.visible = s.m.material.opacity > 0.003;
  }
}
