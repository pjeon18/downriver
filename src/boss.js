// DOWNRIVER — THE RIVER MAW. An ancient snapper the size of a raft guards the
// last stretch before the Frontier. Telegraphed lunges, water-spit arcs, and a
// beached weak window: put stones IN THE MOUTH.
import * as THREE from "three";
import { K, G, give, learn } from "./game.js";
import { W, spawnBurst, punch, flyItem } from "./world.js";
import { P, damage } from "./player.js";
import { ripple } from "./life.js";
import { toast, banner } from "./hud.js";
import { broadcastEdit } from "./net.js";

const ARENA = { z0: 286, z1: 308, cx: 2, cz: 296 };
export const MAW = { on: false, hp: 14, max: 14, phase: "dormant", t: 0 };
export function bossPos() { return g ? g.position : null; }

const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
let g = null, jaw = null, eyes = [], mats = [];
let flashT = 0, cycle = 0;
let telegraphTarget = new THREE.Vector3();
let lungeFrom = new THREE.Vector3(), lungeTo = new THREE.Vector3();
const blobs = [];

export function initBoss() {
  G.boss = MAW;
  if (G.maw.dead) return;
  g = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.85, 4.4), mat(0x39493d, { flatShading: true }));
  body.position.set(0, 0.1, -0.6);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 2.4), mat(0x41544a, { flatShading: true }));
  snout.position.set(0, 0.28, 2.2);
  const jawGeo = new THREE.BoxGeometry(1.32, 0.3, 2.3);
  jawGeo.translate(0, -0.1, 1.15); // hinge at the back of the mouth
  jaw = new THREE.Mesh(jawGeo, mat(0x2f3d34, { flatShading: true }));
  jaw.position.set(0, 0.05, 1.05);
  const gullet = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.3, 1.6), mat(0x8a2a20));
  gullet.position.set(0, 0.12, 2.2);
  for (const dz of [0.6, 1.1, 1.6]) { // teeth
    for (const dx of [-0.55, 0.55]) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 4), mat(0xfff6e2));
      tooth.rotation.x = Math.PI;
      tooth.position.set(dx, 0.08, dz + 1);
      g.add(tooth);
    }
  }
  for (const dx of [-0.42, 0.42]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.1), new THREE.MeshBasicMaterial({ color: 0xf0b04a }));
    eye.position.set(dx, 0.6, 1.4);
    g.add(eye);
    eyes.push(eye);
  }
  for (let i = 0; i < 3; i++) { // back ridges
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.7, 4), mat(0x2f3d34, { flatShading: true }));
    fin.position.set(0, 0.6, -0.4 - i * 1.1);
    fin.rotation.x = -0.3;
    g.add(fin);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 2.2), mat(0x39493d, { flatShading: true }));
  tail.geometry.translate(0, 0, -1.1);
  tail.position.set(0, 0, -2.6);
  g.add(body, snout, jaw, gullet, tail);
  g.traverse((o) => { if (o.isMesh && o.material.emissive) { o.castShadow = true; mats.push(o.material); } });
  g.position.set(ARENA.cx, -0.35, ARENA.cz);
  W.scene.add(g);

  // spit blobs
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), mat(0x64d4e8, { transparent: true, opacity: 0.9 }));
    b.visible = false;
    W.scene.add(b);
    blobs.push({ mesh: b, t: 1, from: new THREE.Vector3(), to: new THREE.Vector3() });
  }
}

function setPhase(ph, t = 0) {
  MAW.phase = ph;
  MAW.t = t;
}

function mouthPos(out) {
  return out.set(0, 0.2, 2.4).applyMatrix4(g.matrixWorld);
}

const tmpV = new THREE.Vector3();

// stones call in here first — returns true if the Maw ate the hit
export function tryHitBoss(pos) {
  if (!g || G.maw.dead || MAW.phase === "dormant") return false;
  if (MAW.phase === "beached" && pos.distanceTo(mouthPos(tmpV)) < 1.7) {
    hit(2, true);
    return true;
  }
  if (pos.distanceTo(g.position) < 2.9) {
    hit(1, false);
    return true;
  }
  return false;
}

