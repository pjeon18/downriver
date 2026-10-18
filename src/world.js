// DOWNRIVER — world: canyon geometry, water, resource nodes, colliders,
// wall-grid builds (carves, platforms, basalt fin), structures, particles.
// Art lives in src/art/*; this module owns layout, colliders and state sync.
import * as THREE from "three";
import { K, G, key, isLanding } from "./game.js";
import { sprite } from "./sprites.js";
import { SHARED, rockMaterial, vcMaterial, paint } from "./art/materials.js";
import { waterMaterial } from "./art/water.js";
import {
  buildCanyonWalls, buildBand, shoreMesh, ledgeMesh, barMesh, farWallX, rightWallX,
  buildShafts, updateShafts,
} from "./art/terrain.js";
import { makeTree, makeBush, makeRock, rockGeo, makeJuniper, makeGrassField, makeSeep } from "./art/flora.js";
import { bake } from "./art/bake.js";
import {
  platformArt, ladderArt, stairArt, torchArt, campArt, workbenchArt, plotArt,
  shrineArt, crateArt, barrelArt, ropeCoilArt, flameSprite,
} from "./art/builds.js";
const isLandingZ = (z) => isLanding(z) >= 0;

export const W = {
  scene: null, camera: null, renderer: null,
  sun: null, hemi: null, waterMat: null,
  colliders: [],          // walkable tops {x0,x1,z0,z1,top, edit?}
  solids: [],             // basalt AABBs {x0,x1,y0,y1,z0,z1,key,mesh}
  basaltByKey: new Map(),
  nodes: [],              // {id,type,x,y,z,group,blobs|berries,trunk|rock}
  nodeGroups: [],
  structMeshes: new Map(),
  structGroups: [],       // raycastable structure groups (plots etc.)
  platformMeshes: new Map(),
  carveMeshes: new Map(),
  ladderMeshes: new Map(),
  stairMeshes: new Map(),
  torchMeshes: new Map(),
  torchLights: [],
  fires: [],              // campfire flame sprites (lit like torches)
  wallPlane: null,
  ghost: null, ghostEdge: null,
  foam: [], particles: [],
  shafts: [],
  time: 0, shake: 0, nightFactor: 0, dayness: 1, wet: 0,
};

const ACCENT = 0xff7a29;

// deterministic pseudo-random (world must be identical across loads)
let seed = 7;
function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

// node ids are "type_index" and saves key on them: never reorder this list
const NODE_DEFS = [
  // headwater (landing 0)
  ["tree", -13.2, 8], ["tree", -12.4, 16], ["tree", -13.6, 24], ["tree", -12.2, 33], ["tree", -13.4, 41], ["tree", -10.9, 12],
  ["rock", -10.5, 20], ["rock", -11.5, 28], ["rock", -10.2, 38], ["rock", -11.8, 6],
  ["bush", -11.0, 10], ["bush", -12.8, 36],
  // landing I
  ["tree", -13.1, 155], ["tree", -12.3, 163], ["tree", -13.5, 172], ["tree", -12.1, 181], ["tree", -13.2, 189],
  ["rock", -10.6, 158], ["rock", -11.4, 167], ["rock", -10.3, 176], ["rock", -11.6, 185],
  ["bush", -11.2, 160], ["bush", -12.6, 183],
  // frontier (landing 2)
  ["tree", -13.0, 312], ["tree", -12.4, 322], ["tree", -13.4, 332], ["tree", -12.2, 342],
  ["rock", -10.7, 316], ["rock", -11.3, 327], ["rock", -10.4, 338], ["rock", -11.7, 348],
  ["bush", -11.1, 318], ["bush", -12.7, 344],
  // gravel-bar forage (clay at the waterline, flint in the shingle)
  ["clay", -7.5, 14], ["flint", -7.3, 17], ["clay", -7.6, 38],
  ["clay", -7.4, 162], ["flint", -7.5, 176], ["flint", -7.2, 186],
  ["clay", -7.5, 318], ["flint", -7.4, 336],
  // dawn-bar forage — reachable only in the low-water hour
  ["clay", -2, 71.5], ["flint", -1.6, 72.5],
  ["flint", 1, 117.5], ["clay", 1.4, 118.5],
  ["clay", -1, 231.5], ["flint", -0.6, 232.5],
];

// general-purpose surface material (props that aren't vertex-painted)
function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...opts });
}

