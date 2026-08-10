// DOWNRIVER — world: canyon geometry, water, resource nodes, colliders,
// wall-grid builds (carves, platforms, basalt fin), structures, particles.
import * as THREE from "three";
import { K, G, key, isLanding } from "./game.js";
import { sprite } from "./sprites.js";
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
  wallPlane: null,
  ghost: null, ghostEdge: null,
  foam: [], particles: [],
  time: 0, shake: 0, nightFactor: 0,
};

const C = {
  sky: 0xe7d3ac,
  water: 0x3fc1dc,
  waterDeep: 0x2fa9c6,
  foam: 0xeef7f2,
  bank: 0xdfb987,
  ledge: 0xcf9a63,
  rockA: 0xcaa06e, rockB: 0xb98d5c,
  trunk: 0x7a4a2a, canopy: 0x8fa05a, canopy2: 0x7b8f4a,
  bushBerry: 0xff7a29,
  basalt: 0x4a3a33,
  platform: 0xb9814a, brace: 0x8f5f33,
  carve: 0x6e3820,
  tent: 0xefe0bd, tentStripe: 0xe8552f,
  bench: 0xa06a3a,
  accent: 0xff7a29,
};

const STRATA = [0xcf7a44, 0xc9713f, 0xd88a52, 0xb85c33, 0xdd8f52, 0xa8542f, 0xe6a262, 0xedb077, 0xf2c689];
const SEAM = 0x8a4526;

// deterministic pseudo-random (world must be identical across loads)
let seed = 7;
function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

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

function lambert(color, opts = {}) {
  return new THREE.MeshLambertMaterial({ color, ...opts });
}

// subtle procedural grain — one shared CanvasTexture for rock/sand surfaces
let grainTex = null;
function grain() {
  if (grainTex) return grainTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const cx = cv.getContext("2d");
  cx.fillStyle = "#ffffff";
  cx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    const a = Math.random() * 0.07;
    cx.fillStyle = Math.random() < 0.5 ? `rgba(60,30,10,${a})` : `rgba(255,244,220,${a})`;
    const s = 1 + Math.random() * 2.5;
    cx.fillRect(Math.random() * 128, Math.random() * 128, s, s);
  }
  // faint horizontal sediment streaks
  for (let i = 0; i < 26; i++) {
    cx.fillStyle = `rgba(70,35,12,${0.02 + Math.random() * 0.04})`;
    cx.fillRect(0, Math.random() * 128, 128, 1 + Math.random() * 2);
  }
  grainTex = new THREE.CanvasTexture(cv);
  grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping;
  grainTex.repeat.set(2, 2);
  return grainTex;
}

