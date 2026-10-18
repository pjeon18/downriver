// DOWNRIVER — DOM HUD: trail sign + day dial, vitals, hotbar with pixel-art
// item sprites, stash panel, tooltip, toasts, banner, co-op button.
import { K, G, ITEMS, HOTBAR, canAfford, costText, queueCraft, isLanding } from "./game.js";
import { charterState } from "./world.js";
import { sprite, img } from "./sprites.js";
import { SKY } from "./sky.js";

const $ = (id) => document.getElementById(id);
let els = {};
let bannerT = null;
let panelClock = 0;

// net module is imported lazily (it imports us for toasts)
let netMod = null;
import("./net.js").then((m) => { netMod = m; });

export function initHud() {
  els = {
    hotbar: $("hotbar"), invToggle: $("invToggle"), invPanel: $("invPanel"),
    invMats: $("invMats"), invQueue: $("invQueue"), invCraft: $("invCraft"), craftNote: $("craftNote"),
    vitals: $("vitals"),
    tip: $("cursorTip"), tipName: $("tipName"), tipHint: $("tipHint"), tipFill: $("tipFill"),
    banner: $("banner"), toasts: $("toasts"), fade: $("fade"), hints: $("hints"),
    bossBar: $("bossBar"), bossFill: $("bossFill"),
    hotbarLabel: $("hotbarLabel"),
    signDay: $("signDay"), signDist: $("signDist"), dialDot: $("dialDot"),
    signCharter: $("signCharter"),
    coopBtn: $("coopBtn"), reticle: $("reticle"),
  };

  // vitals rows — pixel icons, fat candy bars, no dashboard numbers
  els.vitals.innerHTML = [
    ["heart", "hp", "barHp"],
    ["bolt", "sta", "barSta"],
    ["apple", "food", "barFood"],
  ].map(([ic, cls, id]) =>
    `<div class="bar-row">${img(ic, 22)}<div class="bar"><div class="bar-fill ${cls}" id="${id}"></div></div></div>`
  ).join("");
  els.barHp = $("barHp"); els.barSta = $("barSta"); els.barFood = $("barFood");

  // hotbar slots with sprite art
  HOTBAR.forEach((s, i) => {
    const d = document.createElement("div");
    d.className = "slot";
    d.innerHTML = `<span class="num">${i + 1}</span>${img(s.id === "none" ? "" : s.id, 34)}<span class="count" data-c></span>`;
    d.addEventListener("mousedown", (e) => { e.stopPropagation(); G.hotbar = i; });
    els.hotbar.appendChild(d);
  });

  els.invToggle.addEventListener("mousedown", (e) => { e.stopPropagation(); G.invOpen = !G.invOpen; });

  els.coopBtn.addEventListener("mousedown", (e) => {
    e.stopPropagation();
    if (netMod) netMod.startCoop();
  });

  // key hints — collapsible panel, auto-folds once you know the ropes
  const kk = (s) => s.split(" ").map((x) => `<span class="key">${x}</span>`).join("");
  els.hints.innerHTML =
    `<div class="hint-head" id="hintHead"><span class="key">H</span><span>controls</span><span class="hint-caret">▾</span></div>` +
    `<div class="hint-body">` + [
      `${kk("W A S D")}<span>move</span><span class="sep">·</span>${kk("SHIFT")}<span>sprint</span><span class="sep">·</span>${kk("SPACE")}<span>jump</span>`,
      `${kk("C")}<span>wall view</span><span class="sep">·</span>${kk("V")}<span>admire your build</span><span class="sep">·</span>${kk("WHEEL")}<span>zoom</span>`,
      `${kk("E")}<span>stash</span><span class="sep">·</span>${kk("J")}<span>journal</span><span class="sep">·</span>${kk("F")}<span>use · feed · sleep</span><span class="sep">·</span>${kk("1 – 9")}<span>hotbar</span>`,
      `<span class="key">LMB</span><span>hold — chop · mine · build · fish</span><span class="sep">·</span><span class="key">RMB</span><span>aim</span><span class="sep">·</span><span class="key">R</span><span>throw</span>`,
    ].map((r) => `<div class="hint-row">${r}</div>`).join("") + `</div>`;
  document.getElementById("hintHead").addEventListener("mousedown", (e) => {
    e.stopPropagation();
    toggleHints();
  });
  syncGuide(); // labels show with the opening controls (first-boot teaching)
}