export function initWorld(mount) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe7d3ac, 60, 250);

  const camera = new THREE.PerspectiveCamera(55, Math.max(1, innerWidth) / Math.max(1, innerHeight), 0.1, 520);
  camera.position.set(12, 6, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setSize(Math.max(1, innerWidth), Math.max(1, innerHeight));
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  mount.appendChild(renderer.domElement);

  // ground colour = the orange light bouncing between sunlit canyon walls
  const hemi = new THREE.HemisphereLight(0xfff2dd, 0xd58a55, 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe8c0, 2.2);
  sun.position.set(60, 70, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -42; sun.shadow.camera.right = 42;
  sun.shadow.camera.top = 46; sun.shadow.camera.bottom = -46;
  sun.shadow.camera.near = 5; sun.shadow.camera.far = 260;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  // cool bounce off the far wall — keeps the shade side from going muddy
  const bounce = new THREE.DirectionalLight(0xffc89a, 0.35);
  bounce.position.set(-40, 20, 10);
  scene.add(bounce);

  W.scene = scene; W.camera = camera; W.renderer = renderer;
  W.sun = sun; W.hemi = hemi; W.bounce = bounce;

  buildWalls();
  buildWater();
  buildBanksAndLedges();
  buildNodes();
  buildBasalt();
  buildWallHelpers();
  buildShrines();
  buildProps();
  buildDecor();
  buildFrontierFlag();
  initParticles();
  syncCharterFlags();

  // shared light pool for the nearest torches and campfires
  for (let i = 0; i < 6; i++) {
    const l = new THREE.PointLight(0xffa050, 0, 10, 1.6);
    scene.add(l);
    W.torchLights.push(l);
  }

  // rebuild player edits from save
  for (const k of G.carved) addCarveMesh(k);
  for (const k of G.platforms) addPlatformMesh(k);
  for (const k of G.ladders) addLadderMesh(k);
  for (const k of G.stairs) addStairMesh(k);
  for (const k of G.torches) addTorchMesh(k);
  for (const s of G.structures) addStructureMesh(s);
  refreshNodes(true);
}

// ---------------------------------------------------------------- walls
function buildWalls() {
  buildCanyonWalls(W.scene);
  // the carvable band: gz −20..219 covers the whole canyon length
  const { inst, index } = buildBand(W.scene, key, K.CY, K.CZ, K.GY_MAX + 1, -20, 219);
  W.bandInst = inst;
  W.bandIndex = index;
}

// ---------------------------------------------------------------- water
function buildWater() {
  const mat = waterMaterial(K.LANDINGS);
  W.waterMat = mat;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(31, 560, 31, 280), mat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, K.WATER_Y, 200);
  W.scene.add(water);
  W.waterMesh = water;

  // sharp rocks — jagged slate teeth in the channel; the raft's future nightmare
  const slate = vcMaterial({ roughness: 0.6 });
  for (let i = 0; i < 12; i++) {
    const z = 20 + rnd() * 340;
    if (isLandingZ(z)) continue;
    const g = new THREE.Group();
    const n = 2 + Math.floor(rnd() * 3);
    for (let j = 0; j < n; j++) {
      const geo = new THREE.ConeGeometry(0.3 + rnd() * 0.25, 1 + rnd() * 1.1, 5);
      paint(geo, (c, x, y) => c.set(y > 0.1 ? "#5d6567" : "#2f3638"));
      const spike = new THREE.Mesh(geo, slate);
      spike.position.set((rnd() - 0.5) * 1.4, 0.15, (rnd() - 0.5) * 1.4);
      spike.rotation.set((rnd() - 0.5) * 0.5, rnd() * 3, (rnd() - 0.5) * 0.5);
      spike.castShadow = true;
      g.add(spike);
    }
    g.position.set(-6 + rnd() * 12, 0, z);
    const teeth = bake(g, slate);
    teeth.castShadow = true;
    W.scene.add(teeth);
  }
}

// ---------------------------------------------------------------- banks & ledges
function addCollider(x0, x1, z0, z1, top, edit) {
  W.colliders.push({ x0, x1, z0, z1, top, edit: !!edit });
}
function addDawnCollider(x0, x1, z0, z1, top) {
  W.colliders.push({ x0, x1, z0, z1, top, dawnOnly: true });
}

export function carvedAt(gy, gz) {
  return G.carved.has(key(gy, gz));
}

const BAND_DEPTH = 1.5;
const bandMat4 = new THREE.Matrix4();
export function setBandCell(k, present) {
  const idx = W.bandIndex && W.bandIndex.get(k);
  if (idx === undefined) return;
  const [gy, gz] = k.split(",").map(Number);
  if (present) {
    bandMat4.makeScale(BAND_DEPTH, K.CY + 0.002, K.CZ + 0.002);
    bandMat4.setPosition(K.WALL_X - BAND_DEPTH / 2, (gy + 0.5) * K.CY, (gz + 0.5) * K.CZ);
  } else {
    bandMat4.makeScale(0.0001, 0.0001, 0.0001);
    bandMat4.setPosition(0, -60, 0);
  }
  W.bandInst.setMatrixAt(idx, bandMat4);
  W.bandInst.instanceMatrix.needsUpdate = true;
}