// weld-aware vertex jitter so rocks look craggy instead of math-perfect
function crag(geo, amp) {
  const p = geo.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = p.getX(i).toFixed(3) + "," + p.getY(i).toFixed(3) + "," + p.getZ(i).toFixed(3);
    let off = seen.get(k);
    if (!off) {
      off = [(rnd() - 0.5) * amp, (rnd() - 0.5) * amp, (rnd() - 0.5) * amp];
      seen.set(k, off);
    }
    p.setXYZ(i, p.getX(i) + off[0], p.getY(i) + off[1], p.getZ(i) + off[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

export function initWorld(mount) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.sky);
  scene.fog = new THREE.Fog(C.sky, 70, 240);

  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 420);
  camera.position.set(12, 6, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  mount.appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight(0xfff2dd, 0xc78a55, 1.05);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe8c0, 1.6);
  sun.position.set(60, 70, 20); // warm light on the build wall face
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -50; sun.shadow.camera.right = 50;
  sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
  sun.shadow.camera.near = 5; sun.shadow.camera.far = 260;
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  W.scene = scene; W.camera = camera; W.renderer = renderer;
  W.sun = sun; W.hemi = hemi;

  buildWalls();
  buildWater();
  buildBanksAndLedges();
  buildNodes();
  buildBasalt();
  buildWallHelpers();
  buildShrines();
  buildProps();
  buildFrontierFlag();
  initParticles();
  syncCharterFlags();

  // torch light pool (shared by the 6 nearest torches)
  for (let i = 0; i < 6; i++) {
    const l = new THREE.PointLight(0xffa050, 0, 9, 1.7);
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

  addEventListener("resize", () => {
    if (!innerWidth || !innerHeight) return; // collapsed window would poison aspect
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
}

// ---------------------------------------------------------------- walls
function buildWalls() {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: grain() });
  const SEG = 6, Z0 = -40, Z1 = 440;
  const segs = Math.ceil((Z1 - Z0) / SEG);
  const BAND_TOP = (K.GY_MAX + 1) * K.CY; // 19.2 — the carvable band
  const BAND_DEPTH = 1.5;

  const strataColor = (y, col) => {
    const band = Math.min(STRATA.length - 1, Math.floor((y / 34) * STRATA.length));
    col.set(STRATA[band]);
    col.offsetHSL(0, (rnd() - 0.5) * 0.015, (rnd() - 0.5) * 0.02);
    return col;
  };

  // ---- the build band: one real box PER CELL, so carving removes the cell ----
  const cols = Math.ceil(K.Z_MAX / K.CZ) + 4;
  const rows = K.GY_MAX + 1;
  const bandInst = new THREE.InstancedMesh(box, mat.clone(), cols * rows);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  W.bandIndex = new Map();
  let bi = 0;
  for (let gz = 0; gz < cols; gz++) {
    for (let gy = 0; gy < rows; gy++) {
      m.makeScale(BAND_DEPTH, K.CY + 0.002, K.CZ + 0.002);
      m.setPosition(K.WALL_X - BAND_DEPTH / 2, (gy + 0.5) * K.CY, (gz + 0.5) * K.CZ);
      bandInst.setMatrixAt(bi, m);
      bandInst.setColorAt(bi, strataColor((gy + 0.5) * K.CY, col));
      W.bandIndex.set(key(gy, gz), bi);
      bi++;
    }
  }
  bandInst.castShadow = false;
  bandInst.receiveShadow = true;
  W.scene.add(bandInst);
  W.bandInst = bandInst;

  // ---- layered strata for everything else ----
  const layers = [];
  let y = 0;
  while (y < 38) {
    const thin = layers.length > 0 && rnd() < 0.16;
    const h = thin ? 0.45 : y < 10 ? 1.1 + rnd() * 1.4 : 1.8 + rnd() * 2.6;
    const band = Math.min(STRATA.length - 1, Math.floor((y / 34) * STRATA.length));
    layers.push({ y: y + h / 2, h, thin, band });
    y += h;
  }
  // a fresh profile for the right wall ABOVE the band, so it starts exactly at BAND_TOP
  const upper = [];
  y = BAND_TOP;
  while (y < 38) {
    const thin = upper.length > 0 && rnd() < 0.16;
    const h = thin ? 0.45 : 1.6 + rnd() * 2.4;
    const band = Math.min(STRATA.length - 1, Math.floor((y / 34) * STRATA.length));
    upper.push({ y: y + h / 2, h, thin, band });
    y += h;
  }

  const count = segs * (layers.length /*left*/ + layers.length /*right backdrop*/ + upper.length);
  const inst = new THREE.InstancedMesh(box, mat, count);
  let i = 0;
  const put = (cx, L, z, dark) => {
    const thick = 9 + rnd() * 4;
    m.makeScale(thick, L.h, SEG + 0.06);
    m.setPosition(cx(thick), L.y, z);
    inst.setMatrixAt(i, m);
    if (L.thin) col.set(SEAM);
    else strataColor(L.y, col);
    if (dark) col.multiplyScalar(0.86);
    inst.setColorAt(i, col);
    i++;
  };
  for (let s = 0; s < segs; s++) {
    const z = Z0 + s * SEG + SEG / 2;
    for (const L of layers) {
      // left (far) wall — unchanged look
      const jit = L.y > 21 ? rnd() * 1.4 : 0;
      put((t) => K.FAR_X + t / 2 + jit, L, z, true);
      // right wall backdrop — sits behind the band so carves have depth to live in
      put((t) => K.WALL_X - BAND_DEPTH - t / 2, L, z, false);
    }
    for (const L of upper) {
      // right wall above the band — flush with the face
      const jit = L.y > 23 ? rnd() * 1.4 : 0;
      put((t) => K.WALL_X - t / 2 - jit, L, z, false);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  // receive prop shadows but never cast: the reference look keeps canyon walls lit
  inst.castShadow = false;
  inst.receiveShadow = true;
  W.scene.add(inst);

  // waterline stain along both wall feet
  for (const [x, w] of [[K.WALL_X + 0.015, 1], [K.FAR_X - 0.015, -1]]) {
    const stain = new THREE.Mesh(
      new THREE.PlaneGeometry(560, 1.1),
      new THREE.MeshLambertMaterial({ color: 0x7d4526, transparent: true, opacity: 0.42 })
    );
    stain.rotation.y = (Math.PI / 2) * w;
    stain.position.set(x, 0.55, 200);
    W.scene.add(stain);
  }
}

// ---------------------------------------------------------------- water
function buildWater() {
  // lambert base + injected waves, moving glints, and slow depth banding
  const mat = lambert(C.water);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.vertexShader = `
      uniform float uTime;
      varying vec3 vPos;
    ` + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       vPos = position;
       transformed.z += ( sin(position.x * 0.9 + uTime * 2.2)
                        + sin(position.y * 0.55 + uTime * 2.6)
                        + sin((position.x + position.y) * 0.32 + uTime * 1.1) ) * 0.05;`
    );
    shader.fragmentShader = `
      uniform float uTime;
      varying vec3 vPos;
    ` + shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `// two glint octaves + current streaks + broken large-scale patching
       // (phase signs chosen so the pattern rushes DOWNSTREAM, matching the foam)
       float n1 = sin(vPos.x * 1.7 + uTime * 2.4) * sin(vPos.y * 0.9 + uTime * 2.6);
       float n2 = sin(vPos.x * 3.9 - uTime * 1.1 + sin(vPos.y * 1.3)) * sin(vPos.y * 2.3 + uTime * 3.2);
       float streak = sin(vPos.y * 0.7 + uTime * 4.4 + sin(vPos.x * 0.9 + uTime * 0.5) * 2.2);
       float blotch = sin(vPos.x * 0.21 + 7.0) * sin(vPos.y * 0.113 + uTime * 0.2 - 3.0)
                    + 0.6 * sin((vPos.x + vPos.y) * 0.071 + uTime * 0.1);
       outgoingLight *= 0.93 + 0.055 * blotch;
       outgoingLight += vec3(0.055, 0.085, 0.085) * smoothstep(0.55, 0.95, n1 * 0.55 + n2 * 0.45);
       outgoingLight += vec3(0.035, 0.055, 0.055) * smoothstep(0.86, 1.0, streak);
       outgoingLight *= 0.88 + 0.12 * smoothstep(14.0, 4.0, abs(vPos.x)); // deeper mid-channel
       #include <opaque_fragment>`
    );
    mat.userData.shader = shader;
  };
  W.waterMat = mat;

  const water = new THREE.Mesh(new THREE.PlaneGeometry(30.4, 560, 26, 240), mat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, K.WATER_Y, 200);
  water.receiveShadow = true;
  W.scene.add(water);
  W.waterMesh = water;

  // sharp rocks — jagged teeth in the channel; the raft's future nightmare
  for (let i = 0; i < 12; i++) {
    const z = 20 + rnd() * 340;
    if (isLandingZ(z)) continue;
    const g = new THREE.Group();
    const n = 2 + Math.floor(rnd() * 3);
    for (let j = 0; j < n; j++) {
      const spike = new THREE.Mesh(
        crag(new THREE.ConeGeometry(0.28 + rnd() * 0.25, 0.9 + rnd() * 1.1, 5), 0.1),
        lambert(0x3d4240, { flatShading: true }));
      spike.position.set((rnd() - 0.5) * 1.4, 0.2, (rnd() - 0.5) * 1.4);
      spike.rotation.set((rnd() - 0.5) * 0.5, rnd() * 3, (rnd() - 0.5) * 0.5);
      spike.castShadow = true;
      g.add(spike);
    }
    g.position.set(-6 + rnd() * 12, 0, z);
    W.scene.add(g);
  }

  // darker drift patches
  const patchGeo = new THREE.CircleGeometry(1, 7);
  for (let i = 0; i < 14; i++) {
    const p = new THREE.Mesh(patchGeo, lambert(C.waterDeep));
    p.rotation.x = -Math.PI / 2;
    p.scale.set(1.5 + rnd() * 3, 1 + rnd() * 1.6, 1);
    p.position.set(-11 + rnd() * 22, 0.012, rnd() * 380);
    W.scene.add(p);
  }

  // drifting foam
  const foamGeo = new THREE.PlaneGeometry(0.9, 0.35);
  for (let i = 0; i < 34; i++) {
    const f = new THREE.Mesh(foamGeo, lambert(C.foam));
    f.rotation.x = -Math.PI / 2;
    // extra density in the rapids by the basalt fin
    const z = i < 10 ? 240 + rnd() * 26 : rnd() * 380;
    f.position.set(-12 + rnd() * 24, 0.03, z);
    f.userData.speed = 3.5 + rnd() * 3;
    W.scene.add(f);
    W.foam.push(f);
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
  for (const L of K.LANDINGS) {
    const len = L.z1 - L.z0;
    const bank = new THREE.Mesh(new THREE.BoxGeometry(6.5, K.BANK_TOP + 0.5, len),
      lambert(C.bank, { map: grain() }));
    bank.position.set(-11.75, (K.BANK_TOP + 0.5) / 2 - 0.5, L.z0 + len / 2);
    bank.receiveShadow = true;
    W.scene.add(bank);
    addCollider(-15, -8.5, L.z0, L.z1, K.BANK_TOP);

    // decorative shore rocks
    for (let i = 0; i < 6; i++) {
      const r = new THREE.Mesh(crag(new THREE.DodecahedronGeometry(0.32 + rnd() * 0.35), 0.1),
        lambert(rnd() < 0.5 ? C.rockA : C.rockB, { flatShading: true, map: grain() }));
      r.position.set(-8.8 - rnd() * 5.6, K.BANK_TOP + 0.15, L.z0 + 2 + rnd() * (len - 4));
      r.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      r.castShadow = true; r.receiveShadow = true;
      W.scene.add(r);
    }
  }

  // dawn bars — mid-channel shingle that only surfaces at low water,
  // holding the richest forage (walk out at first light, before the heat)
  for (const [bx, bz] of [[-2, 72], [1, 118], [-1, 232]]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.0, 0.2, 8),
      lambert(0xb3a184, { flatShading: true, map: grain() }));
    bar.position.set(bx, -0.045, bz); // top ~0.055: a shimmer at high water, dry at dawn
    W.scene.add(bar);
    addDawnCollider(bx - 1.6, bx + 1.6, bz - 1.6, bz + 1.6, 0.06);
  }

  // gravel bars — shingle pads at the waterline where clay and flint wash up
  const barZs = [12, 16, 37, 161, 175, 185, 317, 335];
  for (const bz of barZs) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 0.24, 8),
      lambert(0xc9b18a, { flatShading: true, map: grain() }));
    bar.position.set(-7.4, 0.06, bz + 1);
    bar.receiveShadow = true;
    W.scene.add(bar);
    addCollider(-8.7, -6.2, bz - 0.4, bz + 2.4, 0.18);
    for (let i = 0; i < 4; i++) {
      const peb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + rnd() * 0.08),
        lambert(rnd() < 0.5 ? 0xb3a184 : 0x9a8a70, { flatShading: true }));
      peb.position.set(-8 + rnd() * 1.6, 0.2, bz + rnd() * 2);
      W.scene.add(peb);
    }
  }

  for (const lz of K.LEDGES) {
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(3.0, K.LEDGE_TOP + 0.4, K.LEDGE_LEN),
      lambert(C.ledge, { flatShading: true, map: grain() }));
    ledge.position.set(-13.5, (K.LEDGE_TOP + 0.4) / 2 - 0.4, lz + K.LEDGE_LEN / 2);
    ledge.castShadow = true; ledge.receiveShadow = true;
    W.scene.add(ledge);
    addCollider(-15, -12, lz, lz + K.LEDGE_LEN, K.LEDGE_TOP);
  }

  // scattered rubble along the far wall (decor)
  for (let i = 0; i < 26; i++) {
    const r = new THREE.Mesh(crag(new THREE.DodecahedronGeometry(0.4 + rnd() * 0.8), 0.14),
      lambert(rnd() < 0.5 ? C.rockA : C.rockB, { flatShading: true, map: grain() }));
    r.position.set(14.3 - rnd() * 1.6, 0.1 + rnd() * 0.3, rnd() * 380);
    r.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    r.castShadow = true;
    W.scene.add(r);
  }
}

