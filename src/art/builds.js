// DOWNRIVER — buildable pieces & props. Hand-made feel: individual boards
// with tone jitter, rope lashings, iron pins, soft fire. Geometry returned
// as groups; world.js owns colliders and bookkeeping.
import * as THREE from "three";
import { vnoise } from "./noise.js";
import { vcMaterial, paint, rockMaterial } from "./materials.js";
import { rockGeo } from "./flora.js";

const WOOD = new THREE.Color("#b58149"), WOOD_D = new THREE.Color("#7c5130");
const ROPE = new THREE.Color("#d2b07a");
const M = {};
const wood = () => (M.wood ||= vcMaterial({ roughness: 0.82 }));
const rope = () => (M.rope ||= new THREE.MeshStandardMaterial({ color: ROPE, roughness: 1 }));
const iron = () => (M.iron ||= new THREE.MeshStandardMaterial({ color: 0x3a3634, roughness: 0.5, metalness: 0.6 }));
const cloth = () => (M.cloth ||= vcMaterial({ roughness: 1, side: THREE.DoubleSide }));

let s = 1;
const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

function board(w, h, d, tone = 1, grainAxis = "z") {
  const g = new THREE.BoxGeometry(w, h, d, 1, 1, 3);
  const base = WOOD.clone().multiplyScalar(tone);
  const ph = r() * 40;
  paint(g, (c, x, y, z) => {
    const u = grainAxis === "z" ? z : x;
    c.copy(base).lerp(WOOD_D, vnoise(u * 3 + ph, (grainAxis === "z" ? x : z) * 14) * 0.45);
  });
  const m = new THREE.Mesh(g, wood());
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function lash(x, y, z, rad = 0.09, axis = "x") {
  const t = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.025, 4, 10), rope());
  t.position.set(x, y, z);
  if (axis === "x") t.rotation.y = Math.PI / 2;
  if (axis === "y") t.rotation.x = Math.PI / 2;
  return t;
}

// ---------------------------------------------------------------- platform
// 2.8 m out from the wall × 4 m along it, top surface at `top`
export function platformArt(wx, top, z0) {
  const g = new THREE.Group();
  const n = 6, bw = 2.8 / n;
  for (let i = 0; i < n; i++) {
    const b = board(bw - 0.03, 0.14, 4 + (r() - 0.5) * 0.12, 0.88 + r() * 0.22);
    b.position.set(wx + bw * (i + 0.5), top - 0.07 + (r() - 0.5) * 0.012, z0 + 2 + (r() - 0.5) * 0.05);
    g.add(b);
  }
  for (const dz of [0.35, 3.65]) {
    const joist = board(2.9, 0.16, 0.18, 0.8, "x");
    joist.position.set(wx + 1.4, top - 0.22, z0 + dz);
    g.add(joist);
    // brace from the wall up to the joist tip
    const brace = board(0.13, 2.3, 0.13, 0.75, "y");
    brace.position.set(wx + 1.15, top - 1.05, z0 + dz);
    brace.rotation.z = 0.78;
    g.add(brace);
    g.add(lash(wx + 1.95, top - 0.24, z0 + dz, 0.11, "z"));
    // iron pins into the rock
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 5), iron());
    pin.rotation.z = Math.PI / 2;
    pin.position.set(wx + 0.05, top - 0.22, z0 + dz);
    g.add(pin);
  }
  return g;
}

// ---------------------------------------------------------------- ladder
export function ladderArt(wx, y0, h, zc) {
  const g = new THREE.Group();
  for (const dz of [-0.48, 0.48]) {
    const rail = board(0.09, h + 0.06, 0.1, 0.85, "y");
    rail.position.set(wx + 0.16, y0 + h / 2, zc + dz);
    rail.castShadow = false;
    g.add(rail);
  }
  for (let i = 0; i < 4; i++) {
    const y = y0 + 0.2 + i * 0.4;
    const rung = board(0.07, 0.07, 1.0, 0.95 + r() * 0.1, "z");
    rung.position.set(wx + 0.17, y, zc);
    rung.castShadow = false;
    g.add(rung);
    g.add(lash(wx + 0.17, y, zc - 0.48, 0.065, "y"), lash(wx + 0.17, y, zc + 0.48, 0.065, "y"));
  }
  return g;
}