function buildBanksAndLedges() {
  const stones = new THREE.Group(); // decorative rocks, merged into one draw call below
  for (const L of K.LANDINGS) {
    W.scene.add(shoreMesh(L, K.BANK_TOP));
    addCollider(-15, -8.5, L.z0, L.z1, K.BANK_TOP);
    // cobbles scattered across the sand
    const len = L.z1 - L.z0;
    for (let i = 0; i < 9; i++) {
      const r = makeRock(0.16 + rnd() * 0.3, "cobble", rnd() * 90);
      r.position.set(-8.9 - rnd() * 5.6, K.BANK_TOP + 0.02, L.z0 + 2 + rnd() * (len - 4));
      r.rotation.y = rnd() * 6;
      stones.add(r);
    }
  }

  // dawn bars — mid-channel shingle that only surfaces at low water
  for (const [bx, bz] of [[-2, 72], [1, 118], [-1, 232]]) {
    W.scene.add(barMesh(bx, bz, 1.9, 1.7, -0.1, "#b3a184")); // crown sits just under high water
    addDawnCollider(bx - 1.6, bx + 1.6, bz - 1.6, bz + 1.6, 0.06);
  }

  // gravel bars — shingle pads at the waterline where clay and flint wash up
  const barZs = [12, 16, 37, 161, 175, 185, 317, 335];
  for (const bz of barZs) {
    W.scene.add(barMesh(-7.4, bz + 1, 1.7, 1.5, 0.2));
    addCollider(-8.7, -6.2, bz - 0.4, bz + 2.4, 0.18);
  }

  for (const lz of K.LEDGES) {
    W.scene.add(ledgeMesh(lz, K.LEDGE_LEN, K.LEDGE_TOP));
    addCollider(-15, -12, lz, lz + K.LEDGE_LEN, K.LEDGE_TOP);
  }

  // talus boulders at the far wall's foot, half in the water
  for (let i = 0; i < 46; i++) {
    const z = -20 + rnd() * 420;
    const r = 0.4 + rnd() * 1.1;
    const b = makeRock(r, rnd() < 0.7 ? "cobble" : "slate", rnd() * 99);
    b.position.set(farWallX(0.6, z) - r * 0.55 - rnd() * 0.6, -0.1 + rnd() * 0.25, z);
    b.rotation.y = rnd() * 6;
    stones.add(b);
  }
  const field = bake(stones, vcMaterial({ roughness: 0.92 }));
  field.castShadow = true; field.receiveShadow = true;
  W.scene.add(field);
}

// ---------------------------------------------------------------- resource nodes
function buildNodes() {
  NODE_DEFS.forEach(([type, x, z], idx) => {
    const id = type + "_" + idx;
    let g = new THREE.Group();
    g.position.set(x, K.BANK_TOP, z);
    const node = { id, type, x, y: K.BANK_TOP, z, group: g };

    if (type === "tree") {
      const t = makeTree(rnd);
      t.group.position.set(x, K.BANK_TOP - 0.02, z);
      g = t.group;
      node.group = g;
      node.trunk = t.trunk;
      node.blobs = t.blobs;
    } else if (type === "rock") {
      node.rock = makeRock(0.78, "cobble", idx * 3.7);
      node.rock.position.y = 0.28;
      g.add(node.rock);
    } else if (type === "clay") {
      g.position.y = x > -6 ? 0.02 : 0.16;
      node.rock = new THREE.Mesh(rockGeo(0.36, "clay", idx, 0.45), vcMaterial({ roughness: 0.6 }));
      node.rock.position.y = 0.06;
      node.rock.castShadow = true;
      g.add(node.rock);
    } else if (type === "flint") {
      g.position.y = x > -6 ? 0.02 : 0.16;
      node.rock = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const shard = new THREE.Mesh(rockGeo(0.13 + rnd() * 0.08, "flint", idx + i, 1.3), vcMaterial({ roughness: 0.35 }));
        shard.position.set((rnd() - 0.5) * 0.3, 0.08, (rnd() - 0.5) * 0.3);
        shard.rotation.set(rnd() * 3, rnd() * 3, 0);
        shard.castShadow = true;
        node.rock.add(shard);
      }
      g.add(node.rock);
    } else if (type === "bush") {
      const b = makeBush(rnd);
      g.add(b.group);
      node.berries = b.berries;
    }
    g.traverse((o) => (o.userData.nodeId = id));
    W.scene.add(g);
    W.nodes.push(node);
    W.nodeGroups.push(g);
  });
}

export function nodeById(id) { return W.nodes.find((n) => n.id === id); }

export function nodeStage(id) {
  const s = G.nodeState[id];
  return s ? s.stage : 0;
}

// apply stage visuals + handle wall-clock respawns
export function refreshNodes(force) {
  const now = Date.now();
  for (const n of W.nodes) {
    const s = G.nodeState[n.id];
    if (s && s.respawnAt && now >= s.respawnAt) { delete G.nodeState[n.id]; G.dirty = true; }
    const stage = nodeStage(n.id);
    if (n.type === "tree") {
      // canopy comes down from the TOP as you chop — never a floating blob
      n.blobs.forEach((b, i) => (b.visible = i < 3 - stage));
      n.trunk.scale.y = stage >= 3 ? 0.22 : 1;
      n.group.children.forEach((c) => { if (c !== n.trunk && !n.blobs.includes(c)) c.visible = stage < 3; });
    } else if (n.type === "rock") {
      n.rock.visible = stage < 3;
      n.rock.scale.setScalar(1 - stage * 0.28);
    } else if (n.type === "clay" || n.type === "flint") {
      n.rock.visible = stage < 1;
    } else if (n.type === "bush") {
      n.berries.forEach((b) => (b.visible = stage < 1));
    }
  }
}

