// DOWNRIVER — the ambient ecosystem: birds, fish, reeds, grass, flowers,
// fireflies, dust motes, butterflies, swaying canopies. Pure atmosphere.
import * as THREE from "three";
import { K, G } from "./game.js";
import { W, spawnBurst } from "./world.js";
import { SKY } from "./sky.js";
import { bake } from "./art/bake.js";
import { vcMaterial } from "./art/materials.js";
const flowerMat = vcMaterial({ roughness: 0.75 });

// soft round dot for motes and fireflies (an untextured sprite is a hard square)
let dotTex = null;
function dot() {
  if (dotTex) return dotTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 32;
  const cx = cv.getContext("2d");
  const g = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.6)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  cx.fillStyle = g;
  cx.fillRect(0, 0, 32, 32);
  dotTex = new THREE.CanvasTexture(cv);
  return dotTex;
}

const L = { birds: [], fish: [], reeds: [], grass: [], flies: [], motes: [], butterflies: [], ripples: [], time: 0 };

let s = 21;
function rnd() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }

const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, ...o });

// ---------------------------------------------------------------- builders
function buildBirds() {
  const body = new THREE.ConeGeometry(0.07, 0.42, 4);
  body.rotateX(Math.PI / 2);
  const wing = new THREE.PlaneGeometry(0.52, 0.2);
  wing.translate(0.26, 0, 0);
  const m = mat(0x4a3626, { side: THREE.DoubleSide });
  for (let f = 0; f < 2; f++) {
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const b = new THREE.Mesh(body, m);
      const wl = new THREE.Mesh(wing, m);
      const wr = new THREE.Mesh(wing, m);
      wr.rotation.y = Math.PI;
      g.add(b, wl, wr);
      g.userData = {
        flock: f, i,
        z: f * 190 + rnd() * 120,
        speed: 5.5 + rnd() * 1.5,
        phase: rnd() * 6.28,
      };
      W.scene.add(g);
      L.birds.push({ g, wl, wr });
    }
  }
}

function buildFish() {
  const bodyGeo = new THREE.OctahedronGeometry(0.22);
  bodyGeo.scale(0.7, 0.55, 1.9);
  const shadowGeo = new THREE.CircleGeometry(0.34, 8);
  for (let i = 0; i < 6; i++) {
    const body = new THREE.Mesh(bodyGeo, mat(0x77855f));
    body.visible = false;
    body.castShadow = true;
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: 0x1f7b93, transparent: true, opacity: 0.55 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    W.scene.add(body, shadow);
    L.fish.push({
      body, shadow,
      x: -7 + rnd() * 14, z: rnd() * 380, dir: rnd() * 6.28,
      jumpAt: 3 + rnd() * 10, jumpT: -1,
    });
  }
  // ripple pool
  const ringGeo = new THREE.RingGeometry(0.16, 0.23, 18);
  for (let i = 0; i < 8; i++) {
    const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xeef7f2, transparent: true, opacity: 0 }));
    r.rotation.x = -Math.PI / 2;
    r.visible = false;
    W.scene.add(r);
    L.ripples.push({ mesh: r, t: 1 });
  }
}

export function ripple(x, z, big = false) {
  const r = L.ripples.find((r) => r.t >= 1);
  if (!r) return;
  r.t = 0;
  r.big = big;
  r.mesh.position.set(x, 0.04, z);
  r.mesh.visible = true;
}

