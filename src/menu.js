// DOWNRIVER — title screen, pause menu, settings. While a menu is up the
// world keeps living (water, sky, birds) but the explorer and threats hold
// still; on the title the camera drifts slowly down the canyon.
import * as THREE from "three";
import { G, resetAll } from "./game.js";
import { W } from "./world.js";
import { R, setQuality } from "./render.js";
import { startHintsTimer } from "./hud.js";

const SKEY = "downriver-settings";
export const SETTINGS = { shake: true };
try { Object.assign(SETTINGS, JSON.parse(localStorage.getItem(SKEY) || "{}")); } catch (e) { /* blocked */ }
const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(SETTINGS)); } catch (e) { /* blocked */ } };

let root, list, sub, items = [], sel = 0, screen = "title", hadSave = false;
let camT = 0;

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

export function initMenu(saveExists) {
  hadSave = saveExists;
  root = el("div", "menu");
  root.innerHTML = `
    <div class="menu-veil"></div>
    <div class="menu-brand">
      <div class="menu-title">DOWNRIVER</div>
      <div class="menu-tag">one platform at a time</div>
    </div>
    <div class="menu-sub" id="menuSub"></div>
    <div class="menu-list" id="menuList"></div>
    <div class="menu-foot">W / S or ↑ ↓ to choose · ENTER to confirm</div>`;
  document.body.appendChild(root);
  list = root.querySelector("#menuList");
  sub = root.querySelector("#menuSub");
  show("title");

  addEventListener("keydown", (e) => {
    if (!G.menu) return;
    e.stopImmediatePropagation(); // menus own the keyboard while open
    if (e.code === "KeyW" || e.code === "ArrowUp") { move(-1); e.preventDefault(); }
    if (e.code === "KeyS" || e.code === "ArrowDown") { move(1); e.preventDefault(); }
    if (e.code === "Enter" || e.code === "Space") { pick(); e.preventDefault(); }
    if (e.code === "Escape" && G.menu === "pause" && screen === "pause") close();
    else if (e.code === "Escape" && screen === "settings") show(G.menu === "title" ? "title" : "pause");
  }, true);
}

function move(d) {
  sel = (sel + d + items.length) % items.length;
  paint();
}
function pick() { items[sel] && items[sel].run(); }

function paint() {
  [...list.children].forEach((c, i) => c.classList.toggle("on", i === sel));
}

function setItems(defs, subtitle = "") {
  items = defs;
  sub.textContent = subtitle;
  list.innerHTML = "";
  defs.forEach((d, i) => {
    const b = el("button", "menu-item" + (d.small ? " small" : ""), `<span class="mi-dot"></span>${d.label}`);
    b.addEventListener("mouseenter", () => { sel = i; paint(); });
    b.addEventListener("mousedown", (e) => { e.stopPropagation(); sel = i; d.run(); });
    list.appendChild(b);
  });
  sel = 0;
  paint();
}

function show(which) {
  screen = which;
  root.classList.toggle("is-title", G.menu === "title" || which === "title");
  if (which === "title") {
    G.menu = "title";
    setItems([
      ...(hadSave ? [{ label: "CONTINUE", run: () => close() }] : [{ label: "BEGIN THE JOURNEY", run: () => close() }]),
      ...(hadSave ? [{ label: "NEW JOURNEY", run: () => show("confirm") }] : []),
      { label: "PLAY WITH A FRIEND", run: () => { close(); import("./net.js").then((n) => n.startCoop()); } },
      { label: "SETTINGS", run: () => show("settings") },
    ]);
  } else if (which === "pause") {
    G.menu = "pause";
    setItems([
      { label: "RESUME", run: () => close() },
      { label: "FIELD JOURNAL", run: () => { close(); import("./journal.js").then((j) => j.toggleJournal()); } },
      { label: "SETTINGS", run: () => show("settings") },
      { label: "BACK TO TITLE", run: () => { G.menu = "title"; root.classList.add("open"); show("title"); } },
    ], "PAUSED");
  } else if (which === "settings") {
    const q = R.quality;
    setItems([
      { label: `GRAPHICS · <b>${q.toUpperCase()}</b>`, run: () => {
        setQuality(q === "low" ? "medium" : q === "medium" ? "high" : "low");
        show("settings");
      } },
      { label: `CAMERA SHAKE · <b>${SETTINGS.shake ? "ON" : "OFF"}</b>`, run: () => {
        SETTINGS.shake = !SETTINGS.shake; saveSettings(); show("settings");
      } },
      { label: "BACK", small: true, run: () => show(G.menu === "title" ? "title" : "pause") },
    ], "SETTINGS");
  } else if (which === "confirm") {
    setItems([
      { label: "KEEP MY CANYON", run: () => show("title") },
      { label: "ERASE AND START OVER", run: () => resetAll() },
    ], "A NEW JOURNEY ERASES THIS CANYON'S BUILDS");
  }
}

export function openPause() {
  if (G.menu) return;
  G.menu = "pause";
  root.classList.add("open");
  document.body.classList.add("in-menu");
  show("pause");
}

export function close() {
  G.menu = null;
  root.classList.remove("open");
  document.body.classList.remove("in-menu");
  G.keys = {};
  G.mouse.down = false;
  startHintsTimer();
}

export function openTitle() {
  G.menu = "title";
  root.classList.add("open");
  document.body.classList.add("in-menu");
  show("title");
}

// a slow crane shot drifting downstream over the river
const look = new THREE.Vector3();
export function menuCamera(dt) {
  if (G.menu !== "title") return false;
  camT = (camT + dt) % 200;
  const z = G.player.z - 6 + camT * 1.6;
  W.camera.position.set(-1 + Math.sin(camT * 0.07) * 4, 6.5 + Math.sin(camT * 0.11) * 1.5, z);
  look.set(-4 + Math.sin(camT * 0.05) * 3, 4.5, z + 30);
  W.camera.lookAt(look);
  return true;
}