// ---------------------------------------------------------------- basalt fin (stage-2 gate)
// columnar jointing: each cell is a cluster of hexagonal prisms
function buildBasalt() {
  const bmat = vcMaterial({ roughness: 0.55 });
  const col = (r, h, seedv) => {
    const geo = new THREE.CylinderGeometry(r, r * 1.04, h, 6);
    paint(geo, (c, x, y, z, nx, ny) => {
      c.set(ny > 0.5 ? "#5a5357" : "#3a3538");
      c.multiplyScalar(0.85 + ((seedv * 13) % 1) * 0.3);
    });
    return geo;
  };
  for (let gz = K.BASALT.gz0; gz <= K.BASALT.gz1; gz++) {
    for (let gy = 0; gy <= K.BASALT.gyTop; gy++) {
      const k = key(gy, gz);
      if (G.basaltCleared.has(k)) continue;
      const cell = new THREE.Group();
      const cy = gy * K.CY + K.CY / 2, cz = gz * K.CZ + K.CZ / 2;
      const capH = gy === K.BASALT.gyTop ? (rnd() - 0.3) * 0.5 : 0;
      for (let i = 0; i < 6; i++) {
        const rr = 0.42 + rnd() * 0.1;
        const h = K.CY + (i % 2 ? capH : 0);
        const m = new THREE.Mesh(col(rr, h, rnd()), bmat);
        m.position.set(K.WALL_X + 0.5 + (i % 3) * 0.95, cy + (h - K.CY) / 2, cz - 0.5 + Math.floor(i / 3) * 1.0 + (i % 3 === 1 ? 0.25 : 0));
        m.rotation.y = rnd();
        cell.add(m);
      }
      const mesh = bake(cell, bmat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.userData.basaltKey = k;
      W.scene.add(mesh);
      const solid = {
        x0: K.WALL_X, x1: K.WALL_X + 3,
        y0: gy * K.CY, y1: (gy + 1) * K.CY,
        z0: gz * K.CZ, z1: (gz + 1) * K.CZ,
        key: k, mesh,
      };
      W.solids.push(solid);
      W.basaltByKey.set(k, solid);
    }
  }
}

export function clearBasalt(k) {
  const s = W.basaltByKey.get(k);
  if (!s) return;
  W.scene.remove(s.mesh);
  W.solids.splice(W.solids.indexOf(s), 1);
  W.basaltByKey.delete(k);
  G.basaltCleared.add(k);
  G.dirty = true;
}

// ---------------------------------------------------------------- wall grid helpers
function buildWallHelpers() {
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(560, 60),
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
  );
  plane.rotation.y = Math.PI / 2;
  plane.position.set(K.WALL_X, 20, 200);
  W.scene.add(plane);
  W.wallPlane = plane;

  const ghost = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.35, K.CZ * 2),
    new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.55, depthWrite: false })
  );
  ghost.visible = false;
  W.scene.add(ghost);
  W.ghost = ghost;

  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(0.08, K.CY, K.CZ)),
    new THREE.LineBasicMaterial({ color: ACCENT })
  );
  edge.visible = false;
  W.scene.add(edge);
  W.ghostEdge = edge;

  const pts = [];
  const ZSPAN = 40;
  const H = (K.GY_MAX + 1) * K.CY;
  for (let i = 0; i <= ZSPAN; i++) pts.push(0, 0, i * K.CZ, 0, H, i * K.CZ);
  for (let j = 0; j <= K.GY_MAX + 1; j++) pts.push(0, j * K.CY, 0, 0, j * K.CY, ZSPAN * K.CZ);
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const grid = new THREE.LineSegments(gridGeo,
    new THREE.LineBasicMaterial({ color: 0xfff1d8, transparent: true, opacity: 0.16 }));
  grid.position.set(K.WALL_X + 0.03, 0, 0);
  grid.visible = false;
  W.scene.add(grid);
  W.wallGrid = grid;
}

export function cellCenter(gy, gz) {
  return { y: gy * K.CY + K.CY / 2, z: gz * K.CZ + K.CZ / 2 };
}

// platform anchored at (gy,gz) spans cells gz and gz+1
export function platformOccupies(gy, gz) {
  return G.platforms.has(key(gy, gz)) || G.platforms.has(key(gy, gz - 1));
}

export function addPlatformMesh(k) {
  const [gy, gz] = k.split(",").map(Number);
  const top = gy * K.CY + 0.4;
  const g = platformArt(K.WALL_X, top, gz * K.CZ);
  W.scene.add(g);
  W.platformMeshes.set(k, g);
  addCollider(K.WALL_X, K.WALL_X + 2.8, gz * K.CZ, gz * K.CZ + K.CZ * 2, top);
}

