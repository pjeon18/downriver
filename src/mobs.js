// DOWNRIVER — river snappers: lazy circling shapes that lock on the moment
// you're in their water. The river is not yours yet.
import * as THREE from "three";
import { G, give, learn } from "./game.js";
import { W, spawnBurst, punch, flyItem, groundAtR } from "./world.js";
import { P, damage } from "./player.js";
import { ripple } from "./life.js";
import { toast } from "./hud.js";
import { tryHitBoss } from "./boss.js";

export const SNAPPERS = [];
const HOMES = [
  { x: 2, z: 58 }, { x: -2, z: 92 }, { x: 4, z: 122 },
  { x: 1, z: 205 }, { x: -3, z: 240 }, { x: 3, z: 278 }, { x: 0, z: 356 },
];

const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });

export function initMobs() {
  for (const home of HOMES) {
    const g = new THREE.Group();
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.2, 1.1), mat(0x4e5c49, { flatShading: true }));
    snout.position.set(0, 0.02, 0.55);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.28, 0.8), mat(0x44523f, { flatShading: true }));
    skull.position.set(0, 0.04, -0.25);
    const eyes = [];
    for (const dx of [-0.2, 0.2]) {
      const socket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), mat(0x3a4636));
      socket.position.set(dx, 0.2, -0.05);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), new THREE.MeshBasicMaterial({ color: 0xf0b04a }));
      eye.position.set(dx, 0.22, 0.04);
      g.add(socket, eye);
      eyes.push(eye);
    }
    for (const dz of [0.75, 0.45]) { // nostrils / brow bumps
      const bump = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.1), mat(0x3a4636));
      bump.position.set(dz > 0.6 ? 0.12 : -0.12, 0.13, dz);
      g.add(bump);
    }
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.9), mat(0x44523f, { flatShading: true }));
    tail.geometry.translate(0, 0, -0.45);
    tail.position.set(0, 0, -0.62);
    g.add(snout, skull, tail);
    g.position.set(home.x, -0.02, home.z);
    W.scene.add(g);
    const mats = [];
    g.traverse((o) => { if (o.isMesh && o.material.emissive) mats.push(o.material); });
    SNAPPERS.push({
      g, tail, eyes, home, mats,
      a: Math.random() * 6.28, mode: "idle",
      cd: 0, wake: 0, vx: 0, vz: 0, warned: false,
      hp: 3, dead: false, respawnAt: 0, flashT: 0,
    });
  }

  // stone pool for the sling
  const stoneGeo = new THREE.DodecahedronGeometry(0.1);
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(stoneGeo, mat(0xb3aca0, { flatShading: true }));
    m.visible = false;
    m.castShadow = true;
    W.scene.add(m);
    STONES.push({ mesh: m, vel: new THREE.Vector3(), life: 0 });
  }
}

// ---------------------------------------------------------------- combat
const STONES = [];

export function throwStone(origin, vel) {
  const s = STONES.find((s) => s.life <= 0);
  if (!s) return;
  s.mesh.position.copy(origin);
  s.vel.copy(vel);
  s.life = 2.4;
  s.mesh.visible = true;
}

function hitSnapper(s, idx) {
  s.hp--;
  s.flashT = 0.14;
  punch(s.g, 0.3);
  spawnBurst(s.g.position.x, 0.3, s.g.position.z, 0xeef7f2, 8);
  ripple(s.g.position.x, s.g.position.z, true);
  if (s.hp <= 0) {
    killSnapper(idx, false);
    // the kill beat: a breath of slow-mo, and the reward swims home to you
    G.slowT = 0.34;
    W.shake = Math.min(0.6, W.shake + 0.22);
    flyItem(s.g.position.x, 0.4, s.g.position.z, "fish", () => {
      give("fish", 1);
      toast("SNAPPER DOWN — IT DROPPED ITS LUNCH (+1 FISH)");
    });
    import("./net.js").then((net) => net.broadcastEdit({ op: "snapKill", i: idx }));
  }
}

export function killSnapper(idx, remote) {
  const s = SNAPPERS[idx];
  if (!s || s.dead) return;
  s.dead = true;
  s.mode = "idle";
  s.respawnAt = Date.now() + 90000;
  s.eyes.forEach((e) => e.material.color.setHex(0x666666));
  if (remote) ripple(s.g.position.x, s.g.position.z, true);
}