// the first-run labels fold away 16 s after the player actually starts playing
let hintsTimer = false;
export function startHintsTimer() {
  if (hintsTimer) return;
  hintsTimer = true;
  setTimeout(() => {
    if (!hintsTouched) {
      els.hints.classList.add("collapsed");
      syncGuide();
    }
  }, 16000);
}

let hintsTouched = false;
export function toggleHints() {
  hintsTouched = true;
  els.hints.classList.toggle("collapsed");
  syncGuide();
}

// the what's-what labels ride along with the expanded controls
function syncGuide() {
  const open = !els.hints.classList.contains("collapsed");
  document.getElementById("uiGuide").classList.toggle("on", open);
}

export function toast(msg) {
  const d = document.createElement("div");
  d.className = "toast";
  d.textContent = msg;
  els.toasts.appendChild(d);
  setTimeout(() => { d.style.opacity = "0"; }, 2100);
  setTimeout(() => d.remove(), 2600);
  while (els.toasts.children.length > 4) els.toasts.firstChild.remove();
}

export function banner(title, sub) {
  els.banner.innerHTML = title + (sub ? `<span class="sub">${sub}</span>` : "");
  els.banner.classList.add("on");
  clearTimeout(bannerT);
  bannerT = setTimeout(() => els.banner.classList.remove("on"), 3600);
}

export function setFade(on) {
  els.fade.classList.toggle("on", on);
}