function buildFlora() {
  const reedGeo = new THREE.ConeGeometry(0.035, 1, 4);
  reedGeo.translate(0, 0.5, 0);
  const reedMats = [mat(0x6f8248), mat(0x7d8f52), mat(0x5f7340)];
  for (const Ld of K.LANDINGS) {
    // reed clusters at the waterline
    for (let z = Ld.z0 + 2; z < Ld.z1 - 2; z += 5 + rnd() * 4) {
      const cluster = new THREE.Group();
      cluster.position.set(-8.55 - rnd() * 0.5, K.BANK_TOP - 0.15, z + rnd() * 2);
      const n = 3 + Math.floor(rnd() * 4);
      for (let i = 0; i < n; i++) {
        const reed = new THREE.Mesh(reedGeo, reedMats[i % 3]);
        reed.position.set((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5);
        reed.scale.y = 0.7 + rnd() * 0.7;
        reed.castShadow = true;
        cluster.add(reed);
      }
      const reeds = bake(cluster, flowerMat);
      reeds.castShadow = true;
      reeds.userData.phase = rnd() * 6.28;
      W.scene.add(reeds);
      L.reeds.push(reeds);
    }
    // wildflower clusters in the meadow: globemallow, primrose, penstemon
    const FLOWER = [0xf08a3c, 0xfff1d6, 0xd2463a, 0xf3c24b];
    const stemMat = mat(0x6f8248);
    for (let i = 0; i < 16; i++) {
      const f = new THREE.Group();
      const col = FLOWER[i % FLOWER.length];
      const petal = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, emissive: col, emissiveIntensity: 0.06 });
      const n = 3 + Math.floor(rnd() * 4);
      for (let k = 0; k < n; k++) {
        const h = 0.22 + rnd() * 0.22;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, h, 4), stemMat);
        const ox = (rnd() - 0.5) * 0.35, oz = (rnd() - 0.5) * 0.35;
        stem.position.set(ox, h / 2, oz);
        const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), petal);
        head.scale.set(1.3, 0.55, 1.3);
        head.position.set(ox, h, oz);
        f.add(stem, head);
      }
      f.position.set(-9.4 - rnd() * 4.8, K.BANK_TOP - 0.02, Ld.z0 + 2 + rnd() * (Ld.z1 - Ld.z0 - 4));
      const fm = bake(f, flowerMat);
      fm.userData.phase = rnd() * 6.28;
      W.scene.add(fm);
      L.grass.push(fm);
    }
  }
}

function buildFireflies() {
  const m = new THREE.SpriteMaterial({ map: dot(), color: 0xffdf8a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 26; i++) {
    const sp = new THREE.Sprite(m.clone());
    sp.scale.setScalar(0.16);
    const Ld = K.LANDINGS[i % K.LANDINGS.length];
    sp.userData = {
      x: -9 - rnd() * 5, y: 1 + rnd() * 1.8, z: Ld.z0 + 2 + rnd() * (Ld.z1 - Ld.z0 - 4),
      p1: rnd() * 6.28, p2: rnd() * 6.28,
    };
    W.scene.add(sp);
    L.flies.push(sp);
  }
}

function buildMotes() {
  const m = new THREE.SpriteMaterial({ map: dot(), color: 0xfff4dd, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 30; i++) {
    const sp = new THREE.Sprite(m.clone());
    sp.scale.setScalar(0.08 + rnd() * 0.08);
    sp.position.set(-14 + rnd() * 28, 1.5 + rnd() * 9, rnd() * 380);
    sp.userData.phase = rnd() * 6.28;
    W.scene.add(sp);
    L.motes.push(sp);
  }
}

function buildButterflies() {
  const wingGeo = new THREE.PlaneGeometry(0.16, 0.12);
  wingGeo.translate(0.08, 0, 0);
  const cols = [0xf2e3c2, 0xd9a1c9, 0xc96f5a];
  const bushes = W.nodes.filter((n) => n.type === "bush");
  for (let i = 0; i < Math.min(6, bushes.length * 2); i++) {
    const bush = bushes[i % bushes.length];
    const g = new THREE.Group();
    const m = mat(cols[i % 3], { side: THREE.DoubleSide });
    const wl = new THREE.Mesh(wingGeo, m);
    const wr = new THREE.Mesh(wingGeo, m);
    wr.rotation.y = Math.PI;
    g.add(wl, wr);
    g.userData = { bush, r: 0.8 + rnd(), h: 0.6 + rnd() * 0.8, p: rnd() * 6.28, sp: 0.6 + rnd() * 0.7 };
    W.scene.add(g);
    L.butterflies.push({ g, wl, wr });
  }
}

function buildDriftwood() {
  W.driftwood = [];
  L.drift = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 1.7, 7), mat(0x8a5f38));
    log.rotation.z = Math.PI / 2;
    for (const dx of [-0.85, 0.85]) {
      const end = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 7), mat(0xc9a06a));
      end.rotation.z = Math.PI / 2;
      end.position.x = dx;
      g.add(end);
    }
    g.add(log);
    g.visible = false;
    g.traverse((o) => (o.userData.driftIdx = i));
    W.scene.add(g);
    W.driftwood.push(g);
    L.drift.push({ g, active: false, phase: rnd() * 6 });
  }
  L.driftAt = 12 + rnd() * 15;
}