// ---------------------------------------------------------------- stairs
export function stairArt(wx, base, z0, run) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const top = base + (i + 1) * 0.4;
    const t = board(2.4, 0.14, 0.52, 0.9 + r() * 0.2, "x");
    t.position.set(wx + 1.2, top - 0.07, z0 + 0.25 + i * 0.5);
    g.add(t);
  }
  const rise = 1.6;
  for (const dx of [0.12, 2.28]) {
    const st = board(0.14, 0.3, Math.hypot(run, rise) + 0.2, 0.75);
    st.position.set(wx + dx, base + rise / 2 - 0.12, z0 + run / 2);
    st.rotation.x = -Math.atan2(rise, run);
    g.add(st);
  }
  // handrail post + rope rail on the open side
  const post = board(0.1, 1.1, 0.1, 0.8, "y");
  post.position.set(wx + 2.3, base + 2.05 + 0.55, z0 + 1.9);
  g.add(post);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, Math.hypot(run, rise), 5), rope());
  rail.position.set(wx + 2.3, base + 1.0 + 0.95, z0 + run / 2);
  rail.rotation.x = Math.PI / 2 - Math.atan2(rise, run);
  g.add(rail);
  return g;
}

// ---------------------------------------------------------------- fire
let flameTex = null;
export function flameTexture() {
  if (flameTex) return flameTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const cx = cv.getContext("2d");
  const g = cx.createRadialGradient(32, 40, 2, 32, 34, 30);
  g.addColorStop(0, "rgba(255,248,220,1)");
  g.addColorStop(0.25, "rgba(255,190,90,0.9)");
  g.addColorStop(0.6, "rgba(240,110,40,0.35)");
  g.addColorStop(1, "rgba(200,60,20,0)");
  cx.fillStyle = g;
  cx.beginPath();
  cx.moveTo(32, 2);
  cx.bezierCurveTo(52, 26, 58, 46, 32, 62);
  cx.bezierCurveTo(6, 46, 12, 26, 32, 2);
  cx.fill();
  flameTex = new THREE.CanvasTexture(cv);
  flameTex.colorSpace = THREE.SRGBColorSpace;
  return flameTex;
}

export function flameSprite(scale = 0.5) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: flameTexture(), color: 0xffffff, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sp.scale.set(scale * 0.75, scale, scale);
  sp.userData.base = scale;
  return sp;
}

// ---------------------------------------------------------------- torch
export function torchArt(wx, y, z) {
  const g = new THREE.Group();
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.08), iron());
  bracket.position.set(wx + 0.1, y - 0.12, z);
  const stick = board(0.08, 0.6, 0.08, 0.7, "y");
  stick.position.set(wx + 0.2, y + 0.05, z);
  stick.rotation.z = -0.3;
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.18, 6),
    new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 1 }));
  wrap.position.set(wx + 0.29, y + 0.32, z);
  wrap.rotation.z = -0.3;
  const flame = flameSprite(0.6);
  flame.position.set(wx + 0.33, y + 0.6, z);
  g.add(bracket, stick, wrap, flame);
  g.userData.flame = flame;
  return g;
}