function hit(n, inMouth) {
  MAW.hp -= n;
  flashT = 0.15;
  punch(g, inMouth ? 0.2 : 0.1);
  spawnBurst(g.position.x, 0.5, g.position.z, inMouth ? 0xff8a5a : 0xeef7f2, inMouth ? 12 : 6);
  ripple(g.position.x, g.position.z, true);
  if (inMouth) toast("RIGHT IN THE GULLET");
  if (MAW.hp <= 0) die(false);
}

function die(remote) {
  if (G.maw.dead) return;
  G.maw.dead = true;
  G.dirty = true;
  MAW.on = false;
  setPhase("dead");
  G.slowT = 0.5;
  W.shake = Math.min(0.7, W.shake + 0.4);
  banner("THE MAW IS STILL", "THE WAY DOWNSTREAM IS YOURS");
  for (let i = 0; i < 3; i++) {
    spawnBurst(g.position.x + (i - 1) * 1.5, 0.4, g.position.z + (i - 1), 0xeef7f2, 14);
    ripple(g.position.x + (i - 1) * 2, g.position.z + i, true);
  }
  if (!remote) {
    flyItem(g.position.x, 0.6, g.position.z, "tooth", () => {
      give("tooth", 1);
      give("fish", 3);
      toast("THE MAW'S TOOTH — PROOF, AND A PROMISE");
    });
    broadcastEdit({ op: "mawDead" });
  }
}

export function killBossRemote() {
  die(true);
}

