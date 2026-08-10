// DOWNRIVER — the explorer: mesh, movement/physics, vitals, two camera rigs.
import * as THREE from "three";
import { K, G, key, isLanding } from "./game.js";
import { W, groundAt, groundAtR, solidHit, spawnBurst, carvedAt } from "./world.js";
import { SKY } from "./sky.js";
import { toast, banner, setFade } from "./hud.js";

const UP = new THREE.Vector3(0, 1, 0);
const R = 0.42, H = 1.5; // capsule radius / height

export const P = {
  mesh: null, upper: null, legs: [], arms: [], eyes: [],
  vel: { x: 0, y: 0, z: 0 },
  onGround: true, swim: false, climb: false,
  yaw: 0, animT: 0,
  stride: 0, chopT: 0,             // distance-driven gait / tool swing phase
  squashAmp: 0, squashT: 1,        // squash & stretch spring
  blinkAt: 3, blinkT: 0,
  camPos: new THREE.Vector3(), camLook: new THREE.Vector3(),
  deadT: 0,
};

// Chunky voxel explorer — proportions after the Pirate Nation avatars (CC0):
// oversized cube head, painted-pixel eyes, blush cheeks, stubby swinging limbs.
// Shared with co-op ghosts (each peer gets their own pack color).
export function buildExplorerMesh(accent = 0xe8552f) {
  const g = new THREE.Group();
  const mat = (c, o) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const box = (w, h, d, c) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));

  const upper = new THREE.Group();

  // head: big skin-tone cube with pixel eyes and a dark hair cap
  const head = box(0.52, 0.46, 0.48, 0xe8c39a);
  head.position.y = 1.3;
  const eyes = [];
  for (const dx of [-0.11, 0.11]) {
    const eye = box(0.06, 0.09, 0.02, 0x2a2118);
    eye.position.set(dx, 1.31, 0.245);
    upper.add(eye);
    eyes.push(eye);
  }
  for (const dx of [-0.19, 0.19]) { // blush
    const cheek = box(0.08, 0.05, 0.02, 0xf2a6b8);
    cheek.position.set(dx, 1.22, 0.245);
    upper.add(cheek);
  }
  const hair = box(0.54, 0.12, 0.5, 0x4a3020);
  hair.position.set(0, 1.5, -0.02);
  // straw hat (kept from the old explorer — it's his silhouette)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.05, 10), mat(0xd9c49a));
  brim.position.y = 1.56;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.16, 10), mat(0xd0b98a));
  crown.position.y = 1.65;

  // torso: cream shirt, dark belt
  const torso = box(0.46, 0.5, 0.3, 0xf2e7d2);
  torso.position.y = 0.83;
  const belt = box(0.47, 0.08, 0.31, 0x4a3020);
  belt.position.y = 0.62;

  // backpack: the accent color (orange for you, a new hue per co-op friend)
  const pack = box(0.36, 0.4, 0.18, accent);
  pack.position.set(0, 0.92, -0.26);
  const roll = box(0.4, 0.12, 0.14, 0xd9c49a);
  roll.position.set(0, 1.16, -0.25);

  upper.add(head, hair, brim, crown, torso, belt, pack, roll);

  const arms = [];
  for (const dx of [-0.3, 0.3]) {
    const geo = new THREE.BoxGeometry(0.13, 0.44, 0.15);
    geo.translate(0, -0.19, 0);
    const arm = new THREE.Mesh(geo, mat(0xe8c39a));
    arm.position.set(dx, 1.04, 0);
    upper.add(arm);
    arms.push(arm);
  }

  g.add(upper);

  const legs = [];
  for (const dx of [-0.12, 0.12]) {
    // pivot sits INSIDE the torso so bob + swing never open a hip seam
    const geo = new THREE.BoxGeometry(0.17, 0.58, 0.19);
    geo.translate(0, -0.29, 0);
    const leg = new THREE.Mesh(geo, mat(0x4a3a2a));
    leg.position.set(dx, 0.62, 0);
    g.add(leg);
    legs.push(leg);
  }

  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { g, upper, arms, legs, eyes };
}

