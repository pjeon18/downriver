// DOWNRIVER — central state, constants, save/load, inventory, craft timers.
// Pure data module: no three.js, no DOM. Everything else imports from here.

export const K = {
  // world
  WALL_X: -15,           // inner face of the buildable wall (screen-right looking downstream)
  FAR_X: 15,             // decorative far wall
  CY: 1.6,               // wall grid cell height
  CZ: 2.0,               // wall grid cell length (along z / downstream)
  GY_MAX: 11,            // grid rows 0..11  (0 .. 19.2 m)
  Z_MAX: 380,
  WATER_Y: 0,
  BANK_TOP: 0.8,
  LANDINGS: [
    { z0: 2, z1: 46, name: "HEADWATER" },
    { z0: 150, z1: 194, name: "LANDING I" },
    { z0: 306, z1: 352, name: "THE FRONTIER" },
  ],
  LEDGES: [62, 84, 106, 128, 205, 225, 243, 266, 286], // natural shelves between landings
  LEDGE_LEN: 3.2,
  LEDGE_TOP: 1.3,
  BASALT: { gz0: 123, gz1: 129, gyTop: 5 },            // the stage-2 fin, z 246..260

  // movement
  GRAV: 24,
  WALK: 5.0,
  RUN: 8.2,
  JUMP: 9.0,
  REACH: 6.0,

  // vitals per second
  FOOD_DRAIN: 0.30,
  STARVE_DPS: 1.2,
  STA_REGEN: 16,
  STA_SPRINT: 12,
  STA_SWING: 7,
  STA_SWIM: 9,
  STA_JUMP: 10,
  HP_REGEN: 0.5,         // only when food > 60

  // economy
  COST: {
    platform: { wood: 3 },
    ladder: { wood: 2 },
    stair: { wood: 2 },
    torch: { wood: 1, stone: 1 },
    plot: { wood: 2 },
    camp: { wood: 4, stone: 2 },
    workbench: { wood: 6, stone: 6 },
  },
  FARM: { growSecs: 150, yield: 4 }, // wall-clock; grows while you're away
  CRAFTS: {
    plank: { name: "PLANK", cost: { wood: 3 }, secs: 45 },
    pick2: { name: "PICKAXE II", cost: { stone: 6, plank: 2 }, secs: 90, once: true },
    flintedge: { name: "FLINT EDGE", cost: { flint: 2, wood: 1 }, secs: 30, once: true },
    grilled: { name: "GRILLED FISH", cost: { fish: 1 }, secs: 20, station: "camp" },
    jam: { name: "BERRY JAM", cost: { clay: 1, berry: 2 }, secs: 30, station: "camp" },
    fireflyjar: { name: "FIREFLY JAR", cost: { clay: 1 }, secs: 25, station: "camp", night: true, once: true },
  },
  MINE_SOFT: 1.6,        // seconds, pickaxe I
  MINE_SOFT_2: 0.8,      // pickaxe II
  MINE_BASALT: 2.2,      // pickaxe II only
  CHOP_STAGE: 1.2,
  ROCK_STAGE: 1.4,
  BUSH_TIME: 0.8,
  RESPAWN: { tree: 90, rock: 75, bush: 60, clay: 120, flint: 150 }, // seconds, wall-clock

  DAY_LEN: 600, // seconds per full day/night cycle (advances only while playing)
};

export const ITEMS = {
  wood: { name: "WOOD" },
  stone: { name: "STONE" },
  plank: { name: "PLANK" },
  clay: { name: "CLAY" },
  flint: { name: "FLINT" },
  berry: { name: "BERRY", eat: { food: 26, hp: 4 } },
  fish: { name: "FISH", eat: { food: 38, hp: 6 } },
  grilled: { name: "GRILLED FISH", eat: { food: 62, hp: 10 } },
  jam: { name: "BERRY JAM", eat: { food: 45, hp: 5 } },
  fireflyJar: { name: "FIREFLY JAR" },
  tooth: { name: "MAW TOOTH" },
};

// hotbar definition (fixed slots; counts/costs resolved live)
export const HOTBAR = [
  { id: "tool", name: "TOOL", hint: "hold LMB on trees, rocks, wall" },
  { id: "platform", name: "PLATFORM", cost: K.COST.platform, hint: "wall view — click a cell" },
  { id: "ladder", name: "LADDER", cost: K.COST.ladder, hint: "wall view — click a cell, W/S to climb" },
  { id: "stair", name: "STAIRS", cost: K.COST.stair, hint: "wall view — steps up, downstream" },
  { id: "torch", name: "TORCH", cost: K.COST.torch, hint: "wall view — light for the night" },
  { id: "plot", name: "PLOT", cost: K.COST.plot, hint: "click to till at your feet — bank only" },
  { id: "camp", name: "CAMP", cost: K.COST.camp, hint: "click to pitch at your feet" },
  { id: "workbench", name: "WORKBENCH", cost: K.COST.workbench, hint: "click to place — bank only" },
  { id: "berry", name: "BERRY", item: "berry", hint: "click to eat · click a plot to sow" },
];

const SAVE_KEY = "downriver-save-v1";