// ---------------------------------------------------------------- resource nodes
function buildNodes() {
  NODE_DEFS.forEach(([type, x, z], idx) => {
    const id = type + "_" + idx;
    const g = new THREE.Group();
    g.position.set(x, K.BANK_TOP, z);
    const node = { id, type, x, y: K.BANK_TOP, z, group: g };

    if (type === "tree") {
      node.trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.5, 6), lambert(C.trunk));
      node.trunk.position.y = 0.75;
      node.trunk.castShadow = true;
      g.add(node.trunk);
      node.blobs = [];
      const heights = [1.7, 2.35, 2.9], scales = [1.15, 0.85, 0.55];
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(crag(new THREE.IcosahedronGeometry(0.72), 0.14),
          lambert(i % 2 ? C.canopy2 : C.canopy, { flatShading: true }));
        b.position.set((rnd() - 0.5) * 0.3, heights[i], (rnd() - 0.5) * 0.3);
        b.scale.setScalar(scales[i]);
        b.castShadow = true;
        b.userData.phase = rnd() * 6.28;
        g.add(b);
        node.blobs.push(b);
      }
    } else if (type === "rock") {
      node.rock = new THREE.Mesh(crag(new THREE.DodecahedronGeometry(0.85), 0.2),
        lambert(C.rockB, { flatShading: true, map: grain() }));
      node.rock.position.y = 0.35;
      node.rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      node.rock.castShadow = true;
      g.add(node.rock);
    } else if (type === "clay") {
      g.position.y = x > -6 ? 0.02 : 0.16; // dawn bars sit lower than shore bars
      node.rock = new THREE.Mesh(crag(new THREE.SphereGeometry(0.34, 7, 5), 0.08),
        lambert(0x8a6248, { map: grain() }));
      node.rock.position.y = 0.1;
      node.rock.scale.y = 0.6;
      node.rock.castShadow = true;
      g.add(node.rock);
    } else if (type === "flint") {
      g.position.y = x > -6 ? 0.02 : 0.16;
      node.rock = new THREE.Mesh(crag(new THREE.OctahedronGeometry(0.3), 0.09),
        lambert(0x565b60, { flatShading: true }));
      node.rock.position.y = 0.14;
      node.rock.rotation.set(rnd() * 3, rnd() * 3, 0);
      node.rock.castShadow = true;
      g.add(node.rock);
    } else if (type === "bush") {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.48),
        lambert(C.canopy2, { flatShading: true }));
      leaf.position.y = 0.35;
      g.add(leaf);
      node.berries = [];
      for (let i = 0; i < 5; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), lambert(C.bushBerry));
        const a = rnd() * Math.PI * 2;
        b.position.set(Math.cos(a) * 0.4, 0.35 + (rnd() - 0.3) * 0.4, Math.sin(a) * 0.4);
        g.add(b);
        node.berries.push(b);
      }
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
      n.trunk.scale.y = stage >= 3 ? 0.35 : 1;
      n.trunk.position.y = stage >= 3 ? 0.26 : 0.75;
    } else if (n.type === "rock") {
      n.rock.visible = stage < 3;
      n.rock.scale.setScalar(1 - stage * 0.3);
    } else if (n.type === "clay" || n.type === "flint") {
      n.rock.visible = stage < 1;
    } else if (n.type === "bush") {
      n.berries.forEach((b) => (b.visible = stage < 1));
    }
  }
}