// carved alcove: the interior faces use the same strata shader (world-space),
// so the cut reads as the same rock seen from inside, just shaded deeper
let carveMat = null, carveFloorMat = null;
export function addCarveMesh(k) {
  const [gy, gz] = k.split(",").map(Number);
  const c = cellCenter(gy, gz);
  setBandCell(k, false);
  carveMat ||= rockMaterial({ tint: 0.62 });
  carveFloorMat ||= std(0x9a6a44, { roughness: 1 });

  const g = new THREE.Group();
  const D = BAND_DEPTH - 0.06;
  const cx = K.WALL_X - D / 2;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, K.CY, K.CZ), carveMat);
  back.position.set(K.WALL_X - D - 0.02, c.y, c.z);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(D + 0.1, 0.1, K.CZ), carveFloorMat);
  floor.position.set(cx, gy * K.CY + 0.05, c.z);
  floor.receiveShadow = true;
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(D + 0.1, 0.08, K.CZ), carveMat);
  ceil.position.set(cx, (gy + 1) * K.CY - 0.04, c.z);
  const sideA = new THREE.Mesh(new THREE.BoxGeometry(D, K.CY, 0.07), carveMat);
  sideA.position.set(cx, c.y, gz * K.CZ + 0.04);
  const sideB = sideA.clone();
  sideB.position.z = (gz + 1) * K.CZ - 0.04;
  g.add(back, floor, ceil, sideA, sideB);
  g.userData.parts = { floor, ceil, sideA, sideB };
  W.scene.add(g);
  W.carveMeshes.set(k, g);

  addColliderKeyed(k, K.WALL_X - D, K.WALL_X + 0.02, gz * K.CZ + 0.03, (gz + 1) * K.CZ - 0.03, gy * K.CY + 0.1);
  refreshCarve(gy, gz);
  refreshCarve(gy - 1, gz); refreshCarve(gy + 1, gz);
  refreshCarve(gy, gz - 1); refreshCarve(gy, gz + 1);
}

function addColliderKeyed(ck, x0, x1, z0, z1, top) {
  W.colliders.push({ x0, x1, z0, z1, top, edit: true, ck });
}

// merge adjacent carves into rooms: drop shared floors/ceilings/side fins
function refreshCarve(gy, gz) {
  const g = W.carveMeshes.get(key(gy, gz));
  if (!g) return;
  const p = g.userData.parts;
  const below = carvedAt(gy - 1, gz), above = carvedAt(gy + 1, gz);
  p.floor.visible = !below;
  p.ceil.visible = !above;
  p.sideA.visible = !carvedAt(gy, gz - 1);
  p.sideB.visible = !carvedAt(gy, gz + 1);
  const ck = key(gy, gz);
  const has = W.colliders.some((c) => c.ck === ck);
  if (below && has) W.colliders = W.colliders.filter((c) => c.ck !== ck);
}

export function addLadderMesh(k) {
  const [gy, gz] = k.split(",").map(Number);
  const c = cellCenter(gy, gz);
  const g = ladderArt(K.WALL_X, gy * K.CY, K.CY, c.z);
  W.scene.add(g);
  W.ladderMeshes.set(k, g);
}

export function addStairMesh(k) {
  const [gy, gz] = k.split(",").map(Number);
  const base = gy * K.CY + 0.4; // aligns with platform walking height
  for (let i = 0; i < 4; i++) {
    const top = base + (i + 1) * 0.4;
    addCollider(K.WALL_X, K.WALL_X + 2.4, gz * K.CZ + i * 0.5, gz * K.CZ + (i + 1) * 0.5, top, true);
  }
  const g = stairArt(K.WALL_X, base, gz * K.CZ, K.CZ);
  W.scene.add(g);
  W.stairMeshes.set(k, g);
}

export function addTorchMesh(k) {
  const [gy, gz] = k.split(",").map(Number);
  const c = cellCenter(gy, gz);
  const g = torchArt(K.WALL_X, c.y, c.z);
  W.scene.add(g);
  W.torchMeshes.set(k, g);
}

export function addStructureMesh(s) {
  let g;
  if (s.type === "camp") g = campArt();
  else if (s.type === "workbench") g = workbenchArt();
  else if (s.type === "plot") g = plotArt();
  else g = new THREE.Group();
  g.position.set(s.x, s.y, s.z);
  // tents face the river so the fire sits between you and the water
  if (s.type === "camp") g.rotation.y = Math.PI / 2;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; o.userData.structId = s.id; });
  W.scene.add(g);
  W.structMeshes.set(s, g);
  if (s.type === "plot") W.structGroups.push(g);
  if (s.type === "camp") W.fires.push(g);
}

export function structById(id) {
  return G.structures.find((s) => s.id === id);
}

export function updateCrops() {
  const now = Date.now();
  for (const [s, g] of W.structMeshes) {
    if (s.type !== "plot" || !g.userData.crop) continue;
    const { sprout, mid, ready } = g.userData.crop;
    if (!s.plantedAt) { sprout.visible = mid.visible = ready.visible = false; continue; }
    const t = (now - s.plantedAt) / (K.FARM.growSecs * 1000);
    sprout.visible = t < 0.34;
    mid.visible = t >= 0.34 && t < 1;
    ready.visible = t >= 1;
  }
}

export function cropReady(s) {
  return s.plantedAt && Date.now() - s.plantedAt >= K.FARM.growSecs * 1000;
}

