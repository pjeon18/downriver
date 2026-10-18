// DOWNRIVER — drop-in co-op. Shared canvas model (same pattern family as
// MISCHIEF's trystero net): every client applies its own actions locally and
// broadcasts them; joiners receive a world snapshot from whoever answers
// first. Everyone persists the shared world locally, so progress survives
// joining in and out. Inventory, vitals, and checkpoints stay per-player.
import * as THREE from "three";
import { joinRoom } from "trystero";
import { G } from "./game.js";
import {
  W, addPlatformMesh, addCarveMesh, addLadderMesh, addStairMesh, addTorchMesh,
  addStructureMesh, clearBasalt, rebuildEdits, structById,
} from "./world.js";
import { buildExplorerMesh, P } from "./player.js";
import { toast } from "./hud.js";

export const NET = { active: false, room: null, code: null, peers: new Map(), send: null };

const APP_ID = "pjeon-downriver-v1";
const PEER_PACKS = [0x3fa7a0, 0x9a6a9e, 0x5f7340, 0xd18f2c, 0xa83a60];
let wantSnap = false;
let poseClock = 0;

export function initNet() {
  const code = new URLSearchParams(location.search).get("room");
  if (code) connect(code.toUpperCase());
}

export function startCoop() {
  if (NET.active) {
    copyInvite();
    return;
  }
  const code = Math.random().toString(36).slice(2, 7).toUpperCase();
  const url = new URL(location.href);
  url.searchParams.set("room", code);
  history.replaceState(null, "", url);
  connect(code);
  copyInvite();
}

function copyInvite() {
  const url = new URL(location.href);
  url.searchParams.set("room", NET.code);
  navigator.clipboard && navigator.clipboard.writeText(url.href).catch(() => {});
  toast("CO-OP LINK COPIED — SEND IT TO A FRIEND");
}

// trystero 0.25.x quirks (learned the hard way in MISCHIEF): makeAction
// returns a channel object with .send/.onMessage, onPeerJoin/Leave are
// ASSIGNABLE properties, and send targets ride inside an options object.
function peerIdOf(x) {
  if (typeof x === "string") return x;
  if (x && typeof x.peerId === "string") return x.peerId;
  return String(x ?? "");
}

function connect(code) {
  NET.code = code;
  NET.active = true;
  wantSnap = true;
  const room = joinRoom({ appId: APP_ID }, code);
  NET.room = room;

  const ch = {
    edit: room.makeAction("edit"),
    pose: room.makeAction("pose"),
    snap: room.makeAction("snap"),
    need: room.makeAction("need"),
  };
  const mkSend = (c) => (data, target) => {
    try { c.send(data, target ? { target } : undefined)?.catch?.(() => {}); } catch (e) { /* peer gone */ }
  };
  NET.send = { edit: mkSend(ch.edit), pose: mkSend(ch.pose), snap: mkSend(ch.snap), need: mkSend(ch.need) };

  room.onPeerJoin = (id) => {
    addPeer(peerIdOf(id));
    toast("A WAYFARER ARRIVED");
    if (wantSnap) NET.send.need(1); // they might hold a fresher canyon than ours
  };
  room.onPeerLeave = (id) => {
    removePeer(peerIdOf(id));
    toast("A WAYFARER LEFT — THE CANYON REMEMBERS");
  };
  ch.need.onMessage = (_, ctx) => NET.send.snap(snapshot(), peerIdOf(ctx));
  ch.snap.onMessage = (blob) => {
    if (!wantSnap) return;
    wantSnap = false;
    applySnapshot(blob);
    toast("CANYON SYNCED");
  };
  ch.edit.onMessage = (e) => applyEdit(e);
  ch.pose.onMessage = (pose, ctx) => {
    const pr = NET.peers.get(peerIdOf(ctx));
    if (pr) pr.target = pose;
  };
}

// ---------------------------------------------------------------- peers
function addPeer(id) {
  if (NET.peers.has(id)) return;
  const { g, arms, legs } = buildExplorerMesh(PEER_PACKS[NET.peers.size % PEER_PACKS.length]);
  g.visible = false;
  W.scene.add(g);
  NET.peers.set(id, { g, arms, legs, target: null, animT: Math.random() * 6 });
}