export function initPlayer() {
  const { g, upper, arms, legs, eyes } = buildExplorerMesh();
  P.arms = arms;
  P.legs = legs;
  P.eyes = eyes;

  // lantern on the pack — warm pool of light after dark
  const lampGlass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xffc27a }));
  lampGlass.position.set(0.24, 0.78, -0.28);
  upper.add(lampGlass);
  P.lampGlass = lampGlass;
  P.lantern = new THREE.PointLight(0xffb46b, 0, 13, 1.6);
  P.lantern.position.set(0, 1.6, 0);
  g.add(P.lantern);

  P.mesh = g;
  P.upper = upper;
  W.scene.add(g);

  P.camPos.set(G.player.x - 2, G.player.y + 5, G.player.z - 9);
  P.camLook.set(G.player.x, G.player.y + 2, G.player.z + 10);
}

export function respawn(reason, hpLoss) {
  const p = G.player;
  p.x = G.checkpoint.x; p.y = G.checkpoint.y; p.z = G.checkpoint.z;
  P.vel.x = P.vel.y = P.vel.z = 0;
  P.swim = false;
  G.hp = Math.max(10, G.hp - hpLoss);
  G.stam = 60;
  G.dirty = true;
  if (reason) toast(reason);
}

export function damage(n, reason) {
  if (G.dead) return;
  G.hp -= n;
  if (G.hp <= 0) {
    G.hp = 0;
    G.dead = true;
    P.deadT = 0;
    setFade(true);
    toast(reason ? "TAKEN BY " + reason : "YOU BLACKED OUT");
  }
}