// ---------------------------------------------------------------- basalt fin (stage-2 gate)
function buildBasalt() {
  const geo = new THREE.BoxGeometry(3, K.CY, K.CZ);
  for (let gz = K.BASALT.gz0; gz <= K.BASALT.gz1; gz++) {
    for (let gy = 0; gy <= K.BASALT.gyTop; gy++) {
      const k = key(gy, gz);
      if (G.basaltCleared.has(k)) continue;
      const mesh = new THREE.Mesh(geo, lambert(C.basalt, { flatShading: true, map: grain() }));
      mesh.position.set(K.WALL_X + 1.5, gy * K.CY + K.CY / 2, gz * K.CZ + K.CZ / 2);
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
  // invisible raycast plane on the build wall face
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(560, 60),
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
  );
  plane.rotation.y = Math.PI / 2;
  plane.position.set(K.WALL_X, 20, 200);
  W.scene.add(plane);
  W.wallPlane = plane;

  // ghost platform + cell outline
  const ghost = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.35, K.CZ * 2),
    new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.55, depthWrite: false })
  );
  ghost.visible = false;
  W.scene.add(ghost);
  W.ghost = ghost;

  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(0.08, K.CY, K.CZ)),
    new THREE.LineBasicMaterial({ color: C.accent })
  );
  edge.visible = false;
  W.scene.add(edge);
  W.ghostEdge = edge;

  // faint cell grid on the wall face, shown in wall view only
  const pts = [];
  const ZSPAN = 40; // cells
  const H = (K.GY_MAX + 1) * K.CY;
  for (let i = 0; i <= ZSPAN; i++) pts.push(0, 0, i * K.CZ, 0, H, i * K.CZ);
  for (let j = 0; j <= K.GY_MAX + 1; j++) pts.push(0, j * K.CY, 0, 0, j * K.CY, ZSPAN * K.CZ);
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const grid = new THREE.LineSegments(gridGeo,
    new THREE.LineBasicMaterial({ color: 0xf2e3c2, transparent: true, opacity: 0.09 }));
  grid.position.set(K.WALL_X + 0.02, 0, 0);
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
  const g = new THREE.Group();
  const top = gy * K.CY + 0.4;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.35, K.CZ * 2),
    lambert(C.platform, { map: grain() }));
  slab.position.set(K.WALL_X + 1.4, top - 0.175, gz * K.CZ + K.CZ);
  slab.castShadow = true; slab.receiveShadow = true;
  g.add(slab);
  // plank seams
  for (let i = 0; i < 3; i++) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.03, 0.06), lambert(C.brace));
    seam.position.set(K.WALL_X + 1.4, top + 0.005, gz * K.CZ + 1 + i);
    g.add(seam);
  }
  // diagonal braces into the wall
  for (const dz of [0.5, K.CZ * 2 - 0.5]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), lambert(C.brace));
    brace.position.set(K.WALL_X + 1.9, top - 0.95, gz * K.CZ + dz);
    brace.rotation.z = 0.62;
    g.add(brace);
  }
  W.scene.add(g);
  W.platformMeshes.set(k, g);
  addCollider(K.WALL_X, K.WALL_X + 2.8, gz * K.CZ, gz * K.CZ + K.CZ * 2, top);
}