// ---------------------------------------------------------------- landing props
function buildProps() {
  for (const L of K.LANDINGS) {
    for (let i = 0; i < 2; i++) {
      const size = 0.55 + rnd() * 0.25;
      const c = crateArt(size);
      c.position.set(-13.6 + rnd() * 0.8, K.BANK_TOP + size / 2, L.z0 + 12 + rnd() * (L.z1 - L.z0 - 20));
      c.rotation.y = rnd() * 0.6;
      W.scene.add(c);
    }
    const coil = ropeCoilArt();
    coil.position.set(-12.6 + rnd(), K.BANK_TOP, L.z0 + 5 + rnd() * 4);
    W.scene.add(coil);
    const barrel = barrelArt();
    barrel.position.set(-13.8, K.BANK_TOP + 0.39, L.z1 - 6 - rnd() * 4);
    W.scene.add(barrel);
  }
  // the moored raft skeleton — foreshadowing at the headwater's edge
  const raft = new THREE.Group();
  const plankMat = std(0x8a6a48);
  for (let i = 0; i < 4; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 2.3 - (i % 2) * 0.4), plankMat);
    plank.position.set(i * 0.34 - 0.5, 0.05, (rnd() - 0.5) * 0.3);
    plank.rotation.y = (rnd() - 0.5) * 0.2;
    raft.add(plank);
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.6, 6), std(0x6a4a33));
  pole.position.set(0.6, 0.9, -0.5);
  pole.rotation.z = 0.45;
  raft.add(pole);
  raft.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  raft.position.set(-7.9, 0.04, 43);
  raft.rotation.y = 0.4;
  W.scene.add(raft);
}

// ---------------------------------------------------------------- decor: rims, seeps, grass, light
function buildDecor() {
  // junipers silhouetted along both rims and on the far wall's benches
  for (let i = 0; i < 70; i++) {
    const z = -40 + rnd() * 480;
    const right = rnd() < 0.45;
    const j = makeJuniper(rnd);
    const y = 41.2 + rnd() * 0.6;
    j.position.set(right ? rightWallX(y, z) - 0.6 - rnd() * 3 : farWallX(y, z) + 0.6 + rnd() * 3, y, z);
    W.scene.add(j);
  }
  // hanging gardens where water weeps from the far wall
  for (const z of [30, 66, 110, 145, 205, 262, 300, 352]) {
    const y = 2.6 + rnd() * 3;
    W.scene.add(makeSeep(farWallX(y, z) - 0.12, y, z, rnd));
  }
  // grass meadows on every landing
  W.scene.add(makeGrassField(K.LANDINGS, K.BANK_TOP, rnd));
  // light shafts
  W.shafts = buildShafts(W.scene, rnd);
}

// ---------------------------------------------------------------- charters
// REACH IT · LIGHT IT · FEED IT — the milestone card per landing
export function charterState(i) {
  const L = K.LANDINGS[i];
  const inZ = (z) => z >= L.z0 - 2 && z <= L.z1 + 2;
  const light =
    [...G.torches].some((k) => inZ((+k.split(",")[1] + 0.5) * K.CZ)) &&
    G.structures.some((s) => s.type === "camp" && inZ(s.z));
  const feed = G.structures.some((s) => s.type === "plot" && inZ(s.z) && (s.plantedAt || s.harvested));
  return { reach: !!G.visited[i], light, feed };
}

const charterFlags = [];
export function syncCharterFlags() {
  G.charters.forEach((done, i) => {
    if (!done || charterFlags[i]) return;
    const L = K.LANDINGS[i];
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.6, 6), std(0x6a4a33));
    pole.position.y = 1.3;
    const flagGeo = new THREE.PlaneGeometry(0.95, 0.46, 6, 1);
    paint(flagGeo, (c, x, y) => c.set(Math.abs(y + 0.1) < 0.07 ? "#ff7a29" : "#fff3dc"));
    const flag = new THREE.Mesh(flagGeo, vcMaterial({ side: THREE.DoubleSide }));
    flag.rotation.y = Math.PI / 2;
    flag.position.set(0, 2.3, -0.5);
    g.add(pole, flag);
    g.userData.flag = flag;
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.position.set(-13.9, K.BANK_TOP, L.z0 + 3);
    W.scene.add(g);
    charterFlags[i] = g;
  });
}

// ---------------------------------------------------------------- shrines
const LORE = [
  "THE TERRACES FELL. WE WENT DOWN THE WATER. — THE FIRST WAYFARER",
  "THE RIVER TAKES NOTHING THAT WASN'T ALREADY LEAVING.",
  "PAST THE BLACK STONE THE CANYON OPENS. KEEP BUILDING.",
];

function buildShrines() {
  W.shrines = [];
  K.LANDINGS.forEach((L, i) => {
    const g = shrineArt();
    const x = -14.1, z = L.z0 + 7 + i * 3;
    g.position.set(x, K.BANK_TOP, z);
    W.scene.add(g);
    W.shrines.push({ x, z, lore: LORE[i], read: false });
  });
}

// ---------------------------------------------------------------- frontier flag
function buildFrontierFlag() {
  const g = new THREE.Group();
  const L = K.LANDINGS[2];
  g.position.set(-12.5, K.BANK_TOP, (L.z0 + L.z1) / 2 + 14);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.4, 6), std(0x6a4a33));
  pole.position.y = 1.7;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55, 6, 1), std(ACCENT, { side: THREE.DoubleSide }));
  flag.rotation.y = Math.PI / 2;
  flag.position.set(0, 3.05, -0.6);
  g.add(pole, flag);
  g.userData.flag = flag;
  W.scene.add(g);
  charterFlags.push(g);
}