function fmtTime(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function renderPanel() {
  els.invMats.innerHTML = Object.keys(ITEMS).map((k) => {
    const eat = ITEMS[k].eat;
    return `<div class="mat-row ${eat ? "eatable" : ""}" ${eat ? `data-eat="${k}"` : ""}>${img(k, 24)}<span>${ITEMS[k].name}</span>${eat ? `<span class="eat-hint">CLICK TO EAT</span>` : ""}<span class="mat-count">${G.inv[k] || 0}</span></div>`;
  }).join("");
  els.invMats.querySelectorAll("[data-eat]").forEach((row) =>
    row.addEventListener("mousedown", (e) => {
      e.stopPropagation();
      const k = row.dataset.eat;
      if ((G.inv[k] || 0) <= 0) return;
      G.inv[k]--;
      G.food = Math.min(100, G.food + ITEMS[k].eat.food);
      G.hp = Math.min(100, G.hp + ITEMS[k].eat.hp);
      G.dirty = true;
      toast("ATE " + ITEMS[k].name);
      renderPanel();
    })
  );

  const now = Date.now();
  els.invQueue.innerHTML = G.timers.length
    ? G.timers.map((t) => {
        const c = K.CRAFTS[t.kind];
        const left = t.doneAt - now;
        const frac = 1 - left / (c.secs * 1000);
        return `<div class="q-row"><div class="q-top"><span>${c.name}</span><span class="q-time">${fmtTime(left)}</span></div><div class="q-bar"><div class="q-fill" style="width:${Math.min(100, frac * 100)}%"></div></div></div>`;
      }).join("")
    : `<div class="q-empty">Nothing cooking — timers finish even while you're away.</div>`;

  els.craftNote.textContent = (G.nearWorkbench || G.nearCamp) ? "" : "— stand by a workbench or camp";
  const rows = [];
  const owned = { pick2: G.pick2, flintedge: G.flintEdge };
  for (const [kind, c] of Object.entries(K.CRAFTS)) {
    if (c.once && (owned[kind] || G.timers.some((t) => t.kind === kind))) continue;
    const atCamp = c.station === "camp";
    const near = atCamp ? G.nearCamp : G.nearWorkbench;
    const nightOk = !c.night || SKY.night > 0.5;
    const ok = near && nightOk && canAfford(c.cost);
    rows.push(`<button class="craft-btn" data-craft="${kind}" ${ok ? "" : "disabled"}>${c.name}<span class="req">${costText(c.cost)} · ${c.secs}s · ${atCamp ? "at a camp" : "at a workbench"}${c.night ? " · night only" : ""}</span></button>`);
  }
  els.invCraft.innerHTML = rows.length ? rows.join("") : `<div class="craft-empty">Everything forged.</div>`;
  els.invCraft.querySelectorAll("[data-craft]").forEach((b) =>
    b.addEventListener("mousedown", (e) => {
      e.stopPropagation();
      if (queueCraft(b.dataset.craft)) toast("QUEUED: " + K.CRAFTS[b.dataset.craft].name);
    })
  );
}

export function updateHud(dt) {
  // trail sign + day dial
  els.signDay.textContent = "DAY " + G.dayCount;
  els.signDist.textContent = Math.floor(G.player.z) + " m downstream · best " + Math.floor(G.maxDist);

  // charter card: shows while you're standing on a landing
  const li = isLanding(G.player.z);
  els.signCharter.classList.toggle("on", li >= 0);
  if (li >= 0) {
    if (G.charters[li]) {
      els.signCharter.innerHTML = `<span class="done">CHARTERED ✓</span>`;
    } else {
      const c = charterState(li);
      const bit = (ok, label) => `<span class="${ok ? "done" : "todo"}">${ok ? "✓ " : ""}${label}</span>`;
      els.signCharter.innerHTML =
        bit(c.reach, "REACH") + " · " + bit(c.light, "LIGHT") + " · " + bit(c.feed, "FEED");
    }
  }
  const a = (SKY.phase - 0.25) * Math.PI * 2; // sun angle
  const r = 14;
  els.dialDot.style.transform =
    `translate(${Math.cos(a) * -r}px, ${Math.sin(a) * -r}px)`;
  els.dialDot.classList.toggle("moon", SKY.night > 0.5);

  // sling reticle rides the cursor while aiming
  els.reticle.classList.toggle("on", !!G.aim && G.mode === "travel");
  if (G.aim) {
    els.reticle.style.left = G.mouse.x + "px";
    els.reticle.style.top = G.mouse.y + "px";
  }

  // boss bar
  if (G.boss) {
    els.bossBar.classList.toggle("on", !!G.boss.on);
    if (G.boss.on) els.bossFill.style.width = Math.max(0, (G.boss.hp / G.boss.max) * 100) + "%";
  }

  // vitals
  els.barHp.style.width = G.hp + "%";
  els.barSta.style.width = G.stam + "%";
  els.barFood.style.width = G.food + "%";
  els.barHp.classList.toggle("low", G.hp < 25);
  els.barSta.classList.toggle("low", G.stam < 15);
  els.barFood.classList.toggle("low", G.food < 20);

  // hotbar
  const selName = HOTBAR[G.hotbar].name;
  els.hotbarLabel.textContent = selName;
  els.hotbarLabel.classList.toggle("on", !!selName && G.mode !== "view");
  [...els.hotbar.children].forEach((d, i) => {
    const s = HOTBAR[i];
    d.classList.toggle("sel", G.hotbar === i);
    const c = d.querySelector("[data-c]");
    if (s.item) { c.className = "count"; c.textContent = G.inv[s.item] || 0; }
    else if (s.cost) {
      c.className = "cost";
      c.textContent = Object.values(s.cost).join("+");
      d.classList.toggle("cant", !canAfford(s.cost));
    } else c.textContent = "";
  });

  // co-op button state
  if (netMod) {
    els.coopBtn.classList.toggle("live", netMod.NET.active);
    els.coopBtn.textContent = netMod.NET.active
      ? "CO-OP · " + (netMod.peerCount() + 1)
      : "CO-OP";
  }

  // stash panel (throttled)
  els.invPanel.classList.toggle("open", G.invOpen);
  els.invToggle.classList.toggle("open", G.invOpen);
  panelClock -= dt;
  if (G.invOpen && panelClock <= 0) { renderPanel(); panelClock = 0.25; }

  // cursor tooltip (clamped to the viewport)
  if (G.tip) {
    els.tip.classList.add("on");
    els.tip.style.left = Math.min(G.mouse.x, innerWidth - 200) + "px";
    els.tip.style.top = Math.min(G.mouse.y, innerHeight - 100) + "px";
    els.tipName.textContent = G.tip.name;
    els.tipHint.textContent = G.tip.hint || "";
    els.tipHint.classList.toggle("bad", !!G.tip.bad);
    els.tipFill.style.width = (G.tip.prog ? G.tip.prog * 100 : 0) + "%";
    els.tip.querySelector(".tip-bar").style.display = G.tip.prog ? "" : "none";
  } else {
    els.tip.classList.remove("on");
  }
}
