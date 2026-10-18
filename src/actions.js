// DOWNRIVER — cursor targeting, harvesting/mining, build placement, farming,
// F interactions. Every mutation lands with impact (punch + burst + shake)
// and is broadcast to co-op peers.
import * as THREE from "three";
import { K, G, key, canAfford, pay, give, isLanding, costText, HOTBAR, knows, learn, hintOnce } from "./game.js";
import { SKY } from "./sky.js";
import {
  W, nodeById, nodeStage, cellCenter, platformOccupies, carvedAt,
  addPlatformMesh, addCarveMesh, addLadderMesh, addStairMesh, addTorchMesh,
  addStructureMesh, clearBasalt, spawnBurst, punch, cropReady, structById,
  flyItem,
} from "./world.js";
import { P } from "./player.js";
import { toast, setFade } from "./hud.js";
import { broadcastEdit } from "./net.js";
import { throwStone, SNAPPERS, GOAT, goatDist, feedGoat, goatBonus } from "./mobs.js";
import { claimDrift, claimBottle } from "./life.js";

const ray = new THREE.Raycaster();
let targetKey = null;
let throwCd = 0;
let fishT = 0, fishNeed = 0, bobber = null;

function getBobber() {
  if (!bobber) {
    bobber = new THREE.Group();
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6),
      new THREE.MeshLambertMaterial({ color: 0xd9584b }));
    top.position.y = 0.05;
    const bot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6),
      new THREE.MeshLambertMaterial({ color: 0xf6ead0 }));
    bot.position.y = -0.03;
    bobber.add(top, bot);
    bobber.visible = false;
    W.scene.add(bobber);
  }
  return bobber;
}

function stopFishing() {
  fishT = 0;
  if (bobber) bobber.visible = false;
}

function readShrine(sh) {
  if (!sh.read) {
    sh.read = true;
    learn("shrine");
    toast(sh.lore);
    G.stam = Math.min(100, G.stam + 20);
  } else toast("THE STONE IS QUIET NOW.");
}

function sowPlot(s) {
  if (G.inv.berry <= 0) { toast("NEED A BERRY TO SOW"); return; }
  learn("sow");
  G.inv.berry--;
  s.plantedAt = Date.now();
  punch(W.structMeshes.get(s), 0.15);
  toast("SOWN — IT GROWS EVEN WHILE YOU'RE AWAY");
  G.dirty = true;
  broadcastEdit({ op: "crop", id: s.id, plantedAt: s.plantedAt });
}

function harvestPlot(s) {
  learn("reap");
  s.plantedAt = null;
  s.harvested = true; // counts toward the landing's FEED charter
  punch(W.structMeshes.get(s), 0.25);
  spawnBurst(s.x, s.y + 0.6, s.z, 0xff7a29, 12);
  flyItem(s.x, s.y + 0.6, s.z, "berry", () => {
    give("berry", K.FARM.yield);
    toast("+" + K.FARM.yield + " BERRY");
  });
  G.dirty = true;
  broadcastEdit({ op: "crop", id: s.id, plantedAt: null, harvested: true });
}

function plotAction(s) {
  if (cropReady(s)) harvestPlot(s);
  else if (!s.plantedAt) sowPlot(s);
  else toast("STILL GROWING…");
}

function sleepTillDawn() {
  learn("sleep");
  setFade(true);
  G.dayT = 0.3 * K.DAY_LEN;
  G.dayCount++;
  G.hp = Math.min(100, G.hp + 25);
  G.stam = 100;
  G.food = Math.max(5, G.food - 10);
  G.dirty = true;
  setTimeout(() => setFade(false), 700);
  toast("YOU SLEEP UNTIL FIRST LIGHT");
}

const NODE_INFO = {
  tree: { name: "COTTONWOOD", verb: "HOLD LMB TO CHOP", dur: K.CHOP_STAGE, max: 3, item: "wood", n: 3, color: 0x8fa05a },
  rock: { name: "BOULDER", verb: "HOLD LMB TO BREAK", dur: K.ROCK_STAGE, max: 3, item: "stone", n: 2, color: 0xb98d5c },
  bush: { name: "BERRY BUSH", verb: "HOLD LMB TO PICK", dur: K.BUSH_TIME, max: 1, item: "berry", n: 2, color: 0xff7a29 },
  clay: { name: "CLAY BED", verb: "HOLD LMB TO DIG (+2 CLAY)", dur: 1.1, max: 1, item: "clay", n: 2, color: 0x8a6248 },
  flint: { name: "FLINT SHINGLE", verb: "HOLD LMB TO KNAP (+1 FLINT)", dur: 1.3, max: 1, item: "flint", n: 1, color: 0x565b60 },
};

