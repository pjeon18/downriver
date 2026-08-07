// DOWNRIVER — ?debug demo controls (house style: gear bottom-right).
import { K, G, give, resetAll, save } from "./game.js";
import { toast } from "./hud.js";
import { P } from "./player.js";

export function initDebug() {
  if (!location.search.includes("debug")) return;

  const gear = document.createElement("button");
  gear.className = "dbg-gear";
  gear.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>`;
  document.body.appendChild(gear);

  const panel = document.createElement("div");
  panel.className = "dbg-panel";
  document.body.appendChild(panel);
  gear.addEventListener("mousedown", (e) => { e.stopPropagation(); panel.classList.toggle("open"); });

  const tp = (z) => {
    G.player.x = -12; G.player.y = K.BANK_TOP; G.player.z = z;
    P.vel.x = P.vel.y = P.vel.z = 0; P.swim = false;
  };

  const actions = [
    ["+20 WOOD / STONE", () => { give("wood", 20); give("stone", 20); }],
    ["+5 PLANK / +10 BERRY", () => { give("plank", 5); give("berry", 10); }],
    ["UNLOCK PICKAXE II", () => { G.pick2 = true; G.dirty = true; toast("PICKAXE II"); }],
    ["FINISH TIMERS", () => { G.timers.forEach((t) => (t.doneAt = Date.now())); }],
    ["FULL VITALS", () => { G.hp = 100; G.stam = 100; G.food = 100; }],
    ["TP HEADWATER", () => tp(12)],
    ["TP LANDING I", () => tp(170)],
    ["TP BASALT FIN", () => tp(243)],
    ["TP FRONTIER", () => tp(320)],
    ["SAVE NOW", () => { save(); toast("SAVED"); }],
    ["RESET WORLD", () => resetAll()],
  ];
  for (const [label, fn] of actions) {
    const b = document.createElement("button");
    b.textContent = label;
    b.addEventListener("mousedown", (e) => { e.stopPropagation(); fn(); });
    panel.appendChild(b);
  }
}