// ---------------------------------------------------------------- physics queries
export function groundAt(x, z, maxTop) {
  let best = null;
  for (const c of W.colliders) {
    if (c.dawnOnly && !W.lowWater) continue; // dawn bars drown by mid-morning
    if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && c.top <= maxTop) {
      if (best === null || c.top > best) best = c.top;
    }
  }
  for (const s of W.solids) {
    if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && s.y1 <= maxTop) {
      if (best === null || s.y1 > best) best = s.y1;
    }
  }
  return best;
}

// capsule-aware ground: sample under the feet AND the rim so thin seams
// between adjacent builds can't swallow the player
export function groundAtR(x, z, r, maxTop) {
  let best = groundAt(x, z, maxTop);
  for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
    const g = groundAt(x + dx, z + dz, maxTop);
    if (g !== null && (best === null || g > best)) best = g;
  }
  return best;
}

// does a capsule at (x, y..y+h, ±r) intersect an uncleared basalt block?
export function solidHit(x, y, z, r, h) {
  for (const s of W.solids) {
    if (x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1 && y + h > s.y0 + 0.02 && y < s.y1 - 0.02) {
      return s;
    }
  }
  return null;
}

// ---------------------------------------------------------------- particles
// chunky faceted debris that tumbles, bounces once, and fades
const partPool = [];
function initParticles() {
  const geo = new THREE.TetrahedronGeometry(0.09);
  for (let i = 0; i < 64; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, roughness: 0.9, flatShading: true }));
    m.visible = false;
    m.castShadow = false;
    W.scene.add(m);
    partPool.push({ mesh: m, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, floor: 0 });
  }
}

// ---------------------------------------------------------------- item flights
// rewards travel to the player as pixel sprites arcing home
const flights = [];
const itemTex = {};
function itemTexture(name) {
  if (!itemTex[name]) {
    const tex = new THREE.TextureLoader().load(sprite(name));
    tex.magFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    itemTex[name] = tex;
  }
  return itemTex[name];
}

export function flyItem(x, y, z, name, cb) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: itemTexture(name), transparent: true, depthWrite: false,
  }));
  sp.scale.setScalar(0.6);
  sp.position.set(x, y, z);
  W.scene.add(sp);
  flights.push({ sp, t: 0, from: new THREE.Vector3(x, y, z), cb });
}

// elastic scale-pop on harvest/build impact, plus a kick of camera shake
const punches = [];
export function punch(obj, strength = 0.16) {
  if (!obj) return;
  if (!obj.userData.baseScale) obj.userData.baseScale = obj.scale.x;
  punches.push({ obj, t: 0, s: strength });
  W.shake = Math.min(0.5, W.shake + strength * 0.55);
}

// swap all edit meshes/colliders for the current G state (co-op snapshots)
export function rebuildEdits() {
  for (const map of [W.platformMeshes, W.carveMeshes, W.ladderMeshes, W.stairMeshes, W.torchMeshes]) {
    for (const m of map.values()) W.scene.remove(m);
    map.clear();
  }
  for (const g of W.structMeshes.values()) W.scene.remove(g);
  W.structMeshes.clear();
  W.structGroups.length = 0;
  W.fires.length = 0;
  W.colliders = W.colliders.filter((c) => !c.edit);
  if (W.bandIndex) for (const k of W.bandIndex.keys()) setBandCell(k, true);
  for (const k of G.basaltCleared) {
    const s = W.basaltByKey.get(k);
    if (s) {
      W.scene.remove(s.mesh);
      W.solids.splice(W.solids.indexOf(s), 1);
      W.basaltByKey.delete(k);
    }
  }
  for (const k of G.platforms) addPlatformMesh(k);
  for (const k of G.carved) addCarveMesh(k);
  for (const k of G.ladders) addLadderMesh(k);
  for (const k of G.stairs) addStairMesh(k);
  for (const k of G.torches) addTorchMesh(k);
  for (const s of G.structures) addStructureMesh(s);
  refreshNodes(true);
  updateCrops();
}

export function spawnBurst(x, y, z, color, n = 7) {
  let spawned = 0;
  for (const p of partPool) {
    if (p.life > 0) continue;
    p.mesh.material.color.set(color);
    p.mesh.material.opacity = 1;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(0.6 + Math.random() * 0.9);
    p.vel.set((Math.random() - 0.5) * 4.5, 2.2 + Math.random() * 3.2, (Math.random() - 0.5) * 4.5);
    p.spin.set(Math.random() * 12, Math.random() * 12, Math.random() * 12);
    p.floor = y < 0.6 ? Math.max(-0.05, (W.waterMesh ? W.waterMesh.position.y : 0)) : y - 1.1;
    p.life = 0.8;
    p.mesh.visible = true;
    if (++spawned >= n) break;
  }
}