const uid = () => "s" + Math.random().toString(36).slice(2, 9);

function playerCenter() {
  return new THREE.Vector3(G.player.x, G.player.y + 1, G.player.z);
}

function raycastTarget(buildersEye) {
  ray.setFromCamera({ x: G.mouse.ndcX, y: G.mouse.ndcY }, W.camera);
  // builders see through foliage: with a build item selected only the wall
  // face and basalt matter, so trees can't eat the cursor
  const list = buildersEye ? [] : [...W.nodeGroups, ...W.structGroups];
  for (const s of W.solids) list.push(s.mesh);
  if (G.mode === "wall") list.push(W.wallPlane);
  if (!buildersEye && G.mode === "travel") {
    if (W.driftwood) for (const d of W.driftwood) if (d.visible) list.push(d);
    if (W.bottles) for (const b of W.bottles) if (b.visible) list.push(b);
    if (W.waterMesh) list.push(W.waterMesh);
  }
  const hits = ray.intersectObjects(list, true);
  if (!hits.length) return null;
  const h = hits[0];
  const dist = playerCenter().distanceTo(h.point);

  if (h.object.userData.bottleIdx !== undefined) {
    return { kind: "bottle", dist, point: h.point };
  }
  if (h.object.userData.driftIdx !== undefined) {
    return { kind: "drift", idx: h.object.userData.driftIdx, dist, point: h.point };
  }
  if (h.object === W.waterMesh) {
    return { kind: "water", dist, point: h.point };
  }

  if (h.object.userData.nodeId) {
    return { kind: "node", node: nodeById(h.object.userData.nodeId), dist, point: h.point };
  }
  if (h.object.userData.structId) {
    const s = structById(h.object.userData.structId);
    if (s) return { kind: "struct", s, dist, point: h.point };
  }
  if (h.object.userData.basaltKey) {
    const [gy, gz] = h.object.userData.basaltKey.split(",").map(Number);
    return { kind: "basalt", key: h.object.userData.basaltKey, gy, gz, dist, point: h.point };
  }
  if (h.object === W.wallPlane) {
    const gy = Math.floor(h.point.y / K.CY);
    const gz = Math.floor(h.point.z / K.CZ);
    if (gy < 0 || gy > K.GY_MAX || gz < 0 || gz * K.CZ > K.Z_MAX) return null;
    return { kind: "cell", gy, gz, dist, point: h.point };
  }
  return null;
}

// ---------------------------------------------------------------- placements
function placeAtFeet(slot) {
  const cost = K.COST[slot.id];
  let why = null;
  if (!P.onGround || P.swim) why = "NEED SOLID GROUND";
  else if ((slot.id === "workbench" || slot.id === "plot") &&
    !(isLanding(G.player.z) >= 0 && G.player.x < -8.5)) why = "BANK GROUND ONLY";
  else if (!canAfford(cost)) why = "NEED " + costText(cost);
  if (!why) {
    for (const s of G.structures) {
      if (Math.hypot(s.x - G.player.x, s.z - G.player.z) < 1.6) { why = "TOO CLOSE TO A BUILD"; break; }
    }
  }
  G.tip = { name: slot.name + " — " + costText(cost), hint: why || "CLICK TO PLACE AT YOUR FEET", bad: !!why };
  if (G.clicked && !why && pay(cost)) {
    learn("b:" + slot.id);
    const s = { id: uid(), type: slot.id, x: G.player.x, y: G.player.y, z: G.player.z };
    G.structures.push(s);
    addStructureMesh(s);
    punch(W.structMeshes.get(s), 0.2);
    spawnBurst(s.x, s.y + 0.8, s.z, 0xf2e3c2, 10);
    if (slot.id === "camp") {
      G.checkpoint = { x: s.x, y: s.y, z: s.z };
      toast("CAMP PITCHED — CHECKPOINT SET");
    } else if (slot.id === "workbench") toast("WORKBENCH BUILT — PRESS F TO CRAFT");
    else toast("PLOT TILLED — SOW BERRIES INTO IT");
    G.dirty = true;
    broadcastEdit({ op: "struct", s });
  }
}