export function updatePlayer(dt) {
  const p = G.player;

  // ---- death / respawn ----
  if (G.dead) {
    P.deadT += dt;
    if (P.deadT > 1.5) {
      G.dead = false;
      p.x = G.checkpoint.x; p.y = G.checkpoint.y; p.z = G.checkpoint.z;
      P.vel.x = P.vel.y = P.vel.z = 0;
      P.swim = false;
      G.hp = 60; G.stam = 100; G.food = Math.max(G.food, 50);
      setFade(false);
      toast("YOU WAKE AT YOUR CAMP");
    }
    updateCamera(dt);
    return;
  }

  // ---- input direction ----
  // travel view is angled across the river for composition, so movement locks
  // to the canyon axes there (W = downstream, always); wall view stays camera-relative
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  if (G.mode === "travel") {
    fwd.set(0, 0, 1);
    right.set(-1, 0, 0);
  } else {
    W.camera.getWorldDirection(fwd);
    fwd.y = 0; fwd.normalize();
    right.crossVectors(fwd, UP);
  }
  const ax = (G.keys["KeyD"] ? 1 : 0) - (G.keys["KeyA"] ? 1 : 0);
  const az = (G.keys["KeyW"] ? 1 : 0) - (G.keys["KeyS"] ? 1 : 0);
  const dir = new THREE.Vector3().addScaledVector(right, ax).addScaledVector(fwd, az);
  const moving = dir.lengthSq() > 0.001;
  if (moving) dir.normalize();

  const wantSprint = G.keys["ShiftLeft"] || G.keys["ShiftRight"];
  const sprinting = wantSprint && moving && G.stam > 15 && !P.swim;

  // ---- swimming ----
  const waterLv = W.waterMesh ? W.waterMesh.position.y : 0; // breathes with dawn
  if (P.swim) {
    p.y = waterLv + 0.12;
    P.vel.y = 0;
    p.z += 3.2 * dt; // the current always wins a little
    if (moving) {
      p.x += dir.x * 2.6 * dt;
      p.z += dir.z * 2.6 * dt;
    }
    p.x = THREE.MathUtils.clamp(p.x, K.WALL_X + 0.55, 14.2);
    G.stam -= K.STA_SWIM * dt;

    // mantle out onto anything low enough
    if (moving) {
      const gx = p.x + dir.x * 0.8, gz = p.z + dir.z * 0.8;
      const top = groundAt(gx, gz, 1.45);
      if (top !== null && top > waterLv + 0.04 && top - p.y <= 1.4 && !solidHit(gx, top + 0.05, gz, R, H)) {
        p.x = gx; p.z = gz; p.y = top;
        P.swim = false; P.onGround = true;
        G.stam = Math.max(0, G.stam - 5);
      }
    }
    if (G.stam <= 0) {
      P.swim = false;
      respawn("THE RIVER SPAT YOU OUT UPSTREAM", 15);
    }
  } else {
    const gzHere = Math.floor(p.z / K.CZ);
    const gyFeet = Math.floor((p.y + 0.1) / K.CY);
    const ladderHere =
      G.ladders.has(key(gyFeet, gzHere)) || G.ladders.has(key(gyFeet + 1, gzHere));
    const nearWall = p.x < K.WALL_X + 1.15;

    // ---- ladder climbing ----
    if (!P.climb && ladderHere && nearWall &&
        (az !== 0 || !P.onGround)) {
      P.climb = true;
    }
    if (P.climb) {
      if (!ladderHere || !nearWall) {
        P.climb = false;
        if (P.vel.y > 0) P.vel.y = 4.5; // little mantle boost off the top
      } else if (G.pressed["Space"]) {
        P.climb = false;
        P.vel.y = 4;
        P.vel.x = 2.5;
      } else {
        P.vel.y = az > 0 ? 2.9 : az < 0 ? -2.9 : 0;
        p.y = Math.max(0.4, p.y + P.vel.y * dt);
        p.x += (K.WALL_X + 0.78 - p.x) * Math.min(1, 10 * dt);
        p.z += ((gzHere + 0.5) * K.CZ - p.z) * Math.min(1, 8 * dt);
        if (az !== 0) G.stam = Math.max(0, G.stam - 3 * dt);
        const g = groundAt(p.x, p.z, p.y + 0.05);
        if (az < 0 && g !== null && p.y <= g + 0.04) { p.y = g; P.climb = false; P.onGround = true; }
      }
    }

    if (!P.climb) {
    // ---- ground / air movement ----
    const speed = sprinting ? K.RUN : K.WALK;
    const tx = moving ? dir.x * speed : 0;
    const tz = moving ? dir.z * speed : 0;
    const k = Math.min(1, 12 * dt);
    P.vel.x += (tx - P.vel.x) * k;
    P.vel.z += (tz - P.vel.z) * k;
    if (sprinting) G.stam -= K.STA_SPRINT * dt;

    if (G.pressed["Space"] && P.onGround && G.stam >= K.STA_JUMP) {
      P.vel.y = K.JUMP;
      P.onGround = false;
      G.stam -= K.STA_JUMP;
      P.squashAmp = -0.16; // takeoff stretch
      P.squashT = 0;
    }

    // carved recesses open the wall one block deep
    const minX = carvedAt(gyFeet, gzHere) ? K.WALL_X - 0.78 : K.WALL_X + 0.55;
    let nx = THREE.MathUtils.clamp(p.x + P.vel.x * dt, minX, 14.2);
    let hit = solidHit(nx, p.y + 0.05, p.z, R, H);
    if (hit) {
      if (hit.y1 - p.y <= 0.6 && !solidHit(nx, hit.y1 + 0.02, p.z, R, H)) { p.y = hit.y1; }
      else nx = p.x;
    }
    p.x = nx;

    let nz = p.z + P.vel.z * dt;
    // inside a recess, sideways movement needs the neighbour cell carved too
    if (p.x < K.WALL_X + 0.5) {
      const gz2 = Math.floor(nz / K.CZ);
      if (gz2 !== gzHere && !carvedAt(gyFeet, gz2)) nz = p.z;
    }
    hit = solidHit(p.x, p.y + 0.05, nz, R, H);
    if (hit) {
      if (hit.y1 - p.y <= 0.6 && !solidHit(p.x, hit.y1 + 0.02, nz, R, H)) { p.y = hit.y1; }
      else nz = p.z;
    }
    p.z = THREE.MathUtils.clamp(nz, 0.5, K.Z_MAX);

    // low steps (stairs, bank lips, recess sills) walk up automatically
    if (P.onGround && moving) {
      const gUp = groundAtR(p.x, p.z, 0.3, p.y + 0.56);
      if (gUp !== null && gUp > p.y + 0.02 && !solidHit(p.x, gUp + 0.02, p.z, R, H)) p.y = gUp;
    }

    // vertical — capsule-aware ground so build seams can't swallow you
    const prevFeet = p.y;
    P.vel.y -= K.GRAV * dt;
    p.y += P.vel.y * dt;
    P.onGround = false;
    const g = groundAtR(p.x, p.z, 0.3, prevFeet + 0.05);
    if (g !== null && P.vel.y <= 0 && p.y <= g) {
      const impact = -P.vel.y;
      if (impact > 14) damage((impact - 14) * 5, "THE FALL");
      if (impact > 5.5) {
        // landing squash + a puff of dust
        P.squashAmp = Math.min(0.3, impact * 0.022);
        P.squashT = 0;
        spawnBurst(p.x, p.y + 0.1, p.z, 0xd9c49a, impact > 12 ? 9 : 5);
      }
      p.y = g;
      P.vel.y = 0;
      P.onGround = true;
    }

    // fell in the river
    if (p.y <= waterLv + 0.16 && !P.onGround) {
      P.swim = true;
      spawnBurst(p.x, 0.2, p.z, 0xeef7f2, 10);
      toast("IN THE RIVER — SWIM TO A LOW EDGE");
    }
    }
  }

  // ---- vitals ----
  G.food = Math.max(0, G.food - K.FOOD_DRAIN * dt);
  if (G.food <= 0) G.hp -= K.STARVE_DPS * dt;
  else if (G.food > 60 && G.hp < 100) G.hp = Math.min(100, G.hp + K.HP_REGEN * dt);
  const busy = sprinting || G.swinging || P.swim;
  if (!busy) G.stam = Math.min(100, G.stam + K.STA_REGEN * dt);
  G.stam = Math.max(0, G.stam);
  if (G.resting) {
    G.hp = Math.min(100, G.hp + 12 * dt);
    G.stam = Math.min(100, G.stam + 40 * dt);
  }
  if (G.hp <= 0 && !G.dead) damage(0.01, null);

  // ---- landings: checkpoint + banner ----
  const li = isLanding(p.z);
  if (li >= 0 && p.x < -8.5 && p.y > 0.5) {
    const L = K.LANDINGS[li];
    if (!G.visited[li]) {
      G.visited[li] = true;
      G.dirty = true;
      banner(L.name, li === 2 ? "END OF THE PROTOTYPE — THE CANYON CONTINUES" : "RESTOCK · BUILD · PUSH ON");
    }
    G.checkpoint = { x: -12, y: K.BANK_TOP, z: (L.z0 + L.z1) / 2 };
  }
  if (p.z > G.maxDist) { G.maxDist = p.z; G.dirty = true; }

  // ================= mesh pose — the animation layer =================
  // Principles: gait cadence is driven by DISTANCE (no treadmill feet),
  // every state change gets squash & stretch, nothing oscillates while idle.
  P.mesh.position.set(p.x, p.y, p.z);
  const speed2 = Math.hypot(P.vel.x, P.vel.z);
  P.animT += dt;

  // facing
  if (G.aim && G.mode === "travel" && !P.swim && !P.climb) {
    // aiming: square up downstream
    let d = -P.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    P.yaw += d * Math.min(1, 12 * dt);
    P.mesh.rotation.y = P.yaw;
  } else if (!P.climb && (moving || speed2 > 0.5)) {
    const targetYaw = Math.atan2(P.vel.x, P.vel.z);
    let d = targetYaw - P.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    P.yaw += d * Math.min(1, 14 * dt);
    P.mesh.rotation.y = P.yaw;
  }

  // gait phase advances with ground covered: ~1.3 Hz steps at walk, calm at idle
  P.stride += speed2 * dt * 1.55;
  const gait = Math.sin(P.stride);
  const damp = (o, v) => THREE.MathUtils.damp(o, v, 10, dt);

  if (P.swim) {
    P.mesh.position.y = p.y - 0.45;
    P.upper.rotation.x = THREE.MathUtils.damp(P.upper.rotation.x, 1.15, 8, dt);
    const paddling = moving ? 3.2 : 1.1; // lazy tread when idle in water
    P.chopT += dt * paddling;
    P.arms[0].rotation.x = P.chopT;
    P.arms[1].rotation.x = P.chopT + Math.PI;
    P.legs[0].rotation.x = Math.sin(P.chopT * 1.5) * 0.35;
    P.legs[1].rotation.x = -Math.sin(P.chopT * 1.5) * 0.35;
  } else if (P.climb) {
    P.mesh.rotation.y = P.yaw = -Math.PI / 2; // face INTO the wall
    P.upper.rotation.x = THREE.MathUtils.damp(P.upper.rotation.x, 0.12, 8, dt);
    const climbing = Math.abs(P.vel.y) > 0.15;
    if (climbing) P.stride += Math.abs(P.vel.y) * dt * 2.2;
    const reach = climbing ? Math.sin(P.stride) * 0.45 : 0; // dead calm when holding on
    P.arms[0].rotation.x = damp(P.arms[0].rotation.x, -2.3 + reach);
    P.arms[1].rotation.x = damp(P.arms[1].rotation.x, -2.3 - reach);
    P.legs[0].rotation.x = damp(P.legs[0].rotation.x, 0.45 + reach * 0.4);
    P.legs[1].rotation.x = damp(P.legs[1].rotation.x, 0.45 - reach * 0.4);
    P.upper.position.y = 0;
  } else if (!P.onGround) {
    // airborne: reaching pose, no flailing
    P.arms[0].rotation.x = damp(P.arms[0].rotation.x, -0.55);
    P.arms[1].rotation.x = damp(P.arms[1].rotation.x, -0.55);
    P.legs[0].rotation.x = damp(P.legs[0].rotation.x, 0.35);
    P.legs[1].rotation.x = damp(P.legs[1].rotation.x, -0.15);
    P.upper.rotation.x = THREE.MathUtils.damp(P.upper.rotation.x, 0.08, 8, dt);
  } else if (speed2 > 0.4) {
    // walk / run: modest amplitude, arms counter-swing at 60%
    const amp = 0.3 + Math.min(1, speed2 / K.RUN) * 0.16;
    if (G.aim && G.mode === "travel") {
      // strafe-lock: body squared downstream, legs shuffle toward the motion
      const fwdC = Math.abs(P.vel.z) / speed2;
      const sideC = Math.abs(P.vel.x) / speed2;
      P.legs[0].rotation.x = gait * amp * fwdC;
      P.legs[1].rotation.x = -gait * amp * fwdC;
      P.legs[0].rotation.z = gait * amp * 0.6 * sideC;
      P.legs[1].rotation.z = -gait * amp * 0.6 * sideC;
      P.arms[0].rotation.x = damp(P.arms[0].rotation.x, -0.25);
      P.arms[1].rotation.x = damp(P.arms[1].rotation.x, -0.9); // sling arm half-raised
    } else {
      P.legs[0].rotation.x = gait * amp;
      P.legs[1].rotation.x = -gait * amp;
      P.legs[0].rotation.z = damp(P.legs[0].rotation.z, 0);
      P.legs[1].rotation.z = damp(P.legs[1].rotation.z, 0);
      P.arms[0].rotation.x = -gait * amp * 0.6;
      P.arms[1].rotation.x = gait * amp * 0.6;
    }
    P.upper.rotation.x = THREE.MathUtils.damp(P.upper.rotation.x, 0.05 + Math.min(1, speed2 / K.RUN) * 0.08, 8, dt);
    P.upper.position.y = Math.abs(Math.cos(P.stride)) * 0.035; // one bob per step
  } else {
    // idle: slow breath, everything else settles
    P.legs[0].rotation.x = damp(P.legs[0].rotation.x, 0);
    P.legs[1].rotation.x = damp(P.legs[1].rotation.x, 0);
    P.legs[0].rotation.z = damp(P.legs[0].rotation.z, 0);
    P.legs[1].rotation.z = damp(P.legs[1].rotation.z, 0);
    P.arms[0].rotation.x = damp(P.arms[0].rotation.x, 0);
    P.arms[1].rotation.x = damp(P.arms[1].rotation.x, 0);
    P.upper.rotation.x = THREE.MathUtils.damp(P.upper.rotation.x, 0, 6, dt);
    P.upper.position.y = Math.sin(P.animT * 1.7) * 0.012;
  }

  // tool swing: windup → strike → recover (reads as intent, not jitter)
  if (G.swinging && !P.swim && !P.climb) {
    P.chopT += dt * 2.6;
    const ph = P.chopT % 1;
    let a;
    if (ph < 0.42) a = THREE.MathUtils.lerp(-0.5, -2.1, ph / 0.42); // windup
    else if (ph < 0.55) a = THREE.MathUtils.lerp(-2.1, 0.65, (ph - 0.42) / 0.13); // strike!
    else a = THREE.MathUtils.lerp(0.65, -0.5, (ph - 0.55) / 0.45); // recover
    P.arms[1].rotation.x = a;
  } else if (!P.swim) {
    P.chopT = 0;
  }

  // blink
  P.blinkAt -= dt;
  if (P.blinkAt <= 0) { P.blinkAt = 2.4 + Math.random() * 2.8; P.blinkT = 0.13; }
  if (P.blinkT > 0) {
    P.blinkT -= dt;
    P.eyes.forEach((e) => (e.scale.y = 0.15));
  } else {
    P.eyes.forEach((e) => (e.scale.y = 1));
  }

  // squash & stretch spring (jump stretch / landing squash)
  if (P.squashAmp !== 0) {
    P.squashT += dt;
    const kq = P.squashAmp * Math.exp(-7 * P.squashT) * Math.cos(13 * P.squashT);
    P.mesh.scale.set(1 + kq * 0.55, 1 - kq, 1 + kq * 0.55);
    if (Math.abs(kq) < 0.004 && P.squashT > 0.2) { P.squashAmp = 0; P.mesh.scale.set(1, 1, 1); }
  }

  // lantern wakes up after dark; a firefly jar makes it warmer and wider
  const jar = (G.inv.fireflyJar || 0) > 0;
  P.lantern.intensity = SKY.night * (jar ? 3.4 : 2.4) + (jar ? 0.3 : 0);
  P.lantern.distance = jar ? 18 : 13;
  P.lampGlass.material.color.setHex(SKY.night > 0.3 || jar ? 0xffc27a : 0x8a6a48);

  updateCamera(dt);
}