export function updateWorld(dt) {
  W.time += dt;
  SHARED.uTime.value = W.time;

  // the river breathes: low at dawn, back up by mid-morning
  if (W.waterMesh) {
    const target = W.lowWater ? -0.14 : 0;
    W.waterMesh.position.y += (target - W.waterMesh.position.y) * Math.min(1, 0.4 * dt);
    SHARED.uWater.value = W.waterMesh.position.y;
    const u = W.waterMat.uniforms;
    u.uTime.value = W.time;
    u.uSunDir.value.copy(W.sun.position).sub(W.sun.target.position).normalize();
    u.uSunCol.value.copy(W.sun.color).multiplyScalar(W.sun.intensity / 2.2);
    u.uAmb.value.copy(W.hemi.color).multiplyScalar(W.hemi.intensity);
    u.uSky.value.copy(W.scene.fog.color);
    u.uNight.value = W.nightFactor;
    u.uWet.value = W.wet;
  }
  SHARED.uWet.value = W.wet;
  updateShafts(W.shafts, W.time, W.dayness, W.wet, W.camera.position);

  if (W.wallGrid) {
    W.wallGrid.visible = G.mode === "wall" && !G.menu;
    W.wallGrid.position.z = Math.floor(G.player.z / K.CZ - 20) * K.CZ;
  }

  for (const p of partPool) {
    if (p.life <= 0) continue;
    p.life -= dt;
    p.vel.y -= 14 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    if (p.mesh.position.y < p.floor && p.vel.y < 0) {
      p.mesh.position.y = p.floor;
      p.vel.y *= -0.35;
      p.vel.x *= 0.5; p.vel.z *= 0.5;
      p.spin.multiplyScalar(0.4);
    }
    p.mesh.rotation.x += p.spin.x * dt;
    p.mesh.rotation.y += p.spin.y * dt;
    p.mesh.material.opacity = Math.min(1, p.life / 0.3);
    if (p.life <= 0) p.mesh.visible = false;
  }

  // item flights home to the player
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    f.t += dt / 0.65;
    if (f.t >= 1) {
      W.scene.remove(f.sp);
      spawnBurst(G.player.x, G.player.y + 1.2, G.player.z, 0xfff0c8, 4);
      flights.splice(i, 1);
      f.cb && f.cb();
      continue;
    }
    const e = f.t * f.t * (3 - 2 * f.t);
    const tx = G.player.x, ty = G.player.y + 1.2, tz = G.player.z;
    f.sp.position.set(
      f.from.x + (tx - f.from.x) * e,
      f.from.y + (ty - f.from.y) * e + Math.sin(f.t * Math.PI) * 1.3,
      f.from.z + (tz - f.from.z) * e
    );
    f.sp.scale.setScalar(0.6 + Math.sin(f.t * Math.PI) * 0.15);
  }

  // impact pops
  for (let i = punches.length - 1; i >= 0; i--) {
    const pn = punches[i];
    const b = pn.obj.userData.baseScale || 1;
    pn.t += dt;
    if (pn.t > 0.55) {
      pn.obj.scale.setScalar(b);
      punches.splice(i, 1);
    } else {
      pn.obj.scale.setScalar(b * (1 + pn.s * Math.exp(-6 * pn.t) * Math.sin(24 * pn.t)));
    }
  }

  // flags ripple
  for (const g of charterFlags) {
    if (!g || !g.userData.flag) continue;
    g.userData.flag.rotation.x = Math.sin(W.time * 2.3 + g.position.z) * 0.12;
  }

  // fire: torches + campfires flicker; the 6 nearest get a real light
  const p = G.player;
  const lit = [];
  for (const g of W.torchMeshes.values()) {
    const f = g.userData.flame;
    const k = 0.85 + 0.15 * Math.sin(W.time * 13 + g.id) + 0.05 * Math.sin(W.time * 31 + g.id * 2);
    f.scale.set(f.userData.base * 0.75 * k, f.userData.base * (0.9 + 0.2 * k), 1);
    f.getWorldPosition(f.userData.wp ||= new THREE.Vector3());
    lit.push({ at: f.userData.wp, d: (f.userData.wp.z - p.z) ** 2 + (f.userData.wp.y - p.y) ** 2, gain: 1 });
  }
  for (const g of W.fires) {
    const f = g.userData.flame, f2 = g.userData.flame2;
    const k = 0.85 + 0.15 * Math.sin(W.time * 11 + g.id) + 0.06 * Math.sin(W.time * 27);
    f.scale.set(f.userData.base * 0.75 * k, f.userData.base * (0.85 + 0.25 * k), 1);
    f2.scale.set(f2.userData.base * 0.75 * (1.6 - k), f2.userData.base * (1.6 - k), 1);
    f.getWorldPosition(f.userData.wp ||= new THREE.Vector3());
    lit.push({ at: f.userData.wp, d: (f.userData.wp.z - p.z) ** 2 + (f.userData.wp.x - p.x) ** 2, gain: 1.6 });
  }
  lit.sort((a, b) => a.d - b.d);
  W.torchLights.forEach((l, i) => {
    if (i < lit.length) {
      l.position.copy(lit[i].at);
      l.intensity = (0.4 + W.nightFactor * 2.2) * lit[i].gain * (0.9 + 0.1 * Math.sin(W.time * 9 + i * 2));
    } else l.intensity = 0;
  });
}