function placeOnCell(slot, t) {
  if (G.mode !== "wall") {
    G.tip = { name: slot.name + " — " + costText(K.COST[slot.id]), hint: "PRESS C FOR WALL VIEW TO BUILD" };
    return;
  }
  if (!t || t.kind !== "cell") return;
  const { gy, gz } = t;
  const k = key(gy, gz);
  const cost = K.COST[slot.id];
  let why = null;

  if (slot.id === "platform") {
    if (platformOccupies(gy, gz) || platformOccupies(gy, gz + 1) || G.stairs.has(k)) why = "OCCUPIED";
    else if (W.basaltByKey.has(k) || W.basaltByKey.has(key(gy, gz + 1))) why = "BASALT IN THE WAY";
  } else if (slot.id === "ladder") {
    if (G.ladders.has(k)) why = "OCCUPIED";
    else if (W.basaltByKey.has(k)) why = "BASALT IN THE WAY";
  } else if (slot.id === "stair") {
    if (G.stairs.has(k) || platformOccupies(gy, gz)) why = "OCCUPIED";
    else if (W.basaltByKey.has(k)) why = "BASALT IN THE WAY";
  } else if (slot.id === "torch") {
    if (G.torches.has(k)) why = "OCCUPIED";
    else if (W.basaltByKey.has(k)) why = "BASALT IN THE WAY";
  }
  if (!why && t.dist > K.REACH) why = "OUT OF REACH";
  if (!why && !canAfford(cost)) why = "NEED " + costText(cost);

  // ghost preview
  if (slot.id === "platform" || slot.id === "stair") {
    const top = gy * K.CY + 0.4;
    W.ghost.position.set(K.WALL_X + 1.4, top - 0.175 + (slot.id === "stair" ? 0.8 : 0), gz * K.CZ + (slot.id === "stair" ? K.CZ / 2 : K.CZ));
    W.ghost.scale.set(1, slot.id === "stair" ? 4.5 : 1, slot.id === "stair" ? 0.5 : 1);
    W.ghost.material.opacity = why ? 0.15 : 0.5;
    W.ghost.visible = true;
  } else {
    const c = cellCenter(gy, gz);
    W.ghostEdge.position.set(K.WALL_X, c.y, c.z);
    W.ghostEdge.visible = true;
  }

  G.tip = { name: slot.name + " — " + costText(cost), hint: why || "CLICK TO BUILD", bad: !!why };
  if (G.clicked && !why && pay(cost)) {
    learn("b:" + slot.id);
    const set = { platform: G.platforms, ladder: G.ladders, stair: G.stairs, torch: G.torches }[slot.id];
    const add = { platform: addPlatformMesh, ladder: addLadderMesh, stair: addStairMesh, torch: addTorchMesh }[slot.id];
    const map = { platform: W.platformMeshes, ladder: W.ladderMeshes, stair: W.stairMeshes, torch: W.torchMeshes }[slot.id];
    set.add(k);
    add(k);
    punch(map.get(k), 0.22);
    const c = cellCenter(gy, gz);
    spawnBurst(K.WALL_X + 1, c.y, c.z, 0xb9814a, 10);
    G.dirty = true;
    broadcastEdit({ op: slot.id, k });
  }
}