export function updateMobs(dt) {
  const p = G.player;
  updateGoat(dt);

  // stones in flight
  for (const st of STONES) {
    if (st.life <= 0) continue;
    st.life -= dt;
    st.vel.y -= 11 * dt;
    st.mesh.position.addScaledVector(st.vel, dt);
    st.mesh.rotation.x += dt * 9;
    const sp = st.mesh.position;
    let spent = st.life <= 0;
    if (!spent && tryHitBoss(sp)) spent = true;
    for (let i = 0; i < SNAPPERS.length && !spent; i++) {
      const s = SNAPPERS[i];
      if (s.dead) continue;
      if (sp.distanceTo(s.g.position) < 1.05) { hitSnapper(s, i); spent = true; }
    }
    if (!spent && sp.y < 0.05 && Math.abs(sp.x) < 15) {
      spawnBurst(sp.x, 0.15, sp.z, 0xeef7f2, 4);
      ripple(sp.x, sp.z);
      spent = true;
    }
    if (!spent && (sp.y < -1 || sp.x < -15.2)) spent = true;
    if (spent) { st.life = 0; st.mesh.visible = false; }
  }

  for (let si = 0; si < SNAPPERS.length; si++) {
    const s = SNAPPERS[si];

    // death: sink, then respawn at home later
    if (s.dead) {
      if (s.g.visible) {
        s.g.position.y -= dt * 0.5;
        if (s.g.position.y < -1.4) s.g.visible = false;
      }
      if (Date.now() >= s.respawnAt) {
        s.dead = false;
        s.hp = 3;
        s.g.visible = true;
        s.g.position.set(s.home.x, -0.02, s.home.z);
        s.eyes.forEach((e) => e.material.color.setHex(0xf0b04a));
        ripple(s.home.x, s.home.z, true);
      }
      continue;
    }

    // hit flash
    if (s.flashT > 0) {
      s.flashT -= dt;
      s.mats.forEach((m) => m.emissive.setHex(s.flashT > 0 ? 0x7a2418 : 0x000000));
    }

    const dx = p.x - s.g.position.x;
    const dz = p.z - s.g.position.z;
    const pd = Math.hypot(dx, dz);
    // at low water the snappers doze — the dawn hour is yours
    const hunting = P.swim && pd < 24 && !G.dead && !W.lowWater;

    if (W.lowWater) {
      if (s.mode !== "asleep") {
        s.mode = "asleep";
        s.eyes.forEach((e) => e.material.color.setHex(0x777777));
      }
      s.g.position.y = -0.06 + Math.sin(W.time * 0.7 + s.a) * 0.015; // slow doze bob
      s.tail.rotation.y = Math.sin(W.time * 0.8 + s.a) * 0.08;
      continue;
    } else if (s.mode === "asleep") {
      s.mode = "idle";
      s.eyes.forEach((e) => e.material.color.setHex(0xf0b04a));
    }

    if (hunting) {
      if (s.mode !== "aggro") {
        s.mode = "aggro";
        learn("c:snapper");
        s.eyes.forEach((e) => e.material.color.setHex(0xff4a30));
        if (!s.warned) { s.warned = true; }
        ripple(s.g.position.x, s.g.position.z, true);
      }
      const sp = 4.7;
      s.vx = (dx / (pd || 1)) * sp;
      s.vz = (dz / (pd || 1)) * sp;
      s.cd -= dt;
      if (pd < 1.15 && s.cd <= 0) {
        s.cd = 1.3;
        damage(16, "THE RIVER");
        // knock the swimmer toward the nearest shore
        P.vel.x = p.x < 0 ? -7 : 7;
        p.x += P.vel.x * 0.12;
        spawnBurst(p.x, 0.25, p.z, 0xeef7f2, 14);
        ripple(p.x, p.z, true);
        W.shake = Math.min(0.6, W.shake + 0.3);
      }
    } else {
      if (s.mode !== "idle") {
        s.mode = "idle";
        s.warned = false;
        s.eyes.forEach((e) => e.material.color.setHex(0xf0b04a));
      }
      // lazy circles around home
      s.a += 0.45 * dt;
      const tx = s.home.x + Math.cos(s.a) * 2.6;
      const tz = s.home.z + Math.sin(s.a) * 2.6;
      s.vx = (tx - s.g.position.x) * 0.9;
      s.vz = (tz - s.g.position.z) * 0.9;
    }

    s.g.position.x = THREE.MathUtils.clamp(s.g.position.x + s.vx * dt, -13, 13.5);
    s.g.position.z += s.vz * dt;
    s.g.position.y = -0.02 + Math.sin(W.time * 1.3 + s.a) * 0.02;
    if (Math.hypot(s.vx, s.vz) > 0.1) {
      s.g.rotation.y = Math.atan2(s.vx, s.vz);
    }
    s.tail.rotation.y = Math.sin(W.time * (s.mode === "aggro" ? 11 : 4) + s.a) * 0.5;

    s.wake -= dt;
    if (s.wake <= 0) {
      s.wake = s.mode === "aggro" ? 0.5 : 2.2;
      ripple(s.g.position.x, s.g.position.z);
    }
  }
}