export function addCarveMesh(k) {
  const [gy, gz] = k.split(",").map(Number);
  const c = cellCenter(gy, gz);
  setBandCell(k, false); // the wall cell actually disappears

  const g = new THREE.Group();
  const D = BAND_DEPTH - 0.06;
  const cx = K.WALL_X - D / 2;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, K.CY, K.CZ), lambert(0x5a2f18, { map: grain() }));
  back.position.set(K.WALL_X - D - 0.02, c.y, c.z);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(D + 0.1, 0.1, K.CZ), lambert(0x8a5730, { map: grain() }));
  floor.position.set(cx, gy * K.CY + 0.05, c.z);
  floor.receiveShadow = true;
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(D + 0.1, 0.08, K.CZ), lambert(0x552e15));
  ceil.position.set(cx, (gy + 1) * K.CY - 0.04, c.z);
  const sideA = new THREE.Mesh(new THREE.BoxGeometry(D, K.CY, 0.07), lambert(0x6e3820, { map: grain() }));
  sideA.position.set(cx, c.y, gz * K.CZ + 0.04);
  const sideB = sideA.clone();
  sideB.position.z = (gz + 1) * K.CZ - 0.04;
  g.add(back, floor, ceil, sideA, sideB);
  g.userData.parts = { floor, ceil, sideA, sideB };
  W.scene.add(g);
  W.carveMeshes.set(k, g);

  // recess floor is walkable unless the cell below is open too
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
  // floor collider only exists at the bottom of a room
  const ck = key(gy, gz);
  const has = W.colliders.some((c) => c.ck === ck);
  if (below && has) W.colliders = W.colliders.filter((c) => c.ck !== ck);
}