function removePeer(id) {
  const pr = NET.peers.get(id);
  if (pr) W.scene.remove(pr.g);
  NET.peers.delete(id);
}

// ---------------------------------------------------------------- state sync
function snapshot() {
  return {
    platforms: [...G.platforms], carved: [...G.carved], ladders: [...G.ladders],
    stairs: [...G.stairs], torches: [...G.torches], basaltCleared: [...G.basaltCleared],
    structures: G.structures, nodeState: G.nodeState, visited: G.visited,
    dayT: G.dayT, dayCount: G.dayCount,
  };
}

function applySnapshot(d) {
  G.platforms = new Set(d.platforms);
  G.carved = new Set(d.carved);
  G.ladders = new Set(d.ladders || []);
  G.stairs = new Set(d.stairs || []);
  G.torches = new Set(d.torches || []);
  G.basaltCleared = new Set(d.basaltCleared);
  G.structures = d.structures || [];
  G.nodeState = d.nodeState || {};
  G.visited = G.visited.map((v, i) => v || !!(d.visited && d.visited[i]));
  if (typeof d.dayT === "number") G.dayT = d.dayT;
  if (d.dayCount) G.dayCount = Math.max(G.dayCount, d.dayCount);
  G.dirty = true;
  rebuildEdits();
}

export function broadcastEdit(e) {
  if (NET.active && NET.send) NET.send.edit(e);
}

function applyEdit(e) {
  switch (e.op) {
    case "platform": if (!G.platforms.has(e.k)) { G.platforms.add(e.k); addPlatformMesh(e.k); } break;
    case "carve": if (!G.carved.has(e.k)) { G.carved.add(e.k); addCarveMesh(e.k); } break;
    case "ladder": if (!G.ladders.has(e.k)) { G.ladders.add(e.k); addLadderMesh(e.k); } break;
    case "stair": if (!G.stairs.has(e.k)) { G.stairs.add(e.k); addStairMesh(e.k); } break;
    case "torch": if (!G.torches.has(e.k)) { G.torches.add(e.k); addTorchMesh(e.k); } break;
    case "basalt": clearBasalt(e.k); break;
    case "struct": if (!structById(e.s.id)) { G.structures.push(e.s); addStructureMesh(e.s); } break;
    case "node": G.nodeState[e.id] = e.state; break;
    case "crop": { const s = structById(e.id); if (s) { s.plantedAt = e.plantedAt; if (e.harvested) s.harvested = true; } break; }
    case "snapKill": import("./mobs.js").then((m) => m.killSnapper(e.i, true)); break;
    case "mawDead": import("./boss.js").then((b) => b.killBossRemote()); break;
    case "weather": import("./weather.js").then((w) => w.setRain(!!e.rain)); break;
  }
  G.dirty = true;
}

// ---------------------------------------------------------------- per-frame
export function updateNet(dt) {
  if (!NET.active || !NET.send) return;
  poseClock -= dt;
  if (poseClock <= 0) {
    poseClock = 0.12;
    const p = G.player;
    NET.send.pose([+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +P.yaw.toFixed(2), P.swim ? 1 : 0]);
  }
  for (const pr of NET.peers.values()) {
    if (!pr.target) continue;
    pr.g.visible = true;
    const [x, y, z, yaw, swim] = pr.target;
    const k = Math.min(1, 10 * dt);
    pr.g.position.x += (x - pr.g.position.x) * k;
    pr.g.position.y += ((swim ? y - 0.45 : y) - pr.g.position.y) * k;
    pr.g.position.z += (z - pr.g.position.z) * k;
    pr.g.rotation.y += (yaw - pr.g.rotation.y) * k;
    // simple stride so remote friends don't glide like statues
    pr.animT += dt * 6;
    const moving = Math.abs(x - pr.g.position.x) + Math.abs(z - pr.g.position.z) > 0.02;
    const swing = moving ? Math.sin(pr.animT) * 0.5 : 0;
    pr.legs[0].rotation.x = swing;
    pr.legs[1].rotation.x = -swing;
    pr.arms[0].rotation.x = -swing * 0.7;
    pr.arms[1].rotation.x = swing * 0.7;
  }
}

export function peerCount() {
  return NET.peers.size;
}
