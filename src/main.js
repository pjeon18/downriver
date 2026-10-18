// DOWNRIVER — boot, input, main loop.
import "@fontsource/rubik/500.css";
import "@fontsource/rubik/600.css";
import "@fontsource/rubik/700.css";
import "./style.css";
import { K, G, load, save, tickTimers } from "./game.js";
import { initWorld, updateWorld, refreshNodes, updateCrops, charterState, syncCharterFlags, W } from "./world.js";
import { initSky, updateSky } from "./sky.js";
import { initLife, updateLife } from "./life.js";
import * as mobs from "./mobs.js";
const { initMobs, updateMobs } = mobs;
import * as boss from "./boss.js";
const { initBoss, updateBoss } = boss;
import { initPlayer, updatePlayer, P } from "./player.js";
import { updateActions } from "./actions.js";
import * as net from "./net.js";
const { initNet, updateNet } = net;
import { initHud, updateHud, toast, banner, toggleHints } from "./hud.js";
import { initJournal, toggleJournal, closeJournal } from "./journal.js";
import { initDebug } from "./debug.js";
import { initRender, renderFrame, resizeRender } from "./render.js";
import { initWeather, updateWeather, setRain, WX } from "./weather.js";
import * as menu from "./menu.js";

G.pressed = {};
G.clicked = false;
G.camZoom = 1;
G.aim = false;
G.mouse.x = innerWidth / 2;
G.mouse.y = innerHeight / 2;

const hadSave = load();
// starting supplies count as discoveries too
for (const k of Object.keys(G.inv)) if (G.inv[k] > 0) G.learned.add("i:" + k);
initWorld(document.getElementById("app"));
initRender(W.renderer, W.scene, W.camera);
addEventListener("resize", resizeRender);
initSky();
initWeather();
initLife();
initMobs();
mobs.initGoat();
initBoss();
initPlayer();
initHud();
initJournal();
initNet();
initDebug();
menu.initMenu(hadSave);
menu.openTitle();

if (hadSave && G.timers.length) {
  toast("WELCOME BACK — THE QUEUE KEPT WORKING");
}

// ---------------- input ----------------
addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (G.menu) return;
  G.keys[e.code] = true;
  G.pressed[e.code] = true;
  if (e.code === "KeyC") G.mode = G.mode === "wall" ? "travel" : "wall";
  if (e.code === "KeyV") G.mode = G.mode === "view" ? "travel" : "view";
  if (e.code === "KeyR" && !G.aim) G.camZoom = 1; // while aiming, R fires the sling
  if (e.code === "KeyH") toggleHints();
  if (e.code === "KeyE") G.invOpen = !G.invOpen;
  if (e.code === "KeyJ") toggleJournal();
  if (e.code === "Escape" && !G.menu) {
    // peel back one layer at a time; with nothing open, pause
    if (G.invOpen) G.invOpen = false;
    else if (G.journalOpen) closeJournal();
    else if (G.mode === "view") G.mode = "travel";
    else menu.openPause();
  }
  if (e.code.startsWith("Digit")) {
    const n = +e.code.slice(5);
    if (n >= 1 && n <= 9) G.hotbar = n - 1;
  }
  if (e.code === "Space") e.preventDefault();
});
addEventListener("keyup", (e) => (G.keys[e.code] = false));
addEventListener("blur", () => { G.keys = {}; G.mouse.down = false; G.aim = false; });

addEventListener("mousemove", (e) => {
  G.mouse.x = e.clientX;
  G.mouse.y = e.clientY;
  G.mouse.ndcX = (e.clientX / innerWidth) * 2 - 1;
  G.mouse.ndcY = -(e.clientY / innerHeight) * 2 + 1;
});
W.renderer.domElement.addEventListener("mousedown", (e) => {
  if (e.button === 0) { G.mouse.down = true; G.clicked = true; }
  if (e.button === 2) G.aim = true; // hold RMB: sling aim
});
addEventListener("mouseup", (e) => { if (e.button === 2) G.aim = false; });
W.renderer.domElement.addEventListener("wheel", (e) => {
  e.preventDefault();
  G.camZoom = Math.min(2.4, Math.max(0.7, G.camZoom * (1 + e.deltaY * 0.0011)));
}, { passive: false });
addEventListener("mouseup", (e) => { if (e.button === 0) G.mouse.down = false; });
// belt & braces: never leave the button logically stuck
addEventListener("pointerup", () => (G.mouse.down = false));
addEventListener("pointercancel", () => (G.mouse.down = false));
addEventListener("mouseleave", () => (G.mouse.down = false));
document.addEventListener("visibilitychange", () => { if (document.hidden) G.mouse.down = false; });
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------------- loop ----------------
let last = performance.now();
let nodeClock = 0, saveClock = 0;

function checkCharters() {
  K.LANDINGS.forEach((L, i) => {
    if (G.charters[i]) return;
    const c = charterState(i);
    if (c.reach && c.light && c.feed) {
      G.charters[i] = true;
      G.learned.add("charter");
      G.dirty = true;
      syncCharterFlags();
      banner(L.name + " — CHARTERED", "THE ROAD REMEMBERS YOU");
    }
  });
}

function tick(dt, draw = true) {
  // kill-beat slow-mo: a third of a second at quarter speed
  if (G.slowT > 0) {
    G.slowT -= dt;
    dt *= 0.25;
  }

  tickTimers((kind) => toast("READY: " + K.CRAFTS[kind].name));

  nodeClock -= dt;
  if (nodeClock <= 0) {
    refreshNodes();
    updateCrops();
    checkCharters();
    nodeClock = 1;
  }

  const live = !G.menu;
  if (live) {
    updateActions(dt);
    updatePlayer(dt);
  } else {
    G.tip = null;
    menu.menuCamera(dt);
  }
  updateWorld(dt);
  updateWeather(dt);
  updateSky(dt);
  updateLife(dt);
  if (live) {
    updateMobs(dt);
    updateBoss(dt);
  }
  updateNet(dt);
  updateHud(dt);

  if (draw) renderFrame(W.nightFactor, W.wet);

  G.pressed = {};
  G.clicked = false;

  saveClock -= dt;
  if (saveClock <= 0) { if (G.dirty) save(); saveClock = 5; }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(dt);
}
requestAnimationFrame(frame);

addEventListener("visibilitychange", () => { if (document.hidden) save(); });
addEventListener("beforeunload", () => save());

// dev-only console handle (same pattern as prep-io's window.prepStore)
if (import.meta.env.DEV) {
  import("three").then((THREE) => {
    // step(n, dt): advance the sim manually — for testing while the tab is
    // backgrounded (RAF paused). last is resynced so resuming RAF doesn't jump.
    window.DR = {
      G, W, THREE, P, net, mobs, boss, setRain, WX, menu,
      step(n = 1, dt = 1 / 60) {
        for (let i = 0; i < n; i++) tick(dt, i === n - 1);
        last = performance.now();
      },
    };
  });
}