export function addLadderMesh(k) {
  const [gy, gz] = k.split(",").map(Number);
  const c = cellCenter(gy, gz);
  const g = new THREE.Group();
  const mat = lambert(C.platform);
  for (const dz of [-0.5, 0.5]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, K.CY, 0.09), mat);
    rail.position.set(K.WALL_X + 0.16, c.y, c.z + dz);
    g.add(rail);
  }
  for (let i = 0; i < 4; i++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.05), lambert(C.brace));
    rung.position.set(K.WALL_X + 0.16, gy * K.CY + 0.2 + i * 0.4, c.z);
    g.add(rung);
  }
  // no shadows: thin rails shimmer distractingly under the moving sun
  W.scene.add(g);
  W.ladderMeshes.set(k, g);
}

export function addStairMesh(k) {
  const [gy, gz] = k.split(",").map(Number);
  const g = new THREE.Group();
  const base = gy * K.CY + 0.4; // aligns with platform walking height
  for (let i = 0; i < 4; i++) {
    const top = base + (i + 1) * 0.4;
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.5), lambert(C.platform, { map: grain() }));
    step.position.set(K.WALL_X + 1.2, top - 0.09, gz * K.CZ + 0.25 + i * 0.5);
    step.castShadow = true; step.receiveShadow = true;
    g.add(step);
    addCollider(K.WALL_X, K.WALL_X + 2.4, gz * K.CZ + i * 0.5, gz * K.CZ + (i + 1) * 0.5, top, true);
  }
  // solid stringer beneath — closes the see-through gaps in the silhouette
  const run = K.CZ, rise = 1.6;
  const stringer = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.26, Math.hypot(run, rise) + 0.2),
    lambert(C.brace, { map: grain() }));
  stringer.position.set(K.WALL_X + 1.2, base + rise / 2 - 0.22, gz * K.CZ + run / 2);
  stringer.rotation.x = -Math.atan2(rise, run);
  stringer.castShadow = true;
  g.add(stringer);
  W.scene.add(g);
  W.stairMeshes.set(k, g);
}