function updateCamera(dt) {
  const p = G.player;
  const tPos = new THREE.Vector3();
  const tLook = new THREE.Vector3();
  const zoom = G.camZoom || 1;
  let fovTarget = 55;

  if (G.mode === "travel" && G.aim && !P.swim) {
    // TPS aim: tight over-the-shoulder, squared downstream
    tPos.set(Math.max(p.x - 1.15, -13.9), p.y + 2.2, p.z - 3.3);
    tLook.set(p.x + 0.7, p.y + 1.6, p.z + 22);
    fovTarget = 47;
  } else if (G.mode === "travel") {
    // hug the build wall, angled across the river: player + right wall + far
    // distance + a slice of the left wall all stay in frame
    tPos.set(Math.max(p.x - 2.7, -13.4), p.y + 3.9, p.z - 9.0);
    tLook.set(p.x + 5.2, p.y + 1.6, p.z + 15);
  } else if (G.mode === "wall") {
    tPos.set(p.x + 9.5, p.y + 3.8, p.z);
    tLook.set(K.WALL_X, p.y + 2.3, p.z);
  } else {
    // view mode — the "painting": pull back across the river to admire the build
    tPos.set(13.4, 6.5 + 12 * (zoom - 0.7), p.z);
    tLook.set(K.WALL_X, 5.2, p.z);
    fovTarget = 64;
  }

  if (G.mode !== "view" && Math.abs(zoom - 1) > 0.01) {
    // wheel zoom scales the camera offset around the explorer
    const anchor = new THREE.Vector3(p.x, p.y + 1.5, p.z);
    tPos.sub(anchor).multiplyScalar(zoom).add(anchor);
  }

  const k = 1 - Math.exp(-(G.aim ? 10 : 5.5) * dt);
  P.camPos.lerp(tPos, k);
  P.camLook.lerp(tLook, k);
  W.camera.position.copy(P.camPos);

  // self-heal a poisoned projection (zero-size window while backgrounded)
  if (!isFinite(W.camera.aspect) || W.camera.aspect <= 0 || !isFinite(W.camera.projectionMatrix.elements[0])) {
    W.camera.aspect = Math.max(1e-6, innerWidth || 1) / Math.max(1e-6, innerHeight || 1);
    if (!isFinite(W.camera.aspect) || W.camera.aspect <= 0) W.camera.aspect = 16 / 9;
    W.camera.updateProjectionMatrix();
  }
  if (Math.abs(W.camera.fov - fovTarget) > 0.05) {
    W.camera.fov += (fovTarget - W.camera.fov) * Math.min(1, 6 * dt);
    W.camera.updateProjectionMatrix();
  }

  // impact shake
  if (W.shake > 0.001) {
    W.camera.position.x += (Math.random() - 0.5) * W.shake;
    W.camera.position.y += (Math.random() - 0.5) * W.shake * 0.7;
    W.shake *= Math.exp(-8 * dt);
  }

  W.camera.lookAt(P.camLook);
  fadeOccluders();
}