// ---------------------------------------------------------------- main update
export function updateActions(dt) {
  G.swinging = false;
  G.tip = null;
  W.ghost.visible = false;
  W.ghost.scale.set(1, 1, 1);
  W.ghostEdge.visible = false;

  // proximity: workbench / camp
  G.nearWorkbench = false;
  let nearCamp = false;
  for (const s of G.structures) {
    const d = Math.hypot(s.x - G.player.x, s.z - G.player.z);
    if (s.type === "workbench" && d < 3.5) G.nearWorkbench = true;
    if (s.type === "camp" && d < 3) nearCamp = true;
  }
  G.nearCamp = nearCamp;
  G.resting = !!(nearCamp && G.keys["KeyF"] && P.onGround && !G.dead && SKY.night <= 0.55);

  // F is the context key: nearest interactable wins
  if (G.pressed["KeyF"] && !G.dead) {
    const cands = [];
    for (const s of G.structures) {
      const d = Math.hypot(s.x - G.player.x, s.z - G.player.z);
      if (s.type === "workbench" && d < 3.5) cands.push({ d, run: () => (G.invOpen = !G.invOpen) });
      if (s.type === "plot" && d < 2.6) cands.push({ d, run: () => plotAction(s) });
      if (s.type === "camp" && d < 3 && SKY.night > 0.55) cands.push({ d: d + 0.1, run: sleepTillDawn });
    }
    if (!G.goat.tamed && GOAT.g && goatDist() < 3 && G.inv.berry > 0) {
      cands.push({ d: goatDist(), run: feedGoat });
    }
    if (W.shrines) {
      for (const sh of W.shrines) {
        const d = Math.hypot(sh.x - G.player.x, sh.z - G.player.z);
        if (d < 2.8) cands.push({ d, run: () => readShrine(sh) });
      }
    }
    cands.sort((a, b) => a.d - b.d);
    if (cands.length) cands[0].run();
  }

  if (G.dead || G.mode === "view") { stopFishing(); targetKey = null; G.progress = 0; return; }

  // ---------- TPS sling (hold RMB to aim, click to throw) ----------
  throwCd -= dt;
  if (G.aim && G.mode === "travel" && !P.swim) {
    stopFishing();
    G.tip = {
      name: "SLING — STONES × " + (G.inv.stone || 0),
      hint: G.inv.stone ? "CLICK OR R TO THROW" : "MINE STONE FOR AMMO",
      bad: !G.inv.stone,
    };
    if ((G.clicked || G.pressed["KeyR"]) && G.inv.stone > 0 && throwCd <= 0) {
      throwCd = 0.34;
      G.inv.stone--;
      G.stam = Math.max(0, G.stam - 2);
      G.dirty = true;
      ray.setFromCamera({ x: G.mouse.ndcX, y: G.mouse.ndcY }, W.camera);

      // where the cursor points: a snapper near the ray (aim assist), else the
      // water surface under the cursor, else 30 m out
      let target = null, best = 2.6;
      for (const s of SNAPPERS) {
        if (s.dead) continue;
        const d = ray.ray.distanceToPoint(s.g.position);
        if (d < best) { best = d; target = s.g.position.clone().setY(0.3); }
      }
      if (!target) {
        const t = (0.12 - ray.ray.origin.y) / ray.ray.direction.y;
        target = t > 0 && t < 80
          ? ray.ray.origin.clone().addScaledVector(ray.ray.direction, t)
          : ray.ray.origin.clone().addScaledVector(ray.ray.direction, 30);
      }

      // ballistic solve: the stone LANDS on the point, arcing on the way
      const chest = new THREE.Vector3(G.player.x, G.player.y + 1.2, G.player.z);
      const flat = Math.hypot(target.x - chest.x, target.z - chest.z);
      const tof = Math.max(0.25, flat / 24);
      throwStone(chest, new THREE.Vector3(
        (target.x - chest.x) / tof,
        (target.y - chest.y) / tof + 0.5 * 11 * tof,
        (target.z - chest.z) / tof
      ));
      P.chopT = 0.35; // snap the arm through a throw
      G.swinging = true;
    }
    targetKey = null; G.progress = 0;
    return;
  }

  const slot = HOTBAR[G.hotbar];
  const onCell = ["platform", "ladder", "stair", "torch"].includes(slot.id);
  const t = raycastTarget(onCell && G.mode === "wall");

  if (slot.id === "camp" || slot.id === "workbench" || slot.id === "plot") {
    placeAtFeet(slot);
    targetKey = null; G.progress = 0;
    return;
  }

  if (slot.id === "platform" || slot.id === "ladder" || slot.id === "stair" || slot.id === "torch") {
    placeOnCell(slot, t);
    targetKey = null; G.progress = 0;
    return;
  }

  if (slot.id === "berry") {
    // sowing beats snacking when a tilled plot is under the cursor
    if (t && t.kind === "struct" && t.s.type === "plot" && !t.s.plantedAt && t.dist < K.REACH) {
      G.tip = { name: "EMPTY PLOT", hint: G.inv.berry ? hintOnce("sow", "CLICK OR F TO SOW") : "NEED A BERRY TO SOW" };
      if (G.clicked && G.inv.berry > 0) sowPlot(t.s);
    } else {
      G.tip = { name: "BERRIES × " + (G.inv.berry || 0), hint: G.inv.berry ? "CLICK TO EAT (+26 FOOD)" : "NONE LEFT — FIND A BUSH" };
      if (G.clicked && G.inv.berry > 0) {
        G.inv.berry--;
        G.food = Math.min(100, G.food + 26);
        G.hp = Math.min(100, G.hp + 4);
        G.dirty = true;
        toast("ATE BERRIES");
      }
    }
    targetKey = null; G.progress = 0;
    return;
  }

  // ---------- tool (harvest / mine / farm / fish / salvage) ----------
  if (!t) { stopFishing(); targetKey = null; G.progress = 0; return; }

  // a message in a bottle
  if (t.kind === "bottle") {
    stopFishing();
    G.tip = { name: "BOTTLE", hint: t.dist < 8 ? "CLICK TO READ" : "OUT OF REACH", bad: t.dist >= 8 };
    if (G.clicked && t.dist < 8) {
      const note = claimBottle();
      if (note) {
        learn("bottle");
        toast(note);
        give(["wood", "stone", "berry"][Math.floor(Math.random() * 3)], 1);
      }
    }
    targetKey = null; G.progress = 0;
    return;
  }

  // driftwood: hook it before the river takes it
  if (t.kind === "drift") {
    stopFishing();
    G.tip = { name: "DRIFTWOOD", hint: t.dist < 8 ? hintOnce("drift", "CLICK TO HOOK (+2 WOOD)") : "OUT OF REACH", bad: t.dist >= 8 };
    if (G.clicked && t.dist < 8) {
      learn("drift");
      claimDrift(t.idx);
      give("wood", 2);
      toast("+2 WOOD — RIVER DELIVERY");
    }
    targetKey = null; G.progress = 0;
    return;
  }

  // fishing: hold the line over open water
  if (t.kind === "water") {
    if (P.swim || t.dist > 9) {
      stopFishing();
      G.tip = { name: "THE RIVER", hint: P.swim ? "NOT WHILE SWIMMING" : "TOO FAR TO CAST", bad: true };
    } else {
      const b = getBobber();
      if (G.mouse.down) {
        if (fishT === 0) {
          fishNeed = 3 + Math.random() * 3;
          b.position.set(t.point.x, 0.02, t.point.z);
          b.visible = true;
        }
        fishT += dt * (1 + W.wet); // rain: fish bite faster
        G.swinging = true;
        b.position.y = 0.02 + Math.sin(fishT * 5) * 0.03 - (fishT / fishNeed > 0.7 ? 0.06 : 0);
        if (fishT >= fishNeed) {
          spawnBurst(b.position.x, 0.3, b.position.z, 0xeef7f2, 10);
          learn("fish");
          flyItem(b.position.x, 0.3, b.position.z, "fish", () => {
            give("fish", 1);
            toast("+1 FISH — EAT IT FROM THE STASH");
          });
          stopFishing();
        } else {
          G.tip = {
            name: "FISHING",
            hint: fishT / fishNeed > 0.7 ? "SOMETHING'S NIBBLING…" : "HOLD THE LINE…",
            prog: fishT / fishNeed,
          };
        }
      } else {
        stopFishing();
        G.tip = { name: "THE RIVER", hint: hintOnce("fish", "HOLD LMB TO FISH") };
      }
    }
    targetKey = null; G.progress = 0;
    return;
  }
  stopFishing();

  // ripe plots harvest with a single click
  if (t.kind === "struct" && t.s.type === "plot") {
    if (cropReady(t.s)) {
      G.tip = { name: "BERRY PLOT", hint: knows("reap") ? "RIPE" : "RIPE — CLICK OR F TO HARVEST" };
      if (G.clicked && t.dist < K.REACH) harvestPlot(t.s);
    } else if (t.s.plantedAt) {
      const prog = Math.min(1, (Date.now() - t.s.plantedAt) / (K.FARM.growSecs * 1000));
      G.tip = { name: "BERRY PLOT", hint: "GROWING…", prog };
    } else {
      G.tip = { name: "EMPTY PLOT", hint: "SELECT BERRIES TO SOW" };
    }
    targetKey = null; G.progress = 0;
    return;
  }

  let desc = null;
  if (t.kind === "node") {
    const info = NODE_INFO[t.node.type];
    const stage = nodeStage(t.node.id);
    if (stage >= info.max) {
      desc = { tKey: t.node.id, name: info.name, hint: "REGROWING…", bad: true };
    } else {
      const speed = (t.node.type === "tree" || t.node.type === "rock") && G.flintEdge ? 0.65 : 1;
      desc = {
        tKey: t.node.id + ":" + stage, name: info.name,
        hint: hintOnce("n:" + t.node.type, info.verb), dur: info.dur * speed,
        burstColor: info.color, burstAt: t.node.group.position,
        apply: () => {
          learn("n:" + t.node.type);
          give(info.item, info.n);
          if (goatBonus()) { give(info.item, 1); toast("+1 EXTRA (THE GOAT'S FIND)"); }
          const ns = stage + 1;
          G.nodeState[t.node.id] = { stage: ns };
          if (ns >= info.max) G.nodeState[t.node.id].respawnAt = Date.now() + K.RESPAWN[t.node.type] * 1000;
          punch(t.node.group, 0.3);
          toast("+" + info.n + " " + info.item.toUpperCase());
          broadcastEdit({ op: "node", id: t.node.id, state: G.nodeState[t.node.id] });
        },
      };
    }
  } else if (t.kind === "basalt") {
    if (!G.pick2) {
      desc = { tKey: t.key, name: "BASALT", hint: "TOO HARD — FORGE PICKAXE II", bad: true };
    } else {
      desc = {
        tKey: t.key, name: "BASALT", hint: hintOnce("basalt", "HOLD LMB TO TUNNEL"), dur: K.MINE_BASALT,
        burstColor: 0x4a3a33, burstAt: t.point,
        apply: () => {
          learn("basalt");
          clearBasalt(t.key);
          give("stone", 3);
          W.shake = Math.min(0.5, W.shake + 0.22);
          toast("+3 STONE");
          broadcastEdit({ op: "basalt", k: t.key });
        },
      };
    }
  } else if (t.kind === "cell") {
    const k = key(t.gy, t.gz);
    if (G.carved.has(k)) {
      desc = { tKey: k, name: "CARVED ALCOVE", hint: "WALK RIGHT IN", bad: true };
    } else if (platformOccupies(t.gy, t.gz)) {
      desc = null;
    } else {
      const c = cellCenter(t.gy, t.gz);
      W.ghostEdge.position.set(K.WALL_X, c.y, c.z);
      W.ghostEdge.visible = true;
      desc = {
        tKey: k, name: "SANDSTONE", hint: hintOnce("carve", "HOLD LMB TO CARVE A RECESS (+2 STONE)"),
        dur: G.pick2 ? K.MINE_SOFT_2 : K.MINE_SOFT,
        burstColor: 0xd07c45, burstAt: new THREE.Vector3(K.WALL_X + 0.2, c.y, c.z),
        apply: () => {
          learn("carve");
          G.carved.add(k);
          addCarveMesh(k);
          punch(W.carveMeshes.get(k), 0.2);
          give("stone", 2);
          toast("+2 STONE");
          broadcastEdit({ op: "carve", k });
        },
      };
    }
  }

  if (!desc) { targetKey = null; G.progress = 0; return; }

  let hint = desc.hint, bad = desc.bad;
  if (!bad && t.dist > K.REACH) { hint = "OUT OF REACH"; bad = true; }
  else if (!bad && G.stam <= 1) { hint = "EXHAUSTED"; bad = true; }

  if (targetKey !== desc.tKey) { targetKey = desc.tKey; G.progress = 0; }

  if (G.mouse.down && !bad && desc.dur) {
    G.swinging = true;
    G.stam -= K.STA_SWING * dt;
    G.progress += dt / desc.dur;
    if (G.progress >= 1) {
      G.progress = 0;
      targetKey = null;
      const at = desc.burstAt;
      spawnBurst(at.x, (at.y || 0) + 1, at.z, desc.burstColor, 8);
      desc.apply();
      G.dirty = true;
    }
  } else if (!G.mouse.down) {
    G.progress = Math.max(0, G.progress - dt * 1.5);
  }

  G.tip = { name: desc.name, hint, bad, prog: desc.dur ? G.progress : 0 };
}