export function addTorchMesh(k) {
  const [gy, gz] = k.split(",").map(Number);
  const c = cellCenter(gy, gz);
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.55, 0.09), lambert(C.trunk));
  stick.position.set(K.WALL_X + 0.16, c.y, c.z);
  stick.rotation.z = -0.35;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.14), lambert(0x2e1f14));
  head.position.set(K.WALL_X + 0.26, c.y + 0.26, c.z);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({
    color: 0xffa64d, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  flame.scale.setScalar(0.5);
  flame.position.set(K.WALL_X + 0.28, c.y + 0.44, c.z);
  g.add(stick, head, flame);
  g.userData.flame = flame;
  W.scene.add(g);
  W.torchMeshes.set(k, g);
}

export function addStructureMesh(s) {
  const g = new THREE.Group();
  g.position.set(s.x, s.y, s.z);
  if (s.type === "camp") {
    const mat = lambert(C.tent);
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 1.6), mat);
    l.rotation.z = 0.72; l.position.set(-0.55, 0.62, 0);
    const r = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 1.6), mat);
    r.rotation.z = -0.72; r.position.set(0.55, 0.62, 0);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.7), lambert(C.trunk));
    ridge.position.y = 1.22;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.062, 0.24), lambert(C.tentStripe));
    stripe.rotation.z = 0.72; stripe.position.set(-0.55, 0.625, 0);
    g.add(l, r, ridge, stripe);
  } else if (s.type === "workbench") {
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.9), lambert(C.bench));
    top.position.y = 0.85;
    g.add(top);
    for (const [dx, dz] of [[-0.75, -0.32], [0.75, -0.32], [-0.75, 0.32], [0.75, 0.32]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), lambert(C.trunk));
      leg.position.set(dx, 0.42, dz);
      g.add(leg);
    }
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.35), lambert(0x5a4a3d, { flatShading: true }));
    anvil.position.set(-0.4, 1.07, 0);
    g.add(anvil);
  } else if (s.type === "plot") {
    const soil = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 1.3), lambert(0x5e4028, { map: grain() }));
    soil.position.y = 0.08;
    soil.receiveShadow = true;
    g.add(soil);
    for (const [dx, dz, w, d] of [[0, -0.7, 1.5, 0.12], [0, 0.7, 1.5, 0.12], [-0.7, 0, 0.12, 1.5], [0.7, 0, 0.12, 1.5]]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), lambert(C.brace));
      edge.position.set(dx, 0.1, dz);
      g.add(edge);
    }
    // crop stage visuals
    const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 5), lambert(C.canopy2));
    sprout.position.y = 0.3;
    const mid = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22), lambert(C.canopy2, { flatShading: true }));
    mid.position.y = 0.38;
    const ready = new THREE.Group();
    const bushy = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3), lambert(C.canopy, { flatShading: true }));
    bushy.position.y = 0.45;
    ready.add(bushy);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), lambert(C.bushBerry));
      const a = (i / 4) * Math.PI * 2;
      b.position.set(Math.cos(a) * 0.26, 0.45 + Math.sin(i * 3) * 0.15, Math.sin(a) * 0.26);
      ready.add(b);
    }
    sprout.visible = mid.visible = ready.visible = false;
    g.add(sprout, mid, ready);
    g.userData.crop = { sprout, mid, ready };
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; o.userData.structId = s.id; });
  W.scene.add(g);
  W.structMeshes.set(s, g);
  if (s.type === "plot") W.structGroups.push(g);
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
  const crateMat = lambert(0xb08752, { map: grain() });
  const bandMat = lambert(0x7a5230);
  for (const L of K.LANDINGS) {
    // crates
    for (let i = 0; i < 2; i++) {
      const s = 0.55 + rnd() * 0.25;
      const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
      crate.position.set(-13.6 + rnd() * 0.8, K.BANK_TOP + s / 2, L.z0 + 12 + rnd() * (L.z1 - L.z0 - 20));
      crate.rotation.y = rnd() * 0.6;
      crate.castShadow = true;
      W.scene.add(crate);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(s + 0.02, 0.07, s + 0.02), bandMat);
      strap.position.copy(crate.position);
      strap.rotation.copy(crate.rotation);
      W.scene.add(strap);
    }
    // rope coil
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 6, 12), lambert(0xc9a06a));
    coil.rotation.x = -Math.PI / 2;
    coil.position.set(-12.6 + rnd(), K.BANK_TOP + 0.06, L.z0 + 5 + rnd() * 4);
    coil.castShadow = true;
    W.scene.add(coil);
    // barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.75, 9), crateMat);
    barrel.position.set(-13.8, K.BANK_TOP + 0.375, L.z1 - 6 - rnd() * 4);
    barrel.castShadow = true;
    W.scene.add(barrel);
    for (const dy of [0.2, -0.2]) {
      const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.34, 0.06, 9), bandMat);
      hoop.position.set(barrel.position.x, barrel.position.y + dy, barrel.position.z);
      W.scene.add(hoop);
    }
  }
  // the moored raft skeleton — foreshadowing at the headwater's edge
  const raft = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 2.2 - i * 0.5), lambert(0x8a6a48, { map: grain() }));
    plank.position.set(i * 0.42 - 0.4, 0.05, (rnd() - 0.5) * 0.4);
    plank.rotation.y = (rnd() - 0.5) * 0.25;
    raft.add(plank);
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6), lambert(C.trunk));
  pole.position.set(0.6, 0.9, -0.5);
  pole.rotation.z = 0.45;
  raft.add(pole);
  raft.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  raft.position.set(-7.9, 0.06, 43);
  raft.rotation.y = 0.4;
  W.scene.add(raft);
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
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.6, 6), lambert(C.trunk));
    pole.position.y = 1.3;
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.95), lambert(0xfff6e2));
    flag.position.set(0, 2.3, -0.5);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.14, 0.95), lambert(C.accent));
    stripe.position.set(0, 2.12, -0.5);
    g.add(pole, flag, stripe);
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
    const g = new THREE.Group();
    const x = -14.1, z = L.z0 + 7 + i * 3;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.5, 0.95), lambert(0x9b9184, { flatShading: true, map: grain() }));
    slab.position.set(0, 0.75, 0);
    slab.rotation.z = -0.09;
    slab.castShadow = true;
    g.add(slab);
    for (let r = 0; r < 4; r++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.55 - (r === 3 ? 0.25 : 0)), lambert(0x5c5348));
      line.position.set(0.14, 1.15 - r * 0.2, r === 3 ? -0.1 : 0);
      line.rotation.z = -0.09;
      g.add(line);
    }
    const base = new THREE.Mesh(crag(new THREE.DodecahedronGeometry(0.42), 0.1), lambert(C.rockA, { flatShading: true }));
    base.position.set(0.1, 0.1, 0.1);
    g.add(base);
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
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.4, 6), lambert(C.trunk));
  pole.position.y = 1.7;
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 1.1), lambert(C.accent));
  flag.position.set(0, 3.0, -0.6);
  g.add(pole, flag);
  W.scene.add(g);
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
const partPool = [];
function initParticles() {
  const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  for (let i = 0; i < 48; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
    m.visible = false;
    W.scene.add(m);
    partPool.push({ mesh: m, vel: new THREE.Vector3(), life: 0 });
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
    p.vel.set((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4);
    p.life = 0.55;
    p.mesh.visible = true;
    if (++spawned >= n) break;
  }
}

export function updateWorld(dt) {
  W.time += dt;
  if (W.waterMat && W.waterMat.userData.shader) {
    W.waterMat.userData.shader.uniforms.uTime.value = W.time;
  }
  // the river breathes: low at dawn, back up by mid-morning
  if (W.waterMesh) {
    const target = W.lowWater ? -0.14 : 0;
    W.waterMesh.position.y += (target - W.waterMesh.position.y) * Math.min(1, 0.4 * dt);
  }
  if (W.wallGrid) {
    W.wallGrid.visible = G.mode === "wall";
    W.wallGrid.position.z = Math.floor(G.player.z / K.CZ - 20) * K.CZ;
  }
  for (const f of W.foam) {
    f.position.z += f.userData.speed * dt;
    if (f.position.z > 385) f.position.z = -4;
    f.position.x += Math.sin(W.time * 0.7 + f.position.z) * 0.12 * dt;
  }
  for (const p of partPool) {
    if (p.life <= 0) continue;
    p.life -= dt;
    p.vel.y -= 12 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.material.opacity = Math.max(0, p.life / 0.55);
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
    const e = f.t * f.t * (3 - 2 * f.t); // smoothstep chase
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
    pn.t += dt;
    if (pn.t > 0.55) {
      pn.obj.scale.setScalar(1);
      punches.splice(i, 1);
    } else {
      pn.obj.scale.setScalar(1 + pn.s * Math.exp(-6 * pn.t) * Math.sin(24 * pn.t));
    }
  }

  // torches: flames flicker, the 6 nearest get a real light
  if (W.torchMeshes.size) {
    const p = G.player;
    const sorted = [...W.torchMeshes.values()].map((g) => {
      const f = g.userData.flame;
      f.scale.setScalar(0.42 + 0.1 * Math.sin(W.time * 12 + g.id));
      return { g, d: (f.position.z - p.z) ** 2 + (f.position.y - p.y) ** 2 };
    }).sort((a, b) => a.d - b.d);
    W.torchLights.forEach((l, i) => {
      if (i < sorted.length) {
        l.position.copy(sorted[i].g.userData.flame.position);
        l.intensity = (0.35 + W.nightFactor * 1.9) * (0.92 + 0.08 * Math.sin(W.time * 9 + i * 2));
      } else l.intensity = 0;
    });
  }
}