// tells the HUD/player something is locked on (swim warning)
export function anyHunting() {
  return SNAPPERS.some((s) => s.mode === "aggro");
}

// ---------------------------------------------------------------- the goat
// A skittish ledge goat. Three berries buys a friend for life: it follows,
// and its nose finds you bonus materials while it's near.
export const GOAT = { g: null, home: { x: -13.5, z: 85 }, bleat: 0 };

export function initGoat() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.85), mat(0xf2ead8));
  body.position.y = 0.55;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.34), mat(0xf2ead8));
  head.position.set(0, 0.86, 0.5);
  for (const dxh of [-0.09, 0.09]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 4), mat(0xd9c49a));
    horn.position.set(dxh, 1.06, 0.42);
    horn.rotation.x = -0.4;
    g.add(horn);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.02), mat(0x2a2118));
    eye.position.set(dxh * 1.4, 0.9, 0.68);
    g.add(eye);
  }
  const beard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.08), mat(0xd9c49a));
  beard.position.set(0, 0.68, 0.6);
  const legs = [];
  for (const [lx, lz] of [[-0.18, 0.3], [0.18, 0.3], [-0.18, -0.3], [0.18, -0.3]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.12), mat(0xe0d4bc));
    leg.geometry.translate(0, -0.18, 0);
    leg.position.set(lx, 0.36, lz);
    g.add(leg);
    legs.push(leg);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.06), mat(0xf2ead8));
  tail.position.set(0, 0.62, -0.46);
  g.add(body, head, beard, tail);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.position.set(GOAT.home.x, 1.3, GOAT.home.z); // on the second ledge
  W.scene.add(g);
  GOAT.g = g;
  GOAT.legs = legs;
}

export function goatDist() {
  if (!GOAT.g) return 999;
  return Math.hypot(GOAT.g.position.x - G.player.x, GOAT.g.position.z - G.player.z);
}

export function feedGoat() {
  if (G.goat.tamed || G.inv.berry <= 0) return;
  G.inv.berry--;
  G.goat.fed++;
  G.dirty = true;
  spawnBurst(GOAT.g.position.x, GOAT.g.position.y + 1, GOAT.g.position.z, 0xf2a6b8, 8);
  punch(GOAT.g, 0.18);
  if (G.goat.fed >= 3) {
    G.goat.tamed = true;
    learn("c:goat");
    toast("THE GOAT IS YOURS — IT NOSES OUT EXTRAS NOW");
  } else {
    toast("THE GOAT CHEWS THOUGHTFULLY (" + G.goat.fed + "/3)");
  }
}

export function goatBonus() {
  return G.goat.tamed && goatDist() < 8 && Math.random() < 0.25;
}

function updateGoat(dt) {
  const g = GOAT.g;
  if (!g) return;
  const p = G.player;
  let vx = 0, vz = 0;

  if (G.goat.tamed) {
    const tx = THREE.MathUtils.clamp(p.x, -14, -9);
    const tz = p.z - 1.6;
    const dx = tx - g.position.x, dz = tz - g.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.4) {
      const sp = Math.min(5.5, d);
      vx = (dx / d) * sp;
      vz = (dz / d) * sp;
      const nx = g.position.x + vx * dt, nz = g.position.z + vz * dt;
      const ground = groundAtR(nx, nz, 0.25, g.position.y + 0.6);
      if (ground !== null && ground > 0.1) {
        g.position.x = nx; g.position.z = nz;
        g.position.y += (ground - g.position.y) * Math.min(1, 10 * dt);
      } else {
        // won't cross water: waits at the edge and complains occasionally
        GOAT.bleat -= dt;
        if (GOAT.bleat <= 0 && d < 20) { GOAT.bleat = 9; toast("MEHHH. (THE GOAT WANTS A PATH)"); }
        vx = vz = 0;
      }
    }
  } else {
    // wander the home ledge
    g.position.z = GOAT.home.z + Math.sin(W.time * 0.4) * 1.1;
    g.position.x = GOAT.home.x + Math.sin(W.time * 0.23) * 0.5;
    vz = Math.cos(W.time * 0.4);
  }

  const moving = Math.abs(vx) + Math.abs(vz) > 0.3;
  if (moving) g.rotation.y = Math.atan2(vx, vz);
  const trot = moving ? Math.sin(W.time * 11) * 0.5 : 0;
  GOAT.legs.forEach((leg, i) => (leg.rotation.x = (i % 2 ? trot : -trot)));
}