// anything sitting between the camera and the explorer goes ghost-transparent
const occRay = new THREE.Raycaster();
const faded = new Set();
function fadeOccluders() {
  const p = G.player;
  const target = new THREE.Vector3(p.x, p.y + 1, p.z);
  const dir = target.clone().sub(W.camera.position);
  const dist = dir.length();
  occRay.set(W.camera.position, dir.normalize());
  occRay.far = dist - 0.6;

  const candidates = [];
  for (const g of W.platformMeshes.values()) candidates.push(g);
  for (const g of W.structMeshes.values()) candidates.push(g);
  for (const g of W.nodeGroups) candidates.push(g);

  const hits = occRay.intersectObjects(candidates, true);
  const nowFaded = new Set();
  for (const h of hits) {
    const m = h.object;
    if (!m.isMesh) continue;
    nowFaded.add(m);
    if (!faded.has(m)) {
      m.material.transparent = true;
      m.userData.solidOpacity = m.material.opacity;
    }
    m.material.opacity = 0.18;
  }
  for (const m of faded) {
    if (!nowFaded.has(m)) {
      m.material.opacity = m.userData.solidOpacity ?? 1;
      m.material.transparent = m.material.opacity < 1;
    }
  }
  faded.clear();
  for (const m of nowFaded) faded.add(m);
}