// ---------------------------------------------------------------- camp (tent + fire)
export function campArt() {
  const g = new THREE.Group();
  // A-frame: two sloped canvas panels meeting at a ridge pole (ridge runs along z)
  const panel = (side) => {
    const geo = new THREE.PlaneGeometry(1.95, 1.58, 4, 4);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, -Math.sin((p.getY(i) / 1.58 + 0.5) * Math.PI) * 0.05); // canvas sag
    const cream = new THREE.Color("#efe2c4"), stripe = new THREE.Color("#d9582f"), dirt = new THREE.Color("#b89a72");
    paint(geo, (c, x, y) => {
      c.copy(cream);
      if (Math.abs(y + 0.42) < 0.11) c.copy(stripe);
      c.lerp(dirt, Math.max(0, -y - 0.55) * 1.4);
    });
    geo.rotateY(Math.PI / 2);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, cloth());
    m.castShadow = true;
    m.rotation.z = side * 0.684;
    m.position.set(side * 0.5, 0.615, 0);
    return m;
  };
  g.add(panel(-1), panel(1));
  const ridge = board(0.07, 0.07, 1.95, 0.7);
  ridge.position.y = 1.23;
  g.add(ridge);
  for (const dz of [-0.92, 0.92]) {
    const pole = board(0.06, 1.25, 0.06, 0.7, "y");
    pole.position.set(0, 0.62, dz);
    g.add(pole);
  }
  // campfire a step in front of the door
  const fire = new THREE.Group();
  fire.position.set(0, 0, 1.75);
  for (let i = 0; i < 7; i++) {
    const a2 = (i / 7) * Math.PI * 2;
    const st = new THREE.Mesh(rockGeo(0.13, "cobble", i * 7.3, 0.7), vcMaterial());
    st.position.set(Math.cos(a2) * 0.38, 0.06, Math.sin(a2) * 0.38);
    fire.add(st);
  }
  for (let i = 0; i < 3; i++) {
    const log = board(0.1, 0.1, 0.55, 0.6);
    log.rotation.set(0.35, (i / 3) * Math.PI * 2, 0);
    log.position.set(0, 0.12, 0);
    fire.add(log);
  }
  const f1 = flameSprite(0.75); f1.position.set(0, 0.42, 0);
  const f2 = flameSprite(0.5); f2.position.set(0.06, 0.34, 0.04);
  fire.add(f1, f2);
  g.add(fire);
  g.userData.flame = f1;
  g.userData.flame2 = f2;
  g.userData.fireAt = new THREE.Vector3(0, 0.5, 1.75);
  return g;
}

// ---------------------------------------------------------------- workbench
export function workbenchArt() {
  const g = new THREE.Group();
  const top = board(1.9, 0.16, 0.95, 1, "x");
  top.position.y = 0.88;
  g.add(top);
  for (const [dx, dz] of [[-0.8, -0.36], [0.8, -0.36], [-0.8, 0.36], [0.8, 0.36]]) {
    const leg = board(0.13, 0.86, 0.13, 0.75, "y");
    leg.position.set(dx, 0.43, dz);
    g.add(leg);
  }
  const shelf = board(1.7, 0.08, 0.7, 0.8, "x");
  shelf.position.y = 0.28;
  g.add(shelf);
  const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.26), iron());
  anvil.position.set(-0.45, 1.07, 0);
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 6), iron());
  horn.rotation.z = Math.PI / 2;
  horn.position.set(-0.13, 1.1, 0);
  const mallet = board(0.06, 0.06, 0.45, 0.8);
  mallet.position.set(0.35, 0.99, 0.15);
  mallet.rotation.y = 0.5;
  const head = board(0.14, 0.12, 0.12, 0.6);
  head.position.set(0.46, 1.0, -0.04);
  g.add(anvil, horn, mallet, head);
  return g;
}