export function claimDrift(idx) {
  const d = L.drift[idx];
  if (!d || !d.active) return;
  d.active = false;
  d.g.visible = false;
  ripple(d.g.position.x, d.g.position.z, true);
}

// message bottles — notes from wayfarers upstream, rarer than driftwood
const NOTES = [
  "“BUILD HIGHER THAN YOU THINK YOU NEED.”",
  "“THE SNAPPERS SLEEP AT FIRST LIGHT. SWIM THEN.”",
  "“I NAMED MY GOAT CHALK. FEED ONE, YOU'LL SEE.”",
  "“THE BLACK STONE BREAKS. THE SECOND PICK KNOWS HOW.”",
  "“JAM KEEPS. BERRIES DON'T. PLAN FOR WINTER.”",
  "“DON'T FIGHT THE MAW FROM THE SAND. BUILD FIRST.”",
  "“THERE IS A DELTA. I HAVE SEEN THE GULLS.”",
  "“TO WHOEVER READS THIS: THE ROAD YOU'RE ON, I STARTED. FINISH IT.”",
];

function buildBottle() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.42, 7),
    new THREE.MeshLambertMaterial({ color: 0x6fae9a, transparent: true, opacity: 0.85 }));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 7),
    new THREE.MeshLambertMaterial({ color: 0x6fae9a, transparent: true, opacity: 0.85 }));
  neck.position.y = 0.28;
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 7), mat(0xc9a06a));
  cork.position.y = 0.38;
  const note = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.07), mat(0xfff6e2));
  g.add(body, neck, cork, note);
  g.rotation.z = 1.2; // bobbing on its side
  g.visible = false;
  g.traverse((o) => (o.userData.bottleIdx = 0));
  W.scene.add(g);
  W.bottles = [g];
  L.bottle = { g, active: false, at: 40 + rnd() * 60 };
}

export function claimBottle() {
  const b = L.bottle;
  if (!b || !b.active) return null;
  b.active = false;
  b.g.visible = false;
  ripple(b.g.position.x, b.g.position.z, true);
  return NOTES[Math.floor(rnd() * NOTES.length)];
}

export function initLife() {
  buildBirds();
  buildFish();
  buildFlora();
  buildFireflies();
  buildMotes();
  buildButterflies();
  buildDriftwood();
  buildBottle();
}