function defaults() {
  return {
    mode: "travel",
    hotbar: 0,
    inv: { wood: 4, stone: 0, plank: 0, berry: 2 },
    hp: 100, stam: 100, food: 100,
    pick2: false, flintEdge: false,
    learned: new Set(),       // tutorial hints retire after the first success
    maw: { dead: false },     // the canyon's boss
    goat: { fed: 0, tamed: false },
    player: { x: -12, y: K.BANK_TOP, z: 12 },
    checkpoint: { x: -12, y: K.BANK_TOP, z: 12 },
    visited: [true, false, false],
    carved: new Set(),        // "gy,gz" walk-in recesses carved from the wall
    platforms: new Set(),     // "gy,gz"
    ladders: new Set(),       // "gy,gz"
    stairs: new Set(),        // "gy,gz"
    torches: new Set(),       // "gy,gz"
    basaltCleared: new Set(), // "gy,gz"
    structures: [],           // {id, type:"camp"|"workbench"|"plot", x, y, z, plantedAt?}
    nodeState: {},            // id -> {stage, respawnAt}
    timers: [],               // {kind, doneAt}
    maxDist: 12,
    dayT: 0.36 * 600,         // start mid-morning
    dayCount: 1,
    charters: [false, false, false], // REACH · LIGHT · FEED complete per landing
  };
}

export const G = defaults();

// runtime-only (not saved)
G.keys = {};
G.mouse = { x: 0, y: 0, ndcX: 0, ndcY: 0, down: false };
G.target = null;        // current raycast target descriptor
G.progress = 0;         // harvest progress 0..1 on current target
G.invOpen = false;
G.nearWorkbench = false;
G.dead = false;
G.dirty = false;        // needs save

export function key(gy, gz) { return gy + "," + gz; }

// tutorial text shows until the deed is first done
export function knows(k) { return G.learned.has(k); }
export function learn(k) {
  if (!G.learned.has(k)) { G.learned.add(k); G.dirty = true; }
}
export function hintOnce(k, text) { return knows(k) ? "" : text; }

export function isLanding(z) {
  return K.LANDINGS.findIndex((l) => z >= l.z0 && z <= l.z1);
}

export function canAfford(cost) {
  return Object.entries(cost).every(([k, n]) => (G.inv[k] || 0) >= n);
}
export function pay(cost) {
  if (!canAfford(cost)) return false;
  for (const [k, n] of Object.entries(cost)) G.inv[k] -= n;
  G.dirty = true;
  return true;
}
export function give(item, n) {
  G.inv[item] = (G.inv[item] || 0) + n;
  learn("i:" + item); // journal: every material you ever hold is a discovery
  G.dirty = true;
}
export function costText(cost) {
  return Object.entries(cost).map(([k, n]) => n + " " + ITEMS[k].name).join(" + ");
}

// ---- craft timers (wall-clock; finish while away) ----
export function queueCraft(kind) {
  const c = K.CRAFTS[kind];
  if (!c || !pay(c.cost)) return false;
  G.timers.push({ kind, doneAt: Date.now() + c.secs * 1000 });
  G.dirty = true;
  return true;
}

export function tickTimers(onDone) {
  const now = Date.now();
  for (let i = G.timers.length - 1; i >= 0; i--) {
    const t = G.timers[i];
    if (now >= t.doneAt) {
      G.timers.splice(i, 1);
      if (t.kind === "plank") give("plank", 1);
      if (t.kind === "pick2") G.pick2 = true;
      if (t.kind === "flintedge") G.flintEdge = true;
      if (t.kind === "grilled") { give("grilled", 1); learn("cook"); }
      if (t.kind === "jam") { give("jam", 1); learn("cook"); }
      if (t.kind === "fireflyjar") give("fireflyJar", 1);
      G.dirty = true;
      onDone && onDone(t.kind);
    }
  }
}

// ---- persistence ----
export function save() {
  if (G.noSave) return; // set during resetAll so beforeunload can't resurrect the save
  const d = {
    mode: G.mode, hotbar: G.hotbar, inv: G.inv,
    hp: G.hp, stam: G.stam, food: G.food, pick2: G.pick2,
    flintEdge: G.flintEdge, learned: [...G.learned], maw: G.maw, goat: G.goat,
    player: G.player, checkpoint: G.checkpoint, visited: G.visited,
    carved: [...G.carved], platforms: [...G.platforms], basaltCleared: [...G.basaltCleared],
    ladders: [...G.ladders], stairs: [...G.stairs], torches: [...G.torches],
    structures: G.structures, nodeState: G.nodeState, timers: G.timers,
    maxDist: G.maxDist, dayT: G.dayT, dayCount: G.dayCount,
    charters: G.charters,
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch (e) { /* full/blocked: skip */ }
  G.dirty = false;
}

export function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { d = null; }
  if (!d) return false;
  Object.assign(G, {
    mode: d.mode || "travel", hotbar: d.hotbar || 0,
    inv: d.inv, hp: d.hp, stam: d.stam, food: d.food, pick2: !!d.pick2,
    flintEdge: !!d.flintEdge, learned: new Set(d.learned || []),
    maw: d.maw || { dead: false },
    goat: d.goat || { fed: 0, tamed: false },
    player: d.player, checkpoint: d.checkpoint, visited: d.visited,
    carved: new Set(d.carved), platforms: new Set(d.platforms),
    basaltCleared: new Set(d.basaltCleared),
    ladders: new Set(d.ladders || []), stairs: new Set(d.stairs || []),
    torches: new Set(d.torches || []),
    structures: d.structures || [], nodeState: d.nodeState || {},
    timers: d.timers || [], maxDist: d.maxDist || 12,
    dayT: d.dayT ?? 0.36 * 600, dayCount: d.dayCount || 1,
    charters: d.charters || [false, false, false],
  });
  return true;
}

export function resetAll() {
  G.noSave = true;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  location.reload();
}