// ---------------------------------------------------------------- tilled plot
export function plotArt() {
  const g = new THREE.Group();
  const soilG = new THREE.BoxGeometry(1.3, 0.16, 1.3, 6, 1, 6);
  const p = soilG.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) p.setY(i, p.getY(i) + Math.max(0, Math.sin(p.getX(i) * 7.2)) * 0.05);
  }
  soilG.computeVertexNormals();
  const soil = new THREE.Color("#5c3f28"), soilL = new THREE.Color("#7a5638");
  paint(soilG, (c, x, y) => c.copy(soil).lerp(soilL, Math.max(0, Math.sin(x * 7.2)) * 0.6));
  const s2 = new THREE.Mesh(soilG, vcMaterial());
  s2.position.y = 0.08;
  s2.receiveShadow = true;
  g.add(s2);
  for (const [dx, dz, w, d] of [[0, -0.7, 1.52, 0.12], [0, 0.7, 1.52, 0.12], [-0.7, 0, 0.12, 1.3], [0.7, 0, 0.12, 1.3]]) {
    const e = board(w, 0.2, d, 0.8, w > 1 ? "x" : "z");
    e.position.set(dx, 0.1, dz);
    g.add(e);
  }
  const leaf = new THREE.MeshStandardMaterial({ color: 0x6f9a3e, roughness: 0.8, flatShading: true });
  const sprout = new THREE.Group();
  for (const dx of [-0.3, 0, 0.3]) {
    for (const a of [0.6, -0.6]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 5, 3), leaf);
      l.scale.set(1.6, 0.4, 0.8);
      l.position.set(dx + a * 0.06, 0.25, 0);
      l.rotation.z = a;
      sprout.add(l);
    }
  }
  const mid = new THREE.Group();
  for (const dx of [-0.32, 0, 0.32]) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), leaf);
    b.position.set(dx, 0.3, 0);
    mid.add(b);
  }
  const ready = new THREE.Group();
  const berry = new THREE.MeshStandardMaterial({ color: 0xe0452c, roughness: 0.35 });
  for (const dx of [-0.34, 0, 0.34]) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), leaf);
    b.position.set(dx, 0.38, 0);
    ready.add(b);
    for (let i = 0; i < 3; i++) {
      const be = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), berry);
      be.position.set(dx + Math.cos(i * 2.1) * 0.2, 0.4 + Math.sin(i * 1.3) * 0.1, Math.sin(i * 2.1) * 0.2);
      ready.add(be);
    }
  }
  sprout.visible = mid.visible = ready.visible = false;
  g.add(sprout, mid, ready);
  g.userData.crop = { sprout, mid, ready };
  return g;
}

// ---------------------------------------------------------------- shrine (petroglyph stone)
export function shrineArt() {
  const g = new THREE.Group();
  const geo = rockGeo(0.55, "cobble", 3.3, 1);
  geo.scale(0.5, 2.6, 0.95);
  const stone = new THREE.Mesh(geo, rockMaterial({ tint: 0.85 }));
  stone.position.y = 0.6;
  stone.castShadow = true;
  g.add(stone);
  // a pecked spiral + figure glyph, pale against the varnish
  const glyph = new THREE.MeshBasicMaterial({ color: 0xe9d4b0 });
  for (let i = 0; i < 18; i++) {
    const a = i * 0.7, rr = 0.04 + i * 0.012;
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.022, 4, 3), glyph);
    d.position.set(0.29, 0.95 + Math.sin(a) * rr, Math.cos(a) * rr);
    g.add(d);
  }
  for (const [y, z] of [[0.55, -0.12], [0.45, -0.12], [0.35, -0.12], [0.5, -0.2], [0.5, -0.04], [0.25, -0.17], [0.25, -0.07]]) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.022, 4, 3), glyph);
    d.position.set(0.29, y + 0.2, z);
    g.add(d);
  }
  return g;
}

// ---------------------------------------------------------------- landing props
export function crateArt(size) {
  const g = new THREE.Group();
  const body = board(size, size, size, 0.95, "x");
  g.add(body);
  for (const dy of [-size * 0.38, size * 0.38]) {
    const slat = board(size + 0.03, 0.07, size + 0.03, 0.7, "x");
    slat.position.y = dy;
    g.add(slat);
  }
  return g;
}

export function barrelArt() {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.3, 0.3, 0.78, 12, 4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = 1 + (1 - (y / 0.39) ** 2) * 0.12;
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  paint(geo, (c, x, y, z) => c.copy(WOOD).lerp(WOOD_D, (Math.sin(Math.atan2(z, x) * 12) * 0.5 + 0.5) * 0.35));
  const b = new THREE.Mesh(geo, wood());
  b.castShadow = true;
  g.add(b);
  for (const dy of [-0.24, 0.24]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.02, 4, 16), iron());
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = dy;
    g.add(hoop);
  }
  g.position.y = 0.39;
  return g;
}

export function ropeCoilArt() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.26 - i * 0.03, 0.045, 5, 14), rope());
    t.rotation.x = -Math.PI / 2;
    t.position.y = 0.04 + i * 0.06;
    g.add(t);
  }
  return g;
}