// ---------------------------------------------------------------- update
export function updateLife(dt) {
  L.time += dt;
  const t = L.time;
  const p = G.player;

  // birds — V formations cruising the canyon
  for (const { g, wl, wr } of L.birds) {
    const u = g.userData;
    u.z += u.speed * dt;
    if (u.z > 400) u.z = -20;
    const lead = Math.sin(t * 0.22 + u.flock * 3) * 5;
    const offX = (u.i - 1.5) * 0.9, offZ = -Math.abs(u.i - 1.5) * 1.1;
    g.position.set(lead + offX, 26 + u.flock * 4 + Math.sin(t * 0.8 + u.phase) * 0.6, u.z + offZ);
    g.rotation.y = 0; // facing +z (downstream)
    const flap = Math.sin(t * 9 + u.phase) * 0.7;
    wl.rotation.z = 0.25 + flap;
    wr.rotation.z = -0.25 - flap;
    g.visible = SKY.dayness > 0.25;
  }

  // fish — cruise as shadows, occasionally leap
  for (const f of L.fish) {
    if (f.jumpT < 0) {
      f.dir += (rnd() - 0.5) * 0.6 * dt;
      f.x += Math.cos(f.dir) * 0.9 * dt;
      f.z += Math.sin(f.dir) * 0.9 * dt + 0.4 * dt;
      f.x = THREE.MathUtils.clamp(f.x, -7.5, 13);
      if (Math.abs(f.z - p.z) > 60) f.z = p.z + (rnd() * 80 - 20);
      f.shadow.position.set(f.x, 0.02, f.z);
      f.shadow.visible = true;
      f.jumpAt -= dt;
      if (f.jumpAt <= 0) { f.jumpT = 0; f.shadow.visible = false; ripple(f.x, f.z); }
    } else {
      f.jumpT += dt;
      const k = f.jumpT / 0.75;
      if (k >= 1) {
        f.jumpT = -1;
        f.jumpAt = 5 + rnd() * 11;
        f.body.visible = false;
        ripple(f.x, f.z, true);
        spawnBurst(f.x, 0.15, f.z, 0xeef7f2, 5);
      } else {
        f.body.visible = true;
        f.body.position.set(f.x, Math.sin(k * Math.PI) * 0.9, f.z + k * 1.4);
        f.body.rotation.x = -Math.PI * (k - 0.5) * 0.9;
      }
    }
  }

  // ripples
  for (const r of L.ripples) {
    if (r.t >= 1) { r.mesh.visible = false; continue; }
    r.t += dt / (r.big ? 1.1 : 0.8);
    const s = 1 + r.t * (r.big ? 9 : 5);
    r.mesh.scale.setScalar(s);
    r.mesh.material.opacity = 0.65 * (1 - r.t);
  }

  // flora sway
  for (const c of L.reeds) c.rotation.z = Math.sin(t * 1.25 + c.userData.phase) * 0.09;
  for (const g of L.grass) g.rotation.z = Math.sin(t * 1.6 + g.userData.phase) * 0.05;

  // canopy sway (visible tree blobs)
  for (const n of W.nodes) {
    if (n.type !== "tree" || !n.blobs) continue;
    for (const b of n.blobs) {
      if (!b.visible) continue;
      b.rotation.z = Math.sin(t * 0.9 + b.userData.phase) * 0.05;
      b.rotation.x = Math.cos(t * 0.7 + b.userData.phase) * 0.03;
    }
  }

  // fireflies — night only, lazy orbits
  for (const sp of L.flies) {
    const u = sp.userData;
    sp.position.set(
      u.x + Math.sin(t * 0.5 + u.p1) * 0.8,
      u.y + Math.sin(t * 0.9 + u.p2) * 0.4,
      u.z + Math.cos(t * 0.4 + u.p1) * 0.8
    );
    sp.material.opacity = SKY.night * (0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2 + u.p2)));
  }

  // dust motes — day shimmer, drifting downstream
  for (const sp of L.motes) {
    sp.position.z += 0.5 * dt;
    sp.position.y += Math.sin(t * 0.6 + sp.userData.phase) * 0.1 * dt;
    if (sp.position.z > 385) sp.position.z = -4;
    sp.material.opacity = 0.22 * SKY.dayness * (1 - W.wet); // dust settles in the rain
  }

  // driftwood — free wood, if you catch it before it's gone
  L.driftAt -= dt;
  if (L.driftAt <= 0) {
    L.driftAt = 18 + rnd() * 24;
    const free = L.drift.find((d) => !d.active);
    if (free) {
      free.active = true;
      free.g.visible = true;
      free.g.position.set(-5 + rnd() * 10, 0.08, p.z - 55);
    }
  }
  for (const d of L.drift) {
    if (!d.active) continue;
    d.g.position.z += 3.1 * dt;
    d.g.position.y = 0.06 + Math.sin(t * 1.8 + d.phase) * 0.05;
    d.g.rotation.y += dt * 0.15;
    if (Math.random() < dt * 0.7) ripple(d.g.position.x, d.g.position.z);
    if (d.g.position.z > p.z + 65) { d.active = false; d.g.visible = false; }
  }

  // a message bottle, now and then
  if (L.bottle) {
    const b = L.bottle;
    if (!b.active) {
      b.at -= dt;
      if (b.at <= 0) {
        b.at = 70 + rnd() * 90;
        b.active = true;
        b.g.visible = true;
        b.g.position.set(-4 + rnd() * 8, 0.08, p.z - 50);
      }
    } else {
      b.g.position.z += 2.9 * dt;
      b.g.position.y = 0.06 + Math.sin(t * 2.2) * 0.05;
      b.g.rotation.y += dt * 0.4;
      if (Math.random() < dt * 0.5) ripple(b.g.position.x, b.g.position.z);
      if (b.g.position.z > p.z + 60) { b.active = false; b.g.visible = false; }
    }
  }

  // butterflies — flutter around bushes, day only
  for (const { g, wl, wr } of L.butterflies) {
    const u = g.userData;
    const a = t * u.sp + u.p;
    g.position.set(
      u.bush.x + Math.cos(a) * u.r,
      K.BANK_TOP + u.h + Math.sin(t * 2.1 + u.p) * 0.18,
      u.bush.z + Math.sin(a * 1.3) * u.r
    );
    const flap = Math.sin(t * 16 + u.p) * 1.0;
    wl.rotation.z = flap;
    wr.rotation.z = -flap;
    g.rotation.y = -a;
    g.visible = SKY.dayness > 0.35;
  }
}