export function updateBoss(dt) {
  if (!g) return;
  const p = G.player;

  if (MAW.phase === "dead") {
    g.position.y -= dt * 0.5;
    if (g.position.y < -2.5) { W.scene.remove(g); g = null; }
    return;
  }
  if (G.maw.dead) return;

  // hit flash
  if (flashT > 0) {
    flashT -= dt;
    mats.forEach((m) => m.emissive.setHex(flashT > 0 ? 0x7a2418 : 0x000000));
  }

  // wake
  if (MAW.phase === "dormant") {
    if (p.z > ARENA.z0 && p.z < ARENA.z1 + 6 && !G.dead) {
      setPhase("patrol");
      MAW.on = true;
      learn("c:maw");
      G.slowT = 0.4;
      W.shake = Math.min(0.6, W.shake + 0.3);
      banner("THE RIVER MAW", "IT REMEMBERS EVERY BRIDGE EVER BUILT HERE");
      for (let i = 0; i < 3; i++) ripple(g.position.x + i - 1, g.position.z + i, true);
    }
    return;
  }

  MAW.on = Math.abs(p.z - ARENA.cz) < 30;
  MAW.t += dt;

  if (MAW.phase === "patrol") {
    const px = ARENA.cx + Math.sin(MAW.t * 0.55) * 5;
    const pz = ARENA.cz + Math.sin(MAW.t * 0.34) * 8;
    const dx = px - g.position.x, dz = pz - g.position.z;
    g.position.x += dx * Math.min(1, 2 * dt);
    g.position.z += dz * Math.min(1, 2 * dt);
    g.position.y = -0.35 + Math.sin(MAW.t * 1.2) * 0.06;
    if (Math.hypot(dx, dz) > 0.05) g.rotation.y = Math.atan2(dx, dz);
    jaw.rotation.x = Math.max(0, jaw.rotation.x - dt * 1.5);
    if (Math.random() < dt * 0.8) ripple(g.position.x, g.position.z);
    // next move, only while the player is close enough to threaten
    if (MAW.t > 5 + (cycle % 3) && Math.abs(p.z - ARENA.cz) < 22) {
      cycle++;
      telegraphTarget.set(THREE.MathUtils.clamp(p.x, -11.6, 9), 0, p.z);
      setPhase(cycle % 2 ? "telegraph" : "spit");
      eyes.forEach((e) => e.material.color.setHex(0xffffff));
    }
  } else if (MAW.phase === "telegraph") {
    // the wake races toward you — read it and step back
    if (Math.random() < dt * 8) {
      const f = Math.min(1, MAW.t / 1.1);
      ripple(
        g.position.x + (telegraphTarget.x - g.position.x) * f,
        g.position.z + (telegraphTarget.z - g.position.z) * f
      );
    }
    if (MAW.t > 1.1) {
      lungeFrom.copy(g.position);
      lungeTo.copy(telegraphTarget);
      setPhase("lunge");
      eyes.forEach((e) => e.material.color.setHex(0xff4a30));
    }
  } else if (MAW.phase === "lunge") {
    const f = Math.min(1, MAW.t / 0.5);
    g.position.lerpVectors(lungeFrom, lungeTo, f * f);
    g.position.y = -0.35 + Math.sin(f * Math.PI) * 0.35;
    g.rotation.y = Math.atan2(lungeTo.x - lungeFrom.x, lungeTo.z - lungeFrom.z);
    if (f >= 1) {
      W.shake = Math.min(0.6, W.shake + 0.3);
      spawnBurst(g.position.x, 0.4, g.position.z, 0xeef7f2, 16);
      ripple(g.position.x, g.position.z, true);
      if (Math.hypot(p.x - g.position.x, p.z - g.position.z) < 2.6) {
        damage(24, "THE MAW");
        P.vel.x = -9;
        P.vel.y = 5;
      }
      setPhase("beached");
      toast("IT'S BEACHED — HIT THE MOUTH");
    }
  } else if (MAW.phase === "beached") {
    jaw.rotation.x = Math.min(0.62, jaw.rotation.x + dt * 2.4);
    g.position.y = Math.min(0.05, g.position.y + dt * 0.5);
    if (MAW.t > 3.2) {
      setPhase("recover");
      eyes.forEach((e) => e.material.color.setHex(0xf0b04a));
    }
  } else if (MAW.phase === "recover") {
    jaw.rotation.x = Math.max(0, jaw.rotation.x - dt * 2);
    g.position.x += (ARENA.cx - g.position.x) * Math.min(1, 1.6 * dt);
    g.position.y += (-0.35 - g.position.y) * Math.min(1, 2 * dt);
    if (MAW.t > 1.1) setPhase("patrol", Math.random() * 3);
  } else if (MAW.phase === "spit") {
    g.rotation.y = Math.atan2(p.x - g.position.x, p.z - g.position.z);
    g.position.y = -0.2;
    if ((MAW.t > 0.35 && !blobs[0].fired) || (MAW.t > 0.95 && !blobs[1].fired)) {
      const b = blobs[MAW.t > 0.95 ? 1 : 0];
      b.fired = true;
      b.t = 0;
      mouthPos(b.from);
      b.to.set(p.x, 0.1, p.z);
      b.mesh.visible = true;
      ripple(b.to.x, b.to.z, true); // the warning marker
    }
    if (MAW.t > 1.5) {
      blobs.forEach((b) => (b.fired = false));
      setPhase("patrol", Math.random() * 2);
      eyes.forEach((e) => e.material.color.setHex(0xf0b04a));
    }
  }

  // spit blobs in flight
  for (const b of blobs) {
    if (b.t >= 1) { b.mesh.visible = false; continue; }
    b.t += dt / 0.85;
    if (b.t >= 1) {
      b.mesh.visible = false;
      spawnBurst(b.to.x, 0.3, b.to.z, 0x64d4e8, 10);
      ripple(b.to.x, b.to.z, true);
      if (Math.hypot(p.x - b.to.x, p.z - b.to.z) < 1.6) damage(12, "THE MAW");
      continue;
    }
    b.mesh.position.lerpVectors(b.from, b.to, b.t);
    b.mesh.position.y += Math.sin(b.t * Math.PI) * 2.2;
  }
}
